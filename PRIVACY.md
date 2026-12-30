# Flare Launcher privacy policy

Last updated 30 December 2026.

## Privacy at a glance

- No advertising. Basic usage statistics are on by default without an installation ID. Detailed usage statistics are off by default and use a random installation ID if enabled.
- No Flare account is needed to browse servers or play.
- Flare does not sell your personal information.
- Remembered server passwords are stored in your computer's credential store.
- Diagnostic reports are voluntary, and you can review them in full before sending.
- Manage your privacy controls in Settings → Privacy from v2.1.0-beta.6.

## About Flare

Flare Launcher is an independent project developed and operated by Lewis Caddick, based in the United Kingdom. I am the data controller responsible for the personal information processed through Flare Launcher and its associated services. For privacy enquiries, complaints or requests concerning your personal information, contact privacy@flarelauncher.app.

This policy covers the Flare Launcher desktop app for Windows and Linux, the website at flarelauncher.app (including redirects from www.flarelauncher.app and flare.darkzone.dev), the server list and crawler services at servers.darkzone.dev and crawler.darkzone.dev, the update feed at updates.darkzone.dev and the reporting and aggregate statistics service at stats.darkzone.dev. It applies to players and server owners worldwide who use these services.

## Differences between launcher versions

v2.0.0 stable and v2.1.0-beta.5 differ in several ways from v2.1.0-beta.6 and the forthcoming v2.1 stable release.

In v2.0.0 and v2.1.0-beta.5, Flare downloads the server list from servers.darkzone.dev and falls back to dayzsalauncher.com if servers.darkzone.dev is unavailable, stale or in an unsupported format. Live server queries are always on. Discord activity is on by default and can be turned off in Settings → Launcher. There is no Settings → Privacy section, no live server queries toggle, no recent history controls, no button to forget all saved passwords at once and no offline policy viewer. Voluntary problem reports include up to 30 recent in-memory log lines scrubbed to hide your home folder path, scrubbed error details and your full operating system and Linux kernel version.

From v2.1.0-beta.6, Flare uses only servers.darkzone.dev for the public server list, with no fallback to dayzsalauncher.com and with server list redirects disabled. Discord activity is off by default on new installations. First-time setup lets you choose Discord activity and live server queries before Flare contacts individual servers. Settings → Privacy lets you manage those choices, turn recent server history on or off, clear recent history, forget all saved server passwords, send a problem report and read this policy offline in English. Voluntary problem reports use fixed failure categories, a simplified operating system name and version without custom kernel text and optional fixed-text diagnostic events that are off by default.

## Browsing servers

Flare downloads the public server list and live player counts from servers.darkzone.dev. Requests include the launcher version in the user agent. In v2.0.0 and v2.1.0-beta.5 only, Flare may fall back to dayzsalauncher.com if servers.darkzone.dev cannot be used.

Population charts request one of 64 server groups from servers.darkzone.dev using a local hash of the server address and select the individual server chart on your computer, so the chart request contains a group number rather than the individual server address. Search, filters and IP-to-country lookups run locally on your computer.

Live server queries are on by default. From v2.1.0-beta.6, you can turn them off during setup or in Settings → Privacy before Flare contacts individual servers. While live queries are enabled, and always in v2.0.0 and v2.1.0-beta.5, Flare can contact game servers directly as you browse, sort by ping, filter, check mods, refresh saved servers or use alerts. Game server operators can see your network IP address even if you never join.

With live queries off from v2.1.0-beta.6, Flare still downloads the server list. Direct actions you start yourself, such as refreshing a single server, submitting an address, searching your local network (LAN) or joining a game, can still contact servers directly. Alerts stop, and a join link waits for you to submit the address. Opening a shared web join link at flarelauncher.app/join sends the server address in its URL to flarelauncher.app.

## Steam and DayZ

Flare reads local Steam and DayZ files, and Steam registry entries on Windows or local registry files on Linux, to find DayZ, read the installed DayZ version, locate installed mods and identify the active Steam account's Workshop subscriptions. The Steam account number is used only locally to select subscriptions and is not sent to Flare services. Importing favourites from a DZSA Launcher settings file reads only favourite server addresses locally and ignores other fields.

Flare asks api.steampowered.com about public Steam Workshop item IDs for server mods and, when you open Workshop mods or use Ready to play, your subscribed mods. Downloading mods through Steam subscribes your Steam account to them, and Steam can continue downloading after you cancel in Flare. You can unsubscribe in Workshop mods or in Steam. Steam and DayZ handle their own network connections and data under Valve's and Bohemia Interactive's own policies.

## What stays on your computer

Flare saves preferences, character name, custom DayZ folder, extra launch parameters, favourites, sort and filter choices, window position and size and up to 30 recent server addresses with their cached details in local app storage on your computer. These persist between launches.

From v2.1.0-beta.6, turning off recent history in Settings → Privacy stops new entries, and Clear history removes recent entries and cached details unless also saved as favourites. Remove favourites separately, and clear a setting to remove its value.

Remembered server passwords are stored in Windows Credential Manager on Windows or Linux Secret Service (such as GNOME Keyring or KWallet) on Linux. You can forget them individually in the password dialog or, from v2.1.0-beta.6, all together in Settings → Privacy. Flare passes a server password to DayZ through launch arguments, including through Steam on Linux. Other local software with access to process arguments may see it. Use a unique game password and keep secrets out of extra parameters.

## Discord

In v2.0.0 and v2.1.0-beta.5, Discord activity is on by default and you can disable it in Settings → Launcher. From v2.1.0-beta.6, Discord activity is off by default on new installations and can be changed during setup or in Settings → Privacy.

When Discord activity is enabled, Flare connects to the Discord desktop app on your computer over its local connection to show when you are browsing servers or in game and when play started. It never shares which server you are viewing or playing on. Discord controls who can see your activity under Discord's own policy. Turning the setting off disconnects immediately.

## Launcher usage statistics

From v2.1.0-beta.7, you can choose what to share during setup or when upgrading. Flare waits until you finish setup or answer the upgrade prompt before sending usage statistics. You can change your choices in Settings → Privacy. Turning off basic usage statistics also turns off detailed usage statistics. Automatic updates and voluntary problem reports have separate controls.

Basic usage statistics help me see how often people return to Flare and launch DayZ. Flare saves three dates on your computer, using UTC. These are the first and most recent days you used Flare while sharing statistics and the first day it detected DayZ running in the most recent week you launched it.

Once a day when you use Flare, it reports whether you’re new or returning, whether this is your first visit this week or month and whether it’s been 1, 7 or 30 days since you started sharing. It includes your Flare version, operating system and update channel. Each time Flare detects DayZ starting, it counts that launch separately and reports whether it’s the first that week.

Basic counts include no installation ID or saved dates. The server adds them to combined totals, so individual contributions can’t be removed. Turning off basic usage statistics clears the dates on your computer.

Detailed usage statistics are off by default. They help me spot problems and understand which parts of Flare people use. Daily records cover how often you open Flare, the minutes you’re active, the sections you visit, how long the server list takes to load and whether it loads successfully. They also include the results of DayZ launches, mod downloads, updates and file checks.

If you turn on detailed usage statistics, Flare creates a random secret on your computer and sends it with each detailed update. The server uses a one-way hash of that secret as an installation ID to link records from the same installation across days.

Neither setting shares your Steam ID, server addresses, searches, mod names or passwords. Flare sends usage statistics to stats.darkzone.dev. Cloudflare sees your IP address to handle requests and apply rate limits. The usage database does not store IP addresses.

Turning off detailed usage statistics stops new reports. Flare keeps the secret on your computer so you can delete past records or resume sharing under the same ID. To delete those records, choose Delete detailed data in Settings → Privacy. This turns both settings off and asks the server to delete the detailed records for this installation. Flare removes the local secret once deletion succeeds. If you’re offline, try again when you reconnect. If you clear Flare’s app data first, you lose the secret needed to request deletion.

## Updates and aggregate counts

Installed copies check updates.darkzone.dev on startup and every 6 hours unless you disable automatic updates in Settings → About. Checks send the app version, operating system, installation format and update channel, without any unique player or device ID. Update downloads also contact GitHub.

I collect daily aggregate statistics from Cloudflare traffic analytics for updates.darkzone.dev and flarelauncher.app, covering update checks by country, version, operating system, installation format and channel, download thank-you page visits by platform and country and blocked firewall paths, together with daily GitHub release download totals.

## Problem reports

Flare keeps up to 30 recent log lines in memory until it closes and does not write them to disk. Problem reports are voluntary, and you can review the full details before sending them to stats.darkzone.dev.

From v2.1.0-beta.6, a report includes the problem area, a fixed failure category, app version, simplified operating system name and version, installation format, update channel, Steam setup type, whether DayZ was found, installed DayZ version, low Linux map count if applicable and optional fixed-text diagnostic events that are off by default. From v2.1.0-beta.9, switching on extra diagnostics for a single report adds recent fixed events, launch command exit codes and checks for a custom game folder, Steam detection, the DayZ and BattlEye executables, the Steam manifest, the Workshop folder and, on Linux, the local Proton prefix. These checks send yes or no answers without paths, launch arguments, account IDs or raw logs. In v2.0.0 and v2.1.0-beta.5, a report also includes up to 30 recent in-memory log lines scrubbed to replace your home folder path with a tilde, scrubbed error details and your full operating system and Linux kernel version. In all versions, your optional note (up to 1,000 characters) is sent as written, so leave out names, addresses, passwords and personal details.

The report service uses your connection IP address only for rate limiting (up to 5 reports per minute per IP address) and does not store your IP address with the report. The private dashboard at stats.darkzone.dev stores the report, optional note, receipt time and issue status for troubleshooting.

To request deletion of a report, email privacy@flarelauncher.app with the approximate time, app version and category of the earlier report, or send a new report containing those details. Avoid unnecessary personal details in your request. Because Flare does not assign a player or device ID or store IP addresses with reports, I may need enough details to identify a specific report.

## Website and cookies

The website at flarelauncher.app offers launcher downloads, release notes read from GitHub, join links, public server checks at flarelauncher.app/check and server owner verification at flarelauncher.app/owners. All fonts, styles and scripts are self-hosted on flarelauncher.app, without advertising scripts or cross-site tracking by Flare.

You can browse the site without signing in. Cloudflare may set security cookies to protect the site against abuse. When you sign in at flarelauncher.app/owners, the site uses authentication and session cookies to complete sign-in and keep you signed in.

To prevent abuse, Cloudflare rate limiting counts POST requests per IP address on flarelauncher.app/owners and sign-in routes (up to 20 per minute) and on flarelauncher.app/check (up to 6 per minute) without storing IP addresses in the website database.

## Server owners, checks, crawler and public listings

Server owners can optionally sign in at flarelauncher.app/owners with Discord, GitHub or Google to verify up to 20 servers and optionally add a full server name beyond the 63 bytes DayZ sends. Each sign-in service creates a separate account. Flare asks each provider for the minimum profile information it allows, meaning Discord identify scope, no extra GitHub scope beyond basic public profile and Google openid and profile scopes.

The website stores only your display name, sign-in provider name, provider user ID, active sessions and added server claims in a Cloudflare D1 database. It does not request or store your email address (storing only a non-routable internal placeholder required by the authentication library), profile picture, provider access or refresh tokens, session IP address or browser user agent. You can sign out, remove individual servers or delete your account directly on flarelauncher.app/owners, which deletes your account record, provider link, sessions and server claims from the site database.

Adding a server generates a verification code valid for 48 hours to place at the start of your server's public description. If another owner later verifies control of the same server through its description, the earlier claim is removed. Anyone can also submit a public server IP address and port at flarelauncher.app/check without signing in to check listing status and prompt the crawler to test the server.

An automated crawler hosted on Hetzner in Finland queries public DayZ servers over UDP, reads public Steam server lists and Workshop metadata and checks active server claims and checks from flarelauncher.app. The crawler publishes public server listings, live player counts, verified badges, optional owner-supplied full server names and up to 30 days of hourly peak player counts per server where available to servers.darkzone.dev. Owner account names and provider user IDs are not published in the server list. Request observability logging is disabled on the servers.darkzone.dev Worker so it does not log who downloads the server list.

## Operator dashboard

The private dashboard at stats.darkzone.dev is password-protected for my own use and stores daily aggregate update checks, download counts, blocked firewall paths, GitHub download counts, basic usage totals, optional detailed usage statistics and voluntary problem reports in a Cloudflare D1 database.

For security, failed dashboard sign-in attempts temporarily record the requesting IP address and timestamp in D1 for 15 minutes to prevent password guessing. My signed-in dashboard session uses a strictly necessary signed cookie lasting 30 days.

## Email and contact

Flare uses four email addresses on the flarelauncher.app domain. Use privacy@flarelauncher.app for privacy enquiries, complaints, report deletion and data rights requests, security@flarelauncher.app for private security vulnerability reports, support@flarelauncher.app for help and support and contact@flarelauncher.app for general enquiries.

When you email any of those four addresses, Cloudflare Email Routing forwards your message to my Microsoft inbox. I receive your email address, sender details, message contents and any attachments you choose to send so I can read and respond to your message.

Please leave out passwords and unnecessary personal details. Cloudflare and Microsoft process forwarded email under their own privacy policies and security controls.

## Lawful bases for processing

Where data protection laws such as the UK GDPR or EU GDPR require a lawful basis for processing personal data, I rely on the bases below depending on how you use Flare.

Delivering the server list, live player counts, population charts, website downloads, release notes, join links, public Steam Workshop lookups and direct game server queries (live queries, ping, manual address lookup and LAN search) relies on my legitimate interests in operating and delivering the launcher and website, subject to your live server query controls from v2.1.0-beta.6.

Discord activity is on by default in v2.0.0 and v2.1.0-beta.5. I rely on legitimate interests in providing game status sharing for players and their friends. You can turn it off in Settings → Launcher. New installations from v2.1.0-beta.6 start with this feature off. Upgrades can retain an earlier setting, including an enabled one. You can change it in Settings → Privacy at any time.

Automatic update checks and aggregate update and download counts without unique identifiers rely on legitimate interests in keeping the launcher secure and up to date and measuring aggregate adoption, with automatic checks configurable in Settings → About.

For basic usage statistics I rely on legitimate interests in improving the launcher where permitted. Detailed usage statistics rely on your consent. You can withdraw it in Settings → Privacy without affecting processing before withdrawal.

Voluntary problem reports sent to stats.darkzone.dev rely on your voluntary choice to review and submit a report, together with legitimate interests in diagnosing and fixing software faults.

Server owner accounts, OAuth sign-in, strictly necessary authentication and session cookies, server ownership claims and optional full server names on flarelauncher.app/owners rely on my legitimate interests in verifying server ownership and protecting access to server management tools.

Public server checks at flarelauncher.app/check, automated crawler querying of public DayZ servers and publishing public server listings and 30-day hourly peak counts rely on legitimate interests in maintaining an accurate public DayZ server directory free from fake servers and helping server owners check listing status.

Rate limiting, firewall blocking, Cloudflare edge protection and operator dashboard sign-in lockout protection rely on legitimate interests in protecting Flare services against abuse, floods and unauthorised access.

Handling emails sent to privacy@flarelauncher.app, security@flarelauncher.app, support@flarelauncher.app and contact@flarelauncher.app relies on legitimate interests in responding to enquiries, support requests, security reports and general correspondence, and on compliance with a legal obligation where an email involves a statutory privacy rights request or another legal requirement.

Where processing relies on legitimate interests, you may have the right to object under applicable law. Where processing relies on consent, you can withdraw it at any time without affecting earlier processing.

## Service providers and recipients

Flare relies on Cloudflare to host flarelauncher.app, servers.darkzone.dev, updates.darkzone.dev and stats.darkzone.dev, including Workers, R2 storage, D1 databases, edge caching, rate limiting, firewall protection, traffic analytics and Cloudflare Email Routing for privacy@flarelauncher.app, security@flarelauncher.app, support@flarelauncher.app and contact@flarelauncher.app. Worker observability is enabled on flarelauncher.app and stats.darkzone.dev and disabled on servers.darkzone.dev.

Hetzner (Helsinki, Finland) hosts the automated crawler that queries public DayZ servers and uploads server lists and population files to Cloudflare R2.

Microsoft hosts the inbox that receives forwarded emails sent to privacy@flarelauncher.app, security@flarelauncher.app, support@flarelauncher.app and contact@flarelauncher.app so I can read and reply to them.

Other independent services you may interact with through Flare include GitHub (source code, release downloads, changelog and optional owner sign-in), Valve and Steam (public Workshop metadata, local mod downloads, game launch and public server lists), Discord (optional local activity status, optional owner sign-in and private server-list health alerts sent to me), Google (optional owner sign-in), Bohemia Interactive (DayZ once launched), individual DayZ server operators you query or join and, in v2.0.0 and v2.1.0-beta.5 only, dayzsalauncher.com as a server list fallback.

Contacted services and their network providers can see your IP address and request time and may keep their own logs under their own privacy policies. Clearing data on your computer does not delete remote records.

## International data transfers

I am based in the United Kingdom, and Flare serves players and server owners worldwide. Flare uses Cloudflare's global edge network, Hetzner in Helsinki, Finland and Microsoft for forwarded email, and you may also interact through Flare with independent services such as GitHub, Valve, Discord, Google, Bohemia Interactive and individual game server operators that operate internationally including in the United States. As a result, network request details and information you submit may be transferred to and processed outside your country of residence, including outside the United Kingdom and the European Economic Area.

The safeguards required for a transfer depend on the recipient, the destination and the law that applies. These may include an adequacy decision recognising the destination’s data protection standards or contractual safeguards covering how the recipient handles your information.

If you would like further details about where your personal information is processed or want to ask whether a copy of any applicable transfer safeguard is available, email privacy@flarelauncher.app.

## How long data is kept

Local preferences and favourites stay on your computer until you change or remove them or clear the app data. Turning history off stops new entries. Use Clear history separately to remove existing entries. Remembered passwords stay in your system credential store until removed. The launcher discards its in-memory log when it closes.

Website server checks submitted at flarelauncher.app/check older than 24 hours are removed from the database when the next check starts.

Server owner accounts and server claims on flarelauncher.app/owners are kept until you remove a server, another verified owner takes over the server claim or you delete your account. The 48-hour verification code period is code validity only and does not automatically delete an expired unverified claim record until you renew or remove it or delete your account. Owner sessions expire after 30 days and renew when you return after 1 day, or end immediately when you sign out or delete your account.

The public server list and live player counts on servers.darkzone.dev refresh continuously. Hourly peak player counts per server are kept for up to 30 days where available. A daily compressed backup of crawler state is stored privately in Cloudflare R2 for recovery.

Voluntary problem reports on stats.darkzone.dev are kept while needed to diagnose, fix and verify software issues and until manually deleted, with no automatic expiry currently configured.

Emails sent to privacy@flarelauncher.app, security@flarelauncher.app, support@flarelauncher.app and contact@flarelauncher.app are kept in my Microsoft inbox while needed to handle your message and maintain a record of any request or resolution, and until manually deleted, with no automatic expiry currently configured.

Detailed usage records are kept for 90 UTC days and removed at the next scheduled clean-up, or sooner if you choose Delete detailed data in Settings → Privacy.

The stats dashboard stores daily aggregate totals without unique IDs or IP addresses in D1 with no automatic expiry and keeps collection run logs for 30 days. Failed dashboard sign-in attempts on stats.darkzone.dev are removed after 15 minutes on the next sign-in attempt. Rate-limit counters apply only for their 1-minute counting window. Cloudflare, Hetzner, Microsoft and other external services and network providers set their own retention periods for their operational logs and analytics under their own privacy policies, and Flare does not set a single retention period for those services.

## Children

Flare Launcher is a companion tool for DayZ, a game intended for mature audiences, and is not directed at children. I do not knowingly collect personal data from children under the age of digital consent in their country without required parental consent. Server owner sign-in uses Discord, GitHub or Google accounts, which each apply their own minimum age requirements.

If you believe a child has provided personal data to Flare, such as in a problem report note, an email or a server owner account, email privacy@flarelauncher.app so I can review and delete it.

## Your privacy rights and complaints

Depending on where you live, including in the United Kingdom, the European Economic Area, Switzerland, parts of the United States, Canada, Australia, Brazil or other regions with privacy laws, you may have rights over personal data held about you. Where applicable under local law, these rights can include requesting access to or a copy of your data, correcting inaccurate data, deleting your data, objecting to or restricting certain processing, withdrawing consent where processing relies on consent and data portability.

You can use built-in controls at any time without contacting me, including changing settings, clearing local history or forgetting passwords in the launcher and removing servers or deleting your server owner account on flarelauncher.app/owners. To exercise other privacy rights or raise a privacy complaint directly with me, email privacy@flarelauncher.app. For voluntary problem reports, sending a new report with the approximate time, app version and category of the earlier report also remains available. Because Flare does not assign player IDs or store IP addresses with problem reports, I may need enough details to locate and verify the relevant record.

If you have a concern about how your personal data is handled, you have the right to lodge a complaint with a data protection authority or privacy regulator. In the United Kingdom, you can contact the Information Commissioner's Office (ICO) at ico.org.uk. If you live outside the United Kingdom, you can complain to your local data protection authority or privacy regulator in your country, state or province. You are welcome to contact me first at privacy@flarelauncher.app so I can try to resolve your concern directly, and your regulator may ask what steps you have already taken.

## Changes to this policy

When Flare Launcher or its supporting services change, I will update this policy and its revision date in the source repository, at flarelauncher.app/privacy and in the offline copy included from v2.1.0-beta.6.
