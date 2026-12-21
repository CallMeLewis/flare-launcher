use serde_json::Value;
use std::{collections::BTreeSet, net::SocketAddrV4};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

fn endpoint(value: &Value) -> Option<SocketAddrV4> {
  if let Some(text) = value.as_str() {
    return text.parse().ok();
  }
  let value = value.get("endpoint").unwrap_or(value);
  Some(SocketAddrV4::new(value.get("ip")?.as_str()?.parse().ok()?, value.get("port")?.as_u64()?.try_into().ok()?))
}

// Only the favourite endpoints leave this command. DZSA settings can include passwords.
fn favourites(bytes: &[u8]) -> Result<BTreeSet<SocketAddrV4>, ()> {
  let settings: Value = serde_json::from_slice(bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes)).map_err(|_| ())?;
  let mut ids = BTreeSet::new();
  let mut add = |key: &str, value: &Value| {
    if let Some(addr) = endpoint(value).or_else(|| key.parse().ok())
      && addr.port() != 0
      && value != false
    {
      ids.insert(addr);
    }
  };
  match settings.get("favourites").or_else(|| settings.get("favorites")) {
    Some(Value::Object(entries)) => {
      for (key, value) in entries {
        add(key, value);
      }
    }
    Some(Value::Array(entries)) => {
      for value in entries {
        add("", value);
      }
    }
    _ => return Err(()),
  }
  Ok(ids)
}

#[tauri::command]
pub async fn import_dzsa(app: tauri::AppHandle) -> Result<Option<Vec<String>>, ()> {
  let mut picker = app.dialog().file().add_filter("DZSA settings.json", &["json"]).set_file_name("settings.json");
  if let Ok(dir) = app.path().local_data_dir() {
    let data = dir.join("DZSALauncher/data");
    if data.is_dir() {
      picker = picker.set_directory(data);
    }
  }
  let Some(file) = picker.blocking_pick_file() else { return Ok(None) };
  let path = file.into_path().map_err(|_| ())?;
  let info = std::fs::metadata(&path).map_err(|_| ())?;
  if !info.is_file() || info.len() > 4_194_304 {
    return Err(());
  }
  let ids = favourites(&std::fs::read(path).map_err(|_| ())?)?;
  Ok(Some(ids.into_iter().map(|addr| addr.to_string()).collect()))
}

#[tauri::command]
pub async fn server_notification(app: tauri::AppHandle, title: String, name: String) -> Result<(), ()> {
  app.notification().builder().title(title).body(name).show().map_err(|_| ())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn reads_only_favourite_addresses() {
    let ids = favourites(br#"{"favourites":{"192.0.2.1:2303":true,"other":{"endpoint":{"ip":"192.0.2.1","port":2303}},"bad":"not an address","192.0.2.2:0":true},"latestjoined":["192.0.2.3:2303"]}"#).unwrap();
    assert_eq!(ids, BTreeSet::from(["192.0.2.1:2303".parse().unwrap()]));
    assert!(favourites(br#"{"favourites":{}}"#).unwrap().is_empty());
    assert!(favourites(br#"{"latestjoined":[]}"#).is_err());
    assert_eq!(favourites(br#"{"favorites":["192.0.2.1:2303",{"ip":"192.0.2.2","port":2303}]}"#).unwrap().len(), 2);
  }
}
