mod app_menu;
mod countries;
mod credentials;
#[cfg(target_os = "linux")]
mod desktop;
mod discord;
mod discovery;
mod error;
mod lan;
mod launch;
mod links;
mod mod_hash;
mod population;
mod query;
mod report;
mod servers;
mod steam;
mod usage;
mod workshop;

use std::sync::Arc;
use std::time::Duration;

use tauri::Manager;
use tauri_plugin_window_state::StateFlags;

/// Sets whether the window looks light or dark: its title bar, and what the page's `prefers-color-scheme` reports.
/// `None` follows the system.
#[tauri::command]
async fn set_window_theme(window: tauri::WebviewWindow, theme: Option<tauri::Theme>) -> error::Result<()> {
  let failed = |error: tauri::Error| error::Error::msg(error.to_string());
  window.set_theme(theme).map_err(failed)?;
  // Linux turns no theme into light rather than the system's, so look up the system's (with the choice cleared,
  // the window reports it) and set that. Changes the system makes later are passed on by the window itself.
  #[cfg(target_os = "linux")]
  if theme.is_none() {
    let system = window.theme().map_err(failed)?;
    window.set_theme(Some(system)).map_err(failed)?;
  }
  Ok(())
}

/// Opens the launcher's GitHub page in the browser.
#[tauri::command]
fn open_project_page(app: tauri::AppHandle) -> error::Result<()> {
  let url = env!("CARGO_PKG_REPOSITORY");
  #[cfg(target_os = "linux")]
  let opened = {
    let _ = app;
    desktop::open(url).map_err(|e| e.to_string())
  };
  #[cfg(not(target_os = "linux"))]
  let opened = {
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
  };
  opened.map_err(|e| text!("The browser couldn't be opened: {error}", error = e).into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  report::keep_log();
  report::log_panics();
  #[cfg(target_os = "linux")]
  if let Some(code) = workshop::helper::run_helper() {
    std::process::exit(code);
  }
  app_menu::wait_for_previous_copy();
  #[cfg(target_os = "linux")]
  desktop::unpin_theme_variant();
  let http = reqwest::Client::builder()
    .user_agent(concat!("FlareLauncher/", env!("CARGO_PKG_VERSION")))
    .timeout(Duration::from_secs(30))
    .redirect(reqwest::redirect::Policy::custom(|attempt| {
      // A list outage must never send players to another provider.
      if attempt.previous().first().and_then(|url| url.host_str()) == Some("servers.darkzone.dev") {
        return attempt.error("server list redirects are disabled");
      }
      reqwest::redirect::Policy::default().redirect(attempt)
    }))
    .build()
    .expect("error while building http client");

  tauri::Builder::default()
    // First, so a second copy hands over to this one before setting anything else up. A join link it was opened with
    // comes along too.
    .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| links::show_window(app)))
    .plugin(tauri_plugin_deep_link::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_notification::init())
    .plugin(tauri_plugin_flare_updater::updater())
    // The feed keeps the launcher's first name, so copies already installed keep finding their updates. Must match the
    // feed in scripts/release.ts.
    .plugin(
      tauri_plugin_flare_updater::Builder::new("Flare-Launcher", "https://updates.darkzone.dev/dayz-server-launcher/")
        .build(),
    )
    // Remembers size and position, but not the window frame: on Windows the launcher draws its own title bar, and a
    // frame saved by an older version would otherwise come back and show two.
    .plugin(
      tauri_plugin_window_state::Builder::default()
        .with_state_flags(StateFlags::all() - StateFlags::DECORATIONS)
        .build(),
    )
    .manage(http)
    .manage(workshop::WorkshopCache::default())
    .manage(population::PopulationCache::default())
    .manage(servers::ServerCache::default())
    .manage(servers::OwnCache::default())
    .manage(servers::VerifiedCache::default())
    .manage(Arc::new(workshop::Downloads::default()))
    .manage(links::PendingLink::default())
    .invoke_handler(tauri::generate_handler![
      servers::fetch_servers,
      servers::server_mods,
      query::ping_servers,
      population::population,
      discovery::import_dzsa,
      discovery::server_notification,
      lan::search_lan,
      lan::query_servers,
      lan::find_server,
      steam::detect_install,
      steam::installed_mods,
      mod_hash::check_server_mods,
      steam::downloaded_mod_count,
      steam::subscription_session,
      steam::subscribed_mods,
      steam::open_folder,
      launch::launch,
      launch::wait_for_game,
      launch::open_workshop_page,
      launch::open_steam,
      workshop::steam_running,
      launch::low_map_count,
      workshop::download_mods,
      workshop::cancel_mod_download,
      workshop::unsubscribe_mods,
      set_window_theme,
      open_project_page,
      app_menu::app_menu_status,
      app_menu::add_to_app_menu,
      app_menu::remove_from_app_menu,
      credentials::password_store_available,
      credentials::saved_password,
      credentials::save_password,
      credentials::forget_password,
      credentials::forget_passwords,
      discord::set_discord_presence,
      usage::send_usage,
      report::prepare_report,
      report::send_report,
      report::log_interface_error,
      links::take_join_link,
    ])
    .setup(|app| {
      // The window is built here rather than from the config alone so Linux can keep the system title bar: Linux
      // desktops draw window frames their own way, and Wayland only adds a title bar to a window created with one.
      // Windows uses the launcher's own title bar. The page is told which before it first draws, so it never shows
      // the launcher's title bar under the system one.
      #[cfg(target_os = "linux")]
      {
        desktop::use_adwaita();
        desktop::follow_button_layout();
      }
      let config = app.config().app.windows.iter().find(|window| window.label == "main").expect("main window config");
      tauri::WebviewWindowBuilder::from_config(app.handle(), config)?
        .decorations(cfg!(target_os = "linux"))
        .initialization_script(format!("window.__systemTitleBar = {};", cfg!(target_os = "linux")))
        .build()?;
      app.manage(discord::Presence::start());

      use tauri_plugin_deep_link::DeepLinkExt;
      let handle = app.handle().clone();
      app.deep_link().on_open_url(move |event| {
        let links: Vec<String> = event.urls().iter().map(|url| url.to_string()).collect();
        links::receive(&handle, &links);
      });
      if let Ok(Some(urls)) = app.deep_link().get_current() {
        let links: Vec<String> = urls.iter().map(|url| url.to_string()).collect();
        links::receive(app.handle(), &links);
      }
      app_menu::refresh_entry();
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    // After the plugins have handled the exit, as the update's installer ends the process on Windows.
    .run(|app, event| {
      if let tauri::RunEvent::Exit = event {
        tauri_plugin_flare_updater::install_on_exit(app);
      }
    });
}

#[cfg(test)]
mod live_tests {
  //! Checks against the real server list and Workshop. Run with `cargo test -- --ignored`.

  use super::*;

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn downloads_the_list_then_asks_whether_it_changed() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let cache = servers::OwnCache::default();
    let first = servers::own_list(&http, &cache).await.unwrap();
    assert!(first.len() > 1000, "only {} servers", first.len());
    let again = servers::own_list(&http, &cache).await.unwrap();
    assert!(again.len() >= first.len() / 2, "the second fetch lost servers");
  }

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn downloads_the_list_and_pings_a_busy_server() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let servers = servers::own_list(&http, &servers::OwnCache::default()).await.unwrap();
    assert!(servers.len() > 1000, "only {} servers", servers.len());

    let mut busy: Vec<_> = servers.values().collect();
    busy.sort_by_key(|s| std::cmp::Reverse(s.row.players));
    let (mut queried, mut pinged) = (0, 0);
    for server in busy.iter().take(10) {
      let addr: std::net::SocketAddr = format!("{}:{}", server.row.ip, server.row.query_port).parse().unwrap();
      let (ping, query) = tokio::join!(query::icmp_ping(addr.ip()), query::a2s_info(addr));
      println!(
        "{:>15} ping {:>7} query {:>7}  {}",
        server.row.ip,
        ping.map_or("none".into(), |rtt| format!("{} ms", rtt.as_millis())),
        query.as_ref().map_or("none".into(), |(timing, _)| format!("{} ms", timing.fastest.as_millis())),
        server.row.name,
      );
      queried += usize::from(query.is_some());
      pinged += usize::from(ping.is_some());
    }
    assert!(queried > 0, "none of the 10 busiest servers answered an A2S_INFO query");
    assert!(pinged > 0, "none of the 10 busiest servers answered an ICMP echo");
  }

  /// The estimate shown for servers that block pings, checked on servers that answer them: the fastest of three
  /// status requests a second or so apart, less the wait expected to be left in it (see `src/lib/latency.ts`).
  #[tokio::test]
  #[ignore = "needs network access"]
  async fn status_replies_estimate_the_ping() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let servers = servers::own_list(&http, &servers::OwnCache::default()).await.unwrap();
    let mut errors = Vec::new();
    for server in servers.values().filter(|s| s.row.players > 0).take(30) {
      let addr: std::net::SocketAddr = format!("{}:{}", server.row.ip, server.row.query_port).parse().unwrap();
      let Some(ping) = query::icmp_ping(addr.ip()).await else { continue };
      let (mut fastest, mut samples, mut challenged) = (u128::MAX, 0, true);
      for _ in 0..3 {
        if let Some((timing, _)) = query::a2s_info(addr).await {
          fastest = fastest.min(timing.fastest.as_millis());
          samples += timing.replies;
          challenged &= timing.challenged;
        }
        tokio::time::sleep(std::time::Duration::from_millis(1200)).await;
      }
      if samples == 0 {
        continue;
      }
      // Answered from a DDoS protection service's copy: the interface shows these as they are, unrefined.
      if !challenged {
        println!("{:>15} ping {:>4} ms, answered without a challenge in {fastest} ms", server.row.ip, ping.as_millis());
        continue;
      }
      let estimate = fastest as f64 - 50.0 / f64::from(samples + 1);
      let error = estimate - ping.as_millis() as f64;
      println!(
        "{:>15} ping {:>4} ms, estimate {:>6.1} ms from {samples} replies",
        server.row.ip,
        ping.as_millis(),
        estimate
      );
      errors.push(error);
    }
    errors.sort_by(f64::total_cmp);
    assert!(!errors.is_empty(), "no server answered both");
    let median = errors[errors.len() / 2];
    println!("median error {median:.1} ms over {} servers", errors.len());
    assert!(median.abs() < 10.0, "estimates are a median {median:.1} ms off the ping");
  }

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn asking_a_server_directly_matches_the_list() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let servers = servers::own_list(&http, &servers::OwnCache::default()).await.unwrap();
    // Busy modded servers, and servers with so many mods that the reply comes split over several packets.
    let mut busy: Vec<_> = servers.values().filter(|s| s.mods.len() >= 5 && s.row.players > 0).collect();
    busy.sort_by_key(|s| std::cmp::Reverse(s.row.players));
    let mut most_mods: Vec<_> = servers.values().filter(|s| s.row.players > 0).collect();
    most_mods.sort_by_key(|s| std::cmp::Reverse(s.mods.len()));
    let mut matched = 0;
    for server in busy.iter().take(5).chain(most_mods.iter().take(10)) {
      let addr: std::net::SocketAddr = format!("{}:{}", server.row.ip, server.row.query_port).parse().unwrap();
      let (info, mods) = tokio::join!(query::a2s_info(addr), query::a2s_mods(addr));
      let (Some((_, info)), Some(mods)) = (info, mods) else { continue };
      let ids = |mods: &[servers::Mod]| {
        let mut ids: Vec<u64> = mods.iter().map(|m| m.steam_workshop_id).collect();
        ids.sort();
        ids
      };
      println!("{:>3} mods, game port {:?}, {}", mods.len(), info.game_port, server.row.name);
      assert_eq!(ids(&mods), ids(&server.mods), "{}", server.row.name);
      assert_eq!(info.game_port, Some(server.row.game_port));
      matched += 1;
    }
    assert!(matched > 0, "none of the servers answered");
  }

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn finds_a_server_by_the_address_players_join_on() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let servers = servers::own_list(&http, &servers::OwnCache::default()).await.unwrap();
    let cache = servers::ServerCache::default();
    cache.replace(servers.clone());
    let mut busy: Vec<_> = servers.values().filter(|s| s.row.query_port != s.row.game_port).collect();
    busy.sort_by_key(|s| std::cmp::Reverse(s.row.players));
    let mut found = 0;
    for server in busy.iter().take(10) {
      let address = format!("{}:{}", server.row.ip, server.row.game_port);
      match lan::find(&address, &cache).await {
        Ok(stored) => {
          println!("{address} -> query port {}: {}", stored.row.query_port, stored.row.name);
          assert_eq!(stored.row.id, server.row.id, "{}", server.row.name);
          found += 1;
        }
        Err(e) => println!("{address} -> {e}: {}", server.row.name),
      }
    }
    assert!(found > 0, "none of the 10 busiest servers were found by their game port");
  }

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn reads_when_workshop_mods_were_last_updated() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    // Community Framework, and an id the Workshop doesn't have.
    let times = workshop::latest_update_times(&http, &[1559212036, 1]).await.unwrap();
    assert!(times[&1559212036] > 1_600_000_000);
    assert!(!times.contains_key(&1));
  }

  #[tokio::test]
  #[ignore = "needs network access"]
  async fn reads_how_big_workshop_mods_are() {
    let http = reqwest::Client::builder().user_agent("FlareLauncher/test").build().unwrap();
    let items = workshop::item_details(&http, &[1559212036]).await.unwrap();
    assert!(items[&1559212036].size.is_some_and(|bytes| bytes > 100_000));
  }
}
