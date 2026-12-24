# Third-party components

Flare Launcher's own code is under the GNU General Public License v3 or later (see [LICENSE](LICENSE)). It also ships
these components, which keep their own licences.

## Steamworks API

`src-tauri/steam_api64.dll` (Windows) and `src-tauri/libsteam_api.so` (Linux) are the Steamworks API redistributables
from Valve Corporation, copied from the [`steamworks-sys`](https://crates.io/crates/steamworks-sys) crate. They are not
covered by the GPL. They are included so the launcher can download Workshop mods through the Steam client, and are
distributed under Valve's Steamworks SDK terms. Steam and Steamworks are trademarks of Valve Corporation.

## DayZ screenshot

The [DayZ screenshot](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/221100/ss_0487147f80e9350d9c655deb7f3d25b3876a1958.1920x1080.jpg)
in `src/assets/dayz-hills.jpg` is from [DayZ on Steam](https://store.steampowered.com/app/221100/DayZ/).
The image belongs to Bohemia Interactive and is outside the licence for Flare's code.

## Map artwork

The WebP crops in `src/assets/maps` come from Bohemia Interactive and the respective map creators.
The images remain the property of their owners and are outside the licence for Flare's code.

| Map ID | Source | Original |
| --- | --- | --- |
| chernarusplus | Bohemia Interactive | [Image](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/221100/ss_0487147f80e9350d9c655deb7f3d25b3876a1958.1920x1080.jpg) |
| enoch | Bohemia Interactive | [Image](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1151700/ss_05c4577c6136cb28f724071bb9e9384b5ac1e8a4.1920x1080.jpg) |
| sakhal | Bohemia Interactive | [Image](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2968040/ss_3be72bb0e027e549a7c2d27de38f9dc0ceedd279.1920x1080.jpg) |
| alteria | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3296994216) | [Image](https://images.steamusercontent.com/ugc/17611093240321424085/92F0F7F95E65994E5CA82B048C6F7576293DE2CF/) |
| banov | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2415195639) | [Image](https://images.steamusercontent.com/ugc/12829672934503044063/8C2985CC064367533C4281CB8B415DD584018BD3/) |
| bitterroot | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2906823750) | [Image](https://images.steamusercontent.com/ugc/2030595258165405405/7EB0E9BCD0A8D1814C85BE2F07D94ED48D9D6794/) |
| chernarus2035 | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3638582966) | Original no longer available<!-- https://images.steamusercontent.com/ugc/13796124490528855127/93E75ED63CA33836C6EED61D3F222D9F481B30E5/ --> |
| chiemsee | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=1580589252) | [Image](https://images.steamusercontent.com/ugc/775121827164181838/20DE9A92491C5E97647666CFADC648E5F164C04B/) |
| deerisle | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=1602372402) | [Image](https://images.steamusercontent.com/ugc/1603799371841456551/E105E78302070FF6FFCC08B44D731F86F038A1A2/) |
| esseker | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2462896799) | [Image](https://images.steamusercontent.com/ugc/1763698400349238715/4F0A641B4F196D5E61933AAD2C6AD1A3BB57DA08/) |
| exclusionzone | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2871587357) | [Image](https://images.steamusercontent.com/ugc/1892100150994151688/280609080C83E916FB788542569DF196E8BD380C/) |
| iztek | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2978912938) | [Image](https://images.steamusercontent.com/ugc/16290506153250481366/7D28DFA25752B1F6CD2496A393926FECC61A530F/) |
| melkart | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2716445223) | [Image](https://images.steamusercontent.com/ugc/2443836672855630256/AA4912A46F57F98FA19455BB475DC9A88CF78F7A/) |
| namalsk | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2289456201) | [Image](https://images.steamusercontent.com/ugc/1833549784598871652/BDAD9EA9517FC5A0C9657A4C4FB07A2EACDF8777/) |
| nhchernobyl | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2727569951) | [Image](https://images.steamusercontent.com/ugc/1815514859110810197/A9B95AFF2E96D30935CA2E02453231791349AC47/) |
| pripyat | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2938009193) | [Image](https://images.steamusercontent.com/ugc/2040735491773752986/C0ED1CD5320C0BC3206A7A677DADFEBD4B3FE978/) |
| rostow | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2344585107) | [Image](https://images.steamusercontent.com/ugc/1664609440933925038/CACF84033A792EA4AC0D0DB0A5BCA70516E512E2/) |
| takistanplus | [Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=2563233742) | [Image](https://images.steamusercontent.com/ugc/1706286890255653391/0BDFFC0013A1F86567255E78FFF048ABF5EA3719/) |

## Fonts

The launcher bundles these fonts under the SIL Open Font License 1.1.

- [Barlow Condensed](licenses/OFL-barlow-condensed.txt) © 2017 The Barlow Project Authors
- [IBM Plex Sans](licenses/OFL-ibm-plex-sans.txt) © 2019 IBM Corp.
- [JetBrains Mono](licenses/OFL-jetbrains-mono.txt) © 2020 The JetBrains Mono Project Authors

## Country data and flags

- `src-tauri/data/countries.bin` is derived by `scripts/update-countries.ts` from IPv4 ranges in the free
  [IP Geolocation by DB-IP](https://db-ip.com) IP to Country Lite database, under CC BY 4.0 and also credited in
  Settings > About.
- Country flag SVGs come from [`country-flag-icons`](https://www.npmjs.com/package/country-flag-icons), under the
  [MIT licence](licenses/MIT-country-flag-icons.txt).

## Libraries

The Rust and JavaScript libraries the launcher is built with, such as Tauri, React and Radix UI, are listed in
`src-tauri/Cargo.toml` and `package.json` (and in full in `src-tauri/Cargo.lock` and `pnpm-lock.yaml`). Almost all
use permissive licences such as MIT, Apache 2.0, ISC, BSD or Zlib; a few use the Mozilla Public License 2.0 or the
Unicode and CDLA-Permissive data licences. All of them are compatible with the GPL v3.
