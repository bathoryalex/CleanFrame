/* Recordings on a USB drive (Samsung): a programme of the guide, or every episode of a series, recorded
   while HomeDeck runs, and played back later from the drive.

   A recording is planned from the programme table (OK on a programme: Record, Record every episode) or
   from a reminder. It starts a minute before the programme and ends three minutes after it (the guide's
   times are not exact), with the same recorder as timeshift (assets/timeshift.js: the parts and lists
   of the best stream, each sound track beside it), into <drive>/HomeDeck-recordings, and nothing of it
   is deleted until it is deleted in Recordings. A series is a channel and a title: every programme of
   that title on that channel the guide lists is planned as it appears in the guide.

   HomeDeck has to run for a recording to be made. It keeps running in the background while another app
   is open (background-support in config.xml), and asks the TV (Tizen's alarms) to start it 90 seconds
   before each planned recording, in case it is not running then. Whether a TV switched off with the
   remote wakes for that alarm is up to the TV; a programme while HomeDeck did not run is listed as
   missed, and one it stopped running during keeps what was recorded until then (its lists are closed
   when HomeDeck runs again). ES5 only. */
(function () {
  'use strict';
  var KEY = 'cleanframe.recordings.v1', DIR = 'HomeDeck-recordings', EARLY = 60000, LATE = 3 * 60000, TICK = 15000, WAKE = 30000, MARK = 'homedeck.record', RESUME = 15, TAIL = 30;
  var S = window.FrameShift;
  /* Minutes recorded after the guide's end: programmes on commercial channels often run late. */
  var LATES = [3, 15, 30, 60];
  var state = load(), running = {}, listener = null, guide = null, recIo = null, expandedAt = 0, wakeTimer = 0, wakeAt = 0;

  LATE = state.late * 60000;
  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* none */ }
    s = s && typeof s === 'object' ? s : {};
    return { next: +s.next || 1, plans: arr(s.plans), series: arr(s.series), done: arr(s.done), late: LATES.indexOf(s.late) >= 0 ? s.late : 15 };
  }
  function arr(a) { return Array.isArray(a) ? a.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* this session only */ } clearTimeout(wakeTimer); wakeTimer = setTimeout(wakeUps, 500); }
  function tell() { if (listener) try { listener(); } catch (e) { /* the screen redraws later */ } }
  function supported() { return !!(S && S.supported && S.supported() && S.begin); }
  function clip(x, n) { return String(x || '').slice(0, n); }
  /* A series' title without what changes from episode to episode ("12. rész", "(3/12)", "S2E5"). */
  function norm(t) {
    return String(t || '').toLowerCase().replace(/\s+/g, ' ')
      .replace(/[\s,.:–-]*(\(\s*\d+(\s*\/\s*\d+)?\.?\s*\)|\d+(\s*\/\s*\d+)?\.?\s*(rész|resz|epizód|epizod|évad|evad|part|episode)\.?|s\d+\s*e\d+|\d+\s*\/\s*\d+\.?)+\s*$/i, '').trim();
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
  function planned(u, s) { for (var i = 0; i < state.plans.length; i++) if (state.plans[i].u === u && state.plans[i].s === s) return state.plans[i]; return null; }
  function seriesOf(u, t) { var k = norm(t), i; for (i = 0; i < state.series.length; i++) if (state.series[i].u === u && norm(state.series[i].t) === k) return state.series[i]; return null; }
  function wasDone(u, s) { for (var i = 0; i < state.done.length; i++) if (state.done[i].u === u && state.done[i].s === s) return true; return false; }

  /* ---------- starting HomeDeck for a recording (Tizen alarms) ----------
     One alarm per planned recording, WAKE before the recorder starts, each carrying MARK so that HomeDeck
     knows why it was started. The alarms are set again from the plans after every change and every
     minute; one due within two minutes is left out while HomeDeck runs (it records without it), so an
     alarm only goes off when HomeDeck has not run for a while: the TV was off, or HomeDeck was closed. */
  /* On Android the box keeps one alarm (the soonest) and starts HomeDeck, or wakes it in the background,
     for it (android/web/android.js); it also keeps HomeDeck running while a recording is near or under way. */
  function box() { return window.HomeDeckWake || null; }
  function alarms() { try { return window.tizen && tizen.alarm && tizen.AlarmAbsolute && tizen.application ? tizen.alarm : null; } catch (e) { return null; } }
  function wakeUps() {
    var a = alarms(), id, now = Date.now(), set = 0, W = box(), times = [];
    wakeAt = now;
    if (W) {
      /* Every plan to come, also one due soon: in the background the box may not run HomeDeck's timers. */
      state.plans.forEach(function (x) { var at = x.s - EARLY - WAKE; if (x.st === 'wait' && at > now + 5000 && times.length < 30) times.push(at); });
      try { W.set(times); } catch (e) { /* no alarms on this box */ }
      return;
    }
    if (!a) return;
    try {
      id = tizen.application.getCurrentApplication().appInfo.id;
      a.removeAll();
      state.plans.forEach(function (x) {
        var at = x.s - EARLY - WAKE;
        if (x.st !== 'wait' || at < now + 2 * 60000 || set >= 30) return;
        a.add(new tizen.AlarmAbsolute(new Date(at)), id, new tizen.ApplicationControl('http://tizen.org/appcontrol/operation/default', null, null, null, [new tizen.ApplicationControlData(MARK, ['1'])]));
        set++;
      });
    } catch (e) { /* no alarms on this TV: recordings need HomeDeck running */ }
  }
  /* Whether this start (or return) of HomeDeck came from such an alarm: it asks so, and a recording is
     due about now (the TV keeps the last request, so an older one does not count). */
  var wokeFor = {};
  function woke() {
    var now = Date.now(), due = 0, i, rc, d;
    for (i = 0; i < state.plans.length; i++) if (Math.abs(state.plans[i].s - EARLY - WAKE - now) < 3 * 60000) due = state.plans[i].id;
    /* One alarm is one start: its events within a few seconds count, a later return to HomeDeck does not. */
    if (!due || (wokeFor[due] && now - wokeFor[due] > 8000)) return false;
    if (box()) { try { if (box().woke()) { wokeFor[due] = wokeFor[due] || now; return true; } } catch (e) { /* no */ } return false; }
    try {
      rc = tizen.application.getCurrentApplication().getRequestedAppControl(); d = rc && rc.appControl && rc.appControl.data || [];
      for (i = 0; i < d.length; i++) if (d[i].key === MARK) { wokeFor[due] = wokeFor[due] || now; return true; }
    } catch (e) { /* not started by an alarm */ }
    return false;
  }
  /* Every series with what it has planned and recorded, and its next programme. */
  function seriesList() {
    return state.series.map(function (r) {
      var k = norm(r.t), next = null, plans = 0, made = 0;
      state.plans.forEach(function (x) { if (x.series === r.id || (x.u === r.u && norm(x.t) === k)) { plans++; if (!next || x.s < next.s) next = x; } });
      state.done.forEach(function (d) { if (!d.why && d.u === r.u && norm(d.t) === k) made++; });
      return { id: r.id, kind: 'series', u: r.u, c: r.c, t: r.t, plans: plans, made: made, s: next ? next.s : 0, e: next ? next.e : 0, rec: !!(next && running[next.id]) };
    });
  }

  /* ---------- planning ---------- */
  /* p: { s, e, t } of the guide; ch: { url, name }. */
  function add(p, ch, sid) {
    var x;
    if (!p || !ch || !ch.url || p.e <= Date.now()) return null;
    x = planned(ch.url, p.s);
    if (x) { if (sid && !x.series) { x.series = sid; persist(); } return x; }
    x = { id: state.next++, u: ch.url, c: clip(ch.name, 120), t: clip(p.t, 160), d: clip(p.d, 600), s: p.s, e: p.e, series: sid || 0, st: 'wait', part: 0 };
    state.plans.push(x);
    state.plans.sort(function (a, b) { return a.s - b.s; });
    persist(); tell();
    setTimeout(tick, 0);
    return x;
  }
  function addSeries(p, ch) {
    var r = ch && seriesOf(ch.url, p.t);
    if (!p || !ch || !ch.url) return null;
    if (!r) { r = { id: state.next++, u: ch.url, c: clip(ch.name, 120), t: clip(p.t, 160) }; state.series.push(r); }
    add(p, ch, r.id);
    expand(true);
    persist(); tell();
    return r;
  }
  /* The guide's coming programmes of each series, planned (none twice, none already recorded). */
  function expand(force) {
    var now = Date.now();
    if (!guide || (!force && now - expandedAt < 10 * 60000)) return;
    expandedAt = now;
    state.series.forEach(function (r) {
      var k = norm(r.t);
      (guide(r.u, now, now + 8 * 86400000) || []).forEach(function (p) {
        if (p.e > now && norm(p.t) === k && !planned(r.u, p.s) && !wasDone(r.u, p.s)) add(p, { url: r.u, name: r.c }, r.id);
      });
    });
  }
  /* Not to record: a plan to come goes; a recording under way stops and keeps what it has. */
  function cancel(id) {
    var at = byId(state.plans, id), x = at >= 0 ? state.plans[at] : null;
    if (!x) return;
    if (running[id]) { stopRec(x, ''); return; }
    state.plans.splice(at, 1);
    persist(); tell();
  }
  function cancelSeries(sid) {
    var at = byId(state.series, sid);
    if (at >= 0) state.series.splice(at, 1);
    state.plans = state.plans.filter(function (x) { return x.series !== sid || running[x.id]; });
    state.plans.forEach(function (x) { if (x.series === sid) x.series = 0; });
    persist(); tell();
  }

  /* ---------- recording ---------- */
  function tick() {
    var now = Date.now(), W = box();
    if (!supported()) return;
    if (now - wakeAt >= 60000) wakeUps();
    expand(false);
    /* The box keeps HomeDeck running (a foreground service) while a recording is under way or near. */
    if (W) try { W.busy(Object.keys(running).length > 0 || state.plans.some(function (x) { return x.st !== 'done' && x.s - EARLY - now < 10 * 60000; })); } catch (e) { /* not on this box */ }
    state.plans.slice().forEach(function (x) {
      if (x.st === 'fixing') return;
      if (x.st === 'rec' && !running[x.id]) { recover(x); return; }
      if (running[x.id]) { if (now >= x.e + LATE) stopRec(x, ''); return; }
      if (now >= x.e + LATE) { missed(x); return; }
      if (x.st === 'wait' && now >= x.s - EARLY) startRec(x);
    });
  }
  function names(x) { var l = 'r' + x.id + (x.part ? '_' + x.part : ''); return { lname: l, sname: l + '-' }; }
  function folder(done) {
    S.drive(function (why, label) {
      if (why) { done(why); return; }
      recIo = recIo || S.io(DIR);
      recIo.mkdir(label, function (e, path) { done(e ? 'write' : null, path, recIo); });
    });
  }
  function startRec(x) {
    var n = names(x), r;
    x.st = 'rec'; x.at = x.at || Date.now(); persist();
    if (box()) try { box().busy(true); } catch (e) { /* not on this box */ }
    r = S.begin(x.u, { io: null, lname: n.lname, sname: n.sname, keep: function () { return 0; }, tell: tell,
      prepare: function (done) { folder(function (why, path, rio) { x.dir = path || ''; persist(); done(why, path, rio); }); } });
    running[x.id] = r;
    tell();
  }
  function stopRec(x, note) {
    var r = running[x.id];
    if (!r) return;
    S.finish(r, function (sm) {
      delete running[x.id];
      keepDone(x, sm, note);
    });
  }
  /* A finished (or stopped) recording joins Recordings; one with nothing in it says why. */
  function keepDone(x, sm, note) {
    var at = byId(state.plans, x.id), d;
    if (at >= 0) state.plans.splice(at, 1);
    d = { id: x.id, u: x.u, c: x.c, t: x.t, d: x.d || '', s: x.s, e: x.e, at: x.at || x.s, dir: x.dir || '', list: sm.list, lists: sm.lists, tracks: sm.tracks, secs: Math.round(sm.secs || 0), bytes: sm.bytes || 0, gaps: sm.gaps || 0, note: note || '', why: '' };
    if (!d.secs) { d.why = sm.why || 'empty'; d.detail = clip(sm.detail, 120); if (d.dir && recIo) S.remove(recIo, d.dir, sm); d.list = ''; d.tracks = []; d.lists = []; }
    if (x.prev) d.prev = x.prev;
    state.done.unshift(d);
    persist(); tell();
  }
  function missed(x) {
    var at = byId(state.plans, x.id);
    if (at >= 0) state.plans.splice(at, 1);
    state.done.unshift({ id: x.id, u: x.u, c: x.c, t: x.t, d: x.d || '', s: x.s, e: x.e, at: x.s, secs: 0, bytes: 0, why: 'missed', list: '', tracks: [], lists: [] });
    persist(); tell();
  }
  /* HomeDeck stopped during a recording: its lists on the drive get their end mark and it joins
     Recordings as it is; while the programme still runs, a new part starts. */
  function recover(x) {
    var n = names(x), dir = x.dir;
    x.st = 'fixing';
    if (!dir) { x.st = 'wait'; x.part++; persist(); return; }
    folder(function (why) {
      if (why) { x.st = 'rec'; return; }
      closeOld(dir, n.lname, function (sm) {
        if (sm.secs > 0) {
          state.done.unshift({ id: state.next++, u: x.u, c: x.c, t: x.t, d: x.d || '', s: x.s, e: x.e, at: x.at || x.s, dir: dir, list: sm.list, lists: sm.lists, tracks: sm.tracks, secs: Math.round(sm.secs), bytes: 0, note: 'cut', why: '' });
        }
        x.st = 'wait'; x.part++; x.at = 0;
        persist(); tell();
        tick();
      });
    });
  }
  /* Reads a list left without its end, adds the end, and says what it holds. */
  function closeOld(dir, lname, done) {
    var sm = { list: lname + '.m3u8', lists: [], tracks: [], secs: 0 }, todo = [], firstLen = -1;
    readText(dir + '/' + sm.list, function (text) {
      if (!text) { done(sm); return; }
      if (/#EXT-X-STREAM-INF/.test(text)) {
        text.split(/\r?\n/).forEach(function (l) {
          var m = /URI="([^"]+)"/.exec(l);
          if (m) todo.push(m[1]);
          else if (l && l.charAt(0) !== '#') todo.push(l.trim());
        });
      } else todo.push(sm.list);
      (function next() {
        var name = todo.shift();
        if (!name) { done(sm); return; }
        if (name !== sm.list) sm.lists.push(name);
        readText(dir + '/' + name, function (t) {
          var segs = [], secs = 0, by = {};
          if (!t) { next(); return; }
          t.split(/\r?\n/).forEach(function (l) {
            var m = /^#EXTINF:([\d.]+)/.exec(l), f;
            if (m) secs += +m[1];
            else if (l && l.charAt(0) !== '#') { f = /^(.*p)(\d+)\.(\w+)$/.exec(l.trim()); if (f) { segs.push(l); by[f[1]] = by[f[1]] || { p: f[1], ext: f[3], first: +f[2], last: +f[2] }; by[f[1]].first = Math.min(by[f[1]].first, +f[2]); by[f[1]].last = Math.max(by[f[1]].last, +f[2]); } }
          });
          Object.keys(by).forEach(function (k) { sm.tracks.push(by[k]); });
          if (firstLen < 0) { firstLen = secs; sm.secs = secs; }
          if (/#EXT-X-ENDLIST/.test(t) || !segs.length) { next(); return; }
          recIo.text(dir, name, t.replace(/\s*$/, '\n') + '#EXT-X-ENDLIST\n', function () { next(); });
        });
      }());
    });
  }
  function readText(path, done) {
    recIo.read(path, function (e, bytes) {
      var s = '', i;
      if (e || !bytes) { done(''); return; }
      for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      try { s = decodeURIComponent(escape(s)); } catch (e2) { /* plain */ }
      done(s);
    });
  }

  /* ---------- Recordings ---------- */
  /* Under way first, then to come (soonest first), then made (newest first). */
  function list() {
    var now = Date.now(), out = [];
    state.plans.forEach(function (x) {
      var r = running[x.id], sec = 0;
      if (r) { sec = S.summary(r).secs; }
      out.push({ id: x.id, kind: r ? 'rec' : 'plan', u: x.u, c: x.c, t: x.t, d: x.d || '', s: x.s, e: x.e, series: x.series, secs: Math.round(sec), why: r ? r.why : '', starts: x.s - EARLY - now });
    });
    out.sort(function (a, b) { return (a.kind === 'rec' ? 0 : 1) - (b.kind === 'rec' ? 0 : 1) || a.s - b.s; });
    return out.concat(state.done.map(function (d) { return { id: d.id, kind: d.why ? 'failed' : 'done', pos: d.pos || 0, u: d.u, c: d.c, t: d.t, d: d.d || '', s: d.s, e: d.e, at: d.at, secs: d.secs, bytes: d.bytes, gaps: d.gaps || 0, why: d.why, detail: d.detail || '', note: d.note || '' }; }));
  }
  function remove(id) {
    var at = byId(state.done, id), d = at >= 0 ? state.done[at] : null;
    if (!d) return false;
    state.done.splice(at, 1);
    persist(); tell();
    if (d.dir && d.list) folder(function (why) { if (!why) S.remove(recIo, d.dir, d); });
    return true;
  }
  /* Where playing stopped, to go on from there next time (0: from the start). Near either end it is
     forgotten: a recording watched to its end starts again from the start. */
  function setPos(id, secs) {
    var d = state.done[byId(state.done, id)], keep;
    if (!d) return;
    keep = secs > RESUME && (!d.secs || secs < d.secs - TAIL) ? Math.round(secs) : 0;
    if ((d.pos || 0) === keep) return;
    if (keep) d.pos = keep; else delete d.pos;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* this session only */ }
  }
  /* sound: the track kept for the channel ({ lang, at }), so a recording sounds as the channel does live. */
  function play(host, id, at, on, sound) {
    var d = state.done[byId(state.done, id)];
    if (!d || !d.list) { on('error', 'nothing recorded'); return; }
    folder(function (why) {
      if (why) { on('error', why); return; }
      S.playFrom(host, { dir: d.dir, list: d.list, origin: 0, live: false }, at || 0, on, sound);
    });
  }

  if (S) setInterval(tick, TICK);
  setTimeout(tick, 3000);
  setTimeout(wakeUps, 4000);

  window.FrameRecord = {
    supported: supported,
    add: add, addSeries: addSeries, cancel: cancel, cancelSeries: cancelSeries,
    /* The plan for this programme (u: channel address, s: its start), the series of a title. */
    planned: planned, seriesOf: seriesOf, isRecording: function (id) { return !!running[id]; },
    list: list, seriesList: seriesList, remove: remove, play: play, setPos: setPos, woke: woke,
    /* fn(url, from, to) -> the guide's programmes [{ s, e, t }] of that channel, for series. */
    setGuide: function (fn) { guide = fn; expand(true); },
    onChange: function (fn) { listener = fn; },
    tick: tick,
    /* For the browser checks: how early a recording starts and how late it ends (ms). */
    setTiming: function (early, late) { EARLY = early; LATE = late; },
    /* Settings: minutes recorded after the guide's end (3, 15, 30, 60); it applies to what records now too. */
    late: function () { return state.late; },
    nextLate: function () { state.late = LATES[(LATES.indexOf(state.late) + 1) % LATES.length]; LATE = state.late * 60000; persist(); tell(); return state.late; },
    /* For the browser checks: from how far in, and until how near the end, a place is kept (s). */
    setResume: function (from, tail) { RESUME = from; TAIL = tail; },
    count: function () { return state.plans.length + state.done.length; }
  };
}());
