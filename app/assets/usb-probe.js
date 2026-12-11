/* USB timeshift test (Settings → Live TV). Before HomeDeck records Live TV to a USB drive for
   timeshift, this finds out on the TV itself whether it can:
     1. see a USB drive,           2. write to it, and how fast,
     3. fetch a few seconds of a channel (and how fast the channel's server sends them),
     4. play what was written with the TV's player: one file, a finished list, a growing list,
     5. and what the TV's JavaScript player route (Media Source Extensions) supports.
   Everything it writes goes to <drive>/HomeDeck-probe and is deleted at the end. ES5 only. */
(function () {
  'use strict';
  var DIR = 'HomeDeck-probe';

  function fsys() { return window.tizen && window.tizen.filesystem; }
  function av() { return window.webapis && window.webapis.avplay; }
  function now() { return Date.now(); }
  function errText(e) { return e ? String(e.name || '') + (e.message ? ': ' + e.message : '') || String(e) : '?'; }
  function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
  function absolute(rel, base) {
    try { return new URL(rel, base).href; } catch (e) { /* below */ }
    var a = document.createElement('a'); a.href = base; var b = a.href.replace(/[?#].*$/, ''); a.href = /^[a-z]+:/i.test(rel) ? rel : rel.charAt(0) === '/' ? b.replace(/^([a-z]+:\/\/[^\/]+).*$/i, '$1') + rel : b.replace(/[^\/]*$/, '') + rel;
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

  /* ---------- the drive: Tizen 5.0+ file handles, or the older streams ---------- */
  var io = {
    modern: function () { var f = fsys(); return !!(f && typeof f.openFile === 'function'); },
    mkdir: function (root, done) {
      var f = fsys(), path = root + '/' + DIR;
      try {
        if (io.modern()) {
          try { if (f.pathExists && f.pathExists(path)) { done(null, path); return; } } catch (e) { /* create below */ }
          f.createDirectory(path, true, function () { done(null, path); }, function (e) { done(e); });
          return;
        }
        f.resolve(root, function (dir) {
          try { dir.createDirectory(DIR); } catch (e) { /* already there */ }
          done(null, path);
        }, function (e) { done(e); }, 'rw');
      } catch (e) { done(e); }
    },
    /* parts: Uint8Arrays written one after another into one file. */
    write: function (dir, name, parts, done) {
      var f = fsys(), i;
      try {
        if (io.modern()) {
          var h = f.openFile(dir + '/' + name, 'w');
          for (i = 0; i < parts.length; i++) h.writeData(parts[i]);
          h.close();
          done(null);
          return;
        }
        f.resolve(dir, function (d) {
          var file;
          try { file = d.createFile(name); } catch (e) { try { file = d.resolve(name); } catch (e2) { done(e2); return; } }
          file.openStream('w', function (s) {
            try { for (i = 0; i < parts.length; i++) s.writeBytes(Array.prototype.slice.call(parts[i])); s.close(); done(null); } catch (e) { done(e); }
          }, function (e) { done(e); });
        }, function (e) { done(e); }, 'rw');
      } catch (e) { done(e); }
    },
    text: function (dir, name, text, done) {
      var b = new Uint8Array(text.length), i;
      for (i = 0; i < text.length; i++) b[i] = text.charCodeAt(i) & 255;
      io.write(dir, name, [b], done);
    },
    size: function (dir, name, done) {
      var f = fsys();
      try {
        if (io.modern()) { var h = f.openFile(dir + '/' + name, 'r'), n = h.seek(0, 'END'); h.close(); done(null, n); return; }
        f.resolve(dir + '/' + name, function (file) { done(null, file.fileSize); }, function (e) { done(e); }, 'r');
      } catch (e) { done(e); }
    },
    uri: function (dir, name, done) {
      var f = fsys();
      try {
        if (io.modern() && f.toURI) { done(null, f.toURI(dir + '/' + name)); return; }
        f.resolve(dir + '/' + name, function (file) { done(null, file.toURI()); }, function (e) { done(e); }, 'r');
      } catch (e) { done(e); }
    },
    remove: function (root, done) {
      var f = fsys(), path = root + '/' + DIR;
      try {
        if (io.modern()) { f.deleteDirectory(path, true, function () { done(null); }, function (e) { done(e); }); return; }
        f.resolve(root, function (dir) { dir.deleteDirectory(dir.fullPath + '/' + DIR, true, function () { done(null); }, function (e) { done(e); }); }, function (e) { done(e); }, 'rw');
      } catch (e) { done(e); }
    }
  };

  /* ---------- the channel ---------- */
  function attr(line, name) { var m = new RegExp('[:,]' + name + '=("([^"]*)"|[^,]*)').exec(line); return m ? (m[2] !== undefined ? m[2] : m[1]) : ''; }
  function parse(text, base) {
    var lines = String(text).split(/\r?\n/), out = { master: false, variants: [], audio: [], segs: [], target: 0, key: '', map: '', byterange: false, live: true }, i, l, dur = 0, inf = null;
    for (i = 0; i < lines.length; i++) {
      l = lines[i].trim();
      if (!l) continue;
      if (l.indexOf('#EXT-X-STREAM-INF') === 0) { out.master = true; inf = l; continue; }
      if (l.indexOf('#EXT-X-MEDIA:') === 0 && /TYPE=AUDIO/.test(l) && attr(l, 'URI')) out.audio.push(attr(l, 'URI'));
      if (l.indexOf('#EXT-X-TARGETDURATION:') === 0) out.target = +l.split(':')[1] || 0;
      if (l.indexOf('#EXT-X-ENDLIST') === 0) out.live = false;
      if (l.indexOf('#EXT-X-BYTERANGE') === 0) out.byterange = true;
      if (l.indexOf('#EXT-X-KEY:') === 0) out.key = attr(l, 'METHOD') === 'NONE' ? '' : l.replace(/URI="([^"]*)"/, function (m, u) { return 'URI="' + absolute(u, base) + '"'; });
      if (l.indexOf('#EXT-X-MAP:') === 0) out.map = absolute(attr(l, 'URI'), base);
      if (l.indexOf('#EXTINF:') === 0) { dur = parseFloat(l.slice(8)) || 0; continue; }
      if (l.charAt(0) === '#') continue;
      if (inf) { out.variants.push({ url: absolute(l, base), bw: +attr(inf, 'BANDWIDTH') || 0, codecs: attr(inf, 'CODECS'), res: attr(inf, 'RESOLUTION') }); inf = null; }
      else out.segs.push({ url: absolute(l, base), dur: dur });
    }
    return out;
  }

  /* ---------- the TV's player ---------- */
  function loadWebapis(done) {
    if (av() || !window.tizen) { done(); return; }
    var s = document.createElement('script'), fin = false;
    function finish() { if (!fin) { fin = true; done(); } }
    s.onload = finish; s.onerror = finish; setTimeout(finish, 4000);
    s.src = '$WEBAPIS/webapis/webapis.js';
    document.head.appendChild(s);
  }
  var object = null;
  function avReset() { var a = av(); try { a.stop(); } catch (e) { /* idle */ } try { a.close(); } catch (e) { /* idle */ } }
  /* Plays uri; resolves with how far it got (ms) after `ms`, or why it could not start.
     during(t) runs once it plays, with t the time since it started. */
  function avTry(uri, ms, during, done) {
    var a = av(), over = false, started = 0, timer, tick, t0 = 0, best = 0;
    function end(r) {
      if (over) return; over = true; clearTimeout(timer); clearInterval(tick);
      avReset();
      done(r);
    }
    if (!object) { object = document.createElement('object'); object.setAttribute('type', 'application/avplayer'); object.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(object); }
    avReset();
    timer = setTimeout(function () { end({ ok: false, why: started ? 'stopped at ' + (best / 1000).toFixed(1) + ' s' : 'no start in time', at: best }); }, ms + 15000);
    try {
      a.open(uri);
      try { a.setDisplayRect(1440, 810, 480, 270); } catch (e) { /* older TVs */ }
      a.setListener({
        onerror: function (e) { end({ ok: false, why: 'error ' + String(e && (e.name || e) || ''), at: best }); },
        onstreamcompleted: function () { end({ ok: true, why: 'played to the end', at: best, completed: true }); }
      });
      a.prepareAsync(function () {
        try { a.play(); } catch (e) { end({ ok: false, why: errText(e) }); return; }
        started = now();
        try { t0 = a.getCurrentTime() || 0; } catch (e) { t0 = 0; }
        tick = setInterval(function () {
          var t = 0;
          try { t = a.getCurrentTime() || 0; } catch (e) { /* not yet */ }
          if (t > best) best = t;
          if (during) during(now() - started);
          if (now() - started >= ms) end({ ok: best - t0 > 1000, why: '', at: best });
        }, 250);
      }, function (e) { end({ ok: false, why: 'prepare: ' + errText(e) }); });
    } catch (e) { end({ ok: false, why: errText(e) }); }
  }

  /* ---------- the test ---------- */
  var run = null;
  function step(id, label) { var s = { id: id, label: label, state: 'wait', detail: '' }; run.steps.push(s); return s; }
  function set(s, state, detail) { s.state = state; s.detail = detail || ''; if (run.on) run.on(run); }

  function start(channel, on) {
    var me = run = { steps: [], done: false, on: on, channel: channel ? channel.name : '', cancelled: false }, root = '', dir = '', media = null, parts = [], firstDur = 0, ext = '.ts';
    var sDrive = step('drive', 'USB drive'), sWrite = step('write', 'Write to the drive'), sFetch = step('fetch', 'Fetch a few seconds of the channel'),
      sFile = step('file', 'Play one recorded file'), sVod = step('vod', 'Play a finished recorded list'), sLive = step('live', 'Play a recorded list while it grows'),
      sMse = step('mse', 'JavaScript player (Media Source)'), sClean = step('clean', 'Clean up');
    function alive() { return run === me && !me.cancelled; }
    /* Back during the test: the player stops and the folder goes at once. */
    me.stop = function () { me.cancelled = true; if (av()) avReset(); if (root) io.remove(root, function () { /* best effort */ }); };
    function finish() {
      if (!root) { set(sClean, 'skip'); me.done = true; if (me.on) me.on(me); return; }
      set(sClean, 'busy');
      io.remove(root, function (e) { set(sClean, e ? 'fail' : 'ok', e ? errText(e) : DIR + ' deleted'); me.done = true; if (me.on) me.on(me); });
    }
    function skipRest(from) { var go = false; me.steps.forEach(function (s) { if (s === from) go = true; if (go && s !== sMse && s !== sClean && s.state === 'wait') s.state = 'skip'; }); }

    if (!fsys()) { set(sDrive, 'fail', 'No tizen.filesystem: not on a Samsung TV'); skipRest(sWrite); mse(); return me; }
    set(sDrive, 'busy');
    try {
      fsys().listStorages(function (list) {
        if (!alive()) return;
        var seen = (list || []).map(function (s) { return s.label + ' (' + s.type + ', ' + s.state + ')'; }), drive = null;
        (list || []).forEach(function (s) { if (!drive && s.type === 'EXTERNAL' && s.state === 'MOUNTED') drive = s; });
        if (!drive) { set(sDrive, 'fail', 'No USB drive mounted. Seen: ' + (seen.join(', ') || 'none')); skipRest(sWrite); mse(); return; }
        root = drive.label;
        set(sDrive, 'ok', drive.label + (io.modern() ? ' · file API 5.0+' : ' · older file API'));
        write();
      }, function (e) { set(sDrive, 'fail', errText(e)); skipRest(sWrite); mse(); });
    } catch (e) { set(sDrive, 'fail', errText(e)); skipRest(sWrite); mse(); }

    function write() {
      set(sWrite, 'busy');
      io.mkdir(root, function (e, d) {
        if (!alive()) return;
        if (e) { root = ''; set(sWrite, 'fail', 'folder: ' + errText(e)); skipRest(sFetch); mse(); return; }
        dir = d;
        var chunk = new Uint8Array(512 * 1024), list = [], i, t = now();
        for (i = 0; i < chunk.length; i++) chunk[i] = i & 255;
        for (i = 0; i < 8; i++) list.push(chunk);
        io.write(dir, 'speed.bin', list, function (e2) {
          if (!alive()) return;
          var ms = Math.max(1, now() - t);
          if (e2) { set(sWrite, 'fail', errText(e2)); skipRest(sFetch); mse(); return; }
          io.size(dir, 'speed.bin', function (e3, n) {
            var speed = 4 / (ms / 1000);
            set(sWrite, n === 4194304 ? 'ok' : 'fail', mb(4194304) + ' in ' + (ms / 1000).toFixed(1) + ' s = ' + speed.toFixed(1) + ' MB/s' + (e3 ? ' · size not read: ' + errText(e3) : n !== 4194304 ? ' · read back ' + n + ' bytes' : '') + ' (a 5 Mb/s channel needs 0.6 MB/s)');
            fetch();
          });
        });
      });
    }

    function fetch() {
      if (!channel || !channel.url) { set(sFetch, 'fail', 'No channel to try: play one in Live TV first'); skipRest(sFile); mse(); return; }
      set(sFetch, 'busy', channel.name);
      get(channel.url, '', 15000, function (e, text, at) {
        if (!alive()) return;
        if (e) { set(sFetch, 'fail', channel.name + ': ' + e); skipRest(sFile); mse(); return; }
        if (!/^\s*#EXTM3U/.test(text)) { set(sFetch, 'fail', channel.name + ': not an HLS stream (timeshift would need HLS)'); skipRest(sFile); mse(); return; }
        var p = parse(text, at), v;
        if (p.master) {
          v = p.variants.sort(function (a, b) { return b.bw - a.bw; })[0];
          if (!v) { set(sFetch, 'fail', 'master list without streams'); skipRest(sFile); mse(); return; }
          me.codecs = v.codecs; me.res = v.res; me.altAudio = p.audio.length;
          get(v.url, '', 15000, function (e2, t2, at2) { if (!alive()) return; if (e2) { set(sFetch, 'fail', 'stream list: ' + e2); skipRest(sFile); mse(); return; } segments(parse(t2, at2)); });
        } else segments(p);
      });
    }
    function segments(p) {
      media = p;
      if (p.byterange) { set(sFetch, 'fail', 'byte-range segments (not handled)'); skipRest(sFile); mse(); return; }
      var take = p.segs.slice(-3), t = now(), got = 0, bytes = 0, secs = 0;
      if (!take.length) { set(sFetch, 'fail', 'no segments in the list'); skipRest(sFile); mse(); return; }
      ext = (/\.(ts|aac|m4s|mp4|m4v|m4a)(\?|$)/i.exec(take[0].url) || [0, 'ts'])[1].toLowerCase();
      ext = '.' + ext;
      firstDur = take[0].dur;
      function next() {
        if (!alive()) return;
        if (got === take.length) {
          var ms = Math.max(1, now() - t), rate = secs / (ms / 1000);
          set(sFetch, 'ok', channel.name + ': ' + take.length + ' parts, ' + secs.toFixed(1) + ' s, ' + mb(bytes) + ' in ' + (ms / 1000).toFixed(1) + ' s (' + rate.toFixed(1) + '× real time)'
            + (me.res ? ' · ' + me.res : '') + (me.codecs ? ' · ' + me.codecs : '') + (p.map ? ' · fMP4' : '') + (p.key ? ' · encrypted' : '') + (me.altAudio ? ' · ' + me.altAudio + ' separate sound lists' : ''));
          store();
          return;
        }
        get(take[got].url, 'arraybuffer', 30000, function (e, buf) {
          if (!alive()) return;
          if (e) { set(sFetch, 'fail', 'part ' + (got + 1) + ': ' + e); skipRest(sFile); mse(); return; }
          parts.push(new Uint8Array(buf)); bytes += buf.byteLength; secs += take[got].dur; got++;
          set(sFetch, 'busy', channel.name + ': ' + got + ' of ' + take.length);
          next();
        });
      }
      media.take = take;
      if (p.map) get(p.map, 'arraybuffer', 15000, function (e, buf) { if (!alive()) return; if (e) { set(sFetch, 'fail', 'init part: ' + e); skipRest(sFile); mse(); return; } media.init = new Uint8Array(buf); next(); });
      else next();
    }
    function playlist(n, end) {
      var out = ['#EXTM3U', '#EXT-X-VERSION:' + (media.map ? 6 : 3), '#EXT-X-TARGETDURATION:' + Math.ceil(media.target || 10), '#EXT-X-MEDIA-SEQUENCE:0'], i;
      if (media.map) out.push('#EXT-X-MAP:URI="init.mp4"');
      if (media.key) out.push(media.key);
      for (i = 0; i < n; i++) out.push('#EXTINF:' + media.take[i].dur.toFixed(3) + ',', 'seg' + i + ext);
      if (end) out.push('#EXT-X-ENDLIST');
      return out.join('\n') + '\n';
    }
    function store() {
      var i = 0, names = [];
      function one() {
        if (!alive()) return;
        if (i < parts.length) { names.push('seg' + i + ext); io.write(dir, 'seg' + i + ext, [parts[i]], function (e) { if (e) { set(sFile, 'fail', 'write part: ' + errText(e)); skipRest(sVod); mse(); return; } i++; one(); }); return; }
        var all = media.init ? [media.init].concat(parts) : parts;
        io.write(dir, 'all' + (media.map ? '.mp4' : ext), all, function (e) {
          if (e) { set(sFile, 'fail', 'write: ' + errText(e)); skipRest(sVod); mse(); return; }
          var after = function () { io.text(dir, 'vod.m3u8', playlist(parts.length, true), function () { io.text(dir, 'live.m3u8', playlist(1, false), function () { loadWebapis(playFile); }); }); };
          if (media.init) io.write(dir, 'init.mp4', [media.init], after); else after();
        });
      }
      one();
    }
    /* Each play is tried with the file URI and, if that fails, the plain path. */
    function tryBoth(name, ms, during, done, before) {
      io.uri(dir, name, function (e, uri) {
        if (e) { done({ ok: false, why: 'no address: ' + errText(e) }); return; }
        function attempt(u, then) { if (before) before(function () { avTry(u, ms, during, then); }); else avTry(u, ms, during, then); }
        attempt(uri, function (r) {
          if (!alive()) return;
          if (r.ok || !/^file:\/\//.test(uri)) { r.uri = uri; done(r); return; }
          var path = uri.replace(/^file:\/\//, '');
          attempt(path, function (r2) { r2.uri = path; r2.first = r.why; done(r2); });
        });
      });
    }
    function result(s, r) { set(s, r.ok ? 'ok' : 'fail', (r.ok ? 'played ' + (r.at / 1000).toFixed(1) + ' s' : r.why) + (r.first ? ' (as file:// first: ' + r.first + ')' : '') + (r.uri ? ' · ' + r.uri : '')); }
    function playFile() {
      if (!alive()) return;
      if (!av()) { set(sFile, 'fail', 'No webapis.avplay'); skipRest(sVod); mse(); return; }
      set(sFile, 'busy');
      tryBoth('all' + (media.map ? '.mp4' : ext), 4000, null, function (r) { if (!alive()) return; result(sFile, r); playVod(); });
    }
    function playVod() {
      set(sVod, 'busy');
      tryBoth('vod.m3u8', 4000, null, function (r) { if (!alive()) return; result(sVod, r); playLive(); });
    }
    /* Starts with one part listed; the other two are added while it plays. It passes when it plays on
       past the first part. */
    function playLive() {
      var added = 0, total = 0, i;
      for (i = 0; i < media.take.length; i++) total += media.take[i].dur;
      set(sLive, 'busy');
      tryBoth('live.m3u8', Math.round((firstDur + 4) * 1000), function (t) {
        var want = t > 3000 ? 3 : t > 1000 ? 2 : 1;
        if (want > added && want <= parts.length) { added = want; io.text(dir, 'live.m3u8', playlist(want, false), function () { /* written */ }); }
      }, function (r) {
        if (!alive()) return;
        var past = r.at > firstDur * 1000 + 500;
        set(sLive, past ? 'ok' : 'fail', (past ? 'played on past the first part: ' : 'stopped within the first part: ') + (r.at / 1000).toFixed(1) + ' s of ' + total.toFixed(1) + ' s (first part ' + firstDur.toFixed(1) + ' s)' + (r.why ? ' · ' + r.why : '') + (r.uri ? ' · ' + r.uri : ''));
        mse();
      }, function (go) { added = 1; io.text(dir, 'live.m3u8', playlist(1, false), function () { go(); }); });
    }
    function mse() {
      if (!alive()) return;
      var MS = window.MediaSource || window.WebKitMediaSource, types = ['video/mp4; codecs="avc1.640028,mp4a.40.2"', 'video/mp4; codecs="hev1.1.6.L120.90"', 'audio/mp4; codecs="mp4a.40.2"', 'audio/mp4; codecs="ac-3"', 'audio/mp4; codecs="ec-3"', 'audio/mpeg'], ok;
      if (me.codecs && types.indexOf('video/mp4; codecs="' + me.codecs + '"') < 0) types.unshift('video/mp4; codecs="' + me.codecs + '"');
      if (!MS) { set(sMse, 'fail', 'No MediaSource'); finish(); return; }
      ok = types.map(function (t) { var y = false; try { y = MS.isTypeSupported(t); } catch (e) { y = false; } return (y ? '✓ ' : '✗ ') + t.replace(/^(video|audio)\/mp4; codecs=/, '').replace(/"/g, ''); });
      set(sMse, 'ok', ok.join(' · '));
      finish();
    }
    return me;
  }

  window.FrameUsbProbe = {
    start: start,
    cancel: function () { if (run && run.stop && !run.done) run.stop(); },
    current: function () { return run; },
    _parse: parse
  };
}());
