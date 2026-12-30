# Launcher checks

Run these commands at the repository root with the usual desktop development dependencies installed.

## Desktop scenario

`pnpm test:desktop` builds the production frontend and embeds it in a separate Tauri example. It needs a graphical desktop and the platform webview. On a headless Linux machine, run it under Xvfb. The private test window stays visible on Linux so WebKitGTK can run animations. It is hidden on Windows. The fixture has its own application identifier and registers simulated commands for Steam, DayZ, server discovery and updates. It never starts the normal launcher.

The scenario walks through the desktop flows in sequence.

- Onboarding and browsing, covering the welcome tour, the interface size offer, server search, direct-join validation,
  filter behaviour, favourites import and Population and alerts.
- Downloads and mod checks, covering download cancellation as Steam reports completion, retry and join, recent servers,
  incomplete mod checks, recovery on refresh, the Workshop warning, single-mod row updates and bulk toolbar updates.
- Settings and reload persistence, covering Settings search, Region display switches, the expanded launch-arguments
  preview, character name changes, persisted preferences after reloading the WebView and quick-joining ahead of the
  debounced folder check.
- Launch checks and timeout handling, verifying that the character name and saved server password reach the native
  launch request, no password appears in extra parameters and the timeout dialog remains available with close-on-launch
  enabled.

The privacy checks cover setup defaults, the upgrade prompt, switching off both usage settings, the usage details, password removal from old settings, Workshop consent, Steam sign-out, report previews with and without diagnostic events and installation checks, live queries, clearing and disabling history, and opening the offline policy.

The command prints each step. A failed assertion, unexpected interface error, early exit or timeout fails the run. Use the package script so the fixture receives its isolated Tauri configuration. The scenario covers the built UI and IPC, leaving the production Steam integration and actual game startup to separate live checks.

## Server list benchmark

`pnpm bench:servers` reports median timings over 11 runs on 10,000 fixed server rows, covering sorting, search and mod counting in Node. The mod count run spans 200,000 mod references with shared dependencies and duplicate Workshop names. Results reflect only the list logic, without network requests, React rendering or WebView layout, so compare runs on the same machine under similar load.
