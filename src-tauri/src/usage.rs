use std::time::Duration;
use tauri::Manager;

// Keep the webview offline. Never follow a redirect with a deletion credential.
#[tauri::command]
pub async fn send_usage(app: tauri::AppHandle, mut entry: serde_json::Value) -> Result<(), ()> {
  let url = if cfg!(debug_assertions) {
    std::env::var("FLARE_USAGE_TEST_URL").map_err(|_| ())?
  } else {
    "https://stats.darkzone.dev/api/usage".into()
  };
  if entry["kind"] == "active" {
    entry["platform"] = std::env::consts::OS.into();
    entry["version"] = app.package_info().version.to_string().into();
    entry["channel"] = serde_json::json!(app.state::<tauri_plugin_flare_updater::Updater>().channel(&app));
  }
  let client = reqwest::Client::builder()
    .redirect(reqwest::redirect::Policy::none())
    .timeout(Duration::from_secs(5))
    .build()
    .map_err(|_| ())?;
  let response = client.post(url).json(&entry).send().await.map_err(|_| ())?;
  if response.status() == reqwest::StatusCode::NO_CONTENT { Ok(()) } else { Err(()) }
}
