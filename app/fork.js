/* Alex fork configuration — loaded before device.js and main.js in the browser and on the TV.
   This is the one place to change the Home shortcuts, the installed identity filter and the
   weather location. ES5 only: the TV runtime does not support modern syntax. */
window.FrameFork = {
  displayName: 'HomeDeck',
  previewHint: 'Alex HomeDeck fork',
  /* The ID in config.xml; HomeDeck hides itself from All apps under it and under the ID it actually runs with. */
  selfAppId: 'AlexFrmH01.FrameHome',

  /* Default Home row, in order. `hdmi-N` opens TV input N (Settings → Connection →
     External device manager). `altAppIds` are other installs of the same service; they are
     recognised in All apps but the shortcut launches `appId`.
     Nuvio native .tpk: NuvioTV002.Nuvio — WebAssembly .wgt: NuvioTV002.NuvioNative. */
  apps: [
    { id: 'hdmi-1', name: 'Xbox', brand: 'xbox', appId: 'hdmi-1' },
    { id: 'hdmi-2', name: 'Nintendo Switch', brand: 'nintendoswitch', appId: 'hdmi-2' },
    { id: 'nuvio', name: 'Nuvio Legacy', brand: 'nuvio', appId: 'NuvioTV002.Nuvio', altAppIds: ['NuvioTV002.NuvioNative'] },
    { id: 'youtube', name: 'YouTube', brand: 'youtube', appId: '9Ur5IzDKqV.TizenYouTube' },
    { id: 'spotify', name: 'Spotify', brand: 'spotify', appId: 'rJeHak5zRg.Spotify' },
    { id: 'hbomax', name: 'HBO Max', brand: 'hbomax', appId: '5b8c3eb16b.BeamCTVDev', altAppIds: ['tjusFNQffm.HBOMAX'] },
    { id: 'smartthings', name: 'SmartThings', brand: 'smartthings', appId: 'com.samsung.tv.SmartThingsApp' },
    { id: 'browser', name: 'Internet', brand: 'browser', appId: 'org.tizen.browser' }
  ],

  /* The phone pages, the Spotify app and the Kifli client below are this fork owner's: its pages open only
     for the owner's TV (docs/lock.js). A copy needs its own GitHub Pages address, Spotify app and Kifli
     client; README → Your own copy shows how to get them. */
  /* Phone pages and the TV pass messages through this relay; the channel names are made on the TV. A build with
     .local/relay.json uses a private relay (docs/relay.md) through app/relay.js. ntfy.sh, the default, has
     refused messages published from web pages since 16 December 2026, so without one the phone pages and
     the backup cannot send. */
  relay: window.FrameRelay || 'https://ntfy.sh',
  /* The QR code opens this page (docs/send/ on GitHub Pages) with the channel in the URL fragment.
     Leave it empty to open the ntfy.sh web page instead. */
  sendPage: 'https://bathoryalex.github.io/CleanFrame/send/',
  /* The Alexa QR code opens this sign-in page (docs/alexa/). Leave it empty to hide the Alexa card. */
  alexaPage: 'https://bathoryalex.github.io/CleanFrame/alexa/',
  /* The calendar QR code opens this page (docs/calendar/), which encrypts your secret iCal address. */
  calendarPage: 'https://bathoryalex.github.io/CleanFrame/calendar/',
  /* Backup and restore QR codes open this page (docs/backup/): it saves the encrypted backup file to
     your phone and sends a chosen file back. The TV does the encryption; the page only moves the file. */
  backupPage: 'https://bathoryalex.github.io/CleanFrame/backup/',
  /* Spotify app from developer.spotify.com (Authorization Code with PKCE; the client id is public,
     there is no secret). `page` must be listed as a Redirect URI in that app. Empty clientId hides Spotify. */
  spotify: { clientId: '46baaffd46624e648beec0c38bc3d070', page: 'https://bathoryalex.github.io/CleanFrame/spotify/' },
  /* Kifli delivery status through Kifli's official MCP server. `clientId` is a public client (no secret)
     registered once at identity.kifli.hu, which only allows local redirect addresses for this: Kifli
     returns to `redirect`, which does not load on a phone, and the page (docs/kifli/) takes its address
     by paste. Empty `page` hides Kifli. */
  /* BKK departures: the phone page (docs/bkk/) takes your FUTÁR API key and the routes. Empty hides it. */
  bkkPage: 'https://bathoryalex.github.io/CleanFrame/bkk/',
  /* Film ratings in the Live TV guide: the phone page (docs/ratings/) takes your OMDb API key. Empty hides it. */
  ratingsPage: 'https://bathoryalex.github.io/CleanFrame/ratings/',
  /* Live TV: the phone page (docs/livetv/) takes the M3U playlist address. Empty hides Live TV. */
  livetvPage: 'https://bathoryalex.github.io/CleanFrame/livetv/',
  kifli: { page: 'https://bathoryalex.github.io/CleanFrame/kifli/', clientId: 'RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8', redirect: 'http://localhost:53682/callback' },

  /* Shown beside the clock. Coordinates only; Open-Meteo needs no key. */
  weather: { name: 'Budapest', latitude: 47.4979, longitude: 19.0402 }
};
