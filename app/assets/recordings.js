/* Recordings on a USB drive (Samsung): a programme of the guide, or every episode of a series, recorded
   while HomeDeck runs, and played back later from the drive.

   A recording is planned from the programme table (OK on a programme: Record, Record every episode) or
   from a reminder. It starts a minute before the programme and ends three minutes after it (the guide's
   times are not exact), with the same recorder as timeshift (assets/timeshift.js: the parts and lists
   of the best stream, each sound track beside it), into <drive>/HomeDeck-recordings, and nothing of it
   is deleted until it is deleted in Recordings. A series is a channel and a title: every programme of
   that title on that channel the guide lists is planned as it appears in the guide.

   HomeDeck has to run for a recording to be made: a programme while it did not run is listed as missed,
   and one it stopped running during keeps what was recorded until then (its lists are closed when
   HomeDeck runs again). ES5 only. */
(function () {
  'use strict';
  var KEY = 'cleanframe.recordings.v1', DIR = 'HomeDeck-recordings', EARLY = 60000, LATE = 3 * 60000, TICK = 15000;
  var S = window.FrameShift;
  var state = load(), running = {}, listener = null, guide = null, recIo = null, expandedAt = 0;

  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* none */ }
    s = s && typeof s === 'object' ? s : {};
    return { next: +s.next || 1, plans: arr(s.plans), series: arr(s.series), done: arr(s.done) };
  }
  function arr(a) { return Array.isArray(a) ? a.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* this session only */ } }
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

  /* ---------- planning ---------- */
  /* p: { s, e, t } of the guide; ch: { url, name }. */
  function add(p, ch, sid) {
    var x;
    if (!p || !ch || !ch.url || p.e <= Date.now()) return null;
    x = planned(ch.url, p.s);
    if (x) { if (sid && !x.series) { x.series = sid; persist(); } return x; }
    x = { id: state.next++, u: ch.url, c: clip(ch.name, 120), t: clip(p.t, 160), s: p.s, e: p.e, series: sid || 0, st: 'wait', part: 0 };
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
    var now = Date.now();
    if (!supported()) return;
    expand(false);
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
    d = { id: x.id, u: x.u, c: x.c, t: x.t, s: x.s, e: x.e, at: x.at || x.s, dir: x.dir || '', list: sm.list, lists: sm.lists, tracks: sm.tracks, secs: Math.round(sm.secs || 0), bytes: sm.bytes || 0, note: note || '', why: '' };
    if (!d.secs) { d.why = sm.why || 'empty'; d.detail = clip(sm.detail, 120); if (d.dir && recIo) S.remove(recIo, d.dir, sm); d.list = ''; d.tracks = []; d.lists = []; }
    if (x.prev) d.prev = x.prev;
    state.done.unshift(d);
    persist(); tell();
  }
  function missed(x) {
    var at = byId(state.plans, x.id);
    if (at >= 0) state.plans.splice(at, 1);
    state.done.unshift({ id: x.id, u: x.u, c: x.c, t: x.t, s: x.s, e: x.e, at: x.s, secs: 0, bytes: 0, why: 'missed', list: '', tracks: [], lists: [] });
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
          state.done.unshift({ id: state.next++, u: x.u, c: x.c, t: x.t, s: x.s, e: x.e, at: x.at || x.s, dir: dir, list: sm.list, lists: sm.lists, tracks: sm.tracks, secs: Math.round(sm.secs), bytes: 0, note: 'cut', why: '' });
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
      out.push({ id: x.id, kind: r ? 'rec' : 'plan', u: x.u, c: x.c, t: x.t, s: x.s, e: x.e, series: x.series, secs: Math.round(sec), why: r ? r.why : '', starts: x.s - EARLY - now });
    });
    out.sort(function (a, b) { return (a.kind === 'rec' ? 0 : 1) - (b.kind === 'rec' ? 0 : 1) || a.s - b.s; });
    return out.concat(state.done.map(function (d) { return { id: d.id, kind: d.why ? 'failed' : 'done', u: d.u, c: d.c, t: d.t, s: d.s, e: d.e, at: d.at, secs: d.secs, bytes: d.bytes, why: d.why, detail: d.detail || '', note: d.note || '' }; }));
  }
  function remove(id) {
    var at = byId(state.done, id), d = at >= 0 ? state.done[at] : null;
    if (!d) return false;
    state.done.splice(at, 1);
    persist(); tell();
    if (d.dir && d.list) folder(function (why) { if (!why) S.remove(recIo, d.dir, d); });
    return true;
  }
  function play(host, id, at, on) {
    var d = state.done[byId(state.done, id)];
    if (!d || !d.list) { on('error', 'nothing recorded'); return; }
    folder(function (why) {
      if (why) { on('error', why); return; }
      S.playFrom(host, { dir: d.dir, list: d.list, origin: 0, live: false }, at || 0, on);
    });
  }

  if (S) setInterval(tick, TICK);
  setTimeout(tick, 3000);

  window.FrameRecord = {
    supported: supported,
    add: add, addSeries: addSeries, cancel: cancel, cancelSeries: cancelSeries,
    /* The plan for this programme (u: channel address, s: its start), the series of a title. */
    planned: planned, seriesOf: seriesOf, isRecording: function (id) { return !!running[id]; },
    list: list, remove: remove, play: play,
    /* fn(url, from, to) -> the guide's programmes [{ s, e, t }] of that channel, for series. */
    setGuide: function (fn) { guide = fn; expand(true); },
    onChange: function (fn) { listener = fn; },
    tick: tick,
    /* For the browser checks: how early a recording starts and how late it ends (ms). */
    setTiming: function (early, late) { EARLY = early; LATE = late; },
    count: function () { return state.plans.length + state.done.length; }
  };
}());
