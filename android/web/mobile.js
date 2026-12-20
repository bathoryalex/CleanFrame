/* HomeDeck Live TV for phones and tablets. Loaded after android.js, only in that app (scripts/build-android.py
   puts it in the mobile APK). It turns the TV app into Live TV alone (window.HomeDeckMode, read by main.js)
   and works it by touch, with the remote's keys underneath, so every screen behaves as on the TV:
   - a tap on a row, a tab, a key or a button is the app's own (main.js points at it);
   - a tap on the picture shows the controls over it: back and forward 10 seconds and pause in the
     middle, Live when it plays behind, the volume at the top left (the channel bar takes the bottom), and at the right edge the channel
     list, the programme table and the settings; another tap (or a few quiet seconds) hides them;
   - a tap beside the open channel list closes it (Back);
   - the channel bar (the channel, its programme and the timeline) shows with those controls;
   - the channel list and a Settings page scroll with the finger itself and glide on after a flick, with
     no row picked out in the list (a tap on one plays it); sideways over the list is the next group;
   - in other lists dragging up or down moves a row's height a step; on the picture, dragging up or down
     changes the channel and dragging right opens the list;
   - dragging left or right moves between tabs, choices and the hours of the programme table;
   - the programme table goes the same way: no programme picked out, up and down with the finger, sideways
     half an hour a step; a tap acts on a programme (OK), a long press shows it whole (OK held);
   - a long press on a channel opens its options (Right on the remote); Select several… there picks more
     channels by tapping, to hide them, make them favourites or put them in a group together;
   - there is no keyboard on the screen: a field takes the phone's own (main.js mbInput), Search too.
   Home while Live TV plays shrinks it to a picture-in-picture window, where only the picture shows; it
   plays on there and stops when the window is closed (MainActivity). The window's headphones play the
   sound alone in the background, in the phone's media controls (AudioService); its play / pause is
   the remote's. The app turns every way the device
   does; held upright, the stage is 1080 across (main.js fit).
   Pause and moving back need timeshift (recording to the device while it plays): on the first start it is
   set to 30 minutes; Live TV's settings change it. Android's Back is the remote's Back (MainActivity).
   ES5 only, like the rest of the app. */
(function () {
  'use strict';
  window.HomeDeckMode = 'livetv';
  document.documentElement.className += ' is-mobile';
  /* Timeshift on from the first start (assets/timeshift.js reads it later). */
  try { if (localStorage.getItem('cleanframe.shift.v1') === null) localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 })); } catch (e) { /* off */ }
  var CODES = { up: 38, down: 40, left: 37, right: 39, ok: 13, back: 10009, chup: 427, chdown: 428, guide: 458, playpause: 10252 };
  var ROW = 74, COL = 120, LONG = 550, MOVE = 12, SHOW = 5000;
  var B = window.HomeDeckAndroid;
  /* What fills a stage shaped like the screen (main.js fit): Settings, lists and the keyboard. */
  var P = 'html.is-mobile .stage.is-portrait ';
  var FILL = ['.home', '.bg', '.sheet', '.sheet::before', '.sheet-bg', '.sheet-veil', '.sheet-curtain', '.sheet-curtain-bg', '.sheet-curtain-shade', '.sheet .view', '.ltv-video', '.ltv-object', '.ltv-radio'];

  function key(type, code) {
    var ev;
    if (window.HomeDeckKey) { window.HomeDeckKey(type, code, false); return; }
    try { ev = new KeyboardEvent(type, { bubbles: true, cancelable: true }); } catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
    try { Object.defineProperty(ev, 'keyCode', { get: function () { return code; } }); Object.defineProperty(ev, 'which', { get: function () { return code; } }); } catch (e) { /* as it is */ }
    document.dispatchEvent(ev);
  }
  function send(name) { key('keydown', CODES[name]); key('keyup', CODES[name]); }
  function live() { try { return window.HomeDeckLive ? window.HomeDeckLive.state() : {}; } catch (e) { return {}; } }
  function t(text) { try { return window.HomeDeckLive ? window.HomeDeckLive.t(text) : text; } catch (e) { return text; } }
  function bare(st) { return st.view === 'livetv' && !st.panel && !st.grid && !st.menu && !st.find && !st.pick && !st.alert; }
  /* The stage is drawn 1920 × 1080 (or shaped like the screen, main.js fit) and scaled to it. */
  function scale() { var st = document.querySelector('.stage'); return st && st.offsetWidth ? st.getBoundingClientRect().width / st.offsetWidth : Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1; }
  function zOf(el) { while (el && el.getAttribute) { if (el.getAttribute('data-z')) return el; el = el.parentNode; } return null; }
  function inUi(el) { while (el && el.classList) { if (el.classList.contains('mb-ui')) return true; el = el.parentNode; } return false; }
  function inChans(el) { var p = document.getElementById('ltvPanel'); return !!p && p.contains(el); }
  /* The list a touch began in, when it is one the phone scrolls itself (mobile CSS: overflow and pan-y). */
  function boxOf(el) { while (el && el.classList) { if (el.classList.contains('ltp-list') || el.classList.contains('ltv-tabview') || (el.classList.contains('ltv-menu') && el.classList.contains('is-on'))) return el; el = el.parentNode; } return null; }
  function inPick(el) { var p = document.getElementById('ltvPick'); return !!p && p.contains(el); }
  function inFind(el) { var f = document.querySelector('.ltv-find.is-on'); return !!f && f.contains(el); }
  function inGrid(el) { var g = document.getElementById('ltvGrid'); return !!g && g.contains(el); }
  /* Half an hour in the programme table, on the screen: the gap between its first two times. */
  function halfHour() { var t = document.querySelectorAll('.ltg-ticks span'); return t.length > 1 ? Math.max(20, t[1].getBoundingClientRect().left - t[0].getBoundingClientRect().left) : COL * scale(); }
  /* Right of the channel list's column: the picture beside it. */
  function beside(x) { var c = document.getElementById('ltvChans'), r = c && c.getBoundingClientRect(); return !!r && r.width > 0 && x > r.right + 24; }

  /* ---------- the controls over the picture ---------- */
  var ICONS = {
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    guide: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M3 9.5h18M9 9.5v10"/>',
    gear: '<path d="m9 3-.6 2.4-2 1.2L4 6l-2 3.5L3.8 11v2L2 14.5 4 18l2.4-.6 2 1.2L9 21h6l.6-2.4 2-1.2 2.4.6 2-3.5-1.8-1.5v-2L22 9.5 20 6l-2.4.6-2-1.2L15 3Z"/><circle cx="12" cy="12" r="3.2"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    pause: '<rect x="6.5" y="5.5" width="3.6" height="13" rx="1" fill="currentColor"/><rect x="13.9" y="5.5" width="3.6" height="13" rx="1" fill="currentColor"/>',
    back: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4.2h4.2"/>',
    fwd: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.2h-4.2"/>',
    rec: '<circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/>',
    shape: '<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/>',
    sound: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
    vol: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'
  };
  var ui, hideT, els = {}, vol = { level: 0, max: 15, before: 0 };
  function svg(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; }
  function tap(el, act) {
    el.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); act(); keep(); });
  }
  function button(name, cls, inner) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'mb-btn ' + cls; b.setAttribute('data-mobile', name); b.innerHTML = inner;
    return b;
  }
  function makeUi() {
    var css = document.createElement('style'), side, mid, volEl;
    /* The controls sit in the dark margins a phone leaves beside the 16:9 picture where there are any.
       The remote's hints are left out: here a touch does what they name. */
    css.textContent = '.mb-ui{position:fixed;inset:0;z-index:2147483000;pointer-events:none;opacity:0;transition:opacity 220ms linear;font-family:Manrope,sans-serif;color:#f6f1e7}'
      + '.mb-ui.is-on{opacity:1}.mb-ui.is-on .mb-btn,.mb-ui.is-on .mb-track{pointer-events:auto}'
      + '.mb-ui.is-on::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,.35),rgba(0,0,0,.15) 60%,transparent)}'
      + '.mb-btn{position:relative;border:0;padding:0;background:rgba(12,14,16,.62);box-shadow:inset 0 0 0 1px rgba(246,241,231,.18);color:#f6f1e7;display:flex;flex-direction:column;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}'
      + '.mb-btn:active{background:rgba(246,241,231,.9);color:#15181a}'
      + '.mb-btn svg{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
      + '.mb-side{position:absolute;top:42%;right:10px;transform:translateY(-50%);display:flex;flex-direction:column;gap:10px}.mb-side.is-row{flex-direction:row;transform:none}'
      + '.mb-side .mb-btn{width:74px;height:62px;border-radius:18px;gap:3px}.mb-side svg{width:24px;height:24px}.mb-side b{font-size:10px;font-weight:700;line-height:12px;max-width:70px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.mb-mid{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:28px}'
      + '.mb-mid .mb-btn{width:58px;height:58px;border-radius:50%}.mb-mid .mb-btn svg{width:28px;height:28px}.mb-mid .mb-btn b{position:absolute;font-size:9px;font-weight:800;top:23px}'
      + '.mb-mid .mb-play{width:76px;height:76px}.mb-mid .mb-play svg{width:36px;height:36px}'
      + '.mb-live{position:absolute;left:50%;top:calc(42% + 62px);transform:translateX(-50%);height:32px;padding:0 16px;border-radius:16px;flex-direction:row;gap:8px;font-size:13px;font-weight:700;display:none}'
      + '.mb-live i{width:8px;height:8px;border-radius:50%;background:#e5484d}.mb-ui.is-behind .mb-live{display:flex}'
      + '.mb-vol{position:absolute;left:14px;top:12px;display:flex;align-items:center;gap:10px}'
      + '.mb-vol .mb-btn{width:46px;height:46px;border-radius:50%}.mb-vol svg{width:22px;height:22px}'
      + '.mb-track{position:relative;width:150px;height:36px;display:flex;align-items:center}.mb-track::before{content:"";position:absolute;left:0;right:0;height:6px;border-radius:3px;background:rgba(246,241,231,.25)}'
      + '.mb-fill{position:absolute;left:0;height:6px;border-radius:3px;background:#f6f1e7}.mb-knob{position:absolute;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:#f6f1e7;box-shadow:0 2px 8px rgba(0,0,0,.4)}'
      + '.mb-ui.no-vol .mb-vol{display:none}'
      /* Record, the picture's shape and the sound tracks: a row of their own (place()). */
      + '.mb-extra{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:10px}'
      + '.mb-extra .mb-btn{min-width:78px;height:54px;padding:0 10px;border-radius:16px;gap:2px}.mb-extra svg{width:20px;height:20px}.mb-extra b{font-size:10px;font-weight:700;line-height:12px;white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}'
      + '.mb-extra .mb-rec svg{color:#e5484d}.mb-extra .mb-rec.is-on{background:rgba(229,72,77,.85);box-shadow:none}.mb-extra .mb-rec.is-on svg{color:#fff;animation:lrv-blink 1.6s ease-in-out infinite}'
      + '.mb-extra .mb-btn.is-off{display:none}'
      + 'html.is-mobile,html.is-mobile body{background:#000;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}'
      + 'html.is-pip .stage>:not(.ltv),html.is-pip .ltv>:not(.ltv-screen){visibility:hidden!important}html.is-pip .mb-ui{display:none}'
      /* What is drawn but not shown (the channel bar, notes, the status, the hints) takes no touch: under it
         are the list's bottom rows. */
      /* The programme's line in the table and in its whole description wraps: its scores (IMDb, Metacritic)
         come last, and on a phone they would run off the screen. */
      + 'html.is-mobile .ltg-when{flex-wrap:wrap;row-gap:8px}'
      + 'html.is-mobile .ltv-banner:not(.is-on),html.is-mobile .ltv-status:not(.is-on),html.is-mobile .ltv-note:not(.is-on),html.is-mobile .ltv-hint,html.is-mobile .ltv-clock{pointer-events:none}'
      /* No keyboard on the screen: the phone's own types into a real field over the one drawn (main.js
         mbInput), whose text is the field's; Search lists what it finds right under its field. */
      + 'html.is-mobile .kb-field .kb-text,html.is-mobile .kb-field .kb-caret,html.is-mobile .ltf-field .ltf-text{visibility:hidden}'
      + 'html.is-mobile #mbInput::placeholder{color:rgba(246,241,231,.45);font-weight:400}'
      + 'html.is-mobile .wifi-char-row .kb.mb-acts .kb-row{justify-content:center;gap:24px}html.is-mobile .kb.mb-acts .kb-key{font-size:30px}html.is-mobile .kb.mb-acts .kb-ok{background:#f3efe6;color:#15181a}'
      + 'html.is-mobile .ltf-res{left:96px;right:96px;top:230px}html.is-mobile .ltf-note{display:none}'
      /* A channel's options and the lists opened from them (groups, logo, programme guide, sound track, a
         programme's or a recording's options): no row picked out (a tap does it), the list as tall as the
         screen allows and scrolled by the phone itself, with its own swing, where it does not fit. */
      + 'html.is-mobile .ltv-mi.is-focus{background:none;box-shadow:none}html.is-mobile .ltp-row.is-focus{background:none;box-shadow:none}'
      + 'html.is-mobile .ltp-card{max-height:calc(100% - 64px);display:flex;flex-direction:column}'
      + 'html.is-mobile .ltp-list,html.is-mobile .ltv-menu{overflow-y:auto;touch-action:pan-y;overscroll-behavior:contain;scrollbar-width:none}'
      + 'html.is-mobile .ltp-list{flex:1 1 auto;min-height:0}html.is-mobile .ltp-list>*,html.is-mobile .ltp-card>*{flex-shrink:0}html.is-mobile .ltp-card>.ltp-list{flex-shrink:1}html.is-mobile .ltv-menu{max-height:calc(100% - 96px)}'
      + 'html.is-mobile .ltp-list::-webkit-scrollbar,html.is-mobile .ltv-menu::-webkit-scrollbar{display:none}'
      /* The channel list's row of groups: scrolled sideways by the phone itself (no faded edges, no
         arrows); Recordings a round button like Search, its count a small badge. */
      + 'html.is-mobile .ltv-tabview{overflow-x:auto;overflow-y:hidden;touch-action:pan-x;overscroll-behavior:contain;scrollbar-width:none;-webkit-mask-image:none!important;mask-image:none!important}'
      + 'html.is-mobile .ltv-tabview::-webkit-scrollbar{display:none}html.is-mobile .ltv-tabs::before,html.is-mobile .ltv-tabs::after{display:none!important}html.is-mobile .ltv-tabrow{transition:none}'
      + 'html.is-mobile .ltv-recbtn{width:60px;padding:0;justify-content:center;gap:0}html.is-mobile .ltv-recbtn .ltv-name{display:none}'
      + 'html.is-mobile .ltv-recbtn .ltv-count{position:absolute;top:-6px;right:-6px;min-width:26px;height:26px;padding:0 6px;box-sizing:border-box;border-radius:13px;background:#e5484d;color:#fff;font-size:16px;font-weight:700;line-height:26px;text-align:center;opacity:1}'
      /* The phone app has no Home: never drawn, not even for the moment before Live TV opens. */
      + 'html.is-mobile .home,html.is-mobile .bg{visibility:hidden!important}'
      + 'html.is-mobile .ltv-hint,html.is-mobile .appearance-desc,html.is-mobile .kb-hints>span:not(.kb-count){display:none!important}'
      /* Settings, lists and the keyboard on a stage shaped like the screen (main.js fit, LIVE_ONLY). */
      + FILL.map(function (s) { return 'html.is-mobile .stage.is-shaped ' + s; }).join(',') + '{width:100%!important;height:100%!important}'
      + 'html.is-mobile .stage.is-shaped .appearance.settings-v2 .appearance-rows{height:calc(100% - 334px)!important}'
      + 'html.is-mobile .stage.is-small .lrv-space .lrs-copy,html.is-mobile .stage.is-small .lrv-space.is-none{display:none}' + P + '.ltv-menu{max-width:calc(100% - 32px)}'
      /* The channel list goes by touch: no row is picked out (a long press's options still mark theirs). */
      + 'html.is-mobile .ltv-panel:not(.has-menu) .ltv-chans .ltv-row.is-focus{background:none!important;box-shadow:none!important;opacity:.78}'
      + 'html.is-mobile .ltv-panel:not(.has-menu) .ltv-chans .ltv-row.is-focus .ltv-logo:not(.is-dark){background:rgba(255,255,255,.14)}'
      /* Several channels at once (main.js ltRenderMulti; the ring on each row in style.css): the bar under the
         list instead of the TV's card beside it. */
      + 'html.is-mobile .ltv-chans .ltv-row.is-picked,html.is-mobile .ltv-panel:not(.has-menu) .ltv-chans .ltv-row.is-picked.is-focus{background:rgba(246,241,231,.16)!important;box-shadow:none!important;opacity:1}'
      + 'html.is-mobile .ltv-multi{left:96px;top:auto;bottom:36px;width:860px;gap:14px;padding:20px 22px}html.is-mobile .ltv-multi-count{margin:0 6px;font-size:26px}html.is-mobile .ltv-multi-acts{flex-direction:row;gap:12px}'
      + 'html.is-mobile .ltv-multi-btn{flex:1;min-width:0;flex-direction:column;justify-content:center;gap:6px;height:104px;padding:0 6px;border-radius:20px;background:rgba(246,241,231,.09);font-size:22px;text-align:center}'
      + 'html.is-mobile .ltv-multi-btn .ltv-ico{width:30px;height:30px}html.is-mobile .ltv-multi-btn b{max-width:100%}html.is-mobile .ltv-multi-btn.is-done{background:#f3efe6;color:#15181a}'
      + P + '.ltv-multi{left:32px;right:32px;width:auto}'
      /* … but the channel being watched is, as in the programme table. */
      + 'html.is-mobile .ltv-chans .ltv-row.is-now,html.is-mobile .ltv-panel:not(.has-menu) .ltv-chans .ltv-row.is-now.is-focus{background:var(--lt-focus)!important;box-shadow:var(--lt-focus-edge)!important;opacity:1}'
      /* Nor in the programme table: a tap acts on a programme, a long press shows it whole. */
      + 'html.is-mobile .ltg-cell.is-focus{background:rgba(246,241,231,.08);box-shadow:none;opacity:1}html.is-mobile .ltg-cell.is-focus.is-live{background:rgba(246,241,231,.15)}html.is-mobile .ltg-cell.is-focus.is-past{opacity:.5}'
      + 'html.is-mobile .ltg-row.is-focus .ltg-ch{background:none;opacity:.78}'
      + 'html.is-mobile .ltg-more-card{max-width:calc(100% - 64px)}'
      + 'html.is-mobile .ltv.has-grid .ltv-panel{visibility:hidden}'
      /* … but the programme being watched is (the box above the table tells of it). */
      + 'html.is-mobile .ltg-cell.is-watch,html.is-mobile .ltg-cell.is-watch.is-focus{background:var(--lt-focus);box-shadow:var(--lt-focus-edge);opacity:1}'
      /* Held upright (a stage 1080 across, main.js fit): what is laid out for 1920 is fitted in. */
      + P + '.ltv-banner{left:32px;right:32px}' + P + '.ltv-bmain{flex-wrap:wrap;height:auto;padding:26px 0 22px;row-gap:18px}'
      + P + '.ltv-epg{flex:1 1 100%;margin-left:0;padding:16px 0 0;border-left:0;border-top:2px solid rgba(246,241,231,.08)}'
      + P + '.ltv-panel{width:100%}' + P + '.ltp-card{width:calc(100% - 64px)}' + P + '.ltv-alert{right:32px;width:calc(100% - 64px)}'
      + P + '.ltf-side{left:40px;width:calc(100% - 80px)}' + P + '.ltf-res{left:40px;right:40px;top:200px}' + P + '.ltv-find{background:rgba(10,10,10,.96)}'
      + P + '.wifi-char-row .kb{zoom:.76}' + P + '.wifi-field-panel{padding:0 32px;box-sizing:border-box}'
      /* Recordings: the free space beside the title (not over the tabs), the tabs closer and onto a second
         row if they must, the list across the screen and its details card left out. */
      /* Recordings held upright: one under the other (the title, the free space, the tabs, the list, the
         note at the bottom), not laid out for a wide screen; no details card. */
      + P + '.lrv{display:flex;flex-direction:column;gap:20px;padding:40px 32px 28px;box-sizing:border-box}'
      + P + '.lrv-head,' + P + '.lrv-tabs,' + P + '.lrv-list,' + P + '.lrv-foot{position:relative!important;left:auto!important;right:auto!important;top:auto!important;width:auto!important}'
      + P + '.lrv-head{flex-wrap:wrap;row-gap:14px;gap:22px}' + P + '.lrv-head p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + P + '.lrv-head>.lrv-space{position:static;flex-basis:100%;margin-left:0;justify-content:flex-start;text-align:left;max-width:none}' + P + '.lrv-space .lrs-copy span{display:none}'
      + P + '.lrv-tabs{flex-wrap:wrap;gap:10px}' + P + '.lrv-tab{padding:0 14px 0 20px;font-size:24px}'
      + P + '.lrv-list{flex:none}' + P + '.lrv-side{display:none}' + P + '.lrv-foot{margin-top:auto}'
      /* Recordings by touch: no row picked out (a tap opens one's options), no count of where the focus is. */
      + 'html.is-mobile .lrv-row.is-focus{background:rgba(246,241,231,.045);box-shadow:none}html.is-mobile .lrv-count{display:none}'
      + 'html.is-mobile .lrv-side{display:none}html.is-mobile .lrv-list{width:auto;right:96px}'
      /* … on a stage 860 across (a quarter larger than 1080): narrower margins, the programme table's channel
         column 250 (main.js ltL, ltgCh). */
      + P + '.ltv-panel{padding-left:32px}' + P + '.ltv-col{width:calc(100% - 32px)}' + P + '.ltv-findbtn{left:32px}' + P + '.ltv-recbtn{left:104px}'
      + P + '.ltg-info{left:32px;right:32px}' + P + '.ltg-head,' + P + '.ltg-rows{left:32px;right:32px}' + P + '.ltg-ch{width:250px}' + P + '.ltg-ticks{left:266px}'
      + P + '.ltg-ch .ltv-num{display:none}' + P + '.ltg-ch .ltv-logo{width:64px;height:44px;padding:5px 7px}' + P + '.ltg-ch{gap:10px;padding-left:2px}'
      + P + '.pivot-head{left:32px}' + P + '.appearance .settings-back{left:24px!important}' + P + '.appearance .settings-title{left:32px!important}' + P + '.appearance.is-metro.settings-v2 .appearance-rows{left:26px!important;width:calc(100% - 52px)!important}' + P + '.ltv.has-grid .ltv-clock{display:none}' + P + '.ltg-desc{-webkit-line-clamp:3}'
      + 'html.is-mobile .appearance.is-metro.settings-v2.no-preview .appearance-rows,html.is-mobile .look-metro .alexa-list{width:calc(100% - 264px)!important}'
      + 'html.is-mobile .look-metro .alexa-pick .s-sub{max-width:calc(100% - 264px)}';
    document.head.appendChild(css);
    ui = document.createElement('div'); ui.className = 'mb-ui';
    side = document.createElement('div'); side.className = 'mb-side';
    els.list = button('list', '', svg('list') + '<b></b>'); tap(els.list, function () { if (bare(live())) { hide(); send('ok'); } });
    els.guide = button('guide', '', svg('guide') + '<b></b>'); tap(els.guide, function () { if (live().view === 'livetv') { hide(); send('guide'); } });
    els.gear = button('gear', '', svg('gear') + '<b></b>'); tap(els.gear, function () { hide(); if (window.HomeDeckLive) window.HomeDeckLive.settings(); });
    side.appendChild(els.list); side.appendChild(els.guide); side.appendChild(els.gear);
    /* Record (the remote's red key), the picture's shape (round), the sound tracks (when there are more). */
    var extra = document.createElement('div'); extra.className = 'mb-extra';
    els.rec = button('record', 'mb-rec', svg('rec') + '<b></b>'); tap(els.rec, function () { if (window.HomeDeckLive) window.HomeDeckLive.record(); setTimeout(paint, 200); });
    els.shape = button('shape', '', svg('shape') + '<b></b>'); tap(els.shape, function () { if (window.HomeDeckLive) window.HomeDeckLive.shape(); setTimeout(paint, 100); });
    els.sound = button('sound', '', svg('sound') + '<b></b>'); tap(els.sound, function () { hide(); if (window.HomeDeckLive) window.HomeDeckLive.audio(); });
    extra.appendChild(els.rec); extra.appendChild(els.shape); extra.appendChild(els.sound);
    mid = document.createElement('div'); mid.className = 'mb-mid';
    els.back = button('back10', '', svg('back') + '<b>10</b>'); tap(els.back, function () { send('left'); });
    els.play = button('playpause', 'mb-play', svg('pause')); tap(els.play, function () { send('playpause'); setTimeout(paint, 300); });
    els.fwd = button('fwd10', '', svg('fwd') + '<b>10</b>'); tap(els.fwd, function () { send('right'); });
    mid.appendChild(els.back); mid.appendChild(els.play); mid.appendChild(els.fwd);
    els.live = button('live', 'mb-live', '<i></i><span></span>'); tap(els.live, function () { send('up'); setTimeout(paint, 300); });
    volEl = document.createElement('div'); volEl.className = 'mb-vol';
    els.mute = button('mute', '', svg('vol')); tap(els.mute, function () { setVol(vol.level ? 0 : vol.before || Math.round(vol.max / 2)); });
    els.track = document.createElement('div'); els.track.className = 'mb-track'; els.track.setAttribute('data-mobile', 'volume');
    els.track.innerHTML = '<span class="mb-fill"></span><span class="mb-knob"></span>';
    volEl.appendChild(els.mute); volEl.appendChild(els.track);
    ui.appendChild(side); ui.appendChild(extra); ui.appendChild(mid); ui.appendChild(els.live); ui.appendChild(volEl);
    document.body.appendChild(ui);
    try { zoom(localStorage.getItem('homedeck.mobile.scale')); } catch (e) { /* as it is */ }
    window.addEventListener('resize', function () { setTimeout(place, 50); });
    /* The volume: a drag along the track sets the device's media volume. */
    function along(e) { var r = els.track.getBoundingClientRect(), x = e.touches ? e.touches[0].clientX : e.clientX; setVol(Math.round(Math.max(0, Math.min(1, (x - r.left) / r.width)) * vol.max)); keep(); }
    els.track.addEventListener('touchstart', function (e) { along(e); }, { passive: true });
    els.track.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); along(e); }, { passive: false });
    els.track.addEventListener('click', function (e) { e.stopPropagation(); along(e); });
  }
  function readVol() {
    var v = B && B.volume ? String(B.volume() || '') : '', m = /^(\d+)\/(\d+)$/.exec(v);
    if (m) { vol.level = +m[1]; vol.max = +m[2] || 15; }
    return !!m;
  }
  function setVol(level) {
    if (!B || !B.setVolume) return;
    if (level && !vol.level) vol.before = level; else if (!level && vol.level) vol.before = vol.level;
    vol.level = Math.max(0, Math.min(vol.max, level)); B.setVolume(vol.level); paintVol();
  }
  function paintVol() {
    var f = vol.max ? vol.level / vol.max : 0;
    els.track.firstChild.style.width = (f * 100) + '%'; els.track.lastChild.style.left = (f * 100) + '%';
    els.mute.innerHTML = svg(vol.level ? 'vol' : 'mute');
  }
  function paint() {
    var st = live();
    if (!ui) return;
    els.list.lastChild.textContent = t('Channels'); els.guide.lastChild.textContent = t('TV guide'); els.gear.lastChild.textContent = t('Settings');
    els.live.lastChild.textContent = t('Live');
    setTimeout(placeNote, 0);
    els.rec.lastChild.textContent = t(st.recNow ? 'Stop recording' : 'Record'); els.rec.className = 'mb-btn mb-rec' + (st.recNow ? ' is-on' : '') + (st.canRec ? '' : ' is-off');
    els.shape.lastChild.textContent = st.shape || t('Picture'); els.shape.setAttribute('aria-label', t('Picture') + ': ' + (st.shape || ''));
    els.sound.lastChild.textContent = t('Sound track'); els.sound.className = 'mb-btn' + (st.audios ? '' : ' is-off');
    els.play.innerHTML = svg(st.paused ? 'play' : 'pause');
    els.play.setAttribute('aria-label', t(st.paused ? 'Play' : 'Pause'));
    ui.className = 'mb-ui is-on' + (st.shifted ? ' is-behind' : '') + (readVol() ? '' : ' no-vol');
    if (!/no-vol/.test(ui.className)) paintVol();
  }
  /* The channel bar (the banner: the channel, its programme and the timeline) comes and goes with them. */
  function bar(ms) { try { if (window.HomeDeckLive && window.HomeDeckLive.banner) window.HomeDeckLive.banner(ms); } catch (e) { /* none */ } }
  /* The row of record, shape and sound: at the top in the middle, held sideways between the volume and the
     clock; held upright (or where it would meet the volume) under the volume. */
  function placeExtra(W, H, z) {
    var ex = ui.querySelector('.mb-extra'), vol = ui.querySelector('.mb-vol'), r, v, w;
    if (!ex) return;
    ex.style.cssText = '';
    r = ex.getBoundingClientRect(); w = r.width;
    v = vol && !/no-vol/.test(ui.className) ? vol.getBoundingClientRect() : null;
    if (v && v.width && r.left < v.right + 10) ex.style.cssText = 'top:' + ((v.bottom + 12) / z) + 'px';
    placeNote();
  }
  /* Live TV's note (Recording: …, what the picture's shape does…) sits at the top of the stage, where this
     row is: while the controls show, it moves just under the row; it goes back when they hide. */
  function placeNote() {
    var note = document.getElementById('ltvNote'), st = document.getElementById('stage'), ex = ui && ui.querySelector('.mb-extra'), er, sr, k;
    if (!note || !st) return;
    note.style.top = '';
    if (!ex || !/ is-on/.test(ui.className)) return;
    er = ex.getBoundingClientRect(); sr = st.getBoundingClientRect(); k = sr.height / (st.offsetHeight || 1);
    if (er.height && k) note.style.top = Math.round((er.bottom + 10 - sr.top) / k) + 'px';
  }
  function show() { if (!ui) return; paint(); keep(); setTimeout(place, 0); }
  /* The controls follow the app's size a little (Settings → Live TV → Size; main.js mbScale): they are large
     for a finger already, and the picture should stay in sight. */
  var zoomNow = 1;
  function zoom(v) { zoomNow = Math.max(0.9, Math.min(1.15, (+v || 100) / 100)); if (ui) { ui.style.zoom = String(zoomNow); place(); } }
  window.HomeDeckScale = zoom;
  /* The named buttons keep clear of the channel bar under them (larger with a larger size) and of the clock,
     placed afresh each time (a turn, a fold or an unfold, the controls shown): held upright (folded or
     not), a row in the middle under the middle buttons (and Live) and above the bar; held sideways, a
     column at the right where it fits between the clock and the bar, else a row just above the bar. In the
     controls' own (zoomed) pixels. */
  function place() {
    var side = ui && ui.querySelector('.mb-side'), mid = ui && ui.querySelector('.mb-mid'), b = document.getElementById('ltvBanner'), z = zoomNow,
      W = window.innerWidth, H = window.innerHeight, bt = H, r, h, w, top, below;
    if (!side || !mid || !/ is-on/.test(ui.className)) return;
    if (b && b.classList.contains('is-on')) { r = b.getBoundingClientRect(); if (r.height) bt = r.top; }
    side.style.cssText = ''; side.className = 'mb-side';
    placeExtra(W, H, z);
    if (H > W) {
      side.className = 'mb-side is-row';
      r = side.getBoundingClientRect(); h = r.height; w = r.width;
      below = mid.getBoundingClientRect().bottom;
      if (/ is-behind/.test(ui.className) && els.live) below = Math.max(below, els.live.getBoundingClientRect().bottom);
      top = Math.max(below + 8, Math.min(below + 20, bt - h - 12));
      side.style.cssText = 'top:' + (top / z) + 'px;left:' + (Math.max(0, W - w) / 2 / z) + 'px;right:auto;transform:none';
      return;
    }
    r = side.getBoundingClientRect(); h = r.height;
    if (h <= bt - 12 - 76) { top = Math.max(76, Math.min(r.top, bt - 12 - h)); side.style.cssText = 'top:' + (top / z) + 'px;transform:none'; return; }
    side.className = 'mb-side is-row'; h = side.getBoundingClientRect().height;
    side.style.cssText = 'top:' + ((bt - 12 - h) / z) + 'px;transform:none';
  }
  function keep() { clearTimeout(hideT); hideT = setTimeout(hide, SHOW); if (shown() && bare(live())) bar(SHOW); }
  function hide() { var was = shown(); clearTimeout(hideT); if (ui) ui.className = ui.className.replace(' is-on', ''); placeNote(); if (was && bare(live())) bar(0); }
  function shown() { return !!ui && / is-on/.test(ui.className); }

  /* ---------- touch ---------- */
  var start = null, moved = false, longT = null, quietUntil = 0, fling = null;
  /* A row's drawn height under the finger is a step, so the list keeps up with it. */
  function stepFor(el) { var z = zOf(el), h = z ? z.getBoundingClientRect().height : 0; return h >= 16 && h <= 200 ? h : ROW * scale(); }
  function stopFling() { if (fling) { clearTimeout(fling.t); fling = null; } glide = null; }
  /* A finger's moves come faster than the screen draws (120 a second on some phones): they are added up
     and the page, list or table moves once a frame. */
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); }, owed = null;
  function by(fn, dy) {
    if (owed && owed.fn !== fn) flush();
    if (!owed) { owed = { fn: fn, dy: 0 }; raf(flush); }
    owed.dy += dy;
  }
  function flush() { var o = owed; owed = null; if (o && o.dy) o.fn(o.dy); }
  /* A Settings page scrolls with the finger, pixel by pixel, and glides on after a flick, slowing down. */
  var glide = null;
  function glideOn(v, by) {
    var g = glide = { v: v, at: Date.now(), by: by };
    (function frame() {
      var now = Date.now(), dt = Math.min(40, now - g.at);
      if (glide !== g) return;
      g.at = now;
      if (!g.by(g.v * dt) || Math.abs(g.v) < 0.02) { glide = null; return; }
      g.v *= Math.pow(0.94, dt / 16);
      raf(frame);
    }());
  }
  function flingOn(dir, n) {
    var wait = 28;
    stopFling(); fling = { n: n };
    (function next() {
      if (!fling || fling.n-- <= 0) { fling = null; return; }
      send(dir); wait = Math.min(160, wait * 1.16);
      fling.t = setTimeout(next, wait);
    }());
  }
  document.addEventListener('touchstart', function (e) {
    var tp;
    clearTimeout(longT); stopFling();
    if (e.touches.length !== 1 || inUi(e.target)) { start = null; if (inUi(e.target)) keep(); return; }
    tp = e.touches[0]; hold(e.target);
    start = { box: boxOf(e.target), x: tp.clientX, y: tp.clientY, lx: tp.clientX, ly: tp.clientY, target: e.target, zapped: false, step: stepFor(e.target), trail: [[tp.clientY, Date.now()]] };
    moved = false;
    longT = setTimeout(function () {
      var row = start && !moved ? zOf(start.target) : null, z = row ? row.getAttribute('data-z') : '';
      if (!window.HomeDeckLive || !(z === 'ltch' && live().panel) && !(z === 'ltgrid' && live().grid)) return;
      quietUntil = Date.now() + 700; start = null;
      if (z === 'ltgrid') window.HomeDeckLive.gridAbout(+row.getAttribute('data-i'));
      else window.HomeDeckLive.options(+row.getAttribute('data-i'));
    }, LONG);
  }, { passive: true });
  function onMove(e) {
    var tp, dx, dy, s, onPicture, step;
    if (!start) return;
    tp = e.touches[0];
    if (!moved && Math.abs(tp.clientX - start.x) < MOVE && Math.abs(tp.clientY - start.y) < MOVE) return;
    /* In a list that scrolls by itself the phone moves it (no key, no focus); one that fits stays. */
    if (start.box) { moved = true; clearTimeout(longT); if (start.box.scrollHeight <= start.box.clientHeight + 1 && start.box.scrollWidth <= start.box.clientWidth + 1 && e.cancelable) e.preventDefault(); return; }
    /* A drag belongs to what it began on, the picture or a list, to its end. */
    if (!moved) {
      hide(); start.picture = bare(live());
      /* A Settings page scrolls, or stays put when it all fits: a drag there never moves the focus. */
      start.settings = live().view === 'appearance';
      start.page = start.settings && !!window.HomeDeckLive && window.HomeDeckLive.scroll(0) !== false;
      /* The open channel list: up and down scroll it with the finger, sideways is the next group. */
      start.list = !start.picture && inChans(start.target) && !!window.HomeDeckLive && window.HomeDeckLive.listScroll(0) === true;
      /* The programme table: up and down scroll it with the finger, sideways moves its hours. */
      start.grid = !start.picture && !start.list && inGrid(start.target) && !!window.HomeDeckLive && !!window.HomeDeckLive.gridScroll && window.HomeDeckLive.gridScroll(0) === true;
      if (start.grid) start.hour = halfHour();
      /* Recordings: up and down with the finger. */
      start.recs = !start.picture && !start.list && !start.grid && inPick(start.target) && !!window.HomeDeckLive && !!window.HomeDeckLive.recsScroll && window.HomeDeckLive.recsScroll(0) === true;
      /* Search's results: up and down with the finger. */
      start.find = !start.picture && !start.list && !start.grid && inFind(start.target) && !!window.HomeDeckLive && !!window.HomeDeckLive.findScroll && window.HomeDeckLive.findScroll(0) === true;
      if (start.list || start.grid || start.find || start.recs) start.side = Math.abs(tp.clientX - start.x) > Math.abs(tp.clientY - start.y);
    }
    moved = true; clearTimeout(longT);
    if (e.cancelable) e.preventDefault();
    s = scale(); onPicture = start.picture; step = start.step;
    start.trail.push([tp.clientY, Date.now()]); if (start.trail.length > 6) start.trail.shift();
    if (start.page) { by(window.HomeDeckLive.scroll, (start.ly - tp.clientY) / s); start.ly = tp.clientY; return; }
    if (start.settings) return;
    if (start.list && !start.side) { by(window.HomeDeckLive.listScroll, (start.ly - tp.clientY) / s); start.ly = tp.clientY; return; }
    if (start.recs) { if (!start.side) by(window.HomeDeckLive.recsScroll, (start.ly - tp.clientY) / s); start.ly = tp.clientY; return; }
    if (start.find) { if (!start.side) by(window.HomeDeckLive.findScroll, (start.ly - tp.clientY) / s); start.ly = tp.clientY; return; }
    if (start.grid && !start.side) { by(window.HomeDeckLive.gridScroll, (start.ly - tp.clientY) / s); start.ly = tp.clientY; return; }
    if (start.grid) {
      while (Math.abs(tp.clientX - start.lx) >= start.hour) { window.HomeDeckLive.gridTime(tp.clientX < start.lx ? 1 : -1); start.lx += tp.clientX < start.lx ? -start.hour : start.hour; }
      return;
    }
    if (start.list) { if (!start.zapped && Math.abs(tp.clientX - start.x) >= COL * s) { window.HomeDeckLive.group(tp.clientX < start.x ? 1 : -1); start.zapped = true; } return; }
    dy = tp.clientY - start.ly; dx = tp.clientX - start.lx;
    while (Math.abs(dy) >= step) {
      /* On the picture one drag changes the channel once; in a list each row's height is a step. */
      if (onPicture) { if (!start.zapped) { send(dy < 0 ? 'chup' : 'chdown'); start.zapped = true; } }
      else send(dy < 0 ? 'down' : 'up');
      start.ly += dy < 0 ? -step : step; dy = tp.clientY - start.ly;
    }
    while (Math.abs(dx) >= COL * s) {
      if (onPicture) { if (dx > 0 && !start.zapped) { send('ok'); start.zapped = true; } }
      else send(dx < 0 ? 'right' : 'left');
      start.lx += dx < 0 ? -COL * s : COL * s; dx = tp.clientX - start.lx;
    }
  }
  function onEnd(e) {
    var tr, v, n;
    clearTimeout(longT); flush();
    if (moved) {
      quietUntil = Date.now() + 400;
      /* A flick runs on: the faster, the more rows, slowing down as it goes. */
      tr = start ? start.trail : null;
      if (tr && tr.length > 1 && (start.page || ((start.list || start.grid || start.find || start.recs) && !start.side))) {
        v = (tr[tr.length - 1][0] - tr[0][0]) / Math.max(1, tr[tr.length - 1][1] - tr[0][1]);
        if (Math.abs(v) > 0.25 && Date.now() - tr[tr.length - 1][1] < 80) glideOn(-v / scale(), start.page ? window.HomeDeckLive.scroll : start.grid ? window.HomeDeckLive.gridScroll : start.find ? window.HomeDeckLive.findScroll : start.recs ? window.HomeDeckLive.recsScroll : window.HomeDeckLive.listScroll);
      } else if (start && (start.grid || start.list || start.find || start.recs || start.settings || start.box)) {
        /* Sideways over the table or the list: done as the finger went. */
      } else if (tr && tr.length > 1 && !start.picture) {
        v = (tr[tr.length - 1][0] - tr[0][0]) / Math.max(1, tr[tr.length - 1][1] - tr[0][1]);
        if (Math.abs(v) > 0.45 && Date.now() - tr[tr.length - 1][1] < 80) { n = Math.min(30, Math.round(Math.abs(v) * 140 / start.step)); if (n > 0) flingOn(v < 0 ? 'down' : 'up', n); }
      }
    }
    start = null;
  }
  /* A list's rows are drawn afresh as it scrolls, and a touch whose row has gone from the page no longer
     reaches the document: its moves and its end are also taken on the row itself, once each. */
  function once(fn) { return function (e) { if (e.__mb) return; e.__mb = true; fn(e); }; }
  var moveOnce = once(onMove), endOnce = once(onEnd), held = null;
  function hold(el) {
    if (held) { held.removeEventListener('touchmove', moveOnce); held.removeEventListener('touchend', endOnce); held.removeEventListener('touchcancel', endOnce); }
    held = el && el.addEventListener && el !== document ? el : null;
    if (held) { held.addEventListener('touchmove', moveOnce, { passive: false }); held.addEventListener('touchend', endOnce); held.addEventListener('touchcancel', endOnce); }
  }
  document.addEventListener('touchmove', moveOnce, { passive: false });
  document.addEventListener('touchend', endOnce, { passive: true });
  document.addEventListener('touchcancel', endOnce, { passive: true });
  /* A tap: the app's own where it points at something; else on the picture it shows or hides the
     controls, and beside the open list it closes it. Before the app's handler, so a drag's or a long
     press's click is dropped. */
  document.addEventListener('click', function (e) {
    var st;
    if (Date.now() < quietUntil) { e.stopPropagation(); e.preventDefault(); return; }
    if (inUi(e.target) || zOf(e.target)) return;
    st = live();
    if (st.view !== 'livetv') return;
    if (bare(st)) { if (shown()) hide(); else show(); }
    else if (st.panel && !st.menu && beside(e.clientX)) send('back');
  }, true);
  /* The controls are for the picture alone: anything else on top hides them. While Live TV plays, Home
     shrinks it to a picture-in-picture window (MainActivity); in there only the picture shows. */
  var pipCan = null, pipNow = '';
  setInterval(function () {
    var st = live(), can = st.view === 'livetv' && !!st.playing && !document.hidden;
    if (shown() && !bare(st)) hide();
    if (can !== pipCan && B && B.pipAllow) { pipCan = can; try { B.pipAllow(can); } catch (e) { /* older app */ } }
    /* What plays, for the window's play / pause and the media controls of sound only. */
    var now = (st.paused ? 'p' : 'r') + '|' + (st.name || '') + '|' + (st.prog || '');
    if (now !== pipNow && B && B.pipState) { pipNow = now; try { B.pipState(!st.paused, st.name || '', st.prog || ''); } catch (e) { /* older app */ } }
  }, 500);
  window.HomeDeckPip = function (on) {
    if (on) hide();
    document.documentElement.classList.toggle('is-pip', !!on);
  };

  if (document.body) makeUi(); else document.addEventListener('DOMContentLoaded', makeUi);
})();
