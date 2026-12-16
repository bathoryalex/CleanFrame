/* Android TV / Google TV in place of app/device.js (scripts/build-android.py swaps it in): the
   installed apps come from Android, the Home shortcuts in fork.js are matched to their Android
   apps, and Settings → System gets Android's own settings and the Home button. A Home shortcut keeps
   its Samsung ID, so a backup from the TV restores the same Home row here. ES5 only. */
(function () {
  'use strict';
  var B = window.HomeDeckAndroid, FORK = window.FrameFork || {}, CONFIGURED = FORK.apps || [];
  /* fork.js id → the Android TV packages of the same service, the TV edition first. */
  var PACKAGES = {
    youtube: ['com.google.android.youtube.tv', 'com.google.android.youtube.googletv', 'com.google.android.youtube'],
    spotify: ['com.spotify.tv.android', 'com.spotify.music'],
    hbomax: ['com.wbd.stream', 'com.hbo.hbonow'],
    browser: []
  };
  var pkgOf = {};   // a shortcut's Samsung appId → the Android package found for it
  function t(text) {
    var args = arguments;
    if (window.FrameText) return window.FrameText.apply(null, args);
    return text.replace(/\{(\d)\}/g, function (m, n) { return args[+n + 1]; });
  }
  function plain(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function configured(appId) { for (var i = 0; i < CONFIGURED.length; i++) if (CONFIGURED[i].appId === appId) return CONFIGURED[i]; return null; }
  function installed() { var all = []; try { all = JSON.parse(B.apps()) || []; } catch (e) { all = []; } return all; }
  /* Which installed app stands for a Home shortcut: one of its packages, else the same name. */
  function match(all) {
    var out = {}, used = {};
    CONFIGURED.forEach(function (a, rank) {
      var want = PACKAGES[a.id] || [], i, j, hit = null;
      if (a.appId.indexOf('hdmi-') === 0) return;
      for (i = 0; i < want.length && !hit; i++) for (j = 0; j < all.length; j++) if (all[j].pkg === want[i] && !used[all[j].pkg]) { hit = all[j]; break; }
      for (j = 0; j < all.length && !hit; j++) if (!used[all[j].pkg] && (plain(all[j].name) === plain(a.name) || plain(all[j].name) === plain(a.brand || a.id))) hit = all[j];
      if (hit) { used[hit.pkg] = true; out[hit.pkg] = { conf: a, rank: rank }; pkgOf[a.appId] = hit.pkg; }
    });
    return out;
  }
  function apps(done) {
    var all = installed(), known = match(all), result = [];
    all.forEach(function (x) {
      var k = known[x.pkg];
      if (!x.name) return;
      result.push(k ? { appId: k.conf.appId, name: x.name, brand: k.conf.id, icon: x.icon, rank: k.rank }
        : { appId: x.pkg, name: x.name, brand: '', icon: x.icon, rank: x.tv ? 20 : 30 });
    });
    result.sort(function (a, b) { return a.rank - b.rank || a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
    setTimeout(function () { done(null, result); }, 0);
  }
  function opened(why, name) {
    if (!why) return null;
    if (why === 'missing') return { message: t('{0} is not installed.', name) };
    return { message: t('Android did not open it ({0}).', why) };
  }
  function launchApp(id, done) {
    var c = configured(id), pkg = pkgOf[id], want, i, why;
    /* A Google TV television opens its HDMI input in its own viewer; a box has none. */
    if (typeof id === 'string' && id.indexOf('hdmi-') === 0) {
      why = B.hdmi ? B.hdmi(+id.slice(5) || 0) : 'none';
      if (why === 'none') done({ message: t('This box has no TV inputs.'), detail: t('Open {0} on the TV itself.', c ? c.name : id) });
      else done(opened(why, c ? c.name : id));
      return;
    }
    if (!pkg && c) { match(installed()); pkg = pkgOf[id]; }
    if (pkg) { done(opened(B.launch(pkg), c ? c.name : pkg)); return; }
    if (c) {
      want = PACKAGES[c.id] || [];
      for (i = 0; i < want.length; i++) { why = B.launch(want[i]); if (!why) { done(null); return; } }
      done(opened('missing', c.name)); return;
    }
    done(opened(B.launch(String(id)), String(id)));
  }
  function home(done) { done(opened(B.openStockHome(), 'Google TV')); }
  function system() {
    return [
      { id: 'settings', label: 'Android settings', description: 'Network, sound, apps and more' },
      { id: 'home', label: 'Home button', status: B.homeButton() ? 'On' : 'Off', description: B.homeButton() ? 'Brings HomeDeck back' : 'Off: OK opens Accessibility, turn on HomeDeck Home button' }
    ];
  }
  function systemAction(id, done) { done(opened(id === 'home' ? B.openAccessibility() : B.openSettings(), id)); }
  window.FrameDevice = { launchApp: launchApp, home: home, apps: apps, homeName: 'Google TV Home',
    system: system, systemAction: systemAction,
    hideHdmiView: function (done) { if (done) done(); }, hdmiInAppActive: function () { return false; } };
}());
