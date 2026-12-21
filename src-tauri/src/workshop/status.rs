#[derive(Clone, Copy, Debug, PartialEq)]
#[cfg_attr(not(kani), derive(serde::Serialize, serde::Deserialize), serde(rename_all = "camelCase"))]
pub enum ModStatus {
  Queued,
  Downloading,
  Installed,
  Failed,
}

pub(super) fn classify(installed: bool, updating: bool, downloading: bool, failed: bool) -> ModStatus {
  if failed {
    ModStatus::Failed
  } else if downloading {
    ModStatus::Downloading
  } else if installed && !updating {
    ModStatus::Installed
  } else {
    ModStatus::Queued
  }
}
