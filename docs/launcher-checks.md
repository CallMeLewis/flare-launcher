# Launcher checks

Run these commands at the repository root with the usual desktop development dependencies installed.

## Desktop scenario

`pnpm test:desktop` builds the production frontend and embeds it in a separate Tauri example. It needs a graphical desktop and the platform webview. On a headless Linux machine, run it under Xvfb. The private test window stays visible on Linux so WebKitGTK can run animations. It is hidden on Windows. The fixture has its own application identifier and registers simulated commands for Steam, DayZ, server discovery and updates. It never starts the normal launcher.

The scenario searches the server list, applies a filter, saves a favourite, cancels a download as Steam reports completion, retries and joins. It checks recent servers, incomplete mod checks, recovery on refresh and the Workshop warning. It then updates one mod from its row and the remaining mods from the toolbar, checking which IDs reach the download command. It changes the profile, reloads the WebView, checks saved lists and joins before the normal startup folder check finishes. The simulated game times out with close-on-launch enabled. The fixture checks the profile in the native launch request and requires the timeout dialog to remain available.

The privacy checks cover setup defaults, password removal from old settings, Workshop consent, Steam sign-out, report previews with and without diagnostic events, live queries, clearing and disabling history, and opening the offline policy.

The command prints each step. A failed assertion, unexpected interface error, early exit or timeout fails the run. Use the package script so the fixture receives its isolated Tauri configuration. The scenario covers the built UI and IPC, leaving the production Steam integration and actual game startup to separate live checks.

## Server list benchmark

`pnpm bench:servers` reports median timings over 11 runs on 10,000 deterministic rows. It measures the list operations in Node, excluding network requests, React rendering and WebView layout. Compare runs on the same machine with similar background load.
