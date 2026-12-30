# Changelog

What changed in each version of Flare Launcher, newest first.

## 2.1.0-beta.9 - 2026-12-30

- In Send a report, turn on Include extra diagnostics to share game file checks, recent events and launch errors. This is off by default and applies only to that report.
- If the command to start DayZ fails, Flare now shows what to try next without waiting the full 90 seconds.
- Flare skips old installations where the game is missing. On Linux, it also finds the right Steam installation when you select a linked game folder or Steam Flatpak has moved its files.

## 2.1.0-beta.8 - 2026-12-24

- The server list loads faster and uses less memory.
- Pings for servers on screen and servers you refresh now jump ahead of servers waiting in the background.
- Flare now checks mods less often as you browse servers or reopen Mods, while Refresh and Play still check right away.
- Fixed brief connection errors failing a mod download straight away, so a download can recover without having to start it again.

## 2.1.0-beta.7 - 2026-12-24

- Choose which usage statistics to share during setup, when upgrading or in Settings > Privacy. Basic counts of repeat visits and DayZ launches are on by default without an installation ID. Detailed statistics are off by default and use a random installation ID for 90 days. You can delete those records in Settings > Privacy.

## 2.1.0-beta.6 - 2026-12-24

- Action needed: password parameters are no longer allowed in Settings > Game > Extra parameters, so any saved password parameter and all options after it have been removed. If you had one there, enter server passwords when joining instead and add back any other options you still need.
- New Settings > Privacy page with controls for Live server queries, Discord activity, Remember recently joined servers, clearing recent server history, forgetting all saved server passwords, sending problem reports and reading the privacy policy offline. Turning Live server queries off stops automatic background checks and alerts while still letting you refresh or join servers directly.
- First-time setup now lets you choose Live server queries and Discord activity before Flare contacts individual servers or shares activity. Discord activity now starts off on new installations.
- Before downloading Workshop mods for the first time, Flare now shows a one-time notice explaining that Steam subscribes your account to them and may keep downloading if you cancel in Flare.
- Problem reports now show the full details before sending, include simplified operating system details and standard failure categories instead of detailed logs, and keep recent diagnostic events optional and off by default.
- The public server list now uses only Flare's own list and no longer falls back to another source if it is unavailable.
- The Mods page now shows subscriptions only for the Steam account currently signed in, updating when you switch accounts and asking you to sign in to Steam when no account is active.
- Fixed servers that report an invalid DayZ version showing a false version mismatch warning, displaying it in the server panel or appearing in the Game version filter.

## 2.1.0-beta.5 - 2026-12-24

- When Steam isn't running, Flare now offers to open Steam and continue your mod download or unsubscribe once it starts. It also retries briefly if Steam is still signing in.
- On the Mods page, unsubscribing from multiple mods now shows progress, works through large selections in smaller groups and retries brief Steam errors. Any mods already removed stay cleared if Steam stops responding partway through.
- Fixed servers that list a mod without a Workshop ID failing with unclear Steam errors. Those mods are now marked No Workshop ID in the server panel, and joining tells you to ask the server owner for installation instructions.

## 2.1.0-beta.4 - 2026-12-22

- Take a guided tour of the server browser during first-time setup or from Settings > Launcher > Welcome tour.
- In Settings > Appearance > Server list, you can now show country flags, full country names or both in the Region column.
- On high-resolution displays with small text, Flare offers a larger interface. You can change the size at any time in Settings > Appearance.
- Clear filters now closes the filter menu and updates the list immediately, keeping your search.
- Empty servers now appear by default. Flare keeps your saved choice for Hide empty servers.
- Fixed server names appearing as rows of boxes. If no readable name remains, Flare shows the server address.
- Fixed server details spreading across the bottom bar on servers without mods.
- Fixed map artwork being cropped too tightly on wide displays.

## 2.1.0-beta.3 - 2026-12-22

- Join by IP and shared links now use the server list to find servers on unusual query ports and check the live reply before selecting a server.
- On the Mods page, choose Update or Download next to a mod to get just that mod in one click. Use the toolbar button to update all mods.

## 2.1.0-beta.2 - 2026-12-21

- Search Settings to find an option and change it directly in the results. Related options are grouped together on each page.
- Compact view has moved from the server toolbar to Settings > Appearance > Server list.
- The server toolbar gives search more space, makes Join by IP and Refresh easier to find and shows the number of active filters.
- On the Mods page, update all available mods in one click. The selection box at the top of the list is always visible, and Unsubscribe appears below the list when you select mods.
- Buttons, text and spacing are more consistent across light and dark themes, with clearer keyboard focus and larger click targets.
- First-time setup and the extra parameters preview in Settings > Game now fit better in smaller windows.

## 2.1.0-beta.1 - 2026-12-21

- New Ready to play option in Filters shows servers whose listed mods are already installed and up to date.
- Right-click a server and choose Find similar servers to see others with the same map and camera perspective and at least half of each server's mods in common.
- Right-click a server and choose Population and alerts to see peak player counts over 24 hours, 7 days or 30 days. History starts on 21 December, and gaps mean no counts were recorded.
- In the same panel, choose a one-off notification when a slot is available or the server comes back online. Keep Flare open to receive it.
- Use the import button in Favourites to add servers from a compatible launcher settings file without replacing your existing favourites.
- Server details and the launch window now show artwork for 18 maps.
- The server panel now says Size unknown when Flare can't confirm the total download size.

## 2.0.0 - 2026-12-21

- New Compact view in the server toolbar fits more servers on screen and remembers your choice next time.
- The redesigned server browser keeps the selected server's details and Play button below the list. Open Details to see its required mods and refresh the server.
- Sorting large server lists by name or country is much faster.
- The server panel now tells you when it's using the last known mod list, and the Mods page flags versions it couldn't check.
- Favourites and Recent still work when the public server list fails to load, and refreshing now checks every saved server, even if you have more than 64.
- Fixed the 1PP and 3PP filters showing some DayZ 1.30 servers under the wrong perspective.
- Fixed cancelling a mod download sometimes starting DayZ anyway.
- Fixed Update all trying to download mods that are no longer available.
- Fixed joining straight after opening the launcher sometimes saying DayZ couldn't be found.
- The launcher now stays open if DayZ takes too long to start, even if you normally close or minimise it automatically.
- Fixed a downloaded update from the previous channel installing after you switched channels.

## 1.9.0 - 2026-11-30

- New Refresh this server button next to the favourite star in the server panel to recheck ping, players, queue and mods. The panel also checks which mods the server runs when you select it, so joining uses the current list when the server answers.
- Column headings, labels and badges now use sentence case, and icons shown when a list is empty no longer have boxes around them.
- With Update automatically turned on in Settings > About, updates now download in the background and install when you close the launcher. On Linux, the .deb and .rpm versions still wait for you to choose Restart because installation needs your password.

## 1.8.0 - 2026-11-07

- Improved the look of the server list, server panel and Mods page: colour now only marks what needs your attention, so player counts are no longer amber when a server is full, the search box has more room, flags in the server list show their country code, the server panel shows players, ping and in-game time as large figures at the top, and the Mods page spreads its columns across the window.
- The number of servers and players shown has moved from the toolbar to a bar under the server list.
- Fixed Play failing with "Mods couldn't be linked into the DayZ folder" when your mods are on a drive formatted exFAT or FAT32.
- Fixed the server panel showing a server from another list when the list you're on is empty.

## 1.7.1 - 2026-11-03

- Improved the est. ping shown for servers that don't answer pings: it's now usually within 10 ms of a real ping instead of reading about 25 ms too high, and hovering over est. warns when a server's DDoS protection answered for it, as the server may then be much further away.

## 1.7.0 - 2026-11-03

- New queue count next to a server's player count when players are waiting to join, such as +12 in the server list and 12 queued in the server panel.
- New Play button on each server in the list, shown when you hover over it.
- New time speed next to a server's in-game time in the server list, such as ×6, for servers that speed up time.
- The Country filter in the Filters menu can now pick several countries at once, or whole continents. Thanks to @bzed.
- Player counts in the server list now stay current while the launcher is open, and sorting by Players and Hide empty or Hide full servers use the same up-to-date counts.
- Servers that don't answer pings now show their estimated ping marked est. instead of ~, coloured like any other ping, and hovering over est. explains why; the Ping column no longer repeats ms after every number.
- The line under your favourites at the top of All servers now always shows, so it's clear the sort applies to the servers below it.
- Fixed the Verified tag disappearing from a server for a few minutes, such as while it restarts.
- Fixed servers on DayZ 1.30 or later found on your local network or added by address showing First person only when they allow third person, and the other way round.
- Fixed the Map and Version lists in the Filters menu blending into the menu behind them.
- Removed the bar beside each server's player count; full servers still show their count in amber.

## 1.6.0 - 2026-10-27

- New Verified tag beside a server's name in the server list, and Verified owner in the server panel, for servers whose owners have proved they run them, which also show their full name where DayZ would cut it short. Server owners can verify theirs at flarelauncher.app/owners.
- New warning when a server runs a different version of DayZ than yours: a mark next to its name in the server list, a note in the server panel saying which is newer with Play anyway in place of Play, and a Same as mine choice under Game version in the Filters menu. Double-clicking such a server selects it rather than joining.
- New menu when you right-click a server in the list, with Play, Download mods only, favourites, Copy address and Copy join link. Load mods, next to Play, is now called Download mods only too.
- New join links: Copy join link, in a server's right-click menu or next to its address in the server panel, gives a link that opens the server in Flare Launcher, or offers the launcher to download when it isn't installed.
- Improved the server list: it now includes more servers, its player counts are more up to date, and Refresh is faster.
- Improved the look: a deeper navy in dark mode with matching light colours, clearer fonts for text and numbers, server and mod names in regular weight so long lists are easier to scan, and the current page marked with a green bar in the sidebar.
- The server panel now says how much a server's mods take to download before you join, and a download's progress now covers all of them.
- The server panel now sorts a server's mods into To download, Different from the server and Up to date when any need something, so the ones to deal with stand out.
- Improved the warning about a server running a different version of your mods: it's shorter, hovering a mod shows when it was updated on the Workshop, and the warning goes by itself within a minute of the server catching up.
- Improved mod downloads: they now stop with a message saying what happened when Steam closes or stops making progress, and one mod failing no longer stops the others.
- Improved the messages when mods can't be set up in the DayZ folder, such as when a folder of the same name is in the way.
- First-time setup now says whether DayZ was found, lets you choose its folder if it wasn't, and offers Discord activity.
- It's now clearer what your filters apply to: a line under your favourites at the top of All servers marks where the filtered servers start, and Favourites, Recent and LAN say that filters only apply to All servers.
- Remember password now says when the password will be saved and when it has been.
- Keyboard focus is now shown the same way on every button, field and control, and screen readers now read out the icons that show a mod's or a server's status.
- If something goes wrong in the launcher's window, it now offers to reload instead of staying blank.
- Fixed the mod version warning showing for some Linux servers that hold a mod's files twice, though they run the same version.

## 1.5.1 - 2026-10-18

- Each Settings section's title now stays at the top while you scroll.
- Dropdowns, such as Language in Settings > Launcher, now open below the box instead of on top of it.
- The sidebar is now a little wider.
- Fixed a mismatched arrow on the release notes card beside the update button.

## 1.5.0 - 2026-10-17

- New player count next to the server count above the server list: it adds up the players on the servers shown, so it changes as you filter or search.

## 1.4.0 - 2026-10-16

- New warning in the server panel when the server runs a different version of one of your mods, usually because it hasn't restarted since the mod was updated: the mod is marked in the list, and the warning above Play says the server may turn you away until it restarts.
- On Windows, the installer and the launcher are now signed, so Windows names the publisher instead of warning about an unknown one.
- Right-clicking no longer opens a browser menu with Back, Reload and Inspect; text fields still have Cut, Copy and Paste.

## 1.3.0 - 2026-10-13

- New Send report button when something fails, such as joining a server or downloading mods: you see the whole report and can add a note before sending it, and it never includes server names or addresses.
- New in Settings > About: who made the launcher, and a View on GitHub button.
- Improved the server address in the server panel: click anywhere on it to copy it, and it shows Copied once it's done.

## 1.2.1 - 2026-10-10

- Fixed some servers showing another country's flag, such as Bolivia's servers showing Bonaire's.
- Fixed the Country column sorting in an order that looked random: it now sorts by country name, matching the Filters menu.
- Fixed screen readers reading a server's country twice in the server panel and the Filters menu.

## 1.2.0 - 2026-10-07

- New Country column in the server list, showing each server's flag with the country's name on hover; filter by country in the Filters menu, and see it in the server panel.
- New in the server panel: how long until night falls, or until daylight at night, in real time.
- On Linux, new warning above Play when a system memory setting is too low for DayZ, which can make the game freeze, with the commands to fix it.
- New Spanish language, in Settings > Launcher.
- Improved colours in both themes: the sidebar, server panel and menus stand apart from the server list, search boxes and dropdowns have easier-to-see edges, and in light mode the green, amber and red status text is easier to read.
- Improved Linux support: DayZ is now found when Steam is installed as a Snap or as the older Debian and Ubuntu package, and the game now starts through the Flatpak version of Steam when that's where DayZ is installed.
- Improved French, German and American English wording in several places, including a shorter French perspective label in the server panel that was being cut off.
- On Linux, fixed the window freezing while a .deb or .rpm update asks for your password.
- Fixed the refresh button above the server list being cut off when the window is narrow.

## 1.1.6 - 2026-10-06

- On Windows, the installer now shows the Flare Launcher icon.
- The server list no longer stutters while pings come in when it's filtered or sorted by ping.
- Fixed Refresh not updating servers you added by address, which kept showing their old player count and mods until the launcher was restarted.
- Fixed DayZ sometimes starting twice when you joined a server that needs a password twice in quick succession.
- Fixed the server panel sometimes showing the mods of the server selected before, with the wrong number of mods to download next to Play.
- Fixed the Mods filter listing a mod twice when two Workshop mods share its name; choosing it now finds the servers running either one.
- Fixed Verify and Update on the Mods page sometimes never finishing for mods that were already up to date.
- Fixed a mod you unsubscribed from in the launcher staying off the Mods page after you subscribed to it again in Steam, until the launcher was restarted.
- Fixed switching the update channel in Settings > About sometimes offering the other channel's version.
- On Linux, fixed Settings > Launcher still offering Add to app menu after the launcher had been added, when your home folder's name contains symbols such as $.

## 1.1.5 - 2026-10-05

- The launcher now comes in English (UK), English (US), French and German, and follows your computer's language; choose another in Settings > Launcher > Language.
- New Discord activity: your Discord friends see that you're using Flare Launcher and when you're in game, but never which server you're on; turn it off in Settings > Launcher.
- The toolbar above the server list no longer runs out of room: Add server shows just its icon until the window is wide enough for its name.
- Fixed the warning about mods your favourite servers use ending in "and 2 mores" when unsubscribing.

## 1.1.4 - 2026-10-04

- New Mods page in the sidebar, listing every Workshop mod you're subscribed to with its size, when it was last updated and how many servers use it; search and sort them, update outdated mods, verify them to fix missing or incomplete files, or unsubscribe from the ones you no longer need.
- Settings are now split into Game, for how DayZ starts, and Launcher, for the launcher's look and behaviour, with first-time setup now in Settings > Launcher.

## 1.1.3 - 2026-10-04

- New first-time setup for your character name, intro screens, theme and what happens when DayZ starts; run it again from Settings > General.
- Servers that need a password can now remember it, show what you've typed, and join when you press Enter.
- Improved joining a server: a window now shows DayZ starting until the game opens.
- The Has players and Not full filters are now called Hide empty servers and Hide full servers.

## 1.1.2 - 2026-10-04

- Join by address is now the Add server button, with a plus icon, beside the refresh button, so it's easier to find.

## 1.1.1 - 2026-10-03

- New LAN list in the sidebar, showing the DayZ servers on your network with their mods, ready to join like any other server, even without an internet connection.
- New Join by address button next to the refresh button, for joining a server that isn't in the list by typing its address; favourites and recent servers added this way stay available.
- Play now shows what it is doing, from checking mods to waiting for DayZ to open, and the When DayZ starts setting in Settings > General now waits until the game is running.
- On Linux, fixed Play not starting DayZ from the AppImage on newer systems such as Ubuntu 25.04.
- On Linux, fixed Steam still showing you as playing DayZ after the launcher had finished downloading a server's mods.

## 1.1.0 - 2026-10-03

- New Linux version, as a .deb (Ubuntu, Debian, Mint), an .rpm (Fedora, openSUSE) or an AppImage for any other Linux, on Ubuntu 22.04, Debian 12 and newer: it uses your desktop's own title bar and buttons, and the AppImage offers to add itself to your app menu (also in Settings > General). DayZ runs through Steam's Proton, so install Proton BattlEye Runtime from your Steam library first.
- New light theme: choose Light, Dark or System in Settings > General. System is the default and follows this computer's light or dark setting, so choose Dark to keep the old look.
- New Filters menu next to the search, holding every filter in clear groups, with new ones for server type, ping, offline servers, time of day, BattlEye and mods a server must run. Filters that are on show as chips beside the search, each removable with one click.
- Search now suggests maps, mods and versions as you type; choose one to add it as a filter.
- Servers that stop answering now show as Offline, and favourite or recent servers that drop out of the server list stay in your lists marked Offline instead of disappearing.
- Checking for, downloading and installing updates no longer show pop-up messages: the update button shows how it is going, and its tooltip explains anything that went wrong.
- Settings > General is easier to read: settings are grouped like the rest of Settings, Interface size is a row of buttons, and it now says what an empty Character name does.
- The launcher is now called Flare Launcher, with a new icon. Your settings, favourites and recent servers are kept, and on Windows the old shortcuts are replaced with Flare Launcher ones.
- Favourites now always stay at the top of All servers, whatever filters are on; only the search narrows them.
- Installing a beta version now moves the launcher to the Beta update channel, so you are offered the next beta too. You can switch back in Settings > About.
- Fixed being kicked from a server for a corrupt or modified mod when that mod had been updated on the Workshop but Steam still had the old copy. Play and Load mods now download out-of-date mods as well as missing ones.

## 1.0.4 - 2026-10-03

- Clearer, more consistent wording across the launcher's messages, settings and tooltips, including a plainer explanation of ping.

## 1.0.3 - 2026-10-03

- Fixed updates after changing Update channel in Settings > About: an update downloaded from the channel you left is no longer offered to install, and an update that is already downloading no longer shows as available again.
- Security: servers whose address isn't valid are now left out of the server list, so a bad entry can't change how DayZ is started.

## 1.0.2 - 2026-10-03

- The Settings window is a little wider, and its update button says Up to Date when there is nothing new.
- Fixed two title bars showing at the top of the window after updating to 1.0.1.

## 1.0.1 - 2026-10-03

- The Settings window is bigger, and About is tidier: release notes open from What's new next to the version, and Check for updates automatically now sits at the top.
- Updates are clearer: About shows when the launcher last checked and how far a download has got, and a failed check shows in red with Try again, with a red dot on the update icon in the sidebar.
- The server list is easier to use with a keyboard: it shows an outline when you tab into it, you no longer tab through every favourite star, and screen readers announce the selected server.
- Small labels such as the 1PP tag and the mod names in search results are slightly larger and easier to read.
- The launcher now has its own dark title bar in place of the Windows one. Drag it to move the window, double-click it to maximise.
- Fixed the update icon spinning forever after the launcher had updated.
- Fixed double-clicking a server that needs a password starting DayZ without it. The launcher now asks for the password first.
- Fixed a modded server showing as vanilla when its mods couldn't be loaded (there is now a Try again button), and Play getting stuck on Checking mods.
- Fixed the update channel and automatic update setting looking saved when saving them had failed.

## 1.0.0 - 2026-10-03

- New server browser for thousands of DayZ servers: search by server name, map, IP or mod, filter by map, game version and mods, and keep favourites at the top.
- Live ping and player counts for the servers on screen. A ping marked ~ is an estimate, for servers that don't answer pings.
- Play downloads any mods a server needs through Steam, shows each one's progress, then joins the server. Load mods, next to Play, downloads them without starting DayZ.
- Settings for your character name, interface size, what the launcher does once DayZ starts, launch options such as skipping the intro, and the DayZ folder.
- The launcher checks for updates on its own and installs them when you choose.
