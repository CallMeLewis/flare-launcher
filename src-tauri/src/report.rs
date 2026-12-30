//! Only fixed event descriptions go into optional, player-reviewed diagnostics.

use std::collections::VecDeque;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::error::Result;
use crate::text;

/// Where reports go: the stats dashboard's Worker, which stores them for its Reports page.
const REPORT_URL: &str = "https://stats.darkzone.dev/api/report";

/// Development aid: `DZSL_REPORT_URL=<url>` sends a debug build's reports elsewhere, such as the dashboard running
/// locally (`http://127.0.0.1:5174/api/report`).
const TEST_URL_VAR: &str = "DZSL_REPORT_URL";

/// How many recent lines to retain in memory, the newest last.
const KEPT_LINES: usize = 30;

/// The longest note a player can add, in characters.
const MAX_NOTE: usize = 1000;

/// What the player was doing when it failed.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Problem {
  /// Joining a server: checking its mods, downloading them or starting DayZ.
  Join,
  /// DayZ didn't open in time after joining.
  SlowStart,
  /// Download mods only, which downloads a server's mods without starting DayZ.
  ModDownload,
  ModUpdate,
  ModVerify,
  Unsubscribe,
  /// Checking for, downloading or installing a launcher update.
  Update,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Report {
  problem: Problem,
  /// Fixed failure category without its arguments.
  error: Option<Value>,
  version: String,
  /// `windows` or `linux`.
  platform: String,
  /// How the launcher was installed: `nsis`, `appimage`, `deb`, `rpm` or `unknown` for a development build.
  install_format: String,
  channel: tauri_plugin_flare_updater::UpdateChannel,
  /// The operating system's name and version.
  system: String,
  /// How Steam was found, or `None` when it wasn't.
  steam: Option<String>,
  dayz_found: bool,
  /// The DayZ version on this computer, such as `1.30.164200`.
  #[serde(default)]
  game_version: Option<String>,
  /// On Linux, `vm.max_map_count` when it's too low for DayZ.
  low_map_count: Option<u64>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  diagnostics: Option<Diagnostics>,
  log: Vec<String>,
}

/// A point-in-time check, only run when the player asks. No paths or account identifiers.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Diagnostics {
  custom_folder: bool,
  steam_api_running: bool,
  game_executable: bool,
  battleye_launcher: bool,
  steam_manifest: bool,
  workshop_folder: bool,
  #[serde(skip_serializing_if = "Option::is_none")]
  proton_prefix: Option<bool>,
}

impl Diagnostics {
  fn check(install: Option<&crate::steam::Install>, custom_folder: bool) -> Self {
    let library = install.and_then(|i| i.dayz_dir.parent()?.parent());
    Self {
      custom_folder,
      steam_api_running: crate::workshop::steam_running(),
      game_executable: install.is_some_and(|i| i.dayz_dir.join("DayZ_x64.exe").is_file()),
      battleye_launcher: install.is_some_and(|i| i.dayz_dir.join("DayZ_BE.exe").is_file()),
      steam_manifest: library.is_some_and(|dir| dir.join("appmanifest_221100.acf").is_file()),
      workshop_folder: install.is_some_and(|i| i.workshop_dir.is_dir()),
      proton_prefix: if cfg!(target_os = "linux") {
        library.map(|dir| dir.join("compatdata/221100/pfx").is_dir())
      } else {
        None
      },
    }
  }
}

/// Keeps the launcher's last few log lines for reports, and prints them in development builds. Nothing is written to
/// disk.
struct Recorder {
  lines: Mutex<VecDeque<String>>,
}

static RECORDER: Recorder = Recorder { lines: Mutex::new(VecDeque::new()) };

impl log::Log for Recorder {
  fn enabled(&self, metadata: &log::Metadata) -> bool {
    metadata.level() <= log::Level::Info
  }

  fn log(&self, record: &log::Record) {
    if !self.enabled(record.metadata()) {
      return;
    }
    if cfg!(debug_assertions) {
      eprintln!("[{} {}] {}", record.level(), record.target(), record.args());
    }
    // Only the launcher's own lines: those from libraries say little about why something failed.
    if record.target().starts_with(env!("CARGO_CRATE_NAME")) {
      record_line(format!("{} {}", record.level(), record.args()));
    }
  }

  fn flush(&self) {}
}

/// Starts keeping log lines. Called once, first thing, so the download helper keeps them too.
pub fn keep_log() {
  if log::set_logger(&RECORDER).is_ok() {
    log::set_max_level(log::LevelFilter::Info);
  }
}

/// Logs panics, which a release build otherwise loses: it has no console, and a panic in a command leaves the interface
/// waiting for an answer that never comes. Only the event category can appear in a report.
pub fn log_panics() {
  let default = std::panic::take_hook();
  std::panic::set_hook(Box::new(move |info| {
    let message = info
      .payload()
      .downcast_ref::<&str>()
      .copied()
      .or_else(|| info.payload().downcast_ref::<String>().map(String::as_str))
      .unwrap_or("unknown cause");
    match info.location() {
      Some(at) => log::error!("Panicked at {}:{}: {message}", at.file(), at.line()),
      None => log::error!("Panicked: {message}"),
    }
    default(info);
  }));
}

/// The longest interface error kept, in characters: enough for the error and the first few components it passed through.
const MAX_INTERFACE_ERROR: usize = 600;

/// Logs an error the interface couldn't recover from. Its details stay local.
#[tauri::command]
pub fn log_interface_error(message: String) {
  let message: String = message.chars().take(MAX_INTERFACE_ERROR).collect();
  log::error!("Interface error: {message}");
}

/// Adds a line to those kept, such as one the download helper passed back.
pub fn record_line(line: String) {
  let mut lines = RECORDER.lines.lock().unwrap();
  if lines.len() == KEPT_LINES {
    lines.pop_front();
  }
  lines.push_back(line);
}

/// The log lines kept so far, oldest first.
pub fn recent_lines() -> Vec<String> {
  RECORDER.lines.lock().unwrap().iter().cloned().collect()
}

// Keep several previews so overlapping preparations never replace the snapshot being sent.
static PREVIEWS: Mutex<VecDeque<Report>> = Mutex::new(VecDeque::new());

/// Builds the report for a failure, for the player to look over before sending.
#[tauri::command]
pub async fn prepare_report(
  app: AppHandle,
  problem: Problem,
  error: Option<Value>,
  dayz_dir: Option<String>,
  include_logs: bool,
) -> Report {
  let install = crate::steam::locate(dayz_dir.as_deref());
  let report = Report {
    problem,
    error: error.as_ref().map(safe_error),
    version: app.package_info().version.to_string(),
    platform: std::env::consts::OS.to_string(),
    install_format: tauri_plugin_flare_updater::install_format().to_string(),
    channel: app.state::<tauri_plugin_flare_updater::Updater>().channel(&app),
    system: system_name(),
    steam: crate::steam::steam_kind(install.as_ref()).map(String::from),
    dayz_found: install.is_some(),
    game_version: install.as_ref().and_then(|install| crate::steam::game_version(&install.dayz_dir)),
    low_map_count: crate::launch::low_map_count(),
    diagnostics: include_logs
      .then(|| Diagnostics::check(install.as_ref(), dayz_dir.as_deref().is_some_and(|d| !d.trim().is_empty()))),
    log: if include_logs { recent_lines().iter().filter_map(|line| diagnostic_event(line)).collect() } else { vec![] },
  };
  let mut previews = PREVIEWS.lock().unwrap();
  previews.push_front(report.clone());
  previews.truncate(4);
  report
}

fn matches_preview(previews: &VecDeque<Report>, report: &Report, note: &str) -> bool {
  note.chars().count() <= MAX_NOTE && previews.contains(report)
}

/// Sends a report the player has looked over, with their note.
#[tauri::command]
pub async fn send_report(http: tauri::State<'_, reqwest::Client>, report: Report, note: String) -> Result<()> {
  if !matches_preview(&PREVIEWS.lock().unwrap(), &report, &note) {
    return Err(text!("Reopen the report and review it again.").into());
  }
  let url = cfg!(debug_assertions).then(|| std::env::var(TEST_URL_VAR).ok()).flatten();
  let failed = |error: String| text!("The report couldn't be sent: {error}", error = error);
  let response = http
    .post(url.as_deref().unwrap_or(REPORT_URL))
    .json(&serde_json::json!({ "report": report, "note": note }))
    .send()
    .await
    .map_err(|e| failed(e.to_string()))?;
  if !response.status().is_success() {
    return Err(failed(response.status().to_string()).into());
  }
  Ok(())
}

fn system_name() -> String {
  // No host name, custom kernel suffix or arbitrary OS release text.
  let version = sysinfo::System::os_version().unwrap_or_default();
  let number: String = version.chars().take_while(|c| c.is_ascii_digit() || *c == '.').take(16).collect();
  format!("{} {number}", std::env::consts::OS).trim_end().to_string()
}

fn safe_error(value: &Value) -> Value {
  let message = value.get("message").and_then(Value::as_str).or_else(|| value.as_str()).unwrap_or_default();
  let categories = [
    ("Couldn't reach the update server", "Update server unavailable"),
    ("No beta release has been published", "Beta release unavailable"),
    ("No release has been published", "Release unavailable"),
    ("The update failed a security check", "Update verification failed"),
    ("The update failed:", "Update failed"),
    ("Steam Flatpak failed", "Steam Flatpak launch failed"),
    ("The launch command failed", "Launch command failed"),
    ("Steam wasn't found", "Steam installation unavailable"),
    ("Steam didn't answer", "Steam timeout"),
    ("Steam hasn't moved", "Workshop download stalled"),
    ("Steam is out of date", "Steam update required"),
    ("Steam stopped responding", "Workshop unsubscribe timeout"),
    ("Steam couldn't be asked", "Steam request failed"),
    ("Steam couldn't be opened", "Steam startup failed"),
    ("The download stopped", "Workshop download interrupted"),
    ("The download couldn't be started", "Workshop download startup failed"),
    ("Unsubscribing stopped", "Workshop unsubscribe interrupted"),
    ("{missing, plural", "Required mods missing"),
    ("{folder} in the DayZ", "Mod link conflict"),
    ("Steam couldn't download", "Workshop download failed"),
    ("Steam couldn't be reached", "Steam unavailable"),
    ("Steam closed", "Steam closed"),
    ("Steam couldn't unsubscribe", "Workshop unsubscribe failed"),
    ("DayZ couldn't be started", "Game launch failed"),
    ("DayZ wasn't found", "Game installation unavailable"),
    ("The launcher couldn't make", "Mod directory unavailable"),
    ("A required mod has no Workshop ID", "Missing Workshop ID"),
    ("That server is no longer", "Server unavailable"),
  ];
  Value::from(
    categories
      .into_iter()
      .find_map(|(prefix, label)| message.starts_with(prefix).then_some(label))
      .unwrap_or("Other error"),
  )
}

// Raw messages may contain paths, account numbers or third-party text. Never interpolate them.
fn diagnostic_event(line: &str) -> Option<String> {
  if let Some(code) = line.strip_prefix("WARN Game command exit code ") {
    return code.parse::<i32>().ok().map(|n| format!("Launch command exit code {n}"));
  }
  event_name(line).map(String::from)
}

fn event_name(line: &str) -> Option<&'static str> {
  const EVENTS: &[(&str, &str)] = &[
    ("INFO Game command started", "Launch command started"),
    ("INFO Game detected", "DayZ detected"),
    ("WARN Game command could not start", "Launch command could not start"),
    ("WARN Game command terminated", "Launch command terminated without an exit code"),
    ("WARN Game start timed out: command succeeded", "No DayZ after 90s (command exited successfully)"),
    ("WARN Game start timed out: command still running", "No DayZ after 90s (command still running)"),
    ("WARN Game start timed out: status unavailable", "No DayZ after 90s (command status unknown)"),
    ("WARN Steam download failed for mod ", "Workshop download failed"),
    ("WARN Steam subscription failed for mod ", "Workshop subscription failed"),
    ("WARN could not create ", "Mod directory creation failed"),
    ("WARN could not replace ", "Mod link replacement failed"),
    ("WARN could not link ", "Mod link creation failed"),
    ("WARN could not read the DayZ version", "Game version unavailable"),
    ("WARN could not connect to Steam", "Steam connection failed"),
    ("WARN could not check the Workshop", "Workshop check failed"),
    ("WARN could not look up subscribed mods", "Subscription lookup failed"),
    ("WARN Steam did not accept", "Download request declined"),
    ("WARN no mod moved", "Download stalled"),
    ("WARN Steam closed", "Steam closed"),
    ("WARN Steam could not unsubscribe", "Unsubscribe failed"),
    ("WARN server list:", "Server list request failed"),
    ("ERROR Panicked", "Launcher error"),
    ("ERROR Interface error:", "Interface error"),
    ("INFO Discord status stopped:", "Discord connection closed"),
  ];
  EVENTS.iter().find_map(|(prefix, label)| line.starts_with(prefix).then_some(*label))
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn only_accepts_previewed_reports_and_bounded_notes() {
    let mut report = Report {
      problem: Problem::Join,
      error: None,
      version: "1.0".into(),
      platform: "linux".into(),
      install_format: "deb".into(),
      channel: tauri_plugin_flare_updater::UpdateChannel::Stable,
      system: "linux".into(),
      steam: None,
      dayz_found: false,
      game_version: None,
      low_map_count: None,
      diagnostics: None,
      log: vec![],
    };
    assert!(!matches_preview(&VecDeque::new(), &report, ""));
    let previews = VecDeque::from([report.clone()]);
    assert!(matches_preview(&previews, &report, &"é".repeat(MAX_NOTE)));
    assert!(!matches_preview(&previews, &report, &"é".repeat(MAX_NOTE + 1)));
    assert!(serde_json::to_value(&report).unwrap().get("diagnostics").is_none());
    report.diagnostics = Some(Diagnostics {
      custom_folder: true,
      steam_api_running: false,
      game_executable: true,
      battleye_launcher: false,
      steam_manifest: true,
      workshop_folder: false,
      proton_prefix: Some(false),
    });
    assert!(!matches_preview(&previews, &report, ""));
    report.diagnostics = None;
    report.log.push("unreviewed event".into());
    assert!(!matches_preview(&previews, &report, ""));
    report.log.clear();
    report.error = Some(Value::from("unreviewed error"));
    assert!(!matches_preview(&previews, &report, ""));
  }

  #[test]
  fn excludes_free_text_and_unrecognised_events() {
    let private = "D:/Alex/DayZ 192.0.2.1:2302 private.example -password=test 76561197960265728";
    assert_eq!(event_name(&format!("WARN could not link {private}")), Some("Mod link creation failed"));
    assert_eq!(event_name(private), None);
    assert_eq!(diagnostic_event("WARN Game command exit code 17").as_deref(), Some("Launch command exit code 17"));
    assert_eq!(diagnostic_event(&format!("WARN Game command exit code 17 {private}")), None);
    assert_eq!(safe_error(&Value::from(format!("Steam Flatpak failed {private}"))), "Steam Flatpak launch failed");
    assert_eq!(
      diagnostic_event(&format!("WARN Steam subscription failed for mod {private}")).as_deref(),
      Some("Workshop subscription failed")
    );
    assert_eq!(
      safe_error(
        &serde_json::json!({"message":"DayZ couldn't be started: {error}","values":{"error":private},"extra":private})
      ),
      "Game launch failed"
    );
    assert_eq!(safe_error(&Value::from(private)), "Other error");
  }

  #[test]
  fn keeps_only_the_last_lines() {
    for i in 0..KEPT_LINES + 5 {
      record_line(format!("line {i}"));
    }
    let lines = recent_lines();
    assert_eq!(lines.len(), KEPT_LINES);
    // Other tests may add a line of their own meanwhile.
    assert!(lines.contains(&format!("line {}", KEPT_LINES + 4)));
    assert!(!lines.contains(&"line 0".to_string()));
  }
}
