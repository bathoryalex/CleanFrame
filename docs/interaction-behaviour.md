# Interaction behaviour — 0.6.1

## Home

- Dock and Tiles: Left/Right scrolls the apps without wrapping. Up enters the top-right controls (Alexa switches first, then Wi‑Fi, All apps and Settings); Left/Right moves between them, and Left from the first one focuses the song when Spotify shows one. Down or Back returns to the selected app. The clock is at the top left, or centred.
- OK opens the selected item. Focus alone never launches an app.
- Icons-only apps and controls reveal their names when focused. App presentation and control presentation are independent.
- Back from the app list or Dock opens a choice to stay or open Samsung Home.
- A panel keeps focus within its own controls. Back closes one panel at a time.
- Returning to the running launcher (the remote's Home button, or coming back from another app) always shows the Home screen: open panels close the way Back would close them (the remote test stays open) and focus goes to the apps, with the last app still selected. There is no auto-return timer. Held OK and Back keys act once until the key is released.

## Settings and appearance

Settings opens a grouped overview of large cards in a grid of four columns (each arrow moves to the neighbouring card; the Background card shows the current wallpaper and Typography previews the chosen font): Background, Layout, Typography, Focus, Apps on Home, Language and clock, Wifi QR code settings and Connections (Alexa and Spotify), followed by a Samsung Home card that opens Samsung's Home screen directly. With the Alexa card the nine cards form a 3 x 3 grid with shorter rows. OK opens a group. Appearance groups use a two-pane screen with visible choices on the left and the committed Home preview on the right.

| Group | Choices |
| --- | --- |
| Background | Photo or Dark (Light was removed in 0.30; a saved Light opens as Photo); Wallpaper and Rotation when Photo is active; Picture from phone |
| Layout | Two titled groups. Bottom bar: Dock, Tiles or Modern dock, app display (Text, Icons, Both), colour or minimal icons. Top bar: Separate widgets or Dock, and Text, Icons or Both for Wi‑Fi/All apps/Settings and for Alexa switches |
| Typography | Manrope, Neue Montreal, Mori, Pangram Sans, Geist and Newsreader, when available |
| Focus | Type or Glass; Soft, Frost or Clear tint material |
| Apps on Home | Membership and arrangement editor |
| Language and clock | English or Magyar; 24-hour or 12-hour clock; clock in the Corner, Centre or Large centre; weather Off, Basic (temperature) or Full (with today's high and low) |
| Wifi QR code settings | Network name, password and security for the home-screen QR code |

Up/Down moves between rows (see Settings pages, 0.30). Focus alone changes neither the preview nor saved preferences in these appearance groups. Wallpaper has its own temporary photo preview, described below. OK applies the focused value. A checkmark identifies the applied value; the filled plate identifies remote focus. Applying the current value does not write again.

Material applies with a photo background (the Dock's shelf, and the focused tile in Tiles). Inactive material choices remain visible with an explanation and are skipped during navigation. Their stored value is retained. Wallpaper and rotation are also inactive on flat backgrounds.

A font or photo change applies only after its resources are ready and storage succeeds. A load or storage failure keeps the previous appearance and checkmark, with a Try again action. Back cancels a pending change, leaves the group and keeps completed changes. Late load callbacks cannot apply a cancelled choice. There is no Save button. Returning to a group restores its last choice focus; returning to Settings restores its category focus. Rotation is nested within Background, and Back returns to its Rotation row.

The selected font applies to Home app names, the clock and Home controls, including Newsreader. Settings, All apps, the Home editor and status text retain Manrope. The preview shows the committed Home appearance and its clock continues to update. Pangram faces are available in Nathan's private build when the local files are present; their binaries are not included in the public source. An unavailable optional face is omitted. If the baseline font is slow or missing, Home remains usable with a local fallback and can recover when the font loads.

## Streaming apps

The nine default apps keep their known native IDs. Other installed consumer apps can also be added to Home. Launching uses the public `tizen.application.launch` API with the app's native ID. Missing apps and denied launches produce a real error. No web player, placeholder success page or account credential is embedded.

## All apps

The panel reads `tizen.application.getAppsInfo` on entry and shows the filtered consumer apps alphabetically. Samsung's visibility flag alone also exposes system utilities, so EP packages, background services, ad players, account utilities, placeholders and duplicates are omitted. Known brands use bundled marks. Other apps use their local installed icon, with initials as a fallback.

The five-column grid scrolls with remote focus. OK launches an app; its On Home badge shows membership. Up from the first row reaches Apps on Home, which opens the editor. An API failure shows a retry and keeps saved Home choices. Browser previews report that installed-app discovery and launching require the TV.

## Apps on Home

Open the editor from Settings or All apps. On Home shows the current order on the left. Not on Home shows Recently removed first, followed by other installed apps on the right. Home holds one to nine apps.

- Reorder: OK on an app name picks it up. Up/Down moves it. OK places it and saves the order. Back puts an unplaced app back without saving that move.
- Remove: Right from an app name reaches Remove from Home. OK saves the removal and moves focus to the same app in Recently removed. The app stays installed.
- Add: OK on an app in Not on Home adds it and saves. A recently removed app returns to its previous position within the editing session; another app is added at the end. Focus follows the app to its Remove from Home control, so another OK can reverse the addition.
- Undo reverses a completed addition, removal or reorder from the current editing session. Done or Back closes the editor and keeps completed changes. Undo history ends when the editor closes.

Removing the last Home app or adding a tenth app is prevented. A failed storage write keeps the committed choices and order, with a retry message. Saved native app IDs and names survive a restart or a failed catalogue refresh.

## Art Mode and Samsung screens

Art Mode sends an application control to the installed `org.tizen.art-app`, with `mode=fullscreen` and `requester=mobile`. This aims to enter native Art Mode with its current artwork, without toggling power or changing the selected artwork.

This mode comes from [research on Samsung's Art app](https://github.com/TheFab21/ha-samsungtv-smart/blob/master/notes/QN55LS03FAFXZA/ART_MODE_DECOMPILED.md), on another Tizen 9 Frame model. It is an internal Samsung contract, not a documented public Art API. Its visible behaviour on this exact firmware must be confirmed on the TV.

Samsung Home explicitly launches the original `com.samsung.tv.csfs` app, independently of the new Home assignment. The earlier `com.samsung.tv.coba.newhome` component did not open Smart Hub visibly and is no longer the escape target. Exact on-device destinations are recorded in docs/tv-status.md; launch callbacks alone are not visual proof. There is no blind power-key fallback.

All calls have bounded response handling. A failure leaves CleanFrame usable. No simulated device success views remain. Browser validation cannot confirm the visible Samsung destination.

## Preferences and wallpaper

The launcher stores appearance, Home order, recently removed apps, the last launched Home app, wallpaper and rotation locally. Dock and Tiles share these preferences. The existing `cleanframe.home.v1` key is retained, with a fallback read from `cleanframe.shore.v1`. Every older layout (List, Glass Dock, Glass Grid) now opens as Photo + Dock + Glass; a saved List appearance keeps its other choices and opens as the Dock. App order, wallpaper, rotation and the last Home app are preserved.

The gallery contains 15 bundled wallpapers. Settings → Background → Wallpaper keeps the two-pane Settings frame. Up/Down browses a vertical thumbnail list without wrapping; the right-hand Home preview shows the candidate while the surrounding Settings backdrop stays on the applied photo. OK applies the focused photo and stays in Wallpaper. The tick marks the applied photo and preview status distinguishes unsaved browsing. Back restores the latest applied photo, cancels pending loading and returns to Background’s Wallpaper row. Photo and material assets change as one complete bundle; a failed load restores the applied preview and offers retry. Preview loading waits briefly for remote focus to settle. OK during loading queues application for that photo; another browse move or Back cancels it. Browsing never saves, and repeated OK on the applied photo does not write again.

Settings → Background → Rotation offers Fixed, Each time Home opens, Every 5 minutes, Every 15 minutes and Every hour. Each time Home opens advances once when the launcher loads; a return to the already-running launcher does not advance it. Timed rotation counts only visible Photo Home time in Dock or Tiles. Panels, flat backgrounds and time spent in other apps pause the cycle. Changing the photo or rotation mode starts a new interval.

Launcher wallpaper is separate from native Art Mode. Runtime photos, materials and available fonts are local assets; they do not require the Mac or a network download.

## Sources

- [Samsung Application API](https://developer.samsung.com/smarttv/develop/api-references/tizen-web-device-api-references/application-api.html): installed-app discovery and application control.
- [Samsung application termination guide](https://developer.samsung.com/smarttv/develop/guides/fundamentals/terminating-applications.html): exiting is not treated as a deterministic Samsung Home route.

The native Home operation and startup configuration from 19 October remain separate from this app update. Home from Netflix was confirmed for that configuration; power-on after Netflix remains provisional. Streaming apps retain their own Back navigation. Netflix did not exit on repeated Back in the observed test, so there was no app-exit destination to verify. No global Back interception or key-filter hook was installed. See [TV status](tv-status.md) for device evidence; this behaviour specification is not an installation or visual-verification record for 0.6.0.

## Clock and rendering

## Your picture

Background → Picture from phone shows a QR code for a private ntfy.sh channel (`framehome-` plus 20 random characters, created on the TV and kept in its preferences). The code opens the send page (`docs/send/`, `sendPage` in `app/fork.js`) with the channel in the URL fragment; it resizes photos to at most 1.9 MB, sends videos up to 16 MB unchanged (split into `frame-home-part` messages tagged `u-<id>`, `i-<index>`, `n-<count>` when over 1.9 MB), re-encodes larger ones (up to 60 seconds) at 1080p or 720p with WebCodecs and mp4-muxer, and sends a tagged still before a video. The TV queues a parted video once every part has arrived, downloads the parts in order and joins them. Without `sendPage` it opens the ntfy.sh web page, where the full publish dialog's Attach local file is used. Replayed messages are handled once per session. At power-on, storage can be slow or briefly unavailable: Home starts after four seconds on the first wallpaper's files while the slot waits, load errors are retried, and the saved choice is never changed in the meantime. Only a picture that storage reports as missing switches the background (saved), and the Your picture screen asks for it again. Persistent storage is requested so the browser does not clear it when space runs low. Once the channel exists the TV keeps one streaming request open to it while the app is visible (ntfy.sh allows about one request per five seconds per visitor, so frequent polling is refused), replays messages since the last handled one on reconnect, and falls back to polling every 15 seconds if the stream never opens. A photo sent after the QR screen is closed is therefore still applied. Connection errors show their cause, for example HTTP 429. When an image attachment arrives the TV downloads it, crops it to 16:9 from the centre, and once prepares the same files a bundled wallpaper has: photo, thumbnail, panel backdrop and the four glass materials (the recipe from `scripts/build-materials.mjs`, blurred layers at half resolution). The files are stored in IndexedDB and appear as "Your picture" at the end of the wallpaper list; a new photo replaces the previous one. A video attachment (MP4/H.264, WebM, MOV) is stored as well. Samsung TVs play video on a hardware plane, so a frame copied to canvas is black there; the still for the photo, thumbnail and materials therefore comes from the MP4's embedded cover art when present (scripts/animate-glow.py writes it), then from a canvas grab, and otherwise a neutral dark field is used and the screen says so. The video itself and a muted looping `<video>` layer plays over that photo while Home or a Settings preview shows Your picture; it pauses under sheets and while the app is hidden, and is released when another wallpaper is chosen. Files that are neither pictures nor videos, and files the TV cannot decode (for example HEIC), are reported and leave the background unchanged. The relay host is `relay` in `app/fork.js`.

Home shows the TV's local time in 24-hour format by default, or 12-hour with AM/PM (Hungarian: de./du. before the time). It updates at the minute boundary and on return to the launcher. Date can be switched on: "15 November" in English, "November 15" in Hungarian. In the corner it is a quiet second line under the clock; with a centred clock it shares the smaller line under the clock with the weather.

Centre and Large place a display-size clock with the weather beneath it in the open space above the Dock, over a soft static shade on photos. Proportional digits are used at display size, so the centred clock can shift by a few pixels when a minute changes.

Beside the clock, the weather for the place in `app/fork.js` comes from Open-Meteo (no key) and is cached for an hour: a line icon, the current temperature and, by default, today's high and low. If the request fails, the clock is shown alone.

Language applies at once to every screen. A missing translation falls back to the English text. App names stay as installed.

Photographic materials and blurred panel backgrounds are generated before packaging and stay aligned with the full-screen image. Photo colour and contrast metadata are also prepared offline. Navigation does not sample image pixels, run an optics engine or apply live backdrop blur. Flat backgrounds use matching light or dark panel colours. Focus feedback uses transforms and opacity; reduced motion removes animated scaling and movement while retaining opacity feedback.

## Alexa

Settings → Connections lists Alexa, Spotify and Remote buttons; Alexa and Spotify open their own group, whose Back returns to Connections. Alexa shows **Connect Alexa** until the TV is signed in: OK opens a QR screen (Back or Close cancels; after a failure OK tries again). Once connected the group has **Readings** and **Switches** (On Home), **Groups**, and **Device details** and **Sign out of Alexa** (Account). Each opens a list screen: Up/Down move, OK ticks or opens, Back returns. Readings allow three ticks and Switches four; a further OK says to remove one first. Groups: the first row creates a group with the on-screen keyboard (Up/Down move by a row of 26 keys), then opens its light list; an existing group offers its lights, Rename and Delete (asks first). Remote buttons live only in Connections (they used to be repeated under Alexa and Spotify; it was the same screen): each button opens a list with Nothing, then Spotify actions, the groups and lights, and the apps (see Remote buttons below).

On Home, the readings follow the weather in the caption. The switches come first among the Home controls; OK switches, the tile glows warm while on, and a failed switch reverts. Settings → Layout → Alexa switches chooses Text, Icons or Both; with icons only the focus label names the focused one. An assigned remote button switches its light or group from any screen except the keyboard; an unassigned colour button says where to assign it. Every switch shows a short message above the Dock for about three seconds. Values are read every 5 seconds while there are switches or assigned buttons (otherwise every two minutes) and once on return to the app; nothing is read while the app is hidden. Sign out asks first and clears readings, switches and Alexa button assignments; groups are kept.

## Spotify

Settings → Connections → Spotify shows **Connect Spotify** until the TV is signed in; OK opens the same QR screen as Alexa. Once connected the group has **Now playing on Home** (On/Off, with a note on Play/Pause and skipping) and **Sign out of Spotify** (asks first; also clears buttons set to Spotify). On Home the song shows under the clock (and the date) with its cover, or on its own card at the top left when the clock is centred; paused songs are dimmed with a pause mark. Media keys work from every screen except the keyboard: Play/Pause toggles (Play and Pause keys do what they say), Fast-forward/Next skips forward, Rewind/Previous skips back. Each press shows a short message; while one request is on its way a further press is ignored. Without Premium, with nothing playing, or with an expired sign-in the message says so and the shown state reverts.

## Home layout and Now playing

The Dock sits 48 px above the bottom edge and the clock and Home controls 52 px below the top; the Arrange action and the icons-only app name go above the Dock. The Dock's glass is cropped from the full-frame material at its position, so it follows the move.

When Spotify shows a song, the song is a focusable Home element: Left from the first Home control focuses it, Right returns to the controls, Down/Back go to the apps, OK or a click opens **Now playing**, which fades in over Home like the Wi‑Fi QR code (pre-blurred panel image and shade fade in, the content rises) and fades out on Back. Now playing shows the large cover, device, title, artists, album, a progress bar and four buttons (previous, play/pause, next, Lyrics; play/pause focused first); Left/Right move, OK presses, Back returns. Lyrics toggles a lyrics panel: the cover and controls shrink to the left column, the lines fill the right; synced lines keep the current one bright in the middle, plain lyrics scroll with the progress, and missing lyrics say so. The song's focus is the shared top-row ring (see Top row and Tiles focus). Progress moves every second without a full render; when a song ends, Spotify is asked for the next one.

Assigned remote buttons are shown as a legend above the Dock or Tiles (see Remote buttons). The remote's on-screen colour picker (the 123/colour button) does not reach the app (checked with Remote buttons → Test the remote).

In the icons-only Dock the tiles are 176 px tall with the icons centred; the focused icon moves up and its name rises in under it, inside the tile, sized to fit (24 px down to 18 px, then an ellipsis). Lyrics toggle with a fade (200 ms out, switch, back in) while the lyrics slide in from the right and the cover column settles; lines fade by their distance from the current one (no CSS mask, which on the TV lets the video plane show through).

The song's title and artists scroll slowly back and forth when they do not fit. With the clock centred, the song shares the top row with the Home controls and stops 40 px before the first one; under the clock it may be 760 px wide. Settings → Layout has separate styles for **Wi‑Fi, All apps and Settings** and for **Alexa switches** (Text, Icons, Both); icons-only switches name the focused one in the focus label. Opening the lyrics places the current line at once; only later line changes glide.

## Remote buttons

Settings → Connections → **Remote buttons** lists the red, green, yellow and blue buttons, CH +, CH − and Guide. Each can switch a light or group, run a Spotify action (play or pause, next, previous) or open any app on the TV (the list has Spotify, Alexa and Apps sections; headings are skipped by Up/Down). CH +, CH − and Guide are registered only while something is assigned, so otherwise they keep the TV's own job. The remote's 123/colour button itself does not reach the app. Assigned buttons show as chips centred above the Dock (coloured dot or a CH+/CH−/GUIDE badge and the name; lights on have a warm edge): Show the buttons on Home: **When Home opens and a button is pressed** (six seconds when Home opens or returns, five seconds after an assigned button; default), **Only when a button is pressed** (five seconds after an assigned button), **Always** or **Off**; OK cycles through them.

Alexa switches on Home are toggle tiles: a rounded glass rectangle with the lamp and a small switch, warm when on; the focused one gets a white ring and a slight lift. A group shows as on only when every one of its lights is on; OK on a group that is not fully on turns every light on. Their state is read every 5 seconds while Home is visible, so lights switched elsewhere (for example by voice) catch up. The glass focus behind the Home controls and the song is a rounded rectangle too. The message after a button sits above the legend row, above the Dock. The song widget is always 570 px wide (less only when the Home controls would be closer). In Now playing, Up from the controls focuses the progress bar: Left/Right move 10 seconds and the song jumps there 0.7 seconds after the last press (OK jumps at once). With lyrics open the device line stays, long titles scroll, and lyric lines keep a margin so the enlarged current line is never clipped.

## Clock styles, seconds and Tiles

Settings → Typography → **Clock style**: Classic (the chosen font), Thin (single-stroke SVG numerals), LED (seven-segment SVG digits with faint unlit segments) or Flip (dark split cards; a changing digit's top half folds down in 0.22 s and the lower half follows in 0.24 s, so a second never runs into the next). Settings → Language and clock → **Seconds** adds seconds to every style. The clock ticks just after each whole second (the timer is re-aimed every tick, so it does not drift). Only the time is repainted, never the rest of the caption, and Flip updates only the cards whose digit changed. LED colons glow like lit segments.

Settings → Layout → Layout offers **Dock** and **Tiles**. (The List layout was removed in 0.25; a saved List opens as the Dock.) Tiles is the Dock row without the shelf: every app is its own rounded glass tile with a 12 px gap (one row fits up to 1760 px), using the same focus, paging and names as the Dock. While focus is in the Home controls or on the song, no app tile looks selected; Down still returns to the app last used. Titles keep room for descenders (g, y, p).

## Date details

Language and clock ends with a one-line **Date details** entry (its summary lists what is on) that opens Hungarian holidays (Off/On), Name days (Off/On) and Calendar. With a calendar connected, the page shows Calendar on Home (On/Off) and Disconnect calendar with the time it was last read. On Home the date line reads "22 November · holiday" (holiday in warm yellow), followed by the weather in the centred clock. Below it, each on its own small glass card: today's name days (smaller type, no label), then the calendar card, which starts with a calendar icon and shows up to two of today's remaining events with their start time (all-day events without one), or "Tomorrow" and tomorrow's first events. A new year's holidays are fetched when the year changes (a failed fetch is retried hourly); the calendar is read every 15 minutes while Home is visible and not while the screen is hidden.

## Top row and Tiles focus

Every item in the top row is a card on dark glass: each Alexa switch, one shared card for Wi‑Fi, All apps and Settings, and the song widget (which always has its card, focused or not). Focus looks the same on all of them: lighter glass and a 3 px bright ring, with no moving lens. With the clock in the centre the song card sits at the top left, its top edge level with the other cards (56 px from the top) and its left edge 112 px in, mirroring the controls on the right.

In Tiles, the Focus card (Settings → Style since 0.32) applies: **Glass** turns the focused tile into lighter glass with a soft bright edge, shaped by the Material choice (Soft: even light glass; Frost: brighter at the top; Clear tint: clearer glass with a stronger edge); **Type** keeps the tile dark, rings it and dims the other tiles' icons and names.

## Spotify devices

In Now playing, Up from the progress bar (or from the buttons when there is no progress) focuses the **Playing on …** line, shown with a speaker icon and a chevron (**Choose a device** when nothing is playing). OK opens a **Play on** list over the right side, its top edge fixed 150 px from the top so it does not move when the devices arrive (it shows "Looking for your Spotify devices…" in the same frame first; when the devices arrive the card behind the list grows open over 0.32 s with a transform only, and the rows fade and rise in one after another, 25 ms apart; renders in the meantime wait until the rows are in, so nothing restarts): the devices Spotify reports now, with an icon by type, the current one in green with a tick and focused first, restricted ones dimmed with "Can't be controlled here". Up/Down move (at most seven rows show at once; the window follows the focus, with arrows above and below and an "11 / 14" style counter when there are more), OK on another device moves playback there with the current play or pause state (with nothing playing it asks Spotify to resume there), OK on the current device or Back closes the list. A short message confirms the move or says why it failed (for example Premium required); Now playing reads the player again 1.5 seconds later. With no devices on, the list says to open Spotify on the wanted device; after an error OK tries again.

## Top bar: Separate widgets or Dock

Settings → Layout → Top bar → **Style**. **Separate widgets** is the card row described above. **Dock** draws one glass bar across the full width of the screen at the top edge (152 px tall). Inside it the song card sits on the left (always there, even with the corner clock) and the Alexa switches and Wi‑Fi, All apps and Settings sit on the right as separate tiles, each as tall as the song card (120 px): icon above name, names only or icons only (120 x 120), as set for each group; a switch shows its small toggle under the name and glows warm while on. Focus is the same ring on lighter glass. The corner clock and its lines move below the bar, and the centred clock starts lower. Navigation is unchanged: Up from the apps enters the controls, Left from the first one reaches the song.

## Tiles shadow

In Tiles each tile keeps only a short contact shadow, and the bottom darkening that the Dock's shelf needs is lighter, so no shadow band forms under the row.

## Top Dock bar, refined (0.27)

The Dock bar is 116 px tall. The song card and every tile are 88 px tall, 14 px from the top, and the song starts 14 px from the left edge while the last tile ends 14 px from the right edge. The Alexa switches form their own group, set off from Wi‑Fi QR, All apps and Settings by a gap and a thin divider. Tile names are at most 150 px wide and end with an ellipsis; group names are limited to 12 characters when typed. With Icons chosen for Wi‑Fi QR/All apps/Settings or for the Alexa switches, neither the tile nor a focus label shows a name while moving (a save error is still spelled out). Wi‑Fi is labelled **Wi‑Fi QR**, with a Wi‑Fi icon carrying a small QR mark (also on the Settings card).

## Switch icons

Settings → Connections → Alexa → **Switch icons** lists the current switches with their icon; OK on one opens Light bulb, Fan, Air conditioning, Heating, Plug, TV, Speaker and Switch. The choice is stored per light or group id (`alexaIcons`), so it stays when a switch is removed and added again. A light bulb keeps its lit and unlit drawings; other icons turn warm while on.

## Home button signals

Frame Home returns to the Home screen on a `visibilitychange` to visible (coming back from another app), and also listens for `appcontrol` on `window` and `document` and a `tizenhwkey` named home. On the UE75U8072 (Tizen 9) none of these arrives when the remote's Home button is pressed while Frame Home is already open: the remote test lists nothing. Holding Back was tried as a substitute and did not work on the TV, so it was removed; any remote button can be set to **Frame Home → Home screen** in Remote buttons.

In the Dock bar every Alexa switch tile is 132 px wide (88 px with icons only), names cut with an ellipsis; the divider before Wi‑Fi QR has 18 px on each side.

## 0.27.2

Switches: up to six devices or groups with the top Dock bar (the separate widget row shows the first four); the Switches text says devices, not lights. The Dock bar is lighter glass that fades out over its lower 60 px instead of ending in a line. Switches that are on use a soft warm tint (thin warm edge, muted toggle) instead of bright yellow, in both top bar styles.

## 0.28

**Switches** list: the switches on Home come first, numbered in their Home order, then a "More devices and groups" heading and the rest. OK adds or removes one and keeps the focus on it. Right on a chosen one lifts it (warm outline, up/down mark); Up/Down move it and save the new order at once; OK, Back, Left or Right put it down.

**Top Dock bar** fade: the glass holds to just below the tiles and then thins out along an eased curve over about 110 px (no hard step that reads as a light stripe); the photo's own top shade is off under the bar so two gradients do not overlap.

**Modern dock** (Settings → Layout → Bottom bar → Layout): a full-width glass bar along the bottom edge (380 px, fading upwards with the same eased curve), the photo's bottom scrim off, and app tiles drawn like the top widgets: flat light glass with 16 px corners and a white 3 px ring with lighter glass on focus (in both Focus styles). Geometry, paging and names are those of Tiles.

## 0.28.1

Modern dock: the app row is drawn at 80 % (scaled about its bottom centre) and lowered so the tiles end 14 px above the bottom edge, matching the 14 px above the top bar's widgets; with the smaller tiles up to nine icon tiles fit without paging. The glass behind it is as tall as the tiles plus 14 px, then fades out over 120 px along the same eased curve as the top bar (the script sets its height and gradient). Page cues, the Arrange action and the button legend follow the scaled row. Both bars are a little darker (62 % at the solid part).

## 0.29

The Modern dock is the top bar mirrored: low 96 px tiles 14 px above the bottom edge on a glass band as tall as the tiles plus 14 px, fading upwards over the same height. Icons only: see 0.29.1. Both: flat tiles of one width with the icon on the left and the name beside it (ends with an ellipsis if too long). Text: 232 px tiles with the name centred. When the apps do not fit, as many whole tiles as fit (up to six in Both) are shown and the row pages. Marks are drawn at the smaller size (no scaling), so minimal and colour icons stay crisp.

## 0.29.1

Modern dock, Icons only: back to the 0.28.1 look and behaviour, the Tiles row drawn at 80 % with the focused app's name rising in under its icon. Both: seven 236 px tiles across (short names: Nintendo Switch → Nintendo, Nuvio Legacy → Nuvio), icon and name centred vertically in each tile; the page cues stay on screen.

## Settings pages (0.30)

Every settings page is a column of cards. A card has an optional uppercase heading and rows: Layout has a Bottom bar: apps card and a Top bar: widgets and controls card; Language and clock has the language, a Clock card and a Date and weather card; Background, Focus, Typography and Wi‑Fi QR group their rows the same way; Alexa, Spotify, Connections and Date details keep their own sections as cards.

- **Setting rows** show the name on the left and the current value on the right with a down chevron. OK opens a short list under the row (the applied choice focused and ticked); Up/Down move in it, OK applies and closes it, Back or Left closes it without applying. Left and Right do nothing on a row, so focus alone never changes anything. Inactive choices are shown dimmed in the list and skipped; a setting whose choices are all inactive is skipped by the remote and its note says why.
- **Link rows** (wallpaper, rotation, Picture from phone, Alexa and Spotify screens, Wi‑Fi fields, Date details) show a value or summary and a right chevron; OK opens them. A one-item section reads as "Title · value", for example Wallpaper · Misty coast with its thumbnail, or Rotation · Fixed.
- Long pages scroll so the focused row, or the open list, stays in view, keeping its whole card visible when it fits.
- The live Home preview stays on the right for Background, Layout, Typography, Focus, Language and clock, and Date details, where a change shows on Home. Wi‑Fi QR, Connections, Alexa, Spotify and Rotation hide it and use the full width.

The Light background is removed with its styles; Photo and Dark remain.

## 0.31

- **Settings overview** is grouped in framed sections on one screen: Personalization (Background, Layout, Typography, Focus) across the top; Home and clock (Apps on Home, Language and clock, Wi‑Fi QR) beside Connections and system (Connections, Samsung Home) below. Left/Right move along a row, across groups; Up/Down go to the nearest card above or below.
- **Lists** open over the rows below (opaque, above everything else on the page) instead of pushing them down. The live preview's top edge lines up with the first card.
- **List screens** (Readings, Switches, Remote buttons, Groups, Switch names and icons, device details) use the same card look: one framed list, uppercase section headings, 74 px rows.
- **Switch names**: Alexa → Switch names and icons → a switch → **Name on Home** opens the on-screen keyboard (up to 12 characters); the name is stored per light or group (`alexaNames`) and shown on Home, in lists and messages; **Use the Alexa name** removes it. The page also lists the icons under an Icon heading.
- **Moving a switch** (Right in Switches): the row turns warm (filled), lifts slightly and says "Up and Down move it · OK places it".
- **Top bar names** keep room for descenders, so g, p and y are no longer cut off.

## 0.32

- **Settings overview**: every card is the same size (296 x 262) and each group frame sizes to its cards. Personalization (Background, Layout, Style) and Home (Apps on Home, Wi‑Fi QR) share the top row; Connections and system (Date and time, Language, Connections, Samsung Home) is below.
- **Style** combines Typography and Focus on one page: Clock (clock style), Home text (font) and Focus (focus style, material) cards. Its card shows the font and the focus style.
- **Date and time** replaces Language and clock (time format, clock position, seconds, date, weather, Date details) and sits under Connections and system.
- **Language** is a tile of its own: it shows EN or HU, and OK switches between English and Magyar at once, without a page.

## 0.33

- **Settings overview**: three equal columns that fill the width, each a framed group of three equal wide cards (picture or icon left, name and value right): Personalization (Background, Layout, Style), Home and time (Apps on Home, Wi‑Fi QR, Date and time), System (Language, Connections, Samsung Home). Up/Down move within a column; Left/Right go to the same place in the next column.
- **Day panel** under the date and weather: one glass panel with a soft top-to-bottom gradient, as tall as its lines: the Hungarian holiday (warm, with a dot), the name days, a TOMORROW heading when the events are tomorrow's, then up to three events. It is not drawn when there is nothing to show. The holiday is no longer on the date line.
- **More calendars**: up to three (stored as `{ cals: [{ id, url, name }] }`; a 0.22 single address is read as the first). Date details → Calendars lists them; OK on one opens Name (on-screen keyboard, up to 16 characters) and Disconnect this calendar; **Add another calendar** pairs one more from a phone, and when it is the second or third the name keyboard opens after Done. With more than one calendar each event row starts with a coloured dot (blue, pink, green) and the calendar's name; unnamed ones read "Calendar 2" and so on.
- **Live preview** beside the settings: Background, Layout, Style, Date and time and Date details. The other pages (Wi‑Fi QR, Connections, Alexa, Spotify, Rotation) use the full width.


## 0.34

- **System card**: the third card of the System column (last on the overview) is now **System**, not Samsung Home. It opens a page with a **Backup** section (Create a backup, Restore from a backup, both only when a backup page is set in `fork.js`) and a **This TV** section (Samsung Home, the same escape as before — now one step deeper, Settings → System → Samsung Home). The overview stays three equal columns of three equal cards.
- **Backup and restore** (`app/assets/backup.js`, `window.FrameBackup`): one file holds everything the TV keeps — the look and layout preferences and Wi‑Fi QR (`cleanframe.home.v1`), and the Alexa, Spotify and calendar sign-ins (`cleanframe.alexa.v1`, `cleanframe.spotify.v1`, `cleanframe.calendar.v1`). Weather and holiday caches are left out. On restore only those four exact keys are written back, then the app reloads.
- **Pass-phrase and encryption**: you type a pass-phrase on the TV. The file is `{ v, kdf:{salt,iters}, nonce, d, m }`: the key is stretched from the pass-phrase with repeated SHA-256 over a random salt (20000 rounds), the body is the project keystream = SHA-256(key | nonce | counter) XORed over the bytes (the same cipher as the calendar), and a 16-byte MAC over (key | plaintext) detects a wrong pass-phrase or a damaged file. All of it runs on the TV with the bundled SHA-256; the pass-phrase and the readable settings never leave the TV.
- **Transfer**: the encrypted file moves through a private ntfy.sh channel (`framehome-bk-…`) in numbered parts of 1200 characters (`{id,i,n,code}`), since a channel message is short. Export: the TV publishes the parts (and re-publishes every 8 s so a late phone still catches them); the [backup page](docs/backup/index.html) collects them, rebuilds the file and offers it to **save or share** (Google Drive, Files, email — the phone's own share sheet). Restore: the page reads a chosen file and sends it back in the same parts; the TV joins them, asks for the pass-phrase, decrypts, writes the keys and reloads. The relay and the saved file only ever hold ciphertext.
- **Screens**: Create a backup and Restore both use the QR + steps + status panel (the same frame as the sign-ins). The pass-phrase uses the on-screen keyboard (shown as dots). A wrong pass-phrase, a file from a newer version, or a file that is not a backup each say so and OK tries again.

## 0.35

- **Spotify volume** on the big Now playing screen: a focusable row under the transport controls. Down from the controls reaches it; Left/Right step it 5 %, OK mutes and restores the previous level. The change shows at once and the `PUT /me/player/volume` is sent after a short pause, so holding a key does not flood the API. It controls the Spotify playback volume on the device the music plays on, not the TV's own volume. Premium is required, like every playback control. The row is hidden when the active device reports `supports_volume: false` (and when nothing is playing); the mini Home widget has no volume control.

## 0.35.1

The volume row now looks like the progress bar above it: the same 6 px bar with the same left and right ends, the same focus (the bar grows to 12 px with a white fill and a light ring, and the hint appears underneath), a speaker-with-waves icon (a crossed speaker when muted) and the level on the right where the song length is.

## 0.35.2

- **Volume beside Lyrics**: the volume is a short bar (340 px) in the same row as the buttons, after Lyrics. Right from Lyrics focuses it; Left/Right step 5 %, OK mutes and restores, Back returns to Lyrics (it no longer closes Now playing from there), Up goes to the progress bar. With lyrics open the column is 400 px wide, so the volume sits under the buttons at the cover's width.
- **Cover height**: without lyrics the text column is exactly as tall as the 560 px cover: "Playing on" at its top edge, the buttons and volume at its bottom edge, the progress bar just above them; the title block stays at the top.
- **No jump on focus**: the progress hint and the volume hint are drawn in reserved space (absolutely positioned), so focusing the progress bar or the volume moves nothing. The volume hint is right-aligned under the row (under the buttons with lyrics open).

## 0.35.3

- **Volume pill**: the volume is a pill as tall as the Lyrics button, with a − button, the level (speaker icon and percentage; a crossed speaker at 0 %) and a + button. − and + are ordinary buttons: OK steps the volume by 5 %, there is no special mode and no hint. Without lyrics the pill follows Lyrics in the button row (Right from Lyrics reaches −, Left from − returns to Lyrics, Up goes to the progress bar). With lyrics open it is the row under the buttons (Down reaches it, Up returns; Right from Lyrics no longer jumps down to it). Back closes Now playing from the pill as from any other button. The OK-mute of 0.35–0.35.2 is gone: − down to 0 % mutes.

## 0.35.4

With lyrics open the buttons are two rows, both centred under the progress bar: previous, play/pause and next; then Lyrics with the volume pill beside it. Down from the first row goes to Lyrics, Up from the second row returns to the button you came from (play/pause by default); Right from Lyrics reaches −, Left from − returns to Lyrics. Down from the progress bar lands in the first row. Without lyrics nothing changes.

## 0.36

- **Song facts** (`app/assets/songfacts.js`, `window.FrameSongFacts`) on the large Now playing screen without lyrics. Looked up once per song (cached for the session; a failed request is retried next time).
- **Year**: on the album line ("Album · 1987"). Wikidata's earliest publication date (P577) of the matched article's item; otherwise Spotify's album `release_date` year, left out when `album_type` is `compilation`.
- **Fact**: one sentence from English Wikipedia, between the album line and the progress bar, prefixed by a small "From Wikipedia" label, two lines at most (one if the title wraps, hidden if even that would push the buttons off the cover's bottom edge; measured on layout boxes, since a focused button's scale would count as overflow). Hidden with lyrics open.
- **Matching** (search `<title> <artist> song` on en.wikipedia.org, 6 results with intro extracts): the article title without its parenthetical must equal the cleaned song title (" - Remastered …", "(feat. …)", "(Live)" and similar removed), a parenthetical must say song or single, the introduction must contain the main artist and the word song/single/track, and disambiguation pages are skipped. No match → year only.
- **Sentence choice** from the full plain text: a "story" sentence (inspired, wrote, idea, originally, recorded in, shower, dream, …) in a Background / Writing / Composition / Recording / Inspiration / History section; else such a sentence in the introduction after its first one; else the first sentence of such a section; never from Charts, Track listing, Personnel and similar. 40–240 characters. Nothing is generated or paraphrased.
- The Now playing rows no longer shrink to make room (a shrinking line was cut in half); the space above the buttons reserved for the progress hint is 44 px.

## 0.36.1

Long titles on the large Now playing screen first get smaller to stay on one line (68 → 60 → 52 → 48 px, measured against the 944 px text column); only a title that does not fit at 48 px wraps onto two lines, at 52 px. Before, a long title such as "I'll Be There for You - Theme From "Friends"" wrapped at 68 px and left no room for the song fact, which was then hidden.

## 0.36.2

Sentence choice for the song fact is now scored instead of taking the first match: strong signs of a story (originally, initially, inspired, last-minute, turned down, rejected, by accident, shower, dream, looped, in N minutes …) count three, plain ones (wrote, written, idea, based on, demo, recorded in …) one; a sentence that starts with a pronoun loses one (it leans on the one before), and one longer than 160 characters loses one (two lines on screen). Candidates are the introduction (not its first sentence) and Background / Writing / Composition / Recording / Inspiration / History sections, up to 220 characters. "Bros.", "Mt.", "Corp." and similar no longer end a sentence. With the real "I'll Be There for You" article this picks "American rock band R.E.M. was originally asked to allow their song "Shiny Happy People" to be used for the Friends theme, but they turned the opportunity down." instead of a sentence that starts "When Stipe rejected the offer"; that article is a test fixture.

## 0.36.3

- **Song facts on the TV**: `en.wikipedia.org` and `www.wikidata.org` were missing from the `<access>` list in `config.xml`, so Tizen blocked every lookup (the browser preview does not enforce it) and only Spotify's album year showed. Both are allowed now, and `scripts/check.py` fails when a host used in the app's JavaScript is not allowed there (the GitHub Pages host is only in phone QR codes and is skipped).
- **Alexa readings stay**: a reading missing from one Alexa answer (battery sensors often answer without their value) keeps its last value on Home for up to an hour instead of disappearing until the next full answer. Opening Readings had brought it back only because it reads again.
- **Day panel without a frame**: the holiday / name day / calendar panel is one tone of glass that fades out to the left, right and bottom like the docks; its top edge stays (rounded top corners). The fade is a box-shadow of the same colour (24 px blur, 24 px spread, pushed 48 px down so nothing shows above the panel); no mask, no filter. The thin inset edge lines are gone.

## 0.37

- **Liked Songs heart** on the large Now playing screen, after the volume pill (after Lyrics when the device has no volume; in the second row with lyrics open). White outline when the song is not in your Liked Songs, filled Spotify green (#1ed760) when it is, wherever it was added; OK adds or removes it and a toast confirms. Liked state is read when the song changes and again every 30 seconds while the screen is open. Endpoints: Spotify's 2026 library API (`GET /me/library/contains?uris=`, `PUT` / `DELETE /me/library?uris=spotify:track:…`), falling back to the older `/me/tracks` endpoints when the new one answers with an error. Hidden for podcast episodes. Needs the `user-library-read` and `user-library-modify` scopes: sign-ins made before 0.37 lack them, and the heart then says to sign out of Spotify in Settings and connect again instead of failing silently.
- **Lyrics** is a round button like the others now (its name stays in `aria-label`), and the row gaps are 24 px, so previous, play/pause, next, Lyrics, the volume pill and the heart fit the 944 px text column.
- **Volume that a speaker ignores**: Spotify accepts a volume change before the speaker takes it, and some speakers never do (an Alexa multi-room group such as "Everywhere" reported wandering values, 42 → 38 → 41, while the real volume stayed the same). The pill now keeps showing the volume you chose while Spotify catches up (polling every 2 seconds) for up to 8 seconds; if Spotify still reports something more than 2 % off, the pill shows what Spotify reports and a toast says the speaker kept its own volume. Before, the pill showed whatever Spotify reported each time, which looked like the presses were miscounted.
- **Song fact panel**: the fact is focusable (Up from the progress bar; Down from the device line). OK opens a panel over the text column with the sentence and the one or two after it from the same article (up to 520 characters), the article title, "From Wikipedia" and the licence; Back or OK closes it. Not focusable while hidden or with lyrics open.
- **Song fact quality**:
  - *Covers*: the main artist must be named in the article's **first sentence**. An article about an earlier original that mentions this artist's cover further on (Madcon's "Beggin'" and the Four Seasons' 1967 original) no longer matches, so neither its sentence nor its 1967 year is shown; the year comes from Spotify's album.
  - *Bare surnames*: a sentence that names someone only by surname ("Parker stated …") while the article introduces them in full ("Kevin Parker") is skipped, unless the surname is part of the artist's name.
  - *Dull sentences*: a sentence must score at least 2 (one strong story sign, or two plain ones); the old fallback to a section's first sentence is gone, so a song with only "written by …" shows no fact rather than a dull one.

## 0.37.1

**Volume, corrected.** The 0.37 explanation was wrong: the speaker does take the new volume, also a single Echo, it only reports back a value near the one set (set 42 %, Spotify then reports 38 %, then 41 %). 0.37's toast saying the speaker "kept its own volume" would therefore have been false and is removed. Now, after you change the volume, the pill keeps showing the value you chose as long as Spotify's reports for the same device stay within 8 % of it, and the next − or + steps from that value. A report further off (or another device) means the volume was changed elsewhere, such as on the phone or by voice, and the pill shows Spotify's value again. Polling is back to its normal pace.

## 0.38

**Ticker for long titles and artists**, on Home and on the large Now playing screen.
- Before: the text waited, eased slowly to its end, waited, and eased back (about 25 px/s).
- Now: it waits 1 second at its start, then moves left at a steady 2.6 font sizes per second (78 px/s for the 30 px Home title, 177 px/s for the 68 px Now playing title; 1.8 since 0.38.2). It runs out of the box on the left and comes back in from the right. A copy follows 2.5 font sizes behind, so one lap is the text plus that gap and the loop never jumps. The copy is added only while the text moves.
- The edges fade over 0.8 em with a mask on the text box (the only element masked). While the text waits only the right edge fades, so the first letter is not dimmed; both edges fade once it runs.
- On the large Now playing screen the title and the artists are always one line, at full size. The 0.36.1 shrinking (68 → 48 px) and the two-line wrap are gone, so the song fact always has its two lines.
- With reduced motion the text does not move and ends in an ellipsis.

## 0.38.1

- **Alexa and Spotify polling cannot be stopped by a drawing error.** The next read is now scheduled before Home is redrawn; before, an exception while drawing would have ended the 5-second Alexa read loop (and Spotify's) until Home was reopened. A light switched elsewhere not showing on the TV (reported on 0.37.1) could not be reproduced in the browser: there the change shows within one read, also after switching the same light from the TV and with a sensor answering without its value. So this is a safeguard, not a confirmed fix.
- **Settings → Alexa → Device details** now says how often Home reads Alexa, how long ago the last answer came and, if the last read failed, why. A recent answer while the light still shows the old state means Alexa itself reports the old state (open the device to see its power value); an old answer means reading stalled.

## 0.38.2

- **Alexa switches on Home update again while you watch.** On the TV the reads kept arriving (Device details said "last answer 0–4 s ago") but the switches only showed the new state after visiting a Settings screen. Home is drawn top to bottom: the clock line (weather, readings, date, day panel, song) first, then the switches. An error while drawing the first part leaves the switches as they were. Each part (clock line, switches, song) is now drawn on its own, so an error in one cannot hold back the others. The error itself is still thrown afterwards (console, checks) and is shown in Settings → Alexa → Device details as "Drawing error N s ago: where: message". Which part fails on the TV is not known yet; that line will say.
- **Ticker slower**: 1.8 font sizes per second (was 2.6), starting after 1.2 s (was 1 s).

## 0.38.3

**Alexa switches: one unknown device no longer freezes the rest.** On the TV, a light switched by voice did not change on Home, while Device details (which loads the full device list) showed the right state, and Home was right after coming back from it. Home reads only the devices it shows, in one request. When one id in such a request is no longer known to Alexa (a device removed, or added again under a new id), Alexa can answer the whole request with no devices and no error, so nothing on Home changed, and readings stayed on screen through the 0.36.3 one-hour keep. Now, when a request for several devices comes back empty (or with errors only), each device is asked on its own. A device that gets no answer even then is left out for ten minutes. Device details list such devices: "No answer for: …"; remove or choose them again in Readings / Switches. That this is what happens on the TV is the likeliest explanation that fits what was seen, but it is not confirmed: the Device details line will show it.

## 0.38.4

**The actual cause of the frozen Alexa switches.** Device details on the TV said "No answer for: frame:home". `frame:home` is not an Alexa device: it is the "Home screen" target of a remote button (0.27.1). `targetMembers` treated every id that was not Spotify, an app or a group as an Alexa device, so with a remote button set to the Home screen, `frame:home` was sent to Alexa with the devices on Home. Alexa then answered the whole read with no devices and no error, and nothing on Home changed until a full device list was loaded (Device details). It worked before the remote button was set to the Home screen. Now `frame:` targets are excluded like Spotify and apps, and a check asserts that only Alexa endpoint ids are read. The 0.38.3 one-by-one retry stays as a safeguard for devices that really disappear.

## 0.39

- **Tomorrow in the evening**: the day panel shows today's events that are still on (all-day events count all day), at most three. From 18:00 it also shows tomorrow's first two under a TOMORROW heading, with at most two of today's above. When today has nothing left, tomorrow's first three show at any time, as before. Before, an all-day event today kept tomorrow's events off Home all day.
- **Event size**: calendar events are 20 px, as large as the calendar's name chip (they were 26–28 px, larger than the name days above them).
- **Calendar colours**: each calendar's dot colour can be chosen in Date details → the calendar → Colour on Home (Connections → Calendar since 0.42): blue, pink, green, yellow, orange, red, purple, teal or white. The default stays by position (blue, pink, green). The colour is kept with the calendar (`cleanframe.calendar.v1`, so backups carry it).

## 0.39.1

The TOMORROW heading is a small label again: 15 px with spaced capitals and 8 px more room above it. With the centred clock it had taken the larger 28 px row size.

## 0.40

**Day panel layout.** Same glass background, new order and separation, left-aligned under the corner and the centred clock alike:
1. The holiday (26 px, bold, warm yellow; the dot before it is gone) and the name days (24 px, semibold).
2. A thin line.
3. TODAY (small spaced capitals) and today's events.
4. A thin line, TOMORROW and tomorrow's events (from 18:00, or when today has nothing left).

Events are one grid, so names, times and titles line up in columns across both days. With several calendars each event starts with its calendar's name on a chip: all chips as wide as the widest, the name centred in the panel's light text, the chip tinted with the calendar's colour (36 % over the glass, a 55 % edge); the separate dot is gone. The nine calendar colours are soft pastels. All-day events say "All day" in the time column. Sections with nothing in them, and the lines around them, are left out. The single-calendar icon is gone; the headings say what the rows are.

## 0.41

**Settings look: Original or Metro** (Settings → Style → Settings, `settingsLook`, default Original; kept in the preferences and in backups).

- **Metro overview**: the title is "settings" in thin lowercase Geist (the bundled OFL file, as 'Frame Metro'), and the group headings are lowercase too. Each group is a grid of two 228 px columns and three 216 px rows. The tiles are glass with a soft pastel tint (the calendar palette), 20 px corners, and on focus a light 4 px ring and a 3 % lift.
  - Personalization: Background 2×2, showing the wallpaper; Layout and Style 1×1, Style showing "Aa" in the Home font.
  - Home and time: Apps on Home, Wi‑Fi QR and Date and time, each 2×1. Apps on Home shows the first seven app icons; Date and time shows the time, redrawn every minute.
  - System: Language 1×1 (EN/HU, OK switches it); System 1×1; Connections 2×2, listing Alexa, Spotify and the calendars with a teal dot when connected.
- **Navigation**: Up, Down, Left and Right go to the nearest tile in that direction across all groups. A tile overlapping on the other axis wins, then the closest centre.
- **Pivots**: a page opened from the overview shows its name and its group's other pages dimmed beside it, with a short underline under the current one. Above sits a small SETTINGS label, which is the Back row. On a row, Left and Right move to the previous or next page of the pivot, with no wrap. Back returns to the overview with that page's tile focused. The pivots are Background · Layout · Style, Wi‑Fi QR · Date and time, and Connections · System. Pages opened from another page (Rotation, Alexa, Spotify, Date details, Wallpaper) stand alone. An open list still closes with Left, as before.
- **Rows**: the name is thin Geist 32 px with the current value under it (21 px, soft blue), the chevron on the right.
- Original is unchanged.

## 0.42

- **Calendars moved to Connections.** Connections lists Calendar beside Alexa and Spotify (its value names the connected calendars). Its page holds Calendar on Home, the calendars (name, colour, disconnect), Add another calendar and when it was last read. Date details keep the holidays and name days, plus a **Calendars** row ("Set in Connections"). OK on it goes to Connections → Calendar as if opened from the Settings overview, so Back leads through Connections to Settings. The Connections card and tile also count the calendar.
- **Pivot slide** (Metro look): moving to another page slides the title strip in by 160 px and the rows by 70 px, with a fade, from the side you moved towards (320 ms, transform and opacity only; none with reduced motion).
- **System pivot order**: System, then Connections, the order the tiles read.
- **Tile values wrap** onto a second line instead of ending in "…".

## 0.43

- **Apps on Home and All apps in the card style.**
  - Apps on Home: the rows are glass cards, and the focused or lifted one turns light like a Settings row (with Glass focus; Type focus keeps its bare, scaled look). The column headings and "Recently removed" / "Other installed apps" are small spaced capitals. Undo and Done are pill buttons.
  - All apps: every app is a glass tile. The focused one has a light ring, and "On Home" is a small teal pill.
  - With the Metro look the titles of both use the thin pivot face.
- **Apps on Home joins the Home and time pivot** (Metro look): Apps on Home · Wi‑Fi QR · Date and time. The pivot strip uses short names. Left on Wi‑Fi QR opens Apps on Home. In Apps on Home, Right past the right edge goes on to Wi‑Fi QR: from Not on Home, from Done, or from Remove when there is nothing to add. Undo and Done move down beside the column headings to make room for the strip.
- **Where Home starts to scroll**: the "Then scroll" line follows the dock that is set, at as many apps as it shows at once (seven in the Modern dock). With no more apps than that, the line is not shown. It was fixed after the fifth app.
- **Type focus in the Modern dock**: no frame; the focused app is full brightness at 108 %, the others dimmed to 55 %. Before, it differed from Glass only by a 6 % scale, so it looked as if the setting did nothing there. In the Dock and Tiles layouts, and in the All apps and Apps on Home lists, it already changed the focus look.
- **One hint for the overview**: the System card says "Open selected group" like the others. Language still says "Switch the language", because OK switches it directly.

## 0.44

**Sheets open with a fade, like the Wi‑Fi QR card.** A sheet opened from Home (Settings, All apps, a message …) fades in over Home in 320 ms. Its content rises 24 px and grows from 98.5 % into place in 420 ms, starting 60 ms later. Home stays drawn underneath until then (`.sheet-opening` on the stage, about 560 ms), so the two cross-fade instead of cutting to black. Only opacity and transform are animated; nothing moves with reduced motion. Moving between sheets that are already open (Settings → Apps on Home) does not replay it.

## 0.45

- **One steady pivot header** (Metro look). A single header element, outside the pages, shows the pivot for every Settings page and for Apps on Home. Moving along a pivot no longer re-draws or animates the names: the current name brightens (360 ms colour transition) and the underline slides under it (transform). Only the rows change, coming in 40 px from the side moved towards, from 35 % opacity, in 300 ms. Before, the whole title strip slid in from 160 px out of full transparency, which jumped and flickered.
- **SETTINGS above Apps on Home**: the header shows the small "‹ SETTINGS" label where the Back row sits on the other pages, so the pivot line stays at the same height when you move between Apps on Home and Wi‑Fi QR.
- **Pivots one level down**: Alexa · Spotify · Calendar under Connections (only those available). Back returns to Connections on the row of the page you ended on. Rotation and Date details stay single pages.
- **Lighter sheet fade**: the sheet waits invisible for two frames while its content is laid out and painted, then fades (300 ms) while its content rises 20 px (380 ms). There is no scale any more: scaling made the TV re-draw the text on every frame. Both animated layers get `will-change`.

## 0.46

- **Apps on Home, redesigned.** The Home apps are one row of numbered tiles, in the order the dock shows them (short names, like the Modern dock). A thin line labelled THEN SCROLL marks where Home starts to scroll, and the tiles after it are dimmed.
  - Left and Right move along the row. OK on an app opens a small menu under it: **Move** or **Remove from Home** ("Home needs one app" on the last one).
  - Move: the tile lifts with arrows on its sides. Left and Right carry it, OK places it, Back puts it back.
  - Below, **Add to Home** lists the installed apps that are not on Home, six to a row and three rows at a time, recently removed first (marked). OK adds one and focuses it on Home; a removed app goes back to its old place.
  - Up from the row reaches Undo and Done. In the Metro look, Right past the last tile or past Done goes on along the pivot.
  - What happened ("YouTube is in Recently removed. OK puts it back.") and what the keys do now sit on one line at the bottom. Before, the "… stays installed" text sat under the title and ran into the Metro pivot.
  - The checks for moving and for held keys now pass. They had failed since the editor became a vertical list; two of them assumed nine apps on Home, while the fixture has eight.
- **Cheaper sheet fade**: only the sheet's own opacity animates (260 ms) on a layer kept ready (`will-change: opacity` all the time). Its content no longer moves. While it is built it sits at opacity 0.001, so the TV paints it before the fade. Two frames pass before the fade starts.

## 0.47

- **Sheets open like the Wi‑Fi QR card.** A TV video showed the real problem: during the fade, Home's clock and dock showed through the incoming Settings or All apps content, so two busy pictures mixed. Now the sheet's blurred backdrop (on Dark, its solid colour) fades in first and covers Home (220 ms). Only then does the content fade in (200 ms, starting at 170 ms), and Home is hidden again at about 460 ms. Measured in the browser frame by frame: backdrop 0 → 1 by 260 ms; content 0 until then, 1 by 450 ms. Opacity only.
- **Metro icon tiles** (Layout, Wi‑Fi QR, System) draw their icon large and thin (80 px, 1.05 stroke) at the top left, like "Aa" on Style and "EN" on Language, instead of a small icon on a glass chip.

## 0.48

- **Sheets open behind a curtain, the way the Wi‑Fi QR card does.** A second TV video showed that 0.47 did not work there: Settings appeared at once, and All apps still mixed with Home. Two causes:
  - Making the large sheet visible and animating it in the same moment was too much work for the TV.
  - Home's clock and song (z-index 3) stacked above the sheet while Home stayed visible underneath.

  Now:
  1. A light curtain, always present like the Wi‑Fi QR backdrop, fades in over Home in 220 ms. It holds the same pre-blurred picture and shade as the sheet, or on Dark the sheet's colour.
  2. Meanwhile the sheet is laid out but not painted (`visibility: hidden`), stacked at z-index 12 above Home and the curtain.
  3. At 240 ms it appears, identical behind its content, and only the content fades in (200 ms). Then the curtain is switched off.

  A check traces every frame: the curtain is part-way in before the sheet shows (not before 200 ms), the content then fades in, and Home's clock is never on top of the open sheet. The other browser checks open sheets at once (`ShoreQA.instantSheets`), so their steps do not wait on the animation.
- **Apps on Home**: no Undo or Done. Every change is saved as it is made, and Back leaves; the bottom line shows "BACK Done". In the Metro look, Right past the last app goes on along the pivot.
- **Dark icons on a light tile**: with Minimal icons, the picture icons (Nuvio, HBO Max, SmartThings, Internet …) turn dark on the focused or lifted tile like the drawn ones (Xbox, Nintendo), through `filter: brightness(0)` on those images only.

## 0.49

- **Sheet content without the hiccup.** A TV video of 0.48 showed the curtain fade in smoothly. Then the Settings content showed faintly, vanished for a frame, and faded in again: on the TV the CSS animation started a frame late, after the content had already been drawn once. The content is now at opacity 0 while the sheet waits, and the reveal is a transition from that value to 1 (220 ms), so it can only grow more visible. The curtain stays until 420 ms after the reveal, so a slow TV is not cut short. A check asserts the content starts hidden and never drops back. The browser never showed the hiccup, so the fix is in the method rather than measured on the TV.
- **Native icons stay as they are**: the darkening on a light tile (0.48) applies only to Frame Home's own Minimal icon pictures. App icons supplied by the TV (`data-native-icon`, such as Disney+) are no longer turned black.

## 0.50

- **The flash at the end of opening, found and fixed.** In a TV video of 0.49 the mean brightness of the picture showed the content fading in. Then, about 0.9 s after the key, it dropped sharply and faded back. That was the end of the opening: the sheet went back to its usual stacking, below the curtain (z-index 11), while the curtain was still fading out over 220 ms. For that moment the empty blurred backdrop covered the open sheet.
- Now the curtain is switched off at once (no opacity or visibility transition), in the same step as the sheet drops back. The browser check traces every frame up to 1.3 s and fails if the curtain is visible while the sheet is not stacked above it. It fails on 0.49 (curtain at full opacity over the sheet at 665 ms) and passes now.

## 0.51

- **Kifli: the next delivery on Home.** A card beside the song with the day and Kifli's estimated arrival, or the booked slot when Kifli has not sent an estimate. It is focusable: from the first Home control Left reaches the Kifli card, Left again the song; Right goes back. OK opens a details sheet; Back or OK closes it.
- **Data.** Kifli's official MCP server, tool `fetch_orders` with `order_type: upcoming` (the estimate is only in the order list's `deliveryAnnouncements`, not in a single-order lookup). The soonest upcoming order wins; its announcement is matched by the order number in the announcement's link, or taken alone when there is one order. The estimate is the time in the highlighted part of the message (`<span>17:22-kor</span>`), else the first time in it. `isDelayed` turns the card amber with *Delayed*.
- **Delivered.** When the shown order leaves the upcoming list, the TV asks for that one order; only if Kifli reports it `DELIVERED` does the card say *Delivered* (with the time the TV noticed) for 30 minutes. A cancelled order simply disappears.
- **Polling.** Every 2 minutes from two hours before the slot until two hours after it, every 5 on the day, otherwise every 30; 15 with nothing ordered; 5 after an error, 30 when the sign-in no longer works; nothing while hidden. Opening the details asks at once.
- **Sign-in.** OAuth 2.1 with PKCE against `identity.kifli.hu` (named by the MCP server's protected-resource metadata). The TV registers itself once by dynamic client registration as a public client (`token_endpoint_auth_method: none`) for the docs/kifli/ page, and keeps that registration after a sign-out. Token requests carry `resource=https://mcp.kifli.hu/mcp`. MCP: `initialize`, `notifications/initialized`, then `tools/call`, with the `Mcp-Session-Id` the server returns; a dropped session is re-initialised once, a 401 refreshes the token once. Answers are read as JSON or as an event stream.
- **Kept on the TV.** Tokens in `cleanframe.kifli.v1` (included in backups), and only the order number, state, slot, item count and Kifli's message in memory. No items, address or courier note are kept or shown.
- **Layout.** In the top row the song card narrows by the Kifli card's width so both fit before the Home controls; in the corner layout the Kifli card sits under the song. The card is as tall as the song card beside it.
- **On the TV.** Kifli's sign-in server does not answer browser preflight requests with CORS headers. The token request is a form post (no preflight) and the TV reads answers without CORS headers, as with Amazon for Alexa; the registration, a JSON post, did not work there (see 0.52.2).

## 0.52

- **The products in the order.** The Kifli details now list what is in the order on the right: Kifli's product photo on a small white tile, the name (shortened with an ellipsis), and the count and pack size (`2 × 125 g`). Nine rows show at a time; Down and Up scroll a row at a time, with an arrow above or below when there is more. The item count moves from the line under the message to the list's heading.
- **Kept in memory only.** The products come from the same `fetch_orders` answer as the status; they are held with the rest of the order in memory and never written to storage. Photos load only from `cdn.kifli.hu` (now in the app's `<access>` list); any other address shows an empty tile. The address and the courier note are still never kept or shown.
- **Six switches and the Kifli card.** With the top Dock bar, six Alexa switches, Wi‑Fi QR, All apps and Settings, the song card narrows (to as little as 280 px; long titles scroll) so the Kifli card fits before the switches. Checked in the browser with names under the controls, the widest case.

## 0.52.1

- **Christmas tree icon** for Alexa switches (Settings → Connections → Alexa → Switch icons), right after the bulb: a three-tier tree with a small star, drawn in the same line style as the other icons. A switch with it lights up like the others when on.

## 0.52.2

- **Kifli sign-in, fixed for the TV.** On the TV the QR code stayed blank with *Sign-in didn't work (HTTP 400)*: the TV tried to register itself with the GitHub Pages page as its return address, and Kifli's registration refuses any return address that is not local (`Redirect URI is not allowed for dynamic client registration`). A public client *Frame Home* is now registered once with `http://localhost:53682/callback` and its id set in `app/fork.js`, so the TV no longer registers anything; the QR code appears at once.
- **The phone step is now a paste, like Alexa.** The page opens Kifli's sign-in in a new tab; after sign-in Kifli sends the phone to the local address, which does not load. You copy that address, paste it on the Frame Home page and send it; the page checks that it carries a code and the TV's own channel as `state`, then forwards only the code. The page refuses return addresses that are not local.
- The sign-in asks for `offline_access`, which the registered client is allowed, so Kifli returns a refresh token.
- While the TV prepares the sign-in it says so (*Preparing the sign-in…*) instead of *Waiting for the phone…* under an empty code.

## 0.52.3

- **Kifli works on the TV.** With 0.52.2 the QR code appears at once, the sign-in with the pasted address goes through, and the card shows the real delivery.

## 0.52.4

- **Kifli's message once the courier has left**, seen on a real order: the title becomes *A rendelésed úton van!* and the text *A rendelésed körülbelül <span>17</span> percen belül érkezik, kb. <span>16:34-kor</span>.*, with an extra line on how many bags the courier brings. The first highlighted part is now the minutes, so the estimate is taken from the first highlighted part that is a time (else the first time anywhere). The card says *On the way* (*Úton*) instead of the day, and the details show Kifli's extra line under the message.
- While packing, the message was *Készül a rendelésed!* with *…várhatóan <span>16:49-kor</span> kézbesíti a futár…*; once on the way the estimate moved earlier (16:34, before the 16:45–17:00 slot).

## 0.52.5

- **Delivered stays for two hours, with the products.** When Kifli reports the order delivered, the card shows *Delivered* and the time for two hours (was half an hour). OK opens the details with the product list, with the photos from while the order was on its way, so the bags can be checked.
- **After a restart** within those two hours the card comes back: the TV stores only the delivered order's number and the time it noticed the delivery (`cleanframe.kifli.v1`), and asks Kifli for that order again; Kifli lists a delivered order's products without photos. Signing out clears it.
- When there is nothing on its way, Kifli answers `{ success: true, data: null, is_empty: true }` with no `orders` list; this is what the checks now use.

## 0.52.6

- The *Delivered* card (and its product list) now stays for one hour instead of two, also after a restart.

## 0.53

- **Kifli details redesigned** (plan D, chosen from four sketches). Left: a status card, 560 px wide, with the kicker (*Kifli · Today / On the way / Delayed / Delivered*), the estimate or the delivery time in large type (green once delivered), the day, the slot and, on the way, the minutes to go; a vertical timeline *Placed* → *Packed* → *On the way* → *Delivered*; Kifli's message in quotes; *Close* and, after delivery, a bar with how many items are ticked.
- **The timeline** is built from what Kifli sends: *Placed* always, with the order time (`orderTime`); *Packed* once Kifli has a message (the title, for example *Készül a rendelésed!*, shows under it while it is the current step); *On the way* when the title says so, with Kifli's extra line (how many bags); *Delivered* when Kifli reports it, with the time the TV noticed. Kifli has no separate step field, so these are inferred from those messages.
- **Right: the products in two columns**, seven rows (fourteen items) in view, *▼ n more* below when there are more. Before delivery Up and Down scroll a row at a time and OK closes. After delivery each row has a tick circle; the arrows move between items (Left and Right between the columns, Up and Down by a row, the list follows the focus), OK ticks or unticks, Back closes. Ticked rows fade and are struck through. Ticks are kept in memory only, per order, for as long as the TV is on.

## 0.53.1

- **A delivery the TV did not see.** On the TV, installing 0.53.0 half an hour after a delivery showed no card: the version running at the delivery kept it in memory only. Now, when nothing is on its way and the TV remembers no delivery, it asks Kifli once per start for the latest delivered order (`fetch_orders`, `order_type: delivered`, `limit: 1`). If that order's slot ended less than an hour ago, the card shows *Delivered* and its details list the products to tick. Kifli gives no delivery time, so the card and the timeline show none (the day instead); this is also remembered across a restart.

## 0.53.2

- **Kifli list off the screen on the TV.** With real product names (*Dacello darabolt, kockázott füstölt, lassú pácolású nyers so…*) the TV's engine made the first column as wide as the longest name, so the second column ran off the right edge. Chromium in the browser checks did not show it, even with a very long name. The list now has a fixed width (1080 px) and two columns of exactly half of it each, and the name inside a row takes only what is left (`flex: 1 1 0; width: 0`), so no name can widen a column. The browser check with a very long name stays, to catch it where it does show.

## 0.53.3

- **Close is reachable.** On the TV the arrows could not reach *Close* after delivery. Now Left from the left column goes to *Close*; Right, Up or Down from it go back to the list; OK on it closes. Before delivery the sheet opens on *Close* (OK closes at once) and the arrows also move between the products, so long names can be read; only after delivery does OK tick.
- **Long names run.** On the focused row a name that does not fit runs like the song title on Home (the same ticker: a short pause, then a loop with soft edges); the other rows end with an ellipsis.

## 0.53.4

- **The estimate on one line.** In English *about 18:34* broke onto two lines in the Kifli details; *about* (*kb.*) is now set small in front of the time, which keeps its large size.
- **README screenshots:** Home now shows the Kifli card in the top Dock bar, and two new screenshots show the Kifli details on the way and after delivery with items ticked. The Dock layout screenshot is gone. The Kifli screenshots use a sample order with product pictures drawn for the README; Kifli's own product photos are not used.

## 0.54

- **Kifli: until when items can be added.** Kifli's answer has `addItemsUntil` (local *YYYY-MM-DD HH:MM*) while the order can still be extended, and leaves it out once it cannot. Until then, and while the courier has not left, the card's small line says *Add items until 9:00* (*Bővíthető 9:00-ig*; with *tomorrow* or the date when it is not today) and the large line shows the day and slot (or Kifli's estimate). The details show it under *Placed*. The card switches back at that time without waiting for the next check.
- **Weather forecast.** The weather now also asks Open-Meteo for the hours (temperature, chance of rain, conditions, day or night) and six days (conditions, high, low, chance of rain); kept with the cached weather for an hour.
- **Rain alert.** When it is dry now and one of the next six hours has rain or snow with at least a 40 % chance, the weather adds *Rain around 15:00* (or *Snow around …*) with a small icon.
- **Up from the apps focuses the weather** (a pill around it; the separator dot hides meanwhile), when the weather is shown. Up again goes to the top row as before; Down or Back returns to the apps; OK opens the forecast. With the weather off, Up goes straight to the top row.
- **The forecast sheet:** the place, the current conditions in large type with the day's high and low and the rain alert (or *No rain in the next six hours*); the next twelve hours (time, icon, temperature, a small bar for the chance of rain, blue from 40 %); the next six days (Today, Tomorrow, then weekdays; icon, high and low, chance of rain). Back or OK closes it. Opening it asks again when the forecast is more than 45 minutes old.
- **Remote buttons** can be set to *Weather forecast* (Frame Home group, under Home screen).

## 0.55

- **BKK departures.** Data from BKK FUTÁR (`futar.bkk.hu/api/query/v1/ws/otp/api/where/`, the realCity Query Server described in opendata.bkk.hu/docs/futar-openapi.yaml), `arrivals-and-departures-for-stop` per chosen stop with `minutesAfter=90`, `onlyDepartures=true`, `includeReferences=routes,trips,stops`, `version=4` and the personal `key`. A departure's time is the predicted one when FUTÁR has it (shown with a green dot), else the scheduled one; times are read as seconds (milliseconds also accepted).
- **Choosing:** the phone page (docs/bkk/) stores the API key on the phone, searches stops (`search`), opens a stop's next two hours of departures to list each route once with its destination, and allows three picks. It sends `{ k: key, p: [stop, route, colours, destination] }` encrypted like the calendar (keystream SHA-256(key | nonce | counter), the key only in the QR fragment). When the TV already has a key the page says so and the key can be left out.
- **Home:** a glass panel under the day panel, a row per pick in the picked order: the route badge in BKK's colours (with a faint outline so dark colours show), the destination, the next departure in minutes (*now* at zero or less) and the next two. Past departures drop out as time passes; the minutes re-render every 20 seconds.
- **Focus order from the apps:** Up → departures (when shown) → weather (when shown) → top row; Down goes back the same way. OK opens the departures sheet: a column per stop (one, two or three), nine departures each, the picked routes in full colour, the others dimmed. Back or OK closes it.
- **Settings → Connections → BKK departures:** *Departures on Home* (on/off), the routes (OK changes them on the phone), *Forget the BKK departures* (key and routes). A refused key (HTTP 401/403) is explained there and polling slows to every 30 minutes. A remote button can be set to *BKK departures*.

## 0.56

- **Departures no longer run into the calendar.** The calendar panel fades out downwards (a 48 px shadow) so it blends with the photo; the departures panel sat in that fade. When departures follow, the calendar panel now has full corners and a soft shadow like the departures panel, with a 22 px gap between the two cards.
- **The calendar panel takes focus.** Up from the apps walks the caption's widgets bottom up: departures (when shown), the calendar panel (when a calendar is connected and shown), the weather (when shown), then the top row; Down walks back the same way; Back returns to the apps. With a calendar connected and nothing left today, the panel stays with *No more events today*, so the month can always be opened.
- **The month.** OK on the calendar panel (or a remote button set to *Calendar month*) opens this month: a Monday-first grid of six weeks (days of other months faded, weekends in warm text, today on a light tile), up to four dots per day in the calendars' colours (all-day events on every day they cover), and on the right the month's events from today on (or from the 1st for a later month, *Past month* for an earlier one), up to twelve, grouped by day with the calendar's chip, time and title. Left and Right turn the months; Back or OK closes.

## 0.56.1

- **The month's events come in date order.** The list was taken in the calendar's own order, which puts every all-day event first whatever its day. It is now ordered by the day each event is listed under (an event begun before today counts from today), all-day events first within a day, then by time.
- **The whole month, scrolled.** The twelve-event cut is gone; the list holds every coming event of the month. When it does not fit, a scroll bar shows on the right, the bottom fades, and Up and Down move it one event at a time (the day heading moves with its first event); it stops once the last event is in view. Turning the month starts the list from the top.
- **The events get the room.** The grid is smaller (600 px wide, its days showing only the date and the dots); the event list takes the rest, in larger type, with the times in one column so the titles line up.

## 0.56.2

- **A stop with nothing leaving soon can still be chosen.** The phone page listed a stop's routes only from its next two hours of departures, so late in the evening (or at a stop of night routes) it said *No departures here in the next two hours* and nothing could be picked. It now also reads the stop's timetable for the day (`schedule-for-stop`) for the routes and destinations not running now, and finally the routes the stop search listed for the stop (without a destination). Routes with nothing in the next two hours are marked *Nothing in the next two hours; the TV shows it when it runs.* On the TV such a route shows *No departure soon* until it runs again.
- Settings → Connections → BKK departures shows a route picked without a destination by its number only (was "7E → ").

## 0.56.3

- **The centred clock stays clear of the top bar.** With the centred clock the caption was centred between the top bar and the dock even when it was taller than that room (clock, date and weather, a calendar panel with today and tomorrow, and the departures card), so it spilled upwards and the clock touched the top bar. It is still centred while it fits; when it does not, it starts at the top of its room and runs down towards the dock (auto margins, which drop to nothing when there is no room left).
- **Departures sheet:** the source line (*Data: BKK FUTÁR · Checked at …*) has a gap above it instead of touching the stop cards.
- README screenshots retaken (Home with the departures and a rain alert, Kifli, both Settings looks, the Layout pivot, Apps on Home) and new ones of the calendar month, the weather forecast and the departures.

## 0.57

- **Arrangement: Default or Custom** (Settings → Layout, new group *Between the bars: clock and widgets*; `homeLayout`, stored with the other preferences and in backups). Default is the Home as before.
- **Custom** places four blocks on a 7 × 5 grid between the top bar and the dock (the caption from 132 px below the top to 142 px above the bottom, 72 px from the sides): the clock, the date and weather line (with Alexa readings), the calendar panel and the departures (`homeCells`, cell `"rc"`, row 0–4, column 0–6). The odd counts give a middle column and row, so a block can sit exactly in the centre. It starts as clock and date/weather in the top middle cell, the calendar one row below and the departures two rows below, which looks like Default.
- **Placing:** blocks in the same cell stack in that order as one group. After each render a group is centred on its cell and kept inside the area; then, top to bottom, a group that would cover one already placed (with a 16 px gap) moves down below it. Groups keep their own width (`max-content`), so one near the right edge is not squeezed. Panels are full cards (no downward fade) in Custom.
- **Arrange Home** (listed under Arrangement while it is Custom) closes Settings and shows the 35 cells on Home with dashed outlines; the top bar and the dock are dimmed. Left/Up and Right/Down choose a block (only blocks that show now), its name above it. OK picks it up (it glows and its cell is outlined), the arrows move it one cell, stopping at the edges; every move is saved. OK or Back puts it down; Back again finishes. The Home button also ends it.
- With Custom the large clock styles always apply (Corner counts as Centre), and the song sits in the top bar as with the centred clock. Focus follows the arrangement (0.57.1): see below.

## 0.57.1

- **With Custom, the arrows follow where the widgets stand.** The caption's focusable widgets (departures, calendar panel, weather) were walked in the Default order whatever their place. Now, with Custom, Up from the apps goes to the widget scored lowest by its gap above the dock plus half its horizontal distance from the chosen app; from a widget, each arrow goes to the widget whose centre lies that way, scored by the distance along the arrow plus twice the distance across it. With nothing further, Up reaches the top row (the last control), Down the apps, and Left or Right stay. Default keeps its order (Up from the apps: departures, calendar, weather, top row).

## 0.57.2

- **Compact departures card.** Settings → Connections → BKK departures → *Widget view*: *Full* (as before) or *Compact* (`bkkView`, stored with the other preferences and in backups). Compact drops the destination from each row on Home, leaving the route badge and the times (the next departure, live dot, and the two after it), and the card loses its 420 px minimum width, so it is only as wide as that. The departures sheet opened with OK is unchanged.

## 0.57.3

- **Panel widths in the custom arrangement.** The calendar panel and the departures can be made wider than their own width, so two panels stacked in one column can line up (`homeWidths`, pixels per panel; missing means its own width; stored with the preferences and in backups). A widened block gets a `min-width` and its panel stretches to it; a panel is never narrower than its contents need.
- **While arranging,** OK on the calendar or the departures opens a menu (Up/Down, OK, Back closes): *Move* (picks it up as before), *Width* (Left/Right: 40 px narrower or wider, up to 1400 px, the width shown in the hint; going below its own width returns to its own width; OK or Back finishes), *Same width as …* the other panel when both show (both get the wider of the two), and *Own width* when it has been widened. The clock and the date and weather line are picked up with OK directly.
- **Settings → Layout → Default widths** (under Arrange Home, with Custom; idle while nothing is widened) gives both panels their own width again.

## 0.57.4

- **Closing back to Home is animated.** A sheet (Settings, All apps, the weather, the departures, the calendar month, Kifli and the other full-screen panels) used to vanish at once when Back (or Home) returned to Home. Now Home is drawn beneath it straight away and the sheet stays up with its last content, fading out (opacity, 260 ms) while its content sinks 16 px (220 ms); then it is hidden and emptied. Keys already go to Home during the fade; opening another sheet meanwhile cancels it. Moving between sheets (for example a Settings page back to Settings) is unchanged, and the Wi‑Fi QR card and Now playing already faded out. Browser checks that open sheets at once also close them at once.

## 0.57.5

- **Closing back to Home, redone after watching it on the TV.** 0.57.4 faded the whole sheet over Home, so for a moment the two were seen through each other, and Home's clock and top bar, which stack above the sheet, drew over it at once. Now it mirrors the opening and the Wi‑Fi QR card: (1) Home stays hidden (`sheet-closing`) while only the sheet's content fades and sinks 16 px on its unchanged backdrop (180 ms); (2) the curtain (the same blurred picture and shade) takes the backdrop's place in one step, the sheet is hidden, Home is shown beneath, and the curtain fades out (300 ms).

## 0.57.6

- **Closing without dropped frames.** On the TV the 0.57.5 close stuttered: Home was rebuilt and painted (dock, caption, widgets, after being hidden behind the sheet) in the middle of the fade. Now the work comes first: on Back the sheet holds still for two frames, raised above Home (`is-closing-hold`, z-index 20, its layers promoted), while Home is built and painted beneath it. Only then does it fade, on composited layers only, like the Wi‑Fi QR card: the content sinks 16 px and fades (220 ms) and the whole sheet, backdrop included, fades out (340 ms) over the finished Home. Home stays beneath the sheet throughout. The curtain is no longer used for closing.

## 0.57.7

- **Home stays drawn beneath sheets.** On the TV 0.57.6 showed no close animation at all: painting Home again (it was hidden, `visibility: hidden`, under every sheet) took longer than the two-frame hold and the whole fade, so the first frame shown was already the end. Now Home is never hidden under a sheet, exactly as under the Wi‑Fi QR card and Now playing; the opaque sheet stacks above Home's clock, song and controls (`.sheet` z-index 4; Settings pages keep their own order). Closing therefore has nothing to paint: the sheet holds for two frames and fades out over a Home that is already there. Opening is unchanged (the curtain still covers Home first). A video wallpaper is still paused while a sheet is open.

## 0.57.8

- **Closing like Now playing.** On the TV the 0.57.7 close was faint and cheap-looking: the whole sheet faded as one picture, which the TV first has to flatten into one big layer. Now it closes the way Now playing and the Wi‑Fi QR card do, with the sheet's own layers. During the two-frame hold the container turns transparent and its backdrop (the blurred picture and veil, or on Dark the solid `::before`) and its content each get a layer of their own. Then the content fades (opacity) while it sinks 36 px and shrinks to 96 % (420 ms, the Now playing curve), and the backdrop fades out (320 ms, from 60 ms), uncovering Home. The sheet is hidden after 440 ms.

## 0.57.9

- **Same width is a lasting link.** It used to copy the wider panel's width once, so when the calendar later grew (an event appeared) the departures stayed narrower until it was chosen again. Now it stores a link (`homeWidths.same`); on every draw both panels take the widest of their own widths and any width chosen for them, so the departures follow the calendar by themselves. While linked, *Width* changes both, the menu offers *Own width* (which ends the link) instead of *Same width as …*, and *Default widths* clears the link too.

## 0.57.10

- **Settings pages no longer jump while scrolled.** The rows of a Settings page are rebuilt whenever the focus moves. The rebuilt list was measured before it was moved, so it started at the top and slid back to its scroll position (220 ms) on every key, which on a long page (Layout with the arrangement rows) looked like jumping. Now a rebuilt list starts where the old one was, without a transition; only a real change of scroll position animates. Opening another page starts at the top.
- **The calendar month fetches again when it opens,** so an event added a moment ago shows without waiting for the 15-minute refresh; Home's calendar panel updates with it.

## 0.57.11

- **The top bar is always the Dock bar.** The *Separate widgets* style (glass cards for the song, each switch and the controls) was never finished and is gone: Settings → Layout → *Top bar: widgets and controls* no longer has a *Style* row, and a saved `topStyle: cards` (also from a backup) comes back as the Dock bar. Up to six Alexa switches show in it, as before with the Dock bar.

## 0.57.12

- **BKK departures settings: every row can be reached again.** All route rows and *Change routes* shared one action (`bkk.connect`), and a Settings page keeps its focus by action, so Down skipped from the first route to *Forget* and Up stopped at the first route. Each route row now has its own action (`bkk.route.N`, which opens the phone page like *Change routes*). A browser check now looks for repeated actions on every Settings page.
- **Version under System.** Settings → System has an *About* card with *Version* and the installed version number.

## 0.58

- **Frame Home is now HomeDeck.** It long ago stopped being about The Frame TV: it is a home hub for the things that matter at a glance and for control. Every name the user sees changes: the app's name on the TV (`<name>` in config.xml), the page title, Settings texts in both languages (for example *Leave HomeDeck*), the messages, the phone pages and the README. What identifies the app stays, so it updates in place over the installed Frame Home with its settings and sign-ins: the app ID `AlexFrmH01.FrameHome`, the package, the storage keys (`cleanframe.*`), the relay channel prefixes (`framehome-…`) and the names sent to services. Alexa keeps sending `app_name: Frame Home` with every token refresh so existing sign-ins keep working; a new Alexa sign-in is listed in the Amazon account as "…'s HomeDeck", and the texts say an earlier one is listed as Frame Home. Kifli may still show the client's registered name, Frame Home, and the Kifli page says so. Earlier sections of this file keep the old name.
- **One hint for opening things.** Settings rows that open something on the TV said *Open on the TV* in some places (for example *Create a backup*) and *Open* in others (for example Connections → Alexa). It is *Open* everywhere now.

## 0.58.1

- **Updating Frame Home to HomeDeck in place.** Apps2Samsung decides whether a .wgt is the installed app by its name: a package that reuses an installed app's ID under a different name gets a derived ID and is installed as a separate app (that happened with 0.58.0), while any matching declared name counts as the same app. The package now also declares its former name, *Frame Home*, for one unused locale (`xml:lang="eo"`); the default name stays *HomeDeck*, which is what the TV shows in English and Hungarian. Its manual "Back to its own package id" switch only appears for catalogue apps after a remembered rename, so it is not available for a local file.

## 0.58.2

- **The TV's app list keeps the name Frame Home.** 0.58.1, which declared Frame Home as an extra locale name, was still installed as a separate app on the TV, so Apps2Samsung does not count that name (or it remembered the earlier rename for this TV). The package's name (`<name>` in config.xml) is Frame Home again, exactly the installed app's, so it updates in place; everything inside the app still says HomeDeck. Changing the app-list name needs Apps2Samsung's "Back to its own package id", which is not offered for a local file.

## 0.58.3

- **Living with the installer's derived ID.** Apps2Samsung remembered, per TV, the rename it applied to 0.58.0 and installs every later package under a derived ID (which also depends on the package name), so the Frame Home with the original ID could no longer be updated. HomeDeck moves to that copy instead: the package name is fixed as HomeDeck so updates keep landing in the same copy, and the app no longer relies on its ID from config.xml to hide itself from All apps; it also asks Tizen for the ID it runs with (`getCurrentApplication().appInfo.id`). Settings and sign-ins move with Settings → System → Create a backup / Restore from a backup; the Home button is set in Vetro.

## 0.59

- **Alexa switches: tiles with a glow line.** The toggle track is gone from the switch tiles in the top bar. A thin line along each tile's bottom edge (3 px, 26 px in from the sides) shows the state: dim white when off, warm amber with a soft glow when on, when a warm radial glow also rises from the bottom of the tile and the icon glows a little. Focus keeps its white ring. It works the same with icons only (the line is the only state mark there).

## 0.59.1

- **Moving between switches without stutter.** On the TV the focus stuttered across the new switch tiles: every move repainted a radial-gradient background, a `filter: drop-shadow` on the lit icon and transitioning shadows. The warm glow is now a fixed layer behind the tile's content (`::before`, only its opacity differs between off and on), the icon has no filter, and a focus move changes only the ring and the plain background colour, with no transition.

## 0.60

- **A first start opens like the README.** With nothing saved (a new install), HomeDeck starts with the top Dock bar, the Modern dock with minimal icons and names, icon-only controls, Alexa switches with icons and names, the centred thin clock with seconds and the date, the full weather, and the Metro look for Settings (`FRESH_INSTALL` in `app/main.js`). Saved preferences, so every update, keep their own values.
- **Browser demo.** `docs/demo/` (GitHub Pages: `/demo/`) is the app built by `scripts/build-demo.py` with only the public fonts, plus `scripts/demo/demo.js` loaded first. On the first visit it saves sample settings (Desert stars, five switches with one group, two calendars, Kifli, three BKK routes), and it answers the app's requests to Spotify, Amazon, Kifli, BKK, the calendars, lyrics and Wikipedia inside the page (XMLHttpRequest), so the switches, playback and departures respond. Weather and holidays use the real public services. ntfy is answered empty, so the QR sign-ins never receive a code. `?reset` starts it again; a note at the bottom explains the keys for nine seconds.
- README: Home screenshot retaken with the glow-line switches; the demo is linked under it and in *Try the interface*.

## 0.60.1

- **New app icon.** The old cream "F" on dark olive becomes a house outline in the same cream on the same dark ground, with the switches' warm amber glow line under it and a soft amber glow rising from the bottom (`app/icon.png`, 256 × 256). It shows in the TV's app list after the update.

## 0.61

- **The remote's volume keys on Now playing.** While the Now playing screen is open and Spotify reports that the device the music plays on takes a volume (`supports_volume`), HomeDeck registers `VolumeUp` (447), `VolumeDown` (448) and `VolumeMute` (449) with `tizen.tvinputdevice` (privilege `tv.inputdevice`, already in config.xml), so these keys reach the app instead of setting the TV. Up and down step the Spotify volume by 5 % like the pill's − and + (the PUT follows 350 ms after the last press); a held key steps at most every 200 ms, not with every key repeat. Mute sets 0 % and, pressed again, returns to the level before (20 % if there was none). Leaving the screen (Back, Home, any other view), a device without volume, or nothing playing unregisters the keys, and the TV's own volume works again. Checked after every render (`syncVolumeKeys`). The remote test (Settings → System) showed that this TV sends 447 and 448 for the volume keys.
- **Kifli: the products turn by page.** The details list shows nine rows (eighteen products) instead of seven: rows are 76 px with an 8 px gap (was 82 + 10) and the photos 56 px. The list no longer follows the focus row by row: when Down passes the last row of the page, the list turns a whole page (and Up past the first row turns back); the last page starts at its own first row, leaving the rest empty. Under the list, *Page 1 of 2 · ▼ 7 more*.

## 0.61.1

- **Kifli: page turns without stutter.** On the TV the page turn of 0.61 stuttered (the whole list slid 756 px at once), and opening the details was less smooth than before. The list now holds only the page in view (up to eighteen products, not the whole order), with no `will-change` layer; turning a page swaps the rows and the new page fades in with a 48 px move from the direction of travel (opacity and transform, 240 ms). Opening the details shows the page without that animation.


## 0.61.2

- **Kifli: moving between products without stutter.** Each arrow press rebuilt the page's rows, photos included, to move the focus. The rows are now built without the focus and rebuilt only when the page, the order or a tick changes; a move takes the focus class and the ticker off one row and puts them on the other (`kfFocusRow`).

## 0.61.3

- **Kifli: the minutes between the courier's arrival and "Delivered".** Kifli withdraws its delivery message when the courier arrives, while the order is still in the upcoming list for a few more minutes. Without a message the sheet fell back to *Placed*, the large estimate turned into the booked slot (too wide for the card) and nothing could be ticked until Kifli reported the order delivered. What an order has shown is now kept while it stays the same order (`kfCarry`: on the way, Kifli's title, the last estimate, the bags line). An order that was on the way and has no message is *Arriving*: the card and the sheet say so, the timeline stays at *On the way* with the last estimate, the sheet explains that the courier is arriving and the items can be ticked already; the ticks carry over to the delivered order. While arriving, Kifli is asked every 30 seconds, so *Delivered* follows soon after Kifli reports it.
- **Booked slot in the sheet.** Without an estimate the slot ("20:00–20:15") is set at 64 px instead of 96 px, so it fits the status card.

## 0.62

- **Phone pages for the owner's TV only.** Each TV makes a random key once (`cleanframe.pages.v1`, 18 bytes, base64url; it travels with a backup) and adds it as `&o=` to the fragment of every QR code: picture, Alexa, Spotify, calendar, BKK, Kifli and backup. Settings → System shows the TV's *Phone pages code*: the first 16 hex digits of the key's SHA-256, in groups of four. `docs/lock.js`, loaded first in each phone page's `<head>`, compares the code of the key in the fragment with its `CODES` when the page is served from its `OWNER` host (`bathoryalex.github.io`). Another key, or none (an older HomeDeck), gets a short note in English or Hungarian with the TV's code and a link to *Your own copy* in the README, and the rest of the page is never parsed, so its script does not run. Spotify sends the phone back without the fragment, so a tab that opened with a listed key is remembered for the session (`sessionStorage`). On any other host, such as a fork's own Pages, and while `CODES` is empty, the file does nothing. `CODES` lists the owner's TV. The send page reads its channel from the part of the fragment before `&`.
- README: *Your own copy* says what a copy needs: its own GitHub Pages address, a Spotify app with its Redirect URI, a Kifli public client (with the registration request), each user's own BKK FUTÁR key from opendata.bkk.hu, and optionally its own lock.

## 0.63

- **Live TV.** A HomeDeck tile among the apps (`livetv`, not an app on the TV: `appId` `homedeck.livetv`, listed in All apps, kept off the remote buttons' app list, which has its own *Live TV* entry `frame:livetv`). It plays the channels of one M3U playlist (`app/assets/iptv.js`).
- **The address from the phone.** Settings → Connections → Live TV → *Add a playlist* opens a QR code for `docs/livetv/` with an ntfy channel (`framehome-tv-…`), a 32-byte key and the phone pages key (`&o=`). The phone encrypts the `http://` or `https://` address like the calendar address (keystream SHA-256(key | nonce | counter)); the TV keeps it in `cleanframe.iptv.v1` with the last channel watched (both in backups). A new address replaces the old one. After it is read, the tile goes at the end of Home when there are fewer than nine apps. *Forget the playlist* clears the storage and takes the tile off Home.
- **The playlist.** Read when Live TV opens if it is older than six hours (or with *Read the playlist again*), in memory only. `#EXTINF` gives the name (after the comma that follows the last attribute), `tvg-logo`, `group-title`, `tvg-chno` and `tvg-name`; `#EXTGRP` gives the group where `group-title` is missing; the next line that is not a comment and starts with http(s), rtmp, rtsp, udp or rtp is the stream. Up to 20 000 channels. Not `#EXTM3U` at the start, no channel, HTTP errors and no connection each have their own message.
- **The player.** On a Tizen TV `$WEBAPIS/webapis/webapis.js` is loaded when Live TV first opens (not at start, and never in a browser). With `webapis.avplay`: an `<object type="application/avplayer">` in the Live TV layer, `open`, `setDisplayRect(0, 0, 1920, 1080)`, letter-box display, `prepareAsync`, `play`; stop and close before each new channel and on leaving. The picture is drawn under the page, so `html.ltv-av` makes the html, body and stage transparent and hides everything on the stage but the Live TV layer. Without AVPlay (a browser) a `<video>` element plays instead. Buffering shows *Tuning…*; an error shows *This channel does not play right now* with the player's error name.
- **Keys.** While Live TV is open it registers `ChannelUp`, `ChannelDown` and `Guide` (those not already registered for a remote button) and unregisters them on leaving. Full screen: CH + / CH − step through the group the channel was chosen from, round; OK, Up and Down open the list; Left and Right show the banner; Back stops the picture and returns to Home. In the list: Up and Down move one row, CH ± eleven rows, Left and Right move between groups and channels, OK plays (or opens a group), Back (or Guide) closes the list over a playing channel, or leaves when nothing plays. The Home button (`goHome`) and the app going to the background stop the picture.
- **Drawing.** Live TV has its own layer (`#liveTv`, above everything) and Home is not redrawn while it is open. The list draws only the eleven rows in view in each column; their HTML changes only when the window moves, and the focus is a class on one row, as in the Kifli list (0.61.2). Logos load from the playlist's addresses, only for the rows in view, and hide when they fail.
- **config.xml** allows every origin (`<access origin="*" subdomains="true"/>`), since a playlist and its streams can be on any server, over http too.

## 0.63.1

- **Live TV: what came instead of a playlist.** When the address answers 200 with something that is not a playlist, the message names it without any of its content: *an empty answer*, *a web page*, *JSON data* or *other data*, with its Content-Type and size (`FrameIPTV.what()`), on the phone sign-in screen and in Settings. The sign-in screen says *The playlist could not be read* instead of *Sign-in didn't work*. A list without the `#EXTM3U` first line is read when it has `#EXTINF` lines.

## 0.63.2

- **Live TV: GitHub file pages.** An address of a GitHub file page (`github.com/<owner>/<repo>/blob/<branch>/<path>`, or `/raw/`) is a web page, not the playlist; the TV reads the file itself from `https://raw.githubusercontent.com/<owner>/<repo>/<branch>/<path>`, both for an address sent from the phone and for one saved before.

## 0.64

- **Live TV: names.** Circled letters and numbers (U+2460–U+24FF, U+2776–U+2793, U+1F100–U+1F10C and U+1F110–U+1F18F, such as Free-TV's Ⓖ, Ⓨ and Ⓢ) are taken out of channel names and `tvg-name`, spaces are collapsed and a closing full stop is dropped (`cleanName`).
- **Live TV: logos.** A logo is an `<img>` inside a light tile (`.ltv-logo`, #eceae5, rounded, with padding; white in the focused row), 84 × 54 px in the list and 132 × 88 px in the banner. Without `tvg-logo`, or when the image fails, the tile shows the channel's initials (`ltInitials`: a short first word with a digit whole, such as *M1*; one long word as its first letter and its closing digits, *V3*, or its first two letters; otherwise the first letters of the first two words).
- **Live TV: programme guide** (`app/assets/epg.js`, `FrameEPG`). The guide addresses come from `x-tvg-url` (or `url-tvg`) on the `#EXTM3U` line, split at commas and spaces (GitHub file pages are read from raw.githubusercontent.com, as for the list). Up to three are read whole; from a longer list only files whose name has one of the playlist's countries before an optional number and `.xml` (`_HU1.xml.gz`), counting `tvg-country` and the two-letter ending of `tvg-id`, for countries with at least a fifth of the channels, at most three files. Each file is fetched as an arraybuffer (up to 48 MB), unpacked when it starts with the gzip header (`DecompressionStream('gzip')` where the browser has it, otherwise a built-in inflate that works a block at a time in 24 ms slices), decoded as UTF-8 and scanned for `<programme>` in 24 ms slices, so the remote stays responsive. Matching: an exact `tvg-id` first; otherwise keys of lower-case ASCII letters and digits (accents folded), once whole and once without HD, FHD, UHD, SD, TV, channel and television words, from the guide id without its country ending and its display names, against the same keys of the playlist's `tvg-id`, `tvg-name`, name, the name before " / " or " (" and the part in brackets. A playlist channel takes the first guide channel that matches it; exact ids are settled before the loose matches. Times are XMLTV (`20261209183000 +0100`; without an offset, the TV's time). Kept per channel: start, stop (the next start, or an hour, when missing) and title, from an hour ago to 30 hours ahead. The guide is read after each new list and again when it is six hours old (also after a failure). `FrameIPTV.onAir(n)` gives `{now, next}`; `FrameIPTV.guide()` the state for Settings.
- **Live TV: where the guide shows.** A list row has the name (28 px) and under it the current title (21 px), or the start time and title of the next programme. The banner adds, after a divider, the current programme's start–end and title with a progress bar, and the next programme's start and title. While the list or the banner is shown, Live TV redraws every 30 seconds so the lines move on; the guide's arrival redraws too. Settings → Live TV → *Open Live TV* adds *Programme guide for N channels*, *Reading the programme guide…*, or why there is none (none of its files is for these channels, it lists none of them, not XMLTV, HTTP error, offline, or no guide in the playlist).

## 0.65

- **Live TV: tuning.** *Tuning…* is gone: while a channel loads or buffers, a ring turns in the middle of the screen (an SVG arc on a dark disc, rotated by a CSS animation only). After ten seconds of tuning it adds *Still connecting…*; reading the playlist shows the ring with *Reading the playlist…*.
- **Live TV: picture.** Before `prepareAsync` AVPlay gets `setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=HIGHEST')` and `setBufferingParam` of 6 seconds for play and resume (each in its own try: an older TV or a stream that is not adaptive ignores them). 1.5 s after playing starts, `getCurrentStreamInfo()` gives the video's width, height and bit rate (`FrameIPTV.info()`; a `<video>` gives its size), shown in the banner as *720p · 3.0 Mbit/s*. `syncVideo` releases the wallpaper video (no `src`) while Live TV is open, so it does not hold the video decoder.
- **Live TV: pause.** While Live TV is open it also registers `MediaPlayPause`, `MediaPlay` and `MediaPause` (unless Spotify keeps them registered anyway) and these keys are Live TV's. Full screen: play/pause toggles, pause pauses, play (or OK) goes on. Pausing calls `avplay.pause()` (or `video.pause()`), shows a pause badge with the time since pausing (counted each second in place) and keeps the banner on. Going on calls `play()`; if that throws, or the player reports an error within 20 seconds of it (the stream no longer has that point), the channel is tuned again, live. CH ±, the list and leaving end a pause.
- **Live TV: favourites and hidden.** `cleanframe.iptv.v1` keeps `fav` and `hide`, lists of stream addresses (up to 5000 each, cleared when a new playlist address comes from the phone). `ltGroups()` builds *Favourites* (when any; not hidden ones), *All channels* and the playlist's groups without hidden channels (groups left empty are dropped), and *Hidden* (when any), rebuilt when the marks change (`FrameIPTV.marksAt()`). Groups have keys (`fav`, `all`, `g:<name>`, `hidden`); after marking a channel the open group, the group being watched and the focused channel are found again by key. Right in the channel column opens a two-item menu beside the focused row (Up/Down, OK applies, Back or Left closes): add to or remove from favourites, hide or show again. Rows show a star or a crossed eye. Opening Live TV on the channel watched last zaps in Favourites when it is one, in Hidden when it is hidden, otherwise in All channels.
- **Live TV: programme table.** Guide (full screen or in the list; in the list it no longer closes it) opens `#ltvGrid` over the picture for the group being watched (or the group open in the list), on the channel being watched (or the focused one) and the current time. Seven channel rows, 150 minutes across 1372 px, starting at the last full or half hour, with half-hour ticks, a day name and a red line at the current time. The focus is a channel row and a time: Up and Down keep the time and change the channel, Right goes to the start of the next programme (half an hour without a guide), Left to the start of the previous one, from an hour before now to 26 hours ahead; the window moves in half hours to keep the focus in view. The top shows the focused programme's channel, day, times, a *Now* badge, title and up to three lines of its description (`<desc>`, now kept up to 420 characters); a channel without a guide says so. OK tunes that channel (or just closes the table when it is the one playing), Back or Guide closes it. Only the visible rows are drawn, rebuilt on each move.

## 0.66

- **Live TV: group tabs.** The groups column is gone; the groups are a row of tabs above the channel column (`#ltvGroups.ltv-tabs`, 60 px high, up to 1400 px wide, the row slides so the chosen tab stays in view), so the channel list starts at the left edge. Tabs show a star for Favourites, a crossed eye for Hidden, the count, and a red dot for the group being watched. In the channels, Left, or Up on the first row, goes to the tabs (when there is more than one group); there Left/Right (and CH ±) change the group at once, Down or OK returns to the channels, Back closes the list. The options menu sits beside the row at the new height.
- **Live TV: guide matching.** Matching runs in three stages over the guide's channel list: exact `tvg-id`, then keys, then a new first-word stage: a playlist name of two or more words (before " / " or " (") is also filed under its first word, and a guide channel whose whole id or display name is that word takes it when exactly one channel still free has it (*RTL Klub* ↔ `RTL.hu`; *Sláger FM* does not take `Sláger.TV.hu`, whose whole name is *slagertv*). Stages 1 and 2 decide only when they find a channel, so a later stage can still match the rest. With the Free-TV Hungary list and the HU guide this gives 40 channels (was 35).
- **Live TV: load ahead and stalls.** `cleanframe.iptv.v1` keeps `buf` (6, 15 or 30; default 6), used for both AVPlay buffering parameters; Settings → Live TV → *Load ahead* cycles it. `FrameIPTV.stalls()` counts buffering starts after the channel first played (AVPlay `onbufferingstart`, `<video>` `waiting`); the banner shows *N stalls* in amber beside the picture size.

## 0.66.1

- **Live TV: the picture's size does not push the programme aside.** The size and bit rate (and the stall count) arrive about 1.5 s after the picture; they were in the group line and widened it, which moved the programme block to the right. They now sit in their own corner at the bottom right of the banner (`.ltv-bmeta`, absolute), and the next-programme line keeps 330 px free on its right for them.

## 0.67

- **Live TV: the programme table has room for the description.** The info block at the top is 290 px high and its description is clamped at five lines (was three); the time row is at 352 px and the seven channel rows (72 px, was 80) start at 404 px and end at 944 px, clear of the hints.
- **Live TV: OK held in the table.** In the table, OK starts a 600 ms timer on keydown instead of acting; releasing it before then (keyup of the same key) watches the programme's channel as before, holding it opens the whole description (`.ltg-more`, scrollable by Up/Down in 96 px steps, Left/Right move to the previous/next programme and keep it open, OK watches, Back closes). The Info key (457) is registered while Live TV is open and toggles the same view. Descriptions are kept up to 1600 characters (was 420).
- **Live TV: rename.** The channel options add *Rename*: the shared on-screen keyboard (`wifitype`, field `ltname`, 40 characters). The channel is stopped while the keyboard is open; when Live TV is on top again it retunes it and reopens the list at the same group and row. Names are kept by stream address in `cleanframe.iptv.v1` `names`; the guide matching also uses the playlist's own name. A channel with no guide makes the guide be read again under its new name.
- **Live TV: pairing with the guide by hand.** *Programme guide…* (when the playlist names guide files) opens a list: *Automatic*, *No programme guide*, up to twelve suggestions (`FrameEPG.suggest`: the same key, then a guide name wholly inside this one, then shared words), then every guide channel with programmes, by display name. Left/Right jump to the previous/next initial letter, CH ± turns a page. The choice is kept by stream address in `cleanframe.iptv.v1` `epg` (`''` automatic, `'-'` none, else the guide id); a paired channel takes no automatic match and receives that guide channel's programmes alongside any channel matched to it automatically. The guide is read again at once; what is shown stays until it is ready. The guide's channel list is kept even when nothing matched, so a list without matches can still be paired.

## 0.67.1

- **Live TV: seven rows in the programme table.** The table's row count shared its name with the Home arrangement grid's (`GRID_ROWS`, 5 rows) in the same scope; the later declaration won, so the table showed five channels instead of seven. The table now has its own `LTG_ROWS`.

## 0.68

- **Live TV: glass logo tiles.** The light tile behind logos (#eceae5) is now glass (`--lt-glass`: a white gradient from 24 % to 8 % with a light top edge), so white logos no longer disappear. Each logo URL is measured once, when it first shows: loaded again with `crossOrigin="anonymous"`, drawn at 32 × 20 px, and its alpha-weighted mean luminance taken; below 0.42 the tile gets `.is-dark`, a light frosted pane. A server without CORS taints the canvas, and that logo stays on the dark glass, where a faint light rim (`drop-shadow`) helps dark edges. Initials are light on the glass.
- **Live TV: glass focus.** The focused channel row, group tab, option, picker row and programme cell no longer turn solid cream with dark text: they are a glass pane (`--lt-focus`) with a 2 px light edge and a soft shadow, and the text stays light, as on the Metro Settings tiles. With the options open, the channel row keeps the glass without the edge, which moves to the option.


## 0.69

- **Live TV: logos without their background.** Many playlist logos are pictures with a flat white (sometimes black) background, which showed as a white box on the glass. `assets/channel-logo.js` looks at each logo URL once, when it first shows, one logo at a time with 40 ms between: it loads it with `crossOrigin="anonymous"` and draws it at most 264 × 176 px. When at least 60 % of the edge pixels are opaque and 75 % of them lie close to one colourless colour that is very light (every channel ≥ 200) or very dark (every channel ≤ 50), that background is removed by a flood fill from the edge: pixels within 22 of it turn clear, pixels within 48 turn partly clear with the background taken out of their colour, and the fill goes no further, so white lettering inside a logo stays. Empty margins are cropped, and the result replaces the tile's `src` as a PNG data address (at most 800 logos; the rest are only measured).
- **Live TV: dark logos.** A logo whose strongest colour channel averages below 0.45 and that is nearly colourless (black lettering) turns HomeDeck cream, its darkness becoming its opacity, so the paper inside its letters turns clear too. A dark coloured one (navy lettering) keeps its colour and gets the light pane (`.is-dark`). Red, green and other coloured badges count as bright and stay on the glass; in 0.68 they got the light pane. Coloured backgrounds are part of the logo and are left alone. A logo whose server sends no CORS headers cannot be read and shows as it is.

## 0.70

- **Live TV: several sources, checked.** The phone page sends any text with addresses; over 700 bytes it goes in parts (`{code, n, p, of, id}`, each encrypted with its own nonce), which the TV joins before reading. `readPaste` takes `#EXTINF` lines as they are, or one address per line with a name before it (`Name: …`, `Name - …`) or on the line above (at most 60 characters); without a name, the address's last path part (unless generic: index, playlist, master, …) or its host. A single unnamed address that reads as an M3U playlist replaces the playlist at once (no second download); a single address that is neither a playlist nor a stream, with no playlist yet, is set up as the playlist so its error shows as before. Everything else is checked, three at a time: `probe` reads at most 10 s and stops at the headers for `video/…`, `audio/…` or `application/octet-stream` (a picture stream is not downloaded); `judge` counts HLS with `#EXTINF` segments as on air (a master list is followed one level to its first variant), DASH (`<MPD`) too; HTTP errors, no answer, HTML, an empty list and other text are not on air, with the reason. A stream already there is matched by address, then by the guide's name keys against the playlist and one's own channels. The review sheet (`ltreview`) ticks what is on air and new; OK toggles, Down past the last row reaches Keep / Don't save. Kept streams are stored in `state.own` (up to 500) and shown as **My channels** after the playlist's groups; they keep their favourite, hidden, name and guide marks when the playlist changes, play when the playlist cannot be read, and *Remove this channel* forgets one. Settings → Live TV → **Add from the phone** replaces *Send a new address*.
- **Live TV: Commons logos.** `assets/logo-book.js` maps the guide's name keys of 22 Hungarian channels to SVG logos on Wikimedia Commons (Category: SVG logos of television channels of Hungary), as 330 px PNGs that Wikimedia draws (`/thumb/…/330px-….png`); upload.wikimedia.org sends `Access-Control-Allow-Origin: *`, so the logo processing can read them. Only channels of a list with `tvg-country` HU, or none, are matched; the tile keeps the playlist's own logo in `data-own` and switches to it when the Commons one fails, and to the initials after that. Only current-looking files were chosen (dated 2022–2026, or the only one); TV2, ATV, Cool and FEM3 are left out because the category's files for them look out of date.
- **Live TV: dark logos lifted, not inverted.** Dark ink with less than 8 % near-white pixels (not counting paper left inside letters) is lifted pixel by pixel: colourless pixels turn cream with their darkness as opacity, coloured ones keep their hue and are scaled so their strongest channel is 220, then a fifth of the way to white. A red mark in a black logo stays red, navy turns a clear blue, and a dark badge with white lettering is left alone. The light pane (`.is-dark`) now shows only when a dark logo could not be redrawn.

## 0.71

- **Live TV: reminders.** In the programme table, OK on a programme whose start is still ahead toggles a reminder (`FrameIPTV.toggleRemind`; stored in `state.remind` as channel address, start, end, title and channel name, at most 200, dropped once over). The cell and the info line show a bell; the hint says *Remind me* or *No reminder*, and OK on a programme on air or past still watches. While Live TV is open (and only then) a check every 15 s, and 1.2 s after the list is ready, shows the first reminder due from 60 s before its start to 10 min after, unless that channel is already playing (then it is simply done). The notice (`.ltv-alert`, top right, above the list, table and pickers) takes OK, which tunes the channel in the group being watched (else All channels, or Hidden), and Back, which lets it go; both drop the reminder, as does the notice running past ten minutes. Other keys work as usual underneath.
- **Live TV: a logo of one's choice.** `FrameLogoBook.candidates(c)` lists the Commons logos whose name keys fit the channel: the book's own (shown by itself) first, then `MORE`, 39 further files of the same category that are only offered (older and stacked RTL logos, Magyar Egy/Kettő, TV2 2008, ATV, Cool, FEM3, Echo, Spíler, Chili, Doq, Humor+, KiWi, VIVA, Zenebutik, Sorozatklub, Film Mania, Anime+). *Logo…* appears in the channel's options after *Programme guide…* when there is more than Automatic and No logo to choose; the picker shows each with its tile and stores the choice in `state.logo[url]` (an address, or `-` for the initials). A chosen logo goes through the same background removal; the playlist's own stays the fallback when it fails.
- **Live TV: tabs of one's own.** The playlist's groups and My channels are keyed `g:<name>` and `own`. `state.tabs` holds their order (all arranged keys, rewritten on each move), names (up to 40 characters, typed on the keyboard; empty or the playlist's name undoes it) and hidden keys. Groups not yet arranged follow the arranged ones in the playlist's order. OK on such a tab opens Rename / Move / Hide this group (and Show n hidden groups when there are any); Move swaps with the neighbour on Left or Right among these tabs, OK, Back, Up or Down ends it. Hiding leaves the channels in All channels. Settings → Live TV → *Groups as the playlist has them* appears when anything is arranged and clears all three. A new playlist keeps the tab settings (by group name); logos and reminders of channels that are not one's own are dropped with it.

## 0.72

- **Live TV: groups of one's own.** `state.sets` (up to 40, each `{id, name, list}` of up to 2000 channel addresses). *Add to a group…* is the last item of a channel's options (before *Remove this channel*); its picker (`lt.pick.kind = 'sets'`) ticks the groups the channel is in, OK toggles and keeps the picker open, *New group…* opens the keyboard (`field: 'ltset'`) and saving opens the new group's tab on that channel. The tabs are keyed `set:<id>`, shown only while they hold a visible channel, and come before the playlist's groups unless arranged; their options are Rename (the group's own name), Move and *Delete this group*. Settings' *Groups as the playlist has them* does not delete them.
- **Live TV: order.** `state.sort` is `list`, `num` (`tvg-chno`, else the place in the list) or `abc` (`localeCompare` with `hu`, numeric, case- and accent-blind at base level; ties by place). It applies to every group in `ltGroups`, CH ± included. OK on any tab now opens the tab's options (Favourites, All channels and Hidden have only *Order*); *Order: …* changes it in place, the menu stays open and the focus stays on the same channel. Settings → Live TV → *Channel order* does the same.
- **Live TV: logos from the open database.** `assets/logo-db.js` reads `https://iptv-org.github.io/api/logos.json` (CORS `*`, gzip) 4 s after a list is composed, only when a channel has no `tvg-logo` and no stored result. One logo per database channel: not a feed's, in use, PNG or SVG, widest. Matching: the channel's `tvg-id` as a database id; else the guide's name keys against keys made from the database ids (CamelCase split, country dropped), first in the playlist's most common `tvg-country` codes (up to three), else only when exactly one database channel has the key. Results go to `state.found[url]` (`-` for none; those are retried after 30 days), a failed read is retried after an hour. Order of logos for a tile: chosen by hand, Commons book, the playlist's, the database's. On a real Hungarian playlist, 8 of its 12 channels without a logo were found, each the right channel.

## 0.73

- **Live TV: Logo… on every channel.** It was shown only when there were more than Automatic and No logo to choose from, so channels of one's own (no logo, no Commons match) had none. Now it is always there. When it opens, `FrameLogoDB.suggest` reads the open database (once per session; the lookup for channels without a logo shares the copy) and adds up to twelve logos of database channels with a similar name (`FrameEPG.suggest`: the same name key first, then shared words), the playlist's countries first, before No logo, each noted `iptv-org · <country>`. A line under the list says while it looks, or that it found nothing, or that the database could not be read. The focus stays on the same choice when they arrive; a stored choice among them is ticked and focused.
- **Live TV: one number per channel.** `numbers()` in `assets/iptv.js` gives each channel `c.no`: its `tvg-chno` if no earlier channel has it, else (and for channels without one, one's own included) its place in the list if free, else the next free number after the highest. Playlists that give two channels the same number (seen in a real one: three pairs) no longer show it twice, and the order by number has no ties.

## 0.74

- **Live TV: sound tracks.** A stream can carry more than one sound track (a dubbed film with its original sound, say). Once a channel plays, `FrameIPTV.audio()` reads them with AVPlay (`getTotalTrackInfo`, the `AUDIO` entries with their `language`, `fourCC` and `channels`; `getCurrentStreamInfo` for the one playing). With two or more, the banner shows a chip with the playing track and the count (*Hungarian · 3 sound tracks*) and the hints add ▶ *Sound track*. Right while watching, or *Sound track…* in the playing channel's options, lists the tracks by language (ISO 639 codes such as `hun`, `eng`, `ger`; a track without one is *Sound track N*, two of one language get their number), with codec and channels (*AC3 · 6-channel*, *AAC · stereo*); the playing one is ticked. OK switches with `setSelectTrack('AUDIO', index)` and the TV keeps the choice for the channel: by language (`lang:eng`), or by place when the track has no language or shares it with another. When the channel plays again, the kept track is chosen by itself once it plays. A TV was seen to go on reporting the track chosen on the previous stream after the next one opened, while it played that stream's first track, and to ignore a request for the track it believed was playing; so when the kept track is the one reported, another is chosen first and the kept one 0.8 s later (the other language can be heard for that moment). The chips' corner is measured when the banner is drawn and the next programme's line (its title in its own shrinking box, cut with an ellipsis) ends before it. With the browser's own player (not on the TV) the tracks cannot be read, so nothing is shown.

## 0.75

- **Live TV: radios.** A channel is taken for a radio before it plays when the playlist marks it (`radio="true"`), or its name, its playlist group or a group of one's own that holds it says *Radio*, *Rádió*, *Rádiók*, *Radios* or *FM* (as a word); once it plays, the stream decides: no `VIDEO` track in AVPlay's `getTotalTrackInfo`, a radio; a picture, not (so a TV channel with *Radio* in its name loses the radio screen after 1.5 s, and a radio with no such name gets it then).
- **The radio screen.** Instead of a black picture: three large colour fields (the station's own hues, from its name) drifting slowly, and a card with the logo tile, *Radio · number*, the name and what plays now. The fields, the card (moving about 90 px over minutes, so nothing stands still on the panel) and the four bars beside the song all move by `transform` alone, with no blur; they stop while paused. The banner, the channel list and the guide come over it as over a picture.
- **What plays now** (`assets/radio-meta.js`). Icecast and Shoutcast streams (a plain MP3/AAC address) are asked with `Icy-MetaData: 1` and the first `StreamTitle='…';` in the audio is read (at most 96 KB), then the request stops. HLS: the master list is followed to its first stream; a title on the newest `#EXTINF` line (`title="…"`, `artist="…"`, or `Artist - Title`) is taken, else the first 16 KB of the newest segment are read for an ID3 tag (`TPE1` artist, `TIT2` title, or a `TXXX` *StreamTitle*), at the head of a packed-audio segment or in an MPEG-TS segment's timed metadata (the packets of each stream joined, so a tag over several packets reads whole). Read again every 25 s while the TV shows the page; after three reads in a row with nothing, it stops until the channel is tuned again. A title counts as a song only when it names two parts (`A - B`) and neither part is the station's name: stations often send their name or a slogan there (checked on the Hungarian public radios' and two commercial stations' own Icecast streams: *Kossuth Radio*, *Zeneben elso!*, *Danko Radio – a magyar zene radioja*, or nothing). Without a song, the programme from the guide shows, or *On air*. Whether a stream carries any of this is up to its broadcaster.

## 0.76

- **Live TV: Back goes to the channel watched before.** While watching (no list, table or menu open), Back plays the channel watched before, and Back again a moment later the other one: two channels in turn. Two quick presses (within 0.5 s) go Home instead, so a single press waits that long before it changes the channel; any other key in that moment cancels it. Without a channel watched before (the first one since the TV started), Back goes Home at once, as before. The hints say what Back does: *BACK* with the other channel's name and *2× BACK Home*, or *BACK Home*. The channel before is kept by its address while the app runs, so it survives leaving Live TV and a new reading of the playlist; when it is gone from the list, Back goes Home. Home itself cannot be caught by an app on the TV. In the channel list, Back still only closes the list.

## 0.77

- **Android TV and Google TV.** The same app runs on an Android box ([android.md](android.md)). The remote's keys arrive with the Samsung key codes, so every screen works the same; Home (with the accessibility service on) and a return from another app both go to the Home screen, as on the TV. Live TV plays through ExoPlayer with the same states, sound tracks and radio screen. The system's home screen is called *Google TV Home* there, and Settings → System adds *Android settings* and *Home button* (whether the service is on; OK opens Accessibility). HDMI shortcuts say the box has no TV inputs.

## 0.77.1

- **USB timeshift test (Samsung).** Settings → Live TV → *USB timeshift test* finds out, on the TV, whether Live TV could be recorded to a USB drive for timeshift: whether the TV sees a drive, writes 4 MB to it (and how fast), fetches the last three parts of the channel last watched (and how fast its server sends them), and whether the TV's player plays the recording as one file, as a finished list and as a list that grows while it plays; it also lists what the TV's Media Source player supports. Everything goes to `HomeDeck-probe` on the drive and is deleted at the end, or at once when Back stops the test. The widget asks for the filesystem read and write privileges for this. Not shown on Android, where timeshift will record to the box itself.


## 0.77.2

- **USB timeshift test: every partition, every way of writing.** The test tries each mounted USB partition in turn until one takes a folder and a file, and says what each one answered (a full or refusing partition shows its error, such as *No space left on device*). On the partition it uses it tries each way the TV can write a file: whole pieces of 1 KB to 512 KB, non-blocking writes, blobs and the older stream API, with how fast each went; the 4 MB speed test and the recording steps then use the fastest way that worked. When no partition takes a file, it tries the app's own storage, to tell a drive that refuses from a TV that writes nothing. The drive line also shows how much space the TV reports free on removable storage.

## 0.77.3

- **USB timeshift test: one file and the JavaScript player.** 0.77.2 showed that the TV's own player plays a recorded file from the drive but no recorded list, so the list steps gave way to the two routes left for timeshift. *Play a recorded file and jump in it*: the TV's player plays the recording as one file and, after 1.5 s, jumps to 4 s before its end. *Play a recorded file while it grows*: a file that starts with the first part gets the other two added while it plays; it passes when playback goes on past the first part. *JavaScript player, from the drive*: hls.js (loaded only for this step, `assets/lib`) plays the recorded list in a hidden video element, reading the list and the parts through the TV's file API, then jumps 4 s before the end; it reports how fast it started, dropped frames, file reads, and whether the page can read the drive with a plain request. Partitions where every way of writing failed say each error once. The step list keeps clear of the line at the bottom.

## 0.78.0

- **Timeshift to a USB drive (Samsung).** Settings → Live TV → *Timeshift to a USB drive*: Off (the default), 30 minutes, 1 hour or 2 hours; OK changes it, and the row's second line says what the recorder does (the partition it records to, how much it keeps and how fast it writes) or why it cannot (no drive, no partition that takes a file, a channel that is not plain HLS, encrypted or with separate sound lists, a server that does not answer). With it on, the channel that plays in Live TV is recorded while it plays (`assets/timeshift.js`): its best stream's parts go to `HomeDeck-timeshift` on the first USB partition that takes a file, with a list that grows; the oldest parts go when the recording is longer than chosen. Live still plays on the TV's own player.
  - **Pause, then Play** goes on where it paused, from the recording: the TV's player stops and hls.js plays the recording in a video element, reading the parts from the drive (the 0.77.3 test showed the TV's player cannot play a recorded list or a growing file, and hls.js can). Without a recording (off, no drive, or a channel it cannot record) Pause works as before.
  - **While it plays from the recording,** a bar above the banner shows how far behind live it is (−m:ss) and where it is in what is kept, with Live at the right end. ◀ and ▶ move 10 s, REW and FF 60 s (no further back than the recording's start); ▶ that reaches live, or ▲, goes back to the TV's player, live. Play/Pause pauses and goes on. OK still opens the channel list, Back still goes to the channel before or Home.
  - **From live,** ◀ (and REW) starts the recording 10 s (60 s) back; the hints say so when there is a recording.
  - Live is taken as about three parts behind the newest recorded part, where the TV's player plays, so going from live to the recording repeats or skips a few seconds at most. Another channel deletes the recording and starts a new one; leaving Live TV deletes it. If the recording cannot be played, a note says so and live plays again.
  - Parts are written with non-blocking writes where the TV has them, so the screen does not stall while a part is saved; when the drive falls behind, parts are skipped and the gap is marked (the Settings line counts the gaps).
  - Not on Android yet: the box will record to its own storage (it does from 0.80.0).

## 0.78.1

- **Timeshift: ◀ and ▶ from a pause, and saying why not.** Paused live, ◀ and ▶ both start the recording, 10 s before or after where it paused (▶ that would pass live just goes on). Paused before the recording had begun, it starts from about where it paused. When nothing can be moved in, ◀ while paused, ▶ while paused, REW and FF say why in a note at the top of the picture: timeshift is off (and where to turn it on), the recording has only just started, or what keeps this channel from being recorded. Live TV's own note replaces the Home toast, which sat under the picture. The paused hints show ◀ ▶ *10 seconds* when there is a recording.

## 0.80.52

- **Settings have one look: Metro.** The Original look (three framed columns of cards) and its choice, Style → *Settings look*, are gone; a saved Original opens as Metro. What this file says about the Original look describes versions before 0.80.52.
- **A wallpaper card whose small picture does not load** keeps its place and name with a plain tile, and is not asked for again while Settings are open.
- Checks: the browser checks written for the Original look now check Metro (On/Off choices are one switch row; ◀ ▶ move along the pivot; wallpapers are a row of cards). Several wallpaper and image checks that had failed since the picture addresses got a `?cf=` suffix now match the address without it.
- Checked in the browser. Not checked on the TV, the box or a phone.

## 0.80.51

- **The QR screens are one card.** Connecting Alexa, Spotify, a calendar, BKK, Live TV, film ratings or Kifli, sending Your picture, and making or restoring a backup: the code on the left; on the right what it is for (its icon, name and one line), three short steps of which the current one is lit (ticked once done), the status with a bar while something is sent (a backup's parts, Live TV's addresses, a picture's download), and the privacy note as a short line with a lock beside the button. When it is connected, every step is ticked and the code fades.
- **The Connections pivot follows its rows** (Metro): Alexa, Spotify, Calendar, BKK departures, Live TV, Kifli; Kifli came before BKK and Live TV. **Remote buttons** is its last page: ◀ ▶ reach it and leave it like the others, the pivot is its title with *‹ Connections* above, and Back returns to its row.
- Checked in the browser. Not checked on the TV, the box or a phone.

## 0.80.50

- **A private relay instead of ntfy.sh.** Since 16 December 2026 ntfy.sh refuses messages published from web pages (HTTP 403 *blocked*), so no phone page could send to the TV (connecting Spotify, a calendar, Live TV, BKK, ratings, Kifli, Alexa, Your picture, restoring a backup) and the TV could not send a backup. A build with `.local/relay.json` uses a small relay of one's own on Cloudflare Workers instead ([relay.md](relay.md)); its address and secret key are only in that build and in the TV's QR codes, which hand it to the phone pages. The texts then say *your relay* instead of ntfy.sh.
- **Close closes the backup's export screen.** OK there opened the pass-phrase keyboard again.
- Checked in the browser and with the relay in Cloudflare's local runtime. Not checked on the TV, the box or a phone.

## 0.80.49

- **The backup screen says why the parts do not get through.** When ntfy.sh refuses a part (HTTP 429, too many messages), the line says so with the status and ntfy's own short reason (*ntfy.sh refuses more messages for now (0 of 12 parts sent; HTTP 429 · …)*); when the relay does not answer or answers otherwise, after three tries it says *The parts do not get through to ntfy.sh*, with the status or *no answer*. 0.80.48 showed *does not answer* for both.
- Checked in the browser. Not checked on the TV, the box or a phone.

## 0.80.48

- **A backup reaches the phone again.** Until now the TV sent every part of the backup to ntfy.sh again every 8 seconds while its code was on screen. ntfy.sh allows only a short burst of requests and so many messages a day, so once the Live TV settings made the backup longer the relay soon refused the parts and the phone never had them all. Now the TV sends each part once, one after the other (parts are three times longer, so there are fewer); a part the relay refuses waits and goes again, and the TV shows how many parts have gone (*Sending the backup: 2 of 5 parts…*) or that ntfy.sh asks it to slow down. The phone page reads the channel from its start, so it has the parts sent before it was opened. Restoring from the phone sends the parts one after the other too.
- **Live TV's logo cache stays out of the backup.** The logos found for channels without one can be most of the saved settings; the TV finds them again after a restore.
- Checked in the browser. Not checked on the TV, the box or a phone.

## 0.80.47

- **Several channels at once.** A channel's options (▶ in the channel list) have *Select several…*: the channel is picked, and a card beside the list says how many and what can be done with them. In the list OK picks the focused channel or lets it go (a ring on each row, filled when picked); ▶ goes to the card, where ▲ ▼ choose and OK does it: *Hide* (or *Show again*, when all of them are hidden), *Favourite* (or *Not favourite*), *Add to a group…* (the groups of one's own, a new one too, for all of them together) and *Done*. ◀ returns to the list; Back in the list leaves it all.
- **The programme guide in Live TV's settings.** A *Programme guide* section: a public guide (epgshare01, for the playlist's country) for a playlist that names none, off on the TV (on by default in the phone app), with the file in use and how it did; *Add a guide address* (an XMLTV file, read beside the playlist's own, up to five) and the ones added (OK twice removes one). A channel id with a country after it (`M1.hu@SD`, as iptv-org's lists have them) counts for the country.
- **HomeDeck Live TV, the phone and tablet app, is built from the same code** (see [android.md](android.md#homedeck-live-tv-the-phone-and-tablet-app)); what is the phone's alone stays out of the TV app.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.46

- **A connection's page starts with a card of how it stands (Metro).** Alexa, Spotify, Calendar, BKK departures and Kifli open with a head card like Live TV's: the name and its icon, *Connected* (with a green dot) or *Not connected*, and what matters there: Alexa's devices, values and switches on Home and groups; what Spotify is playing (or *Nothing playing*); how many calendars; how many departures are followed; Kifli's next delivery. It is not focused; the rows under it are.
- **"Name: value" rows read as name and value.** The rows that change in place on OK (Live TV's *Load ahead*, *Timeshift to a USB drive*, *Recordings go on after the end*, *Channel order*) show the name on the left and the value in a capsule at the right, as the choices do.
- **Check the channels is a switch.** OK flips it at once; its row says *On* or *Off* beside it.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.45

- **Metro Settings, rebuilt as cards.** The pivot stays; under it the page is set out like current TV and desktop settings:
  - **Every setting is a card of its own**: its icon, its name, the description under it, and at the right its control: the value in a capsule (a choice), a switch (On or Off), the value (a status) or ›. Sections are headings over their cards, not frames around them. On pages without the Home preview the cards go across the page (1656 px); beside the preview they take the left (768 px).
  - **No panel beside the rows** (0.80.41–0.80.44): what it showed is in the rows. The list scrolls, the focused card kept clear of the edges, and an edge fades where more is out of sight above or below.
  - **Choices open in their row** (an expander): OK opens the row's card downwards with the choices: small pictures in a row where they say more than the name (the clock styles, the fonts, where the clock sits, the dock, the controls, the Wi‑Fi security…), else a list with radio buttons. ▲ ▼ (or ◀ ▶) move, OK applies and closes, Back closes. The cards of 0.80.42 under the preview are gone (the wallpapers keep theirs, under the preview).
  - **On and Off is a switch**: Seconds, Date, the panels on Home and the like flip with OK at once, with no list.
  - **Open Live TV is the page's head card**: how many channels and playlists, the guide and when the playlist was read, how many answer and how many do not, the recordings, and an *Open Live TV* button.
  - **A list a row opens is a page of its own** again (Alexa's lists, Remote buttons, a calendar, turning the TV off with Alexa), as before 0.80.44, now with the way there in its title (*connections › remote buttons*, *remote buttons › yellow button*) and its rows as cards. Back returns to the list or the row it came from.
- The Original look is unchanged.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.44

- **A row's list in the panel, in place (Metro).** A Settings row that opens a list (Alexa → *Readings*, *Switches*, *Switch names and icons*, *Groups*, *Device details*; Connections → *Remote buttons*; a calendar of Calendar; Live TV → turning the TV off with Alexa) shows that list in the panel on the right as soon as it is focused, before it is opened.
  - OK takes the focus into the list there: no page of its own; the page stays on the left, dimmed, with the opened row marked. ▲ ▼ move, OK ticks, chooses or opens, as in the list's own page before; a list it opens (a button's choices, a group's lights) shows in the panel too. Back returns to the list it came from, or to the row; ◀ returns to the row as well. The hints say where Back goes.
  - What needs the room keeps the full screen: a keyboard (a group's name), a QR code, a sign-in.
  - The panel shows seven rows at a time, with an arrow where more are above or below.
  - The Original look keeps the lists on their own pages.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.43

- **A row's name at the middle of its icon.** In Metro the icons of the Settings rows sat lower than the names: a row's name stood at the top of the two lines the row has room for. It stands at the middle of the icon now; a description, when the row shows one (beside the Home preview), goes under it.
- **Wallpapers as cards too.** In Metro, Background → *Wallpaper* no longer opens a page of its own with a list: the pictures are a row of cards under the Home preview, like the other choices, and the Background page stays on the left with its Wallpaper row marked. ◀ ▶ (or ▲ ▼) browse and show each picture in the preview, OK applies, Back returns to the page; the name, *4 of 17* and *Preview*/*Applied* stand under the rows. The Original look keeps its list.
- **Pictures that say what a choice does.** The cards of the Layout and Style choices show the thing itself:
  - *Wi‑Fi, All apps and Settings*: the three controls as words, as icons, or both;
  - *Alexa switches*: a lamp and a fan the same three ways;
  - *App display*: the first three apps on Home, with their icons, names or both;
  - *Icon style*: coloured or outlined icons; *Arrangement*: the clock and the dock, or panels in cells;
  - *Focus style*: a framed or a bare, bold *Aa*; *Material*: the three panels; *Weather*: the clock with nothing, the temperature, or the day's highs and lows; Wi‑Fi *Security*: a lock or an open network.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.42

- **Metro rows start with an icon.** Each row of a Metro Settings page has an icon in a small rounded square at its left: by what the row does (the clock for Clock style, a lock for the Wi-Fi password, a bus for BKK, a keyboard for typing an address…), else by its section, else the page's own. A wallpaper's row shows its picture there instead. The Original look is unchanged.
- **Choices as cards with small pictures.** In Metro, OK on a choice row no longer opens a list under it: its choices show as cards beside the list (under the Home preview, or where the panel is on a page without one). Each card has its name, a tick and *Current* on the applied one, and a small picture where one says more than the name: the clock in each style, *Aa* in each font, 24- or 12-hour, the seconds, the date under the clock, where the clock sits, the background photo or dark, the dock or tiles, icons or text, Original or Metro; the others show the row's icon. ◀ ▶ (or ▲ ▼) move, OK applies and closes, Back closes. More cards than fit stand in one row that moves with the focus and fades at the end where more is out of sight.
- **Open Live TV's panel.** On Settings → Connections → Live TV, the panel of *Open Live TV* counts the channels, the playlists and the channels with a programme guide, and has capsules for how many answer (when the check is on) and how many do not, when the playlist was read, and the recordings.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.41

- **Metro Settings pages use the screen.** The pivot stays; under it:
  - Pages without the Home preview (Connections, System, Live TV, Alexa…) have a wider list (860 px) and, on the right, a panel about the focused row: its name in large type, its value in a capsule, and its whole description. The rows leave a long description out (it is in the panel), so they are one line each; a section's note stays under its rows.
  - Pages with the Home preview (Background, Layout, Style, Date and time) have a wider list (760 px), the preview beside it.
  - A choice shows as a capsule at the right of its row; a short value (*Not connected*, a version) at the right too.
  - A row whose description tells a state keeps a short state at its right: on the box, System → *Home button* shows *Off* (or *On*); the panel says how to turn it on.
  - The small values are a soft cream (the colour of the other quiet text) instead of blue, focused a warm grey; the bar under the current page name is cream too, and so is *Add*/*Remove* in a focused row of Apps on Home. Colour is left to states (the green dot of a connection).
  - A pivot wider than the screen moves so the current page shows, and fades at the end where more is out of sight.
- **The keyboard is centred.** The title, the field, the keys and the hints are on one centre line. Delete, Clear all and the action key (*Save*, *Add*…) are in a column at the right of the first three rows of keys, the action key light; the bottom row keeps Shift, ?123, Space (and *TV keyboard* for an address). The quick pieces of an address (*https://*, */*, *.m3u8*…) are capsules above the keys, under the field; the focus starts on the first letter. Up and Down go by where the keys are drawn. The small keyboard of Live TV's Search is as it was.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.40

- **Favourites too.** A channel that does not answer leaves Favourites as well, like every other group, and waits under *Not answering*.
- **Until it answers again, not for a set time.** Its ! no longer runs out (30 minutes after a failed check, 3 hours after a failed play, before). A failed check holds until a later check finds the server answering, or the channel plays. A failed play holds until the channel plays, or until a check at least 30 minutes later finds its server answering (a server can answer while the stream does not play). Old answers are still forgotten after 12 hours, but a mark is kept.
- **Every channel is asked, in the background.** While Live TV is open, every channel of the playlists is asked in turn, one at a time, the ones asked longest ago first: a few seconds after Live TV starts, when the channel list opens, and each minute after. The channels on the screen still go first. An answer holds for 10 minutes and a failure for 2 (15 and 3 before), so a channel is asked again about every 10 minutes, and one that does not answer about every 2. The channel playing is not asked in the background. CH + and CH − also skip the channels under *Not answering*, by the newest marks.
  - Settings → Live TV → *Check the channels* (was *Check the channels on the screen*) turns all of it off, for providers that allow only one connection at a time.
- Checked in the browser. Not checked on the TV or the box, nor with a real playlist of many channels.

## 0.80.39

- **Channels that do not answer get a group of their own.** The channels marked with a ! (their server does not answer, or the player gave up on them) leave *All channels* and the playlist's groups and wait under *Not answering* (with a ! on its tab), the last group but Hidden. Favourites keep them. The list is set as the channel list (or the programme table) opens, so nothing jumps while it is on the screen; the channel playing stays where it is. It is back in its groups the next time the list opens after its ! goes: when it plays (it can be tuned from *Not answering*), when its server answers a later check, or by itself after half an hour (a server that did not answer) or three hours (a channel that did not play). The programme table shows the group it was opened from, so these channels are in it only from their own group.
- **Search and Recordings at the left.** The row at the top starts with the round Search button and Recordings, then a thin line and the groups, as far as the right of the panel. ◀ from the first group goes to Recordings, then Search; ▶ from them comes back to the first group.
- **The group row shows there is more.** Where tabs are out of sight, the row fades out at that end under a ‹ or › (a fade of the tabs themselves, so the picture behind shows through), and the focused tab is kept clear of the faded ends.
- Checked in the browser. Not checked on the TV or the box.

## 0.80.38

- **An address typed on the TV.** For when the phone cannot reach the relay: Settings → Live TV → *Type an address on the TV* (also before any playlist) opens the keyboard in its address mode: it starts with *https://*, has no space, and a row of keys for *https://*, */*, *.*, *.m3u* and *.m3u8*; the field shows the end of a long address. *Add* checks it as one sent from the phone (a playlist joins the others, a stream is checked and kept, more than one needs the review list), and a note says what came of it.
  - **TV keyboard** puts a real text field over the address and focuses it, so the TV (or the box) opens its own keyboard; while it is open, a phone app that types into the TV (Samsung's SmartThings remote, the Google TV app) can type or paste into it. Enter, Done, Cancel or Back closes it and keeps what it holds; HomeDeck's own keys are left alone meanwhile.
- Checked in the browser. Not checked on the TV or with the phone apps.

## 0.80.37

- **The TV asks the relay less often.** While a QR code screen is open (a playlist, the calendar, Spotify, a backup…), the TV asked ntfy.sh for the phone's message every 4 s, a little more than the one request every 5 s that ntfy.sh allows an address after a burst; left open long, or on the TV and the box at once, it could use up the home address's allowance, and then the phone's message on the same Wi-Fi was refused too. It asks every 6 s now (still 15 s after a refusal). A single address sent from the phone was refused that way on the TV (*Could not reach the relay*), though which refusal it was is not known: the phone page names it from 0.80.36 on, once `main` is published.
- Checked in the browser. Not checked on the TV.

## 0.80.36

- **Sound tracks again.** 0.80.35 kept the other playlists under a name the sound track list already used for reading a track's details, so no stream showed its sound tracks. Renamed.
- **The phone page waits for the relay.** A long text (a whole playlist pasted) goes in up to 80 parts, and ntfy.sh takes about one message every five seconds from an address after a burst, answering HTTP 429; the page gave up at the first refusal (*Could not reach the relay*). Now it waits 5.5 s and sends the same part again, up to 24 times for one part, saying *The relay asks to slow down: waiting, then sending 12 of 40…*; any other refusal names its HTTP status (or *no connection*). The page is on GitHub Pages, so this takes effect once `main` is published.
- Checked in the browser. Not checked on the TV.

## 0.80.35

- **More than one playlist.** A playlist sent from the phone while there is one already joins it instead of replacing it, up to five in all; the same address sent again is read again. They are read side by side (when Live TV opens, every six hours, and with *Read the playlist again*), and their channels show together: the first playlist's, then each other's in turn, a channel whose address is there already left out, and groups of the same name one tab. The guide files of all of them are read. One that cannot be read keeps what it gave last; the others still play.
  - Settings → Live TV → *Playlists* (with more than one) lists them, the first marked, each with its channels or what went wrong. OK on one asks *OK again removes it and its channels*; removing the first moves the next one up. The Live TV row says *+ 1 more playlists*. Favourites, names and other marks are kept by stream address, as before.
  - The phone's review list says of a playlist *added beside the others*, *already added: read again* or *no room: 5 playlists at most*.
- Checked in the browser. Not checked on the TV.

## 0.80.34

- **Recordings moves from an empty category again.** Since 0.80.21 a check meant for Search's empty results swallowed every key in a list with nothing in it, Recordings' categories too: on an empty category ◀ and ▶ did nothing, so Recordings seemed stuck. The check is gone.
- **No smaller pieces.** The write failures on the TV went away with a restart of the TV, so 0.80.33's smaller pieces were a wrong guess and are gone; the recorder writes 64 KB at a time as before. What stays: three failed writes in a row stop a recording's downloads and writes, and every minute a small test file shows whether the drive takes writes again.
- Checked in the browser. Not checked on the TV.

## 0.80.33

- **A drive that stops taking writes no longer wears the TV down.** On the TV every part failed with *IOError: Error during file write* (the drive itself had 660 GB free), and the recorder went on downloading part after part and failing to save each, which kept the TV busy enough that Recordings no longer moved. Now a failed write is tried again with smaller pieces (64 KB, then 32 and 16 KB, in case the TV takes less at a time); three failures in a row with 16 KB pieces stop the recording's downloads and writes. Every minute a small test file (16 KB) is written beside it: once that goes, the recording goes on, with a gap. *Timeshift: write failed (IOError … · 16 KB)* says the piece size it last tried. A recording that ends while stopped keeps what it had.
- Checked in the browser, with a drive in memory that refuses every write for a while. Not checked on the TV.

## 0.80.32

- **The ring on the Samsung TV.** On the TV Recordings showed no ring. Tizen can give its storages as a list of storages each holding its units, or as the units themselves; now both count, and a unit counts as the drive when Tizen calls it removable or its type is USB, memory card or external. Without an answer, the place of the ring says why (*Free space unknown (…)*), so a photo tells what the TV gave.
- **Why timeshift could not write.** *Timeshift: write failed* now carries the TV's own words for it (a full drive, a refused write…), cut to 48 characters.
- Checked in the browser. Not checked on the TV.

## 0.80.31

- **How full the drive is, in Recordings.** Right of the category tabs a ring shows the drive the recordings go to: the recordings in red, the rest of what is used grey, the free part empty, with the share used in its middle (*40%*); beside it *300 GB free of 500 GB*, *Recordings 12 GB*, *Other 200 GB*. On Android the box's storage list gives it for that drive itself (a USB drive or the box's storage); on the Samsung TV, Tizen gives it for its removable storage, so with more than one drive plugged in it is the largest. It is asked for when Recordings opens and every half minute while it is open; without an answer there is no ring.
- Checked in the browser, with a stand-in for Tizen's storage report. Not checked on the TV or on the box.

## 0.80.30

- **Android: Google TV's settings panel stays open.** The remote's Settings key opens Google TV's settings panel at the side, which belongs to Google TV Home; HomeDeck's Home button service answered every window of Google TV Home by bringing HomeDeck back, so the panel flashed and went. Now the Settings key lets Google TV Home stay until another app (HomeDeck, when the panel closes) comes to the front, and a window of Google TV Home that is not its home activity (Android's Home activity of that package) is let be. A window reported with a framework class, or none, still counts as the home screen, so HomeDeck still comes back at start-up.
- Built; not checked on a box.

## 0.80.29

- **No ad marker test.** On the TV the provider's streams showed no ad marks, so the test of 0.80.27 and 0.80.28 is gone again: no Settings row, no banner chip, no reading of the lists; its stored switch is forgotten.
- **The note over the picture stays on the screen.** With the channel list open, the note beside it (*This channel does not play now (PLAYER_ERROR_CONNECTION_FAILED)*, *Recording ahead to play from it…*) sat in a 420 px strip at the right edge, and a long error name without spaces ran off the screen. It now takes the room right of the list (from 1100 px to 64 px before the edge), and a long word breaks onto the next line.
- Checked in the browser. Not checked on the TV.

## 0.80.28

- **The ad marker test goes on while the channel plays from timeshift.** A channel that keeps stopping plays from the timeshift recording, and paused or rewound ones do too; the TV's player stops then, and the test stopped with it, so the banner showed nothing. Now the test goes on watching the channel's list while it plays from the recording, and going live again on the same channel keeps its count.
- Checked in the browser. Not checked on the TV.

## 0.80.27

- **Ad marker test.** Asked for: muting the ad breaks (and unmuting after), and leaving them out of recordings. Both need the stream to say where its breaks are, which many IPTV providers strip, and which cannot be checked from here. So first a test: Settings → Live TV → *Ad marker test* (off by default). While a channel plays, its HLS list is read every few seconds (the target duration, 4 to 10 s) and each mark is counted once by the part it stands before: `#EXT-X-CUE-OUT` (not -CONT), `#EXT-X-CUE-IN`, `#EXT-X-DATERANGE` with SCTE35-OUT or -IN, `#EXT-OATCLS-SCTE35`, `#EXT-X-SCTE35`, `#EXT-X-SPLICEPOINT-SCTE35`, `#EXT-X-CUE`; `#EXT-X-CUE-OUT-CONT` says a break goes on. The newest part is read once, to see whether its table of streams names an SCTE-35 stream (type 0x86) and how many splice sections it carries. The banner shows *Ads: 2 marks* (amber with *ad break now* during one), *none in 12 min*, or *not HLS* for a channel without a list; the Settings row says the same at length, with the kinds of marks seen. Nothing is muted or skipped yet.
- Checked in the browser, with a list whose marks appear over time and a part that names SCTE-35. Not checked on the TV.

## 0.80.26

- **A film's year in the guide.** The programme table's details, the whole description and a programme's options show the year beside the title, dimmed (*A csendes kikötő 2006*). It is the guide's own year (`<date>`), or, when the guide has none, the year OMDb gave with the film's ratings. An episode of a series shows none: the guide's year there is the episode's.
- Checked in the browser. Not checked on the TV.

## 0.80.25

- **The backup's pass-phrase keyboard opens again.** In 0.80.24 the pass-phrase keyboard, opened by Create a backup and by a backup received from the phone, could be drawn before it was set up, and the page stopped with an error there. It is set up wherever it is first drawn or pressed now.
- Checked in the browser. Not checked on the TV.

## 0.80.24

- **One keyboard everywhere.** Every place that types had the old keyboard: one long row of 26 keys per line, Delete, Save and Cancel as buttons under it, capitals and small letters on separate keys. Now Settings (Wi-Fi name and password, names of groups, switches, calendars, channels and tabs, the backup's pass-phrase) and Live TV's Search share one keyboard: the letters in the Hungarian QWERTZ order, the Hungarian accented letters in a row under them, Shift for capitals, digits and symbols on a second layer (*?123*, back with *ABC*), and a bottom row with Space, ⌫, *Clear all* and the action (*Save*). Only the characters a field takes have keys. A name starts with Shift on, which goes off after the first letter; a password or a network name does not. Up and Down go to the key nearest above or below; the text sits in a rounded field with a caret, a name shows how many letters it may still take, and the hints say *OK Type it · BACK Cancel*. Search, which needs no capitals or symbols, has its digits in a row above the letters.
- Checked in the browser. Not checked on the TV.

## 0.80.23

- **The sleep timer turns the TV off with Alexa.** On the TV (a UE75U8072) the details of 0.80.22 showed the remote control service there on both addresses (its page answers, and asks for a token), but every connection refused: the TV takes its remote only on the encrypted port, with a certificate of its own, which the page does not accept, and the unencrypted port does not take keys on a TV that asks for a token. So, with Alexa connected, Settings → Live TV has *Turn the TV off with Alexa*: a list of the Alexa devices that switch on and off (names with TV, Samsung or tévé first), after *Not with Alexa*. With one chosen, the sleep timer (and *Try it*) asks Alexa to turn off that device alone, not a routine or a group, so lights stay as they are. Without one, the TV's own way is tried as before.
- Two quick presses of *Try it* no longer run two tries at once, whose details mixed.
- Checked in the browser, with the Alexa stand-in. Not checked on the TV.

## 0.80.22

- **Search stays in Live TV.** 0.80.21 typed on the full-screen keyboard of the Wi-Fi settings, which stopped the channel and left Live TV. Now Search opens over Live TV, the channel playing on behind a dark veil: a field with a caret on the left, a keyboard of its own under it (six columns of letters and digits; accents need no keys, as they do not count; *Space*, ⌫ and *Clear all* below) and the results on the right, found again with every key (programmes from the second letter on). ▶ from the keyboard's right edge goes to the results, ◀ comes back; OK on a result watches it or offers its options, which come back to Search. Back closes it, and the text is there the next time.
- **The picture's shape on the Samsung TV: as it comes or filled.** Samsung's player knows letterbox, full screen and an automatic mode, and its picture box takes no negative place, so 0.80.21's zoom (a box larger than the screen) could not work there. On the TV the choice is *as it comes* or *fill the screen*; zoom stays on Android. Filling changes only a picture that is not 16:9, and a note says so when it is chosen.
- **A long option fits.** The sleep timer's choice ran to three lines over the options under it. The channel's options are wider now (640 px, there is room beside the list), *Picture* and *Sleep timer* show their value at the right of the row, dimmed, as Settings does, and the sleep timer's value is short: *30 min (22:15)* or *end of the programme (22:15)*; the note when it is set names the programme. An option that still does not fit grows to two lines, and the box keeps above the hints by its real height.
- **Turning the TV off: its address in the home network too, and what each said.** On the TV, *Try it* said the remote control service did not answer on 127.0.0.1 (encrypted 8002, then 8001). The service may answer only on the TV's address in the home network, so that address (from the TV's own network details) is tried too, on both ports. When nothing answers, the service's plain page (`http://…:8001/api/v2/`) is asked for at each address, and the Settings row lists what each address and port said (*Details: …*), to tell a closed port from a certificate the page does not accept.
- **Green for the channel watched, red for recording.** The channel watched had a red dot in the list (and its group tab one too), the colour every other screen keeps for recording. It is green now, and a channel being recorded has a red dot of its own, blinking like the Recordings button.
- Checked in the browser. Not checked on the TV.

## 0.80.21

- **Search.** A round Search button sits right of the group tabs, before Recordings (▲ from the first channel, or ▶ from the last tab; the tab row now shows with one group too). OK opens the on-screen keyboard, whose second key is *Search*. The text is looked for in the channels' names and in the programme guide's titles from now on (eight days at most), without regard to accents or capitals. The results show channels first (with what is on now), then programmes by start, each with its day, time and channel; at most 80. OK on a channel, or on a programme on now, watches it; on a programme to come it opens its options (reminder, recording, every episode) and comes back to the results, or, without recordings, sets the reminder (a bell marks it). Back closes the results.
- **The picture's shape, by channel.** The channel's options have *Picture: as it comes* (the TV keeps the picture's shape, with black bars where it does not fit), *fill the screen* (stretched) and *zoomed in* (a third larger, its edges cut off: a 4:3 picture sent inside a 16:9 one, or a film with bars above and below). OK goes round them with the options open; the channel playing changes at once, and the channel keeps it. On the TV's player zoom is a picture box larger than the screen; a TV that refuses it says *This TV does not zoom the picture*. Timeshift and recordings play it the same way.
  - On Android the picture now keeps its shape too: before, every picture was stretched to the screen. The box's player sizes its picture as the TV's does.
- **Sleep timer.** The channel's options have *Sleep timer: off*; OK goes round 30, 60, 90 and 120 minutes, the end of the programme on now (with its name) and off, with the time it ends. The banner shows how long is left beside a moon. A minute before, a card says *The TV turns off in … s*: OK gives 30 minutes more, Back turns the timer off. At the end the channel stops, Home comes back and the TV is turned off (`assets/power.js`). Leaving Live TV ends the timer.
  - **Samsung:** a TV app has no call that turns the TV off. The page asks the TV's own remote control service (the one phone apps use, on the TV itself: `wss://127.0.0.1:8002`, then `ws://127.0.0.1:8001`) to hold the power key for 3 seconds; a short press would only put a Frame TV into Art Mode. The first time, the TV asks on screen whether HomeDeck may use it; the token it hands back is kept on the TV.
  - **Android:** HomeDeck's Home button service puts the box to sleep (Android 9 and later); a box set up for it turns the TV off over HDMI.
  - Settings → Live TV → *Turning the TV off* says which way this device has, and OK tries it now. When it fails, a note says why and the row keeps it.
- Checked in the browser, with a stand-in for the TV's remote control service. Not checked on the TV or on the box: whether the TV lets the page reach its remote control service, and whether zoom works on its player, are still to be seen.

## 0.80.20

- **A ! on channels that do not answer.** A channel whose server was down showed *Timeshift server not answering* or a player error only after a long wait. Now `assets/iptv.js` remembers how each channel did, and the channel list and the guide mark a channel that does not answer with a small amber **!** (in the list beside its name, in the guide on the corner of its logo). Its name is dimmed, and in place of the programme the row says when it failed and why (*Did not play at 18:17 (…)*, *Not answering at 18:17 (HTTP 404)*); the guide's details above the grid say the same.
  - A failure of the player counts for 3 hours. A failure found by asking the server counts for 30 minutes, and a later successful play clears it.
  - **Asking the server.** The channels on the screen (and the one focused first) are asked one at a time, at most 60 per list: the channel's list is read, a master list is followed to its first stream, and only the newest part of a live list is asked for (headers only, 8 s at most). An answer is kept for 15 minutes, a failure for 3. Reasons: offline, an HTTP status, a web page instead of a list, an empty list, or something that is not a stream.
  - **On tuning,** the same check runs beside the player; if the server does not answer while the picture is still loading, the note says so at once (*the server: …*) instead of after the player gives up.
  - Settings → Live TV → *Check the channels on the screen* (on by default) turns the asking off, for providers that allow only one connection at a time (the choice stays when the playlist is forgotten); failures of the player are still marked.
- **ő and ű in the app's font.** The bundled Manrope was only its Latin subset, without ő, Ő, ű and Ű, so those letters came from another font. Its Latin Extended subset (`assets/manrope-ext.woff2`, from Google Fonts, SIL Open Font License like the first) is now a second face for the same family, used only for those characters.
- Checked in the browser. Not checked on the TV.

## 0.80.19

- **Sound tracks from timeshift and from recordings.** Most IPTV channels send their sound tracks inside the picture's parts (one MPEG-TS stream with several audio streams). The recording keeps all of them, but hls.js plays only the first one it can play, so timeshift and recordings always sounded in the stream's first language, whatever played live. Now `assets/timeshift.js` reads the parts' table of streams (PAT/PMT, with each track's ISO 639 language), and while a track is chosen, every part on its way to hls.js names that track alone in its table (the other streams stay in the part, unread; the table's CRC is written again). On Android the parts take the same way through a wrapper around hls.js's own loader.
  - From timeshift, the recording plays the track that played live. The channel's options (OK → ▶ on the channel) offer *Sound track…* again: they list the recording's tracks, and the chosen one plays on from where it was (set up again, a second or two). The channel keeps it, so live plays it next.
  - A channel with separate sound lists changes track at once (hls.js's own track switch), and keeps it the same way.
  - A finished recording starts with the track its channel keeps. With more than one track, OK opens the tracks (*For this playback only*), and ▶ ❚❚ pauses; the hints show *OK Sound track*. With one track, OK pauses as before.
  - Only tracks hls.js can play here are offered (AAC; MP3 and AC-3 where the browser plays them; never E-AC-3).
- Checked in the browser with real parts that carry a 440 Hz (Hungarian) and a 1000 Hz (English) tone: the loudest frequency of what plays was measured after each choice. Not checked on the TV.

## 0.80.18

- **The timeshift panel folds back with an animation too.** ▼ on the unfolded panel used to swap it for the small *Timeshift* mark at once. Now the panel shrinks back toward the mark, its tiles fading first (about 0.3 s), and the mark then fades in where it was.
- **Settings → Live TV says what OK does.** Rows that change a value in place (*Load ahead*, *Timeshift*, *Recordings go on after the end*, *Channel order*) show *OK Change* (*Módosítás*) instead of *OK Open*, and have no ▸ at their end; so do *Read the playlist again* (*OK Read it now*), *Forget the OMDb key* (*OK Forget it*) and *Groups as the playlist has them* (*OK Restore*). Rows that open something keep *Open* and the ▸. A long description now goes under the row's name and wraps onto more lines instead of ending in “…”, and the descriptions no longer end in “OK changes it”.
- **No *Sound track…* from timeshift.** The channel's options offered *Sound track…* while it played from the timeshift recording, where choosing did nothing: the track is changed by the TV's own player, which plays live only. The option shows only live now.
- Checked in the browser. Not checked on the TV.

## 0.80.17

- **REC means a recording.** The banner's red *REC 1:02* chip showed how much timeshift had kept, though nothing was being recorded on purpose. Paused or playing from timeshift, that chip now reads *1:02 to rewind* (*1:02 visszatekerhető*) beside the timeshift clock, with no red dot (*Timeshift starting* before the first part). A red *REC* shows only while a recording asked for (the red key, the programme table, a series, a reminder) is being made of the channel watched, also watching live.
- Checked in the browser. Not checked on the TV.

## 0.80.16

- **Timeshift, not *From the recording*.** The mark above the banner and the head of its panel said *From the recording*, easy to mix up with Recordings. They now use the name Settings gives the feature: the mark reads *Timeshift* (Hungarian *Időeltolás*) beside a clock with an arrow turning back, in place of the red recording dot; the unfolded panel is headed *Timeshift recorder* (*Időeltolás – felvevő*). Checked in the browser. Not checked on the TV.

## 0.80.15

- **The recorder's panel folds into a small mark.** Playing from the recording, ▼ brings the banner with only a small *From the recording* mark (named *Timeshift* from 0.80.16) above its right end (with an amber edge when something is wrong: parts missing, the picture restarted, a part it waits for). ▼ again, with the banner up, unfolds the mark into the panel of tiles, growing out of it (about a third of a second); ▼ once more folds it. The hints say *▼ Details* or *▼ Fewer details*. When the banner goes, the panel folds again.
- **What the picture waits for no longer sits under the panel.** On the TV the spinner's *The server sends the picture late…* was covered by the recorder's panel. With the panel (or its mark) above the banner, the spinner and its line move up, clear of it.
- Checked in the browser. Not checked on the TV.

## 0.80.14

- **The red key's hint while playing from the recording and while paused.** The red key records the channel's programme there too, but the hints under the banner did not say so (they only did watching live). Now the hints playing from the recording read *◀ ▶ 10 seconds · ▶ ❚❚ Pause · ▲ Live · OK Channel list · ● Record · BACK Home*, and paused live they show *● Record* before *BACK Home*. When the row does not fit, *OK Channel list* goes first.
- **One bar for the programme.** The banner had two bars for what is on: the programme's progress beside its title, and the timeline in the row under it. Now there is one, in that row: the programme the picture is in, from its start time on the left to its end time on the right. Watching live it fills up to now. Playing from the recording or paused, the fill stops where the picture is, with a dot; the part from there to now stays lighter, a little brighter where it is recorded, and the time on the left says how far behind live (*−0:30*). With no guide for that time, the row shows the recorded stretch with *Live* at its end, as before.
- **The time of day, top right.** With the banner (▼) or the programme table open, the time is in the top right corner on a dark pill, as Settings has it: 24-hour, or 12-hour with AM/PM. In the table the programme details above the grid leave room for it.
- Unchanged: the recording made for playing back (timeshift) is deleted when you change channel or leave Live TV; only recordings you ask for are kept.
- Checked in the browser. Not checked on the TV.

## 0.80.13

- **Playing from the recording keeps 20 s in hand.** On the TV a slow channel played at *-0:00*, right at the end of what was recorded, so every pause of the server stopped the picture again. Held at the end of a growing recording, playback now goes on only once 20 s more are recorded after where it stopped (not as soon as 8 s are loaded). A recorder slower than the channel never gets that far ahead: after 45 s held, 8 s loaded are enough, as before.
- **The banner shown with ▼ is one card.** Since the first Live TV version the timeline, the chips and then the recorder's notes were each added in a place of their own (a pill floating above the banner, chips in its corner, notes above that). Now:
  - the card has the channel and its programme on top and, under a hairline, a row that is always there (so nothing moves when it fills): the timeline when there is one (paused, playing from the recording, a recording from Recordings), and the chips (sound track, picture size, stalls, REC) on the right;
  - playing from the recording, what the recorder reports is a panel of its own above the card, as tiles with a label over a value: *Recording 1.54× real time*, *Downloads 5 side by side*, *Picture part 1.9× of its length*, and when they apply *Missing parts* (picture and sound, lost and skipped), *Gaps skipped*, *Picture restarted*, *Quality changes* and *Last error*; amber where something is wrong; a line at its top says what it waits for, when it waits;
  - with the banner up, the bottom of the picture is shaded, so the hints under it read on a light picture too.
- Checked in the browser (screenshots of the live, paused and from-the-recording banners). Not checked on the TV.

## 0.80.12

- **The name of the channel before no longer squeezes its BACK key.** On the TV, with nine hints and the channel before named, the last hint shrank to *BA*: the name gave way before any hint was left out, and the key went with it. Now the row is first fitted with the name at full width (at most 360 px), leaving out *CH ± Channels*, then *Sound track*, then *10 seconds back*; only if it still does not fit is the name cut, with an ellipsis, and the BACK key stays whole. Checked in the browser at two narrower widths.

## 0.80.11

- **The recorder's notes no longer run over the banner.** On the TV the notes of 0.80.9–0.80.10 (parts missing, download time, last error, how far it got) filled the banner's corner and ran over the channel's number, name and programme. Playing from the recording, they now sit in a row of their own above the bar, right-aligned, wrapping onto a second line, on a dark ground.
- **A download that sends nothing is asked again after 12 s.** The 0.80.10 photo showed the sound loaded 31 s ahead and the picture 1 s, and no speed note: after its first parts the picture was hardly recorded at all. The likely cause (not seen directly): picture parts are saved in order, so one download that hangs held the whole picture track back for up to a minute and a half (30 s, three tries) while the sound went on. A part's download that sends no byte for 12 s (or three times the part's length) is now given up as *stalled* and asked again at once. A note says *Waiting N s for a picture part (try N)* when the next picture part to save has waited more than three times its length.
- Checked in the browser: a part that sends nothing for 50 s is asked again and kept, and the recording still keeps up; the notes sit above the bar, below none of the banner's text. Not checked on the TV.

## 0.80.10

- **A server that sends each part slower than its length: more downloads side by side.** The banner of 0.80.9 showed, on the TV, a slow channel whose server sends each picture part in 2.5× its length, with the last download error *HTTP 404*: with three downloads side by side the recording fell behind the channel, and the parts it then asked for were already gone from the server, so picture or sound parts were missing and the picture stopped while the sound went on (or the other way round). Now, while picture parts wait their turn and each takes more than 0.8× its length, one more download runs side by side every 3 s, up to eight; long fast again with nothing waiting, one fewer, down to three. Playing from the recording, the banner shows how fast the picture is recorded against real time over the last half minute (amber below 0.95×) and how many downloads run side by side.
- Checked in the browser with a stand-in server that sends each 2 s part in 8 s and keeps only its last 8 parts: with three downloads the recording ran at 0.75× real time; now it keeps up (at least 0.95×) and loses nothing. If the server limits the line as a whole rather than each download, more downloads do not help; the banner's speed then stays below 1×.

## 0.80.9

- **The banner says what the recording misses, and why.** With 0.80.8 a slow channel with separate sound played from the recording on the TV, but the picture stopped while the sound went on, then went on behind it; the banner showed 10 parts missing from the recording (half a minute was recorded). With separate sound a missing picture part is not marked as a break (the sound tracks would not line up with it), so the picture holds its last frame over the missing time while the sound plays on: the likely cause of the stopped picture first seen with 0.80.2. The recorder itself has not changed since 0.80.2. Now the banner, playing from the recording, shows the picture and sound parts missing apart, each as lost (its download failed three times) or skipped (the recorder was more than 15 parts and a minute behind), how long a picture part takes to download against its length (amber above 0.8×), and the last download error, so the next photo shows whether the server refuses parts or is too slow for the channel.
- Checked in the browser: the download time and the last error (a server that sends each part in 1.5× its length and refuses one part once). Not checked on the TV.

## 0.80.8

- **A gap in the recording no longer stops playback for good.** On the TV, a slow channel with separate sound stopped playing from the recording with *the recording stopped and did not go on: 0 s loaded, the video did not play · sound parts: 4* and no error from hls.js. The likely cause (not seen on the TV itself): something was loaded after a gap (a part the recorder lost, or the picture's and the sound's parts not meeting), but the video paused itself before the gap, waiting for 8 s loaded ahead, while hls.js steps over a gap only while the video plays and stalls. Now, held 2 s before a gap with something loaded after it, the video jumps over the gap and plays once 8 s are loaded there; the banner counts *Gaps skipped* and *Parts missing from the recording*.
- **The note says more:** with separate sound, the picture and sound parts loaded and how far each is loaded ahead, and a gap ahead of the play time, so the next photo shows which track runs short.
- Checked in the browser: the hold, the jump and the wait with nothing after the gap (with a stand-in video), the parts counted apart and each track's loaded time (with a recording with separate sound). Not checked on the TV; if the picture's parts simply stop coming, this does not help, and the note then says so.

## 0.80.7

- **A recording that will not play no longer goes round and round.** On the TV, a slow channel whose recording did not play went back to live, was found slow again at once and was sent to the recording again, so the screen showed only the spinner and *Still connecting…*, and the note came and went too fast to read. Now, when the recording fails, the channel plays live and is not sent to the recording again for 10 minutes (or until *Play from the recording* is chosen again in its options), and the note stays 15 s.
- **While it waits for the recording, the banner says how far it got**, and the chip is redrawn every 2 s: *no part of it loaded*, *N parts loaded, no picture decoded* or *N s loaded, the video did not play*, with the number of separate sound parts and the last hls.js error. A photo of the screen then shows where it stops.
- **Stuck after it played:** waiting more than 25 s sets the recording up afresh from where it stopped, once; the second time live plays with the note *the recording stopped and did not go on*. Checked in the browser: the chip and the note that stays (with a video that refuses to play). Not checked: the stuck-after-playing restart (no stand-in for a video that stops after it played) and the 10-minute guard against going round.

## 0.80.6

- **The hints under the banner stay on one line.** Watching a channel with two sound tracks and a recording, nine hints (CH ±, OK, GUIDE, ▶ Sound track, ❚❚, ◀ 10 seconds back, Record, BACK and the channel before, 2× BACK) did not fit, and each broke into two lines. A hint now keeps its words together; when the row does not fit, *CH ± Channels* goes first, then *Sound track*, then *10 seconds back*; the name of the channel before is cut with an ellipsis (at most 360 px).
- **A recording that does not start playing gets a second try, and the note says how far it got.** On the TV a channel set to play from the recording loaded, then showed *Timeshift stopped (the recording did not start playing)* and went back to live. Now, after 15 s without playing, the recording is set up afresh once, from about 30 s behind the newest part; after another 15 s the note adds how far it got: *no part of it loaded*, *N parts loaded, no picture decoded* or *N s loaded, the video did not play*, with the last error hls.js gave. A play() that the video lost (while hls.js set it up again, say) is asked again as soon as the video can play. Why the TV does not play this channel's recording is not known yet; the note is there to find out. Checked in the browser with a video that refuses to play.
- **The spinner no longer says "Loading 20 seconds ahead".** While a slow channel records before it plays from the recording, it said 20 seconds, and the note said about 30 behind live (the recording starts at 20 s and plays 30 s behind the newest part as it grows). It now says *Recording ahead to play from it… N%*.

## 0.80.5

- **Ratings found for more programmes.** On the TV, series and some films showed no score: the Hungarian guide's English titles are often not bare titles (`THE SHOW V. EP. 10 - AN EPISODE`, `Show: Season 13`, `Film, The (2006)`, `Furious 7; Fast & Furious 7`, `Title (aka Other)`). Each title the guide names is now cleaned (season, episode, year and a short bracket such as `(USA)` taken off, the article put back in front; a series also loses a season number at the end) and tried in turn, at most three lookups a programme: each title with the year (a series without), then the first title without the year, taken when the guide's year falls within OMDb's years give or take one. A programme the guide marks as an episode, or whose title names a season or episode, is looked up as a series. A director the guide cuts short (one initial) no longer rules a match out. The answers kept by 0.80.4 are dropped once, so programmes it did not find are asked again. Checked by cleaning every English title of the current Hungarian guide file and in the browser against a stand-in for OMDb; OMDb itself was not asked from here.

## 0.80.4

- **IMDb and Metacritic scores in the programme table.** With an OMDb key sent from the phone (Settings → Live TV → *Film ratings in the guide*; page docs/ratings/), the programme in focus shows its IMDb rating (yellow) and Metascore (green from 61, amber from 40, red below) beside its time, and in the whole description (OK held or Info). Nothing is asked while the focus moves on: a lookup starts after 0.7 s on a programme, one request at a time, at most four waiting (the newest first). Lookup: `www.omdbapi.com/?t=<English title>&y=<year>` (`type=series` and no year for an episode, which the guide marks with `episode-num` or `sub-title`); without an English title, a film with a year and a director, by its own title. If the guide's director and OMDb's share no surname, no score shows. Kept in the TV's storage (`cleanframe.ratings.cache.v1`, `.v2` from 0.80.5): scores for 30 days, *not found* for 7, at most 600. At 950 lookups in a day, or when OMDb says its limit is reached, it waits three hours. A key OMDb calls invalid stops the lookups, and Settings says so. *Forget the OMDb key* removes the key and the kept scores. The guide file's own `star-rating` values are not used: in the real Hungarian guide they carry no scale and do not look like ratings.
- **Hidden rtmp:// and rtsp:// channels stay hidden.** Marks (hidden, favourite, name, guide pairing, logo, sound track, slow) were read back after a restart only for http(s) addresses, so a hidden rtmp:// channel came back to All channels. They are kept for rtmp:// and rtsp:// addresses too.

## 0.80.3

- **A picture stuck on one frame while the sound goes on is restarted.** Playing a slow channel from the recording on the TV, the picture sometimes stopped on one frame while the sound went on: the parts were there (the sound played them), so loading more ahead would not help. While a recording plays, HomeDeck now counts the frames decoded: when none comes while the play time moves on 1.5 s, it steps the picture forward in place (0.05 s, which empties the TV's video pipeline); stuck again within 10 s, hls.js sets the video up afresh. A TV whose frame count never moves is not judged. Why the TV's decoder stops is not known; checked in the browser with a stand-in for a stuck decoder.
- **The banner says what happened:** playing from the recording, it shows *Picture restarted: N* and *Quality changes: N* (how often the recorder changed the channel's stream quality), so a stop can be matched to a change of quality.
- 0.80.2's play-time check did not notice the stuttering channel on the TV (its play time seems to move on normally); the channel's own option *Play from the recording (late server)* does work there.

## 0.80.2

- **A channel that stutters without the TV saying so is found slow too.** On some channels the TV's player played a second, then showed only a still picture now and then, without sound, while it kept saying it played: it never reported a stop, so the channel was never taken for slow and never played from the recording. Now Live TV also watches the player's play time: when, while it says it plays, the play time moves less than half as fast as the clock over 8 seconds, that counts as a stop (twice within two minutes: slow, as before). A player that gives no play time (always 0) is not judged. How the TV's play time behaves on such a channel has not been seen; checked in the browser with a stand-in player.
- **By hand:** a channel's options (Right in the channel list) offer *Play from the recording (late server)*, or *Play live, not from the recording* for one already marked, when *Load ahead* is automatic and timeshift is on. The channel playing switches at once.

## 0.80.1

- **A slow channel from the recording no longer plays a part twice and then jumps.** On the TV, a channel playing from the recording sometimes stopped, played a part again, and then went on a few seconds later than it should have. In the browser, with a stand-in server that sends parts late and stops for up to 45 s, the recording came out right and hls.js only stopped at the end of what was recorded, without playing anything twice; so the likely cause is the TV's own player when it runs dry (not seen on the TV itself).
  - While the recording grows, playback now pauses by itself (with the spinner) when less than 1.5 s is loaded ahead, and goes on where it was once 8 s are loaded again.
  - A slow channel now plays about 30 s behind the newest recorded part, and starts with the 30 s the channel's list still offers (the note said 20 s; with short parts it often began closer than that, see below).
  - The recorder skipped older parts as soon as 15 were waiting, so after the server stopped for half a minute what its list still offered was lost, and the minute a slow channel asked for at its start was cut to its last two parts (with 2-second parts, 15 parts are only 30 s). It now skips only when the parts waiting are also more than a minute long, and the parts the first reading takes from back in the list do not count.
  - A recording that had started playing but stopped to load within its first 15 s was taken for one that did not start, and Live TV went back to live; that timer now ends when it plays.
- Not tried on the TV yet; checked in the browser.

## 0.80.0

- **Android: the same features as the Samsung version** (still experimental: not tried on a device yet, only in the browser with a stand-in for the Android side).
  - Timeshift and recordings with the same recorder code as on the TV: Pause, ◀ ▶, REW and FF in the recording, a slow channel from the recording, programmes and series, the Recordings page, and the storage test. It records to a USB drive when one is plugged in, otherwise to the box's own storage (HomeDeck's own folder on either, so no storage permission). The box downloads each part straight into its file; a recording plays with hls.js, as on the TV. Settings → Live TV calls the rows *Timeshift* and *Timeshift storage test* there.
  - Planned recordings: an alarm for the next one wakes HomeDeck (or starts it, then it goes back behind the app that was on), and a foreground service with a notification keeps it going while a recording is under way or near. The alarm is set again after a restart or an update.
  - The Volume and Mute keys set Spotify's volume on Now playing.
  - HDMI shortcuts open the input on a Google TV television; a box still says it has no TV inputs.
- **README:** the opening sentence names Live TV and the other parts; the Android section describes the box's version as having the same features.

## 0.79.3

- **Android: no promise of a recording it cannot make.** On Android (no timeshift yet) *Load ahead: automatic* in Settings → Live TV now says only that channels start after 6 seconds, and a channel whose server sends late no longer brings up a note suggesting *Timeshift to a USB drive*, a setting Android does not have.
- **README:** no channel names in the text (the sample pictures keep their made-up ones), and a section on the experimental Android (Google TV) app with what it does not have yet.

## 0.79.2

- **The right icon on *Record: …*.** In a channel's options, the *Record: …* row showed the crossed-out eye of *Hide channel*, because it had no icon of its own; it now shows the red record dot.
- **New README pictures** of the taller banner, the channel list with the *Recordings* button, and the Recordings page (Finished and Scheduled), all with sample data.

## 0.79.1

- **A slow channel plays from the USB recording instead.** Tried on the TV, 0.79.0's automatic load-ahead did not help: with 30 seconds to load, the TV's player froze for 15–20 seconds after each stop, played about 10 seconds and stopped again, because the server sends the picture slower than it plays and the TV's player fetches one part at a time. Now, with *Load ahead* on automatic and *Timeshift to a USB drive* on, a channel that stops twice within two minutes plays from the timeshift recording on the drive, about 20 seconds behind live (the TV's player stops, so it no longer takes half of the line), with a note saying so. The channel is remembered: the next time it does not start on the TV's player at all; the recorder takes what the channel's list still offers (up to a minute back) at once, the spinner counts *Loading 20 seconds ahead…* in, and it plays from the recording when 20 seconds are in hand (or 8 after 30 seconds; after 45 seconds without a recording it plays live, as before). The bar above the banner shows how far behind live it is; ▲, or ▶ at the end, goes live. Without timeshift, a note says that it would help. The TV's player is no longer asked to load 15 or 30 seconds by itself (a fixed 6, 15 or 30 can still be chosen, and then nothing changes by itself). A playing channel that stops says *The server sends the picture late…*.
- **The recorder keeps up with a slow server.** Timeshift and recordings download up to three parts side by side (a server that sends each part late still keeps up when several come at once) and save them one at a time, in order. A part that fails is asked for twice more, a second apart, before it is given up. Parts are skipped only when 15 wait (before: more than 4), so a slow moment no longer leaves a gap. Before, it fetched one part at a time and skipped one that failed: on a server slower than the picture the recording fell behind and skipped parts, which played back as jumps. A finished recording's card says how many parts were missing (*Gaps*), if any.
- **Recordings go on after the guide's end.** Settings → Live TV → *Recordings go on after the end* (3, 15, 30 or 60 minutes; 15 unless changed, before always 3): programmes on commercial channels often run later than the guide says, and a recording stopped three minutes after the guide's end cut their end off. The setting applies to a recording that runs now too.
- **A taller channel banner.** The chips (picture size and bit rate, load-ahead, stalls, REC) have a row of their own under the programme lines, so the next programme's title takes the whole width instead of stopping before the chips with an ellipsis.

## 0.79.0

- **Automatic load-ahead for slow channels.** Settings → Live TV → *Load ahead* has a new first choice, *automatic*, which replaces the old default of 6 seconds (a saved 6 becomes automatic once; 15 and 30 stay). Channels start after 6 seconds as before. When a channel stops to load twice within two minutes of playing, its server sends the picture late (the line is not the cause when other channels play smoothly), so the channel starts again at once loading 15 seconds ahead, with a note saying so; stopping twice again takes it to 30 seconds. The TV keeps this for that channel (up to 300 channels), so next time it starts with it; other channels still start quickly. While such a channel loads, the spinner says *Loading 15 seconds ahead… 40%* instead of *Still connecting…*, a playing channel that stops says *The server sends the picture late…*, and the banner adds *15 s ahead* after the bit rate. A stop right after a pause does not count. Choosing a fixed value with OK forgets which channels were slow. A deeper buffer rides out the moments a server sends late; a server that is slower than the picture all the time still stops, only less often.
- **Android:** the same setting asks ExoPlayer to play a live stream that many seconds (plus four) behind its live edge, as far as the stream's list reaches back.

## 0.78.9

- **Recordings has its own button.** In the channel list, a *Recordings* button sits right of the group tabs, with how many recordings there are and a blinking dot while one records: ▶ from the last tab reaches it (▲ from the first channel when there are no tabs), OK opens Recordings, ◀ returns to the tabs, ▼ to the channels. Back from Recordings returns to the button. Recordings is no longer in a channel's options or a group's options, which belong to that channel or group.
- **A remote button for Recordings.** Settings → Connections → Remote buttons offers *Recordings*: from Home (or anywhere) it opens Live TV on Recordings without tuning a channel, and Back returns Home; in Live TV it opens Recordings over what plays.
- **Recordings go on from where they stopped.** Where a recording was left (Back, leaving Live TV, or every 10 seconds while it plays) is kept with it, unless it was within the first 15 seconds or the last 30. OK on it then offers *Go on from ‹m:ss›* first, *Play from the start* and *Delete*; ▶❚❚ goes on from there at once, with a note saying so. The row says *watched to ‹m:ss›* and the card *Watched to*.
- **Faster seeking in a recording.** ◀ ▶ move 10 seconds; pressed again within about a second (or held) the steps grow: 10, 20, 30 seconds, then 1, 2, 3 and 5 minutes. ▲ ▼ move 5 minutes, REW and FF 1 minute. The bar shows the last step (*+20 s*, *−5 min*) for a moment. A step past the end stops a few seconds short of it, so a quick ▶ ▶ ▶ does not end the recording.
- **No *Still connecting…* for a recording**, which plays from the drive; it still shows for a channel that takes long to start.

## 0.78.8

- **Timeshift (and recordings) step down on a slow line.** The recorder starts with the best stream, as before, but times every part of the picture it downloads: when parts take more than half their length to arrive (the TV's own player needs the rest of the line), when it falls three parts behind, or when a part fails, it moves to the next lower stream of the channel (same sound group), and back up only after about 40 parts that each came in under a fifth of their length. The parts already waiting are still saved, the new stream goes on after the last part taken (by clock time where the lists give it, otherwise by number), and with the picture alone the change is marked in the list so the player starts the new picture size afresh. A lower stream that does not answer is left out. Before, it kept downloading the best stream: on a slow line it fell behind and skipped parts, which played back as jumps, and it took bandwidth from the live picture (*Still connecting…*). Settings' timeshift line says *lower quality (… Mbit/s), the line is slow* while it records a lower stream.
- **▼ brings the banner back.** Watching live, ▼ shows the banner and hints again once they have gone; with the banner up, ▼ opens the channel list as before (OK and ▲ always open it). ◀ goes back 10 seconds with timeshift on, so it no longer brings the banner.
- **The red key's hint sits in line.** It is a key like the others (a red dot in the outlined key shape), not a dot above the line.

## 0.78.7

- **The red key records.** In Live TV the red key records what is on now on the channel watched (or on the channel focused in the list), from now until three minutes after the programme ends; pressed again it stops, and what was recorded until then is kept. In the programme table it records the programme focused (or plans it, when it is to come), and takes a planned one back. Without a programme guide it records an hour. A note says what it did, and the hints show the red key with *Record*, *Stop recording* or *Do not record*. With a reminder on screen, red records that programme. Inside Live TV the red key does this instead of what it is assigned to in Settings → Connections → Remote buttons (where recording works on the TV); elsewhere it works as assigned.
- **The first of a channel's options** (▶ in the channel list) is *Record: ‹programme›* (or *Stop recording*, *Do not record*, or *Record an hour* without a guide), doing the same.

## 0.78.6

- **Recordings on a page of their own, in categories.** *Recordings* (channel options, group options) now fills the screen: the title with how many recordings the drive holds and their size, and four categories side by side, each with how many it holds: *Finished*, *Scheduled* (what records now first, marked with a red dot, then what is to come), *Series* (each series with how many episodes it has recorded and planned) and *Not recorded* (with why). ◀ ▶ switch category (each keeps its place), ▲ ▼ choose, CH+/CH− move a page. A card on the right tells about the chosen one: channel, when it was or will be on, length and size, how much is recorded so far, the next episode of a series, and the programme's description when the guide had one. OK offers what can be done with it (*Play* first, *Delete*; *Do not record*, *Stop recording*, *Stop recording the series*, *Watch the channel*) over the page, which stays where it was. ▶❚❚ plays a finished recording at once. Back from a recording returns to it on the page.
- **Background running.** HomeDeck keeps running when another app is opened (`background-support` is on in `config.xml`), so a recording goes on while something else is watched. Before, Tizen suspended HomeDeck once another app came to the front.
- **Asking the TV to start HomeDeck for a recording.** For each planned recording HomeDeck sets a Tizen alarm (`http://tizen.org/privilege/alarm`) 90 seconds before the recorder starts, which starts HomeDeck if it is not running. While HomeDeck runs it records without the alarm, so an alarm due within two minutes is left out and the alarms are set again every minute; one only goes off when HomeDeck has not run for a while. Started by such an alarm while in the background, HomeDeck goes back there (what was on stays on); while it is on screen, nothing changes (it does not jump to the Home screen). Whether a TV that was switched off with the remote wakes up for the alarm is up to the TV and has not been tried: if it does not, the programme is listed as *not recorded: HomeDeck was not running*, as before.
- **A style clash fixed.** The 0.78.5 Recordings list's row and text styles shared class names with the radio screen and the remote-buttons list and changed their height and layout; they are gone with the new page.

## 0.78.5

- **Recordings (Samsung, USB drive).** In the programme table, OK on a programme to come (or OK in a programme's description, for the one on now) offers *Remind me*, *Record* and *Record every episode*. A planned recording is marked in the table with a red dot. It starts a minute before the programme and ends three minutes after it (the guide's times are not exact), with the timeshift recorder (the best stream, each separate sound track beside it), into `<drive>/HomeDeck-recordings`, where nothing is deleted until it is deleted in Recordings. *Every episode* is a channel and a title (without episode numbers such as *12. rész* or *(3/12)*): every programme of that title on that channel the guide lists is planned as it appears in the guide. A reminder's notice also offers ▶ *Record*, which records the programme without switching to it.
- **Recordings list.** *Recordings* (with how many) is in the channel's options (▶ in the channel list) and in the group options (OK on a tab). It lists what is recording now, what is planned (soonest first, *series* where it is) and what was recorded (newest first, with its length and size), and what could not be recorded and why (*not recorded: HomeDeck was not running*, *no USB drive*, …). OK plays a recording from the drive in place of the channel, with its title and a bar with its length; ◀ ▶ move 10 seconds, REW/FF a minute, Play/Pause or OK pause, Back returns to the list and the channel plays again. ▶ offers *Play* and *Delete* (which deletes its files), or for a planned or running one *Do not record*, *Stop recording*, *Stop recording the series*, *Watch the channel*.
- **HomeDeck has to run.** Recordings are made only while HomeDeck runs on the TV (it has no background service): a programme while it did not run is listed as missed. When HomeDeck stopped during a recording, its lists are closed the next time it runs and what was recorded until then is kept (*cut short*); while the programme still runs, a new part starts. Several recordings can run at once, beside timeshift; each is another download.
- **The REC chip only where it matters.** Watching live, the banner no longer shows how much timeshift has recorded (it was there on every channel change); it shows while paused or playing from the recording. A warning why nothing is recorded still always shows.
- **Timeshift's recorder is shared.** `assets/timeshift.js` now records any number of recordings (`begin`, `finish`, `drop`, `remove`) and plays any list on the drive (`playFrom`); `assets/recordings.js` (`window.FrameRecord`) plans and keeps the recordings.

## 0.78.4

- **Timeshift records channels with separate sound tracks.** A channel that sends its sound tracks as lists of their own (a dubbed film with its original sound, say) used to say *Timeshift: separate sound* and record nothing. Now each sound track of the best stream's sound group is recorded beside the picture, each track with its own list on the drive (`rec<n>v.m3u8`, `rec<n>a0.m3u8`, …) and a master list (`rec<n>.m3u8`) naming them all. The parts keep the clock times the channel gives (`EXT-X-PROGRAM-DATE-TIME`), so the player lines picture and sound up, and a sound track starts with the picture. Played from the recording, the sound is the one that played live (by language where the TV's player names one, otherwise by place). One part is saved at a time across the tracks, the one waiting longest first. Sound tracks are small next to the picture (about 0.1–0.2 Mbit/s each). Encrypted channels and fragmented-MP4 parts are still not recorded.
- **hls.js full build.** Timeshift playback (and the USB timeshift test) now loads the full build of hls.js 1.6.15 (`app/assets/lib/hls.min.js`, unmodified, Apache-2.0) instead of the light build, which leaves out separate sound tracks.
- **From the recording, the hints go with the banner.** Playing from the recording, the hints at the bottom no longer stay on screen once the banner hides. ▼ brings the bar and the hints back without moving in the recording or opening the channel list.

## 0.78.3

- **Paused: a bar, not a box.** Pausing Live TV no longer puts a large *Paused* box in the middle of the picture. The pause shows in the bar above the banner instead: with a recording (timeshift on), the bar has a pause sign, how far behind live the picture is, and where it stands in the recorded stretch, with *Live* at the right end; paused from a recording, the same bar keeps counting how far behind live it is. With no recording, a small pill says *Paused* and for how long. The banner stays up while paused, so the recorder's chip can be read there too (no INFO key needed).

## 0.78.2

- **Timeshift: the banner says what the recorder does.** With timeshift on, the banner's corner shows a red-dot chip with how much is recorded (*REC 3:12*, *REC starting*), or a warning chip with why nothing is (*Timeshift: no USB drive*, *USB not writable*, *not HLS*, *separate sound*, *encrypted*, *server not answering*, *write failed*), so it can be read without leaving Live TV (leaving deletes the recording). A recording that has not started playing 15 s after Play or ◀ says so in a note and goes back to live, instead of waiting on the spinner.
