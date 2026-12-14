/* Turning the TV off, for Live TV's sleep timer (0.80.21). ES5 only, like the rest of the app.

   A TV app has no call that turns the TV off. Two ways are tried:
   - On Android TV the box goes to sleep through HomeDeck's Home button service (an accessibility
     service may lock the screen, Android 9 and later); a box set up for it turns the TV off with it
     over HDMI.
   - On a Samsung TV the page asks the TV's own remote control service, the one phone apps use on the
     home network, to hold the power key for three seconds (a Frame TV needs that: a short press only
     puts it into Art Mode; other TVs turn off either way). A TV that takes its remote only with a token
     (8002) uses a certificate of its own, which the page was not seen to accept (0.80.22, UE75U8072): there
     main.js lets Alexa turn the TV off instead, when one of the viewer's Alexa devices is the TV. The first time, the TV asks on screen whether HomeDeck may use it; the answer is kept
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
  /* The TV's remote control service: unencrypted on older TVs (8001), with its own certificate on newer
     ones (8002). It may answer only on the TV's address in the home network, not on 127.0.0.1, so that
     address is tried too (0.80.22). */
  function hosts(done) {
    var out = ['127.0.0.1'], left = 2;
    function add(info) { var ip = info && info.ipAddress; if (ip && /^\d+\.\d+\.\d+\.\d+$/.test(ip) && ip !== '0.0.0.0' && out.indexOf(ip) < 0) out.push(ip); }
    function one() { if (left > 0 && --left === 0) done(out); }
    /* A TV that never answers about its network: 127.0.0.1 alone. */
    setTimeout(function () { if (left > 0) { left = 0; done(out); } }, 2000);
    ['ETHERNET_NETWORK', 'WIFI_NETWORK'].forEach(function (k) {
      try { tizen.systeminfo.getPropertyValue(k, function (i) { add(i); one(); }, one); } catch (e) { one(); }
    });
  }
  function addresses(list) {
    var q = '/api/v2/channels/samsung.remote.control?name=' + encodeURIComponent(b64(NAME)), out = [];
    list.forEach(function (h) {
      out.push('wss://' + h + ':8002' + q + (kept.token ? '&token=' + encodeURIComponent(kept.token) : ''), 'ws://' + h + ':8001' + q);
    });
    return out;
  }
  /* Whether the service is there at all: its plain page answers with the TV's details. */
  function page(h, done) {
    var x = new XMLHttpRequest(), over = false;
    function fin(r) { if (!over) { over = true; done(r); } }
    try {
      x.open('GET', 'http://' + h + ':8001/api/v2/', true);
      x.timeout = 5000;
      x.onload = function () { var d = null; try { d = JSON.parse(x.responseText); } catch (e) { /* not it */ } fin(x.status === 200 && d ? 'yes' + (d.device && d.device.TokenAuthSupport === 'true' ? ', token' : '') : 'HTTP ' + x.status); };
      x.onerror = x.ontimeout = function () { fin('no'); };
      x.send(null);
    } catch (e) { fin('no'); }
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
  var busy = false;
  function off(done) {
    var B = bridge(), list, first = '', fin;
    done = done || function () {};
    /* One try at a time (two quick OKs ran two, their details mixed). */
    if (busy) return;
    busy = true; fin = done; done = function (ok, why) { busy = false; fin(ok, why); };
    if (B) {
      var r = B.sleep ? String(B.sleep()) : 'old';
      done(r === 'ok', r === 'ok' ? '' : r);
      return;
    }
    if (kind() !== 'samsung') { done(false, 'unsupported'); return; }
    kept.steps = [];
    hosts(function (hs) {
      list = addresses(hs);
      (function next(i) {
        if (i >= list.length) {
          /* Nothing answered: whether the service is there at all, for the details in Settings. */
          (function probe(j) {
            if (j >= hs.length) { save(); done(false, first || 'no connection'); return; }
            page(hs[j], function (r) { kept.steps.push(hs[j] + ' page: ' + r); probe(j + 1); });
          }(0));
          return;
        }
        viaRemote(list[i], function (ok, why) {
          kept.steps.push(list[i].replace(/\/api.*$/, '') + ': ' + (ok ? 'ok' : why));
          if (ok) { save(); done(true, ''); return; }
          /* Refused by the viewer: no use asking another address. */
          if (why === 'not allowed') { save(); done(false, why); return; }
          if (!first) first = why;
          next(i + 1);
        });
      }(0));
    });
  }
  window.FramePower = {
    kind: kind,
    off: off,
    /* The Alexa device the sleep timer turns off instead, when one is chosen (main.js): { id, name } or null. */
    alexa: function () { return kept.alexa && kept.alexa.id ? kept.alexa : null; },
    setAlexa: function (d) { kept.alexa = d && d.id ? { id: String(d.id).slice(0, 200), name: String(d.name || '').slice(0, 80) } : null; save(); },
    /* What each address said the last time, for Settings. */
    steps: function () { return (kept.steps || []).slice(0, 12); },
    /* When the TV last let HomeDeck in (0: never). */
    allowedAt: function () { return kept.ok || 0; },
    /* Android: whether the Home button service is on, which the box needs for it. */
    ready: function () { var B = bridge(); return B ? !!(B.sleep && B.homeButton && B.homeButton()) : kind() === 'samsung'; }
  };
}());
