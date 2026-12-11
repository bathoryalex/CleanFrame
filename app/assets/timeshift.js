/* Timeshift on a USB drive (Samsung, Settings → Live TV → Timeshift).

   While a channel plays live on the TV's own player, its parts are saved to <drive>/HomeDeck-timeshift
   with a list that grows (rec.m3u8), keeping the last 30, 60 or 120 minutes. Pause, ◀ and ▶ then play
   the recording with hls.js in a video element, reading the parts from the drive; ▲ (or ▶ at the end)
   goes back to the TV's player, live. Leaving the channel or Live TV deletes the recording.

   The USB timeshift test (assets/usb-probe.js) found why it is built this way on the owner's TV: the
   TV's own player plays a single recorded file but no recorded list and stops at the end of a file that
   grows; hls.js plays the recorded list from the drive and jumps in it; one of the drive's two
   partitions refuses every write. Writing uses non-blocking writes where the TV has them, so the
   screen does not stall while a part is saved. Only plain HLS (MPEG-TS parts, no encryption, no
   separate sound lists) is recorded; other channels pause as before. ES5 only. */
(function () {
  'use strict';
  var DIR = 'HomeDeck-timeshift', KEY = 'cleanframe.shift.v1', MINUTES = [0, 30, 60, 120];
  var io = window.FrameUsbIo ? window.FrameUsbIo(DIR) : null;
  var pref = { minutes: 0 };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || '{}'); if (MINUTES.indexOf(saved.minutes) >= 0) pref.minutes = saved.minutes; } catch (e) { /* off */ }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* this session only */ } }

  function fsys() { return window.tizen && window.tizen.filesystem; }
  function now() { return Date.now(); }
  function errText(e) { return e ? (typeof e === 'string' ? e : String(e.name || '') + (e.message ? ': ' + e.message : '')) || String(e) : '?'; }
  function absolute(rel, base) {
    var a = document.createElement('a'); a.href = base; var b = a.href.replace(/[?#].*$/, '');
    a.href = /^[a-z]+:/i.test(rel) ? rel : rel.charAt(0) === '/' ? b.replace(/^([a-z]+:\/\/[^\/]+).*$/i, '$1') + rel : b.replace(/[^\/]*$/, '') + rel;
    return a.href;
  }
  function get(url, type, ms, done) {
    var x = new XMLHttpRequest(), over = false, t = setTimeout(function () { over = true; try { x.abort(); } catch (e) { /* gone */ } done('timeout'); }, ms);
    x.open('GET', url, true);
    if (type) x.responseType = type;
    x.onload = function () { if (over) return; clearTimeout(t); if (x.status >= 200 && x.status < 300) done(null, x.response, x.responseURL || url); else done('HTTP ' + x.status); };
    x.onerror = function () { if (over) return; clearTimeout(t); done('network'); };
    x.send();
  }
  function attr(line, name) { var m = new RegExp('[:,]' + name + '=("([^"]*)"|[^,]*)').exec(line); return m ? (m[2] !== undefined ? m[2] : m[1]) : ''; }
  /* An HLS list: the streams of a master list, or the parts of a media list with their numbers. */
  function parse(text, base) {
    var lines = String(text).split(/\r?\n/), out = { master: false, variants: [], audio: 0, segs: [], target: 0, seq: 0, key: false, map: false, byterange: false, ended: false }, i, l, dur = 0, inf = null, disc = false;
    for (i = 0; i < lines.length; i++) {
      l = lines[i].trim();
      if (!l) continue;
      if (l.indexOf('#EXT-X-STREAM-INF') === 0) { out.master = true; inf = l; continue; }
      if (l.indexOf('#EXT-X-MEDIA:') === 0 && /TYPE=AUDIO/.test(l) && attr(l, 'URI')) out.audio++;
      else if (l.indexOf('#EXT-X-TARGETDURATION:') === 0) out.target = +l.split(':')[1] || 0;
      else if (l.indexOf('#EXT-X-MEDIA-SEQUENCE:') === 0) out.seq = +l.split(':')[1] || 0;
      else if (l.indexOf('#EXT-X-ENDLIST') === 0) out.ended = true;
      else if (l.indexOf('#EXT-X-BYTERANGE') === 0) out.byterange = true;
      else if (l.indexOf('#EXT-X-KEY:') === 0) out.key = attr(l, 'METHOD') !== 'NONE';
      else if (l.indexOf('#EXT-X-MAP:') === 0) out.map = true;
      else if (l.indexOf('#EXT-X-DISCONTINUITY') === 0 && l.indexOf('SEQUENCE') < 0) disc = true;
      else if (l.indexOf('#EXTINF:') === 0) dur = parseFloat(l.slice(8)) || 0;
      if (l.charAt(0) === '#') continue;
      if (inf) { out.variants.push({ url: absolute(l, base), bw: +attr(inf, 'BANDWIDTH') || 0 }); inf = null; }
      else { out.segs.push({ url: absolute(l, base), dur: dur, seq: out.seq + out.segs.length, disc: disc }); disc = false; }
    }
    return out;
  }

  /* ---------- the drive ----------
     The first mounted USB partition that takes a folder and a file. What an earlier run left is
     deleted first. */
  var drive = { root: '', dir: '', state: '', why: '', wait: [] };
  function findDrive(done) {
    if (drive.state === 'ok') { done(null); return; }
    drive.wait.push(done);
    if (drive.state === 'finding') return;
    drive.state = 'finding'; drive.why = '';
    function finish(why, detail) {
      drive.state = why ? 'none' : 'ok'; drive.why = why || ''; drive.detail = detail || '';
      var w = drive.wait; drive.wait = [];
      w.forEach(function (fn) { fn(why || null); });
    }
    if (!io || !fsys()) { finish('noapi'); return; }
    io.how = io.modern() ? 'async' : 'old';
    io.chunk = 65536;
    try {
      fsys().listStorages(function (list) {
        var labels = (list || []).filter(function (s) { return s.type === 'EXTERNAL' && s.state === 'MOUNTED'; }).map(function (s) { return s.label; }), k = 0, tried = [];
        function next() {
          if (k >= labels.length) { finish(labels.length ? 'nopart' : 'nodrive', tried.join(', ')); return; }
          var label = labels[k++];
          io.remove(label, function () {
            io.mkdir(label, function (e, path) {
              if (e) { tried.push(label + ': ' + errText(e)); next(); return; }
              /* Non-blocking writes first; where the TV lacks them, plain ones. */
              io.write(path, 'w.bin', [new Uint8Array(16384)], function (e2) {
                if (e2 && io.how === 'async' && /TypeError|not a function/i.test(errText(e2))) { io.how = 'data'; k--; io.remove(label, next); return; }
                if (e2) { tried.push(label + ': ' + errText(e2)); io.remove(label, next); return; }
                io.drop(path + '/w.bin');
                drive.root = label; drive.dir = path;
                finish('');
              });
            });
          });
        }
        next();
      }, function (e) { finish('nodrive', errText(e)); });
    } catch (e) { finish('nodrive', errText(e)); }
  }

  /* ---------- the recorder ---------- */
  var rec = null, gen = 0, listener = null;
  function tell() { if (listener) try { listener(); } catch (e) { /* the screen redraws later */ } }
  function on() { return pref.minutes > 0 && !!io && !!fsys(); }
  function record(url) {
    if (!on() || !url) { stopRecording(); return; }
    if (rec && rec.url === url && !rec.gone) return;
    stopRecording();
    var r = rec = { url: url, gen: ++gen, media: '', segs: [], last: -1, n: 0, from: 0, discSeq: 0, target: 6, why: '', fails: 0, busy: false, gone: false, timer: null, queue: [], wrote: 0, wroteMs: 0, moveOk: true, behind: 0 };
    findDrive(function (why) {
      if (r.gone) return;
      if (why) { r.why = why; tell(); return; }
      get(url, '', 15000, function (e, text, at) {
        if (r.gone) return;
        if (e) { r.why = 'server'; r.detail = e; tell(); retry(r, 5000, function () { r.why = ''; record2(r); }); return; }
        start(r, text, at);
      });
    });
  }
  function record2(r) { get(r.url, '', 15000, function (e, text, at) { if (r.gone) return; if (e) { retry(r, 10000, function () { record2(r); }); return; } start(r, text, at); }); }
  function retry(r, ms, fn) { clearTimeout(r.timer); r.timer = setTimeout(function () { if (!r.gone) fn(); }, ms); }
  function start(r, text, at) {
    if (!/^\s*#EXTM3U/.test(text || '')) { r.why = 'nothls'; tell(); return; }
    var p = parse(text, at), v;
    if (p.master) {
      if (p.audio) { r.why = 'audio'; tell(); return; }
      v = p.variants.sort(function (a, b) { return b.bw - a.bw; })[0];
      if (!v) { r.why = 'nothls'; tell(); return; }
      r.media = v.url;
      poll(r);
    } else { r.media = at; take(r, p); }
  }
  function poll(r) {
    if (r.gone) return;
    get(r.media, '', 15000, function (e, text, at) {
      if (r.gone) return;
      if (e || !/^\s*#EXTM3U/.test(text || '')) { r.fails++; if (r.fails > 3) { r.why = 'server'; r.detail = e || 'not HLS'; tell(); } retry(r, 3000, function () { poll(r); }); return; }
      r.media = at;
      take(r, parse(text, at));
    });
  }
  /* New parts of the list, oldest first; on the first reading only the last two (so the recording
     starts about now). A gap in the numbers is marked, so the player does not mix the timelines. */
  function take(r, p) {
    if (p.key || p.map || p.byterange) { r.why = p.key ? 'key' : 'format'; tell(); return; }
    r.fails = 0; if (r.why === 'server') r.why = '';
    r.target = p.target || r.target;
    var fresh = r.last < 0 ? p.segs.slice(-2) : p.segs.filter(function (s) { return s.seq > r.last; });
    fresh.forEach(function (s, i) {
      if (r.last >= 0 && i === 0 && s.seq !== r.last + 1) s.disc = true;
      r.queue.push(s);
    });
    if (fresh.length) r.last = fresh[fresh.length - 1].seq;
    if (p.seq > r.last + 1 && r.last >= 0) r.last = p.seq - 1;
    pump(r);
    if (p.ended) return;
    retry(r, Math.max(1000, r.target * 500), function () { poll(r); });
  }
  /* One part at a time: fetch it, save it, list it. When the drive falls behind, parts are skipped
     (and the gap marked) instead of piling up. */
  function pump(r) {
    if (r.busy || r.gone || !r.queue.length) return;
    if (r.queue.length > 4) { r.queue = r.queue.slice(-2); r.queue[0].disc = true; r.behind++; }
    var s = r.queue.shift(), t;
    r.busy = true;
    get(s.url, 'arraybuffer', 30000, function (e, buf) {
      if (r.gone) return;
      if (e) { r.busy = false; if (r.queue.length) r.queue[0].disc = true; pump(r); return; }
      var name = 'g' + r.gen + 'p' + r.n + '.ts';
      t = now();
      io.write(drive.dir, name, [new Uint8Array(buf)], function (e2) {
        if (r.gone) { io.drop(drive.dir + '/' + name); return; }
        r.busy = false;
        if (e2) { r.why = 'write'; r.detail = errText(e2); tell(); if (r.queue.length) r.queue[0].disc = true; pump(r); return; }
        r.wrote += buf.byteLength; r.wroteMs += now() - t;
        r.segs.push({ n: r.n++, dur: s.dur, disc: s.disc && r.segs.length > 0, name: name, from: r.from });
        r.from += s.dur;
        r.why = '';
        trim(r);
        list(r, function () { tell(); pump(r); });
      });
    });
  }
  function keep() { return pref.minutes * 60; }
  function trim(r) {
    while (r.segs.length > 2 && r.from - r.segs[0].from > keep()) {
      var old = r.segs.shift();
      io.drop(drive.dir + '/' + old.name);
      if (old.disc) r.discSeq++;
    }
  }
  function playlist(r) {
    var out = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:' + Math.ceil(Math.max.apply(null, r.segs.map(function (s) { return s.dur; }).concat([r.target]))), '#EXT-X-MEDIA-SEQUENCE:' + r.segs[0].n, '#EXT-X-DISCONTINUITY-SEQUENCE:' + r.discSeq];
    r.segs.forEach(function (s) { if (s.disc) out.push('#EXT-X-DISCONTINUITY'); out.push('#EXTINF:' + s.dur.toFixed(3) + ',', s.name); });
    return out.join('\n') + '\n';
  }
  /* The list is written beside and moved over the old one, so the player never reads half of it. */
  function listName(r) { return 'rec' + r.gen + '.m3u8'; }
  function list(r, done) {
    var text = playlist(r), name = listName(r);
    if (!r.moveOk) { io.text(drive.dir, name, text, function () { done(); }); return; }
    io.text(drive.dir, name + '.tmp', text, function (e) {
      if (e) { done(); return; }
      io.move(drive.dir + '/' + name + '.tmp', drive.dir + '/' + name, function (e2) {
        if (e2) { r.moveOk = false; io.text(drive.dir, name, text, function () { done(); }); return; }
        done();
      });
    });
  }
  function stopRecording() {
    var r = rec;
    rec = null;
    if (!r) return;
    r.gone = true; clearTimeout(r.timer);
    /* Only this recording's files: the next one may already be writing beside them. */
    if (drive.state === 'ok') {
      r.segs.forEach(function (x) { io.drop(drive.dir + '/' + x.name); });
      io.drop(drive.dir + '/' + listName(r)); io.drop(drive.dir + '/' + listName(r) + '.tmp');
    }
  }

  /* ---------- playing the recording ----------
     hls.js (assets/lib, loaded on first use) in a video element over the TV's player; the list and the
     parts are read with the file API (the test showed it works with jumps on the owner's TV). */
  var pl = null;
  function loadHls(done) {
    if (window.Hls) { done(window.Hls); return; }
    var s = document.createElement('script'), fin = false;
    function finish() { if (!fin) { fin = true; done(window.Hls || null); } }
    s.onload = finish; s.onerror = finish; setTimeout(finish, 10000);
    s.src = 'assets/lib/hls.light.min.js';
    document.head.appendChild(s);
  }
  function emit(st, detail) { if (pl && pl.on) pl.on(st, detail || ''); }
  /* at: seconds since the recording started (as position() and live() give them). */
  function play(host, at, on) {
    stopPlaying();
    var r = rec, p = pl = { on: on, video: null, hls: null, gen: r ? r.gen : 0, base: '', origin: r && r.segs.length ? r.segs[0].from : 0, gone: false };
    if (!r || !r.segs.length) { emit('error', 'nothing recorded'); return; }
    emit('loading');
    loadHls(function (Hls) {
      if (p.gone) return;
      if (!Hls || !Hls.isSupported()) { emit('error', 'hls.js'); return; }
      io.uri(drive.dir, listName(r), function (e, uri) {
        if (p.gone) return;
        if (e) { emit('error', errText(e)); return; }
        p.base = uri.slice(0, uri.lastIndexOf('/') + 1);
        var Base = Hls.DefaultConfig.loader;
        function Drive(config) { this.inner = new Base(config); this.stats = this.inner.stats; this.done = false; }
        Drive.prototype.load = function (context, config, callbacks) {
          var me = this, url = context.url, st = this.stats;
          if (url.indexOf(p.base) !== 0) { this.inner.load(context, config, callbacks); return; }
          st.loading.start = performance.now();
          io.read(drive.dir + '/' + url.slice(p.base.length).replace(/[?#].*$/, ''), function (e2, bytes) {
            if (me.done || p.gone) return;
            if (e2) { callbacks.onError({ code: 404, text: errText(e2) }, context, null, st); return; }
            var data, i;
            if (context.responseType === 'arraybuffer') data = bytes.buffer.byteLength === bytes.length ? bytes.buffer : bytes.slice(0).buffer;
            else { data = ''; for (i = 0; i < bytes.length; i++) data += String.fromCharCode(bytes[i]); }
            st.loading.first = st.loading.end = performance.now();
            st.loaded = st.total = bytes.length;
            st.bwEstimate = st.total * 8000 / Math.max(1, st.loading.end - st.loading.start);
            callbacks.onSuccess({ url: url, data: data, code: 200 }, st, context, null);
          });
        };
        Drive.prototype.abort = function () { this.done = true; this.stats.aborted = true; this.inner.abort(); };
        Drive.prototype.destroy = function () { this.done = true; this.inner.destroy(); };
        var v = p.video = document.createElement('video');
        v.className = 'ltv-video ltv-shift-video'; v.setAttribute('playsinline', '');
        v.addEventListener('playing', function () { if (!p.gone) emit('playing'); });
        v.addEventListener('waiting', function () { if (!p.gone) emit('buffering'); });
        v.addEventListener('error', function () { if (!p.gone) emit('error', v.error ? 'MEDIA_ERR_' + v.error.code : 'video'); });
        host.appendChild(v);
        /* The list keeps growing: hls.js treats it as live, but must not jump to its end by itself. */
        p.hls = new Hls({ loader: Drive, startPosition: Math.max(0, at - p.origin), liveSyncDurationCount: 1, liveMaxLatencyDurationCount: Infinity, maxBufferLength: 20, backBufferLength: 10, enableWorker: true });
        p.hls.on(Hls.Events.ERROR, function (ev, d) {
          if (p.gone || !d || !d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !p.healed) { p.healed = true; p.hls.recoverMediaError(); return; }
          emit('error', d.details || d.type);
        });
        p.hls.on(Hls.Events.MANIFEST_PARSED, function () { var q = v.play(); if (q && q.catch) q.catch(function () { /* the error event reports it */ }); });
        p.hls.attachMedia(v);
        p.hls.loadSource(uri);
      });
    });
  }
  function stopPlaying() {
    var p = pl;
    pl = null;
    if (!p) return;
    p.gone = true;
    try { if (p.hls) p.hls.destroy(); } catch (e) { /* gone */ }
    if (p.video) { try { p.video.pause(); p.video.removeAttribute('src'); p.video.load(); } catch (e) { /* gone */ } if (p.video.parentNode) p.video.parentNode.removeChild(p.video); }
  }
  /* Where playback is, in seconds since the recording started; -1 when nothing plays. */
  function position() { return pl && pl.video ? pl.origin + (pl.video.currentTime || 0) : -1; }
  /* The recording's start and end, in the same seconds. */
  function range() { return rec && rec.segs.length ? { start: rec.segs[0].from, end: rec.from } : null; }
  /* Moves by `d` seconds within what is recorded; gives the new position, or -1. */
  function seek(d) {
    var r = range(), to;
    if (!pl || !pl.video || !r) return -1;
    to = Math.max(r.start + 1, Math.min(r.end - 1, position() + d));
    pl.video.currentTime = Math.max(0, to - pl.origin);
    return to;
  }
  function pause() { if (pl && pl.video) { pl.video.pause(); return true; } return false; }
  function resume() { if (pl && pl.video) { var q = pl.video.play(); if (q && q.catch) q.catch(function () { /* stays paused */ }); return true; } return false; }

  window.FrameShift = {
    /* Settings: minutes kept, 0 = off. */
    minutes: function () { return pref.minutes; },
    nextMinutes: function () { pref.minutes = MINUTES[(MINUTES.indexOf(pref.minutes) + 1) % MINUTES.length]; persist(); if (!pref.minutes) stop(); return pref.minutes; },
    supported: function () { return !!io && !!fsys(); },
    record: record,
    /* Recording for this channel, with something to play. */
    ready: function (url) { return !!rec && rec.url === url && rec.segs.length > 0; },
    /* What the recorder is doing, for Settings and the banner. */
    status: function () {
      var none = drive.state === 'none';
      if (!rec) return { on: on(), drive: drive.root, why: none ? drive.why : '', detail: none ? drive.detail : '', seconds: 0 };
      return { on: on(), drive: drive.root, why: rec.why || (none ? drive.why : ''), detail: rec.why ? rec.detail || '' : none ? drive.detail : '', seconds: rec.segs.length ? rec.from - rec.segs[0].from : 0, mbps: rec.wroteMs ? rec.wrote / 1048.576 / rec.wroteMs : 0, skipped: rec.behind };
    },
    /* The latest part's end: about where live is, as recorded. lag: how far the TV's player plays
       behind the newest part (it starts about three parts back). */
    live: function () { return rec ? rec.from : 0; },
    lag: function () { return rec ? Math.min(rec.from - (rec.segs.length ? rec.segs[0].from : 0), 3 * rec.target) : 0; },
    play: play, playing: function () { return !!pl; }, stopPlaying: stopPlaying,
    position: position, range: range, seek: seek, pause: pause, resume: resume,
    onChange: function (fn) { listener = fn; },
    stop: stop
  };
  function stop() { stopPlaying(); stopRecording(); }
}());
