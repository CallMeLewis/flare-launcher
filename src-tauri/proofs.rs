//! Run from src-tauri with kani proofs.rs on Linux.
#[path = "src/workshop/status.rs"]
mod status;
#[path = "src/query/wire.rs"]
mod wire;
use status::ModStatus;
use wire::{split_part, unescape};

#[kani::proof]
fn workshop_status() {
  let installed = kani::any();
  let updating = kani::any();
  let downloading = kani::any();
  let failed = kani::any();
  let status = status::classify(installed, updating, downloading, failed);
  assert_eq!(status == ModStatus::Failed, failed);
  assert_eq!(status == ModStatus::Downloading, downloading && !failed);
  assert_eq!(status == ModStatus::Installed, installed && !updating && !downloading && !failed);
  assert_eq!(status == ModStatus::Queued, !failed && !downloading && (!installed || updating));
}

// Each iteration consumes one complete encoded byte. Include the loop exit.
#[kani::proof]
#[kani::unwind(2)]
fn empty() {
  rules_round_trip::<0>();
}

#[kani::proof]
#[kani::unwind(2)]
fn one_byte() {
  rules_round_trip::<1>();
}

#[kani::proof]
#[kani::unwind(3)]
fn two_bytes() {
  rules_round_trip::<2>();
}

#[kani::proof]
#[kani::unwind(4)]
fn three_bytes() {
  rules_round_trip::<3>();
}

fn rules_round_trip<const N: usize>() {
  let input: [u8; N] = kani::any();
  let mut encoded = [0u8; 6];
  let mut end = 0;
  for &byte in &input {
    if matches!(byte, 0 | 1 | 255) {
      encoded[end] = 1;
      end += 1;
    }
    encoded[end] = match byte {
      0 => 2,
      255 => 3,
      other => other,
    };
    end += 1;
  }
  let result = unescape(&encoded[..end]);
  assert_eq!(result.len(), N);
  for i in 0..N {
    assert_eq!(result[i], input[i]);
  }
}

#[kani::proof]
fn split_header() {
  let total: u8 = kani::any();
  let number: u8 = kani::any();
  kani::assume(total >= 2 && number < total);
  let payload: u8 = kani::any();
  let packet = [254, 255, 255, 255, 7, 0, 0, 0, total, number, 224, 4, payload];
  let (index, count, body) = split_part(&packet).unwrap();
  assert_eq!(index, number);
  assert_eq!(count, total);
  assert_eq!(body.len(), 1);
  assert_eq!(body[0], payload);
}
