//! Compares the mods on this computer with a server's copies, through the hash DayZ gives a mod's files.
//!
//! A server reports the hash of each of its mods in its rules. When the copy on this computer hashes differently, the
//! two are different versions: usually the mod was updated on the Workshop and the server hasn't restarted since.
//!
//! One exception: a Linux server can hold the same PBO twice, with names that differ only in capitals, as when files
//! are renamed to lowercase and a later update writes the original names again. That changes the hash but not the
//! mod, so a server hash that matches this computer's PBOs with some counted twice is the same version.
//!
//! Every PBO ends with a SHA-1 of itself. A mod's hash is a SHA-1 of those, sorted and written in lowercase hex, cut
//! down to 32 bits with the RS hash.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::net::SocketAddr;
use std::path::Path;

use sha1::{Digest, Sha1};

use crate::servers::{Mod, ServerCache};

/// The folders of a mod that hold its PBOs. Only their top level counts.
const DATA_DIRS: [&str; 3] = ["dta", "addons", "bin"];

/// The hashes of the PBOs in `mod_dir`, which make up its hash. `None` when its files can't be read.
fn pbo_hashes(mod_dir: &Path) -> Option<Vec<[u8; 20]>> {
  let mut pbo_hashes = Vec::new();
  for dir in std::fs::read_dir(mod_dir).ok()?.flatten() {
    // Mods name the folder `addons` or `Addons`, which matters on Linux.
    let name = dir.file_name();
    if !DATA_DIRS.iter().any(|data| name.to_string_lossy().eq_ignore_ascii_case(data)) {
      continue;
    }
    for file in std::fs::read_dir(dir.path()).ok()?.flatten() {
      let path = file.path();
      if path.is_file() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("pbo")) {
        pbo_hashes.push(pbo_hash(&path)?);
      }
    }
  }
  Some(pbo_hashes)
}

/// The most PBOs a mod can have for [`same_version`] to look for ones the server has twice. Every combination is
/// tried, so this keeps it to a few thousand hashes; a mod with more PBOs only matches exactly.
const MAX_DOUBLED_SEARCH: usize = 12;

/// Whether a server's hash is for the same files as `pbo_hashes`, this computer's copy of a mod: exactly, or with some
/// of them twice.
fn same_version(pbo_hashes: &[[u8; 20]], server: u32) -> bool {
  if short_hash(&full_hash(pbo_hashes.to_vec())) == server {
    return true;
  }
  if pbo_hashes.is_empty() || pbo_hashes.len() > MAX_DOUBLED_SEARCH {
    return false;
  }
  // Each bit of `twice` doubles one PBO.
  (1..1usize << pbo_hashes.len()).any(|twice| {
    let doubled = pbo_hashes.iter().enumerate().filter(|(i, _)| twice & (1 << i) != 0).map(|(_, hash)| *hash);
    short_hash(&full_hash(pbo_hashes.iter().copied().chain(doubled).collect())) == server
  })
}

/// The SHA-1 a PBO ends with.
fn pbo_hash(path: &Path) -> Option<[u8; 20]> {
  let mut file = File::open(path).ok()?;
  file.seek(SeekFrom::End(-20)).ok()?;
  let mut hash = [0; 20];
  file.read_exact(&mut hash).ok()?;
  Some(hash)
}

fn hex(bytes: &[u8]) -> String {
  bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn full_hash(mut pbo_hashes: Vec<[u8; 20]>) -> [u8; 20] {
  pbo_hashes.sort_unstable();
  let mut sha = Sha1::new();
  for hash in &pbo_hashes {
    sha.update(hex(hash));
  }
  sha.finalize().into()
}

/// The RS hash of the full hash in hex, after a byte giving its length.
fn short_hash(full: &[u8; 20]) -> u32 {
  let text = hex(full);
  let (mut hash, mut a) = (0u32, 378_551u32);
  for byte in std::iter::once(text.len() as u8).chain(text.bytes()) {
    hash = hash.wrapping_mul(a).wrapping_add(byte.into());
    a = a.wrapping_mul(63_689);
  }
  hash
}

/// A mod the server runs a different version of than this computer.
#[derive(serde::Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DifferingMod {
  pub id: u64,
  /// When the Workshop's copy was published, to tell how long the server has gone without it. `None` when the
  /// Workshop can't be reached.
  pub updated_at: Option<u64>,
}

/// What asking a server about its mods found.
#[derive(serde::Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ServerModCheck {
  /// The mods the server runs now, in its load order. `None` when it didn't answer.
  pub mods: Option<Vec<Mod>>,
  /// Of its mods installed on this computer, those the server runs a different version of.
  pub differing: Vec<DifferingMod>,
  /// Installed mods whose files could not be compared with the server.
  pub unreadable: Vec<u64>,
}

/// Asks a server which mods it runs, and which of those installed here it runs a different version of, in one query.
/// What it says replaces the mods the server list gave, which can be a few minutes behind a server that has just
/// changed them, so joining loads the ones it runs now. No differing mods when DayZ isn't found or the server doesn't
/// answer, so nothing is flagged that can't be checked.
#[tauri::command]
pub async fn check_server_mods(
  http: tauri::State<'_, reqwest::Client>,
  cache: tauri::State<'_, ServerCache>,
  dayz_dir: Option<String>,
  server_id: String,
) -> Result<ServerModCheck, ()> {
  // A server's id is its query address.
  let Ok(addr) = server_id.parse::<SocketAddr>() else { return Ok(ServerModCheck::default()) };
  let Some(answer) = crate::query::a2s_mods_with_hashes(addr).await else { return Ok(ServerModCheck::default()) };
  let hashes: HashMap<u64, u32> = answer.iter().map(|(m, hash)| (m.steam_workshop_id, *hash)).collect();
  let mods: Vec<Mod> = answer.into_iter().map(|(m, _)| m).collect();
  cache.set_mods(&server_id, &mods);
  let (differing, unreadable) = compare_installed(dayz_dir, hashes).await;
  let updated = if differing.is_empty() {
    HashMap::new()
  } else {
    crate::workshop::latest_update_times(&http, &differing).await.unwrap_or_default()
  };
  let differing = differing.into_iter().map(|id| DifferingMod { id, updated_at: updated.get(&id).copied() }).collect();
  Ok(ServerModCheck { mods: Some(mods), differing, unreadable })
}

/// A read error is neither a match nor evidence that the versions differ.
async fn compare_installed(dayz_dir: Option<String>, server: HashMap<u64, u32>) -> (Vec<u64>, Vec<u64>) {
  let ids: Vec<_> = server.keys().copied().collect();
  tokio::task::spawn_blocking(move || {
    let Some(install) = crate::steam::locate(dayz_dir.as_deref()) else {
      return (vec![], server.into_keys().collect());
    };
    let mut differing = Vec::new();
    let mut unreadable = Vec::new();
    for (id, theirs) in server {
      if !install.is_mod_installed(id) {
        continue;
      }
      match pbo_hashes(&install.mod_dir(id)) {
        None => unreadable.push(id),
        Some(pbos) if !same_version(&pbos, theirs) => differing.push(id),
        Some(_) => {}
      }
    }
    differing.sort_unstable();
    (differing, unreadable)
  })
  .await
  .unwrap_or_else(|_| (vec![], ids))
}

#[cfg(test)]
mod tests {
  use super::*;
  use proptest::prelude::*;

  proptest! {
    #[test]
    fn version_is_independent_of_pbo_order(hashes in prop::collection::vec(any::<[u8; 20]>(), 0..32), offset in 0..32usize) {
      let mut rotated = hashes.clone();
      if !hashes.is_empty() {
        rotated.rotate_left(offset % hashes.len());
      }
      prop_assert_eq!(full_hash(hashes), full_hash(rotated));
    }
  }

  #[tokio::test]
  async fn missing_install_cannot_confirm_a_version() {
    let missing = std::env::temp_dir().join("flare-missing-install-fixture");
    let (differing, unreadable) =
      compare_installed(Some(missing.to_string_lossy().into_owned()), HashMap::from([(42, 1)])).await;
    assert!(differing.is_empty());
    assert_eq!(unreadable, [42]);
  }

  /// The hash of the mod in `mod_dir`, as a server reports it.
  fn mod_hash(mod_dir: &Path) -> Option<u32> {
    Some(short_hash(&full_hash(pbo_hashes(mod_dir)?)))
  }

  #[test]
  fn hashes_a_mod_without_pbos_as_servers_do() {
    // What servers report for a mod folder with nothing in it.
    assert_eq!(short_hash(&full_hash(Vec::new())), 0x11FD_D19C);
  }

  #[test]
  fn counts_pbos_the_server_has_twice_as_the_same_version() {
    let pbos = [[1; 20], [2; 20], [3; 20]];
    assert!(same_version(&pbos, short_hash(&full_hash(pbos.to_vec()))));
    // As on a Linux server holding both `gui.pbo` and `GUI.pbo`.
    assert!(same_version(&pbos, short_hash(&full_hash(vec![[1; 20], [2; 20], [2; 20], [3; 20]]))));
    assert!(same_version(&pbos, short_hash(&full_hash([pbos, pbos].concat()))));
    // A missing PBO or another one is a different version.
    assert!(!same_version(&pbos, short_hash(&full_hash(vec![[1; 20], [2; 20]]))));
    assert!(!same_version(&pbos, short_hash(&full_hash(vec![[1; 20], [2; 20], [3; 20], [4; 20]]))));
  }

  #[test]
  fn only_matches_exactly_for_mods_with_many_pbos() {
    let pbos: Vec<[u8; 20]> = (0..=MAX_DOUBLED_SEARCH as u8).map(|i| [i; 20]).collect();
    let doubled = [pbos.clone(), vec![[0; 20]]].concat();
    assert!(same_version(&pbos, short_hash(&full_hash(pbos.clone()))));
    assert!(!same_version(&pbos, short_hash(&full_hash(doubled))));
  }

  #[test]
  fn hashes_the_pbos_in_any_order() {
    assert_eq!(short_hash(&full_hash(vec![[1; 20], [0; 20]])), 0x33E4_37AE);
    assert_eq!(full_hash(vec![[0; 20], [1; 20]]), full_hash(vec![[1; 20], [0; 20]]));
  }

  /// For each mod installed here that busy servers run, how many servers report the same hash. A mod no server
  /// matches is most likely hashed differently from DayZ.
  #[tokio::test]
  #[ignore = "needs DayZ, Workshop mods and network access"]
  async fn installed_mods_hash_as_busy_servers_report() {
    let install = crate::steam::locate(None).expect("DayZ wasn't found");
    let installed: std::collections::HashSet<u64> = std::fs::read_dir(&install.workshop_dir)
      .unwrap()
      .flatten()
      .filter_map(|entry| entry.file_name().to_str()?.parse().ok())
      .collect();
    let local: HashMap<u64, u32> =
      installed.iter().filter_map(|&id| Some((id, mod_hash(&install.mod_dir(id))?))).collect();
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let servers = crate::servers::own_list(&http, &crate::servers::OwnCache::default()).await.unwrap();
    let mut busy: Vec<_> = servers
      .values()
      .filter(|s| s.row.players > 0 && s.mods.iter().any(|m| local.contains_key(&m.steam_workshop_id)))
      .collect();
    busy.sort_by_key(|s| std::cmp::Reverse(s.row.players));
    let mut tally: HashMap<u64, (u32, u32)> = HashMap::new();
    let queries = futures::future::join_all(busy.iter().take(80).map(|s| {
      let addr: SocketAddr = format!("{}:{}", s.row.ip, s.row.query_port).parse().unwrap();
      crate::query::a2s_mods_with_hashes(addr)
    }))
    .await;
    for mods in queries.into_iter().flatten() {
      for (id, theirs) in mods.into_iter().map(|(m, hash)| (m.steam_workshop_id, hash)) {
        if let Some(ours) = local.get(&id) {
          let entry = tally.entry(id).or_default();
          if *ours == theirs { entry.0 += 1 } else { entry.1 += 1 }
        }
      }
    }
    let mut rows: Vec<_> = tally.into_iter().collect();
    rows.sort_by_key(|(_, (same, differ))| (*same, std::cmp::Reverse(*differ)));
    for (id, (same, differ)) in &rows {
      println!("{id:>12}  same {same:>3}  differ {differ:>3}");
    }
  }

  #[test]
  fn reads_the_pbos_from_the_data_folders() {
    let dir = std::env::temp_dir().join(format!("flare-mod-hash-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(dir.join("Addons")).unwrap();
    std::fs::create_dir_all(dir.join("keys")).unwrap();
    std::fs::write(dir.join("Addons").join("a.pbo"), [[7u8; 4].as_slice(), &[1; 20]].concat()).unwrap();
    std::fs::write(dir.join("Addons").join("b.PBO"), [0u8; 20]).unwrap();
    std::fs::write(dir.join("Addons").join("a.pbo.author.bisign"), [9u8; 40]).unwrap();
    std::fs::write(dir.join("keys").join("c.pbo"), [9u8; 20]).unwrap();
    let hash = mod_hash(&dir);
    std::fs::remove_dir_all(&dir).unwrap();
    assert_eq!(hash, Some(0x33E4_37AE));
  }
}
