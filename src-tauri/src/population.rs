use serde::Deserialize;
use std::{
  collections::{HashMap, VecDeque},
  time::{Duration, Instant},
};
use tokio::sync::Mutex;

#[derive(Deserialize)]
struct History {
  hour: u64,
  players: HashMap<String, Vec<Option<u8>>>,
}

impl History {
  fn samples(&self, id: &str) -> Vec<(u64, u8)> {
    let Some(series) = self.players.get(id) else { return vec![] };
    series
      .iter()
      .rev()
      .take(720)
      .enumerate()
      .filter_map(|(age, count)| Some((self.hour.checked_sub(age as u64)?, (*count)?)))
      .collect()
  }
}

// Share recent downloads between charts without retaining the full list's history.
#[derive(Default)]
pub struct PopulationCache(Mutex<VecDeque<(u32, Instant, History)>>);

// Same FNV-1a partition as flare-servers. Only this number goes over the network.
fn part(id: &str) -> u32 {
  id.bytes().fold(2166136261u32, |h, b| (h ^ u32::from(b)).wrapping_mul(16777619)) % 64
}

#[tauri::command]
pub async fn population(
  http: tauri::State<'_, reqwest::Client>,
  cache: tauri::State<'_, PopulationCache>,
  id: String,
) -> Result<Vec<(u64, u8)>, ()> {
  fetch(&http, &cache, &id, "https://servers.darkzone.dev").await
}

async fn fetch(http: &reqwest::Client, cache: &PopulationCache, id: &str, origin: &str) -> Result<Vec<(u64, u8)>, ()> {
  let key = part(id);
  {
    let mut entries = cache.0.lock().await;
    entries.retain(|(_, at, _)| at.elapsed() < Duration::from_secs(300));
    if let Some((_, _, history)) = entries.iter().find(|(k, _, _)| *k == key) {
      return Ok(history.samples(id));
    }
  }
  let history = http
    .get(format!("{origin}/v1/population/{key:02}"))
    .timeout(Duration::from_secs(8))
    .send()
    .await
    .and_then(|r| r.error_for_status())
    .map_err(|_| ())?
    .json::<History>()
    .await
    .map_err(|_| ())?;
  let samples = history.samples(id);
  let mut entries = cache.0.lock().await;
  entries.retain(|(k, _, _)| *k != key);
  entries.push_front((key, Instant::now(), history));
  entries.truncate(4);
  Ok(samples)
}

#[cfg(test)]
mod tests {
  use super::*;
  #[tokio::test]
  async fn compressed_chart_is_reused_after_the_connection_closes() {
    use std::io::{BufRead, BufReader, Write};
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", listener.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
      let (mut stream, _) = listener.accept().unwrap();
      let headers =
        BufReader::new(&stream).lines().map_while(Result::ok).take_while(|l| !l.is_empty()).collect::<Vec<_>>();
      assert!(headers[0].starts_with("GET /v1/population/12 "));
      assert!(headers.iter().any(|h| h.starts_with("accept-encoding:") && h.contains("br")));
      // Brotli encoding of the JSON in matches_crawler_and_preserves_gaps.
      let body = [
        27, 50, 0, 224, 69, 55, 151, 250, 178, 12, 157, 201, 165, 122, 158, 146, 216, 146, 136, 82, 203, 68, 130, 197,
        2, 18, 184, 20, 8, 92, 120, 81, 35, 38, 197, 178, 58, 27, 126, 10, 177, 249, 239, 0,
      ];
      write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Encoding: br\r\nConnection: close\r\nContent-Length: {}\r\n\r\n",
        body.len()
      )
      .unwrap();
      stream.write_all(&body).unwrap();
    });
    let http = reqwest::Client::builder().no_proxy().build().unwrap();
    let cache = PopulationCache::default();
    let result = fetch(&http, &cache, "192.0.2.1:2303", &origin).await;
    worker.join().unwrap();
    assert_eq!(result, Ok(vec![(12, 0), (10, 2)]));
    assert_eq!(fetch(&http, &cache, "192.0.2.1:2303", &origin).await, result);
  }

  #[test]
  fn matches_crawler_and_preserves_gaps() {
    let id = "192.0.2.1:2303";
    assert_eq!(part(id), 12);
    let h: History = serde_json::from_str(r#"{"hour":12,"players":{"192.0.2.1:2303":[2,null,0]}}"#).unwrap();
    assert_eq!(h.samples(id), vec![(12, 0), (10, 2)]);
    assert!(h.samples("other").is_empty());
  }
}
