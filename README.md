<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="Flare Launcher icon">
  <h1>Flare Launcher</h1>
  <p>Find a server. Get the mods. Jump straight in.</p>
  <p>
    <a href="https://github.com/CallMeLewis/flare-launcher/releases/latest"><img src="https://img.shields.io/github/v/release/CallMeLewis/flare-launcher?display_name=tag&amp;sort=semver" alt="Latest release"></a>
    <a href="https://github.com/CallMeLewis/flare-launcher/actions/workflows/ci.yml"><img src="https://github.com/CallMeLewis/flare-launcher/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  </p>
</div>

Flare Launcher is a server browser and mod launcher for DayZ, for Windows and Linux. Pick a server and press Play. It
downloads the mods that server needs through Steam, then starts the game and joins.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/launcher-light.webp">
  <img src="docs/launcher-dark.webp" alt="Flare Launcher 2.0 server browser">
</picture>

## Download

Get the latest version from **[flarelauncher.app](https://flarelauncher.app)**. It picks
the right download for your computer. The launcher keeps itself up to date after that. See what changed in each
version in [CHANGELOG.md](CHANGELOG.md).

You need Steam with DayZ installed.

- **Windows 10 and 11.** Download from the official site above or the [GitHub releases](https://github.com/CallMeLewis/flare-launcher/releases).
- **Linux.** Choose the `.deb` (Ubuntu, Debian, Mint), the `.rpm` (Fedora, openSUSE) or the AppImage (Steam Deck,
  Arch and any other Linux). Open the `.deb` or `.rpm` to install it. For the AppImage, allow it to run as a program
  (right-click it, then Properties), double-click it, and add it to your app menu during first-time setup or when
  prompted. DayZ runs through Steam's Proton. Works on Ubuntu 22.04, Debian 12 and newer.

## What it does

- Browse around 10,000 DayZ servers with live ping and player counts, then filter by map, mod, ping, version, server
  type or servers ready to play.
- Keep favourite, recent and LAN servers at hand, join directly by IP, find similar servers and check population charts
  or alerts.
- Inspect the mods a server requires, download them without starting the game, and update, verify or unsubscribe from
  Workshop mods in one place.
- Launch DayZ and join in one click, automatically downloading any missing or outdated mods through Steam with your
  DayZ startup options applied.
- Customise the launcher with light and dark themes, interface scaling, multiple languages and searchable settings.

## Privacy

From v2.1.0-beta.7, basic usage statistics count active installations, repeat use and detected DayZ starts without an installation ID.
You can turn them off during setup or in Settings → Privacy. Detailed usage statistics are optional and off by default.

Read the [privacy policy](PRIVACY.md) for how Flare Launcher handles network requests and local data. From v2.1.0-beta.6, Settings → Privacy provides controls for live server queries, Discord activity, recent
servers, saved passwords, diagnostic reports and an offline copy of the policy, with initial choices during first-time
setup.

From v2.1.0-beta.9, you can include extra diagnostics in individual problem reports. This is off by default. Review the installation checks and recent events before sending.

## Contact

- **Help and support.** Email [support@flarelauncher.app](mailto:support@flarelauncher.app).
- **Security.** Report vulnerabilities privately to [security@flarelauncher.app](mailto:security@flarelauncher.app).
- **Privacy.** Send privacy questions, complaints and data requests to [privacy@flarelauncher.app](mailto:privacy@flarelauncher.app).
- **General enquiries.** Email [contact@flarelauncher.app](mailto:contact@flarelauncher.app).

## Building it yourself

See [docs/development.md](docs/development.md) for running it from source, tests and how releases are made.

## Licence

Flare Launcher is free software under the [GNU General Public License v3 or later](LICENSE) (`GPL-3.0-or-later`). The
name and icon aren't covered by the licence. If you share a modified version, give it a name and icon of its own. See
[TRADEMARKS.md](TRADEMARKS.md). Third-party components, including Steam's library, map artwork, country data, flags and
fonts, are listed in [NOTICE.md](NOTICE.md).

Flare Launcher is an independent project. It is not made or endorsed by Bohemia Interactive. DayZ is a trademark of
Bohemia Interactive a.s.
