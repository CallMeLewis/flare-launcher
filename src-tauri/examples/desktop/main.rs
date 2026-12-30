//! Isolated test host. No production commands, Steam client, update feed or single-instance plugin.
use serde_json::{Value, json};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::SeqCst};
use tauri::ipc::Channel;

const ID: &str = "192.0.2.1:27016";
static QUERY_COUNT: AtomicUsize = AtomicUsize::new(0);
static SIGNED_IN: AtomicBool = AtomicBool::new(true);
// 0: Workshop unavailable, 1: three pending, 2: single update complete, 3: bulk complete.
static MOD_STAGE: AtomicUsize = AtomicUsize::new(0);
static CANCELLED: AtomicBool = AtomicBool::new(false);
static ATTEMPTS: AtomicUsize = AtomicUsize::new(0);
static VERIFIED: AtomicBool = AtomicBool::new(false);
static CONFIRMED: AtomicBool = AtomicBool::new(false);
static INSTALLED: AtomicBool = AtomicBool::new(false);
static LAUNCHES: AtomicUsize = AtomicUsize::new(0);

#[tauri::command]
async fn download_mods(ids: Vec<u64>, on_progress: Channel<Value>) -> Result<bool, String> {
  match MOD_STAGE.load(SeqCst) {
    1 if ids == [43] => {
      MOD_STAGE.store(2, SeqCst);
      return Ok(true);
    }
    2 if ids == [44, 45] => {
      MOD_STAGE.store(3, SeqCst);
      return Ok(true);
    }
    _ => {}
  }
  if ids != [42] {
    return Err(format!("unexpected download {ids:?}"));
  }
  let first = ATTEMPTS.fetch_add(1, SeqCst) == 0;
  on_progress.send(json!([{"id":42,"status":"downloading","downloaded":50,"total":100}])).unwrap();
  if first {
    while !CANCELLED.load(SeqCst) {
      tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }
    // Simulate Steam finishing just as the cancel command arrives.
    return Ok(true);
  }
  INSTALLED.store(true, SeqCst);
  Ok(true)
}

#[tauri::command]
fn cancel_mod_download() {
  CANCELLED.store(true, SeqCst);
}

#[tauri::command]
fn launch(request: Value) -> Result<bool, String> {
  let previous = LAUNCHES.fetch_add(1, SeqCst);
  if previous == 1 && request["profileName"] != "Fixture Player" {
    return Err("profile not restored after reload".into());
  }
  if previous == 1 && request["password"] != "fixture-password" {
    return Err("saved server password was not passed to DayZ".into());
  }
  if request["extraArgs"].as_str().is_some_and(|args| args.contains("password")) {
    return Err("password appeared in extra parameters".into());
  }
  if request["serverId"] != ID || !INSTALLED.load(SeqCst) {
    return Err(format!("unexpected launch {request}"));
  }
  Ok(previous == 0)
}

#[tauri::command]
fn step(label: String) {
  println!("Checking {label}");
}

#[tauri::command]
fn finish(error: Option<String>) {
  if let Some(message) = error {
    eprintln!("Desktop fixture failed: {message}");
    std::process::exit(1);
  }
  if MOD_STAGE.load(SeqCst) != 3 || LAUNCHES.load(SeqCst) != 2 || ATTEMPTS.load(SeqCst) != 2 || !CANCELLED.load(SeqCst)
  {
    eprintln!("Unexpected launch or download count");
    std::process::exit(1);
  }
  println!("Desktop fixture passed");
  std::process::exit(0);
}

fn main() {
  let context = tauri::generate_context!();
  assert_eq!(context.config().identifier, "dev.flare.desktop-fixture", "Run pnpm test:desktop");
  assert!(context.config().build.dev_url.is_none());
  std::thread::spawn(|| {
    std::thread::sleep(std::time::Duration::from_secs(45));
    finish(Some("window timed out".into()));
  });
  let commands: Box<dyn Fn(tauri::ipc::Invoke<tauri::Wry>) -> bool + Send + Sync> =
    Box::new(tauri::generate_handler![download_mods, cancel_mod_download, launch, step, finish]);
  tauri::Builder::default()
    .plugin(tauri::plugin::Builder::<tauri::Wry>::new("flare-updater").invoke_handler(|invoke| {
      invoke.resolver.resolve(json!({"state":"unsupported"}));
      true
    }).build())
    .invoke_handler(move |invoke| {
      if matches!(invoke.message.command(), "ping_servers" | "check_server_mods" | "find_server" | "query_servers") {
        QUERY_COUNT.fetch_add(1, SeqCst);
      }
      let answer = match invoke.message.command() {
        "query_count" => json!(QUERY_COUNT.load(SeqCst)),
        "offline_policy" => json!(include_str!("../../../PRIVACY.md")),
        "steam_running" => json!(true),
        "saved_password" => json!("fixture-password"),
        "set_discord_presence" => {
          if matches!(invoke.message.payload(), tauri::ipc::InvokeBody::Json(data) if data["enabled"] == true) {
            finish(Some("Discord activity enabled without consent".into()));
          }
          Value::Null
        }
        "sign_out" => { SIGNED_IN.store(false, SeqCst); Value::Null },
        "sign_in" => { SIGNED_IN.store(true, SeqCst); Value::Null },
        "subscription_session" if !SIGNED_IN.load(SeqCst) => Value::Null,
        "prepare_report" => {
          let logs = matches!(invoke.message.payload(), tauri::ipc::InvokeBody::Json(data) if data["includeLogs"] == true);
          let mut report = json!({"problem":"join","version":"fixture","platform":"windows","system":"windows 11",
            "log":if logs {vec!["Steam closed"]} else {vec![]}});
          if logs { report["diagnostics"] = json!({"gameExecutable":true}); }
          report
        }
        "send_report" => { finish(Some("Report sent without consent".into())); return true; }
        "population" => json!([[std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_secs()/3600, 27]]),
        "import_dzsa" => json!([ID]),
        "server_notification" => Value::Null,
        "fetch_servers" => json!({"servers":[{
          "id":ID,"name":"Fixture Island","ip":"192.0.2.1","queryPort":27016,"gamePort":2302,
          "players":12,"maxPlayers":60,"map":"enoch","time":"12:00","timeAcceleration":null,
          "password":LAUNCHES.load(SeqCst) > 0,"firstPersonOnly":false,"official":false,"verified":false,"battlEye":true,
          "country":"GB","version":"1.30","modCount":1,"mods":[0]
        }],"modNames":["Fixture Gear"],"modIds":[42]}),
        "server_mods" => json!([{"name":"Fixture Gear","steamWorkshopId":42}]),
        "check_server_mods" if CONFIRMED.load(SeqCst) => json!({"mods":[{"name":"Fixture Gear","steamWorkshopId":42}],"differing":[],"unreadable":[]}),
        "check_server_mods" => json!({"mods":null,"differing":[],"unreadable":[]}),
        "verify_versions" => { VERIFIED.store(true, SeqCst); Value::Null },
        "confirm_server" => { CONFIRMED.store(true, SeqCst); Value::Null },
        "installed_mods" => json!({"installed":if INSTALLED.load(SeqCst) {vec![42]} else {vec![]},
          "outdated":[],"sizes":{"42":100},"unverified":if INSTALLED.load(SeqCst) && !VERIFIED.load(SeqCst) {vec![42]} else {vec![]}}),
        "detect_install" => json!({"dayzDir":"fixture","workshopDir":"fixture","gameVersion":"1.30"}),
        "workshop_online" => { MOD_STAGE.store(1, SeqCst); Value::Null },
        "subscription_session" => json!(1),
        "subscribed_mods" if MOD_STAGE.load(SeqCst) > 0 => {
          let stage = MOD_STAGE.load(SeqCst);
          json!([43,44,45].map(|id| {
            let current = stage == 3 || (stage == 2 && id == 43);
            json!({"id":id,"name":format!("Fixture {id}"),"installed":id != 45 || current,
              "size":100,"updatedAt":if current {2} else {1},"latestUpdatedAt":2,"removed":false})
          }))
        }
        "subscribed_mods" => json!([{"id":42,"name":"Fixture Gear","installed":INSTALLED.load(SeqCst),
          "size":100,"updatedAt":1,"latestUpdatedAt":null,"removed":false}]),
        "ping_servers" => json!([{"id":ID,"estimated":false,"samples":1,"cached":false,"pingMs":35,"players":12,"maxPlayers":60,"queue":0}]),
        "app_menu_status" => json!({"supported":false}),
        "set_window_theme" | "take_join_link" | "low_map_count" => Value::Null,
        "log_interface_error" => { finish(Some(format!("{:?}", invoke.message.payload()))); return true; }
        _ => return commands(invoke),
      };
      invoke.resolver.resolve(answer);
      true
    })
    .setup(|app| {
      tauri::WebviewWindowBuilder::new(app,"main",tauri::WebviewUrl::default())
        // WebKitGTK suspends animations in hidden windows, including the transition out of setup.
        .inner_size(1440.,860.).visible(cfg!(target_os = "linux")).incognito(true)
        .initialization_script(include_str!("scenario.js")).build()?;
      Ok(())
    })
    .run(context).expect("desktop fixture");
  std::process::exit(1);
}
