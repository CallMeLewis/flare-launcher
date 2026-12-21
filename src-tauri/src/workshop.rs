//! Downloads Workshop mods through the running Steam client.
//!
//! The Steam connection only lives for the length of a download. While it is
//! open Steam shows the player as in DayZ, so it is closed again before the
//! game itself is started. On Linux closing it isn't enough: Steam keeps
//! showing DayZ until the process that connected exits, so there the download
//! runs in a short-lived helper process (see [`helper`]).

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use steamworks::{Client, DownloadItemResult, ItemState, PublishedFileId, SteamAPIInitError};
use tauri::State;
use tauri::ipc::Channel;

use crate::error::{Error, Result};
use crate::steam::DAYZ_APP_ID;
use crate::text;

const POLL_INTERVAL: Duration = Duration::from_millis(250);
/// How long a mod already on disk can stay looking installed before it counts as up to date. Steam flags one that needs
/// an update within moments of being asked to download it, but may never report a download it didn't need.
const UPDATE_NOTICE_TIMEOUT: Duration = Duration::from_secs(20);
/// How long a download can go without any mod moving on before it's given up. Steam may hold mods back behind another
/// download for a while, so this is generous.
const STALL_TIMEOUT: Duration = Duration::from_secs(5 * 60);
/// How often a download checks Steam is still running. Without Steam, mods never move on.
const STEAM_CHECK_INTERVAL: Duration = Duration::from_secs(2);
/// Public, and needs no key.
const DETAILS_URL: &str = "https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/";

#[derive(Deserialize)]
struct DetailsResponse {
  response: DetailsList,
}

#[derive(Deserialize)]
struct DetailsList {
  #[serde(default)]
  publishedfiledetails: Vec<Details>,
}

#[derive(Deserialize)]
struct Details {
  publishedfileid: String,
  /// 1 when the Workshop has the mod. Anything else means it was removed or made private.
  #[serde(default)]
  result: u32,
  title: Option<String>,
  time_updated: Option<u64>,
  #[serde(default)]
  file_size: Option<Bytes>,
}

/// The Workshop sends sizes as strings; a number is taken too, in case that changes.
#[derive(Deserialize)]
#[serde(untagged)]
enum Bytes {
  Text(String),
  Number(u64),
}

impl Bytes {
  /// `None` for a size that isn't a number or is zero, which says nothing about how big the mod is.
  fn value(&self) -> Option<u64> {
    match self {
      Bytes::Text(text) => text.parse().ok(),
      Bytes::Number(number) => Some(*number),
    }
    .filter(|&bytes| bytes > 0)
  }
}

/// What the Workshop says about a mod.
#[derive(Debug, Clone, PartialEq)]
pub struct WorkshopItem {
  pub title: Option<String>,
  pub time_updated: Option<u64>,
  /// The size of the whole mod in bytes.
  pub size: Option<u64>,
}

/// The Workshop takes this many mods per request.
const DETAILS_PER_REQUEST: usize = 100;

/// Looks the mods up on the Workshop. Mods the Workshop doesn't have, such as removed or private ones, are left out.
pub async fn item_details(http: &reqwest::Client, ids: &[u64]) -> Result<HashMap<u64, WorkshopItem>> {
  let mut items = HashMap::new();
  for chunk in ids.chunks(DETAILS_PER_REQUEST) {
    let mut form = vec![("itemcount".to_string(), chunk.len().to_string())];
    form.extend(chunk.iter().enumerate().map(|(i, id)| (format!("publishedfileids[{i}]"), id.to_string())));
    let details: DetailsResponse = http
      .post(DETAILS_URL)
      .form(&form)
      // Checked whenever a server is opened, so a slow answer must not hold up the panel for long.
      .timeout(Duration::from_secs(10))
      .send()
      .await?
      .error_for_status()?
      .json()
      .await?;
    items.extend(details_by_id(details));
  }
  Ok(items)
}

/// The mods in an answer from the Workshop that it still has.
fn details_by_id(details: DetailsResponse) -> impl Iterator<Item = (u64, WorkshopItem)> {
  details.response.publishedfiledetails.into_iter().filter(|d| d.result == 1).filter_map(|d| {
    let title = d.title.map(|title| title.trim().to_string()).filter(|title| !title.is_empty());
    let size = d.file_size.as_ref().and_then(Bytes::value);
    Some((d.publishedfileid.parse().ok()?, WorkshopItem { title, time_updated: d.time_updated, size }))
  })
}

/// When each mod was last updated on the Workshop. Mods the Workshop doesn't know, such as removed ones, are left out.
pub async fn latest_update_times(http: &reqwest::Client, ids: &[u64]) -> Result<HashMap<u64, u64>> {
  let items = item_details(http, ids).await?;
  Ok(items.into_iter().filter_map(|(id, item)| Some((id, item.time_updated?))).collect())
}

#[derive(Default)]
pub struct Downloads {
  running: AtomicBool,
  cancelled: AtomicBool,
}

mod status;
pub use status::ModStatus;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ModProgress {
  pub id: u64,
  pub status: ModStatus,
  pub downloaded: u64,
  pub total: u64,
}

fn status_of(state: ItemState, failed: bool) -> ModStatus {
  status::classify(
    state.contains(ItemState::INSTALLED),
    state.intersects(ItemState::NEEDS_UPDATE | ItemState::DOWNLOAD_PENDING),
    state.contains(ItemState::DOWNLOADING),
    failed,
  )
}

fn connect() -> Result<Client> {
  Client::init_app(DAYZ_APP_ID).map_err(|e| {
    let (SteamAPIInitError::FailedGeneric(detail)
    | SteamAPIInitError::NoSteamClient(detail)
    | SteamAPIInitError::VersionMismatch(detail)) = &e;
    log::warn!("could not connect to Steam: {e} ({detail})");
    Error::from(match e {
      SteamAPIInitError::VersionMismatch(_) => {
        text!("Steam is out of date. Restart Steam so it can update, then try again.")
      }
      // Steam's library may not reach the Flatpak's Steam from outside its sandbox. Steam downloads mods subscribed to
      // on the Workshop itself, and the launcher finds them in the Flatpak's folder.
      #[cfg(not(windows))]
      _ if crate::steam::only_flatpak_steam() => text!(
        "Steam couldn't be reached. With the Flatpak version of Steam, the launcher may not be able to download mods: subscribe to them in the Steam Workshop instead, then try again."
      ),
      _ => text!("Steam couldn't be reached. Make sure Steam is running and you're signed in, then try again."),
    })
  })
}

/// Whether the Steam client is still running.
fn steam_running() -> bool {
  // SAFETY: takes no arguments and only asks Steam's library whether the client is up, which is safe at any time once
  // it has loaded.
  unsafe { steamworks::sys::SteamAPI_IsSteamRunning() }
}

/// Subscribes to the mods and waits for Steam to finish installing them.
/// Returns `false` if the wait was cancelled.
///
/// For a mod already installed, Steam first checks its files against the Workshop's list and downloads again any that
/// are missing or the wrong size, so this also verifies mods.
fn download(ids: &[u64], cancelled: &AtomicBool, mut report: impl FnMut(&[ModProgress])) -> Result<bool> {
  let client = connect()?;
  let ugc = client.ugc();
  let failed = Arc::new(Mutex::new(HashSet::new()));
  let finished = Arc::new(Mutex::new(HashSet::new()));
  // A mod already on disk is being updated. Steam can still call it installed before it notices the update, so it
  // only counts once Steam reports the download done, the files change or Steam has had time to notice.
  let updating: HashMap<u64, u32> =
    ids.iter().filter_map(|&id| Some((id, ugc.item_install_info(PublishedFileId(id))?.timestamp))).collect();

  let _on_download = client.register_callback({
    let failed = failed.clone();
    let finished = finished.clone();
    move |result: DownloadItemResult| {
      let id = result.published_file_id.0;
      if result.error.is_some() {
        failed.lock().unwrap().insert(id);
      } else {
        finished.lock().unwrap().insert(id);
      }
    }
  });

  for &id in ids {
    let item = PublishedFileId(id);
    let subscribe_failed = failed.clone();
    // Subscribing makes Steam keep the mod up to date from now on.
    ugc.subscribe_item(item, move |result| {
      if result.is_err() {
        subscribe_failed.lock().unwrap().insert(id);
      }
    });
    // High priority puts it ahead of anything else Steam is downloading.
    if !ugc.download_item(item, true) {
      // Otherwise it would wait in the queue for ever.
      log::warn!("Steam did not accept a download request for mod {id}");
      failed.lock().unwrap().insert(id);
    }
  }

  let started = Instant::now();
  let mut last = Vec::new();
  let mut moved = Instant::now();
  let mut steam_checked = Instant::now();
  loop {
    client.run_callbacks();
    let noticing = started.elapsed() < UPDATE_NOTICE_TIMEOUT;

    let progress: Vec<ModProgress> = {
      let failed = failed.lock().unwrap();
      let finished = finished.lock().unwrap();
      ids
        .iter()
        .map(|&id| {
          let item = PublishedFileId(id);
          let (downloaded, total) = ugc.item_download_info(item).unwrap_or_default();
          let mut status = status_of(ugc.item_state(item), failed.contains(&id));
          if status == ModStatus::Installed
            && noticing
            && let Some(&before) = updating.get(&id)
            && !finished.contains(&id)
            && ugc.item_install_info(item).map(|info| info.timestamp) == Some(before)
          {
            status = ModStatus::Queued;
          }
          ModProgress { id, status, downloaded, total }
        })
        .collect()
    };
    if progress != last {
      report(&progress);
      last = progress;
      moved = Instant::now();
    }

    if last.iter().all(|p| p.status == ModStatus::Installed) {
      return Ok(true);
    }
    // A failed mod doesn't stop the others, so trying again only has that one left to download.
    let failures = last.iter().filter(|p| p.status == ModStatus::Failed).count();
    if failures > 0 && last.iter().all(|p| matches!(p.status, ModStatus::Installed | ModStatus::Failed)) {
      return Err(
        text!(
          "Steam couldn't download {failures, plural, one {# mod} other {# mods}}. A mod removed from the Workshop or made private can't be downloaded, and the disk may be full.",
          failures = failures
        )
        .into(),
      );
    }
    if cancelled.load(Ordering::Relaxed) {
      return Ok(false);
    }
    if moved.elapsed() >= STALL_TIMEOUT {
      log::warn!("no mod moved on for {} s", STALL_TIMEOUT.as_secs());
      return Err(
        text!(
          "Steam hasn't moved on with the mods for {minutes} minutes. Check Steam's Downloads page, then try again.",
          minutes = STALL_TIMEOUT.as_secs() / 60
        )
        .into(),
      );
    }
    if steam_checked.elapsed() >= STEAM_CHECK_INTERVAL {
      steam_checked = Instant::now();
      if !steam_running() {
        log::warn!("Steam closed during a download");
        return Err(text!("Steam closed while downloading the mods. Open Steam, then try again.").into());
      }
    }
    std::thread::sleep(POLL_INTERVAL);
  }
}

/// How long Steam gets to confirm the player has unsubscribed.
const UNSUBSCRIBE_TIMEOUT: Duration = Duration::from_secs(30);

/// Unsubscribes from the mods. Steam then removes them from this computer.
fn unsubscribe(ids: &[u64]) -> Result<()> {
  let client = connect()?;
  let ugc = client.ugc();
  let answers = Arc::new(Mutex::new(HashMap::new()));
  for &id in ids {
    let answers = answers.clone();
    ugc.unsubscribe_item(PublishedFileId(id), move |result| {
      if let Err(e) = &result {
        log::warn!("Steam could not unsubscribe from mod {id}: {e}");
      }
      answers.lock().unwrap().insert(id, result.is_ok());
    });
  }

  let deadline = std::time::Instant::now() + UNSUBSCRIBE_TIMEOUT;
  loop {
    client.run_callbacks();
    let answers = answers.lock().unwrap();
    if answers.len() == ids.len() {
      let failures = answers.values().filter(|ok| !**ok).count();
      if failures == 0 {
        return Ok(());
      }
      return Err(
        text!(
          "Steam couldn't unsubscribe you from {failures, plural, one {# mod} other {# mods}}. Try again.",
          failures = failures
        )
        .into(),
      );
    }
    drop(answers);
    if std::time::Instant::now() > deadline {
      return Err(
        text!("Steam didn't answer in time. Make sure Steam is running and you're signed in, then try again.").into(),
      );
    }
    std::thread::sleep(POLL_INTERVAL);
  }
}

/// Linux only: the launcher started again with [`HELPER_ARG`] runs one download and exits, which is what makes
/// Steam let go of DayZ. It reports progress as JSON lines on stdout and stops early once its stdin closes. Started
/// with [`UNSUBSCRIBE_ARG`] it unsubscribes instead.
#[cfg(target_os = "linux")]
pub mod helper {
  use std::io::{BufRead, BufReader, Read, Write};
  use std::process::{Command, Stdio};
  use std::sync::atomic::{AtomicBool, Ordering};
  use std::sync::{Arc, mpsc};

  use serde::{Deserialize, Serialize};

  use super::{ModProgress, POLL_INTERVAL};
  use crate::error::{Error, Result, Text};
  use crate::text;

  /// Starts the launcher as the download helper, followed by the mod ids.
  pub const HELPER_ARG: &str = "--download-mods";
  /// Starts the launcher as a helper that unsubscribes from the mod ids that follow.
  pub const UNSUBSCRIBE_ARG: &str = "--unsubscribe-mods";

  /// What the helper tells the launcher, one per line.
  #[derive(Serialize, Deserialize, Debug, PartialEq)]
  #[serde(rename_all = "camelCase")]
  enum HelperMessage {
    Progress(Vec<ModProgress>),
    /// `true` once every mod is installed, `false` if cancelled.
    Done(bool),
    Failed(Text),
    /// The helper's log lines, sent before it says how it ended, so a problem report holds them.
    Log(Vec<String>),
  }

  /// The launcher's own text passes back as it is, to be translated; anything else as a value in a template.
  fn helper_failure(error: Error) -> Text {
    match error {
      Error::Text(text) => text,
      other => text!("{error}", error = other),
    }
  }

  fn send(out: &mut impl Write, message: &HelperMessage) {
    // Steam's library prints to stdout too, so each message starts on a line of its own.
    let line = serde_json::to_string(message).expect("helper message serialises");
    let _ = writeln!(out, "\n{line}").and_then(|()| out.flush());
  }

  /// Runs a helper if the launcher was started as one, returning its exit code.
  pub fn run_helper() -> Option<i32> {
    let mut args = std::env::args().skip(1);
    let arg = args.next()?;
    if arg != HELPER_ARG && arg != UNSUBSCRIBE_ARG {
      return None;
    }
    let ids: Vec<u64> = args.filter_map(|id| id.parse().ok()).collect();
    let mut out = std::io::stdout();
    if arg == UNSUBSCRIBE_ARG {
      let (message, code) = match super::unsubscribe(&ids) {
        Ok(()) => (HelperMessage::Done(true), 0),
        Err(e) => (HelperMessage::Failed(helper_failure(e)), 1),
      };
      send(&mut out, &HelperMessage::Log(crate::report::recent_lines()));
      send(&mut out, &message);
      return Some(code);
    }
    let cancelled = Arc::new(AtomicBool::new(false));
    std::thread::spawn({
      let cancelled = cancelled.clone();
      // The launcher closes stdin to cancel, and it closes by itself if the launcher goes away.
      move || {
        let _ = std::io::copy(&mut std::io::stdin(), &mut std::io::sink());
        cancelled.store(true, Ordering::SeqCst);
      }
    });
    let outcome =
      super::download(&ids, &cancelled, |progress| send(&mut out, &HelperMessage::Progress(progress.to_vec())));
    let (message, code) = match outcome {
      Ok(finished) => (HelperMessage::Done(finished), 0),
      Err(e) => (HelperMessage::Failed(helper_failure(e)), 1),
    };
    send(&mut out, &HelperMessage::Log(crate::report::recent_lines()));
    send(&mut out, &message);
    Some(code)
  }

  /// Reads the helper's messages until it says how the download ended.
  fn read_outcome(output: impl Read, mut report: impl FnMut(&[ModProgress])) -> Result<bool> {
    for line in BufReader::new(output).lines() {
      match serde_json::from_str(&line?) {
        Ok(HelperMessage::Progress(progress)) => report(&progress),
        Ok(HelperMessage::Done(finished)) => return Ok(finished),
        Ok(HelperMessage::Failed(text)) => return Err(text.into()),
        Ok(HelperMessage::Log(lines)) => lines.into_iter().for_each(crate::report::record_line),
        // Anything Steam printed.
        Err(_) => {}
      }
    }
    Err(text!("The download stopped unexpectedly. Try again.").into())
  }

  /// Runs [`super::download`] in the helper, closing its stdin to cancel.
  pub fn download(ids: &[u64], cancelled: &AtomicBool, report: impl FnMut(&[ModProgress])) -> Result<bool> {
    let mut command = Command::new(std::env::current_exe()?);
    command.arg(HELPER_ARG).args(ids.iter().map(u64::to_string)).stdin(Stdio::piped()).stdout(Stdio::piped());
    let mut child = command.spawn().map_err(|e| text!("The download couldn't be started: {error}", error = e))?;
    let stdout = child.stdout.take().expect("piped stdout");

    let outcome = std::thread::scope(|scope| {
      let stdin = child.stdin.take();
      let (stop, stopped) = mpsc::channel::<()>();
      scope.spawn(move || {
        // Holds stdin open until the player cancels or the download ends.
        while stopped.recv_timeout(POLL_INTERVAL) == Err(mpsc::RecvTimeoutError::Timeout) {
          if cancelled.load(Ordering::Relaxed) {
            break;
          }
        }
        drop(stdin);
      });
      let outcome = read_outcome(stdout, report);
      drop(stop);
      outcome
    });
    let _ = child.wait();
    outcome
  }

  /// Runs [`super::unsubscribe`] in a helper.
  pub fn unsubscribe(ids: &[u64]) -> Result<()> {
    let mut command = Command::new(std::env::current_exe()?);
    command.arg(UNSUBSCRIBE_ARG).args(ids.iter().map(u64::to_string)).stdin(Stdio::null()).stdout(Stdio::piped());
    let mut child = command.spawn().map_err(|e| text!("Steam couldn't be asked: {error}", error = e))?;
    let outcome = read_outcome(child.stdout.take().expect("piped stdout"), |_| {});
    let _ = child.wait();
    outcome.map(|_| ())
  }

  #[cfg(test)]
  mod tests {
    use super::*;
    use crate::workshop::ModStatus;

    #[test]
    fn reads_helper_messages_among_steam_output() {
      let progress = vec![ModProgress { id: 7, status: ModStatus::Downloading, downloaded: 1, total: 2 }];
      let mut output = Vec::new();
      output.extend_from_slice(b"Setting breakpad minidump AppID = 221100");
      send(&mut output, &HelperMessage::Progress(progress.clone()));
      send(&mut output, &HelperMessage::Done(true));
      let mut reported = Vec::new();
      assert!(read_outcome(output.as_slice(), |p| reported.push(p.to_vec())).unwrap());
      assert_eq!(reported, vec![progress]);
    }

    #[test]
    fn reports_a_helper_failure_or_crash() {
      let mut output = Vec::new();
      send(&mut output, &HelperMessage::Failed(text!("Steam couldn't be reached.")));
      assert_eq!(read_outcome(output.as_slice(), |_| {}).unwrap_err().to_string(), "Steam couldn't be reached.");
      assert!(read_outcome(b"Steam crashed\n".as_slice(), |_| {}).is_err());
    }

    #[test]
    fn keeps_the_helpers_log_for_reports() {
      let mut output = Vec::new();
      send(&mut output, &HelperMessage::Log(vec!["WARN Steam did not accept a download request for mod 9".into()]));
      send(&mut output, &HelperMessage::Done(true));
      assert!(read_outcome(output.as_slice(), |_| {}).unwrap());
      assert!(crate::report::recent_lines().iter().any(|line| line.ends_with("for mod 9")));
    }
  }
}

// On Windows closing the connection is enough, so the download runs in the launcher itself.
#[cfg(target_os = "linux")]
use helper::{download as run_download, unsubscribe as run_unsubscribe};
#[cfg(windows)]
use {download as run_download, unsubscribe as run_unsubscribe};

/// Downloads the given mods, reporting progress as it changes. Resolves to
/// `true` once every mod is installed, or `false` if the player cancelled.
#[tauri::command]
pub async fn download_mods(
  downloads: State<'_, Arc<Downloads>>,
  ids: Vec<u64>,
  on_progress: Channel<Vec<ModProgress>>,
) -> Result<bool> {
  let downloads = downloads.inner().clone();
  if downloads.running.swap(true, Ordering::SeqCst) {
    return Err(text!("Mods are already being downloaded.").into());
  }
  downloads.cancelled.store(false, Ordering::SeqCst);

  let worker = downloads.clone();
  let outcome = tauri::async_runtime::spawn_blocking(move || {
    run_download(&ids, &worker.cancelled, |progress| {
      let _ = on_progress.send(progress.to_vec());
    })
  })
  .await;

  downloads.running.store(false, Ordering::SeqCst);
  outcome.map_err(|e| text!("The download stopped unexpectedly: {error}", error = e))?
}

/// Stops waiting for the current download. Steam carries on downloading the
/// mods the player is now subscribed to.
#[tauri::command]
pub fn cancel_mod_download(downloads: State<'_, Arc<Downloads>>) {
  downloads.cancelled.store(true, Ordering::SeqCst);
}

/// Unsubscribes from the mods, so Steam removes them from this computer.
#[tauri::command]
pub async fn unsubscribe_mods(downloads: State<'_, Arc<Downloads>>, ids: Vec<u64>) -> Result<()> {
  let downloads = downloads.inner().clone();
  // One Steam connection at a time.
  if downloads.running.swap(true, Ordering::SeqCst) {
    return Err(text!("Mods are being downloaded. Try again once they've finished.").into());
  }
  let outcome = tauri::async_runtime::spawn_blocking(move || run_unsubscribe(&ids)).await;
  downloads.running.store(false, Ordering::SeqCst);
  outcome.map_err(|e| text!("Unsubscribing stopped unexpectedly: {error}", error = e))?
}

#[cfg(test)]
mod tests {
  use super::*;
  use proptest::prelude::*;

  proptest! {
    #[test]
    fn workshop_flags_agree_with_status(bits in 0u32..64, failed in any::<bool>()) {
      let state = ItemState::from_bits_truncate(bits);
      let status = status_of(state, failed);
      let busy = ItemState::NEEDS_UPDATE | ItemState::DOWNLOADING | ItemState::DOWNLOAD_PENDING;
      prop_assert_eq!(status == ModStatus::Failed, failed);
      prop_assert_eq!(status == ModStatus::Installed, !failed && state.contains(ItemState::INSTALLED) && !state.intersects(busy));
      prop_assert_eq!(status == ModStatus::Downloading, !failed && state.contains(ItemState::DOWNLOADING));
    }
  }

  #[test]
  fn maps_steam_item_state_to_a_status() {
    let subscribed = ItemState::SUBSCRIBED;
    assert_eq!(status_of(ItemState::NONE, false), ModStatus::Queued);
    assert_eq!(status_of(subscribed | ItemState::DOWNLOAD_PENDING, false), ModStatus::Queued);
    assert_eq!(status_of(subscribed | ItemState::DOWNLOADING, false), ModStatus::Downloading);
    assert_eq!(status_of(subscribed | ItemState::INSTALLED, false), ModStatus::Installed);
  }

  #[test]
  fn an_installed_mod_being_updated_is_not_ready() {
    let installed = ItemState::SUBSCRIBED | ItemState::INSTALLED;
    assert_eq!(status_of(installed | ItemState::NEEDS_UPDATE, false), ModStatus::Queued);
    assert_eq!(status_of(installed | ItemState::NEEDS_UPDATE | ItemState::DOWNLOADING, false), ModStatus::Downloading);
  }

  #[test]
  fn a_failed_download_wins_over_any_state() {
    assert_eq!(status_of(ItemState::SUBSCRIBED | ItemState::INSTALLED, true), ModStatus::Failed);
  }

  #[test]
  fn reads_mod_details_from_the_workshop() {
    let details: DetailsResponse = serde_json::from_str(
      r#"{"response": {"publishedfiledetails": [
        {"publishedfileid": "1559212036", "result": 1, "title": " CF ", "time_updated": 1700000000, "file_size": "538560"},
        {"publishedfileid": "2", "result": 1, "file_size": 1024},
        {"publishedfileid": "3", "result": 1, "file_size": "0"},
        {"publishedfileid": "4", "result": 9}
      ]}}"#,
    )
    .unwrap();
    let items: HashMap<u64, WorkshopItem> = details_by_id(details).collect();
    assert_eq!(
      items[&1559212036],
      WorkshopItem { title: Some("CF".into()), time_updated: Some(1700000000), size: Some(538560) }
    );
    assert_eq!(items[&2].size, Some(1024));
    assert_eq!(items[&3].size, None);
    assert!(!items.contains_key(&4));
  }
}
