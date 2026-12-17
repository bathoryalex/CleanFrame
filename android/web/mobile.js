/* HomeDeck Live TV for phones and tablets. Loaded after android.js, only in that app (scripts/build-android.py
   puts it in the mobile APK). It turns the TV app into Live TV alone (window.HomeDeckMode, read by main.js)
   and works it by touch, with the remote's keys underneath, so every screen behaves as on the TV:
   - a tap on a row, a tab, a key or a button is the app's own (main.js points at it);
   - a tap on the picture opens the channel list; a tap beside the open list closes it (Back);
   - dragging up or down moves through a list (one row a step); on the picture, it changes the channel;
   - dragging left or right moves between tabs, choices and the hours of the programme table;
   - a long press on a channel opens its options (Right on the remote);
   - a small bar at the right edge: the channel list, the programme table and Live TV's settings. It hides
     a few seconds after the last touch.
   Android's Back is the remote's Back (MainActivity). ES5 only, like the rest of the app. */
(function () {
  'use strict';
  window.HomeDeckMode = 'livetv';
  document.documentElement.className += ' is-mobile';
  var CODES = { up: 38, down: 40, left: 37, right: 39, ok: 13, back: 10009, chup: 427, chdown: 428, guide: 458 };
  var ROW = 74, COL = 120, LONG = 550, MOVE = 12;

  function key(type, code) {
    var ev;
    if (window.HomeDeckKey) { window.HomeDeckKey(type, code, false); return; }
    try { ev = new KeyboardEvent(type, { bubbles: true, cancelable: true }); } catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
    try { Object.defineProperty(ev, 'keyCode', { get: function () { return code; } }); Object.defineProperty(ev, 'which', { get: function () { return code; } }); } catch (e) { /* as it is */ }
    document.dispatchEvent(ev);
  }
  function send(name) { key('keydown', CODES[name]); key('keyup', CODES[name]); }
  function live() { try { return window.HomeDeckLive ? window.HomeDeckLive.state() : {}; } catch (e) { return {}; } }
  function bare(st) { return st.view === 'livetv' && !st.panel && !st.grid && !st.menu && !st.find && !st.pick; }
  /* The stage is drawn 1920 × 1080 and scaled to the screen: steps follow a row's drawn height. */
  function scale() { return Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1; }
  function zOf(el) { while (el && el.getAttribute) { if (el.getAttribute('data-z')) return el; el = el.parentNode; } return null; }
  /* Right of the channel list's column: the picture beside it. */
  function beside(x) { var c = document.getElementById('ltvChans'), r = c && c.getBoundingClientRect(); return !!r && r.width > 0 && x > r.right + 24; }

  /* ---------- the bar ---------- */
  var bar, hideT;
  var ICONS = {
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    guide: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9.5h18M9 9.5v10"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'
  };
  function button(name, label, act) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'mb-btn'; b.setAttribute('aria-label', label); b.setAttribute('data-mobile', name);
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>';
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); act(); showBar(); });
    return b;
  }
  function makeBar() {
    var css = document.createElement('style');
    /* The bar stands at the right edge, in the dark margin a phone leaves beside the 16:9 picture. The
       remote's hints are left out: here a touch does what they name. */
    css.textContent = '.mb-bar{position:fixed;top:50%;right:10px;z-index:2147483000;display:flex;flex-direction:column;gap:10px;opacity:0;pointer-events:none;transform:translateY(-50%);transition:opacity 220ms linear}'
      + '.mb-bar.is-on{opacity:1;pointer-events:auto}'
      + '.mb-btn{width:52px;height:52px;border:0;border-radius:26px;background:rgba(12,14,16,.62);box-shadow:inset 0 0 0 1px rgba(246,241,231,.18);display:flex;align-items:center;justify-content:center;padding:0;-webkit-tap-highlight-color:transparent}'
      + '.mb-btn:active{background:rgba(246,241,231,.9)}.mb-btn:active svg{stroke:#15181a}'
      + '.mb-btn svg{width:26px;height:26px;fill:none;stroke:#f6f1e7;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
      + 'html.is-mobile,html.is-mobile body{background:#000;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}'
      + 'html.is-mobile .ltv-hint,html.is-mobile .appearance-desc,html.is-mobile .kb-hints>span:not(.kb-count){display:none!important}';
    document.head.appendChild(css);
    bar = document.createElement('div'); bar.className = 'mb-bar';
    bar.appendChild(button('list', 'Channels', function () { var st = live(); if (st.view === 'livetv' && !st.panel) send(st.grid || st.menu || st.find || st.pick ? 'back' : 'ok'); }));
    bar.appendChild(button('guide', 'Programme table', function () { if (live().view === 'livetv') send('guide'); }));
    bar.appendChild(button('gear', 'Settings', function () { if (window.HomeDeckLive) window.HomeDeckLive.settings(); }));
    document.body.appendChild(bar);
  }
  /* Only over Live TV itself (its settings have their own Back). */
  function showBar() {
    if (!bar) return;
    clearTimeout(hideT);
    bar.className = 'mb-bar' + (live().view === 'livetv' ? ' is-on' : '');
    hideT = setTimeout(function () { bar.className = 'mb-bar'; }, 4000);
  }

  /* ---------- touch ---------- */
  var start = null, moved = false, longT = null, quietUntil = 0;
  document.addEventListener('touchstart', function (e) {
    var t;
    clearTimeout(longT);
    if (e.touches.length !== 1 || (bar && bar.contains(e.target))) { start = null; return; }
    t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, target: e.target, zapped: false };
    moved = false; showBar();
    longT = setTimeout(function () {
      var row = start && !moved ? zOf(start.target) : null;
      if (!row || row.getAttribute('data-z') !== 'ltch' || !live().panel || !window.HomeDeckLive) return;
      quietUntil = Date.now() + 700; start = null;
      window.HomeDeckLive.options(+row.getAttribute('data-i'));
    }, LONG);
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    var t, dx, dy, s, onPicture;
    if (!start) return;
    t = e.touches[0];
    if (!moved && Math.abs(t.clientX - start.x) < MOVE && Math.abs(t.clientY - start.y) < MOVE) return;
    moved = true; clearTimeout(longT);
    if (e.cancelable) e.preventDefault();
    s = scale(); onPicture = bare(live());
    dy = t.clientY - start.ly; dx = t.clientX - start.lx;
    while (Math.abs(dy) >= ROW * s) {
      /* On the picture one drag changes the channel once; in a list each row's height is a step. */
      if (onPicture) { if (!start.zapped) { send(dy < 0 ? 'chup' : 'chdown'); start.zapped = true; } }
      else send(dy < 0 ? 'down' : 'up');
      start.ly += dy < 0 ? -ROW * s : ROW * s; dy = t.clientY - start.ly;
    }
    while (Math.abs(dx) >= COL * s) {
      if (!onPicture) send(dx < 0 ? 'right' : 'left');
      start.lx += dx < 0 ? -COL * s : COL * s; dx = t.clientX - start.lx;
    }
  }, { passive: false });
  document.addEventListener('touchend', function () { clearTimeout(longT); if (moved) quietUntil = Date.now() + 400; start = null; }, { passive: true });
  /* A tap: the app's own where it points at something; else on the picture it opens the list, and beside
     the open list it closes it. Before the app's handler, so a drag's or a long press's click is dropped. */
  document.addEventListener('click', function (e) {
    var st;
    if (Date.now() < quietUntil) { e.stopPropagation(); e.preventDefault(); return; }
    if ((bar && bar.contains(e.target)) || zOf(e.target)) return;
    st = live();
    if (st.view !== 'livetv') return;
    if (bare(st)) send('ok');
    else if (st.panel && !st.menu && beside(e.clientX)) send('back');
  }, true);

  if (document.body) makeBar(); else document.addEventListener('DOMContentLoaded', makeBar);
})();
