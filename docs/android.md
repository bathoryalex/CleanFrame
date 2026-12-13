# HomeDeck on Android TV and Google TV

The same web app as the Samsung widget, in an Android app: a WebView shows `app/` and a native player
(Media3 ExoPlayer) under it plays Live TV. It is built for a Google TV box used as the TV's home screen.
Tested in the browser only (`npm run check:android`, with a mock of the Android side) and by building
the APK; no Android device has been checked yet.

## What works, and what does not

| Area | On Android |
| --- | --- |
| Home, widgets, Settings, backup | The same app. A backup made on the Samsung TV restores here: the Home row keeps its Samsung app ids and each shortcut is matched to its Android app. |
| Apps | All apps lists what Android TV can open. The Home shortcuts open their Android apps: YouTube, Spotify and HBO Max by package, any other by the same name (Nuvio, for one). A shortcut without its app says it is not installed. |
| HDMI shortcuts | Not on a box: they say the box has no TV inputs. Remove them from Home. |
| Live TV | ExoPlayer under the page: HLS and plain streams, sound tracks, radios, picture size and bit rate, buffering. *Load ahead* asks ExoPlayer to play a live stream that many seconds (plus four) behind its live edge. |
| Timeshift and recordings | Not yet: no recording while a channel plays (so no going back and forth, and a slow channel cannot play from a recording), no scheduled or series recordings, no Recordings page, no USB timeshift test. Settings → Live TV leaves these rows out, and Pause holds only what the player has buffered. |
| Remote | Arrows, OK, Back, Channel up/down, Guide, Info, play/pause and the media keys, the colour keys where the remote has them. Volume, Mute, Home and power stay with Android, so on Now playing the Volume keys do not set Spotify's volume (the on-screen − and + do). |
| Home button | Google TV keeps its own home screen on the Home button. The *HomeDeck Home button* accessibility service brings HomeDeck back instead (below). |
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
your device"), as it did on a phone. HomeDeck asks for nothing else of note: internet and network state,
and the apps a launcher can open. Installing it then takes turning off *Scan apps with Play Protect* in
the Play Store's settings for the install, or `adb install`. A phone is no place to try it: the app is
made for a remote, and a phone may offer it as its home screen.

An update installs over the last version when it is signed with the same key, so settings stay.

## Building

`python3 scripts/build-android.py` writes `dist/HomeDeck-<version>.apk`. It needs the Android SDK
(platform 34, build-tools 34) and Gradle 8.9 in `.local/android/sdk` and `.local/android/gradle-8.9`, or
`ANDROID_HOME` and `GRADLE`, and Java 17 or later. It packs the same files as the widget (private fonts
from `.local/` included, so the APK is not for publishing), puts `android/web/device.js` in place of
`app/device.js` and loads `android/web/android.js` before `fork.js`. The signing key is made once in
`.local/android/` and reused; keep it, or a later APK will not install over the first.

| File | Role |
| --- | --- |
| `android/app/src/main/java/app/homedeck/tv/MainActivity.java` | The screen: WebView over the player's surface, the remote's keys as Samsung key codes, Home as `appcontrol`, icons for All apps |
| `…/Bridge.java` | `window.HomeDeckAndroid`: installed apps, opening one, Android settings, Google TV Home, the player |
| `…/NativePlayer.java` | ExoPlayer with Samsung AVPlay's events and track lists |
| `…/HomeService.java` | The accessibility service for the Home button |
| `android/web/android.js` | Keys into the page, `webapis.avplay` over the bridge |
| `android/web/device.js` | `FrameDevice` for Android: apps, shortcuts, System rows |
