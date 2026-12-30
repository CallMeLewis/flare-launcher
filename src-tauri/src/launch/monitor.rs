use std::process::Child;
use std::time::{Duration, Instant};

#[derive(Debug, PartialEq)]
pub(super) enum Outcome {
  Running,
  Failed(Option<i32>),
  Timeout(&'static str),
}

// Steam can exit immediately after forwarding a request, or stay open for the whole session.
// Keep the child local to this attempt and always reap it, even after a timeout.
pub(super) fn watch(mut child: Child, mut running: impl FnMut() -> bool, timeout: Duration, poll: Duration) -> Outcome {
  let deadline = Instant::now() + timeout;
  let mut exit = None;
  let mut failed_at = None;
  loop {
    if exit.is_none() {
      exit = child.try_wait().transpose();
    }
    if running() {
      if exit.is_none() {
        std::thread::spawn(move || child.wait());
      }
      return Outcome::Running;
    }
    let now = Instant::now();
    if let Some(Ok(status)) = &exit
      && !status.success()
    {
      // Give a game already starting a few polls to appear before showing an error.
      let since = failed_at.get_or_insert(now);
      if now >= deadline || now.duration_since(*since) >= Duration::from_secs(3) {
        return Outcome::Failed(status.code());
      }
    }
    if now >= deadline {
      return Outcome::Timeout(match exit {
        Some(Ok(_)) => "command succeeded",
        Some(Err(_)) => "status unavailable",
        None => {
          std::thread::spawn(move || child.wait());
          "command still running"
        }
      });
    }
    std::thread::sleep(poll.min(deadline - now));
  }
}

#[cfg(test)]
mod tests {
  use super::*;
  use std::process::Command;

  fn exited(code: i32) -> Child {
    #[cfg(windows)]
    let mut child = Command::new("cmd").args(["/D", "/C", &format!("exit {code}")]).spawn().unwrap();
    #[cfg(not(windows))]
    let mut child = Command::new("sh").args(["-c", &format!("exit {code}")]).spawn().unwrap();
    child.wait().unwrap();
    child
  }

  #[test]
  fn distinguishes_failed_command_from_successful_handoff() {
    for (code, expected) in [(1, Outcome::Failed(Some(1))), (0, Outcome::Timeout("command succeeded"))] {
      assert_eq!(watch(exited(code), || false, Duration::ZERO, Duration::ZERO), expected);
    }
  }

  #[test]
  fn game_detection_wins_even_after_a_failed_command() {
    let mut polls = 0;
    let result = watch(
      exited(1),
      || {
        polls += 1;
        polls == 2
      },
      Duration::from_secs(1),
      Duration::ZERO,
    );
    assert_eq!(result, Outcome::Running);
  }
}
