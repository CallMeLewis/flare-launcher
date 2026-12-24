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
  The installer is signed. SmartScreen can still warn about a new release. Check Properties → Digital Signatures,
  select the signature and open Details. Verify the signature is valid and the publisher matches the official release.
  Stop if the signature is missing, invalid or unexpected.
- **Linux.** Choose the `.deb` (Ubuntu, Debian, Mint), the `.rpm` (Fedora, openSUSE) or the AppImage (Steam Deck,
  Arch and any other Linux). Open the `.deb` or `.rpm` to install it. For the AppImage, allow it to run as a program
  (right-click it, then Properties), double-click it, and add it to your app menu during first-time setup or when
  prompted. DayZ runs through Steam's Proton. Works on Ubuntu 22.04, Debian 12 and newer.

## What it does

In stable 2.0, Flare Launcher includes these core features.

- Lists about 10,000 DayZ servers, with live ping and player counts.
- Search by server name, map, address or mod, and narrow the list with filters for map, version, mods, ping, server
  type and more.
- Keeps your favourite, recently joined and LAN servers at hand, plus direct lookup with Join by IP.
- Shows the mods a server needs below the list and in Details. Play downloads any that are missing or out of date, then
  starts DayZ and joins.
- Download mods only in Details and the server menu gets a server's mods without starting the game, and the Workshop
  mods page updates, verifies and unsubscribes mods.
- Launch options for common DayZ startup settings, plus your own.
- Light and dark themes, interface scaling, five languages and stable and beta update channels.

The 2.1 beta channel (up to 2.1.0-beta.5) adds these improvements.

- Server discovery with the Ready to play filter, Find similar servers, Population and alerts, and favourites import
  from a compatible launcher settings file.
- Per-mod updates on the Workshop mods page, plus an automatic Steam startup prompt for mod downloads and unsubscribes.
- The Welcome tour, searchable Settings, and optional country flags and full country names in Region.

## Privacy

Read the [privacy policy](PRIVACY.md). Unreleased builds on `main` after 2.1.0-beta.5 add Settings → Privacy with the
full controls for live server queries, Discord activity, recent servers, saved passwords, diagnostic reports and the
offline privacy policy. First-time setup lets you choose live server queries and Discord activity before browsing
starts. Stable 2.0 and beta builds up to 2.1.0-beta.5 do not include the Privacy section yet.

## Building it yourself

See [docs/development.md](docs/development.md) for running it from source, tests and how releases are made.

## Licence

Flare Launcher is free software under the [GNU General Public License v3 or later](LICENSE) (`GPL-3.0-or-later`). The
name and icon aren't covered by the licence. If you share a modified version, give it a name and icon of its own. See
[TRADEMARKS.md](TRADEMARKS.md). Third-party components, including Steam's library, map artwork, country data, flags and
fonts, are listed in [NOTICE.md](NOTICE.md).

Flare Launcher is an independent project. It is not made or endorsed by Bohemia Interactive. DayZ is a trademark of
Bohemia Interactive a.s.
