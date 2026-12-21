# Third-party components

Flare Launcher's own code is under the GNU General Public License v3 (see [LICENSE](LICENSE)). It also ships these
components, which keep their own licences.

## Steamworks API

`src-tauri/steam_api64.dll` (Windows) and `src-tauri/libsteam_api.so` (Linux) are the Steamworks API redistributables
from Valve Corporation, copied from the [`steamworks-sys`](https://crates.io/crates/steamworks-sys) crate. They are not
covered by the GPL. They are included so the launcher can download Workshop mods through the Steam client, and are
distributed under Valve's Steamworks SDK terms. Steam and Steamworks are trademarks of Valve Corporation.

## DayZ screenshot

The [DayZ screenshot](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/221100/ss_0487147f80e9350d9c655deb7f3d25b3876a1958.1920x1080.jpg)
in `src/assets/dayz-hills.jpg` is from [DayZ on Steam](https://store.steampowered.com/app/221100/DayZ/).
The image belongs to Bohemia Interactive and is outside the licence for Flare's code.

## Fonts

The launcher bundles these fonts under the SIL Open Font License 1.1.

- [Barlow Condensed](licenses/OFL-barlow-condensed.txt) © 2017 The Barlow Project Authors
- [IBM Plex Sans](licenses/OFL-ibm-plex-sans.txt) © 2019 IBM Corp.
- [JetBrains Mono](licenses/OFL-jetbrains-mono.txt) © 2020 The JetBrains Mono Project Authors

## Libraries

The Rust and JavaScript libraries the launcher is built with, such as Tauri, React and Radix UI, are listed in
`src-tauri/Cargo.toml` and `package.json` (and in full in `src-tauri/Cargo.lock` and `pnpm-lock.yaml`). Almost all
use permissive licences such as MIT, Apache 2.0, ISC, BSD or Zlib; a few use the Mozilla Public License 2.0 or the
Unicode and CDLA-Permissive data licences. All of them are compatible with the GPL v3.
