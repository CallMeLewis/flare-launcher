# Flare Launcher privacy policy

This policy covers the Windows and Linux desktop launcher. You can use Flare without a Flare account. Open Settings → Privacy to change sharing and storage choices.

## Browsing servers

Flare gets the server list and player counts from servers.darkzone.dev. If that fails, it asks dayzsalauncher.com. Requests include the launcher version. Population charts request one of 64 groups of servers and select the chart on your computer. Search, filters and country lookups run locally.

Live server queries are on by default. You can turn them off during setup, before Flare starts contacting individual servers. While enabled, Flare can contact servers as you browse, sort by ping, filter, check mods, refresh saved servers or use alerts. Operators can see your network IP address even if you never join.

With live queries off, Flare still downloads the server list. Refreshing an individual server, submitting an address, searching the LAN or joining a game can contact servers directly. Alerts stop. A join link waits for you to submit the address. Opening a shared web link also gives flarelauncher.app the server address in its URL.

## Steam and DayZ

Flare reads local Steam and DayZ files to find the game, installed mods and the active account’s subscriptions. It uses the account number locally to select subscriptions. It asks api.steampowered.com about Workshop item IDs for server mods and, when you open Workshop mods or use Ready to play, your subscriptions.

Downloading mods through Steam subscribes your Steam account to them. Steam can continue after you cancel in Flare. Unsubscribe in Workshop mods or Steam. Steam and the game handle their own network connections and data.

## What stays on this computer

Flare saves preferences, character name, game folder, extra parameters, favourites and up to 30 recent server addresses with their details in local app storage. These persist between launches. Disable history to stop new entries. Clear history removes recent entries and their cached details unless also saved as favourites. Remove favourites separately. Clear a setting to remove its value.

Remembered server passwords use Windows Credential Manager or Linux Secret Service. Forget them individually in the password dialog or all together in Privacy. Flare passes a server password to DayZ through launch arguments, including through Steam on Linux. Software with access to process arguments may see it. Use a unique game password. Keep secrets out of extra parameters.

## Discord

Discord activity is off on new installations. If you enable it, Flare tells the Discord app on this computer when you are browsing or playing and when play started. It leaves out the server. Discord controls who can see the activity. Turn it off in Privacy to disconnect.

## Updates and usage counts

Installed copies check updates.darkzone.dev on startup and periodically unless you disable automatic updates in Settings → About. Checks include the app version, operating system, installation format and update channel. Downloads can also contact GitHub. The developer collects aggregate statistics including checks by country, version, platform and channel, and download totals. A check does not contain a unique player or device ID.

## Problem reports

Flare keeps up to 30 recent log lines in memory until it closes. Reports are voluntary. Review the full details before sending to stats.darkzone.dev. Reports include the problem, app and system versions, installation details and, if available, a failure category and game information. Recent diagnostic events are optional and use fixed descriptions. Your note is sent as written. Leave out names, addresses and secrets.

The report service uses the connection IP for rate limiting. The dashboard stores the report, note and receipt time for troubleshooting. Reports can remain until manually deleted. To request deletion, send a new report with the approximate time, app version and category of the earlier report. Avoid personal details. Without a player ID it may be difficult to identify an individual report.

## Network services

Contacted services and their network providers can see your IP address and request time. They may keep their own logs. Clearing data on this computer does not delete remote records. Flare does not set a single retention period for those services.
