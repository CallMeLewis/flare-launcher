//! Measures latency to servers and reads their live player counts, and asks a
//! server about itself and its mods: when it isn't in the server list, and for
//! the server panel, since the list can be a few minutes behind.
//!
//! Latency comes from an ICMP echo, which reflects the network path a player
//! will actually get. Player counts come from a Steam A2S_INFO query. A server
//! only gets to queries every 50 ms or so, so one reply reads up to that much
//! above the real latency; the fastest of several is used as an estimate for
//! hosts that block ICMP.

use std::collections::{HashMap, HashSet};
use std::net::{IpAddr, SocketAddr};
use std::time::{Duration, Instant};

use futures::StreamExt;
use ping_async::{IcmpEchoRequestor, IcmpEchoStatus};
use serde::Serialize;
use tauri::State;
use tokio::net::UdpSocket;

mod wire;
use wire::{Reader, split_part, unescape};

use crate::servers::{Mod, ServerCache};

pub const HEADER: [u8; 4] = [0xFF; 4];
const SPLIT_HEADER: [u8; 4] = [0xFE, 0xFF, 0xFF, 0xFF];
pub const INFO_REQUEST: &[u8] = b"\xFF\xFF\xFF\xFFTSource Engine Query\0";
const RULES_REQUEST: &[u8] = b"\xFF\xFF\xFF\xFFV";
const NO_CHALLENGE: [u8; 4] = [0xFF; 4];
const CHALLENGE: u8 = 0x41;
const INFO: u8 = 0x49;
const RULES: u8 = 0x45;
const QUERY_TIMEOUT: Duration = Duration::from_millis(1500);
const ICMP_TIMEOUT: Duration = Duration::from_millis(1000);
const CONCURRENCY: usize = 48;
const MAX_BATCH: usize = 256;

/// What a server says about itself in reply to an A2S_INFO query.
#[derive(Debug, Default, PartialEq)]
pub struct Info {
  pub name: String,
  pub map: String,
  pub players: u8,
  pub max_players: u8,
  pub password: bool,
  pub version: String,
  /// The port players join on, when the server gives it.
  pub game_port: Option<u16>,
  /// Comma-separated tags. DayZ puts its settings here, such as `no3rd` and the in-game time.
  pub keywords: String,
}

impl Info {
  /// How many players are waiting to join, which DayZ gives in the keywords as `lqs` and the count, such as `lqs12`.
  /// `None` when the server doesn't say.
  pub fn queue(&self) -> Option<u32> {
    self.keywords.split(',').find_map(|tag| tag.trim().strip_prefix("lqs")?.parse().ok())
  }
}

/// Parses the payload of an A2S_INFO reply (everything after the type byte).
fn parse_info(payload: &[u8]) -> Option<Info> {
  let mut reader = Reader(payload);
  reader.u8()?; // protocol
  let name = reader.string()?;
  let map = reader.string()?;
  reader.cstring()?; // folder
  reader.cstring()?; // game
  reader.u16()?; // app id
  let players = reader.u8()?;
  let max_players = reader.u8()?;
  let mut info = Info { name, map, players, max_players, ..Info::default() };
  // The rest only matters for servers that aren't in the list, so a reply cut short still gives the player count.
  read_details(&mut reader, &mut info);
  Some(info)
}

fn read_details(reader: &mut Reader, info: &mut Info) -> Option<()> {
  reader.bytes(3)?; // bots, server type, environment
  info.password = reader.u8()? == 1;
  reader.u8()?; // VAC
  info.version = reader.string()?;
  // Each set flag adds a field, in this order.
  let flags = reader.u8()?;
  if flags & 0x80 != 0 {
    info.game_port = Some(reader.u16()?);
  }
  if flags & 0x10 != 0 {
    reader.bytes(8)?; // Steam id
  }
  if flags & 0x40 != 0 {
    reader.u16()?; // spectator port
    reader.cstring()?; // spectator name
  }
  if flags & 0x20 != 0 {
    info.keywords = reader.string()?;
  }
  Some(())
}

/// Reads the mods a DayZ server runs from the payload of its A2S_RULES reply (everything after the type byte), each with
/// the hash of the server's copy (see [`crate::mod_hash`]).
///
/// DayZ packs them into rules with two-byte keys that number the parts of one escaped binary blob. The blob holds a
/// version, flags and a hash per DLC, then each mod's hash, Workshop id and name.
fn parse_mods(payload: &[u8]) -> Option<Vec<(Mod, u32)>> {
  let mut reader = Reader(payload);
  let count = reader.u16()?;
  let mut parts = Vec::new();
  for _ in 0..count {
    let key = reader.cstring()?;
    let value = reader.cstring()?;
    if let &[low, high] = key {
      parts.push((u16::from_le_bytes([low, high]), value));
    }
  }
  parts.sort_by_key(|&(key, _)| key);
  let joined: Vec<u8> = parts.into_iter().flat_map(|(_, value)| value.iter().copied()).collect();
  let blob = unescape(&joined);

  let mut reader = Reader(&blob);
  reader.u8()?; // protocol version
  reader.u8()?; // overflow flags
  let dlcs = reader.u16()?.count_ones() as usize;
  reader.bytes(4 * dlcs)?;
  let mod_count = reader.u8()?;
  let mut mods = Vec::with_capacity(mod_count.into());
  for _ in 0..mod_count {
    let hash = reader.u32()?;
    // The low four bits give the id's length in bytes; the rest are flags.
    let id_len = usize::from(reader.u8()? & 0x0F);
    let mut id = [0u8; 8];
    id.get_mut(..id_len)?.copy_from_slice(reader.bytes(id_len)?);
    let name_len = reader.u8()?.into();
    let name = String::from_utf8_lossy(reader.bytes(name_len)?).trim().to_string();
    mods.push((Mod { name: name.into(), steam_workshop_id: u64::from_le_bytes(id) }, hash));
  }
  Some(mods)
}

/// Receives one reply, joining it back together when it arrives split over several packets.
async fn receive(socket: &UdpSocket, buf: &mut [u8]) -> Option<Vec<u8>> {
  let mut parts: Vec<Option<Vec<u8>>> = Vec::new();
  loop {
    let len = socket.recv(buf).await.ok()?;
    let packet = &buf[..len];
    if packet.get(..4)? != SPLIT_HEADER {
      return Some(packet.to_vec());
    }
    let (number, total, data) = split_part(packet)?;
    if total == 0 || number >= total {
      return None;
    }
    if parts.is_empty() {
      parts.resize(total.into(), None);
    }
    *parts.get_mut(usize::from(number))? = Some(data.to_vec());
    if parts.iter().all(Option::is_some) {
      return Some(parts.into_iter().flatten().flatten().collect());
    }
  }
}

/// How quickly a server answered one query.
///
/// A DayZ server only gets to queries every 50 ms or so, so each reply waits up to that long on top of the network
/// delay. The fastest of several replies comes closest to the network delay.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Timing {
  /// The fastest reply, counting a challenge reply as well as the answer.
  pub fastest: Duration,
  /// How many replies were timed.
  pub replies: u32,
  /// Whether the server asked for a challenge before answering. DayZ servers do; a DDoS protection service
  /// answering from a copy of the reply usually doesn't, and then the time says nothing about the server.
  pub challenged: bool,
}

/// Sends a query and waits for a reply of the given type. Returns how quickly the server replied and the payload
/// after the type byte.
async fn request(addr: SocketAddr, prefix: &[u8], challenge: Option<[u8; 4]>, kind: u8) -> Option<(Timing, Vec<u8>)> {
  let socket = UdpSocket::bind("0.0.0.0:0").await.ok()?;
  socket.connect(addr).await.ok()?;
  let mut request = prefix.to_vec();
  request.extend(challenge.iter().flatten());
  let mut timing: Option<Timing> = None;

  // Reuse the full datagram buffer across the challenge and response.
  let mut buf = vec![0u8; 65536];
  // A server may answer with a challenge that has to be sent back with the query.
  for _ in 0..3 {
    let sent = Instant::now();
    socket.send(&request).await.ok()?;
    let reply = tokio::time::timeout(QUERY_TIMEOUT, receive(&socket, &mut buf)).await.ok()??;
    let elapsed = sent.elapsed();
    if reply.len() < 5 || reply[..4] != HEADER {
      return None;
    }
    // Every reply waited for the server's next turn at queries in the same way, so each one is a sample.
    let challenged = reply[4] == CHALLENGE;
    timing = Some(match timing {
      None => Timing { fastest: elapsed, replies: 1, challenged },
      Some(t) => {
        Timing { fastest: t.fastest.min(elapsed), replies: t.replies + 1, challenged: t.challenged || challenged }
      }
    });
    match reply[4] {
      CHALLENGE if reply.len() >= 9 => {
        request.truncate(prefix.len());
        request.extend_from_slice(&reply[5..9]);
      }
      found if found == kind => return Some((timing?, reply[5..].to_vec())),
      _ => return None,
    }
  }
  None
}

/// Queries a server, returning how quickly it answered and what it said.
pub async fn a2s_info(addr: SocketAddr) -> Option<(Timing, Info)> {
  let (elapsed, payload) = request(addr, INFO_REQUEST, None, INFO).await?;
  parse_info(&payload).map(|info| (elapsed, info))
}

/// Asks a DayZ server which mods it runs.
pub async fn a2s_mods(addr: SocketAddr) -> Option<Vec<Mod>> {
  Some(a2s_mods_with_hashes(addr).await?.into_iter().map(|(m, _)| m).collect())
}

/// Asks a DayZ server which mods it runs, in its load order, each with the hash of the server's copy.
pub async fn a2s_mods_with_hashes(addr: SocketAddr) -> Option<Vec<(Mod, u32)>> {
  let (_, payload) = request(addr, RULES_REQUEST, Some(NO_CHALLENGE), RULES).await?;
  parse_mods(&payload)
}

/// Sends one ICMP echo. Needs no elevated rights on Windows.
pub async fn icmp_ping(ip: IpAddr) -> Option<Duration> {
  let pinger = IcmpEchoRequestor::new(ip, None, None, Some(ICMP_TIMEOUT)).ok()?;
  let reply = pinger.send().await.ok()?;
  (reply.status() == IcmpEchoStatus::Success).then(|| reply.round_trip_time())
}

/// What to show for a server's latency.
#[derive(Debug, PartialEq)]
struct Latency {
  ms: Option<u32>,
  /// True when `ms` is the fastest query reply rather than a ping.
  estimated: bool,
  /// How many query replies `ms` is the fastest of. The interface combines these over several requests and takes
  /// off the wait still left in the fastest one.
  samples: u32,
  /// True when the server answered without a challenge, so the reply probably came from a DDoS protection service's
  /// copy and the time can't be refined.
  cached: bool,
}

/// Picks the latency to show: the ICMP round trip when the host answered one, otherwise the fastest query reply
/// flagged as an estimate.
fn latency(icmp: Option<Duration>, query: Option<Timing>) -> Latency {
  match (icmp, query) {
    (Some(rtt), _) => Latency { ms: Some(rtt.as_millis() as u32), estimated: false, samples: 0, cached: false },
    (None, Some(t)) => {
      Latency { ms: Some(t.fastest.as_millis() as u32), estimated: true, samples: t.replies, cached: !t.challenged }
    }
    (None, None) => Latency { ms: None, estimated: false, samples: 0, cached: false },
  }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ping {
  pub id: String,
  /// `None` when the server answered neither a ping nor a query.
  pub ping_ms: Option<u32>,
  /// True when `ping_ms` is the fastest query reply rather than a real ping.
  pub estimated: bool,
  /// For an estimate, how many query replies `ping_ms` is the fastest of.
  pub samples: u32,
  /// For an estimate, true when the server answered without a challenge (see [`Timing::challenged`]).
  pub cached: bool,
  pub players: Option<u8>,
  pub max_players: Option<u8>,
  /// Players waiting to join, when the server answered and said.
  pub queue: Option<u32>,
}

#[tauri::command]
pub async fn ping_servers(cache: State<'_, ServerCache>, ids: Vec<String>) -> Result<Vec<Ping>, ()> {
  let targets: Vec<(String, Option<SocketAddr>)> = {
    let servers = cache.0.read().unwrap();
    ids
      .into_iter()
      .take(MAX_BATCH)
      .map(|id| {
        let addr = servers.get(&id).and_then(|s| format!("{}:{}", s.row.ip, s.row.query_port).parse().ok());
        (id, addr)
      })
      .collect()
  };

  // Communities often run several servers on one address, so ping each host once.
  let hosts: HashSet<IpAddr> = targets.iter().filter_map(|(_, addr)| addr.map(|a| a.ip())).collect();
  let pings = futures::stream::iter(hosts)
    .map(|ip| async move { (ip, icmp_ping(ip).await) })
    .buffer_unordered(CONCURRENCY)
    .collect::<HashMap<IpAddr, Option<Duration>>>();

  let queries = futures::stream::iter(targets)
    .map(|(id, addr)| async move {
      let reply = match addr {
        Some(addr) => a2s_info(addr).await,
        None => None,
      };
      (id, addr, reply)
    })
    .buffer_unordered(CONCURRENCY)
    .collect::<Vec<_>>();

  let (pings, queries) = tokio::join!(pings, queries);

  Ok(
    queries
      .into_iter()
      .map(|(id, addr, reply)| {
        let icmp = addr.and_then(|a| pings.get(&a.ip()).copied().flatten());
        let shown = latency(icmp, reply.as_ref().map(|(timing, _)| *timing));
        Ping {
          id,
          ping_ms: shown.ms,
          estimated: shown.estimated,
          samples: shown.samples,
          cached: shown.cached,
          players: reply.as_ref().map(|(_, info)| info.players),
          max_players: reply.as_ref().map(|(_, info)| info.max_players),
          queue: reply.as_ref().and_then(|(_, info)| info.queue()),
        }
      })
      .collect(),
  )
}

#[cfg(test)]
mod tests {
  use super::*;
  use proptest::prelude::*;

  #[test]
  fn parses_player_counts_from_info_payload() {
    let mut payload = vec![0x11];
    payload.extend_from_slice(b"My Server\0chernarusplus\0dayz\0DayZ\0");
    payload.extend_from_slice(&[0x00, 0x00, 42, 60, 0, b'd', b'w', 0, 1]);
    let info = parse_info(&payload).unwrap();
    assert_eq!((info.players, info.max_players), (42, 60));
    assert_eq!(info.name, "My Server");
  }

  #[test]
  fn parses_the_details_of_a_dayz_server() {
    let mut payload = vec![0x11];
    payload.extend_from_slice(b"LAN Server\0enoch\0dayz\0DayZ\0");
    payload.extend_from_slice(&[0x00, 0x00, 3, 10, 0, b'd', b'w', 1, 0]);
    payload.extend_from_slice(b"1.29.162510\0");
    payload.push(0x80 | 0x10 | 0x20 | 0x01);
    payload.extend_from_slice(&2402u16.to_le_bytes());
    payload.extend_from_slice(&[7; 8]);
    payload.extend_from_slice(b"battleye,no3rd,privHive,etm4.000000,entm8.000000,14:05\0");
    payload.extend_from_slice(&221100u64.to_le_bytes());
    assert_eq!(
      parse_info(&payload),
      Some(Info {
        name: "LAN Server".into(),
        map: "enoch".into(),
        players: 3,
        max_players: 10,
        password: true,
        version: "1.29.162510".into(),
        game_port: Some(2402),
        keywords: "battleye,no3rd,privHive,etm4.000000,entm8.000000,14:05".into(),
      })
    );
  }

  #[test]
  fn reads_the_queue_from_the_keywords() {
    let info = |keywords: &str| Info { keywords: keywords.into(), ..Info::default() };
    assert_eq!(info("battleye,no3rd,privHive,lqs12,etm6.000000,08:41").queue(), Some(12));
    assert_eq!(info("battleye,lqs0,08:41").queue(), Some(0));
    assert_eq!(info("battleye,privHive,etm4.000000,14:05").queue(), None);
    assert_eq!(info("").queue(), None);
  }

  #[test]
  fn rejects_truncated_info_payload() {
    assert_eq!(parse_info(b"\x11My Server\0cherna"), None);
    assert_eq!(parse_info(b""), None);
  }

  /// Escapes a blob the way DayZ does and splits it into numbered rules of `size` bytes, after one plain rule.
  fn escape(blob: &[u8]) -> Vec<u8> {
    let mut escaped = Vec::new();
    for &byte in blob {
      match byte {
        0x00 => escaped.extend_from_slice(&[0x01, 0x02]),
        0x01 => escaped.extend_from_slice(&[0x01, 0x01]),
        0xFF => escaped.extend_from_slice(&[0x01, 0x03]),
        other => escaped.push(other),
      }
    }
    escaped
  }

  fn rules_payload(blob: &[u8], size: usize) -> Vec<u8> {
    let escaped = escape(blob);
    let chunks: Vec<&[u8]> = escaped.chunks(size).collect();
    let mut payload = ((chunks.len() + 1) as u16).to_le_bytes().to_vec();
    payload.extend_from_slice(b"dedicated\x001\0");
    // Out of order, to check they're put back in order.
    for (i, chunk) in chunks.iter().enumerate().rev() {
      payload.extend_from_slice(&[i as u8 + 1, chunks.len() as u8, 0]);
      payload.extend_from_slice(chunk);
      payload.push(0);
    }
    payload
  }

  proptest! {
    #[test]
    fn rules_bytes_round_trip(bytes in prop::collection::vec(any::<u8>(), 0..=1024)) {
      prop_assert_eq!(unescape(&escape(&bytes)), bytes);
    }

    #[test]
    fn info_fields_round_trip(
      name in "[A-Za-z0-9]{1,32}", map in "[a-z]{1,16}", capacity in 1..=127u8,
      count in 0..=127u8, password in any::<bool>(), port in 1..=u16::MAX, queue in 0..=200u32,
    ) {
      let players = count.min(capacity);
      let mut payload = format!("\x11{name}\0{map}\0dayz\0DayZ\0").into_bytes();
      payload.extend_from_slice(&[0, 0, players, capacity, 0, b'd', b'w', password.into(), 0]);
      payload.extend_from_slice(b"1.29\0\xA0");
      payload.extend_from_slice(&port.to_le_bytes());
      let keywords = format!("battleye,lqs{queue}");
      payload.extend_from_slice(keywords.as_bytes());
      payload.push(0);
      let info = parse_info(&payload).unwrap();
      prop_assert_eq!(info.queue(), Some(queue));
      prop_assert_eq!(info, Info {
        name, map, players, max_players: capacity, password, version: "1.29".into(), game_port: Some(port), keywords,
      });
    }

    #[test]
    fn mod_records_round_trip(
      records in prop::collection::vec((1..=u32::MAX, "[A-Za-z0-9_-]{1,24}", any::<u32>()), 0..=8),
      chunk_size in 4..=100usize,
    ) {
      let mut blob = vec![2, 0, 0, 0, records.len() as u8];
      let mut expected = Vec::new();
      for (id, name, hash) in records {
        blob.extend_from_slice(&hash.to_le_bytes());
        blob.push(4);
        blob.extend_from_slice(&id.to_le_bytes());
        blob.push(name.len() as u8);
        blob.extend_from_slice(name.as_bytes());
        expected.push((Mod { name: name.into(), steam_workshop_id: id.into() }, hash));
      }
      blob.push(0);
      prop_assert_eq!(parse_mods(&rules_payload(&blob, chunk_size)), Some(expected));
    }

    #[test]
    fn reassembles_reversed_udp_parts(data in prop::collection::vec(any::<u8>(), 65..=256)) {
      let runtime = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
      let reply = runtime.block_on(async {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let addr = socket.local_addr().unwrap();
        let chunks = data.chunks(64);
        let total = chunks.len() as u8;
        for (index, chunk) in chunks.enumerate().rev() {
          let mut packet = SPLIT_HEADER.to_vec();
          packet.extend_from_slice(&7u32.to_le_bytes());
          packet.extend_from_slice(&[total, index as u8, 64, 0]);
          packet.extend_from_slice(chunk);
          socket.send_to(&packet, addr).await.unwrap();
        }
        tokio::time::timeout(QUERY_TIMEOUT, receive(&socket, &mut [0; 65536])).await.unwrap()
      });
      prop_assert_eq!(reply, Some(data));
    }
  }

  #[test]
  fn reads_the_mods_from_the_rules() {
    let mut blob = vec![2, 0];
    blob.extend_from_slice(&2u16.to_le_bytes()); // one DLC
    blob.extend_from_slice(&[0xAA, 0x00, 0x01, 0xFF]);
    blob.push(2);
    for (id, name, hash) in
      [(1559212036u32, &b"Community Framework"[..], 0xF425_9D21u32), (2116157322, b"DabsFramework", 0x0000_01FF)]
    {
      blob.extend_from_slice(&hash.to_le_bytes());
      blob.push(0x04);
      blob.extend_from_slice(&id.to_le_bytes());
      blob.push(name.len() as u8);
      blob.extend_from_slice(name);
    }
    blob.push(0); // signatures
    assert_eq!(
      parse_mods(&rules_payload(&blob, 7)),
      Some(vec![
        (Mod { name: "Community Framework".into(), steam_workshop_id: 1559212036 }, 0xF425_9D21),
        (Mod { name: "DabsFramework".into(), steam_workshop_id: 2116157322 }, 0x0000_01FF),
      ])
    );
  }

  #[test]
  fn reads_a_vanilla_server_as_having_no_mods() {
    assert_eq!(parse_mods(&rules_payload(&[2, 0, 0, 0, 0, 0], 100)), Some(vec![]));
  }

  #[test]
  fn unescapes_each_pair_once() {
    assert_eq!(unescape(&[0x01, 0x01, 0x02, 0x01, 0x02, 0x01, 0x03, 0x05]), vec![0x01, 0x02, 0x00, 0xFF, 0x05]);
  }

  #[test]
  fn reads_the_parts_of_a_split_reply() {
    let mut packet = SPLIT_HEADER.to_vec();
    packet.extend_from_slice(&7u32.to_le_bytes());
    packet.extend_from_slice(&[3, 1]);
    packet.extend_from_slice(&1248u16.to_le_bytes());
    packet.extend_from_slice(b"data");
    assert_eq!(split_part(&packet), Some((1, 3, &b"data"[..])));

    packet[4..8].copy_from_slice(&0x8000_0007u32.to_le_bytes());
    assert_eq!(split_part(&packet), None);
  }

  #[test]
  fn prefers_icmp_and_flags_query_time_as_an_estimate() {
    let ms = Duration::from_millis;
    let timing = |fastest, challenged| Timing { fastest: ms(fastest), replies: 2, challenged };
    let ping = |value| Latency { ms: Some(value), estimated: false, samples: 0, cached: false };
    assert_eq!(latency(Some(ms(13)), Some(timing(90, true))), ping(13));
    assert_eq!(latency(Some(ms(13)), None), ping(13));
    assert_eq!(
      latency(None, Some(timing(90, true))),
      Latency { ms: Some(90), estimated: true, samples: 2, cached: false }
    );
    assert_eq!(
      latency(None, Some(timing(9, false))),
      Latency { ms: Some(9), estimated: true, samples: 2, cached: true }
    );
    assert_eq!(latency(None, None), Latency { ms: None, estimated: false, samples: 0, cached: false });
  }
}
