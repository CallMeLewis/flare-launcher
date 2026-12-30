# Developing Flare Launcher

Built with Tauri v2, Rust, React, TypeScript, Tailwind CSS and shadcn/ui. Every change has to work on both Windows and
Linux: see [Windows and Linux](#windows-and-linux).

## Run it

Needs Node.js (`^24.13.0 || >=26.0.0`), pnpm (`pnpm@11.22.0`) and rustup, which installs the Rust version pinned in
`rust-toolchain.toml` the first time it's used. On Linux, Tauri also needs the WebKitGTK development packages.

```sh
pnpm install
pnpm app          # the desktop app, with hot reload
pnpm dev          # the interface alone in a browser at http://127.0.0.1:5173
```

In a plain browser the interface loads the server list straight from its public API, and makes up pings, countries,
an installed DayZ and which mods are on this computer, the same for each server every time, so every screen can be
worked on. Launching and mod downloads only work in the desktop app.

## Test

```sh
pnpm test                                                          # frontend and release script unit tests
pnpm test:desktop                                                  # built UI and IPC scenario in an isolated desktop fixture
pnpm bench:servers                                                 # 10,000-row server list sort and search benchmark
cargo test --manifest-path src-tauri/Cargo.toml --workspace        # backend and updater unit tests
cargo test --manifest-path src-tauri/Cargo.toml -- --ignored       # live checks against the real server list and Workshop
pnpm lint                                                          # lint the frontend and scripts (cargo clippy covers the backend)
pnpm format                                                        # format the frontend and backend
pnpm format:check                                                  # check formatting without modifying files (CI fails on diffs)
```

See [launcher-checks.md](launcher-checks.md) for what `pnpm test:desktop` and `pnpm bench:servers` cover.

`.github/workflows/verification.yml` runs nightly and on manual dispatch in GitHub Actions. It checks the Kani proofs in
`src-tauri/proofs.rs` on Linux and runs expanded property-test suites with `PROPTEST_CASES=1024` and `FC_RUNS=1024`.

## Build

```sh
pnpm dist:linux   # Linux AppImage, .deb and .rpm, built in an Ubuntu 22.04 container
pnpm dist:cross   # Windows installer, cross-built from Linux
pnpm dist         # Windows installer, on Windows
```

Cross-building for Windows needs `nsis`, `lld`, `llvm`, `clang`, `cargo-xwin` and the `x86_64-pc-windows-msvc` Rust
target (`rustup target add x86_64-pc-windows-msvc`, again after each Rust version bump). The installer lands in
`src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.
`cargo check --manifest-path src-tauri/Cargo.toml --target x86_64-pc-windows-msvc` type-checks the Windows-only code
without a full build.

`pnpm dist:linux` needs podman. It builds inside Ubuntu 22.04 (`scripts/linux-build.Containerfile`), because Linux
programs only run on systems at least as new as the one they were built on: built there, they run on Ubuntu 22.04,
Debian 12 and newer. The builds land in `src-tauri/target/linux/release/bundle/{appimage,deb,rpm}/`. The first run
sets up the container and takes a while; later runs reuse its caches, and only set it up again when the Containerfile
or the Rust version changes. `pnpm app` and `pnpm app:build` still build directly on this machine, for development.
CI pulls the container from GitHub's container registry instead of setting it up each run; a push to `main` that
changes it publishes the new one there.

Each build stops if `CHANGELOG.md` has no section for the version being built (see [Releasing](#releasing)).

CI also tries out each build: it installs the Windows build silently and starts it, starts the Linux AppImage under
Xvfb, and fails if either closes within 20 seconds (`scripts/smoke-test.ts`). Then `node scripts/publish-update.ts
check` goes through publishing with both builds as far as it can without the signing key, so a release script that no
longer fits the builds or the changelog fails on an ordinary push rather than on release day.

## Windows and Linux

The launcher ships for both, and a feature, fix or release that only works on one of them is not finished.

- **Windows:** an NSIS installer and the launcher's own title bar. Mods are linked into the DayZ folder with
  junctions, and DayZ starts through `DayZ_BE.exe`. Steam is found through the registry.
- **Linux:** an AppImage, a `.deb` and an `.rpm`, all with the system title bar. Each install updates itself in its own
  format. Updates download in the background and the AppImage installs them when it closes, as the Windows build does;
  `.deb` and `.rpm` updates ask for the password, as system packages do, so they wait for Restart to update. Mods are
  linked with symlinks, and
  DayZ starts through `steam -applaunch`, so Steam runs it under Proton with BattlEye. Steam is found in
  `~/.steam/steam`, `~/.local/share/Steam`, `~/.steam/debian-installation`, and the Flatpak and Snap folders. When the
  game is in the Flatpak's library, or the Flatpak is the only Steam, it starts through
  `flatpak run com.valvesoftware.Steam -applaunch` instead. DayZ can freeze under Proton when `vm.max_map_count` is
  below 1048576, as on Ubuntu 22.04 and Debian 12, so the server panel warns then and shows the commands to raise it.
  On first run the AppImage offers to add itself to the app menu (also in Settings > Launcher): it moves the AppImage
  to `~/Applications/Flare-Launcher.AppImage`, writes `~/.local/share/applications/flare-launcher.desktop` and an icon,
  then reopens from the new place.
- Steam's library ships per platform: `src-tauri/steam_api64.dll` through `tauri.windows.conf.json` and
  `src-tauri/libsteam_api.so` through `tauri.linux.conf.json`. Both are Valve's redistributable Steamworks library,
  copied from the `steamworks-sys` crate.
- DayZ is a Windows program on both, so anything passed to the game (such as `-mod=` paths) stays Windows-style.
- Join links (`flare-launcher://join/<address>`) are registered by the Windows installer and by the `.deb` and `.rpm`
  packages, both from `plugins.deep-link` in `tauri.conf.json`. The AppImage registers them when it adds itself to the
  app menu. A link opened while the launcher is running goes to the open window rather than starting a second copy.

When writing code:

- Put platform differences behind `cfg(windows)` / `cfg(target_os = "linux")` in Rust, with both branches written, not
  one branch and a `todo!()`. Keep the frontend platform-neutral: ask the backend or the window rather than sniffing the
  user agent.
- Anything platform-specific added to bundling (resources, libraries) goes in `tauri.windows.conf.json` or
  `tauri.linux.conf.json`, not in the shared `tauri.conf.json`.
- Wording must suit both: "this computer", not "this PC" or "Windows", unless the text is about one platform only.

Before opening a pull request:

- Build both, `pnpm dist:cross` and `pnpm dist:linux`. Both must succeed.
- Run the Linux build, not just compile it. Under Xvfb for most things; for anything about the window or title bar,
  under Weston nested in Xvfb with `GDK_BACKEND=wayland`, because Ubuntu uses Wayland and behaves differently from X11.
  The window is created with the system title bar because Wayland ignores turning it on later.
- Say in the pull request which platform-specific parts you couldn't test (anything needing real Steam, DayZ or
  Windows).

What hasn't been tried for real yet: finding Steam through the registry, junctions, starting `DayZ_BE.exe`, the Windows
ping path and mod downloads compile for Windows but haven't been run on a Windows PC with Steam and DayZ installed. The
download screens have only been exercised against a simulated Steam. On Linux, the AppImage starts, loads the server
list and pings servers, but joining, mod downloads and launching through Proton haven't been tried with Steam and DayZ
installed. The Discord status has been tried against Discord on Windows, but not on Linux, including its Flatpak and
Snap packages. Join links haven't been opened from a browser on either platform.

## DayZ's mistakes

Workarounds for things DayZ itself gets wrong. Check them against each DayZ update, and remove each one once DayZ fixes
it.

- **`no3rd` the wrong way round, in early DayZ 1.30 builds.** A server's `no3rd` tag should mean first person only,
  but 1.30 servers before build 164423 send it when third person is on (`thirdPersonView` 1, or `disable3rdPerson=0`
  when that's not set) or on in vehicles only (2), and leave it off when third person is off (0). Checked against the
  1.30.164200 server program and with server names in the list: 3PP servers carried it, 1PP servers mostly didn't.
  In game, the server applies the setting correctly; only the tag is wrong. 1.30.164423 sends it the right way
  again. The launcher reads it the other way round for servers it asks directly on the older builds
  (`first_person_only` in `src-tauri/src/servers.rs`), and the crawler does the same for the launcher's own list
  (`Settings::from_keywords` in the crawler's `flare-a2s`). Remove both once no servers run 1.30 builds older than
  164423.

## Languages

The interface is translated with [Lingui](https://lingui.dev). It's written in British English (`en-GB`), which is
also what any other language falls back to, and comes in American English (`en-US`), French (`fr`), German (`de`)
and Spanish (`es`) too. Each language's catalogue is a file in `src/locales/`, packaged with the app as a file of its
own and loaded when chosen in Settings > Appearance. Match this computer, the default, uses the computer's language when
the launcher has it.

- To add a language, add it to `locales` in `lingui.config.ts`, to `Locale` in `src/lib/types.ts` and to `LOCALES` in
  `src/lib/i18n.ts` (named in itself), run `pnpm i18n`, then translate every entry of its new `.po` file. A test fails
  while any message is untranslated or a translation drops a placeholder or tag.
- French addresses the player as "vous", German as "du" and Spanish as "tú".

- Mark interface text where it's written: `<Trans>Refresh</Trans>` in JSX, and `t` from `useLingui()` for
  attributes, toasts and other strings. Use `msg` for labels kept in module-level constants and translate them when
  shown, since module code runs before the language loads. Counts go through `plural`.
- After changing interface text, run `pnpm i18n` to update the catalogues, and commit them with the change. CI fails
  when they're out of date.
- `en-US.po` only needs the messages spelled differently, such as "Minimise" or "favourite"; the rest fall back to
  British English. A test fails when a message with a British spelling has no American translation.
- Text the Rust backend shows the player is written with `text!("Couldn't find {host}.", host = host)`. It reaches the
  interface as its English template and values and is translated there. Templates are listed in
  `src/lib/backend-messages.ts`; a test fails when the list and the Rust code differ. Text from elsewhere, such as the
  system's own error messages, goes in a placeholder and isn't translated.
- Server, mod and map names, release notes and the Discord activity aren't translated.

## Layout

- `src/`: the interface. `App.tsx` holds the state, `components/` the screens, `lib/filter.ts` the filtering and
  sorting, `lib/backend.ts` every call into Rust, `lib/i18n.ts` loading languages and `locales/` their catalogues.
- `src/ui/`: the window frame (title bar, top navigation, settings dialog and updates), the theme in `theme.css`, and in
  `components/` the basic controls such as buttons, dialogs and menus. Its text is translated through the list in
  `src/lib/shared-messages.ts`, which a test keeps in step with `src/ui/lib/messages.ts`.
- `src-tauri/src/servers.rs`: downloads and caches the server list. A refresh downloads only the player counts when
  the list hasn't changed. A server the list marked verified keeps its badge for an hour while the list leaves it out,
  as during a restart.
- `src-tauri/src/query.rs`: ICMP ping for latency and Steam A2S_INFO queries for player counts.
- `src-tauri/src/countries.rs`: finds the country a server's address is in, from the table in
  `src-tauri/data/countries.bin`. `pnpm countries` rebuilds it from DB-IP's free IP to Country Lite database, which
  Settings > About credits as its licence asks.
- `src-tauri/src/steam.rs`: finds Steam, DayZ and the Workshop folder, and reads which mods the player is subscribed to.
- `src-tauri/src/mod_hash.rs`: hashes the mods on this computer the way DayZ does, to spot those a server runs a
  different version of.
- `src-tauri/src/launch.rs`: links mods into `<DayZ>/!dzsl` and starts the game.
- `src-tauri/src/workshop.rs`: subscribes to, downloads and unsubscribes from mods through Steamworks.
- `src-tauri/src/discord.rs`: shows the Discord status, the launcher and whether DayZ is running, never the server.
  Its art comes from the Flare Launcher application in Discord's developer portal, as the asset `logo`.
- `src-tauri/crates/tauri-plugin-flare-updater/`: checks for, downloads and installs launcher updates. It's a Tauri
  plugin, so it's a crate of its own in the same Cargo workspace; run Cargo with `--workspace` (or `fmt --all`) to
  include it.
- `src-tauri/src/report.rs`: builds and sends the problem report a player can choose to send when something fails,
  using fixed failure categories. The per-report diagnostics switch adds fixed events, launch exit codes and boolean
  Steam and installation checks. Never send raw logs, paths, command lines or IDs. The native sender checks that the report matches a
  recent preview. Reports go to the stats dashboard (stats.darkzone.dev), where they're read on its Reports page.
  A debug build sends them to `DZSL_REPORT_URL` instead when it's set.
- `src/lib/usage.ts` counts UTC periods locally after setup or upgrade review. Basic submissions have no ID.
  The optional detailed usage credential authorises deletion, so keep it out of logs and reports. `src-tauri/src/usage.rs`
  sends to the dashboard's `POST /api/usage`. Debug builds only send when `FLARE_USAGE_TEST_URL` points at a
  test endpoint. Apply the dashboard's 0003 migration and deploy the Worker before releasing a sending build.
- `PRIVACY.md` supplies the offline policy in Settings → Privacy. Keep the download site's `/privacy` page in sync.
- `src-tauri/src/app_menu.rs`: on Linux, moves the AppImage to `~/Applications` and adds it to the app menu.
- `src-tauri/src/desktop.rs`: on Linux, integrates the window theme and title bar buttons and clears AppImage
  environment variables before launching desktop programs.
- `src-tauri/src/credentials.rs`: stores and removes remembered server passwords in Windows Credential Manager or Linux
  Secret Service.
- `src-tauri/src/lan.rs`: searches the local network and looks up servers directly by address.
- `src-tauri/src/population.rs`: fetches partitioned hourly population history from `servers.darkzone.dev`.
- `src-tauri/src/discovery.rs`: imports favourites from a DZSA `settings.json` file and shows desktop notifications for
  server alerts.
- `src-tauri/src/links.rs`: reads join links, which select a server for the player to join. They're shared as
  `https://flarelauncher.app/join/<address>`, a page on the download site that opens the launcher.
- `src-tauri/proofs.rs`: Kani formal verification proofs for Workshop status classification and A2S wire decoding.
- `src-tauri/windows/installer-hooks.nsh`: removes an install made under the launcher's old name.
- `scripts/`: the release tooling. `publish-update.ts` gives the release script in `scripts/release/` the launcher's
  builds. `CHANGELOG.md` holds every version's notes, read through `scripts/release/changelog.js`.
- `docs/scope.md`: what the launcher is for, what it won't do, and how to judge a new feature.
- `docs/design.md`: the visual rules the launcher follows.
- `docs/launcher-checks.md`: the desktop test fixture scenario and server list benchmark.
- `docs/commit-messages.md`: how commit messages are written.
- `docs/release-notes.md`: how release notes in `CHANGELOG.md` are written.
- `src-tauri/icons/source.svg`: the icon artwork. Regenerate the icon set with `pnpm tauri icon src-tauri/icons/source.svg`.

## Before pushing

1. Review the full set of outgoing commits and the state of the project they produce.
2. Check `README.md` and all other project documentation, including the guides in `docs/`, root-level notices,
   privacy information and generated references. Verify that the documented behaviour, commands, requirements
   and links are current, even in files the commits leave untouched.
3. Correct stale documentation and include the fixes in the push. Regenerate affected references from their
   sources. Follow [release-notes.md](release-notes.md) for changelog entries.
4. Check the final outgoing changes to confirm the documentation fixes are committed. If anything remains
   unverified, flag it before pushing.

## Releasing

Releases are built and published by the Release workflow (`.github/workflows/release.yml`) on GitHub Actions: it builds
the Windows installer and the Linux AppImage, .deb and .rpm, signs them, publishes them as the GitHub release
`v<version>` and then updates the update feed. Every release carries both platforms: the workflow publishes nothing
unless both built.

The update feed is on Cloudflare R2, at `https://updates.darkzone.dev/dayz-server-launcher/`: `latest.json` for the
stable channel and `beta.json` for beta, each pointing at the builds on its version's GitHub release. The workflow
writes it with the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. A stable release also updates `beta.json`
when it is newer than the latest beta. Builds are signed with the update signing key, kept at
`~/.dayz-server-launcher/update-signing-key` (back it up: without it no further updates can be shipped) and in the
repository secret `TAURI_SIGNING_PRIVATE_KEY`. The launcher refuses an update whose signature or signed version doesn't
match the public key in `src-tauri/tauri.conf.json`.

The Windows build is also signed with a code signing certificate, so Windows names the publisher instead of warning
about an unknown one. The certificate is kept in Certum's cloud and reached through SimplySign Desktop, which the
Windows build job installs and signs in to with the repository secrets `CERTUM_USERNAME` (the SimplySign account's
email) and `CERTUM_TOTP_SECRET` (the `secret=` value of the `otpauth://` link SimplySign gave when the account was
activated). Tauri signs the launcher, its uninstaller and the installer while bundling, before the update signature is
added. The certificate expires on 2027-10-14; renewing it changes its thumbprint, which is in `build.yml`. To check
signing without releasing, run the CI workflow from the Actions tab with "Sign the Windows build".

Release stable versions every two to four weeks, from what has collected on `main`. Each stable release asks every
player to update, so a steady rhythm keeps that to once or twice a month. Anything that needs trying sooner goes out as
a beta. Release a stable fix early only when players can't find, prepare for or join servers, such as a broken server
list, mod download or Play.

The version number tells players how much has changed, so choose it by what the release notes say:

- **Major** (`2.0.0`) only when players have to do something, or something they rely on stops working: a release with
  an "Action needed:" bullet, a removed feature with no alternative, or dropping support for a system the launcher
  ran on. Not because a release is large.
- **Minor** (`1.3.0`) when there's something new players will use or look for, or something they rely on behaves
  differently: a new feature, setting, column, filter or language.
- **Patch** (`1.2.1`) for everything else: fixes, speed, clearer wording and translations. Small touches, such as a
  link or a credit, are a patch too, even when the release notes mention them.

Updates only ever offer a higher version, so a number can't be taken back once it's released. A beta takes the number
of the release it leads to (`1.3.0-beta.1` before `1.3.0`), and when it's unclear which a release is, choose the
smaller bump.

1. `pnpm bump <version>` sets the version in `package.json` (which `tauri.conf.json` reads), `Cargo.toml` and
   `Cargo.lock`, and adds a dated section for it at the top of `CHANGELOG.md`. `1.2.0` is stable, `1.2.0-beta.1` is
   beta.
2. Write the release notes in that section, following [release-notes.md](release-notes.md).
3. Commit and push, then `pnpm release`. It checks the release notes, waits for CI to pass on the commit, tags it
   `v<version>` and pushes the tag, which starts the workflow. It refuses to run with uncommitted or unpushed changes,
   and doesn't tag a commit CI failed on, since a pushed tag can't be reused for a fix. Follow the build with
   `gh run watch`.

To build a tag again (after a failed run, say), run the Release workflow from the Actions tab on `main` and enter the tag
(or `gh workflow run release.yml -f tag=v<version>`). The workflow comes from `main`, so fixes to it apply, and the code
from the tag. It replaces that release's builds.

To try the update flow without publishing, write a feed to a folder with `pnpm release:feed <dir> <url>`, serve the
folder at `<url>`, and start a development build with `FLARE_UPDATE_TEST_URL=<url>`. Development builds otherwise walk
through a pretend update in the window instead.

## The download page

The download page at [flarelauncher.app](https://flarelauncher.app) is kept separately. It reads the update feed for
its downloads and this repo's `CHANGELOG.md` for its changelog, both when visited, so a release needs nothing from it.
