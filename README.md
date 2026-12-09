# CleanFrame (HomeDeck)

> Personal fork of [nthnclrk/CleanFrame](https://github.com/nthnclrk/CleanFrame) — [bathoryalex/CleanFrame](https://github.com/bathoryalex/CleanFrame). See [FORK.md](FORK.md) and [docs/alex-tv-setup.md](docs/alex-tv-setup.md) for this installation.

A home screen for Samsung TVs, shaped around your own needs and highly customizable. Alongside your apps, a photograph, the time and the weather, it brings smart-home control through Alexa (lights, switches, groups and sensor readings), a Spotify widget with lyrics and song facts, your next [kifli.hu](https://www.kifli.hu) grocery delivery and your calendars to the TV, with an interface made for the remote. Layout, look, icons, widgets and remote buttons are all yours to choose.

![HomeDeck: the top Dock bar with the song, a Kifli card saying the order is on the way and arrives at about 18:34, five Alexa switch tiles (the lit one with a warm glow line) and icon-only controls, a thin centred clock with seconds, the date, weather with a rain alert and indoor temperature, one glass panel with today's name days and today's and tomorrow's events from two calendars, each on a name chip in its calendar's colour, under it a separate card with the next BKK departures of three routes, and the Modern dock at the bottom with minimal white icons and names side by side](docs/images/frame-home-home.jpg)

*Top Dock bar with the song and the next Kifli delivery, thin 24-hour clock with seconds, the weather with a rain alert, one panel with name days and events from two calendars (each marked with its name and colour), the next BKK departures, and the Modern dock with icons and names. Rendered in the browser preview on the Desert stars wallpaper with sample Spotify, Alexa and calendar data. The screenshots below are from the browser preview too; the song, its lyrics and the cover (one of the bundled wallpapers) are samples.*

**Try it in your browser:** the [HomeDeck demo](https://bathoryalex.github.io/CleanFrame/demo/) runs the real app with sample data (songs, switches, calendars, a delivery, departures; the weather is live). Use the arrow keys, Enter to open and Esc to go back.

This repo uses [Nathan Clark's CleanFrame](https://github.com/nthnclrk/CleanFrame) as a base and changes it to suit my Samsung TV (**HomeDeck**, formerly Frame Home, with its own app identity). It is still evolving; upstream remains the better reference for a general-purpose project.

**Use it at your own risk.** Setup scripts, certificates and TV notes here match my machine and firmware. Fork again, start with the browser preview, and adapt before you install on your own hardware. Native Home/startup changes need particular care; the setup guide covers the risks and recovery steps.

| Now playing (Spotify), with a fun fact | Lyrics |
| --- | --- |
| ![Now playing: a large cover, the song, artist, album and year, a short fact about the song marked From Wikipedia, the progress bar, previous, play/pause and next, Lyrics, the volume pill at 40 % and a green heart for a song in Liked Songs](docs/images/frame-home-nowplaying.jpg) | ![Lyrics: the cover, song and buttons move to a narrow column on the left in two centred rows, and the synced lyrics fill the right with the current line bright](docs/images/frame-home-lyrics.jpg) |

| Settings — Original look | Settings — Metro look |
| --- | --- |
| ![Settings in the Original look: three framed columns, Personalization, Home and time, and System, each with three cards](docs/images/frame-home-settings.jpg) | ![Settings in the Metro look: lower-case group titles over live tiles of different sizes, a large Background tile with the Desert stars wallpaper, Apps on Home with the minimal app icons, the time, the language code and a Connections tile listing Alexa, Spotify and the calendars](docs/images/frame-home-settings-metro.jpg) |

| Metro pivot: Layout | Metro pivot: Apps on Home |
| --- | --- |
| ![Metro pivot page: a steady ‹ Settings header over the pivot titles background, layout and style, the Bottom bar and Top bar dropdown rows on the left and a live preview of Home on the right](docs/images/frame-home-metro-layout.jpg) | ![Apps on Home in the Metro pivot: the apps on Home in a numbered row like the dock, a line where Home starts to scroll, and the installed apps that are not on Home listed below to add](docs/images/frame-home-apps-on-home.jpg) |

| Kifli: on the way | Kifli: delivered, ticking off what arrived |
| --- | --- |
| ![Kifli details on the way: a status card with about 18:34 in large type, today, the slot 18:30–18:45 and 16 minutes to go, a timeline Placed 14:19, Packed, On the way with how many bags the courier brings, Delivered still to come, and Kifli's message; on the right the products in two columns with a photo, the name and the count, nine rows to a page, and under them Page 1 of 2 with two more](docs/images/frame-home-kifli.jpg) | ![Kifli details after delivery: Delivered at 18:19 in green, the whole timeline done, and in the list a tick circle per product; six are ticked, faded and struck through, a bar shows 6 of 20 ticked](docs/images/frame-home-kifli-done.jpg) |

| Calendar month | Weather forecast |
| --- | --- |
| ![The calendar month: a compact Monday-first grid of December with a dot per event in its calendar's colour, and beside it, larger, the month's events in date order grouped by day, each with its calendar's name chip, the time and the title; a scroll bar shows more below, and the hints read Months, Events and Close](docs/images/frame-home-calendar-month.jpg) | ![The weather forecast: Budapest, 12 degrees and partly cloudy, high 15 and low 7, rain around 21:00; the next twelve hours with icons, temperatures and rain chance bars, three of them at 80 %, and the next six days with highs, lows and rain chances](docs/images/frame-home-weather.jpg) |

**BKK departures**

<img src="docs/images/frame-home-departures.jpg" width="49%" alt="BKK departures: one card per stop, Harbour square and Central station, each listing the next departures with the route's coloured badge, the destination, minutes to go and the clock time; a green dot marks live data, and a route that was not chosen (100E) is faded">

Screenshots come from the browser preview with sample data (sample songs, apps, devices, calendar events, weather and departures, with made-up stop names) the minimal (white) icon style and the bundled Desert stars wallpaper; in the Kifli screenshots the order, Kifli's messages and the product pictures are samples drawn for this README. The fun fact is a sentence from the song's Wikipedia article (CC BY-SA); the cover is one of the bundled wallpapers.

## What it does

- **Home row.** Xbox and Nintendo Switch on HDMI, Nuvio, YouTube, Spotify, HBO Max, SmartThings and Internet by default. Choose and reorder up to nine apps, or add any installed app. In Settings → **Apps on Home** the apps sit in a row like the dock (a line marks where Home starts to scroll); OK on one offers Move or Remove from Home, and the installed apps that are not on Home are listed below to add. Every change is saved at once, so there is no Undo or Done: Back leaves.
- **Layouts.** Dock (one glass shelf), Tiles (a separate glass tile per app) or Modern dock (the top Dock bar mirrored at the bottom edge: low tiles on a glass band that fades upwards; with icons and names, the name sits beside the icon in flat tiles of one width), with icons, names or both, and colour or minimal (white) icons. When the apps do not fit, the Dock and Tiles page through whole tiles with arrows at the sides. Settings → Layout has groups for the bottom bar (the apps), the top bar and the space between them. The top bar is one thin glass **Dock** bar across the top edge of the screen with the song at the left edge and the switches and controls at the right edge (the Alexa switches set apart from Wi‑Fi QR, All apps and Settings), all as tall as the song card. Controls and switches show icons, names or both; with icons only, no name appears while moving.
- **Your own arrangement.** Settings → Layout → **Arrangement**: *Default* is the Home above (the clock in the middle with everything under it). *Custom* places the clock, the date and weather line, the calendar panel and the departures on a 7 × 5 grid between the top bar and the dock; the odd counts give a middle column and row, so a block can sit exactly in the centre, and Custom starts out looking like Default. **Arrange Home** (under Arrangement while it is Custom) shows the 35 cells on Home: Left and Right choose a block, OK picks it up, the arrows move it a cell at a time, OK puts it down and Back finishes. On the calendar or the departures OK opens a short menu: **Move**, **Width** (Left and Right make the panel 40 px narrower or wider, never narrower than its own width), **Same width as** the other panel (a lasting link: both always take the wider of the two, so when the calendar grows the departures follow) and **Own width** (which also ends the link). **Default widths**, under Arrange Home, gives both panels their own width again. A block is centred on its cell and kept on the screen; blocks in one cell stack, and one that would cover a block above it moves down below it. On Home the arrows then follow where the widgets stand: Up from the apps goes to the lowest widget (the departures, the calendar or the weather), and from a widget each arrow goes to the nearest one that way; above the top one is the top row, below the lowest one the apps. The custom grid always uses the large clock (Corner counts as Centre there).
- **Clock, date and weather.** 24- or 12-hour clock, in the corner, centred or large, with optional seconds, in four styles: Classic (the chosen font), Thin, LED (seven segments) or Flip (split cards that fold). An optional date ("15 November", or "November 15" in Hungarian), optionally with Hungarian public holidays, Hungarian name days and today's events from your Google or Outlook calendar (see below). Weather from [Open-Meteo](https://open-meteo.com): an icon, the temperature and today's high and low. When rain (or snow) is likely in the next six hours, the weather says so (*Rain around 15:00*). Up from the apps first focuses the weather (Up again reaches the top row); OK opens the forecast: now, the next twelve hours with the chance of rain, and the next six days, from [Open-Meteo](https://open-meteo.com) without a key.
- **Backgrounds.** A photograph or dark. Seventeen bundled wallpapers with pre-rendered glass, optional rotation, and **Your picture**: send any photo or short looping video from your phone and it becomes the background (see below).
- **Wi‑Fi QR.** A Home control (a Wi‑Fi icon with a small QR mark) that shows a QR code so guests can join your Wi‑Fi. The network name and password are entered on the TV and never leave it.
- **Spotify.** What is playing on any of your Spotify devices, with the cover and progress, and a large Now playing screen with lyrics and seeking. The remote's Play/Pause button plays or pauses, Fast-forward and Rewind skip (see below).
- **BKK departures.** Up to three Budapest routes of your choice on a glass panel under the calendar: the route in its own colours, where it goes, the next departure in minutes (a green dot when it is live) and the two after it. Up from the apps focuses the panel; OK opens every departure at those stops for the next hour and a half. From BKK FUTÁR with your own free API key, set up on your phone.
- **Live TV.** The channels of an M3U playlist from your TV provider, full screen, from a tile among the apps: the channel watched last starts at once, CH + and CH − change the channel, OK opens the channel list with the playlist's groups and logos, and what is on now when the playlist names a programme guide. The playlist address is sent from your phone, encrypted (see below).
- **Kifli.** Your next Kifli grocery delivery on a card beside the song: the day, and Kifli's own estimated arrival ("about 17:22") or else the booked time slot; amber when Kifli says the order is late, a tick for an hour after it is delivered. OK opens the details with Kifli's message and the products in the order (after delivery too, to check the bags). Read only, through Kifli's official MCP server.
- **Alexa.** Up to three readings (temperature, humidity) beside the clock, up to four switches among the Home controls (six with the top Dock bar), named groups of lights, and remote buttons assigned to a light or a group. Works with any device in your Alexa app, including Matter devices paired to an Echo (see below).
- **Remote buttons.** The red, green, yellow and blue buttons, CH +, CH − and Guide can each switch a light or group, control Spotify, open the weather forecast, the calendar month, the BKK departures or Live TV, or open any app. A row of chips above the apps shows what they do.
- **Back to Home.** Coming back to HomeDeck from another app always lands on the Home screen with the apps focused. While HomeDeck is already open, the TV does not tell the app that its Home button was pressed (checked with the remote test), so that button cannot close open panels; a remote button set to **Home screen** can.
- **Settings.** Three equal columns of three equal cards (Personalization: Background, Layout, Style; Home and time: Apps on Home, Wi‑Fi QR, Date and time; System: Language, Connections, System), made for arrow keys; inside, each page is a set of cards with one row per setting (OK opens a short list of its choices over the rows below). Background, Layout, Style and Date and time show their choices beside a live Home preview. The last card, **System**, holds backup and restore (see below) and opens Samsung's Home screen.
- **Metro look for Settings** (Settings → Style → Settings look: Original or Metro). Inspired by Microsoft's Metro design, in HomeDeck's own glass: a thin lowercase title, live tiles in three sizes with soft pastel tints (Background shows the picture, Date and time the time, Language its code, Apps on Home the first app icons, Connections what is connected), and the arrows move to the nearest tile. Pages of one group form a pivot: the page name with its neighbours dimmed beside it, and Left and Right move between Background, Layout and Style (or Apps on Home, Wi‑Fi QR and Date and time; System and Connections; and under Connections, Alexa, Spotify and Calendar). The pivot header stays in place while the underline slides to the new page and its rows ease in. Each row shows its name and, under it, its current value.
- **Opening Settings and All apps** works like the Wi‑Fi QR card: the blurred backdrop first covers Home, then the page's content fades in. Only opacity changes, so the TV keeps up.
- **English or Hungarian** interface, switchable at any time.

The glass and blur are rendered ahead of time. The TV loads the finished images and uses transforms and opacity for focus feedback; nothing is blurred live while you navigate.

## Your picture

Settings → Background → **Picture from phone** shows a QR code for a private [ntfy.sh](https://ntfy.sh) channel that the TV creates for itself.

1. Scan the code with your phone. HomeDeck's own [send page](docs/send/index.html) opens (served by GitHub Pages; the channel name travels in the URL fragment, which is never sent to a server).
2. Choose a photo or a short video. Photos are resized on the phone to cover 1920 x 1080 and compressed until they are at most 1.9 MB, because ntfy.sh accepts attachments up to 2 MB without an account. Videos up to 16 MB go unchanged, in original quality: anything over 1.9 MB is split into numbered parts that the TV joins again. Only videos over 16 MB (up to 60 seconds) are re-encoded on the phone with WebCodecs, into a silent H.264 MP4 at 1080p or 720p and never below 1.5 Mbit/s; if that quality cannot be kept the page says so instead of sending a blocky video. This needs Android Chrome or iOS 16.4 or later. The MP4 is assembled with the vendored [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) (MIT).
3. Send it. For a video the page first sends a still of its first frame, tagged `frame-home-still`. Within a few seconds the TV downloads the photo, crops it to 16:9, prepares the same glass materials a bundled wallpaper has, stores it, and makes it the background.

The TV keeps listening while it is on, so the QR screen can be closed; a new photo replaces the previous one. JPG, PNG, WebP and other formats the TV's browser can open work; HEIC does not.

A **video** (MP4 with H.264 works best; up to 16 MB in original quality) plays muted and looped behind Home, over a photo and glass made from a still of it. Samsung TVs cannot copy a frame out of a playing video, so the still comes from the MP4's cover art (`scripts/animate-glow.py` embeds one) or from the still the send page sends first. A video with neither gets neutral dark glass. It pauses while Settings or another panel covers Home and when the app is in the background. To turn a still picture with glowing light, such as an aurora, into a gently moving loop, run `python3 scripts/animate-glow.py photo.jpg loop.mp4` (needs NumPy, Pillow and ffmpeg) and send the result; a 12-second 1080p loop with its cover comes out at about 1.8 MB. The photo passes through the public ntfy.sh server on a channel name that cannot be guessed and is deleted there after a few hours; the TV keeps its own copy. The relay host and the send page address are set in [`app/fork.js`](app/fork.js); with `sendPage` empty the QR code opens the ntfy.sh web page instead. GitHub Pages must serve `docs/` from the `main` branch for the send page to exist.

## Alexa

Settings → **Connections** → **Alexa** → **Connect Alexa** shows a QR code. Scan it, sign in on Amazon's own page in the phone's browser, then copy the address of the empty page Amazon lands on and paste it into the [sign-in page](docs/alexa/index.html) (GitHub Pages), which sends it to the TV. Then, in Settings → Alexa:

- **Readings**: up to three values shown beside the weather, for example a sensor's temperature and humidity. Humidity and other values come from Alexa range features; their name and unit are read from Alexa.
- **Switches**: up to six devices or groups among the Home controls, before Wi‑Fi QR, each a tile with a thin line along its bottom edge that lights up warm, with a soft glow rising from below, while the device is on. OK adds or removes one; the chosen ones are listed first in their Home order, and Right then Up/Down moves one. **Switch names and icons** gives a switch a short name for Home (for example AC instead of Air conditioner) and sets its icon: light bulb, Christmas tree, fan, air conditioning, heating, plug, TV, speaker or a plain switch. Settings → Layout → **Alexa switches** shows them with names, icons only (the focus label names them) or both.
- **Groups**: named with the on-screen keyboard (Hungarian letters included, up to 12 characters so the name fits a tile). A group shows as on only when every one of its lights is on; OK turns them all on, or all off when they are all on, in one request.
- **Remote buttons** (Settings → Connections): the red, green, yellow and blue buttons, CH +, CH − and Guide can each switch one light or group, run a Spotify action, open an app or go back to the Home screen, from Home or from any screen except the keyboard. CH and Guide keep their usual job until something is assigned. A short message above the Dock says what happened. **Test the remote** lists every key the TV sends to the app; the remote's on-screen 123/colour picker itself does not reach apps.
- **Device details**: every feature, type and value Alexa reports for a device, for when a value is missing.

While Home is on screen, values and switch states refresh every 5 seconds when there are switches or assigned buttons (so lights switched by voice catch up), otherwise every two minutes.

How it works, and what to know:

- **Unofficial.** Amazon offers no public API for reading Alexa devices. HomeDeck signs in the way the Alexa mobile app does and uses the same endpoints; the flow and the GraphQL queries follow the open-source [aioamazondevices](https://github.com/chemelli74/aioamazondevices) library (Apache-2.0) used by Home Assistant. Amazon can change these at any time.
- **Sign-in.** OAuth with PKCE: the TV keeps the code verifier, the QR code carries only the challenge. The phone page forwards the one-time authorization code through ntfy.sh, and that code is useless without the verifier. Your password only goes to Amazon.
- **On the TV.** The TV registers itself as a device in your Amazon account ("…'s HomeDeck", or "…'s Frame Home" for a sign-in from before the rename) and keeps a refresh token in its own storage, separate from the preferences. Requests use `Authorization: Bearer`; the TV runtime does not allow a hand-set `Cookie` header. **Sign out of Alexa** forgets the token; remove the device in your Amazon account to revoke it.
- `tools/alexa-check/` is the diagnostic app that established which requests the TV runtime allows.

## Spotify

Settings → **Connections** → **Spotify** → **Connect Spotify** shows a QR code. Scan it, tap **Sign in with Spotify** on the [sign-in page](docs/spotify/index.html), sign in and allow access; Spotify returns to the page, which sends the sign-in to the TV by itself.

- **Now playing** sits under the clock, or on its own card in the top-left corner when the clock is centred: the cover, the title, the artists (long ones run like a news ticker with faded edges) and a progress bar with the time played and the length, dimmed with a pause mark while paused. Left from the first Home control focuses it; OK opens a large **Now playing** screen with the cover, the title and artists on one line each (long ones run like a ticker), previous, play/pause and next buttons, a **Lyrics** button and a **heart**: white when the song is not in your Liked Songs, green when it is (added anywhere), and OK adds or removes it. Up from the buttons focuses the progress bar: Left and Right move 10 seconds. Beside Lyrics is a **volume** pill: − and + are buttons (Right from Lyrics reaches them; with lyrics open, previous, play/pause and next form one centred row under the progress bar and Lyrics with the volume a second one, Down and Up moving between them), OK steps the Spotify volume on the device the music plays on by 5 % (PUT `/me/player/volume`), and the level is shown between them; it is hidden when the device does not allow it. Speakers such as an Echo report back a level near, not at, the one set (42 % comes back as 38 % or 41 %), so the pill keeps the value you chose until the volume is changed elsewhere. While this screen is open, the remote's **Volume +/−** keys set the music's volume on that device the same way (5 % a press; held, a step every 200 ms) and **Mute** turns it to 0 % and back; anywhere else, or when the device takes no volume, they set the TV as usual. Up once more (from the progress bar) focuses **Playing on …**: OK lists your Spotify Connect devices (GET `/me/player/devices`) and OK on one moves the music there, keeping it playing or paused (PUT `/me/player`). Only devices that are switched on and signed in to Spotify are listed; devices Spotify marks as restricted are shown but cannot be controlled through the Web API. The album line adds the song's **year** and, when English Wikipedia has an article about that exact song, a short **fact** from it (preferably how the song came about) sits above the progress bar, labelled *From Wikipedia* (see below); Up from the progress bar focuses it and OK opens it whole, with the sentences after it. Lyrics come from [LRCLIB](https://lrclib.net), an open community database (Spotify's API has no lyrics); synced lyrics follow the song line by line, plain ones scroll with the progress, and songs that are not in the database say so. It refreshes every 10 seconds while music plays and every 30 seconds otherwise, and it can be turned off.
- **Remote:** Play/Pause plays or pauses; Fast-forward and Rewind (or Next and Previous, where the remote has them) skip. Any of the remote buttons above can also be set to play/pause, next or previous track. Assigned buttons are listed above the apps for a few seconds when Home opens and after one is pressed, only after one is pressed, always, or never (Settings → Connections → Remote buttons). Controlling playback needs Spotify Premium.
- **Song facts:** the year is Wikidata's publication date for the song's Wikipedia article, otherwise the album's release year from Spotify (not shown for compilations). The fact is one sentence from the English Wikipedia article (text CC BY-SA, labelled on screen), shown only when the article's title is the song's title and its first sentence names the artist and calls it a song or single (so a cover does not get the original's story); otherwise nothing is shown, and nothing is generated. The song title and artist are sent to Wikipedia and Wikidata for this, only while the large Now playing screen is open without lyrics.
- It uses the official [Spotify Web API](https://developer.spotify.com/documentation/web-api) with Authorization Code and PKCE, so there is no client secret. The app is registered at developer.spotify.com by the owner of this fork; its client id and the redirect URI (`https://bathoryalex.github.io/CleanFrame/spotify/`) are in [`app/fork.js`](app/fork.js). Since February 2026 a Development Mode app needs its owner to have Premium and allows five users. Liked Songs uses the `user-library-read` and `user-library-modify` scopes, added in 0.37: sign out of Spotify and connect again once to use the heart.
- The code Spotify returns travels to the TV through ntfy.sh and is useless without the PKCE verifier that stays on the TV. Tokens are kept on the TV, apart from the preferences; **Sign out of Spotify** forgets them, and the access can be removed in your Spotify account settings.

## BKK departures

Settings → **Connections** → **BKK departures** → **Choose departures** shows a QR code. On the [phone page](docs/bkk/index.html) enter your BKK FUTÁR API key (free: register at [opendata.bkk.hu](https://opendata.bkk.hu) and copy the key from Key management), search a stop, open it to see its routes with where they go (also the ones not running in the next two hours, such as night routes), and tick up to three. **Send to TV**.

- **On Home** the routes sit on a panel under the calendar (and under the name days), one row each: the route number in BKK's colours, the destination, the next departure in minutes (*now* when it is leaving) with a green dot when FUTÁR has live data for it, and the next two after it. Settings → BKK departures → *Departures on Home* hides it.
- **Compact view:** Settings → Connections → BKK departures → **Widget view** → *Compact* leaves out where each route goes; the card shows only the route number and when it leaves, and is as narrow as that. The departures opened with OK stay complete.
- **OK on the panel** (Up from the apps focuses it first, then the calendar, then the weather) opens a column per stop with its next nine departures in the next hour and a half, the chosen routes in full colour and the others dimmed, each with the minutes and the clock time. A remote button can open it too.
- **How often:** every minute while shown, every 30 seconds while the departures are open, never while HomeDeck is hidden. The minutes count down in between.
- **Privacy:** the phone encrypts the API key and the routes with a key that travels only in the QR code before they pass through ntfy.sh. The TV keeps them in its own storage (and in backups), and only reads departures. *Forget the BKK departures* removes both.

## Live TV

Settings → **Connections** → **Live TV** → **Add a playlist** shows a QR code. On the [phone page](docs/livetv/index.html) paste the address of your M3U (or M3U8) playlist as your TV provider gave it (`http://` or `https://`) and **Send to TV**. A GitHub file page (`github.com/…/blob/…`) works too: the TV reads the file itself from raw.githubusercontent.com. The TV reads the list and puts a **Live TV** tile at the end of the apps on Home (when there is room; it is in All apps either way, and can be moved or removed like any app). One playlist at a time: sending a new address replaces it. Use only playlists you are entitled to; HomeDeck brings no channels of its own.

- **Watching.** OK on the tile starts the channel watched last, full screen, with a banner (number, logo, name and group, the picture's size and bit rate as the TV reports them, and from the programme guide what is on now, its times and progress, and what comes next) for a few seconds. While a channel tunes, a ring turns in the middle (after ten seconds it adds *Still connecting…*). **CH +** and **CH −** step through the group the channel was chosen from, round from the last to the first. **OK** (or Up, Down) opens the channel list over the picture, **Guide** the programme table, Left and Right show the banner again, and **Back** returns to Home and stops the picture. The Home button and HomeDeck going to the background stop it too.
- **Pause.** The play/pause button (or pause, then play or OK) pauses the channel and shows for how long. The TV keeps what it has buffered, so a short pause goes on where it stopped; how long a channel can wait depends on its stream, and one paused for longer starts again live.
- **Favourites and hidden channels.** Right in the channel list opens the channel's options: *Add to favourites* (a star; a *Favourites* group comes first in the list) and *Hide from the list* (the channel leaves All channels, its group and CH ±, and waits in a *Hidden* group at the end, where the same option shows it again). The TV keeps both with the playlist address (and in backups); a new playlist starts without them.
- **The programme table.** Guide opens a table of the group being watched (or the one open in the list): channels down, two and a half hours across, with a red line at the current time. At the top the chosen programme's channel, day, times, title and description. Up and Down change the channel, Left and Right go to the previous or next programme (the hours move along, from an hour ago to about a day ahead), CH ± turns a page, OK watches that channel, Back or Guide closes the table.
- **The channel list.** At the top the playlist's groups as tabs (`group-title`, or `#EXTGRP`), with *All channels* first (after *Favourites*) and channels without a group under *Other*; below them the chosen group's channels with their number (`tvg-chno`, or the place in the list), logo (`tvg-logo`) and name, and under the name what is on now (or the time and title of what starts next), the one playing marked with a red dot. Every logo sits on the same light tile, so dark and light logos both show; a channel without a logo, or whose logo does not load, gets its initials there instead. Marks some lists put after a name, such as the circled letters of the Free-TV lists (Ⓖ geo-blocked, Ⓨ YouTube, Ⓢ not HD), and a closing full stop are left out. Up and Down move, CH + and CH − turn a page, Left (or Up from the first channel) goes to the tabs, where Left and Right change the group at once and Down returns to the channels; Right opens the channel's options, OK plays the channel, Back closes the list. Only the rows in view are drawn, so long lists stay quick (up to 20 000 channels).
- **The player.** On the TV the channels play through Samsung's AVPlay, which takes HLS (`.m3u8`), MPEG-TS and the other formats the TV decodes; a channel that does not play says so, and CH ± goes on. An adaptive stream starts at its best quality and the TV keeps six seconds in hand before it plays and after a pause. While Live TV is open, a video wallpaper lets go of the TV's video decoder. Settings → Live TV → *Load ahead* sets how much it keeps in hand: 6, 15 or 30 seconds (more rides out a slow server, but channels start later). The banner counts how often the picture stopped to load since the channel started (*2 stalls*). Stalls point to the network or the server, and more load-ahead can help; blocks or jerky movement without stalls come from the stream itself (how it was encoded, or a restream of a restream), which HomeDeck cannot improve. Playing the same address in another player, such as VLC on a phone on the same Wi-Fi, shows which it is. In a browser (the preview) a plain video element stands in.
- **The programme guide.** When the playlist's first line names XMLTV guide files (`#EXTM3U x-tvg-url="…"`, or `url-tvg`, `.xml` or `.xml.gz`), the TV reads them after the list, without holding it up. A short list of files is read whole; from a long one (Free-TV names about a hundred, one per country) only the files named after the playlist's own country (`tvg-country`, or the `.hu` ending of `tvg-id`), such as `epg_ripper_HU1.xml.gz`, at most three. Guide channels are matched by `tvg-id`, and since guides often spell them differently (`m1.HD.hu` for `M1.hu`) also by name, ignoring accents, punctuation and words such as HD and TV; a channel that has since dropped part of its name (*RTL Klub* is now *RTL*) is found by its first word when no other channel in the list shares it. Only the programmes of the list's channels, from an hour ago to a day ahead, are kept, in memory; the guide is read again after six hours. Settings → Live TV shows how many channels it covers, or why there is none. With the Free-TV Hungary list 40 of its 84 channels (most of the national ones) have a guide; radio and local channels have none.
- **How often.** The playlist is read when Live TV opens, at most every six hours, and with *Read the playlist again* in Settings.
- **A remote button** can open Live TV: Connections → Remote buttons → *Live TV*. While Live TV is open, CH +, CH − and Guide belong to it, whatever they are set to.
- **Privacy.** The address often holds your user name and password: the phone encrypts it with a key that travels only in the QR code before it passes through ntfy.sh. The TV keeps it in its own storage (and in backups) and Settings shows only its host. *Forget the playlist* removes it and takes the tile off Home.
- The browser checks run against a local stand-in for a playlist server, a guide file and AVPlay. Playing channels through AVPlay works on the owner's TV with the Free-TV Hungary list; the programme guide has so far been checked only in the browser and by reading the real Hungarian guide file on a computer, not yet on a TV.

## Kifli

Settings → **Connections** → **Kifli** → **Connect Kifli** shows a QR code. Scan it, tap **Sign in with Kifli** on the [sign-in page](docs/kifli/index.html), sign in and allow access. Kifli then opens a local address (`http://localhost:53682/callback?code=…`) that does not load on a phone: copy that address, paste it on the HomeDeck page and send it.

- **The card** fits in the top Dock bar beside the song even with six Alexa switches (the song card narrows to make room), or sits beside the song (in the top Dock bar or the top row), or under it when the clock is in the corner. It shows *Kifli · Today* (or Tomorrow, or the date; *On the way* once the courier has left; *Add items until 9:00* while Kifli still lets you add to the order) and Kifli's estimate, for example *about 17:22*; without an estimate, the booked slot. It turns amber with *Delayed* when Kifli flags the order as late, says *Arriving* once Kifli withdraws its message after *On the way* (the courier is at the door; the last estimate stays and the items can be ticked already), and shows *Delivered* with a tick for an hour once Kifli reports the order delivered; OK then still lists the products, so you can check that everything arrived. The card comes back after a restart within that hour, and also shows when the TV did not see the delivery (it was off, or HomeDeck was updated): then the latest delivered order counts until an hour after its slot ended, without a time, since Kifli gives none. With nothing on its way there is no card. Settings → Kifli → *Next delivery on Home* hides it.
- **OK on the card** opens the details. On the left, a status card: the estimate in large type, the day, the slot and the minutes to go; a timeline *Placed* (with the time) → *Packed* → *On the way* (with how many bags) → *Delivered* (with the time); Kifli's own message. On the right, the products in two columns, eighteen to a page, with Kifli's photo, the count and the pack size. The arrows move between the products (a long name runs like the song title on the focused row); a longer order turns a whole page when Down passes the last row (Up past the first turns back), with *Page 1 of 2* under the list and Left from the left column reaches *Close*. After delivery each product has a tick circle and OK ticks one, with a bar showing how many are ticked, to check that everything arrived. The ticks are kept in memory only.
- **What Kifli tells and what it doesn't.** The estimate is the time in Kifli's delivery message, which Kifli only sends while the order is being prepared or delivered. Kifli gives no courier position, so there is no map or live tracking.
- **How often.** Every 2 minutes from two hours before the slot until two hours after it, every 5 minutes on the day, otherwise every 30 (15 with nothing ordered); never while HomeDeck is hidden.
- It uses Kifli's official [MCP server](https://www.kifli.hu/mcp-docs) (`https://mcp.kifli.hu/mcp`) and calls only its read-only `fetch_orders` tool. Sign-in is OAuth with PKCE against `identity.kifli.hu`, with a public client named *HomeDeck* (no secret) registered there once; its id is in `app/fork.js`. Kifli only allows local return addresses for such clients, hence the paste step. The code travels to the TV through ntfy.sh and is useless without the verifier that stays on the TV.
- The TV keeps the tokens apart from the preferences. From each answer it keeps the order number, state, slot, Kifli's message and the products (name, count, pack size, photo address), in memory only. Only the delivered order's number and the time it was noticed are stored (for the one-hour *Delivered* card); the address and courier note are never kept or shown. **Sign out of Kifli** forgets the tokens.
- Works on the TV: the sign-in (QR code, Kifli on the phone, the pasted address) and the delivery card were tried there with a real order. The browser checks run against a local stand-in for Kifli's servers.

## Date details

Settings → Date and time → **Date details** (they also show when the date itself is off):

- **Hungarian holidays** add today's public holiday after the date, from the public [Nager.Date](https://date.nager.at) API (`/api/v3/PublicHolidays/<year>/HU`). Each year is fetched once and kept on the TV. It lists public holidays only, not observances or working-day swaps.
- **Name days** show up to three of today's Hungarian name days. The holiday, the name days and the calendar events share one soft glass panel under the date, as tall as its lines and hidden when empty. The list is bundled with the app (data from the npm package [nevnap](https://github.com/nevadavid/nevnap), MIT), so nothing is fetched. In leap years 24–28 February move one day later, as in the Hungarian calendar.
- **Calendar** shows today's next (at most three) events, or tomorrow's when today has none left; from 18:00 tomorrow's first two also show under a *Tomorrow* heading. All-day events count as today's all day. Events are written as large as the calendar's name. **Connect calendar** shows a QR code; the [calendar page](docs/calendar/index.html) explains, on the phone, where to copy the calendar's secret iCal address: Google Calendar → Settings → the calendar → *Secret address in iCal format*; Outlook.com → Settings → Calendar → Shared calendars → *Publish a calendar* → ICS link. The phone apps do not show this address, so on a phone the page asks for the desktop site of calendar.google.com or outlook.com in the browser. The page encrypts the address with a key that only the QR code carries and sends it through ntfy.sh; the TV decrypts it, keeps it apart from the preferences and reads the calendar every 15 minutes. No sign-in or password is involved, but anyone who has the secret address can read the calendar, so **Disconnect this calendar** forgets it on the TV and the address can be reset in Google or Outlook. Up to three calendars can be connected (for example yours and a partner's): **Add another calendar** pairs the next one from the phone and asks for its name; Connections → **Calendar** lists them, and OK on one renames, recolours or disconnects it (Date details has a shortcut there). On Home the day panel lists the holiday and name days, then TODAY and TOMORROW with their events in aligned columns. With more than one calendar, every event starts with its calendar's name on a chip in the calendar's colour; the colour can be chosen per calendar (Connections → Calendar → the calendar → Colour on Home, nine colours). Google may take several hours to show changes in the secret address feed. Recurring events support the common rules (daily, weekly by weekday, monthly by day or weekday, yearly, with interval, count, end date and exceptions). The panel takes focus (Up from the apps, after the departures); OK opens the month: a compact grid with a dot per event in its calendar's colour and today highlighted, beside it the month's coming events in date order, which Up and Down scroll. Left and Right turn the months. Opening it also fetches the calendars again, so a newly added event shows.

## Backup and restore

Settings → System → **Create a backup** saves everything the TV keeps — the look and layout, the Wi‑Fi QR, and the Alexa, Spotify, calendar and Kifli sign-ins — as one encrypted file, so a reinstall (for example after a TV software update) does not mean setting it all up again.

You type a **pass-phrase** on the TV; the TV encrypts the file with it (key stretched from the pass-phrase with repeated SHA-256 over a random salt, body XORed with the keystream SHA-256(key | nonce | counter), a MAC to catch a wrong pass-phrase). A QR code opens the [backup page](docs/backup/index.html) on your phone, which receives the already-encrypted file through a private ntfy.sh channel (in small numbered parts) and lets you **save or share** it anywhere — Google Drive, Files, or email it to yourself. **Restore from a backup** shows a QR code to the same page; you pick the saved file, the page sends it back, and the TV asks for the pass-phrase, writes the settings back and reloads. The pass-phrase and the readable settings never leave the TV; the relay and the saved file only ever hold ciphertext, so keep the file *and* the pass-phrase safe — you need both.

## Configure

[`app/fork.js`](app/fork.js) is the one place for this installation's settings: the Home row (with HDMI inputs and alternative app IDs), the app's own ID, the weather location, the picture relay, the phone pages (`sendPage`, `alexaPage`, `calendarPage`, `backupPage`, `bkkPage`, `livetvPage`, `kifli.page`), the Spotify app (`spotify.clientId`, `spotify.page`) and the Kifli client (`kifli.clientId`); empty values hide them. A copy of HomeDeck needs its own pages and clients: see *Your own copy*. Interface text lives in `app/main.js` with Hungarian translations in [`app/assets/i18n.js`](app/assets/i18n.js).

## Try the interface

You need Node.js 22+ and Python 3.10+ to run the browser preview.

```sh
git clone https://github.com/bathoryalex/CleanFrame.git
cd CleanFrame
npm ci
npm run dev:public
```

Open [localhost:4795/home/](http://localhost:4795/home/). Use the arrow keys, Enter and Escape, or click the controls.

Without installing anything, the [online demo](https://bathoryalex.github.io/CleanFrame/demo/) is the same app on GitHub Pages with sample data answered inside the page (`scripts/demo/demo.js`); nothing is sent to Spotify, Amazon, Kifli or BKK, and the QR sign-ins never receive a code. Rebuild it after changing the app with `python3 scripts/build-demo.py`, which writes `docs/demo/`. App launches and Samsung screens require a TV; the preview reports that limitation when you select them.

The public preview uses the included Manrope, Geist and Newsreader fonts.

## Use a coding agent

Open this repo in a local coding agent and give it a bounded change:

```text
Read AGENTS.md, docs/development.md and docs/interaction-behaviour.md.
Help me adapt CleanFrame. Start with the public-font browser preview.
My first change is: <describe one change>.
Preserve remote navigation, saved preferences and the ES5 runtime.
Run the source checks and relevant browser checks. Show the result.
This task is browser-only: do not connect to a TV, sign or install a
package, or change Home/startup settings.
```

See [working with an agent](docs/for-agents.md) for the TV setup prompt and the distinction between UI work, app installation and native Home changes. An agent needs local computer access for TV work; a hosted chat cannot reach your TV merely by reading this repo.

## Your own copy

The phone pages of this repository (`https://bathoryalex.github.io/CleanFrame/…`) only open for the owner's TV, and the Spotify app and Kifli client in `app/fork.js` are the owner's too. A copy of HomeDeck needs its own:

1. **GitHub Pages.** Fork the repository and turn on GitHub Pages: Settings → Pages → *Deploy from a branch*, branch `main`, folder `/docs`. Your pages are then at `https://<you>.github.io/<repository>/`. In [`app/fork.js`](app/fork.js) replace every `https://bathoryalex.github.io/CleanFrame/` with that address (`sendPage`, `alexaPage`, `calendarPage`, `backupPage`, `bkkPage`, `livetvPage`, `spotify.page`, `kifli.page`).
2. **Spotify.** On [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) create an app with the *Web API*, and add `https://<you>.github.io/<repository>/spotify/` as its Redirect URI (exactly, with the closing slash). Copy its Client ID into `spotify.clientId`. There is no client secret. In Development Mode the app's owner needs Spotify Premium and up to five users can sign in; add each one under the app's *User Management*.
3. **Kifli.** Register your own public client once, from any computer:

   ```sh
   curl -X POST https://identity.kifli.hu/connect/register -H 'Content-Type: application/json' \
     -d '{"client_name":"HomeDeck","redirect_uris":["http://localhost:53682/callback"],"grant_types":["authorization_code","refresh_token"],"response_types":["code"],"token_endpoint_auth_method":"none","scope":"openid offline_access roles profile email"}'
   ```

   Put the `client_id` from the answer into `kifli.clientId` and keep `kifli.redirect` as it is.
4. **BKK departures.** Nothing goes in the code: each TV uses its owner's free FUTÁR key, which you get by registering at [opendata.bkk.hu](https://opendata.bkk.hu/) (*Key management*) and enter on your phone when choosing the departures.
5. **Alexa, the calendar, Live TV, backups and Your picture** need nothing registered; they only use your pages and the public ntfy.sh relay.
6. **Your own lock (optional).** [`docs/lock.js`](docs/lock.js) does nothing on any address but the one in its `OWNER`. To keep your pages for your own TV, set `OWNER` to your Pages host and add your TV's code (Settings → System → *Phone pages code*) to `CODES`. Every TV makes its own random key; the QR codes carry it to the pages, and the code is the start of its SHA-256.

Then set the Home row, the app ID and the weather location in `app/fork.js` (see *Configure*) and follow *Put it on a TV*.

## Put it on a TV

Use the staged [Samsung The Frame setup guide](docs/agent-tv-setup-guide.md) to understand the process used on my TV and adapt it to yours. It covers the remote's Developer Mode sequence, official Samsung tools, your own certificates and app identity, installation, visible checks and recovery.

The signing and TV scripts are specific to my setup. Your agent will need to adapt the paths, signing profile, identity checks and installed-app IDs, then verify each stage with you. Installing the app and assigning the remote Home button are separate steps.

| Area | Evidence and limits |
| --- | --- |
| My TV | Samsung UE75U8072, Tizen 9 |
| App installation | HomeDeck. The package keeps the ID `AlexFrmH01.FrameHome` from its Frame Home days, but Apps2Samsung installed the renamed package under an ID it derives for this TV and keeps using that one for updates; the app reads the ID it runs with, and Vetro's Home button points to it is signed with my own certificates and installed on that TV. |
| HDMI and apps | Xbox and Switch tiles switch the HDMI input and open Samsung's TV viewer; streaming tiles launch their installed apps. |
| Still open | Remote Home routing and power-on behaviour depend on the optional native Home step; see [docs/alex-native-home.md](docs/alex-native-home.md). |
| Other TVs | No compatibility claim. This is Tizen source; Android TV, Google TV, LG webOS and Roku need their own implementations. |

The [device record](docs/tv-status.md) lists what is known about this TV. Native Home/startup uses undocumented, guarded helpers; it is optional and can fail after firmware changes. Keep a recovery baseline before attempting that work. The app can be opened manually without it.

## Develop and check

```sh
npm run check
npx playwright install chromium
CLEANFRAME_PUBLIC_FONTS=1 npm run check:browser
npm run check:public
npm run export:public
```

The browser checks use isolated Chromium profiles and a loopback preview. They never contact a TV, and the weather and picture relays are answered locally. To use an already installed Chromium, set `CLEANFRAME_CHROMIUM` to its executable. The public export creates `dist/CleanFrame-public-unsigned.wgt`, with public fonts and notices. It needs your own identity and signing before installation. It does not certify asset redistribution rights or device compatibility.

| Location | Purpose |
| --- | --- |
| `app/` | Current packaged UI and runtime assets |
| `scripts/` | Preview, validation, asset generation and reference TV tools |
| [Development](docs/development.md) / [testing](docs/testing.md) | Runtime map, preferences, checks and device boundaries |
| [Assets](docs/assets.md) / [third-party notices](THIRD_PARTY_NOTICES.md) | Rendering recipes, font separation and asset provenance |
| [Asset sources](docs/asset-sources.md) | Photo credits and verification of the bundled third-party assets |
| `.local/`, `dist/` | Ignored private setup, recovery data, generated files and packages |

## Contribute

Fork it, experiment and build something that suits your TV. If you find a useful fix or improve the setup instructions, contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before a larger change. Reports should include model, firmware and the observed result, with private identifiers removed.

## Licence and credits

CleanFrame's original code and documentation use the [MIT licence](LICENSE). Fonts, photographs and logos retain their own terms; read [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Paid Pangram binaries are excluded from Git and public exports. A local package may include them, so keep personal builds separate from public downloads.

The [release review](docs/public-release.md) records the publication checks. Third-party assets retain the terms listed in their notices. CleanFrame is an independent project with no Samsung or streaming-service affiliation.

[TV Detox](https://github.com/Ansub/tv-detox) is a useful example of making an agent-assisted TV project approachable. Its Android setup is a different implementation; the prompts and instructions here are written for CleanFrame and Tizen.
