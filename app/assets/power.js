/* Turning the TV off, for Live TV's sleep timer (0.80.21). ES5 only, like the rest of the app.

   A TV app has no call that turns the TV off. Two ways are tried:
   - On Android TV the box goes to sleep through HomeDeck's Home button service (an accessibility
     service may lock the screen, Android 9 and later); a box set up for it turns the TV off with it
     over HDMI.
   - On a Samsung TV the page asks the TV's own remote control service, the one phone apps use on the
     home network, to hold the power key for three seconds (a short press only puts a Frame TV into
     Art Mode). The first time, the TV asks on screen whether HomeDeck may use it; the answer is kept
     by the TV, which hands back a token kept here. Nothing leaves the TV: the address is the TV itself.

   FramePower.off(done) tries and calls done(ok, why); FramePower.kind() says which way this device
   has ('android', 'samsung' or ''). */
(function () {
  'use strict';
  var KEY = 'cleanframe.power.v1', NAME = 'HomeDeck', HOLD = 3000, WAIT = 30000;
  var kept = {};
  try { kept = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { kept = {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch (e) { /* this session only */ } }
  function bridge() { return window.HomeDeckAndroid || null; }
  function kind() {
    var B = bridge();
    if (B) return B.sleep ? 'android' : '';
    return window.tizen && window.WebSocket ? 'samsung' : '';
  }
  function b64(s) { try { return window.btoa(s); } catch (e) { return 'SG9tZURlY2s='; } }
  /* The TV's remote control service: unencrypted on older TVs, with its own certificate on newer ones. */
  function addresses() {
    var q = '/api/v2/channels/samsung.remote.control?name=' + encodeURIComponent(b64(NAME));
    return ['wss://127.0.0.1:8002' + q + (kept.token ? '&token=' + encodeURIComponent(kept.token) : ''), 'ws://127.0.0.1:8001' + q];
  }
  function keyMsg(cmd) { return JSON.stringify({ method: 'ms.remote.control', params: { Cmd: cmd, DataOfCmd: 'KEY_POWER', Option: 'false', TypeOfRemote: 'SendRemoteKey' } }); }

  /* One address: connect, wait until the TV lets HomeDeck in (it may ask on screen first), hold the
     power key. done(ok, why). */
  function viaRemote(url, done) {
    var ws, over = false, timer;
    function finish(ok, why) {
      if (over) return;
      over = true; clearTimeout(timer);
      setTimeout(function () { try { ws.close(); } catch (e) { /* closed */ } }, ok ? 500 : 0);
      done(ok, why);
    }
    try { ws = new WebSocket(url); } catch (e) { done(false, 'no connection'); return; }
    timer = setTimeout(function () { finish(false, 'no answer'); }, WAIT);
    ws.onerror = function () { finish(false, 'no connection'); };
    ws.onclose = function () { finish(false, 'closed'); };
    ws.onmessage = function (m) {
      var d = null;
      try { d = JSON.parse(m.data); } catch (e) { return; }
      if (!d || !d.event) return;
      if (d.event === 'ms.channel.unauthorized') { finish(false, 'not allowed'); return; }
      if (d.event !== 'ms.channel.connect') return;
      if (d.data && d.data.token) { kept.token = String(d.data.token).slice(0, 64); save(); }
      kept.ok = Date.now(); save();
      try { ws.send(keyMsg('Press')); } catch (e) { finish(false, 'refused'); return; }
      setTimeout(function () {
        try { ws.send(keyMsg('Release')); } catch (e) { /* the TV may be off already */ }
        finish(true, '');
      }, HOLD);
    };
  }
  function off(done) {
    var B = bridge(), list, first = '';
    done = done || function () {};
    if (B) {
      var r = B.sleep ? String(B.sleep()) : 'old';
      done(r === 'ok', r === 'ok' ? '' : r);
      return;
    }
    if (kind() !== 'samsung') { done(false, 'unsupported'); return; }
    list = addresses();
    (function next(i) {
      if (i >= list.length) { done(false, first || 'no connection'); return; }
      viaRemote(list[i], function (ok, why) {
        if (ok) { done(true, ''); return; }
        /* Refused by the viewer: no use asking the other address. */
        if (why === 'not allowed') { done(false, why); return; }
        if (!first) first = why;
        next(i + 1);
      });
    }(0));
  }
  window.FramePower = {
    kind: kind,
    off: off,
    /* When the TV last let HomeDeck in (0: never). */
    allowedAt: function () { return kept.ok || 0; },
    /* Android: whether the Home button service is on, which the box needs for it. */
    ready: function () { var B = bridge(); return B ? !!(B.sleep && B.homeButton && B.homeButton()) : kind() === 'samsung'; }
  };
}());
