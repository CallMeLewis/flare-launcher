# Flare Launcher design

Signal puts navigation across the top, the server browser across the full window and launch controls below the selected list. On Windows the brand and the space between navigation and Settings drag the window. Linux retains its system title bar.

## Colour and type

Use the semantic tokens in `src/ui/theme.css` and the launcher-specific styles in `src/globals.css`. System follows the computer. Dark uses a charcoal canvas with warm white text. Light uses pale paper with dark ink. Orange identifies the primary action, current section and selected row. Pair status colours with icons, labels or values.

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | #151716 | #F5F4EF |
| Surface | #202320 | #FFFEF9 |
| Text | #F5F1E7 | #191B18 |
| Secondary text | #B7BBB3 | #4E544E |
| Primary action | #FF6941 | #AD3517 |
| Selected row | #302621 | #F9E1D4 |

Use bundled Barlow Condensed for section headings, IBM Plex Sans for controls and prose, and JetBrains Mono with tabular figures for data. Keep server names as their owners wrote them. The launch deck and start dialog use local map artwork, with the shared landscape as a fallback. A text label identifies the actual map.

## Density

Fixed chrome takes 246px of vertical space at normal interface scaling, with 48px for the title bar, 60px for the toolbar, 36px for column headings and 102px for the launch deck. The Workshop mods footer is 92px high. Server and mod rows are 44px high, compact server rows are 36px high and the favourites divider is 28px high. Keep the virtualiser and rendered rows at the same height.

At 2560 × 1440 with normal interface scaling, 1194px remains for rows, fitting 27 full standard rows or 33 compact rows. At the default 1440 × 860 window (1120 × 640 minimum), 614px remains for 13 standard rows or 17 compact rows. Warnings, background jobs and the favourites divider reduce the row count, and interface scaling changes the effective viewport. Below 1024px navigation uses icons and the table omits In-game time. Below 1100px active filter chips fold into the Filters count. Below 1280px the deck hides its artwork and Settings shows its icon only.

After setup, a desktop with at least 3000 × 1600 logical pixels can show a one-time offer to enlarge the interface. Suggest 125%, or 150% on a desktop of at least 3600 × 2000 when the window can still fit 1120 × 640 after zooming. Leave the size unchanged until the player chooses. Remember either answer and respect manual size changes in Settings > Appearance.

## Buttons

Use the [Flare button family](https://www.figma.com/design/lF2hVgdcqT68DG43cHpbzC?node-id=6-233) through the shared Button component. Give the current task one primary action, such as Play or Apply filters. Settings rows can have none. Use secondary for Details and Browse, outline for Join by IP and Download mods only, and ghost for Cancel and familiar utilities. Use danger for Unsubscribe and destructive for the final confirmation. Use warning when continuing carries a risk.

Standard buttons are 36px high with 6px corners. Use 30px for compact controls. Keep Play and Details at the same 36px height and use the solid fill to distinguish Play. Keep the visible keyboard focus ring distinct from selection. Label icon-only actions, expose toggles with aria-pressed and mark ongoing operations aria-busy while preventing repeat activation.

## Server browser

- Keep the selected server when it remains in the list. Otherwise show the first available server. An address lookup may select a server outside the current filters. Leave empty lists clear of launch controls.
- Each list has its own search and filters. Apply filters commits the choices and Escape discards them. Clear filters resets the filters immediately, keeps the search and closes the menu. Standing preferences for All servers persist between sessions. Outside Ready to play and Find similar servers, pinned favourites in All servers still follow the search and stay above the filtered results.
- The server count doubles as a refresh button. F5 also refreshes the current list. Settings > Appearance > Server list holds the Compact view, Show country flags and Show full country names switches. All three persist independently. Region defaults to a two-letter code.
- Up and Down select rows, Home and End jump, Enter plays and Shift+F10 opens the row menu. Keep focus distinct from selection.
- Details grows the launch bar upward from its fixed bottom edge. The image fills the bar's height. The server name, copyable address and Play move up together, revealing settings and required mods beneath them. Show missing mods first, then any version differences. Respect reduced motion. Escape returns focus to Details.

## Downloads and launch

- The Mods column compares the server list with the local Workshop inventory. Check the selected server separately. Show a byte total only when every size is known. Use an upper bound for pending updates and estimate remaining time only while a known total is advancing.
- Keep progress and cancellation available when a player browses another server or switches to Mods. Offer Download mods only in Details and the server context menu.
- In Workshop mods, use Space to toggle the active row. Keep the selection summary and actions below the list. Warn about affected favourites before unsubscribing.
- Open a separate dialog for passwords. Show launch progress, success and failures using the actual result. Keep the full diagnostic report available alongside its summary before sending.

## Dialogs and accessibility

First-time setup offers a short tour or direct access to the server list. The tour highlights the live controls and blocks interaction with them. Players can skip it, use the arrow keys to navigate and replay it from Settings > Launcher > Welcome tour. When launch controls are unavailable, the last step introduces Appearance instead.

Use the shared sizing rules in `src/ui/dialogs.css` and `src/ui/settings/settings.css`. Keep long content scrollable at larger interface scales. Restore keyboard focus to the opener when closing a dialog. Give keyboard and touch users access to controls that appear on hover. Respect reduced motion and avoid entry animations on virtualised rows.
