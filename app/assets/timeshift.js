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
   and, since 0.78.4, separate sound lists, each sound track recorded beside the picture) is recorded;
   other channels pause as before. ES5 only. */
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
  /* An HLS list: the streams of a master list (with their separate sound lists), or the parts of a
     media list with their numbers (and their clock time, where the list gives it). */
  function parse(text, base) {
    var lines = String(text).split(/\r?\n/), out = { master: false, variants: [], audio: [], segs: [], target: 0, seq: 0, key: false, map: false, byterange: false, ended: false }, i, l, dur = 0, inf = null, disc = false, pdt = 0;
    for (i = 0; i < lines.length; i++) {
      l = lines[i].trim();
      if (!l) continue;
      if (l.indexOf('#EXT-X-STREAM-INF') === 0) { out.master = true; inf = l; continue; }
      if (l.indexOf('#EXT-X-MEDIA:') === 0 && /TYPE=AUDIO/.test(l)) out.audio.push({ line: l, group: attr(l, 'GROUP-ID'), url: attr(l, 'URI') ? absolute(attr(l, 'URI'), base) : '' });
      else if (l.indexOf('#EXT-X-TARGETDURATION:') === 0) out.target = +l.split(':')[1] || 0;
      else if (l.indexOf('#EXT-X-MEDIA-SEQUENCE:') === 0) out.seq = +l.split(':')[1] || 0;
      else if (l.indexOf('#EXT-X-ENDLIST') === 0) out.ended = true;
      else if (l.indexOf('#EXT-X-BYTERANGE') === 0) out.byterange = true;
      else if (l.indexOf('#EXT-X-KEY:') === 0) out.key = attr(l, 'METHOD') !== 'NONE';
      else if (l.indexOf('#EXT-X-MAP:') === 0) out.map = true;
      else if (l.indexOf('#EXT-X-PROGRAM-DATE-TIME:') === 0) pdt = Date.parse(l.slice(25)) || 0;
      else if (l.indexOf('#EXT-X-DISCONTINUITY') === 0 && l.indexOf('SEQUENCE') < 0) disc = true;
      else if (l.indexOf('#EXTINF:') === 0) dur = parseFloat(l.slice(8)) || 0;
      if (l.charAt(0) === '#') continue;
      if (inf) { out.variants.push({ url: absolute(l, base), bw: +attr(inf, 'BANDWIDTH') || 0, line: inf, audio: attr(inf, 'AUDIO') }); inf = null; }
      else { out.segs.push({ url: absolute(l, base), dur: dur, seq: out.seq + out.segs.length, disc: disc, pdt: pdt }); disc = false; if (pdt) pdt += dur * 1000; }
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

  /* ---------- the recorder ----------
     A recording has one or more tracks: the picture (with its sound, for most channels) and, for a
     channel that sends its sound tracks as separate lists (a dubbed film with its original sound), each
     of those too. Every track keeps its own list of parts on the drive; with separate sound, a master
     list (rec<n>.m3u8) names them all, so hls.js plays the picture with the sound chosen. */
  var rec = null, gen = 0, listener = null;
  function tell() { if (listener) try { listener(); } catch (e) { /* the screen redraws later */ } }
  function on() { return pref.minutes > 0 && !!io && !!fsys(); }
  function vid(r) { return r.tracks[0]; }
  function record(url) {
    if (!on() || !url) { stopRecording(); return; }
    if (rec && rec.url === url && !rec.gone) return;
    stopRecording();
    var r = rec = { url: url, gen: ++gen, tracks: [], why: '', detail: '', busy: false, gone: false, timer: null, wrote: 0, wroteMs: 0, moveOk: true, behind: 0, master: '', stamp: 0, span: 0, order: 0, mastered: false };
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
  function track(r, kind, media, k) {
    var t = { kind: kind, k: k, media: media, segs: [], queue: [], last: -1, n: 0, from: 0, discSeq: 0, target: 6, fails: 0, timer: null, ext: 'ts' };
    t.prefix = 'g' + r.gen + (kind === 'a' ? 'a' + k : '') + 'p';
    r.tracks.push(t);
    return t;
  }
  function start(r, text, at) {
    if (!/^\s*#EXTM3U/.test(text || '')) { r.why = 'nothls'; tell(); return; }
    var p = parse(text, at), v, sound, master;
    if (!p.master) { track(r, 'v', at); take(r, vid(r), p); return; }
    v = p.variants.sort(function (a, b) { return b.bw - a.bw; })[0];
    if (!v) { r.why = 'nothls'; tell(); return; }
    track(r, 'v', v.url);
    /* The best stream's sound group: the tracks with a list of their own are recorded; one without
       (its sound is in the picture's parts) stays in the master list as it is. */
    sound = v.audio ? p.audio.filter(function (a) { return a.group === v.audio; }) : [];
    if (sound.some(function (a) { return a.url; })) {
      master = ['#EXTM3U', '#EXT-X-VERSION:3'];
      sound.forEach(function (a) {
        var line = a.line.replace(/,URI="[^"]*"/, '').replace(/URI="[^"]*",?/, '');
        if (a.url) line += ',URI="' + listName(r, track(r, 'a', a.url, r.tracks.length - 1)) + '"';
        master.push(line);
      });
      master.push('#EXT-X-STREAM-INF:' + ['BANDWIDTH', 'AVERAGE-BANDWIDTH', 'CODECS', 'RESOLUTION', 'FRAME-RATE'].map(function (n) {
        var x = attr(v.line, n); return x ? n + '=' + (n === 'CODECS' ? '"' + x + '"' : x) : '';
      }).filter(Boolean).concat(['AUDIO="' + v.audio + '"']).join(','), listName(r, vid(r)));
      r.master = master.join('\n') + '\n';
    }
    r.tracks.forEach(function (t) { poll(r, t); });
  }
  function poll(r, t) {
    if (r.gone) return;
    get(t.media, '', 15000, function (e, text, at) {
      if (r.gone) return;
      if (e || !/^\s*#EXTM3U/.test(text || '')) { t.fails++; if (t.fails > 3) { r.why = 'server'; r.detail = e || 'not HLS'; tell(); } again(r, t, 3000); return; }
      t.media = at;
      take(r, t, parse(text, at));
    });
  }
  function again(r, t, ms) { clearTimeout(t.timer); t.timer = setTimeout(function () { if (!r.gone) poll(r, t); }, ms); }
  /* New parts of the list, oldest first. On the first reading the picture takes its last two (so the
     recording starts about now) and a sound track the parts that cover the same time. A gap in the
     numbers is marked (for the picture alone), so the player does not mix the timelines. */
  function take(r, t, p) {
    if (p.key || p.map || p.byterange) { r.why = p.key ? 'key' : 'format'; tell(); return; }
    var fresh, alone = r.tracks.length === 1, v = vid(r), sum, i, m;
    if (t.kind === 'a' && t.last < 0 && v.last < 0) { again(r, t, 500); return; }
    t.fails = 0; if (r.why === 'server') r.why = '';
    t.target = p.target || t.target;
    if (t.last >= 0) fresh = p.segs.filter(function (s) { return s.seq > t.last; });
    else if (t.kind === 'v') { fresh = p.segs.slice(-2); r.stamp = fresh.length ? fresh[0].pdt : 0; r.span = fresh.reduce(function (a, s) { return a + s.dur; }, 0); }
    else if (r.stamp && p.segs.length && p.segs[0].pdt) fresh = p.segs.filter(function (s) { return s.pdt + s.dur * 1000 > r.stamp + 100; });
    else { for (i = p.segs.length - 1, sum = 0; i > 0 && sum < r.span; i--) sum += p.segs[i].dur; fresh = p.segs.slice(i); }
    m = p.segs.length ? /\.(aac|ac3|ec3|mp3)(?:[?#]|$)/i.exec(p.segs[0].url) : null;
    if (m) t.ext = m[1].toLowerCase();
    fresh.forEach(function (s, j) {
      s.at = ++r.order;
      if (alone && t.last >= 0 && j === 0 && s.seq !== t.last + 1) s.disc = true;
      t.queue.push(s);
    });
    if (fresh.length) t.last = fresh[fresh.length - 1].seq;
    if (p.seq > t.last + 1 && t.last >= 0) t.last = p.seq - 1;
    pump(r);
    if (p.ended) return;
    again(r, t, Math.max(1000, t.target * 500));
  }
  /* One part at a time, across the tracks, the one waiting longest first: fetch it, save it, list it.
     When the drive falls behind, parts are skipped instead of piling up. */
  function pump(r) {
    if (r.busy || r.gone) return;
    var alone = r.tracks.length === 1, t = null, s;
    r.tracks.forEach(function (x) {
      if (x.queue.length > 4) { x.queue = x.queue.slice(-2); if (alone) x.queue[0].disc = true; r.behind++; }
      if (x.queue.length && (!t || x.queue[0].at < t.queue[0].at)) t = x;
    });
    if (!t) return;
    s = t.queue.shift();
    r.busy = true;
    get(s.url, 'arraybuffer', 30000, function (e, buf) {
      if (r.gone) return;
      if (e) { r.busy = false; if (alone && t.queue.length) t.queue[0].disc = true; pump(r); return; }
      var name = t.prefix + t.n + '.' + t.ext, at = now();
      io.write(drive.dir, name, [new Uint8Array(buf)], function (e2) {
        if (r.gone) { io.drop(drive.dir + '/' + name); return; }
        r.busy = false;
        if (e2) { r.why = 'write'; r.detail = errText(e2); tell(); if (alone && t.queue.length) t.queue[0].disc = true; pump(r); return; }
        r.wrote += buf.byteLength; r.wroteMs += now() - at;
        t.segs.push({ n: t.n++, dur: s.dur, disc: s.disc && t.segs.length > 0, name: name, from: t.from, pdt: s.pdt });
        t.from += s.dur;
        r.why = '';
        trim(t);
        list(r, t, function () { t.listed = true; writeMaster(r, function () { tell(); pump(r); }); });
      });
    });
  }
  function keep() { return pref.minutes * 60; }
  function trim(t) {
    while (t.segs.length > 2 && t.from - t.segs[0].from > keep()) {
      var old = t.segs.shift();
      io.drop(drive.dir + '/' + old.name);
      if (old.disc) t.discSeq++;
    }
  }
  /* With separate sound, the parts carry their clock time, so hls.js lines the tracks up. */
  function playlist(r, t) {
    var out = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:' + Math.ceil(Math.max.apply(null, t.segs.map(function (s) { return s.dur; }).concat([t.target]))), '#EXT-X-MEDIA-SEQUENCE:' + t.segs[0].n, '#EXT-X-DISCONTINUITY-SEQUENCE:' + t.discSeq], stamp = r.tracks.length > 1;
    t.segs.forEach(function (s) {
      if (s.disc) out.push('#EXT-X-DISCONTINUITY');
      if (stamp && s.pdt) out.push('#EXT-X-PROGRAM-DATE-TIME:' + new Date(s.pdt).toISOString());
      out.push('#EXTINF:' + s.dur.toFixed(3) + ',', s.name);
    });
    return out.join('\n') + '\n';
  }
  /* rec<n>.m3u8 is what plays: the picture's list, or with separate sound the master list. */
  function listName(r, t) { return 'rec' + r.gen + (!t || r.tracks.length === 1 && !r.master ? '' : t.kind === 'a' ? 'a' + t.k : 'v') + '.m3u8'; }
  /* A list is written beside and moved over the old one, so the player never reads half of it. */
  function save(r, name, text, done) {
    if (!r.moveOk) { io.text(drive.dir, name, text, function () { done(); }); return; }
    io.text(drive.dir, name + '.tmp', text, function (e) {
      if (e) { done(); return; }
      io.move(drive.dir + '/' + name + '.tmp', drive.dir + '/' + name, function (e2) {
        if (e2) { r.moveOk = false; io.text(drive.dir, name, text, function () { done(); }); return; }
        done();
      });
    });
  }
  function list(r, t, done) { save(r, listName(r, t), playlist(r, t), done); }
  /* The master list, once every track has a part (it names their lists, which then exist). */
  function writeMaster(r, done) {
    if (!r.master || r.mastered || r.mastering || !full(r)) { done(); return; }
    r.mastering = true;
    save(r, listName(r), r.master, function () { r.mastered = true; done(); });
  }
  /* Every track has a part, in a list on the drive. */
  function full(r) { return r.tracks.length > 0 && r.tracks.every(function (t) { return t.segs.length > 0 && t.listed; }); }
  function stopRecording() {
    var r = rec;
    rec = null;
    if (!r) return;
    r.gone = true; clearTimeout(r.timer);
    r.tracks.forEach(function (t) { clearTimeout(t.timer); });
    /* Only this recording's files: the next one may already be writing beside them. */
    if (drive.state === 'ok') {
      r.tracks.forEach(function (t) {
        t.segs.forEach(function (x) { io.drop(drive.dir + '/' + x.name); });
        io.drop(drive.dir + '/' + listName(r, t)); io.drop(drive.dir + '/' + listName(r, t) + '.tmp');
      });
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
    s.src = 'assets/lib/hls.min.js';
    document.head.appendChild(s);
  }
  function emit(st, detail) { if (pl && pl.on) pl.on(st, detail || ''); }
  /* With separate sound, the track that played live: by language where that names one, else by place. */
  function pickSound(tracks, sound) {
    var by = [], i, a, b;
    if (!sound || tracks.length < 2) return -1;
    a = String(sound.lang || '').toLowerCase();
    if (a && a !== 'und') for (i = 0; i < tracks.length; i++) { b = String(tracks[i].lang || '').toLowerCase(); if (b && (b === a || b.slice(0, 2) === a.slice(0, 2))) by.push(i); }
    if (by.length === 1) return by[0];
    return sound.at >= 0 && sound.at < tracks.length ? sound.at : -1;
  }
  /* at: seconds since the recording started (as position() and live() give them); sound: the track
     that played live ({ lang, at }), for a channel with separate sound. */
  function play(host, at, on, sound) {
    stopPlaying();
    var r = rec, p = pl = { on: on, video: null, hls: null, gen: r ? r.gen : 0, base: '', origin: r && full(r) ? vid(r).segs[0].from : 0, gone: false };
    if (!r || !full(r) || r.master && !r.mastered) { emit('error', 'nothing recorded'); return; }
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
        /* hls.js picks the list's default sound once it knows the tracks; the one that played live then. */
        p.hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, function (ev, d) {
          var k = p.picked ? -1 : pickSound(d && d.audioTracks || [], sound);
          p.picked = true;
          if (k >= 0 && k !== p.hls.audioTrack) p.hls.audioTrack = k;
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
  function range() { var v = rec && full(rec) ? vid(rec) : null; return v ? { start: v.segs[0].from, end: v.from } : null; }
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
    ready: function (url) { return !!rec && rec.url === url && full(rec) && (!rec.master || rec.mastered); },
    /* What the recorder is doing, for Settings and the banner. */
    status: function () {
      var none = drive.state === 'none';
      if (!rec) return { on: on(), drive: drive.root, why: none ? drive.why : '', detail: none ? drive.detail : '', seconds: 0 };
      var r = range();
      return { on: on(), drive: drive.root, why: rec.why || (none ? drive.why : ''), detail: rec.why ? rec.detail || '' : none ? drive.detail : '', seconds: r ? r.end - r.start : 0, mbps: rec.wroteMs ? rec.wrote / 1048.576 / rec.wroteMs : 0, skipped: rec.behind, tracks: rec.tracks.length };
    },
    /* The latest part's end: about where live is, as recorded. lag: how far the TV's player plays
       behind the newest part (it starts about three parts back). */
    live: function () { var r = range(); return r ? r.end : 0; },
    lag: function () { var r = range(); return r ? Math.min(r.end - r.start, 3 * vid(rec).target) : 0; },
    play: play, playing: function () { return !!pl; }, stopPlaying: stopPlaying,
    /* With separate sound: the sound tracks of what plays from the recording, and which one plays. */
    sound: function () { var h = pl && pl.hls; return h && h.audioTracks && h.audioTracks.length > 1 ? { list: h.audioTracks.map(function (t) { return { lang: t.lang || '', name: t.name || '' }; }), cur: h.audioTrack } : null; },
    position: position, range: range, seek: seek, pause: pause, resume: resume,
    onChange: function (fn) { listener = fn; },
    stop: stop
  };
  function stop() { stopPlaying(); stopRecording(); }
}());
