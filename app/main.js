/* CleanHomeDeck. Static materials, local preferences and public Tizen app controls. */
(function () {
  'use strict';

  /* ---------- Bundled data ---------- */
  var ASSETS = 'assets/', ICONS = ASSETS + 'icons/', WP = ASSETS + 'wallpapers/';
  var APP_VERSION = '0.80.52';
  var CAP = 9, SCRIM_Y = 560, DOCK_BOTTOM = 1032; // the Dock sits 48 px above the bottom edge; names and actions go above it
  var DOCK_MODES = { both: { tw: 288, th: 200, pitch: 296 }, text: { tw: 288, th: 104, pitch: 296 }, icons: { tw: 200, th: 156, pitch: 206 } }; // icons-only tiles leave room under the icon for the focused app's name
  var GRID_ROW = 240, GRID_COL = 344, COLS = 5;
  var ED_ROW = 80, ED_SEP = 56, ED_VIEW = 752, STRIP_PITCH = 188;
  var WALL_VISIBLE = 6, WALL_ROW = 92, WALL_DELAY = 200;
  var KEYS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'ok', 27: 'back', 8: 'back', 10009: 'back', 461: 'back', 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', 427: 'chup', 428: 'chdown', 458: 'guide', 457: 'info',
    10252: 'playpause', 179: 'playpause', 415: 'play', 19: 'pause', 417: 'ffwd', 412: 'rew', 10233: 'tracknext', 176: 'tracknext', 10232: 'trackprev', 177: 'trackprev', 447: 'volup', 448: 'voldown', 449: 'volmute' };
  var FULL = 'Home holds nine apps. Remove one first.', LAST = 'Home needs one app';

  /* Default Home row: configured in fork.js. */
  var PRIMARY_APPS = ((window.FrameFork && window.FrameFork.apps) || []).map(function (a) {
    return { id: a.id, name: a.name, mark: true, brand: a.brand || a.id, appId: a.appId };
  });
  var MARK_BRANDS = ['hbomax', 'spotify', 'tubi', 'xbox', 'nintendoswitch', 'youtube', 'smartthings', 'browser', 'nuvio'];
  var PRIMARY = PRIMARY_APPS.map(function (a) { return a.id; }), APPS = PRIMARY_APPS.slice(), ALPHA = [];
  var WALLS = window.CleanFrameWallpapers || [{ id: 'misty', name: 'Misty coast', tone: 'light', ut: { tr: 'mist', br: 'mist' }, frostVeil: .20 }];
  var ADAPTIVE_INK = window.CleanFrameAdaptiveInk || {};
  /* Interface text: English keys, translated through assets/i18n.js. {0}, {1} … are arguments. */
  var I18N = window.CleanFrameI18n || {};
  function T(text) {
    var dict = S && S.c && I18N[S.c.lang], out = dict && dict.hasOwnProperty(text) ? dict[text] : text, args = arguments;
    if (window.FrameRelay && out.indexOf('ntfy.sh') >= 0) out = ownRelayWords(out);
    return args.length > 1 ? out.replace(/\{(\d)\}/g, function (m, n) { return args[+n + 1]; }) : out;
  }
  /* A TV built with a private relay (app/relay.js, docs/relay.md) does not use ntfy.sh: its texts name the relay instead. */
  function ownRelayWords(s) {
    return s.replace(/az ntfy\.sh-n\b/g, 'a saját továbbítódon').replace(/az ntfy\.sh-ig\b/g, 'a saját továbbítódig').replace(/az ntfy\.sh-hoz\b/g, 'a saját továbbítódhoz')
      .replace(/Az ntfy\.sh\b/g, 'A saját továbbítód').replace(/^ntfy\.sh\b/, 'Your relay').replace(/ntfy\.sh\b/g, 'your relay');
  }
  window.FrameText = T;
  /* Saved preferences outside the appearance bundle: they apply at once and load nothing. */
  var PREF_VALUES = { lang: ['en', 'hu'], clock: ['24', '12'], date: ['off', 'on'], clockPos: ['corner', 'center', 'large'], weather: ['off', 'now', 'day'], spotifyShow: ['on', 'off'], kifliShow: ['on', 'off'], bkkShow: ['on', 'off'], keyHints: ['auto', 'pressed', 'always', 'off'], switchStyle: ['both', 'icons', 'text'], clockStyle: ['classic', 'thin', 'led', 'flip'], seconds: ['off', 'on'], layoutView: ['dock', 'tiles', 'modern'], holidays: ['off', 'on'], namedays: ['off', 'on'], calShow: ['on', 'off'], topStyle: ['bar'], settingsLook: ['metro'], homeLayout: ['default', 'custom'], bkkView: ['full', 'compact'] };
  var PREF_NAMES = { default: 'Default', custom: 'Custom', full: 'Full', compact: 'Compact', en: 'English', hu: 'Magyar', '24': '24-hour', '12': '12-hour', corner: 'Corner', center: 'Centre', large: 'Large', off: 'Off', on: 'On', now: 'Basic', day: 'Full', both: 'Both', icons: 'Icons', text: 'Text', classic: 'Classic', thin: 'Thin', led: 'LED', flip: 'Flip', list: 'List', dock: 'Dock', tiles: 'Tiles', modern: 'Modern dock', cards: 'Separate widgets', bar: 'Dock', original: 'Original', metro: 'Metro' };
  WALLS.forEach(function (w) { w.ut = w.ut || { tr: 'light', br: 'light' }; w.frostVeil = w.frostVeil || .12; });
  var MODES = [
    { id: 'fixed', name: 'Fixed', min: 0 }, { id: 'open', name: 'Each time Home opens', min: 0 },
    { id: '5', name: 'Every 5 minutes', min: 5 }, { id: '15', name: 'Every 15 minutes', min: 15 },
    { id: '60', name: 'Every hour', min: 60 }
  ];
  var KEY = 'cleanframe.home.v1', storageOk = true, catalog = { loading: false, loaded: false, error: null, request: 0, revision: 0 };
  /* Your picture: one wallpaper slot that a phone fills through an ntfy.sh topic (assets/custom-wallpaper.js). */
  var CUSTOM = 'custom', STILL_TAG = 'frame-home-still', PART_TAG = 'frame-home-part', SEND_PAGE = window.FrameFork && window.FrameFork.sendPage || '', FCW = window.FrameCustomWallpaper, RELAY = (window.FrameFork && window.FrameFork.relay) || 'https://ntfy.sh';
  var ALEXA_PAGE = window.FrameFork && window.FrameFork.alexaPage || '', FA = ALEXA_PAGE && window.FrameAlexa ? window.FrameAlexa : null;
  var CAL_PAGE = window.FrameFork && window.FrameFork.calendarPage || '';
  var BACKUP_PAGE = window.FrameFork && window.FrameFork.backupPage || '', FB = window.FrameBackup || null;
  var SPOTIFY_PAGE = window.FrameFork && window.FrameFork.spotify && window.FrameFork.spotify.page || '', FS = window.FrameSpotify && window.FrameSpotify.configured ? window.FrameSpotify : null;
  var KIFLI_PAGE = window.FrameFork && window.FrameFork.kifli && window.FrameFork.kifli.page || '', FK = window.FrameKifli && window.FrameKifli.configured ? window.FrameKifli : null;
  var BKK_PAGE = window.FrameFork && window.FrameFork.bkkPage || '', FT = window.FrameBKK && BKK_PAGE ? window.FrameBKK : null;
  /* Live TV (assets/iptv.js): a HomeDeck tile among the apps, not an app on the TV. */
  var LIVETV_PAGE = window.FrameFork && window.FrameFork.livetvPage || '', FI = window.FrameIPTV && LIVETV_PAGE ? window.FrameIPTV : null;
  /* Film ratings in the guide (assets/ratings.js), with the user's own OMDb key. */
  var RATINGS_PAGE = window.FrameFork && window.FrameFork.ratingsPage || '', FR = FI && window.FrameRatings && RATINGS_PAGE ? window.FrameRatings : null;
  /* Timeshift to a USB drive; on Android to a USB drive or the box's own storage (android/web/android.js). */
  var SHIFT = FI && window.FrameShift ? window.FrameShift : null;
  /* The same words for the TV and, where they differ, for the Android box. */
  var BOX = !!window.HomeDeckAndroid;
  function TB(tv, box) { return BOX ? box : tv; }
  /* Recordings (assets/recordings.js): planned from the programme table, made to the USB drive. */
  var REC = SHIFT && window.FrameRecord ? window.FrameRecord : null;
  function recOn() { return !!(REC && REC.supported()); }
  var LIVE_APP = FI ? { id: 'livetv', name: 'Live TV', brand: 'livetv', appId: 'homedeck.livetv', mark: true, internal: true } : null;
  if (LIVE_APP) APPS.push(LIVE_APP);
  var custom = { urls: null, stamp: 0, phase: 'idle', name: '', busy: false, queued: null, seen: {}, sets: {}, lost: false, percent: 0, stillMsg: null, link: 'idle', detail: '', relay: null };
  function addCustomWall(tone) {
    var w = wall(CUSTOM);
    if (!w) { w = { id: CUSTOM, name: 'Your picture', ut: { tr: 'light', br: 'light' }, frostVeil: .2 }; WALLS.push(w); }
    w.tone = tone === 'light' ? 'light' : 'dark';
  }
  // The slot joins the gallery before preferences are read, so a saved choice of it survives.
  (function () { try { var saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (FCW && saved && saved.customAt) addCustomWall(saved.customTone); } catch (e) { /* none saved */ } }());
  /* HomeDeck Live TV (android/web/mobile.js sets it): the phone and tablet app has only Live TV and its
     settings. It starts in Live TV (or on its settings while there is no playlist), its settings have
     the Live TV page alone, and leaving Live TV puts the app in the background. */
  var LIVE_ONLY = window.HomeDeckMode === 'livetv', liveOnlyArmed = false;
  var QA = window.ShoreQA = { minuteMs: window.ShoreQA && window.ShoreQA.minuteMs || 60000, instantSheets: !!(window.ShoreQA && window.ShoreQA.instantSheets) };
  var FONTS = {
    manrope: { name: 'Manrope', family: 'Manrope', display: 600, ui: 500, clock: 500 },
    montreal: { name: 'Neue Montreal', family: 'Study Montreal', display: 300, ui: 400, clock: 300 },
    mori: { name: 'Mori', family: 'Study Mori', display: 200, ui: 400, clock: 200 },
    pangram: { name: 'Pangram Sans', family: 'Study Pangram', display: 300, ui: 400, clock: 300 },
    geist: { name: 'Geist', family: 'Study Geist', display: 300, ui: 400, clock: 300 },
    newsreader: { name: 'Newsreader', family: 'Study Newsreader', display: 400, ui: 400, clock: 400 }
  };
  var PRIVATE_FONTS = window.CleanFramePrivateFontIDs || [], fontMetrics = {}, unavailableFonts = {}, widthCache = {}, fontsReady = false;
  var LOOK_KEYS = ['bg', 'layout', 'apps', 'iconStyle', 'font', 'controls', 'focus', 'material'];
  var LOOK_VALUES = { bg: ['dark', 'photo'], layout: ['dock'], apps: ['icons', 'both', 'text'], iconStyle: ['color', 'minimal'], font: Object.keys(FONTS).filter(function (id) { return id === 'manrope' || PRIVATE_FONTS.indexOf(id) >= 0; }), controls: ['icons', 'both', 'text'], focus: ['type', 'glass'], material: ['soft', 'frost', 'tint'] };
  var LOOK_NAMES = { bg: 'Background', layout: 'Layout', apps: 'Apps', font: 'Font', controls: 'Home controls', focus: 'Focus', material: 'Material' };
  var VALUE_NAMES = { dark: 'Dark', photo: 'Photo', list: 'List', dock: 'Dock', type: 'Type', glass: 'Glass', soft: 'Soft', frost: 'Frost', tint: 'Clear tint', icons: 'Icons', both: 'Icons and text', text: 'Text', color: 'Color', minimal: 'Minimal' };
  var UTIL = { art: ['Art Mode', 'art'], wifi: ['Wi‑Fi QR', 'wifiqr'], apps: ['All apps', 'apps'], arrange: ['Arrange', 'arrange'], settings: ['Settings', 'settings'] };
  var KEYBOARD_COLS = 26; // the on-screen keyboard is a fixed grid, so Up and Down move by a row
  var WIFI_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_. !@#$%&*+';
  /* The system's own home screen: Samsung's on the TV; device.js may name another (Google TV on Android). */
  var SYS_HOME = window.FrameDevice && FrameDevice.homeName || 'Samsung Home';
  var MSG = {
    leave: { title: 'Leave Home?', line: 'Open ' + SYS_HOME + '?', note: '', actions: [['stay', 'Stay'], ['samsung', SYS_HOME]] },
    wifiSetup: { title: 'Wi‑Fi QR not set up', line: 'Add your network name in Settings → Wifi QR code settings.', note: '', actions: [['settings', 'Open Settings'], ['stay', 'Close']] },
    groupDelete: { title: 'Delete this group?', line: 'The lights stay in Alexa; only the group is removed.', note: '', actions: [['stay', 'Cancel'], ['groupdel', 'Delete']] },
    calendarOut: { title: 'Disconnect the calendar?', line: 'HomeDeck forgets your calendar address.', note: 'To stop the address working anywhere, reset it in Google Calendar or Outlook.', actions: [['stay', 'Cancel'], ['calendarout', 'Disconnect']] },
    spotifyOut: { title: 'Sign out of Spotify?', line: 'HomeDeck forgets your Spotify sign-in.', note: 'You can also remove its access in your Spotify account settings.', actions: [['stay', 'Cancel'], ['spotifyout', 'Sign out']] },
    livetvOut: { title: 'Forget the playlist?', line: 'HomeDeck forgets the playlist address and Live TV leaves Home.', note: 'The playlist itself stays with your provider.', actions: [['stay', 'Cancel'], ['livetvout', 'Forget']] },
    bkkOut: { title: 'Forget the BKK departures?', line: 'HomeDeck forgets your FUTÁR API key and the chosen routes.', note: 'The key itself stays valid at opendata.bkk.hu.', actions: [['stay', 'Cancel'], ['bkkout', 'Forget']] },
    kifliOut: { title: 'Sign out of Kifli?', line: 'HomeDeck forgets your Kifli sign-in.', note: 'Your Kifli account and orders are not affected.', actions: [['stay', 'Cancel'], ['kifliout', 'Sign out']] },
    alexaOut: { title: 'Sign out of Alexa?', line: 'HomeDeck forgets your Alexa sign-in.', note: 'You can also remove it from the devices in your Amazon account (named HomeDeck, or Frame Home if you signed in before the rename).', actions: [['stay', 'Cancel'], ['alexaout', 'Sign out']] }
  };
  var SVG = {
    art: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.8" r="1.5"/><path d="m4.5 17.5 4.5-4.5 3 3 2.5-2.5 5 5"/>',
    apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    wifiqr: '<path d="M2.2 9.4a10.6 10.6 0 0 1 13.6 0"/><path d="M5 12.5a6.4 6.4 0 0 1 8 0"/><circle cx="9" cy="15.6" r="1" fill="currentColor" stroke="none"/><rect x="14.4" y="14.4" width="7.4" height="7.4" rx="1.5"/><path d="M17 17h.01M19.2 17h.01M17 19.2h.01M19.2 19.2h.01" stroke-width="1.9" stroke-linecap="round"/>',
    wifi: '<path d="M2.5 8.2a14 14 0 0 1 19 0"/><path d="M5.8 11.6a9.2 9.2 0 0 1 12.4 0"/><path d="M9.1 15a4.5 4.5 0 0 1 5.8 0"/><circle cx="12" cy="18.4" r="1.2"/>',
    arrange: '<path d="M4 8.5h14M15 5.5l3 3-3 3M20 15.5H6M9 12.5l-3 3 3 3"/>',
    settings: '<path d="m9 3-.6 2.4-2 1.2L4 6l-2 3.5L3.8 11v2L2 14.5 4 18l2.4-.6 2 1.2L9 21h6l.6-2.4 2-1.2 2.4.6 2-3.5-1.8-1.5v-2L22 9.5 20 6l-2.4.6-2-1.2L15 3Z"/><circle cx="12" cy="12" r="3.2"/>',
    home: '<path d="M4 11 12 4.5l8 6.5v8a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1Z"/>',
    fan: '<circle cx="12" cy="12" r="1.7"/><path d="M12 10.3c-.3-3.4.9-6.3 3.1-6.3 2.6 0 2.7 3.6-1.6 7"/><path d="M12 10.3c-.3-3.4.9-6.3 3.1-6.3 2.6 0 2.7 3.6-1.6 7" transform="rotate(120 12 12)"/><path d="M12 10.3c-.3-3.4.9-6.3 3.1-6.3 2.6 0 2.7 3.6-1.6 7" transform="rotate(240 12 12)"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.6 4.6 12 6.2l2.4-1.6M9.6 19.4 12 17.8l2.4 1.6M4.4 10.4l2.5-.3.9-2.4M19.6 13.6l-2.5.3-.9 2.4M4.4 13.6l2.5.3.9 2.4M19.6 10.4l-2.5-.3-.9-2.4"/>',
    flame: '<path d="M12 21c-3.5 0-6-2.4-6-5.7 0-3.5 2.6-5.2 3.4-8.6 2.2 1.3 3.3 3.2 3.3 5.1.9-.8 1.4-1.9 1.5-3.1 1.9 1.6 3.8 4.1 3.8 6.6 0 3.3-2.5 5.7-6 5.7z"/>',
    plug: '<path d="M9 3v5M15 3v5M6.5 8h11v3.6a5.5 5.5 0 0 1-11 0zM12 17.1V21"/>',
    power: '<path d="M12 3.2v8"/><path d="M7.2 6.5a7.2 7.2 0 1 0 9.6 0"/>',
    lamp: '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a5.6 5.6 0 0 0-3.4 10.05c.6.46.9 1.1.9 1.85v.6h5v-.6c0-.75.3-1.39.9-1.85A5.6 5.6 0 0 0 12 3.5Z"/>',
    lampOn: '<path d="M9 17.5h6M10 20.5h4"/><path class="lamp-fill" d="M12 3.5a5.6 5.6 0 0 0-3.4 10.05c.6.46.9 1.1.9 1.85v.6h5v-.6c0-.75.3-1.39.9-1.85A5.6 5.6 0 0 0 12 3.5Z"/><path d="M12 .8v.9M3.6 4.3l.7.6M20.4 4.3l-.7.6M1.6 10h.9M21.5 10h.9"/>',
    alexa: '<path d="M3.5 11.2 12 4.5l8.5 6.7"/><path d="M5.8 9.6V19a1 1 0 0 0 1 1h10.4a1 1 0 0 0 1-1V9.6"/><path d="M9.4 14.6a3.7 3.7 0 0 1 5.2 0"/><path d="M7.6 12.6a6.2 6.2 0 0 1 8.8 0"/><circle cx="12" cy="16.9" r=".9"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    note: '<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    play: '<path d="M8 5.2v13.6L19 12Z"/>',
    prev: '<path d="M6.5 5.5v13"/><path d="M18 5.8 9 12l9 6.2Z"/>',
    next: '<path d="M17.5 5.5v13"/><path d="M6 5.8 15 12l-9 6.2Z"/>',
    lyrics: '<path d="M4.5 6.5h11M4.5 11h8M4.5 15.5h6"/><path d="M17 18.2V9.5l3.5-1"/><circle cx="15.2" cy="18.3" r="1.9"/>',
    drop: '<path d="M12 3.6c-3.2 4-5.6 7.3-5.6 10.1a5.6 5.6 0 0 0 11.2 0c0-2.8-2.4-6.1-5.6-10.1Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    indoor: '<path d="M4 11 12 4.5l8 6.5v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/><path d="M12 10.5v5.2"/><circle cx="12" cy="16.6" r="1.4"/>',
    undo: '<path d="M9 6 5 10l4 4"/><path d="M5 10h9.5a4.5 4.5 0 0 1 0 9H11"/>',
    check: '<path d="m5.5 12.5 4 4 9-9"/>',
    van: '<path d="M2.5 6.5h11v9.5h-11zM13.5 9.5h4l3.5 3.8v2.7h-7.5"/><circle cx="6.5" cy="17.5" r="1.9"/><circle cx="17" cy="17.5" r="1.9"/>',
    left: '<path d="m14.5 5-7 7 7 7"/>',
    right: '<path d="m9.5 5 7 7-7 7"/>',
    up: '<path d="m5 15.5 7-7 7 7"/>',
    down: '<path d="m5 8.5 7 7 7-7"/>',
    updown: '<path d="m7.5 9.5 4.5-4.5 4.5 4.5M7.5 14.5l4.5 4.5 4.5-4.5"/>',
    minus2: '<path d="M6 12h12"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7"/>',
    tree: '<path d="M12 4.6 7.6 10.2h2.6L6.2 15.2h3.1l-4.1 4.9h13.6l-4.1-4.9h3.1l-4-5h2.6Z"/><path d="M12 20.1v2.4"/><path d="m12 1.2.55 1.15 1.25.18-.9.88.21 1.24L12 4.07l-1.11.58.21-1.24-.9-.88 1.25-.18Z" fill="currentColor" stroke-width="1"/>',
    speaker: '<rect x="6" y="2.8" width="12" height="18.4" rx="2.4"/><circle cx="12" cy="14.5" r="3.2"/><circle cx="12" cy="7.2" r="1"/>',
    volume: '<path d="M3.5 9.6h3.6L12 5.4v13.2l-4.9-4.2H3.5z"/><path d="M15.6 9.2a4 4 0 0 1 0 5.6"/><path d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8"/>',
    mute: '<path d="M3.5 9.6h3.6L12 5.4v13.2l-4.9-4.2H3.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
    heart: '<path d="M12 20s-7.8-4.7-7.8-10.4A4.4 4.4 0 0 1 12 6.8a4.4 4.4 0 0 1 7.8 2.8C19.8 15.3 12 20 12 20z"/>',
    computer: '<rect x="4" y="5" width="16" height="10.5" rx="1.6"/><path d="M2.5 19h19"/>',
    warn: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.3v.1"/>',
    phone: '<rect x="7" y="2.8" width="10" height="18.4" rx="2.2"/><path d="M10.8 18h2.4"/>',
    layout: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><rect x="6" y="13" width="3.4" height="3.6" rx=".9"/><rect x="10.3" y="13" width="3.4" height="3.6" rx=".9"/><rect x="14.6" y="13" width="3.4" height="3.6" rx=".9"/>',
    focus: '<path d="M4 9V6.5A2.5 2.5 0 0 1 6.5 4H9M15 4h2.5A2.5 2.5 0 0 1 20 6.5V9M20 15v2.5a2.5 2.5 0 0 1-2.5 2.5H15M9 20H6.5A2.5 2.5 0 0 1 4 17.5V15"/><rect x="8.5" y="8.5" width="7" height="7" rx="1.6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.2 2"/>',
    /* Row icons of the Metro Settings pages (0.80.42). */
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.2h-4.2"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.2"/><path d="M6 9.6h.01M9.3 9.6h.01M12.6 9.6h.01M15.9 9.6h.01M18.2 9.6h.01M6 12.6h.01M9.3 12.6h.01M12.6 12.6h.01M15.9 12.6h.01M18.2 12.6h.01M7.5 15.4h9"/>',
    type: '<path d="M4 18.5 8.6 6h.8l4.6 12.5M5.6 14.4h6.8"/><path d="M15.5 11.2a2.9 2.9 0 0 1 4.6 2.3v5M20.1 15.2c-3.4-.6-5.1.4-5.1 1.9 0 1.1.9 1.6 1.9 1.6 1.6 0 3.2-1.1 3.2-3.4"/>',
    image: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17.5 5-4.8 3.2 3 2.3-2.1 4.5 3.9"/>',
    layers: '<path d="M12 4 3.5 8.5 12 13l8.5-4.5Z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16 8.5 4.5 8.5-4.5"/>',
    timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 9.8v3.7l2.4 1.4M10 3.5h4M18.4 6.6l1.2-1.2"/>',
    cloud: '<path d="M7.2 18.5a4.2 4.2 0 0 1-.4-8.4 5.4 5.4 0 0 1 10.4 1.4 3.5 3.5 0 0 1 .3 7Z"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><path d="M12 14.6v2"/>',
    download: '<path d="M12 4v10.5M7.8 10.6 12 14.8l4.2-4.2"/><path d="M4.5 15.5v2.8a1.7 1.7 0 0 0 1.7 1.7h11.6a1.7 1.7 0 0 0 1.7-1.7v-2.8"/>',
    upload: '<path d="M12 15V4.5M7.8 8.4 12 4.2l4.2 4.2"/><path d="M4.5 15.5v2.8a1.7 1.7 0 0 0 1.7 1.7h11.6a1.7 1.7 0 0 0 1.7-1.7v-2.8"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.9v.1"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    bus: '<rect x="5" y="3.5" width="14" height="14.5" rx="2.6"/><path d="M5 11h14M8.5 15h.01M15.5 15h.01M7.5 18v2.5M16.5 18v2.5M9 6.5h6"/>',
    remote: '<rect x="8" y="2.8" width="8" height="18.4" rx="3"/><circle cx="12" cy="8" r="1.7"/><path d="M10.6 13h.01M13.4 13h.01M10.6 16h.01M13.4 16h.01"/>',
    signout: '<path d="M14 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H14"/><path d="M10.5 12h9.5M16.8 8.6 20.2 12l-3.4 3.4"/>',
    usb: '<path d="M12 3v14.5"/><circle cx="12" cy="19" r="1.8"/><path d="M12 13.5 7.5 11V8.5M12 11.5l4.5-2.5V6.5"/><rect x="6.3" y="6.5" width="2.4" height="2" rx=".4"/><circle cx="16.5" cy="5.6" r="1.1"/><path d="M10.5 4.5 12 3l1.5 1.5"/>',
    record: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none"/>',
    sort: '<path d="M7 4.5v15M3.8 16.3 7 19.5l3.2-3.2M17 19.5v-15M13.8 7.7 17 4.5l3.2 3.2"/>',
    star: '<path d="m12 3.8 2.5 5.2 5.6.7-4.1 3.9 1.1 5.6L12 16.5l-5.1 2.7L8 13.6 3.9 9.7l5.6-.7Z"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5V4.8h5v1.7M6.5 6.5l.9 12.2a1.6 1.6 0 0 0 1.6 1.5h6a1.6 1.6 0 0 0 1.6-1.5l.9-12.2"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>'
  };

  /* ---------- State ---------- */
  var REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var S = {
    c: null, stack: null,
    sel: null, selIdx: 0, lastUtil: 0, appsFocus: null, settingsFocus: 'background', appearanceFocus: 'bg', detailFocus: {},
    undo: [], removedAt: {}, note: null, err: null,
    writes: 0, failed: 0, log: [], logN: 0, lastLaunch: null, press: null,
    wallShown: null, wallPending: null, wallError: null,
    shown: null, pending: null, lookError: null, bundleKey: null, previewBundle: null, reflow: false, fontSwitch: false, hdmiInApp: false
  };
  var scroll = { first: 0 };
  function pick(v, list, fallback) {
    v = String(v || '').toLowerCase();
    for (var i = 0; i < list.length; i++) if (list[i].toLowerCase() === v) return list[i];
    return fallback;
  }
  function lookOf(c) { return { bg: c.bg, wall: c.wall, layout: c.layout, apps: c.apps, iconStyle: c.iconStyle, font: c.font, controls: c.controls, focus: c.focus, material: c.material }; }
  function materialApplies(c) { c = c || S.c; return c.bg === 'photo'; }
  function derivedTheme() { return 'shore'; }

  /* ---------- Helpers ---------- */
  function app(id) { for (var i = 0; i < APPS.length; i++) if (APPS[i].id === id) return APPS[i]; return null; }
  function wall(id) { for (var i = 0; i < WALLS.length; i++) if (WALLS[i].id === id) return WALLS[i]; return null; }
  function wallIndex(id) { for (var i = 0; i < WALLS.length; i++) if (WALLS[i].id === id) return i; return 0; }
  function frostClass(w) { var i = [.12, .20, .30, .36, .44].indexOf(w.frostVeil); return i > 0 ? ' fv-' + (i + 1) : ''; }
  function wallClasses(w) { return frostClass(w) + (w.dockQuiet ? ' db-quiet' : '') + (w.clockMist ? ' tl-mist' : ''); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function without(list, id) { return list.filter(function (x) { return x !== id; }); }
  function same(a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function onHome(id) { return S.c.home.indexOf(id) >= 0; }
  function top() { return S.stack[S.stack.length - 1]; }
  function inStack(id) { for (var i = S.stack.length - 1; i >= 0; i--) if (S.stack[i].id === id) return S.stack[i]; return null; }
  function push(e) { S.stack.push(e); return e; }
  function pop() { if (S.stack.length > 1) S.stack.pop(); }
  function px(n) { return n.toFixed(2) + 'px'; }
  function icon(name, cls, underlay) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">'
      + (underlay ? '<g class="ut-underlay" transform="translate(0 .5)">' + SVG[name] + '</g><g class="ut-ink">' + SVG[name] + '</g>' : SVG[name]) + '</svg>';
  }
  function badge(on) {
    return on
      ? '<svg class="badge is-on" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path class="badge-tick" d="m7.6 12.4 3 3 5.8-6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg class="badge is-off" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  }
  function log(text) { S.log.unshift('#' + (++S.logN) + ' ' + text); if (S.log.length > 10) S.log.pop(); }

  var maskSupport = 'webkitMaskImage' in document.documentElement.style || 'maskImage' in document.documentElement.style, markProbes = {};
  function probeMark(id) {
    if (markProbes[id]) return;
    var im = new Image(); markProbes[id] = 'loading';
    im.onload = function () { markProbes[id] = 'ok'; };
    im.onerror = function () {
      markProbes[id] = 'bad';
      Array.prototype.forEach.call(document.querySelectorAll('[data-mark="' + id + '"]'), function (el) { el.className += ' is-bad'; });
    };
    im.src = ICONS + id + '.svg';
  }
  /* Optical placement is identical for the CSS mask and the image fallback. */
  function markHtml(id, w, h, size) {
    var m = window.FrameIconMetrics && window.FrameIconMetrics[id], st;
    if (m) {
      var weight = clamp(Math.pow(0.45 / m.fill, 0.3), 0.84, 1.25);
      var k = Math.min(w / m.w, h / m.h, size * weight / Math.sqrt(m.w * m.h)), s = m.n * k;
      st = 'width:' + px(s) + ';height:' + px(s) + ';left:' + px(w / 2 - (m.x + m.w / 2) * k) + ';top:' + px(h / 2 - (m.y + m.h / 2) * k);
    } else st = 'width:' + w + 'px;height:' + h + 'px;left:0;top:0;object-fit:contain';
    probeMark(id);
    return '<span class="mark' + (markProbes[id] === 'bad' ? ' is-bad' : '') + '" data-mark="' + id + '" style="width:' + w + 'px;height:' + h + 'px">'
      + (maskSupport ? '<span class="mk" style="' + st + ';-webkit-mask-image:url(' + ICONS + id + '.svg);mask-image:url(' + ICONS + id + '.svg)"></span>' : '<img alt="" src="' + ICONS + id + '.svg" style="' + st + '">') + '</span>';
  }
  function colorMarkImg(src, w, h) {
    return '<span class="mark mark-color" style="width:' + w + 'px;height:' + h + 'px"><img alt="" src="' + esc(src) + '" style="width:100%;height:100%;object-fit:contain"></span>';
  }
  /* Optical size match for the traced minimal marks beside the metric-placed white SVGs. */
  var DOCK_MINIMAL_BOOST = { nuvio: 1.14, smartthings: 1.32 };
  function colorInkSideCap(w, h) {
    var ref = window.FrameIconMetrics && window.FrameIconMetrics.nuvio, k;
    if (!ref) return 0;
    k = h / ref.h;
    if (ref.w * k > w) k = w / ref.w;
    return ref.n * k;
  }
  function markInkScale(id, slotW, inkH) {
    var m = window.FrameIconMetrics && window.FrameIconMetrics[id];
    if (!m) return 0;
    var k = inkH / m.h;
    if (m.w * k > slotW) k = slotW / m.w;
    return k;
  }
  function colorMarkSide(brand, w, h) {
    var cap = colorInkSideCap(w, h), k = markInkScale(brand, w, h), m, side;
    if (!k || !cap) return 0;
    m = window.FrameIconMetrics[brand];
    side = m.n * k;
    if (side > cap) side = cap;
    return side;
  }
  function colorMarkImgInk(brand, w, h) {
    var src = colorIconSrc(brand), side, ih;
    side = colorMarkSide(brand, w, h);
    if (!side) return colorMarkImg(src, w, h);
    if (brand === 'xbox' && src.indexOf('.png') >= 0) {
      side = colorMarkSide('spotify', w, h);
      if (!side) return colorMarkImg(src, w, h);
      side = Math.min(w, Math.round(side * 1.29));
      return '<span class="mark mark-color ink-fit" style="width:' + w + 'px;height:' + h + 'px">'
        + '<img alt="" src="' + esc(src) + '" style="width:' + px(side) + ';height:' + px(side) + ';object-fit:contain"></span>';
    }
    if (src.indexOf('.png') >= 0) {
      ih = Math.round(side);
      return '<span class="mark mark-color ink-fit" style="width:' + w + 'px;height:' + h + 'px">'
        + '<img alt="" src="' + esc(src) + '" style="height:' + px(ih) + ';width:auto;max-width:' + px(w) + ';object-fit:contain"></span>';
    }
    return '<span class="mark mark-color ink-fit" style="width:' + w + 'px;height:' + h + 'px">'
      + '<img alt="" src="' + esc(src) + '" style="width:' + px(side) + ';height:' + px(side) + ';object-fit:contain"></span>';
  }
  function dockMinimalMarkImg(src, w, h, brand) {
    var boost = DOCK_MINIMAL_BOOST[brand] || 1;
    if (boost === 1) return colorMarkImg(src, w, h);
    var ih = Math.round(h * boost);
    return '<span class="mark mark-color ink-fit" style="width:' + w + 'px;height:' + h + 'px">'
      + '<img alt="" src="' + esc(src) + '" style="height:' + px(ih) + ';width:auto;max-width:' + px(w) + ';object-fit:contain"></span>';
  }
  function markHtmlDock(id, w, h) {
    var m = window.FrameIconMetrics && window.FrameIconMetrics[id], k = markInkScale(id, w, h), st, s;
    if (!m || !k) return markHtml(id, w, h, h);
    s = m.n * k;
    st = 'width:' + px(s) + ';height:' + px(s) + ';left:' + px(w / 2 - (m.x + m.w / 2) * k) + ';top:' + px(h / 2 - (m.y + m.h / 2) * k);
    probeMark(id);
    return '<span class="mark' + (markProbes[id] === 'bad' ? ' is-bad' : '') + '" data-mark="' + id + '" style="width:' + w + 'px;height:' + h + 'px">'
      + (maskSupport ? '<span class="mk" style="' + st + ';-webkit-mask-image:url(' + ICONS + id + '.svg);mask-image:url(' + ICONS + id + '.svg)"></span>' : '<img alt="" src="' + ICONS + id + '.svg" style="' + st + '">') + '</span>';
  }
  /* Bundled full-colour logos in assets/icons/color/. Other apps use their native icon, white mark or monogram. */
  var COLOR_BRANDS = ['xbox', 'nintendoswitch', 'nuvio', 'youtube', 'spotify', 'hbomax', 'smartthings', 'browser'];
  function colorIconSrc(brand) {
    if (brand === 'xbox' || brand === 'nuvio') return ICONS + 'color/' + brand + '.png';
    return ICONS + 'color/' + brand + '.svg';
  }
  var DOCK_MARK_H = 72;
  function minimalIconSrc(brand) {
    if (brand === 'nuvio' || brand === 'hbomax' || brand === 'browser' || brand === 'smartthings') return ICONS + 'minimal/' + brand + '.svg';
    return '';
  }
  function withDockMark(html) {
    return html.indexOf('class="mark') >= 0 ? html.replace('class="mark', 'class="mark is-dock-mark') : html;
  }
  function dockAppMark(a) {
    var w = S.c.apps === 'icons' ? 128 : 112, h = DOCK_MARK_H;
    /* Modern dock, Both: a small mark beside the name. */
    if (S.c.dockStyle === 'modern' && S.c.apps === 'both') { w = 56; h = 44; }
    return withDockMark(appMark(a, w, h, h, true));
  }
  function prefersBundledColor(a) {
    var brand = a.brand || a.id;
    return S.c.iconStyle !== 'minimal' && !!a.mark && COLOR_BRANDS.indexOf(brand) >= 0;
  }
  function appMark(a, w, h, size, dock) {
    var brand = a.brand || a.id, minimal = S.c.iconStyle === 'minimal';
    if (!minimal) {
      if (prefersBundledColor(a)) return colorMarkImgInk(brand, w, h);
      if (a.nativeIcon || a.icon) return '<span class="mark mark-color native-icon" style="width:' + w + 'px;height:' + h + 'px"><img alt="" data-native-icon="true" src="' + esc(a.nativeIcon || a.icon) + '" style="width:100%;height:100%;object-fit:contain"></span>';
      if (COLOR_BRANDS.indexOf(brand) >= 0) return colorMarkImgInk(brand, w, h);
    }
    if (minimalIconSrc(brand)) return dock ? dockMinimalMarkImg(minimalIconSrc(brand), w, h, brand) : colorMarkImg(minimalIconSrc(brand), w, h);
    if (a.mark) return dock ? markHtmlDock(brand, w, h) : markHtml(brand, w, h, size);
    var words = a.name.split(/\s+/), letters = words[0].charAt(0) + (words.length > 1 ? words[1].charAt(0) : '');
    return '<span class="mark monogram' + (a.icon ? ' native-icon' : '') + '" style="width:' + w + 'px;height:' + h + 'px;font-size:' + Math.round(size * .65) + 'px"><span>' + esc(letters.toUpperCase()) + '</span>'
      + (a.icon ? '<img alt="" data-native-icon="true" src="' + esc(a.icon) + '">' : '') + '</span>';
  }
  function smallMark(a) { return appMark(a, 56, 44, 36); }
  var measureCanvas = document.createElement('canvas'), measureContext = measureCanvas.getContext('2d'), measureSpan = document.createElement('span');
  measureSpan.setAttribute('aria-hidden', 'true');
  measureSpan.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;white-space:pre;font-synthesis:none;';
  document.body.appendChild(measureSpan);
  function homeFont() { return S.shown && S.shown.font || 'manrope'; }
  function fontRole(id, role, size) {
    var f = FONTS[id], serif = id === 'newsreader';
    return { family: f.family,
      weight: role === 'display' ? f.display : role === 'clock' ? f.clock : serif ? 400 : f.ui,
      opsz: serif ? role === 'display' ? 72 : role === 'clock' ? 48 : role === 'ui' && (!size || size === 28) ? 28 : 36 : 0 };
  }
  function measureFace(id, faces) {
    var result = { roles: {}, digits: [], digitCell: 0 }, roles = { display: [88, 76, 56], clock: [48], primary: [30, 32, 34, 36, 40], ui: [28, 30, 48] };
    var face = id === 'newsreader' ? faces[0][0] : null, original = face ? face.variationSettings : '', r, widths, min, max;
    Object.keys(roles).forEach(function (role) {
      result.roles[role] = {};
      // Canvas has no optical-size property. Set this face's default only while measuring;
      // CSS specifies each rendered role explicitly, and the descriptor is restored below.
      roles[role].forEach(function (size) {
        r = fontRole(id, role, size);
        if (face) face.variationSettings = r.opsz ? '"opsz" ' + r.opsz : original;
        measureContext.font = r.weight + ' ' + size + 'px "' + r.family + '"';
        var m = measureContext.measureText('H'), d = measureContext.measureText('gjpqy');
        result.roles[role][size] = { cap: m.actualBoundingBoxAscent || size * .72, ascent: m.fontBoundingBoxAscent || size * 1.066, descent: m.fontBoundingBoxDescent || size * .3, lower: d.actualBoundingBoxDescent || size * .255 };
      });
    });
    if (face) face.variationSettings = original;
    r = fontRole(id, 'clock');
    measureSpan.style.font = r.weight + ' 48px/64px "' + r.family + '"';
    measureSpan.style.letterSpacing = '0'; measureSpan.style.fontVariantNumeric = 'tabular-nums';
    measureSpan.style.fontVariationSettings = r.opsz ? '"opsz" ' + r.opsz : 'normal';
    widths = '0123456789'.split('').map(function (n) { measureSpan.textContent = n; return measureSpan.getBoundingClientRect().width; });
    min = Math.min.apply(Math, widths); max = Math.max.apply(Math, widths);
    result.digits = widths; result.digitCell = max - min > .02 ? max : 0;
    return result;
  }
  function fontChoices() {
    LOOK_VALUES.font = Object.keys(FONTS).filter(function (id) { return id === 'manrope' || PRIVATE_FONTS.indexOf(id) >= 0 && !unavailableFonts[id]; });
  }
  function retryFontFaces(id) {
    // A rejected CSS FontFace cannot load again. Recreate only that failed family's
    // rules; the displayed family's faces and the rest of the stylesheet stay intact.
    Array.prototype.forEach.call(document.styleSheets, function (sheet) {
      var rules, i, rule, family, css;
      try { rules = sheet.cssRules; } catch (e) { return; }
      if (!rules) return;
      for (i = 0; i < rules.length; i++) {
        rule = rules[i];
        if (rule.type !== 5) continue;
        family = rule.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
        if (family !== FONTS[id].family) continue;
        css = rule.cssText; sheet.deleteRule(i); sheet.insertRule(css, i);
      }
    });
  }
  function loadFont(id, done) {
    var f = FONTS[id], weights = [f.display], timer, ended = false;
    if (fontMetrics[id]) { done(true); return; }
    if (!document.fonts || !document.fonts.load) { if (id === 'manrope') { fontMetrics.manrope = measureFace('manrope', []); fontsReady = true; done(true); } else done(false, 'unsupported'); return; }
    if (unavailableFonts[id]) retryFontFaces(id);
    if (id !== 'newsreader' && weights.indexOf(f.ui) < 0) weights.push(f.ui);
    function finish(ok, reason, faces) {
      if (ended) return;
      ended = true; clearTimeout(timer);
      if (ok) {
        fontMetrics[id] = measureFace(id, faces); delete unavailableFonts[id];
        if (id === 'manrope') fontsReady = true;
      } else if (reason !== 'timeout') unavailableFonts[id] = true;
      fontChoices(); done(ok, reason);
    }
    timer = setTimeout(function () { finish(false, 'timeout'); }, 3000);
    Promise.all(weights.map(function (weight) { return document.fonts.load(weight + ' 88px "' + f.family + '"'); })).then(function (faces) {
      finish(faces.every(function (list) { return list.length > 0 && list.every(function (face) { return face.status === 'loaded'; }); }), 'load', faces);
    }, function () { finish(false, 'load'); });
  }
  var baselineRecovery = false;
  function ensureFont(id, done) {
    loadFont('manrope', function (ok, reason) {
      if (!ok && id === 'manrope') {
        // The local fallback keeps Home usable if the baseline face is slow or missing.
        fontMetrics.manrope = measureFace('manrope', []); fontMetrics.manrope.fallback = true; fontsReady = true;
        done(true, reason);
        if (!baselineRecovery && document.fonts && document.fonts.ready) {
          baselineRecovery = true;
          document.fonts.ready.then(function () {
            delete fontMetrics.manrope; delete unavailableFonts.manrope;
            loadFont('manrope', function (loaded) {
              if (!loaded) { fontMetrics.manrope = measureFace('manrope', []); fontMetrics.manrope.fallback = true; fontsReady = true; }
              render();
            });
          });
        }
        return;
      }
      if (!ok || id === 'manrope') done(ok, reason); else loadFont(id, done);
    });
  }
  function fontShift(role, size) {
    var id = homeFont(), base = fontMetrics.manrope, metrics = fontMetrics[id], a, b;
    if (id === 'manrope' || !base || !metrics) return 0;
    a = base.roles[role][size]; b = metrics.roles[role][size];
    return (a.ascent - a.descent - a.cap - b.ascent + b.descent + b.cap) / 2;
  }
  function textWidth(text, size, weight, spacing, role) {
    var id = homeFont(), r = fontRole(id, role || 'ui', size), key, width;
    if (id !== 'manrope') { weight = r.weight; spacing = role === 'display' ? -size * .01 : 0; }
    key = [id, role || 'ui', text, size, weight, spacing].join('|');
    if (widthCache.hasOwnProperty(key)) return widthCache[key];
    if (r.opsz) {
      measureSpan.style.font = weight + ' ' + size + 'px "' + r.family + '"';
      measureSpan.style.fontVariationSettings = '"opsz" ' + r.opsz;
      measureSpan.style.fontVariantNumeric = 'normal'; measureSpan.style.letterSpacing = '0'; measureSpan.textContent = text;
      width = measureSpan.getBoundingClientRect().width;
    } else {
      measureContext.font = (weight || 500) + ' ' + size + 'px "' + r.family + '", Arial, sans-serif';
      width = measureContext.measureText(text).width;
    }
    width += Math.max(0, text.length - 1) * (spacing || 0);
    // Do not retain fallback measurements made before the baseline font is ready.
    if (fontMetrics[id]) widthCache[key] = width;
    return width;
  }
  function dockLabelSize(id) { return S.c.apps === 'text' ? (textWidth(app(id).name, 40, 600, -.8, 'primary') > 264 ? 34 : 40) : textWidth(app(id).name, 36, 500, -.8, 'primary') > 280 ? 32 : 36; }
  function reducedDockLabel(id) { return S.c.apps !== 'icons' && dockLabelSize(id) === (S.c.apps === 'text' ? 34 : 32); }
  function actionWidth(text) { return clamp(Math.ceil(textWidth(text, 30, 500, -.3) + 40), 288, 400); }

  /* Keyed children: elements persist by key so transforms animate instead of re-creating.
     Children are absolutely positioned, so DOM order never needs to change. */
  function keyed(parent, items, update) {
    var map = parent._k || (parent._k = {}), seen = {}, i, it, el, isNew, k;
    for (i = 0; i < items.length; i++) {
      it = items[i]; el = map[it.key]; isNew = !el;
      if (isNew) { el = document.createElement('div'); map[it.key] = el; }
      update(el, it, i);
      if (isNew) parent.appendChild(el);
      seen[it.key] = 1;
    }
    for (k in map) if (map.hasOwnProperty(k) && !seen[k]) { if (map[k].parentNode === parent) parent.removeChild(map[k]); delete map[k]; }
  }
  function setContent(el, sig, html) {
    sig += '|' + catalog.revision + '|' + S.c.lang;
    if (el._sig === sig) return;
    el._sig = sig; el.innerHTML = html;
    Array.prototype.forEach.call(el.querySelectorAll('[data-native-icon]'), function (img) {
      function ready() { img.parentNode.classList.add('has-native-icon'); }
      function failed() { img.style.display = 'none'; img.parentNode.classList.remove('has-native-icon'); }
      img.onload = ready; img.onerror = failed;
      if (img.complete) { if (img.naturalWidth) ready(); else failed(); }
    });
  }
  function setHTML(el, html) { if (el._html !== html) { el._html = html; el.innerHTML = html; } }
  function attrs(el, z, i, action) { el.setAttribute('data-z', z); el.setAttribute('data-i', String(i)); el.setAttribute('data-action', action); }

  /* ---------- Saved preferences ---------- */
  function safeId(id) { return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/.test(id) && ['constructor', 'prototype', '__proto__'].indexOf(id) < 0; }
  function endpointId(id) { return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:#@-]{0,200}$/.test(id); }
  function prefText(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function prefTarget(t) { return t && typeof t === 'object' && (endpointId(t.id) || /^group:g[a-z0-9]{1,16}$/.test(t.id) || /^spotify:(toggle|next|prev)$/.test(t.id) || (t.id === 'frame:home' || t.id === 'frame:weather' || t.id === 'frame:transit' || t.id === 'frame:calendar' || t.id === 'frame:livetv' || t.id === 'frame:recordings') || /^app:[A-Za-z0-9][A-Za-z0-9._-]{0,160}$/.test(t.id)) ? { id: t.id, name: prefText(t.name, 80) } : null; }
  /* 0.13 kept one sensor and one light; they become the first reading and switch. */
  function cleanReadings(s) {
    var list = Array.isArray(s.alexaReadings) ? s.alexaReadings : endpointId(s.alexaTemp) ? [{ id: s.alexaTemp, key: 'temp', name: s.alexaTempName, label: 'Temperature' }] : [];
    return list.filter(function (r) { return r && endpointId(r.id) && typeof r.key === 'string' && r.key.length < 120; }).slice(0, 3)
      .map(function (r) { return { id: r.id, key: r.key, name: prefText(r.name, 80), label: prefText(r.label, 40) || 'Value' }; });
  }
  function cleanSwitches(s) {
    var list = Array.isArray(s.alexaSwitches) ? s.alexaSwitches : endpointId(s.alexaLamp) ? [{ id: s.alexaLamp, name: s.alexaLampName }] : [];
    return list.map(prefTarget).filter(function (t) { return t && !/^(spotify|app):/.test(t.id); }).slice(0, 6);
  }
  /* A switch's icon, per light or group id; the bulb unless chosen. */
  var SWITCH_ICONS = ['light', 'tree', 'fan', 'snow', 'flame', 'plug', 'tv', 'speaker', 'power'];
  var SWITCH_ICON_NAMES = { light: 'Light bulb', tree: 'Christmas tree', fan: 'Fan', snow: 'Air conditioning', flame: 'Heating', plug: 'Plug', tv: 'TV', speaker: 'Speaker', power: 'Switch' };
  function cleanIcons(o) {
    var out = {}, n = 0;
    if (o && typeof o === 'object') Object.keys(o).forEach(function (id) { if (n < 64 && typeof id === 'string' && id.length <= 200 && SWITCH_ICONS.indexOf(o[id]) > 0) { out[id] = o[id]; n++; } });
    return out;
  }
  /* Names chosen for Home switches, per light or group id (short, so they fit a tile). */
  function cleanNames(o) {
    var out = {}, n = 0;
    if (o && typeof o === 'object') Object.keys(o).forEach(function (id) { var v = typeof o[id] === 'string' ? o[id].replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MAX) : ''; if (n < 64 && id.length <= 200 && v) { out[id] = v; n++; } });
    return out;
  }
  function switchIcon(id) { return S.c.alexaIcons && S.c.alexaIcons[id] || 'light'; }
  function cleanGroups(list) {
    return (Array.isArray(list) ? list : []).filter(function (g) { return g && /^g[a-z0-9]{1,16}$/.test(g.id) && typeof g.name === 'string' && g.name.trim(); }).slice(0, 12)
      .map(function (g) { return { id: g.id, name: g.name.slice(0, 24), members: (Array.isArray(g.members) ? g.members : []).map(prefTarget).filter(function (m) { return m && endpointId(m.id); }).slice(0, 20) }; });
  }
  function cleanKeys(k) { var out = {}; ['red', 'green', 'yellow', 'blue', 'chup', 'chdown', 'guide'].forEach(function (c) { out[c] = k && typeof k === 'object' ? prefTarget(k[c]) : null; }); return out; }
  function safeIcon(path) { return typeof path === 'string' && path.length < 2048 && /^(?:\/[^\/]|file:\/\/\/|wgt-package:\/\/\/)/.test(path) ? path : ''; }
  function load() {
    var keys = [KEY, 'cleanframe.shore.v1'], raw, saved, i;
    for (i = 0; i < keys.length; i++) {
      try {
        raw = localStorage.getItem(keys[i]);
        if (!raw) continue;
        saved = JSON.parse(raw);
        if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
      } catch (e) { storageOk = false; }
    }
    return null;
  }
  /* A first start with nothing saved (0.60) opens with the Home and Settings shown in the README: the top Dock
     bar, the Modern dock with minimal icons and names, the centred thin clock with seconds and the date, and the
     Metro look for Settings. Saved preferences (every update) are not touched. */
  var FRESH_INSTALL = { dockStyle: 'modern', apps: 'both', iconStyle: 'minimal', controls: 'icons', switchStyle: 'both', clockPos: 'center', clockStyle: 'thin', seconds: 'on', date: 'on', weather: 'day', settingsLook: 'metro' };
  function clean(saved) {
    var s = saved && typeof saved === 'object' ? saved : {}, modern = s.look && typeof s.look === 'object' ? s.look : s;
    var h = [], recent = [], records = Array.isArray(s.appRecords) ? s.appRecords : [];
    records.slice(0, 256).forEach(function (a) {
      if (!a || !safeId(a.id) || !safeId(a.appId) || typeof a.name !== 'string' || !a.name.trim() || app(a.id) || a.appId === 'homedeck.livetv') return;
      APPS.push({ id: a.id, appId: a.appId, name: a.name.slice(0, 160), brand: MARK_BRANDS.indexOf(a.brand) >= 0 ? a.brand : '', mark: MARK_BRANDS.indexOf(a.brand) >= 0, icon: safeIcon(a.icon) });
    });
    (Array.isArray(s.home) ? s.home : Array.isArray(s.dock) ? s.dock : []).forEach(function (id) {
      if (!safeId(id) || h.indexOf(id) >= 0 || h.length >= CAP) return;
      if (!app(id) && id.indexOf('.') > 0) APPS.push({ id: id, appId: id, name: id.split('.').pop(), mark: false });
      if (app(id)) h.push(id);
    });
    if (!h.length) h = PRIMARY.slice();
    (Array.isArray(s.recent) ? s.recent : []).forEach(function (id) { if (safeId(id) && app(id) && h.indexOf(id) < 0 && recent.indexOf(id) < 0 && recent.length < 5) recent.push(id); });
    return {
      bg: pick(modern.bg, LOOK_VALUES.bg, 'photo'), layout: 'dock',
      apps: pick(modern.apps, LOOK_VALUES.apps, 'both'), iconStyle: pick(modern.iconStyle, LOOK_VALUES.iconStyle, 'color'), controls: pick(modern.controls, LOOK_VALUES.controls, 'both'),
      focus: pick(modern.focus, LOOK_VALUES.focus, 'glass'), material: pick(modern.material, LOOK_VALUES.material, 'soft'),
      font: pick(modern.font, LOOK_VALUES.font, 'manrope'), wall: wall(modern.wall || s.wallpaper) ? modern.wall || s.wallpaper : WALLS[0].id,
      home: h, recent: recent, lastApp: h.indexOf(s.lastApp) >= 0 ? s.lastApp : h[0],
      mode: pick(s.mode, MODES.map(function (m) { return m.id; }), 'fixed'),
      wifiSsid: typeof s.wifiSsid === 'string' ? s.wifiSsid.slice(0, 32) : '',
      wifiPass: typeof s.wifiPass === 'string' ? s.wifiPass.slice(0, 63) : '',
      wifiSec: s.wifiSec === 'nopass' ? 'nopass' : 'WPA',
      lang: pick(s.lang, PREF_VALUES.lang, 'en'), clock: pick(s.clock, PREF_VALUES.clock, '24'), clockPos: pick(s.clockPos, PREF_VALUES.clockPos, 'corner'), date: pick(s.date, PREF_VALUES.date, 'off'), weather: pick(s.weather, PREF_VALUES.weather, 'day'),
      customAt: typeof s.customAt === 'number' && wall(CUSTOM) ? s.customAt : 0, customTone: s.customTone === 'light' ? 'light' : 'dark',
      relayTopic: safeId(s.relayTopic) ? s.relayTopic : '', relayAt: typeof s.relayAt === 'number' ? s.relayAt : 0, relaySince: safeId(s.relaySince) ? s.relaySince : '',
      alexaReadings: cleanReadings(s), alexaSwitches: cleanSwitches(s), alexaGroups: cleanGroups(s.alexaGroups), alexaKeys: cleanKeys(s.alexaKeys), alexaIcons: cleanIcons(s.alexaIcons), alexaNames: cleanNames(s.alexaNames),
      spotifyShow: pick(s.spotifyShow, PREF_VALUES.spotifyShow, 'on'), kifliShow: pick(s.kifliShow, PREF_VALUES.kifliShow, 'on'), bkkShow: pick(s.bkkShow, PREF_VALUES.bkkShow, 'on'), keyHints: pick(s.keyHints === 'on' || s.keyHints === 'top' ? 'auto' : s.keyHints, PREF_VALUES.keyHints, 'auto'), switchStyle: pick(s.switchStyle, PREF_VALUES.switchStyle, 'both'),
      clockStyle: pick(s.clockStyle, PREF_VALUES.clockStyle, 'classic'), seconds: pick(s.seconds, PREF_VALUES.seconds, 'off'), dockStyle: s.dockStyle === 'tiles' || s.dockStyle === 'modern' ? s.dockStyle : 'shelf',
      holidays: pick(s.holidays, PREF_VALUES.holidays, 'off'), namedays: pick(s.namedays, PREF_VALUES.namedays, 'off'), calShow: pick(s.calShow, PREF_VALUES.calShow, 'on'), topStyle: 'bar', settingsLook: 'metro',
      homeLayout: pick(s.homeLayout, PREF_VALUES.homeLayout, 'default'), homeWidths: cleanWidths(s.homeWidths), bkkView: pick(s.bkkView, PREF_VALUES.bkkView, 'full'), homeCells: cleanCells(s.homeCells)
    };
  }
  function serialise(c) {
    var out = {}, id;
    Object.keys(c).forEach(function (key) { out[key] = c[key]; });
    out.version = 2; out.look = lookOf(c); out.dock = c.home.slice(); out.wallpaper = c.wall;
    out.theme = 'shore';
    out.appRecords = [];
    c.home.concat(c.recent).forEach(function (key) {
      var a = app(key);
      if (a && PRIMARY.indexOf(key) < 0 && !out.appRecords.some(function (r) { return r.id === key; })) out.appRecords.push({ id: a.id, appId: a.appId, name: a.name, brand: a.brand || '', icon: a.icon || '' });
    });
    return out;
  }
  function initialise() {
    var saved = load(), initial; S.c = clean(saved || FRESH_INSTALL); initial = next(S.c.home.slice(), S.c.recent.slice());
    S.stack = [{ id: 'home', f: { zone: 'apps', u: 0 } }];
    S.sel = S.c.lastApp; S.selIdx = S.c.home.indexOf(S.sel);
    if (saved && initial.mode === 'open') initial.wall = WALLS[(wallIndex(initial.wall) + 1) % WALLS.length].id;
    // Keep the old schema keys alongside the builder values for in-place updates.
    try { localStorage.setItem(KEY, JSON.stringify(serialise(initial))); S.c = initial; storageOk = true; } catch (e) { storageOk = false; }
    registerTvKeys(); syncSlotKeys();
    loadWeatherCache();
  }
  function registerTvKeys() {
    if (!window.tizen || !tizen.tvinputdevice) return;
    try {
      if (tizen.tvinputdevice.registerKeyBatch) tizen.tvinputdevice.registerKeyBatch(['Back', 'XF86Back']);
      else { tizen.tvinputdevice.registerKey('Back'); tizen.tvinputdevice.registerKey('XF86Back'); }
    } catch (e) { /* optional on preview */ }
    /* Colour buttons switch Alexa lights; registered one by one so a missing key cannot block the rest. */
    if (FS) ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaFastForward', 'MediaRewind', 'MediaTrackNext', 'MediaTrackPrevious'].forEach(function (name) { try { tizen.tvinputdevice.registerKey(name); } catch (e) { /* not on this remote */ } });
    if (FA || FS) ['ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue'].forEach(function (name) { try { tizen.tvinputdevice.registerKey(name); } catch (e) { /* not on this remote */ } });
  }
  function clearSession() { S.undo = []; S.removedAt = {}; S.note = null; S.err = null; }
  function begin() { S.note = null; }
  function next(home, recent) {
    var c = lookOf(S.c);
    c.home = home; c.recent = recent; c.lastApp = S.c.lastApp; c.mode = S.c.mode;
    c.wifiSsid = S.c.wifiSsid; c.wifiPass = S.c.wifiPass; c.wifiSec = S.c.wifiSec;
    c.lang = S.c.lang; c.clock = S.c.clock; c.clockPos = S.c.clockPos; c.date = S.c.date; c.weather = S.c.weather;
    c.customAt = S.c.customAt; c.customTone = S.c.customTone; c.relayTopic = S.c.relayTopic; c.relayAt = S.c.relayAt; c.relaySince = S.c.relaySince;
    c.alexaReadings = S.c.alexaReadings; c.alexaSwitches = S.c.alexaSwitches; c.alexaGroups = S.c.alexaGroups; c.alexaKeys = S.c.alexaKeys; c.alexaIcons = S.c.alexaIcons; c.alexaNames = S.c.alexaNames; c.spotifyShow = S.c.spotifyShow; c.kifliShow = S.c.kifliShow; c.bkkShow = S.c.bkkShow; c.keyHints = S.c.keyHints; c.switchStyle = S.c.switchStyle; c.clockStyle = S.c.clockStyle; c.seconds = S.c.seconds; c.dockStyle = S.c.dockStyle; c.holidays = S.c.holidays; c.namedays = S.c.namedays; c.calShow = S.c.calShow; c.topStyle = S.c.topStyle; c.settingsLook = S.c.settingsLook; c.homeLayout = S.c.homeLayout; c.homeWidths = S.c.homeWidths; c.bkkView = S.c.bkkView; c.homeCells = S.c.homeCells;
    return c;
  }
  function snap() { return { home: S.c.home.slice(), recent: S.c.recent.slice() }; }
  function pushRecent(list, id) { return [id].concat(without(list, id)).slice(0, 5); }
  function write(c, label) {
    try { localStorage.setItem(KEY, JSON.stringify(serialise(c))); }
    catch (e) { storageOk = false; S.failed++; S.err = label; log('Not saved: ' + label); return false; }
    if (c.wall !== S.c.wall || c.mode !== S.c.mode) resetRotation();
    storageOk = true; S.c = c; S.writes++; S.err = null; log('Saved: ' + label);
    return true;
  }
  function statusHtml(def) {
    if (S.err) return '<span class="warn error-chip">' + esc(T('Couldn’t save. Nothing changed.')) + '</span>';
    return esc(T(S.note || def));
  }

  function ensureSel() {
    var h = S.c.home, i;
    if (!h.length) { S.sel = null; return -1; }
    i = h.indexOf(S.sel);
    if (i < 0) { i = clamp(S.selIdx, 0, h.length - 1); S.sel = h[i]; }
    S.selIdx = i;
    return i;
  }
  function setSel(id) { S.sel = id; S.selIdx = S.c.home.indexOf(id); }

  /* Membership and order operations shared by B and C. A works on slots (below). */
  function homeRemove(id) {
    var a = app(id), i = S.c.home.indexOf(id), before = snap(), h;
    if (i < 0) return false;
    if (S.c.home.length <= 1) { S.note = LAST; return false; }
    h = S.c.home.slice(); h.splice(i, 1);
    if (!write(next(h, pushRecent(S.c.recent, id)), 'Remove ' + a.name + ' from Home')) return false;
    S.removedAt[id] = i;
    S.undo.push({ label: 'Remove ' + a.name, text: T('Remove {0}', a.name), snap: before });
    return true;
  }
  function homeAdd(id) {
    var a = app(id), before = snap(), h = S.c.home.slice(), at;
    if (h.length >= CAP) { S.note = FULL; return false; }
    at = S.removedAt.hasOwnProperty(id) ? Math.min(S.removedAt[id], h.length) : h.length;
    h.splice(at, 0, id);
    if (!write(next(h, without(S.c.recent, id)), 'Add ' + a.name + ' to Home')) return false;
    S.undo.push({ label: 'Add ' + a.name, text: T('Add {0}', a.name), snap: before });
    return true;
  }
  function homeMove(order, id, before) {
    var a = app(id);
    if (!write(next(order, S.c.recent.slice()), 'Move ' + a.name)) return false;
    S.undo.push({ label: 'Move ' + a.name, text: T('Move {0}', a.name), snap: before });
    return true;
  }
  function undoLast(arr) {
    var u = S.undo[S.undo.length - 1];
    if (!u) { S.note = 'Nothing to undo'; return false; }
    if (!write(next(u.snap.home.slice(), u.snap.recent.slice()), 'Undo ' + u.label)) return false;
    S.undo.pop();
    S.note = T('Undone: {0}.', u.text);
    return true;
  }
  function undoCaption() {
    var u = S.undo[S.undo.length - 1];
    if (!u) return T('Nothing to undo');
    return T('Undo {0}', S.c.lang === 'en' ? u.text.charAt(0).toLowerCase() + u.text.slice(1) : u.text);
  }
  function editStatus(hint, move) {
    if (S.err) return statusHtml('');
    if (S.note === FULL || S.note === LAST) return '<span class="warn">' + esc(T(S.note)) + '</span>';
    if (hint === FULL || hint === LAST) return '<span class="warn">' + esc(T(hint)) + '</span>';
    return esc(move || hint || T(S.note || ''));
  }

  var busy = false, busyTimer = 0;
  function release() { busy = false; clearTimeout(busyTimer); S.press = null; }
  function message(title, line, note) {
    push({ id: 'message', msg: 'error', content: { title: title, line: T(line), note: T(note || ''), actions: [['back', 'Back']] }, f: { b: 0 } });
  }
  function perform(title, run) {
    if (busy) return;
    busy = true; busyTimer = setTimeout(release, 10000);
    run(function (err, meta) {
      release();
      if (!err && meta && meta.mode === 'inapp') S.hdmiInApp = true;
      if (err) message(T(title), err.message || 'The TV could not open this screen.', err.detail || '');
      render(); syncRotation();
    });
  }
  function exitHdmiInApp() {
    if (!S.hdmiInApp) return;
    S.hdmiInApp = false;
    if (FrameDevice.hideHdmiView) FrameDevice.hideHdmiView(function () { render(); syncRotation(); });
    else { render(); syncRotation(); }
  }
  function hdmiBack(k) {
    if (!S.hdmiInApp || k !== 'back') return false;
    exitHdmiInApp();
    return true;
  }
  function launch(id) {
    var a = app(id), c;
    if (!a || busy) return;
    if (S.c.home.indexOf(id) >= 0) { c = next(S.c.home.slice(), S.c.recent.slice()); c.lastApp = id; write(c, 'Last app'); }
    if (a.internal) { openLiveTv(); return; }
    S.press = id; S.lastLaunch = a.name;
    perform(a.name, function (done) { FrameDevice.launchApp(a.appId, done); });
  }
  function refreshCatalog() {
    var request, oldFocus;
    if (catalog.loading) return;
    request = ++catalog.request; catalog.loading = true; catalog.error = null;
    FrameDevice.apps(function (err, entries) {
      if (request !== catalog.request) return;
      catalog.loading = false;
      if (err) { catalog.error = err.message || T('Could not read installed apps.'); if (!catalog.loaded) ALPHA = []; render(); return; }
      oldFocus = top().id === 'apps' ? ALPHA[top().f.i] : null;
      ALPHA = [];
      entries.forEach(function (entry) {
        var id = PRIMARY.indexOf(entry.brand) >= 0 ? entry.brand : entry.appId, a;
        if (!safeId(id) || !safeId(entry.appId) || ALPHA.indexOf(id) >= 0) return;
        a = app(id);
        if (!a) { a = { id: id }; APPS.push(a); }
        if (PRIMARY.indexOf(id) >= 0) {
          var meta = PRIMARY_APPS[PRIMARY.indexOf(id)];
          a.appId = meta.appId || entry.appId; a.brand = meta.brand || entry.brand || ''; a.mark = meta.mark;
          a.name = meta.name;
        } else {
          a.appId = entry.appId; a.brand = entry.brand || ''; a.mark = !!entry.brand;
          a.name = String(entry.name).slice(0, 160);
        }
        a.nativeIcon = safeIcon(entry.icon);
        a.icon = a.nativeIcon;
        ALPHA.push(id);
      });
      if (LIVE_APP) ALPHA.push(LIVE_APP.id);
      ALPHA.sort(function (a, b) { return app(a).name.toLowerCase().localeCompare(app(b).name.toLowerCase()); });
      catalog.loaded = true; catalog.error = null; catalog.revision++;
      if (top().id === 'apps' && oldFocus && ALPHA.indexOf(oldFocus) >= 0) top().f.i = ALPHA.indexOf(oldFocus);
      norm(); render();
    });
  }

  /* ---------- Navigation targets ---------- */
  function utils() { return (alexaOn() ? liveTargets().map(function (t, i) { return 'sw' + i; }) : []).concat(['wifi', 'apps', 'settings']); }
  /* prev/next run along the apps; out goes to the controls, inn comes back (or to a per-app action). */
  function axes() { return { prev: 'left', next: 'right', out: 'up', inn: 'down' }; }
  function wifiReady() { return !!(S.c.wifiSsid && String(S.c.wifiSsid).trim()); }
  function wifiQrPayload() {
    var ssid = String(S.c.wifiSsid || '').trim(), pass = String(S.c.wifiPass || ''), sec = S.c.wifiSec === 'nopass' ? 'nopass' : 'WPA';
    function esc(s) { return s.replace(/([\\;,":])/g, '\\$1'); }
    if (sec === 'nopass' || !pass) return 'WIFI:T:nopass;S:' + esc(ssid) + ';;';
    return 'WIFI:T:' + sec + ';S:' + esc(ssid) + ';P:' + esc(pass) + ';;';
  }
  function openWifiQr() {
    if (!wifiReady()) { push({ id: 'message', msg: 'wifiSetup', f: { b: 0 } }); return; }
    push({ id: 'wifiqr', f: {} });
  }
  function utilAction(u) {
    if (/^sw\d+$/.test(u)) { if (liveTargets()[+u.slice(2)]) toggleTarget(liveTargets()[+u.slice(2)]); }
    else if (u === 'wifi') openWifiQr();
    else if (u === 'apps') openApps();
    else openSettings();
  }
  function addAppsRoute() { openEditor('home'); }
  function openSettings() { push({ id: 'settings', f: { id: S.settingsFocus } }); }
  function openAppearance(group) {
    var axis = { background: 'bg', layout: 'layout', typography: 'font', focus: 'focus', region: 'lang' }[group];
    var action = S.detailFocus[group] || (axis ? 'choice.' + axis + '.' + S.c[axis] : group === 'rotation' ? 'rotation.' + S.c.mode : group === 'alexa' ? (alexaOn() ? 'alexa.list.readings' : 'alexa.connect') : group === 'spotify' ? (spotifyOn() ? 'choice.spotifyShow.' + S.c.spotifyShow : 'spotify.connect') : group === 'kifli' ? (kifliOn() ? 'choice.kifliShow.' + S.c.kifliShow : 'kifli.connect') : group === 'bkk' ? (bkkOn() ? 'choice.bkkShow.' + S.c.bkkShow : 'bkk.connect') : group === 'livetv' ? (liveOn() ? 'livetv.open' : 'livetv.connect') : group === 'connections' ? (FA ? 'conn.alexa' : FS ? 'conn.spotify' : FC ? 'conn.calendar' : 'conn.kifli') : group === 'dateinfo' ? 'choice.holidays.' + S.c.holidays : group === 'calendar' ? (FC && FC.connected() ? 'choice.calShow.' + S.c.calShow : 'calendar.connect') : group === 'system' ? (FB && BACKUP_PAGE ? 'backup.create' : 'system.samsung') : 'wifi.edit.ssid');
    push({ id: 'appearance', group: group, f: { action: action } });
  }
  function openWifiField(field) {
    push({ id: 'wifitype', field: field, draft: field === 'ssid' ? S.c.wifiSsid : S.c.wifiPass, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  function saveWifiDraft(field, draft) {
    var c = next(S.c.home.slice(), S.c.recent.slice());
    if (field === 'ssid') c.wifiSsid = String(draft || '').slice(0, 32);
    else c.wifiPass = String(draft || '').slice(0, 63);
    if (!write(c, 'Wi‑Fi QR settings')) { S.err = 'Wi‑Fi QR settings'; return false; }
    return true;
  }
  function applyWifiSec(value) {
    var c = next(S.c.home.slice(), S.c.recent.slice());
    c.wifiSec = value === 'nopass' ? 'nopass' : 'WPA';
    if (!write(c, 'Wi‑Fi security')) S.lookError = { type: 'save', patch: { wifiSec: value }, row: 'wifiSec', transient: false };
  }
  function openMessage(key) { push({ id: 'message', msg: key, f: { b: 0 } }); }
  function openApps() {
    var e = { id: 'apps', mode: 'browse', top: 0, f: { zone: 'grid', i: Math.max(0, ALPHA.indexOf(S.appsFocus)), h: 0 } };
    push(e); refreshCatalog(); return e;
  }
  function openEditor(origin) {
    var i = ensureSel();
    clearSession();
    refreshCatalog();
    push({ id: 'editor', origin: origin, lifted: null, top: 0, otherReturn: { id: otherList()[0] || null, index: 0, top: 0 }, menu: false, f: { zone: S.c.home.length ? 'home' : 'add', i: Math.max(0, i), h: 1, j: 0, m: 0 } });
  }
  function openWallpaper() {
    var i = wallIndex(S.c.wall);
    S.err = null; S.wallError = null;
    push({ id: 'wallpaper', i: i, top: clamp(i - 2, 0, Math.max(0, WALLS.length - WALL_VISIBLE)), f: { zone: 'photo' },
      previewTimer: 0, previewDue: null, applyPending: null, failedId: null, failedApply: false, retryBundle: null });
  }
  function isSettingsDetail(t) { return t.id === 'appearance' || t.id === 'wallpaper'; }

  var V = {};

  /* ---------- Home (browse) ---------- */
  V.home = {
    key: function (t, k) {
      var f = t.f, h = S.c.home, U = utils(), x = axes(), i = ensureSel();
      if (hdmiBack(k)) return;
      if (S.gridEdit) { gridKey(k); return; }
      if (f.zone === 'music') {
        if (!musicVisible()) f.zone = kifliVisible() ? 'kifli' : 'apps';
        else {
          if (k === 'ok') openNowPlaying();
          else if (k === 'right') { if (kifliVisible()) f.zone = 'kifli'; else { f.zone = 'util'; f.u = 0; } }
          else if (k === 'down' || k === 'back') f.zone = 'apps';
          return;
        }
      }
      if (f.zone === 'kifli') {
        if (!kifliVisible()) f.zone = 'apps';
        else {
          if (k === 'ok') openKifli();
          else if (k === 'right') { f.zone = 'util'; f.u = 0; }
          else if (k === 'left' && musicVisible()) f.zone = 'music';
          else if (k === 'down' || k === 'back') f.zone = 'apps';
          return;
        }
      }
      if (f.zone === 'util') {
        f.u = clamp(f.u, 0, U.length - 1);
        if (k === x.prev && f.u > 0) f.u--;
        else if (k === x.prev && (kifliVisible() || musicVisible())) f.zone = kifliVisible() ? 'kifli' : 'music';
        else if (k === x.next && f.u < U.length - 1) f.u++;
        else if (k === x.inn || k === 'back') f.zone = 'apps';
        else if (k === 'ok') { S.lastUtil = f.u; utilAction(U[f.u]); return; }
        S.lastUtil = f.u;
        return;
      }
      /* The caption's widgets, bottom up: departures, the calendar, the weather; Up from the apps walks
         them, then the top row; Down walks back. */
      var cz = capZones(), ci = cz.indexOf(f.zone);
      if (CAP_OPEN[f.zone]) {
        if (ci < 0) f.zone = 'apps';
        else {
          if (k === 'ok') CAP_OPEN[f.zone]();
          else if (gridOn() && (k === 'up' || k === 'down' || k === 'left' || k === 'right')) {
            var to = capMove(f.zone, k);
            if (to === 'util') { f.zone = 'util'; f.u = clamp(S.lastUtil, 0, U.length - 1); } else if (to) f.zone = to;
          }
          else if (k === x.out && ci + 1 < cz.length) f.zone = cz[ci + 1];
          else if (k === x.out) { f.zone = 'util'; f.u = clamp(S.lastUtil, 0, U.length - 1); }
          else if (k === x.inn) f.zone = ci > 0 ? cz[ci - 1] : 'apps';
          else if (k === 'back') f.zone = 'apps';
          return;
        }
      }
      f.zone = 'apps';
      if (k === x.out && cz.length && gridOn()) f.zone = capMove('apps', 'up') || cz[0];
      else if (k === x.out && cz.length) f.zone = cz[0];
      else if (k === x.out) { f.zone = 'util'; f.u = clamp(S.lastUtil, 0, U.length - 1); }
      else if (k === 'back') openMessage('leave');
      else if (!h.length) { if (k === 'ok') addAppsRoute(); }
      else if (k === x.prev && i > 0) setSel(h[i - 1]);
      else if (k === x.next && i < h.length - 1) setSel(h[i + 1]);
      else if (k === 'ok') launch(S.sel);
    },
    point: function (t, z, i) {
      if (z === 'music') { t.f.zone = 'music'; openNowPlaying(); return; }
      if (z === 'kifli') { t.f.zone = 'kifli'; openKifli(); return; }
      if (z === 'weather') { t.f.zone = 'weather'; openWeather(); return; }
      if (z === 'transit') { t.f.zone = 'transit'; openTransit(); return; }
      if (z === 'calendar') { t.f.zone = 'calendar'; openCalMonth(); return; }
      if (z === 'util') { t.f.zone = 'util'; t.f.u = i; S.lastUtil = i; }
      else if (z === 'app') { t.f.zone = 'apps'; setSel(S.c.home[i]); }
      else if (z === 'empty') t.f.zone = 'apps';
      else return;
      this.key(t, 'ok');
    }
  };
  /* ---------- Wallpaper child: focus previews, activation applies ---------- */
  function cancelWallpaperTimer(t) {
    clearTimeout(t.previewTimer); t.previewTimer = 0; t.previewDue = null;
  }
  function failWallpaper(t, id, apply, bundle) {
    t.applyPending = null; t.failedId = id; t.failedApply = apply; t.retryBundle = bundle || null;
    restoreLook();
    if (!bundle) S.wallError = id;
  }
  function applyWallpaper(t, prepared) {
    var w = WALLS[t.i], c, bundle = prepared || S.previewBundle;
    if (!prepared && (S.wallPending || t.previewDue || S.wallShown !== w.id || S.wallError)) {
      t.applyPending = w.id;
      if (t.previewDue || S.wallPending !== w.id) { cancelWallpaperTimer(t); loadWallpaperPreview(t); }
      return;
    }
    t.applyPending = null;
    if (w.id === S.c.wall) { S.err = null; t.failedId = null; t.failedApply = false; t.retryBundle = null; return; }
    if (!bundle || bundle.key !== bundleKey({ wall: w.id, material: S.c.material })) { t.applyPending = w.id; loadWallpaperPreview(t); return; }
    c = next(S.c.home.slice(), S.c.recent.slice()); c.wall = w.id;
    if (!write(c, 'Wallpaper ' + w.name)) { failWallpaper(t, w.id, true, bundle); return; }
    installBundle(bundle, c); committedBundle = bundle; S.previewBundle = null;
    t.failedId = null; t.failedApply = false; t.retryBundle = null;
  }
  function loadWallpaperPreview(t) {
    var id = WALLS[t.i].id;
    cancelWallpaperTimer(t);
    showWall(id, function (ok) {
      if (top() !== t || WALLS[t.i].id !== id) return;
      if (!ok) failWallpaper(t, id, t.applyPending === id, null);
      else if (t.applyPending === id) applyWallpaper(t);
      render(); syncRotation();
    });
  }
  function previewWallpaper(t, index, apply, immediate) {
    var id, target;
    cancelWallpaperTimer(t); cancelLook();
    t.i = index; t.f.zone = 'photo'; id = WALLS[index].id;
    t.applyPending = apply ? id : null; t.failedId = null; t.failedApply = false; t.retryBundle = null;
    S.err = null; S.wallError = null;
    if (id === S.c.wall && committedBundle) {
      installBundle(committedBundle, S.c); S.previewBundle = null;
      if (apply) applyWallpaper(t);
      return;
    }
    if (S.wallShown === id && S.previewBundle && S.previewBundle.key === bundleKey({ wall: id, material: S.c.material })) {
      if (apply) applyWallpaper(t);
      return;
    }
    if (apply || immediate) { loadWallpaperPreview(t); return; }
    target = lookOf(S.c); target.wall = id;
    S.pending = { patch: { wall: id }, target: target, row: 'bg', preview: true, transient: false, deferred: true };
    t.previewDue = id;
    t.previewTimer = setTimeout(function () { if (top() === t && WALLS[t.i].id === id) loadWallpaperPreview(t); }, WALL_DELAY);
  }
  function retryWallpaper(t) {
    var apply = t.failedApply, bundle = t.retryBundle;
    t.f.zone = 'photo';
    if (bundle && apply) applyWallpaper(t, bundle);
    else previewWallpaper(t, t.i, apply, true);
  }
  function closeWallpaper(t) {
    cancelWallpaperTimer(t); t.applyPending = null; S.err = null; pop(); restoreLook();
    if (top().id === 'appearance' && top().group === 'background') detailFocus(top(), { action: 'background.wallpaper' }, 0);
  }
  V.wallpaper = {
    norm: function (t) {
      t.i = clamp(t.i, 0, WALLS.length - 1);
      if (t.f.zone === 'retry' && !t.failedId) t.f.zone = 'photo';
      if (t.i < t.top) t.top = t.i;
      if (t.i >= t.top + WALL_VISIBLE) t.top = t.i - WALL_VISIBLE + 1;
      t.top = clamp(t.top, 0, Math.max(0, WALLS.length - WALL_VISIBLE));
    },
    key: function (t, k) {
      if (k === 'back') { closeWallpaper(t); return; }
      if (t.f.zone === 'back') {
        if (k === 'ok') closeWallpaper(t);
        else if (k === 'down' || k === 'right') t.f.zone = 'photo';
        return;
      }
      if (t.f.zone === 'retry') {
        if (k === 'ok') retryWallpaper(t);
        else if (k === 'up' || k === 'left') t.f.zone = 'photo';
        return;
      }
      /* Metro's row of cards: Left and Right browse too (0.80.43). */
      if (metroOn() && k === 'left' && t.i > 0) { previewWallpaper(t, t.i - 1, false); return; }
      if (metroOn() && k === 'right' && t.i < WALLS.length - 1 && !t.failedId) { previewWallpaper(t, t.i + 1, false); return; }
      if (k === 'left' || k === 'up' && t.i === 0) { t.f.zone = 'back'; t.applyPending = null; }
      else if (k === 'up' && t.i > 0) previewWallpaper(t, t.i - 1, false);
      else if (k === 'down' && t.i < WALLS.length - 1) previewWallpaper(t, t.i + 1, false);
      else if ((k === 'right' || k === 'down') && t.failedId) t.f.zone = 'retry';
      else if (k === 'ok') { if (t.retryBundle) applyWallpaper(t, t.retryBundle); else applyWallpaper(t); }
    },
    point: function (t, z, i) {
      if (z === 'wall-back') closeWallpaper(t);
      else if (z === 'wall-retry') retryWallpaper(t);
      else if (z === 'wall-choice' && i >= 0 && i < WALLS.length) {
        if (i === t.i) { t.f.zone = 'photo'; this.key(t, 'ok'); }
        else previewWallpaper(t, i, true);
      }
    }
  };

  /* ---------- Installed apps ---------- */
  function appsItems() { return catalog.error ? [] : ALPHA; }
  function appsHead() { return catalog.error ? [['retry', T('Try again'), '', '']] : [['editor', T('Apps on Home'), '', 'home']]; }
  V.apps = {
    sheet: true,
    norm: function (t) {
      var n = appsItems().length;
      t.f.i = clamp(t.f.i, 0, Math.max(0, n - 1));
      if (!n) t.f.zone = 'head';
    },
    key: function (t, k) {
      var f = t.f, items = appsItems(), n = items.length, col = f.i % COLS, row = Math.floor(f.i / COLS);
      if (k === 'back') { pop(); return; }
      if (f.zone === 'head') {
        if (k === 'down' && n) f.zone = 'grid';
        else if (k === 'ok') { if (catalog.error) refreshCatalog(); else openEditor('apps'); }
        return;
      }
      if (k === 'left' && col > 0) f.i--;
      else if (k === 'right' && col < COLS - 1 && f.i < n - 1) f.i++;
      else if (k === 'down' && row < Math.ceil(n / COLS) - 1) f.i = Math.min(f.i + COLS, n - 1);
      else if (k === 'up') { if (row > 0) f.i -= COLS; else f.zone = 'head'; }
      else if (k === 'ok' && n) launch(items[f.i]);
      S.appsFocus = items[f.i] || null;
    },
    point: function (t, z, i) { if (z === 'grid') { t.f.zone = 'grid'; t.f.i = i; } else if (z === 'head') t.f.zone = 'head'; else return; this.key(t, 'ok'); }
  };

  /* ---------- B: two-zone Home editor ---------- */
  function otherGroups() {
    var rec = S.c.recent.filter(function (id) { return !onHome(id) && app(id); });
    return { recent: rec, rest: ALPHA.filter(function (id) { return !onHome(id) && rec.indexOf(id) < 0; }) };
  }
  function otherList() { var o = otherGroups(); return o.recent.concat(o.rest); }
  /* Where Home starts to scroll: as many apps as the current dock shows at once (seven in the Modern
     dock, five in the Dock …); with no more apps than that the line is not shown at all. */
  function editorCut() { return Math.max(1, dockGeom(S.c.home.length).vis); }
  function editorHomeY(i) { return i * ED_ROW + (i >= editorCut() ? 24 : 0); }
  function editorOtherY(j) {
    var o = otherGroups();
    return j * ED_ROW + (o.recent.length ? ED_SEP : 0) + (o.recent.length && j >= o.recent.length ? ED_SEP : 0);
  }
  function rememberOther(t) {
    var list = otherList();
    t.otherReturn = { id: list[t.f.j] || null, index: t.f.j, top: t.top };
  }
  function returnOther(t) {
    var list = otherList(), memory = t.otherReturn, i = memory ? list.indexOf(memory.id) : -1;
    t.f.zone = 'other';
    t.f.j = i >= 0 ? i : clamp(memory ? memory.index : 0, 0, Math.max(0, list.length - 1));
    if (memory) t.top = memory.top;
  }
  function nearestHome(t, count) {
    var target = editorOtherY(t.f.j) - t.top + 36, best = 0, distance = Infinity, i, d;
    for (i = 0; i < count; i++) {
      d = Math.abs(editorHomeY(i) + 36 - target);
      if (d < distance) { best = i; distance = d; }
    }
    return best;
  }
  /* Apps on Home (0.46). The Home apps in a row, in the order the dock shows them; OK on one opens a small
     menu (Move, Remove from Home). Move: Left and Right carry it, OK places it, Back puts it back. Below,
     the installed apps that are not on Home (recently removed first); OK adds one. Undo and Done above;
     what happened, or what the keys do, on the line at the bottom. */
  var ED = { tw: 176, th: 176, gap: 14, x: 112, y: 284, cols: 6, aw: 268, ah: 104, agap: 18, ay: 578, arow: 122, avis: 3 };
  function edHomeX(i, n) { return ED.x + i * (ED.tw + ED.gap) + (n > editorCut() && i >= editorCut() ? 24 : 0); }
  function edMenuItems(t) { var H = S.c.home; return [{ id: 'move', label: T('Move') }, { id: 'remove', label: T(H.length <= 1 ? LAST : 'Remove from Home') }]; }
  V.editor = {
    sheet: true,
    norm: function (t) {
      var f = t.f, nh = (t.lifted ? t.lifted.order : S.c.home).length, no = otherList().length;
      f.i = clamp(f.i || 0, 0, Math.max(0, nh - 1));
      f.j = clamp(f.j || 0, 0, Math.max(0, no - 1));
      if (f.zone === 'home' && !nh) f.zone = no ? 'add' : 'head';
      if (f.zone === 'add' && !no) { f.zone = nh ? 'home' : 'head'; t.menu = false; }
      if (f.zone !== 'home') t.menu = false;
    },
    key: function (t, k) {
      var f = t.f, H = t.lifted ? t.lifted.order : S.c.home, O = otherList(), nh = H.length, no = O.length, d, tmp, items;
      if (t.lifted) {
        d = k === 'left' ? -1 : k === 'right' ? 1 : 0;
        if (d && f.i + d >= 0 && f.i + d < nh) { tmp = H[f.i + d]; H[f.i + d] = H[f.i]; H[f.i] = tmp; f.i += d; S.err = null; }
        else if (k === 'ok') editorPlace(t);
        else if (k === 'back') { f.i = t.lifted.from; t.lifted = null; S.err = null; }
        return;
      }
      if (t.menu) {
        items = edMenuItems(t);
        if (k === 'up' && f.m > 0) f.m--;
        else if (k === 'down' && f.m < items.length - 1) f.m++;
        else if (k === 'back' || k === 'left') t.menu = false;
        else if (k === 'ok') {
          begin();
          if (items[f.m].id === 'move') { t.menu = false; t.lifted = { id: H[f.i], from: f.i, order: H.slice(), snap: snap() }; }
          else editorRemove(t, H[f.i]);
        }
        return;
      }
      if (k === 'back') { closeEditor(t); return; }
      if (f.zone === 'head') {
        if (k === 'left' && f.h > 0) f.h--;
        else if (k === 'right' && f.h < 1) f.h++;
        else if (k === 'right' && metroOn()) pivotTo(t, 1);
        else if (k === 'down') f.zone = nh ? 'home' : no ? 'add' : 'head';
        else if (k === 'ok') { begin(); if (f.h === 0) undoLast(null); else closeEditor(t); }
      } else if (f.zone === 'home') {
        if (k === 'left' && f.i > 0) f.i--;
        else if (k === 'right' && f.i < nh - 1) f.i++;
        else if (k === 'right' && metroOn()) pivotTo(t, 1);
        else if (k === 'down' && no) { f.zone = 'add'; f.j = clamp(Math.round((edHomeX(f.i, nh) - ED.x) / (ED.aw + ED.agap)) + (t.top || 0) * ED.cols, 0, no - 1); }
        else if (k === 'ok' && nh) { t.menu = true; f.m = 0; }
      } else {
        if (k === 'left' && f.j % ED.cols > 0) f.j--;
        else if (k === 'right' && f.j % ED.cols < ED.cols - 1 && f.j < no - 1) f.j++;
        else if (k === 'down' && f.j + ED.cols < no) f.j += ED.cols;
        else if (k === 'down' && Math.floor(f.j / ED.cols) < Math.floor((no - 1) / ED.cols)) f.j = no - 1;
        else if (k === 'up' && f.j >= ED.cols) f.j -= ED.cols;
        else if (k === 'up' && nh) { f.zone = 'home'; f.i = clamp(Math.round((f.j % ED.cols) * (ED.aw + ED.agap) / (ED.tw + ED.gap)), 0, Math.max(0, nh - 1)); }
        else if (k === 'ok') { begin(); editorAdd(t, O[f.j]); }
      }
    },
    point: function (t, z, i) {
      if (t.lifted) { if (z === 'tile' && i === t.f.i) this.key(t, 'ok'); return; }
      if (z === 'tile') { t.menu = false; t.f.zone = 'home'; t.f.i = i; this.key(t, 'ok'); return; }
      if (z === 'menu' && t.menu) { t.f.m = i; this.key(t, 'ok'); return; }
      t.menu = false;
      if (z === 'add') { t.f.zone = 'add'; t.f.j = i; }
      else if (z === 'head') { t.f.zone = 'head'; t.f.h = i; }
      else return;
      this.key(t, 'ok');
    }
  };
  /* Focus follows the app: removed, it is focused among the apps to add (OK puts it back where it was);
     added, it is focused on Home. A refused or failed removal keeps the menu open on Remove, so OK tries again. */
  function editorRemove(t, id) {
    if (!homeRemove(id)) return;
    t.menu = false; t.f.zone = 'add'; t.f.j = Math.max(0, otherList().indexOf(id));
    S.note = T('{0} is in Recently removed. OK puts it back.', app(id).name);
  }
  function editorAdd(t, id) {
    if (!homeAdd(id)) return;
    t.f.zone = 'home'; t.f.i = S.c.home.indexOf(id); t.menu = false;
    S.note = T('{0} is on Home, position {1}.', app(id).name, t.f.i + 1);
  }
  function editorPlace(t) {
    var L = t.lifted;
    begin();
    if (same(L.order, S.c.home)) { t.lifted = null; return; }
    if (!homeMove(L.order.slice(), L.id, L.snap)) return;
    t.lifted = null;
    S.note = T('{0} moved to position {1}.', app(L.id).name, t.f.i + 1);
  }
  function closeEditor() { clearSession(); pop(); }

  /* ---------- Settings, Layout and messages ---------- */
  function mode() { for (var i = 0; i < MODES.length; i++) if (MODES[i].id === S.c.mode) return MODES[i]; return MODES[0]; }
  function settingsRows() {
    var n = S.c.home.length;
    return [{ id: 'background', icon: 'art', label: T('Background'), value: S.c.bg === 'photo' ? T(wall(S.c.wall).name) : T(VALUE_NAMES[S.c.bg]) },
      { id: 'layout', icon: 'layout', label: T('Layout'), value: T(S.c.dockStyle === 'tiles' ? 'Tiles' : S.c.dockStyle === 'modern' ? 'Modern dock' : 'Dock') + (S.c.topStyle === 'bar' ? ', ' + T('Top dock') : '') },
      { id: 'typography', icon: 'type', label: T('Style'), value: FONTS[S.c.font].name + ' · ' + T(VALUE_NAMES[S.c.focus]) },
      { id: 'editor', icon: 'apps', label: T('Apps on Home'), value: T(n === 1 ? '{0} app' : '{0} apps', n) },
      { id: 'wifiqr', icon: 'wifiqr', label: T('Wifi QR code'), value: wifiReady() ? S.c.wifiSsid : T('Not set') },
      { id: 'region', icon: 'clock', label: T('Date and time'), value: T(PREF_NAMES[S.c.clock]) + (S.c.clockPos === 'corner' ? '' : ', ' + T(PREF_NAMES[S.c.clockPos])) },
      /* Two languages: OK on the tile switches between them, no page needed. */
      { id: 'lang', icon: 'lang', label: T('Language'), value: PREF_NAMES[S.c.lang], toggle: true }
    ].concat(FA || FS || FC || FK || FT ? [{ id: 'connections', icon: 'alexa', label: T('Connections'), value: connectionsSummary() }] : []).concat([
      { id: 'system', icon: 'home', label: T('System'), value: FB && BACKUP_PAGE ? T('Backup, ' + SYS_HOME) : T(SYS_HOME) }]);
  }
  function settingsIds() { return settingsRows().map(function (r) { return r.id; }); }
  /* Three columns of three equal cards. */
  var SETTINGS_GROUPS = [{ id: 'personal', label: 'Personalization', ids: ['background', 'layout', 'typography'] },
    { id: 'home', label: 'Home and time', ids: ['editor', 'wifiqr', 'region'] },
    { id: 'system', label: 'System', ids: ['lang', 'connections', 'system'] }];
  function settingsGroups() {
    var have = settingsIds();
    return SETTINGS_GROUPS.map(function (g) { return { id: g.id, label: g.label, ids: g.ids.filter(function (id) { return have.indexOf(id) >= 0; }) }; }).filter(function (g) { return g.ids.length; });
  }
  function settingsLayout() { return settingsGroups().map(function (g) { return g.ids; }); }
  var SETTINGS_COLS = 4;
  function settingsCols() { return settingsIds().length > 8 ? 3 : SETTINGS_COLS; }
  /* Metro look (Settings → Style → Settings look): the same groups as live tiles of three sizes on a
     two-column grid per group: [column, row, width, height]. The remote moves to the nearest tile in
     the pressed direction across all groups. */
  var METRO_TILES = { background: [0, 0, 2, 2], layout: [0, 2, 1, 1], typography: [1, 2, 1, 1], editor: [0, 0, 2, 1], wifiqr: [0, 1, 2, 1], region: [0, 2, 2, 1],
    lang: [0, 0, 1, 1], system: [1, 0, 1, 1], connections: [0, 1, 2, 2] };
  var METRO_TINT = { layout: '157,184,232', typography: '231,179,200', editor: '159,208,207', wifiqr: '232,184,150', region: '196,178,230', lang: '169,211,184', system: '227,163,160', connections: '170,188,214' };
  /* Settings have only the Metro look since 0.80.52; the Original look and its choice in Style are gone. */
  function metroOn() { return true; }
  function metroRects() {
    var out = {};
    settingsGroups().forEach(function (g, gi) { g.ids.forEach(function (id) { var m = METRO_TILES[id] || [0, 0, 1, 1]; out[id] = { x: gi * 3 + m[0], y: m[1], w: m[2], h: m[3] }; }); });
    return out;
  }
  function metroMove(id, k) {
    var R = metroRects(), a = R[id], best = null, bestScore = 1e9;
    if (!a) return id;
    Object.keys(R).forEach(function (other) {
      var b = R[other], gap, over, score;
      if (other === id) return;
      if (k === 'right') gap = b.x - (a.x + a.w); else if (k === 'left') gap = a.x - (b.x + b.w); else if (k === 'down') gap = b.y - (a.y + a.h); else gap = a.y - (b.y + b.h);
      if (gap < 0) return;
      over = k === 'left' || k === 'right' ? Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) : Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      score = gap * 10 + (over > 0 ? 0 : 100) + Math.abs((k === 'left' || k === 'right' ? (b.y + b.h / 2) - (a.y + a.h / 2) : (b.x + b.w / 2) - (a.x + a.w / 2)));
      if (score < bestScore) { bestScore = score; best = other; }
    });
    return best || id;
  }
  V.settings = {
    sheet: true,
    norm: function (t) { var ids = settingsIds(); if (ids.indexOf(t.f.id) < 0) t.f.id = ids[0]; },
    key: function (t, k) {
      if (metroOn() && (k === 'up' || k === 'down' || k === 'left' || k === 'right')) { t.f.id = S.settingsFocus = metroMove(t.f.id, k); return; }
      /* Three columns: Up/Down move within a column, Left/Right to the same place in the next one. */
      var cols = settingsLayout(), c = 0, r = 0, id = t.f.id;
      cols.forEach(function (ids, ci) { var ri = ids.indexOf(id); if (ri >= 0) { c = ci; r = ri; } });
      if (k === 'up' && r > 0) id = cols[c][r - 1];
      else if (k === 'down' && r < cols[c].length - 1) id = cols[c][r + 1];
      else if (k === 'left' && c > 0) id = cols[c - 1][Math.min(r, cols[c - 1].length - 1)];
      else if (k === 'right' && c < cols.length - 1) id = cols[c + 1][Math.min(r, cols[c + 1].length - 1)];
      else if (k === 'back') { pop(); return; }
      t.f.id = id; S.settingsFocus = id;
      if (k === 'ok') settingsOk(id);
    },
    point: function (t, z, i, id) { if (z === 'row' && id) { t.f.id = id; this.key(t, 'ok'); } }
  };
  function settingsOk(id) {
    if (id === 'lang') { applyPref('lang', S.c.lang === 'hu' ? 'en' : 'hu'); return; }
    if (id === 'focus') id = 'typography';
    if (id === 'editor') openEditor('settings');
    else if (id === 'system') openAppearance('system');
    else openAppearance(id);
  }
  /* Metro look: pages of one Settings group sit side by side as a pivot; Left and Right on a row move to
     the page before or after, in the order the tiles read (System sits above Connections). Pages opened
     from another page (Rotation, Alexa, Calendar …) stand alone. */
  var pivotSlide = { dir: '', n: 0, until: 0 };
  /* Short page names for the pivot strip (the page titles can be longer). */
  var PIVOT_NAMES = { editor: 'Apps on Home', wifiqr: 'Wi‑Fi QR', region: 'Date and time', keys: 'Remote buttons' };
  /* A Settings page's name; in the phone app (LIVE_ONLY) Live TV's page is its only one: Settings. */
  function detailName(g) { return T(LIVE_ONLY && g === 'livetv' ? 'Settings' : DETAIL_NAMES[g]); }
  function pivotName(id) { return LIVE_ONLY && id === 'livetv' ? detailName(id) : T(PIVOT_NAMES[id] || DETAIL_NAMES[id]); }
  var METRO_PIVOTS = [['background', 'layout', 'typography'], ['editor', 'wifiqr', 'region'], ['system', 'connections'], ['alexa', 'spotify', 'calendar', 'bkk', 'livetv', 'kifli', 'keys']];
  /* The pages of Connections in the order of its rows (0.80.51; Kifli came before BKK and Live TV), with Remote buttons last:
     a list page of its own (alexalist, mode keys), which pivotTo opens and leaves like the others. */
  function pivotHere(t) { return t.id === 'editor' ? 'editor' : t.id === 'alexalist' && t.mode === 'keys' ? 'keys' : t.group === 'focus' ? 'typography' : t.group; }
  function pivotAvailable(id) { return id === 'connections' ? !!(FA || FS || FC || FK || FT || FI) : id === 'livetv' ? !!FI : id === 'kifli' ? !!FK : id === 'bkk' ? !!FT : id === 'alexa' ? !!FA : id === 'spotify' ? !!FS : id === 'calendar' ? !!FC : true; }
  function pivotOf(group) { var g = group === 'focus' ? 'typography' : group, out = [g]; if (LIVE_ONLY) return out; METRO_PIVOTS.forEach(function (p) { if (p.indexOf(g) >= 0) out = p.filter(pivotAvailable); }); return out; }
  function pivotTo(t, dir) {
    var here = pivotHere(t), list = pivotOf(here), to = list[list.indexOf(here) + dir], below;
    if (!to) return false;
    if (t.id === 'editor') closeEditor(t); else { cancelLook(); S.err = null; pop(); }
    below = top();
    if (below && below.id === 'settings') { below.f.id = to; S.settingsFocus = to; }
    /* Alexa · Spotify · Calendar: back on Connections, the row of the page you ended on is focused. */
    if (below && below.id === 'appearance' && below.group === 'connections') { below.f.action = to === 'keys' ? 'alexa.list.keys' : 'conn.' + to; S.detailFocus.connections = below.f.action; }
    if (to === 'editor') openEditor('settings'); else if (to === 'keys') openAlexaList('keys'); else openAppearance(to);
    /* The rows of the new page slide a little from the side moved towards; the pivot header stays and
       only its highlight and underline move (renderPivotHead). */
    pivotSlide = { dir: dir > 0 ? 'next' : 'prev', n: (pivotSlide.n || 0) + 1, until: Date.now() + 400 };
    return true;
  }
  /* Metro look: one pivot header for every Settings page and Apps on Home. It stays in place while you
     move along a pivot, so the names do not jump: the current name brightens and the underline slides to
     it. Above it, on Apps on Home, a SETTINGS label in the place where the Back row is on the other pages. */
  var pivotHead = null;
  function renderPivotHead(t) {
    var cur = null, list, key, strip, items, bar, el, i, at = null, view, wide, shift, mask;
    if (!pivotHead) {
      pivotHead = document.createElement('div'); pivotHead.className = 'pivot-head'; pivotHead.setAttribute('aria-hidden', 'true');
      pivotHead.innerHTML = '<span class="pivot-label"></span><span class="pivot-strip"></span>';
      stage.appendChild(pivotHead);
    }
    if (metroOn() && t.id === 'editor') cur = 'editor';
    else if (metroOn() && t.id === 'appearance') cur = t.group === 'focus' ? 'typography' : t.group;
    else if (metroOn() && t.id === 'wallpaper') cur = 'background';
    else if (metroOn() && t.id === 'alexalist' && t.mode === 'keys') cur = 'keys';
    if (!cur) { pivotHead.className = 'pivot-head'; pivotHead._key = ''; return; }
    list = pivotOf(cur); key = list.join('|') + '|' + S.c.lang;
    strip = pivotHead.lastChild;
    pivotHead.firstChild.textContent = t.id === 'editor' ? T('Settings') : cur === 'keys' ? T('Connections') : '';
    if (pivotHead._key !== key) {
      pivotHead._key = key;
      strip.innerHTML = list.map(function (id) { return '<span class="pivot-item" data-id="' + id + '">' + esc(pivotName(id)) + '</span>'; }).join('') + '<i class="pivot-bar"></i>';
      strip.className = 'pivot-strip is-fresh';
    } else strip.className = 'pivot-strip';
    items = strip.querySelectorAll('.pivot-item'); bar = strip.querySelector('.pivot-bar');
    for (i = 0; i < items.length; i++) {
      el = items[i];
      el.className = 'pivot-item' + (el.getAttribute('data-id') === cur ? ' is-current' : '');
      if (el.getAttribute('data-id') === cur) { bar.style.transform = 'translate3d(' + (el.offsetLeft + 4) + 'px,0,0)'; at = el; }
    }
    /* A strip wider than the screen moves so the current page shows, and fades where more is out of sight
       (0.80.41). */
    view = 1920 - 132 - 60; wide = strip.scrollWidth; shift = 0;
    if (at && wide > view) shift = clamp(at.offsetLeft + at.offsetWidth - view + 160, 0, wide - view);
    strip.style.transform = shift ? 'translate3d(' + (-shift) + 'px,0,0)' : '';
    mask = wide > view ? 'linear-gradient(90deg,' + (shift > 0 ? 'transparent ' + shift + 'px,#000 ' + (shift + 140) + 'px,' : '#000 0,') + (wide - shift > view + 1 ? '#000 ' + (shift + view - 160) + 'px,transparent ' + (shift + view) + 'px' : '#000 100%') + ')' : '';
    strip.style.webkitMaskImage = mask; strip.style.maskImage = mask;
    pivotHead.className = 'pivot-head is-on' + (t.id === 'editor' || cur === 'keys' ? ' has-label' : '');
  }
  var DETAIL_NAMES = { editor: 'Apps on Home', calendar: 'Calendar', background: 'Background', layout: 'Layout', typography: 'Style', focus: 'Style', rotation: 'Rotation', region: 'Date and time', wifiqr: 'Wifi QR code settings', alexa: 'Alexa', spotify: 'Spotify', kifli: 'Kifli', bkk: 'BKK departures', livetv: 'Live TV', connections: 'Connections', dateinfo: 'Date details', system: 'System' };
  var PARENT = { rotation: 'background', alexa: 'connections', spotify: 'connections', kifli: 'connections', bkk: 'connections', livetv: 'connections', calendar: 'connections', dateinfo: 'region' };
  function backLabel(t) { return LIVE_ONLY ? T('Live TV') : T(PARENT[t.group] ? DETAIL_NAMES[PARENT[t.group]] : 'Settings'); }
  function choice(axis, value, disabled) {
    return { action: axis === 'mode' ? 'rotation.' + value : axis === 'wifiSec' ? 'wifi.sec.' + value : 'choice.' + axis + '.' + value, axis: axis, value: value, disabled: !!disabled,
      label: axis === 'font' ? FONTS[value].name : axis === 'mode' ? T(MODES.filter(function (m) { return m.id === value; })[0].name) : axis === 'wifiSec' ? (value === 'nopass' ? T('Open network') : 'WPA/WPA2') : PREF_VALUES[axis] ? T(PREF_NAMES[value]) : value === 'both' ? T('Both') : T(VALUE_NAMES[value]) };
  }
  function detailSections(t) {
    var flat = S.c.bg !== 'photo', inactive = !materialApplies();
    function options(axis, values, disabled) { return values.map(function (value) { return choice(axis, value, disabled); }); }
    if (t.group === 'background') return [
      { id: 'bg', title: T('Background type'), items: options('bg', ['photo', 'dark']) },
      { id: 'wall', title: T('Wallpaper'), items: [{ action: 'background.wallpaper', label: T(wall(S.c.wall).name), thumbnail: true, disabled: flat }]
        .concat(FCW ? [{ action: 'background.custom', label: T('Picture from phone'), phone: true }] : []) },
      { id: 'rotation', title: T('Rotation'), items: [{ action: 'background.rotation', label: T(mode().name), disabled: flat }], reason: flat ? T('Choose Photo to use wallpaper and rotation.') : '' }
    ];
    if (t.group === 'layout') return [
      { id: 'layout', group: T('Bottom bar: apps'), title: T('Layout'), horizontal: true, items: options('layoutView', PREF_VALUES.layoutView) },
      { id: 'apps', title: T('App display'), horizontal: true, items: options('apps', ['text', 'icons', 'both']) },
      { id: 'iconStyle', title: T('Icon style'), horizontal: true, items: options('iconStyle', ['color', 'minimal']) },
      /* The top bar is always the Dock bar (0.57.11): the separate glass widgets were dropped. */
      { id: 'controls', group: T('Top bar: widgets and controls'), title: T('Wi‑Fi, All apps and Settings'), horizontal: true, items: options('controls', ['text', 'icons', 'both']) }
    ].concat(FA ? [{ id: 'switchStyle', title: T('Alexa switches'), horizontal: true, items: options('switchStyle', ['text', 'icons', 'both']) }] : []).concat([
      { id: 'homeLayout', group: T('Between the bars: clock and widgets'), title: T('Arrangement'), horizontal: true, items: options('homeLayout', PREF_VALUES.homeLayout) }
    ]).concat(S.c.homeLayout === 'custom' ? [{ id: 'homeArrange', title: '', items: [{ action: 'home.arrange', label: T('Arrange Home'), description: T('Move the clock, the date and weather, the calendar and the departures on a 7 × 5 grid') },
      { action: 'home.widths', label: T('Default widths'), description: widthsSet() ? T('The calendar and the departures back to their own width') : T('The calendar and the departures have their own width'), disabled: !widthsSet() }] }] : []);
    function focusSections() { return [
      { id: 'focus', title: T('Focus style'), horizontal: true, items: options('focus', ['type', 'glass']) },
      { id: 'material', title: T('Material'), horizontal: true, items: options('material', ['soft', 'frost', 'tint'], inactive),
        reason: inactive ? T('Materials are available with a Photo background.') : '' }
    ]; }
    if (t.group === 'typography' || t.group === 'focus') return [{ id: 'clockStyle', title: T('Clock style'), horizontal: true, items: options('clockStyle', PREF_VALUES.clockStyle) },
      { id: 'font', title: T('Font'), items: options('font', LOOK_VALUES.font) }].concat(focusSections());
    if (t.group === 'rotation') return [{ id: 'mode', title: '', items: options('mode', MODES.map(function (m) { return m.id; }), flat),
      reason: flat ? T('Choose Photo in Background to use rotation.') : T('Timed changes pause while Settings or another panel is open.') }];
    if (t.group === 'region') return [
      { id: 'clock', title: T('Time format'), horizontal: true, items: options('clock', PREF_VALUES.clock) },
      { id: 'date', title: T('Date'), horizontal: true, items: options('date', PREF_VALUES.date) },
      { id: 'clockPos', title: T('Clock'), horizontal: true, items: options('clockPos', PREF_VALUES.clockPos) },
      { id: 'seconds', title: T('Seconds'), horizontal: true, items: options('seconds', PREF_VALUES.seconds) },
      { id: 'weather', title: T('Weather') + ' · ' + WEATHER_PLACE.name, horizontal: true, items: options('weather', PREF_VALUES.weather) },
      { id: 'dateinfo', title: '', items: [{ action: 'region.dateinfo', label: T('Date details'), description: dateInfoSummary() }] }
    ];
    if (t.group === 'system') return [
      { id: 'backup', items: FB && BACKUP_PAGE ? [
        { action: 'backup.create', label: T('Create a backup'), description: T('Save all your settings to your phone') },
        { action: 'backup.restore', label: T('Restore from a backup'), description: T('Load settings from a saved file') }] : [] },
      { id: 'thistv', items: [{ action: 'system.samsung', label: T(SYS_HOME), description: T('Leave HomeDeck') }].concat(deviceItems()) },
      { id: 'version', items: [{ action: 'system.version', label: T('Version'), description: APP_VERSION }, { action: 'system.pagecode', label: T('Phone pages code'), description: pageCode() }] }
    ];
    if (t.group === 'alexa') return alexaSections();
    if (t.group === 'spotify') return spotifySections();
    if (t.group === 'connections') return connectionsSections();
    if (t.group === 'kifli') return kifliSections();
    if (t.group === 'bkk') return bkkSections();
    if (t.group === 'livetv') return LIVE_ONLY ? liveOnlySections(livetvSections()) : livetvSections();
    if (t.group === 'dateinfo') return dateinfoSections();
    if (t.group === 'calendar') return calendarSections();
    if (t.group === 'wifiqr') return [
      { id: 'ssid', title: T('Network name'), items: [{ action: 'wifi.edit.ssid', label: S.c.wifiSsid || T('Add network name'), description: T('SSID shown in the QR code') }] },
      { id: 'pass', title: T('Password'), items: [{ action: 'wifi.edit.pass', label: S.c.wifiPass ? T('Change password') : T('Add password'), description: S.c.wifiPass ? T('Saved (hidden)') : T('Optional for open networks') }] },
      { id: 'sec', title: T('Security'), horizontal: true, items: [choice('wifiSec', 'WPA'), choice('wifiSec', 'nopass')] }
    ];
    return [];
  }
  /* A section whose items are all choices of one setting is shown as one select row (OK opens its list,
     Left/Right step through it); other items are rows of their own. */
  function isSelect(section) { return section.items.length > 0 && section.items.every(function (item) { return !!item.axis; }); }
  function selectItem(section) {
    var enabled = section.items.filter(function (item) { return !item.disabled; });
    return { action: 'select.' + section.id, select: section, label: section.title, disabled: !enabled.length };
  }
  function detailRows(t) {
    var rows = [[{ action: 'settings.back', label: backLabel(t) }]];
    detailCards(t).forEach(function (card) { card.sections.forEach(function (section) {
      if (isSelect(section)) { var it = selectItem(section); if (!it.disabled) rows.push([it]); return; }
      section.items.filter(function (item) { return !item.disabled; }).forEach(function (item) { rows.push([item]); });
    }); });
    if (S.lookError) rows.push([{ action: 'settings.retry', label: T('Try again') }]);
    return rows;
  }
  function detailLocation(t) {
    var rows = detailRows(t), row = 0, column = 0;
    rows.forEach(function (items, r) { items.forEach(function (item, c) { if (item.action === t.f.action) { row = r; column = c; } }); });
    return { rows: rows, row: row, column: column, item: rows[row][column] };
  }
  function detailFocus(t, item, column) {
    t.f.action = item.action;
    if (item.action !== 'settings.back') S.detailFocus[t.group] = item.action;
    if (column !== undefined) t.f.column = column;
    if (item.axis) S.appearanceFocus = item.axis;
    if (item.select) S.appearanceFocus = item.select.items[0].axis;
  }
  function applyRotation(value) {
    var c;
    if (S.c.bg !== 'photo') return;
    S.err = null; S.lookError = null;
    if (value === S.c.mode) return;
    c = next(S.c.home.slice(), S.c.recent.slice()); c.mode = value;
    if (!write(c, 'Wallpaper rotation')) S.lookError = { type: 'save', patch: { mode: value }, row: 'mode', transient: false };
  }
  /* Dock or Tiles: Tiles is the Dock with a separate glass tile per app instead of the shelf. */
  function applyLayoutView(value) {
    S.err = null; S.lookError = null;
    savePrefs({ dockStyle: value === 'tiles' || value === 'modern' ? value : 'shelf' }, 'Dock style');
  }
  function applyPref(axis, value) {
    var c = next(S.c.home.slice(), S.c.recent.slice()), patch = {};
    if (axis === 'layoutView') { applyLayoutView(value); return; }
    S.err = null; S.lookError = null;
    if (S.c[axis] === value) return;
    c[axis] = value; patch[axis] = value;
    if (!write(c, 'Preference ' + axis)) { S.lookError = { type: 'save', patch: patch, row: axis, transient: false }; return; }
    if (axis === 'lang') applyLanguage();
    if (axis === 'weather' && value !== 'off') refreshWeather(function () { render(); });
    if (axis === 'clockStyle' || axis === 'seconds') updateClock();
    if (axis === 'holidays' && value === 'on') loadHolidays(new Date().getFullYear(), function () { render(); });
    if (axis === 'spotifyShow') { if (value === 'off') spot.now = null; spotifyPoll(true); }
    if (axis === 'kifliShow') kifliPoll(true);
    if (axis === 'bkkShow') transitPoll(true);
  }
  function applyLanguage() {
    document.documentElement.lang = S.c.lang === 'hu' ? 'hu' : 'en';
    if (wifiQrTitle) wifiQrTitle.textContent = T('Scan to join Wi‑Fi');
  }
  function detailBack() { cancelLook(); S.err = null; pop(); }
  function detailOk(t, item) {
    var patch = {}, error = S.lookError;
    if (item.action === 'settings.back') { detailBack(); return; }
    if (item.disabled || S.pending) return;
    if (item.action === 'settings.retry') {
      if (error && error.patch[error.row] !== undefined) detailFocus(t, choice(error.row, error.patch[error.row]), 0);
      if (error && error.row === 'mode') applyRotation(error.patch.mode);
      else if (error && error.row === 'wifiSec') applyWifiSec(error.patch.wifiSec);
      else if (error && PREF_VALUES[error.row]) applyPref(error.row, error.patch[error.row]);
      else if (error) setLook(error.patch, { row: error.row });
    } else if (item.axis === 'mode') applyRotation(item.value);
    else if (item.axis === 'wifiSec') applyWifiSec(item.value);
    else if (PREF_VALUES[item.axis]) applyPref(item.axis, item.value);
    else if (item.axis) { patch[item.axis] = item.value; setLook(patch, { row: item.axis }); }
    else if (item.action === 'background.wallpaper') openWallpaper();
    else if (item.action === 'background.rotation') openAppearance('rotation');
    else if (item.action === 'background.custom') openPhone();
    else if (item.action === 'alexa.connect') openPair('alexa');
    else if (item.action === 'spotify.connect') openPair('spotify');
    else if (item.action === 'spotify.signout') openMessage('spotifyOut');
    else if (item.action === 'kifli.connect') openPair('kifli');
    else if (item.action === 'kifli.signout') openMessage('kifliOut');
    else if (item.action === 'conn.kifli') openAppearance('kifli');
    else if (item.action === 'bkk.connect' || /^bkk\.route\./.test(item.action)) openPair('bkk');
    else if (item.action === 'bkk.signout') openMessage('bkkOut');
    else if (item.action === 'conn.bkk') openAppearance('bkk');
    else if (item.action === 'conn.livetv') openAppearance('livetv');
    else if (item.action === 'livetv.connect') openPair('livetv');
    else if (item.action === 'livetv.type') livetvType();
    else if (item.action === 'livetv.open') { if (LIVE_ONLY && inStack('livetv')) { while (top().id !== 'livetv') pop(); } else openLiveTv(); }
    else if (item.action === 'livetv.refresh') livetvRefresh();
    else if (item.action === 'livetv.buffer') { FI.nextBuffer(); render(); }
    else if (item.action === 'livetv.reclate') { REC.nextLate(); render(); }
    else if (item.action === 'livetv.scale') { mbScaleNext(); render(); }
    else if (item.action === 'livetv.shift') { SHIFT.nextMinutes(); if (SHIFT.minutes() && lt.now >= 0 && FI.channel(lt.now)) SHIFT.record(FI.channel(lt.now).url); render(); }
    else if (item.action === 'livetv.usbprobe') openUsbProbe();
    /* The phone app has no other phone to scan a code with: the key is typed or pasted on it. */
    else if (item.action === 'livetv.ratings') { if (LIVE_ONLY && FR.setKey) livetvOmdbType(); else openPair('ratings'); }
    else if (item.action === 'livetv.ratingsForget') { FR.forget(); render(); }
    else if (item.action === 'livetv.check') { FI.setChecking(!FI.checking()); render(); }
    else if (item.action === 'livetv.poweralexa') openAlexaList('tvoff');
    else if (item.action === 'livetv.power') { if (window.FramePower && (FramePower.kind() || (alexaOn() && FramePower.alexa()))) { showToast(T('Turning the TV off…')); ltPowerOff(); } }
    else if (item.action === 'livetv.sort') { FI.nextSort(); ltCache.at = -1; render(); }
    else if (item.action === 'livetv.tabs') { FI.setTabs(null); ltCache.at = -1; render(); }
    else if (item.action === 'livetv.forget') openMessage('livetvOut');
    else if (/^livetv\.list\.\d+$/.test(item.action)) livetvListKey(+item.action.slice(12));
    else if (item.action === 'livetv.guide.auto') { FI.setGuideAuto(!FI.guideAuto()); render(); }
    else if (item.action === 'livetv.guide.add') livetvGuideType();
    else if (/^livetv\.guide\.\d+$/.test(item.action)) livetvGuideKey(+item.action.slice(13));
    else if (item.action === 'conn.alexa') openAppearance('alexa');
    else if (item.action === 'region.dateinfo') openAppearance('dateinfo');
    else if (item.action === 'calendar.connect') openPair('calendar');
    else if (item.action === 'calendar.signout') openMessage('calendarOut');
    else if (/^calendar\.item\./.test(item.action)) openAlexaList('calendar', { cal: item.action.slice(14) });
    else if (item.action === 'conn.spotify') openAppearance('spotify');
    else if (item.action === 'conn.calendar') openAppearance('calendar');
    else if (item.action === 'dateinfo.calendars') openCalendarSettings();
    else if (/^alexa\.list\./.test(item.action)) openAlexaList(item.action.slice(11));
    else if (item.action === 'alexa.signout') alexaSignOut();
    else if (item.action === 'wifi.edit.ssid') openWifiField('ssid');
    else if (item.action === 'wifi.edit.pass') openWifiField('pass');
    else if (item.action === 'backup.create') startBackup('export');
    else if (item.action === 'backup.restore') startBackup('import');
    else if (item.action === 'system.samsung') perform(SYS_HOME, FrameDevice.home);
    else if (/^system\.device\./.test(item.action)) deviceItem(item.action.slice(14));
    else if (item.action === 'home.arrange') startGridEdit();
    else if (item.action === 'home.widths') saveWidths({});
  }
  V.appearance = {
    norm: function (t) {
      var rows = detailRows(t), exists = false, applied = null;
      if (t.f.action && !/^select\./.test(t.f.action)) t.f.action = selectFor(t, t.f.action) || t.f.action;
      if (S.detailFocus[t.group]) S.detailFocus[t.group] = selectFor(t, S.detailFocus[t.group]) || S.detailFocus[t.group];
      rows.forEach(function (items) { items.forEach(function (item) { if (item.select && !applied && item.select.items.some(function (x) { return x.axis && S.c[x.axis] === x.value && x.axis === S.appearanceFocus; })) applied = item; }); });
      rows.forEach(function (items) { items.forEach(function (item) {
        if (item.action === t.f.action) exists = true;
      }); });
      if (!exists) {
        var saved = S.detailFocus[t.group], row = saved && rows.some(function (items) { return items.some(function (item) { return item.action === saved; }); }) ? saved : null;
        rows.some(function (items, r) { return items.some(function (item, c) {
          if (item.action !== (row || (applied && applied.action))) return false;
          detailFocus(t, item, c); return true;
        }); });
        if (!row && !applied) detailFocus(t, (rows[1] || rows[0])[0], 0);
      }
      if (t.f.column === undefined) t.f.column = detailLocation(t).column;
    },
    key: function (t, k) {
      var at = detailLocation(t), row = at.row, column = at.column, opts, i;
      if (t.drop) {
        /* An open list: Up/Down move, OK applies and closes, Back or Left closes. */
        opts = dropOptions(t);
        /* Metro's cards stand in a row: Left and Right move along them too (0.80.42). */
        if (metroOn() && (k === 'left' || k === 'right')) k = k === 'left' ? 'up' : 'down';
        if (k === 'up' || k === 'down') { i = t.drop.i; do { i += k === 'up' ? -1 : 1; } while (opts[i] && opts[i].disabled); if (opts[i]) t.drop.i = i; }
        else if (k === 'ok') { var pick = opts[t.drop.i]; t.drop = null; if (pick && !pick.disabled) detailOk(t, pick); }
        else if (k === 'back' || k === 'left') t.drop = null;
        return;
      }
      if (k === 'back') { detailBack(); return; }
      if (k === 'ok' && at.item.select && metroOn() && isToggle(at.item.select)) {
        if (!S.pending && !at.item.disabled) detailOk(t, at.item.select.items.filter(function (x) { return S.c[x.axis] !== x.value; })[0]);
        return;
      }
      if (k === 'ok' && at.item.select) { if (!S.pending && !at.item.disabled) { opts = at.item.select.items; t.drop = { id: at.item.select.id, i: Math.max(0, opts.map(function (x) { return S.c[x.axis] === x.value; }).indexOf(true)) }; } return; }
      if (k === 'ok') { detailOk(t, at.item); return; }
      if (k === 'up' || k === 'down') {
        row = clamp(row + (k === 'up' ? -1 : 1), 0, at.rows.length - 1);
        column = Math.min(t.f.column || 0, at.rows[row].length - 1);
        detailFocus(t, at.rows[row][column]);
      } else if (k === 'left' || k === 'right') {
        if (metroOn() && at.rows[row].length === 1 && t.id === 'appearance') { pivotTo(t, k === 'left' ? -1 : 1); return; }
        column = clamp(column + (k === 'left' ? -1 : 1), 0, at.rows[row].length - 1);
        detailFocus(t, at.rows[row][column], column);
      }
    },
    point: function (t, z, i, action) {
      var choiceItem = null;
      if (z !== 'detail') return;
      if (detailRows(t).some(function (items) { return items.some(function (item, column) {
        if (item.action !== action) return false;
        detailFocus(t, item, column);
        if (item.select) this.key(t, 'ok'); else detailOk(t, item);
        return true;
      }, this); }, this)) return;
      /* A choice inside a select's list (also when the list is closed): apply it directly. */
      detailSections(t).forEach(function (section) { section.items.forEach(function (item) { if (item.action === action) choiceItem = { item: item, section: section }; }); });
      if (!choiceItem || choiceItem.item.disabled) return;
      t.drop = null; detailFocus(t, selectItem(choiceItem.section), 0); detailOk(t, choiceItem.item);
    }
  };
  function selectFor(t, action) {
    var out = null;
    detailSections(t).forEach(function (section) { if (isSelect(section) && section.items.some(function (item) { return item.action === action; })) out = 'select.' + section.id; });
    return out;
  }
  function dropOptions(t) {
    var out = [];
    detailSections(t).forEach(function (section) { if (t.drop && section.id === t.drop.id) out = section.items; });
    return out;
  }
  function messageContent(t) { return t.content || MSG[t.msg]; }
  V.message = {
    sheet: true,
    key: function (t, k) {
      var A = messageContent(t).actions, a;
      if (k === 'left') t.f.b = Math.max(0, t.f.b - 1);
      else if (k === 'right') t.f.b = Math.min(A.length - 1, t.f.b + 1);
      else if (k === 'back') pop();
      else if (k === 'ok') {
        a = A[t.f.b][0]; pop();
        if (a === 'samsung') perform(SYS_HOME, FrameDevice.home);
        else if (a === 'settings') { S.settingsFocus = 'wifiqr'; openSettings(); openAppearance('wifiqr'); }
        else if (a === 'alexaout') alexaForget();
        else if (a === 'spotifyout') spotifyForget();
        else if (a === 'kifliout') kifliForget();
        else if (a === 'bkkout') bkkForget();
        else if (a === 'livetvout') livetvForget();
        else if (a === 'calendarout') calendarForget();
        else if (a === 'groupdel' && S.deleteGroup) { deleteGroup(S.deleteGroup); S.deleteGroup = null; }
      }
    },
    point: function (t, z, i) { if (z === 'act') { t.f.b = i; this.key(t, 'ok'); } }
  };
  /* ---------- Alexa: readings, switches, groups and colour buttons ---------- */
  /* Everything on Home is a target: an Alexa device id, or 'group:<id>' for a named group of lights.
     Values are read every two minutes while the TV shows HomeDeck; nothing runs while hidden. */
  var alexa = { list: null, loading: false, listErr: '', err: '', vals: {}, busy: {}, failed: {}, timer: null, pair: null, phase: 'idle', url: '', detail: '', toast: '', toastTimer: null };
  var ALEXA_POLL = 2 * 60 * 1000, ALEXA_SWITCH_POLL = 5000, MAX_READINGS = 3, MAX_SWITCHES = 6, MAX_GROUPS = 12, MAX_MEMBERS = 20;
  var COLOURS = ['red', 'green', 'yellow', 'blue'], SLOTS = COLOURS.concat(['chup', 'chdown', 'guide']);
  var COLOUR_NAMES = { red: 'Red button', green: 'Green button', yellow: 'Yellow button', blue: 'Blue button', chup: 'CH +', chdown: 'CH −', guide: 'Guide' };
  /* CH+, CH− and Guide keep the TV's own function unless something is assigned to them. */
  var SLOT_KEYS = { chup: 'ChannelUp', chdown: 'ChannelDown', guide: 'Guide' }, slotRegistered = {};
  function syncSlotKeys() {
    if (!window.tizen || !tizen.tvinputdevice) return;
    Object.keys(SLOT_KEYS).forEach(function (slot) {
      var want = !!S.c.alexaKeys[slot];
      if (want === !!slotRegistered[slot]) return;
      try { if (want) tizen.tvinputdevice.registerKey(SLOT_KEYS[slot]); else tizen.tvinputdevice.unregisterKey(SLOT_KEYS[slot]); slotRegistered[slot] = want; } catch (e) { /* not on this TV */ }
    });
  }
  var NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÁÉÍÓÖŐÚÜŰabcdefghijklmnopqrstuvwxyzáéíóöőúüű0123456789 -\'&+';
  function alexaOn() { return !!(FA && FA.connected()); }
  function alexaErrText(err) { return err === 'revoked' ? T('The Alexa sign-in no longer works. Sign out and connect again.') : T('Can’t reach Alexa ({0}).', err); }
  function fmtNumber(v) { var r = Math.round(v * 10) / 10; return String(r).replace('.', S.c.lang === 'hu' ? ',' : '.'); }
  function fmtReading(r) { return r.kind === 'temp' ? fmtNumber(r.value) + '°' : r.unit === '%' ? Math.round(r.value) + '%' : fmtNumber(r.value) + (r.unit ? r.unit : ''); }
  function groupOf(target) { var id = String(target).replace(/^group:/, ''), i; for (i = 0; i < S.c.alexaGroups.length; i++) if (S.c.alexaGroups[i].id === id) return S.c.alexaGroups[i]; return null; }
  function isGroup(target) { return /^group:/.test(target); }
  function targetName(t) {
    if (!t) return '';
    if (/^app:/.test(t.id)) return t.name || t.id.slice(4);
    if (SPOTIFY_ACTIONS[t.id]) return T(SPOTIFY_ACTIONS[t.id]);
    if (t.id === 'frame:home') return T('Home screen');
    if (t.id === 'frame:weather') return T('Weather forecast');
    if (t.id === 'frame:transit') return T('BKK departures');
    if (t.id === 'frame:calendar') return T('Calendar month');
    if (t.id === 'frame:livetv') return T('Live TV');
    if (t.id === 'frame:recordings') return T('Recordings');
    if (S.c.alexaNames && S.c.alexaNames[t.id]) return S.c.alexaNames[t.id];
    if (isGroup(t.id)) { var g = groupOf(t.id); return g ? g.name : ''; }
    return t.name || '';
  }
  /* The name Alexa (or the group) gives, without the name chosen for Home. */
  function originalName(t) { var keep = S.c.alexaNames, n; S.c.alexaNames = null; n = targetName(t); S.c.alexaNames = keep; return n; }
  /* Alexa devices behind a Home switch or remote button. Spotify, apps and HomeDeck's own Home screen
     are not Alexa devices: asked for as one, Alexa answered the whole read with nothing (0.38.3). */
  function targetMembers(id) { var g; if (/^(spotify|app|frame):/.test(id)) return []; if (!isGroup(id)) return [id]; g = groupOf(id); return g ? g.members.map(function (m) { return m.id; }) : []; }
  /* On when any member is on; null while nothing is known yet. */
  /* A light is on when Alexa says so; a group only when every one of its lights is on. */
  function targetPower(id) {
    var known = false, all = true;
    targetMembers(id).forEach(function (m) { var v = alexa.vals[m]; if (v && v.power !== null) { known = true; if (!v.power) all = false; } });
    return known ? all : null;
  }
  /* Six switches fit the top Dock bar; the separate widget row keeps four. */
  function maxSwitches() { return S.c.topStyle === 'bar' ? MAX_SWITCHES : 4; }
  function liveTargets() {
    var out = S.c.alexaSwitches.filter(function (t) { return !isGroup(t.id) || groupOf(t.id); });
    return out.slice(0, maxSwitches());
  }
  function alexaIds() {
    var ids = [];
    function add(id) { if (id && ids.indexOf(id) < 0) ids.push(id); }
    S.c.alexaReadings.forEach(function (r) { add(r.id); });
    S.c.alexaSwitches.forEach(function (t) { targetMembers(t.id).forEach(add); });
    SLOTS.forEach(function (c) { var t = S.c.alexaKeys[c]; if (t) targetMembers(t.id).forEach(add); });
    return ids;
  }
  /* Battery sensors often answer a read without their value (asleep, or between reports). A reading
     missing from one answer keeps its last value for up to an hour instead of vanishing from Home. */
  var KEEP_READING_MS = 60 * 60 * 1000;
  function storeVals(vals) {
    var id, now = Date.now();
    for (id in vals) if (vals.hasOwnProperty(id) && !alexa.busy[id]) (function (prev, next) {
      next.readings.forEach(function (r) { r.at = now; });
      if (prev && prev.readings) prev.readings.forEach(function (r) {
        if (!next.readings.some(function (x) { return x.key === r.key; }) && now - (r.at || 0) < KEEP_READING_MS) next.readings.push(r);
      });
      alexa.vals[id] = next;
    }(alexa.vals[id], vals[id]));
  }
  /* Schedules the next read: now (true), after ms (number) or after the regular interval. */
  function alexaPoll(when) {
    clearTimeout(alexa.timer); alexa.timer = null;
    if (!alexaOn() || document.hidden || !alexaIds().length) return;
    alexa.timer = setTimeout(function () {
      alexa.timer = null;
      var asked = alexaIds();
      alexa.asked = Date.now();
      FA.read(asked, function (err, vals) {
        alexa.answered = Date.now();
        if (err) { alexa.err = err; alexa.lastErr = err; } else { alexa.err = ''; alexa.lastOk = alexa.answered; alexa.missing = asked.filter(function (id) { return !vals[id]; }); storeVals(vals); }
        /* The next read is scheduled before drawing, so an error while drawing cannot stop the polling. */
        if (!alexa.timer) alexaPoll(err === 'revoked' ? 10 * 60 * 1000 : undefined);
        render();
      });
    }, when === true ? 0 : typeof when === 'number' ? when : liveTargets().length || legendRows().length ? ALEXA_SWITCH_POLL : ALEXA_POLL);
  }
  function showToast(text) {
    alexa.toast = text; clearTimeout(alexa.toastTimer);
    alexa.toastTimer = setTimeout(function () { alexa.toast = ''; render(); }, 3200);
    render();
  }
  /* Switches a light or a group: a fully lit group goes off; otherwise every light goes on. */
  function toggleTarget(target) {
    var id = target.id, members = targetMembers(id), missing, name = targetName(target);
    if (!alexaOn() || !members.length) { if (alexaOn() && isGroup(id)) showToast(T('{0} has no lights yet.', name)); return; }
    if (members.some(function (m) { return alexa.busy[m]; })) return;
    missing = members.filter(function (m) { return !alexa.vals[m]; });
    if (missing.length) {
      members.forEach(function (m) { alexa.busy[m] = true; });
      FA.read(missing, function (err, vals) {
        members.forEach(function (m) { delete alexa.busy[m]; });
        if (err) { alexa.failed[id] = true; if (err === 'revoked') alexa.err = err; showToast(T('{0}: couldn’t switch', name)); return; }
        storeVals(vals);
        if (members.every(function (m) { return alexa.vals[m]; })) toggleTarget(target); else { alexa.failed[id] = true; showToast(T('{0}: couldn’t switch', name)); }
      });
      return;
    }
    var devices = members.map(function (m) { return alexa.vals[m]; }).filter(function (d) { return d.power !== null; });
    var want = !targetPower(id), before = {};
    if (!devices.length) { showToast(T('{0}: couldn’t switch', name)); return; }
    devices.forEach(function (d) { before[d.id] = d.power; d.power = want; alexa.busy[d.id] = true; });
    delete alexa.failed[id];
    render();
    FA.setPower(devices, want, function (err, failedIds) {
      devices.forEach(function (d) { delete alexa.busy[d.id]; });
      if (err) {
        devices.forEach(function (d) { d.power = before[d.id]; });
        alexa.failed[id] = true; if (err === 'revoked') alexa.err = err;
        showToast(T('{0}: couldn’t switch', name));
      } else {
        (failedIds || []).forEach(function (m) { if (alexa.vals[m]) alexa.vals[m].power = before[m]; });
        showToast(name + ' · ' + T(want ? 'On' : 'Off') + (failedIds && failedIds.length ? ' · ' + T('{0} didn’t switch', failedIds.length) : ''));
      }
      alexaPoll(3000);
    });
  }
  function slotShort(slot) { return COLOURS.indexOf(slot) >= 0 ? T(slot.charAt(0).toUpperCase() + slot.slice(1)) : T(COLOUR_NAMES[slot]); }
  /* A remote button: a light or group, a Spotify action, or an app on the TV. */
  function colourKey(colour) {
    var t = S.c.alexaKeys[colour], a, appId;
    if (t) showLegend(5000);
    if (t && /^app:/.test(t.id)) {
      appId = t.id.slice(4); a = APPS.filter(function (x) { return x.appId === appId || x.id === appId; })[0];
      if (a) launch(a.id); else perform(t.name || appId, function (done) { FrameDevice.launchApp(appId, done); });
      return;
    }
    if (t && isSpotify(t.id)) { if (spotifyOn()) spotifyKey(t.id.slice(8)); return; }
    if (t && t.id === 'frame:home') { goHome(); focusStage(); return; }
    if (t && t.id === 'frame:weather') { if (top().id !== 'weather') openWeather(); return; }
    if (t && t.id === 'frame:calendar') { if (FC && FC.connected() && top().id !== 'calmonth') openCalMonth(); return; }
    if (t && t.id === 'frame:transit') { if (FT && bkkOn() && top().id !== 'transit') openTransit(); return; }
    if (t && t.id === 'frame:livetv') { if (FI && top().id !== 'livetv') { goHome(); openLiveTv(); render(); } return; }
    if (t && t.id === 'frame:recordings') { openRecordings(); return; }
    if (!t || !alexaOn() || (isGroup(t.id) && !groupOf(t.id))) { showToast(T('{0} has nothing assigned. Settings → Connections → Remote buttons.', T(COLOUR_NAMES[colour]))); return; }
    toggleTarget(t);
  }
  function switchLabel(t) {
    var p = targetPower(t.id), state = alexa.failed[t.id] ? T('couldn’t switch') : p === null ? '' : T(p ? 'On' : 'Off');
    return targetName(t) + (state ? ' · ' + state : '');
  }
  function readingsCaptionHtml() {
    if (!alexaOn()) return '';
    return S.c.alexaReadings.map(function (r) {
      var v = alexa.vals[r.id], found = null;
      if (!v) return '';
      v.readings.forEach(function (x) { if (x.key === r.key) found = x; });
      if (!found) return '';
      return '<span class="weather indoor" aria-label="' + esc(r.name + ', ' + T(found.label)) + '"><svg class="ico wx-icon" viewBox="0 0 24 24" aria-hidden="true">' + SVG[found.kind === 'humidity' ? 'drop' : 'indoor'] + '</svg>'
        + '<span class="wx-temp">' + esc(fmtReading(found)) + '</span></span>';
    }).join('');
  }
  function summary(list, empty) { return list.length ? list.join(', ') : T(empty); }
  function alexaSections() {
    if (!alexaOn()) return [{ id: 'alexa-account', title: T('Account'), items: [{ action: 'alexa.connect', label: T('Connect Alexa'), description: T('Sign in on your phone') }],
      reason: T('Unofficial: HomeDeck talks to Alexa the way the Alexa app does.') }];
    return [
      { id: 'alexa-home', title: T('On Home'), items: [
        { action: 'alexa.list.readings', label: T('Readings'), description: summary(S.c.alexaReadings.map(function (r) { return r.name + ' (' + T(r.label) + ')'; }), 'Beside the clock') },
        { action: 'alexa.list.switches', label: T('Switches'), description: summary(liveTargets().map(targetName), 'Beside Wi‑Fi') },
        { action: 'alexa.list.icons', label: T('Switch names and icons'), description: summary(liveTargets().map(function (x) { return targetName(x) + ': ' + T(SWITCH_ICON_NAMES[switchIcon(x.id)]); }), 'Choose switches first') }] },
      { id: 'alexa-remote', title: T('Groups'), items: [
        { action: 'alexa.list.groups', label: T('Groups'), description: S.c.alexaGroups.length ? summary(S.c.alexaGroups.map(function (g) { return g.name; }), '') : T('Switch several lights together') }] },
      { id: 'alexa-account', title: T('Account'), items: [
        { action: 'alexa.list.details', label: T('Device details'), description: T('What Alexa reports for each device') },
        { action: 'alexa.signout', label: T('Sign out of Alexa'), description: T('HomeDeck forgets the sign-in') }],
        reason: alexa.err ? alexaErrText(alexa.err) : '' }
    ];
  }
  /* Rows the device adds to Settings → System (Android: its own settings, the Home button):
     FrameDevice.system() -> [{ id, label, description, status }], FrameDevice.systemAction(id, done).
     A short status (On, Off) stays at the right of the row where the description goes to the panel. */
  function deviceItems() {
    var list = [];
    try { list = FrameDevice.system ? FrameDevice.system() || [] : []; } catch (e) { list = []; }
    return list.map(function (x) { return { action: 'system.device.' + x.id, label: T(x.label), description: T(x.description || ''), status: x.status ? T(x.status) : '' }; });
  }
  function deviceItem(id) {
    if (FrameDevice.systemAction) perform(T('Settings'), function (done) { FrameDevice.systemAction(id, done); });
  }
  /* ---------- Phone pages: this TV's key ----------
     Every QR code adds this TV's random key (`&o=`) to the phone page's address. The owner's GitHub Pages
     copy (docs/lock.js) only opens for the TVs whose code, the first 16 hex digits of the key's SHA-256,
     it lists; Settings → System shows the code. The key stays on the TV and travels with a backup. */
  var PAGE_KEY_STORE = 'cleanframe.pages.v1', pageKeyNow = '';
  function pageKey() {
    var P = window.FramePKCE, k = pageKeyNow;
    if (k) return k;
    try { k = localStorage.getItem(PAGE_KEY_STORE) || ''; } catch (e) { k = ''; }
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(k) && P) { k = P.b64url(P.randomBytes(18)); try { localStorage.setItem(PAGE_KEY_STORE, k); } catch (e) { /* kept for this session */ } }
    return (pageKeyNow = k);
  }
  function pageCode() { var P = window.FramePKCE, k = pageKey(); return P && k ? P.hex(P.sha256(P.asciiBytes(k))).slice(0, 16).toUpperCase().match(/.{4}/g).join('-') : ''; }
  /* The fragment of every QR code: the TV's page key (docs/lock.js) and, with a private relay, its address and
     secret key (docs/relay.js); a fragment never reaches GitHub. */
  function withPageKey(url) {
    if (!url) return url;
    if (pageKey()) url += '&o=' + pageKey();
    return RELAY !== 'https://ntfy.sh' ? url + '&relay=' + encodeURIComponent(RELAY) : url;
  }
  /* ---------- Spotify: now playing and the remote's media keys ---------- */
  var spot = { now: null, err: '', timer: null, busy: false, pair: null, phase: 'idle', url: '', detail: '' };
  var SPOTIFY_ACTIONS = { 'spotify:toggle': 'Spotify: play or pause', 'spotify:next': 'Spotify: next track', 'spotify:prev': 'Spotify: previous track' };
  var MEDIA = { playpause: 'toggle', play: 'play', pause: 'pause', ffwd: 'next', rew: 'prev', tracknext: 'next', trackprev: 'prev' };
  function spotifyOn() { return !!(FS && FS.connected()); }
  function isSpotify(id) { return /^spotify:/.test(id); }
  function spotifyErrText(err) {
    return err === 'premium' ? T('Spotify Premium is needed to control playback.') : err === 'no device' ? T('Nothing is playing on Spotify. Start it on a device first.')
      : err === 'revoked' ? T('The Spotify sign-in no longer works. Connect again in Settings.') : T('Spotify didn’t answer ({0}).', err);
  }
  /* Every 10 seconds while music plays, every 30 while paused or idle; nothing while hidden. */
  function spotifyPoll(when) {
    clearTimeout(spot.timer); spot.timer = null;
    if (!spotifyOn() || document.hidden || S.c.spotifyShow === 'off') return;
    spot.timer = setTimeout(function () {
      spot.timer = null;
      FS.nowPlaying(function (err, now) {
        if (err) spot.err = err; else { spot.err = ''; volumeSeen(now); spot.now = now; }
        if (!spot.timer) spotifyPoll(err === 'revoked' ? 10 * 60 * 1000 : err ? 60000 : now && now.playing ? 10000 : 30000);
        render();
      });
    }, when === true ? 0 : typeof when === 'number' ? when : 30000);
  }
  function spotifyKey(action) {
    var act;
    if (!spotifyOn() || spot.busy) return;
    if (action === 'toggle' && !spot.now) {
      spot.busy = true;
      FS.nowPlaying(function (err, now) {
        spot.busy = false;
        if (err) { showToast(spotifyErrText(err)); return; }
        spot.now = now;
        if (!now) { showToast(spotifyErrText('no device')); return; }
        spotifyKey('toggle');
      });
      return;
    }
    act = action === 'toggle' ? (spot.now.playing ? 'pause' : 'play') : action;
    spot.busy = true;
    if (spot.now && (act === 'play' || act === 'pause')) { spot.now.playing = act === 'play'; render(); }
    FS.control(act, function (err) {
      spot.busy = false;
      if (err) { if (spot.now && (act === 'play' || act === 'pause')) spot.now.playing = act !== 'play'; showToast(spotifyErrText(err)); }
      else showToast(T({ play: 'Playing', pause: 'Paused', next: 'Next track', prev: 'Previous track' }[act]));
      spotifyPoll(act === 'next' || act === 'prev' ? 800 : 1500);
    });
  }
  function musicVisible() { return !!(spotifyOn() && S.c.spotifyShow !== 'off' && spot.now && spot.now.title); }
  function musicPos(n) { var p = n.progress + (n.playing ? Date.now() - n.at : 0); return Math.max(0, Math.min(n.duration || p, p)); }
  function fmtTime(ms) { var sec = Math.floor(ms / 1000), m = Math.floor(sec / 60); return m + ':' + (sec % 60 < 10 ? '0' : '') + sec % 60; }
  function progressHtml(n) {
    if (!n.duration) return '';
    return '<span class="music-progress"><span class="music-time" data-music-pos></span><span class="music-bar"><i data-music-bar></i></span><span class="music-time">' + fmtTime(n.duration) + '</span></span>';
  }
  function paintProgress() {
    var n = spot.now, pos, i, els, w;
    if (!n || !n.duration) return;
    pos = seek.at !== null && top().id === 'nowplaying' ? seek.at : musicPos(n); w = (pos / n.duration * 100).toFixed(2) + '%';
    els = document.querySelectorAll('[data-music-pos]');
    for (i = 0; i < els.length; i++) if (els[i].textContent !== fmtTime(pos)) els[i].textContent = fmtTime(pos);
    els = document.querySelectorAll('[data-music-bar]');
    for (i = 0; i < els.length; i++) els[i].style.width = w;
  }
  /* Text that does not fit runs like a news ticker: after a second it moves left at a steady pace, out of
     the box and back in from the right, followed by a copy of itself so the loop never jumps. The speed is
     in font sizes per second, so large and small text read alike. The edges fade (a mask on the small text
     box only); while the text still waits at its start only the right edge fades, so the first letter is
     not dimmed. The copy is added only while the text moves, so textContent is the plain text otherwise. */
  var MQ_SPEED = 1.8, MQ_WAIT = 1200;
  function marquee(root) {
    var els = root ? root.querySelectorAll('.mq') : [], i, box, inner, text, copy, over, key, fs, gap;
    for (i = 0; i < els.length; i++) {
      box = els[i]; inner = box.firstChild; text = inner && inner.firstChild;
      if (!text || text.nodeType !== 1) continue;
      over = text.offsetWidth - box.clientWidth;
      if (over > 2) {
        key = text.offsetWidth + '|' + box.clientWidth;
        if (box._key === key) continue;
        box._key = key;
        fs = parseFloat(window.getComputedStyle(box).fontSize) || 30; gap = Math.round(fs * 2.5);
        copy = inner.childNodes[1];
        if (!copy) { copy = document.createElement('span'); copy.className = 'mq-t mq-copy'; copy.setAttribute('aria-hidden', 'true'); copy.textContent = text.textContent; inner.appendChild(copy); }
        copy.style.paddingLeft = gap + 'px';
        inner.style.setProperty('--mq-shift', -(text.offsetWidth + gap) + 'px');
        inner.style.animationDuration = ((text.offsetWidth + gap) / (fs * MQ_SPEED)).toFixed(2) + 's';
        box.className = 'mq is-moving';
        clearTimeout(box._t);
        box._t = setTimeout((function (b) { return function () { if (b.className === 'mq is-moving') b.className = 'mq is-moving is-run'; }; }(box)), MQ_WAIT);
      } else if (box._key) {
        box._key = ''; clearTimeout(box._t); box.className = 'mq';
        if (inner.childNodes[1]) inner.removeChild(inner.childNodes[1]);
      }
    }
  }
  /* Alone in the corner the song shares the top row with the Home controls, so it stops 40 px short of
     them; under the clock it may use up to 760 px. Then long titles scroll. */
  var MUSIC_W = 570;
  /* The song sits in the top row when the clock is centred, and always in the top Dock bar. */
  function musicOnTop() { return clockPosNow() !== 'corner' || S.c.topStyle === 'bar'; }
  /* The Kifli card's width and the gap before it, when it shares the top row with the song. */
  function kifliRoom() { var k = musicEl.querySelector('.cap-kifli'), sr = sceneEl.getBoundingClientRect(); return k ? Math.ceil(k.getBoundingClientRect().width / (sr.width / 1920 || 1)) + 14 : 0; }
  function fitMusic(inCorner) {
    var box = stage.querySelector('.cap-music'), first = utilsEl.querySelector('.u'), sr, scale, limit = MUSIC_W;
    if (!box) return;
    if (inCorner && first) {
      sr = sceneEl.getBoundingClientRect(); scale = sr.width / 1920 || 1;
      limit = Math.max(280, Math.min(MUSIC_W, Math.floor((first.getBoundingClientRect().left - sr.left) / scale) - (S.c.topStyle === 'bar' ? 14 : 112) - 40 - kifliRoom()));
    }
    /* Always the same width, whatever the title, so the progress bar keeps its length. */
    if (box._limit !== limit) { box._limit = limit; box.style.width = limit + 'px'; box.style.maxWidth = limit + 'px'; }
    paintProgress(); marquee(box);
  }
  function mq(text) { return '<span class="mq"><span class="mq-in"><span class="mq-t">' + esc(text) + '</span></span></span>'; }
  /* The Home widget: OK on it opens the large Now playing screen. */
  function musicHtml(focus) {
    var n = spot.now;
    if (!musicVisible()) return '';
    return '<span class="cap-music' + (n.playing ? ' is-playing' : ' is-paused') + (n.duration ? ' has-progress' : '') + (focus ? ' is-focus' : '') + '" data-z="music" data-i="0" data-action="home.music" role="button" aria-label="' + esc(T(n.playing ? 'Playing' : 'Paused') + ': ' + n.title + (n.artist ? ', ' + n.artist : '')) + '">'
      + (n.art ? '<img class="music-art" src="' + esc(n.art) + '" alt="">' : '<span class="music-art music-art-empty">' + icon('note') + '</span>')
      + '<span class="music-text"><span class="music-title">' + (n.playing ? '' : icon('pause', 'music-paused')) + mq(n.title) + '</span>' + (n.artist ? '<span class="music-artist">' + mq(n.artist) + '</span>' : '') + progressHtml(n) + '</span></span>';
  }
  /* Progress moves every second without a full render; a finished song asks Spotify for the next one. */
  var musicTicker = setInterval(function () {
    var n = spot.now;
    if (!n || !n.playing || !n.duration || document.hidden) return;
    paintProgress();
    if (musicPos(n) >= n.duration && !n.ended) { n.ended = true; spotifyPoll(1500); }
  }, 1000);
  function openNowPlaying() { seek.at = null; push({ id: 'nowplaying', lyrics: false, f: { b: 1, row: 'controls' } }); spotifyPoll(true); }
  /* Lyrics: fetched once per song while the Lyrics view is open; synced lines follow the music. */
  var lyr = { key: '', state: 'idle', data: null, err: '', line: -1 };
  function lyricKey(n) { return n ? n.id || n.title + '|' + n.mainArtist : ''; }
  function loadLyrics() {
    var n = spot.now, key = lyricKey(n);
    if (!n || key === lyr.key) return;
    lyr.key = key; lyr.state = 'loading'; lyr.data = null; lyr.err = ''; lyr.line = -1;
    FS.lyrics(n, function (err, data) {
      if (lyr.key !== key) return;
      lyr.state = err ? (err === 'none' ? 'none' : 'error') : 'ready'; lyr.err = err || ''; lyr.data = data || null;
      render();
    });
  }
  function lyricIndex(n) {
    var lines = lyr.data && lyr.data.synced, pos = musicPos(n), i, at = -1;
    if (!lines || !lines.length) return -1;
    for (i = 0; i < lines.length; i++) { if (lines[i].t <= pos + 250) at = i; else break; }
    return at;
  }
  /* No mask for the fade: on the TV a mask lets the video plane show through, so lines fade by
     their distance from the current one instead. */
  function lyricClass(i, at) { var d = Math.abs(i - at); return 'lyric' + (i === at ? ' is-now' : d === 1 ? ' is-near' : d === 2 ? ' is-mid' : d <= 4 ? ' is-far' : ' is-gone'); }
  function lyricsHtml(n) {
    var lines, at;
    if (!n) return '';
    if (lyr.state === 'loading' || lyr.key !== lyricKey(n)) return '<p class="lyrics-note">' + esc(T('Loading lyrics…')) + '</p>';
    if (lyr.state === 'none') return '<p class="lyrics-note">' + esc(T('No lyrics found for this song.')) + '</p>';
    if (lyr.state === 'error') return '<p class="lyrics-note">' + esc(T('Couldn’t load lyrics ({0}).', lyr.err)) + '</p>';
    if (lyr.data.instrumental) return '<p class="lyrics-note">' + esc(T('Instrumental')) + '</p>';
    lines = lyr.data.synced;
    if (lines.length) {
      at = lyricIndex(n);
      return '<div class="lyrics-track" data-lyrics-track>' + lines.map(function (l, i) {
        return '<p class="' + lyricClass(i, at) + '" data-lyric="' + i + '">' + (esc(l.text) || '♪') + '</p>';
      }).join('') + '</div>';
    }
    return '<div class="lyrics-track is-plain" data-lyrics-plain>' + lyr.data.plain.split(/\r?\n/).map(function (l) { return '<p class="lyric">' + (esc(l) || '&nbsp;') + '</p>'; }).join('') + '</div><p class="lyrics-source">' + esc(T('Not synced to the music')) + '</p>';
  }
  /* Keeps the current line in the middle of the panel; plain lyrics scroll with the song's progress. */
  function placeLyrics() {
    var panel = stage.querySelector('.np-lyrics'), track, n = spot.now, at, el, i, els, frac;
    if (!panel || !n || !panel.firstChild) return;
    track = panel.querySelector('[data-lyrics-track]');
    if (track) {
      at = lyricIndex(n);
      if (at !== lyr.line) {
        els = track.querySelectorAll('[data-lyric]');
        for (i = 0; i < els.length; i++) els[i].className = lyricClass(i, at);
        lyr.line = at;
        el = at >= 0 ? els[at] : null;
        /* A freshly built track jumps straight to its place; only line changes glide. */
        if (lyr.snap) { track.style.transition = 'none'; for (i = 0; i < els.length; i++) els[i].style.transition = 'none'; }
        track.style.transform = 'translate3d(0,' + Math.round(panel.clientHeight / 2 - (el ? el.offsetTop + el.offsetHeight / 2 : 0)) + 'px,0)';
        if (lyr.snap) { track.offsetHeight; track.style.transition = ''; for (i = 0; i < els.length; i++) els[i].style.transition = ''; lyr.snap = false; }
      }
      return;
    }
    track = panel.querySelector('[data-lyrics-plain]');
    if (track && n.duration) { frac = Math.min(1, musicPos(n) / n.duration); track.style.transform = 'translate3d(0,' + Math.round(-Math.max(0, track.offsetHeight - panel.clientHeight + 80) * frac) + 'px,0)'; }
  }
  setInterval(function () { if (!document.hidden && top().id === 'nowplaying' && top().lyrics) placeLyrics(); }, 250);

  /* Not a sheet: like the Wi‑Fi QR code it fades in over Home on the pre-blurred panel image,
     and fades out again on Back, so opening and closing move instead of cutting. */
  /* Song facts (assets/songfacts.js): looked up once per song while the large Now playing screen shows
     without lyrics; the year joins the album line and one Wikipedia sentence sits above the progress bar. */
  var FF = window.FrameSongFacts || null, facts = { key: '', info: null };
  function songFacts(n) {
    if (!FF || !n || n.episode || !n.title) return null;
    var key = n.id || n.title + '|' + n.mainArtist;
    if (facts.key !== key) {
      facts.key = key; facts.info = null;
      FF.lookup({ id: key, title: n.title, artist: n.mainArtist }, function (info) { if (facts.key === key) { facts.info = info; render(); } });
    }
    return facts.info;
  }
  /* Two lines at most; one, or none, if more would push the buttons off the cover. */
  function fitFact(el, focus) {
    var copy = el && el.parentNode, row = copy && copy.querySelector('.np-ctl-row'), base = 'np-fact' + (focus ? ' is-focus' : '');
    if (!row) return;
    /* Layout boxes, not scrollHeight: a focused button is scaled up and would always count as overflow.
       The fact's own focus ring is a box-shadow, so it does not change the layout either. */
    function fits() { return row.getBoundingClientRect().bottom <= copy.getBoundingClientRect().bottom + 1; }
    el.className = base;
    if (!el.textContent || fits()) return;
    el.className = base + ' is-one';
    if (!fits()) el.className = 'np-fact is-hidden';
  }
  /* Fade the Now playing layout out, switch lyrics on or off, fade it back in. */
  function toggleLyrics(t) {
    if (t.switching) return;
    t.switching = true;
    setTimeout(function () { t.lyrics = !t.lyrics; if (t.lyrics) loadLyrics(); t.switching = false; render(); }, 200);
  }
  /* Liked Songs: the heart after the volume pill is white when the song is not in your Liked Songs and
     green when it is, wherever it was added; OK adds or removes it. Checked when the song changes and
     again every 30 seconds while the big screen shows, so a like from the phone turns it green too. */
  var likes = { id: '', on: null, at: 0, asking: false, busy: false, scope: true };
  function likeAvailable(n) { return !!(FS && FS.saved && spotifyOn() && n && !n.episode && /^[A-Za-z0-9]{22}$/.test(n.id || '')); }
  function likeState(n) {
    if (!likeAvailable(n) || likes.asking || likes.busy) return;
    if (likes.id === n.id && Date.now() - likes.at < 30000) return;
    var id = n.id;
    if (likes.id !== id) likes.on = null;
    likes.id = id; likes.at = Date.now(); likes.asking = true;
    FS.saved(id, function (err, on) {
      likes.asking = false;
      if (likes.id !== id) return;
      if (err === 'scope') likes.scope = false; else if (!err) { likes.on = on; likes.scope = true; }
      render();
    });
  }
  var LIKE_SCOPE_TEXT = 'To save songs, HomeDeck needs one more Spotify permission. Sign out of Spotify in Settings and connect again.';
  function toggleLike(n) {
    if (!likeAvailable(n) || likes.busy || likes.id !== n.id) return;
    if (!likes.scope) { showToast(T(LIKE_SCOPE_TEXT)); return; }
    var id = n.id, want = !likes.on;
    likes.busy = true; likes.on = want; render();
    FS.save(id, want, function (err) {
      likes.busy = false;
      if (likes.id !== id) return;
      if (err) { likes.on = !want; if (err === 'scope') likes.scope = false; showToast(err === 'scope' ? T(LIKE_SCOPE_TEXT) : spotifyErrText(err)); }
      else { likes.at = Date.now(); showToast(T(want ? 'Added to Liked Songs' : 'Removed from Liked Songs')); }
      render();
    });
  }
  /* What Up reaches from the button rows (without lyrics): the progress bar, else the fact, else the device. */
  function npAbove(t, n) { return n && n.duration ? 'bar' : t.factOk && !t.lyrics ? 'fact' : 'device'; }
  V.nowplaying = {
    sheet: false,
    norm: function (t) {
      var n = spot.now;
      if (t.f.row === 'volume' && !volumeAvailable(n)) t.f.row = 'controls';
      if (t.f.row === 'like' && !likeAvailable(n)) t.f.row = 'controls';
      if (t.f.row === 'fact' && (t.lyrics || !t.factOk)) { t.f.row = npAbove(t, n) === 'fact' ? 'device' : npAbove(t, n); t.fact = false; }
    },
    key: function (t, k) {
      var n = spot.now, vol = volumeAvailable(n), like = likeAvailable(n);
      if (t.dev) { deviceKey(t, k); return; }
      if (t.fact) {
        /* The fact's panel: Back or OK closes it. */
        if (k === 'back' || k === 'ok') t.fact = false;
        return;
      }
      if (t.f.row === 'device') {
        /* "Playing on …": OK lists your Spotify devices to move the music to. */
        if (k === 'back') pop();
        else if (k === 'down') t.f.row = t.factOk && !t.lyrics ? 'fact' : n && n.duration ? 'bar' : 'controls';
        else if (k === 'ok') openDevices(t);
        return;
      }
      if (t.f.row === 'fact') {
        /* The Wikipedia fact: OK opens it whole, with the sentences after it. */
        if (k === 'back') pop();
        else if (k === 'up') t.f.row = 'device';
        else if (k === 'down') t.f.row = n && n.duration ? 'bar' : 'controls';
        else if (k === 'ok') t.fact = true;
        return;
      }
      if (t.f.row === 'bar') {
        /* The progress bar: Left/Right move 10 seconds, the song jumps there once you stop. */
        if (k === 'back') { seek.at = null; pop(); }
        else if (k === 'up') t.f.row = t.factOk && !t.lyrics ? 'fact' : 'device';
        else if (k === 'down' || !n || !n.duration) { t.f.row = 'controls'; if (t.lyrics && t.f.b === 3) t.f.b = typeof t.f.top === 'number' ? t.f.top : 1; }
        else if (k === 'left' || k === 'right') seekBy(n, k === 'left' ? -10000 : 10000);
        else if (k === 'ok') commitSeek();
        return;
      }
      if (t.f.row === 'volume' || t.f.row === 'like') {
        /* The volume pill and the heart follow Lyrics: in the button row without lyrics, in the row under
           the buttons with lyrics. − and + are buttons like the others; OK steps 5 %. */
        if (k === 'back') pop();
        else if (k === 'up') { if (t.lyrics) { t.f.row = 'controls'; t.f.b = typeof t.f.top === 'number' ? t.f.top : 1; } else t.f.row = npAbove(t, n); }
        else if (t.f.row === 'like') {
          if (k === 'ok') toggleLike(n);
          else if (k === 'left' && vol) { t.f.row = 'volume'; t.f.v = 1; }
          else if (k === 'left') { t.f.row = 'controls'; t.f.b = 3; }
        }
        else if (k === 'ok') setVolume((n && typeof n.volume === 'number' ? n.volume : 0) + (t.f.v ? 5 : -5));
        else if (k === 'right' && !t.f.v) t.f.v = 1;
        else if (k === 'right' && like) t.f.row = 'like';
        else if (k === 'left' && t.f.v) t.f.v = 0;
        else if (k === 'left') { t.f.row = 'controls'; t.f.b = 3; }
        return;
      }
      if (t.lyrics) {
        /* With lyrics open the buttons are two centred rows: previous, play/pause, next above;
           Lyrics, the volume and the heart below. Up and Down move between the rows. */
        if (k === 'back') pop();
        else if (t.f.b < 3) {
          if (k === 'up') t.f.row = n && n.duration ? 'bar' : 'device';
          else if (k === 'left' && t.f.b > 0) t.f.b--;
          else if (k === 'right' && t.f.b < 2) t.f.b++;
          else if (k === 'down') { t.f.top = t.f.b; t.f.b = 3; }
          else if (k === 'ok') spotifyKey(['prev', 'toggle', 'next'][t.f.b]);
        } else {
          if (k === 'up') t.f.b = typeof t.f.top === 'number' ? t.f.top : 1;
          else if (k === 'right' && vol) { t.f.row = 'volume'; t.f.v = 0; }
          else if (k === 'right' && like) t.f.row = 'like';
          else if (k === 'ok') toggleLyrics(t);
        }
        return;
      }
      if (k === 'back') pop();
      else if (k === 'up') t.f.row = npAbove(t, n);
      else if (k === 'left' && t.f.b > 0) t.f.b--;
      else if (k === 'right' && t.f.b < 3) t.f.b++;
      else if (k === 'right' && vol) { t.f.row = 'volume'; t.f.v = 0; }
      else if (k === 'right' && like) t.f.row = 'like';
      else if (k === 'ok' && t.f.b === 3) toggleLyrics(t);
      else if (k === 'ok') spotifyKey(['prev', 'toggle', 'next'][t.f.b]);
    },
    point: function (t, z, i) {
      if (z === 'npdevrow' && t.dev) { t.dev.i = i; deviceKey(t, 'ok'); }
      else if (t.dev) return;
      else if (t.fact) t.fact = false;
      else if (z === 'np') { t.f.row = 'controls'; t.f.b = i; this.key(t, 'ok'); } else if (z === 'npbar') t.f.row = 'bar';
      else if (z === 'npvol') { t.f.row = 'volume'; t.f.v = i ? 1 : 0; this.key(t, 'ok'); }
      else if (z === 'nplike') { t.f.row = 'like'; this.key(t, 'ok'); }
      else if (z === 'npfact' && t.factOk) { t.f.row = 'fact'; t.fact = true; }
      else if (z === 'npdev') { t.f.row = 'device'; openDevices(t); }
    }
  };
  /* Spotify Connect devices: a list over Now playing. Only devices that are on and signed in to
     Spotify appear; OK moves the music there and keeps it playing (or paused). */
  function openDevices(t) {
    if (!spotifyOn()) return;
    t.dev = { list: null, err: '', i: 0, top: 0, busy: '' };
    render();
    FS.devices(function (err, list) {
      if (top() !== t || !t.dev) return;
      t.dev.err = err || ''; t.dev.list = list || [];
      t.dev.i = Math.max(0, t.dev.list.map(function (d) { return d.active; }).indexOf(true));
      render();
    });
  }
  function deviceKey(t, k) {
    var d = t.dev, list = d.list || [], dev = list[d.i], play;
    if (k === 'back') { t.dev = null; return; }
    if (d.busy) return;
    if (k === 'up' && d.i > 0) d.i--;
    else if (k === 'down' && d.i < list.length - 1) d.i++;
    else if (k === 'ok' && d.err) openDevices(t);
    else if (k === 'ok' && dev) {
      if (dev.active) { t.dev = null; return; }
      if (dev.restricted) { showToast(T('Spotify doesn’t let apps control {0}.', dev.name)); return; }
      d.busy = dev.id; play = spot.now ? spot.now.playing : true;
      FS.transfer(dev.id, play, function (err) {
        if (top() === t) t.dev = null;
        if (err) showToast(spotifyErrText(err));
        else { showToast(T('Playing on {0}', dev.name)); if (spot.now) { spot.now.device = dev.name; spot.now.deviceId = dev.id; } }
        render(); spotifyPoll(1500);
      });
    }
  }
  function deviceIcon(type) { type = String(type).toLowerCase(); return icon(type === 'smartphone' || type === 'tablet' ? 'phone' : type === 'computer' ? 'computer' : type === 'tv' || type === 'castvideo' || type === 'stb' || type === 'gameconsole' ? 'tv' : 'speaker'); }
  /* When the devices arrive the panel grows from the loading frame to the list's height and the rows
     fade in one after another; later renders (focus moves) neither animate nor resize. */
  function growDevices(box, t) {
    var d = t.dev, from = box.className.indexOf('is-open') >= 0 ? box.offsetHeight : 0, arrived = d && d.list && !d.shown, to;
    /* While the rows are fading in, later renders wait, so a key press or a poll cannot restart them. */
    if (d && box._entering && !arrived) { box._pending = true; return; }
    if (arrived) { d.shown = true; d.enter = !REDUCED_MOTION; }
    box.className = 'np-devices' + (d ? ' is-open' : '');
    setHTML(box, devicesHtml(t));
    if (d) d.enter = false;
    if (!arrived || REDUCED_MOTION) return;
    box._entering = true; clearTimeout(box._grow);
    box._grow = setTimeout(function () { box._entering = false; if (box._pending) { box._pending = false; render(); } }, 460);
    /* The card behind the list grows with a transform only (no layout per frame on the TV). */
    to = box.offsetHeight;
    if (!from || to - from < 2) return;
    box.style.setProperty('--grow', (from / to).toFixed(4));
    box.className += ' grow-start'; box.offsetHeight;
    box.className = box.className.replace(/\s*grow-start/g, '');
  }
  /* At most DEV_VISIBLE rows show at once; the window follows the focus, with cues above and below. */
  var DEV_VISIBLE = 7;
  function devicesHtml(t) {
    var d = t.dev, rows, n, from, to;
    var head = '<h3 class="np-dev-title">' + esc(T('Play on')) + '</h3>';
    if (!d) return '';
    if (!d.list) return head + '<p class="np-dev-note is-wait">' + esc(T('Looking for your Spotify devices…')) + '</p>';
    if (d.err) return head + '<p class="np-dev-note">' + esc(spotifyErrText(d.err)) + '</p><p class="np-dev-hint">' + esc(T('OK tries again.')) + '</p>';
    if (!d.list.length) return head + '<p class="np-dev-note">' + esc(T('No Spotify devices are on right now. Open Spotify on the device you want, then try again.')) + '</p>';
    n = d.list.length;
    if (d.i < d.top) d.top = d.i;
    if (d.i > d.top + DEV_VISIBLE - 1) d.top = d.i - DEV_VISIBLE + 1;
    d.top = clamp(d.top, 0, Math.max(0, n - DEV_VISIBLE));
    from = d.top; to = Math.min(n, from + DEV_VISIBLE);
    rows = d.list.slice(from, to).map(function (v, k) {
      var i = from + k, entering = d.enter;
      return '<button type="button" tabindex="-1" class="np-dev-row' + (entering ? ' is-entering' : '') + (i === d.i ? ' is-focus' : '') + (v.active ? ' is-active' : '') + (v.restricted ? ' is-restricted' : '') + (d.busy === v.id ? ' is-busy' : '') + '"' + (entering ? ' style="animation-delay:' + (60 + k * 25) + 'ms"' : '') + ' data-z="npdevrow" data-i="' + i + '">'
        + deviceIcon(v.type) + '<span class="np-dev-name">' + esc(v.name) + (v.restricted ? '<small>' + esc(T('Can’t be controlled here')) + '</small>' : '') + '</span>'
        + (v.active ? icon('check', 'np-dev-tick') : d.busy === v.id ? '<span class="np-dev-wait">…</span>' : '') + '</button>';
    }).join('');
    return '<h3 class="np-dev-title">' + esc(T('Play on')) + (n > DEV_VISIBLE ? '<span class="np-dev-count">' + (d.i + 1) + ' / ' + n + '</span>' : '') + '</h3>'
      + '<div class="np-dev-cue' + (from > 0 ? ' is-on' : '') + '" aria-hidden="true">' + icon('up') + '</div>'
      + '<div class="np-dev-list">' + rows + '</div>'
      + '<div class="np-dev-cue' + (to < n ? ' is-on' : '') + '" aria-hidden="true">' + icon('down') + '</div>';
  }
  var seek = { at: null, timer: null };
  function seekBy(n, delta) {
    var from = seek.at !== null ? seek.at : musicPos(n);
    seek.at = Math.max(0, Math.min(n.duration - 1000, from + delta));
    clearTimeout(seek.timer); seek.timer = setTimeout(commitSeek, 700);
    paintProgress();
  }
  function commitSeek() {
    var n = spot.now, to = seek.at;
    clearTimeout(seek.timer); seek.timer = null;
    if (to === null || !n) return;
    FS.control('seek', function (err) {
      seek.at = null;
      if (err) showToast(spotifyErrText(err));
      else { n.progress = to; n.at = Date.now(); n.ended = false; lyr.line = -2; lyr.snap = true; }
      render(); spotifyPoll(1200);
    }, to);
  }
  /* Volume of the device the music plays on, set with the − and + of the volume pill. The change shows
     at once and the PUT is sent shortly after, so repeated presses do not flood the API. */
  var volState = { v: null, timer: null, want: null, dev: '' };
  function volumeAvailable(n) { return !!(n && n.supportsVolume && typeof n.volume === 'number'); }
  function setVolume(v) {
    var n = spot.now; if (!n) return;
    volState.v = Math.max(0, Math.min(100, Math.round(v)));
    n.volume = volState.v;
    volState.want = null;
    clearTimeout(volState.timer); volState.timer = setTimeout(commitVolume, 350);
    render();
  }
  function commitVolume() {
    var to = volState.v; clearTimeout(volState.timer); volState.timer = null;
    if (to === null) return;
    FS.control('volume', function (err) {
      volState.v = null;
      if (err) { volState.want = null; showToast(spotifyErrText(err)); } else { volState.want = to; volState.dev = spot.now && spot.now.deviceId || ''; }
      render(); spotifyPoll(1200);
    }, to);
  }
  /* The remote's volume keys: while Now playing is open and the device the music plays on takes a volume,
     they are registered with the TV and change that device's volume like the pill (5 % a press; held, a
     step every 200 ms; Mute goes to 0 and back). Anywhere else they are given back and set the TV. */
  var VOL_KEYS = { volup: 'VolumeUp', voldown: 'VolumeDown', volmute: 'VolumeMute' }, volKeysOn = false, volRepeatAt = 0, volBefore = 0;
  function volumeKeysWanted() { return top().id === 'nowplaying' && spotifyOn() && volumeAvailable(spot.now); }
  function syncVolumeKeys() {
    var want = volumeKeysWanted();
    if (want === volKeysOn || !window.tizen || !tizen.tvinputdevice) return;
    volKeysOn = want;
    Object.keys(VOL_KEYS).forEach(function (k) {
      try { if (want) tizen.tvinputdevice.registerKey(VOL_KEYS[k]); else tizen.tvinputdevice.unregisterKey(VOL_KEYS[k]); } catch (e) { /* not on this remote */ }
    });
  }
  function volumeKey(k, held) {
    var n = spot.now, v;
    if (!volumeKeysWanted()) return;
    if (held && (k === 'volmute' || Date.now() - volRepeatAt < 200)) return;
    volRepeatAt = Date.now();
    v = Math.round(n.volume);
    if (k === 'volmute') { if (v > 0) { volBefore = v; setVolume(0); } else setVolume(volBefore || 20); }
    else setVolume(v + (k === 'volup' ? 5 : -5));
  }
  /* Speakers report back a volume near, not at, the one that was set: an Echo set to 42 % answers 38, then
     41, while it plays at the new level. Showing each report made the presses look miscounted, so after a
     change the pill keeps the value you chose as long as Spotify's reports stay within 8 % of it on the
     same device. A report further off means the volume was changed elsewhere (the phone, Alexa by voice),
     and from then on the pill shows Spotify's value again. */
  var VOLUME_SLACK = 8;
  function volumeSeen(now) {
    if (!now) { volState.want = null; return; }
    if (volState.v !== null) { now.volume = volState.v; return; }
    if (volState.want === null || typeof now.volume !== 'number') return;
    if ((now.deviceId || '') !== volState.dev || Math.abs(now.volume - volState.want) > VOLUME_SLACK) volState.want = null;
    else now.volume = volState.want;
  }
  /* Colour-button legend: bottom left, beside where the remote's colour picker appears. */
  /* The remote's on-screen colour picker does not reach the app (checked with the remote test), so the
     legend shows with the top row, always, or never; a colour key also shows it for four seconds. */
  var legend = { until: 0, timer: null };
  /* onOpen: Home opened or came back; 'pressed' shows the legend only after a button. */
  function showLegend(ms, onOpen) { if (onOpen && S.c.keyHints === 'pressed') return; legend.until = Date.now() + ms; clearTimeout(legend.timer); legend.timer = setTimeout(render, ms + 50); render(); }
  function keyBadge(slot) { return COLOURS.indexOf(slot) >= 0 ? '<span class="key-dot key-' + slot + '"></span>' : '<span class="key-text">' + esc({ chup: 'CH+', chdown: 'CH−', guide: 'GUIDE' }[slot]) + '</span>'; }
  /* The remote's on-screen colour picker does not reach the app, so the legend is a row of chips above
     the Dock, near where the eye already is: for a few seconds when Home opens and after a button, or
     always. Only assigned buttons appear. */
  function legendRows() {
    return SLOTS.filter(function (c) { var t = S.c.alexaKeys[c]; return t && (/^app:/.test(t.id) || (isSpotify(t.id) ? spotifyOn() : alexaOn() && targetName(t))); });
  }
  function legendOn() { return S.c.keyHints === 'always' || (S.c.keyHints === 'auto' || S.c.keyHints === 'pressed') && Date.now() < legend.until; }
  function keyLegendHtml() {
    if (S.c.keyHints === 'off') return '';
    return legendRows().map(function (c) {
      var t = S.c.alexaKeys[c], p = /^(spotify|app):/.test(t.id) ? null : targetPower(t.id);
      return '<span class="legend-chip' + (p ? ' is-on' : '') + '">' + keyBadge(c) + '<span class="legend-name">' + esc(targetName(t)) + '</span></span>';
    }).join('');
  }
  function spotifySections() {
    if (!spotifyOn()) return [{ id: 'spotify-account', title: T('Account'), items: [{ action: 'spotify.connect', label: T('Connect Spotify'), description: T('Sign in on your phone') }],
      reason: T('Shows what is playing on any of your Spotify devices. Play/Pause on the remote controls it (Spotify Premium).') }];
    return [
      { id: 'spotifyShow', title: T('Now playing on Home'), horizontal: true, items: [choice('spotifyShow', 'on'), choice('spotifyShow', 'off')],
        reason: T('Play/Pause plays or pauses. Fast-forward and Rewind skip tracks, where the remote has them. More buttons: Connections → Remote buttons.') },
      { id: 'spotify-account', title: T('Account'), items: [{ action: 'spotify.signout', label: T('Sign out of Spotify'), description: T('HomeDeck forgets the sign-in') }],
        reason: spot.err && spot.err !== 'no device' ? spotifyErrText(spot.err) : '' }
    ];
  }
  function connectionsSections() {
    return [{ id: 'connections', title: '', items: [].concat(FA ? [{ action: 'conn.alexa', label: 'Alexa', description: !alexaOn() ? T('Not connected') : summary(S.c.alexaReadings.map(function (r) { return r.name; }).concat(liveTargets().map(targetName)).filter(function (n, i, a) { return n && a.indexOf(n) === i; }), 'Connected') }] : [])
      .concat(FS ? [{ action: 'conn.spotify', label: 'Spotify', description: !spotifyOn() ? T('Not connected') : spot.now ? spot.now.title + (spot.now.artist ? ' · ' + spot.now.artist : '') : T('Connected') }] : [])
      .concat(FC ? [{ action: 'conn.calendar', label: T('Calendar'), description: !FC.connected() ? T('Not connected') : summary(FC.list().map(function (c) { return c.name || T('Calendar {0}', c.index + 1); }), 'Connected') }] : [])
      .concat(FT ? [{ action: 'conn.bkk', label: T('BKK departures'), description: !bkkOn() ? T('Not connected') : summary(FT.picks().map(function (p) { return p.route + ' → ' + p.dir; }), 'Connected') }] : [])
      .concat(FI ? [{ action: 'conn.livetv', label: T('Live TV'), description: liveOn() ? livetvLine() : T('Not connected') }] : [])
      .concat(FK ? [{ action: 'conn.kifli', label: 'Kifli', description: !kifliOn() ? T('Not connected') : kif.next ? kifliLine(kif.next) : T('No delivery on the way') }] : [])
      .concat([{ action: 'alexa.list.keys', label: T('Remote buttons'), description: summary(SLOTS.filter(function (c) { return S.c.alexaKeys[c]; }).map(function (c) { return slotShort(c) + ': ' + targetName(S.c.alexaKeys[c]); }), 'Colour buttons, CH +, CH −, Guide') }]) }];
  }
  function connectionsSummary() { var on = []; if (alexaOn()) on.push('Alexa'); if (spotifyOn()) on.push('Spotify'); if (FC && FC.connected()) on.push(T('Calendar')); if (kifliOn()) on.push('Kifli'); if (bkkOn()) on.push('BKK'); if (liveOn()) on.push(T('Live TV')); return on.length ? on.join(', ') : T('Not connected'); }
  function spotifyForget() {
    var keys = {};
    FS.forget(); clearTimeout(spot.timer); spot.timer = null; spot.now = null; spot.err = '';
    SLOTS.forEach(function (c) { keys[c] = S.c.alexaKeys[c] && isSpotify(S.c.alexaKeys[c].id) ? null : S.c.alexaKeys[c]; });
    savePrefs({ alexaKeys: keys }, 'Spotify sign-out');
  }

  /* ---------- Kifli: the next grocery delivery ----------
     Read only, through Kifli's official MCP server (assets/kifli.js). The card sits beside the song:
     the day, and Kifli's own estimate ("about 17:22") or else the booked slot. Kifli says nothing
     about where the courier is, so neither does the card. */
  var kif = { next: null, err: '', timer: null, pair: null, phase: 'idle', url: '', detail: '', at: 0, done: null, doneTimer: null, seen: null };
  /* What an order has shown so far is kept while it stays the same order: Kifli withdraws its delivery
     message when the courier arrives, a few minutes before the order counts as delivered, and the sheet
     fell back to "Placed" with the booked slot. Once it was on the way, an order without a message is
     arriving: the progress, the last estimate and the bags stay, and the items can be ticked already. */
  function kfCarry(n) {
    var s = kif.seen;
    if (!n) return n;
    if (!s || s.id !== n.id) s = kif.seen = { id: n.id };
    if (!n.title && !n.message && s.onWay) n.arrived = true;
    if (n.onWay) s.onWay = true;
    if (n.title) s.title = n.title;
    if (n.eta) s.eta = n.eta;
    if (n.extra) s.extra = n.extra;
    if (s.onWay) n.onWay = true;
    n.title = n.title || s.title || ''; n.eta = n.eta || s.eta || ''; n.extra = n.extra || s.extra || '';
    return n;
  }
  function kfChecking() { return !!(kif.next ? kif.next.arrived : kifliDoneOn()); }
  function kifliOn() { return !!(FK && FK.connected()); }
  function kifliErrText(err) { return err === 'revoked' ? T('The Kifli sign-in no longer works. Connect again in Settings.') : T('Kifli didn’t answer ({0}).', err); }
  function kfTime(hm) { var p = String(hm || '').split(':'), h = +p[0]; if (S.c.clock === '12') h = h % 12 || 12; return p.length > 1 ? h + ':' + p[1] : ''; }
  function kfDate(day) { var p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function kfAt(slot, hm) { var d = kfDate(slot.day), p = hm.split(':'); d.setHours(+p[0], +p[1], 0, 0); return d.getTime(); }
  function kfDay(day) {
    var d = kfDate(day), today = new Date(), diff;
    today.setHours(0, 0, 0, 0); diff = Math.round((d.getTime() - today.getTime()) / 86400000);
    if (diff === 0) return T('Today');
    if (diff === 1) return T('Tomorrow');
    return S.c.lang === 'hu' ? (MONTHS.hu[d.getMonth()] + ' ' + d.getDate() + '.') : d.getDate() + ' ' + MONTHS.en[d.getMonth()];
  }
  function kfSlot(n) { return kfTime(n.slot.from) + '–' + kfTime(n.slot.to); }
  /* Kifli's estimate when it gives one, else the booked slot. */
  function kfWhen(n) { return n.eta ? T('about {0}', kfTime(n.eta)) : kfSlot(n); }
  /* Kifli says until when items can still be added to the order (`addItemsUntil`, absent once it is too
     late); never once the courier has left. */
  function kfAddable(n) { return !!(n && n.addUntil && !n.onWay && Date.now() < kfAt(n.addUntil, n.addUntil.time)); }
  function kfAddText(n) {
    var today = kfDay(n.addUntil.day) === T('Today');
    return T('Add items until {0}', (today ? '' : kfDay(n.addUntil.day).toLowerCase() + ' ') + kfTime(n.addUntil.time));
  }
  function kifliLine(n) { return kfDay(n.slot.day) + ' · ' + kfWhen(n) + (n.arrived ? ' · ' + T('Arriving') : n.delayed ? ' · ' + T('Delayed') : n.onWay ? ' · ' + T('On the way') : kfAddable(n) ? ' · ' + kfAddText(n) : ''); }
  /* After delivery the card stays for an hour, with the products, so the bags can be checked. */
  var KIFLI_DONE_MS = 3600000;
  function kifliDoneOn() { return !!(kif.done && Date.now() - kif.done.at < KIFLI_DONE_MS); }
  function kifliVisible() { return !!(kifliOn() && S.c.kifliShow !== 'off' && (kif.next || kifliDoneOn())); }
  /* Every 2 minutes from two hours before the slot until two hours after it, every 5 on the day,
     otherwise every 30 (15 with nothing ordered); nothing while hidden. */
  function kifliDelay() {
    var n = kif.next, now = Date.now(), start;
    if (kif.err) return kif.err === 'revoked' ? 30 * 60000 : 5 * 60000;
    if (!n) return 15 * 60000;
    if (n.arrived) return 30000;
    start = kfAt(n.slot, n.slot.from);
    if (now > start - 2 * 3600000 && now < kfAt(n.slot, n.slot.to) + 2 * 3600000) return 2 * 60000;
    return kfDay(n.slot.day) === T('Today') ? 5 * 60000 : 30 * 60000;
  }
  function kifliPoll(when) {
    clearTimeout(kif.timer); kif.timer = null;
    if (!kifliOn() || document.hidden || S.c.kifliShow === 'off') return;
    kif.timer = setTimeout(function () {
      kif.timer = null;
      FK.next(function (err, n) {
        var gone = !err && kif.next && (!n || n.id !== kif.next.id) ? kif.next : null;
        if (err) kif.err = err; else { kif.err = ''; kif.next = kfCarry(n); kif.at = Date.now(); }
        clearTimeout(kif.addTimer);
        if (n && kfAddable(n)) kif.addTimer = setTimeout(render, Math.min(2147483000, kfAt(n.addUntil, n.addUntil.time) - Date.now() + 1000));
        /* The order left the upcoming list: say "Delivered" for an hour, but only if Kifli says so. The
           list keeps the photos from while it was on its way. */
        if (gone) FK.delivered(gone.id, function (e, order) {
          if (e || !order) return;
          if (gone.list && gone.list.length) order.list = gone.list;
          order.placed = order.placed || gone.placed; order.extra = order.extra || gone.extra;
          kifliDone(gone.id, Date.now(), order);
        });
        /* After a restart: the delivered order the TV noticed earlier, if it is still recent. */
        else if (!err && !n && !kif.done && FK.lastDone() && Date.now() - FK.lastDone().at < KIFLI_DONE_MS) {
          (function (d) { FK.delivered(d.id, function (e, order) { if (!e && order && !kif.done) kifliDone(d.id, d.at, order, d.noTime); }); }(FK.lastDone()));
        }
        /* The TV did not see it arrive (off, or the app was updated): once per start, the latest delivered
           order counts if its slot ended less than an hour ago. Kifli gives no delivery time, so none is shown. */
        else if (!err && !n && !kif.done && !kif.lookedBack) {
          kif.lookedBack = true;
          FK.lastDelivered(function (e, order) {
            var end = order && order.slot ? kfAt(order.slot, order.slot.to) : 0;
            if (e || !order || kif.done || kif.next || Date.now() > end + KIFLI_DONE_MS || Date.now() < kfAt(order.slot, order.slot.from) - 3 * 3600000) return;
            kifliDone(order.id, Math.min(Date.now(), end), order, true);
          });
        }
        if (!kif.timer) kifliPoll(kifliDelay());
        render();
      });
    }, when === true ? 0 : typeof when === 'number' ? when : 60000);
  }
  function kifliDone(id, at, order, unknownTime) {
    kif.done = { id: id, at: at, order: order, noTime: !!unknownTime }; FK.markDone(id, at, unknownTime); clearTimeout(kif.doneTimer);
    kif.doneTimer = setTimeout(render, Math.max(1000, at + KIFLI_DONE_MS - Date.now() + 1000)); render();
  }
  function kifliSections() {
    if (!kifliOn()) return [{ id: 'kifli-account', title: T('Account'), items: [{ action: 'kifli.connect', label: T('Connect Kifli'), description: T('Sign in on your phone') }],
      reason: T('Shows your next Kifli delivery beside the song: the day, and Kifli’s estimated arrival or the booked time slot. HomeDeck only reads your orders.') }];
    return [
      { id: 'kifliShow', title: T('Next delivery on Home'), horizontal: true, items: [choice('kifliShow', 'on'), choice('kifliShow', 'off')],
        reason: kif.next ? T('Next: {0}.', kifliLine(kif.next)) : T('No delivery on the way. The card appears when you have one.') },
      { id: 'kifli-account', title: T('Account'), items: [{ action: 'kifli.signout', label: T('Sign out of Kifli'), description: T('HomeDeck forgets the sign-in') }],
        reason: kif.err ? kifliErrText(kif.err) : '' }
    ];
  }
  function kifliForget() {
    FK.forget(); clearTimeout(kif.timer); kif.timer = null; kif.next = null; kif.err = ''; kif.done = null; kif.lookedBack = false;
    render();
  }
  /* The Home card. OK on it opens the delivery details. */
  function kifliHtml(focus) {
    var n = kif.next, small, big;
    if (!kifliVisible()) return '';
    if (n && kfAddable(n) && !n.delayed) { small = kfAddText(n); big = n.eta ? kfWhen(n) : kfDay(n.slot.day) + ' ' + kfSlot(n); }
    else if (n) { small = n.arrived ? T('Arriving') : n.delayed ? T('Delayed') : n.onWay ? T('On the way') : kfDay(n.slot.day); big = kfWhen(n); }
    else if (kif.done.noTime) { small = kfDay(kif.done.order.slot.day); big = T('Delivered'); }
    else { small = T('Delivered'); big = fmtHM(kif.done.at); }
    return '<span class="cap-kifli' + (n && n.delayed ? ' is-late' : '') + (n ? '' : ' is-done') + (focus ? ' is-focus' : '') + '" data-z="kifli" data-i="0" data-action="home.kifli" role="button" aria-label="' + esc('Kifli: ' + small + ', ' + big) + '">'
      + '<span class="kifli-mark">' + icon(n ? 'van' : 'check') + '</span><span class="kifli-text"><span class="kifli-k">Kifli · ' + esc(small) + '</span><span class="kifli-t">' + esc(big) + '</span></span></span>';
  }
  /* Before delivery the sheet opens on Close; after it, on the first item to tick. */
  function openKifli() { push({ id: 'kifli', f: { b: 0, page: 0, i: 0, zone: kif.next && !kif.next.arrived ? 'close' : 'list' } }); kifliPoll(true); }
  /* Ticks for checking a delivered (or arriving) order, per order and item, kept in memory only. */
  var kifTicks = { id: 0, on: {} };
  function kifliTicks() { var id = kif.next ? (kif.next.arrived ? kif.next.id : 0) : kif.done && kif.done.id || 0; if (kifTicks.id !== id) kifTicks = { id: id, on: {} }; return kifTicks.on; }
  /* Two columns of items, nine rows to a page. The arrows move between the items and Left from the left
     column reaches Close; stepping past the last row of a page turns to the next page, so the list moves
     a whole page at a time, not row by row. After delivery OK ticks the focused item. */
  var KF_ROWS = 9;
  function kfFocusRow(box, i, list, on) {
    var row = i >= 0 ? box.querySelector('.kf-row[data-i="' + i + '"]') : null, name = row && row.querySelector('.kf-name');
    if (!row || !list[i]) return;
    if (on) row.classList.add('is-focus'); else row.classList.remove('is-focus');
    name.innerHTML = on ? mq(list[i].name) : esc(list[i].name);
  }
  V.kifli = {
    sheet: true,
    key: function (t, k) {
      var n = kif.next, d = !n && kifliDoneOn() ? kif.done.order : null, list = (n || d) && (n || d).list || [], i = clamp(t.f.i || 0, 0, Math.max(0, list.length - 1)), ticks;
      if (k === 'back') { pop(); return; }
      if (!list.length || t.f.zone !== 'list') {
        if (k === 'ok') pop();
        else if (list.length && (k === 'right' || k === 'up' || k === 'down')) { t.f.zone = 'list'; t.f.i = i; }
        return;
      }
      if (k === 'left' && i % 2 === 1) t.f.i = i - 1;
      else if (k === 'left') t.f.zone = 'close';
      else if (k === 'right' && i % 2 === 0 && i + 1 < list.length) t.f.i = i + 1;
      else if (k === 'up' && i >= 2) t.f.i = i - 2;
      else if (k === 'down') t.f.i = Math.min(list.length - 1, i + 2);
      else if (k === 'ok' && kfChecking()) { ticks = kifliTicks(); if (ticks[i]) delete ticks[i]; else ticks[i] = true; }
    },
    point: function (t, z, i) {
      if (z === 'act') { pop(); return; }
      if (z === 'kfitem') { t.f.zone = 'list'; t.f.i = i; if (kfChecking()) this.key(t, 'ok'); }
    }
  };

  /* ---------- BKK departures ----------
     Up to three chosen routes at their stops, from BKK FUTÁR (assets/bkk.js), on a panel under the
     calendar: the route in its own colours, where it goes, and the next departures in minutes. OK on the
     panel opens every departure at those stops for the next hour and a half. */
  var tr = { stops: [], err: '', at: 0, timer: null, tick: null, pair: null, phase: 'idle', url: '', detail: '' };
  var rt = { pair: null, phase: 'idle', url: '', detail: '' };
  function bkkOn() { return !!(FT && FT.connected()); }
  function transitVisible() { return !!(bkkOn() && S.c.bkkShow !== 'off' && FT.picks().length); }
  function trErrText(err) { return err === 'key' ? T('BKK did not accept the API key. Choose the departures again in Settings.') : err === 'busy' ? T('BKK asks to wait a little.') : T('BKK didn’t answer ({0}).', err); }
  function trMins(at) { return Math.floor((at * 1000 - Date.now()) / 60000); }
  function trWhen(at) { var m = trMins(at); return m <= 0 ? T('now') : T('{0} min', m); }
  function trBadge(d, cls) { return '<span class="tr-badge' + (cls ? ' ' + cls : '') + '" style="background:#' + d.color + ';color:#' + d.text + '">' + esc(d.route || '?') + '</span>'; }
  /* The next departures of one chosen route, from the last answer; past ones dropped as time goes on. */
  function trNext(p, n) {
    var stop = tr.stops.filter(function (s) { return s.id === p.stopId; })[0], now = Date.now() / 1000 - 30;
    return stop ? stop.list.filter(function (d) { return d.routeId === p.routeId && d.at > now; }).slice(0, n || 3) : [];
  }
  /* Every minute while shown, every 30 seconds with the departures open; nothing while hidden. */
  function transitPoll(when) {
    clearTimeout(tr.timer); tr.timer = null;
    if (!transitVisible() || document.hidden) return;
    tr.timer = setTimeout(function () {
      tr.timer = null;
      FT.departures(function (err, stops) {
        if (err) tr.err = err; else { tr.err = ''; tr.stops = stops; tr.at = Date.now(); }
        if (!tr.timer) transitPoll(err === 'key' ? 30 * 60000 : top().id === 'transit' ? 30000 : 60000);
        render();
      });
    }, when === true ? 0 : typeof when === 'number' ? when : 60000);
  }
  /* The minutes count down between answers. */
  setInterval(function () { if (transitVisible() && !document.hidden && tr.at) render(); }, 20000);
  function transitPanelHtml(focus) {
    if (!transitVisible()) return '';
    /* Compact: the route number and when it leaves, without where it goes. */
    var compact = S.c.bkkView === 'compact';
    var rows = FT.picks().map(function (p) {
      var next = trNext(p, 3), first = next[0];
      return '<span class="tr-row">' + trBadge(p) + (compact ? '' : '<span class="tr-to">' + esc(first && first.to || p.dir || p.stop) + '</span>')
        + (first ? '<span class="tr-times">' + (first.live ? '<i class="tr-live" aria-label="' + esc(T('Live')) + '"></i>' : '') + '<b>' + esc(trWhen(first.at)) + '</b>'
          + (next.length > 1 ? '<span class="tr-more">' + next.slice(1).map(function (d) { return esc(String(Math.max(0, trMins(d.at)))); }).join(', ') + '</span>' : '') + '</span>'
          : '<span class="tr-times tr-none">' + esc(tr.at ? T('No departure soon') : '…') + '</span>') + '</span>';
    }).join('');
    return '<span class="cap-panel tr-panel' + (compact ? ' is-compact' : '') + (focus ? ' is-focus' : '') + '" data-z="transit" data-i="0" data-action="home.transit" role="button"><span class="cap-row cap-when">' + esc(T('Departures')) + '</span>' + rows + '</span>';
  }
  function bkkSections() {
    if (!bkkOn()) return [{ id: 'bkk-connect', title: T('BKK departures'), items: [{ action: 'bkk.connect', label: T('Choose departures'), description: T('On your phone, with your FUTÁR API key') }],
      reason: T('Shows the next departures of up to three routes under the calendar. FUTÁR needs a free personal API key from opendata.bkk.hu.') }];
    return [
      { id: 'bkkShow', title: T('Departures on Home'), horizontal: true, items: [choice('bkkShow', 'on'), choice('bkkShow', 'off')], reason: tr.err ? trErrText(tr.err) : '' },
      { id: 'bkkView', title: T('Widget view'), horizontal: true, items: [choice('bkkView', 'full'), choice('bkkView', 'compact')], reason: T('Compact shows only the route number and when it leaves.') },
      /* Each row has its own action: the focus is kept by action, so rows sharing one could not be walked (0.57.12). */
      { id: 'bkk-routes', title: T('Routes'), items: FT.picks().map(function (p, i) { return { action: 'bkk.route.' + i, label: p.dir ? p.route + ' → ' + p.dir : p.route, description: p.stop }; })
        .concat([{ action: 'bkk.connect', label: T('Change routes'), description: T('On your phone') }]) },
      { id: 'bkk-account', title: T('API key'), items: [{ action: 'bkk.signout', label: T('Forget the BKK departures'), description: T('The API key and the routes') }] }
    ];
  }
  function bkkForget() { FT.forget(); clearTimeout(tr.timer); tr.timer = null; tr.stops = []; tr.err = ''; tr.at = 0; render(); }
  function openTransit() { push({ id: 'transit', f: {} }); transitPoll(true); }
  V.transit = {
    sheet: true,
    key: function (t, k) { if (k === 'back' || k === 'ok') { pop(); transitPoll(60000); } },
    point: function (t, z) { if (z === 'act') this.key(t, 'ok'); }
  };

  /* ---------- Live TV ----------
     The channels of one M3U playlist (assets/iptv.js), full screen. Opening it tunes the channel watched
     last; CH + and CH − step through the group it was chosen from, OK (or Guide, Up, Down) opens the
     channel list over the picture and Back leaves. The list has the playlist's groups on the left and their
     channels on the right; only the rows in view are drawn, so long playlists stay quick. */
  var lt = { phase: '', url: '', detail: '', pair: null, err: '', added: null, st: '', why: '', panel: false, col: 'channels', g: 0, i: 0, pg: 0, now: -1, banner: 0, bannerTimer: null, keys: false,
    menu: null, grid: null, paused: 0, pauseAt: -1, shifted: false, recPlay: null, pauseTimer: null, resumed: 0, tunedAt: 0, slowTimer: null, info: null, pick: null, back: null, hold: null, moving: false, alert: null, audio: null, radio: false, song: '', songFor: -1, prev: '', prevG: 0, backTimer: null };
  var LT_ROWS = 11, LIVE_KEYS = { chup: 1, chdown: 1, guide: 1, playpause: 1, play: 1, pause: 1, info: 1, ffwd: 1, rew: 1 }, LIVE_MEDIA = { playpause: 'MediaPlayPause', play: 'MediaPlay', pause: 'MediaPause', info: 'Info', ffwd: 'MediaFastForward', rew: 'MediaRewind' }, ltCache = { at: -1, lang: '', marks: -1, groups: null };
  var LOGO_ROWS = 7, LTG_ROWS = 7, GRID_SPAN = 150 * 60000, GRID_STEP = 30 * 60000, GRID_W = 1372, PICK_ROWS = 9, LT_NAME_MAX = 40;
  function liveOn() { return !!(FI && FI.connected()); }
  /* What the server sent instead, e.g. "a web page · text/html · 3 KB": no content, so nothing secret. */
  function livetvWhat() {
    var w = FI.what();
    if (!w) return '';
    return [T({ empty: 'an empty answer', html: 'a web page', json: 'JSON data', other: 'other data' }[w.kind]), w.type, w.size ? (w.size < 1024 ? w.size + ' B' : Math.round(w.size / 1024) + ' KB') : ''].filter(Boolean).join(' · ');
  }
  function livetvErrShort(err) { return err === 'format' ? T('not an M3U playlist: {0}', livetvWhat()) : err === 'empty' ? T('no channels') : err; }
  function livetvErrText(err) {
    return err === 'format' ? T('This address does not give an M3U playlist; it gave {0}.', livetvWhat()) : err === 'empty' ? T('The playlist has no channels.')
      : err === 'offline' ? T('Can’t reach the playlist. Check the connection.') : T('The playlist could not be read ({0}).', err);
  }
  /* The programme guide (m3): the files the playlists name, guide addresses of one's own, and the public
     guide of the playlist's country where they name none (iptv.js autoGuides). */
  function livetvGuideSection() {
    var g = FI.guide(), auto = g.auto && g.auto.length, own = FI.guides ? FI.guides() : [];
    if (!FI.guides) return null;
    return { id: 'livetv-guide', title: T('Programme guide'), items: [
      { action: 'livetv.guide.auto', ok: 'Change', toggle: FI.guideAuto(), label: T(FI.guideAuto() ? 'Public guide when the playlist names none: on' : 'Public guide when the playlist names none: off'),
        description: auto ? T('In use: {0}', g.auto[0].split('/').pop()) + (g.state === 'failed' ? ' · ' + T('Could not be read ({0}).', g.why || '?') : g.state === 'loading' ? ' · ' + T('Reading…') : g.state === 'ready' ? ' · ' + T('Programme guide for {0} channels', g.channels) : '')
          : T('epgshare01’s guide of the playlist’s country, for a playlist (like iptv-org’s) that names no guide file.') },
      { action: 'livetv.guide.add', label: T('Add a guide address'), description: T('An XMLTV file (.xml or .xml.gz), read beside the playlist’s own.') }
    ].concat(own.map(function (u, i) {
      var arming = lt.guideDrop === u && Date.now() - lt.guideDropAt < 6000;
      return { action: 'livetv.guide.' + i, ok: 'Remove', label: u.replace(/^https?:\/\//, '').split('/')[0] + ' · ' + u.split('/').pop(), description: arming ? T('OK again removes it') : u };
    })) };
  }
  function livetvGuideType() { push({ id: 'wifitype', field: 'ltguide', draft: 'https://', chars: URL_CHARS, max: 400, quick: ['https://', '/', '.', '.xml', '.xml.gz'], f: {} }); }
  function livetvGuideTyped(t) {
    var r = FI.addGuide(String(t.draft || '').trim());
    if (r === 'bad') { showToast(T('This does not look like an address: it starts with http:// or https://')); return; }
    pop();
    showToast(T(r === 'have' ? 'This guide is already there' : r === 'full' ? 'No room: {0} guide addresses at most' : 'Guide added: it is read now', 5));
  }
  function livetvOmdbType() { push({ id: 'wifitype', field: 'ltomdb', draft: '', chars: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', max: 40, f: {} }); }
  function livetvOmdbTyped(t) {
    showToast(T('Asking OMDb whether it takes the key…'));
    FR.setKey(t.draft, function (err) {
      if (err === 'bad') showToast(T('An OMDb key is 6 to 40 letters and digits, as in the email.'));
      else if (err) showToast(T('OMDb did not accept this key. Check it in the email.'));
      else { if (top() === t) pop(); showToast(T('Done. The guide shows IMDb and Metacritic scores of films and series OMDb finds.')); }
      render();
    });
  }
  function livetvGuideKey(i) {
    var u = FI.guides()[i];
    if (!u) return;
    if (lt.guideDrop === u && Date.now() - lt.guideDropAt < 6000) { lt.guideDrop = null; FI.removeGuide(u); showToast(T('Guide removed')); }
    else { lt.guideDrop = u; lt.guideDropAt = Date.now(); setTimeout(function () { if (lt.guideDrop && Date.now() - lt.guideDropAt >= 6000) { lt.guideDrop = null; render(); } }, 6100); }
    render();
  }
  /* Removing a playlist takes OK twice within six seconds. */
  function livetvListKey(i) {
    var l = FI.lists()[i];
    if (!l) return;
    if (lt.listDrop && lt.listDrop.url === l.url && Date.now() - lt.listDrop.at < 6000) { lt.listDrop = null; FI.removeList(l.url); ltCache.at = -1; showToast(T('Playlist removed: {0}', l.name || l.host)); }
    else { lt.listDrop = { url: l.url, at: Date.now() }; setTimeout(function () { if (lt.listDrop && Date.now() - lt.listDrop.at >= 6000) { lt.listDrop = null; render(); } }, 6100); }
    render();
  }
  function livetvLine() {
    var n = FI.channels().length, g = FI.guide();
    var more = FI.lists().length - 1;
    return (n ? T('{0} channels', n) + ' · ' : '') + FI.host() + (more > 0 ? ' ' + T('+ {0} more playlists', more) : '') + (n ? ' · ' + livetvGuideText(g) : '');
  }
  /* The programme guide's state in a few words: the files named in the playlist's first line. */
  function livetvGuideText(g) {
    if (g.state === 'ready') return T('Programme guide for {0} channels', g.channels);
    if (g.state === 'loading' || g.state === 'stale') return T('Reading the programme guide…');
    if (g.state === 'failed') return T('No programme guide: {0}', g.why === 'no file' ? T('none of its files is for these channels') : g.why === 'no match' ? T('it lists none of these channels') : g.why === 'format' ? T('not XMLTV') : g.why);
    return T('No programme guide in the playlist');
  }
  /* The phone app leaves out what needs the phone as a second screen (a QR code to scan) or a TV to turn
     off. */
  var LIVE_ONLY_OFF = { 'livetv.connect': 1, 'livetv.power': 1, 'livetv.poweralexa': 1 };
  function liveOnlySections(list) {
    var out = list.map(function (sec) { var c = {}, k; for (k in sec) if (sec.hasOwnProperty(k)) c[k] = sec[k]; c.items = (sec.items || []).filter(function (it) { return it && !LIVE_ONLY_OFF[it.action]; }); return c; })
      .filter(function (sec) { return sec.items.length; });
    /* How large everything is on this device, before the address (the last section). */
    out.splice(Math.max(0, out.length - 1), 0, { id: 'livetv-display', title: T('Display'), items: [{ action: 'livetv.scale', ok: 'Change', label: T('Size: {0}', mbScale() + '%'),
      description: T('How large everything is on this phone or tablet: larger reads more easily, smaller fits more. OK: the next size (75 to 140%).') }] });
    return out;
  }
  function livetvSections() {
    if (!liveOn()) return [{ id: 'livetv-connect', title: T('Live TV'), items: [{ action: 'livetv.connect', label: T('Add a playlist'), description: T('On your phone: the M3U address from your TV provider') }, livetvTypeItem()],
      reason: T('Watch the channels of an M3U playlist full screen. Use only playlists you are entitled to; HomeDeck brings no channels of its own.') }];
    return [
      { id: 'livetv-list', title: T('Playlist'), items: [
        { action: 'livetv.open', label: T('Open Live TV'), description: livetvLine() },
        FI.hasPlaylist() ? { action: 'livetv.refresh', ok: 'Read it now', label: T('Read the playlist again'), description: FI.loading() ? T('Reading…') : FI.readAt() ? T('Read at {0}', fmtHM(FI.readAt())) : FI.error() ? livetvErrText(FI.error()) : T('When Live TV opens') } : null,
        FI.buffer() ? { action: 'livetv.buffer', ok: 'Change', label: T('Load ahead: {0} seconds', FI.buffer()), description: T('More rides out a slow server, but channels start later.') }
          : { action: 'livetv.buffer', ok: 'Change', label: T('Load ahead: automatic'), description: !SHIFT ? T('Channels start after 6 seconds.') : T('Channels start after 6 seconds; one whose server keeps sending late plays from the timeshift recording, about 30 seconds behind live ({0} so far).', FI.slowCount()) },
        { action: 'livetv.connect', label: T('Add from the phone'), description: T('Another playlist (up to {0}), or single channels. The TV checks them first.', FI.maxLists) },
        livetvTypeItem(),
        SHIFT && SHIFT.supported() ? { action: 'livetv.shift', ok: 'Change', label: T(TB('Timeshift to a USB drive: {0}', 'Timeshift: {0}'), shiftName()), description: shiftLine() } : null,
        recOn() ? { action: 'livetv.reclate', ok: 'Change', label: T('Recordings go on after the end: {0} min', REC.late()), description: T('Programmes often run later than the guide says: 3, 15, 30 or 60 minutes. It applies to what records now too.') } : null,
        window.FrameUsbProbe ? { action: 'livetv.usbprobe', label: T(TB('USB timeshift test', 'Timeshift storage test')), description: T(TB('Whether this TV can record Live TV to a USB drive and play it back. Takes about a minute.', 'Whether this box can record Live TV to a USB drive or its own storage and play it back. Takes about a minute.')) } : null,
        { action: 'livetv.sort', ok: 'Change', label: T('Channel order: {0}', ltSortName()), description: T('In every group.') },
        powerItem(), alexaOn() ? powerAlexaItem() : null,
        { action: 'livetv.check', ok: 'Change', toggle: FI.checking(), label: T(FI.checking() ? 'Check the channels: on' : 'Check the channels: off'), description: T('While Live TV is open, every channel is asked in turn whether its server answers, the ones on the screen first; one that does not gets a ! and waits under Not answering until it answers again. Turn it off if your provider allows only one connection at a time.') },
        FR ? { action: 'livetv.ratings', label: T(FR.connected() ? 'Film ratings in the guide: on' : 'Film ratings in the guide: off'), description: ratingsLine() } : null,
        livetvTabsItem()].filter(Boolean),
        reason: T('CH + and CH − change the channel, OK opens the channel list and Back returns to Home. A remote button can open Live TV: Connections → Remote buttons.') },
      livetvGuideSection(),
      FI.lists().length > 1 ? { id: 'livetv-lists', title: T('Playlists'), items: FI.lists().map(function (l, i) {
        var arming = lt.listDrop && lt.listDrop.url === l.url && Date.now() - lt.listDrop.at < 6000;
        return { action: 'livetv.list.' + i, ok: 'Remove', label: (l.name || l.host) + (l.first ? ' · ' + T('the first') : ''), description: arming ? T('OK again removes it and its channels') : (l.count ? T('{0} channels', l.count) : '') + (l.err ? (l.count ? ' · ' : '') + livetvErrText(l.err) : '') };
      }), reason: T('Their channels show together; groups of the same name are one tab. Each is read again on its own.') } : null,
      { id: 'livetv-account', title: T('Address'), items: [FR && FR.connected() ? { action: 'livetv.ratingsForget', ok: 'Forget it', label: T('Forget the OMDb key'), description: T('The guide then shows no ratings') } : null, { action: 'livetv.forget', label: T(FI.hasPlaylist() ? 'Forget the playlist' : 'Forget my channels'), description: FI.ownCount() ? T('HomeDeck forgets the address and your {0} own channels', FI.ownCount()) : T('HomeDeck forgets the address') }].filter(Boolean) }
    ].filter(Boolean);
  }
  /* What the ratings row says: how to turn them on, or how they are doing. */
  function ratingsLine() {
    if (!FR.connected()) return T(LIVE_ONLY ? 'IMDb and Metacritic scores beside films and series in the guide, with your own free OMDb key (omdbapi.com sends it by email). OK: type or paste it.' : 'IMDb and Metacritic scores beside films and series in the guide, with your own free OMDb key. OK connects it from the phone.');
    if (FR.bad()) return T(LIVE_ONLY ? 'OMDb no longer accepts the key. OK: type a new one.' : 'OMDb no longer accepts the key. OK sends a new one from the phone.');
    if (FR.limited()) return T(LIVE_ONLY ? 'OMDb’s daily limit is used up; scores come again later. OK: type another key.' : 'OMDb’s daily limit is used up; scores come again later. OK sends another key.');
    return T(LIVE_ONLY ? 'Scores of {0} programmes known · {1} lookups today. OK: type another key.' : 'Scores of {0} programmes known · {1} lookups today. OK sends another key.', FR.known(), FR.usedToday());
  }
  /* The group tabs as the playlist has them again: hidden ones back, names and order undone. */
  function livetvTabsItem() {
    var tabs = FI.tabs(), names = Object.keys(tabs.names).length;
    if (!tabs.hidden.length && !names && !tabs.order.length) return null;
    return { action: 'livetv.tabs', ok: 'Restore', label: T('Groups as the playlist has them'), description: [tabs.hidden.length ? T(tabs.hidden.length === 1 ? '{0} hidden group' : '{0} hidden groups', tabs.hidden.length) : '', names ? T('{0} renamed', names) : '', tabs.order.length ? T('order of your own') : ''].filter(Boolean).join(' · ') };
  }
  function shiftName() { var m = SHIFT.minutes(); return !m ? T('Off') : m >= 60 ? T(m === 60 ? '{0} hour' : '{0} hours', m / 60) : T('{0} minutes', m); }
  /* What the recorder is doing: why it does not record, or how much it keeps. */
  function shiftLine() {
    var st = SHIFT.status(), why = { noapi: 'This TV gives no access to USB drives', nodrive: 'No USB drive is plugged in', nopart: 'No partition of the USB drive takes a file', nothls: 'This channel cannot be recorded (not HLS): Pause works as before',
      audio: 'This channel’s sound comes separately: Pause works as before', key: 'This channel is encrypted: Pause works as before', format: 'This channel’s format is not recorded: Pause works as before',
      server: 'The channel’s server does not answer', write: 'Writing to the USB drive failed' }[st.why], mins;
    if (BOX) why = { noapi: 'This box gives no access to its storage', nodrive: 'No storage to record to', nopart: 'No storage of the box takes a file', write: 'Writing to the storage failed' }[st.why] || why;
    if (!st.on) return T(TB('Records the channel you watch to a USB drive, so Play after Pause goes on where you paused, and ◀ goes back.', 'Records the channel you watch to a USB drive or the box’s own storage, so Play after Pause goes on where you paused, and ◀ goes back.'));
    if (why) return T(why) + (st.detail ? ' (' + st.detail + ')' : '');
    if (!st.seconds) return T('Records from when a channel plays in Live TV.');
    mins = Math.floor(st.seconds / 60);
    return T('Recording to {0}: {1} kept', T(st.drive), mins ? T('{0} min', mins) : T('{0} s', Math.round(st.seconds))) + (st.mbps ? ' · ' + T('writes {0} MB/s', st.mbps.toFixed(1)) : '') + (st.skipped ? ' · ' + T('{0} gaps', st.skipped) : '') + (st.level && st.level < st.best ? ' · ' + T('lower quality ({0} Mbit/s), the line is slow', (st.level / 1e6).toFixed(1)) : '');
  }
  if (SHIFT) SHIFT.onChange(function () { if (top().id === 'settings' || top().id === 'appearance' || (top().id === 'livetv' && (Date.now() < lt.banner || lt.paused))) render(); });
  function livetvRefresh() { FI.load(true, function () { render(); }); render(); }
  /* A new playlist puts the tile on Home (at the end), when there is room. */
  /* ---------- an address typed on the TV (0.80.38) ----------
     Without the phone and the relay: the keyboard in its address mode (no space; https://, /, . and
     .m3u on keys of their own), then the same checks as an address sent from the phone. */
  var URL_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:/.?=&-_~%#+@!$*,;';
  function livetvTypeItem() { return LIVE_ONLY ? { action: 'livetv.type', label: T('Type an address'), description: T('A playlist or a channel: type it, or paste it with the phone keyboard.') }
    : { action: 'livetv.type', label: T('Type an address on the TV'), description: T('Without the phone: a playlist or a channel, typed with the remote.') }; }
  function livetvType() { push({ id: 'wifitype', field: 'lturl', draft: 'https://', chars: URL_CHARS, max: 400, quick: ['https://', '/', '.', '.m3u', '.m3u8'], f: {} }); }
  function livetvTyped(t) {
    var text = String(t.draft || '').trim();
    if (!/^https?:\/\/[^\s\/.]+\.[^\s]+$/i.test(text)) { showToast(T('This does not look like an address: it starts with http:// or https://')); return; }
    pop();
    showToast(T('Checking the address…'));
    FI.addText(text, function () {}, function (err) {
      if (err === 'cancelled') return;
      if (err) { showToast(T('Not added: {0}', livetvErrShort(err))); return; }
      livetvAdded(); showToast(T('Added. Open Live TV to see the channels.'));
    }, { review: function (r) { push({ id: 'ltreview', r: r, top: 0, f: { zone: 'list', i: 0, a: 0 } }); render(); } });
  }
  function livetvAdded() {
    var c;
    ltCache.at = -1;
    if (!LIVE_APP || onHome(LIVE_APP.id) || S.c.home.length >= CAP) return;
    c = next(S.c.home.concat([LIVE_APP.id]), without(S.c.recent, LIVE_APP.id));
    write(c, 'Live TV added');
  }
  function livetvForget() {
    var c;
    ltHalt(); FI.forget(); ltCache.at = -1;
    if (onHome(LIVE_APP.id) && S.c.home.length > 1) {
      c = next(without(S.c.home, LIVE_APP.id), without(S.c.recent, LIVE_APP.id));
      if (c.lastApp === LIVE_APP.id) c.lastApp = c.home[0];
      write(c, 'Live TV removed');
    }
    render();
  }
  /* Favourites first (when there are any), then All channels and the playlist's groups without the
     hidden channels, and the hidden ones last, where they can be shown again. The playlist's groups (and
     My channels) come in the order, with the names, one gave them; hidden groups leave the tabs only. */
  /* Channels that do not answer get a tab of their own (0.80.39), out of the others but Favourites. What
     counts is taken when the list or the guide opens, so channels do not jump while one looks at them; the
     channel playing stays where it is. */
  var ltDown = {}, ltDownVer = 0;
  function ltDownSnap() {
    var now = {}, key = '';
    if (!FI || !FI.down) return;
    FI.channels().forEach(function (c) { if (c.n !== lt.now && FI.down(c.url)) { now[c.url] = 1; key += c.n + ','; } });
    if (key === ltDown._key) return;
    var gs = ltCache.groups || [], kp = (gs[lt.pg] || {}).key, kg = (gs[lt.g] || {}).key, n = (gs[lt.g] || { list: [] }).list[lt.i];
    now._key = key; ltDown = now; ltDownVer++;
    /* The group watched and the one shown follow by key; the focus stays on its channel where it can. */
    if (kp) { lt.pg = ltGroupAt(kp); if (lt.pg < 0) lt.pg = ltAll(); }
    if (kg) { lt.g = ltGroupAt(kg); if (lt.g < 0) lt.g = ltAll(); lt.i = Math.max(0, ltPos(ltGroups()[lt.g].list, n)); }
  }
  function ltGroups() {
    var gs, out, fav = [], hid = [], shown = [], tabs, mine = [], down = [], keep;
    if (ltCache.at !== FI.loadedAt() || ltCache.lang !== S.c.lang || ltCache.marks !== FI.marksAt() || ltCache.down !== ltDownVer) {
      gs = FI.groups();
      /* A channel that does not answer leaves every group, Favourites too, until it answers (0.80.40). */
      FI.channels().forEach(function (c) { if (FI.isHidden(c.n)) hid.push(c.n); else if (ltDown[c.url]) down.push(c.n); else { shown.push(c.n); if (FI.isFav(c.n)) fav.push(c.n); } });
      keep = function (n) { var c = FI.channel(n); return !FI.isHidden(n) && !(c && ltDown[c.url]); };
      out = fav.length ? [{ key: 'fav', name: T('Favourites'), list: fav }] : [];
      out.push({ key: 'all', name: T('All channels'), list: shown });
      tabs = FI.tabs();
      /* Groups of one's own first, before the playlist's. */
      FI.sets().forEach(function (x, at) {
        var list = hid.length || down.length ? x.list.filter(keep) : x.list, key = 'set:' + x.id;
        if (list.length && tabs.hidden.indexOf(key) < 0) mine.push({ key: key, name: x.name, base: x.name, list: list, custom: true, set: x.id, at: at - 1000, rank: tabs.order.indexOf(key) });
      });
      if (gs.length > 1 || mine.length) gs.forEach(function (g, at) {
        var list = hid.length || down.length ? g.list.filter(keep) : g.list, key = g.own ? 'own' : 'g:' + g.name, base = g.own ? T('My channels') : g.name || T('Other');
        if (list.length && tabs.hidden.indexOf(key) < 0) mine.push({ key: key, name: tabs.names[key] || base, base: base, list: list, custom: true, at: at, rank: tabs.order.indexOf(key) });
      });
      /* Arranged ones by their place; new groups of the playlist after them, as the playlist has them. */
      mine.sort(function (a, b) { return (a.rank < 0) - (b.rank < 0) || (a.rank >= 0 ? a.rank - b.rank : a.at - b.at); });
      out = out.concat(mine);
      if (down.length) out.push({ key: 'down', name: T('Not answering'), list: down });
      if (hid.length) out.push({ key: 'hidden', name: T('Hidden'), list: hid });
      if (FI.sort() !== 'list') out.forEach(function (g) { g.list = ltSorted(g.list); });
      ltCache = { at: FI.loadedAt(), lang: S.c.lang, marks: FI.marksAt(), down: ltDownVer, groups: out };
    }
    return ltCache.groups;
  }
  /* The channels by number (tvg-chno, or the place in the list) or by name, as Settings or a tab's
     options set it; the playlist's own order otherwise. */
  var ltCollate = (function () { try { 'a'.localeCompare('b', 'hu'); return function (a, b) { return a.localeCompare(b, 'hu', { sensitivity: 'base', numeric: true }); }; } catch (e) { return function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0; }; } }());
  function ltSorted(list) {
    var mode = FI.sort(), out = list.slice();
    out.sort(function (a, b) {
      var ca = FI.channel(a), cb = FI.channel(b);
      return (mode === 'num' ? ltNum(ca) - ltNum(cb) : ltCollate(ca.name, cb.name)) || a - b;
    });
    return out;
  }
  function ltSortName() { return T({ list: 'As in the playlist', num: 'By number', abc: 'A to Z' }[FI.sort()]); }
  function ltGroupAt(key) { var gs = ltGroups(), i; for (i = 0; i < gs.length; i++) if (gs[i].key === key) return i; return -1; }
  function ltAll() { return Math.max(0, ltGroupAt('all')); }
  /* Marking a channel changes the groups: the focus and the group being watched follow by key. */
  function ltMark(kind, n) {
    var gs = ltGroups(), kg = (gs[lt.g] || {}).key, kp = (gs[lt.pg] || {}).key, at;
    if (kind === 'fav') FI.toggleFav(n); else FI.toggleHidden(n);
    gs = ltGroups();
    lt.g = ltGroupAt(kg); if (lt.g < 0) lt.g = ltAll();
    lt.pg = ltGroupAt(kp); if (lt.pg < 0) lt.pg = ltAll();
    at = ltPos(gs[lt.g].list, n);
    lt.i = at >= 0 ? at : clamp(lt.i, 0, Math.max(0, gs[lt.g].list.length - 1));
  }
  function openLiveTv() {
    if (!FI) return;
    if (!FI.connected()) { openPair('livetv'); return; }
    if (top().id === 'livetv') return;
    push({ id: 'livetv', f: {} });
    lt.panel = false; lt.now = -1; lt.g = 0; lt.i = 0; lt.pg = 0; lt.col = 'channels'; lt.menu = null; lt.grid = null; lt.paused = 0; lt.pick = null; lt.back = null; lt.moving = false; lt.alert = null;
    FI.prepare(); ltLoad(false);
  }
  /* Recordings straight away (a remote button): in Live TV over what plays; from elsewhere Live TV opens
     on Recordings without tuning a channel, and Back from it returns Home. */
  function openRecordings() {
    if (!FI || !REC) return;
    if (top().id === 'livetv') { if (!lt.recPlay && FI.ready()) { lt.grid = null; ltOpenRecs(); render(); } return; }
    if (!FI.connected()) { openPair('livetv'); return; }
    goHome(); lt.wantRecs = true; openLiveTv(); render();
  }
  function ltLoad(force) {
    lt.st = FI.ready() && !force ? 'list' : 'reading'; lt.why = '';
    FI.load(force, function (err) {
      if (top().id !== 'livetv') return;
      if (err) { lt.st = 'failed'; lt.why = err; lt.panel = false; render(); return; }
      ltStart(); render();
    });
  }
  function ltStart() {
    var last = FI.lastIndex();
    lt.st = 'list';
    setTimeout(ltRemindTick, 1200);
    /* The others are asked in the background a little after the first channel starts. */
    setTimeout(function () { if (top().id === 'livetv') ltSweep(); }, 4000);
    if (lt.wantRecs) { lt.wantRecs = false; if (recOn()) { ltOpenRecs(); lt.recsFrom = 'home'; return; } }
    if (last >= 0) ltTune(last, FI.isFav(last) && ltGroupAt('fav') >= 0 ? ltGroupAt('fav') : FI.isHidden(last) ? Math.max(0, ltGroupAt('hidden')) : ltAll());
    else ltOpenPanel();
  }
  function ltPos(list, n) { for (var i = 0; i < list.length; i++) if (list[i] === n) return i; return -1; }
  function ltTune(n, g) {
    var c = FI.channel(n), was = lt.now >= 0 ? FI.channel(lt.now) : null;
    if (!c) return;
    if (was && was.url !== c.url) { lt.prev = was.url; lt.prevG = lt.pg; }
    ltBackCancel();
    ltSmoothStop();
    lt.now = n; lt.pg = g; lt.st = 'loading'; lt.why = ''; lt.panel = false; lt.menu = null; lt.grid = null; lt.pick = null; lt.find = null; lt.info = null; lt.audio = null; lt.tunedAt = Date.now(); lt.radio = FI.radioGuess(n); ltSongStop();
    ltUnpause();
    ltShiftOff();
    FI.remember(n);
    ltBanner();
    /* A channel known to be slow plays from the recording (ltSmoothStart), unless live was asked for. */
    if (!lt.forceLive && ltSmoothOn() && FI.isSlow(c.url) && !ltShiftBad(c.url)) { FI.stop(); ltSmoothStart(n, g); return; }
    lt.forceLive = false;
    /* After a while the spinner says it is still trying. */
    clearTimeout(lt.slowTimer);
    lt.slowTimer = setTimeout(function () { lt.slowTimer = null; if (top().id === 'livetv' && lt.now === n) render(); }, 10500);
    ltAheadWatch(n);
    FI.play(c.url, ltScreen, function (st, detail) {
      if (top().id !== 'livetv' || lt.now !== n) return;
      /* The channel kept stopping: its server sends late (ltSlow). */
      if (st === 'slow') { ltSlow(n); render(); return; }
      /* A channel paused for longer than its stream keeps goes back to live. */
      if (st === 'error' && lt.resumed && Date.now() - lt.resumed < 20000) { lt.resumed = 0; ltTune(n, lt.pg); render(); return; }
      /* How it went is kept: the channel list and the guide mark one the player gave up on (0.80.20). */
      if (st === 'playing' || st === 'error') FI.upMark(c.url, st === 'playing', detail, 'play');
      if (st === lt.st && detail === lt.why) return;
      lt.st = st; lt.why = detail;
      if (st === 'playing') { ltBanner(); if (lt.radio) ltSongStart(n); setTimeout(function () { if (lt.now === n && top().id === 'livetv') { lt.info = FI.info(); ltReadAudio(n); ltRadioCheck(n); render(); } }, 1500); }
      render();
    });
    /* Timeshift: the channel is recorded to the USB drive while it plays (the same channel goes on). */
    if (SHIFT) SHIFT.record(c.url);
    /* Its server is asked too: one that does not answer says so at once, not after the player gives up;
       the player goes on trying, and plays if it can (0.80.20). */
    if (FI.checking()) FI.checkNow(c.url, function (ok, why) {
      if (ok || top().id !== 'livetv' || lt.now !== n || lt.shifted || (lt.st !== 'loading' && lt.st !== 'buffering')) return;
      lt.st = 'error'; lt.why = T('the server: {0}', ltReviewWhy(why)); render();
    });
  }
  /* A channel that did not answer: the ! of the channel list and the guide, and its line. */
  function ltDownMark(ch) { return FI.down(ch.url) ? '<span class="ltv-mark is-down" aria-label="' + esc(T('Not answering')) + '">!</span>' : ''; }
  function ltDownLine(ch) {
    var d = FI.down(ch.url);
    return d ? T(d.by === 'play' ? 'Did not play at {0}' : 'Not answering at {0}', ltClock(d.at)) + (d.why ? ' (' + (d.by === 'play' ? d.why : ltReviewWhy(d.why)) + ')' : '') : '';
  }
  /* The channels on the screen are checked, the focused one first (when Settings allow it). */
  function ltCheckShown(ns, first) {
    var urls;
    if (!FI.checking()) return;
    urls = ns.map(function (n) { var c = FI.channel(n); return c ? c.url : ''; });
    if (first >= 0 && FI.channel(first)) urls.unshift(FI.channel(first).url);
    FI.checkUp(urls);
  }
  if (FI && FI.onUp) FI.onUp(function () {
    if (top().id !== 'livetv' || !(lt.panel || lt.grid) || lt.upDraw) return;
    lt.upDraw = setTimeout(function () { lt.upDraw = null; if (top().id === 'livetv' && (lt.panel || lt.grid)) render(); }, 250);
  });
  /* While a channel loads more than 6 s ahead, the spinner counts it in each second it waits. */
  function ltAheadWatch(n) {
    clearInterval(lt.aheadTimer); lt.aheadTimer = null;
    if (!FI.ahead) return;
    lt.aheadTimer = setInterval(function () {
      var x;
      if (top().id !== 'livetv' || lt.now !== n) { clearInterval(lt.aheadTimer); lt.aheadTimer = null; return; }
      x = FI.ahead();
      if (x && x.secs > 6 && !lt.recPlay && !lt.paused && (lt.st === 'loading' || lt.st === 'buffering')) render();
    }, 1000);
  }
  /* Pause and go on: the TV holds what it has buffered; a channel paused for too long starts again live. */
  function ltPause() {
    if (lt.shifted) {
      if (lt.paused) { ltUnpause(); SHIFT.resume(); ltBanner(); return; }
      if (!SHIFT.pause()) return;
    } else {
      if (lt.paused) { ltResume(); return; }
      if (lt.now < 0 || lt.st !== 'playing' || !FI.pause()) return;
      /* With a recording, Play goes on from here, from the recording. */
      lt.pauseAt = ltCanShift() ? SHIFT.live() - SHIFT.lag() : -1;
    }
    lt.paused = Date.now();
    clearTimeout(lt.bannerTimer); lt.banner = 0;
    lt.pauseTimer = setInterval(ltPausedTick, 1000);
  }
  function ltResume() {
    if (!lt.paused) return;
    if (lt.shifted) { ltPause(); return; }
    var at = lt.pauseAt;
    ltUnpause();
    if (at >= 0 && ltCanShift()) { ltShiftTo(at); return; }
    lt.resumed = Date.now();
    if (!FI.resume()) { lt.resumed = 0; ltTune(lt.now, lt.pg); return; }
    ltBanner();
  }
  /* ---------- radio ----------
     A radio has no picture: its own screen shows instead (the logo, the name, what plays now), and
     assets/radio-meta.js reads the song from the stream. Whether a channel is a radio is guessed before
     it plays (assets/iptv.js radioGuess) and settled by the stream once it plays. */
  function ltSongStart(n) {
    var c = FI.channel(n);
    if (!c || lt.songFor === n || !window.FrameRadioMeta) return;
    lt.songFor = n; lt.song = '';
    FrameRadioMeta.watch(c.url, function (t) { if (lt.now !== n || lt.songFor !== n) return; if (t !== lt.song) { lt.song = t; if (top().id === 'livetv') render(); } }, c.name);
  }
  function ltSongStop() { if (window.FrameRadioMeta) FrameRadioMeta.stop(); lt.songFor = -1; lt.song = ''; }
  function ltRadioCheck(n) {
    var v = FI.hasVideo();
    if (v === null) return;
    lt.radio = !v;
    if (lt.radio) ltSongStart(n); else ltSongStop();
  }
  /* A colour of its own for each station, from its name. */
  function ltHue(s) { var h = 0, i; for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function ltRenderRadio(c, show) {
    var p, line, html, hue;
    ltRadioEl.className = 'ltv-radio' + (show ? ' is-on' : '') + (lt.paused ? ' is-paused' : '');
    if (!show) { if (ltRadioEl._for) { ltRadioEl.innerHTML = ''; ltRadioEl._for = ''; } return; }
    p = FI.onAir(c.n);
    line = lt.song ? '<span class="ltr-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>' + esc(lt.song) + '</b>'
      : p && p.now ? '<em>' + esc(ltClock(p.now.s) + '–' + ltClock(p.now.e)) + '</em><b>' + esc(p.now.t) + '</b>' : '';
    hue = ltHue(c.name);
    /* The backdrop is drawn once per station, so its slow movement is not restarted by a new song. */
    if (ltRadioEl._for !== c.url) {
      ltRadioEl._for = c.url;
      ltRadioEl.style.setProperty('--ltr-a', 'hsl(' + hue + ',62%,34%)');
      ltRadioEl.style.setProperty('--ltr-b', 'hsl(' + (hue + 140) % 360 + ',58%,28%)');
      ltRadioEl.style.setProperty('--ltr-c', 'hsl(' + (hue + 220) % 360 + ',54%,30%)');
      ltRadioEl.innerHTML = '<div class="ltr-bg" aria-hidden="true"><i class="ltr-blob is-a"></i><i class="ltr-blob is-b"></i><i class="ltr-blob is-c"></i></div><div class="ltr-body"></div>';
    }
    html = '<div class="ltr-logo">' + ltLogo(c) + '</div><div class="ltr-copy"><p class="ltr-kicker">' + esc(T('Radio')) + ' · ' + esc(String(ltNum(c))) + '</p><h1>' + esc(c.name) + '</h1>'
      + '<p class="ltr-song' + (lt.song ? ' is-song' : '') + '">' + (line || '<span class="ltr-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b class="is-quiet">' + esc(T('On air')) + '</b>') + '</p></div>';
    setHTML(ltRadioEl.lastChild, html);
  }
  /* ---------- sound tracks ----------
     When a channel plays, the track kept for it is chosen (by its language), then the tracks are read
     for the banner. Right while watching (or Sound track… in the channel's options) lists them. */
  function ltReadAudio(n) {
    lt.audio = FI.audio();
    FI.keptAudio(n, function () { if (lt.now === n && top().id === 'livetv') { lt.audio = FI.audio(); render(); } });
  }
  /* The tracks of what plays: from timeshift or a recording, those of the recording (assets/timeshift.js,
     indexed by place); live, the TV's player's (0.80.19). */
  function ltSoundNow() {
    var t;
    if ((lt.shifted || lt.recPlay) && SHIFT && SHIFT.sound) {
      t = SHIFT.sound();
      return t ? { shift: true, cur: t.cur, list: t.list.map(function (x, i) { return { index: i, lang: String(x.lang || '').toLowerCase(), codec: x.codec || '', ch: 0, at: x.at, name: x.name || '' }; }) } : null;
    }
    return lt.audio;
  }
  function ltAudioNow() {
    var t = ltSoundNow(), i;
    for (i = 0; i < t.list.length; i++) if (t.list[i].index === t.cur) return ltAudioName(t.list[i], i, t.list) + ' · ' + T('{0} sound tracks', t.list.length);
    return T('{0} sound tracks', t.list.length);
  }
  function ltMoreAudio() { var t = ltSoundNow(); return !!(t && t.list.length > 1); }
  var LT_LANGS = { hun: 'Hungarian', hu: 'Hungarian', eng: 'English', en: 'English', ger: 'German', deu: 'German', de: 'German', fre: 'French', fra: 'French', fr: 'French', ita: 'Italian', it: 'Italian',
    spa: 'Spanish', es: 'Spanish', pol: 'Polish', pl: 'Polish', cze: 'Czech', ces: 'Czech', cs: 'Czech', slo: 'Slovak', slk: 'Slovak', sk: 'Slovak', rum: 'Romanian', ron: 'Romanian', ro: 'Romanian',
    rus: 'Russian', ru: 'Russian', ukr: 'Ukrainian', uk: 'Ukrainian', hrv: 'Croatian', hr: 'Croatian', srp: 'Serbian', sr: 'Serbian', por: 'Portuguese', pt: 'Portuguese', dut: 'Dutch', nld: 'Dutch', nl: 'Dutch',
    tur: 'Turkish', tr: 'Turkish', qaa: 'Original', mul: 'Several languages', orig: 'Original', ad: 'Audio description', aud: 'Audio description' };
  /* "hun" → "Hungarian"; without a language, "Sound track 2". Two of one language get their number. */
  function ltAudioName(t, at, list) {
    var name = LT_LANGS[t.lang] ? T(LT_LANGS[t.lang]) : t.lang && t.lang !== 'und' ? t.lang.toUpperCase() : T('Sound track {0}', at + 1), twin = 0;
    (list || []).forEach(function (x, i) { if (i !== at && x.lang === t.lang && t.lang) twin = 1; });
    return twin ? name + ' ' + (at + 1) : name;
  }
  function ltAudioNote(t) { return [t.codec.toUpperCase(), t.ch === 1 ? T('mono') : t.ch === 2 ? T('stereo') : t.ch > 2 ? t.ch + T('-channel') : ''].filter(Boolean).join(' · '); }
  function ltOpenAudio(n) {
    var t = ltSoundNow(), i;
    if (!t || !t.shift) { t = FI.audio(); lt.audio = t; }
    if (t.list.length < 2) return false;
    lt.pick = { n: n, kind: 'audio', shift: !!t.shift, opts: t.list.map(function (x, k) { return { id: x.index, name: ltAudioName(x, k, t.list), note: ltAudioNote(x) }; }), i: 0 };
    for (i = 0; i < t.list.length; i++) if (t.list[i].index === t.cur) lt.pick.i = i;
    lt.panel = false; lt.menu = null; lt.banner = 0;
    return true;
  }
  function ltRenderAudioPick(p) {
    var c = FI.channel(p.n), html = '', t = p.shift ? ltSoundNow() : lt.audio, cur = t ? t.cur : -1, rp = lt.recPlay;
    p.i = clamp(p.i, 0, p.opts.length - 1);
    p.opts.forEach(function (o, i) {
      html += '<div class="ltp-row' + (i === p.i ? ' is-focus' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.pick.' + i + '"><span class="ltp-tick">' + (o.id === cur ? LT_ICON.tick : '') + '</span>'
        + '<b>' + esc(o.name) + '</b>' + (o.note ? '<i>' + esc(o.note) + '</i>' : '') + '</div>';
    });
    setHTML(ltPickEl, '<div class="ltp-card"><div class="ltp-head">' + (c ? ltLogo(c) : '<span class="ltv-bnum ltr-bico">' + LT_ICON.rec + '</span>') + '<div><p>' + esc(T('Sound track')) + '</p><h2>' + esc(c && !rp ? c.name : rp ? rp.t || T('Untitled') : '') + '</h2></div>'
      + '<span class="ltp-count">' + esc(T('{0} of {1}', p.i + 1, p.opts.length)) + '</span></div><div class="ltp-list">' + html + '</div>'
      + '<p class="ltp-note">' + esc(T(rp ? 'For this playback only.' : 'The TV keeps the choice for this channel, by its language.')) + '</p></div>');
    ltPickEl._on = true;
    ltPickEl.className = 'ltv-pick is-on';
  }
  /* A track chosen: live, the TV's player changes it; from timeshift or a recording, the recording plays
     it from where it is. From timeshift the channel keeps it too, so live plays it next (0.80.19). */
  function ltChooseSound(p) {
    var t, o, same;
    lt.pick = null;
    if (!p.shift) { FI.chooseAudio(p.n, p.opts[p.i].id); lt.audio = FI.audio(); ltBanner(); return; }
    t = ltSoundNow(); o = t && t.list[p.i];
    if (!o || !SHIFT.setSound(p.i)) { ltBanner(); return; }
    if (lt.recPlay) lt.recPlay.paused = false;
    else {
      lt.shiftSound = { lang: o.lang, at: o.at };
      same = t.list.filter(function (x) { return x.lang === o.lang; }).length;
      if (lt.now >= 0) FI.keepAudio(lt.now, o.lang, o.at, same === 1);
    }
    ltBanner();
  }
  function ltUnpause() { lt.paused = 0; lt.pauseAt = -1; clearInterval(lt.pauseTimer); lt.pauseTimer = null; }
  /* ---------- timeshift (assets/timeshift.js) ----------
     Live plays on the TV's player while the channel is recorded to a USB drive. Play after Pause, ◀ and
     REW play the recording instead (hls.js in a video element); ▶ and FF move on in it, and reaching
     its end, or ▲, goes back to the TV's player, live. */
  function ltCanShift() { var c = lt.now >= 0 ? FI.channel(lt.now) : null; return !!(SHIFT && c && SHIFT.ready(c.url)); }
  /* Whether the banner is on the screen now (as render() decides it for a channel). */
  function ltBannerUp() { return !lt.recPlay && lt.now >= 0 && !lt.panel && !lt.grid && (Date.now() < lt.banner || lt.st !== 'playing' || !!lt.paused); }
  function ltShiftOff() { if (lt.shifted && SHIFT) SHIFT.stopPlaying(); lt.shifted = false; lt.shiftSound = null; lt.statsOpen = false; clearInterval(lt.shiftTimer); lt.shiftTimer = null; }
  /* Once a second the bar and the time behind live move on, without drawing the rest again. */
  function ltShiftTick() {
    var el = ltBannerEl && ltBannerEl.querySelector('.ltv-shift'), html, rp = lt.recPlay;
    /* Waiting for the recording: the banner's chip with how far it got is drawn again every 2 s. */
    if (lt.shifted && lt.st !== 'playing' && !lt.paused && top().id === 'livetv' && Date.now() - (lt.diagAt || 0) > 2000) { lt.diagAt = Date.now(); render(); return; }
    if (rp && Date.now() - rp.saved > 10000) { rp.saved = Date.now(); ltRecSavePos(rp); }
    if (!el || top().id !== 'livetv') return;
    html = ltShiftBar();
    if (html) el.outerHTML = html;
  }
  function ltShiftTo(at) {
    var n = lt.now, r = SHIFT.range(), t = lt.audio, k = t ? ltPos(t.list.map(function (x) { return x.index; }), t.cur) : -1;
    /* A channel with separate sound plays the recording with the sound that played live. */
    var sound = lt.shiftSound || (k >= 0 ? { lang: t.list[k].lang, at: k } : null);
    if (r) at = clamp(at, r.start, r.end - 1);
    FI.stop();
    clearInterval(lt.shiftTimer); lt.shiftTimer = setInterval(ltShiftTick, 1000);
    lt.shifted = true; lt.st = 'loading'; lt.why = ''; lt.tunedAt = Date.now(); lt.info = null;
    /* A recording that does not start playing in 15 s is set up afresh once, from about where it was to
       start; then the note says how far it got and live plays again. */
    clearTimeout(lt.shiftWait);
    lt.shiftWait = setTimeout(function () {
      var r;
      if (top().id !== 'livetv' || lt.now !== n || !lt.shifted || lt.st === 'playing' || lt.paused) return;
      if (lt.shiftTry !== n && (r = SHIFT.range())) { lt.shiftTry = n; ltShiftTo(Math.max(at, ltSmoothAt(r))); return; }
      lt.shiftTry = -1;
      ltShiftFailed(n, T('the recording did not start playing') + ltStartWhy());
    }, 15000);
    SHIFT.play(ltScreen, at, function (st, detail) {
      if (top().id !== 'livetv' || lt.now !== n || !lt.shifted) return;
      if (st === 'error') { clearTimeout(lt.stallWait); lt.stallWait = null; ltShiftFailed(n, detail + ltStartWhy()); return; }
      /* Once it has played, waiting for more of the recording is not a recording that does not start. */
      if (st === 'playing') { clearTimeout(lt.shiftWait); lt.shiftTry = -1; clearTimeout(lt.stallWait); lt.stallWait = null; }
      /* Stuck after it played: 25 s without going on sets it up afresh from where it stopped, once; the
         second time live plays again with the note (0.80.7). */
      if (st === 'buffering' && SHIFT.startInfo && SHIFT.startInfo().started && !lt.stallWait) {
        lt.stallWait = setTimeout(function () {
          var pos;
          lt.stallWait = null;
          if (top().id !== 'livetv' || lt.now !== n || !lt.shifted || lt.st === 'playing' || lt.paused) return;
          if (lt.stallTry !== n) { lt.stallTry = n; pos = SHIFT.position(); ltShiftTo(pos > 0 ? pos : at); return; }
          lt.stallTry = -1;
          ltShiftFailed(n, T('the recording stopped and did not go on') + ltStartWhy());
        }, 25000);
      }
      if (st === lt.st && detail === lt.why) return;
      lt.st = st; lt.why = detail; render();
    }, sound);
    ltBanner(); render();
  }
  /* How far a recording that did not start got: no part loaded, parts loaded but no picture, or ready
     but not playing; with the last error hls.js gave. */
  /* The hints stay on one line: when they do not fit, the ones marked data-drop go, lowest first
     (CH ±, then Sound track, then 10 seconds back); each hint keeps its words together (0.80.6). */
  function ltFitHints(hint) {
    var w = ltHint.clientWidth, list, i, name;
    if (!hint || ltHint._fitFor === hint && ltHint._fitW === w) return;
    list = [].slice.call(ltHint.querySelectorAll('[data-drop]')).sort(function (a, b) { return +a.getAttribute('data-drop') - +b.getAttribute('data-drop'); });
    list.forEach(function (e) { e.style.display = ''; });
    if (!w) { ltHint._fitFor = null; return; }
    /* Measured with the channel's name at its full width: the name gives way (with an ellipsis) only
       when the row still does not fit with every droppable hint gone (on the TV it shrank to "BA"
       while the others stayed, 0.80.12). */
    name = ltHint.querySelector('.ltv-hname');
    if (name) name.style.maxWidth = '';
    for (i = 0; i < list.length && ltHint.scrollWidth > w + 1; i++) list[i].style.display = 'none';
    if (name && ltHint.scrollWidth > w + 1) name.style.maxWidth = Math.max(60, Math.min(360, name.offsetWidth) - (ltHint.scrollWidth - w) - 1) + 'px';
    ltHint._fitFor = hint; ltHint._fitW = w;
  }
  function ltStartWhy() {
    var i = SHIFT.startInfo ? SHIFT.startInfo() : null, out;
    if (!i || i.step === 'none' || i.step === 'setup') return '';
    out = i.step === 'parts' ? T('no part of it loaded') : i.step === 'decode' ? T('{0} parts loaded, no picture decoded', i.parts) : T('{0} s loaded, the video did not play', i.ahead);
    /* With separate sound: the parts of each, and how far each is loaded ahead (0.80.8). */
    if (i.sound) out += ' · ' + T('picture parts: {0}, sound parts: {1}', i.pic, i.sound) + (i.picAhead >= 0 && i.soundAhead >= 0 ? ' · ' + T('picture {0} s, sound {1} s ahead', i.picAhead, i.soundAhead) : '');
    if (i.gap) out += ' · ' + T('gap of {0} s ahead', i.gap);
    if (i.jumps) out += ' · ' + T('gaps skipped: {0}', i.jumps);
    return ': ' + out + (i.err ? ' · ' + i.err : '');
  }
  /* The recording would not play this channel: live again, with a note that stays 15 s, and the channel
     is not sent to the recording again for 10 minutes (it went round and round, 0.80.6), unless it is
     chosen by hand in the channel's options. */
  function ltShiftFailed(n, why) {
    var c = FI.channel(n);
    clearTimeout(lt.shiftWait); clearTimeout(lt.stallWait); lt.stallWait = null;
    if (c) lt.shiftBad = { url: c.url, at: Date.now() };
    ltNote(T('Timeshift stopped ({0}): back to live', why), 15000);
    lt.forceLive = true; ltTune(n, lt.pg); render();
  }
  function ltShiftBad(url) { return !!(lt.shiftBad && lt.shiftBad.url === url && Date.now() - lt.shiftBad.at < 600000); }
  function ltGoLive() { lt.forceLive = true; ltTune(lt.now, lt.pg); render(); }
  /* ---------- a slow server: play from the timeshift recording ----------
     With Load ahead on automatic and Timeshift on, a channel whose server keeps sending the picture late
     (assets/iptv.js 'slow') plays from the recording on the USB drive, about 30 s behind live, instead of
     on the TV's player: the recorder fetches several parts at once (and starts with what the channel's
     list still offers), and the TV's player no longer takes half of the line. The channel is remembered,
     so the next time it starts that way: the spinner counts the first 20 s in (0.80.6: it no longer names them, as the note says 30). ▲ (or ▶ at the end) still goes
     live. Loading more ahead in the TV's own player did not help (0.79.0): it only waited longer. */
  /* LT_SMOOTH: seconds in hand before it plays; LT_BEHIND: how far behind the newest recorded part it plays. */
  var LT_SMOOTH = 20, LT_BEHIND = 30;
  function ltSmoothOn() { return FI.buffer() === 0 && !!SHIFT && SHIFT.supported() && SHIFT.minutes() > 0; }
  function ltSmoothAt(r) { return Math.max(r.start, r.end - LT_BEHIND); }
  function ltSmoothStart(n, g) {
    var c = FI.channel(n), t0 = Date.now();
    lt.smoothWait = n; lt.smoothHave = 0; lt.st = 'loading';
    SHIFT.record(c.url, LT_BEHIND);
    clearInterval(lt.smoothTimer);
    lt.smoothTimer = setInterval(function () {
      var r, have;
      if (top().id !== 'livetv' || lt.now !== n || lt.smoothWait !== n) { ltSmoothStop(); return; }
      r = SHIFT.ready(c.url) ? SHIFT.range() : null; have = r ? r.end - r.start : 0;
      lt.smoothHave = have;
      if (r && (have >= LT_SMOOTH || have >= 8 && Date.now() - t0 > 30000)) { ltSmoothStop(); ltShiftTo(ltSmoothAt(r)); return; }
      if (Date.now() - t0 > 45000) { ltSmoothStop(); ltNote(T('The recording did not start in time: the channel plays live.')); lt.forceLive = true; ltTune(n, g); render(); return; }
      render();
    }, 1000);
    render();
  }
  function ltSmoothStop() { clearInterval(lt.smoothTimer); lt.smoothTimer = null; lt.smoothWait = -1; }
  /* By hand: the channel plays from the recording from now on (or live again); the one playing switches. */
  function ltSlowToggle(n) {
    var on = FI.setSlow(FI.channel(n).url, !FI.isSlow(FI.channel(n).url));
    if (n !== lt.now) return;
    ltSmoothStop();
    if (on) { lt.forceLive = false; lt.shiftBad = null; ltTune(n, lt.pg); } else { lt.forceLive = true; ltTune(n, lt.pg); }
    render();
  }
  function ltSlow(n) {
    var r;
    if (ltShiftBad(FI.channel(n).url)) return;
    if (!ltSmoothOn()) {
      if (FI.buffer() === 0 && SHIFT) ltNote(T(TB('This channel’s server sends the picture late. With Timeshift to a USB drive on, HomeDeck plays such a channel from the drive, a little behind live, so it does not stop.', 'This channel’s server sends the picture late. With Timeshift on, HomeDeck plays such a channel from the recording, a little behind live, so it does not stop.')));
      return;
    }
    ltNote(T(TB('This channel’s server sends the picture late: it now plays from the USB drive, about {0} seconds behind live, so it does not stop.', 'This channel’s server sends the picture late: it now plays from the recording, about {0} seconds behind live, so it does not stop.'), LT_BEHIND));
    r = ltCanShift() ? SHIFT.range() : null;
    if (r && r.end - r.start >= LT_SMOOTH) ltShiftTo(ltSmoothAt(r));
    else ltTune(n, lt.pg);
  }
  /* Moves within the recording; reaching its end goes live. From live, a step back starts the recording. */
  function ltSeek(d) {
    var to, r;
    if (!lt.shifted) {
      /* Nothing to move in: say why, when it was clearly wanted (paused, or a seek key). */
      if (!ltCanShift()) { if (lt.paused || d !== -10) ltShiftWhy(); else ltBanner(); return; }
      if (lt.st !== 'playing' && !lt.paused) { ltBanner(); return; }
      /* Paused: from where it paused (or, paused before the recording had begun, about there);
         playing live: from live. Forward only makes sense from a pause. */
      to = lt.paused ? (lt.pauseAt >= 0 ? lt.pauseAt : SHIFT.live() - SHIFT.lag() - (Date.now() - lt.paused) / 1000) : ltLiveAt();
      if (d > 0 && (!lt.paused || to + d >= ltLiveAt() - 2)) { if (lt.paused) ltResume(); else ltBanner(); return; }
      ltUnpause(); ltShiftTo(to + d); return;
    }
    to = SHIFT.seek(d);
    if (to < 0) return;
    if (d > 0 && to >= ltLiveAt() - 2) { ltGoLive(); return; }
    ltBanner(); render();
  }
  /* Playing from the recording: how often the picture stopped on a frame and was restarted, and how
     often the recorder changed the stream's quality (to tell what goes with a stop). */
  /* Playing from the recording: what the recorder and the player report, in a panel of its own above
     the banner, as tiles (a label over a value) instead of a row of sentences (0.80.13). Amber where
     something is wrong; the line at the top says what it waits for, when it waits. */
  function ltStats() {
    var st, n, tiles = [], m, lost, skip, pic, snd, status = '', warn, bads = 0, shut;
    if (!lt.shifted || !SHIFT) return '';
    st = SHIFT.status(); n = SHIFT.freezes(); m = st.miss || {};
    function tile(label, value, sub, bad) { if (bad) bads++; tiles.push('<span class="lts-tile' + (bad ? ' is-warn' : '') + '"><i>' + esc(label) + '</i><b>' + esc(value) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>'); }
    tile(T('Recording'), st.speed ? T('{0}×', ltNumText(st.speed, 2)) : '–', T('real time'), st.speed && st.speed < 0.95);
    tile(T('Downloads'), String(st.par || 3), T('side by side'));
    if (st.pace) tile(T('Picture part'), T('{0}×', ltNumText(st.pace, 1)), T('of its length'));
    lost = (m.vlost || 0) + (m.alost || 0); skip = (m.vskip || 0) + (m.askip || 0);
    pic = (m.vlost || 0) + (m.vskip || 0); snd = (m.alost || 0) + (m.askip || 0);
    if (lost + skip) tile(T('Missing parts'), T('picture {0} · sound {1}', pic, snd), T('{0} lost, {1} skipped', lost, skip), true);
    if (SHIFT.jumps && SHIFT.jumps()) tile(T('Gaps skipped'), String(SHIFT.jumps()));
    if (n) tile(T('Picture restarted'), String(n), '', true);
    if (st.changes) tile(T('Quality changes'), String(st.changes));
    if (st.lastErr && (lost + skip || st.speed && st.speed < 0.95)) tile(T('Last error'), st.lastErr, '', true);
    if (st.waiting) status = T('Waiting {0} s for a picture part (try {1})', st.waiting.s, st.waiting.tries);
    /* While it waits for the recording, how far it got, so a photo of the screen says why (0.80.7). */
    if (lt.st !== 'playing' && !lt.paused && Date.now() - lt.tunedAt > 5000 && SHIFT.startInfo) status = ltStartWhy().replace(/^: /, '') || T('Waiting for the recording');
    warn = !!status;
    /* Folded, a small mark above the banner says it plays from the recording (amber when something is
       wrong); ▼ with the banner up unfolds it into the tiles, growing out of the mark (0.80.15). */
    /* Folding back plays the unfolding in reverse (0.80.18): the panel shrinks into the mark's place,
       then the mark comes back. */
    shut = Date.now() - (lt.statsShut || 0);
    if (!lt.statsOpen && shut >= 300) return '<div class="ltv-stats is-mini' + (warn || bads ? ' is-warn' : '') + (shut < 700 ? ' is-back' : '') + '">' + LT_ICON.shift + '<b>' + esc(T('Timeshift')) + '</b></div>';
    return '<div class="ltv-stats' + (!lt.statsOpen ? ' is-closing' : Date.now() - (lt.statsAt || 0) < 600 ? ' is-opening' : '') + '"><div class="lts-head">' + LT_ICON.shift + '<b>' + esc(T('Timeshift recorder')) + '</b>' + (warn ? '<span class="lts-status">' + esc(status) + '</span>' : '') + '</div><div class="lts-grid">' + tiles.join('') + '</div></div>';
  }
  /* A number in the language's own way (1,54 in Hungarian). */
  function ltNumText(x, d) { var t = x.toFixed(d); return S && S.c && S.c.lang === 'hu' ? t.replace('.', ',') : t; }
  /* In the banner's corner: why nothing is recorded (always), or how much is (paused or playing from it). */
  /* A red REC only while a recording asked for (Recordings) is being made of this channel (0.80.17). */
  function ltRecNow() {
    var c = lt.now >= 0 && FI.channel(lt.now), on = false;
    if (!c || !recOn()) return '';
    REC.list().forEach(function (o) { if (!on && o.u === c.url && REC.isRecording(o.id)) on = true; });
    return on ? '<span class="ltv-q is-rec">' + esc(T('REC')) + '</span>' : '';
  }
  /* The channels being recorded now (a red dot in the list; the channel watched has a green one). */
  function ltRecUrls() {
    var out = {};
    if (recOn()) REC.list().forEach(function (o) { if (REC.isRecording(o.id)) out[o.u] = 1; });
    return out;
  }
  function ltRecChip() { return ltSleepChip() + ltBufChip() + ltRecNow(); }
  /* Timeshift: how far back it can go (not a recording, so no red dot; 0.80.17). */
  function ltBufChip() {
    var st, why, sec;
    if (!SHIFT || !SHIFT.minutes()) return '';
    st = SHIFT.status();
    why = { noapi: 'no USB access', nodrive: 'no USB drive', nopart: 'USB not writable', nothls: 'not HLS', audio: 'separate sound', key: 'encrypted', format: 'format not recorded', server: 'server not answering', write: 'write failed' }[st.why];
    if (why) return '<span class="ltv-q is-warn">' + esc(T('Timeshift: {0}', T(why)) + (st.why === 'write' && st.detail ? ' (' + String(st.detail).slice(0, 48) + ')' : '')) + '</span>';
    /* How much is recorded matters only to go back in it: paused, or playing from it. */
    if (!lt.paused && !lt.shifted) return '';
    sec = Math.round(st.seconds);
    return '<span class="ltv-q is-buf">' + LT_ICON.shift + esc(sec ? T('{0} to rewind', Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + sec % 60) : T('Timeshift starting')) + '</span>';
  }
  /* A short note over the picture (the toasts of Home sit under Live TV). */
  function ltNote(text, ms) {
    lt.note = text; clearTimeout(lt.noteTimer);
    lt.noteTimer = setTimeout(function () { lt.note = ''; lt.noteTimer = null; if (top().id === 'livetv') render(); }, ms || 5000);
    render();
  }
  /* Why ◀ and ▶ cannot move: timeshift is off, or what keeps it from recording this channel. */
  function ltShiftWhy() {
    var st;
    if (!SHIFT) return;
    if (!SHIFT.minutes()) { ltNote(T(TB('To go back and forth, turn on Settings → Live TV → Timeshift to a USB drive', 'To go back and forth, turn on Settings → Live TV → Timeshift'))); return; }
    st = SHIFT.status();
    ltNote(st.why ? shiftLine() : T('The recording has only just started: in a few seconds ◀ and ▶ work'));
  }
  /* Where live is in the recording: about where the TV's player would play now. */
  function ltLiveAt() { var r = SHIFT.range(); return r ? Math.max(r.start + 1, SHIFT.live() - SHIFT.lag()) : 0; }
  /* Where in the recording the picture is: playing from it, or paused live (then where it paused,
     or, paused before the recording had begun, about there). -1: nowhere in a recording. */
  function ltShiftAt() {
    if (!SHIFT) return -1;
    if (lt.shifted) return SHIFT.position();
    if (!lt.paused || !ltCanShift()) return -1;
    return lt.pauseAt >= 0 ? lt.pauseAt : SHIFT.live() - SHIFT.lag() - (Date.now() - lt.paused) / 1000;
  }
  function ltMinSec(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + sec % 60; }
  /* How far behind live the picture is, as -m:ss. */
  function ltBehindSec() {
    var at = ltShiftAt();
    /* Paused live, the picture stopped at live: it is as far behind as it has been paused (the recording
       itself only grows a part at a time). */
    if (!lt.shifted && lt.paused) return (Date.now() - lt.paused) / 1000;
    return at >= 0 ? Math.max(0, ltLiveAt() - at) : 0;
  }
  function ltBehind() { return '−' + ltMinSec(ltBehindSec()); }
  /* Above the banner while playing from the recording or paused: the recorded stretch as a bar, with
     where the picture is and live at the right end. Paused with no recording: only for how long. */
  function ltShiftBar() {
    if (lt.recPlay) return ltRecBar();
    var at = ltShiftAt(), r = at >= 0 ? SHIFT.range() : null, w, end, ico = lt.paused ? '<span class="ltv-shift-ico">' + LT_ICON.pause + '</span>' : '';
    var prog = ltProgBar(at, r, ico);
    if (prog) return prog;
    if (!r || r.end <= r.start) {
      if (!lt.paused || lt.shifted) return '';
      return '<div class="ltv-shift is-paused is-short">' + ico + '<b>' + esc(T('Paused')) + '</b><span class="ltv-shift-time">' + esc(ltPausedFor()) + '</span></div>';
    }
    end = ltLiveAt();
    w = Math.round(clamp((at - r.start) / (end - r.start), 0, 1) * 1000) / 10;
    return '<div class="ltv-shift' + (lt.paused ? ' is-paused' : '') + '">' + ico + '<span class="ltv-shift-time">' + esc(ltBehind()) + '</span><span class="ltv-shift-bar"><span class="ltv-shift-fill" style="width:' + w + '%"></span><span class="ltv-shift-dot" style="left:' + w + '%"></span></span><span class="ltv-shift-live">' + esc(T('Live')) + '</span></div>';
  }
  /* The time of day, top right, with the banner (▼) and the programme table (0.80.14), as the Home
     clock has it: 24-hour, or 12-hour with AM/PM. */
  function ltClockShow(on) {
    if (!ltClockEl) return;
    if (on) { var d = new Date(), h = d.getHours(), m = d.getMinutes(), x = ''; if (S.c.clock === '12') { x = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; } setHTML(ltClockEl, h + ':' + (m < 10 ? '0' : '') + m + (x ? '<small>' + x + '</small>' : '')); }
    ltClockEl.className = 'ltv-clock' + (on ? ' is-on' : '');
  }
  setInterval(function () { if (ltClockEl && ltClockEl.classList.contains('is-on') && !document.hidden) ltClockShow(true); }, 5000);
  /* The banner's one bar (0.80.14): the programme the picture is in, from its start to its end. Watching
     live it fills up to now; playing from the recording or paused, the fill stops where the picture is
     (with a dot), the part up to now stays lighter, brighter where it is recorded, and the time on the
     left says how far behind live. '' with no guide for that time: then the recorded stretch as before. */
  function ltProgBar(at, r, ico) {
    var c = lt.now >= 0 ? FI.channel(lt.now) : null, now = Date.now(), away = lt.shifted || lt.paused, play, p, pos, from, w, live;
    if (!c || (away && at < 0 && !lt.paused)) return '';
    play = now - (away ? ltBehindSec() * 1000 : 0);
    p = ltGridAt(c.n, play);
    if (!p || p.e <= p.s) return '';
    pos = function (t) { return Math.round(clamp((t - p.s) / (p.e - p.s), 0, 1) * 10000) / 100; };
    w = pos(play); live = pos(now);
    from = r && r.end > r.start ? pos(now - (ltLiveAt() - r.start) * 1000) : live;
    return '<div class="ltv-shift is-prog' + (lt.paused ? ' is-paused' : '') + '">' + (away ? ico : '') + '<span class="ltv-shift-time">' + esc(away ? ltBehind() : ltClock(p.s)) + '</span>'
      + '<span class="ltv-shift-bar"><span class="ltv-shift-past" style="width:' + live + '%"></span>' + (live > from ? '<span class="ltv-shift-rec" style="left:' + from + '%;width:' + Math.round((live - from) * 100) / 100 + '%"></span>' : '')
      + '<span class="ltv-shift-fill" style="width:' + w + '%"></span>' + (away ? '<span class="ltv-shift-dot" style="left:' + w + '%"></span>' : '') + '</span>'
      + '<span class="ltv-shift-end">' + esc(ltClock(p.e)) + '</span></div>';
  }
  function ltPausedFor() { return ltMinSec(Math.floor((Date.now() - lt.paused) / 1000)); }
  function ltPausedTick() { ltShiftTick(); }
  function ltZap(d) {
    ltDownSnap();
    var list = (ltGroups()[lt.pg] || ltGroups()[0]).list, at = ltPos(list, lt.now);
    if (!list.length) return;
    ltTune(list[at < 0 ? 0 : (at + d + list.length) % list.length], lt.pg);
  }
  function ltBanner() {
    clearTimeout(lt.bannerTimer);
    lt.banner = Date.now() + 5000;
    lt.bannerTimer = setTimeout(function () { lt.bannerTimer = null; if (top().id === 'livetv') render(); }, 5100);
  }
  function ltOpenPanel() {
    var gs, at;
    ltDownSnap(); gs = ltGroups(); ltSweep();
    lt.panel = true; lt.col = 'channels'; lt.menu = null; lt.ly = null;
    lt.g = lt.now >= 0 && gs[lt.pg] ? lt.pg : 0;
    at = lt.now >= 0 ? ltPos(gs[lt.g].list, lt.now) : -1;
    lt.i = at < 0 ? 0 : at;
    lt.banner = 0;
  }
  /* Stops the picture (leaving, the Home button, the app going to the background). */
  function ltHalt() {
    if (!FI) return;
    if (lt.recPlay) ltRecSavePos(lt.recPlay);
    ltShiftOff(); lt.recPlay = null; if (SHIFT) SHIFT.stop();
    FI.stop(); ltSongStop(); lt.radio = false; lt.now = -1; lt.panel = false; lt.st = ''; lt.menu = null; lt.grid = null; lt.pick = null; lt.info = null; lt.moving = false; ltHoldEnd();
    clearTimeout(lt.bannerTimer); lt.bannerTimer = null; lt.banner = 0;
    clearTimeout(lt.slowTimer); lt.slowTimer = null; ltUnpause(); lt.resumed = 0;
  }
  function ltLeave() { ltBackCancel(); ltHalt(); lt.find = null; pop(); }
  /* ---------- Back: the channel before, or Home ----------
     While watching, Back goes to the channel watched before (and Back again, a moment later, comes
     back: two channels in turn); two quick presses go Home. So one press waits LT_TWICE ms for a
     second before it changes the channel. Without a channel before, Back goes Home at once. */
  var LT_TWICE = 500;
  function ltPrev() { var n = lt.prev ? FI.byUrl(lt.prev) : -1; return n >= 0 && n !== lt.now && FI.channel(n) ? n : -1; }
  function ltBackCancel() { clearTimeout(lt.backTimer); lt.backTimer = null; }
  function ltBackKey() {
    var n = ltPrev();
    if (lt.backTimer) { ltLeave(); return; }
    if (n < 0) { ltLeave(); return; }
    lt.backTimer = setTimeout(function () {
      var g;
      lt.backTimer = null;
      if (top().id !== 'livetv' || lt.panel || lt.grid || lt.pick || n !== ltPrev()) return;
      g = clamp(lt.prevG, 0, ltGroups().length - 1);
      if (ltPos(ltGroups()[g].list, n) < 0) g = ltAll();
      ltTune(n, g); render();
    }, LT_TWICE);
  }
  /* The guide arrives after the list; the programme lines move on with the clock. */
  if (FI) FI.onGuide(function () { render(); });
  if (FI && FI.onFound) FI.onFound(function () { if (top().id === 'livetv') render(); });
  setInterval(function () { if (!document.hidden && top().id === 'livetv' && (lt.panel || lt.grid || Date.now() < lt.banner || lt.st !== 'playing')) render(); }, 30000);
  V.livetv = {
    sheet: false,
    key: function (t, k) {
      var gs, list;
      /* Any other key while Back waits for a second press: the channel before is not wanted. */
      if (k !== 'back') ltBackCancel();
      if (lt.st === 'reading' || (lt.st === 'failed' && lt.now < 0)) {
        if (k === 'back') ltLeave();
        else if (k === 'ok' && lt.st === 'failed') ltLoad(true);
        return;
      }
      if (lt.sleep && lt.sleep.warn && (k === 'ok' || k === 'back')) { ltSleepKey(k); return; }
      if (lt.alert && (k === 'ok' || k === 'back' || (k === 'right' && recOn()))) { ltAlertKey(k); return; }
      if (lt.alert && k === 'red') { ltAlertKey('right'); return; }
      if (lt.recPlay && lt.pick && lt.pick.kind === 'audio') { ltPickKey(k); return; }
      if (lt.recPlay) { ltRecPlayKey(k); return; }
      if (k === 'red') { ltRedKey(); return; }
      /* A programme's options open over the table. */
      if (lt.pick && lt.pick.kind === 'prog') { ltPickKey(k); return; }
      if (lt.find) { ltFindNav(k); return; }
      if (lt.grid) { ltGridKey(k); return; }
      if (lt.pick) { ltPickKey(k); return; }
      if (k === 'guide') { ltOpenGrid(); return; }
      if (k === 'info') { if (!lt.panel && lt.now >= 0) ltBanner(); return; }
      if (k === 'playpause' || k === 'play' || k === 'pause') {
        if (!lt.panel && (k === 'playpause' || (k === 'play') === !!lt.paused)) ltPause();
        return;
      }
      if (!lt.panel && (k === 'rew' || k === 'ffwd')) { ltSeek(k === 'rew' ? -60 : 60); return; }
      if (!lt.panel) {
        if (lt.paused && k === 'ok') { ltResume(); return; }
        if (lt.shifted && (k === 'left' || k === 'right')) { ltSeek(k === 'left' ? -10 : 10); return; }
        if (lt.shifted && k === 'up') { ltGoLive(); return; }
        /* ▼ only brings back the bar and the hints (to see where it plays), without moving. */
        if (lt.shifted && k === 'down') { if (ltBannerUp()) { lt.statsOpen = !lt.statsOpen; lt.statsAt = Date.now(); if (!lt.statsOpen) { lt.statsShut = Date.now(); setTimeout(function () { if (top().id === 'livetv') render(); }, 310); } } ltBanner(); render(); return; }
        if (SHIFT && (k === 'left' || (k === 'right' && lt.paused))) { ltSeek(k === 'left' ? -10 : 10); return; }
        if (k === 'back') ltBackKey();
        else if (k === 'chup') ltZap(1);
        else if (k === 'chdown') ltZap(-1);
        /* ▼ brings back the banner (there is no INFO key on every remote); with the banner up, the list. */
        else if (k === 'down' && Date.now() >= lt.banner && lt.now >= 0 && lt.st !== 'error' && lt.st !== 'ended') { ltBanner(); render(); }
        else if (k === 'ok' || k === 'up' || k === 'down') ltOpenPanel();
        else if (k === 'right' && ltMoreAudio() && ltOpenAudio(lt.now)) return;
        else if (k === 'left' || k === 'right') ltBanner();
        return;
      }
      gs = ltGroups(); lt.g = clamp(lt.g, 0, gs.length - 1); list = gs[lt.g].list;
      if (lt.menu) { if (lt.menu.tab) ltTabMenuKey(k); else ltMenuKey(k, list[lt.i]); return; }
      if (lt.moving) { ltMoveKey(k); return; }
      if (k !== 'ok') lt.ly = null;
      /* Several channels: OK picks the focused one or lets it go; Right goes to what to do with them, where
         Up and Down choose, OK does it, Left or Back return to the list. Back in the list leaves it all. */
      if (lt.multi && lt.col === 'channels') {
        if (lt.multi.at >= 0) {
          if (k === 'up' || k === 'down') lt.multi.at = clamp(lt.multi.at + (k === 'up' ? -1 : 1), 0, 3);
          else if (k === 'ok') ltMultiDo(lt.multi.at);
          else if (k === 'left' || k === 'back') lt.multi.at = -1;
          return;
        }
        if (k === 'ok' && list.length) { ltMultiToggle(lt.i); return; }
        if (k === 'right') { lt.multi.at = 0; return; }
      }
      if (k === 'back' && lt.multi) { lt.multi = null; return; }
      if (k === 'back') { if (lt.now >= 0) lt.panel = false; else ltLeave(); return; }
      /* The groups are tabs above the channels: Left and Right (or CH ±) change the group at once. */
      /* Search and Recordings at the left end of the row, then the groups (0.80.39). */
      if (lt.col === 'recbtn') {
        if (!recOn()) lt.col = 'channels';
        else if (k === 'ok') ltOpenRecs(null, null, true);
        else if (k === 'left') lt.col = 'findbtn';
        else if (k === 'right') { lt.col = 'tabs'; lt.g = 0; lt.i = Math.max(0, ltPos(gs[0].list, lt.now)); }
        else if (k === 'down' && list.length) lt.col = 'channels';
        return;
      }
      if (lt.col === 'findbtn') {
        if (k === 'ok') ltFind();
        else if (k === 'right') { if (recOn()) lt.col = 'recbtn'; else { lt.col = 'tabs'; lt.g = 0; lt.i = Math.max(0, ltPos(gs[0].list, lt.now)); } }
        else if (k === 'down' && list.length) lt.col = 'channels';
        return;
      }
      if (lt.col === 'tabs') {
        if (k === 'left' && lt.g === 0) { lt.col = recOn() ? 'recbtn' : 'findbtn'; return; }
        if (k === 'right' && lt.g === gs.length - 1) return;
        if (k === 'left' || k === 'right' || k === 'chup' || k === 'chdown') { lt.g = clamp(lt.g + (k === 'left' || k === 'chdown' ? -1 : 1), 0, gs.length - 1); lt.i = Math.max(0, ltPos(gs[lt.g].list, lt.now)); }
        else if (k === 'ok') lt.menu = { i: 0, tab: true };
        else if (k === 'down' || k === 'ok') { if (gs[lt.g].list.length) lt.col = 'channels'; }
        return;
      }
      if (k === 'up' && lt.i === 0 && gs.length > 1) lt.col = 'tabs';
      else if (k === 'up' && lt.i === 0) lt.col = 'findbtn';
      else if (k === 'up' || k === 'down') lt.i = clamp(lt.i + (k === 'up' ? -1 : 1), 0, list.length - 1);
      else if (k === 'chup' || k === 'chdown') lt.i = clamp(lt.i + (k === 'chup' ? -LT_ROWS : LT_ROWS), 0, list.length - 1);
      else if (k === 'left') { if (gs.length > 1) lt.col = 'tabs'; }
      else if (k === 'right' && list.length) lt.menu = { i: 0 };
      else if (k === 'ok' && list.length) ltTune(list[lt.i], lt.g);
    },
    point: function (t, z, i) {
      if (z === 'ltpick') { lt.pick.i = i; ltPickKey('ok'); }
      /* A tab of Recordings, tapped (the phone app; ◀ ▶ on the remote). */
      else if (z === 'ltrecs' && lt.pick && lt.pick.kind === 'recs' && LT_REC_CATS[i]) { var pk = lt.pick; pk.pos[pk.cat] = pk.i; pk.cat = LT_REC_CATS[i]; pk.opts = ltRecsOf(pk.cat); pk.i = pk.pos[pk.cat] || 0; pk.ly = 0; }
      else if (z === 'ltgroup') { lt.ly = null; lt.g = i; lt.i = Math.max(0, ltPos(ltGroups()[i].list, lt.now)); lt.col = ltGroups()[i].list.length ? 'channels' : 'tabs'; lt.menu = null; }
      else if (z === 'ltch' && lt.multi) { ltMultiToggle(i); }
      else if (z === 'ltmulti') ltMultiDo(i);
      else if (z === 'ltch') { lt.col = 'channels'; lt.i = i; lt.menu = null; this.key(t, 'ok'); }
      else if (z === 'ltmenu') { lt.menu.i = i; this.key(t, 'ok'); }
      else if (z === 'ltrecbtn') { lt.col = 'recbtn'; this.key(t, 'ok'); }
      else if (z === 'ltfindbtn') { lt.col = 'findbtn'; this.key(t, 'ok'); }
      else if (z === 'kb' && lt.find) { lt.find.zone = 'kb'; lt.find.kb.r = Math.floor(i / 100); lt.find.kb.c = i % 100; ltFindNav('ok'); }
      else if (z === 'ltfrow' && lt.find) { lt.find.zone = 'res'; lt.find.i = i; ltFindKey(); }
      else if (z === 'ltalert') this.key(t, i === 2 ? 'right' : i ? 'back' : 'ok');
      else if (z === 'ltsleep') this.key(t, i ? 'back' : 'ok');
      else if (z === 'ltgrid') { lt.grid.row = Math.floor(i / 1000); lt.grid.t = lt.grid.cells[i] || lt.grid.t; this.key(t, 'ok'); }
    }
  };
  /* The options of the focused channel (Right in the channel list): favourite, hide, a name of one's own
     and the programme guide by hand (when the playlist names guide files). */
  function ltMenuItems(n) {
    var rec = recOn() ? ltRecLabel(n) : '', out = rec ? [{ id: 'recnow', label: rec }] : [];
    out = out.concat([{ id: 'fav', label: T(FI.isFav(n) ? 'Remove from favourites' : 'Add to favourites') }, { id: 'hide', label: T(FI.isHidden(n) ? 'Show in the list again' : 'Hide from the list') },
      { id: 'name', label: T('Rename') }]);
    if (FI.guide().files) out.push({ id: 'epg', label: T('Programme guide…') });
    out.push({ id: 'logo', label: T('Logo…') });
    out.push({ id: 'sets', label: T('Add to a group…') });
    if (n === lt.now && ltMoreAudio()) out.push({ id: 'audio', label: T('Sound track…') });
    out.push({ id: 'shape', label: T('Picture'), value: ltShapeName(FI.shape(n)) });
    if (!LIVE_ONLY) out.push({ id: 'sleep', label: T('Sleep timer'), value: ltSleepName() });
    /* A channel whose server is late without the TV noticing: from the recording by hand. */
    if (ltSmoothOn() && FI.channel(n)) out.push({ id: 'slow', label: T(FI.isSlow(FI.channel(n).url) ? 'Play live, not from the recording' : 'Play from the recording (late server)') });
    if ((FI.channel(n) || {}).own) out.push({ id: 'remove', label: T('Remove this channel') });
    /* Last, so the others keep their places: this channel and others with it (ltRenderMulti). */
    out.push({ id: 'multi', label: T('Select several…') });
    return out;
  }
  function ltMenuKey(k, n) {
    var items = ltMenuItems(n), id;
    if (k === 'up' || k === 'down') lt.menu.i = clamp(lt.menu.i + (k === 'up' ? -1 : 1), 0, items.length - 1);
    else if (k === 'back' || k === 'left') lt.menu = null;
    else if (k === 'ok') {
      id = (items[lt.menu.i] || items[0]).id;
      /* The picture's shape goes round, with the options still open. */
      if (id === 'shape') { ltNextShape(n); return; }
      if (id === 'sleep') { ltNextSleep(); return; }
      lt.menu = null;
      if (id === 'multi') { lt.multi = { sel: {}, at: -1 }; lt.multi.sel[n] = 1; return; }
      if (id === 'name') ltRename(n); else if (id === 'epg') ltOpenPick(n); else if (id === 'logo') ltOpenLogoPick(n); else if (id === 'sets') ltOpenSetPick(n); else if (id === 'audio') ltOpenAudio(n); else if (id === 'remove') ltRemoveOwn(n); else if (id === 'recs') ltOpenRecs(); else if (id === 'recnow') ltRecToggle(n); else if (id === 'slow') ltSlowToggle(n); else ltMark(id, n);
    }
  }
  /* The picture's shape for a channel (assets/iptv.js): as it comes, filling the screen, or zoomed in. */
  function ltShapeName(m) { return T(m === 'fill' ? 'fill the screen' : m === 'zoom' ? 'zoomed in' : 'as it comes'); }
  function ltNextShape(n) {
    var all = FI.shapes(), m = all[(all.indexOf(FI.shape(n)) + 1) % all.length];
    FI.setShape(n, m);
    if (m === 'fill' && n === lt.now) ltNote(T('Only a picture that is not 16:9 changes'));
  }
  /* A channel of one's own leaves the list; the one playing stops when it is the one removed. Channels
     after it move up by one. */
  function ltRemoveOwn(n) {
    var key = (ltGroups()[lt.g] || {}).key;
    if (lt.now === n) { ltHalt(); lt.now = -1; lt.st = 'list'; }
    if (!FI.removeOwn(n)) return;
    if (lt.now > n) lt.now--;
    ltCache.at = -1;
    lt.g = ltGroupAt(key); if (lt.g < 0) lt.g = ltAll();
    lt.pg = clamp(lt.pg, 0, ltGroups().length - 1);
    lt.i = clamp(lt.i, 0, Math.max(0, ltGroups()[lt.g].list.length - 1));
    if (!FI.connected()) { ltClose(); livetvForget(); }
  }
  /* The name is typed with the on-screen keyboard. The channel stops meanwhile (the keyboard is not Live
     TV's) and plays again, with the list where it was, when the keyboard closes. */
  function ltRename(n) {
    var c = FI.channel(n);
    if (!c) return;
    lt.back = { n: lt.now, pg: lt.pg, g: lt.g, i: lt.i, col: 'channels' };
    ltHalt();
    push({ id: 'wifitype', field: 'ltname', target: n, draft: c.name.slice(0, LT_NAME_MAX), chars: NAME_CHARS, max: LT_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  function ltReturn() {
    var b = lt.back;
    lt.back = null;
    if (b.n >= 0) ltTune(b.n, b.pg); else lt.st = 'list';
    lt.panel = true; lt.col = b.col || 'channels'; lt.g = clamp(b.g, 0, ltGroups().length - 1); lt.i = b.i; lt.banner = 0;
  }

  /* ---------- the group tabs, arranged by hand ----------
     OK on a group of the playlist (or on My channels) opens its options: a name of one's own, moving it
     along the row (Left and Right, then OK), hiding it, and showing the hidden ones again. Favourites,
     All channels and Hidden stay where they are. */
  function ltTabItems() {
    var g = ltGroups()[lt.g] || {}, out = [], hidden = FI.tabs().hidden.length;
    if (g.custom) out.push({ id: 'name', label: T('Rename') }, { id: 'move', label: T('Move') }, g.set ? { id: 'drop', label: T('Delete this group') } : { id: 'hide', label: T('Hide this group') });
    if (hidden) out.push({ id: 'unhide', label: T(hidden === 1 ? 'Show {0} hidden group' : 'Show {0} hidden groups', hidden) });
    out.push({ id: 'sort', label: T('Order: {0}', ltSortName()) });
    return out;
  }
  function ltTabMenuKey(k) {
    var items = ltTabItems(), id, g = ltGroups()[lt.g], tabs;
    if (k === 'up' || k === 'down') lt.menu.i = clamp(lt.menu.i + (k === 'up' ? -1 : 1), 0, items.length - 1);
    else if (k === 'back' || k === 'left' || k === 'right') lt.menu = null;
    else if (k === 'ok') {
      id = (items[lt.menu.i] || items[0]).id; lt.menu = null;
      tabs = FI.tabs();
      if (id === 'sort') { ltResort(); lt.menu = { i: items.length - 1, tab: true }; return; }
      if (id === 'recs') { ltOpenRecs(); return; }
      if (id === 'name') ltRenameTab(g);
      else if (id === 'move') lt.moving = true;
      else if (id === 'drop') { FI.dropSet(g.set); ltTabsChanged(''); }
      else if (id === 'hide') { tabs.hidden.push(g.key); FI.setTabs(tabs); ltTabsChanged(''); }
      else if (id === 'unhide') { tabs.hidden = []; FI.setTabs(tabs); ltTabsChanged(g.key); }
    }
  }
  /* The focus and the group being watched follow their tabs by key; a hidden tab's place goes to the
     one after it. */
  function ltTabsChanged(keep) {
    var kp = (ltGroups()[lt.pg] || {}).key, was = lt.g, gs;
    ltCache.at = -1; gs = ltGroups();
    lt.pg = ltGroupAt(kp); if (lt.pg < 0) lt.pg = ltAll();
    lt.g = keep ? ltGroupAt(keep) : -1;
    if (lt.g < 0) lt.g = clamp(was, 0, gs.length - 1);
    lt.i = Math.max(0, ltPos(gs[lt.g].list, lt.now));
    lt.col = 'tabs';
  }
  /* Left and Right swap the tab with its neighbour, among the playlist's groups. */
  function ltMoveKey(k) {
    var gs = ltGroups(), g = gs[lt.g], to = gs[lt.g + (k === 'left' ? -1 : 1)], tabs;
    if (k === 'ok' || k === 'back' || k === 'down' || k === 'up') { lt.moving = false; return; }
    if ((k !== 'left' && k !== 'right') || !to || !to.custom) return;
    tabs = FI.tabs();
    tabs.order = gs.filter(function (x) { return x.custom; }).map(function (x) { return x.key === g.key ? to.key : x.key === to.key ? g.key : x.key; });
    FI.setTabs(tabs);
    ltTabsChanged(g.key);
  }
  /* The next order; the focus stays on the channel it was on, the menu open on the same item. */
  function ltResort() {
    var gs = ltGroups(), n = (gs[lt.g] || { list: [] }).list[lt.i];
    FI.nextSort(); ltCache.at = -1; gs = ltGroups();
    lt.i = Math.max(0, ltPos(gs[lt.g].list, n));
  }
  function ltRenameTab(g) {
    lt.back = { n: lt.now, pg: lt.pg, g: lt.g, i: lt.i, col: 'tabs' };
    ltHalt();
    if (g.set) { push({ id: 'wifitype', field: 'ltset', target: g.set, draft: g.name.slice(0, LT_NAME_MAX), chars: NAME_CHARS, max: LT_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } }); return; }
    push({ id: 'wifitype', field: 'lttab', target: g.key, base: g.base, draft: g.name.slice(0, LT_NAME_MAX), chars: NAME_CHARS, max: LT_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  function ltSaveTabName(t) {
    var tabs = FI.tabs(), name = String(t.draft || '').replace(/\s+/g, ' ').trim().slice(0, LT_NAME_MAX);
    if (!name || name === t.base) delete tabs.names[t.target]; else tabs.names[t.target] = name;
    FI.setTabs(tabs); ltCache.at = -1;
  }

  /* ---------- the logo of a channel, chosen by hand ----------
     Automatic, then every Commons logo that fits the channel (the one shown by itself first, then older
     and stacked ones), the playlist's own and none (the initials). */
  function ltLogoOpts(n) {
    var c = FI.channel(n), book = window.FrameLogoBook && FrameLogoBook.candidates ? FrameLogoBook.candidates(c) : [], opts;
    if (!c) return [];
    opts = [{ id: '', name: T('Automatic'), note: book.length ? 'Wikimedia Commons' : c.logo ? T('From the playlist') : FI.found(n) ? 'iptv-org' : T('The channel’s initials') }];
    book.forEach(function (b) { if (b.url !== c.logo) opts.push({ id: b.url, name: b.title, note: 'Wikimedia Commons' }); });
    if (!c.logo && FI.found(n)) opts.push({ id: FI.found(n), name: T('From the open database'), note: 'iptv-org' });
    if (c.logo) opts.push({ id: c.logo, name: T('The playlist’s logo'), note: (/^https?:\/\/(?:[^@\/]*@)?([^\/:?#]+)/i.exec(c.logo) || ['', ''])[1] });
    opts.push({ id: '-', name: T('No logo'), note: T('The channel’s initials') });
    return opts;
  }
  /* ---------- groups of one's own ----------
     Add to a group… lists them, ticked where the channel is; OK adds or takes it out (the list stays
     open), New group… names one with the keyboard and puts the channel in it. */
  function ltSetOpts() {
    return FI.sets().map(function (x) { return { id: x.id, name: x.name, note: T(x.list.length === 1 ? '{0} channel' : '{0} channels', x.list.length) }; }).concat([{ id: '+', name: T('New group…'), note: '' }]);
  }
  function ltOpenSetPick(n) { lt.pick = { n: n, kind: 'sets', opts: ltSetOpts(), i: 0 }; }
  function ltSetPickKey(k) {
    var p = lt.pick, o = p.opts[p.i], kg = (ltGroups()[lt.g] || {}).key, kp = (ltGroups()[lt.pg] || {}).key, gs;
    if (k !== 'ok' || !o) return;
    if (o.id === '+') { lt.pick = null; ltNewSet(p.n, p.ns); return; }
    if (p.ns) { var allIn = p.ns.every(function (n) { return FI.inSet(o.id, n); }); p.ns.forEach(function (n) { if (FI.inSet(o.id, n) === allIn) FI.toggleInSet(o.id, n); }); }
    else FI.toggleInSet(o.id, p.n);
    p.opts = ltSetOpts();
    /* The focus and the group being watched follow their tabs. */
    ltCache.at = -1; gs = ltGroups();
    lt.pg = ltGroupAt(kp); if (lt.pg < 0) lt.pg = ltAll();
    lt.g = ltGroupAt(kg); if (lt.g < 0) lt.g = ltAll();
    lt.i = Math.max(0, ltPos(gs[lt.g].list, p.n));
  }
  function ltNewSet(n, ns) {
    lt.back = { n: lt.now, pg: lt.pg, g: lt.g, i: lt.i, col: 'channels' };
    ltHalt();
    push({ id: 'wifitype', field: 'ltset', target: '', channel: n, channels: ns || null, draft: '', chars: NAME_CHARS, max: LT_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  /* Saving a new group opens it, on the channel that started it. */
  function ltSaveSet(t) {
    var id, at;
    if (t.target) { FI.renameSet(t.target, t.draft); ltCache.at = -1; return true; }
    id = FI.addSet(t.draft, t.channel);
    if (!id) return false;
    if (t.channels) t.channels.forEach(function (m) { if (!FI.inSet(id, m)) FI.toggleInSet(id, m); });
    ltCache.at = -1;
    if (lt.back) { at = ltGroupAt('set:' + id); if (at >= 0) { lt.back.g = at; lt.back.i = Math.max(0, ltPos(ltGroups()[at].list, t.channel)); } }
    return true;
  }
  /* Logos of channels with a similar name in the open database follow, once it is read (on the first
     Logo… of a session, unless the channels without a logo had it read already). */
  function ltOpenLogoPick(n) {
    var opts = ltLogoOpts(n), cur = FI.logo(n), i, p;
    p = lt.pick = { n: n, kind: 'logo', opts: opts, i: 0, more: window.FrameLogoDB ? 'loading' : '' };
    for (i = 0; i < opts.length; i++) if (opts[i].id === cur) { p.i = i; break; }
    if (!p.more) return;
    FrameLogoDB.suggest(FI.channel(n), FI.countries(), function (err, got) {
      var have = {}, add, was;
      if (lt.pick !== p) return;
      was = (p.opts[p.i] || {}).id;
      p.opts.forEach(function (o) { have[o.id] = 1; });
      add = (got || []).filter(function (x) { if (have[x.url]) return false; have[x.url] = 1; return true; })
        .map(function (x) { return { id: x.url, name: x.name, note: 'iptv-org' + (x.cc ? ' · ' + x.cc : ''), db: true }; });
      /* Before No logo, which stays last; the focus stays on the same choice, or moves to a stored one
         that only now appears. */
      p.opts = p.opts.slice(0, -1).concat(add, p.opts.slice(-1));
      for (i = 0; i < p.opts.length; i++) if (p.opts[i].id === (cur && cur !== '-' && was === '' ? cur : was)) { p.i = i; break; }
      p.more = err ? 'failed' : add.length ? '' : 'none';
      if (top().id === 'livetv') render();
    });
  }

  /* ---------- pairing a channel with the programme guide ----------
     Automatic, none, then the guide's channels that share a word with this one, then all of them by name.
     Left and Right jump to the previous or next letter. */
  function ltOpenPick(n) {
    var c = FI.channel(n), all = FI.guideChannels(), sug = window.FrameEPG && FrameEPG.suggest ? FrameEPG.suggest(c, all) : [], seen = {}, opts, cur = FI.pairedGuide(n), i;
    opts = [{ id: '', name: T('Automatic'), note: T('By the channel’s name') }, { id: '-', name: T('No programme guide') }];
    sug.forEach(function (g) { seen[g.id] = 1; opts.push({ id: g.id, name: g.name, note: g.id, sug: true }); });
    all.forEach(function (g) { if (!seen[g.id]) opts.push({ id: g.id, name: g.name, note: g.id }); });
    lt.pick = { n: n, opts: opts, i: 0 };
    for (i = 0; i < opts.length; i++) if (opts[i].id === cur) { lt.pick.i = i; break; }
  }
  function ltLetter(o) { return o.id && o.id !== '-' && !o.sug ? String(o.name).charAt(0).toUpperCase() : ''; }
  function ltPickKey(k) {
    var p = lt.pick, max = p.opts.length - 1, i, l;
    /* A programme's options opened from the search results go back to them. */
    /* A programme's options opened from Search go back to it (refreshed); Watch closes it. */
    if (p.kind === 'prog' && p.find && (k === 'back' || k === 'ok')) {
      i = p.opts[p.i].id;
      if (k === 'ok') ltProgKey(k); else lt.pick = null;
      if (lt.find) { if (i === 'watch' && k === 'ok') lt.find = null; else ltFindRun(); }
      return;
    }
    if (p.kind === 'recact' && k !== 'up' && k !== 'down') { ltRecActKey(k); return; }
    if (p.kind === 'recs' && k !== 'back' && k !== 'guide') { ltRecsKey(k); return; }
    if (p.kind === 'recs') { ltCloseRecs(); return; }
    if (k === 'back' || k === 'guide') lt.pick = null;
    else if (k === 'up' || k === 'down') p.i = clamp(p.i + (k === 'up' ? -1 : 1), 0, max);
    else if (k === 'chup' || k === 'chdown') p.i = clamp(p.i + (k === 'chup' ? -PICK_ROWS : PICK_ROWS), 0, max);
    else if (p.kind === 'logo') { if (k === 'ok') { FI.setLogo(p.n, p.opts[p.i].id); lt.pick = null; } }
    else if (p.kind === 'sets') ltSetPickKey(k);
    else if (p.kind === 'prog') ltProgKey(k);
    else if (p.kind === 'audio') { if (k === 'ok') ltChooseSound(p); }
    else if (k === 'right') {
      l = ltLetter(p.opts[p.i]);
      for (i = p.i + 1; i <= max && (!ltLetter(p.opts[i]) || ltLetter(p.opts[i]) === l); i++);
      p.i = Math.min(i, max);
    } else if (k === 'left') {
      /* To the first of this letter, or from there to the first of the letter before. */
      l = ltLetter(p.opts[p.i]);
      for (i = p.i; l && i > 0 && ltLetter(p.opts[i - 1]) === l; i--);
      if (!l) i = 0;
      else if (i === p.i) { i = Math.max(0, i - 1); l = ltLetter(p.opts[i]); while (l && i > 0 && ltLetter(p.opts[i - 1]) === l) i--; }
      p.i = i;
    } else if (k === 'ok') { FI.pairGuide(p.n, p.opts[p.i].id); lt.pick = null; }
  }

  /* ---------- the programme table ----------
     Guide opens a table of the group being watched: channels down, two and a half hours across. Up and
     Down change the channel, Left and Right the programme (the hours move along), OK watches it. */
  function ltGridList() { var gs = ltGroups(); return (gs[lt.panel ? lt.g : lt.pg] || gs[0]).list; }
  function ltFloor(t) { var d = new Date(t); d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0); return d.getTime(); }
  function ltOpenGrid() {
    ltDownSnap();
    /* On the phone no row is picked out in the list: the table opens on the channel being watched. */
    var list = ltGridList(), now = Date.now(), at = lt.panel && !LIVE_ONLY ? lt.i : ltPos(list, lt.now);
    if (!list.length) return;
    lt.grid = { row: Math.max(0, at), t: now, start: ltFloor(now), group: lt.panel ? lt.g : lt.pg, cells: {} };
    lt.menu = null; lt.banner = 0;
  }
  /* The programme at time t on channel n, or a half hour slot when the guide has none. */
  function ltGridAt(n, t) {
    var list = FI.schedule(n, t - 12 * 3600000, t + 1), p = list.length ? list[list.length - 1] : null;
    return p && p.e > t ? p : null;
  }
  function ltGridKey(k) {
    var gr = lt.grid, list = ltGridList(), n = list[gr.row], p = ltGridAt(n, gr.t), now = Date.now(), min = ltFloor(now - 3600000), max = now + 26 * 3600000, nx;
    /* The whole description (OK held, or Info): Up and Down scroll it, Left and Right go on to the
       programme before or after, Back returns to the table. */
    if (gr.desc) {
      if (k === 'back' || k === 'info') { gr.desc = null; return; }
      /* OK in the description: what can be done with it (recording, a reminder). */
      if (k === 'ok' && recOn() && p && p.e > now) { ltOpenProgOpts(n, p); return; }
      if (k === 'up' || k === 'down') { gr.desc.y = Math.max(0, gr.desc.y + (k === 'up' ? -96 : 96)); return; }
      if (k === 'chup' || k === 'chdown') return;
      if (k === 'left' || k === 'right') gr.desc.y = 0;
    }
    if (k === 'info') { gr.desc = { y: 0 }; return; }
    if (k === 'back' || k === 'guide') { lt.grid = null; return; }
    if (k !== 'ok') gr.ly = null;
    if (k === 'up' || k === 'down') gr.row = clamp(gr.row + (k === 'up' ? -1 : 1), 0, list.length - 1);
    else if (k === 'chup' || k === 'chdown') gr.row = clamp(gr.row + (k === 'chup' ? -LTG_ROWS : LTG_ROWS), 0, list.length - 1);
    else if (k === 'right') {
      nx = FI.schedule(n, p ? p.e : gr.t + 1, max).filter(function (x) { return x.s > gr.t; })[0];
      gr.t = Math.min(max, nx ? nx.s : (p ? p.e : ltFloor(gr.t) + GRID_STEP));
    } else if (k === 'left') {
      nx = FI.schedule(n, min, p ? p.s : gr.t).filter(function (x) { return x.s < (p ? p.s : gr.t); });
      nx = nx[nx.length - 1];
      /* Without an earlier programme in the guide, half an hour back. */
      gr.t = Math.max(min, nx ? nx.s : p ? p.s - GRID_STEP : ltFloor(gr.t) === gr.t ? gr.t - GRID_STEP : ltFloor(gr.t));
    } else if (k === 'ok' && p && p.s > now) { if (recOn()) ltOpenProgOpts(n, p); else FI.toggleRemind(n, p); return; }
    else if (k === 'ok') { lt.grid = null; if (n !== lt.now || lt.st === 'error' || lt.st === 'ended') ltTune(n, gr.group); else lt.panel = false; return; }
    if (gr.t < gr.start) gr.start = ltFloor(gr.t);
    while (gr.t >= gr.start + GRID_SPAN - GRID_STEP) gr.start += GRID_STEP;
  }
  /* OK on a programme that has not started sets a reminder (or takes it back); on others it watches. */
  function ltGridOk(desc) {
    var gr = lt.grid, n = ltGridList()[gr.row], p = ltGridAt(n, gr.t);
    if (desc && recOn() && p && p.e > Date.now()) return T('Options');
    if (p && p.s > Date.now() && recOn()) return T('Remind or record');
    return p && p.s > Date.now() ? T(FI.reminded(n, p.s) ? 'No reminder' : 'Remind me') : T('Watch');
  }

  /* ---------- reminders ----------
     A programme to come, marked in the table, is announced while Live TV is open: from a minute before
     it starts until ten minutes after. OK switches to its channel, Back lets it go; either way the
     reminder is done. Watching that channel already, there is nothing to say. */
  var LT_REMIND_EARLY = 60000, LT_REMIND_LATE = 10 * 60000;
  function ltRemindTick() {
    var now = Date.now(), due = null, n;
    if (!FI || document.hidden || top().id !== 'livetv' || !FI.ready() || lt.st === 'reading') return;
    if (lt.alert && now >= lt.alert.s + LT_REMIND_LATE) { FI.dropRemind(lt.alert); lt.alert = null; render(); }
    if (lt.alert) return;
    FI.reminders().forEach(function (r) {
      if (now >= r.s + LT_REMIND_LATE) FI.dropRemind(r);
      else if (!due && r.s - LT_REMIND_EARLY <= now) due = r;
    });
    if (!due) return;
    n = FI.byUrl(due.u);
    if (n < 0 || (n === lt.now && lt.st !== 'error' && lt.st !== 'ended')) { FI.dropRemind(due); return; }
    lt.alert = { u: due.u, s: due.s, e: due.e, t: due.t, c: due.c, n: n };
    render();
  }
  setInterval(ltRemindTick, 15000);
  /* While Live TV is open, every channel is asked in turn whether it answers (0.80.40), so the marks
     and the Not answering group are up to date before one is tuned. */
  function ltSweep() { var c = lt.now >= 0 && FI.channel(lt.now); if (FI && FI.sweep && FI.checking()) FI.sweep(c ? c.url : ''); }
  setInterval(function () { if (top().id === 'livetv') ltSweep(); }, 60000);
  function ltAlertKey(k) {
    var a = lt.alert, gs, g;
    lt.alert = null;
    FI.dropRemind(a);
    /* ▶: recorded instead (to the USB drive), without switching. */
    if (k === 'right') { REC.add({ s: a.s, e: a.e, t: a.t }, { url: a.u, name: a.c }); ltNote(T('Recording: {0}', a.t)); return; }
    if (k !== 'ok') return;
    a.n = FI.byUrl(a.u);
    if (a.n < 0) return;
    gs = ltGroups();
    g = gs[lt.pg] && ltPos(gs[lt.pg].list, a.n) >= 0 ? lt.pg : FI.isHidden(a.n) ? Math.max(0, ltGroupAt('hidden')) : ltAll();
    ltTune(a.n, g);
  }
  function ltRenderAlert() {
    var a = top().id === 'livetv' ? lt.alert : null, c, now = Date.now(), el = ltAlertEl;
    if (!el) { el = ltAlertEl = document.createElement('div'); el.id = 'ltvAlert'; ltEl.appendChild(el); }
    if (!a) { if (el._on) { el._on = false; el.className = 'ltv-alert'; setHTML(el, ''); } return; }
    c = FI.channel(a.n) || { name: a.c, n: -1 };
    setHTML(el, '<div class="lta-card"><div class="lta-head">' + ltLogo(c) + '<div class="lta-copy"><p>' + LT_ICON.bell + esc(a.s > now ? T('Starts at {0} on {1}', ltClock(a.s), c.name) : T('Started at {0} on {1}', ltClock(a.s), c.name)) + '</p>'
      + '<h2>' + esc(a.t) + '</h2></div></div><div class="lta-acts"><span class="lta-btn is-focus" data-z="ltalert" data-i="0" data-action="livetv.alert.0"><span class="remote-key">OK</span>' + esc(T('Switch to it')) + '</span>'
      + '<span class="lta-btn" data-z="ltalert" data-i="1" data-action="livetv.alert.1"><span class="remote-key">BACK</span>' + esc(T('Not now')) + '</span>'
      + (recOn() ? '<span class="lta-btn" data-z="ltalert" data-i="2" data-action="livetv.alert.2"><span class="remote-key">▶</span>' + esc(T('Record')) + '</span>' : '') + '</div></div>');
    el._on = true;
    el.className = 'ltv-alert is-on';
  }
  /* ---------- search (0.80.21) ----------
     The Search button, at the left end of the row before Recordings and the group tabs, opens the on-screen keyboard. The
     text is looked for in the channels' names and in the programme guide's titles from now on, without
     regard to accents or capitals; channels come first, then programmes by their start. OK on a channel
     or a programme on now watches it; on one to come it offers a reminder and recording (or sets the
     reminder when there are no recordings). */
  var LT_FIND_MAX = 80;
  var LT_FOLD = { 'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'ő': 'o', 'õ': 'o', 'ø': 'o',
    'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ű': 'u', 'ç': 'c', 'č': 'c', 'ć': 'c', 'š': 's', 'ś': 's', 'ž': 'z', 'ź': 'z', 'ż': 'z', 'ñ': 'n', 'ń': 'n', 'ł': 'l', 'ý': 'y', 'ř': 'r', 'ě': 'e', 'ţ': 't', 'ș': 's', 'ț': 't', 'ă': 'a' };
  function ltFold(x) { return String(x || '').toLowerCase().replace(/[^\u0000-\u007f]/g, function (ch) { return LT_FOLD[ch] || ch; }).replace(/\s+/g, ' ').trim(); }
  /* Search opens over Live TV, the channel playing on behind it: a field, a keyboard of its own (letters
     and digits: accents need no keys, they do not count) and the results beside it, found again with every
     key. ▶ from the keyboard's right edge goes to the results, ◀ back. Back closes it; the text stays for
     the next time. */
  var LT_FIND_CHARS = 'abcdefghijklmnopqrstuvwxyzáéíóöőúüű0123456789 ', LT_FIND_ROWS = 10;
  function ltFind() {
    var q = lt.findText || '';
    lt.menu = null;
    lt.find = { q: q, zone: 'kb', kb: kbNew(LT_FIND_CHARS, q, false), i: 0, opts: [] };
    ltFindRun();
  }
  function ltFindRun() { var f = lt.find; f.opts = ltFindOpts(f.q); f.i = clamp(f.i, 0, Math.max(0, f.opts.length - 1)); if (!f.opts.length) f.zone = 'kb'; }
  function ltFindClose() { lt.findText = lt.find.q; lt.find = null; lt.col = 'findbtn'; }
  function ltFindNav(k) {
    var f = lt.find, key;
    if (k === 'back') { ltFindClose(); return; }
    if (f.zone === 'res') {
      if (k === 'up' || k === 'down') f.i = clamp(f.i + (k === 'up' ? -1 : 1), 0, f.opts.length - 1);
      else if (k === 'chup' || k === 'chdown') f.i = clamp(f.i + (k === 'chup' ? -LT_FIND_ROWS : LT_FIND_ROWS), 0, f.opts.length - 1);
      else if (k === 'left') f.zone = 'kb';
      else if (k === 'ok') ltFindKey();
      return;
    }
    if (k === 'up' || k === 'down' || k === 'left' || k === 'right') {
      if (kbMove(f.kb, kbModel(f.kb), k) === 'right' && f.opts.length) f.zone = 'res';
      return;
    }
    if (k !== 'ok') return;
    key = kbPress(f.kb, kbModel(f.kb), f.q, 30).text.replace(/^\s+/, '').replace(/\s{2,}/g, ' ');
    if (key === f.q) return;
    f.q = key; f.i = 0;
    ltFindRun();
  }
  function ltFindOpts(q) {
    var want = ltFold(q), all = (ltGroups()[ltAll()] || { list: [] }).list, now = Date.now(), chans = [], progs = [];
    if (!want) return [];
    all.forEach(function (n) {
      var c = FI.channel(n), on;
      if (!c) return;
      if (ltFold(c.name).indexOf(want) >= 0) { on = FI.onAir(n); chans.push({ n: n, name: c.name, note: on && on.now ? T('On now: {0}', on.now.t) : T('Channel') }); }
      /* Programmes from the second letter on: one letter is in nearly every title. */
      if (want.length > 1) FI.schedule(n, now, now + 8 * 86400000).forEach(function (p) {
        if (p.e > now && ltFold(p.t).indexOf(want) >= 0) progs.push({ n: n, p: { s: p.s, e: p.e, t: p.t, d: p.d || '' }, name: p.t, note: (p.s <= now ? T('On now') : ltDayName(p.s) + ' ' + ltClock(p.s)) + ' · ' + c.name });
      });
    });
    progs.sort(function (a, b) { return a.p.s - b.p.s || ltCollate(a.note, b.note); });
    return chans.slice(0, 20).concat(progs).slice(0, LT_FIND_MAX);
  }
  function ltFindKey() {
    var f = lt.find, o = f.opts[f.i], gs, g;
    if (!o) return;
    if (o.p && o.p.s > Date.now()) {
      if (recOn()) { ltOpenProgOpts(o.n, o.p); lt.pick.find = true; }
      else { FI.toggleRemind(o.n, o.p); ltNote(T(FI.reminded(o.n, o.p.s) ? 'Reminder set: {0}' : 'Reminder taken back: {0}', o.p.t)); }
      return;
    }
    lt.findText = f.q; lt.find = null;
    gs = ltGroups();
    g = gs[lt.pg] && ltPos(gs[lt.pg].list, o.n) >= 0 ? lt.pg : ltAll();
    ltTune(o.n, g);
  }
  function ltFindOk() { var f = lt.find, o = f && f.opts[f.i]; return o && o.p && o.p.s > Date.now() ? T(recOn() ? 'Remind or record' : FI.reminded(o.n, o.p.s) ? 'No reminder' : 'Remind me') : T('Watch'); }
  function ltFindHint() {
    var f = lt.find, k = '<span class="remote-key">', out;
    if (f.zone === 'res') out = '<span>' + k + '▲ ▼</span>' + esc(T('Choose')) + '</span><span>' + k + 'OK</span>' + esc(ltFindOk()) + '</span><span>' + k + '◀</span>' + esc(T('Keyboard')) + '</span>';
    else out = '<span>' + k + 'OK</span>' + esc(T('Type it')) + '</span>' + (f.opts.length ? '<span>' + k + '▶</span>' + esc(T('Results')) + '</span>' : '');
    return out + '<span>' + k + 'BACK</span>' + esc(T('Close')) + '</span>';
  }
  var ltFindEl = null;
  function ltRenderFind() {
    var f = top().id === 'livetv' ? lt.find : null, el = ltFindEl, keys, rows = '', first, i, o, c, mark, now = Date.now();
    if (!el) { el = ltFindEl = document.createElement('div'); el.className = 'ltv-find'; ltEl.appendChild(el); }
    if (!f) { if (el._on) { el._on = false; el.className = 'ltv-find'; setHTML(el, ''); } return; }
    keys = LIVE_ONLY ? '' : kbHtml(f.kb, kbModel(f.kb), f.zone === 'kb', 62, 8);
    first = clamp(f.i - Math.floor(LT_FIND_ROWS / 2), 0, Math.max(0, f.opts.length - LT_FIND_ROWS));
    /* The phone app: all of them (80 at most), on a layer the finger slides (f.ly; ltFindSlide). */
    if (LIVE_ONLY) first = 0;
    for (i = first; i < Math.min(f.opts.length, LIVE_ONLY ? f.opts.length : first + LT_FIND_ROWS); i++) {
      o = f.opts[i]; c = FI.channel(o.n);
      mark = !o.p ? LT_ICON.tv : c && recOn() && REC.planned(c.url, o.p.s) ? LT_ICON.rec : FI.reminded(o.n, o.p.s) ? LT_ICON.bell : o.p.s <= now ? LT_ICON.play : '';
      rows += '<div class="ltf-row' + (o.p ? ' is-prog' : ' is-chan') + (f.zone === 'res' && i === f.i ? ' is-focus' : '') + '" data-z="ltfrow" data-i="' + i + '" data-action="livetv.findrow.' + i + '"><span class="ltf-mark">' + mark + '</span>'
        + '<b>' + esc(o.name) + '</b><i>' + esc(o.note) + '</i></div>';
    }
    setHTML(el, '<div class="ltf-side"><div class="ltf-field">' + LT_ICON.find + '<span class="ltf-text">' + (f.q ? esc(f.q) : '<em>' + esc(T('A channel or a programme')) + '</em>') + '<span class="ltf-caret' + (f.zone === 'kb' ? ' is-on' : '') + '"></span></span></div>'
      + keys + '<p class="ltf-note">' + esc(T('Accents and capitals do not matter.')) + '</p></div>'
      + '<div class="ltf-res"><div class="ltf-head">' + esc(T('Channels and programmes')) + (f.opts.length ? '<span>' + esc(f.zone === 'res' ? T('{0} of {1}', f.i + 1, f.opts.length) : String(f.opts.length)) + '</span>' : '') + '</div>'
      + (f.opts.length ? '<div class="ltf-list">' + (LIVE_ONLY ? '<div class="ltf-slide" style="will-change:transform">' + rows + '</div>' : rows) + '</div>' : '<p class="ltf-empty">' + esc(T(!f.q ? 'Type a channel’s name or a programme’s title.' : FI.guide().state === 'loading' ? 'Nothing found yet: the programme guide is still being read.' : 'No channel or programme with this in its name.')) + '</p>') + '</div>');
    if (!el._on) { el._on = true; el.className = 'ltv-find is-on'; }
    if (LIVE_ONLY) ltFindSlide(0);
    /* The phone app: the phone's own keyboard types into the field, found again with every letter. */
    if (LIVE_ONLY) mbInput(f, el.querySelector('.ltf-field'), {
      type: 'text', value: f.q, max: 30, hint: T('A channel or a programme'), enter: 'search',
      input: function (v) { if (lt.find !== f) return; f.q = v.replace(/^\s+/, '').replace(/\s{2,}/g, ' '); f.i = 0; f.ly = 0; f.zone = 'kb'; ltFindRun(); render(); },
      done: function () { if (mbInputEl) mbInputEl.blur(); },
      back: function () { if (lt.find === f) ltFindClose(); }
    });
  }
  /* The phone app's results move by dy stage pixels under the finger; false where there is nothing to move. */
  function ltFindSlide(dy) {
    var f = lt.find, list = ltFindEl && ltFindEl.querySelector('.ltf-list'), slide = list && list.firstChild, view, max, before;
    if (!f || !slide || !slide.classList || !slide.classList.contains('ltf-slide')) return false;
    view = Math.max(200, stageH - list.getBoundingClientRect().top / ((stage.getBoundingClientRect().height / stageH) || 1) + stage.getBoundingClientRect().top / ((stage.getBoundingClientRect().height / stageH) || 1) - 40);
    list.style.height = view + 'px'; list.style.overflow = 'hidden';
    max = Math.max(0, slide.offsetHeight - view);
    before = f.ly || 0; f.ly = clamp(before + dy, 0, max);
    slide.style.transform = 'translate3d(0,' + (-f.ly) + 'px,0)';
    return dy ? f.ly !== before : max > 0;
  }
  /* The Search button: a round one at the left end of the row, before Recordings and the groups. */
  var ltFindBtnEl = null;
  function ltFindButton() {
    if (!ltFindBtnEl) { ltFindBtnEl = document.createElement('span'); ltFindBtnEl.setAttribute('data-z', 'ltfindbtn'); ltFindBtnEl.setAttribute('data-action', 'livetv.search'); ltPanel.appendChild(ltFindBtnEl); }
    ltFindBtnEl.className = 'ltv-findbtn' + (lt.col === 'findbtn' ? ' is-focus' : '');
    ltFindBtnEl.setAttribute('aria-label', T('Search'));
    setHTML(ltFindBtnEl, LT_ICON.find);
  }
  /* ---------- the sleep timer (0.80.21) ----------
     In a channel's options: off, 30, 60, 90 or 120 minutes, or the end of the programme on now. A minute
     before, a card says so: OK gives 30 minutes more, Back turns the timer off. At the end the channel
     stops, Home comes back and the TV is turned off (assets/power.js), where it can be. Leaving Live TV
     ends the timer. */
  var LT_SLEEP = [30, 60, 90, 120], LT_SLEEP_WARN = 60000, ltSleepEl = null, ltSleepTimer = null;
  function ltSleepEnd() { var on = lt.now >= 0 && FI.onAir(lt.now), p = on && on.now; return p && p.e - Date.now() > 3 * 60000 ? p : null; }
  function ltSleepName() {
    var s = lt.sleep;
    if (!s) return T('off');
    return s.prog ? T('end of the programme ({0})', ltClock(s.at)) : T('{0} min ({1})', s.min, ltClock(s.at));
  }
  /* The next choice: off → 30 → 60 → 90 → 120 → the programme's end → off. */
  function ltNextSleep() {
    var s = lt.sleep, now = Date.now(), i = s && !s.prog ? LT_SLEEP.indexOf(s.min) : -1, p;
    if (s && s.prog) lt.sleep = null;
    else if (i < LT_SLEEP.length - 1) lt.sleep = { min: LT_SLEEP[i + 1], at: now + LT_SLEEP[i + 1] * 60000 };
    else { p = ltSleepEnd(); lt.sleep = p ? { prog: p.t, at: p.e } : null; }
    ltSleepArm();
    ltNote(!lt.sleep ? T('Sleep timer off') : lt.sleep.prog ? T('The TV turns off at {0}, when {1} ends', ltClock(lt.sleep.at), lt.sleep.prog) : T('The TV turns off at {0}', ltClock(lt.sleep.at)));
  }
  function ltSleepArm() {
    clearInterval(ltSleepTimer); ltSleepTimer = null;
    if (lt.sleep) { lt.sleep.warn = false; ltSleepTimer = setInterval(ltSleepTick, 1000); }
  }
  function ltSleepOff() { lt.sleep = null; ltSleepArm(); }
  function ltSleepTick() {
    var s = lt.sleep, left;
    if (!s) { ltSleepArm(); return; }
    if (S.stack.every(function (e) { return e.id !== 'livetv'; })) { ltSleepOff(); return; }
    left = s.at - Date.now();
    if (left <= 0) { ltSleepNow(); return; }
    if (left <= LT_SLEEP_WARN && !s.warn) { s.warn = true; if (top().id === 'livetv') render(); }
    if (s.warn && top().id === 'livetv') ltRenderSleep();
  }
  /* The end: the channel stops, Home, and the TV off where it can be. */
  function ltSleepNow() {
    ltSleepOff();
    while (S.stack.length > 1 && top().id !== 'livetv') pop();
    if (top().id === 'livetv') ltLeave();
    render();
    if (!window.FramePower) return;
    ltPowerOff();
  }
  /* With an Alexa device chosen, Alexa turns it off; otherwise the device's own way (assets/power.js). */
  function ltPowerOff() {
    var ax = alexaOn() && FramePower.alexa(), v;
    if (!ax) { FramePower.off(ltPowerDone); return; }
    v = alexa.vals[ax.id] || {};
    FA.setPower([{ id: ax.id, power_feature: v.power_feature || 'power', instance: v.instance || null, on: v.on || 'turnOn', off: v.off || 'turnOff' }], false, function (err, failed) {
      ltPowerDone(!err && !(failed && failed.length), err || failed && failed.length ? 'alexa' : '');
    });
  }
  /* Why the TV did not turn off, in words. */
  function ltPowerWhy(why) {
    return T({ service: 'HomeDeck’s Home button service is off', old: 'it needs Android 9 or later', 'not allowed': 'the TV did not allow it', 'no answer': 'the TV did not answer',
      'no connection': 'the TV’s remote control service did not answer', alexa: 'Alexa did not turn it off', closed: 'the TV closed the connection', refused: 'the TV refused it', unsupported: 'this device cannot do it' }[why] || why || '?');
  }
  function ltPowerDone(ok, why) {
    lt.power = { ok: ok, why: why, at: Date.now() };
    if (!ok) showToast(T('The TV could not be turned off: {0}', ltPowerWhy(why)));
    if (top().id === 'settings') render();
  }
  function powerAlexaItem() {
    var a = window.FramePower && FramePower.alexa();
    return { action: 'livetv.poweralexa', label: T('Turn the TV off with Alexa'), description: a ? T('{0}: the sleep timer asks Alexa to turn it off.', a.name) : T('Not set. If Alexa can turn the TV off, choose it here.') };
  }
  function powerItem() {
    var P = window.FramePower, k = P ? P.kind() : '', last = lt.power, d, ax = P && alexaOn() && P.alexa();
    if (ax) return { action: 'livetv.power', ok: 'Try it', label: T('Turning the TV off'), description: (last && !last.ok ? T('Last time it did not work: {0}.', ltPowerWhy(last.why)) + ' ' : '') + T('The sleep timer asks Alexa to turn off {0}. OK tries it now: the TV turns off.', ax.name) };
    if (k === 'android') d = P.ready() ? T('The sleep timer puts the box to sleep (a box set up for it turns the TV off too). OK tries it now.') : T('The sleep timer needs HomeDeck’s Home button service to put the box to sleep: Settings → Accessibility.');
    else if (k === 'samsung') d = P.allowedAt() ? T('The sleep timer turns the TV off with its own remote control service. OK tries it now: the TV turns off.') : T('The sleep timer turns the TV off with its own remote control service. The first time, the TV asks whether HomeDeck may use it: allow it with the remote. OK tries it now: the TV turns off.');
    else d = T('The app cannot turn this device off: the sleep timer stops the channel and goes Home.');
    if (last && !last.ok) d = T('Last time it did not work: {0}.', ltPowerWhy(last.why)) + ' ' + d;
    if (last && !last.ok && P.steps && P.steps().length) d += ' ' + T('Details: {0}', P.steps().join(' · '));
    return { action: 'livetv.power', ok: k ? 'Try it' : '', label: T('Turning the TV off'), description: d };
  }
  function ltSleepKey(k) {
    if (k === 'ok') { lt.sleep = { min: 30, at: Date.now() + 30 * 60000 }; ltSleepArm(); ltNote(T('The TV turns off at {0}', ltClock(lt.sleep.at))); }
    else { ltSleepOff(); ltNote(T('Sleep timer off')); }
    ltRenderSleep();
  }
  function ltRenderSleep() {
    var s = top().id === 'livetv' && lt.sleep && lt.sleep.warn ? lt.sleep : null, el = ltSleepEl, left;
    if (!el) { el = ltSleepEl = document.createElement('div'); el.id = 'ltvSleep'; ltEl.appendChild(el); }
    if (!s) { if (el._on) { el._on = false; el.className = 'ltv-alert'; setHTML(el, ''); } return; }
    left = Math.max(0, Math.ceil((s.at - Date.now()) / 1000));
    setHTML(el, '<div class="lta-card"><div class="lta-head"><div class="lta-copy"><p>' + LT_ICON.moon + esc(T('Sleep timer')) + '</p>'
      + '<h2>' + esc(T('The TV turns off in {0} s', left)) + '</h2></div></div><div class="lta-acts"><span class="lta-btn is-focus" data-z="ltsleep" data-i="0" data-action="livetv.sleep.0"><span class="remote-key">OK</span>' + esc(T('30 minutes more')) + '</span>'
      + '<span class="lta-btn" data-z="ltsleep" data-i="1" data-action="livetv.sleep.1"><span class="remote-key">BACK</span>' + esc(T('Keep watching')) + '</span></div></div>');
    if (!el._on) { el._on = true; el.className = 'ltv-alert ltv-sleep is-on'; }
  }
  function ltSleepChip() {
    var s = lt.sleep, m;
    if (!s) return '';
    m = Math.max(0, Math.ceil((s.at - Date.now()) / 60000));
    return '<span class="ltv-q is-sleep">' + LT_ICON.moon + esc(m >= 60 ? Math.floor(m / 60) + ':' + (m % 60 < 10 ? '0' : '') + m % 60 : T('{0} min', m)) + '</span>';
  }
  /* ---------- recordings (assets/recordings.js) ----------
     OK on a programme to come in the table (or OK in a programme's description) offers: a reminder,
     recording it, recording every episode. A reminder can record too (▶). Recordings (in the group
     options, OK on a tab) lists what is under way, to come and made: OK plays a recording from the
     drive, ▶ offers to stop, cancel or delete. */
  /* The red key (and the first of a channel's options): records what is on now on the channel watched,
     the one focused in the list, or the programme focused in the table; pressed again, it stops. Without a
     programme guide it records an hour. */
  function ltRecFind(c, p) {
    var x = p ? REC.planned(c.url, p.s) : null;
    if (!x && (!p || p.s <= Date.now())) REC.list().forEach(function (o) { if (!x && o.kind === 'rec' && o.u === c.url) x = o; });
    return x;
  }
  function ltRecNowProg(n) { var on = FI.onAir(n); return on && on.now && on.now.e > Date.now() ? on.now : null; }
  function ltRecLabel(n, p, short) {
    var c = FI.channel(n), x;
    if (!c) return '';
    p = p || ltRecNowProg(n);
    if (p && p.e <= Date.now()) return '';
    x = ltRecFind(c, p);
    if (x) return T(REC.isRecording(x.id) ? 'Stop recording' : 'Do not record');
    return short ? T('Record') : p ? T('Record: {0}', p.t) : T('Record an hour');
  }
  function ltRecToggle(n, p) {
    var c = FI.channel(n), now = Date.now(), x, guide;
    if (!c) return;
    p = p || ltRecNowProg(n); guide = !!p;
    if (p && p.e <= now) { ltNote(T('This programme is over')); return; }
    x = ltRecFind(c, p);
    if (x) { ltNote(T(REC.isRecording(x.id) ? 'Recording stopped: {0}' : 'Recording cancelled: {0}', x.t)); REC.cancel(x.id); return; }
    if (!p) p = { s: now, e: now + 3600000, t: c.name };
    if (!REC.add({ s: p.s, e: p.e, t: p.t, d: p.d || '' }, { url: c.url, name: c.name })) return;
    ltNote(guide ? T(p.s <= now ? 'Recording: {0}' : 'Recording planned: {0}', p.t) : T('Recording an hour of {0}', c.name));
  }
  /* Which channel and programme the red key means where the focus is now. */
  function ltRedTarget() {
    var gr = lt.grid, n, list;
    if (lt.pick || lt.menu || lt.moving || lt.find) return null;
    if (gr) { n = ltGridList()[gr.row]; return n === undefined ? null : { n: n, p: ltGridAt(n, gr.t) }; }
    if (lt.panel) { if (lt.col !== 'channels') return null; list = (ltGroups()[lt.g] || { list: [] }).list; return list[lt.i] === undefined ? null : { n: list[lt.i] }; }
    return lt.now >= 0 ? { n: lt.now } : null;
  }
  function ltRedKey() {
    var t = ltRedTarget();
    if (t) ltRecToggle(t.n, t.p || null);
  }
  function ltRedHint() {
    var t = recOn() && ltRedTarget(), l = t && ltRecLabel(t.n, t.p || null, true);
    return l ? '<span><span class="remote-key is-red"><i>●</i></span>' + esc(l) + '</span>' : '';
  }
  function ltProgOpts(n, p) {
    var c = FI.channel(n), now = Date.now(), x = c && REC.planned(c.url, p.s), sr = c && REC.seriesOf(c.url, p.t), out = [];
    if (p.s <= now) out.push({ id: 'watch', name: T('Watch') });
    else out.push({ id: 'remind', name: T(FI.reminded(n, p.s) ? 'No reminder' : 'Remind me') });
    out.push({ id: 'rec', name: x ? T(REC.isRecording(x.id) ? 'Stop recording' : 'Do not record') : T(p.s <= now ? 'Record from now' : 'Record') });
    out.push({ id: 'series', name: T(sr ? 'Stop recording the series' : 'Record every episode'), note: sr ? '' : T('{0} on {1}', p.t, c.name) });
    return out;
  }
  function ltOpenProgOpts(n, p) {
    lt.pick = { kind: 'prog', n: n, p: { s: p.s, e: p.e, t: p.t, d: p.d || '' }, year: ltYear(p), opts: ltProgOpts(n, p), i: 0 };
  }
  function ltProgKey(k) {
    var pk = lt.pick, c = FI.channel(pk.n), id, x, sr;
    if (k !== 'ok') return;
    id = pk.opts[pk.i].id; lt.pick = null;
    if (!c) return;
    if (id === 'watch') { lt.grid = null; if (pk.n !== lt.now || lt.st === 'error' || lt.st === 'ended') ltTune(pk.n, lt.pg); else lt.panel = false; return; }
    if (id === 'remind') { FI.toggleRemind(pk.n, pk.p); return; }
    if (id === 'rec') {
      x = REC.planned(c.url, pk.p.s);
      if (x) REC.cancel(x.id); else { REC.add(pk.p, { url: c.url, name: c.name }); ltNote(T('Recording planned: {0}', pk.p.t)); }
      return;
    }
    sr = REC.seriesOf(c.url, pk.p.t);
    if (sr) REC.cancelSeries(sr.id); else { REC.addSeries(pk.p, { url: c.url, name: c.name }); ltNote(T('Every episode of {0} is recorded', pk.p.t)); }
  }
  function ltRenderProgOpts(pk) {
    var c = FI.channel(pk.n) || { name: '' }, html = '';
    pk.i = clamp(pk.i, 0, pk.opts.length - 1);
    pk.opts.forEach(function (o, i) {
      html += '<div class="ltp-row' + (i === pk.i ? ' is-focus' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.prog.' + o.id + '"><span class="ltp-tick">' + (o.id === 'remind' ? LT_ICON.bell : o.id === 'watch' ? LT_ICON.tv : LT_ICON.rec) + '</span>'
        + '<b>' + esc(o.name) + '</b>' + (o.note ? '<i>' + esc(o.note) + '</i>' : '') + '</div>';
    });
    setHTML(ltPickEl, '<div class="ltp-card"><div class="ltp-head">' + ltLogo(c) + '<div><p>' + esc(c.name + ' · ' + ltDayName(pk.p.s) + ' ' + ltClock(pk.p.s) + '–' + ltClock(pk.p.e)) + '</p><h2>' + esc(pk.p.t) + (pk.year ? ' <span class="ltg-year">' + esc(pk.year) + '</span>' : '') + '</h2></div></div><div class="ltp-list">' + html + '</div>'
      + '<p class="ltp-note">' + esc(T(TB('Recordings go to the USB drive while HomeDeck runs.', 'Recordings go to a USB drive or the box’s storage while HomeDeck runs.'))) + '</p></div>');
  }
  /* Recordings: a page of its own over the whole screen, in four categories (◀ ▶): recorded, to come
     (under way first), series and not recorded. ▲ ▼ choose, the card on the right tells about the chosen
     one, OK offers what can be done with it (Play first), ▶❚❚ plays a recording at once. */
  var LT_REC_CATS = ['done', 'plan', 'series', 'failed'];
  function ltRecsOf(cat) {
    if (cat === 'series') return REC.seriesList();
    return REC.list().filter(function (o) { return cat === 'plan' ? o.kind === 'rec' || o.kind === 'plan' : o.kind === cat; });
  }
  function ltOpenRecs(cat, id, fromButton) {
    var all = REC.list(), pk, at;
    if (fromButton) lt.recsFrom = 'panel';
    lt.panel = false; lt.menu = null; lt.banner = 0;
    if (!cat) cat = all.some(function (o) { return o.kind === 'rec'; }) ? 'plan' : all.some(function (o) { return o.kind === 'done'; }) ? 'done' : 'plan';
    pk = lt.pick = { kind: 'recs', cat: cat, opts: ltRecsOf(cat), i: 0, pos: {} };
    ltSpaceAt = 0; ltSpaceAsk();
    if (id) { at = ltPos(pk.opts.map(function (x) { return x.id; }), id); pk.i = Math.max(0, at); }
    return pk;
  }
  /* Back from Recordings: to its button in the channel list, or Home when a remote button opened it
     from outside Live TV (no channel plays then), otherwise to the channel. */
  function ltCloseRecs() {
    var from = lt.recsFrom;
    lt.pick = null; lt.recsFrom = '';
    if (from === 'home' && lt.now < 0) { ltLeave(); return; }
    if (from === 'panel' || lt.now < 0) { lt.panel = true; lt.col = 'recbtn'; }
  }
  function ltRecWhen(o) { return ltDayName(o.s) + ' ' + ltClock(o.s) + '–' + ltClock(o.e); }
  function ltRecSize(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB'; }
  function ltRecWhy(o) {
    return T((BOX ? { noapi: 'no storage access', nodrive: 'no storage', nopart: 'storage not writable' } : {})[o.why] || { missed: 'not recorded: HomeDeck was not running', noapi: 'no USB access', nodrive: 'no USB drive', nopart: 'USB not writable', nothls: 'not HLS', key: 'encrypted', format: 'format not recorded', server: 'server not answering', write: 'write failed', empty: 'nothing was recorded' }[o.why] || o.why || 'nothing was recorded');
  }
  function ltRecNote(o) {
    if (o.kind === 'series') return T('{0} recorded · {1} planned', o.made, o.plans);
    if (o.kind === 'rec') return T('Recording now · {0}', ltMinSec(o.secs)) + (o.why ? ' · ' + ltRecWhy(o) : '');
    if (o.kind === 'plan') return T('Starts at {0}', ltDayName(o.s) + ' ' + ltClock(o.s)) + (o.series ? ' · ' + T('series') : '');
    if (o.kind === 'failed') return ltRecWhy(o);
    return ltMinSec(o.secs) + (o.bytes ? ' · ' + ltRecSize(o.bytes) : '') + (o.note === 'cut' ? ' · ' + T('cut short') : '') + (o.pos ? ' · ' + T('watched to {0}', ltMinSec(o.pos)) : '');
  }
  function ltRecIcon(kind) { return kind === 'done' ? LT_ICON.play : kind === 'failed' ? LT_ICON.hidden : kind === 'plan' ? LT_ICON.epg : kind === 'series' ? LT_ICON.sets : LT_ICON.rec; }
  /* The day and time a row starts with: when it was (or will be) on. */
  function ltRecDate(o) {
    if (o.kind === 'series') return '<span class="lrv-date is-ico">' + LT_ICON.sets + '</span>';
    return '<span class="lrv-date"><b>' + esc(ltDayName(o.s)) + '</b><i>' + esc(ltClock(o.s)) + '</i></span>';
  }
  function ltRecDetail(o) {
    var c = FI.channel(FI.byUrl(o.u)) || { name: o.c, n: -1 }, facts = [], d = o.d || '', state;
    if (o.kind === 'series') {
      facts.push([T('Recorded episodes'), String(o.made)], [T('Planned episodes'), String(o.plans)]);
      facts.push([T('Next'), o.s ? ltRecWhen(o) : T('Not in the guide yet')]);
      state = o.rec ? T('Recording now') : T('Every episode of the guide is recorded');
    } else {
      facts.push([T('On air'), ltRecWhen(o)]);
      if (o.kind === 'done') { facts.push([T('Length'), ltMinSec(o.secs)]); if (o.bytes) facts.push([T('Size'), ltRecSize(o.bytes)]); if (o.pos) facts.push([T('Watched to'), ltMinSec(o.pos)]); if (o.gaps) facts.push([T('Gaps'), T(o.gaps === 1 ? '{0} (the server sent a part too late)' : '{0} (the server sent parts too late)', o.gaps)]); }
      if (o.kind === 'rec') facts.push([T('Recorded so far'), ltMinSec(o.secs)]);
      if (o.series) facts.push([T('Series'), T('every episode')]);
      state = o.kind === 'failed' ? ltRecWhy(o) : o.kind === 'done' ? (o.note === 'cut' ? T('cut short') : T('Ready to play')) : o.kind === 'rec' ? T('Recording now') : T('Recorded automatically');
    }
    return '<div class="lrv-card is-' + o.kind + '"><div class="lrv-card-head">' + ltLogo(c) + '<span class="lrv-state">' + (o.kind === 'rec' || o.rec ? '<span class="lrv-dot"></span>' : ltRecIcon(o.kind)) + esc(state) + '</span></div>'
      + '<h2>' + esc(o.t || T('Untitled')) + '</h2><p class="lrv-ch">' + esc(c.name || o.c) + '</p>'
      + '<dl class="lrv-facts">' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>'
      + (d ? '<p class="lrv-desc">' + esc(d) + '</p>' : '') + '</div>';
  }
  function ltRenderRecs(pk) { setHTML(ltPickEl, ltRecsHtml(pk)); }
  /* The phone app's Recordings move by dy stage pixels under the finger; false where there is nothing to move. */
  function ltRecsSlide(dy) {
    var pk = lt.pick, list = ltPickEl && ltPickEl.querySelector('.lrv-list'), slide = list && list.firstChild, sr, k, top, view, max, before, foot;
    if (!pk || pk.kind !== 'recs' || !slide || !slide.classList || !slide.classList.contains('lrv-slide')) return false;
    sr = stage.getBoundingClientRect(); k = (sr.height / stageH) || 1;
    top = (list.getBoundingClientRect().top - sr.top) / k;
    /* Down to the note at the bottom: laid out for a wide screen it stands where it is; held upright it
       follows the list, which leaves it room. */
    foot = ltPickEl.querySelector('.lrv-foot');
    view = Math.max(160, ltNarrow() || !foot ? stageH - top - 130 : (foot.getBoundingClientRect().top - sr.top) / k - top - 20);
    list.style.height = view + 'px'; list.style.overflow = 'hidden';
    max = Math.max(0, slide.offsetHeight - view);
    before = pk.ly || 0; pk.ly = clamp(before + dy, 0, max);
    slide.style.transform = 'translate3d(0,' + (-pk.ly) + 'px,0)';
    return dy ? pk.ly !== before : max > 0;
  }
  /* How full the drive is (0.80.31): a ring in Recordings' head, the recordings red, the rest of what is
     used grey, the free part empty; asked for when Recordings opens and every half minute while it is open. */
  var ltSpace = null, ltSpaceAt = 0;
  function ltSpaceAsk() {
    if (!SHIFT || !SHIFT.space || Date.now() - ltSpaceAt < 30000) return;
    ltSpaceAt = Date.now();
    SHIFT.space(function (sp) { ltSpace = sp; if (lt.pick && lt.pick.kind === 'recs' && top().id === 'livetv') ltRenderRecs(lt.pick); });
  }
  function ltSpaceSize(b) { var n = function (x) { return ltNumText(x, x < 10 ? 1 : 0); }; return b >= 1e12 ? n(b / 1e12) + ' TB' : b >= 1e9 ? n(b / 1e9) + ' GB' : Math.round(b / 1e6) + ' MB'; }
  function ltSpaceHtml(recBytes) {
    var sp = ltSpace, used, rec, other, r = 34, c = 2 * Math.PI * r, a, b;
    if (sp && sp.why) return '<div class="lrv-space is-none"><span>' + esc(T('Free space unknown ({0})', sp.why)) + '</span></div>';
    if (!sp || !sp.total) return '';
    used = Math.max(0, Math.min(sp.total, sp.total - sp.free)); rec = Math.min(used, recBytes || 0); other = used - rec;
    a = c * rec / sp.total; b = c * other / sp.total;
    return '<div class="lrv-space" title="' + esc(T('{0} free of {1}', ltSpaceSize(sp.free), ltSpaceSize(sp.total))) + '"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="' + r + '" class="lrs-free"/>'
      + (b > 0 ? '<circle cx="42" cy="42" r="' + r + '" class="lrs-other" stroke-dasharray="' + b.toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-a).toFixed(2) + '" transform="rotate(-90 42 42)"/>' : '')
      + (a > 0 ? '<circle cx="42" cy="42" r="' + r + '" class="lrs-rec" stroke-dasharray="' + a.toFixed(2) + ' ' + c.toFixed(2) + '" transform="rotate(-90 42 42)"/>' : '')
      + '<text x="42" y="47" text-anchor="middle">' + Math.round(100 * used / sp.total) + '%</text></svg>'
      + '<div class="lrs-copy"><b>' + esc(T('{0} free of {1}', ltSpaceSize(sp.free), ltSpaceSize(sp.total))) + '</b><span><i class="lrs-key is-rec"></i>' + esc(T('Recordings {0}', ltSpaceSize(rec))) + '</span><span><i class="lrs-key is-other"></i>' + esc(T('Other {0}', ltSpaceSize(other))) + '</span></div></div>';
  }
  function ltRecsHtml(pk) {
    var html = '', first, i, o, rows = 6, all = REC.list(), bytes = 0, tabs = '', made = 0;
    ltSpaceAsk();
    pk.opts = ltRecsOf(pk.cat);
    pk.i = clamp(pk.i, 0, Math.max(0, pk.opts.length - 1));
    all.forEach(function (x) { if (x.kind === 'done') { made++; bytes += x.bytes || 0; } });
    LT_REC_CATS.forEach(function (cat) {
      var n = ltRecsOf(cat).length, live = cat === 'plan' && all.some(function (x) { return x.kind === 'rec'; });
      tabs += '<span class="lrv-tab' + (cat === pk.cat ? ' is-sel' : '') + (live ? ' is-live' : '') + '" data-z="ltrecs" data-i="' + LT_REC_CATS.indexOf(cat) + '" data-cat="' + cat + '">' + ltRecIcon(cat) + '<span class="lrv-tname">' + esc(T({ done: 'Finished', plan: 'Scheduled', series: 'Series', failed: 'Not recorded' }[cat])) + '</span><i>' + n + '</i></span>';
    });
    first = clamp(pk.i - Math.floor(rows / 2), 0, Math.max(0, pk.opts.length - rows));
    /* The phone app: all of them, on a layer the finger slides (pk.ly; ltRecsSlide). */
    if (LIVE_ONLY) { first = 0; rows = pk.opts.length; }
    for (i = first; i < Math.min(pk.opts.length, first + rows); i++) {
      o = pk.opts[i];
      html += '<div class="lrv-row is-' + o.kind + (o.rec ? ' is-rec' : '') + (i === pk.i ? ' is-focus' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.recs.' + i + '">' + ltRecDate(o)
        + '<span class="lrv-copy"><b>' + esc(o.t || T('Untitled')) + '</b><em>' + esc(o.c) + '</em></span><span class="lrv-note">' + (o.kind === 'rec' || o.rec ? '<span class="lrv-dot"></span>' : '') + esc(ltRecNote(o)) + '</span></div>';
    }
    return ('<div class="lrv"><div class="lrv-head"><span class="lrv-ico">' + LT_ICON.rec + '</span><div><h1>' + esc(T('Recordings')) + '</h1><p>' + esc(T(BOX ? SHIFT.status().drive || 'Box storage' : 'USB drive') + ' · ' + T('{0} recordings', made) + (bytes ? ' · ' + ltRecSize(bytes) : '')) + '</p></div>'
      + ltSpaceHtml(bytes) + (pk.opts.length ? '<span class="lrv-count">' + esc(T('{0} of {1}', pk.i + 1, pk.opts.length)) + '</span>' : '') + '</div>'
      + '<div class="lrv-tabs">' + tabs + '</div>'
      + '<div class="lrv-list">' + (html && LIVE_ONLY ? '<div class="lrv-slide" style="will-change:transform">' + html + '</div>' : html || '<p class="lrv-empty">' + esc(T({ done: 'Nothing recorded yet. In the programme table, OK on a programme to come records it.', plan: 'No recording is planned. In the programme table, OK on a programme to come records it.', series: 'No series is recorded. In the programme table, OK on a programme: Record every episode.', failed: 'Every recording was made.' }[pk.cat])) + '</p>') + '</div>'
      + '<div class="lrv-side">' + (pk.opts[pk.i] ? ltRecDetail(pk.opts[pk.i]) : '') + '</div>'
      + '<p class="lrv-foot">' + esc(T(TB('Recordings go to the USB drive while HomeDeck runs, also in the background. HomeDeck asks the TV to start it for a recording.', 'Recordings go to a USB drive or the box’s storage while HomeDeck runs, also in the background. HomeDeck asks the box to start it for a recording.'))) + '</p></div>');
  }
  function ltRecsKey(k) {
    var pk = lt.pick, o, c;
    if (k === 'left' || k === 'right') {
      c = LT_REC_CATS.indexOf(pk.cat) + (k === 'left' ? -1 : 1);
      if (c < 0 || c >= LT_REC_CATS.length) return;
      pk.pos[pk.cat] = pk.i; pk.cat = LT_REC_CATS[c]; pk.opts = ltRecsOf(pk.cat); pk.i = pk.pos[pk.cat] || 0;
      return;
    }
    if (k === 'up' || k === 'down') { pk.i = clamp(pk.i + (k === 'up' ? -1 : 1), 0, Math.max(0, pk.opts.length - 1)); return; }
    if (k === 'chup' || k === 'chdown') { pk.i = clamp(pk.i + (k === 'chup' ? -6 : 6), 0, Math.max(0, pk.opts.length - 1)); return; }
    o = pk.opts[pk.i];
    if (!o) return;
    if ((k === 'playpause' || k === 'play') && o.kind === 'done') { ltPlayRec(o); return; }
    if (k === 'ok') lt.pick = { kind: 'recact', o: o, opts: ltRecActs(o), i: 0, back: { cat: pk.cat, id: o.id, pos: pk.pos, i: pk.i } };
  }
  function ltRecActs(o) {
    if (o.kind === 'series') return [{ id: 'series', name: T('Stop recording the series') }].concat(FI.byUrl(o.u) >= 0 ? [{ id: 'watch', name: T('Watch the channel') }] : []);
    if (o.kind === 'done') return (o.pos ? [{ id: 'play', name: T('Go on from {0}', ltMinSec(o.pos)) }, { id: 'play0', name: T('Play from the start') }] : [{ id: 'play', name: T('Play') }]).concat([{ id: 'del', name: T('Delete') }]);
    if (o.kind === 'failed') return [{ id: 'del', name: T('Remove from the list') }];
    if (o.kind === 'rec') return [{ id: 'watch', name: T('Watch the channel') }, { id: 'stop', name: T('Stop recording') }];
    return [{ id: 'stop', name: T('Do not record') }].concat(o.series ? [{ id: 'series', name: T('Stop recording the series') }] : []);
  }
  /* Back to the same place of Recordings: the same recording, or the row where it was. */
  function ltRecsBack(b) {
    var pk = ltOpenRecs(b.cat, b.id);
    pk.pos = b.pos || {};
    if (ltPos(pk.opts.map(function (x) { return x.id; }), b.id) < 0) pk.i = clamp(b.i || 0, 0, Math.max(0, pk.opts.length - 1));
  }
  function ltRecActKey(k) {
    var pk = lt.pick, o = pk.o, id, n;
    if (k === 'back' || k === 'left') { ltRecsBack(pk.back); return; }
    if (k !== 'ok') return;
    id = pk.opts[pk.i].id;
    ltRecsBack(pk.back);
    if (id === 'play') ltPlayRec(o);
    else if (id === 'play0') ltPlayRec(o, 0);
    else if (id === 'del') REC.remove(o.id);
    else if (id === 'stop') REC.cancel(o.id);
    else if (id === 'series') REC.cancelSeries(o.kind === 'series' ? o.id : o.series);
    else if (id === 'watch') { n = FI.byUrl(o.u); lt.pick = null; if (n >= 0) ltTune(n, lt.pg); }
  }
  function ltRenderRecAct(pk) {
    var html = '';
    pk.i = clamp(pk.i, 0, pk.opts.length - 1);
    pk.opts.forEach(function (x, i) {
      html += '<div class="ltp-row' + (i === pk.i ? ' is-focus' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.recact.' + x.id + '"><span class="ltp-tick">' + (x.id === 'play' || x.id === 'play0' ? LT_ICON.play : x.id === 'del' ? LT_ICON.drop : x.id === 'watch' ? LT_ICON.tv : LT_ICON.rec) + '</span><b>' + esc(x.name) + '</b></div>';
    });
    /* Over Recordings, which stays where it was beneath. */
    setHTML(ltPickEl, (pk.back ? ltRecsHtml({ cat: pk.back.cat, i: pk.back.i, pos: {} }) : '') + '<div class="lrv-over"><div class="ltp-card"><div class="ltp-head"><span class="ltr-ico">' + ltRecIcon(pk.o.kind) + '</span><div><p>' + esc(pk.o.c + (pk.o.s ? ' · ' + ltRecWhen(pk.o) : '')) + '</p><h2>' + esc(pk.o.t || T('Untitled')) + '</h2></div></div><div class="ltp-list">' + html + '</div>'
      + '<p class="ltp-note">' + esc(ltRecNote(pk.o)) + '</p></div></div>');
  }
  /* A recording plays from the drive in place of the channel; Back returns to Recordings (and the channel). */
  function ltPlayRec(o, from) {
    var at = from === undefined ? o.pos || 0 : from;
    lt.pick = null; lt.panel = false; lt.grid = null;
    ltShiftOff(); ltUnpause();
    FI.stop();
    lt.recPlay = { id: o.id, t: o.t, c: o.c, s: o.s, u: o.u, st: 'loading', why: '', paused: false, saved: Date.now(), seekAt: 0, seekN: 0, seekDir: 0 };
    lt.st = 'loading';
    clearInterval(lt.shiftTimer); lt.shiftTimer = setInterval(ltShiftTick, 1000);
    ltBanner();
    if (at) ltNote(T('Goes on from {0}', ltMinSec(at)));
    if (FI.useShape) FI.useShape(o.u);
    REC.play(ltScreen, o.id, at, function (st, detail) {
      var rp = lt.recPlay;
      if (!rp || rp.id !== o.id || top().id !== 'livetv') return;
      if (st === 'ended') { ltStopRec(); render(); return; }
      if (st === 'error') { ltStopRec(); ltNote(T('The recording does not play ({0})', detail)); render(); return; }
      rp.st = st; rp.why = detail; render();
    }, ltKeptSound(o.u));
  }
  /* The track kept for a channel, as the recording's player takes it ({ lang } or { at }). */
  function ltKeptSound(u) {
    var n = u && FI.ready() ? FI.byUrl(u) : -1, k = n >= 0 && FI.audioKept ? FI.audioKept(n) : '', m = /^(lang|at):(.+)$/.exec(k || '');
    return !m ? null : m[1] === 'lang' ? { lang: m[2], at: -1 } : { lang: '', at: +m[2] };
  }
  function ltStopRec() {
    var rp = lt.recPlay;
    if (!rp) return;
    lt.recPlay = null;
    ltRecSavePos(rp);
    SHIFT.stopPlaying();
    clearInterval(lt.shiftTimer); lt.shiftTimer = null;
    if (lt.now >= 0) ltTune(lt.now, lt.pg); else lt.st = 'list';
    ltOpenRecs('done', rp.id);
  }
  /* Where it plays is kept (on leaving, and every 10 s), so it goes on from there next time. */
  function ltRecSavePos(rp) {
    var at = SHIFT && SHIFT.playing() ? SHIFT.position() : -1;
    if (rp && at >= 0 && rp.st !== 'loading') REC.setPos(rp.id, at);
  }
  /* ◀ ▶ move 10 s; pressed again quickly (or held) the steps grow: 10, 20, 30 s, 1, 2, 3, 5 minutes.
     ▲ ▼ move 5 minutes, REW and FF 1 minute. */
  var LT_SEEK_STEPS = [10, 10, 20, 30, 60, 60, 120, 180, 300];
  function ltRecSeekStep(rp, dir) {
    var now = Date.now();
    rp.seekN = dir === rp.seekDir && now - rp.seekAt < 900 ? Math.min(rp.seekN + 1, LT_SEEK_STEPS.length - 1) : 0;
    rp.seekDir = dir; rp.seekAt = now;
    rp.step = LT_SEEK_STEPS[rp.seekN] * dir;
    return rp.step;
  }
  function ltRecPlayKey(k) {
    var rp = lt.recPlay;
    if (k === 'back') { ltStopRec(); return; }
    if (k === 'left' || k === 'right') { SHIFT.seek(ltRecSeekStep(rp, k === 'left' ? -1 : 1)); ltBanner(); return; }
    if (k === 'up' || k === 'down' || k === 'rew' || k === 'ffwd') { rp.step = k === 'up' ? 300 : k === 'down' ? -300 : k === 'rew' ? -60 : 60; rp.seekAt = Date.now(); rp.seekN = 0; rp.seekDir = 0; SHIFT.seek(rp.step); ltBanner(); return; }
    /* OK opens the sound tracks when the recording has more than one; ▶ ❚❚ pauses (0.80.19). */
    if (k === 'ok' && ltMoreAudio() && ltOpenAudio(FI.ready() && rp.u ? FI.byUrl(rp.u) : -1)) return;
    if (k === 'playpause' || k === 'play' || k === 'pause' || k === 'ok') {
      if (rp.paused && k !== 'pause') { SHIFT.resume(); rp.paused = false; }
      else if (!rp.paused && k !== 'play') { if (SHIFT.pause()) rp.paused = true; }
      ltBanner(); return;
    }
    ltBanner();
  }
  /* The bar over a recording that plays: where it is, and its length. */
  function ltRecBar() {
    var rp = lt.recPlay, len = SHIFT.length(), at = Math.max(0, SHIFT.position()), w = len ? Math.round(clamp(at / len, 0, 1) * 1000) / 10 : 0;
    return '<div class="ltv-shift is-file' + (rp.paused ? ' is-paused' : '') + '">' + (rp.paused ? '<span class="ltv-shift-ico">' + LT_ICON.pause + '</span>' : '') + '<span class="ltv-shift-time">' + esc(ltMinSec(at)) + '</span>' + ltRecStepTag(rp) + '<span class="ltv-shift-bar"><span class="ltv-shift-fill" style="width:' + w + '%"></span><span class="ltv-shift-dot" style="left:' + w + '%"></span></span><span class="ltv-shift-live">' + esc(len ? ltMinSec(len) : '') + '</span></div>';
  }
  /* The last step, for a moment after it: +30 s, −5 min. */
  function ltRecStepTag(rp) {
    var a;
    if (!rp.step || Date.now() - rp.seekAt > 1500) return '';
    a = Math.abs(rp.step);
    return '<span class="ltv-shift-step">' + (rp.step < 0 ? '−' : '+') + esc(a >= 60 ? T('{0} min', a / 60) : T('{0} s', a)) + '</span>';
  }
  function ltRecBanner() {
    var rp = lt.recPlay;
    return '<div class="ltv-bmain"><span class="ltv-bnum ltr-bico">' + LT_ICON.rec + '</span><span class="ltv-bcopy"><b>' + esc(rp.t || T('Untitled')) + '</b><i>' + esc(rp.c + ' · ' + ltDayName(rp.s) + ' ' + ltClock(rp.s)) + '</i></span></div><div class="ltv-bfoot">' + ltRecBar() + '</div>';
  }
  if (REC) {
    REC.setGuide(function (u, from, to) { var n = FI.ready() ? FI.byUrl(u) : -1; return n < 0 ? [] : FI.schedule(n, from, to); });
    REC.onChange(function () { if (top().id === 'livetv' && (lt.grid || (lt.pick && (lt.pick.kind === 'recs' || lt.pick.kind === 'recact')))) render(); });
  }

  /* OK held in the table opens the programme's whole description; a short press watches it, on release. */
  function ltHoldStart(code) {
    ltHoldEnd();
    lt.hold = { code: code, timer: setTimeout(function () {
      lt.hold = null;
      if (top().id === 'livetv' && lt.grid && !lt.grid.desc) { lt.grid.desc = { y: 0 }; render(); }
    }, 600) };
  }
  function ltHoldEnd() { if (lt.hold) { clearTimeout(lt.hold.timer); lt.hold = null; } }
  function ltHoldUp(code) {
    if (!lt.hold || lt.hold.code !== code) return;
    ltHoldEnd();
    press('ok');
  }
  /* While Live TV is open the channel buttons belong to it, assigned to something else or not. */
  function syncLiveKeys() {
    var want = top().id === 'livetv';
    if (want === lt.keys || !window.tizen || !tizen.tvinputdevice) return;
    lt.keys = want;
    Object.keys(LIVE_KEYS).forEach(function (k) {
      /* Play and pause are HomeDeck's all the time when Spotify is set up. */
      if (slotRegistered[k] || (LIVE_MEDIA[k] && k !== 'info' && FS)) return;
      try { if (want) tizen.tvinputdevice.registerKey(SLOT_KEYS[k] || LIVE_MEDIA[k]); else tizen.tvinputdevice.unregisterKey(SLOT_KEYS[k] || LIVE_MEDIA[k]); } catch (e) { /* not on this remote */ }
    });
  }

  /* ---------- Calendar month ----------
     OK on the calendar panel (or a remote button) opens a month: the days with a dot per event in the
     calendar's colour, today ringed, and the month's coming events listed beside it. Left and Right turn
     the months. */
  var CM_WD = { en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], hu: ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'] };
  /* Opening the month also fetches the calendars again (0.57.10), so it shows what was just added. */
  function openCalMonth() { var d = new Date(); push({ id: 'calmonth', f: { y: d.getFullYear(), m: d.getMonth() } }); calendarPoll(true); }
  function cmTitle(y, m) { var name = (MONTHS[S.c.lang] || MONTHS.en)[m]; return S.c.lang === 'hu' ? y + '. ' + name.toLowerCase() : name + ' ' + y; }
  function cmKey(d) { return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function cmDayName(d) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86400000);
    var wd = (WEEKDAYS[S.c.lang] || WEEKDAYS.en)[d.getDay()], date = S.c.lang === 'hu' ? (MONTHS.hu[d.getMonth()].toLowerCase() + ' ' + d.getDate() + '.') : d.getDate() + ' ' + MONTHS.en[d.getMonth()];
    return (diff === 0 ? T('Today') : diff === 1 ? T('Tomorrow') : wd) + ', ' + date;
  }
  V.calmonth = {
    sheet: true,
    key: function (t, k) {
      if (k === 'left' || k === 'right') { var d = new Date(t.f.y, t.f.m + (k === 'left' ? -1 : 1), 1); t.f.y = d.getFullYear(); t.f.m = d.getMonth(); t.f.at = 0; }
      else if (k === 'down') { if (!t.f.end) t.f.at = (t.f.at || 0) + 1; }
      else if (k === 'up') t.f.at = Math.max(0, (t.f.at || 0) - 1);
      else if (k === 'back' || k === 'ok') pop();
    },
    point: function (t, z) { if (z === 'act') pop(); }
  };

  /* ---------- Weather forecast ----------
     OK on the weather (or a remote button set to it) opens the coming hours and days, from the same
     Open-Meteo answer as the caption. */
  var WX_NAMES = [[[0], 'Clear'], [[1], 'Mostly clear'], [[2], 'Partly cloudy'], [[3], 'Cloudy'], [[45, 48], 'Fog'], [[51, 53, 55, 56, 57], 'Drizzle'], [[61, 63, 65, 66, 67], 'Rain'],
    [[71, 73, 75, 77, 85, 86], 'Snow'], [[80, 81, 82], 'Showers'], [[95, 96, 99], 'Thunderstorm']];
  function wxName(code) { var hit = WX_NAMES.filter(function (x) { return x[0].indexOf(code) >= 0; })[0]; return hit ? T(hit[1]) : ''; }
  var WEEKDAYS = { en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], hu: ['Vasárnap', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat'] };
  function wxDayName(d, i) { var p = d.split('-'), w = new Date(+p[0], +p[1] - 1, +p[2]).getDay(); return i === 0 ? T('Today') : i === 1 ? T('Tomorrow') : (WEEKDAYS[S.c.lang] || WEEKDAYS.en)[w]; }
  function wxIcon(code, day, cls) { return code === null ? '' : '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + WX[weatherIcon(code, day)] + '</svg>'; }
  function openWeather() { push({ id: 'weather', f: {} }); weather.at = Math.min(weather.at, Date.now() - WEATHER_TTL + 15 * 60000); refreshWeather(function () { render(); }); }
  V.weather = {
    sheet: true,
    key: function (t, k) { if (k === 'back' || k === 'ok') pop(); },
    point: function (t, z) { if (z === 'act') pop(); }
  };

  /* ---------- Phone sign-in screen, shared by Alexa and Spotify ---------- */
  /* The QR screens (0.80.51): one card, the code on the left; on the right what it is for, three steps of
     which the current one is lit, how it stands (with a bar while something is sent), and a short privacy
     line beside the button. qrFrame builds it; qrState lights the steps and draws the bar. */
  var STEP_SCAN = ['Scan the code', 'with your phone’s camera'];
  function pairCard(svc) {
    return {
      alexa: { kick: 'Connect', name: 'Alexa', icon: 'alexa', sub: 'Lights, switches and readings from your Alexa devices.', steps: [STEP_SCAN, ['Sign in to Amazon', 'on the page that opens'], ['Paste the empty page’s address', 'and send it to the TV']] },
      spotify: { kick: 'Connect', name: 'Spotify', icon: 'note', sub: 'What you play on Spotify, on Home.', steps: [STEP_SCAN, ['Sign in to Spotify', 'and allow access'], ['Back on the page', 'it sends the sign-in by itself']] },
      kifli: { kick: 'Connect', name: 'Kifli', icon: 'van', sub: 'Your next delivery on Home.', steps: [STEP_SCAN, ['Sign in to Kifli', 'and allow access'], ['Paste the address Kifli opens', 'the page that does not load']] },
      calendar: { kick: 'Connect', name: 'Calendar', icon: 'calendar', sub: 'Your next events under the clock on Home.', steps: [STEP_SCAN, ['Copy the secret iCal address', 'from Google Calendar or Outlook'], ['Paste and send', 'the TV connects by itself']] },
      bkk: { kick: 'Connect', name: 'BKK departures', icon: 'bus', sub: 'The next departures from your stops on Home.', steps: [STEP_SCAN, ['Enter your FUTÁR API key', 'free at opendata.bkk.hu'], ['Choose up to three routes', 'and send them to the TV']] },
      livetv: { kick: 'Connect', name: 'Live TV', icon: 'tv', sub: 'Your M3U playlist, or single channels.', steps: [STEP_SCAN, ['Paste the playlist address', 'or single channels, one per line'], ['Send them to the TV', 'it checks which ones are on air']] },
      ratings: { kick: 'Live TV', name: 'Film ratings', icon: 'star', sub: 'IMDb and Metacritic scores in the guide.', steps: [STEP_SCAN, ['Get a free OMDb key', 'at omdbapi.com, by email'], ['Paste the key and send it', 'the TV checks it with OMDb']] }
    }[svc];
  }
  function qrFrame(o) {
    return '<div class="qrc" data-slot="card"><div class="qrc-left"><div class="qrc-code"><canvas class="phone-qr" width="440" height="440" data-slot="qr"></canvas></div><p class="phone-url qrc-url" data-slot="url"></p></div>'
      + '<div class="qrc-right"><p class="qrc-kick"><span class="qrc-ico">' + icon(o.icon) + '</span>' + esc(T(o.kick)) + '</p>'
      + '<h2 class="qrc-title">' + esc(T(o.title)) + '</h2>' + (o.sub ? '<p class="qrc-sub">' + esc(T(o.sub)) + '</p>' : '')
      + '<ol class="qrc-steps" data-slot="steps">' + o.steps.map(function (s, i) { return '<li class="qrc-step"><span class="qrc-n">' + (i + 1) + '</span><b>' + esc(T(s[0])) + '</b><i>' + esc(T(s[1])) + '</i></li>'; }).join('') + '</ol>'
      + (o.hint ? '<p class="qrc-hint">' + esc(T(o.hint)) + '</p>' : '')
      + '<div class="qrc-live"><p class="phone-status qrc-status" data-slot="status" aria-live="polite"></p><div class="qrc-bar" data-slot="bar"></div></div>'
      + '<div class="qrc-foot"><p class="phone-note qrc-note">' + icon('lock') + '<span>' + esc(T(o.note)) + '</span></p><div class="phone-acts qrc-acts" data-slot="acts"></div></div></div></div>';
  }
  /* now: the step being done (0-2), 3 when all are; bar: 0-1, or null for none; done: the card's job is over. */
  function qrState(el, now, bar, done) {
    var steps = el.steps ? el.steps.children : [], i;
    for (i = 0; i < steps.length; i++) steps[i].className = 'qrc-step' + (i < now ? ' is-done' : i === now ? ' is-now' : '');
    if (el.bar) setHTML(el.bar, bar === null || bar === undefined ? '' : '<i style="width:' + Math.round(clamp(bar, 0, 1) * 100) + '%"></i>');
    if (el.card) el.card.className = 'qrc' + (done ? ' is-done' : '') + (bar === null || bar === undefined ? '' : ' has-bar');
  }
  function pairInfo(svc) {
    if (svc === 'livetv') return { st: lt, page: LIVETV_PAGE, title: 'Live TV playlist',
      steps: ['Scan the code with your phone.', 'Paste your M3U playlist address, or the addresses of single channels, one per line.', 'Send them to the TV. It checks which ones are on air, and you choose what to keep.'],
      note: 'Your phone encrypts the addresses with a key from this QR code before they pass through ntfy.sh, so only this TV can read them. Use only sources you are entitled to.',
      done: 'Done. Live TV is among the apps on Home.', failed: 'The playlist could not be read ({0}). OK shows a new code.' };
    if (svc === 'calendar') return { st: cal, page: CAL_PAGE, title: 'Connect a calendar',
      steps: ['Scan the code with your phone.', 'Copy your calendar’s secret iCal address; the page shows where to find it in Google Calendar and Outlook.', 'Paste it on the page and send it.'],
      note: 'Your phone encrypts the address with a key from this QR code before it passes through ntfy.sh, so only this TV can read it. HomeDeck only reads the calendar.',
      done: 'Connected. Your next events show under the date.' };
    if (svc === 'bkk') return { st: tr, page: BKK_PAGE, title: 'BKK departures',
      steps: ['Scan the code with your phone.', 'Enter your FUTÁR API key (free at opendata.bkk.hu), find your stops and choose up to three routes.', 'Send them to the TV.'],
      note: 'The API key and the routes are encrypted on your phone with a key from this QR code before they pass through ntfy.sh. HomeDeck only reads departures.', done: 'Done. The next departures show on Home under the calendar.' };
    if (svc === 'ratings') return { st: rt, page: RATINGS_PAGE, title: 'Film ratings in the guide',
      steps: ['Scan the code with your phone.', 'Get a free OMDb API key at omdbapi.com; it comes by email.', 'Paste the key on the page and send it to the TV.'],
      note: 'The key is encrypted on your phone with a key from this QR code before it passes through ntfy.sh. HomeDeck sends OMDb only the titles in the guide.',
      done: 'Done. The guide shows IMDb and Metacritic scores of films and series OMDb finds.', failed: 'OMDb did not accept this key. Check it in the email, then OK shows a new code.' };
    if (svc === 'kifli') return { st: kif, page: KIFLI_PAGE, title: 'Connect Kifli',
      steps: ['Scan the code with your phone.', 'Sign in to Kifli from the page that opens and allow access.', 'Kifli then opens a page that does not load. Copy its address, paste it on the HomeDeck page and send it.'],
      note: 'Your password goes only to Kifli. HomeDeck only reads your upcoming delivery; it cannot order, change or cancel anything.', done: 'Connected. Your next delivery shows on Home beside the song.' };
    return svc === 'spotify' ? { st: spot, page: SPOTIFY_PAGE, title: 'Connect Spotify',
      steps: ['Scan the code with your phone.', 'Sign in to Spotify on the page that opens and allow access.', 'Spotify returns to the page, which sends the sign-in to the TV by itself.'],
      note: 'Your password goes only to Spotify. You can remove HomeDeck’s access in your Spotify account settings.', done: 'Connected. What you play on Spotify now shows on Home.' }
      : { st: alexa, page: ALEXA_PAGE, title: 'Connect Alexa',
      steps: ['Scan the code with your phone.', 'Sign in to Amazon on the page that opens.', 'Paste the address of the empty page Amazon shows, then send it.'],
      note: 'Your password goes only to Amazon. HomeDeck appears among the devices in your Amazon account (as Frame Home if you signed in before the rename) and can be removed there. Unofficial: it uses the same connection as the Alexa app.',
      done: 'Connected. Choose readings and switches in Alexa settings.' };
  }
  function openPair(svc) {
    var p = pairInfo(svc), st = p.st;
    if (svc === 'calendar' ? !FC : svc === 'spotify' ? !FS : svc === 'kifli' ? !FK : svc === 'bkk' ? !FT : svc === 'livetv' ? !FI : svc === 'ratings' ? !FR : !FA) return;
    if (st.pair) st.pair();
    st.phase = 'waiting'; st.url = ''; st.detail = '';
    if (!(top().id === 'pair' && top().mode === svc)) push({ id: 'pair', mode: svc, f: {} });
    function onUrl(url) { st.url = withPageKey(url); render(); }
    function onCode() { st.phase = 'registering'; render(); }
    function done(err, id) {
      st.pair = null; st.phase = err ? 'failed' : 'done'; st.detail = err || ''; st.err = ''; st.added = err ? null : id || null;
      if (svc === 'livetv') { if (!err) livetvAdded(); } else if (svc === 'ratings') { /* the guide asks when it shows a programme */ } else if (svc === 'alexa') alexa.list = null; else if (svc === 'calendar') { if (!err) calendarPoll(15 * 60 * 1000); } else if (svc === 'kifli') { if (!err) kifliPoll(true); } else if (svc === 'bkk') { if (!err) { tr.stops = FT.last().stops; tr.at = FT.last().at; tr.err = ''; transitPoll(60000); } } else if (!err) spotifyPoll(true);
      render();
    }
    st.prog = null;
    st.pair = svc === 'livetv' ? FI.pair(LIVETV_PAGE, RELAY, onUrl, onCode, function (err) { done(err ? livetvErrShort(err) : null); },
      { progress: function (n, all) { st.prog = all > 1 || n < all ? [n, all] : null; render(); }, review: function (r) { st.prog = null; push({ id: 'ltreview', r: r, top: 0, f: { zone: 'list', i: 0, a: 0 } }); render(); } }) : svc === 'calendar' ? FC.pair(CAL_PAGE, RELAY, onUrl, onCode, done) : svc === 'spotify' ? FS.pair(RELAY, onUrl, onCode, done) : svc === 'kifli' ? FK.pair(RELAY, onUrl, onCode, done) : svc === 'bkk' ? FT.pair(BKK_PAGE, RELAY, onUrl, onCode, done) : svc === 'ratings' ? FR.pair(RATINGS_PAGE, RELAY, onUrl, onCode, done) : FA.pair(ALEXA_PAGE, RELAY, onUrl, onCode, done);
  }
  function closePair(svc) { var st = pairInfo(svc).st; if (st.pair) { st.pair(); st.pair = null; } pop(); }
  V.pair = {
    sheet: true,
    key: function (t, k) {
      if (k === 'ok' && pairInfo(t.mode).st.phase === 'failed') { openPair(t.mode); return; }
      var st = pairInfo(t.mode).st, added = t.mode === 'calendar' && st.phase === 'done' ? st.added : null;
      if (k === 'back' || k === 'ok') { closePair(t.mode); st.added = null; if (added && FC.list().length > 1 && !(calById(added) || {}).name) openCalName(added); }
    },
    point: function (t, z) { if (z === 'act') this.key(t, 'ok'); }
  };

  /* ---------- Backup and restore ----------
     Export: enter a pass-phrase, the TV encrypts everything and sends the file to the phone to save.
     Restore: the phone sends a saved file back, the TV asks for the pass-phrase and writes it back. */
  var bk = { mode: '', phase: '', topic: '', text: '', url: '', detail: '', send: null, recv: null };
  function stopBackup() { if (bk.send) { bk.send.stop(); bk.send = null; } if (bk.recv) { bk.recv.stop(); bk.recv = null; } }
  function startBackup(mode) {
    if (!FB || !BACKUP_PAGE) return;
    stopBackup();
    if (mode === 'export') { openBkPass('export'); return; }
    bk.mode = 'import'; bk.phase = 'waiting'; bk.text = ''; bk.detail = ''; bk.topic = FB.topic();
    bk.url = withPageKey(BACKUP_PAGE + '#t=' + bk.topic + '&r=1');
    push({ id: 'backup', mode: 'import', f: { b: 0 } });
    bk.recv = FB.receive(RELAY, bk.topic, function (text) {
      bk.recv = null; bk.text = text; bk.phase = 'got';
      openBkPass('import'); render();
    });
  }
  function openBkPass(mode) { push({ id: 'wifitype', field: 'bkpass', bkmode: mode, draft: '', max: 64, f: { zone: 'char', ci: 0, ai: 0 } }); }
  function commitBkPass(t) {
    var pass = String(t.draft || '');
    if (pass.length < 1) return false;
    if (t.bkmode === 'export') {
      var text = FB.make(pass, APP_VERSION);
      pop();
      if (!text) { bk.mode = 'export'; bk.phase = 'empty'; bk.url = ''; push({ id: 'backup', mode: 'export', f: { b: 0 } }); return true; }
      bk.mode = 'export'; bk.phase = 'sending'; bk.detail = ''; bk.topic = FB.topic(); bk.text = text;
      bk.url = withPageKey(BACKUP_PAGE + '#t=' + bk.topic);
      bk.sendState = null;
      bk.send = FB.send(RELAY, bk.topic, text, function (st) { bk.sendState = st; if (top().id === 'backup') render(); });
      push({ id: 'backup', mode: 'export', f: { b: 0 } });
      return true;
    }
    var res = FB.read(pass, bk.text);
    if (!res.ok) { bk.phase = 'badpass'; bk.detail = res.code; pop(); render(); return true; }
    pop();
    FB.apply(res.keys); bk.phase = 'done'; bk.detail = ''; render();
    setTimeout(reloadApp, 900);
    return true;
  }
  function reloadApp() { if (QA.noReload) { bk.phase = 'reloaded'; render(); return; } try { location.reload(); } catch (e) { /* ignore */ } }
  function closeBackup() { stopBackup(); bk.phase = ''; pop(); }
  V.backup = {
    sheet: true,
    key: function (t, k) {
      /* OK on the export screen is its Close button (0.80.49 and before it opened the pass-phrase keyboard again). */
      if (k === 'ok' && t.mode === 'import' && (bk.phase === 'badpass' || bk.phase === 'got')) { openBkPass('import'); return; }
      if (k === 'back' || k === 'ok') closeBackup();
    },
    point: function (t, z) { if (z === 'act') this.key(t, 'ok'); }
  };

  /* One list screen for every Alexa choice. t.mode picks the rows and what OK does. */
  var LIST_NEEDS_DEVICES = { readings: 1, switches: 1, keytarget: 1, members: 1, details: 1, tvoff: 1 };
  function openAlexaList(mode, extra) {
    var e = { id: 'alexalist', mode: mode, top: 0, f: { i: 0 } }, k, now = top();
    for (k in extra || {}) if (extra.hasOwnProperty(k)) e[k] = extra[k];
    /* 0.80.44 opened these in the panel beside the page (e.inline); from 0.80.45 they are pages of their own,
       with the way there in the title. */
    void now;
    push(e);
    if (LIST_NEEDS_DEVICES[mode] && alexaOn()) loadAlexaList();
    if (mode === 'keytarget') refreshCatalog();
  }
  function loadAlexaList() {
    alexa.loading = true; alexa.listErr = '';
    FA.devices(function (err, list) {
      var t = top(), keep = t.id === 'alexalist' ? alexaRows(t)[t.f.i] : null, rows, i;
      alexa.loading = false;
      if (err) { alexa.listErr = err; if (err === 'revoked') alexa.err = err; }
      else { alexa.list = list; list.forEach(function (d) { if (!alexa.busy[d.id]) alexa.vals[d.id] = d; }); }
      if (t.id === 'alexalist' && keep) { rows = alexaRows(t); for (i = 0; i < rows.length; i++) if (rows[i].id === keep.id) t.f.i = i; }
      render();
    });
  }
  function devicesWith(test) { return (alexa.list || []).filter(test); }
  function switchRows(selected) {
    var rows = S.c.alexaGroups.map(function (g) { return { id: 'group:' + g.id, label: g.name, value: T(g.members.length === 1 ? 'Group · {0} light' : 'Group · {0} lights', g.members.length), group: true }; });
    return rows.concat(devicesWith(function (d) { return d.power !== null; }).map(function (d) { return { id: d.id, label: d.name, value: T(d.power ? 'On' : 'Off') }; }))
      .map(function (r) { r.ticked = selected(r.id); return r; });
  }
  function alexaRows(t) {
    var rows = [];
    if (t.mode === 'readings') {
      devicesWith(function (d) { return d.readings.length; }).forEach(function (d) {
        d.readings.forEach(function (r) {
          rows.push({ id: d.id + '|' + r.key, dev: d, reading: r, label: d.name, value: T(r.label) + ' · ' + fmtReading(r),
            ticked: S.c.alexaReadings.some(function (x) { return x.id === d.id && x.key === r.key; }) });
        });
      });
    } else if (t.mode === 'calendar') {
      var cc = calById(t.cal);
      if (cc) rows = [{ id: 'rename', label: T('Name'), value: cc.name || T('Not set'), forward: true }, { id: 'forget', label: T('Disconnect this calendar'), value: '' }, { id: 'h-colour', label: T('Colour on Home'), header: true }]
        .concat(CAL_PALETTE.map(function (c) { return { id: 'colour:' + c[0], label: T(c[2]), swatch: c[1], ticked: calColourName(cc.colour, cc.index) === c[0] }; }));
    } else if (t.mode === 'icons') rows = liveTargets().map(function (x) { return { id: x.id, label: targetName(x), value: (S.c.alexaNames[x.id] ? originalName(x) + ' · ' : '') + T(SWITCH_ICON_NAMES[switchIcon(x.id)]), forward: true, icon: switchIcon(x.id) }; });
    else if (t.mode === 'icon') {
      var tg = S.c.alexaSwitches.filter(function (x) { return x.id === t.target; })[0] || { id: t.target };
      rows = [{ id: 'rename', label: T('Name on Home'), value: targetName(tg), forward: true }]
        .concat(S.c.alexaNames[t.target] ? [{ id: 'unname', label: T('Use the Alexa name'), value: originalName(tg) }] : [])
        .concat([{ id: 'h-icon', label: T('Icon'), header: true }])
        .concat(SWITCH_ICONS.map(function (name) { return { id: name, label: T(SWITCH_ICON_NAMES[name]), ticked: switchIcon(t.target) === name, icon: name }; }));
    }
    else if (t.mode === 'switches') {
      /* The switches on Home come first, in their Home order; the rest follow under a heading. */
      var all = switchRows(function (id) { return S.c.alexaSwitches.some(function (x) { return x.id === id; }); });
      rows = S.c.alexaSwitches.map(function (sw, n) {
        var r = all.filter(function (x) { return x.id === sw.id; })[0] || { id: sw.id, label: targetName(sw) || sw.id, value: '', ticked: true, group: isGroup(sw.id) };
        r.order = n + 1; r.lifted = t.lift === sw.id; if (r.lifted) r.value = T('Up and Down move it · OK places it'); return r;
      });
      var rest = all.filter(function (x) { return !x.ticked; });
      if (rest.length) rows = rows.concat([{ id: 'h-more', label: T('More devices and groups'), header: true }]).concat(rest);
    }
    else if (t.mode === 'keys') rows = SLOTS.map(function (c) { var tg = S.c.alexaKeys[c]; return { id: c, colour: c, label: T(COLOUR_NAMES[c]), value: tg && targetName(tg) || T('Not set') }; })
      .concat([{ id: 'hints', label: T('Show the buttons on Home'), value: T({ auto: 'When Home opens and a button is pressed', pressed: 'Only when a button is pressed', always: 'Always', off: 'Off' }[S.c.keyHints]) }])
      .concat([{ id: 'test', label: T('Test the remote buttons'), value: '', forward: true }]);
    else if (t.mode === 'keytarget') {
      var cur = S.c.alexaKeys[t.colour], is = function (id) { return !!cur && cur.id === id; };
      rows = [{ id: '', label: T('Nothing'), ticked: !cur }, { id: 'h-frame', label: 'HomeDeck', header: true }, { id: 'frame:home', label: T('Home screen'), ticked: is('frame:home'), spotify: true }, { id: 'frame:weather', label: T('Weather forecast'), ticked: is('frame:weather'), spotify: true }].concat(FC ? [{ id: 'frame:calendar', label: T('Calendar month'), ticked: is('frame:calendar'), spotify: true }] : []).concat(FT ? [{ id: 'frame:transit', label: T('BKK departures'), ticked: is('frame:transit'), spotify: true }] : []).concat(FI ? [{ id: 'frame:livetv', label: T('Live TV'), ticked: is('frame:livetv'), spotify: true }] : []).concat(REC ? [{ id: 'frame:recordings', label: T('Recordings'), ticked: is('frame:recordings'), spotify: true }] : []);
      if (spotifyOn()) rows = rows.concat([{ id: 'h-spotify', label: 'Spotify', header: true }]).concat(Object.keys(SPOTIFY_ACTIONS).map(function (id) { return { id: id, label: T(SPOTIFY_ACTIONS[id]), ticked: is(id), spotify: true }; }));
      if (alexaOn()) rows = rows.concat([{ id: 'h-alexa', label: 'Alexa', header: true }]).concat(switchRows(is));
      rows = rows.concat([{ id: 'h-apps', label: T('Apps on the TV'), header: true }]).concat(appTargets().map(function (a) { return { id: 'app:' + a.appId, label: a.name, ticked: is('app:' + a.appId), app: true }; }));
    } else if (t.mode === 'groups') {
      rows = [{ id: 'new', label: T('New group'), add: true, disabled: S.c.alexaGroups.length >= MAX_GROUPS }].concat(S.c.alexaGroups.map(function (g) {
        return { id: g.id, label: g.name, value: T(g.members.length === 1 ? '{0} light' : '{0} lights', g.members.length), forward: true };
      }));
    } else if (t.mode === 'group') {
      var g = groupOf(t.gid);
      if (g) rows = [{ id: 'members', label: T('Lights in this group'), value: summary(g.members.map(function (m) { return m.name; }), 'None yet'), forward: true },
        { id: 'rename', label: T('Rename'), value: g.name, forward: true }, { id: 'delete', label: T('Delete group') }];
    } else if (t.mode === 'members') {
      var grp = groupOf(t.gid);
      if (grp) rows = devicesWith(function (d) { return d.power !== null; }).map(function (d) {
        return { id: d.id, dev: d, label: d.name, value: T(d.power ? 'On' : 'Off'), ticked: grp.members.some(function (m) { return m.id === d.id; }) };
      });
    } else if (t.mode === 'tvoff') {
      /* The sleep timer's way to turn the TV off: one Alexa device (0.80.23). Names with TV come first. */
      var cur = window.FramePower ? FramePower.alexa() : null, tvLike = function (d) { return /(^|[^a-z])(tv|tévé|teve|televízió|samsung)([^a-z]|$)/i.test(d.name); };
      rows = [{ id: '', label: T('Not with Alexa'), ticked: !cur }].concat(devicesWith(function (d) { return d.power !== null; }).sort(function (a, b) { return (tvLike(b) ? 1 : 0) - (tvLike(a) ? 1 : 0); })
        .map(function (d) { return { id: d.id, dev: d, label: d.name, value: T(d.power ? 'On' : 'Off'), ticked: !!cur && cur.id === d.id }; }));
    } else if (t.mode === 'details') rows = (alexa.list || []).map(function (d) { return { id: d.id, dev: d, label: d.name, value: T(d.props.length === 1 ? '{0} value' : '{0} values', d.props.length), forward: true }; });
    else if (t.mode === 'detail') {
      var dev = null; (alexa.list || []).forEach(function (d) { if (d.id === t.dev) dev = d; });
      if (dev) rows = dev.props.map(function (p, i) {
        return { id: 'p' + i, label: (p.label ? p.label + ' · ' : '') + p.feature, value: p.type + (p.value !== null && p.value !== undefined ? ' = ' + p.value : '') + (p.unit ? ' ' + p.unit : ''), info: true };
      });
    }
    return rows;
  }
  function alexaRowHtml(r, i, focus) {
    if (r.header) return '<div class="alexa-head">' + esc(r.label) + '</div>';
    return '<button type="button" tabindex="-1" class="alexa-row' + (r.lifted ? ' is-lifted' : '') + (focus ? ' is-focus' : '') + (r.ticked ? ' is-applied' : '') + (r.disabled ? ' is-disabled' : '') + (r.info ? ' is-info' : '') + '" data-z="pick" data-i="' + i + '" data-action="alexa.row.' + i + '"'
      + (r.ticked !== undefined ? ' role="checkbox" aria-checked="' + !!r.ticked + '"' : '') + '>'
      + '<span class="alexa-tick" aria-hidden="true">' + (r.lifted ? icon('updown') : r.colour ? keyBadge(r.colour) : r.add ? icon('plus') : r.ticked ? icon('check') : '') + '</span>'
      + (r.order ? '<span class="alexa-order" aria-hidden="true">' + r.order + '</span>' : '')
      + (r.icon ? '<span class="alexa-icon" aria-hidden="true">' + icon(r.icon === 'light' ? 'lamp' : r.icon) + '</span>' : '')
      + (r.swatch ? '<span class="alexa-icon" aria-hidden="true"><span class="cal-swatch" style="background:' + r.swatch + '"></span></span>' : '')
      + '<span class="alexa-name">' + esc(r.label) + '</span><span class="alexa-value">' + esc(r.value || '') + '</span>' + (r.forward ? icon('right', 'alexa-forward') : '') + '</button>';
  }
  /* Metro (0.80.44): a list a Settings row opens shows in the panel beside the rows: as a preview while
     the row is focused, and in place after OK (an inline list: the page stays on the left, Back or Left
     returns to the row). PANEL_ROWS rows show at a time. */
  var PANEL_ROWS = 7;
  function listOfAction(action) {
    var m = /^alexa\.list\.(\w+)$/.exec(action || '');
    if (m) return { mode: m[1] };
    if (/^calendar\.item\./.test(action || '')) return { mode: 'calendar', cal: action.slice(14) };
    if (action === 'livetv.poweralexa') return { mode: 'tvoff' };
    return null;
  }
  function alexaPanelHtml(t, live) {
    var rows = alexaRows(t), words = alexaListText(t), html = '', i, sub, from = 0;
    sub = LIST_NEEDS_DEVICES[t.mode] && alexaOn() && alexa.loading && !alexa.list ? T('Loading your Alexa devices…') : alexa.listErr && LIST_NEEDS_DEVICES[t.mode] ? alexaErrText(alexa.listErr) : words[1];
    if (live) {
      from = clamp(t.top || 0, 0, Math.max(0, rows.length - PANEL_ROWS));
      if (t.f.i < from) from = t.f.i;
      if (t.f.i > from + PANEL_ROWS - 1) from = t.f.i - PANEL_ROWS + 1;
      t.top = from;
    }
    for (i = from; i < Math.min(rows.length, from + PANEL_ROWS); i++) html += alexaRowHtml(rows[i], i, live && i === t.f.i);
    return '<div class="sd-list' + (live ? ' is-live' : '') + '"><h3 class="sd-title">' + esc(words[0]) + '</h3>' + (sub ? '<p class="sd-body">' + esc(sub) + '</p>' : '')
      + (from > 0 ? '<span class="sd-more is-up">' + icon('up') + '</span>' : '') + '<div class="sd-rows">' + html + '</div>'
      + (from + PANEL_ROWS < rows.length ? '<span class="sd-more">' + icon('down') + '</span>' : '') + '</div>';
  }
  /* The Settings page an inline list belongs to (the appearance under it), or null. */
  function inlineHost(t) {
    var i;
    if (!t || !t.inline) return null;
    for (i = S.stack.length - 1; i >= 0; i--) if (S.stack[i].id === 'appearance') return S.stack[i];
    return null;
  }
  function alexaListText(t) {
    var g = t.gid ? groupOf(t.gid) : null;
    return {
      readings: [T('Readings'), T('Choose up to {0} values to show beside the clock.', MAX_READINGS)],
      switches: [T('Switches'), T('Choose up to {0} devices or groups for the Home controls.', maxSwitches()) + (S.c.topStyle === 'bar' ? '' : ' ' + T('Up to {0} with the top Dock bar.', MAX_SWITCHES)) + ' ' + T('Right on a chosen one moves it with Up and Down.')],
      calendar: [(calById(t.cal) || {}).name || T('Calendar {0}', ((calById(t.cal) || {}).index || 0) + 1), T('Its name and colour show beside its events on Home, so you can tell whose they are.')],
      icons: [T('Switch names and icons'), T('Give a switch a short name for Home (for example AC) and choose its icon.')],
      icon: [t.tname || T('Switch names and icons'), T('Name and icon of this switch on Home.')],
      keys: [T('Remote buttons'), T('The colour buttons, CH +, CH − and Guide can each switch a light or group, control Spotify or open an app. CH and Guide keep their usual job until you assign them.')],
      keytarget: [T(COLOUR_NAMES[t.colour] || 'Remote buttons'), T('Choose what this button does.')],
      groups: [T('Groups'), T('A group switches all its lights at once. It shows as on only when every light is on.')],
      group: [g ? g.name : T('Groups'), T('Group settings')],
      members: [g ? g.name : T('Groups'), T('Choose the lights in this group.')],
      tvoff: [T('Turn the TV off with Alexa'), T('Choose the TV as Alexa knows it. The sleep timer turns off this device alone, not a routine or group.')],
      details: [T('Device details'), T('What Alexa reports for each device. Useful when a value is missing.') + ' ' + alexaPollStatus()],
      detail: [t.devName || T('Device details'), T('Feature, type and value as Alexa reports them.')]
    }[t.mode] || ['', ''];
  }
  /* For Device details: how often Home reads Alexa and when it last got an answer, to tell a stalled
     read from Alexa reporting an old state. */
  function alexaDeviceName(id) {
    var d = (alexa.list || []).filter(function (x) { return x.id === id; })[0], r = S.c.alexaReadings.filter(function (x) { return x.id === id; })[0], w = S.c.alexaSwitches.filter(function (x) { return x.id === id; })[0];
    return d ? d.name : r ? r.name : w ? w.name : id.replace(/^.*\./, '…');
  }
  function alexaPollStatus() {
    var every = liveTargets().length || legendRows().length ? ALEXA_SWITCH_POLL : ALEXA_POLL, ago = function (t) { return Math.max(0, Math.round((Date.now() - t) / 1000)); };
    var text = T('Home reads Alexa every {0} s.', Math.round(every / 1000));
    text += ' ' + (alexa.lastOk ? T('Last answer {0} s ago.', ago(alexa.lastOk)) : T('No answer yet.'));
    if (alexa.lastErr && alexa.answered && alexa.answered > (alexa.lastOk || 0)) text += ' ' + T('Last read failed: {0}', alexaErrText(alexa.lastErr));
    if (alexa.missing && alexa.missing.length) text += ' ' + T('No answer for: {0}', alexa.missing.map(alexaDeviceName).join(', '));
    if (drawErr.text) text += ' ' + T('Drawing error {0} s ago: {1}', ago(drawErr.at), drawErr.text);
    return text;
  }
  function saveAlexa(patch, label) { if (!savePrefs(patch, label)) { showToast(T('Couldn’t save this change.')); return false; } alexaPoll(true); return true; }
  function toggleIn(list, item, same, max) {
    var out = list.filter(function (x) { return !same(x); });
    if (out.length === list.length) { if (list.length >= max) return null; out = list.concat([item]); }
    return out;
  }
  /* Apps for remote buttons: the Home row first, then everything installed, by name. */
  function appTargets() {
    var seen = {}, out = [];
    S.c.home.concat(ALPHA).forEach(function (id) { var a = app(id); if (a && a.appId && !a.internal && !seen[a.appId]) { seen[a.appId] = true; out.push(a); } });
    return out;
  }
  function alexaListOk(t, row) {
    var next, g;
    if (!row || row.info || row.disabled || row.header) return;
    if (t.mode === 'tvoff') { if (window.FramePower) FramePower.setAlexa(row.dev ? { id: row.dev.id, name: row.dev.name.slice(0, 80) } : null); pop(); return; }
    if (t.mode === 'readings') {
      next = toggleIn(S.c.alexaReadings, { id: row.dev.id, key: row.reading.key, name: row.dev.name.slice(0, 80), label: row.reading.label.slice(0, 40) }, function (x) { return x.id === row.dev.id && x.key === row.reading.key; }, MAX_READINGS);
      if (!next) { showToast(T('Up to {0}. Remove one first.', MAX_READINGS)); return; }
      storeVals((function () { var o = {}; o[row.dev.id] = row.dev; return o; }()));
      saveAlexa({ alexaReadings: next }, 'Alexa readings');
    } else if (t.mode === 'switches') {
      next = toggleIn(S.c.alexaSwitches, { id: row.id, name: row.group ? '' : row.label.slice(0, 80) }, function (x) { return x.id === row.id; }, maxSwitches());
      if (!next) { showToast(T('Up to {0}. Remove one first.', maxSwitches())); return; }
      saveAlexa({ alexaSwitches: next }, 'Alexa switches');
    } else if (t.mode === 'keys') { if (row.id === 'test') openRemoteTest(); else if (row.id === 'hints') savePrefs({ keyHints: { auto: 'pressed', pressed: 'always', always: 'off', off: 'auto' }[S.c.keyHints] }, 'Remote button hints'); else openAlexaList('keytarget', { colour: row.colour }); }
    else if (t.mode === 'keytarget') {
      next = {}; SLOTS.forEach(function (c) { next[c] = S.c.alexaKeys[c]; });
      next[t.colour] = row.id ? { id: row.id, name: row.group || row.spotify ? '' : row.label.slice(0, 80) } : null;
      if (row.header) return;
      if (saveAlexa({ alexaKeys: next }, 'Remote button')) { syncSlotKeys(); pop(); }
    } else if (t.mode === 'groups') {
      if (row.add) openNameEntry('');
      else openAlexaList('group', { gid: row.id });
    } else if (t.mode === 'group') {
      g = groupOf(t.gid);
      if (!g) return;
      if (row.id === 'members') openAlexaList('members', { gid: g.id });
      else if (row.id === 'rename') openNameEntry(g.id);
      else { S.deleteGroup = g.id; openMessage('groupDelete'); }
    } else if (t.mode === 'members') {
      g = groupOf(t.gid);
      if (!g) return;
      next = toggleIn(g.members, { id: row.dev.id, name: row.dev.name.slice(0, 80) }, function (m) { return m.id === row.dev.id; }, MAX_MEMBERS);
      if (!next) { showToast(T('Up to {0}. Remove one first.', MAX_MEMBERS)); return; }
      saveAlexa({ alexaGroups: S.c.alexaGroups.map(function (x) { return x.id === g.id ? { id: x.id, name: x.name, members: next } : x; }) }, 'Alexa group lights');
    } else if (t.mode === 'details') openAlexaList('detail', { dev: row.id, devName: row.label });
    else if (t.mode === 'icons') openAlexaList('icon', { target: row.id, tname: row.label });
    else if (t.mode === 'calendar' && row.id === 'rename') openCalName(t.cal);
    else if (t.mode === 'calendar' && row.id === 'forget') { S.forgetCal = t.cal; openMessage('calendarOut'); }
    else if (t.mode === 'calendar' && /^colour:/.test(row.id)) { if (!FC.recolour(t.cal, row.id.slice(7))) showToast(T('Couldn’t save this change.')); }
    else if (t.mode === 'icon' && row.id === 'rename') openSwitchName(t.target);
    else if (t.mode === 'icon' && row.id === 'unname') { next = {}; Object.keys(S.c.alexaNames).forEach(function (k) { if (k !== t.target) next[k] = S.c.alexaNames[k]; }); saveAlexa({ alexaNames: next }, 'Switch name'); }
    else if (t.mode === 'icon') {
      next = {}; Object.keys(S.c.alexaIcons || {}).forEach(function (k) { next[k] = S.c.alexaIcons[k]; });
      if (row.id === 'light') delete next[t.target]; else next[t.target] = row.id;
      if (saveAlexa({ alexaIcons: next }, 'Switch icon')) pop();
    }
  }
  var ALEXA_VISIBLE = 7;
  V.alexalist = {
    sheet: true,
    norm: function (t) { var rows = alexaRows(t); t.f.i = clamp(t.f.i, 0, Math.max(0, rows.length - 1)); while (rows[t.f.i] && rows[t.f.i].header && t.f.i < rows.length - 1) t.f.i++; },
    key: function (t, k) {
      var rows = alexaRows(t), row = rows[t.f.i], id, i;
      if (t.mode === 'switches' && t.lift) {
        /* Moving a switch: Up/Down change its place on Home; OK, Back, Left or Right put it down. */
        i = S.c.alexaSwitches.map(function (x) { return x.id; }).indexOf(t.lift);
        if ((k === 'up' && i > 0) || (k === 'down' && i >= 0 && i < S.c.alexaSwitches.length - 1)) {
          var list = S.c.alexaSwitches.slice(), j = k === 'up' ? i - 1 : i + 1, tmp = list[i];
          list[i] = list[j]; list[j] = tmp;
          if (saveAlexa({ alexaSwitches: list }, 'Alexa switch order')) t.f.i = j;
        } else if (k === 'ok' || k === 'back' || k === 'left' || k === 'right') t.lift = null;
        return;
      }
      if (t.mode === 'switches' && k === 'right' && row && row.ticked) { t.lift = row.id; return; }
      if (t.mode === 'switches' && k === 'ok' && row && !row.header) {
        id = row.id; alexaListOk(t, row); rows = alexaRows(t);
        for (i = 0; i < rows.length; i++) if (rows[i].id === id) t.f.i = i;
        return;
      }
      if ((k === 'left' || k === 'right') && t.mode === 'keys' && metroOn() && !LIVE_ONLY && pivotTo(t, k === 'left' ? -1 : 1)) return;
      if (k === 'back' || (k === 'left' && t.inline)) pop();
      else if (k === 'up' && t.f.i > 0) { t.f.i--; while (t.f.i > 0 && rows[t.f.i].header) t.f.i--; }
      else if (k === 'down' && t.f.i < rows.length - 1) { t.f.i++; while (t.f.i < rows.length - 1 && rows[t.f.i].header) t.f.i++; }
      else if (k === 'ok') alexaListOk(t, rows[t.f.i]);
    },
    point: function (t, z, i) { if (z === 'pick') { t.f.i = i; this.key(t, 'ok'); } }
  };
  function deleteGroup(id) {
    var keys = {}, gid = 'group:' + id;
    SLOTS.forEach(function (c) { keys[c] = S.c.alexaKeys[c] && S.c.alexaKeys[c].id === gid ? null : S.c.alexaKeys[c]; });
    if (!saveAlexa({ alexaGroups: S.c.alexaGroups.filter(function (g) { return g.id !== id; }), alexaSwitches: S.c.alexaSwitches.filter(function (x) { return x.id !== gid; }), alexaKeys: keys }, 'Alexa group deleted')) return;
    if (top().id === 'alexalist' && top().mode === 'group') pop();
  }
  /* Group names are typed with the same on-screen keyboard as the Wi‑Fi name, and kept short enough
     to fit a Home switch tile (longer device names from Alexa are cut with an ellipsis there). */
  var GROUP_NAME_MAX = 12;
  function openNameEntry(gid) {
    var g = gid ? groupOf(gid) : null;
    push({ id: 'wifitype', field: 'group', gid: gid, draft: g ? g.name : '', chars: NAME_CHARS, max: GROUP_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  function openSwitchName(id) {
    var sw = S.c.alexaSwitches.filter(function (x) { return x.id === id; })[0] || { id: id };
    push({ id: 'wifitype', field: 'swname', target: id, draft: targetName(sw).slice(0, GROUP_NAME_MAX), chars: NAME_CHARS, max: GROUP_NAME_MAX, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  function saveSwitchName(t) {
    var name = String(t.draft || '').replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MAX), next = {};
    Object.keys(S.c.alexaNames).forEach(function (k) { if (k !== t.target) next[k] = S.c.alexaNames[k]; });
    if (name && name !== originalName(S.c.alexaSwitches.filter(function (x) { return x.id === t.target; })[0] || { id: t.target })) next[t.target] = name;
    return saveAlexa({ alexaNames: next }, 'Switch name');
  }
  function saveGroupName(t) {
    var name = String(t.draft || '').replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MAX), id, groups;
    if (!name) { showToast(T('Type a name first.')); return false; }
    if (t.gid) return saveAlexa({ alexaGroups: S.c.alexaGroups.map(function (g) { return g.id === t.gid ? { id: g.id, name: name, members: g.members } : g; }) }, 'Alexa group renamed');
    id = 'g' + Date.now().toString(36);
    groups = S.c.alexaGroups.concat([{ id: id, name: name, members: [] }]);
    if (!saveAlexa({ alexaGroups: groups }, 'Alexa group added')) return false;
    pop(); openAlexaList('group', { gid: id }); openAlexaList('members', { gid: id });
    return 'opened';
  }
  function alexaSignOut() { openMessage('alexaOut'); }
  function alexaForget() {
    FA.forget(); clearTimeout(alexa.timer); alexa.timer = null;
    alexa.vals = {}; alexa.err = ''; alexa.list = null; alexa.failed = {};
    var keys = {}; SLOTS.forEach(function (c) { keys[c] = S.c.alexaKeys[c] && /^(spotify|app):/.test(S.c.alexaKeys[c].id) ? S.c.alexaKeys[c] : null; });
    savePrefs({ alexaReadings: [], alexaSwitches: [], alexaKeys: keys }, 'Alexa sign-out');
  }
  /* ---------- Remote test: shows every signal the TV gives the app ---------- */
  /* Diagnostic for the colour picker: while open, every key the TV supports is registered and every
     key, focus, visibility and size event is listed. Back twice within two seconds leaves. */
  var rt = { log: [], names: {}, registered: [], started: 0, lastBack: 0, supported: 0 };
  var KEEP_KEYS = ['Back', 'XF86Back', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaFastForward', 'MediaRewind', 'MediaTrackNext', 'MediaTrackPrevious'];
  function rtLog(text) {
    if (top().id !== 'remotetest') return;
    rt.log.unshift('+' + ((Date.now() - rt.started) / 1000).toFixed(1) + ' s  ' + text);
    rt.log = rt.log.slice(0, 14);
    render();
  }
  function openRemoteTest() {
    var keys = [];
    rt.log = []; rt.started = Date.now(); rt.registered = []; rt.names = {}; rt.supported = 0;
    try { keys = tizen.tvinputdevice.getSupportedKeys() || []; } catch (e) { keys = []; }
    rt.supported = keys.length;
    keys.forEach(function (k) {
      rt.names[k.code] = k.name;
      if (KEEP_KEYS.indexOf(k.name) >= 0) return;
      try { tizen.tvinputdevice.registerKey(k.name); rt.registered.push(k.name); } catch (e) { /* not registrable */ }
    });
    push({ id: 'remotetest', f: {} });
  }
  function closeRemoteTest() {
    rt.registered.forEach(function (name) { try { tizen.tvinputdevice.unregisterKey(name); } catch (e) { /* already gone */ } });
    rt.registered = []; slotRegistered = {}; volKeysOn = false;
    syncSlotKeys();
    pop();
  }
  /* Live TV: what the phone sent, checked. Each row says whether it is on air now, and whether that
     channel is already there (same address, or the same name in the playlist or among one's own).
     OK ticks or unticks a row; the ones on air and new are ticked to begin with. Save keeps the ticked
     ones; Don't save (or Back) keeps nothing. */
  var LTR_VISIBLE = 7;
  V.ltreview = {
    sheet: true,
    key: function (t, k) {
      var items = t.r.items, f = t.f;
      if (k === 'back') { ltReviewEnd(t, false); return; }
      if (f.zone === 'acts') {
        if (k === 'left' || k === 'right') f.a = k === 'left' ? 0 : 1;
        else if (k === 'up' && items.length) { f.zone = 'list'; f.i = items.length - 1; }
        else if (k === 'ok') ltReviewEnd(t, f.a === 0);
        return;
      }
      if (k === 'up') f.i = Math.max(0, f.i - 1);
      else if (k === 'down') { if (f.i < items.length - 1) f.i++; else { f.zone = 'acts'; f.a = 0; } }
      else if (k === 'ok' && items[f.i]) items[f.i].keep = !items[f.i].keep;
    },
    point: function (t, z, i) {
      if (z === 'pick') { t.f.zone = 'list'; t.f.i = i; this.key(t, 'ok'); }
      else if (z === 'act') { t.f.zone = 'acts'; t.f.a = i; this.key(t, 'ok'); }
    }
  };
  function ltReviewEnd(t, keep) {
    var chosen = keep ? t.r.items.filter(function (x) { return x.keep; }) : [];
    pop();
    t.r.save(chosen);
    if (!chosen.length) closePair('livetv');
  }
  function ltReviewWhy(why) {
    return why === 'offline' ? T('no answer') : why === 'page' ? T('a web page') : why === 'empty' ? T('empty') : why === 'format' ? T('not a stream') : why || '?';
  }
  function ltReviewValue(it) {
    var where;
    if (it.kind === 'list') {
      var ls = FI.lists(), known = ls.some(function (x) { return x.url === it.url; });
      return T('Playlist, {0} channels', it.count) + (!ls.length ? '' : known ? ' · ' + T('already added: read again') : ls.length >= FI.maxLists ? ' · ' + T('no room: {0} playlists at most', FI.maxLists) : ' · ' + T('added beside the others'));
    }
    where = it.same ? (it.sameBy === 'url' ? T('already in the list as {0}', it.same.name) : it.same.own ? T('already among your channels: {0}', it.same.name) : T('already in the playlist: {0}', it.same.name)) : '';
    return (it.ok ? T('On air') : T('Not on air now ({0})', ltReviewWhy(it.why))) + (where ? ' · ' + where : '');
  }
  V.remotetest = { sheet: true, key: function () { /* handled in the keydown listener */ } };
  /* ---------- USB timeshift test (assets/usb-probe.js) ----------
     Runs on the channel last watched (else the first HLS one) and lists what the TV could do. Back
     stops it and deletes what it wrote; OK closes it once done. */
  function usbProbeChannel() {
    var c = FI && FI.channel(FI.lastIndex()), all = FI ? FI.channels() : [], i;
    if (c && c.url) return c;
    for (i = 0; i < all.length; i++) if (/\.m3u8(\?|$)/i.test(all[i].url)) return all[i];
    return all[0] || null;
  }
  function openUsbProbe() {
    if (!window.FrameUsbProbe) return;
    ltHalt();
    push({ id: 'usbprobe', f: {} });
    function go() { if (top().id === 'usbprobe') FrameUsbProbe.start(usbProbeChannel(), function () { if (top().id === 'usbprobe') render(); }); }
    /* The playlist is read when Live TV opens; the test may come first. */
    if (FI && FI.connected() && !FI.ready()) FI.load(false, function () { go(); render(); }); else go();
  }
  V.usbprobe = {
    sheet: true,
    key: function (t, k) {
      var r = FrameUsbProbe.current();
      if (k === 'back' || (k === 'ok' && r && r.done)) { FrameUsbProbe.cancel(); pop(); }
    },
    point: function (t) { this.key(t, 'ok'); }
  };
  ['keydown', 'keyup'].forEach(function (type) {
    document.addEventListener(type, function (ev) {
      if (top().id !== 'remotetest') return;
      rtLog(type + '  ' + ev.keyCode + '  ' + (rt.names[ev.keyCode] || ev.key || ''));
      ev.preventDefault(); ev.stopImmediatePropagation();
      if (type === 'keydown' && (ev.keyCode === 10009 || ev.keyCode === 27 || ev.keyCode === 8)) {
        if (Date.now() - rt.lastBack < 2000) closeRemoteTest(); else rt.lastBack = Date.now();
        render();
      }
    }, true);
  });
  window.addEventListener('blur', function () { rtLog('window blur'); }, true);
  window.addEventListener('focus', function () { rtLog('window focus'); }, true);
  window.addEventListener('resize', function () { rtLog('resize ' + window.innerWidth + ' x ' + window.innerHeight); });
  document.addEventListener('visibilitychange', function () { rtLog('visibility ' + (document.hidden ? 'hidden' : 'visible')); });
  window.addEventListener('pagehide', function () { rtLog('pagehide'); });
  window.addEventListener('pageshow', function () { rtLog('pageshow'); });
  window.addEventListener('tizenhwkey', function (ev) { rtLog('tizenhwkey ' + (ev.keyName || '')); });
  /* What a relaunch (the Home button while HomeDeck is already open) brings, if anything. */
  function requestedOperation() {
    try { var rc = tizen.application.getCurrentApplication().getRequestedAppControl(); return rc && rc.appControl ? rc.appControl.operation : ''; } catch (e) { return ''; }
  }
  window.addEventListener('appcontrol', function () { rtLog('appcontrol (window) ' + requestedOperation()); });
  document.addEventListener('appcontrol', function () { rtLog('appcontrol (document) ' + requestedOperation()); });
  /* ---------- Your picture: receive a photo from a phone ---------- */
  function relaySince() { return S.c.relaySince || String(S.c.relayAt || Math.floor(Date.now() / 1000) - 600); }
  function savePrefs(patch, label) {
    var c = next(S.c.home.slice(), S.c.recent.slice()), k;
    for (k in patch) if (patch.hasOwnProperty(k)) c[k] = patch[k];
    return write(c, label);
  }
  function openPhone() {
    if (!S.c.relayTopic && !savePrefs({ relayTopic: FCW.randomTopic(), relayAt: Math.floor(Date.now() / 1000) - 60, relaySince: '' }, 'Picture channel')) return;
    if (!custom.busy) { custom.phase = 'idle'; custom.name = ''; }
    push({ id: 'phone', f: { b: 0 } });
    startRelay();
  }
  function closePhone() { pop(); }
  /* Once a channel exists the TV keeps listening while it is in use, so a photo sent after
     the QR screen closes still arrives. Hidden apps disconnect and replay on return. */
  function startRelay() {
    if (!FCW || !S.c.relayTopic || custom.relay || document.hidden) return;
    custom.link = 'connecting'; custom.detail = '';
    custom.relay = FCW.listen(RELAY, S.c.relayTopic, relaySince, {
      state: function (state, detail) { custom.link = state; custom.detail = detail || ''; if (top().id === 'phone') render(); },
      message: function (m) {
        // Replays repeat earlier messages; each one is handled once per session.
        if (!safeId(m.id) || m.id === S.c.relaySince || custom.seen[m.id]) return;
        custom.seen[m.id] = true;
        // The send page puts a still of a video first, tagged, because the TV cannot read video frames.
        if (m.attachment && m.attachment.url && m.tags && m.tags.indexOf(STILL_TAG) >= 0) { custom.stillMsg = m; savePrefs({ relaySince: m.id }, 'Video still'); return; }
        // A larger video arrives as numbered parts; it is queued once every part is here.
        var part = partOf(m), set;
        if (part) {
          set = custom.sets[part.uid] || (custom.sets[part.uid] = { n: part.n, urls: [], got: 0 });
          if (!set.urls[part.i]) { set.urls[part.i] = m.attachment.url; set.got++; }
          if (set.got === set.n) {
            custom.sets = {};
            custom.queued = { id: m.id, time: m.time, parts: set.urls, attachment: { name: String(m.title || 'video.mp4').slice(0, 80), type: 'video/mp4' } };
            drainPictures();
          }
          return;
        }
        if (m.attachment && m.attachment.url) custom.queued = m;
        else savePrefs({ relaySince: m.id }, 'Channel message');
        drainPictures();
      }
    });
  }
  function partOf(m) {
    var tags = m.tags || [], out = { uid: '', i: -1, n: 0 }, j, tag;
    if (tags.indexOf(PART_TAG) < 0 || !m.attachment || !m.attachment.url) return null;
    for (j = 0; j < tags.length; j++) {
      tag = String(tags[j]);
      if (/^u-[a-z0-9]{6,20}$/.test(tag)) out.uid = tag.slice(2);
      else if (/^i-\d{1,2}$/.test(tag)) out.i = +tag.slice(2);
      else if (/^n-\d{1,2}$/.test(tag)) out.n = +tag.slice(2);
    }
    return out.uid && out.n >= 1 && out.n <= 12 && out.i >= 0 && out.i < out.n ? out : null;
  }
  function stopRelay() { if (custom.relay) { custom.relay.stop(); custom.relay = null; custom.link = 'idle'; } }
  function drainPictures() {
    // A replay can hold several photos; only the newest one is prepared.
    var m = custom.queued;
    if (!m || custom.busy) return;
    custom.queued = null;
    receivePicture(m);
  }
  function pictureFailed(phase, detail) {
    custom.busy = false; custom.phase = phase; custom.detail = detail || '';
    render(); drainPictures();
  }
  function receivePicture(message) {
    var attachment = message.attachment;
    savePrefs({ relaySince: message.id }, 'Picture received');
    var video = !!message.parts || FCW.isVideo(attachment);
    if (!video && !FCW.isImage(attachment)) { custom.phase = 'notimage'; render(); return; }
    custom.busy = true; custom.phase = 'downloading'; custom.percent = 0; custom.name = String(attachment.name || '').slice(0, 80); render();
    var fetched = function (err, got) {
      if (err) { pictureFailed(err.code === 'decode' ? 'unreadable' : 'unreachable', err.detail); return; }
      var still = video && got.source !== 'cover' && custom.stillMsg && Math.abs((custom.stillMsg.time || 0) - (message.time || 0)) < 900 ? custom.stillMsg : null;
      custom.stillMsg = null;
      if (still) FCW.download(still.attachment.url, function (failed, image) { if (!failed) { got.frame = image; got.source = 'still'; } prepare(); });
      else prepare();
      function prepare() {
        custom.phase = 'processing'; render();
        // Let the status paint before the one-time image work starts.
        setTimeout(function () {
          FCW.processImage(video ? got.frame || neutralFrame() : got, function (failure, record) {
            if (failure) { pictureFailed('unreadable'); return; }
            if (video) record.files.video = got.blob;
            custom.still = !video || !!got.frame;
            FCW.save(record, function (stored) {
              FCW.persist(); custom.lost = false;
              installCustom(record);
              savePrefs({ customAt: record.stamp, customTone: record.tone }, 'Your picture');
              custom.busy = false; custom.phase = !stored ? 'unsaved' : custom.still ? 'done' : 'nostill';
              setLook({ bg: 'photo', wall: CUSTOM }, { row: 'bg', reload: true });
              render(); drainPictures();
            });
          });
        }, 60);
      }
    };
    if (message.parts) FCW.downloadParts(message.parts, function (f) { custom.percent = Math.round(f * 100); render(); }, function (err, buffer) { if (err) fetched(err); else FCW.videoFromBuffer(buffer, fetched); });
    else (video ? FCW.downloadVideo : FCW.download)(attachment.url, fetched);
  }
  /* A video picture plays muted and looped over its first-frame photo, only while Home or a
     Settings preview shows it and the app is visible; otherwise it is paused or released. */
  var photoVideo = document.getElementById('photoVideo');
  function syncVideo() {
    var url = custom.urls && custom.urls.video, t = top(), visible = !document.hidden && !V[t.id].sheet && t.id !== 'wifiqr' && t.id !== 'nowplaying' && t.id !== 'livetv',
      wanted = !!url && S.c.bg === 'photo' && !!S.shown && S.shown.wall === CUSTOM && t.id !== 'livetv';
    /* Live TV lets go of the wallpaper video, so the TV's video decoder is the channel's alone. */
    if (!photoVideo) return;
    if (!wanted) {
      if (photoVideo._src) { photoVideo.pause(); photoVideo.removeAttribute('src'); photoVideo.load(); photoVideo._src = ''; photoVideo.className = 'photo photo-video'; }
      return;
    }
    if (photoVideo._src !== url) { photoVideo._src = url; photoVideo.className = 'photo photo-video'; photoVideo.src = url; }
    if (visible && photoVideo.paused) { try { var played = photoVideo.play(); if (played && played.catch) played.catch(function () { /* stays on the photo */ }); } catch (e) { /* photo stays */ } }
    else if (!visible && !photoVideo.paused) photoVideo.pause();
  }
  if (photoVideo) photoVideo.addEventListener('playing', function () { photoVideo.className = 'photo photo-video is-playing'; });
  /* No still from the video: a quiet dark field keeps the glass and Settings neutral, not black. */
  function neutralFrame() {
    var c = document.createElement('canvas'), x = c.getContext('2d'), g;
    c.width = 1920; c.height = 1080; g = x.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#2a3439'); g.addColorStop(1, '#11171a'); x.fillStyle = g; x.fillRect(0, 0, 1920, 1080);
    return c;
  }
  function installCustom(record) {
    var old = custom.urls;
    custom.urls = FCW.urls(record); custom.stamp = record.stamp;
    addCustomWall(record.tone);
    if (old) setTimeout(function () { Object.keys(old).forEach(function (k) { URL.revokeObjectURL(old[k]); }); }, 5000);
  }
  /* Storage can be slow or briefly unavailable right after the TV powers on. Home starts after a
     few seconds regardless, showing the first wallpaper's files in the slot while it waits, but the
     saved choice is never changed: the picture appears as soon as storage answers. Only a picture
     that is really gone switches the background, and the Your picture screen says so. */
  function loadCustom(done) {
    var started = false, tries = 0, timer = setTimeout(begin, 4000);
    function begin() { if (!started) { started = true; clearTimeout(timer); done(); } }
    function attempt() {
      FCW.load(function (record, failed) {
        if (record) {
          installCustom(record);
          if (started && S.c.bg === 'photo' && S.c.wall === CUSTOM) setLook({}, { row: 'bg', reload: true, transient: true });
          begin(); return;
        }
        if (failed) { tries++; if (tries >= 3) begin(); setTimeout(attempt, Math.min(30000, 3000 * tries)); return; }
        custom.lost = true;
        if (!started) { if (S.c.wall === CUSTOM) S.c.wall = WALLS[0].id; S.c.customAt = 0; savePrefs({}, 'Your picture is gone'); begin(); }
        else { savePrefs({ customAt: 0 }, 'Your picture is gone'); if (S.c.wall === CUSTOM) setLook({ wall: WALLS[0].id }, { row: 'bg' }); }
      });
    }
    attempt();
  }
  V.phone = {
    sheet: true,
    key: function (t, k) { if (k === 'back' || k === 'ok') closePhone(); },
    point: function (t, z) { if (z === 'act') closePhone(); }
  };
  V.wifiqr = {
    sheet: false,
    key: function (t, k) { if (k === 'back' || k === 'ok') pop(); }
  };

  /* ---------- the on-screen keyboard (0.80.24) ----------
     One keyboard for every place that types: Wi-Fi, names of groups, switches, calendars, channels and
     tabs, the backup's pass-phrase, and Live TV's Search. Letters in the Hungarian QWERTZ order, the
     Hungarian accented letters in a row under them, digits and symbols on a second layer (?123), Shift
     for capitals (on by itself at the start of a name), Space, Delete, Clear and, where something is
     saved, the action itself. Only the characters a field takes have keys. Up and Down go to the key
     nearest above or below. */
  var KB_ROWS = ['qwertzuiop', 'asdfghjkl', 'yxcvbnm'], KB_ACC = 'öüóőúéáűí';
  function kbNew(chars, draft, cap, quick) {
    var set = String(chars), up = /[A-Z]/.test(set);
    return { chars: set, layer: 'abc', shift: !!(cap && up && !draft), once: !!(cap && up && !draft), r: 0, c: 0, quick: quick || null };
  }
  /* -> rows of keys: { kind: 'ch'|'shift'|'layer'|'space'|'del'|'clear'|'ok', ch, label, w } */
  function kbModel(st, ok) {
    var set = st.chars, has = function (ch) { return set.indexOf(ch) >= 0; }, rows = [], row, i, lower = /[a-z]/.test(set), upper = /[A-Z]/.test(set),
      digits = '1234567890'.split('').filter(has).join(''), sym = set.split('').filter(function (ch) { return !/[A-Za-z0-9 ]/.test(ch) && KB_ACC.indexOf(ch.toLowerCase()) < 0; }).join(''),
      symLayer = !!sym, bottom = [];
    function letter(l) { var ch = st.shift && upper ? l.toUpperCase() : l; if (!has(ch)) ch = has(l) ? l : has(l.toUpperCase()) ? l.toUpperCase() : ''; return ch ? { kind: 'ch', ch: ch, label: ch, w: 1 } : null; }
    if (st.layer === 'sym' && symLayer) {
      if (digits) rows.push(digits.split('').map(function (ch) { return { kind: 'ch', ch: ch, label: ch, w: 1 }; }));
      for (i = 0; i < sym.length; i += 10) rows.push(sym.slice(i, i + 10).split('').map(function (ch) { return { kind: 'ch', ch: ch, label: ch, w: 1 }; }));
    } else {
      /* Digits sit on the letters' layer when there are no symbols to give them a layer of their own. */
      if (digits && !symLayer) rows.push(digits.split('').map(function (ch) { return { kind: 'ch', ch: ch, label: ch, w: 1 }; }));
      KB_ROWS.concat([KB_ACC]).forEach(function (r) { row = r.split('').map(letter).filter(Boolean); if (row.length) rows.push(row); });
    }
    /* Pieces typed often in this field (an address: https://, /, .), in a row of their own. */
    /* With the column at the right they are capsules above the keys, under the field. */
    if (st.quick && st.quick.length) rows[st.side ? 'unshift' : 'push'](st.quick.map(function (q, i) { return { kind: 'quick', ch: q, label: q, w: q.length > 2 ? 2 : 1, qi: i }; }));
    if (st.layer === 'abc' && upper && lower) bottom.push({ kind: 'shift', label: '⇧', w: 1.5 });
    if (symLayer && (lower || upper)) bottom.push({ kind: 'layer', label: st.layer === 'sym' ? 'ABC' : '?123', w: 1.5 });
    if (has(' ')) bottom.push({ kind: 'space', label: T('Space'), w: 3 });
    bottom.push({ kind: 'del', label: '⌫', w: 1.5 }, { kind: 'clear', label: T('Clear all'), w: 2 });
    /* The TV's own keyboard (0.80.38): a real text field, which phone apps that type into the TV fill too. */
    if (st.native) bottom.push({ kind: 'native', label: T(LIVE_ONLY ? 'Phone keyboard' : 'TV keyboard'), w: 2.5 });
    if (ok) bottom.push({ kind: 'ok', label: ok, w: 2 });
    rows.push(bottom);
    if (st.side) kbSide(rows);
    return rows;
  }
  /* The full-screen keyboard (0.80.41): Delete, Clear all and the action key leave the bottom row for a
     column of their own at the right of the first three rows of keys; the rows are centred, and Up and
     Down go by where the keys are drawn. */
  function kbSide(rows) {
    var bottom = rows[rows.length - 1], side = bottom.filter(function (k) { return k.kind === 'del' || k.kind === 'clear' || k.kind === 'ok'; }), at = 0, i, main = 0, w;
    for (i = 0; i < rows.length - 1 && at < side.length; i++) if (rows[i][0] && rows[i][0].kind === 'ch') { side[at].side = true; side[at].w = 2.6; rows[i].push(side[at]); at++; }
    rows[rows.length - 1] = bottom.filter(function (k) { return !k.side; });
    rows.forEach(function (row) { w = 0; row.forEach(function (k) { if (!k.side) w += k.w; }); main = Math.max(main, w); });
    rows.forEach(function (row) {
      var x = 0; row.forEach(function (k) { if (!k.side) x += k.w; });
      x = (main - x) / 2;
      row.forEach(function (k) { if (k.side) k.x = main + 0.5 + k.w / 2; else { k.x = x + k.w / 2; x += k.w; } });
    });
    rows.main = main;
  }
  function kbCentre(row, c) { var x = 0, i; if (row[c].x !== undefined) return row[c].x; for (i = 0; i < c; i++) x += row[i].w; return x + row[c].w / 2; }
  /* Moves the focus; -> 'left' or 'right' when it would leave the keyboard there. */
  function kbMove(st, rows, d) {
    var row, x, best = 0, i, dist;
    st.r = clamp(st.r, 0, rows.length - 1); st.c = clamp(st.c, 0, rows[st.r].length - 1);
    if (d === 'left') { if (st.c === 0) return 'left'; st.c--; return ''; }
    if (d === 'right') { if (st.c === rows[st.r].length - 1) return 'right'; st.c++; return ''; }
    if ((d === 'up' && st.r === 0) || (d === 'down' && st.r === rows.length - 1)) return d;
    x = kbCentre(rows[st.r], st.c); st.r += d === 'up' ? -1 : 1; row = rows[st.r];
    for (i = 0, dist = Infinity; i < row.length; i++) if (Math.abs(kbCentre(row, i) - x) < dist) { dist = Math.abs(kbCentre(row, i) - x); best = i; }
    st.c = best;
    return '';
  }
  /* OK on the focused key: changes text (returns it), or returns 'ok' for the action key. */
  function kbPress(st, rows, text, max) {
    var key = (rows[st.r] || [])[st.c], at;
    if (!key) return { text: text };
    if (key.kind === 'shift') { st.shift = !st.shift; st.once = false; return { text: text }; }
    if (key.kind === 'layer') { at = key.label; st.layer = st.layer === 'sym' ? 'abc' : 'sym'; kbKeep(st, at); return { text: text }; }
    if (key.kind === 'del') return { text: text.slice(0, -1) };
    if (key.kind === 'clear') return { text: '' };
    if (key.kind === 'ok') return { text: text, ok: true };
    if (key.kind === 'native') return { text: text, native: true };
    if (max && text.length >= max) return { text: text };
    if (key.kind === 'space') return { text: text + ' ' };
    if (key.kind === 'quick') return { text: (text + key.ch).slice(0, max || 1000) };
    if (st.once && /[A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű]/.test(key.ch)) { st.shift = false; st.once = false; }
    return { text: text + key.ch };
  }
  /* After a layer change the focus stays on that same key in the bottom row. */
  function kbKeep(st, label) {
    var rows = kbModel(st, 'x'), last = rows[rows.length - 1], i;
    st.r = rows.length - 1; st.c = 0;
    for (i = 0; i < last.length; i++) if (last[i].kind === 'layer') st.c = i;
  }
  function kbHtml(st, rows, focus, unit, gap) {
    var px = function (w) { return Math.round(w * unit + (w - 1) * gap); }, sideW = px(2.6);
    st.r = clamp(st.r, 0, rows.length - 1); st.c = clamp(st.c, 0, rows[st.r].length - 1);
    return '<div class="kb' + (rows.main ? ' has-side' : '') + '">' + rows.map(function (row, r) {
      var main = '', side = '';
      row.forEach(function (k, c) {
        var action = k.kind === 'ch' ? 'kb.char.' + k.ch.charCodeAt(0) : k.kind === 'quick' ? 'kb.quick.' + k.qi : 'kb.' + k.kind;
        var html = '<span class="kb-key kb-' + k.kind + (k.side ? ' kb-side' : '') + (focus && r === st.r && c === st.c ? ' is-focus' : '') + (k.kind === 'shift' && st.shift ? ' is-on' : '') + '" style="width:' + px(k.w) + 'px" data-z="kb" data-i="' + (r * 100 + c) + '" data-action="' + action + '"'
          + (k.kind === 'del' ? ' aria-label="' + esc(T('Delete last')) + '"' : k.kind === 'shift' ? ' aria-label="' + esc(T('Capitals')) + '"' : '') + '>' + esc(k.label) + '</span>';
        if (k.side) side += html; else main += html;
      });
      /* With the column at the right, each row is its centred keys and the column's key (or its room). */
      return rows.main ? '<div class="kb-row"><div class="kb-main" style="width:' + px(rows.main) + 'px">' + main + '</div>' + (side || '<span class="kb-room" style="width:' + sideW + 'px"></span>') + '</div>'
        : '<div class="kb-row">' + main + '</div>';
    }).join('') + '</div>';
  }
  V.wifitype = {
    sheet: true,
    norm: function (t) {
      t.draft = typeof t.draft === 'string' ? t.draft : '';
      if (!t.kb) { t.kb = kbNew(t.chars || WIFI_CHARS, t.draft, t.field !== 'pass' && t.field !== 'bkpass' && t.field !== 'ssid' && t.field !== 'lturl' && t.field !== 'ltguide', t.quick); t.kb.native = t.field === 'lturl' || t.field === 'ltguide' || t.field === 'ltomdb'; t.kb.side = true; if (t.kb.quick && t.kb.quick.length) t.kb.r = 1; }
    },
    key: function (t, k) {
      var rows, r;
      if (!t.kb) this.norm(t);
      rows = kbModel(t.kb, wifiOk(t));
      if (k === 'back') { pop(); return; }
      if (k === 'up' || k === 'down' || k === 'left' || k === 'right') { kbMove(t.kb, rows, k); return; }
      if (k !== 'ok') return;
      r = kbPress(t.kb, rows, t.draft, t.max || (t.field === 'pass' ? 63 : t.field === 'ssid' ? 32 : 0));
      t.draft = r.text;
      if (r.native) { kbNativeOpen(t); return; }
      if (r.ok) wifiSave(t);
    },
    point: function (t, z, i) {
      if (z === 'wact') { if (i) pop(); else wifiSave(t); return; }
      if (z !== 'kb') return;
      t.kb.r = Math.floor(i / 100); t.kb.c = i % 100;
      this.key(t, 'ok');
    }
  };
  /* The phone app (LIVE_ONLY) has no keyboard of its own on the screen: a real text field lies over the
     field drawn (box), with the same look, and the phone's own keyboard types into it. o: type ('url' or
     'text'), cap (capitals at the start of sentences), value, max, hint, input(text), done() (Enter or
     the action button), back() (Back). One at a time; render() takes it away when its owner is gone. */
  var mbInputEl = null, mbOwner = null;
  function mbInput(owner, box, o) {
    var el = mbInputEl, r, text, pad, fresh = !mbOwner || mbOwner.owner !== owner;
    if (!box) return;
    if (!el) {
      el = mbInputEl = document.createElement('input');
      el.id = 'mbInput'; el.setAttribute('autocomplete', 'off'); el.setAttribute('spellcheck', 'false');
      el.addEventListener('input', function () { if (mbOwner) mbOwner.o.input(String(el.value)); });
      document.body.appendChild(el);
    }
    mbOwner = { owner: owner, o: o };
    r = box.getBoundingClientRect(); text = box.querySelector('.kb-text, .ltf-text');
    pad = text ? Math.max(0, text.getBoundingClientRect().left - r.left) : Math.round(r.height * 0.36);
    el.style.cssText = 'position:fixed;z-index:9999;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;box-sizing:border-box;padding:0 ' + Math.round(r.height * 0.36) + 'px 0 ' + Math.round(pad) + 'px;'
      + 'border:0;border-radius:' + Math.round(r.height / 2) + 'px;background:transparent;color:#f6f1e7;caret-color:#f6f1e7;font:600 ' + Math.round(r.height * 0.42) + 'px Manrope,sans-serif;outline:none;-webkit-appearance:none';
    if (!fresh) return;
    el.type = o.type === 'url' ? 'url' : 'text';
    el.setAttribute('autocapitalize', o.cap ? 'sentences' : 'off'); el.setAttribute('autocorrect', o.cap ? 'on' : 'off');
    el.setAttribute('enterkeyhint', o.enter || 'done');
    el.maxLength = o.max || 400; el.placeholder = o.hint || ''; el.value = o.value || '';
    try { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* focused all the same */ }
  }
  function mbInputOff() {
    if (!mbOwner) return;
    mbOwner = null; mbInputEl.style.display = 'none';
    try { mbInputEl.blur(); } catch (e) { /* gone */ }
  }
  function mbInputWanted() { var t = top(); return t.id === 'wifitype' ? t : t.id === 'livetv' && lt.find && !lt.pick ? lt.find : null; }
  /* The TV's own keyboard: a real text field over the typed one, focused so the TV (or the box) opens its
     keyboard; while it is open, the SmartThings app (or the Google TV app) can type or paste into it. Done,
     OK or Back closes it and keeps what it holds. */
  var kbNativeEl = null, kbNativeFor = null;
  function kbNativeOpen(t) {
    var box = document.querySelector('.kb-field'), r, el;
    if (!box) return;
    r = box.getBoundingClientRect();
    el = kbNativeEl;
    if (!el) {
      el = kbNativeEl = document.createElement('input');
      el.id = 'kbNative'; el.type = 'url'; el.setAttribute('autocomplete', 'off'); el.setAttribute('autocapitalize', 'off'); el.setAttribute('spellcheck', 'false');
      el.addEventListener('input', function () { var tt = kbNativeFor; if (!tt) return; tt.draft = String(el.value).replace(/\s+/g, '').slice(0, tt.max || 400); render(); });
      el.addEventListener('blur', function () { kbNativeClose(); });
      document.body.appendChild(el);
    }
    kbNativeFor = t;
    el.value = t.draft || '';
    el.style.cssText = 'position:fixed;z-index:9999;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;box-sizing:border-box;padding:0 ' + Math.round(r.height * 0.36) + 'px;'
      + 'border:2px solid #f6f1e7;border-radius:' + Math.round(r.height / 2) + 'px;background:#1c1b19;color:#f6f1e7;font:600 ' + Math.round(r.height * 0.42) + 'px Manrope,sans-serif;outline:none';
    try { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* focused all the same */ }
  }
  function kbNativeClose() {
    var el = kbNativeEl;
    if (!el || !kbNativeFor) return;
    kbNativeFor.draft = String(el.value).replace(/\s+/g, '').slice(0, kbNativeFor.max || 400);
    kbNativeFor = null;
    el.style.display = 'none';
    try { el.blur(); } catch (e) { /* gone */ }
    render();
  }
  function kbNativeOn() {
    if (kbNativeFor && top() !== kbNativeFor) { kbNativeClose(); return false; }
    return !!kbNativeFor && document.activeElement === kbNativeEl;
  }
  /* The phone app: the field takes the phone's own keyboard; under it Cancel and the field's action. */
  var WIFI_URLISH = { lturl: 1, ltguide: 1, ltomdb: 1, pass: 1, bkpass: 1, ssid: 1 };
  function wifiPhone(t, el) {
    setHTML(el.chars, '<div class="kb mb-acts"><div class="kb-row"><span class="kb-key" style="width:300px" data-z="wact" data-i="1" data-action="kb.cancel">' + esc(T('Cancel')) + '</span>'
      + '<span class="kb-key kb-ok" style="width:300px" data-z="wact" data-i="0" data-action="kb.ok">' + esc(wifiOk(t)) + '</span></div></div>');
    setHTML(el.acts, '<span class="kb-hints">' + (t.max ? '<span class="kb-count">' + esc(t.draft.length + ' / ' + t.max) + '</span>' : '') + '</span>');
    mbInput(t, el.value.querySelector('.kb-field'), {
      type: t.field === 'lturl' || t.field === 'ltguide' ? 'url' : 'text', cap: !WIFI_URLISH[t.field], value: t.draft, max: t.max || 400,
      hint: t.draft ? '' : wifiDraftDisplay(t), enter: t.field === 'lturl' || t.field === 'ltguide' ? 'go' : 'done',
      input: function (v) { t.draft = WIFI_URLISH[t.field] ? v.replace(/\s+/g, '') : v.replace(/^\s+/, ''); if (top() === t) render(); },
      done: function () { wifiSave(t); },
      back: function () { if (top() === t) pop(); }
    });
  }
  /* The keyboard's action key: what this field does with the text. */
  function wifiOk(t) { return T(t.field === 'lturl' || t.field === 'ltguide' ? 'Add' : 'Save'); }
  function wifiSave(t) {
    if (t.field === 'group') { if (saveGroupName(t) === true) pop(); }
    else if (t.field === 'swname') { if (saveSwitchName(t)) pop(); }
    else if (t.field === 'calname') { FC.rename(t.target, t.draft); pop(); }
    else if (t.field === 'ltname') { FI.rename(t.target, t.draft); pop(); }
    else if (t.field === 'lttab') { ltSaveTabName(t); pop(); }
    else if (t.field === 'ltset') { if (ltSaveSet(t)) pop(); }
    else if (t.field === 'bkpass') commitBkPass(t);
    else if (t.field === 'lturl') livetvTyped(t);
    else if (t.field === 'ltguide') livetvGuideTyped(t);
    else if (t.field === 'ltomdb') livetvOmdbTyped(t);
    else if (saveWifiDraft(t.field, t.draft)) pop();
  }

  /* ---------- Dispatch ---------- */
  function norm() { var t = top(), v = V[t.id]; if (v.norm) v.norm(t); }
  function press(k) {
    if (hdmiBack(k)) return;
    norm();
    var t = top();
    V[t.id].key(t, k);
    norm();
    render();
    syncRotation();
  }

  /* ---------- Rendering ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var alexaToast = $('alexaToast'), musicEl = $('music'), keyLegend = $('keyLegend');
  var stage = $('stage'), buildVersion = $('buildVersion'), homeEl = $('home'), caption = $('caption'), utilsEl = $('utils');
  var utilFocusLabel = $('utilFocusLabel'), utilFocusKey = '';
  var dock = $('dock'), shelf = $('shelf'), track = $('track'), plate = $('plate'), matScrim = $('matScrim'), dockEmpty = $('dockEmpty');
  var cueL = $('cueL'), cueR = $('cueR'), dockAction = $('dockAction');
  var focusStatus = $('focusStatus'), sceneEl = $('scene'), appearanceEl = $('appearance'), appearanceRows = $('appearanceRows'), appearanceDesc = $('appearanceDesc');
  var appearanceBack = $('appearanceBack'), appearanceTitle = $('appearanceTitle'), appearanceStatus = $('appearanceStatus'), appearanceDetail = $('appearanceDetail'), appearanceChoices = $('appearanceChoices');
  var sheetEl = $('sheet'), sheetView = $('sheetView');
  var wifiQrEl = $('wifiQr'), wifiQrCanvas = $('wifiQrCanvas'), wifiQrSsid = $('wifiQrSsid'), wifiQrCard = $('wifiQrCard'), wifiQrTitle = $('wifiQrTitle'), wifiQrBg = $('wifiQrBg');
  var IMG = { photo: $('photo'), mat: $('matImg'), bg: $('sheetBg') };
  var sheetKey = '', slotEls = {}, dockAnchorCenter = 960;
  var appliedPalette = null, appliedPhoto = null, appliedFont = null, appliedFontMetrics = null;

  /* Curated locked palettes keep the existing rendering path exactly. */
  function applyAdaptiveInk(palette) {
    var active = S.c.bg === 'photo' && palette && !palette.locked && palette.light && palette.tl && palette.tr && palette.br;
    if (appliedPalette === palette && appliedPhoto === (S.c.bg === 'photo')) return !!active;
    appliedPalette = palette; appliedPhoto = S.c.bg === 'photo';
    ['tl', 'tr', 'br'].forEach(function (zone) {
      var r = active ? palette[zone] : null;
      var values = r ? { ink: r.ink, 'clock-ink': r.clockInk || r.ink, 'rest-ink': r.restInk, 'peer-ink': r.peerInk, rest: r.restAlpha, peer: r.peerAlpha, under: r.halo, shadow: r.shadow } : {};
      ['ink', 'clock-ink', 'rest-ink', 'peer-ink', 'rest', 'peer', 'under', 'shadow'].forEach(function (key) {
        var name = '--' + zone + '-' + key, value = values[key];
        if (value !== undefined && value !== null) stage.style.setProperty(name, String(value));
        else stage.style.removeProperty(name);
      });
    });
    if (active && palette.light) stage.style.setProperty('--home-app-ink', palette.light);
    else stage.style.removeProperty('--home-app-ink');
    return !!active;
  }
  function inkRungClasses(palette, active) {
    if (!active) return '';
    return ['tl', 'tr', 'br'].map(function (zone) {
      var rung = palette[zone].rung;
      return ['light', 'mist', 'mist-high', 'dark', 'dark-halo'].indexOf(rung) >= 0 ? ' ink-' + zone + '-' + rung : '';
    }).join('');
  }
  /* The phone app: Live TV, or its settings while there is no playlist. */
  function liveOnlyOpen() { if (FI && FI.connected()) openLiveTv(); else openAppearance('livetv'); }
  function render() {
    if (mbOwner && mbOwner.owner !== mbInputWanted()) mbInputOff();
    /* The phone app has no Home: what would go there puts the app in the background and opens Live TV again. */
    if (LIVE_ONLY && liveOnlyArmed && top().id === 'home') {
      liveOnlyArmed = false;
      /* Live TV opens again when the app comes back (visibilitychange); if it stays in front, at once. */
      try { if (window.HomeDeckAndroid && HomeDeckAndroid.toBack) HomeDeckAndroid.toBack(); } catch (e) { /* stays in front */ }
      setTimeout(function () { if (!liveOnlyArmed && !document.hidden && top().id === 'home') { liveOnlyOpen(); liveOnlyArmed = true; render(); } }, window.HomeDeckAndroid ? 1500 : 0);
    }
    /* An inline list (0.80.44) draws as its Settings page, the list in the page's panel. */
    var t = inlineHost(top()) || top(), sheet = !!V[t.id].sheet,
      fitNow = LIVE_ONLY && fit(), shown = wall(S.shown ? S.shown.wall : S.c.wall), palette = ADAPTIVE_INK[shown.id];
    var adaptive = applyAdaptiveInk(palette), tr = adaptive && palette.tr ? palette.tr.pol : shown.ut.tr, br = adaptive && palette.br ? palette.br.pol : shown.ut.br;
    S.c.layoutView = S.c.dockStyle === 'shelf' ? 'dock' : S.c.dockStyle;
    stage.className = 'stage bg-' + S.c.bg + ' l-dock dock-' + S.c.dockStyle + ' clockstyle-' + S.c.clockStyle + ' m-' + (materialApplies() ? S.c.material : 'none') + ' f-' + S.c.focus + ' a-' + S.c.apps + ' i-' + S.c.iconStyle + ' u-' + S.c.controls + ' clock-' + clockPosNow() + (clockPosNow() !== 'corner' ? ' clock-big' : '') + (gridOn() ? ' home-grid' + (S.gridEdit ? ' is-grid-edit' : '') : '') + ' top-' + S.c.topStyle + ' tone-' + shown.tone + ' tr-' + tr + ' br-' + br + wallClasses(shown) + inkRungClasses(palette, adaptive) + ' at-' + t.id + (Date.now() < sheetOpenUntil ? ' sheet-opening' : '') + ' look-' + S.c.settingsLook + ' font-' + homeFont() + (homeFont() !== 'manrope' ? ' font-custom' : '') + (S.fontSwitch ? ' is-font-switch' : '') + (adaptive ? ' has-adaptive-ink adaptive-tl-' + palette.tl.pol : '') + (!adaptive && shown.clockInk ? ' has-clock-ink' : '') + (!adaptive && shown.dockClockInk ? ' has-dock-clock-ink' : '') + (registeredMaterial(shown.id) ? ' registered-material' : '') + (sheet ? ' is-sheet' : '') + (t.id === 'wifiqr' ? ' is-wifi-qr' : '') + (t.id === 'appearance' && !PREVIEW_GROUPS[t.group] ? ' no-preview' : '') + (S.hdmiInApp ? ' is-hdmi-input' : '') + (S.reflow ? ' is-reflow' : '') + (stageW > 1920 ? ' is-wide' : '') + (stageH > 1080 ? ' is-tall' : '') + (stageNarrow ? ' is-portrait' : '') + (stageW !== 1920 || stageH !== 1080 ? ' is-shaped' : '') + (stageW < 760 ? ' is-small' : '');
    if (!adaptive && shown.clockInk) stage.style.setProperty('--clock-ink', shown.clockInk);
    else stage.style.removeProperty('--clock-ink');
    if (!adaptive && shown.dockClockInk) stage.style.setProperty('--dock-clock-ink', shown.dockClockInk);
    else stage.style.removeProperty('--dock-clock-ink');
    applyHomeFont();
    if (LIVE_APP) LIVE_APP.name = T('Live TV');
    if (!sheet && t.id !== 'livetv') renderHome(t);
    renderSheet(t, sheet);
    renderAppearance(t);
    renderPivotHead(t);
    renderWifiOverlay(t);
    renderNowPlayingOverlay(t);
    renderFocusStatus(t);
    syncVolumeKeys();
    renderLiveTv(t); syncLiveKeys();
    if (alexaToast) { if (alexa.toast && alexaToast.textContent !== alexa.toast) alexaToast.textContent = alexa.toast; alexaToast.className = 'alexa-toast' + (alexa.toast ? ' is-on' : ''); }
    syncVideo();
  }

  function drawQr(target, payload) {
    var qr = qrcode(0, 'M'), n, cell, ctx = target.getContext('2d'), size = target.width, r, c;
    qr.addData(payload); qr.make(); n = qr.getModuleCount(); cell = size / (n + 8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size); ctx.fillStyle = '#0e0a06';
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect((c + 4) * cell, (r + 4) * cell, Math.ceil(cell), Math.ceil(cell));
  }
  /* The QR code is drawn once per network payload, ahead of time, so opening the overlay
     only changes opacity and transform. */
  var wifiQrDrawn = '';
  function drawWifiQrCanvas() {
    var payload, qr, n, cells, size, cell, ctx, r, c, x, y;
    if (!window.qrcode || !wifiQrCanvas) return;
    payload = wifiQrPayload();
    if (payload === wifiQrDrawn) return;
    wifiQrDrawn = payload;
    qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    n = qr.getModuleCount();
    cells = n + 8;
    size = 388;
    cell = size / cells;
    ctx = wifiQrCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 420, 420);
    ctx.fillStyle = '#0e0a06';
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
      if (!qr.isDark(r, c)) continue;
      x = 16 + (c + 4) * cell;
      y = 16 + (r + 4) * cell;
      ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
    }
  }
  function renderWifiOverlay(t) {
    var on = t.id === 'wifiqr';
    if (!wifiQrEl) return;
    if (wifiReady()) drawWifiQrCanvas();
    // The backdrop is the pre-blurred panel image already loaded for Settings: no live blur.
    if (wifiQrBg && S.c.bg === 'photo' && IMG.bg.src && wifiQrBg._src !== IMG.bg.src) { wifiQrBg._src = IMG.bg.src; wifiQrBg.src = IMG.bg.src; }
    if (wifiQrSsid.textContent !== S.c.wifiSsid) wifiQrSsid.textContent = S.c.wifiSsid;
    wifiQrEl.className = 'wifi-qr-overlay' + (on ? ' is-on' : '');
    wifiQrEl.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  /* Live TV's own layer over everything. With AVPlay the picture is drawn under the page, so the page
     turns transparent there (html.ltv-av) and only the list, the banner and the status sit on top. */
  var ltAlertEl = null, ltRecBtnEl = null, ltEl = $('liveTv'), ltScreen = $('ltvScreen'), ltStatus = $('ltvStatus'), ltBannerEl = $('ltvBanner'), ltRadioEl = $('ltvRadio'), ltPanel = $('ltvPanel'), ltGroupsEl = $('ltvGroups'), ltChansEl = $('ltvChans'), ltHint = $('ltvHint'), ltNoteEl = $('ltvNote'), ltClockEl = $('ltvClock');
  /* Every logo sits on the same glass tile; a well-known channel's comes from the Commons book
     (assets/logo-book.js) before the playlist's own. Without one (or when it does not load), the
     channel's initials stand in. Each logo is looked at once (assets/channel-logo.js): a flat white or black
     background is made transparent, black lettering turns light, a dark coloured logo gets a light pane.
     Until then, and when the logo's server does not allow it (no CORS), the logo shows as it is. */
  function ltLogo(c) {
    var pick = c && FI.logo(c.n) || '', own = c && c.logo || '', book = pick ? '' : window.FrameLogoBook ? FrameLogoBook.find(c) : '';
    /* One chosen by hand (Logo… in the channel's options) comes first; '-' is the initials. */
    if (pick === '-') return ltTile('', '', c);
    if (pick) return ltTile(pick, pick !== own ? own : '', c);
    /* Without a logo of its own, the one found in iptv-org's database (assets/logo-db.js). */
    if (!book && !own && c) own = FI.found(c.n);
    return ltTile(book || own, book && own ? own : '', c);
  }
  function ltTile(url, own, c) {
    var got = url && window.FrameLogo ? FrameLogo.process(url, ltLogoReady) : null;
    return '<span class="ltv-logo' + (url ? '' : ' is-none') + (got && got.dark ? ' is-dark' : '') + '">' + (url ? '<img alt="" data-logo="' + esc(url) + '"' + (own ? ' data-own="' + esc(own) + '"' : '') + ' src="' + esc(got && got.src || url) + '" onerror="ltLogoFailed(this)">' : '')
      + '<span class="ltv-ini">' + esc(ltInitials(c && c.name || '')) + '</span></span>';
  }
  /* A Commons logo that does not load falls back to the playlist's own; without one, the initials. */
  window.ltLogoFailed = function (el) {
    var own = el.getAttribute('data-own');
    if (own) { el.removeAttribute('data-own'); el.setAttribute('data-logo', own); el.setAttribute('src', own); return; }
    el.parentNode.className += ' is-none'; el.parentNode.removeChild(el);
  };
  function ltLogoReady(got, url) {
    Array.prototype.forEach.call(document.querySelectorAll('.ltv-logo img[data-logo]'), function (el) {
      var tile = el.parentNode;
      if (el.getAttribute('data-logo') !== url) return;
      if (got.src && el.getAttribute('src') !== got.src) el.setAttribute('src', got.src);
      if (got.dark !== /\bis-dark\b/.test(tile.className)) tile.className = got.dark ? tile.className + ' is-dark' : tile.className.replace(/\s*\bis-dark\b/g, '');
    });
  }
  function ltInitials(name) {
    var w = String(name).split(/[\s\/()+\-]+/).filter(function (x) { return x; });
    if (!w.length) return '';
    /* "M1", "TV2" whole; "Viasat3" → "V3"; "Minimax" → "MI"; "Sample TV" → "ST". */
    if (w[0].length <= 4 && (w.length === 1 || /\d/.test(w[0]))) return w[0].toUpperCase();
    if (w.length === 1) return (w[0].charAt(0) + (/\d+$/.exec(w[0]) || [w[0].charAt(1)])[0]).toUpperCase();
    return (w[0].charAt(0) + w[1].charAt(0)).toUpperCase();
  }
  function ltClock(ms) { return fmtHM(ms); }
  /* The guide's line for a row (HTML): what is on now, or the time and title of what starts next. */
  function ltProgLine(n) {
    var p = FI.onAir(n);
    if (!p) return '';
    return p.now ? esc(p.now.t) : p.next ? '<em>' + esc(ltClock(p.next.s)) + '</em> ' + esc(p.next.t) : '';
  }
  function ltProgBlock(n) {
    var p = FI.onAir(n);
    if (!p) return '';
    return '<span class="ltv-epg">' + (p.now ? '<span class="ltv-epg-now"><em>' + esc(ltClock(p.now.s) + '–' + ltClock(p.now.e)) + '</em><b>' + esc(p.now.t) + '</b></span>' : '')
      + (p.next ? '<span class="ltv-epg-next"><em>' + esc(ltClock(p.next.s)) + '</em><span class="ltv-epg-nt">' + esc(p.next.t) + '</span></span>' : '') + '</span>';
  }
  /* Each channel's own number (assets/iptv.js gives a repeated tvg-chno a free one after the highest). */
  function ltNum(c) { return c.no || c.num || c.n + 1; }
  /* Only the rows in view; their HTML changes when the window moves, the focus is a class on top. */
  /* The phone app (LIVE_ONLY): the channel list is as tall as its screen allows and scrolls under the
     finger (lt.ly, stage pixels from its top; null: around the focused row, as on the TV). */
  var LT_PITCH = 74;
  function ltViewRows() { return LIVE_ONLY ? Math.max(4, Math.floor((stageH - 56 - 72 - 52 - 60 - (lt.multi ? 190 : 0)) / LT_PITCH)) : LT_ROWS; }
  /* The rows in view and ten more each way are drawn on a layer of their own that slides (a transform, no
     new layout): a move of the finger only slides it, and the rows are drawn afresh only near its ends. */
  var LT_BUF = 10;
  function ltFreeWindow(el, len, at, rowHtml) {
    var n = ltViewRows(), view = n * LT_PITCH - 6, first = clamp(at - Math.floor(n / 2), 0, Math.max(0, len - n)), y, html = '', i, total = len * LT_PITCH - 6, a, b, rows, j;
    y = clamp(lt.ly === null || lt.ly === undefined ? first * LT_PITCH : lt.ly, 0, Math.max(0, total - view));
    lt.ly = y; a = Math.max(0, Math.floor(y / LT_PITCH) - LT_BUF); b = Math.min(len, Math.floor(y / LT_PITCH) + n + 1 + LT_BUF);
    for (i = a; i < b; i++) html += rowHtml(i);
    setHTML(el.list, '<div class="ltv-slide" style="display:flex;flex-direction:column;gap:6px;will-change:transform">' + html + '</div>');
    el.list.style.height = view + 'px'; el.list.style.overflow = 'hidden';
    el._first = a; el._end = b; el._len = len;
    rows = el.list.firstChild ? el.list.firstChild.children : [];
    for (j = 0; j < rows.length; j++) rows[j].classList.toggle('is-focus', +rows[j].getAttribute('data-i') === lt.i);
    ltFreeShift(el);
  }
  /* Whether the rows drawn cover the view at lt.ly. */
  function ltFreeCovers(el) { var top = Math.floor((lt.ly || 0) / LT_PITCH); return top >= el._first && top + ltViewRows() + 1 <= el._end; }
  function ltFreeShift(el) {
    var y = lt.ly || 0, n = ltViewRows(), total = el._len * LT_PITCH - 6, view = n * LT_PITCH - 6, slide = el.list.firstChild;
    if (slide) slide.style.transform = 'translate3d(0,' + (-(y - el._first * LT_PITCH)) + 'px,0)';
    el.bar.style.display = total > view ? '' : 'none'; el.bar.style.height = view + 'px';
    if (total > view) { el.thumb.style.height = Math.max(4, view / total * 100) + '%'; el.thumb.style.top = (y / total * 100) + '%'; }
  }
  function ltWindow(el, len, at, rowHtml) {
    if (LIVE_ONLY && el === ltColumn(ltChansEl)) { ltFreeWindow(el, len, at, rowHtml); return; }
    var first = clamp(at - Math.floor(LT_ROWS / 2), 0, Math.max(0, len - LT_ROWS)), html = '', i, rows, j;
    for (i = first; i < Math.min(len, first + LT_ROWS); i++) html += rowHtml(i);
    setHTML(el.list, html);
    rows = el.list.children;
    for (j = 0; j < rows.length; j++) rows[j].classList.toggle('is-focus', +rows[j].getAttribute('data-i') === at);
    el.bar.style.display = len > LT_ROWS ? '' : 'none';
    if (len > LT_ROWS) { el.thumb.style.height = Math.max(4, LT_ROWS / len * 100) + '%'; el.thumb.style.top = (first / len * 100) + '%'; }
  }
  function ltColumn(el) {
    if (!el._parts) { el.innerHTML = '<p class="ltv-head"></p><div class="ltv-list"></div><div class="ltv-bar"><i></i></div>'; el._parts = { head: el.children[0], list: el.children[1], bar: el.children[2], thumb: el.children[2].firstChild }; }
    return el._parts;
  }
  var ltMenuEl = $('ltvMenu'), ltGridEl = $('ltvGrid'), ltPickEl = $('ltvPick');
  var LT_ICON = {
    /* The picture's shape: a screen with corners pointing out. */
    shape: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    /* Search: a magnifying glass. */
    find: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15 15l5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    /* The sleep timer: a crescent moon. */
    moon: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z" fill="currentColor"/></svg>',
    /* Timeshift: a clock with an arrow turning back. */
    shift: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 13.2a7.6 7.6 0 1 0 1.9-6.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.6 3.6v3.6h3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 8.3v4.2l2.8 1.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    star: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" fill="currentColor"/></svg>',
    hidden: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.2A10.6 10.6 0 0 1 12 5c5 0 9 4.2 10 7-.4 1.1-1.2 2.4-2.3 3.6M6.4 6.4C4.3 7.8 2.7 9.9 2 12c1 2.8 5 7 10 7 1.9 0 3.6-.6 5.1-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    rec: '<svg class="ltv-ico ltv-rec" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5" fill="currentColor"/></svg>',
    play: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6L19 12Z" fill="currentColor"/></svg>',
    tv: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 20h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1.4" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1.4" fill="currentColor"/></svg>',
    name: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    epg: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 9h4M14 9h3M7 13h7M17 13h0M7 16.5h3M13 16.5h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    /* Select several…: a list with ticks. */
    multi: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5l1.8 1.8 3.2-3.3M3.5 12.5l1.8 1.8 3.2-3.3M3.5 18.5l1.8 1.8 3.2-3.3M12 7h8.5M12 13h8.5M12 19h8.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    tick: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    sets: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H10l2 2.5h5.5A2.5 2.5 0 0 1 20 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    sort: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M13 6h8M13 11h6M13 16h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    drop: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    bell: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    logo: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 16l4-4.5 3 3 2-2 2.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    move: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    unhide: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c1-2.8 5-7 10-7s9 4.2 10 7c-1 2.8-5 7-10 7S3 14.8 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    audio: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    remove: '<svg class="ltv-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  LT_ICON.recs = LT_ICON.rec; LT_ICON.recnow = LT_ICON.rec; LT_ICON.slow = LT_ICON.play;
  /* A ring that turns while the channel tunes; the compositor alone moves it. */
  function ltSpinner(text) {
    return '<div class="ltv-spin"><svg viewBox="0 0 80 80" aria-hidden="true"><circle class="ltv-spin-track" cx="40" cy="40" r="34"/><circle class="ltv-spin-arc" cx="40" cy="40" r="34"/></svg>'
      + (text ? '<p>' + esc(text) + '</p>' : '') + '</div>';
  }
  /* Under the spinner: nothing for a recording (it plays from the drive); how far it has loaded for a
     channel that loads more ahead; that the server is late when a playing channel stops; after 10 s
     that it is still connecting. */
  function ltWaitText() {
    var a = lt.recPlay ? null : FI.ahead && FI.ahead();
    if (lt.recPlay) return '';
    if (lt.smoothWait >= 0 && lt.smoothWait === lt.now) return T('Recording ahead to play from it…') + (lt.smoothHave > 0 ? ' ' + Math.min(99, Math.round(lt.smoothHave / LT_SMOOTH * 100)) + '%' : '');
    if (a && a.secs > 6) return T('Loading {0} seconds ahead…', a.secs) + (a.pct > 0 && a.pct < 100 ? ' ' + Math.round(a.pct) + '%' : '');
    if (lt.st === 'buffering' && FI.stalls()) return T('The server sends the picture late…');
    return Date.now() - lt.tunedAt > 10000 ? T('Still connecting…') : '';
  }
  function ltQuality(info) {
    if (!info) return '';
    var a = FI.ahead && FI.ahead();
    return (info.h >= 2000 ? '4K' : info.h + 'p') + (info.kbps ? ' · ' + (info.kbps / 1000).toFixed(1) + ' Mbit/s' : '') + (a && a.secs > 6 ? ' · ' + T('{0} s ahead', a.secs) : '');
  }
  function renderLiveTv(t) {
    var on = t.id === 'livetv', av = on && FI && FI.mode() === 'avplay', gs, g, chans, groupsCol, c, msg, hint, showBanner, wait, status, shown, recUrls = {};
    if (!ltEl) return;
    document.documentElement.classList.toggle('ltv-av', av);
    ltEl.className = 'ltv' + (on ? ' is-on' : '') + (av ? ' is-av' : '') + (on && lt.panel ? ' has-panel' : '') + (on && lt.grid ? ' has-grid' : '') + (on && lt.pick ? ' has-pick' : '') + (on && lt.find ? ' has-find' : '');
    ltEl.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (!on) { if (ltAlertEl && ltAlertEl._on) ltRenderAlert(); if (ltSleepEl && ltSleepEl._on) ltRenderSleep(); if (ltFindEl && ltFindEl._on) ltRenderFind(); return; }
    if (lt.back) ltReturn();
    c = lt.now >= 0 ? FI.channel(lt.now) : null;
    /* A recording that plays from the drive (Recordings) has its own banner and bar. */
    wait = lt.recPlay ? lt.recPlay.st === 'loading' || lt.recPlay.st === 'buffering' : lt.st === 'loading' || lt.st === 'buffering' || lt.st === 'reading';
    msg = lt.recPlay ? '' : lt.st === 'failed' && !c ? livetvErrText(lt.why) + ' ' + T('OK tries again.')
      : lt.st === 'error' ? T('This channel does not play right now.') + (lt.why ? ' (' + lt.why + ')' : '') : lt.st === 'ended' ? T('The broadcast stopped.') : '';
    /* Paused: no box over the picture; the bar above the banner says it (ltShiftBar). */
    status = (lt.recPlay ? lt.recPlay.paused : lt.paused) ? ''
      : wait ? ltSpinner(lt.st === 'reading' ? T('Reading the playlist…') : ltWaitText())
      : msg ? '<p>' + esc(msg) + '</p>' : '';
    setHTML(ltStatus, status);
    ltRenderRadio(c, !!c && !lt.recPlay && lt.radio && lt.st !== 'error' && lt.st !== 'ended');
    ltStatus.className = 'ltv-status' + (status ? ' is-on' : '') + (wait && !lt.paused ? ' is-wait' : '');
    showBanner = lt.recPlay ? !lt.pick && (Date.now() < lt.banner || lt.recPlay.st !== 'playing' || lt.recPlay.paused) : !!c && !lt.panel && !lt.grid && (Date.now() < lt.banner || lt.st !== 'playing' || !!lt.paused);
    /* The banner is one card: the channel and its programme on top; under them, in a row that is
       always there (so nothing moves when it fills), the timeline when there is one and the chips on
       the right; what the recorder reports in a panel of its own above (0.80.13). */
    setHTML(ltBannerEl, lt.recPlay ? ltRecBanner() : c ? '<div class="ltv-bmain"><span class="ltv-bnum">' + esc(String(ltNum(c))) + '</span>' + ltLogo(c) + '<span class="ltv-bcopy"><b>' + esc(c.name) + (FI.isFav(c.n) ? LT_ICON.star : '') + '</b><i>' + esc((ltGroups()[lt.pg] || {}).name || '')
      + '</i></span>' + ltProgBlock(c.n) + '</div>'
      + '<div class="ltv-bfoot">' + (ltShiftBar() || '<span class="ltv-bgap"></span>')
      + '<span class="ltv-bmeta">' + (ltMoreAudio() ? '<span class="ltv-q is-audio">' + LT_ICON.audio + esc(ltAudioNow()) + '</span>' : '') + (lt.info ? '<span class="ltv-q">' + esc(ltQuality(lt.info)) + '</span>' : '') + (FI.stalls() ? '<span class="ltv-q is-warn">' + esc(T(FI.stalls() === 1 ? '{0} stall' : '{0} stalls', FI.stalls())) + '</span>' : '') + ltRecChip() + '</span></div>' + ltStats() : '');
    ltBannerEl.className = 'ltv-banner' + (c && !lt.recPlay ? ' is-chan' : '') + (showBanner ? ' is-on' : '');
    ltEl.classList.toggle('has-banner', !!showBanner);
    if (!showBanner) { lt.statsOpen = false; lt.statsShut = 0; }
    ltEl.classList.toggle('has-stats', !!showBanner && !!ltBannerEl.querySelector('.ltv-stats'));
    ltClockShow(showBanner || !!lt.grid);

    if (lt.panel && FI.ready() && !lt.grid) {
      gs = ltGroups(); lt.g = clamp(lt.g, 0, gs.length - 1); g = gs[lt.g]; lt.i = clamp(lt.i, 0, Math.max(0, g.list.length - 1));
      /* The tabs' row also holds Search (and Recordings), so it is there with one group too. */
      groupsCol = true;
      if (lt.col === 'recbtn' && !recOn()) lt.col = 'channels';
      ltPanel.className = 'ltv-panel' + (groupsCol ? ' has-groups' : '') + (recOn() ? ' has-recbtn' : '') + ' at-' + lt.col + (lt.menu ? ' has-menu' : '');
      ltGroupsEl.hidden = !groupsCol;
      ltRecButton();
      ltFindButton();
      if (groupsCol) ltTabs(gs);
      chans = ltColumn(ltChansEl);
      setHTML(chans.head, esc(g.name) + '<span>' + esc(g.list.length ? T('{0} of {1}', lt.i + 1, g.list.length) : '') + '</span>');
      shown = []; recUrls = ltRecUrls();
      ltWindow(chans, g.list.length, lt.i, function (i) {
        var ch = FI.channel(g.list[i]), down = ltDownLine(ch), prog = down ? '' : ltProgLine(ch.n);
        shown.push(ch.n);
        return '<div class="ltv-row' + (ch.n === lt.now ? ' is-now' : '') + (prog || down ? ' has-prog' : '') + (down ? ' is-down' : '') + (lt.multi ? ' is-picking' + (lt.multi.sel[ch.n] ? ' is-picked' : '') : '') + '" data-z="ltch" data-i="' + i + '" data-n="' + ch.n + '" data-action="livetv.channel.' + ch.n + '">' + (lt.multi ? '<span class="ltv-pickbox">' + (lt.multi.sel[ch.n] ? LT_ICON.tick : '') + '</span>' : '') + '<span class="ltv-num">' + esc(String(ltNum(ch))) + '</span>' + ltLogo(ch)
          + '<span class="ltv-copy"><span class="ltv-name">' + esc(ch.name) + '</span>' + (down ? '<span class="ltv-prog is-down">' + esc(down) + '</span>' : prog ? '<span class="ltv-prog">' + prog + '</span>' : '') + '</span>'
          + ltDownMark(ch) + (FI.isFav(ch.n) ? '<span class="ltv-mark is-fav">' + LT_ICON.star + '</span>' : '') + (FI.isHidden(ch.n) ? '<span class="ltv-mark">' + LT_ICON.hidden + '</span>' : '') + (recUrls[ch.url] ? '<span class="ltv-recdot" title="' + esc(T('Recording')) + '"></span>' : '') + (ch.n === lt.now ? '<span class="ltv-live"></span>' : '') + '</div>';
      });
      ltCheckShown(shown, g.list[lt.i]);
    }
    ltRenderMulti();
    ltRenderMenu(gs, groupsCol);
    ltRenderGrid();
    ltRenderPick();
    ltRenderFind();
    ltRenderAlert();
    ltRenderSleep();
    hint = lt.recPlay ? (!showBanner ? '' : '<span><span class="remote-key">◀ ▶</span>' + esc(T('Seek (again: faster)')) + '</span><span><span class="remote-key">▲ ▼</span>' + esc(T('5 minutes')) + '</span><span><span class="remote-key">▶ ❚❚</span>' + esc(T(lt.recPlay.paused ? 'Go on' : 'Pause')) + '</span>' + (ltMoreAudio() ? '<span><span class="remote-key">OK</span>' + esc(T('Sound track')) + '</span>' : '') + '<span><span class="remote-key">BACK</span>' + esc(T('Recordings')) + '</span>')
      : lt.find && !lt.pick ? ltFindHint()
      : lt.pick && (lt.pick.kind === 'prog' || lt.pick.kind === 'recact') ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Apply')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Back')) + '</span>'
      : lt.pick && lt.pick.kind === 'recs' ? '<span><span class="remote-key">◀ ▶</span>' + esc(T('Categories')) + '</span>' + (lt.pick.opts.length ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Options')) + '</span>' + ((lt.pick.opts[lt.pick.i] || {}).kind === 'done' ? '<span><span class="remote-key">▶ ❚❚</span>' + esc(T('Play')) + '</span>' : '') : '') + '<span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>'
      : lt.grid && lt.grid.desc ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Scroll')) + '</span><span><span class="remote-key">◀ ▶</span>' + esc(T('Programmes')) + '</span><span><span class="remote-key">OK</span>' + esc(ltGridOk(true)) + '</span>' + ltRedHint() + '<span><span class="remote-key">BACK</span>' + esc(T('Back')) + '</span>'
      : lt.grid ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">◀ ▶</span>' + esc(T('Programmes')) + '</span><span><span class="remote-key">OK</span>' + esc(ltGridOk()) + '</span><span><span class="remote-key">OK</span>' + esc(T('Held: about the programme')) + '</span>' + ltRedHint() + '<span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>'
      : lt.pick ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span>' + (lt.pick.kind ? '' : '<span><span class="remote-key">◀ ▶</span>' + esc(T('Letters')) + '</span>') + '<span><span class="remote-key">OK</span>' + esc(T('Apply')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>'
      : lt.menu ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Apply')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>'
      : lt.panel && lt.multi && lt.multi.at >= 0 ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Apply')) + '</span><span><span class="remote-key">◀</span>' + esc(T('Channels')) + '</span>'
      : lt.panel && lt.multi ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Select')) + '</span><span><span class="remote-key">▶</span>' + esc(T('What to do')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Done')) + '</span>'
      : lt.panel && lt.moving ? '<span><span class="remote-key">◀ ▶</span>' + esc(T('Move the group')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Done')) + '</span>'
      : lt.panel && lt.col === 'findbtn' ? '<span><span class="remote-key">OK</span>' + esc(T('Search channels and programmes')) + '</span><span><span class="remote-key">▼</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">BACK</span>' + esc(T(lt.now >= 0 ? 'Close the list' : 'Home')) + '</span>'
      : lt.panel && lt.col === 'recbtn' ? '<span><span class="remote-key">OK</span>' + esc(T('Open Recordings')) + '</span>' + '<span><span class="remote-key">◀</span>' + esc(T('Search')) + '</span>' + '<span><span class="remote-key">▼</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">BACK</span>' + esc(T(lt.now >= 0 ? 'Close the list' : 'Home')) + '</span>'
      : lt.panel && lt.col === 'tabs' ? '<span><span class="remote-key">◀ ▶</span>' + esc(T('Groups')) + '</span>' + '<span><span class="remote-key">OK</span>' + esc(T('Group options')) + '</span>' + '<span><span class="remote-key">▼</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">GUIDE</span>' + esc(T('Programme table')) + '</span><span><span class="remote-key">BACK</span>' + esc(T(lt.now >= 0 ? 'Close the list' : 'Home')) + '</span>'
      : lt.panel ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Channels')) + '</span>' + (ltGroups().length > 1 ? '<span><span class="remote-key">◀</span>' + esc(T('Groups')) + '</span>' : '') + '<span><span class="remote-key">▶</span>' + esc(T('Options')) + '</span>'
        + '<span><span class="remote-key">OK</span>' + esc(T('Watch')) + '</span><span><span class="remote-key">GUIDE</span>' + esc(T('Programme table')) + '</span>' + ltRedHint() + '<span><span class="remote-key">BACK</span>' + esc(T(lt.now >= 0 ? 'Close the list' : 'Home')) + '</span>'
      /* Playing from the recording, the hints go with the banner (▼ brings both back). */
      : lt.shifted ? (!showBanner ? '' : '<span><span class="remote-key">◀ ▶</span>' + esc(T('10 seconds')) + '</span><span data-drop="2"><span class="remote-key">▼</span>' + esc(T(lt.statsOpen ? 'Fewer details' : 'Details')) + '</span><span><span class="remote-key">▶ ❚❚</span>' + esc(T(lt.paused ? 'Go on' : 'Pause')) + '</span><span><span class="remote-key">▲</span>' + esc(T('Live')) + '</span><span data-drop="1"><span class="remote-key">OK</span>' + esc(T('Channel list')) + '</span>' + ltRedHint() + '<span><span class="remote-key">BACK</span>' + esc(T('Home')) + '</span>')
      : lt.paused ? '<span><span class="remote-key">▶ ❚❚</span>' + esc(T('Go on')) + '</span>' + (ltCanShift() ? '<span><span class="remote-key">◀ ▶</span>' + esc(T('10 seconds')) + '</span>' : '') + ltRedHint() + '<span><span class="remote-key">BACK</span>' + esc(T('Home')) + '</span>'
      : showBanner ? '<span data-drop="1"><span class="remote-key">CH ±</span>' + esc(T('Channels')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Channel list')) + '</span><span><span class="remote-key">GUIDE</span>' + esc(T('Programme table')) + '</span>' + (ltMoreAudio() ? '<span data-drop="2"><span class="remote-key">▶</span>' + esc(T('Sound track')) + '</span>' : '') + '<span><span class="remote-key">❚❚</span>' + esc(T('Pause')) + '</span>' + (ltCanShift() ? '<span data-drop="3"><span class="remote-key">◀</span>' + esc(T('10 seconds back')) + '</span>' : '') + ltRedHint() + (ltPrev() >= 0 ? '<span class="is-name"><span class="remote-key">BACK</span><span class="ltv-hname">' + esc(FI.channel(ltPrev()).name) + '</span></span><span><span class="remote-key">2× BACK</span>' + esc(T('Home')) + '</span>' : '<span><span class="remote-key">BACK</span>' + esc(T('Home')) + '</span>')
      : lt.st === 'failed' || lt.st === 'reading' ? '<span><span class="remote-key">BACK</span>' + esc(T('Home')) + '</span>' : '';
    setHTML(ltHint, hint);
    ltHint.className = 'ltv-hint' + (hint ? ' is-on' : '');
    ltFitHints(hint);
    if (ltNoteEl) { setHTML(ltNoteEl, esc(lt.note || '')); ltNoteEl.className = 'ltv-note' + (lt.note ? ' is-on' : ''); }
  }
  /* Recordings' own button, after Search at the left end of the row (◀ from the first tab, ▶ from
     Search). */
  function ltRecButton() {
    var n = recOn() ? REC.count() : 0, live = recOn() && REC.list().some(function (o) { return o.kind === 'rec'; });
    if (!recOn()) { if (ltRecBtnEl) ltRecBtnEl.className = 'ltv-recbtn'; return; }
    if (!ltRecBtnEl) { ltRecBtnEl = document.createElement('span'); ltRecBtnEl.setAttribute('data-z', 'ltrecbtn'); ltRecBtnEl.setAttribute('data-action', 'livetv.recordings'); ltPanel.appendChild(ltRecBtnEl); }
    ltRecBtnEl.className = 'ltv-recbtn is-on' + (lt.col === 'recbtn' ? ' is-focus' : '') + (live ? ' is-live' : '');
    setHTML(ltRecBtnEl, LT_ICON.rec + '<b class="ltv-name">' + esc(T('Recordings')) + '</b>' + (n ? '<i class="ltv-count">' + n + '</i>' : ''));
  }
  /* Beside the focused channel row. */
  /* ---------- several channels at once ----------
     From a channel's options, Select several…: OK (a tap on the phone) picks channels or lets them go, and
     a card beside the list (a bar under it on the phone) hides (or shows) them, makes them favourites (or
     not) or puts them in a group of one's own; Done or Back leaves it. */
  var ltMultiEl = null;
  function ltMultiList() { var out = [], n; for (n in lt.multi.sel) if (lt.multi.sel.hasOwnProperty(n) && FI.channel(+n)) out.push(+n); return out; }
  function ltMultiToggle(i) {
    var g = ltGroups()[lt.g], n = g && g.list[i];
    if (n === undefined) return;
    if (lt.multi.sel[n]) delete lt.multi.sel[n]; else lt.multi.sel[n] = 1;
  }
  function ltMultiDo(i) {
    var ns = ltMultiList(), gs = ltGroups(), kg = (gs[lt.g] || {}).key, kp = (gs[lt.pg] || {}).key, all;
    if (i === 3 || !ns.length) { lt.multi = null; return; }
    if (i === 2) { lt.multi = null; lt.pick = { n: ns[0], ns: ns, kind: 'sets', opts: ltSetOpts(), i: 0 }; return; }
    all = ns.every(function (n) { return i ? FI.isFav(n) : FI.isHidden(n); });
    ns.forEach(function (n) { if ((i ? FI.isFav(n) : FI.isHidden(n)) === all) { if (i) FI.toggleFav(n); else FI.toggleHidden(n); } });
    lt.multi = null; ltCache.at = -1; gs = ltGroups();
    lt.g = ltGroupAt(kg); if (lt.g < 0) lt.g = ltAll();
    lt.pg = ltGroupAt(kp); if (lt.pg < 0) lt.pg = ltAll();
    lt.i = clamp(lt.i, 0, Math.max(0, gs[lt.g].list.length - 1)); lt.ly = null;
    ltNote(T(i ? (all ? '{0} channels are no longer favourites' : '{0} channels are favourites') : (all ? '{0} channels are in the list again' : '{0} channels are hidden'), ns.length));
  }
  function ltRenderMulti() {
    var on = top().id === 'livetv' && lt.multi && lt.panel && !lt.grid && !lt.pick && !lt.find, ns, hid, fav;
    if (!lt.panel || lt.grid) lt.multi = null;
    if (!ltMultiEl) { ltMultiEl = document.createElement('div'); ltMultiEl.className = 'ltv-multi'; ltEl.appendChild(ltMultiEl); }
    if (!on) { if (ltMultiEl._on) { ltMultiEl._on = false; ltMultiEl.className = 'ltv-multi'; setHTML(ltMultiEl, ''); } return; }
    ns = ltMultiList();
    hid = ns.length && ns.every(function (n) { return FI.isHidden(n); }); fav = ns.length && ns.every(function (n) { return FI.isFav(n); });
    setHTML(ltMultiEl, '<p class="ltv-multi-count">' + esc(ns.length ? T(ns.length === 1 ? '{0} channel selected' : '{0} channels selected', ns.length) : T('Tap the channels to select them')) + '</p><div class="ltv-multi-acts">'
      + [hid ? 'Show again' : 'Hide', fav ? 'Not favourite' : 'Favourite', 'Add to a group…', 'Done'].map(function (l, i) {
        return '<span class="ltv-multi-btn' + (i === 3 ? ' is-done' : '') + (i < 3 && !ns.length ? ' is-off' : '') + (lt.multi.at === i ? ' is-focus' : '') + '" data-z="ltmulti" data-i="' + i + '" data-action="livetv.multi.' + i + '">' + (i === 0 ? (hid ? LT_ICON.play : LT_ICON.hidden) : i === 1 ? LT_ICON.star : i === 2 ? LT_ICON.plus || '' : LT_ICON.tick) + '<b>' + esc(T(l)) + '</b></span>';
      }).join('') + '</div>');
    ltMultiEl._on = true; ltMultiEl.className = 'ltv-multi is-on';
  }
  /* The group tabs in one row; the row slides so the chosen tab stays in view. */
  function ltTabs(gs) {
    var row, sel, x, w, view, x0 = recOn() && ltRecBtnEl && ltRecBtnEl.offsetWidth ? ltRecBtnEl.offsetLeft + ltRecBtnEl.offsetWidth + 22 : ltL() + 60 + 22;
    /* The groups start after Search and Recordings and reach the panel's right edge. */
    ltGroupsEl.style.marginLeft = (x0 - ltL()) + 'px'; ltGroupsEl.style.width = (Math.min(1500, stageW - 40) - x0) + 'px';
    setHTML(ltGroupsEl, '<div class="ltv-tabview"><div class="ltv-tabrow">' + gs.map(function (g, i) {
      return '<span class="ltv-tab' + (i === lt.g ? ' is-sel' : '') + (i === lt.g && lt.col === 'tabs' ? ' is-focus' : '') + (i === lt.pg && lt.now >= 0 ? ' is-now' : '') + (g.key === 'fav' ? ' is-fav' : '') + (i === lt.g && lt.moving ? ' is-moving' : '') + '" data-z="ltgroup" data-i="' + i + '" data-action="livetv.group.' + i + '">'
        + (g.key === 'fav' ? LT_ICON.star : g.key === 'hidden' ? LT_ICON.hidden : g.key === 'down' ? '<span class="ltv-mark is-down">!</span>' : '') + (i === lt.g && lt.moving ? '<span class="ltv-arrow">◀</span>' : '') + '<b class="ltv-name">' + esc(g.name) + '</b><i class="ltv-count">' + g.list.length + '</i>' + (i === lt.g && lt.moving ? '<span class="ltv-arrow">▶</span>' : '') + '</span>';
    }).join('') + '</div></div>');
    row = ltTabRow(); sel = row && row.children[lt.g];
    if (!sel) return;
    /* The phone app: the row scrolls by touch, as the phone does it (mobile.js: no edges faded, no arrows);
       where it was is kept when the row is drawn again, and a group chosen comes into sight. */
    if (LIVE_ONLY) {
      view = row.parentNode;
      if (!ltGroupsEl._heard) { ltGroupsEl._heard = true; ltGroupsEl.addEventListener('scroll', function (e) { if (e.target && e.target.classList && e.target.classList.contains('ltv-tabview')) lt.tabScroll = e.target.scrollLeft; }, true); }
      view.scrollLeft = lt.tabScroll || 0;
      if (lt.tabSeen !== lt.g + '|' + gs.length) {
        lt.tabSeen = lt.g + '|' + gs.length;
        x = sel.offsetLeft; w = sel.offsetWidth;
        if (x < view.scrollLeft + 16) view.scrollLeft = Math.max(0, x - 16);
        else if (x + w > view.scrollLeft + view.clientWidth - 16) view.scrollLeft = x + w - view.clientWidth + 16;
        lt.tabScroll = view.scrollLeft;
      }
      row.style.transform = ''; ltGroupsEl.className = 'ltv-tabs';
      return;
    }
    /* Positions inside the row; the focused tab keeps clear of the faded edges (130 px), and the row
       stops where its ends are. */
    x = sel.offsetLeft; w = sel.offsetWidth; view = row.parentNode.clientWidth || 1100;
    lt.tabX = clamp(lt.tabX || 0, Math.max(0, x + w - view + 130), Math.max(0, x - 130));
    lt.tabX = clamp(lt.tabX, 0, Math.max(0, row.scrollWidth - view));
    row.style.transform = 'translate3d(' + (-lt.tabX) + 'px,0,0)';
    /* More tabs out of sight: the edge fades and an arrow says which way (0.80.39). */
    ltGroupsEl.className = 'ltv-tabs' + (lt.tabX > 0 ? ' has-before' : '') + (row.scrollWidth - lt.tabX > view + 1 ? ' has-after' : '');
  }
  function ltTabRow() { var v = ltGroupsEl && ltGroupsEl.firstChild; return v && v.firstChild; }
  function ltRenderMenu(gs, groupsCol) {
    var g, n, first, items;
    if (!ltMenuEl) return;
    if (!lt.menu || !lt.panel || !gs) { ltMenuEl.className = 'ltv-menu'; setHTML(ltMenuEl, ''); return; }
    g = gs[lt.g]; n = g.list[lt.i];
    if (lt.menu.tab) {
      items = ltTabItems();
      first = ltTabRow() && ltTabRow().children[lt.g];
      ltMenuEl.style.top = (56 + 60 + 14) + 'px';
      ltMenuEl.style.left = clamp(ltGroupsEl.offsetLeft + ltGroupsEl.firstChild.offsetLeft + (first ? first.offsetLeft : 0) - (lt.tabX || 0), 96, Math.max(96, stageW - 96 - 640)) + 'px';
    } else {
    first = clamp(lt.i - Math.floor(LT_ROWS / 2), 0, Math.max(0, g.list.length - LT_ROWS));
    items = ltMenuItems(n);
    /* Beside the focused row, kept above the hints at the bottom. */
    ltMenuEl.style.top = Math.min(56 + (groupsCol ? 72 : 0) + 52 + (LIVE_ONLY && lt.ly !== null && lt.ly !== undefined ? lt.i * LT_PITCH - lt.ly : (lt.i - first) * 74), stageH - 120 - (items.length * 62 + 20)) + 'px';
    /* Beside the list; on a narrower stage (a phone held upright) over its right side. */
    ltMenuEl.style.left = Math.max(16, Math.min(96 + 860 + 20, stageW - Math.min(640, stageW - 32) - 32)) + 'px';
    }
    lt.menu.i = clamp(lt.menu.i, 0, items.length - 1);
    ltMenuEl._top = parseInt(ltMenuEl.style.top, 10) || 0;
    setHTML(ltMenuEl, items.map(function (it, i) {
      return '<div class="ltv-mi' + (i === lt.menu.i ? ' is-focus' : '') + '" data-z="ltmenu" data-i="' + i + '" data-action="livetv.menu.' + it.id + '">' + (it.id === 'fav' ? LT_ICON.star : it.id === 'sleep' ? LT_ICON.moon : LT_ICON[it.id] || LT_ICON.hidden) + '<span>' + esc(it.label) + '</span>' + (it.value ? '<em class="ltv-mv">' + esc(it.value) + '</em>' : '') + '</div>';
    }).join(''));
    ltMenuEl.className = 'ltv-menu is-on';
    /* A long item takes two lines: kept above the hints by its real height. */
    if (!lt.menu.tab && ltMenuEl.offsetHeight) ltMenuEl.style.top = Math.max(56, Math.min(ltMenuEl._top, stageH - 120 - ltMenuEl.offsetHeight)) + 'px';
  }
  function ltRenderPick() {
    var p = lt.pick, c, first, html = '', i, o, cur;
    if (!ltPickEl) return;
    if (!p) { if (ltPickEl._on) { ltPickEl._on = false; ltPickEl.className = 'ltv-pick'; setHTML(ltPickEl, ''); } return; }
    if (p.kind === 'logo') { ltRenderLogoPick(p); return; }
    if (p.kind === 'sets') { ltRenderSetPick(p); return; }
    if (p.kind === 'audio') { ltRenderAudioPick(p); return; }
    if (p.kind === 'prog' || p.kind === 'recs' || p.kind === 'recact') {
      if (p.kind === 'prog') ltRenderProgOpts(p); else if (p.kind === 'recs') ltRenderRecs(p); else ltRenderRecAct(p);
      ltPickEl._on = true; ltPickEl.className = 'ltv-pick is-on' + (p.kind === 'prog' ? ' is-top' : p.kind === 'recs' || p.kind === 'recact' ? ' is-full' : '');
      if (LIVE_ONLY && p.kind === 'recs') ltRecsSlide(0);
      return;
    }
    c = FI.channel(p.n); cur = FI.pairedGuide(p.n);
    p.i = clamp(p.i, 0, p.opts.length - 1);
    /* The phone app: all of them, in a list that scrolls by touch (mobile.js). */
    first = LIVE_ONLY ? 0 : clamp(p.i - Math.floor(PICK_ROWS / 2), 0, Math.max(0, p.opts.length - PICK_ROWS));
    for (i = first; i < (LIVE_ONLY ? p.opts.length : Math.min(p.opts.length, first + PICK_ROWS)); i++) {
      o = p.opts[i];
      html += '<div class="ltp-row' + (i === p.i ? ' is-focus' : '') + (i === 2 && o.sug ? ' is-first-sug' : '') + (o.sug ? ' is-sug' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.pick.' + i + '"><span class="ltp-tick">' + (o.id === cur ? LT_ICON.tick : '') + '</span>'
        + '<b>' + esc(o.name) + '</b>' + (o.note ? '<i>' + esc(o.note) + '</i>' : '') + '</div>';
    }
    setHTML(ltPickEl, '<div class="ltp-card"><div class="ltp-head">' + ltLogo(c) + '<div><p>' + esc(T('Programme guide for this channel')) + '</p><h2>' + esc(c.name) + '</h2></div>'
      + '<span class="ltp-count">' + esc(T('{0} of {1}', p.i + 1, p.opts.length)) + '</span></div>'
      + (p.opts.length <= 2 ? '<p class="ltp-empty">' + esc(T(FI.guide().state === 'loading' ? 'The programme guide is still being read.' : 'The programme guide lists no channels.')) + '</p>' : '')
      + '<div class="ltp-list">' + html + '</div>' + (p.opts.length > 2 && p.opts[2].sug ? '<p class="ltp-note">' + esc(T('Likely matches come first, then every channel of the guide by name.')) + '</p>' : '') + '</div>');
    ltPickEl._on = true;
    ltPickEl.className = 'ltv-pick is-on';
  }
  function ltRenderSetPick(p) {
    var c = FI.channel(p.n), first, html = '', i, o;
    p.i = clamp(p.i, 0, p.opts.length - 1);
    /* The phone app: all of them, in a list that scrolls by touch (mobile.js). */
    first = LIVE_ONLY ? 0 : clamp(p.i - Math.floor(PICK_ROWS / 2), 0, Math.max(0, p.opts.length - PICK_ROWS));
    for (i = first; i < (LIVE_ONLY ? p.opts.length : Math.min(p.opts.length, first + PICK_ROWS)); i++) {
      o = p.opts[i];
      html += '<div class="ltp-row' + (i === p.i ? ' is-focus' : '') + (o.id === '+' ? ' is-new' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.pick.' + i + '"><span class="ltp-tick">' + (o.id !== '+' && (p.ns ? p.ns.every(function (n) { return FI.inSet(o.id, n); }) : FI.inSet(o.id, p.n)) ? LT_ICON.tick : o.id === '+' ? LT_ICON.plus : '') + '</span>'
        + '<b>' + esc(o.name) + '</b>' + (o.note ? '<i>' + esc(o.note) + '</i>' : '') + '</div>';
    }
    setHTML(ltPickEl, '<div class="ltp-card"><div class="ltp-head">' + ltLogo(c) + '<div><p>' + esc(T('Groups of your own')) + '</p><h2>' + esc(p.ns && p.ns.length > 1 ? T('{0} channels', p.ns.length) : c.name) + '</h2></div></div>'
      + '<div class="ltp-list">' + html + '</div><p class="ltp-note">' + esc(T('OK puts the channel in a group or takes it out; it stays in its own group too.')) + '</p></div>');
    ltPickEl._on = true;
    ltPickEl.className = 'ltv-pick is-on';
  }
  /* Each choice with its logo, as the channel list would show it. */
  function ltRenderLogoPick(p) {
    var c = FI.channel(p.n), cur = FI.logo(p.n), first, html = '', i, o, auto;
    p.i = clamp(p.i, 0, p.opts.length - 1);
    /* The phone app: all of them, in a list that scrolls by touch (mobile.js). */
    first = LIVE_ONLY ? 0 : clamp(p.i - Math.floor(LOGO_ROWS / 2), 0, Math.max(0, p.opts.length - LOGO_ROWS));
    auto = (window.FrameLogoBook ? FrameLogoBook.find(c) : '') || c.logo || FI.found(p.n) || '';
    for (i = first; i < (LIVE_ONLY ? p.opts.length : Math.min(p.opts.length, first + LOGO_ROWS)); i++) {
      o = p.opts[i];
      html += '<div class="ltp-row is-logo' + (i === p.i ? ' is-focus' : '') + '" data-z="ltpick" data-i="' + i + '" data-action="livetv.pick.' + i + '"><span class="ltp-tick">' + (o.id === cur ? LT_ICON.tick : '') + '</span>'
        + ltTile(o.id === '-' ? '' : o.id || auto, '', c) + '<b>' + esc(o.name) + '</b>' + (o.note ? '<i>' + esc(o.note) + '</i>' : '') + '</div>';
    }
    setHTML(ltPickEl, '<div class="ltp-card is-logos"><div class="ltp-head">' + ltLogo(c) + '<div><p>' + esc(T('Logo for this channel')) + '</p><h2>' + esc(c.name) + '</h2></div>'
      + '<span class="ltp-count">' + esc(T('{0} of {1}', p.i + 1, p.opts.length)) + '</span></div><div class="ltp-list">' + html + '</div>'
      + (p.more ? '<p class="ltp-note is-more">' + esc(T(p.more === 'loading' ? 'Looking in the open database for similar names…' : p.more === 'none' ? 'The open database has no channel with a similar name.' : 'The open database could not be read.')) + '</p>' : '')
      + '<p class="ltp-note">' + esc(T('Logos are trademarks of their channels; HomeDeck only shows them.')) + '</p></div>');
    ltPickEl._on = true;
    ltPickEl.className = 'ltv-pick is-on';
  }
  function ltGridX(t, start) { return Math.round((t - start) / GRID_SPAN * GRID_W); }
  function ltDayName(t) {
    var d = new Date(t), today = new Date(), diff;
    today.setHours(0, 0, 0, 0);
    diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86400000);
    return diff === 0 ? T('Today') : diff === 1 ? T('Tomorrow') : diff === -1 ? T('Yesterday') : (WEEKDAYS[S.c.lang] || WEEKDAYS.en)[d.getDay()];
  }
  /* IMDb and Metacritic scores of the programme in focus (assets/ratings.js), asked for once the focus
     rests on it, so moving along the guide asks for nothing. */
  var ltRateTimer = 0, ltRateFor = null;
  function ltScores(p) {
    var r, out = '';
    if (!FR || !p) return '';
    r = FR.of(p);
    if (!r && ltRateFor !== p) {
      ltRateFor = p; clearTimeout(ltRateTimer);
      ltRateTimer = setTimeout(function () { if (lt.grid && ltRateFor === p && !FR.want(p)) ltRateFor = null; }, 700);
    }
    if (!r || r.wait || r.none) return '';
    if (r.imdb) out += '<span class="ltg-score is-imdb"><b>IMDb</b>' + esc(r.imdb) + '</span>';
    if (r.meta) out += '<span class="ltg-score is-meta is-' + (+r.meta >= 61 ? 'good' : +r.meta >= 40 ? 'mixed' : 'bad') + '"><b>Metacritic</b>' + esc(r.meta) + '</span>';
    return out;
  }
  /* A film's year (0.80.26): the guide's, when it gives one and the programme is not an episode, or else
     OMDb's, when it found the film. */
  function ltYear(p) {
    var r;
    if (!p) return '';
    if (p.y && !p.x) return String(p.y);
    r = FR && FR.of(p);
    return r && r.year && !p.x ? r.year : '';
  }
  function ltTitleHtml(p, none) { var y = ltYear(p); return p ? esc(p.t) + (y ? ' <span class="ltg-year">' + esc(y) + '</span>' : '') : esc(none); }
  if (FR) FR.onChange(function () { if (lt.grid) ltRenderGrid(); if ((top().id === 'settings' || top().id === 'appearance') && top().group === 'livetv') render(); });
  var LTG_PITCH = 78, LTG_MOB_HEAD = 352;
  function ltGridRows() { return LIVE_ONLY ? Math.max(4, Math.floor((stageH - LTG_MOB_HEAD - 52 - 60) / LTG_PITCH)) : LTG_ROWS; }
  function ltRenderGrid() {
    var gr = lt.grid, list, first, html, i, x, n, ch, progs, focus, end, now = Date.now(), info, cellId, shown = [], mob = null;
    if (!ltGridEl) return;
    if (!gr) { if (ltGridEl._on) { ltGridEl._on = false; ltGridEl.className = 'ltv-grid'; setHTML(ltGridEl, ''); } return; }
    list = ltGridList();
    gr.row = clamp(gr.row, 0, Math.max(0, list.length - 1));
    end = gr.start + GRID_SPAN;
    first = clamp(gr.row - Math.floor(LTG_ROWS / 2), 0, Math.max(0, list.length - LTG_ROWS));
    /* The phone app: as many rows as the screen holds, scrolled by the finger (gr.ly, stage pixels; null:
       around the focused row); no programme picked out but the one being watched (a long press shows one
       whole). */
    if (LIVE_ONLY) {
      mob = { n: ltGridRows() }; mob.view = mob.n * LTG_PITCH - 6;
      if (gr.ly === null || gr.ly === undefined) gr.ly = clamp(gr.row - Math.floor(mob.n / 2), 0, Math.max(0, list.length - mob.n)) * LTG_PITCH;
      gr.ly = clamp(gr.ly, 0, Math.max(0, list.length * LTG_PITCH - 6 - mob.view));
      first = Math.floor(gr.ly / LTG_PITCH);
    }
    focus = ltGridAt(list[gr.row], gr.t);
    ch = FI.channel(list[gr.row]);
    gr.cells = {};
    info = '<div class="ltg-info">' + ltLogo(ch) + '<div class="ltg-copy"><p class="ltg-when">' + esc(ch.name) + (focus ? ' · ' + esc(ltDayName(focus.s)) + ' ' + esc(ltClock(focus.s) + '–' + ltClock(focus.e)) : '') + (focus && focus.s <= now && focus.e > now ? '<span class="ltg-live">' + esc(T('Now')) + '</span>' : '')
      + (FI.down(ch.url) ? '<span class="ltg-live is-down">' + esc(ltDownLine(ch)) + '</span>' : '')
      + (focus && FI.reminded(list[gr.row], focus.s) ? '<span class="ltg-live is-remind">' + LT_ICON.bell + esc(T('Reminder')) + '</span>' : '')
      + (focus && REC && REC.planned(ch.url, focus.s) ? '<span class="ltg-live is-rec">' + LT_ICON.rec + esc(T(REC.seriesOf(ch.url, focus.t) ? 'Recorded (series)' : 'Recorded')) + '</span>' : '') + ltScores(focus) + '</p>'
      + '<h2>' + ltTitleHtml(focus, FI.hasGuide(list[gr.row]) ? T('No programme in the guide for this time') : T('No programme guide for this channel')) + '</h2>'
      + (focus && focus.d ? '<p class="ltg-desc">' + esc(focus.d) + '</p>' : '') + '</div></div>';
    html = info + '<div class="ltg-head"' + (mob ? ' style="top:' + LTG_MOB_HEAD + 'px"' : '') + '><span class="ltg-day">' + esc(ltDayName(gr.start)) + '</span><div class="ltg-ticks"' + (mob ? ' style="width:' + GRID_W + 'px"' : '') + '>';
    for (x = gr.start; x < end; x += GRID_STEP) html += '<span style="left:' + ltGridX(x, gr.start) + 'px">' + esc(ltClock(x)) + '</span>';
    html += '</div></div><div class="ltg-rows"' + (mob ? ' style="top:' + (LTG_MOB_HEAD + 52) + 'px;height:' + mob.view + 'px;overflow:hidden"' : '') + '>';
    if (mob) { mob.a = Math.max(0, first - LT_BUF); mob.b = Math.min(list.length, first + mob.n + 1 + LT_BUF); html += '<div class="ltg-slide" style="display:flex;flex-direction:column;gap:6px;will-change:transform;transform:translate3d(0,' + (-(gr.ly - mob.a * LTG_PITCH)) + 'px,0)">'; }
    for (i = mob ? mob.a : first; i < (mob ? mob.b : Math.min(list.length, first + LTG_ROWS)); i++) {
      n = list[i]; ch = FI.channel(n);
      progs = FI.schedule(n, gr.start, end);
      shown.push(n);
      html += '<div class="ltg-row' + (i === gr.row ? ' is-focus' : '') + (n === lt.now ? ' is-now' : '') + (FI.down(ch.url) ? ' is-down' : '') + '"><div class="ltg-ch"><span class="ltv-num">' + esc(String(ltNum(ch))) + '</span>' + ltLogo(ch) + '<span class="ltv-name">' + esc(ch.name) + '</span>' + ltDownMark(ch) + '</div><div class="ltg-line"' + (mob ? ' style="width:' + GRID_W + 'px"' : '') + '>';
      if (!progs.length) html += '<div class="ltg-cell is-empty' + (i === gr.row ? ' is-focus' : '') + '" style="left:0;width:' + GRID_W + 'px"><b>' + esc(T(FI.hasGuide(n) ? 'No information' : 'No programme guide')) + '</b></div>';
      progs.forEach(function (p, j) {
        var l = Math.max(0, ltGridX(p.s, gr.start)), r = Math.min(GRID_W, ltGridX(p.e, gr.start)), on = i === gr.row && focus === p;
        cellId = i * 1000 + j; gr.cells[cellId] = p.s;
        html += '<div class="ltg-cell' + (on ? ' is-focus' : '') + (n === lt.now && p.s <= now && p.e > now ? ' is-watch' : '') + (p.e <= now ? ' is-past' : p.s <= now ? ' is-live' : '') + (p.s > now && FI.reminded(n, p.s) ? ' is-remind' : '') + (REC && p.e > now && REC.planned(ch.url, p.s) ? ' is-rec' : '') + '" data-z="ltgrid" data-i="' + cellId + '" style="left:' + l + 'px;width:' + Math.max(0, r - l - 6) + 'px"><b>' + (REC && p.e > now && REC.planned(ch.url, p.s) ? LT_ICON.rec : '') + (p.s > now && FI.reminded(n, p.s) ? LT_ICON.bell : '') + esc(p.t) + '</b><i>' + esc(ltClock(p.s)) + '</i></div>';
      });
      html += '</div></div>';
    }
    html += (mob ? '</div>' : '') + '</div>' + (now >= gr.start && now < end ? '<div class="ltg-now" style="left:' + (ltL() + ltgCh() + 16 + ltGridX(now, gr.start)) + 'px' + (mob ? ';top:' + (LTG_MOB_HEAD + 40) + 'px;bottom:auto;height:' + (mob.view + 12) + 'px' : '') + '"></div>' : '');
    if (gr.desc) {
      ch = FI.channel(list[gr.row]);
      html += '<div class="ltg-more"><div class="ltg-more-card"><div class="ltg-more-head">' + ltLogo(ch) + '<div class="ltg-copy"><p class="ltg-when">' + esc(ch.name) + (focus ? ' · ' + esc(ltDayName(focus.s)) + ' ' + esc(ltClock(focus.s) + '–' + ltClock(focus.e)) : '')
        + (focus && focus.s <= now && focus.e > now ? '<span class="ltg-live">' + esc(T('Now')) + '</span>' : '') + ltScores(focus) + '</p><h2>' + ltTitleHtml(focus, T('No programme in the guide for this time')) + '</h2></div></div>'
        + '<div class="ltg-more-text" id="ltgMoreText">' + (focus && focus.d ? esc(focus.d) : '<span class="ltg-more-none">' + esc(T('The guide has no description of this programme.')) + '</span>') + '</div></div></div>';
    }
    setHTML(ltGridEl, html);
    ltGridEl._first = mob ? mob.a : first; ltGridEl._end = mob ? mob.b : first + LTG_ROWS; ltGridEl._len = list.length;
    ltCheckShown(shown, list[gr.row]);
    /* Scrolled as far as the text goes; the shade at the bottom says there is more. */
    if (gr.desc) {
      x = $('ltgMoreText');
      if (x) { x.scrollTop = gr.desc.y; gr.desc.y = x.scrollTop; x.className = 'ltg-more-text' + (x.scrollTop + x.clientHeight < x.scrollHeight - 2 ? ' has-more' : '') + (x.scrollTop > 0 ? ' has-less' : ''); }
    }
    ltGridEl._on = true;
    ltGridEl.className = 'ltv-grid is-on' + (gr.desc ? ' has-more' : '');
  }
  var npOverlay = $('npOverlay'), npBg = $('npBg'), npStage = $('npStage'), npSlots = null;
  function renderNowPlayingOverlay(t) {
    var on = t.id === 'nowplaying';
    if (!npOverlay) return;
    if (on && !npSlots) {
      npStage.innerHTML = FRAMES.nowplaying(t); npSlots = {};
      Array.prototype.forEach.call(npStage.querySelectorAll('[data-slot]'), function (el) { npSlots[el.getAttribute('data-slot')] = el; });
    }
    if (npBg && S.c.bg === 'photo' && IMG.bg.src && npBg._src !== IMG.bg.src) { npBg._src = IMG.bg.src; npBg.src = IMG.bg.src; }
    /* While closing, the last content stays and fades out with the overlay. */
    if (on) FILLS.nowplaying(t, npSlots);
    npOverlay.className = 'np-overlay' + (on ? ' is-on' : '');
    npOverlay.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  function wifiDraftDisplay(t) {
    if (t.field === 'pass' || t.field === 'bkpass') return t.draft ? Array(t.draft.length + 1).join('•') : T(t.field === 'bkpass' ? 'Choose a pass-phrase' : 'No password');
    if (t.field === 'lturl' || t.field === 'ltguide') return !t.draft ? T('https://…') : t.draft.length > 56 ? '…' + t.draft.slice(-55) : t.draft;
    if (t.field === 'ltomdb') return t.draft || T('The key from OMDb’s email');
    if (t.field === 'group') return t.draft || T('Group name');
    if (t.field === 'swname') return t.draft || T('Name on Home');
    if (t.field === 'ltname') return t.draft || T('The playlist’s name: {0}', (FI.channel(t.target) || {}).orig || '');
    if (t.field === 'lttab') return t.draft || T('The playlist’s name: {0}', t.base || '');
    if (t.field === 'ltset') return t.draft || T('For example: Kids');
    if (t.field === 'calname') return t.draft || T('For example: Ági');
    return t.draft || T('Network name');
  }

  function applyHomeFont() {
    var id = homeFont(), f = FONTS[id], primary = fontRole(id, 'primary'), ui = fontRole(id, 'ui'), metrics = fontMetrics[id];
    if (appliedFont === id && appliedFontMetrics === metrics) return;
    appliedFont = id; appliedFontMetrics = metrics;
    var values = { 'display-family': '"' + f.family + '"', 'ui-family': '"' + ui.family + '"', 'primary-family': '"' + primary.family + '"', 'display-weight': f.display, 'ui-weight': ui.weight, 'primary-weight': primary.weight, 'clock-weight': f.clock,
      'clock-shift': (fontShift('clock', 48) / 48).toFixed(4) + 'em', 'utility-shift': px(fontShift('ui', 28)), 'action-shift': px(fontShift('ui', 30)), 'heading-shift': px(fontShift('ui', 48)), 'full-name-shift': px(fontShift('primary', 30)), 'clock-digit': (metrics ? metrics.digitCell / 48 : 0).toFixed(4) + 'em' };
    Object.keys(values).forEach(function (key) { homeEl.style.setProperty('--font-' + key, String(values[key])); });
  }

  function homeState(t) {
    var h = S.c.home, hs = { mode: 'browse', zone: null, i: Math.max(0, ensureSel()), u: -1, lifted: false, from: -1, arr: null, items: h.map(function (id) { return { key: id, kind: 'app', id: id }; }) };
    if (isSettingsDetail(t)) hs.zone = 'preview';
    else if (t.id === 'home') { hs.zone = t.f.zone; hs.u = t.f.u; }
    return hs;
  }

  /* Each part of Home is drawn on its own: an error in one (say the song widget) must not leave the
     others, such as the Alexa switches, showing an old state. The error is kept for Device details. */
  var drawErr = { text: '', at: 0 };
  function noteError(where, e) {
    drawErr.text = where + ': ' + (e && (e.message || e) || 'error') + (e && e.lineNumber ? ' (line ' + e.lineNumber + ')' : '');
    drawErr.at = Date.now();
    try { if (window.console && console.error) console.error(e); } catch (x) { /* nothing */ }
  }
  window.addEventListener('error', function (ev) { if (!(ev.error && ev.error.noted)) noteError('script', { message: ev.message, lineNumber: ev.lineno }); });
  /* The error is still thrown afterwards (on its own), so it shows in the console and in the checks. */
  function guarded(where, fn) { try { fn(); } catch (e) { noteError(where, e); try { e.noted = true; } catch (x) { /* frozen */ } setTimeout(function () { throw e; }, 0); } }
  function renderHome(t) {
    var hs = homeState(t);
    guarded('caption', function () { renderCaption(t, hs); });
    guarded('switches', function () { renderUtils(hs); });
    guarded('music', function () { fitMusic(musicOnTop()); });
    renderDock(hs); keyLegend.style.bottom = (1080 - dockTopY + 18) + 'px'; alexaToast.style.bottom = (1080 - dockTopY + 18 + 64) + 'px';
  }

  /* Weather: Open-Meteo current conditions plus today's range, cached for an hour per place. */
  var WEATHER_PLACE = (window.FrameFork && window.FrameFork.weather) || { name: 'Budapest', latitude: 47.4979, longitude: 19.0402 };
  var WEATHER_KEY = 'cleanframe.weather.' + WEATHER_PLACE.latitude + ',' + WEATHER_PLACE.longitude, WEATHER_TTL = 3600000;
  var weather = { temp: null, code: null, day: true, high: null, low: null, at: 0 };
  /* Line icons on the 24-unit utility grid, drawn with the clock's ink. */
  var WX = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
    moon: '<path d="M19.5 14.6A7.8 7.8 0 0 1 9.4 4.5a7.8 7.8 0 1 0 10.1 10.1Z"/>',
    partly: '<path d="M8.6 7.6V5.2M4.1 9.4 2.4 8.6M5 4.6l1.3 1.3M13.1 4.6l-1.3 1.3"/><path d="M5.5 12.6a3.8 3.8 0 0 1 6.9-2.4"/><path d="M8.5 20h9.2a3.8 3.8 0 0 0 .3-7.6 5 5 0 0 0-9.6 1.2A3.2 3.2 0 0 0 8.5 20Z"/>',
    partlyNight: '<path d="M11.8 8.4A4.6 4.6 0 0 1 6 2.7a4.6 4.6 0 1 0 5.8 5.7Z"/><path d="M8.5 20h9.2a3.8 3.8 0 0 0 .3-7.6 5 5 0 0 0-9.6 1.2A3.2 3.2 0 0 0 8.5 20Z"/>',
    cloud: '<path d="M7 19h10.5a4.2 4.2 0 0 0 .4-8.4 5.8 5.8 0 0 0-11.1 1.6A3.5 3.5 0 0 0 7 19Z"/>',
    fog: '<path d="M7 14.5h10.5a4.2 4.2 0 0 0 .4-8.4 5.8 5.8 0 0 0-11.1 1.6"/><path d="M3.5 18h17M6.5 21h11"/>',
    rain: '<path d="M7 15h10.5a4.2 4.2 0 0 0 .4-8.4 5.8 5.8 0 0 0-11.1 1.6A3.5 3.5 0 0 0 7 15Z"/><path d="m8.5 17.5-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',
    snow: '<path d="M7 15h10.5a4.2 4.2 0 0 0 .4-8.4 5.8 5.8 0 0 0-11.1 1.6A3.5 3.5 0 0 0 7 15Z"/><path d="M8 18.5h.1M12 20.5h.1M16 18.5h.1M10 21.5h.1M14 17.5h.1"/>',
    storm: '<path d="M7 15h10.5a4.2 4.2 0 0 0 .4-8.4 5.8 5.8 0 0 0-11.1 1.6A3.5 3.5 0 0 0 7 15Z"/><path d="m12.5 15-2.5 4h3.5l-2 3.5"/>'
  };
  /* WMO weather interpretation codes, as used by Open-Meteo. */
  function weatherIcon(code, day) {
    if (code === 0 || code === 1) return day ? 'sun' : 'moon';
    if (code === 2) return day ? 'partly' : 'partlyNight';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 95) return 'storm';
    if (code >= 71 && code <= 77 || code === 85 || code === 86) return 'snow';
    if (code >= 51) return 'rain';
    return 'cloud';
  }
  function loadWeatherCache() {
    try {
      var s = JSON.parse(localStorage.getItem(WEATHER_KEY));
      if (s && typeof s.temp === 'number' && s.at > Date.now() - WEATHER_TTL) weather = s;
    } catch (e) { /* optional */ }
  }
  function saveWeatherCache() {
    try { localStorage.setItem(WEATHER_KEY, JSON.stringify(weather)); } catch (e) { /* optional */ }
  }
  function refreshWeather(done) {
    if (S.c.weather === 'off' || weather.at && Date.now() - weather.at < WEATHER_TTL && weather.temp !== null) { if (done) done(); return; }
    var xhr = new XMLHttpRequest();
    xhr.timeout = 8000;
    xhr.open('GET', 'https://api.open-meteo.com/v1/forecast?latitude=' + WEATHER_PLACE.latitude + '&longitude=' + WEATHER_PLACE.longitude
      + '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=6&timezone=auto', true);
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var d = JSON.parse(xhr.responseText), now = d && d.current, daily = d && d.daily;
          if (now && typeof now.temperature_2m === 'number') {
            weather = { temp: Math.round(now.temperature_2m), code: typeof now.weather_code === 'number' ? now.weather_code : null, day: now.is_day !== 0,
              high: daily && daily.temperature_2m_max && typeof daily.temperature_2m_max[0] === 'number' ? Math.round(daily.temperature_2m_max[0]) : null,
              low: daily && daily.temperature_2m_min && typeof daily.temperature_2m_min[0] === 'number' ? Math.round(daily.temperature_2m_min[0]) : null,
              hours: wxHours(d.hourly), days: wxDays(daily), at: Date.now() };
            saveWeatherCache();
          }
        } catch (e) { /* optional */ }
      }
      if (done) done();
    };
    xhr.onerror = xhr.ontimeout = function () { if (done) done(); };
    try { xhr.send(); } catch (e) { if (done) done(); }
  }
  /* Hours and days from Open-Meteo, as plain numbers; local times ('YYYY-MM-DDTHH:MM', timezone=auto). */
  function num(a, i) { return a && typeof a[i] === 'number' ? a[i] : null; }
  function wxHours(h) {
    var out = [], i;
    if (!h || !h.time) return out;
    for (i = 0; i < h.time.length && out.length < 48; i++) out.push({ t: String(h.time[i]), temp: num(h.temperature_2m, i), pop: num(h.precipitation_probability, i), code: num(h.weather_code, i), day: num(h.is_day, i) !== 0 });
    return out;
  }
  function wxDays(d) {
    var out = [], i;
    if (!d || !d.time) return out;
    for (i = 0; i < d.time.length && i < 7; i++) out.push({ d: String(d.time[i]), code: num(d.weather_code, i), hi: num(d.temperature_2m_max, i), lo: num(d.temperature_2m_min, i), pop: num(d.precipitation_probability_max, i) });
    return out;
  }
  function wxLocal(t) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(t || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : 0; }
  /* From the coming hour on: the hours still ahead. */
  function wxAhead(n) { var now = Date.now() - 3600000; return (weather.hours || []).filter(function (h) { return wxLocal(h.t) > now; }).slice(0, n); }
  function wxWet(code) { return code !== null && code >= 51; }
  function wxSnow(code) { return code !== null && (code >= 71 && code <= 77 || code === 85 || code === 86); }
  /* The first hour in the next six with rain (or snow) likely, when it is not already wet now. */
  function rainSoon() {
    if (wxWet(weather.code)) return null;
    var hit = null;
    wxAhead(7).slice(1).forEach(function (h) { if (!hit && wxWet(h.code) && (h.pop === null || h.pop >= 40)) hit = h; });
    return hit;
  }
  function rainText(h) { return T(wxSnow(h.code) ? 'Snow around {0}' : 'Rain around {0}', fmtHM(wxLocal(h.t))); }
  function weatherFocusable() { return S.c.weather !== 'off' && weather.temp !== null; }
  /* The calendar panel takes focus when a calendar is connected and its events show. */
  function calendarFocusable() { return !!(FC && FC.connected() && S.c.calShow !== 'off' && dayPanelHtml()); }
  function capZones() { var z = []; if (transitVisible()) z.push('transit'); if (calendarFocusable()) z.push('calendar'); if (weatherFocusable()) z.push('weather'); return z; }
  var CAP_OPEN = { transit: function () { openTransit(); }, calendar: function () { openCalMonth(); }, weather: function () { openWeather(); } };
  function weatherCaptionHtml(focus) {
    if (S.c.weather === 'off' || weather.temp === null) return '';
    var rain = rainSoon();
    var html = '<span class="weather' + (focus ? ' is-focus' : '') + '" data-z="weather" data-i="0" data-action="home.weather" role="button" aria-label="' + esc(T('{0} weather', WEATHER_PLACE.name)) + '">';
    if (weather.code !== null) html += '<svg class="ico wx-icon" viewBox="0 0 24 24" aria-hidden="true">' + WX[weatherIcon(weather.code, weather.day)] + '</svg>';
    html += '<span class="wx-temp">' + weather.temp + '°</span>';
    if (S.c.weather === 'day' && weather.high !== null && weather.low !== null) html += '<span class="wx-range">' + weather.high + '° / ' + weather.low + '°</span>';
    if (rain) html += '<span class="wx-rain"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + WX[wxSnow(rain.code) ? 'snow' : 'rain'] + '</svg>' + esc(rainText(rain)) + '</span>';
    return html + '</span>';
  }
  function clockParts() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes(), sec = d.getSeconds(), suffix = '';
    if (S.c.clock === '12') { suffix = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; }
    return { text: h + ':' + (m < 10 ? '0' : '') + m + (S.c.seconds === 'on' ? ':' + (sec < 10 ? '0' : '') + sec : ''), suffix: suffix };
  }
  var MONTHS = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    hu: ['Január', 'Február', 'Március', 'Április', 'Május', 'Június', 'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'] };
  /* "15 November" in English, "November 15" in Hungarian. */
  function dateText() {
    var d = new Date(), month = (MONTHS[S.c.lang] || MONTHS.en)[d.getMonth()];
    return S.c.lang === 'hu' ? month + ' ' + d.getDate() : d.getDate() + ' ' + month;
  }
  /* ---------- Date details: Hungarian holidays, name days and your calendar ---------- */
  /* Holidays come from the public Nager.Date API (date.nager.at), cached per year; name days are bundled
     (assets/namedays-hu.js); the calendar is your own secret iCal address (assets/calendar.js). */
  var FC = window.FrameCalendar && CAL_PAGE ? window.FrameCalendar : null;
  var cal = { err: '', timer: null, pair: null, phase: 'idle', url: '', detail: '' }, holidays = {};
  function nameday(d) {
    var list = window.FrameNamedaysHU, m = d.getMonth(), day = d.getDate(), y = d.getFullYear(), leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0), names;
    if (!list) return '';
    /* In leap years 24 February is the leap day and the names of 24-28 move one day later. */
    if (leap && m === 1) { if (day === 24) return ''; if (day > 24) day -= 1; }
    names = list[m] && list[m][day - 1] || [];
    return names.slice(0, 3).join(', ');
  }
  function holidayKey(y) { return 'cleanframe.holidays.HU.' + y; }
  var holidayTried = {};
  function loadHolidays(y, done) {
    var cached = null;
    if (holidays[y]) { if (done) done(); return; }
    try { cached = JSON.parse(localStorage.getItem(holidayKey(y)) || 'null'); } catch (e) { cached = null; }
    if (cached && cached.list) { holidays[y] = cached.list; if (done) done(); return; }
    holidayTried[y] = Date.now();
    var x = new XMLHttpRequest();
    x.open('GET', 'https://date.nager.at/api/v3/PublicHolidays/' + y + '/HU', true); x.timeout = 10000;
    x.onload = function () {
      var list = null;
      try { list = JSON.parse(x.responseText); } catch (e) { list = null; }
      if (x.status === 200 && Array.isArray(list)) {
        holidays[y] = list.map(function (h) { return { date: String(h.date), name: String(h.localName || h.name || '') }; });
        try { localStorage.setItem(holidayKey(y), JSON.stringify({ list: holidays[y] })); } catch (e) { /* cache only */ }
      }
      if (done) done();
    };
    x.onerror = x.ontimeout = function () { if (done) done(); };
    try { x.send(); } catch (e) { if (done) done(); }
  }
  function holidayToday(d) {
    var y = d.getFullYear(), key, hit = '';
    /* A new year (or an earlier failure, retried hourly) loads that year's list. */
    if (!holidays[y] && !(Date.now() - (holidayTried[y] || 0) < 3600000)) loadHolidays(y, function () { if (holidays[y]) setTimeout(render, 0); });
    key = y + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
    (holidays[y] || []).forEach(function (h) { if (h.date === key) hit = h.name; });
    return hit;
  }
  /* The date line: the date (when on), today's holiday and today's name days. */
  function dateLineHtml() {
    var parts = [];
    if (S.c.date === 'on') parts.push(esc(dateText()));
    return parts.length ? '<span class="cap-date">' + parts.join('<span class="cap-dot"> · </span>') + '</span>' : '';
  }
  function fmtHM(t) { var d = new Date(t), h = d.getHours(), m = d.getMinutes(); if (S.c.clock === '12') h = h % 12 || 12; return h + ':' + (m < 10 ? '0' : '') + m; }
  /* Under the date and weather, one soft glass panel holds what today brings, each on its own line:
     the Hungarian holiday, the name days, then the calendar events (now and next today, otherwise
     tomorrow's first). With more than one calendar each event carries its calendar's colour and name.
     The panel is only as tall as its lines and is not drawn when there is nothing to show. */
  /* Dot colours a calendar can have (Date details → the calendar → Colour); by default the first
     calendar is blue, the second pink, the third green. */
  /* Soft pastels: on Home they only tint the name chip (36 % over the glass), with the panel's light text on it. */
  var CAL_PALETTE = [['blue', '#9db8e8', 'Blue'], ['pink', '#e7b3c8', 'Pink'], ['green', '#a9d3b8', 'Green'], ['yellow', '#e9d39c', 'Yellow'],
    ['orange', '#e8b896', 'Orange'], ['red', '#e3a3a0', 'Red'], ['purple', '#c4b2e6', 'Purple'], ['teal', '#9fd0cf', 'Teal'], ['white', '#e9e4da', 'White']];
  function calTint(hex, alpha) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ', ' + (n >> 8 & 255) + ', ' + (n & 255) + ', ' + alpha + ')'; }
  function calColour(name, index) {
    var i, hit = null;
    for (i = 0; i < CAL_PALETTE.length; i++) if (CAL_PALETTE[i][0] === name) hit = CAL_PALETTE[i];
    return (hit || CAL_PALETTE[index % 3])[1];
  }
  function calColourName(name, index) {
    var i;
    for (i = 0; i < CAL_PALETTE.length; i++) if (CAL_PALETTE[i][0] === name) return CAL_PALETTE[i][0];
    return CAL_PALETTE[index % 3][0];
  }
  /* Today's events that are still on (all-day ones count all day), at most three. From 18:00 tomorrow's
     first two follow under a "Tomorrow" heading, with at most two of today's above them; when today has
     nothing left, tomorrow's first three show at any time. */
  var CAL_EVENING = 18;
  function calendarEvents(at) {
    var now = at || Date.now(), day = new Date(now), end, today, next, evening;
    if (!FC || !FC.connected() || S.c.calShow === 'off') return { today: [], tomorrow: [] };
    end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime();
    today = FC.upcoming(now, end).filter(function (e) { return e.end > now || e.allDay; });
    evening = day.getHours() >= CAL_EVENING;
    if (today.length && !evening) return { today: today.slice(0, 3), tomorrow: [] };
    next = FC.upcoming(end, end + 86400000).filter(function (e) { return e.start >= end || e.allDay; });
    return today.length ? { today: today.slice(0, 2), tomorrow: next.slice(0, 2) } : { today: [], tomorrow: next.slice(0, 3) };
  }
  QA.calendarEvents = function (at) { var ev = calendarEvents(at); return { today: ev.today.map(function (e) { return e.title; }), tomorrow: ev.tomorrow.map(function (e) { return e.title; }) }; };
  function calName(e) { return e.calName || T('Calendar {0}', e.calIndex + 1); }
  /* The day panel, in sections split by thin lines: the holiday (warm) and the name days; then TODAY
     and, when there are any, TOMORROW, each with its events. Events sit in one grid so the calendar
     names, times and titles line up in columns; with several calendars each event starts with its
     calendar's name on a chip in the calendar's colour. All-day events say so in the time column.
     Sections with nothing in them are left out. */
  function dayPanelHtml(focus, above) {
    var d = new Date(), h = S.c.holidays === 'on' ? holidayToday(d) : '', n = S.c.namedays === 'on' ? nameday(d) : '', ev = calendarEvents(), many = FC && FC.list && FC.list().length > 1;
    var top = '', cells = '';
    if (h) top += '<span class="cap-row cap-holiday">' + esc(h) + '</span>';
    if (n) top += '<span class="cap-row cap-nameday" aria-label="' + esc(T('Name day: {0}', n)) + '">' + esc(n) + '</span>';
    function eventRow(e) {
      return '<span class="cap-row cap-cal">' + (many ? '<span class="cap-cal-who" style="background:' + calTint(calColour(e.calColour, e.calIndex), 0.36) + ';box-shadow:inset 0 0 0 1px ' + calTint(calColour(e.calColour, e.calIndex), 0.55) + '">' + esc(calName(e)) + '</span>' : '')
        + (e.allDay ? '<span class="cap-cal-time is-allday">' + esc(T('All day')) + '</span>' : '<b class="cap-cal-time">' + fmtHM(e.start) + '</b>') + '<span class="cap-cal-title">' + esc(e.title || T('Busy')) + '</span></span>';
    }
    function section(label, list) { return list.length ? (cells ? '<span class="cap-sep" aria-hidden="true"></span>' : '') + '<span class="cap-row cap-when">' + esc(T(label)) + '</span>' + list.map(eventRow).join('') : ''; }
    cells += section('Today', ev.today);
    cells += section('Tomorrow', ev.tomorrow);
    /* With a calendar connected the panel stays, so its month view can be opened. */
    if (!cells && FC && FC.connected() && S.c.calShow !== 'off') cells = '<span class="cap-row cap-when">' + esc(T('Today')) + '</span><span class="cap-row cap-none">' + esc(T('No more events today')) + '</span>';
    if (!top && !cells) return '';
    return '<span class="cap-panel' + (above ? ' has-next' : '') + (focus ? ' is-focus' : '') + '"' + (FC && FC.connected() ? ' data-z="calendar" data-i="0" data-action="home.calendar" role="button"' : '') + '>' + (top ? '<span class="cap-day">' + top + '</span>' : '') + (top && cells ? '<span class="cap-sep" aria-hidden="true"></span>' : '')
      + (cells ? '<span class="cap-events' + (many ? ' has-who' : '') + '">' + cells + '</span>' : '') + '</span>';
  }
  function calendarPoll(when) {
    clearTimeout(cal.timer); cal.timer = null;
    if (!FC || !FC.connected() || document.hidden) return;
    cal.timer = setTimeout(function () {
      cal.timer = null;
      FC.refresh(function (err) { cal.err = err || ''; render(); calendarPoll(15 * 60 * 1000); });
    }, when === true ? 0 : typeof when === 'number' ? when : 15 * 60 * 1000);
  }
  function dateDetails() {
    if (S.c.holidays === 'on') { loadHolidays(new Date().getFullYear(), function () { render(); }); }
    calendarPoll(true);
  }
  /* Date details: holidays and name days. Calendars are set up under Connections (0.42); a row here says
     so and takes you there. */
  function dateinfoSections() {
    var sections = [
      { id: 'holidays', title: T('Hungarian holidays'), horizontal: true, items: options('holidays', PREF_VALUES.holidays) },
      { id: 'namedays', title: T('Name days'), horizontal: true, items: options('namedays', PREF_VALUES.namedays) }
    ];
    function options(axis, values) { return values.map(function (v) { return choice(axis, v); }); }
    if (FC) sections.push({ id: 'calendarlink', title: T('Calendars'), items: [{ action: 'dateinfo.calendars', label: T('Calendars'), description: T('Set in Connections') }] });
    return sections;
  }
  /* Connections → Calendar: whether events show on Home, the calendars (name, colour, disconnect) and adding one. */
  function calendarSections() {
    function options(axis, values) { return values.map(function (v) { return choice(axis, v); }); }
    if (!FC.connected()) return [{ id: 'calendar', title: T('Calendar'), items: [{ action: 'calendar.connect', label: T('Connect a calendar'), description: T('Google or Outlook, from your phone') }] }];
    return [{ id: 'calShow', title: T('Calendar on Home'), horizontal: true, items: options('calShow', PREF_VALUES.calShow) },
      { id: 'calendars', title: T('Calendars'), items: FC.list().map(function (c) { return { action: 'calendar.item.' + c.id, label: c.name || T('Calendar {0}', c.index + 1), description: c.name ? '' : T('Give it a name') }; })
        .concat(FC.list().length < FC.max ? [{ action: 'calendar.connect', label: T('Add another calendar') }] : []),
        reason: cal.err ? T('Couldn’t read the calendar ({0}).', cal.err) : FC.loadedAt() ? T('Read at {0}', fmtHM(FC.loadedAt())) : T('Reading…') }];
  }
  /* From Date details to Connections → Calendar, as if opened from the Settings overview, so Back leads
     through Connections to Settings. */
  function openCalendarSettings() {
    var t;
    cancelLook(); S.err = null;
    while (S.stack.length > 1 && (t = top()) && t.id !== 'settings') pop();
    if (top().id === 'settings') top().f.id = 'connections';
    S.settingsFocus = 'connections';
    openAppearance('connections'); openAppearance('calendar');
  }
  function dateInfoSummary() {
    var on = [];
    if (S.c.holidays === 'on') on.push(T('Holidays')); if (S.c.namedays === 'on') on.push(T('Name days')); if (FC && FC.connected()) on.push(T('Calendar'));
    return on.length ? on.join(', ') : T('Off');
  }
  function calendarForget() { FC.forget(S.forgetCal || undefined); S.forgetCal = null; if (!FC.connected()) clearTimeout(cal.timer); cal.err = ''; if (top().id === 'alexalist' && top().mode === 'calendar') pop(); render(); }
  function calById(id) { return FC ? FC.list().filter(function (c) { return c.id === id; })[0] : null; }
  function openCalName(id) {
    var c = calById(id);
    if (!c) return;
    push({ id: 'wifitype', field: 'calname', target: id, draft: c.name || '', chars: NAME_CHARS, max: 16, f: { zone: 'char', ci: 0, ai: 0 } });
  }
  /* ---------- Clock styles: Classic (the font), Thin and LED (drawn as SVG), Flip (cards) ---------- */
  /* Thin numerals: single-stroke geometric digits in a 60 x 100 box, drawn with currentColor. */
  var THIN = {
    '0': '<rect x="7" y="4" width="46" height="92" rx="23"/>',
    '1': '<path d="M18 20 34 5v91"/>',
    '2': '<path d="M9 26C9 12 19 4 31 4s22 9 22 22c0 14-11 24-44 70h45"/>',
    '3': '<path d="M10 15c4-7 11-11 20-11 13 0 21 8 21 21s-10 21-24 21c15 0 27 9 27 25 0 16-11 25-25 25-10 0-18-5-22-13"/>',
    '4': '<path d="M42 96V4L5 69h51"/>',
    '5': '<path d="M50 4H15l-4 42c5-5 12-8 20-8 14 0 23 12 23 28 0 18-11 30-25 30-10 0-18-5-22-13"/>',
    '6': '<path d="M47 11c-5-5-10-7-17-7C15 4 7 22 7 50c0 30 8 46 23 46 14 0 24-11 24-26S44 44 30 44c-11 0-19 6-23 18"/>',
    '7': '<path d="M6 4h48L22 96"/>',
    '8': '<circle cx="30" cy="25" r="21"/><circle cx="30" cy="71" r="25"/>',
    '9': '<path d="M13 89c5 5 10 7 17 7 15 0 23-18 23-46C53 20 45 4 30 4 16 4 6 15 6 30s10 26 24 26c11 0 19-6 23-18"/>'
  };
  /* LED: seven segments; unlit ones stay faintly visible, like a real display. */
  var SEG_ON = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' };
  function hSeg(y) { return '12,' + y + ' 16,' + (y - 4) + ' 44,' + (y - 4) + ' 48,' + y + ' 44,' + (y + 4) + ' 16,' + (y + 4); }
  function vSeg(x, a, b) { return x + ',' + a + ' ' + (x + 4) + ',' + (a + 4) + ' ' + (x + 4) + ',' + (b - 4) + ' ' + x + ',' + b + ' ' + (x - 4) + ',' + (b - 4) + ' ' + (x - 4) + ',' + (a + 4); }
  var SEGS = { a: hSeg(8), g: hSeg(50), d: hSeg(92), f: vSeg(8, 10, 48), b: vSeg(52, 10, 48), e: vSeg(8, 52, 90), c: vSeg(52, 52, 90) };
  function ledDigit(d) {
    return '<svg class="clock-glyph" viewBox="0 0 60 100" aria-hidden="true">' + 'abcdefg'.split('').map(function (k) {
      return '<polygon class="' + (SEG_ON[d].indexOf(k) >= 0 ? 'on' : 'off') + '" points="' + SEGS[k] + '"/>';
    }).join('') + '</svg>';
  }
  function thinDigit(d) { return '<svg class="clock-glyph" viewBox="0 0 60 100" aria-hidden="true">' + THIN[d] + '</svg>'; }
  function sepGlyph() { return '<svg class="clock-sep" viewBox="0 0 20 100" aria-hidden="true"><circle cx="10" cy="32" r="5"/><circle cx="10" cy="70" r="5"/></svg>'; }
  /* Flip: one card per digit. The caption holds an empty clock; patchClock fills it and, for a flip
     clock, rewrites only the cards whose digit changed, so the fold always starts on time. */
  var flip = { at: 0 };
  function flipCard(digit, old) {
    var turn = old !== undefined && old !== digit;
    return '<span class="flip-half flip-top"><b>' + digit + '</b></span><span class="flip-half flip-bottom"><b>' + (turn ? old : digit) + '</b></span>'
      + (turn ? '<span class="flip-half flip-top flip-leaf-top"><b>' + old + '</b></span><span class="flip-half flip-bottom flip-leaf-bottom"><b>' + digit + '</b></span>' : '');
  }
  function flipCards(text) {
    return '<span class="flip-clock">' + text.split('').map(function (ch) {
      return ch === ':' ? '<span class="flip-sep" aria-hidden="true"><i></i><i></i></span>' : '<span class="flip" data-d="' + ch + '" aria-hidden="true">' + flipCard(ch) + '</span>';
    }).join('') + '</span>';
  }
  function patchFlip(el) {
    var parts = clockParts(), shape = parts.text.replace(/\d/g, '0') + '|' + parts.suffix + '|' + S.c.lang, cards, digits = parts.text.replace(/\D/g, ''), i;
    if (el._flipShape !== shape || !el.querySelector('.flip-clock')) {
      el.innerHTML = clockHtml(); el._flipShape = shape; el._html = ''; return;
    }
    cards = el.querySelectorAll('.flip');
    for (i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute('data-d') === digits.charAt(i)) continue;
      cards[i].innerHTML = flipCard(digits.charAt(i), cards[i].getAttribute('data-d'));
      cards[i].setAttribute('data-d', digits.charAt(i));
    }
  }
  function styledTime(text) {
    var st = S.c.clockStyle;
    if (st === 'flip') return flipCards(text);
    if (st === 'thin' || st === 'led') return '<span class="clock-svg clock-' + st + '">' + text.split('').map(function (ch) { return ch === ':' ? sepGlyph() : st === 'led' ? ledDigit(ch) : thinDigit(ch); }).join('') + '</span>';
    return null;
  }
  /* Only the time is repainted each second or minute, never the whole caption. */
  function patchClock() {
    var els = caption.querySelectorAll('.clock'), html, i;
    for (i = 0; i < els.length; i++) {
      if (S.c.clockStyle === 'flip') { patchFlip(els[i]); continue; }
      html = html || clockHtml();
      if (els[i]._html !== html) { els[i].innerHTML = html; els[i]._html = html; els[i]._flipShape = ''; }
    }
  }
  /* ---------- Custom Home arrangement ----------
     With Layout → Arrangement set to Custom, the clock, the date and weather line, the calendar panel and the
     departures each sit in one cell of a 7 × 5 grid between the top bar and the dock (cell "rc": row 0–4,
     column 0–6); the odd counts give a middle column and row, so a block can sit exactly in the centre. Blocks in the same cell stack in this order as one group. A group is centred on its
     cell and kept inside the area; a group that would cover one placed above it moves down below it.
     Default keeps the centred Home everyone had before. */
  var GRID_BLOCKS = ['clock', 'info', 'calendar', 'transit'], GRID_COLS = 7, GRID_ROWS = 5, GRID_HOME = { clock: '03', info: '03', calendar: '13', transit: '23' };
  var GRID_NAMES = { clock: 'Clock', info: 'Date and weather', calendar: 'Calendar', transit: 'Departures' };
  function cleanCells(v) {
    var out = {};
    GRID_BLOCKS.forEach(function (b) { out[b] = v && typeof v[b] === 'string' && /^[0-4][0-6]$/.test(v[b]) ? v[b] : GRID_HOME[b]; });
    return out;
  }
  function gridOn() { return S.c.homeLayout === 'custom'; }
  /* The custom grid always uses the large clock styles; Corner counts as Centre there. */
  function clockPosNow() { return gridOn() && S.c.clockPos === 'corner' ? 'center' : S.c.clockPos; }
  function gridHtml(blocks) {
    var cells = S.c.homeCells || GRID_HOME, ed = S.gridEdit, groups = {}, order = [], html = '<span class="hg">', r, c;
    GRID_BLOCKS.forEach(function (b) {
      if (!blocks[b]) return;
      if (!groups[cells[b]]) { groups[cells[b]] = ''; order.push(cells[b]); }
      var w = (S.c.homeWidths || {})[b], linked = (S.c.homeWidths || {}).same && GRID_WIDE[b];
      groups[cells[b]] += '<span class="hg-b hg-b-' + b + (w || linked ? ' has-width' : '') + (ed && ed.sel === b ? ' is-sel' + (ed.held ? ' is-held' : '') + (ed.mode === 'width' ? ' is-sizing' : '') : '') + '" data-block="' + b + '"' + (w ? ' style="min-width:' + w + 'px"' : '') + '>' + blocks[b]
        + (ed ? '<span class="hg-tag">' + esc(T(GRID_NAMES[b])) + '</span>' : '') + '</span>';
    });
    order.forEach(function (id) { html += '<span class="hg-g" data-cell="' + id + '">' + groups[id] + '</span>'; });
    html += '</span>';
    if (ed) {
      html += '<span class="hg-guide" aria-hidden="true">';
      for (r = 0; r < GRID_ROWS; r++) for (c = 0; c < GRID_COLS; c++) html += '<i' + (ed.held && cells[ed.sel] === '' + r + c ? ' class="is-target"' : '') + '></i>';
      if (ed.menu) html += '</span><span class="hg-menu">' + gridMenu().map(function (m, n) { return '<span class="hg-opt' + (n === ed.menu.i ? ' is-focus' : '') + '">' + esc(m.label) + '</span>'; }).join('');
      html += '</span><span class="hg-hint">' + (ed.mode === 'width'
          ? '<span><span class="remote-key">◀ ▶</span>' + esc(T('Narrower · wider')) + '</span><span class="hg-px">' + (ed.px || '') + ' px</span><span><span class="remote-key">OK</span>' + esc(T('Done')) + '</span>'
          : ed.menu ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Select')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>'
          : ed.held
          ? '<span><span class="remote-key">◀ ▶ ▲ ▼</span>' + esc(T('Move {0}', T(GRID_NAMES[ed.sel]))) + '</span><span><span class="remote-key">OK</span>' + esc(T('Put down')) + '</span>'
          : '<span><span class="remote-key">◀ ▶</span>' + esc(T('Choose')) + '</span><span><span class="remote-key">OK</span>' + esc(T('Pick up')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Done')) + '</span>') + '</span>';
    }
    return html;
  }
  /* Places the groups after they are drawn: centred on their cell, inside the area, below any group
     placed earlier that they would cover (top to bottom, then left to right). */
  function layoutGrid() {
    var box = caption.querySelector('.hg'), W, H, placed = [], list;
    if (!box) return;
    W = box.clientWidth; H = box.clientHeight;
    list = Array.prototype.slice.call(box.querySelectorAll('.hg-g')).map(function (g) {
      var id = g.getAttribute('data-cell'), r = +id.charAt(0), c = +id.charAt(1), w = g.offsetWidth, h = g.offsetHeight;
      return { g: g, w: w, h: h, x: Math.max(0, Math.min(W - w, (c + 0.5) * W / GRID_COLS - w / 2)), y: Math.max(0, Math.min(H - h, (r + 0.5) * H / GRID_ROWS - h / 2)) };
    }).sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    list.forEach(function (it) {
      var moved = true, guard = 8;
      while (moved && guard--) {
        moved = false;
        placed.forEach(function (p) {
          if (it.x < p.x + p.w && p.x < it.x + it.w && it.y < p.y + p.h + 16 && p.y < it.y + it.h) { it.y = p.y + p.h + 16; moved = true; }
        });
      }
      placed.push(it);
      it.g.style.left = Math.round(it.x) + 'px'; it.g.style.top = Math.round(it.y) + 'px';
    });
  }
  /* With a custom arrangement the caption's widgets are walked by where they stand: the arrows go to the
     nearest widget that way (distance along the arrow plus twice the distance across it). Up from the
     apps takes the lowest widget, nearest the chosen app; with nothing further up, Up reaches the top
     row and Down the apps; Left and Right stay put at the edge. */
  function capMove(from, k) {
    var stage = document.querySelector('.stage'), rects = {}, cur, best = null, bestScore = Infinity;
    capZones().forEach(function (z) { var e = caption.querySelector('[data-z="' + z + '"]'); if (e) rects[z] = e.getBoundingClientRect(); });
    if (from === 'apps') {
      var tile = stage && stage.querySelector('.dock [data-z="app"].is-focus, .dock .is-focus') || stage && stage.querySelector('.dock'), t = tile ? tile.getBoundingClientRect() : { left: 0, right: 0, top: 1080 };
      cur = { cx: (t.left + t.right) / 2, top: t.top };
      Object.keys(rects).forEach(function (z) {
        var r = rects[z], score = Math.max(0, cur.top - r.bottom) + 0.5 * Math.abs((r.left + r.right) / 2 - cur.cx);
        if (score < bestScore) { bestScore = score; best = z; }
      });
      return best;
    }
    if (!rects[from]) return 'apps';
    cur = rects[from];
    var cx = (cur.left + cur.right) / 2, cy = (cur.top + cur.bottom) / 2;
    Object.keys(rects).forEach(function (z) {
      if (z === from) return;
      var r = rects[z], zx = (r.left + r.right) / 2, zy = (r.top + r.bottom) / 2, along, across;
      if (k === 'up') { if (zy >= cy - 10) return; along = cy - zy; across = Math.abs(zx - cx); }
      else if (k === 'down') { if (zy <= cy + 10) return; along = zy - cy; across = Math.abs(zx - cx); }
      else if (k === 'left') { if (zx >= cx - 10) return; along = cx - zx; across = Math.abs(zy - cy); }
      else { if (zx <= cx + 10) return; along = zx - cx; across = Math.abs(zy - cy); }
      if (along + 2 * across < bestScore) { bestScore = along + 2 * across; best = z; }
    });
    return best || (k === 'up' ? 'util' : k === 'down' ? 'apps' : null);
  }
  /* Blocks that show now, in the order Left and Right walk them while arranging. */
  function gridBlocks() {
    var hasInfo = !!(dateLineHtml() || weatherCaptionHtml(false) || readingsCaptionHtml());
    return GRID_BLOCKS.filter(function (b) { return b === 'clock' || (b === 'info' && hasInfo) || (b === 'calendar' && !!dayPanelHtml(false, false)) || (b === 'transit' && !!transitPanelHtml(false)); });
  }
  function startGridEdit() {
    if (!gridOn()) return;
    goHome();
    S.gridEdit = { sel: gridBlocks()[0] || 'clock', held: false };
    render();
  }
  function saveCells(cells) {
    var c = next(S.c.home.slice(), S.c.recent.slice());
    c.homeCells = cells;
    if (!write(c, 'Home arrangement')) S.c.homeCells = cells;
  }
  function gridKey(k) {
    var ed = S.gridEdit, list = gridBlocks(), i = list.indexOf(ed.sel), cells, cell, r, c;
    if (i < 0) { ed.sel = list[0] || 'clock'; i = 0; }
    if (ed.mode === 'width') { widthKey(k); return; }
    if (ed.menu) {
      var menu = gridMenu();
      if (k === 'up') ed.menu.i = Math.max(0, ed.menu.i - 1);
      else if (k === 'down') ed.menu.i = Math.min(menu.length - 1, ed.menu.i + 1);
      else if (k === 'back') ed.menu = null;
      else if (k === 'ok') { var m = menu[ed.menu.i]; ed.menu = null; m.run(); }
      return;
    }
    if (!ed.held) {
      if (k === 'left' || k === 'up') ed.sel = list[(i - 1 + list.length) % list.length];
      else if (k === 'right' || k === 'down') ed.sel = list[(i + 1) % list.length];
      else if (k === 'ok' && GRID_WIDE[ed.sel]) ed.menu = { i: 0 };
      else if (k === 'ok') ed.held = true;
      else if (k === 'back') S.gridEdit = null;
      return;
    }
    if (k === 'ok' || k === 'back') { ed.held = false; return; }
    cells = cleanCells(S.c.homeCells); cell = cells[ed.sel]; r = +cell.charAt(0); c = +cell.charAt(1);
    if (k === 'up') r = Math.max(0, r - 1); else if (k === 'down') r = Math.min(GRID_ROWS - 1, r + 1);
    else if (k === 'left') c = Math.max(0, c - 1); else if (k === 'right') c = Math.min(GRID_COLS - 1, c + 1);
    else return;
    cells[ed.sel] = '' + r + c;
    if (cells[ed.sel] !== cell) saveCells(cells);
  }
  /* Widths: the calendar and the departures can be made wider than their own width (never narrower),
     so two panels stacked in one column can line up. Stored per block in pixels; 0 or missing = own width. */
  var GRID_WIDE = { calendar: 1, transit: 1 }, WIDTH_STEP = 40, WIDTH_MAX = 1400;
  function cleanWidths(v) {
    var out = {};
    Object.keys(GRID_WIDE).forEach(function (b) { var w = v && Math.round(+v[b]); if (w >= 200 && w <= WIDTH_MAX) out[b] = w; });
    if (v && v.same === true) out.same = true;
    return out;
  }
  /* "Same width" is a lasting link (0.57.9), not a one-off copy: on every draw both panels take the wider of
     their own widths (and of any width chosen for them), so when the calendar grows the departures follow. */
  function matchWidths() {
    var a = blockEl('calendar'), b = blockEl('transit'), nw = cleanWidths(S.c.homeWidths), w;
    if (!nw.same || !a || !b) return;
    w = Math.max(ownWidth('calendar'), ownWidth('transit'), nw.calendar || 0, nw.transit || 0);
    [a, b].forEach(function (e) { e.style.minWidth = w + 'px'; e.classList.add('has-width'); });
  }
  function widthsSet() { return Object.keys(cleanWidths(S.c.homeWidths)).length > 0; }
  function saveWidths(widths) {
    var c = next(S.c.home.slice(), S.c.recent.slice());
    c.homeWidths = cleanWidths(widths);
    if (!write(c, 'Home widths')) S.c.homeWidths = c.homeWidths;
  }
  function blockEl(b) { return caption.querySelector('.hg-b-' + b); }
  /* Width as drawn, and the block's own width (measured with the chosen width taken off for a moment). */
  function blockWidth(b) { var e = blockEl(b); return e ? e.offsetWidth : 0; }
  function ownWidth(b) {
    var e = blockEl(b), keep, w;
    if (!e) return 0;
    keep = e.style.minWidth; e.style.minWidth = ''; w = e.offsetWidth; e.style.minWidth = keep;
    return w;
  }
  function otherWide(b) { return Object.keys(GRID_WIDE).filter(function (o) { return o !== b && blockEl(o); })[0]; }
  function gridMenu() {
    var ed = S.gridEdit, b = ed.sel, other = otherWide(b), widths = cleanWidths(S.c.homeWidths), items = [];
    items.push({ label: T('Move'), run: function () { ed.held = true; } });
    items.push({ label: T('Width'), run: function () { ed.mode = 'width'; ed.px = blockWidth(b); } });
    if (other && !widths.same) items.push({ label: T('Same width as {0}', T(GRID_NAMES[other])), run: function () {
      var nw = cleanWidths(S.c.homeWidths), w = Math.max(nw[b] || 0, nw[other] || 0);
      delete nw[b]; delete nw[other]; if (w) { nw[b] = w; nw[other] = w; }
      nw.same = true; saveWidths(nw);
    } });
    if (widths[b] || widths.same) items.push({ label: T('Own width'), run: function () { var nw = cleanWidths(S.c.homeWidths); delete nw[b]; if (nw.same) { delete nw.same; delete nw[otherWide(b) || '']; } saveWidths(nw); } });
    return items;
  }
  function widthKey(k) {
    var ed = S.gridEdit, b = ed.sel, nw = cleanWidths(S.c.homeWidths), other = nw.same ? otherWide(b) : null, own = Math.max(ownWidth(b), other ? ownWidth(other) : 0), now = blockWidth(b), w;
    if (k === 'ok' || k === 'back') { ed.mode = null; return; }
    if (k === 'right') w = Math.min(WIDTH_MAX, now + WIDTH_STEP);
    else if (k === 'left') w = now - WIDTH_STEP;
    else return;
    /* Linked panels change together. */
    [b].concat(other ? [other] : []).forEach(function (x) { if (w <= own) delete nw[x]; else nw[x] = w; });
    saveWidths(nw);
    ed.px = Math.max(own, w);
  }
  function clockHtml() {
    var parts = clockParts(), text = styledTime(parts.text) || parts.text, metrics = fontMetrics[homeFont()], suffix;
    if (S.c.clockStyle === 'classic' && metrics && metrics.digitCell) text = text.replace(/[0-9]/g, function (digit) { return '<span class="clock-digit">' + digit + '</span>'; });
    if (!parts.suffix) return text;
    // Hungarian writes the period first ("du. 3:07"); English after ("3:07 PM").
    suffix = '<span class="clock-period">' + esc(T(parts.suffix)) + '</span>';
    return S.c.lang === 'hu' ? suffix + text : text + suffix;
  }
  function renderCaption(t, hs) {
    var ch = '';
    var weatherHtml = weatherCaptionHtml(hs.zone === 'weather') + readingsCaptionHtml(), date = dateLineHtml(), html;
    // Centred: date and weather share one smaller line under the clock. Corner: the date is a quiet second line.
    var tp = transitPanelHtml(hs.zone === 'transit');
    if (gridOn()) html = gridHtml({ clock: '<span class="caption-head"><span class="clock">' + ch + '</span></span>', info: date || weatherHtml ? '<span class="caption-sub">' + date + weatherHtml + '</span>' : '',
      calendar: dayPanelHtml(hs.zone === 'calendar', false), transit: tp });
    else {
      if (S.c.clockPos !== 'corner') html = '<span class="caption-head"><span class="clock">' + ch + '</span>' + (date || weatherHtml ? '<span class="caption-sub">' + date + weatherHtml + '</span>' : '') + '</span>';
      else html = '<span class="caption-head"><span class="clock">' + ch + '</span>' + weatherHtml + '</span>' + date;
      html += dayPanelHtml(hs.zone === 'calendar', !!tp) + tp;
    }
    /* With the clock in the centre, the song sits alone in the top-left corner. */
    var musicInCorner = musicOnTop();
    if (musicInCorner) setHTML(musicEl, musicHtml(hs.zone === 'music') + kifliHtml(hs.zone === 'kifli'));
    else { setHTML(musicEl, ''); html += musicHtml(hs.zone === 'music') + kifliHtml(hs.zone === 'kifli'); }
    setHTML(keyLegend, keyLegendHtml());
    keyLegend.className = 'key-legend' + (legendOn() && legendRows().length ? ' is-on' : '');
    caption.setAttribute('data-weather', S.c.weather === 'off' || weather.temp === null ? '' : String(weather.temp));
    if (S.c.apps !== 'icons' && clockPosNow() === 'corner' && hs.items[hs.i] && hs.zone === 'apps' && reducedDockLabel(hs.items[hs.i].id)) html += '<span class="cap-line full-name">' + esc(app(hs.items[hs.i].id).name) + '</span>';
    setHTML(caption, html);
    patchClock();
    if (gridOn()) { matchWidths(); layoutGrid(); }
    fitMusic(musicInCorner);
  }

  function utilBtn(z, i, action, inner, extra, name) {
    return '<button type="button" tabindex="-1" class="u' + (extra || '') + '" data-z="' + z + '" data-i="' + i + '" data-action="' + action + '" aria-label="' + esc(name) + '"><span class="u-content">' + inner + '</span></button>';
  }
  function renderUtils(hs) {
    var html = '', style = hs.mode === 'arrange' && S.c.controls !== 'text' ? 'both' : S.c.controls;
    var iconsOnly = style === 'icons', U = utils(), focused = null;
    utilsEl.className = 'utils quiet-utils is-' + style + (hs.zone === 'util' || hs.zone === 'ctl' ? ' is-awake' : '');
    var grouped = false;
    /* Wi-Fi, All apps and Settings share one frame; each Alexa switch is its own tile. */
    U.forEach(function (u, i) {
      var isSw = /^sw\d+$/.test(u);
      if (isSw && grouped) { html += '</span>'; grouped = false; }
      if (!isSw && !grouped) { html += '<span class="u-group">'; grouped = true; }
      if (isSw) {
        var sw = liveTargets()[+u.slice(2)], lit = targetPower(sw.id) === true;
        /* Alexa switches have their own style (Settings → Layout); icons only uses the focus label. */
        html += utilBtn('util', i, 'util.' + u, icon(switchIcon(sw.id) === 'light' ? (lit ? 'lampOn' : 'lamp') : switchIcon(sw.id), '', true) + '<span class="u-label">' + esc(targetName(sw)) + '</span><span class="sw-track" aria-hidden="true"></span>', ' u-lamp sw-' + S.c.switchStyle + (lit ? ' is-lit' : '') + (S.c.switchStyle === 'icons' ? ' u-compact' : ''), switchLabel(sw));
        return;
      }
      html += utilBtn('util', i, 'util.' + u, icon(UTIL[u][1], '', true) + '<span class="u-label">' + esc(T(UTIL[u][0])) + '</span>', '', T(UTIL[u][0]));
    });
    if (grouped) html += '</span>';
    setHTML(utilsEl, html);
    Array.prototype.forEach.call(utilsEl.querySelectorAll('.u'), function (b) {
      var z = b.getAttribute('data-z'), focus = hs.zone === z && hs.u === Number(b.getAttribute('data-i'));
      b.className = b.className.replace(/\s+is-focus/g, '') + (focus ? ' is-focus' : '');
      if (focus) focused = b;
    });
    /* Icons only: no name under the focused icon while moving (only a save error is spelled out). */
    renderUtilFocusLabel(focused && S.err && (/ u-compact/.test(focused.className) || iconsOnly && !/ u-lamp/.test(focused.className)) ? focused : null);
  }
  function renderUtilFocusLabel(button) {
    var text, key, r, sr, scale, width, x;
    if (!button) { utilFocusLabel.className = 'util-focus-label'; utilFocusKey = ''; return; }
    text = S.err ? T('Not saved. OK tries again.') : button.getAttribute('aria-label');
    key = button.getAttribute('data-action') + '|' + text + '|' + homeFont();
    if (key !== utilFocusKey) {
      utilFocusLabel.className = 'util-focus-label'; utilFocusLabel.textContent = text;
      utilFocusLabel.offsetWidth;
      utilFocusKey = key;
    }
    r = button.getBoundingClientRect(); sr = sceneEl.getBoundingClientRect(); scale = sr.width / 1920 || 1;
    width = Math.ceil(textWidth(text, 28, 500, -.2) + 8); x = (r.left + r.width / 2 - sr.left) / scale - width / 2;
    utilFocusLabel.style.width = width + 'px'; utilFocusLabel.style.left = clamp(x, 112, 1808 - width) + 'px';
    utilFocusLabel.style.top = ((S.c.topStyle === 'bar' ? 124 : 116) + fontShift('ui', 28)) + 'px';
    utilFocusLabel.className = 'util-focus-label is-on';
  }
  var dockTopY = 776;

  /* Everything on one shelf when it fits. Otherwise show five whole tiles and move the
     window one tile when focus passes an edge; the side cues show that more apps exist. */
  /* Tiles: the same row with a gap between separate tiles. */
  /* Modern dock: low tiles like the top bar's widgets. Both puts the name beside the icon, in tiles of one width. */
  /* Icons only keeps the tile row of Tiles, drawn at 80 % (the name rises in on focus); Both and Text
     use low tiles, seven Both tiles across. */
  var MODERN_MODES = { both: { tw: 236, th: 96, pitch: 246 }, text: { tw: 232, th: 96, pitch: 244 } }, MODERN_ICON_SCALE = 0.8;
  function modernScale() { return S.c.dockStyle === 'modern' && S.c.apps === 'icons' ? MODERN_ICON_SCALE : 1; }
  function dockMode() { var m = DOCK_MODES[S.c.apps]; return S.c.dockStyle === 'modern' && MODERN_MODES[S.c.apps] ? MODERN_MODES[S.c.apps] : S.c.dockStyle !== 'shelf' ? { tw: m.tw, th: m.th, pitch: m.pitch + 12 } : m; }
  function dockGeom(n) {
    var m = dockMode(), contentW = n > 0 ? (n - 1) * m.pitch + m.tw : 0, fits = n > 0 && contentW <= (S.c.dockStyle === 'modern' ? (modernScale() !== 1 ? 1760 / modernScale() : 1792) : S.c.dockStyle !== 'shelf' ? 1760 : 1696);
    var vis = fits ? n : Math.max(1, Math.min(S.c.dockStyle === 'modern' ? Math.floor((1792 + m.pitch - m.tw) / m.pitch) : 5, n)), shelfW = fits ? contentW : vis * m.pitch - 8, w = shelfW + 32;
    if (n < 0) { w = 912; shelfW = 880; vis = 0; }
    var g = { x: Math.round((1920 - w) / 2), y: DOCK_BOTTOM - m.th - 32, h: m.th + 32, w: w, shelf: shelfW, vis: vis, empty: n < 0, tw: m.tw, th: m.th, pitch: m.pitch, s: 1 };
    /* Modern dock: the tiles end 14 px above the bottom edge, like the top bar's widgets 14 px below the top. */
    if (S.c.dockStyle === 'modern') { g.s = modernScale(); g.y = Math.round(1080 - 14 + 16 * g.s - g.h); }
    return g;
  }
  /* An eased fade: solid glass up to `solid` %, then thinning out without a visible step. */
  var FADE_STEPS = [[0, 1], [.08, .92], [.17, .8], [.27, .65], [.37, .5], [.47, .36], [.57, .24], [.68, .14], [.79, .07], [.9, .025], [1, 0]];
  function fadeGradient(dir, solid, alpha, rgb) {
    return 'linear-gradient(' + dir + ',rgba(' + rgb + ',' + alpha + ') 0,' + FADE_STEPS.map(function (p) {
      return 'rgba(' + rgb + ',' + (alpha * p[1]).toFixed(3) + ') ' + (solid + (100 - solid) * p[0]).toFixed(1) + '%';
    }).join(',') + ')';
  }
  var bottomBarKey = '';
  function paintBottomBar(top) {
    var el = $('bottomBar'), solidH = 1080 - top - 2, h = solidH * 2, key = h + '|' + S.c.bg;
    if (!el || key === bottomBarKey) return;
    bottomBarKey = key;
    el.style.height = h + 'px';
    el.style.background = S.c.bg === 'dark' ? fadeGradient('0deg', solidH / h * 100, .07, '255,255,255') : fadeGradient('0deg', solidH / h * 100, .62, '12,16,18');
  }
  /* Where the (possibly scaled) dock is on screen; scaling is about the bottom centre. */
  function dockVisual(g) { var b = g.y + g.h; return { x: 960 + (g.x - 960) * g.s, y: b - g.h * g.s, w: g.w * g.s, h: g.h * g.s, map: function (x) { return 960 + (x - 960) * g.s; } }; }
  function dockOffset(n, i, g) {
    var first = clamp(scroll.first, 0, Math.max(0, n - g.vis));
    if (i < first) first = i;
    if (i > first + g.vis - 1) first = i - g.vis + 1;
    if (!S.reflow) scroll.first = first;
    return first * g.pitch;
  }
  /* Shorter names for the narrow Modern dock tiles. */
  var SHORT_NAMES = { 'Nintendo Switch': 'Nintendo', 'Nuvio Legacy': 'Nuvio' };
  function shortName(name) { return SHORT_NAMES[name] || name; }
  function dockTileHtml(it, full) {
    var a, body;
    if (it.kind === 'add') return '<span class="add">' + icon('plus') + '</span><span class="label">' + T(full ? 'Home is full' : 'Add app') + '</span>';
    a = app(it.id);
    var name = S.c.dockStyle === 'modern' && S.c.apps !== 'icons' ? shortName(a.name) : a.name;
    body = S.c.apps === 'text' ? '' : dockAppMark(a);
    if (S.c.apps !== 'text') body = '<span class="dock-icon' + (S.c.apps === 'icons' ? ' dock-icon-solo' : '') + '">' + body + '</span>';
    return body + (S.c.apps === 'icons' ? '<span class="label icon-name"><span class="label-ink">' + esc(a.name) + '</span></span>' : '<span class="label' + (S.c.apps === 'both' ? ' dock-label' : '') + '" style="font-size:' + dockLabelSize(a.id) + 'px' + (S.c.apps === 'text' ? ';top:' + (28 + fontShift('primary', dockLabelSize(a.id))) + 'px' : '') + '"><span class="label-ink">' + esc(name) + '</span></span>') + '<span class="nudge nudge-l">' + icon('left') + '</span><span class="nudge nudge-r">' + icon('right') + '</span>';
  }
  function renderDock(hs) {
    var items = hs.items, n = items.length, empty = hs.mode !== 'arrange' && !n, g = dockGeom(empty ? -1 : n);
    var anchor = clamp(hs.i, 0, Math.max(0, n - 1)), off = empty ? 0 : dockOffset(n, anchor, g);
    var full = hs.arr ? live(hs.arr.slots).length >= CAP : false, ns = hs.arr ? hs.arr.slots.length : n;
    /* With focus up in the Home controls or on the song, no tile looks selected; Down still returns to it. */
    var tileFocus = hs.zone === 'apps' || hs.zone === 'tiles', tileSel = hs.zone === 'act' || hs.zone === 'ctl' || hs.zone === 'preview';
    var focusItem = items[anchor], s, ax, label, width;

    dock.className = 'dock' + (empty ? ' is-empty' : '');
    dock.style.left = g.x + 'px'; dock.style.top = g.y + 'px'; dock.style.width = g.w + 'px'; dock.style.height = g.h + 'px';
    dock.style.setProperty('--tile-w', g.tw + 'px'); dock.style.setProperty('--tile-h', g.th + 'px'); dock.style.setProperty('--dock-h', g.h + 'px');
    dock.style.setProperty('--nudge-top', ((g.th - 48) / 2) + 'px');
    var vg = dockVisual(g);
    dock.style.transformOrigin = '50% 100%'; dock.style.transform = g.s !== 1 ? 'scale(' + g.s + ')' : '';
    dockAnchorCenter = vg.map(g.x + 16 + anchor * g.pitch - off + g.tw / 2); dockTopY = Math.round(vg.y);
    dockAction.style.top = (vg.y - 80) + 'px';
    if (S.c.dockStyle === 'modern') paintBottomBar(vg.y);
    IMG.mat.style.left = (-g.x) + 'px'; IMG.mat.style.top = (-g.y) + 'px';
    IMG.mat.style.transformOrigin = '960px ' + (g.y + g.h / 2) + 'px';
    matScrim.style.left = (-g.x) + 'px'; matScrim.style.top = (SCRIM_Y - g.y) + 'px';
    matScrim.style.transformOrigin = '960px ' + (g.y + g.h / 2 - SCRIM_Y) + 'px';
    shelf.style.width = g.shelf + 'px';

    keyed(track, empty ? [] : items, function (el, it, i) {
      var a = it.id ? app(it.id) : null, left = i * g.pitch, focus = tileFocus && i === anchor, sel = tileSel && i === anchor;
      var lifted = hs.lifted && i === anchor;
      setContent(el, it.kind + '|' + (it.id || '') + '|' + (it.id ? dockLabelSize(it.id) : full) + '|' + S.c.bg + '|' + S.c.apps + '|' + S.c.iconStyle + '|' + S.c.dockStyle + '|' + homeFont(), '<span class="tile-content">' + dockTileHtml(it, full) + '</span>');
      el.className = 'tile k-' + it.kind + (focus ? ' is-focus' : '') + (sel ? ' is-sel' : '') + (lifted ? ' is-lifted' : '')
        + (a && !a.mark ? ' is-text' : '') + (it.kind === 'add' && full ? ' is-full' : '') + (it.kind === 'app' && S.press === it.id ? ' is-press' : '')
        + (lifted && i === 0 ? ' no-l' : '') + (lifted && i >= ns - 1 ? ' no-r' : '');
      el.style.transform = 'translate3d(' + left + 'px,0,0)';
      el.setAttribute('role', 'button');
      if (a) el.setAttribute('aria-label', a.name);
      if (hs.mode === 'arrange') attrs(el, 'tile', i, 'arrange.' + (it.kind === 'add' ? 'add' : (it.kind === 'ph' ? 'placeholder.' : 'tile.') + it.id));
      else attrs(el, 'app', i, 'home.app.' + it.id);
    });
    track.style.transform = 'translate3d(' + (-off) + 'px,0,0)';
    plate.className = 'plate' + (!n || empty || hs.zone === null ? '' : hs.lifted ? ' on-lift' : tileFocus ? ' on-focus' : tileSel ? ' on-sel' : '');
    plate.style.transform = 'translate3d(' + (anchor * g.pitch) + 'px,0,0)';

    cueL.style.left = (vg.x - 72) + 'px'; cueR.style.left = (vg.x + vg.w + 24) + 'px';
    cueL.style.top = cueR.style.top = (vg.y + vg.h / 2 - 24) + 'px';
    cueL.className = 'cue' + (!empty && scroll.first > 0 ? ' is-on' : '');
    cueR.className = 'cue' + (!empty && scroll.first + g.vis < n ? ' is-on' : '');

    ax = g.x + 16 + anchor * g.pitch - off;
    if (hs.mode === 'arrange' && !hs.lifted && (hs.zone === 'tiles' || hs.zone === 'act') && focusItem && focusItem.kind !== 'add') {
      s = hs.arr.slots[anchor];
      label = T(s.removed ? 'Restore {0}' : 'Remove {0}', app(s.id).name); width = actionWidth(label);
      ax = clamp(vg.map(ax) + (g.tw * g.s - width) / 2, 112, 1808 - width);
      setHTML(dockAction, '<span>' + esc(label) + '</span>');
      dockAction.className = 'dock-action is-on' + (hs.zone === 'act' ? ' is-focus' : '');
      dockAction.style.width = width + 'px';
      dockAction.style.transform = 'translate3d(' + ax + 'px,0,0)';
      attrs(dockAction, 'act', anchor, 'arrange.' + (s.removed ? 'restore.' : 'remove.') + s.id);
    } else {
      dockAction.className = 'dock-action';
      dockAction.removeAttribute('data-z'); dockAction.removeAttribute('data-action');
    }
    setHTML(dockEmpty, empty ? '<p>' + T('No apps on Home') + '</p><button type="button" tabindex="-1" class="btn' + (hs.zone === 'empty' ? ' is-focus' : '') + '" data-z="empty" data-i="0" data-action="home.add-apps">' + icon('plus') + '<span>' + T('Add apps') + '</span></button>' : '');
  }

  /* Sheets: a frame is built once per view/mode; fill() updates its slots. Persistent
     scrollers let transforms animate. */
  /* Opening a sheet from Home (Settings, All apps, a message …) fades it in over Home and lets its content
     settle into place, like the Wi‑Fi QR card, instead of cutting. Opacity and transform only. */
  /* Opening a sheet from Home (Settings, All apps …) the way the Wi‑Fi QR card opens, which is smooth on
     the TV: a light, always-present curtain (the same pre-blurred picture and shade the sheet uses, or on
     Dark its colour) fades in over Home first (220 ms, opacity only). The sheet is laid out meanwhile but
     not painted (visibility: hidden); once the curtain covers Home it appears on top of it, identical
     behind its content, and only its content fades in (200 ms). Then the curtain goes. Browser checks
     open sheets at once (ShoreQA.instantSheets) so their steps do not wait on the animation. */
  var sheetOpenTimer = null, sheetRevealTimer = null, sheetOpenUntil = 0, curtain = null;
  function syncCurtain(on) {
    var img;
    if (!curtain) {
      curtain = document.createElement('div'); curtain.className = 'sheet-curtain'; curtain.setAttribute('aria-hidden', 'true');
      curtain.innerHTML = '<img class="sheet-curtain-bg" alt=""><div class="sheet-curtain-shade"></div>';
      sheetEl.parentNode.insertBefore(curtain, sheetEl);
    }
    img = curtain.firstChild;
    if (S.c.bg === 'photo' && IMG.bg.src && img._src !== IMG.bg.src) { img._src = IMG.bg.src; img.src = IMG.bg.src; }
    if (on !== undefined) curtain.className = 'sheet-curtain' + (on ? ' is-on' : ' is-instant');
  }
  /* The curtain goes at once, with no fade, in the same step as the sheet drops back to its usual stacking:
     fading out, it would sit above the open sheet for a moment and flash its empty backdrop (0.49 on the TV). */
  function endSheetOpening() {
    clearTimeout(sheetOpenTimer); clearTimeout(sheetRevealTimer); sheetOpenUntil = 0;
    syncCurtain(false);
    stage.classList.remove('sheet-opening'); sheetEl.classList.remove('is-waiting'); sheetEl.classList.remove('is-revealing');
  }
  /* Closing back to Home, like Now playing and the Wi‑Fi QR card. Home stays drawn beneath sheets (0.57.7).
     On Back the sheet holds still for two frames, raised above Home, while its backdrop and content get
     their own layers; then they fade separately (style.css, 0.57.8) and the sheet is hidden. Home never
     draws above it. Opening another sheet meanwhile cancels it. Browser checks close at once (instantSheets). */
  var sheetClosing = false, sheetCloseTimer = null;
  function nextFrame(fn) { if (window.requestAnimationFrame) requestAnimationFrame(fn); else setTimeout(fn, 16); }
  function stopSheetClose() {
    clearTimeout(sheetCloseTimer); sheetCloseTimer = null; sheetClosing = false;
    sheetEl.classList.remove('is-closing-hold'); sheetEl.classList.remove('is-closing');
  }
  function finishSheetClose() {
    stopSheetClose(); sheetEl.hidden = true;
    sheetView.hidden = true; sheetView.removeAttribute('aria-modal'); sheetView.innerHTML = ''; sheetKey = '';
  }
  function renderSheet(t, sheet) {
    var v = V[t.id], key, wasHidden = sheetEl.hidden, hide = !(sheet || isSettingsDetail(t));
    if (hide && sheetClosing) { sceneEl.setAttribute('aria-hidden', 'false'); return; }
    if (!hide && sheetClosing) stopSheetClose();
    if (hide && !wasHidden && !QA.instantSheets) {
      endSheetOpening();
      sheetClosing = true;
      sheetEl.classList.add('is-closing-hold'); sheetView.removeAttribute('aria-modal'); sceneEl.setAttribute('aria-hidden', 'false');
      nextFrame(function () { nextFrame(function () {
        if (!sheetClosing) return;
        sheetEl.classList.add('is-closing');
        sheetCloseTimer = setTimeout(finishSheetClose, 440);
      }); });
      return;
    }
    sheetEl.hidden = hide;
    syncCurtain();
    if (sheetEl.hidden && sheetOpenUntil) endSheetOpening();
    if (wasHidden && !sheetEl.hidden && !QA.instantSheets) {
      endSheetOpening();
      sheetOpenUntil = Date.now() + 900; stage.classList.add('sheet-opening');
      sheetEl.classList.add('is-waiting');
      syncCurtain(true);
      sheetRevealTimer = setTimeout(function () {
        sheetEl.classList.remove('is-waiting'); sheetEl.classList.add('is-revealing');
        sheetOpenTimer = setTimeout(endSheetOpening, 420);
      }, 240);
    }
    sheetView.hidden = !sheet;
    if (sheet) sheetView.setAttribute('aria-modal', 'true');
    else sheetView.removeAttribute('aria-modal');
    sceneEl.setAttribute('aria-hidden', sheet || isSettingsDetail(t) ? 'true' : 'false');
    if (!sheet) { sheetView.innerHTML = ''; sheetKey = ''; return; }
    key = t.id + '|' + (t.mode || '') + '|' + (t.msg || '') + '|' + (t.field || '') + '|' + S.c.lang + '|' + S.c.bg;
    if (key !== sheetKey) {
      sheetView.innerHTML = FRAMES[t.id](t);
      sheetKey = key; slotEls = {};
      Array.prototype.forEach.call(sheetView.querySelectorAll('[data-slot]'), function (el) { slotEls[el.getAttribute('data-slot')] = el; });
    }
    if (t.id !== 'editor') sheetView.className = 'view';
    FILLS[t.id](t, slotEls);
  }
  /* Settings pages are cards of rows. The heading of each card, by page and section. */
  var CARD_HEADS = {
    background: { bg: 'Background', wall: 'Background', rotation: 'Background' },
    layout: { layout: 'Bottom bar: apps', apps: 'Bottom bar: apps', iconStyle: 'Bottom bar: apps', topStyle: 'Top bar: widgets and controls', controls: 'Top bar: widgets and controls', switchStyle: 'Top bar: widgets and controls' },
    typography: { clockStyle: 'Clock', font: 'Home text', focus: 'Focus', material: 'Focus', settingsLook: 'Settings' },
    focus: { clockStyle: 'Clock', font: 'Home text', focus: 'Focus', material: 'Focus', settingsLook: 'Settings' },
    region: { clock: 'Clock', clockPos: 'Clock', seconds: 'Clock', date: 'Date and weather', weather: 'Date and weather', dateinfo: 'Date and weather' },
    rotation: { mode: 'Rotation' },
    wifiqr: { ssid: 'Network', pass: 'Network', sec: 'Network' },
    system: { backup: 'Backup', thistv: 'This TV', version: 'About' }
  };
  /* Pages whose changes show on Home keep the live preview on the right; the others use the width. */
  var PREVIEW_GROUPS = { background: 1, layout: 1, typography: 1, focus: 1, region: 1, dateinfo: 1 };
  /* Sections with the same heading share one card, in the order the headings first appear. */
  function detailCards(t) {
    var heads = CARD_HEADS[t.group] || {}, cards = [], byHead = {};
    detailSections(t).forEach(function (section, n) {
      var head = heads[section.id] !== undefined ? T(heads[section.id]) : section.group || (isSelect(section) ? '' : section.title || ''), key = heads[section.id] !== undefined || section.group ? 'h:' + head : 's:' + n;
      if (!byHead[key]) { byHead[key] = { head: head, sections: [] }; cards.push(byHead[key]); }
      byHead[key].sections.push(section);
    });
    return cards;
  }
  /* Metro (0.80.46): a connection's page starts with a card of how it stands. */
  function pageHeroHtml(t) {
    var ico, head, sub = '', chips = [], n;
    function chip(text, dot) { return '<span class="sd-chip">' + (dot ? '<i class="sd-dot is-' + dot + '"></i>' : '') + esc(text) + '</span>'; }
    if (t.group === 'alexa' && FA) {
      ico = 'alexa'; head = T(alexaOn() ? 'Connected' : 'Not connected');
      if (alexaOn()) {
        n = alexa.list ? alexa.list.length : 0;
        if (n) chips.push(chip(T('{0} devices', n)));
        chips.push(chip(T('{0} values on Home', S.c.alexaReadings.length)), chip(T('{0} switches on Home', S.c.alexaSwitches.length)));
        if (S.c.alexaGroups.length) chips.push(chip(T('{0} groups', S.c.alexaGroups.length)));
      }
    } else if (t.group === 'spotify' && FS) {
      ico = 'note'; head = T(spotifyOn() ? 'Connected' : 'Not connected');
      if (spotifyOn()) sub = spot.now ? spot.now.title + (spot.now.artist ? ' · ' + spot.now.artist : '') : T('Nothing playing');
    } else if (t.group === 'calendar' && FC) {
      ico = 'calendar'; head = T(FC.connected() ? 'Connected' : 'Not connected');
      if (FC.connected()) chips.push(chip(T('{0} calendars', FC.list().length)));
    } else if (t.group === 'bkk' && FT) {
      ico = 'bus'; head = T(bkkOn() ? 'Connected' : 'Not connected');
      if (bkkOn()) chips.push(chip(T('{0} departures followed', FT.picks().length)));
    } else if (t.group === 'kifli' && FK) {
      ico = 'van'; head = T(kifliOn() ? 'Connected' : 'Not connected');
      if (kifliOn()) sub = kif.next ? kifliLine(kif.next) : T('No delivery on the way');
    } else return '';
    if (head === T('Connected')) chips.unshift(chip(head, 'ok'));
    return '<div class="set-hero-card"><span class="hero-ico" aria-hidden="true">' + icon(ico) + '</span><span class="hero-text"><b>' + esc(T(DETAIL_NAMES[t.group])) + '</b>'
      + (sub ? '<span class="hero-sub">' + esc(sub) + '</span>' : head !== T('Connected') ? '<span class="hero-sub">' + esc(head) + '</span>' : '') + (chips.length ? '<span class="sd-chips">' + chips.join('') + '</span>' : '') + '</span></div>';
  }
  function detailCardsHtml(t, command) {
    var cards = detailCards(t).map(function (c) { return { head: c.head, sections: c.sections, html: '' }; });
    cards.forEach(function (card) { card.sections.forEach(function (section) {
      card.html += isSelect(section) ? selectRowHtml(t, section, command) : section.items.map(function (item) { return linkRowHtml(t, item, command, section, card.head); }).join('')
        + (section.reason ? '<p class="set-note">' + esc(section.reason) + '</p>' : '');
    }); });
    return '<div class="set-scroll">' + (metroOn() ? pageHeroHtml(t) : '') + cards.map(function (c) { return '<section class="set-card">' + (c.head ? '<h3 class="set-card-head">' + esc(c.head) + '</h3>' : '') + c.html + '</section>'; }).join('') + '</div>';
  }
  /* Metro rows start with an icon (0.80.42): by the row's action, else by its section, else the page's. */
  var ROW_ICONS = {
    bg: 'art', layout: 'layout', layoutView: 'layout', apps: 'apps', iconStyle: 'image', controls: 'wifi', switchStyle: 'lamp', homeLayout: 'arrange', homeArrange: 'arrange',
    clockStyle: 'clock', font: 'type', focus: 'focus', material: 'layers', settingsLook: 'settings', clock: 'clock', clockPos: 'clock', seconds: 'timer', date: 'calendar', weather: 'cloud',
    dateinfo: 'calendar', holidays: 'calendar', namedays: 'calendar', calShow: 'calendar', sec: 'lock', mode: 'refresh', spotifyShow: 'note', kifliShow: 'van', bkkShow: 'bus', bkkView: 'bus',
    'background.wallpaper': 'art', 'background.custom': 'phone', 'background.rotation': 'refresh', 'wifi.edit.ssid': 'wifi', 'wifi.edit.pass': 'lock',
    'backup.create': 'download', 'backup.restore': 'upload', 'system.samsung': 'home', 'system.version': 'info', 'system.pagecode': 'link', 'system.device.home': 'home', 'system.device.settings': 'settings',
    'conn.alexa': 'alexa', 'conn.spotify': 'note', 'conn.calendar': 'calendar', 'conn.bkk': 'bus', 'conn.livetv': 'tv', 'conn.kifli': 'van', 'alexa.list.keys': 'remote',
    'alexa.connect': 'alexa', 'alexa.list.readings': 'indoor', 'alexa.list.switches': 'lamp', 'alexa.list.groups': 'lampOn', 'alexa.list.icons': 'image', 'alexa.list.details': 'info',
    'spotify.connect': 'note', 'kifli.connect': 'van', 'bkk.connect': 'bus', 'bkk.route': 'bus', 'calendar.connect': 'calendar', 'calendar.item': 'calendar', 'dateinfo.calendars': 'calendar',
    'home.arrange': 'arrange', 'home.widths': 'layout', 'region.dateinfo': 'calendar',
    'livetv.open': 'tv', 'livetv.refresh': 'refresh', 'livetv.buffer': 'clock', 'livetv.connect': 'phone', 'livetv.type': 'keyboard', 'livetv.usbprobe': 'usb', 'livetv.shift': 'record',
    'livetv.sort': 'sort', 'livetv.tabs': 'apps', 'livetv.check': 'check', 'livetv.power': 'power', 'livetv.poweralexa': 'alexa', 'livetv.ratings': 'star', 'livetv.ratingsForget': 'trash',
    'livetv.reclate': 'record', 'livetv.scale': 'type', 'livetv.forget': 'trash', 'livetv.list': 'list',
    'livetv.guide': 'calendar', 'livetv.guide.add': 'plus', 'livetv.guide.auto': 'calendar'
  };
  var PAGE_ICONS = { background: 'art', layout: 'layout', typography: 'type', focus: 'type', region: 'clock', dateinfo: 'calendar', rotation: 'refresh', wifiqr: 'wifiqr', system: 'settings',
    connections: 'plug', alexa: 'alexa', spotify: 'note', calendar: 'calendar', kifli: 'van', bkk: 'bus', livetv: 'tv' };
  function rowIcon(t, action, section) {
    var name = ROW_ICONS[action] || ROW_ICONS[String(action).replace(/\.[^.]*$/, '')] || (/signout$/.test(action) ? 'signout' : '') || (section && ROW_ICONS[section.id]) || PAGE_ICONS[t.group] || 'settings';
    return metroOn() ? '<span class="set-ico" aria-hidden="true">' + icon(SVG[name] ? name : 'settings') + '</span>' : '';
  }
  function optionLabel(item) { return item.axis && item.value === 'both' ? T('Icons and text') : item.label; }
  /* Metro (0.80.45): a choice of On or Off is a switch, which OK flips; any other choice opens under its row
     (an expander): pictures in a row where the choices have them, else a list with radio buttons. */
  var MINI_AXES = { clockStyle: 1, font: 1, clock: 1, clockPos: 1, bg: 1, layoutView: 1, settingsLook: 1, controls: 1, switchStyle: 1, apps: 1, iconStyle: 1, homeLayout: 1, focus: 1, material: 1, weather: 1, wifiSec: 1 };
  function isToggle(section) {
    var v = section.items.map(function (x) { return x.value; }).sort().join();
    return section.items.length === 2 && v === 'off,on';
  }
  function selectRowMetro(t, section, command) {
    var it = selectItem(section), open = t.drop && t.drop.id === section.id, cur = section.items.filter(function (x) { return S.c[x.axis] === x.value; })[0], on, pics;
    if (isToggle(section)) {
      on = cur && cur.value === 'on';
      return '<div class="set-select-wrap is-toggle">' + command(it, rowIcon(t, it.action, section) + '<span class="set-label">' + esc(section.title || '') + '</span><span class="set-value">' + esc(T(on ? 'On' : 'Off')) + '</span><span class="set-switch' + (on ? ' is-on' : '') + '" aria-hidden="true"></span>', 'set-row set-select')
        + (section.reason ? '<p class="set-note">' + esc(section.reason) + '</p>' : '') + '</div>';
    }
    pics = MINI_AXES[section.items[0].axis];
    return '<div class="set-select-wrap' + (open ? ' is-open' : '') + '">'
      + command(it, rowIcon(t, it.action, section) + '<span class="set-label">' + esc(section.title || '') + '</span><span class="set-value">' + esc(cur ? optionLabel(cur) : '') + '</span>' + icon('down', 'set-chev'), 'set-row set-select')
      + '<div class="select-pop' + (pics ? ' is-pics' : ' is-list') + '" role="radiogroup" aria-label="' + esc(section.title || '') + '">' + section.items.map(function (item, i) {
        var applied = S.c[item.axis] === item.value;
        return '<button type="button" tabindex="-1" class="setting-choice select-opt' + (open && t.drop.i === i ? ' is-focus' : '') + (applied ? ' is-applied' : '') + (item.disabled ? ' is-disabled' : '') + '" role="radio" aria-checked="' + applied + '" aria-disabled="' + !!item.disabled + '"'
          + ' data-drop="1" data-z="detail" data-i="0" data-id="' + item.action + '" data-action="' + item.action + '">'
          + (pics ? '<span class="cc-mini">' + choiceMini(item) + '</span>' : '<span class="opt-radio" aria-hidden="true"></span>')
          + '<span class="setting-name">' + esc(optionLabel(item)) + '</span>' + (pics && applied ? '<span class="cc-now">' + icon('check') + esc(T('Current')) + '</span>' : '') + '</button>';
      }).join('') + '</div>' + (section.reason ? '<p class="set-note">' + esc(section.reason) + '</p>' : '') + '</div>';
  }
  function selectRowHtml(t, section, command) {
    if (metroOn()) return selectRowMetro(t, section, command);
    var it = selectItem(section), open = t.drop && t.drop.id === section.id, cur = section.items.filter(function (x) { return S.c[x.axis] === x.value; })[0];
    var value = cur ? optionLabel(cur) : '';
    return '<div class="set-select-wrap' + (open ? ' is-open' : '') + '">'
      + command(it, rowIcon(t, it.action, section) + '<span class="set-label">' + esc(section.title || '') + '</span><span class="set-value">' + esc(value) + '</span>' + icon('down', 'set-chev'), 'set-row set-select')
      + ('<div class="select-pop" role="radiogroup" aria-label="' + esc(section.title || '') + '">' + section.items.map(function (item, i) {
        var applied = S.c[item.axis] === item.value;
        return '<button type="button" tabindex="-1" class="setting-choice select-opt' + (open && t.drop.i === i ? ' is-focus' : '') + (applied ? ' is-applied' : '') + (item.disabled ? ' is-disabled' : '') + '" role="radio" aria-checked="' + applied + '" aria-disabled="' + !!item.disabled + '"'
          + ' data-drop="1" data-z="detail" data-i="0" data-id="' + item.action + '" data-action="' + item.action + '"><span class="setting-name">' + esc(optionLabel(item)) + '</span><span class="setting-tick" aria-hidden="true">' + (applied ? icon('check') : '') + '</span></button>';
      }).join('') + '</div>') + (section.reason ? '<p class="set-note">' + esc(section.reason) + '</p>' : '') + '</div>';
  }
  function linkRowHtml(t, item, command, section, head) {
    /* A one-item section reads as "Title  value": Wallpaper · Misty coast, Rotation · Fixed. */
    var titled = section && section.title && section.title !== head && (section.items.length === 1 || item.thumbnail);
    var label = titled ? section.title : item.label, value = titled ? item.label : item.description || '', body = '';
    /* Metro (0.80.46): a row that changes in place reads "Name: value"; the name stands on the left and the value
       in a capsule at the right, or a switch where it is On or Off. */
    if (metroOn() && item.ok === 'Change' && !titled && label.indexOf(': ') > 0) {
      var named = label.slice(0, label.indexOf(': ')), now = label.slice(label.indexOf(': ') + 2);
      now = now.charAt(0).toUpperCase() + now.slice(1);
      return command(item, rowIcon(t, item.action, section) + '<span class="set-label">' + esc(named) + '</span>' + (value ? '<span class="set-value">' + esc(value) + '</span>' : '')
        + (item.toggle !== undefined ? '<span class="set-now">' + esc(T(item.toggle ? 'On' : 'Off')) + '</span><span class="set-switch' + (item.toggle ? ' is-on' : '') + '" aria-hidden="true"></span>' : '<span class="set-pill">' + esc(now) + '</span>'),
        'set-row set-link is-inplace is-split' + (value ? ' has-desc' : ''));
    }
    /* Metro (0.80.45): Open Live TV is the page's head card: the counts and states, and its button. */
    if (metroOn() && item.action === 'livetv.open') return command(item, '<span class="hero-ico" aria-hidden="true">' + icon('tv') + '</span><span class="hero-text">' + livetvHeroHtml() + '</span><span class="hero-btn">' + esc(T('Open Live TV')) + '</span>', 'set-row set-hero');
    /* A wallpaper's row shows its picture where the icon would be. */
    body += (item.thumbnail ? '' : rowIcon(t, item.action, section)) + '<span class="set-label">' + esc(label) + '</span>';
    if (item.phone) body += '<span class="setting-swatch setting-phone" aria-hidden="true">' + icon('phone') + '</span>';
    if (item.thumbnail) body += '<img class="setting-swatch" src="' + esc(wallAsset(S.c.wall, 'thumb')) + '" alt="">';
    /* A row that changes a value in place (item.ok) has no chevron: nothing opens (0.80.18). */
    body += (value ? '<span class="set-value">' + esc(value) + '</span>' : '') + (item.status ? '<span class="set-status">' + esc(item.status) + '</span>' : '') + (item.ok ? '' : icon('right', 'set-chev'));
    return command(item, body, 'set-row set-link' + (item.ok ? ' is-inplace' : '') + (!titled && value.length > 34 ? ' is-long' : '') + (!titled && value.length > 26 ? ' has-desc' : ''));
  }
  /* Metro pages without the Home preview (0.80.41): the right side tells about the focused row: its name,
     its value and the whole description, which the rows themselves leave out (a section's note stays
     under its rows). */
  function detailPanelHtml(t, selected) {
    var title = '', value = '', body = '', cur, list = selected && listOfAction(selected.action), pv;
    if (!selected || selected.action === 'settings.back' || selected.action === 'settings.retry') return '';
    /* A row that opens a list shows the list itself (0.80.44); OK takes the focus into it. */
    if (list) {
      pv = { id: 'alexalist', mode: list.mode, cal: list.cal, top: 0, f: { i: -1 } };
      if (LIST_NEEDS_DEVICES[list.mode] && alexaOn() && !alexa.list && !alexa.loading && !alexa.listErr) setTimeout(loadAlexaList, 0);
      return alexaPanelHtml(pv, false);
    }
    if (selected.select) {
      title = selected.select.title || '';
      cur = selected.select.items.filter(function (x) { return S.c[x.axis] === x.value; })[0];
      value = cur ? optionLabel(cur) : '';
    } else detailCards(t).forEach(function (card) { card.sections.forEach(function (section) {
      if (isSelect(section) || !section.items.some(function (it) { return it.action === selected.action; })) return;
      var titled = section.title && section.title !== card.head && (section.items.length === 1 || selected.thumbnail);
      title = titled ? section.title : selected.label;
      if (titled) value = selected.label;
      else if ((selected.description || '').length > 26) body = selected.description;
      else value = selected.description || '';
      if (selected.status) value = selected.status;
    }); });
    if (!title) return '';
    return '<h3 class="sd-title">' + esc(title) + '</h3>' + (value ? '<span class="sd-value">' + esc(value) + '</span>' : '') + (body ? '<p class="sd-body">' + esc(body) + '</p>' : '')
      + (selected.action === 'livetv.open' ? livetvPanelHtml() : '');
  }
  /* Open Live TV's panel (0.80.42): how many channels, playlists and channels with a guide; how many answer
     (when the check is on), when the playlist was read, and the recordings. */
  function livetvHeroHtml() {
    var g = FI.guide(), up = FI.upCount ? FI.upCount() : null, recs = recOn() ? REC.list().length : 0, chips = [];
    if (up && FI.checking() && up.ok) chips.push('<span class="sd-chip"><i class="sd-dot is-ok"></i>' + esc(T('{0} answering', up.ok)) + '</span>');
    if (up && up.down) chips.push('<span class="sd-chip"><i class="sd-dot is-down"></i>' + esc(T('{0} not answering', up.down)) + '</span>');
    if (recs) chips.push('<span class="sd-chip">' + esc(T('Recordings {0}', recs)) + '</span>');
    return '<b>' + esc(T('{0} channels', FI.channels().length) + ' · ' + T(FI.lists().length > 1 ? '{0} playlists' : '{0} playlist', FI.lists().length)) + '</b>'
      + '<span class="hero-sub">' + esc([g.state === 'ready' ? T('Programme guide for {0} channels', g.channels) : '', FI.readAt() ? T('Read at {0}', fmtHM(FI.readAt())) : ''].filter(Boolean).join(' · ')) + '</span>'
      + (chips.length ? '<span class="sd-chips">' + chips.join('') + '</span>' : '');
  }
  function livetvPanelHtml() {
    var g = FI.guide(), up = FI.upCount ? FI.upCount() : null, recs = recOn() ? REC.list().length : 0, chips = [];
    function stat(n, label) { return '<span class="sd-stat"><em>' + n + '</em><span>' + esc(label) + '</span></span>'; }
    if (up && FI.checking() && up.ok) chips.push('<span class="sd-chip"><i class="sd-dot is-ok"></i>' + esc(T('{0} answering', up.ok)) + '</span>');
    if (up && up.down) chips.push('<span class="sd-chip"><i class="sd-dot is-down"></i>' + esc(T('{0} not answering', up.down)) + '</span>');
    if (FI.readAt()) chips.push('<span class="sd-chip">' + esc(T('Read at {0}', fmtHM(FI.readAt()))) + '</span>');
    if (recs) chips.push('<span class="sd-chip">' + esc(T('Recordings {0}', recs)) + '</span>');
    return '<span class="sd-stats">' + stat(FI.channels().length, T('Channels')) + stat(FI.lists().length, T('Playlists')) + stat(g.state === 'ready' ? g.channels : 0, T('With a guide')) + '</span>'
      + (chips.length ? '<span class="sd-chips">' + chips.join('') + '</span>' : '');
  }
  /* Metro (0.80.42): an open choice list is a row of cards beside the list (under the Home preview, or where
     the panel is), each with a small picture of what it does where one says more than its name; ◀ ▶ (or
     ▲ ▼) move, OK applies, Back closes. */
  function choiceMini(item) {
    var a = item.axis, v = item.value, box = function (inner, cls) { return '<span class="cm-screen' + (cls ? ' ' + cls : '') + '">' + inner + '</span>'; };
    if (a === 'clockStyle') return v === 'flip' ? '<span class="cm-clock cm-flip"><i>18</i><i>17</i></span>' : '<span class="cm-clock cm-' + v + '">18:17</span>';
    if (a === 'font') return '<span class="cm-font" style="font-family:\'' + FONTS[v].family + '\',Manrope,sans-serif">Aa</span>';
    if (a === 'clock') return '<span class="cm-clock">' + (v === '12' ? '6:17<small>PM</small>' : '18:17') + '</span>';
    if (a === 'seconds') return '<span class="cm-clock">18:17' + (v === 'on' ? '<small>:42</small>' : '') + '</span>';
    if (a === 'date') return '<span class="cm-clock cm-stack">18:17' + (v === 'on' ? '<small>' + esc(dateText()) + '</small>' : '') + '</span>';
    if (a === 'clockPos') return box('<i class="cm-dot cm-at-' + v + '"></i>');
    if (a === 'bg') return v === 'photo' ? '<img class="cm-photo" src="' + esc(wallAsset(S.c.wall, 'thumb')) + '" alt="">' : box('', 'is-dark');
    if (a === 'layoutView') return box(v === 'tiles' ? '<i class="cm-tiles"></i>' : '<i class="cm-dock' + (v === 'modern' ? ' is-float' : '') + '"></i>');
    if (a === 'settingsLook') return box('<i class="cm-look is-' + v + '"></i>');
    /* 0.80.43: the Home pieces themselves, shown as the choice would show them. */
    if (a === 'controls') return '<span class="cm-bar">' + [['wifiqr', T('Wi‑Fi QR')], ['apps', T('All apps')], ['settings', T('Settings')]].map(function (x) {
      return '<span class="cm-ctl">' + (v !== 'text' ? icon(x[0]) : '') + (v !== 'icons' ? '<b>' + esc(x[1]) + '</b>' : '') + '</span>'; }).join('') + '</span>';
    if (a === 'switchStyle') return '<span class="cm-bar">' + [['lamp', T('Lamp')], ['fan', T('Fan')]].map(function (x) {
      return '<span class="cm-ctl cm-switch">' + (v !== 'text' ? icon(x[0]) : '') + (v !== 'icons' ? '<b>' + esc(x[1]) + '</b>' : '') + '</span>'; }).join('') + '</span>';
    if (a === 'apps') return '<span class="cm-bar">' + S.c.home.slice(0, 3).map(function (id) { var x = app(id); return x ? '<span class="cm-ctl cm-app">' + (v !== 'text' ? smallMark(x) : '') + (v !== 'icons' ? '<b>' + esc(x.name) + '</b>' : '') + '</span>' : ''; }).join('') + '</span>';
    if (a === 'iconStyle') return '<span class="cm-bar">' + ['#e5484d', '#3ecf7a', '#4f8cff'].map(function (c) { return '<i class="cm-ic" style="' + (v === 'color' ? 'background:' + c : 'box-shadow:inset 0 0 0 2px #f6f1e7') + '"></i>'; }).join('') + '</span>';
    if (a === 'homeLayout') return box(v === 'custom' ? '<i class="cm-cell" style="left:8px;top:8px;width:54px;height:28px"></i><i class="cm-cell" style="left:68px;top:8px;width:56px;height:28px"></i><i class="cm-cell" style="left:8px;top:40px;width:116px;height:14px"></i>'
      : '<i class="cm-dot cm-at-center" style="top:18px"></i><i class="cm-cell" style="left:30px;top:40px;width:72px;height:10px"></i>');
    if (a === 'focus') return v === 'glass' ? '<span class="cm-focus is-glass">Aa</span>' : '<span class="cm-focus is-type">Aa</span>';
    if (a === 'material') return box('<i class="cm-pane is-' + v + '"></i>');
    if (a === 'weather') return '<span class="cm-clock cm-stack">18:17' + (v === 'off' ? '' : '<small>' + (v === 'day' ? '12° · 15°/7°' : '12°') + '</small>') + '</span>';
    if (a === 'wifiSec') return '<span class="cm-icon">' + icon(v === 'nopass' ? 'wifi' : 'lock') + '</span>';
    return '<span class="cm-icon">' + icon(SVG[ROW_ICONS[a]] ? ROW_ICONS[a] : 'settings') + '</span>';
  }
  function choiceCardsHtml(t) {
    var opts = dropOptions(t);
    if (!opts.length) return '';
    return '<div class="choice-cards' + (opts.length <= 4 ? ' is-few' : '') + '" role="radiogroup">' + opts.map(function (item, i) {
      var applied = S.c[item.axis] === item.value;
      return '<button type="button" tabindex="-1" class="choice-card' + (t.drop.i === i ? ' is-focus' : '') + (applied ? ' is-applied' : '') + (item.disabled ? ' is-disabled' : '') + '" role="radio" aria-checked="' + applied + '" aria-disabled="' + !!item.disabled + '"'
        + ' data-drop="1" data-z="detail" data-i="0" data-id="' + item.action + '" data-action="' + item.action + '"><span class="cc-mini">' + choiceMini(item) + '</span><span class="cc-name">' + esc(optionLabel(item)) + '</span>'
        + (applied ? '<span class="cc-now">' + icon('check') + esc(T('Current')) + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  /* More cards than fit: the row moves so the focused one shows, and fades where more is out of sight. */
  function placeChoiceCards(t) {
    setHTML(appearanceChoices, metroOn() && t.drop ? choiceCardsHtml(t) : '');
    placeCardRow('choice-area' + (PREVIEW_GROUPS[t.group] ? ' is-under' : ' is-beside'));
  }
  function placeCardRow(cls) {
    var row, f, view, x = 0;
    appearanceChoices.className = cls;
    row = appearanceChoices.firstChild; f = row && (row.querySelector('.choice-card.is-focus') || row.querySelector('.choice-card.is-applied'));
    if (!row || !f) return;
    view = appearanceChoices.clientWidth || 900;
    if (row.scrollWidth > view + 1) x = clamp(f.offsetLeft + f.offsetWidth / 2 - view / 2, 0, row.scrollWidth - view);
    row.style.transform = x ? 'translate3d(' + (-x) + 'px,0,0)' : '';
    appearanceChoices.className = cls + (x > 0 ? ' has-before' : '') + (row.scrollWidth - x > view + 1 ? ' has-after' : '');
  }
  /* Long pages scroll so the focused row (or an open list) stays in view. */
  function placeDetailRows() {
    var box = appearanceRows, el = box.querySelector('.set-scroll'), f, max = box.clientHeight || 740, y = 0, top, bottom, r0;
    if (!el) return;
    /* The rows are rebuilt when the focus moves. A fresh list must start where the old one was scrolled, with
       no transition; measuring it first would make it slide in from the top on every key (0.57.10). */
    if (!el._placed) {
      el._placed = true; el.style.transition = 'none';
      el.style.transform = box._scroll ? 'translate3d(0,' + (-Math.round(box._scroll)) + 'px,0)' : '';
      void el.offsetHeight; el.style.transition = '';
    }
    f = el.querySelector('.set-select-wrap.is-open') || el.querySelector('.set-row.is-focus') || el.querySelector('.set-row.is-at');
    /* Scrolled by touch (the phone app): it stays where the finger left it, within the page, until a key. */
    if (box._free) {
      y = Math.max(0, Math.min(box._scroll || 0, Math.max(0, el.offsetHeight - max)));
      box._scroll = y; el.style.transition = 'none'; el.style.transform = y ? 'translate3d(0,' + (-Math.round(y)) + 'px,0)' : '';
      box.className = 'appearance-rows' + (y > 0 ? ' has-before' : '') + (el.offsetHeight - y > max + 2 ? ' has-after' : '');
      return;
    }
    el.style.transition = '';
    if (f) {
      r0 = el.getBoundingClientRect(); var rf = f.getBoundingClientRect(), sc = (stage.getBoundingClientRect().width / stageW) || 1;
      top = (rf.top - r0.top) / sc; bottom = top + rf.height / sc + (!metroOn() && f.classList.contains('is-open') && f.querySelector('.select-pop') ? f.querySelector('.select-pop').getBoundingClientRect().height / sc : 0);
      var card = f.closest ? f.closest('.set-card') : null, ctop = card ? (card.getBoundingClientRect().top - r0.top) / sc : top;
      if (bottom - ctop <= max - 8) top = ctop;
      /* Metro's list fades at its edges (0.80.45): the focused row keeps clear of the fades. */
      var padB = metroOn() ? 118 : 8, padT = metroOn() ? 60 : 0;
      y = box._scroll || 0; if (bottom - y > max - padB) y = bottom - max + padB; if (top - y < padT) y = Math.max(0, top - padT);
    }
    y = Math.max(0, Math.min(y, Math.max(0, Math.max(el.offsetHeight, (bottom || 0) + 8) - max)));
    box._scroll = y; el.style.transform = y ? 'translate3d(0,' + (-Math.round(y)) + 'px,0)' : '';
    /* Rows out of sight above or below: that edge fades (0.80.45). */
    box.className = 'appearance-rows' + (y > 0 ? ' has-before' : '') + (el.offsetHeight - y > max + 2 ? ' has-after' : '');
  }
  function renderAppearance(t) {
    appearanceEl.hidden = !isSettingsDetail(t);
    if (appearanceEl.hidden) { appearanceEl.removeAttribute('aria-modal'); return; }
    appearanceEl.setAttribute('aria-modal', 'true');
    if (t.id === 'wallpaper') { renderWallpaper(t); return; }
    V.appearance.norm(t);
    appearanceEl.className = 'appearance settings-v2 detail-' + t.group + (PREVIEW_GROUPS[t.group] ? '' : ' no-preview') + (metroOn() ? ' is-metro' : '') + (metroOn() && Date.now() < pivotSlide.until ? ' slide-' + pivotSlide.dir + (pivotSlide.n % 2) : '');
    appearanceRows.className = 'appearance-rows';
    if (appearanceRows._group !== t.group) { appearanceRows._group = t.group; appearanceRows._scroll = 0; }
    /* With the Metro look the pivot header (renderPivotHead) shows the page's name instead. */
    appearanceTitle._html = null; appearanceTitle.textContent = detailName(t.group);
    var at = detailLocation(t), selected = at.item, error = S.lookError, status = '', hint, live;
    function command(item, inner, cls) {
      var applied = item.axis && S.c[item.axis] === item.value;
      var loading = !!(item.axis && S.pending && S.pending.target[item.axis] === item.value && S.pending.row === item.axis);
      /* The phone app picks out no row: the focused one is only marked (is-at), from the start, so it never
         shows white for a moment when a row's count changes and the rows are drawn again. */
      return '<button type="button" tabindex="-1" class="setting-choice' + (cls ? ' ' + cls : '') + (t.f.action === item.action && !t.drop ? (LIVE_ONLY ? ' is-at' : ' is-focus') : '') + (item.disabled ? ' is-disabled' : '') + (applied ? ' is-applied' : '') + (loading ? ' is-loading' : '') + '"'
        + (item.axis ? ' role="radio" aria-checked="' + !!applied + '"' : '') + ' aria-label="' + esc(item.axis && item.value === 'both' ? T('Icons and text') : item.label) + '" aria-disabled="' + !!item.disabled + '" aria-busy="' + loading + '"'
        + ' data-z="detail" data-i="0" data-id="' + item.action + '" data-action="' + item.action + '">' + inner
        + (item.axis ? '<span class="setting-tick" aria-hidden="true">' + (applied ? icon('check') : '') + '</span>' : '') + '</button>';
    }
    setHTML(appearanceBack, command({ action: 'settings.back', label: backLabel(t) }, icon('left') + '<span>' + backLabel(t) + '</span>', 'setting-back'));
    setHTML(appearanceRows, detailCardsHtml(t, command));
    placeDetailRows();
    /* An inline list on top of this page (0.80.44) takes the panel; the page stays behind it. */
    live = top() !== t && top().inline ? top() : null;
    if (live) appearanceEl.className += ' is-behind';
    if (appearanceDetail) {
      /* 0.80.45: the rows carry their descriptions; no panel beside them. */
      setHTML(appearanceDetail, live ? alexaPanelHtml(live, true) : '');
      appearanceDetail.className = 'set-detail' + (live ? ' is-live' : '');
    }
    if (appearanceChoices) { setHTML(appearanceChoices, ''); appearanceChoices.className = 'choice-area'; }
    if (S.pending) status = '<p>' + esc(S.pending.row === 'font' ? T('Loading {0}…', FONTS[S.pending.target.font].name) : T('Loading your choice…')) + '</p><p>' + T('Back cancels this change.') + '</p>';
    else if (error) {
      status = '<p class="setting-error">' + esc(error.type === 'save' ? T('Couldn’t save this change.') : error.type === 'font' ? T('Couldn’t load {0}.', FONTS[error.font].name) : T('Couldn’t load this appearance.')) + ' ' + T('Your current choice is kept.') + '</p>'
        + command({ action: 'settings.retry', label: T('Try again') }, '<span>' + T('Try again') + '</span>', 'setting-retry');
    }
    setHTML(appearanceStatus, status);
    hint = t.drop ? T('Apply · Back closes the list') : selected.select ? T('Show the choices') : selected.ok && !selected.disabled ? T(selected.ok) : '';
    if (!hint) hint = selected.disabled ? '' : selected.action === 'settings.back' ? T('Return to {0}', backLabel(t)) : T(selected.action === 'settings.retry' ? 'Retry this change' : selected.axis ? 'Apply selected setting' : selected.action === 'background.wallpaper' ? 'Choose a wallpaper' : selected.action === 'background.rotation' ? 'Choose a rotation interval' : selected.action === 'background.custom' || selected.action === 'alexa.connect' || selected.action === 'spotify.connect' || selected.action === 'kifli.connect' || selected.action === 'bkk.connect' ? 'Show the QR code' : /^(alexa\.list|conn)\./.test(selected.action) || selected.action === 'region.dateinfo' || selected.action === 'dateinfo.calendars' ? 'Open' : selected.action === 'calendar.connect' ? 'Show the QR code' : selected.action === 'spotify.signout' ? 'Sign out of Spotify' : selected.action === 'kifli.signout' ? 'Sign out of Kifli' : selected.action === 'bkk.signout' ? 'Forget the BKK departures' : selected.action === 'alexa.signout' ? 'Sign out of Alexa' : 'Open');
    if (live) {
      /* Back goes to the list it came from, or to the page. */
      var parent = S.stack[S.stack.length - 2], back = parent && parent.id === 'alexalist' ? alexaListText(parent)[0] : detailName(t.group);
      setHTML(appearanceDesc, '<span class="remote-key">OK</span><span>' + esc(T('Choose')) + '</span><span class="remote-key pivot-key">BACK</span><span>' + esc(T('Return to {0}', back)) + '</span>');
      return;
    }
    setHTML(appearanceDesc, (hint ? '<span class="remote-key">OK</span><span>' + esc(hint) + '</span>' : '')
      + (metroOn() && !t.drop && pivotOf(t.group).length > 1 ? '<span class="remote-key pivot-key">◀ ▶</span><span>' + esc(T('Other pages')) + '</span>' : ''));
  }
  /* The Metro Settings overview: live tiles. Background shows the picture, Style the font, Date and time
     the time, Language its code, Apps on Home the first app icons and Connections what is connected. */
  function fillMetroSettings(t, el) {
    var rows = {}, R = metroRects();
    settingsRows().forEach(function (r) { rows[r.id] = r; });
    function live(r) {
      var n;
      if (r.id === 'background') return S.c.bg === 'photo' ? '<img class="mt-photo" src="' + esc(wallAsset(S.c.wall, 'thumb')) + '" alt="">' : '<span class="mt-photo card-flat-' + S.c.bg + '"></span>';
      if (r.id === 'typography') return '<span class="mt-big" style="font-family:\'' + FONTS[S.c.font].family + '\',Manrope,sans-serif">Aa</span>';
      if (r.id === 'lang') return '<span class="mt-big">' + (S.c.lang === 'hu' ? 'HU' : 'EN') + '</span>';
      if (r.id === 'region') return '<span class="mt-big mt-time">' + fmtHM(Date.now()) + '</span>';
      if (r.id === 'editor') return '<span class="mt-apps">' + S.c.home.slice(0, 7).map(function (id) { return app(id) ? smallMark(app(id)) : ''; }).join('') + '</span>';
      if (r.id === 'connections') {
        n = FC && FC.list ? FC.list().length : 0;
        return '<span class="mt-list">' + [FA ? [T('Alexa'), alexaOn()] : null, FS ? [T('Spotify'), spotifyOn()] : null, FC ? [n > 1 ? T('Calendars · {0}', n) : T('Calendar'), n > 0] : null, FK ? [kifliOn() && kif.next ? 'Kifli · ' + kfWhen(kif.next) : 'Kifli', kifliOn()] : null, FT ? [T('BKK departures'), bkkOn()] : null, FI ? [T('Live TV'), liveOn()] : null]
          .filter(Boolean).map(function (x) { return '<span class="mt-item' + (x[1] ? ' is-on' : '') + '"><i></i>' + esc(x[0]) + (x[1] ? '' : '<em>' + esc(T('Not connected')) + '</em>') + '</span>'; }).join('') + '</span>';
      }
      return '<span class="mt-icon">' + icon(r.icon) + '</span>';
    }
    var html = settingsGroups().map(function (g) {
      return '<section class="metro-group group-' + g.id + '"><h3 class="metro-head">' + esc(T(g.label)) + '</h3><div class="metro-grid">' + g.ids.map(function (id) {
        var r = rows[id], m = METRO_TILES[id] || [0, 0, 1, 1], size = m[2] === 2 && m[3] === 2 ? 'is-large' : m[2] === 2 ? 'is-wide' : 'is-small';
        return '<button type="button" tabindex="-1" class="settings-card metro-tile ' + size + ' card-' + id + (id === t.f.id ? ' is-focus' : '') + '" style="grid-column:' + (m[0] + 1) + ' / span ' + m[2] + ';grid-row:' + (m[1] + 1) + ' / span ' + m[3] + (METRO_TINT[id] ? ';--tint:' + METRO_TINT[id] : '') + '"'
          + ' data-z="row" data-i="0" data-id="' + id + '" data-action="settings.' + (id === 'editor' ? 'editor' : 'group.' + id) + '" aria-label="' + esc(r.label + ', ' + r.value) + '">'
          + live(r) + '<span class="mt-copy"><span class="mt-value">' + esc(r.value) + '</span><span class="mt-name">' + esc(r.label) + '</span></span></button>';
      }).join('') + '</div></section>';
    }).join('');
    setHTML(el.list, html);
    el.list.className = 'settings-grid is-metro';
    setHTML(el.hint, T(t.f.id === 'lang' ? 'Switch the language' : 'Open selected group'));
    void R;
  }
  /* Metro (0.80.43): the wallpapers are a row of cards under the Home preview, like the other choices; the
     Background page stays on the left. ◀ ▶ (or ▲ ▼) browse, OK applies, Back returns. */
  /* A wallpaper card whose small picture does not load keeps its place and name, with a plain tile instead. */
  var thumbMissing = {};
  if (appearanceChoices) appearanceChoices.addEventListener('error', function (ev) {
    var img = ev.target, id = img && img.getAttribute && img.getAttribute('data-wall');
    if (!id || img.className !== 'cm-photo') return;
    thumbMissing[id] = true; if (img.parentNode) img.parentNode.className = 'cc-mini is-missing';
    if (img.parentNode) img.parentNode.removeChild(img);
  }, true);
  function renderWallpaperMetro(t) {
    var shown = wall(S.wallShown) || wall(S.c.wall), candidate = WALLS[t.i], note, status, hint, page = { id: 'appearance', group: 'background', f: { action: 'background.wallpaper' } };
    appearanceEl.className = 'appearance settings-v2 detail-wallpaper is-metro';
    appearanceTitle.textContent = T('Wallpaper');
    appearanceRows.className = 'appearance-rows';
    setHTML(appearanceBack, '<button type="button" tabindex="-1" class="setting-choice setting-back' + (t.f.zone === 'back' ? ' is-focus' : '') + '" data-z="wall-back" data-action="wallpaper.back">' + icon('left') + '<span>' + T('Background') + '</span></button>');
    setHTML(appearanceRows, detailCardsHtml(page, function (item, inner, cls) { return '<div class="setting-choice ' + (cls || '') + (item.action === 'background.wallpaper' ? ' is-open-row' : '') + '">' + inner + '</div>'; }));
    if (appearanceDetail) setHTML(appearanceDetail, '');
    setHTML(appearanceChoices, '<div class="choice-cards wall-cards" role="radiogroup" aria-label="' + esc(T('Wallpaper')) + '">' + WALLS.map(function (w, i) {
      var applied = w.id === S.c.wall, near = Math.abs(i - t.i) <= 7;
      return '<button type="button" tabindex="-1" class="choice-card wall-card' + (t.f.zone === 'photo' && i === t.i ? ' is-focus' : '') + (applied ? ' is-applied' : '') + '" role="radio" aria-checked="' + applied + '" aria-busy="' + (t.previewDue === w.id || S.wallPending === w.id) + '"'
        + ' data-z="wall-choice" data-i="' + i + '" data-action="wallpaper.choose.' + w.id + '"><span class="cc-mini' + (thumbMissing[w.id] ? ' is-missing' : '') + '">' + (near && !thumbMissing[w.id] ? '<img class="cm-photo" data-wall="' + esc(w.id) + '" src="' + esc(wallAsset(w.id, 'thumb')) + '" alt="">' : '') + '</span><span class="cc-name">' + esc(T(w.name)) + '</span>'
        + (applied ? '<span class="cc-now">' + icon('check') + esc(T('Current')) + '</span>' : '') + '</button>';
    }).join('') + '</div>');
    placeCardRow('choice-area is-under');
    note = t.previewDue ? T('Preparing {0}…', T(candidate.name)) : S.wallPending ? T(t.applyPending ? 'Applying {0}…' : 'Loading {0}…', T(candidate.name)) : T(shown.id === S.c.wall ? 'Applied' : 'Preview');
    if (t.failedId) note = T(S.err ? 'Couldn’t save {0}.' : 'Couldn’t load {0}.', T(wall(t.failedId).name));
    status = '<p class="wallpaper-preview-name"><span>' + esc(T(shown.name)) + '</span><span class="wallpaper-count">' + T('{0} of {1}', wallIndex(shown.id) + 1, WALLS.length) + '</span></p><p class="wallpaper-preview-state' + (t.failedId ? ' setting-error' : '') + '">' + esc(note) + '</p>';
    if (t.failedId) status += '<button type="button" tabindex="-1" class="setting-choice setting-retry' + (t.f.zone === 'retry' ? ' is-focus' : '') + '" data-z="wall-retry" data-action="wallpaper.retry">' + T('Try again') + '</button>';
    setHTML(appearanceStatus, status);
    hint = t.f.zone === 'back' ? T('Return to {0}', T('Background')) : T(t.f.zone === 'retry' ? 'Retry this photo' : 'Apply selected photo');
    if (t.f.zone === 'photo' && candidate.id === S.c.wall && !S.pending && !t.failedId) hint = '';
    setHTML(appearanceDesc, (hint ? '<span class="remote-key">OK</span><span>' + hint + '</span>' : '') + '<span class="remote-key pivot-key">◀ ▶</span><span>' + esc(T('Wallpapers')) + '</span>');
  }
  function renderWallpaper(t) {
    V.wallpaper.norm(t);
    if (metroOn()) { renderWallpaperMetro(t); return; }
    if (appearanceChoices) { setHTML(appearanceChoices, ''); appearanceChoices.className = 'choice-area'; }
    appearanceEl.className = 'appearance detail-wallpaper';
    appearanceTitle.textContent = T('Wallpaper');
    appearanceRows.className = 'appearance-rows wallpaper-picker';
    setHTML(appearanceBack, '<button type="button" tabindex="-1" class="setting-choice setting-back' + (t.f.zone === 'back' ? ' is-focus' : '') + '" data-z="wall-back" data-action="wallpaper.back">' + icon('left') + '<span>' + T('Background') + '</span></button>');
    setHTML(appearanceRows, '<div class="wallpaper-edge wallpaper-before" aria-hidden="true">' + icon('up') + '</div><div class="wallpaper-list" role="radiogroup" aria-label="Wallpaper"><div class="wallpaper-rows"></div></div><div class="wallpaper-edge wallpaper-after" aria-hidden="true">' + icon('down') + '</div>');
    var rows = appearanceRows.querySelector('.wallpaper-rows'), shown = wall(S.wallShown) || wall(S.c.wall), candidate = WALLS[t.i], status, note, hint;
    keyed(rows, WALLS.map(function (w) { return { key: w.id, wall: w }; }), function (row, item, i) {
      var visible = i >= t.top && i < t.top + WALL_VISIBLE, w = item.wall, image;
      setContent(row, w.id + '|' + visible + '|' + (w.id === CUSTOM ? custom.stamp : ''), '<span class="wallpaper-thumb">' + (visible ? '<img src="' + esc(wallAsset(w.id, 'thumb')) + '" alt="">' : '') + '</span><span class="setting-copy"><span class="setting-name">' + esc(T(w.name)) + '</span></span><span class="setting-tick" aria-hidden="true"></span>');
      row.className = 'setting-choice wallpaper-choice' + (t.f.zone === 'photo' && t.i === i ? ' is-focus' : '') + (w.id === S.c.wall ? ' is-applied' : '');
      row.style.transform = 'translate3d(0,' + (i * WALL_ROW) + 'px,0)'; row.style.visibility = visible ? 'visible' : 'hidden';
      row.setAttribute('role', 'radio'); row.setAttribute('tabindex', '-1'); row.setAttribute('aria-label', T(w.name));
      row.setAttribute('aria-checked', String(w.id === S.c.wall)); row.setAttribute('aria-posinset', String(i + 1)); row.setAttribute('aria-setsize', String(WALLS.length));
      row.setAttribute('aria-busy', String(t.previewDue === w.id || S.wallPending === w.id));
      attrs(row, 'wall-choice', i, 'wallpaper.choose.' + w.id);
      setHTML(row.querySelector('.setting-tick'), w.id === S.c.wall ? icon('check') : '');
      image = row.querySelector('img');
      if (image && !image._wallBound) {
        image._wallBound = true;
        image.onerror = function () { this.parentNode.className = 'wallpaper-thumb is-missing'; };
        if (image.complete && !image.naturalWidth) image.onerror();
      }
    });
    rows.style.transform = 'translate3d(0,' + (-t.top * WALL_ROW) + 'px,0)';
    appearanceRows.querySelector('.wallpaper-before').className = 'wallpaper-edge wallpaper-before' + (t.top > 0 ? ' is-on' : '');
    appearanceRows.querySelector('.wallpaper-after').className = 'wallpaper-edge wallpaper-after' + (t.top + WALL_VISIBLE < WALLS.length ? ' is-on' : '');
    note = t.previewDue ? T('Preparing {0}…', T(candidate.name)) : S.wallPending ? T(t.applyPending ? 'Applying {0}…' : 'Loading {0}…', T(candidate.name)) : T(shown.id === S.c.wall ? 'Applied' : 'Preview');
    if (t.failedId) note = T(S.err ? 'Couldn’t save {0}.' : 'Couldn’t load {0}.', T(wall(t.failedId).name));
    status = '<p class="wallpaper-preview-name"><span>' + esc(T(shown.name)) + '</span><span class="wallpaper-count">' + T('{0} of {1}', wallIndex(shown.id) + 1, WALLS.length) + '</span></p><p class="wallpaper-preview-state' + (t.failedId ? ' setting-error' : '') + '">' + esc(note) + '</p>';
    if (t.failedId) status += '<button type="button" tabindex="-1" class="setting-choice setting-retry' + (t.f.zone === 'retry' ? ' is-focus' : '') + '" data-z="wall-retry" data-action="wallpaper.retry">' + T('Try again') + '</button>';
    setHTML(appearanceStatus, status);
    hint = t.f.zone === 'back' ? T('Return to {0}', T('Background')) : T(t.f.zone === 'retry' ? 'Retry this photo' : 'Apply selected photo');
    if (t.f.zone === 'photo' && candidate.id === S.c.wall && !S.pending && !t.failedId) hint = '';
    setHTML(appearanceDesc, hint ? '<span class="remote-key">OK</span><span>' + hint + '</span>' : '');
  }
  /* Keep the retry or membership state on the focused control. The stage-level line
     shares its position without changing the control's identity or key behaviour. */
  function renderFocusStatus(t) {
    if (isSettingsDetail(t)) { focusStatus.className = 'focus-status'; return; }
    var root = isSettingsDetail(top()) ? appearanceEl : sheetEl.hidden ? homeEl : sheetEl, active = root.querySelectorAll('.is-focus[data-action]'), target = null, text = S.err ? T('Not saved. OK tries again.') : '', i, r, sr, scale, x, y, w, action, solid;
    Array.prototype.forEach.call(stage.querySelectorAll('.has-local-status'), function (el) { el.className = el.className.replace(/\s+has-local-status/g, ''); });
    for (i = 0; i < active.length; i++) if (renderedAction(active[i])) { target = active[i]; break; }
    if (!text && t.id === 'arrange' && (t.f.zone === 'act' || t.f.zone === 'tiles')) {
      var slot = t.slots[t.f.i];
      if (slot && !slot.removed && t.f.zone === 'act' && S.c.home.length === 1) text = T(LAST);
    }
    if (!text && S.note === LAST && t.id === 'arrange') text = T(LAST);
    if (!target || !text) { focusStatus.className = 'focus-status'; return; }
    if (utilsEl.contains(target) && utilsEl.className.indexOf('is-icons') >= 0) { renderUtilFocusLabel(target); focusStatus.className = 'focus-status'; return; }
    target.className += ' has-local-status';
    action = target.getAttribute('data-action');
    r = target.getBoundingClientRect(); sr = stage.getBoundingClientRect(); scale = sr.width / stageW || 1;
    x = (r.left - sr.left) / scale; y = (r.top - sr.top) / scale; w = r.width / scale;
    if (action.indexOf('home.app.') === 0 || action.indexOf('arrange.tile.') === 0 || action.indexOf('arrange.placeholder.') === 0) y += 171;
    else if (action.indexOf('apps.order.') === 0) y += 86;
    else if (action.indexOf('apps.toggle.') === 0 || action.indexOf('apps.add.') === 0) y += 164;
    else if (action.indexOf('layout.') === 0) y += 54;
    else y += action.indexOf('arrange.remove.') === 0 || action.indexOf('arrange.restore.') === 0 ? 43 : 40;
    solid = /(?:^|\s)(?:u|btn|er-rm|dock-action|set-row)(?:\s|$)/.test(target.className) && !utilsEl.contains(target) && target.parentNode.className.indexOf('s-head') < 0;
    focusStatus.className = 'focus-status is-on' + (solid ? ' dark-ink' : '');
    focusStatus.textContent = text;
    focusStatus.style.left = clamp(x + 8, 112, 1808 - Math.min(w - 16, 800)) + 'px';
    focusStatus.style.top = clamp(y, 72, 988) + 'px';
    focusStatus.style.width = Math.min(w - 16, 800) + 'px';
  }
  function headButtons(list, fi, prefix) {
    return list.map(function (b, i) {
      return '<button type="button" tabindex="-1" class="btn' + (i === fi ? ' is-focus' : '') + (b[2] ? ' ' + b[2] : '') + '" data-z="head" data-i="' + i + '" data-action="' + prefix + '.' + b[0] + '" aria-label="' + esc(b[0] === 'undo' ? undoCaption() : b[1]) + '">' + (b[3] ? icon(b[3]) : '') + '<span>' + b[1] + '</span></button>';
    }).join('');
  }
  var FRAMES = {
    apps: function () {
      return '<h2 class="s-title" data-slot="title"></h2><p class="s-sub" data-slot="sub"></p><div class="s-head" data-slot="head"></div>'
        + '<div class="grid-view" data-slot="view"><div class="grid-in" data-slot="grid"></div></div>'
        + '<div class="row-cue grid-before" data-slot="before" aria-hidden="true">' + icon('up') + '</div><div class="row-cue grid-after" data-slot="after" aria-hidden="true">' + icon('down') + '</div>';
    },
    editor: function () {
      return '<h2 class="s-title editor-title" data-slot="title">' + T('Apps on Home') + '</h2>'
        + '<p class="ed-label ed-label-home" data-slot="lh"></p><div class="ed-row" data-slot="home"></div><div class="ed-cut" data-slot="cut"><span>' + T('Then scroll') + '</span></div><div class="ed-menu" data-slot="menu" role="menu"></div>'
        + '<p class="ed-label ed-label-add">' + T('Add to Home') + '</p><div class="ed-add-view" data-slot="ov"><div class="ed-add" data-slot="other"></div></div>'
        + '<div class="row-cue editor-before" data-slot="otherBefore" aria-hidden="true">' + icon('up') + '</div><div class="row-cue editor-after" data-slot="otherAfter" aria-hidden="true">' + icon('down') + '</div>'
        + '<p class="ed-status" data-slot="sub" aria-live="polite"></p>';
    },
    settings: function () { return '<h2 class="s-title settings-page-title">' + T('Settings') + '</h2><div class="settings-grid" data-slot="list"></div><p class="settings-overview-hint"><span class="remote-key">OK</span><span data-slot="hint"></span></p>'; },
    message: function (t) {
      var m = messageContent(t);
      return '<h2 class="msg-title">' + esc(T(m.title)) + '</h2><p class="msg-line">' + esc(T(m.line)) + '</p><p class="msg-note">' + esc(T(m.note)) + '</p><div class="msg-acts" data-slot="acts"></div>';
    },
    phone: function () {
      return qrFrame({ kick: 'Background', title: 'Your picture', icon: 'phone', sub: 'A photo or a short video from your phone as the background.',
        steps: [STEP_SCAN, SEND_PAGE ? ['Choose a photo or a short video', 'on the page that opens'] : ['Attach a photo or a short video', 'tap ^ beside the message field, then “Attach local file”'], ['Send it', 'the TV sets it in a few seconds']],
        hint: 'You can close this screen: the TV keeps listening while it is on.',
        note: 'The photo passes through ntfy.sh on a private channel and is deleted there after a few hours. The TV keeps its own copy.' });
    },
    pair: function (t) {
      var p = pairInfo(t.mode), c = pairCard(t.mode);
      return qrFrame({ kick: c.kick, title: c.name, icon: c.icon, sub: c.sub, steps: c.steps, note: p.note });
    },
    backup: function (t) {
      var exp = t.mode === 'export';
      return qrFrame(exp ? { kick: 'Backup', title: 'Create a backup', icon: 'download', sub: 'Everything you set, encrypted with your pass-phrase.',
          steps: [STEP_SCAN, ['Save the backup file', 'for example to Google Drive or Files'], ['Keep the file and your pass-phrase', 'you need both to restore']],
          note: 'The file is encrypted with your pass-phrase. Only the encrypted file passes through ntfy.sh, on a private channel, and is deleted there after a few hours.' }
        : { kick: 'Backup', title: 'Restore from a backup', icon: 'upload', sub: 'Your settings back from a saved file.',
          steps: [STEP_SCAN, ['Choose your backup file', 'and send it from the page'], ['Enter your pass-phrase', 'the TV writes your settings back']],
          note: 'The file is encrypted with your pass-phrase. Only the encrypted file passes through ntfy.sh, on a private channel, and is deleted there after a few hours.' });
    },
    usbprobe: function () {
      return '<div class="rt usbp"><h2 class="s-title">' + T(TB('USB timeshift test', 'Timeshift storage test')) + '</h2><p class="s-sub" data-slot="sub"></p>'
        + '<ol class="usbp-list" data-slot="list"></ol><p class="usbp-foot" data-slot="foot"></p></div>';
    },
    remotetest: function () {
      return '<div class="rt"><h2 class="s-title">' + T('Remote test') + '</h2><p class="s-sub">' + T('Press the colour button and the other buttons. Everything the TV tells HomeDeck appears here. Press Back twice to leave.') + '</p>'
        + '<p class="rt-meta" data-slot="meta"></p><ol class="rt-log" data-slot="log"></ol></div>';
    },
    nowplaying: function () {
      return '<div class="np" data-slot="np"><div class="np-art-wrap" data-slot="artwrap"><img class="np-art" data-slot="art" alt=""></div>'
        + '<div class="np-copy"><p class="np-device" data-slot="device" data-z="npdev" data-i="0"></p><h2 class="np-title" data-slot="title"></h2><p class="np-artist" data-slot="artist"></p><p class="np-album" data-slot="album"></p><p class="np-fact" data-slot="fact" data-z="npfact" data-i="0"></p>'
        + '<div class="np-progress" data-slot="progress"></div><div class="np-ctl-row"><div class="np-controls" data-slot="controls"></div><div class="np-volume" data-slot="volume"></div><div class="np-like-wrap" data-slot="like"></div></div></div>'
        + '<div class="np-lyrics" data-slot="lyrics" aria-live="off"></div><div class="np-devices" data-slot="devices" role="dialog"></div>'
        + '<div class="np-factpanel" data-slot="factpanel" role="dialog" data-z="npfact" data-i="0"></div></div>';
    },
    kifli: function () {
      return '<div class="kf"><div class="kf-main"><p class="kf-k" data-slot="kick"></p><h2 class="kf-big" data-slot="big"></h2><p class="kf-slot" data-slot="slot"></p>'
        + '<ol class="kf-tl" data-slot="tl"></ol><p class="kf-msg" data-slot="msg"></p>'
        + '<div class="kf-foot"><button type="button" tabindex="-1" class="btn kf-close" data-slot="close" data-z="act" data-i="0" data-action="kifli.close"><span>' + T('Close') + '</span></button><div class="kf-prog" data-slot="prog"></div></div></div>'
        + '<div class="kf-items" data-slot="items"><p class="kf-items-head" data-slot="ihead"></p><div class="kf-view" data-slot="view"><div class="kf-list" data-slot="list"></div></div>'
        + '<p class="kf-more" data-slot="more"></p></div></div><div class="kf-hint" data-slot="hint"></div>';
    },
    calmonth: function () {
      return '<div class="cms"><div class="cms-left"><div class="cms-head"><span class="cms-arrow" aria-hidden="true">' + icon('left') + '</span><h2 class="cms-title" data-slot="title"></h2><span class="cms-arrow" aria-hidden="true">' + icon('right') + '</span></div>'
        + '<div class="cms-wd" data-slot="wd"></div><div class="cms-grid" data-slot="grid"></div></div>'
        + '<div class="cms-right" data-slot="right"><p class="kf-k" data-slot="lh"></p><div class="cms-view" data-slot="view"><div class="cms-list" data-slot="list"></div></div><div class="cms-bar" data-slot="bar"><i data-slot="thumb"></i></div></div></div>'
        + '<div class="kf-hint" data-slot="hint"></div>';
    },
    transit: function () {
      return '<div class="trs"><p class="kf-k">' + esc('BKK · ' + T('Departures')) + '</p><div class="trs-cols" data-slot="cols"></div><p class="wxs-src" data-slot="src"></p></div>'
        + '<div class="kf-hint"><span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span></div>';
    },
    weather: function () {
      return '<div class="wxs"><div class="wxs-now"><p class="kf-k" data-slot="kick"></p><div class="wxs-main"><span class="wxs-icon" data-slot="icon"></span><span class="wxs-temp" data-slot="temp"></span>'
        + '<div class="wxs-desc"><p class="wxs-name" data-slot="name"></p><p class="wxs-range" data-slot="range"></p><p class="wxs-rain" data-slot="rain"></p></div></div></div>'
        + '<p class="kf-k wxs-h">' + esc(T('Next hours')) + '</p><div class="wxs-hours" data-slot="hours"></div>'
        + '<p class="kf-k wxs-h">' + esc(T('Next days')) + '</p><div class="wxs-days" data-slot="days"></div>'
        + '<p class="wxs-src">' + esc(T('Forecast: Open-Meteo')) + '</p></div><div class="kf-hint"><span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span></div>';
    },
    ltreview: function () {
      return '<div class="alexa-pick ltr-pick"><h2 class="s-title">' + T('What you sent') + '</h2><p class="s-sub" data-slot="sub"></p><div class="alexa-list" data-slot="list"></div>'
        + '<div class="row-cue alexa-before" data-slot="before" aria-hidden="true">' + icon('up') + '</div><div class="row-cue alexa-after" data-slot="after" aria-hidden="true">' + icon('down') + '</div>'
        + '<div class="phone-acts ltr-acts" data-slot="acts"></div></div>';
    },
    alexalist: function () {
      return '<div class="alexa-pick" data-slot="root"><h2 class="s-title" data-slot="title"></h2><p class="s-sub" data-slot="sub"></p><div class="alexa-list" data-slot="list"></div>'
        + '<div class="row-cue alexa-before" data-slot="before" aria-hidden="true">' + icon('up') + '</div><div class="row-cue alexa-after" data-slot="after" aria-hidden="true">' + icon('down') + '</div></div>';
    },
    wifitype: function () {
      return '<div class="wifi-field-panel"><h2 class="s-title" data-slot="title"></h2><p class="wifi-field-value" data-slot="value"></p><div class="wifi-char-row" data-slot="chars"></div><div class="wifi-field-actions" data-slot="acts"></div></div>';
    }
  };
  function gridTileHtml(id) {
    var a = app(id), state = onHome(id) ? badge(true) + '<span>' + T('On Home') + '</span>' : '';
    return '<span class="panel-content">' + appMark(a, 120, 72, 58) + '<span class="label">' + esc(a.name) + '</span></span><span class="state">' + state + '</span>';
  }
  var FILLS = {
    apps: function (t, el) {
      var f = t.f, items = appsItems(), n = items.length, rows = Math.ceil(n / COLS), vis = 3, row = Math.floor(f.i / COLS);
      setHTML(el.title, T('All apps'));
      el.title.className = 's-title apps-title';
      setHTML(el.sub, esc(catalog.loading ? T('Loading installed apps…') : catalog.error || (!n ? T('No installed apps found.') : '')));
      setHTML(el.head, headButtons(appsHead(), f.zone === 'head' ? 0 : -1, 'apps'));
      el.head.className = 's-head' + (f.zone === 'head' ? ' is-awake' : '');
      if (f.zone === 'grid') { if (row < t.top) t.top = row; if (row > t.top + vis - 1) t.top = row - vis + 1; }
      t.top = clamp(t.top, 0, Math.max(0, rows - vis));
      keyed(el.grid, items.map(function (id) { return { key: id, id: id }; }), function (tile, it, i) {
        var focus = f.zone === 'grid' && i === f.i;
        setContent(tile, [it.id, app(it.id).name, onHome(it.id), S.c.iconStyle].join('|'), gridTileHtml(it.id));
        tile.className = 'gt' + (focus ? ' is-focus' : '');
        tile.style.transform = 'translate3d(' + ((i % COLS) * GRID_COL) + 'px,' + (Math.floor(i / COLS) * GRID_ROW) + 'px,0)';
        tile.setAttribute('role', 'button'); tile.setAttribute('aria-label', app(it.id).name);
        attrs(tile, 'grid', i, 'apps.open.' + it.id);
      });
      el.grid.style.transform = 'translate3d(0,' + (-t.top * GRID_ROW) + 'px,0)';
      el.view.className = 'grid-view' + (t.top > 0 ? ' more-before' : '') + (rows - t.top > vis ? ' more-after' : '');
      el.before.className = 'row-cue grid-before' + (t.top > 0 ? ' is-on' : '');
      el.after.className = 'row-cue grid-after' + (rows - t.top > vis ? ' is-on' : '');
    },
    editor: function (t, el) {
      var f = t.f, H = t.lifted ? t.lifted.order : S.c.home, O = otherGroups(), list = O.recent.concat(O.rest), n = H.length, cut = editorCut(), rows, keys = '', status, mi, mx;
      setHTML(el.title, esc(T('Apps on Home')));
      sheetView.className = 'view ed-view' + (metroOn() ? ' is-metro' : '') + (metroOn() && Date.now() < pivotSlide.until ? ' slide-' + pivotSlide.dir + (pivotSlide.n % 2) : '');
      setHTML(el.lh, esc(T('On Home')) + ' <span class="s-count">' + esc(T('{0} of {1}', S.c.home.length, CAP)) + '</span>');
      /* The Home row: tiles slide when one is moved or removed. */
      keyed(el.home, H.map(function (id) { return { key: id, id: id }; }), function (tile, it, i) {
        var a = app(it.id), focus = f.zone === 'home' && i === f.i, lifted = !!t.lifted && i === f.i;
        setContent(tile, it.id + '|' + S.c.iconStyle, '<span class="ed-num"></span><span class="ed-mark">' + appMark(a, 72, 72, 60) + '</span><span class="ed-name">' + esc(shortName(a.name)) + '</span><span class="ed-nudge ed-nudge-l">' + icon('left') + '</span><span class="ed-nudge ed-nudge-r">' + icon('right') + '</span>');
        tile.className = 'ed-tile' + (focus ? ' is-focus' : '') + (lifted ? ' is-lifted' : '') + (i >= cut && n > cut ? ' is-scrolled' : '');
        tile.style.transform = 'translate3d(' + (edHomeX(i, n) - ED.x) + 'px,' + (lifted ? -14 : 0) + 'px,0)';
        tile.firstChild.textContent = String(i + 1);
        tile.setAttribute('role', 'button'); tile.setAttribute('aria-label', a.name);
        attrs(tile, 'tile', i, 'editor.tile.' + it.id);
      });
      el.cut.className = 'ed-cut' + (n > cut ? ' is-on' : '');
      el.cut.style.transform = 'translate3d(' + (edHomeX(cut, n) - 19) + 'px,0,0)';
      /* The menu of the focused Home app, under it. */
      if (t.menu && f.zone === 'home' && H[f.i]) {
        mx = Math.min(edHomeX(f.i, n), 1832 - 340);
        setHTML(el.menu, edMenuItems(t).map(function (m, i) {
          return '<button type="button" tabindex="-1" class="ed-menu-item' + (i === f.m ? ' is-focus' : '') + (m.id === 'remove' && n <= 1 ? ' is-limit' : '') + '" data-z="menu" data-i="' + i + '" data-action="editor.' + m.id + '.' + H[f.i] + '">' + icon(m.id === 'move' ? 'updown' : 'minus2') + '<span>' + esc(m.label) + '</span></button>';
        }).join(''));
        el.menu.className = 'ed-menu is-open'; el.menu.style.transform = 'translate3d(' + mx + 'px,0,0)';
      } else { setHTML(el.menu, ''); el.menu.className = 'ed-menu'; }
      /* Apps to add, six to a row, three rows at a time. */
      rows = Math.ceil(list.length / ED.cols);
      if (f.zone === 'add') { mi = Math.floor(f.j / ED.cols); if (mi < (t.top || 0)) t.top = mi; if (mi > (t.top || 0) + ED.avis - 1) t.top = mi - ED.avis + 1; }
      t.top = clamp(t.top || 0, 0, Math.max(0, rows - ED.avis));
      keyed(el.other, list.map(function (id) { return { key: id, id: id }; }), function (tile, it, j) {
        var a = app(it.id), r = Math.floor(j / ED.cols), recent = O.recent.indexOf(it.id) >= 0;
        setContent(tile, it.id + '|' + recent + '|' + S.c.iconStyle, '<span class="ed-add-mark">' + smallMark(a) + '</span><span class="ed-add-copy"><span class="ed-add-name">' + esc(a.name) + '</span>' + (recent ? '<span class="ed-add-note">' + esc(T('Recently removed')) + '</span>' : '') + '</span><span class="ed-add-plus">' + icon('plus') + '</span>');
        tile.className = 'ed-add-tile' + (f.zone === 'add' && j === f.j ? ' is-focus' : '') + (S.c.home.length >= CAP ? ' is-full' : '');
        tile.style.transform = 'translate3d(' + ((j % ED.cols) * (ED.aw + ED.agap)) + 'px,' + (r * ED.arow) + 'px,0)';
        tile.style.visibility = r >= t.top && r < t.top + ED.avis ? 'visible' : 'hidden';
        tile.setAttribute('role', 'button'); tile.setAttribute('aria-label', T('Add {0}', a.name));
        attrs(tile, 'add', j, 'editor.add.' + it.id);
      });
      el.other.style.transform = 'translate3d(0,' + (-t.top * ED.arow) + 'px,0)';
      el.ov.className = 'ed-add-view' + (list.length ? '' : ' is-empty');
      el.otherBefore.className = 'row-cue editor-before' + (t.top > 0 ? ' is-on' : '');
      el.otherAfter.className = 'row-cue editor-after' + (t.top + ED.avis < rows ? ' is-on' : '');
      /* The bottom line: what just happened, or what the keys do here. */
      status = catalog.error ? esc(catalog.error) : catalog.loading ? esc(T('Loading installed apps…')) : editStatus('', '');
      if (t.lifted) keys = '<span class="remote-key">◀ ▶</span><span>' + esc(T('Move {0}', app(t.lifted.id).name)) + '</span><span class="remote-key">OK</span><span>' + esc(T('Place')) + '</span><span class="remote-key">BACK</span><span>' + esc(T('Cancel')) + '</span>';
      else if (t.menu) keys = '<span class="remote-key">OK</span><span>' + esc(T('Choose')) + '</span><span class="remote-key">BACK</span><span>' + esc(T('Close')) + '</span>';
      else if (f.zone === 'home') keys = '<span class="remote-key">OK</span><span>' + esc(T('Move or remove')) + '</span>';
      else if (f.zone === 'add') keys = '<span class="remote-key">OK</span><span>' + esc(T(S.c.home.length >= CAP ? FULL : 'Add to Home')) + '</span>';
      if (!t.lifted && !t.menu) keys += '<span class="remote-key">BACK</span><span>' + esc(T('Done')) + '</span>';
      setHTML(el.sub, (status && status !== '' ? '<span class="ed-note">' + status + '</span>' : '') + '<span class="ed-keys">' + keys + '</span>');
    },
    settings: function (t, el) {
      var html = '', byId = {};
      if (metroOn()) { fillMetroSettings(t, el); return; }
      settingsRows().forEach(function (r) {
        var visual;
        if (r.id === 'background') visual = S.c.bg === 'photo' ? '<img class="card-photo" src="' + esc(wallAsset(S.c.wall, 'thumb')) + '" alt="">' : '<span class="card-photo card-flat-' + S.c.bg + '"></span>';
        else if (r.id === 'typography') visual = '<span class="card-chip card-type" style="font-family:\'' + FONTS[S.c.font].family + '\',Manrope,sans-serif">Aa</span>';
        else if (r.id === 'lang') visual = '<span class="card-chip card-type">' + (S.c.lang === 'hu' ? 'HU' : 'EN') + '</span>';
        else visual = '<span class="card-chip">' + icon(r.icon) + '</span>';
        byId[r.id] = '<button type="button" tabindex="-1" class="settings-card card-' + r.id + (r.id === t.f.id ? ' is-focus' : '') + (r.direct ? ' is-direct' : '') + '" data-z="row" data-i="0" data-id="' + r.id + '" data-action="settings.' + (r.id === 'editor' ? 'editor' : r.direct ? 'samsung-home' : 'group.' + r.id) + '" aria-label="' + esc(r.label + ', ' + r.value) + '">'
          + '<span class="card-visual">' + visual + '</span><span class="card-copy"><span class="card-name">' + esc(r.label) + '</span><span class="card-value">' + esc(r.value) + '</span></span>'
          + (r.direct ? '<span class="card-go">' + icon('right') + '</span>' : '') + '</button>';
      });
      html = settingsGroups().map(function (g) {
        return '<section class="settings-group group-' + g.id + '"><h3 class="settings-group-head">' + esc(T(g.label)) + '</h3><div class="settings-group-cards">' + g.ids.map(function (id) { return byId[id]; }).join('') + '</div></section>';
      }).join('');
      setHTML(el.list, html);
      el.list.className = 'settings-grid is-columns';
      setHTML(el.hint, T(t.f.id === 'lang' ? 'Switch the language' : 'Open selected group'));
    },
    message: function (t, el) {
      setHTML(el.acts, messageContent(t).actions.map(function (a, i) {
        return '<button type="button" tabindex="-1" class="btn' + (i === t.f.b ? ' is-focus' : '') + '" data-z="act" data-i="' + i + '" data-action="message.' + a[0] + '"><span>' + esc(T(a[1])) + '</span></button>';
      }).join(''));
    },
    phone: function (t, el) {
      var url = SEND_PAGE ? withPageKey(SEND_PAGE + '#' + S.c.relayTopic) : RELAY + '/' + S.c.relayTopic, phase = custom.phase !== 'idle' ? custom.phase : custom.lost ? 'lost' : custom.link === 'retry' ? 'offline' : custom.link === 'open' ? 'waiting' : 'connecting', text = {
        connecting: T('Connecting to ntfy.sh…'), waiting: T('Waiting for a photo…'), offline: T('Can’t reach ntfy.sh ({0}). Trying again…', custom.detail || '?'),
        notimage: T('That file isn’t a picture or a video. Send a JPG, PNG or MP4.'), downloading: T('Receiving {0}…', (custom.name || T('photo')) + (custom.percent ? ' · ' + custom.percent + '%' : '')), processing: T('Preparing your background…'),
        unreadable: T('Couldn’t open that file. Send a JPG, PNG or MP4.'), unreachable: T('Couldn’t download the photo ({0}). Send it again.', custom.detail || '?'),
        lost: T('The TV no longer had your last picture. Send it again.'),
        done: T('Done. Your picture is the background now.'), nostill: T('Done. The TV couldn’t take a still from this video, so the glass uses a neutral tint.'), unsaved: T('Done for now, but the TV couldn’t store it for next time.')
      }[phase];
      // The sheet is rebuilt on every visit, so the drawn code belongs to the canvas, not the session.
      if (el.qr._payload !== url && window.qrcode) { drawQr(el.qr, url); el.qr._payload = url; }
      setHTML(el.url, esc((SEND_PAGE || url).replace(/^https:\/\//, '').replace(/\/$/, '')));
      setHTML(el.status, '<span class="phone-dot is-' + phase + '"></span>' + esc(text));
      qrState(el, /^(done|nostill|unsaved)$/.test(phase) ? 3 : /^(downloading|processing)$/.test(phase) ? 2 : 0, phase === 'downloading' ? (custom.percent || 0) / 100 : null, /^(done|nostill|unsaved)$/.test(phase));
      setHTML(el.acts, '<button type="button" tabindex="-1" class="btn is-focus" data-z="act" data-i="0" data-action="phone.done"><span>' + T(custom.phase === 'done' ? 'Done' : 'Close') + '</span></button>');
    },
    pair: function (t, el) {
      var p = pairInfo(t.mode), st = p.st;
      var text = { waiting: st.url ? T('Waiting for the phone…') : T('Preparing the sign-in…'), registering: t.mode === 'livetv' ? (st.prog ? T('Checking the addresses: {0} of {1}…', st.prog[0], st.prog[1]) : T('Reading…')) : T('Signing in…'), done: T(p.done), failed: T(p.failed || 'Sign-in didn’t work ({0}). OK tries again.', st.detail || '?') }[st.phase] || '';
      var dot = { waiting: 'waiting', registering: 'processing', done: 'done', failed: 'offline' }[st.phase] || 'connecting';
      if (st.url && el.qr._payload !== st.url && window.qrcode) { drawQr(el.qr, st.url); el.qr._payload = st.url; }
      setHTML(el.url, esc(p.page.replace(/^https:\/\//, '').replace(/\/$/, '')));
      setHTML(el.status, '<span class="phone-dot is-' + dot + '"></span>' + esc(text));
      qrState(el, st.phase === 'done' ? 3 : st.phase === 'registering' ? 2 : 0, st.phase === 'registering' && st.prog ? st.prog[0] / Math.max(1, st.prog[1]) : null, st.phase === 'done');
      setHTML(el.acts, '<button type="button" tabindex="-1" class="btn is-focus" data-z="act" data-i="0" data-action="pair.ok"><span>' + T(st.phase === 'done' ? 'Done' : st.phase === 'failed' ? 'Try again' : 'Close') + '</span></button>');
    },
    kifli: function (t, el) {
      var n = kif.next, d = !n && kifliDoneOn() ? kif.done.order : null, o = n || d, done = !n && !!d, check = done || !!(n && n.arrived), list = o && o.list || [], step, mins, ticks = kifliTicks(), nTicked = 0;
      var rows = Math.ceil(list.length / 2), pages, rest, first, html, focus = list.length && t.f.zone === 'list' ? clamp(t.f.i || 0, 0, list.length - 1) : -1;
      if (focus >= 0) t.f.i = focus;
      /* The steps Kifli tells about: placed; packing ("Készül…"); on the way ("…úton van"); delivered. */
      step = done ? 3 : n && n.onWay ? 2 : n && n.title ? 1 : 0;
      el.kick.textContent = 'Kifli · ' + (done ? T('Delivered') : n ? (n.arrived ? T('Arriving') : n.delayed ? T('Delayed') : n.onWay ? T('On the way') : kfDay(n.slot.day)) : T('Next delivery'));
      el.big.className = 'kf-big' + (n && n.delayed ? ' is-late' : '') + (done ? ' is-done' : '') + (n && !n.eta ? ' is-slot' : '');
      /* The estimate in large type, its "about" small in front, so it fits on one line in every language. */
      setHTML(el.big, n && n.eta ? '<span class="kf-about">' + esc(T('about {0}', '').trim()) + '</span> ' + esc(kfTime(n.eta)) : esc(n ? kfSlot(n) : done ? (kif.done.noTime ? T('Delivered') : fmtHM(kif.done.at)) : T('No delivery on the way')));
      mins = n && n.onWay && !n.arrived && n.eta ? Math.round((kfAt(n.slot, n.eta) - Date.now()) / 60000) : 0;
      setHTML(el.slot, esc(o && o.slot ? kfDay(o.slot.day) + ' · ' + T('Slot {0}', kfSlot(o)) + (mins > 0 ? ' · ' + T('{0} min to go', mins) : '') : ''));
      setHTML(el.tl, o ? [[T('Placed'), (o.placed ? kfTime(o.placed) : '') + (n && kfAddable(n) ? (o.placed ? ' · ' : '') + kfAddText(n) : '')], [T('Packed'), step === 1 ? n.title : ''], [T('On the way'), step >= 2 && o.extra ? o.extra : ''], [T('Delivered'), done && !kif.done.noTime ? fmtHM(kif.done.at) : '']].map(function (s, i) {
        return '<li class="kf-st' + (i <= step ? ' is-on' : '') + (i === step ? ' is-now' : '') + '"><b>' + esc(s[0]) + '</b>' + (s[1] ? '<i>' + esc(s[1]) + '</i>' : '') + '</li>';
      }).join('') : '');
      setHTML(el.msg, esc(done ? T('Check that everything arrived: OK ticks an item.') : n && n.arrived ? T('The courier is arriving. Check that everything arrived: OK ticks an item.') : n ? (n.message ? '„' + n.message + '”' : T('Kifli has not sent an estimate yet. The booked slot is shown.')) : kif.err ? kifliErrText(kif.err) : ''));
      list.forEach(function (it, i) { if (ticks[i]) nTicked++; });
      setHTML(el.prog, check && list.length ? '<p>' + esc(T('{0} / {1} ticked', nTicked, list.length)) + '</p><span class="kf-bar"><i style="width:' + (nTicked / list.length * 100).toFixed(1) + '%"></i></span>' : '');
      el.close.className = 'btn kf-close' + (focus < 0 ? ' is-focus' : '');
      el.items.hidden = !list.length;
      setHTML(el.ihead, esc(T('In the order')) + '<span>' + esc(T('{0} items', o && o.items || list.length)) + '</span>');
      el.items.className = 'kf-items' + (check ? ' is-check' : '');
      pages = Math.max(1, Math.ceil(rows / KF_ROWS));
      if (focus >= 0) t.f.page = Math.floor(Math.floor(focus / 2) / KF_ROWS);
      t.f.page = clamp(t.f.page || 0, 0, pages - 1);
      first = t.f.page * KF_ROWS * 2;
      /* Only the page in view is in the list; turning a page swaps it and the new page fades in from the
         direction of travel (opacity and a short move, on the compositor). Sliding the whole list a page
         height at once stuttered on the TV. */
      if (t.f.shown === undefined) el.list.style.animationName = 'none';
      else if (t.f.shown !== t.f.page) {
        el.list._turn = (el.list._turn || 0) + 1;
        el.list.style.animationName = (t.f.page > t.f.shown ? 'kf-turn-next' : 'kf-turn-prev') + (el.list._turn % 2 ? '-a' : '-b');
      }
      t.f.shown = t.f.page;
      /* The rows are built without the focus, so moving between items only moves the focus class and the
         ticker between two rows; rebuilding the page (and its photos) on every press made the steps stutter. */
      html = list.slice(first, first + KF_ROWS * 2).map(function (it, j) {
        var i = first + j;
        return '<div class="kf-row' + (check && ticks[i] ? ' is-ticked' : '') + '" data-z="kfitem" data-i="' + i + '">' + (check ? '<span class="kf-ck">' + icon('check') + '</span>' : '')
          + (it.img ? '<img class="kf-img" src="' + esc(it.img) + '" alt="">' : '<span class="kf-img is-empty"></span>')
          + '<span class="kf-name">' + esc(it.name) + '</span><span class="kf-qty">' + esc((it.n > 1 ? it.n + ' × ' : '') + it.size) + '</span></div>';
      }).join('');
      if (el.list._html !== html) { setHTML(el.list, html); el.list._focus = -1; }
      if (el.list._focus !== focus) {
        kfFocusRow(el.list, el.list._focus, list, false);
        kfFocusRow(el.list, focus, list, true);
        el.list._focus = focus;
      }
      marquee(el.list);
      rest = list.length - first - KF_ROWS * 2;
      setHTML(el.more, pages > 1 ? esc(T('Page {0} of {1}', t.f.page + 1, pages) + (rest > 0 ? ' · ▼ ' + T('{0} more', rest) : '')) : '');
      setHTML(el.hint, (focus >= 0 && check ? '<span><span class="remote-key">OK</span>' + esc(T('Tick')) + '</span>' : focus < 0 ? '<span><span class="remote-key">OK</span>' + esc(T('Close')) + '</span>' : '')
        + (list.length ? '<span><span class="remote-key">◀ ▶ ▲ ▼</span>' + esc(T('Items')) + '</span>' : '') + '<span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>');
    },
    calmonth: function (t, el) {
      var y = t.f.y, m = t.f.m, first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, start = new Date(y, m, 1 - lead), end = new Date(y, m, 1 - lead + 42), now = new Date(), byDay = {}, many = FC && FC.list().length > 1;
      var evs = FC && FC.connected() ? FC.upcoming(start.getTime(), end.getTime()) : [];
      evs.forEach(function (e) {
        var d = new Date(e.start), last = e.allDay ? e.end - 1 : e.start, guard = 0;
        d.setHours(0, 0, 0, 0);
        while (d.getTime() <= last && guard++ < 62) { (byDay[cmKey(d)] = byDay[cmKey(d)] || []).push(e); d.setDate(d.getDate() + 1); }
      });
      setHTML(el.title, esc(cmTitle(y, m)));
      setHTML(el.wd, (CM_WD[S.c.lang] || CM_WD.en).map(function (w, i) { return '<span' + (i > 4 ? ' class="is-weekend"' : '') + '>' + esc(w) + '</span>'; }).join(''));
      var cells = '', i, d, list;
      for (i = 0; i < 42; i++) {
        d = new Date(y, m, 1 - lead + i); list = byDay[cmKey(d)] || [];
        cells += '<span class="cms-day' + (d.getMonth() !== m ? ' is-out' : '') + (cmKey(d) === cmKey(now) ? ' is-today' : '') + (i % 7 > 4 ? ' is-weekend' : '') + '"><b>' + d.getDate() + '</b>'
          + '<span class="cms-dots">' + list.slice(0, 4).map(function (e) { return '<i style="background:' + calColour(e.calColour, e.calIndex) + '"></i>'; }).join('') + '</span></span>';
      }
      setHTML(el.grid, cells);
      /* The month's events from today on (or from the 1st for a later month), up to twelve. */
      var from = Math.max(first.getTime(), new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()), to = new Date(y, m + 1, 1).getTime();
      /* Ordered by the day each is listed under (an event begun earlier counts from today), then all-day
         first, then by time. FC.upcoming() puts every all-day event first, whatever its day. */
      var coming = (FC && FC.connected() && from < to ? FC.upcoming(from, to) : []).map(function (e) { var dd = new Date(Math.max(e.start, from)); dd.setHours(0, 0, 0, 0); return { e: e, day: dd }; })
        .sort(function (a, b) { return a.day - b.day || (a.e.allDay !== b.e.allDay ? (a.e.allDay ? -1 : 1) : a.e.start - b.e.start); }).slice(0, 200), html = '', lastDay = '';
      el.lh.textContent = from >= to ? T('Past month') : T('Coming in {0}', cmTitle(y, m));
      coming.forEach(function (c, n) {
        var e = c.e, dd = c.day, key = cmKey(dd);
        if (key !== lastDay) { html += '<p class="cms-date" data-n="' + n + '">' + esc(cmDayName(dd)) + '</p>'; lastDay = key; }
        html += '<div class="cms-ev" data-n="' + n + '">' + (many ? '<span class="cap-cal-who" style="background:' + calTint(calColour(e.calColour, e.calIndex), 0.36) + ';box-shadow:inset 0 0 0 1px ' + calTint(calColour(e.calColour, e.calIndex), 0.55) + '">' + esc(calName(e)) + '</span>' : '<i class="cms-dot" style="background:' + calColour(e.calColour, e.calIndex) + '"></i>')
          + '<span class="cms-time">' + esc(e.allDay ? T('All day') : fmtHM(e.start)) + '</span><span class="cms-what">' + esc(e.title || T('Busy')) + '</span></div>';
      });
      setHTML(el.list, html || '<p class="trs-empty">' + esc(from >= to ? T('This month is over.') : T('Nothing planned for the rest of this month.')) + '</p>');
      /* Up and Down scroll the list an event at a time; the day heading of the first shown event stays
         with it. It stops once the last event is in view. */
      var at = Math.min(t.f.at || 0, Math.max(0, coming.length - 1)), mark = el.list.querySelector('[data-n="' + at + '"]');
      var room = el.view.clientHeight, full = el.list.scrollHeight, most = Math.max(0, full - room), off = Math.min(mark ? mark.offsetTop : 0, most);
      t.f.at = at; t.f.end = off >= most;
      el.list.style.transform = off ? 'translateY(' + -off + 'px)' : '';
      el.right.classList.toggle('is-more', off < most);
      el.bar.style.display = most > 0 ? '' : 'none';
      if (most > 0) { el.thumb.style.height = Math.max(8, room / full * 100) + '%'; el.thumb.style.top = (off / full * 100) + '%'; }
      setHTML(el.hint, '<span><span class="remote-key">◀ ▶</span>' + esc(T('Months')) + '</span>' + (most > 0 ? '<span><span class="remote-key">▲ ▼</span>' + esc(T('Events')) + '</span>' : '')
        + '<span><span class="remote-key">BACK</span>' + esc(T('Close')) + '</span>');
    },
    transit: function (t, el) {
      var picks = FT ? FT.picks() : [], ids = [], now = Date.now() / 1000 - 30;
      picks.forEach(function (p) { if (ids.indexOf(p.stopId) < 0) ids.push(p.stopId); });
      el.cols.className = 'trs-cols n-' + ids.length;
      setHTML(el.cols, ids.map(function (id) {
        var stop = tr.stops.filter(function (s) { return s.id === id; })[0], name = stop && stop.name || (picks.filter(function (p) { return p.stopId === id; })[0] || {}).stop || '';
        var list = stop ? stop.list.filter(function (d) { return d.at > now; }).slice(0, 9) : [];
        return '<div class="trs-stop"><h3 class="trs-name">' + esc(name) + '</h3>' + (list.length ? list.map(function (d) {
          return '<div class="trs-dep' + (d.picked ? ' is-picked' : '') + '">' + trBadge(d) + '<span class="trs-to">' + esc(d.to) + '</span><span class="trs-when">' + (d.live ? '<i class="tr-live"></i>' : '')
            + '<b>' + esc(trWhen(d.at)) + '</b><small>' + esc(fmtHM(d.at * 1000)) + '</small></span></div>';
        }).join('') : '<p class="trs-empty">' + esc(tr.at ? T('No departure in the next hour and a half') : tr.err ? trErrText(tr.err) : '…') + '</p>') + '</div>';
      }).join(''));
      setHTML(el.src, esc(T('Data: BKK FUTÁR') + (tr.at ? ' · ' + T('Checked at {0}', fmtHM(tr.at)) : '') + ' · ' + T('A green dot means live data')));
    },
    weather: function (t, el) {
      var rain = rainSoon(), hours = wxAhead(12), days = weather.days || [];
      el.kick.textContent = WEATHER_PLACE.name + ' · ' + T('Weather');
      setHTML(el.icon, weather.code !== null ? wxIcon(weather.code, weather.day) : '');
      setHTML(el.temp, weather.temp !== null ? esc(weather.temp + '°') : '–');
      setHTML(el.name, esc(wxName(weather.code)));
      setHTML(el.range, weather.high !== null && weather.low !== null ? esc(T('High {0}°, low {1}°', weather.high, weather.low)) : '');
      setHTML(el.rain, rain ? esc(rainText(rain)) : wxWet(weather.code) ? '' : esc(T('No rain in the next six hours')));
      setHTML(el.hours, hours.map(function (h, i) {
        return '<div class="wxs-hour"><span class="wxs-t">' + esc(i === 0 ? T('Now') : fmtHM(wxLocal(h.t))) + '</span>' + wxIcon(h.code, h.day) + '<span class="wxs-deg">' + (h.temp === null ? '–' : Math.round(h.temp) + '°') + '</span>'
          + '<span class="wxs-pop' + (h.pop >= 40 ? ' is-wet' : '') + '"><i style="height:' + (h.pop || 0) + '%"></i></span><span class="wxs-pp">' + (h.pop === null ? '' : h.pop + '%') + '</span></div>';
      }).join(''));
      setHTML(el.days, days.slice(0, 6).map(function (d, i) {
        return '<div class="wxs-day"><span class="wxs-dn">' + esc(wxDayName(d.d, i)) + '</span>' + wxIcon(d.code, true) + '<span class="wxs-hl"><b>' + (d.hi === null ? '–' : Math.round(d.hi) + '°') + '</b> ' + (d.lo === null ? '' : Math.round(d.lo) + '°') + '</span>'
          + '<span class="wxs-pp">' + (d.pop === null ? '' : esc(T('{0}% rain', d.pop))) + '</span></div>';
      }).join(''));
    },
    backup: function (t, el) {
      var exp = t.mode === 'export';
      var text = {
        sending: !bk.sendState ? T('Saving to your phone… scan the code and save the file.')
          : bk.sendState.done ? T('Sent. Scan the code and save the file on your phone.')
          : bk.sendState.busy ? T('ntfy.sh refuses more messages for now ({0} of {1} parts sent; {2}). HomeDeck keeps trying.', bk.sendState.sent, bk.sendState.n, bk.sendState.why)
          : bk.sendState.failed ? T('The parts do not get through to ntfy.sh ({0} of {1} sent; {2}). HomeDeck keeps trying.', bk.sendState.sent, bk.sendState.n, bk.sendState.why)
          : bk.sendState.n > 1 ? T('Sending the backup: {0} of {1} parts… scan the code meanwhile.', bk.sendState.sent, bk.sendState.n) : T('Saving to your phone… scan the code and save the file.'),
        empty: T('There is nothing to back up yet.'),
        waiting: T('Waiting for your backup file from the phone…'),
        got: T('File received. Enter your pass-phrase on the TV.'),
        badpass: T(bk.detail === 'bad-version' ? 'This backup is from a newer version of HomeDeck.' : bk.detail === 'bad-file' ? 'That file is not a HomeDeck backup.' : 'Wrong pass-phrase, or the file is damaged. OK tries again.'),
        done: T('Restored. HomeDeck is reloading…'), reloaded: T('Restored.')
      }[bk.phase] || (exp ? T('Saving to your phone…') : T('Waiting for your backup file from the phone…'));
      var dot = bk.phase === 'sending' && bk.sendState && bk.sendState.failed ? 'offline' : { sending: 'waiting', waiting: 'waiting', got: 'processing', badpass: 'offline', empty: 'offline', done: 'done', reloaded: 'done' }[bk.phase] || 'connecting';
      if (bk.url && el.qr._payload !== bk.url && window.qrcode) { drawQr(el.qr, bk.url); el.qr._payload = bk.url; }
      setHTML(el.url, bk.url ? esc(BACKUP_PAGE.replace(/^https:\/\//, '').replace(/\/$/, '')) : '');
      setHTML(el.status, '<span class="phone-dot is-' + (dot === 'waiting' && bk.sendState && bk.sendState.done ? 'done' : dot) + '"></span>' + esc(text));
      var sendBar = exp && bk.phase === 'sending' && bk.sendState && bk.sendState.n > 1 ? bk.sendState.sent / bk.sendState.n : null;
      qrState(el, exp ? 0 : bk.phase === 'done' || bk.phase === 'reloaded' ? 3 : bk.phase === 'got' || bk.phase === 'badpass' ? 2 : 0, sendBar, !exp && (bk.phase === 'done' || bk.phase === 'reloaded'));
      if (el.card && sendBar !== null && bk.sendState.done) el.card.className += ' is-sent';
      var act = bk.phase === 'badpass' || (bk.phase === 'got' && !exp) ? T('Try again') : bk.phase === 'done' ? T('Done') : T('Close');
      setHTML(el.acts, '<button type="button" tabindex="-1" class="btn is-focus" data-z="act" data-i="0" data-action="backup.ok"><span>' + esc(act) + '</span></button>');
    },
    usbprobe: function (t, el) {
      var r = FrameUsbProbe.current(), MARK = { ok: '✓', fail: '✗', skip: '–', busy: '…', wait: '·' };
      if (!r || r.cancelled) { setHTML(el.sub, esc(T('Reading the playlist…'))); setHTML(el.list, ''); setHTML(el.foot, ''); return; }
      setHTML(el.sub, esc(r.channel ? T('Channel tried: {0}', r.channel) : T('No channel to try')));
      setHTML(el.list, r.steps.map(function (s) {
        return '<li class="usbp-step is-' + s.state + '"><span class="usbp-mark">' + MARK[s.state] + '</span><span class="usbp-text"><b>' + esc(T(s.label)) + '</b>' + (s.detail ? '<span class="usbp-detail">' + esc(s.detail) + '</span>' : '') + '</span></li>';
      }).join(''));
      setHTML(el.foot, esc(r.done ? T('Done. Take a photo of this screen and send it. OK closes.') : T('Testing… Back stops it.')));
    },
    remotetest: function (t, el) {
      setHTML(el.meta, esc(T('{0} keys supported, {1} registered for this test.', rt.supported, rt.registered.length)));
      setHTML(el.log, rt.log.length ? rt.log.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') : '<li class="rt-empty">' + esc(T('Nothing yet.')) + '</li>');
    },
    nowplaying: function (t, el) {
      var n = spot.now, art = n && (n.artBig || n.art) || '', lyricsNow, bare;
      if (t.lyrics) loadLyrics();
      el.np.className = 'np' + (t.lyrics ? ' is-lyrics' : '') + (t.switching ? ' is-switching' : '');
      lyricsNow = t.lyrics ? lyricsHtml(n) : ''; bare = lyricsNow.replace(/ is-(now|near|mid|far|gone)/g, '');
      if (el.lyrics._html !== bare) { el.lyrics.innerHTML = lyricsNow; el.lyrics._html = bare; lyr.line = -2; lyr.snap = true; }
      if (el.art.getAttribute('src') !== art) { if (art) el.art.setAttribute('src', art); else el.art.removeAttribute('src'); }
      el.artwrap.className = 'np-art-wrap' + (art ? '' : ' is-empty');
      setHTML(el.device, spotifyOn() ? icon('speaker') + '<span>' + esc(n && n.device ? T('Playing on {0}', n.device) : T('Choose a device')) + '</span>' + icon('right', 'np-dev-more') : '');
      el.device.className = 'np-device' + (t.f.row === 'device' && !t.dev ? ' is-focus' : '');
      growDevices(el.devices, t);
      setHTML(el.title, mq(n ? n.title : T('Nothing is playing on Spotify.')));
      setHTML(el.artist, n ? mq(n.artist) : '');
      var info = !t.lyrics ? songFacts(n) : null, year = info && info.year || (n && n.albumType !== 'compilation' ? n.albumYear : 0);
      setHTML(el.album, esc(n ? n.album + (year ? ' · ' + year : '') : ''));
      setHTML(el.fact, info && info.text ? '<span class="np-fact-tag">' + esc(T('From Wikipedia')) + '</span>' + esc(info.text) : '');
      setHTML(el.progress, n ? progressHtml(n) : ''); paintProgress();
      el.progress.className = 'np-progress' + (t.f.row === 'bar' ? ' is-focus' : '') + (seek.at !== null ? ' is-seeking' : '');
      el.progress.setAttribute('data-z', 'npbar'); el.progress.setAttribute('data-i', '0');
      el.progress.setAttribute('data-hint', T('Left and Right move 10 seconds'));
      marquee(el.np);
      setHTML(el.controls, ['prev', n && n.playing ? 'pause' : 'play', 'next', 'lyrics'].map(function (name, i) {
        var label = T(i === 0 ? 'Previous track' : i === 2 ? 'Next track' : i === 3 ? 'Lyrics' : name === 'pause' ? 'Pause' : 'Play');
        return '<button type="button" tabindex="-1" class="np-btn' + (i === 1 ? ' np-main' : '') + (i === 3 ? ' np-lyrics-btn' + (t.lyrics ? ' is-active' : '') : '') + (t.f.row === 'controls' && !t.dev && t.f.b === i ? ' is-focus' : '') + '" data-z="np" data-i="' + i + '" data-action="np.' + ['prev', 'toggle', 'next', 'lyrics'][i] + '"'
          + (i === 3 ? ' aria-pressed="' + !!t.lyrics + '"' : '') + ' aria-label="' + esc(label) + '">' + icon(name) + (i === 3 ? '<span>' + esc(label) + '</span>' : '') + '</button>';
      }).join(''));
      var volOn = volumeAvailable(n), vpct = volOn ? Math.max(0, Math.min(100, Math.round(n.volume))) : 0, vmuted = volOn && vpct === 0;
      el.volume.className = 'np-volume' + (volOn ? '' : ' is-off') + (t.f.row === 'volume' && !t.dev ? ' is-focus' : '');
      if (volOn) {
        var vbtn = function (i) {
          return '<button type="button" tabindex="-1" class="np-vol-btn' + (t.f.row === 'volume' && !t.dev && (t.f.v || 0) === i ? ' is-focus' : '') + '" data-z="npvol" data-i="' + i + '" data-action="np.vol' + (i ? 'up' : 'down') + '" aria-label="' + esc(T(i ? 'Volume up' : 'Volume down')) + '">' + icon(i ? 'plus' : 'minus') + '</button>';
        };
        setHTML(el.volume, vbtn(0) + '<span class="np-vol-val" aria-label="' + esc(T('Volume') + ' ' + vpct + '%') + '">' + icon(vmuted ? 'mute' : 'volume') + '<span class="np-vol-pct">' + vpct + '%</span></span>' + vbtn(1));
      } else setHTML(el.volume, '');
      likeState(n);
      var likeOn = likeAvailable(n);
      setHTML(el.like, likeOn ? '<button type="button" tabindex="-1" class="np-btn np-like' + (likes.on ? ' is-on' : '') + (t.f.row === 'like' && !t.dev ? ' is-focus' : '') + '" data-z="nplike" data-i="0" data-action="np.like"'
        + ' aria-pressed="' + !!likes.on + '" aria-label="' + esc(T(likes.on ? 'Remove from Liked Songs' : 'Add to Liked Songs')) + '">' + icon('heart') + '</button>' : '');
      placeLyrics(); fitFact(el.fact, t.f.row === 'fact' && !t.dev && !t.lyrics && !t.fact);
      t.factOk = !t.lyrics && !!(info && info.text) && !/is-hidden/.test(el.fact.className);
      var panel = !!(t.fact && t.factOk && info);
      el.factpanel.className = 'np-factpanel' + (panel ? ' is-open' : '');
      setHTML(el.factpanel, info && info.text ? '<p class="np-fp-tag">' + esc(T('From Wikipedia')) + '</p><h3 class="np-fp-title">' + esc(info.title || (n && n.title) || '') + '</h3>'
        + '<p class="np-fp-text">' + esc(info.more || info.text) + '</p><p class="np-fp-foot">' + esc(T('Wikipedia, CC BY-SA 4.0 · Back closes')) + '</p>' : '');
    },
    ltreview: function (t, el) {
      var items = t.r.items, f = t.f, html = '', on = 0, off = 0, kept = 0, i, it;
      items.forEach(function (x) { if (x.ok) on++; else off++; if (x.keep) kept++; });
      setHTML(el.sub, esc(T('{0} on air, {1} not on air now.', on, off) + ' ' + T('OK ticks or unticks; only the ticked ones are kept.')));
      f.i = clamp(f.i, 0, Math.max(0, items.length - 1));
      if (f.i < t.top) t.top = f.i;
      if (f.i > t.top + LTR_VISIBLE - 1) t.top = f.i - LTR_VISIBLE + 1;
      t.top = clamp(t.top, 0, Math.max(0, items.length - LTR_VISIBLE));
      for (i = t.top; i < Math.min(items.length, t.top + LTR_VISIBLE); i++) {
        it = items[i];
        html += '<button type="button" tabindex="-1" class="alexa-row ltr-row' + (f.zone === 'list' && i === f.i ? ' is-focus' : '') + (it.keep ? ' is-applied' : '') + (it.ok ? ' is-on' : ' is-off') + (it.same ? ' is-same' : '')
          + '" data-z="pick" data-i="' + i + '" data-action="ltreview.item.' + i + '" role="checkbox" aria-checked="' + !!it.keep + '">'
          + '<span class="alexa-tick" aria-hidden="true">' + (it.keep ? icon('check') : '') + '</span><span class="ltr-dot" aria-hidden="true"></span>'
          + '<span class="alexa-name">' + esc(it.name) + '</span><span class="alexa-value">' + esc(ltReviewValue(it)) + '</span></button>';
      }
      setHTML(el.list, html);
      el.before.className = 'row-cue alexa-before' + (t.top > 0 ? ' is-on' : '');
      el.after.className = 'row-cue alexa-after' + (t.top + LTR_VISIBLE < items.length ? ' is-on' : '');
      setHTML(el.acts, [kept ? T('Keep {0}', kept) : T('Keep none'), T('Don’t save')].map(function (label, a) {
        return '<button type="button" tabindex="-1" class="btn' + (f.zone === 'acts' && f.a === a ? ' is-focus' : '') + '" data-z="act" data-i="' + a + '" data-action="ltreview.' + (a ? 'cancel' : 'save') + '"><span>' + esc(label) + '</span></button>';
      }).join(''));
    },
    alexalist: function (t, el) {
      var rows = alexaRows(t), words = alexaListText(t), html = '', i, r, sub, below = S.stack[S.stack.indexOf(t) - 1];
      /* Metro (0.80.45): the way there in the title, as Settings › its page › this list. */
      if (el.root) el.root.className = 'alexa-pick' + (metroOn() && t.mode === 'keys' ? ' is-pivot' : '');
      setHTML(el.title, metroOn() && t.mode === 'keys' ? '' : metroOn() && below ? '<span class="crumb-up">' + esc(below.id === 'alexalist' ? alexaListText(below)[0] : below.id === 'appearance' ? detailName(below.group) : T('Settings')) + '</span><em class="crumb-sep">›</em>' + esc(words[0]) : esc(words[0]));
      sub = LIST_NEEDS_DEVICES[t.mode] && alexaOn() && alexa.loading && !alexa.list ? T('Loading your Alexa devices…') : alexa.listErr && LIST_NEEDS_DEVICES[t.mode] ? alexaErrText(alexa.listErr) : words[1];
      setHTML(el.sub, esc(sub));
      if (t.f.i < t.top) t.top = t.f.i;
      if (t.f.i > t.top + ALEXA_VISIBLE - 1) t.top = t.f.i - ALEXA_VISIBLE + 1;
      t.top = clamp(t.top, 0, Math.max(0, rows.length - ALEXA_VISIBLE));
      for (i = t.top; i < Math.min(rows.length, t.top + ALEXA_VISIBLE); i++) html += alexaRowHtml(rows[i], i, i === t.f.i);
      setHTML(el.list, html);
      el.before.className = 'row-cue alexa-before' + (t.top > 0 ? ' is-on' : '');
      el.after.className = 'row-cue alexa-after' + (t.top + ALEXA_VISIBLE < rows.length ? ' is-on' : '');
    },
    wifitype: function (t, el) {
      var rows;
      /* Opened from a callback (the backup's pass-phrase), it can be drawn before its first key. */
      if (!t.kb) V.wifitype.norm(t);
      rows = kbModel(t.kb, wifiOk(t));
      setHTML(el.title, T(t.field === 'ssid' ? 'Network name' : t.field === 'group' ? 'Group name' : t.field === 'swname' ? 'Name on Home' : t.field === 'calname' ? 'Calendar name' : t.field === 'ltname' ? 'Channel name' : t.field === 'lturl' ? 'Playlist or channel address' : t.field === 'ltguide' ? 'Programme guide address' : t.field === 'ltomdb' ? 'OMDb key' : t.field === 'lttab' || t.field === 'ltset' ? 'Group name' : t.field === 'bkpass' ? (t.bkmode === 'import' ? 'Pass-phrase of this backup' : 'Pass-phrase for this backup') : 'Password'));
      setHTML(el.value, '<span class="kb-field"><span class="kb-text' + (t.draft ? '' : ' is-hint') + '">' + esc(wifiDraftDisplay(t)) + '</span><span class="kb-caret"></span></span>');
      if (LIVE_ONLY) { wifiPhone(t, el); return; }
      setHTML(el.chars, kbHtml(t.kb, rows, true, 96, 10));
      setHTML(el.acts, '<span class="kb-hints"><span><span class="remote-key">OK</span>' + esc(T('Type it')) + '</span><span><span class="remote-key">BACK</span>' + esc(T('Cancel')) + '</span>'
        + (t.max ? '<span class="kb-count">' + esc(t.draft.length + ' / ' + t.max) + '</span>' : '') + '</span>');
    }
  };

  /* ---------- Atomic appearance bundles ---------- */
  var wallToken = 0, committedBundle = null, reflowToken = 0, fontSwitchToken = 0;
  function registeredMaterial(id) { return S.c.bg === 'photo' && S.c.material === 'soft' && !!wall(id); }
  /* Bundled wallpapers are files; Your picture is a set of object URLs made on the TV. */
  function wallAsset(id, kind) {
    // Until stored files are ready the slot borrows the first wallpaper, so Home never starts black.
    if (id === CUSTOM) return custom.urls && custom.urls[kind] || (custom.urls ? '' : wallAsset(WALLS[0].id, kind));
    if (kind === 'photo') return WP + id + '.jpg';
    if (kind === 'thumb' || kind === 'panel') return WP + id + '-' + kind + '.jpg';
    return 'assets/materials/' + id + '-' + kind + '.jpg';
  }
  function matSrc(id, material) { return wallAsset(id, material === 'soft' ? 'study-soft' : material === 'tint' ? 'field-clear' : 'field-frost'); }
  function makeImg(cls, src, key) {
    var im = document.createElement('img'); im.className = cls; im.alt = ''; im._src = src;
    im.src = key && !/^(?:blob|data):/.test(src) ? src + (src.indexOf('?') >= 0 ? '&' : '?') + 'cf=' + encodeURIComponent(key) : src;
    return im;
  }
  function whenReady(im, done) {
    var fin = false, timer = setTimeout(function () { finish(false); }, 8000);
    function finish(ok) { if (fin) return; fin = true; clearTimeout(timer); done(ok); }
    function ready() { if (im.decode) im.decode().then(function () { finish(true); }, function () { finish(false); }); else finish(true); }
    if (im.complete) { if (im.naturalWidth) ready(); else finish(false); }
    else { im.onload = ready; im.onerror = function () { finish(false); }; }
  }
  function swapImg(k, im) { var old = IMG[k]; if (old === im) return; im.style.cssText = old.style.cssText; if (old.id) im.id = old.id; old.parentNode.replaceChild(im, old); IMG[k] = im; }
  function bundleKey(look) { return look.wall + '|' + look.material + (look.wall === CUSTOM ? '|' + custom.stamp : ''); }
  function loadBundle(look, token, done) {
    var key = bundleKey(look), imgs = { photo: makeImg('photo', wallAsset(look.wall, 'photo'), key), bg: makeImg('sheet-bg', wallAsset(look.wall, 'panel'), key) }, keys, left, allOk = true;
    imgs.mat = makeImg('mat-img', matSrc(look.wall, look.material), key);
    keys = Object.keys(imgs); left = keys.length;
    keys.forEach(function (k) { whenReady(imgs[k], function (ok) {
      allOk = allOk && ok;
      if (--left || token !== wallToken) return;
      done(allOk ? { key: bundleKey(look), imgs: imgs } : null);
    }); });
  }
  function installBundle(bundle, look) {
    if (bundle) {
      Object.keys(bundle.imgs).forEach(function (k) { swapImg(k, bundle.imgs[k]); });
      S.bundleKey = bundle.key;
    }
    S.shown = { bg: look.bg, wall: look.wall, material: look.material, font: look.font };
    S.wallShown = look.wall; S.wallPending = null; S.wallError = null;
  }
  function cleanPatch(patch) {
    var out = {}, k;
    if (!patch || typeof patch !== 'object') throw new Error('look needs an appearance patch');
    for (k in patch) if (patch.hasOwnProperty(k)) {
      if (k === 'wall') { if (!wall(patch[k])) throw new Error('Unknown wallpaper: ' + patch[k]); }
      else if (k === 'font') { if (!FONTS[patch[k]] || patch[k] !== 'manrope' && PRIVATE_FONTS.indexOf(patch[k]) < 0) throw new Error('Unavailable font: ' + patch[k]); }
      else if (!LOOK_VALUES[k] || LOOK_VALUES[k].indexOf(patch[k]) < 0) throw new Error('Invalid appearance value: ' + k);
      out[k] = patch[k];
    }
    return out;
  }
  function cancelLook() { wallToken++; S.pending = null; S.wallPending = null; S.lookError = null; }
  function setLook(patch, options) {
    var opts = options || {}, changes = cleanPatch(patch), target = lookOf(S.c), k, token, needs, needsFont, changed, loadedBundle = null, imageDone, fontDone, failed = false;
    for (k in changes) if (changes.hasOwnProperty(k)) target[k] = changes[k];
    changed = Object.keys(target).some(function (key) { return target[key] !== S.c[key]; });
    cancelLook(); S.err = null; token = wallToken;
    function finish(bundle) {
      var c = next(S.c.home.slice(), S.c.recent.slice()), fontChanged = target.font !== S.c.font, reflow = target.apps !== S.c.apps || target.controls !== S.c.controls || target.iconStyle !== S.c.iconStyle || fontChanged, frame, fontFrame;
      Object.keys(target).forEach(function (key) { c[key] = target[key]; });
      S.pending = null; S.wallPending = null;
      if (!opts.transient && changed && !write(c, 'Appearance')) { S.lookError = { type: 'save', patch: changes, row: opts.row || S.appearanceFocus, transient: false }; render(); syncRotation(); return; }
      if (opts.transient) S.c = c;
      if (reflow) { S.reflow = true; frame = ++reflowToken; }
      if (fontChanged) { S.fontSwitch = true; fontFrame = ++fontSwitchToken; }
      installBundle(bundle, target);
      if (bundle) committedBundle = bundle;
      S.lookError = null; S.previewBundle = null;
      render(); syncRotation();
      if (reflow) window.requestAnimationFrame(function () { window.requestAnimationFrame(function () {
        if (frame !== reflowToken) return;
        S.reflow = false; stage.className = stage.className.replace(/\s+is-reflow/g, '');
      }); });
      if (fontChanged) setTimeout(function () {
        if (fontFrame !== fontSwitchToken) return;
        S.fontSwitch = false; stage.className = stage.className.replace(/\s+is-font-switch/g, '');
      }, REDUCED_MOTION ? 130 : 170);
    }
    function fail(type, reason) {
      if (token !== wallToken || failed) return;
      failed = true; S.pending = null; S.wallPending = null;
      if (type === 'load') S.wallError = target.wall;
      S.lookError = { type: type, reason: reason || null, patch: changes, row: opts.row || (type === 'font' ? 'font' : S.appearanceFocus), transient: !!opts.transient, wall: target.wall, font: target.font };
      if (type === 'font') log((opts.startup ? 'font fallback: ' : 'Font kept: ') + (opts.startup ? target.font : FONTS[S.c.font].name) + (opts.startup ? '' : ' (' + reason + ')'));
      if (type === 'font' && opts.startup && target.font !== 'manrope') { setLook({ font: 'manrope' }, { transient: true }); return; }
      render(); syncRotation();
    }
    function complete() {
      if (!imageDone || !fontDone || failed || token !== wallToken) return;
      window.requestAnimationFrame(function () { if (!failed && token === wallToken) finish(loadedBundle); });
    }
    needs = target.bg === 'photo' && S.bundleKey !== bundleKey(target) && (opts.reload || !S.shown || S.shown.bg !== 'photo' || target.wall !== S.c.wall || materialApplies(target));
    needsFont = !fontMetrics[target.font]; imageDone = !needs; fontDone = !needsFont;
    if (!needs && !needsFont) { finish(null); return; }
    S.pending = { patch: changes, target: target, row: opts.row || (needsFont ? 'font' : S.appearanceFocus), transient: !!opts.transient, preview: false };
    if (needs) {
      S.wallPending = target.wall;
      loadBundle(target, token, function (bundle) {
        if (!bundle) { fail('load'); return; }
        loadedBundle = bundle; imageDone = true; complete();
      });
    }
    if (needsFont) ensureFont(target.font, function (ok, reason) {
      if (!ok) { fail('font', reason); return; }
      fontDone = true; complete();
    });
    render();
  }
  function showWall(id, done) {
    var target = lookOf(S.c), token;
    target.bg = 'photo'; target.wall = id;
    cancelLook(); token = wallToken; S.wallError = null;
    S.pending = { patch: { wall: id }, target: target, row: 'bg', preview: true, transient: false }; S.wallPending = id;
    loadBundle(target, token, function (bundle) {
      S.pending = null; S.wallPending = null;
      if (!bundle) { S.wallError = id; done(false); return; }
      S.previewBundle = bundle; installBundle(bundle, target); done(true);
    });
    render();
  }
  function restoreLook() {
    cancelLook(); S.previewBundle = null;
    if (S.c.bg === 'photo' && committedBundle && committedBundle.key === bundleKey(S.c)) installBundle(committedBundle, S.c);
    else if (S.c.bg !== 'photo' || S.bundleKey === bundleKey(S.c)) installBundle(null, S.c);
    else setLook({}, { transient: true });
  }

  /* ---------- Lifecycle and remote input ---------- */
  var clockTimer = 0, rotationTimer = 0, activeSince = 0, activeMs = 0, rotationKey = '';
  function rotationActive() { return !document.hidden && top().id === 'home' && S.c.bg === 'photo' && !S.pending && mode().min > 0; }
  function pauseRotation() {
    if (activeSince) { activeMs += Date.now() - activeSince; activeSince = 0; }
    clearTimeout(rotationTimer); rotationTimer = 0;
  }
  function resetRotation() { pauseRotation(); activeMs = 0; rotationKey = ''; }
  function syncRotation() {
    var key = S.c.wall + '|' + S.c.mode;
    pauseRotation();
    if (key !== rotationKey) { activeMs = 0; rotationKey = key; }
    if (!rotationActive()) return;
    activeSince = Date.now();
    rotationTimer = setTimeout(function () {
      pauseRotation(); activeMs = 0;
      if (rotationActive()) setLook({ wall: WALLS[(wallIndex(S.c.wall) + 1) % WALLS.length].id }, { row: 'bg' });
    }, Math.max(10, mode().min * QA.minuteMs - activeMs));
  }
  /* Seconds (and a flip clock finishing its turn) repaint only the time, every second. */
  var secondTimer = null;
  function secondTick() {
    clearTimeout(secondTimer);
    if (document.hidden || S.c.seconds !== 'on') return;
    secondTimer = setTimeout(function () { if (top().id === 'home' || isSettingsDetail(top())) patchClock(); secondTick(); }, 1000 - (Date.now() % 1000) + 8);
  }
  function updateClock() {
    clearTimeout(clockTimer);
    if (document.hidden) return;
    function paintCaption() {
      if (top().id === 'home' || isSettingsDetail(top())) renderCaption(top(), homeState(top()));
      else if (top().id === 'settings' && metroOn()) render();
    }
    paintCaption();
    refreshWeather(paintCaption);
    clockTimer = setTimeout(updateClock, 60000 - (Date.now() % 60000) + 30);
    secondTick();
  }
  function focusStage() { try { stage.focus({ preventScroll: true }); } catch (e) { stage.focus(); } }
  function after() { norm(); render(); syncRotation(); }
  function goScene(name) {
    if (top().id === 'wallpaper') cancelWallpaperTimer(top());
    S.stack = [S.stack[0]]; S.stack[0].f.zone = 'apps'; clearSession(); restoreLook();
    if (name === 'apps') openApps();
    else if (name === 'settings') openSettings();
    else if (name === 'appearance') { openSettings(); top().f.id = 'background'; S.settingsFocus = 'background'; openAppearance('background'); }
    else if (name === 'editor') { openSettings(); openEditor('settings'); }
    after();
  }
  /* The stage is 1920 × 1080, scaled to the screen. The phone app (LIVE_ONLY) shapes it to the screen, so
     Settings, the keyboard, the channel list and the programme table fill it: wider than 16:9 on a phone
     held sideways, taller on a tablet or an unfolded phone (nearer square), 1080 across held upright. Its picture is the native
     player's, under the page and fitted to the whole screen (NativePlayer.java), so that keeps its shape. */
  /* Upright on a narrow screen the stage is 860 across: everything a quarter larger than at 1080, the
     margins (LT_L) and the programme table's channel column (LTG_CH) narrower (mobile.js too). */
  var stageW = 1920, stageH = 1080, PORTRAIT_W = 860, stageNarrow = false;
  function ltNarrow() { return LIVE_ONLY && stageNarrow; }
  function ltL() { return ltNarrow() ? 32 : 96; }
  function ltgCh() { return ltNarrow() ? 250 : 340; }
  /* The phone app's size (Settings → Live TV → Size, like a computer's display scaling): the stage is that
     much smaller, so everything on it is that much larger; kept on the device. */
  var MB_SCALES = [100, 110, 125, 140, 75, 90], MB_SCALE_KEY = 'homedeck.mobile.scale';
  function mbScale() { var v = 0; try { v = +localStorage.getItem(MB_SCALE_KEY); } catch (e) { v = 0; } return MB_SCALES.indexOf(v) >= 0 ? v : 100; }
  function mbScaleNext() {
    var v = MB_SCALES[(MB_SCALES.indexOf(mbScale()) + 1) % MB_SCALES.length];
    try { localStorage.setItem(MB_SCALE_KEY, String(v)); } catch (e) { /* this time only */ }
    fit();
    try { if (window.HomeDeckScale) window.HomeDeckScale(v); } catch (e) { /* the controls keep theirs */ }
  }
  function fit() {
    var w = 1920, h = 1080, scale, iw = window.innerWidth, ih = window.innerHeight, t = S.stack && S.stack.length ? top() : null, f = LIVE_ONLY ? mbScale() / 100 : 1, narrow = false;
    if (LIVE_ONLY && t && iw && ih) {
      /* Held upright: 860 across, as tall as the screen's shape; nearly square (an unfolded phone held
         upright), 1920 across like the TV, taller. */
      if (iw / ih < 0.8) { w = PORTRAIT_W; h = Math.round(PORTRAIT_W * ih / iw); narrow = true; }
      else if (ih > iw) h = Math.round(1920 * ih / iw);
      else if (iw / ih > 16 / 9 + 0.01) w = Math.round(1080 * iw / ih);
      else if (iw / ih < 16 / 9 - 0.01) h = Math.round(1920 * ih / iw);
      w = Math.round(w / f); h = Math.round(h / f);
    }
    stageNarrow = narrow;
    if (w !== stageW || h !== stageH || stage.classList.contains('is-portrait') !== narrow) {
      stageW = w; stageH = h; stage.style.width = w + 'px'; stage.style.height = h + 'px';
      stage.classList.toggle('is-wide', w > 1920); stage.classList.toggle('is-tall', h > 1080); stage.classList.toggle('is-portrait', narrow);
      stage.classList.toggle('is-shaped', w !== 1920 || h !== 1080); stage.classList.toggle('is-small', w < 760);
    }
    /* The programme table as wide as the stage: the same width an hour, so more hours on a wider screen. */
    if (LIVE_ONLY) { GRID_W = narrow ? Math.max(300, w - 32 * 2 - 250 - 16) : Math.max(500, w - 96 * 2 - 340 - 16); GRID_SPAN = Math.max(2, Math.round(GRID_W / 1372 * 5)) * GRID_STEP; }
    scale = Math.min(iw / w, ih / h);
    stage.style.transform = 'scale(' + scale + ')';
    stage.style.left = ((iw - w * scale) / 2) + 'px';
    stage.style.top = ((ih - h * scale) / 2) + 'px';
  }
  function renderedAction(el) {
    return el.getClientRects().length > 0 && window.getComputedStyle(el).visibility !== 'hidden';
  }
  function focusedAction() {
    var root = isSettingsDetail(top()) ? appearanceEl : sheetEl.hidden ? homeEl : sheetEl, els = root.querySelectorAll('.is-focus[data-action]'), i;
    for (i = 0; i < els.length; i++) if (renderedAction(els[i])) return els[i].getAttribute('data-action');
    return null;
  }
  function activate(action) {
    var root = top().id === 'livetv' ? ltEl : isSettingsDetail(top()) || inlineHost(top()) ? appearanceEl : sheetEl.hidden ? homeEl : sheetEl, els = root.querySelectorAll('[data-action]'), i;
    if (action === 'appearance.bg' && top().id === 'appearance' && top().group === 'background') action = 'background.wallpaper';
    if (action === 'settings.appearance' && top().id === 'settings') action = 'settings.group.background';
    for (i = 0; i < els.length; i++) if ((renderedAction(els[i]) || els[i].getAttribute('data-drop')) && els[i].getAttribute('data-action') === action) { pointAt(els[i]); return true; }
    /* An On/Off choice is one switch row in Metro (select.<axis>): choosing a value flips it if it differs. */
    var m = /^choice\.([A-Za-z]+)\.(on|off)$/.exec(action);
    if (m) for (i = 0; i < els.length; i++) if (els[i].getAttribute('data-action') === 'select.' + m[1] && renderedAction(els[i])) { if (S.c[m[1]] !== m[2]) pointAt(els[i]); return true; }
    return false;
  }
  function pointAt(el) {
    var t = top(), v = V[t.id];
    norm();
    if (v.point) v.point(t, el.getAttribute('data-z'), +el.getAttribute('data-i'), el.getAttribute('data-id'));
    norm();
    render();
    syncRotation();
  }

  utilsEl.addEventListener('mouseover', function (ev) {
    var b = ev.target, t = top(), z, i;
    if (utilsEl.className.indexOf('quiet-utils') < 0 || t.lifted) return;
    while (b && b !== utilsEl && !(b.getAttribute && b.getAttribute('data-z'))) b = b.parentNode;
    if (!b || b === utilsEl || (ev.relatedTarget && b.contains(ev.relatedTarget))) return;
    z = b.getAttribute('data-z'); i = Number(b.getAttribute('data-i'));
    if ((t.id !== 'home' || z !== 'util') && (t.id !== 'arrange' || z !== 'ctl')) return;
    if (t.f.zone === z && t.f.u === i) return;
    t.f.zone = z; t.f.u = i;
    if (z === 'util') S.lastUtil = i;
    render();
  });
  stage.addEventListener('click', function (ev) {
    var el = ev.target;
    while (el && el !== stage && !(el.getAttribute && el.getAttribute('data-z'))) el = el.parentNode;
    focusStage();
    if (!el || el === stage) return;
    pointAt(el);
  });
  var heldKeys = {};
  document.addEventListener('keydown', function (ev) {
    var code = ev.keyCode, k = KEYS[code];
    if (appearanceRows) appearanceRows._free = false;
    /* The TV's own keyboard has the keys while its field is focused: Enter, Done (65376), Cancel (65385)
       and Back close it. */
    if (kbNativeOn()) { if (code === 13 || code === 65376 || code === 65385 || k === 'back') { ev.preventDefault(); kbNativeClose(); } return; }
    /* The phone's keyboard types into the phone field; Enter does its action, Back its own. */
    if (mbOwner && (ev.target === mbInputEl || document.activeElement === mbInputEl)) {
      if (code === 13) { ev.preventDefault(); mbOwner.o.done(); render(); }
      /* Backspace (8) deletes in the field; only Android's Back (10009) or Esc leave it. */
      else if (k === 'back' && code !== 8) { ev.preventDefault(); mbOwner.o.back(); render(); }
      return;
    }
    if (code === 9) { ev.preventDefault(); return; }
    if (!k || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    ev.preventDefault();
    if (k === 'ok' || k === 'back' || SLOTS.indexOf(k) >= 0 || MEDIA[k]) { if (ev.repeat || heldKeys[code]) return; heldKeys[code] = true; }
    if (top().id === 'livetv' && (LIVE_KEYS[k] || (k === 'red' && recOn()))) { press(k); return; }
    if (k === 'ok' && top().id === 'livetv' && lt.grid && !lt.grid.desc) { ltHoldStart(code); return; }
    if (SLOTS.indexOf(k) >= 0) { if (top().id !== 'wifitype') colourKey(k); return; }
    if (MEDIA[k]) { if (top().id !== 'wifitype') spotifyKey(MEDIA[k]); return; }
    if (VOL_KEYS[k]) { volumeKey(k, ev.repeat || heldKeys[code]); heldKeys[code] = true; return; }
    press(k);
  });
  document.addEventListener('keyup', function (ev) { delete heldKeys[ev.keyCode]; ltHoldUp(ev.keyCode); });
  window.addEventListener('blur', function () { heldKeys = {}; ltHoldEnd(); });
  window.addEventListener('focus', function () { release(); focusStage(); after(); updateClock(); });
  /* HomeDeck started for a recording (assets/recordings.js): from the background it goes back there,
     so whatever was on stays on; a recording does not need the screen. Nothing else changes. */
  var hiddenAt = document.hidden ? Date.now() : 0, shownAt = 0;
  function recWake() {
    if (!REC || !REC.woke()) return false;
    if (document.hidden || (hiddenAt && Date.now() - shownAt < 4000)) {
      rtLog('started for a recording: back to the background');
      try { if (window.HomeDeckWake) HomeDeckWake.hide(); else tizen.application.getCurrentApplication().hide(); } catch (e) { /* stays in front */ }
    }
    return true;
  }
  /* The phone app's sound only (MainActivity, the picture-in-picture window's headphones): Live TV plays on
     while the app is away, so going away does not stop it and coming back does not start it afresh. */
  var ltSound = false, ltSoundBack = false;
  if (LIVE_ONLY) window.HomeDeckSound = function (on, stopped) {
    if (on) { ltSound = true; return; }
    ltSound = false; ltSoundBack = !stopped;
    if (stopped && document.hidden) ltHalt();
  };
  document.addEventListener('visibilitychange', function () {
    if (LIVE_ONLY && (ltSound || ltSoundBack)) {
      if (!document.hidden) { ltSound = ltSoundBack = false; render(); return; }
      if (ltSound) return;
      ltSoundBack = false;
    }
    heldKeys = {};
    if (!document.hidden) shownAt = Date.now();
    if (!document.hidden && recWake()) return;
    if (document.hidden) hiddenAt = Date.now();
    if (document.hidden) {
      ltHalt(); pauseRotation(); clearTimeout(clockTimer); stopRelay(); syncVideo(); clearTimeout(alexa.timer); alexa.timer = null; clearTimeout(spot.timer); spot.timer = null; clearTimeout(secondTimer); clearTimeout(cal.timer); clearTimeout(kif.timer); kif.timer = null; clearTimeout(tr.timer); tr.timer = null;
      if (S.hdmiInApp) { S.hdmiInApp = false; if (FrameDevice.hideHdmiView) FrameDevice.hideHdmiView(); }
    }
    /* The phone app passes Home on its way back to Live TV: that must not send it to the background again. */
    else { if (LIVE_ONLY) liveOnlyArmed = false; goHome(); if (LIVE_ONLY) { liveOnlyOpen(); liveOnlyArmed = true; render(); } release(); after(); updateClock(); focusStage(); startRelay(); alexaPoll(true); spotifyPoll(true); kifliPoll(true); transitPoll(true); showLegend(6000, true); dateDetails(); }
  });
  /* The remote's Home button (and any return to the app) always lands on the Home screen: every open
     panel is closed the way Back would close it, and focus goes to the apps (the last app stays
     selected). The remote test stays open, since it is there to watch these events. */
  function goHome() {
    var guard = 16, t, before;
    S.gridEdit = null;
    if (top().id === 'remotetest') return;
    ltHalt();
    while (S.stack.length > 1 && guard--) {
      t = top(); before = S.stack.length;
      try { V[t.id].key(t, 'back'); } catch (e) { /* fall through to a plain pop */ }
      norm();
      if (S.stack.length >= before && top() === t) S.stack.pop();
    }
    S.stack.length = 1;
    top().f.zone = 'apps';
    render(); syncRotation();
  }
  /* Tizen relaunches a running app with an app control when it is started again (Home button). */
  /* The phone app has no Home: opened again (its icon, the media controls), it stays as it is. */
  function relaunched(ev) { if (LIVE_ONLY) return; if (ev && ev.__home) return; if (ev) ev.__home = true; if (ev && recWake()) return; if (!document.hidden) { goHome(); focusStage(); } }
  window.addEventListener('appcontrol', relaunched);
  document.addEventListener('appcontrol', relaunched);
  window.addEventListener('tizenhwkey', function (ev) { if (/home/i.test(ev.keyName || '')) relaunched(); });
  /* The phone app also redraws, so its lists take the new shape (a foldable phone opened or closed). */
  window.addEventListener('resize', function () { fit(); if (LIVE_ONLY) render(); });
  if (wifiQrEl) wifiQrEl.addEventListener('click', function () {
    if (top().id !== 'wifiqr') return;
    pop(); render(); syncRotation();
  });

  /* Readable browser checks use the real state and actions, without fake outcomes. */
  var NAV = { left: 'left', right: 'right', up: 'up', down: 'down', ok: 'ok', enter: 'ok', back: 'back', escape: 'back' };
  QA.state = function () {
    var out = serialise(S.c), t = top(), item = t.id === 'appearance' ? detailLocation(t).item : null;
    out.committed = S.c; out.shown = S.shown; out.pending = S.pending; out.view = t.id; out.selected = S.sel;
    out.focusAction = focusedAction(); out.writes = S.writes; out.failedWrites = S.failed; out.error = S.err;
    out.catalog = { loading: catalog.loading, loaded: catalog.loaded, error: catalog.error, ids: ALPHA.slice() };
    out.fonts = { available: LOOK_VALUES.font.slice(), loaded: Object.keys(fontMetrics).filter(function (id) { return !fontMetrics[id].fallback; }), baselineFallback: !!(fontMetrics.manrope && fontMetrics.manrope.fallback), error: S.lookError && S.lookError.type === 'font' ? S.lookError : null };
    out.rotation = { activeMs: activeMs + (activeSince ? Date.now() - activeSince : 0), active: !!activeSince };
    out.draft = t.lifted ? { id: t.lifted.id, order: t.lifted.order.slice() } : null;
    out.settingsGroup = t.id === 'wallpaper' ? 'wallpaper' : t.id === 'appearance' ? t.group : null;
    out.wifiQr = { ssid: S.c.wifiSsid, ready: wifiReady(), sec: S.c.wifiSec };
    out.focusedChoice = item && item.axis ? { axis: item.axis, value: item.value, action: item.action, disabled: item.disabled } : null;
    out.candidate = out.focusedChoice ? { axis: item.axis, value: item.value, action: item.action, pending: !!S.pending, pendingTarget: S.pending ? S.pending.target : null } : null;
    out.wallpaperPicker = t.id === 'wallpaper' ? { candidate: WALLS[t.i].id, applied: S.c.wall, shown: S.wallShown, pending: t.previewDue || S.wallPending,
      queuedApplying: !!t.applyPending, applyPending: t.applyPending, failed: t.failedId, zone: t.f.zone, top: t.top, visible: WALL_VISIBLE, backdrop: IMG.bg.src } : null;
    out.undo = S.undo.map(function (u) { return u.label; }); out.storageOk = storageOk;
    out.backup = { phase: bk.phase, mode: bk.mode, url: bk.url, detail: bk.detail, hasFile: !!bk.text, send: bk.sendState };
    out.appVersion = APP_VERSION;
    return JSON.parse(JSON.stringify(out));
  };
  QA.where = function () {
    var action = focusedAction(), active = stage.querySelectorAll('.is-focus[data-action]'), count = 0, name = '';
    /* Under an open sheet Home is only the picture underneath (it stays drawn since 0.57.7): its focus does not count. */
    Array.prototype.forEach.call(active, function (el) { if (!sheetEl.hidden && (V[top().id].sheet || stage.classList.contains('sheet-opening')) && homeEl.contains(el)) return; if (renderedAction(el)) { count++; if (el.getAttribute('data-action') === action) name = el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim(); } });
    return { view: top().id, settingsGroup: top().id === 'wallpaper' ? 'wallpaper' : top().id === 'appearance' ? top().group : null, focus: name, focusAction: action, focusCount: count, wallpaper: S.wallShown, zone: top().f.zone || null };
  };
  QA.ready = function () { return fontsReady && !S.pending && !!S.shown && S.shown.bg === S.c.bg && S.shown.wall === S.c.wall && S.shown.font === S.c.font; };
  QA.nav = function () { var keys = arguments.length === 1 && Array.isArray(arguments[0]) ? arguments[0] : Array.prototype.slice.call(arguments); keys.forEach(function (key) { if (!NAV[key]) throw new Error('Unknown key'); press(NAV[key]); }); return QA.state(); };
  QA.look = function (patch) { setLook(patch, {}); return QA.state(); };
  /* The clock format for this session only (not saved): Live TV's clock follows it. */
  QA.clockFormat = function (f) { S.c.clock = f === '12' ? '12' : '24'; };
  QA.scene = function (name) { if (['home', 'apps', 'settings', 'appearance', 'editor'].indexOf(name) < 0) throw new Error('Unknown view'); goScene(name); return QA.state(); };
  QA.activate = function (action) { return activate(action) ? QA.state() : null; };
  QA.actions = function () { var view = isSettingsDetail(top()) || inlineHost(top()) ? appearanceEl : sheetEl.hidden ? homeEl : sheetEl; return Array.prototype.filter.call(view.querySelectorAll('[data-action]'), function (el) { return renderedAction(el) || !!el.getAttribute('data-drop'); }).map(function (el) { return el.getAttribute('data-action'); }); };

  /* ---------- Start ---------- */
  cueL.innerHTML = icon('left'); cueR.innerHTML = icon('right');
  function forkMeta() { return window.FrameFork || { displayName: 'CleanFrame', previewHint: '' }; }
  function showBuildVersion() {
    var fork = forkMeta();
    if (fork.displayName) document.title = fork.displayName;
    if (!buildVersion) return;
    if (window.tizen && window.tizen.application || window.HomeDeckAndroid) { buildVersion.hidden = true; buildVersion.setAttribute('aria-hidden', 'true'); return; }
    buildVersion.textContent = fork.displayName + ' · v' + APP_VERSION;
    buildVersion.hidden = false;
    buildVersion.removeAttribute('aria-hidden');
  }
  initialise();
  applyLanguage();
  showBuildVersion();
  function start() {
    setLook({}, { transient: true, startup: true });
    norm(); render(); fit(); focusStage(); updateClock(); syncRotation();
    refreshWeather(function () { render(); syncRotation(); });
    alexaPoll(true); spotifyPoll(true); kifliPoll(true); transitPoll(true); showLegend(6000, true); dateDetails();
    if (LIVE_ONLY) { liveOnlyOpen(); liveOnlyArmed = true; render(); }
  }
  /* The phone app's touch layer (android/web/mobile.js) asks these. */
  if (LIVE_ONLY) window.HomeDeckLive = {
    state: function () { var t = top(), c = lt.now >= 0 && FI ? FI.channel(lt.now) : null, on = c ? FI.onAir(lt.now) : null; return { name: c ? c.name : '', prog: on && on.now ? on.now.t : '',
      canRec: !!c && recOn() && !lt.recPlay, recNow: !!c && recOn() && !!ltRecUrls()[c.url], shape: c ? ltShapeName(FI.shape(lt.now)) : '', audios: !!c && !lt.recPlay && ltMoreAudio(), view: t.id, panel: !!lt.panel, grid: !!lt.grid, menu: !!lt.menu, find: !!lt.find, pick: !!lt.pick, playing: lt.now >= 0, paused: !!lt.paused, shifted: !!lt.shifted, rec: !!lt.recPlay, shift: !!(SHIFT && SHIFT.minutes()), alert: !!(lt.alert || (lt.sleep && lt.sleep.warn)) }; },
    t: function (text) { return T(text); },
    /* Touch scrolling of a Settings page: by dy stage pixels; false where there is nothing to scroll. */
    scroll: function (dy) {
      var box = appearanceRows, el = box && box.querySelector('.set-scroll'), before;
      if (!isSettingsDetail(top()) || !el || el.offsetHeight <= (box.clientHeight || 740)) return false;
      if (!dy) return true;
      before = box._scroll || 0; box._free = true; box._scroll = before + dy; placeDetailRows();
      return box._scroll !== before;
    },
    /* The controls over the picture: record what plays (or stop), the picture's shape round, the sound tracks. */
    record: function () { if (top().id === 'livetv' && lt.now >= 0 && recOn() && !lt.recPlay) { ltRecToggle(lt.now); render(); } },
    shape: function () { if (top().id === 'livetv' && lt.now >= 0) { ltNextShape(lt.now); render(); } },
    audio: function () { if (top().id === 'livetv' && lt.now >= 0 && ltMoreAudio()) { ltOpenAudio(lt.now); render(); } },
    /* Touch scrolling of the channel list: by dy stage pixels; false when it is not open or did not move. */
    listScroll: function (dy) {
      var el = ltChansEl && ltChansEl._parts, before;
      if (top().id !== 'livetv' || !lt.panel || lt.grid || lt.menu || !el || el._len === undefined || lt.ly === null || lt.ly === undefined) return false;
      if (!dy) return true;
      before = lt.ly; lt.ly = clamp(lt.ly + dy, 0, Math.max(0, el._len * LT_PITCH - 6 - (ltViewRows() * LT_PITCH - 6)));
      if (lt.ly === before) return false;
      if (ltFreeCovers(el)) ltFreeShift(el); else renderLiveTv(top());
      return true;
    },
    /* Touch scrolling of the programme table: up and down by dy stage pixels, as listScroll. */
    gridScroll: function (dy) {
      var gr = lt.grid, before, rows, max;
      if (top().id !== 'livetv' || !gr || gr.desc || lt.pick || gr.ly === null || gr.ly === undefined || ltGridEl._len === undefined) return false;
      if (!dy) return true;
      before = gr.ly; max = Math.max(0, ltGridEl._len * LTG_PITCH - 6 - (ltGridRows() * LTG_PITCH - 6));
      gr.ly = clamp(gr.ly + dy, 0, max);
      if (gr.ly === before) return false;
      rows = ltGridEl.querySelector('.ltg-slide');
      if (rows && Math.floor(gr.ly / LTG_PITCH) >= ltGridEl._first && Math.floor(gr.ly / LTG_PITCH) + ltGridRows() + 1 <= ltGridEl._end) rows.style.transform = 'translate3d(0,' + (-(gr.ly - ltGridEl._first * LTG_PITCH)) + 'px,0)';
      else ltRenderGrid();
      return true;
    },
    /* Sideways: half an hour later (1) or earlier (-1), from an hour ago to a day ahead. */
    gridTime: function (d) {
      var gr = lt.grid, now = Date.now(), min = ltFloor(now - 3600000), max = ltFloor(now + 26 * 3600000 - GRID_SPAN), was;
      if (top().id !== 'livetv' || !gr || gr.desc || lt.pick) return false;
      was = gr.start; gr.start = clamp(gr.start + d * GRID_STEP, min, Math.max(min, max));
      if (gr.start === was) return false;
      gr.t = clamp(gr.t, gr.start, gr.start + GRID_SPAN - GRID_STEP);
      ltRenderGrid(); return true;
    },
    /* A long press on a programme: the whole of it (OK held on the remote). */
    gridAbout: function (i) {
      var gr = lt.grid;
      if (top().id !== 'livetv' || !gr || gr.desc) return;
      gr.row = Math.floor(i / 1000); gr.t = gr.cells[i] || gr.t; gr.desc = { y: 0 }; render();
    },
    /* Touch scrolling of Recordings, as listScroll. */
    recsScroll: function (dy) { return top().id === 'livetv' && !!lt.pick && lt.pick.kind === 'recs' && ltRecsSlide(dy); },
    /* Touch scrolling of Search's results, as listScroll. */
    findScroll: function (dy) { return top().id === 'livetv' && !!lt.find && !lt.pick && ltFindSlide(dy); },
    /* A swipe sideways over the channel list: the next or the previous group. */
    group: function (d) {
      var gs;
      if (top().id !== 'livetv' || !lt.panel || lt.grid || lt.menu) return;
      gs = ltGroups(); lt.g = clamp(lt.g + d, 0, gs.length - 1); lt.i = Math.max(0, ltPos(gs[lt.g].list, lt.now)); lt.col = 'channels'; lt.ly = null; render();
    },
    /* The channel bar (the banner) with the controls over the picture: shown for ms, or hidden with 0. */
    banner: function (ms) {
      if (top().id !== 'livetv' || lt.now < 0) return;
      clearTimeout(lt.bannerTimer); lt.bannerTimer = null;
      lt.banner = ms ? Date.now() + ms : 0;
      if (ms) lt.bannerTimer = setTimeout(function () { lt.bannerTimer = null; if (top().id === 'livetv') render(); }, ms + 100);
      render();
    },
    settings: function () { if (top().id === 'livetv' && !lt.menu && !lt.find && !lt.pick) { openAppearance('livetv'); render(); } },
    /* A long press on a channel: its options, as Right on the remote. */
    options: function (i) { if (top().id !== 'livetv' || !lt.panel) return; lt.col = 'channels'; lt.i = i; lt.menu = { i: 0 }; render(); }
  };
  if (FCW && S.c.customAt) { FCW.persist(); loadCustom(function () { start(); startRelay(); }); } else { start(); startRelay(); }
})();
