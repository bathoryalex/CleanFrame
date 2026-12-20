# HomeDeck on Android TV and Google TV

The same web app as the Samsung widget, in an Android app: a WebView shows `app/` and a native player
(Media3 ExoPlayer) under it plays Live TV. It is built for a Google TV box used as the TV's home screen, and has the same features as the Samsung
version.
Tested in the browser only (`npm run check:android`, with a mock of the Android side) and by building
the APK; no Android device has been checked yet.

## What works, and what does not

| Area | On Android |
| --- | --- |
| Home, widgets, Settings, backup | The same app. A backup made on the Samsung TV restores here: the Home row keeps its Samsung app ids and each shortcut is matched to its Android app. |
| Apps | All apps lists what Android TV can open. The Home shortcuts open their Android apps: YouTube, Spotify and HBO Max by package, any other by the same name (Nuvio, for one). A shortcut without its app says it is not installed. |
| HDMI shortcuts | On a Google TV television they open its HDMI input (Android's TV inputs: the number in the shortcut's name, otherwise the nth input). A box has no inputs: the shortcuts say so; remove them from Home. |
| Live TV | ExoPlayer under the page: HLS and plain streams, sound tracks, radios, picture size and bit rate, buffering. *Load ahead* asks ExoPlayer to play a live stream that many seconds (plus four) behind its live edge. |
| Timeshift and recordings | As on the TV, with the same code (`timeshift.js`, `recordings.js`): recording while a channel plays (Pause, ◀ ▶, REW, FF, a slow channel from the recording), programmes and series, the Recordings page, the storage test. It records to a USB drive when one is plugged in, otherwise to the box's storage; either way to HomeDeck's own folder there, so no storage permission is asked. The box downloads each part straight into its file (`Store.java`), and a recording plays with hls.js from `https://homedeck.files/…`, which the app answers from the file. |
| Planned recordings | `Wake.java` keeps an alarm (`setAlarmClock`) for the next recording, set again after a restart or an update. When it goes off it wakes HomeDeck, or starts it if it was not running (it then goes back behind the app that was on), and `RecordService.java` runs: a foreground service with a notification and a wake lock that keeps HomeDeck's timers going while a recording is under way or near. Android may not let an app start from the background; its rules allow it for an app whose accessibility service is on, such as the *HomeDeck Home button*. Not tried on a device. |
| Remote | Arrows, OK, Back, Channel up/down, Guide, Info, play/pause and the media keys, the colour keys where the remote has them. Volume, Mute, Home and power stay with Android, except on Now playing, where the Volume and Mute keys set Spotify's volume as on the TV. |
| Home button | Google TV keeps its own home screen on the Home button. The *HomeDeck Home button* accessibility service brings HomeDeck back instead (below). The remote's Settings key still opens Google TV's settings panel (0.80.30). |
| Leave HomeDeck | Settings → System → *Google TV Home* opens Google TV's home screen once; the Home button comes back to HomeDeck. *Android settings* opens Android's own. |
| Phone pages | The owner's pages open for the TVs listed in `docs/lock.js`. A new box has a new key, so its code (Settings → System → Phone pages code) has to be listed before its first restore; after a restore it uses the TV's key, which travels with the backup. |

## Install

1. On the box: Settings → System → About → press OK on *Android TV OS build* seven times (developer
   options), then allow installing unknown apps for the app that will open the APK (a file manager, or
   *Send files to TV*).
2. Copy `HomeDeck-<version>.apk` to the box and install it. HomeDeck appears among the apps.
3. Settings → Accessibility → *HomeDeck Home button* → on. From then on the Home button brings HomeDeck
   back. The service reads no screen content: it watches the Home key and which app comes to the front
   (Google TV's home screen is answered by HomeDeck). Settings → System in HomeDeck says whether it is on.
4. Open HomeDeck, Settings → Backup → *Restore from a backup*.

Google Play Protect may refuse a sideloaded app with an accessibility service ("App blocked to protect
your device"), as it did on a phone. Besides that, HomeDeck asks for internet and network state, the apps a
launcher can open, and for planned recordings exact alarms, starting after a restart, a foreground
service and keeping the box awake. Installing it then takes turning off *Scan apps with Play Protect* in
the Play Store's settings for the install, or `adb install`. A phone is no place to try it: the app is
made for a remote, and a phone may offer it as its home screen.

An update installs over the last version when it is signed with the same key, so settings stay.

## Building

`python3 scripts/build-android.py` writes `dist/HomeDeck-<version>.apk` and `dist/HomeDeck-LiveTV-<version>.apk`
(the phone and tablet app, below; `--only tv` or `--only mobile` builds one). It needs the Android SDK
(platform 34, build-tools 34) and Gradle 8.9 in `.local/android/sdk` and `.local/android/gradle-8.9`, or
`ANDROID_HOME` and `GRADLE`, and Java 17 or later. It packs the same files as the widget (private fonts
from `.local/` included, so the APK is not for publishing), puts `android/web/device.js` in place of
`app/device.js` and loads `android/web/android.js` before `fork.js`. The signing key is made once in
`.local/android/` and reused; keep it, or a later APK will not install over the first.

| File | Role |
| --- | --- |
| `android/app/src/main/java/app/homedeck/tv/MainActivity.java` | The screen: WebView over the player's surface, the remote's keys as Samsung key codes, Home as `appcontrol`, icons for All apps |
| `…/Bridge.java` | `window.HomeDeckAndroid`: installed apps, opening one, Android settings, Google TV Home, HDMI inputs, the player, storage, the recording alarm |
| `…/Store.java` | Storage for timeshift and recordings: the USB drive or the box, files, downloads, serving a recording to the page |
| `…/Wake.java` | The alarm for the next planned recording |
| `…/RecordService.java` | The foreground service that keeps HomeDeck going during a recording |
| `…/NativePlayer.java` | ExoPlayer with Samsung AVPlay's events and track lists |
| `…/HomeService.java` | The accessibility service for the Home button |
| `android/web/android.js` | Keys into the page, `webapis.avplay` over the bridge, `FrameUsbIo` and `HomeDeckWake` for the recorder |
| `android/web/device.js` | `FrameDevice` for Android: apps, shortcuts, System rows |

## HomeDeck Live TV: the phone and tablet app

A second app from the same code (`android/app/build.gradle`, flavor `mobile`; package `app.homedeck.livetv`,
named *HomeDeck Live TV*), installed beside HomeDeck. It has only Live TV and its settings, and is worked by
touch. Its APK is the TV app's files with `android/web/mobile.js` loaded after `android.js`
(`src/mobile/assets/www/index.html` and `mobile.js` take the place of the main ones); the Java code is the
same. Its manifest (`src/mobile/AndroidManifest.xml`) makes it a plain phone app: a launcher icon, no home
screen, no Home button service, every way round. The TV app's own entries are in
`src/tv/AndroidManifest.xml`.

**Same code, an app of its own.** Since 0.80.47 the phone app is built from `main` with the TV app (until
then it lived on the `livetv-mobile` branch). What is the phone's alone stays out of the TV app:
`android/web/mobile.js` and the phone's `index.html` go into the phone's APK only; in the shared
`main.js` the phone's ways are behind `LIVE_ONLY`, which only `mobile.js` turns on; the phone's Android
parts (picture in picture, `AudioService`) are switched on only by its manifest and `mobile.js`. Both
`npm run check:browser` (the TV) and `npm run check:mobile` (the phone) are run for a change to either.
Its build number (`android/mobile-build`, from 1 again with each new shared version) goes after the
shared version: *0.80.47-m11*, version code 804711, so each build installs over the last.

- **Its own icon**, in the style of HomeDeck's (a cream outline over an amber line and a warm glow): a
  television with rabbit ears, a play mark in the amber on its screen, the amber line its stand. An adaptive icon (Android 8 and later: the launcher's own shape, no white frame; a
  one-colour layer for themed icons on Android 13), and the square one for other launchers; made by
  `python3 scripts/make-livetv-icon.py` from `app/icon.png` into `android/app/src/mobile/res/`.
- **Live TV only** (`window.HomeDeckMode = 'livetv'`, read by `main.js` as `LIVE_ONLY`): it starts in Live TV
  on the last channel, or on Live TV's settings while there is no playlist. There is no Home: Back where
  Home would come puts the app in the background (Home is never drawn: `build-android.py` hides it from
  the page's `<head>`, before any script runs, so it does not show for a moment at the start), and Live TV opens again when it comes back (from Back or
  from the phone's home screen alike).
- **Picture in picture.** Leaving the app while Live TV plays (Home, a swipe home, another app) shrinks it
  to a window in a corner of the screen (Android 8 and later): it plays on there, with only the picture
  showing (the page's overlays are hidden, `html.is-pip`); a tap on the window brings the app back,
  closing the window stops it. On Android 12 and later the window opens by itself
  (`setAutoEnterEnabled`, which also works with gestures and on a folded phone's outer screen); before
  that `onUserLeaveHint` opens it. The window has two buttons: the headphones (sound only) and play /
  pause (the remote's Play/Pause, so timeshift works as in the app). The page says when the window may
  open and what plays (`HomeDeckAndroid.pipAllow`, `pipState`: Live TV playing on its own). While it may,
  `onPause` does not stop Live TV (the window can come after it, and the app can be beside another one);
  `onStop`, once the app is no longer on the screen, does. Back from Live TV still puts the app away and
  stops it.
- **Sound only.** The window's headphones close it and put the app in the background with Live TV's sound
  playing on, the screen may go off: `AudioService`, a foreground service of the media kind, shows it in
  the phone's media controls (the notification shade, the quick settings' player) with the channel and
  its programme and a play / pause button (the player's own); a tap on it brings the app back, on the
  same channel, without starting it afresh (`HomeDeckSound` in `main.js`); swiping it away stops the
  sound. The player keeps the CPU and the Wi-Fi awake while it plays (`NativePlayer.keepAwake`). Live TV
  played from the timeshift recording plays in the page, which Android may hold back in the background:
  sound only is surest live.
- **Opened again** while it runs (its icon, the media controls), the app stays as it is: the TV app's
  Home button handling (`relaunched`) does nothing in it.
- **It turns every way** the device does (`fullSensor`), upright too. The settings
  are Live TV's page alone (no pivot), called *Settings* there (`detailName`), whose Back returns to Live TV. Left out: *Add from the phone* (a QR
  code the phone would have to scan itself), turning the TV off (with Alexa or the TV's service) and the
  sleep timer. *Film ratings in the guide* takes the OMDb key typed or pasted on the device instead of a
  QR code (`FrameRatings.setKey`; the key is tried with OMDb first).
- **No keyboard on the screen.** Every field (an address, a name, the OMDb key, Search) is a real text field
  laid over the one drawn, in its look, focused at once so the phone's own keyboard comes up (`main.js`
  `mbInput`): an address with the keyboard for addresses, names with capitals. Under a field, *Cancel* and
  its action (*Add*, *Save*); the keyboard's Enter does the action too, Back cancels. Search finds as one
  types and lists all it finds under the field, scrolled by the finger (`HomeDeckLive.findScroll`).
- **The controls over the picture** (`mobile.js`): a tap on the picture shows them, another tap (or five
  quiet seconds) hides them. The channel bar (the channel, its programme and the timeline) comes and goes
  with them (`HomeDeckLive.banner`), at the bottom, clear of the buttons:
  - in the middle, back 10 seconds, pause / play and forward 10 seconds (the remote's Left, Play/Pause and
    Right), and *Live* under them while it plays behind live (the remote's Up);
  - at the top left, the volume: the speaker mutes and brings the sound back, and a drag along the
    track sets the device's media volume (`HomeDeckAndroid.volume()` and `setVolume()`, Android's
    `AudioManager`);
  - at the right edge, with their names: *Channels* (the channel list), *TV guide* (the programme table)
    and *Settings* (a cog).
  - at the top in the middle (held upright: under the volume), *Record* (the remote's red key: what plays
    is recorded, and the button says *Stop recording* while it is; only with storage to record to), the
    picture's shape (its name on it; a tap goes round: as it comes, fill the screen, zoomed in) and *Sound
    track* (only when the stream has more than one; it opens the list of them).
  - Pause and moving back play from the recording, so they need timeshift: on the first start it is set to
    30 minutes (Live TV's settings change it). Where the device cannot record, Pause says why, as on the TV.
- **Touch**, with the remote's keys underneath, so every screen behaves as on the TV:
  - a tap on a row, a tab, a key or a button is the app's own; a tap right of the open channel list closes it;
  - the channel list scrolls with the finger itself, pixel by pixel, and glides on after a flick, slowing
    down; no row is picked out but the channel being watched (a tap on one plays it), and a swipe sideways over it shows the next or the
    previous group (`HomeDeckLive.listScroll`, `HomeDeckLive.group`; `lt.ly` in `main.js`). On a taller
    screen it shows more rows than the TV's eleven, its scroll bar as long as the list;
  - in other lists dragging up or down moves a row's height a step, and a quick flick runs on and slows
    down; on the picture it changes the channel once;
  - dragging right on the picture opens the channel list; elsewhere, dragging left or right moves between
    tabs, choices and the programme table's hours;
  - the list and the table draw the rows in view and ten more each way on a layer of their own that slides
    (a transform, no new layout), drawn afresh only near its ends; the finger's moves are added up and
    applied once a frame (`requestAnimationFrame`), so a 120 Hz screen gets no half-drawn steps;
  - Settings pick out no row (an open choice list still shows; the focused row is drawn marked `is-at`, never
    `is-focus` for a moment, which made the head card flash white), and a
    drag there only scrolls the page, or does nothing when it all fits: it never moves a focus;
  - a touch's moves and its end are taken on the row it began on as well, since a list draws its rows afresh
    as it scrolls and a touch whose row has left the page no longer reaches the document;
  - a drag belongs to what it began on, the picture or a list, to its end;
  - a long press on a channel opens its options; *Select several…* there picks more channels by tapping
    (a ring on each row), and a bar under the list hides (or shows) them, makes them favourites (or not)
    or puts them in a group of one's own, a new one too (`ltRenderMulti`); Done or Back leaves it;
  - the remote's hints are left out.
- **The programme guide.** A playlist that names no guide file (as iptv-org's lists) gets the public guide
  of its country from epgshare01 (`epg_ripper_HU1.xml.gz` for Hungarian channels; the country comes from
  tvg-country, the ending of tvg-id such as `M1.hu@SD`, or the playlist's file name such as `hu.m3u`), so
  the programme table and the channel's *Programme guide…* option work. Live TV's settings have a
  *Programme guide* section: the public guide (on by default in the phone app, off in the TV app; the row
  says which file is in use and how it did), *Add a guide address* (an XMLTV file, typed or pasted; up to
  five, read beside the playlist's own), and the added ones (OK twice removes one). `assets/iptv.js`:
  `guides`, `addGuide`, `removeGuide`, `guideAuto`, `setGuideAuto`.
- **Everything takes the screen's shape.** The stage is shaped like the screen (`main.js` `fit()`): wider
  than 16:9 on a phone held sideways (`stage.is-wide`; 1080 high, 2400 wide on a 20:9 phone), taller on a
  tablet or an unfolded phone (`stage.is-tall`; 1920 wide, about 1730 high on a nearly square inner screen),
  860 wide held upright (`stage.is-portrait`, `PORTRAIT_W`; about 1900 high on a 20:9 phone, everything a
  quarter larger than on a 1080-wide stage, so it reads on a folded phone), but 1920 wide and taller when
  the screen held upright is nearly square (an unfolded phone). On the narrow stage what is laid out for
  1920 is fitted in (`mobile.js`; `ltL`, `ltgCh` in `main.js`): margins of 32 instead of 96, the programme
  table's channel column 250 wide with a smaller logo and no number, the channel bar puts the programme on a line of its own, a
  channel's options open over the list's right side, Search puts its results under the keyboard, the
  keyboards and dialogs are narrowed, the controls' named buttons sit in a row under the middle ones, and
  Recordings put the free space beside their title (not over the tabs), let the tabs take a second row
  if they must, and leave out the details card beside the list.
  Settings, its lists, the keyboard, the channel list, the channel bar and the programme table fill it;
  a fold, an unfold or a turn (a resize) redraws them, and lays the picture out again. The picture keeps its
  own shape: Android's player is under the page and fits the whole screen (`NativePlayer.java`).
- **Size** (Settings → Live TV → *Display*), like a computer's display scaling: 75, 90, 100, 110, 125 or
  140%, OK (a tap) the next. The stage is that much smaller (`main.js` `mbScale`, `fit()`), so everything on
  it is that much larger, held either way; kept on the device (`homedeck.mobile.scale`, not in backups), so
  a phone and a tablet can each have their own. The controls over the picture follow it a little (90 to
  115%: they are large for a finger already), and their named buttons keep clear of the channel bar and
  the clock (`place()` in `mobile.js`, afresh at every turn, fold and unfold: held upright a row in the middle
  under the middle buttons; sideways a column at the right where it fits, else a row above the bar).
- **The channel list's groups**: the row of them scrolls sideways under the finger, as the phone does it
  (no faded edges, no arrows; a drag moves no group), a tap chooses one and brings it into sight, and where
  the row was is kept when it is drawn again (`ltTabs`, `lt.tabScroll`). *Recordings* beside Search is a
  round button like it, with its count as a small badge.
- **A channel's options and the lists from them** (groups, logo, programme guide, sound track, a programme's
  or a recording's options): no row picked out (a tap does it), all the rows, and where they do not fit
  the phone scrolls the list itself, with its own swing (`overflow-y: auto` and `touch-action: pan-y` in
  `mobile.js`; a drag there moves no focus).
- **Recordings by touch**: all of them on a layer the finger slides, no row picked out (a tap opens one's
  options), the tabs tapped (also on the TV, with a pointer), no details card and no count of where the
  focus is (`ltRecsSlide`, `HomeDeckLive.recsScroll`). Held upright the page is one column: the title, the
  free space, the tabs, the list and the note at the bottom.
- **The programme table by touch**: only the programme being watched is picked out, and the box above the
  table tells of it (the table opens on the channel being watched); it shows as many channels as the screen
  holds and as many hours as its width does (the same width an
  hour as on the TV: two and a half hours on the TV's shape, one held upright). It scrolls up and down with
  the finger and glides on; dragging sideways moves it half an hour a step. A tap on a programme does what
  OK does (watch, or a reminder or recording for one to come); a long press shows it whole, as OK held
  (`HomeDeckLive.gridScroll`, `gridTime`, `gridAbout`; `lt.grid.ly`).
- **Settings scroll with the finger**: a drag moves the page itself, pixel by pixel, and a flick glides on
  and slows down; the focus stays where it was, a tap chooses. A key (Back) brings back the usual scrolling
  with the focus (`HomeDeckLive.scroll`).
- The text is the TV's size on that stage, scaled to the screen: on a phone it is small; a tablet suits it
  better.
- `node scripts/check-mobile.mjs` (`npm run check:mobile`) checks it in Chromium on a phone-sized landscape
  screen with real touch events, over a mock of the bridge, then on a nearly square one (an unfolded phone)
and held upright. Not checked on a phone or a tablet.
