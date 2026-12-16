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

  /* The storage list: Tizen's file API, or on Android the box's storages (android/web/android.js). */
  function fsys() { return io && io.fsys ? io.fsys() : null; }
  function now() { return Date.now(); }
  function errText(e) { return e ? (typeof e === 'string' ? e : String(e.name || '') + (e.message ? ': ' + e.message : '')) || String(e) : '?'; }
  function absolute(rel, base) {
    var a = document.createElement('a'); a.href = base; var b = a.href.replace(/[?#].*$/, '');
    a.href = /^[a-z]+:/i.test(rel) ? rel : rel.charAt(0) === '/' ? b.replace(/^([a-z]+:\/\/[^\/]+).*$/i, '$1') + rel : b.replace(/[^\/]*$/, '') + rel;
    return a.href;
  }
  /* idle (optional): ms without a byte after which the download is given up as stuck ('stalled'). */
  function get(url, type, ms, done, idle) {
    var x = new XMLHttpRequest(), over = false, quiet = null, t = setTimeout(function () { stop('timeout'); }, ms);
    function stop(why) { if (over) return; over = true; clearTimeout(t); clearTimeout(quiet); try { x.abort(); } catch (e) { /* gone */ } done(why); }
    function hush() { clearTimeout(quiet); if (idle) quiet = setTimeout(function () { stop('stalled'); }, idle); }
    x.open('GET', url, true);
    if (type) x.responseType = type;
    x.onprogress = hush;
    x.onload = function () { if (over) return; over = true; clearTimeout(t); clearTimeout(quiet); if (x.status >= 200 && x.status < 300) done(null, x.response, x.responseURL || url); else done('HTTP ' + x.status); };
    x.onerror = function () { if (over) return; over = true; clearTimeout(t); clearTimeout(quiet); done('network'); };
    x.send();
    hush();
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
  /* Timeshift: the channel that plays, into HomeDeck-timeshift, the last minutes kept. */
  /* back: seconds of what the channel's list still offers to take at once (a slow channel that will
     play from the recording starts with them in hand); otherwise it starts with the last two parts. */
  function record(url, back) {
    if (!on() || !url) { stopRecording(); return; }
    if (rec && rec.url === url && !rec.gone) return;
    stopRecording();
    rec = begin(url, { io: io, lname: 'rec' + (++gen), sname: 'g' + gen, back: back || 0, keep: function () { return pref.minutes * 60; }, tell: tell, prepare: function (done) { done(null, drive.dir); } });
  }
  /* A recording: o.io and o.prepare(done(why, dir)) say where it goes; o.keep() the seconds kept (0: all);
     o.lname and o.sname name its lists and parts; o.tell() hears of every change. */
  function begin(url, o) {
    var r = { dueAt: 0, back: o.back || 0, url: url, io: o.io, dir: '', lname: o.lname, sname: o.sname, keep: o.keep || function () { return 0; }, tell: o.tell || function () {}, tracks: [], why: '', detail: '', busy: false, inflight: 0, writing: false, lost: 0, gone: false, done: false, timer: null, wrote: 0, wroteMs: 0, moveOk: true, behind: 0, master: '', stamp: 0, span: 0, order: 0, mastered: false, vars: [], vi: 0, downs: 0 };
    active.push(r);
    findDrive(function (why) {
      if (r.gone) return;
      if (why) { r.why = why; r.tell(); return; }
      o.prepare(function (why2, dir, rio) {
        if (r.gone) return;
        if (why2) { r.why = /^(noapi|nodrive|nopart)$/.test(why2) ? why2 : 'write'; r.detail = errText(why2); r.tell(); return; }
        r.dir = dir; if (rio) r.io = rio;
        get(url, '', 15000, function (e, text, at) {
          if (r.gone) return;
          if (e) { r.why = 'server'; r.detail = e; r.tell(); retry(r, 5000, function () { r.why = ''; record2(r); }); return; }
          start(r, text, at);
        });
      });
    });
    return r;
  }
  function record2(r) { get(r.url, '', 15000, function (e, text, at) { if (r.gone) return; if (e) { retry(r, 10000, function () { record2(r); }); return; } start(r, text, at); }); }
  function retry(r, ms, fn) { clearTimeout(r.timer); if (r.done) return; r.dueAt = now() + ms; r.dueFn = fn; r.timer = setTimeout(function () { r.dueAt = 0; if (!r.gone && !r.done) fn(); }, ms); }
  /* Recordings under way. kick() runs what is overdue: on Android a page in the background may have its
     timers held back, and the box's recording service calls this every few seconds instead. */
  var active = [];
  function kick() {
    var t0 = now();
    active = active.filter(function (r) { return !r.gone; });
    active.forEach(function (r) {
      var fn;
      if (r.done) return;
      if (r.dueAt && t0 >= r.dueAt) { fn = r.dueFn; r.dueAt = 0; clearTimeout(r.timer); fn(); }
      r.tracks.forEach(function (t) { if (t.dueAt && t0 >= t.dueAt && !r.gone && !r.done) { t.dueAt = 0; clearTimeout(t.timer); poll(r, t); } });
    });
  }
  function track(r, kind, media, k) {
    var t = { kind: kind, k: k, media: media, segs: [], queue: [], last: -1, n: 0, from: 0, discSeq: 0, target: 6, fails: 0, timer: null, ext: 'ts', ver: 0, rs: [], since: 0, switched: false, lastPdt: 0 };
    t.prefix = r.sname + (kind === 'a' ? 'a' + k : '') + 'p';
    r.tracks.push(t);
    return t;
  }
  function start(r, text, at) {
    if (!/^\s*#EXTM3U/.test(text || '')) { r.why = 'nothls'; r.tell(); return; }
    var p = parse(text, at), v, sound, master;
    if (!p.master) { track(r, 'v', at); take(r, vid(r), p); return; }
    v = p.variants.sort(function (a, b) { return b.bw - a.bw; })[0];
    if (!v) { r.why = 'nothls'; r.tell(); return; }
    /* The streams it can step down to when the best one downloads too slowly: the same sound group. */
    r.vars = p.variants.filter(function (x) { return (x.audio || '') === (v.audio || '') && x.url; });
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
    t.dueAt = 0;
    if (r.gone || r.done) return;
    var ver = t.ver;
    get(t.media, '', 15000, function (e, text, at) {
      if (r.gone || r.done || ver !== t.ver) return;
      if ((e || !/^\s*#EXTM3U/.test(text || '')) && t.switched && r.vars.length > 1) { unstep(r, t); return; }
      if (e || !/^\s*#EXTM3U/.test(text || '')) { t.fails++; if (t.fails > 3) { r.why = 'server'; r.detail = e || 'not HLS'; r.tell(); } again(r, t, 3000); return; }
      t.media = at;
      take(r, t, parse(text, at));
    });
  }
  function again(r, t, ms) { clearTimeout(t.timer); if (r.done) return; t.dueAt = now() + ms; t.timer = setTimeout(function () { if (!r.gone) poll(r, t); }, ms); }
  /* New parts of the list, oldest first. On the first reading the picture takes its last two (so the
     recording starts about now) and a sound track the parts that cover the same time. A gap in the
     numbers is marked (for the picture alone), so the player does not mix the timelines. */
  function take(r, t, p) {
    if (p.key || p.map || p.byterange) { r.why = p.key ? 'key' : 'format'; r.tell(); return; }
    var fresh, alone = r.tracks.length === 1, v = vid(r), sum, i, m;
    if (t.kind === 'a' && t.last < 0 && v.last < 0) { again(r, t, 500); return; }
    t.fails = 0; if (r.why === 'server') r.why = '';
    t.target = p.target || t.target;
    if (t.switched) fresh = afterSwitch(t, p, alone);
    else if (t.last >= 0) fresh = p.segs.filter(function (s) { return s.seq > t.last; });
    else if (t.kind === 'v') { fresh = p.segs.slice(-Math.max(2, backParts(p.segs, r.back))); r.stamp = fresh.length ? fresh[0].pdt : 0; r.span = fresh.reduce(function (a, s) { return a + s.dur; }, 0); }
    else if (r.stamp && p.segs.length && p.segs[0].pdt) fresh = p.segs.filter(function (s) { return s.pdt + s.dur * 1000 > r.stamp + 100; });
    else { for (i = p.segs.length - 1, sum = 0; i > 0 && sum < r.span; i--) sum += p.segs[i].dur; fresh = p.segs.slice(i); }
    m = p.segs.length ? /\.(aac|ac3|ec3|mp3)(?:[?#]|$)/i.exec(p.segs[0].url) : null;
    if (m) t.ext = m[1].toLowerCase();
    fresh.forEach(function (s, j) {
      s.at = ++r.order;
      if (alone && t.last >= 0 && j === 0 && s.seq !== t.last + 1) s.disc = true;
      if (t.mark) { s.disc = true; t.mark = false; }
      t.queue.push(s);
    });
    /* What the first reading takes from back in the list is not the recorder falling behind. */
    if (t.last < 0) t.allow = fresh.length;
    if (fresh.length) { t.last = fresh[fresh.length - 1].seq; t.lastPdt = fresh[fresh.length - 1].pdt || 0; }
    if (p.seq > t.last + 1 && t.last >= 0) t.last = p.seq - 1;
    pump(r);
    if (p.ended) return;
    again(r, t, Math.max(1000, t.target * 500));
  }
  /* How many of the last parts cover `secs` seconds. */
  function backParts(segs, secs) { var n = 0, sum = 0; while (secs && n < segs.length && sum < secs) sum += segs[segs.length - 1 - n++].dur; return n; }
  /* The first reading of another stream of the same channel: its parts after the last one taken, by clock
     time where the lists give it, otherwise by number (the streams of a live channel are numbered alike;
     when they are not, it starts from its last two parts). With the picture alone the change is marked,
     so the player starts the new picture size afresh. */
  function afterSwitch(t, p, alone) {
    var segs = p.segs, fresh, end = segs.length ? segs[segs.length - 1].seq : t.last;
    t.switched = false;
    if (t.lastPdt && segs.length && segs[0].pdt) {
      fresh = segs.filter(function (s) { return s.pdt > t.lastPdt + 100; });
      t.last = fresh.length ? fresh[0].seq - 1 : end;
    } else if (segs.length && (end < t.last - 3 || segs[0].seq > t.last + 3)) {
      fresh = segs.slice(-2); t.last = fresh.length ? fresh[0].seq - 1 : end;
    } else fresh = segs.filter(function (s) { return s.seq > t.last; });
    t.mark = alone;
    return fresh;
  }
  /* How long a part of the picture took to download, against its length. Slower than half of it (the
     TV's own player needs the rest of the line), or falling behind, or failing: the next lower stream.
     Long fast again: the next higher one. */
  var SLOW = 0.5, FAST = 0.2;
  function judge(r, t, ratio) {
    var n, sum = 0, max = 0;
    if (r.vars.length < 2) return;
    t.since++; t.rs.push(ratio); if (t.rs.length > 6) t.rs.shift();
    n = Math.min(3, t.rs.length);
    t.rs.slice(-n).forEach(function (x) { sum += x; });
    t.rs.forEach(function (x) { max = Math.max(max, x); });
    if (r.vi < r.vars.length - 1 && t.since >= 2 && (ratio >= 2 || (n >= 2 && sum / n > SLOW) || t.queue.length - (t.allow || 0) >= 3)) step(r, t, 1);
    else if (r.vi > 0 && t.since >= 40 && t.rs.length >= 6 && max < FAST) step(r, t, -1);
  }
  function step(r, t, d) {
    r.vi += d; t.dir = d; if (d > 0) r.downs++; else r.ups = (r.ups || 0) + 1;
    t.media = r.vars[r.vi].url; t.ver++; t.switched = t.last >= 0; t.since = 0; t.rs = [];
    again(r, t, 0);
    r.tell();
  }
  /* The stream stepped to does not answer: it is left out, and the one before it goes on. */
  function unstep(r, t) {
    var bad = r.vi;
    r.vars.splice(bad, 1);
    r.vi = Math.max(0, Math.min(t.dir > 0 ? bad - 1 : bad, r.vars.length - 1));
    t.media = r.vars[r.vi].url; t.ver++; t.since = 0; t.rs = [];
    again(r, t, 0);
  }
  /* Up to three parts download side by side, the one waiting longest first: a server that sends each
     part late still keeps up when several come at once. They are saved one at a time, each track in
     its order. A part that fails is asked for twice more; only when more than 15 parts and a minute wait
     (the recorder is far behind; the parts the first reading took from back in the list do not count)
     are the older ones skipped: after the server stops for a while, what its list still offers is
     fetched, so the recording goes on without a jump. A part that is skipped or lost is marked (for the picture
     alone), so the player does not mix the timelines, and counted (r.behind, r.lost). */
  var PAR = 3, TRIES = 3, BEHIND = 15, BEHIND_S = 60;
  function queued(list) { var n = 0; list.forEach(function (s) { n += s.dur; }); return n; }
  function pump(r) {
    var alone, t, held = 0;
    if (r.gone || r.halted) return;
    alone = r.tracks.length === 1;
    r.tracks.forEach(function (x) {
      x.got = x.got || [];
      held += x.got.length;
      if (x.queue.length - (x.allow || 0) > BEHIND && queued(x.queue.slice(x.allow || 0)) > BEHIND_S) { r.behind++; miss(r, x, 'skip', x.queue.length - 2); x.queue = x.queue.slice(-2); x.allow = 0; if (alone) x.queue[0].disc = true; }
    });
    while (!r.done && r.inflight < (r.par || PAR) && held < (r.par || PAR) + 3) {
      t = null;
      r.tracks.forEach(function (x) { if (x.queue.length && (!t || x.queue[0].at < t.queue[0].at)) t = x; });
      if (!t) break;
      fetchPart(r, t, t.queue.shift());
      if (t.allow) t.allow--;
      held++;
    }
    writeNext(r);
    r.busy = r.inflight > 0 || r.writing;
    if (r.done && !r.busy) closeLists(r);
  }
  /* What the recording misses, by track (picture v, sound a) and why: lost (its download failed three
     times) or skipped (the recorder was too far behind); shown while it plays from the recording (0.80.9). */
  function miss(r, t, why, n) {
    var k = (t.kind === 'v' ? 'v' : 'a') + why;
    r.miss = r.miss || {}; r.miss[k] = (r.miss[k] || 0) + n;
  }
  /* How long a picture part took to download against its length (failed: 9), and its running average. */
  function pace(r, t, err, asked, s) {
    var x = err ? 9 : (now() - asked) / Math.max(500, s.dur * 1000);
    if (!err) r.pace = r.pace ? r.pace * 0.7 + x * 0.3 : x;
    widen(r, t);
    return x;
  }
  /* A server that sends each picture part slower than its length (seen on the owner's TV: 2.5×) is
     not kept up with by three downloads side by side: the recording fell behind, and the parts it then
     asked for were gone from the server (HTTP 404). While picture parts wait their turn and each takes
     more than 0.8× its length, one more download runs side by side (at most 8, one step every 3 s);
     long fast again with nothing waiting, one fewer, down to three (0.80.10). */
  var PAR_MAX = 8;
  function widen(r, t) {
    var at = now(), par = r.par || PAR;
    if (at - (r.parAt || 0) < 3000) return;
    if (r.pace > 0.8 && t.queue.length >= 1 && par < PAR_MAX) { r.par = par + 1; r.parAt = at; r.calm = 0; }
    else if (r.pace < 0.5 && !t.queue.length && par > PAR) { r.calm = r.calm || at; if (at - r.calm > 30000) { r.par = par - 1; r.parAt = at; r.calm = 0; } }
    else r.calm = 0;
  }
  /* How fast the picture is recorded against real time, over the last half minute: below 1 the
     recording falls behind the channel. */
  /* The picture part the recording waits for (the next to be saved), when it has waited over three
     times its length (and 5 s): { s: seconds, tries }. */
  function waiting(r) {
    var v = vid(r), h = v && v.got && v.got[0], w;
    if (!h || h.st !== 'wait') return null;
    w = (now() - h.since) / 1000;
    return w > Math.max(5, h.s.dur * 3) ? { s: Math.round(w), tries: h.tries } : null;
  }
  function speed(r) {
    var w = r.wlog || [], a, b;
    if (w.length < 2) return 0;
    a = w[0]; b = w[w.length - 1];
    return b[0] - a[0] >= 10000 ? (b[1] - a[1]) / ((b[0] - a[0]) / 1000) : 0;
  }
  function fetchPart(r, t, s) {
    var e = { s: s, st: 'wait', buf: null, tries: 0, since: now() };
    t.got.push(e); r.inflight = (r.inflight || 0) + 1;
    /* On Android the box downloads the part straight into a file beside the recording (io.fetch); it is
       renamed when its turn to be saved comes. */
    if (r.io.fetch) { fetchFile(r, t, e); return; }
    (function ask() {
      var asked = now();
      e.tries++;
      /* A download that sends nothing for 12 s (or three times the part's length) is stuck: it is
         asked again at once, so one part does not hold its whole track back for a minute and a half
         (0.80.11; on the TV the sound ran 31 s ahead of the picture). */
      get(s.url, 'arraybuffer', 30000, function (err, buf) {
        if (r.gone) return;
        if (t.kind === 'v') judge(r, t, pace(r, t, err, asked, s));
        if (err) r.lastErr = err;
        if (err && e.tries < TRIES && !r.done) { setTimeout(function () { if (!r.gone) ask(); }, 1000); return; }
        r.inflight--;
        e.st = err ? 'lost' : 'ok'; e.buf = err ? null : buf;
        pump(r);
      }, Math.max(12000, s.dur * 3000));
    }());
  }
  function fetchFile(r, t, e) {
    var s = e.s, asked = now(), name;
    e.tries++;
    r.dl = (r.dl || 0) + 1; name = r.sname + 'dl' + r.dl + '.part';
    r.io.fetch(s.url, r.dir + '/' + name, 30000, function (err, size) {
      if (r.gone) { if (!err) r.io.drop(r.dir + '/' + name); return; }
      if (t.kind === 'v') judge(r, t, pace(r, t, err, asked, s));
      if (err) r.lastErr = String(err);
      if (err && e.tries < TRIES && !r.done) { setTimeout(function () { if (!r.gone) fetchFile(r, t, e); }, 1000); return; }
      r.inflight--;
      e.st = err ? 'lost' : 'ok'; if (!err) { e.file = name; e.size = size || 0; }
      pump(r);
    });
  }
  /* The next part to save: the oldest whose download has ended, at the head of its track. */
  function writeNext(r) {
    var t = null, e, s, name, at, alone = r.tracks.length === 1;
    if (r.writing || r.gone || r.halted) return;
    r.tracks.forEach(function (x) { var h = x.got && x.got[0]; if (h && h.st !== 'wait' && (!t || h.s.at < t.got[0].s.at)) t = x; });
    if (!t) return;
    e = t.got.shift(); s = e.s;
    if (e.st === 'lost') { r.lost = (r.lost || 0) + 1; miss(r, t, 'lost', 1); if (alone) gapAfter(t); writeNext(r); return; }
    name = t.prefix + t.n + '.' + t.ext; at = now();
    r.writing = true; r.busy = true;
    (e.file ? function (cb) { r.io.move(r.dir + '/' + e.file, r.dir + '/' + name, cb); } : function (cb) { r.io.write(r.dir, name, [new Uint8Array(e.buf)], cb); })(function (e2) {
      if (r.gone) { r.io.drop(r.dir + '/' + name); return; }
      r.writing = false;
      if (e2) {
        if (e.file) r.io.drop(r.dir + '/' + e.file);
        r.why = 'write'; r.detail = errText(e2) + ' · ' + Math.round((r.io.chunk || 65536) / 1024) + ' KB'; r.wfails = (r.wfails || 0) + 1;
        /* Smaller pieces first: a TV that took 64 KB at a time may take less (0.80.33). */
        if ((r.io.chunk || 65536) > 16384) { r.io.chunk = (r.io.chunk || 65536) / 2; if (r.io === io) io.chunk = r.io.chunk; r.wfails = Math.min(r.wfails, 1); }
        /* A drive that keeps refusing (0.80.33): three in a row and the recorder stops downloading and
           writing, instead of failing part after part, and tries the drive again every minute. */
        if (r.wfails >= 3) { halt(r); return; }
        r.tell(); if (alone) gapAfter(t); pump(r); return;
      }
      r.wfails = 0;
      /* A part the box downloaded into its file counts its size; how fast it was written is not known. */
      if (e.file) r.wrote += e.size; else { r.wrote += e.buf.byteLength; r.wroteMs += now() - at; }
      t.segs.push({ n: t.n++, dur: s.dur, disc: s.disc && t.segs.length > 0, name: name, from: t.from, pdt: s.pdt });
      t.from += s.dur;
      if (t.kind === 'v') { r.wlog = (r.wlog || []).concat([[now(), t.from]]); while (r.wlog.length > 2 && r.wlog[r.wlog.length - 1][0] - r.wlog[1][0] > 30000) r.wlog.shift(); }
      r.why = '';
      trim(r, t);
      r.writing = true;
      list(r, t, function () { t.listed = true; writeMaster(r, function () { r.writing = false; r.tell(); pump(r); }); });
    });
  }
  /* Stops a recording that cannot write, and every minute writes a small test file beside it: once that
     goes, the recording goes on (what came meanwhile is skipped, with a gap). */
  function halt(r) {
    r.halted = true; r.tell();
    clearTimeout(r.haltTimer);
    r.haltTimer = setTimeout(function again() {
      if (r.gone) return;
      r.io.write(r.dir, 'test.bin', [new Uint8Array(16384)], function (e) {
        if (r.gone) return;
        if (e) { r.detail = errText(e); r.tell(); r.haltTimer = setTimeout(again, 60000); return; }
        r.io.drop(r.dir + '/test.bin');
        r.halted = false; r.wfails = 0; r.why = '';
        r.tracks.forEach(function (x) { (x.got || []).forEach(function (g) { if (g.file) r.io.drop(r.dir + '/' + g.file); }); x.got = []; if (x.queue.length > 2) x.queue = x.queue.slice(-2); gapAfter(x); });
        r.tell(); pump(r);
      });
    }, 60000);
  }
  /* The part after a lost one starts afresh: the next waiting, or the next one the list brings. */
  function gapAfter(t) {
    if (t.got.length) t.got[0].s.disc = true;
    else if (t.queue.length) t.queue[0].disc = true;
    else t.mark = true;
  }
  function trim(r, t) {
    var keep = r.keep();
    while (keep && t.segs.length > 2 && t.from - t.segs[0].from > keep) {
      var old = t.segs.shift();
      r.io.drop(r.dir + '/' + old.name);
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
    if (r.done) out.push('#EXT-X-ENDLIST');
    return out.join('\n') + '\n';
  }
  /* <lname>.m3u8 is what plays: the picture's list, or with separate sound the master list. */
  function listName(r, t) { return r.lname + (!t || r.tracks.length === 1 && !r.master ? '' : t.kind === 'a' ? 'a' + t.k : 'v') + '.m3u8'; }
  /* A list is written beside and moved over the old one, so the player never reads half of it. */
  function save(r, name, text, done) {
    if (!r.moveOk) { r.io.text(r.dir, name, text, function () { done(); }); return; }
    r.io.text(r.dir, name + '.tmp', text, function (e) {
      if (e) { done(); return; }
      r.io.move(r.dir + '/' + name + '.tmp', r.dir + '/' + name, function (e2) {
        if (e2) { r.moveOk = false; r.io.text(r.dir, name, text, function () { done(); }); return; }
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
  function stopRecording() { var r = rec; rec = null; if (r) drop(r); }
  /* Stops a recording and deletes its files (only its own: the next one may be writing beside them). */
  function drop(r) {
    r.gone = true; clearTimeout(r.timer); clearTimeout(r.haltTimer);
    r.tracks.forEach(function (t) { clearTimeout(t.timer); (t.got || []).forEach(function (e) { if (e.file) r.io.drop(r.dir + '/' + e.file); }); });
    if (r.dir) remove(r.io, r.dir, summary(r));
  }
  /* What a recording left on the drive, enough to play it and to delete it later. */
  function summary(r) {
    var v = r.tracks.length ? vid(r) : null;
    return { list: listName(r) , lists: r.tracks.map(function (t) { return listName(r, t); }), tracks: r.tracks.map(function (t) { return { p: t.prefix, ext: t.ext, first: t.segs.length ? t.segs[0].n : 0, last: t.n - 1 }; }),
      secs: v && v.segs.length ? v.from - v.segs[0].from : 0, bytes: r.wrote, gaps: r.behind + (r.lost || 0), why: r.why, detail: r.detail || '' };
  }
  function remove(rio, dir, sm) {
    var names = [sm.list, sm.list + '.tmp'];
    (sm.lists || []).forEach(function (l) { names.push(l, l + '.tmp'); });
    (sm.tracks || []).forEach(function (t) { for (var n = t.first; n <= t.last; n++) names.push(t.p + n + '.' + t.ext); });
    names.forEach(function (x, i) { if (names.indexOf(x) === i) rio.drop(dir + '/' + x); });
  }
  /* Ends a recording: nothing more is fetched, the part being saved is finished, and every list gets
     its end mark (so it plays as a whole, with its length known). done(summary). */
  function finish(r, done) {
    if (r.gone) { done(summary(r)); return; }
    r.done = true; r.closed = done; clearTimeout(r.timer);
    r.tracks.forEach(function (t) { clearTimeout(t.timer); t.queue = []; });
    /* Stopped on a drive that would not write: it ends with what it has. */
    if (r.halted) { clearTimeout(r.haltTimer); r.busy = false; }
    if (!r.busy) closeLists(r);
  }
  function closeLists(r) {
    var left = r.tracks.filter(function (t) { return t.segs.length; }), cb = r.closed;
    if (!cb) return;
    r.closed = null; r.gone = true;
    (function next() {
      var t = left.shift();
      if (!t) { if (r.master && !r.mastered && full(r)) save(r, listName(r), r.master, function () { cb(summary(r)); }); else cb(summary(r)); return; }
      list(r, t, next);
    }());
  }

  /* ---------- sound tracks in the recorded parts ----------
     Most channels send their sound tracks inside the picture's parts (one MPEG-TS stream with several
     audio streams). hls.js plays only the first one it can play, so the recording would always sound in
     the stream's first language. The parts' table of streams (the PMT) is read for the tracks, and while
     a track is chosen, every part given to hls.js names that track alone (0.80.19). */
  var CRC = null;
  function crc32(b, from, to) {
    var c = 0xffffffff, i, k, x;
    if (!CRC) { CRC = []; for (i = 0; i < 256; i++) { x = i << 24; for (k = 0; k < 8; k++) x = x & 0x80000000 ? (x << 1) ^ 0x04c11db7 : x << 1; CRC[i] = x >>> 0; } }
    for (i = from; i < to; i++) c = ((c << 8) ^ CRC[((c >>> 24) ^ b[i]) & 255]) >>> 0;
    return c >>> 0;
  }
  function canPlay(type) { try { return !!(window.MediaSource && MediaSource.isTypeSupported(type)); } catch (e) { return false; } }
  /* The audio stream an entry of the table names: { codec, ok (hls.js plays it here) }, or null. */
  function audioKind(type, b, d, end) {
    var tags = [];
    for (; d + 2 <= end; d += 2 + b[d + 1]) tags.push(b[d]);
    if (type === 0x0f) return { codec: 'aac', ok: true };
    if (type === 0x03 || type === 0x04) return { codec: 'mp3', ok: canPlay('audio/mpeg') || canPlay('audio/mp4; codecs="mp3"') };
    if (type === 0x81 || (type === 0x06 && tags.indexOf(0x6a) >= 0)) return { codec: 'ac3', ok: canPlay('audio/mp4; codecs="ac-3"') };
    if (type === 0x87 || (type === 0x06 && tags.indexOf(0x7a) >= 0)) return { codec: 'eac3', ok: false };
    if (type === 0x11) return { codec: 'aac', ok: false };
    return null;
  }
  /* Where the section of a packet with a new section starts (after the pointer), or -1. */
  function sectionAt(b, i) {
    var o = i + 4;
    if (!(b[i + 1] & 0x40) || !(b[i + 3] & 0x10)) return -1;
    if (b[i + 3] & 0x20) o += b[i + 4] + 1;
    if (o >= i + 188) return -1;
    o += b[o] + 1;
    return o < i + 188 ? o : -1;
  }
  /* The tracks a part carries: { pmt, list: [{ pid, lang, codec, ok }] }, or null when it has no table. */
  function tsTracks(b) {
    var i, pid, o, len, end, p, pmt = -1, list, type, epid, il, d, k, lang, n = Math.min(b.length, 188 * 600);
    if (!b || b[0] !== 0x47) return null;
    for (i = 0; i + 188 <= n; i += 188) {
      if (b[i] !== 0x47) return null;
      pid = ((b[i + 1] & 0x1f) << 8) | b[i + 2];
      if ((pid !== 0 && pid !== pmt) || (o = sectionAt(b, i)) < 0) continue;
      len = ((b[o + 1] & 0x0f) << 8) | b[o + 2]; end = Math.min(o + 3 + len - 4, i + 188);
      if (pid === 0 && pmt < 0 && b[o] === 0) {
        for (p = o + 8; p + 4 <= end; p += 4) if ((b[p] << 8 | b[p + 1]) !== 0) { pmt = ((b[p + 2] & 0x1f) << 8) | b[p + 3]; break; }
      } else if (pid === pmt && b[o] === 2) {
        list = [];
        for (p = o + 12 + (((b[o + 10] & 0x0f) << 8) | b[o + 11]); p + 5 <= end; p += 5 + il) {
          type = b[p]; epid = ((b[p + 1] & 0x1f) << 8) | b[p + 2]; il = ((b[p + 3] & 0x0f) << 8) | b[p + 4];
          k = audioKind(type, b, p + 5, Math.min(p + 5 + il, end));
          if (!k) continue;
          lang = '';
          for (d = p + 5; d + 2 <= Math.min(p + 5 + il, end); d += 2 + b[d + 1]) if (b[d] === 0x0a && b[d + 1] >= 3) lang = String.fromCharCode(b[d + 2], b[d + 3], b[d + 4]).toLowerCase().replace(/[^a-z]/g, '');
          list.push({ pid: epid, lang: lang, codec: k.codec, ok: k.ok });
        }
        return { pmt: pmt, list: list };
      }
    }
    return null;
  }
  /* Every table of streams in the part names the chosen audio stream (pid) alone; the others stay in
     the part, unread. A table longer than its packet is left as it is. */
  function tsKeep(b, pmt, keep) {
    var i, o, len, end, p, w, il, type, epid, k, out, x, n = 0;
    for (i = 0; i + 188 <= b.length; i += 188) {
      if (b[i] !== 0x47) return n;
      if ((((b[i + 1] & 0x1f) << 8) | b[i + 2]) !== pmt || (o = sectionAt(b, i)) < 0 || b[o] !== 2) continue;
      len = ((b[o + 1] & 0x0f) << 8) | b[o + 2]; end = o + 3 + len - 4;
      if (end + 4 > i + 188) continue;
      p = w = o + 12 + (((b[o + 10] & 0x0f) << 8) | b[o + 11]);
      out = [];
      for (; p + 5 <= end; p += 5 + il) {
        type = b[p]; epid = ((b[p + 1] & 0x1f) << 8) | b[p + 2]; il = ((b[p + 3] & 0x0f) << 8) | b[p + 4];
        k = audioKind(type, b, p + 5, Math.min(p + 5 + il, end));
        if (k && epid !== keep) continue;
        for (x = p; x < p + 5 + il && x < end; x++) out.push(b[x]);
      }
      for (x = 0; x < out.length; x++) b[w + x] = out[x];
      w += out.length;
      len = w + 4 - (o + 3);
      b[o + 1] = (b[o + 1] & 0xf0) | (len >> 8 & 0x0f); b[o + 2] = len & 255;
      x = crc32(b, o, w);
      b[w] = x >>> 24; b[w + 1] = x >>> 16 & 255; b[w + 2] = x >>> 8 & 255; b[w + 3] = x & 255;
      for (x = w + 4; x < i + 188; x++) b[x] = 0xff;
      n++;
    }
    return n;
  }

  /* ---------- playing the recording ----------
     hls.js (assets/lib, loaded on first use) in a video element over the TV's player; the list and the
     parts are read with the file API (the test showed it works with jumps on the owner's TV). */
  var pl = null, freezes = 0;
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
    if (sound.pid) for (i = 0; i < tracks.length; i++) if (tracks[i].pid === sound.pid) return i;
    a = String(sound.lang || '').toLowerCase();
    if (a && a !== 'und') for (i = 0; i < tracks.length; i++) { b = String(tracks[i].lang || '').toLowerCase(); if (b && (b === a || b.slice(0, 2) === a.slice(0, 2))) by.push(i); }
    if (by.length === 1) return by[0];
    return sound.at >= 0 && sound.at < tracks.length ? sound.at : -1;
  }
  /* at: seconds since the recording started (as position() and live() give them); sound: the track
     that played live ({ lang, at }), for a channel with separate sound. */
  function play(host, at, on, sound) {
    var r = rec;
    if (!r || !full(r) || r.master && !r.mastered) { stopPlaying(); on('error', 'nothing recorded'); return; }
    playFrom(host, { dir: r.dir, list: listName(r), origin: vid(r).segs[0].from, live: true }, at, on, sound);
    /* Another sound track starts it again from where it is, with the list as it is then. */
    if (pl) pl.again = function (at2, sound2) { play(host, at2, on, sound2); };
  }
  /* A part on its way to hls.js: the tracks it carries are read once, and with a track chosen, its
     table names that track alone. */
  function fixPart(p, data) {
    var b, t, k;
    if (!data || typeof data === 'string' || p.gone) return data;
    b = new Uint8Array(data);
    if (b[0] !== 0x47) return data;
    if (!p.mux && (p.scans = (p.scans || 0) + 1) <= 3 && (t = tsTracks(b)) && t.list.length > 1) {
      p.mux = t;
      k = pickSound(t.list, p.sound);
      p.apid = k >= 0 && t.list[k].ok ? t.list[k].pid : -1;
    }
    if (p.mux && p.apid > 0) p.kept = (p.kept || 0) + tsKeep(b, p.mux.pmt, p.apid);
    return data;
  }
  /* The sound tracks of what plays: separate lists (hls.js names them), or the streams in the parts
     (only those hls.js can play here). at: the track's place among all of them, as the TV's player
     counts them. */
  function soundList(p) {
    var h = p && p.hls, out = [];
    if (!p) return out;
    if (h && h.audioTracks && h.audioTracks.length > 1) return h.audioTracks.map(function (t, i) { return { lang: t.lang || '', name: t.name || '', codec: '', at: i, pid: 0 }; });
    if (p.mux) p.mux.list.forEach(function (t, i) { if (t.ok) out.push({ lang: t.lang, name: '', codec: t.codec, at: i, pid: t.pid }); });
    return out.length > 1 ? out : [];
  }
  function soundNow() {
    var p = pl, h = p && p.hls, list = soundList(p), i;
    if (!list.length) return null;
    if (h && h.audioTracks && h.audioTracks.length > 1) return { kind: 'lists', list: list, cur: h.audioTrack };
    for (i = 0; i < list.length; i++) if (list[i].pid === p.apid) return { kind: 'parts', list: list, cur: i };
    return { kind: 'parts', list: list, cur: 0 };
  }
  /* Another sound track (k: its place in soundNow().list). Separate lists change at once; a track in
     the parts plays from where it is, set up again (a second or two). */
  function setSound(k) {
    var p = pl, h = p && p.hls, now = soundNow(), t, at;
    if (!now || !now.list[k]) return false;
    if (now.kind === 'lists') { p.picked = true; h.audioTrack = k; return true; }
    if (k === now.cur && p.apid > 0) return true;
    t = now.list[k]; at = position();
    if (at < 0) return false;
    p.again(at, { pid: t.pid, lang: t.lang, at: t.at });
    return true;
  }
  /* Plays a list from the drive: src = { dir, list, origin (seconds of its first part), live (still
     growing) }. A finished recording plays as a whole, with its length. */
  function playFrom(host, src, at, on, sound) {
    stopPlaying();
    var p = pl = { on: on, video: null, hls: null, base: '', origin: src.origin || 0, live: !!src.live, gone: false, sound: sound, apid: -1 };
    p.again = function (at2, sound2) { playFrom(host, src, at2, on, sound2); };
    emit('loading');
    loadHls(function (Hls) {
      if (p.gone) return;
      if (!Hls || !Hls.isSupported()) { emit('error', 'hls.js'); return; }
      io.uri(src.dir, src.list, function (e, uri) {
        if (p.gone) return;
        if (e) { emit('error', errText(e)); return; }
        p.base = uri.slice(0, uri.lastIndexOf('/') + 1);
        var Base = Hls.DefaultConfig.loader;
        function Drive(config) { this.inner = new Base(config); this.stats = this.inner.stats; this.done = false; }
        Drive.prototype.load = function (context, config, callbacks) {
          var me = this, url = context.url, st = this.stats;
          if (url.indexOf(p.base) !== 0) { this.inner.load(context, config, callbacks); return; }
          st.loading.start = performance.now();
          io.read(src.dir + '/' + url.slice(p.base.length).replace(/[?#].*$/, ''), function (e2, bytes) {
            if (me.done || p.gone) return;
            if (e2) { callbacks.onError({ code: 404, text: errText(e2) }, context, null, st); return; }
            var data, i;
            if (context.responseType === 'arraybuffer') data = bytes.buffer.byteLength === bytes.length ? bytes.buffer : bytes.slice(0).buffer;
            else { data = ''; for (i = 0; i < bytes.length; i++) data += String.fromCharCode(bytes[i]); }
            st.loading.first = st.loading.end = performance.now();
            st.loaded = st.total = bytes.length;
            st.bwEstimate = st.total * 8000 / Math.max(1, st.loading.end - st.loading.start);
            callbacks.onSuccess({ url: url, data: fixPart(p, data), code: 200 }, st, context, null);
          });
        };
        Drive.prototype.abort = function () { this.done = true; this.stats.aborted = true; this.inner.abort(); };
        Drive.prototype.destroy = function () { this.done = true; this.inner.destroy(); };
        /* On Android hls.js loads the files itself; the parts still pass fixPart on their way. */
        function Http(config) { this.inner = new Base(config); this.stats = this.inner.stats; }
        Http.prototype.load = function (context, config, callbacks) {
          var cb = {}, k;
          for (k in callbacks) cb[k] = callbacks[k];
          cb.onSuccess = function (res, st, ctx, net) { if (res) res.data = fixPart(p, res.data); callbacks.onSuccess(res, st, ctx, net); };
          this.inner.load(context, config, cb);
          this.stats = this.inner.stats; this.context = this.inner.context;
        };
        Http.prototype.abort = function () { this.inner.abort(); };
        Http.prototype.destroy = function () { this.inner.destroy(); };
        Http.prototype.getCacheAge = function () { return this.inner.getCacheAge ? this.inner.getCacheAge() : null; };
        Http.prototype.getResponseHeader = function (n) { return this.inner.getResponseHeader ? this.inner.getResponseHeader(n) : null; };
        var v = p.video = document.createElement('video');
        v.className = 'ltv-video ltv-shift-video'; v.setAttribute('playsinline', '');
        v.addEventListener('playing', function () { if (!p.gone) { p.started = true; emit('playing'); } });
        v.addEventListener('waiting', function () { if (!p.gone) emit('buffering'); });
        v.addEventListener('ended', function () { if (!p.gone) emit('ended'); });
        v.addEventListener('error', function () { if (!p.gone) emit('error', v.error ? 'MEDIA_ERR_' + v.error.code : 'video'); });
        /* A play() refused or lost (while hls.js set the video up again, say) is asked once more as soon as
           the video can play, unless the viewer paused it or the gate holds it (0.80.6). */
        v.addEventListener('canplay', function () { if (!p.gone && v.paused && !p.mine && !p.held) { var q = v.play(); if (q && q.catch) q.catch(function () { /* the error event reports it */ }); } });
        host.appendChild(v);
        /* The list keeps growing: hls.js treats it as live, but must not jump to its end by itself. */
        /* On Android the box answers plain requests for the recording's files (io.http), so hls.js loads them itself. */
        p.hls = new Hls({ loader: io.http ? Http : Drive, startPosition: Math.max(0, at - p.origin), liveSyncDurationCount: 1, liveMaxLatencyDurationCount: Infinity, maxBufferLength: 20, backBufferLength: 10, enableWorker: true });
        p.hls.on(Hls.Events.FRAG_BUFFERED, function (ev, d) { p.frags = (p.frags || 0) + 1; if (d && d.frag && d.frag.type === 'audio') p.afrags = (p.afrags || 0) + 1; else p.vfrags = (p.vfrags || 0) + 1; });
        p.hls.on(Hls.Events.ERROR, function (ev, d) {
          if (d && d.details) p.lastErr = d.details;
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
        if (p.live) p.gate = setInterval(function () { gate(p); }, 250);
        p.watch = setInterval(function () { unfreeze(p); }, 500);
        p.hls.attachMedia(v);
        p.hls.loadSource(uri);
      });
    });
  }
  /* A recording that is still growing: when what is loaded ahead runs down to 1.5 s, the video pauses
     by itself (with the spinner) until 8 s are loaded again. Left to run dry on the TV, a part played
     twice and then a few seconds went missing (0.80.1; hls.js in a browser does not do that, so most
     likely the TV's player). */
  var HOLD = 1.5, GO = 8;
  function ahead(v) {
    var b = v.buffered, t = v.currentTime, i;
    for (i = 0; i < b.length; i++) if (b.start(i) <= t + 0.3 && b.end(i) > t) return b.end(i) - t;
    return 0;
  }
  /* The next loaded stretch after the one that plays (a gap before it): { start, len }, or null. */
  function after(v) {
    var b = v.buffered, t = v.currentTime, i;
    for (i = 0; i < b.length; i++) if (b.start(i) > t + 0.3 && b.end(i) - b.start(i) >= 0.5) return { start: b.start(i), len: b.end(i) - b.start(i) };
    return null;
  }
  /* A gap in what is loaded (a part the recorder lost, or one track's part missing where the picture
     and the sound come apart) is not filled later: hls.js loads on after it, and steps over a gap only
     while the video plays and stalls, never while the gate holds it. So held 2 s before a gap, the
     video jumps to what is loaded after it (0.80.8; on the TV the gate waited for 8 s ahead that never
     came, with the sound parts loaded). */
  function gate(p) {
    var v = p.video, a, q, nx;
    if (p.gone || !v || !p.started || p.mine || v.seeking) return;
    a = ahead(v);
    if (!p.held && !v.paused && a < HOLD) { p.held = true; p.heldAt = Date.now(); p.holds = (p.holds || 0) + 1; v.pause(); emit('buffering'); return; }
    if (p.held && a < HOLD && Date.now() - (p.heldAt || 0) >= 2000 && (nx = after(v))) {
      p.jumps = (p.jumps || 0) + 1; p.jumped = Math.round(nx.start - v.currentTime);
      v.currentTime = nx.start + 0.1; p.heldAt = Date.now();
      return;
    }
    if (p.held && a >= GO && (room(p) >= RESERVE || Date.now() - (p.heldAt || 0) > RESERVE_WAIT)) { p.held = false; q = v.play(); if (q && q.catch) q.catch(function () { /* the error event reports it */ }); }
  }
  /* Held at the end of a growing recording, it goes on only once 20 s more are recorded after where it
     stopped, not as soon as 8 s are loaded: right at the end, every pause of the server stopped it
     again (on the TV it played at -0:00 behind the newest part, 0.80.13). A recorder slower than the
     channel never gets 20 s ahead: after 45 s held, 8 s loaded are enough, as before. */
  var RESERVE = 20, RESERVE_WAIT = 45000;
  function room(p) {
    var r = p.live && p.video ? range() : null;
    return r ? r.end - (p.origin + p.video.currentTime) : Infinity;
  }
  /* The picture can stop on one frame while the sound goes on (seen on the owner's TV, playing a slow
     channel from the recording). When no new frame is decoded while the play time moves on 1.5 s, the
     picture is restarted: a step in place first (it empties the TV's video pipeline), and if it stops
     again within 10 s, hls.js sets the video up afresh (0.80.3). */
  function frames(v) {
    var q;
    try { q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null; } catch (e) { q = null; }
    if (q && typeof q.totalVideoFrames === 'number') return q.totalVideoFrames;
    return typeof v.webkitDecodedFrameCount === 'number' ? v.webkitDecodedFrameCount : -1;
  }
  function unfreeze(p) {
    var v = p.video, f, t = Date.now();
    if (p.gone || !v || !p.started) return;
    f = frames(v);
    /* A TV whose count never moves is not judged: only one seen counting frames in this playback. */
    if (f >= 0 && p.lastF >= 0 && f > p.lastF) p.counts = true;
    if (f < 0 || !p.counts || v.paused || v.seeking || v.readyState < 3 || f !== p.lastF) { p.lastF = f; p.lastCt = v.currentTime; return; }
    if (v.currentTime - p.lastCt < 1.5) return;
    p.freezes = (p.freezes || 0) + 1;
    if (t - (p.thawAt || 0) < 10000 && p.hls) { try { p.hls.recoverMediaError(); } catch (e) { /* the next check tries again */ } }
    else v.currentTime = v.currentTime + 0.05;
    p.thawAt = t; p.lastCt = v.currentTime;
  }
  /* Why a recording has not started playing yet, for the note that says so: how far it got. */
  function startInfo() {
    var p = pl, v = p && p.video, a, nx;
    if (!p) return { step: 'none' };
    if (!p.hls) return { step: 'setup' };
    a = v ? ahead(v) : 0;
    nx = v ? after(v) : null;
    return { step: !p.frags ? 'parts' : v && v.readyState < 2 ? 'decode' : 'play', parts: p.frags || 0, sound: p.afrags || 0, pic: p.vfrags || 0, ahead: Math.round(a), state: v ? v.readyState : 0, held: !!p.held, started: !!p.started, err: p.lastErr || '',
      gap: nx ? Math.round((nx.start - v.currentTime) * 10) / 10 : 0, jumps: p.jumps || 0, picAhead: trackAhead(p, 'video'), soundAhead: trackAhead(p, 'audio') };
  }
  /* With separate sound: how far one track (hls.js's 'video' or 'audio') is loaded ahead of the play
     time, -1 when it cannot be told. The video's own loaded time is where both tracks are. */
  function trackAhead(p, kind) {
    var t, b, c = p.video ? p.video.currentTime : 0, i, end = -1;
    try { t = p.hls.bufferController.tracks[kind]; b = t && t.buffer ? t.buffer.buffered : null; } catch (e) { b = null; }
    if (!b) return -1;
    for (i = 0; i < b.length; i++) if (b.start(i) <= c + 0.3 && b.end(i) > c) end = b.end(i) - c;
    return end < 0 ? 0 : Math.round(end);
  }
  function stopPlaying() {
    var p = pl;
    pl = null;
    if (!p) return;
    p.gone = true; clearInterval(p.gate); clearInterval(p.watch); freezes += p.freezes || 0;
    try { if (p.hls) p.hls.destroy(); } catch (e) { /* gone */ }
    if (p.video) { try { p.video.pause(); p.video.removeAttribute('src'); p.video.load(); } catch (e) { /* gone */ } if (p.video.parentNode) p.video.parentNode.removeChild(p.video); }
  }
  /* Where playback is, in seconds since the recording started; -1 when nothing plays. */
  function position() { return pl && pl.video ? pl.origin + (pl.video.currentTime || 0) : -1; }
  /* The recording's start and end, in the same seconds. */
  function range() { var v = rec && full(rec) ? vid(rec) : null; return v ? { start: v.segs[0].from, end: v.from } : null; }
  /* Moves by `d` seconds within what is recorded; gives the new position, or -1. */
  function seek(d) {
    /* In a recording a seek stops 2-3 s short of the end, so a quick ▶ ▶ ▶ does not end it. */
    var r = pl && !pl.live ? { start: 0, end: length() - 2 } : range(), to;
    if (!pl || !pl.video || !r || r.end <= 1) return -1;
    to = Math.max(r.start + 1, Math.min(r.end - 1, position() + d));
    pl.video.currentTime = Math.max(0, to - pl.origin);
    return to;
  }
  /* A finished recording's length in seconds (0 until known). */
  function length() { var d = pl && pl.video ? pl.video.duration : 0; return d && isFinite(d) ? d : 0; }
  function pause() { if (pl && pl.video) { pl.mine = true; pl.held = false; pl.video.pause(); return true; } return false; }
  function resume() { if (pl && pl.video) { pl.mine = false; var q = pl.video.play(); if (q && q.catch) q.catch(function () { /* stays paused */ }); return true; } return false; }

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
      return { on: on(), drive: drive.root, why: rec.why || (none ? drive.why : ''), detail: rec.why ? rec.detail || '' : none ? drive.detail : '', seconds: r ? r.end - r.start : 0, mbps: rec.wroteMs ? rec.wrote / 1048.576 / rec.wroteMs : 0, skipped: rec.behind + (rec.lost || 0), tracks: rec.tracks.length, level: rec.vars.length > 1 ? rec.vars[rec.vi].bw : 0, best: rec.vars.length > 1 ? rec.vars[0].bw : 0, lower: rec.downs, changes: rec.downs + (rec.ups || 0), freezes: window.FrameShift.allFreezes(), miss: rec.miss || {}, lastErr: rec.lastErr || '', pace: rec.pace || 0, par: rec.par || PAR, speed: speed(rec), waiting: waiting(rec) };
    },
    /* The latest part's end: about where live is, as recorded. lag: how far the TV's player plays
       behind the newest part (it starts about three parts back). */
    live: function () { var r = range(); return r ? r.end : 0; },
    lag: function () { var r = range(); return r ? Math.min(r.end - r.start, 3 * vid(rec).target) : 0; },
    play: play, playing: function () { return !!pl; }, stopPlaying: stopPlaying,
    /* How often playback paused itself to load (the checks read it). */
    holds: function () { return pl ? pl.holds || 0 : 0; },
    startInfo: startInfo,
    /* How often the picture stopped on a frame and was restarted (this playback, and all since start). */
    freezes: function () { return pl ? pl.freezes || 0 : 0; },
    /* Gaps in what was loaded that the video jumped over (0.80.8). */
    jumps: function () { return pl ? pl.jumps || 0 : 0; },
    _gate: gate,
    allFreezes: function () { return freezes + (pl ? pl.freezes || 0 : 0); },
    /* With separate sound: the sound tracks of what plays from the recording, and which one plays. */
    /* The sound tracks of what plays from the recording ({ kind, list: [{ lang, name, codec, at }], cur }),
       or null with one; setSound(k) plays another. */
    sound: soundNow, setSound: setSound,
    _ts: { tracks: tsTracks, keep: tsKeep },
    keptParts: function () { return pl ? pl.kept || 0 : 0; },
    position: position, range: range, seek: seek, pause: pause, resume: resume,
    onChange: function (fn) { listener = fn; },
    /* For assets/recordings.js: recordings of its own (begin, finish, drop), deleting what one left
       (remove), the drive (drive), and playing a finished one (playFrom, length). */
    begin: begin, finish: finish, drop: drop, remove: remove, summary: summary, length: length, playFrom: playFrom,
    drive: function (done) { findDrive(function (why) { done(why, drive.root); }); },
    /* How full the recordings' drive is (0.80.31): done({ free, total } in bytes) or done({ why }). On Android
       the box's storage list says it for the drive itself; Tizen says it for its removable storage, so with
       more than one drive plugged in it is the largest. */
    space: function (done) {
      findDrive(function (why) {
        var fs = fsys(), si = window.tizen && tizen.systeminfo;
        if (why || !drive.root) { done({ why: why || 'no drive' }); return; }
        if (window.HomeDeckAndroid && fs) {
          fs.listStorages(function (list) {
            var s = (list || []).filter(function (x) { return x.label === drive.root; })[0];
            done(s && s.total > 0 ? { free: +s.free || 0, total: +s.total } : { why: 'not in the storage list' });
          }, function (e) { done({ why: errText(e) }); });
          return;
        }
        /* Tizen gives a list of storages each with its units, or the units themselves; a removable one, or one
           of a USB or memory card type, is the drive (0.80.32). Without an answer: done({ why }). */
        if (!si) { done({ why: 'no system info' }); return; }
        function pick(list) {
          var units = [], best = null;
          (list || []).forEach(function (x) { if (x && x.units && x.units.length) units = units.concat(x.units); else if (x) units.push(x); });
          units.forEach(function (u) {
            var removable = u.isRemovable === true || /USB|MMC|EXTERNAL|REMOVABLE/i.test(String(u.type || ''));
            if (removable && +u.capacity > 0 && (!best || +u.capacity > +best.capacity)) best = u;
          });
          return best ? { free: +best.availableCapacity || 0, total: +best.capacity } : { why: units.length ? 'no removable storage among ' + units.map(function (u) { return u.type; }).join(', ') : 'no storage listed' };
        }
        try {
          if (si.getPropertyValueArray) si.getPropertyValueArray('STORAGE', function (list) { done(pick(list)); }, function (e) { done({ why: errText(e) }); });
          else si.getPropertyValue('STORAGE', function (v) { done(pick([v])); }, function (e) { done({ why: errText(e) }); });
        } catch (e) { done({ why: errText(e) }); }
      });
    },
    io: function (dir) { var x = window.FrameUsbIo ? window.FrameUsbIo(dir) : null; if (x) { x.how = io.how; x.chunk = io.chunk; } return x; },
    kick: kick,
    stop: stop
  };
  function stop() { stopPlaying(); stopRecording(); }
}());
