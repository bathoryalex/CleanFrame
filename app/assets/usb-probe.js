/* USB timeshift test (Settings → Live TV). Before HomeDeck records Live TV to a USB drive for
   timeshift, this finds out on the TV itself whether it can:
     1. see a USB drive,           2. write to it, and how fast,
     3. fetch a few seconds of a channel (and how fast the channel's server sends them),
     4. play what was written with the TV's player: one file (with a jump in it), and one file that
        grows while it plays (the TV's player does not play lists from a drive: 0.77.2 found that),
     5. play it with hls.js in a video element, reading the parts from the drive, with a jump,
     6. and list what the TV's JavaScript player route (Media Source Extensions) supports.
   Everything it writes goes to <drive>/HomeDeck-probe and is deleted at the end. ES5 only. */
(function () {
  'use strict';
  var DIR = 'HomeDeck-probe';

  function fsys() { return window.tizen && window.tizen.filesystem; }
  function av() { return window.webapis && window.webapis.avplay; }
  function now() { return Date.now(); }
  function errText(e) { return e ? String(e.name || '') + (e.message ? ': ' + e.message : '') || String(e) : '?'; }
  function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }
  function kb(n) { return n >= 1048576 ? n / 1048576 + 'M' : n / 1024 + 'K'; }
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
    /* How writing works on this TV, found by the write step: 'data' (FileHandle.writeData), 'async'
       (FileHandle.writeDataNonBlocking), 'blob' (FileHandle.writeBlob) or 'old' (FileStream.writeBytes),
       in pieces of `chunk` bytes. */
    how: '', chunk: 65536,
    pieces: function (parts, size) {
      var out = [], i, at;
      for (i = 0; i < parts.length; i++) for (at = 0; at < parts[i].length; at += size) out.push(parts[i].subarray(at, Math.min(parts[i].length, at + size)));
      return out;
    },
    /* parts: Uint8Arrays written one after another into one file. */
    write: function (dir, name, parts, done, how, chunk, mode) {
      var f = fsys(), i, list;
      mode = mode || 'w';
      how = how || io.how || (io.modern() ? 'data' : 'old');
      list = io.pieces(parts, chunk || io.chunk);
      try {
        if (how === 'async') {
          var ha = f.openFile(dir + '/' + name, mode), n = 0;
          var next = function () {
            if (n >= list.length) { try { ha.close(); done(null); } catch (e) { done(e); } return; }
            ha.writeDataNonBlocking(list[n++], next, function (e) { try { ha.close(); } catch (e2) { /* gone */ } done(e); });
          };
          next();
          return;
        }
        if (how !== 'old') {
          var h = f.openFile(dir + '/' + name, mode), err = null;
          try { for (i = 0; i < list.length; i++) { if (how === 'blob') h.writeBlob(new Blob([list[i]])); else h.writeData(list[i]); } }
          catch (e) { err = e; }
          try { h.close(); } catch (e) { err = err || e; }
          done(err);
          return;
        }
        f.resolve(dir, function (d) {
          var file;
          try { file = mode === 'a' ? d.resolve(name) : d.createFile(name); } catch (e) { try { file = d.resolve(name); } catch (e2) { done(e2); return; } }
          file.openStream(mode, function (s) {
            var err = null;
            try { for (i = 0; i < list.length; i++) s.writeBytes(Array.prototype.slice.call(list[i])); } catch (e) { err = e; }
            try { s.close(); } catch (e) { err = err || e; }
            done(err);
          }, function (e) { done(e); });
        }, function (e) { done(e); }, 'rw');
      } catch (e) { done(e); }
    },
    /* Adds to the end of a file, the way that worked for writing. */
    append: function (dir, name, parts, done) { io.write(dir, name, parts, done, io.how === 'blob' || io.how === 'async' ? 'data' : null, null, 'a'); },
    /* A whole file as a Uint8Array, without holding up the screen where the TV can. */
    read: function (path, done) {
      var f = fsys();
      try {
        if (io.modern()) {
          var h = f.openFile(path, 'r');
          if (h.readDataNonBlocking) { h.readDataNonBlocking(function (d) { try { h.close(); } catch (e) { /* read */ } done(null, d); }, function (e) { try { h.close(); } catch (e2) { /* gone */ } done(e); }); return; }
          var d = h.readData(); h.close(); done(null, d); return;
        }
        f.resolve(path, function (file) {
          file.openStream('r', function (s) { var b; try { b = s.readBytes(file.fileSize); s.close(); done(null, new Uint8Array(b)); } catch (e) { done(e); } }, function (e) { done(e); });
        }, function (e) { done(e); }, 'r');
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
  /* hls.js (Apache-2.0, assets/lib) is loaded only when the test needs it. */
  function loadHls(done) {
    if (window.Hls) { done(window.Hls); return; }
    var s = document.createElement('script'), fin = false;
    function finish() { if (!fin) { fin = true; done(window.Hls || null); } }
    s.onload = finish; s.onerror = finish; setTimeout(finish, 10000);
    s.src = 'assets/lib/hls.light.min.js';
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
    var me = run = { steps: [], done: false, on: on, channel: channel ? channel.name : '', cancelled: false }, root = '', dir = '', drives = [], media = null, parts = [], firstDur = 0, ext = '.ts';
    var sDrive = step('drive', 'USB drive'), sWrite = step('write', 'Write to the drive'), sFetch = step('fetch', 'Fetch a few seconds of the channel'),
      sFile = step('file', 'Play a recorded file and jump in it'), sGrow = step('grow', 'Play a recorded file while it grows'), sHls = step('hls', 'JavaScript player, from the drive'),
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
        var seen = (list || []).map(function (s) { return s.label + ' (' + s.type + ', ' + s.state + ')'; });
        drives = (list || []).filter(function (s) { return s.type === 'EXTERNAL' && s.state === 'MOUNTED'; }).map(function (s) { return s.label; });
        if (!drives.length) { set(sDrive, 'fail', 'No USB drive mounted. Seen: ' + (seen.join(', ') || 'none')); skipRest(sWrite); mse(); return; }
        set(sDrive, 'ok', drives.join(', ') + (io.modern() ? ' · file API 5.0+' : ' · older file API') + (fsys().resolve ? ' · older API too' : ''));
        space(function (text) { if (text) set(sDrive, 'ok', sDrive.detail + ' · ' + text); write(); });
      }, function (e) { set(sDrive, 'fail', errText(e)); skipRest(sWrite); mse(); });
    } catch (e) { set(sDrive, 'fail', errText(e)); skipRest(sWrite); mse(); }

    /* Free space on removable storage, as the TV reports it (tizen.systeminfo). */
    function space(done) {
      var fin = false, t = setTimeout(function () { end(''); }, 3000);
      function end(x) { if (!fin) { fin = true; clearTimeout(t); done(x); } }
      try {
        tizen.systeminfo.getPropertyValueArray('STORAGE', function (units) {
          end((units || []).filter(function (u) { return u.isRemovable; }).map(function (u) { return u.type + ' ' + (u.availableCapacity / 1e9).toFixed(1) + ' of ' + (u.capacity / 1e9).toFixed(1) + ' GB free'; }).join(', '));
        }, function () { end(''); });
      } catch (e) { end(''); }
    }
    /* Every mounted USB partition in turn, until one takes a folder and a file. What each said is kept. */
    function write() {
      var tried = [], k = 0;
      set(sWrite, 'busy');
      function next() {
        if (!alive()) return;
        if (k >= drives.length) { own(tried); return; }
        var label = drives[k++];
        io.mkdir(label, function (e, d) {
          if (!alive()) return;
          if (e) { tried.push(label + ': folder ✗ ' + errText(e)); next(); return; }
          root = label; dir = d;
          ways(function (found, notes) {
            if (!alive()) return;
            if (!found) { tried.push(label + ': ' + notes.join(' · ')); io.remove(label, function () { root = ''; dir = ''; next(); }); return; }
            speed(found, tried.concat([label + ': ' + notes.join(' · ')]));
          });
        });
      }
      next();
    }
    /* Nothing on the drive took a file: does writing work at all, in the app's own storage? */
    function own(tried) {
      io.mkdir('wgt-private', function (e, d) {
        if (!alive()) return;
        if (e) { set(sWrite, 'fail', tried.join(' | ') + ' | app storage: folder ✗ ' + errText(e)); skipRest(sFetch); mse(); return; }
        io.write(d, 'w.bin', [new Uint8Array(16384)], function (e2) {
          io.remove('wgt-private', function () {
            if (!alive()) return;
            set(sWrite, 'fail', tried.join(' | ') + ' | app storage: ' + (e2 ? '✗ ' + errText(e2) : '✓ writes, so the drive refuses'));
            skipRest(sFetch); mse();
          });
        }, 'data', 16384);
      });
    }
    /* 4 MB the way that worked best: fast enough for a channel? */
    function speed(found, notes) {
      io.how = found.how; io.chunk = found.size;
      var chunk = new Uint8Array(1048576), i, t = now();
      for (i = 0; i < chunk.length; i++) chunk[i] = i & 255;
      io.write(dir, 'speed.bin', [chunk, chunk, chunk, chunk], function (e2) {
        if (!alive()) return;
        var ms = Math.max(1, now() - t), say = notes.join(' | ') + ' → ' + root + ', ' + found.how + ' ' + kb(found.size) + ': ';
        if (e2) { set(sWrite, 'fail', say + '4 MB ✗ ' + errText(e2)); skipRest(sFetch); mse(); return; }
        io.size(dir, 'speed.bin', function (e3, n) {
          set(sWrite, n === 4194304 ? 'ok' : 'fail', say + mb(4194304) + ' in ' + (ms / 1000).toFixed(1) + ' s = ' + (4 / (ms / 1000)).toFixed(1) + ' MB/s' + (e3 ? ' · size not read: ' + errText(e3) : n !== 4194304 ? ' · read back ' + n + ' bytes' : '') + ' (a 5 Mb/s channel needs 0.6 MB/s)');
          fetch();
        });
      });
    }
    /* Each way of writing, in growing pieces, 256 KB to 1 MB per try: which work, and how fast. The
       fastest that works is used from then on. */
    function ways(done) {
      var tries = [['data', 1024], ['data', 16384], ['data', 65536], ['data', 262144], ['data', 524288], ['async', 65536], ['async', 524288], ['blob', 65536], ['blob', 1048576]], notes = [], fails = [], best = null, k = 0;
      if (!io.modern()) tries = [];
      if (fsys().resolve) tries.push(['old', 16384], ['old', 65536]);
      function one() {
        if (!alive()) return;
        if (k >= tries.length) {
          /* Nothing worked: each error once, with the ways that got it. */
          if (!best && fails.length === tries.length) {
            var by = {}, order = [];
            fails.forEach(function (f) { if (!by[f.why]) { by[f.why] = []; order.push(f.why); } if (by[f.why].indexOf(f.how) < 0) by[f.why].push(f.how); });
            notes = order.length === 1 ? ['all ' + tries.length + ' ways ✗ ' + order[0]] : order.map(function (w) { return by[w].join('/') + ' ✗ ' + w; });
          }
          done(best, notes);
          return;
        }
        var how = tries[k][0], size = tries[k][1], total = Math.min(1048576, Math.max(262144, size * 4)), name = 'w_' + how + '_' + size + '.bin', t = now();
        set(sWrite, 'busy', notes.join(' · ') + (notes.length ? ' · ' : '') + how + ' ' + kb(size) + '…');
        k++;
        io.write(dir, name, [new Uint8Array(total)], function (e) {
          var ms = Math.max(1, now() - t);
          if (e) { notes.push(how + ' ' + kb(size) + ' ✗ ' + errText(e)); fails.push({ how: how, why: errText(e) }); one(); return; }
          io.size(dir, name, function (e2, n) {
            var rate = total / 1048576 / (ms / 1000);
            if (e2 || n !== total) { notes.push(how + ' ' + kb(size) + ' ✗ ' + (e2 ? errText(e2) : 'wrote ' + n + ' of ' + total)); fails.push({ how: how, why: e2 ? errText(e2) : 'short file' }); one(); return; }
            notes.push(how + ' ' + kb(size) + ' ✓ ' + rate.toFixed(1) + ' MB/s');
            if (!best || rate > best.rate) best = { how: how, size: size, rate: rate };
            one();
          });
        }, how, size);
      }
      one();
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
      var i = 0;
      function one() {
        if (!alive()) return;
        if (i < parts.length) { io.write(dir, 'seg' + i + ext, [parts[i]], function (e) { if (e) { set(sFile, 'fail', 'write part: ' + errText(e)); skipRest(sGrow); mse(); return; } i++; one(); }); return; }
        var all = media.init ? [media.init].concat(parts) : parts;
        io.write(dir, 'all' + (media.map ? '.mp4' : ext), all, function (e) {
          if (e) { set(sFile, 'fail', 'write: ' + errText(e)); skipRest(sGrow); mse(); return; }
          var after = function () { io.text(dir, 'vod.m3u8', playlist(parts.length, true), function () { loadWebapis(playFile); }); };
          if (media.init) io.write(dir, 'init.mp4', [media.init], after); else after();
        });
      }
      one();
    }
    function total() { var t = 0, i; for (i = 0; i < media.take.length; i++) t += media.take[i].dur; return t; }
    /* Each play is tried with the file URI and, if that fails, the plain path; once one form has
       played, the later steps use that form. */
    var form = '';
    function address(name, done) {
      io.uri(dir, name, function (e, uri) {
        if (e) { done(e); return; }
        done(null, form === 'path' ? uri.replace(/^file:\/\//, '') : uri);
      });
    }
    function tryBoth(name, ms, during, done) {
      address(name, function (e, uri) {
        if (e) { done({ ok: false, why: 'no address: ' + errText(e) }); return; }
        avTry(uri, ms, during, function (r) {
          if (!alive()) return;
          if (r.ok || !/^file:\/\//.test(uri)) { r.uri = uri; if (r.ok && !form) form = /^file:/.test(uri) ? 'uri' : 'path'; done(r); return; }
          var path = uri.replace(/^file:\/\//, '');
          avTry(path, ms, during, function (r2) { r2.uri = path; r2.first = r.why; if (r2.ok) form = 'path'; done(r2); });
        });
      });
    }
    /* The TV's player plays the recording as one file; past 1.5 s it jumps 4 s before the end. */
    function playFile() {
      if (!alive()) return;
      if (!av()) { set(sFile, 'fail', 'No webapis.avplay'); skipRest(sGrow); mse(); return; }
      set(sFile, 'busy');
      var all = total(), to = Math.max(0, all - 4) * 1000, jumped = 0, said = '';
      tryBoth('all' + (media.map ? '.mp4' : ext), 6000, function (t) {
        if (jumped || t < 1500) return;
        jumped = now();
        try { av().seekTo(to, function () { said = 'jump ✓'; }, function (e) { said = 'jump ✗ ' + errText(e); }); } catch (e) { said = 'jump ✗ ' + errText(e); }
      }, function (r) {
        if (!alive()) return;
        var reached = r.at >= to;
        set(sFile, r.ok && reached ? 'ok' : 'fail', (r.ok || r.at ? 'played to ' + (r.at / 1000).toFixed(1) + ' s' : r.why)
          + (jumped ? ' · jumped to ' + (to / 1000).toFixed(1) + ' s of ' + all.toFixed(1) + ' s: ' + (reached ? 'got there' : 'did not get there') + (said ? ' (' + said + ')' : '') : '')
          + (r.ok && r.why ? ' · ' + r.why : '') + (r.first ? ' (as file:// first: ' + r.first + ')' : '') + (r.uri ? ' · ' + r.uri : ''));
        playGrow();
      });
    }
    /* A file that starts with the first part and gets the other two added while it plays: passes
       when it plays on past the first part. */
    function playGrow() {
      if (!alive()) return;
      set(sGrow, 'busy');
      var name = 'grow' + (media.map ? '.mp4' : ext), added = 1, busy = false;
      io.write(dir, name, media.init ? [media.init, parts[0]] : [parts[0]], function (e) {
        if (!alive()) return;
        if (e) { set(sGrow, 'fail', 'write: ' + errText(e)); playHls(); return; }
        tryBoth(name, Math.round((firstDur + 5) * 1000), function (t) {
          var want = t > 2500 ? 3 : t > 1000 ? 2 : 1;
          if (busy || want <= added || want > parts.length) return;
          busy = true;
          io.append(dir, name, [parts[added]], function (e2) { busy = false; if (!e2) added++; else added = 99; });
        }, function (r) {
          if (!alive()) return;
          var past = r.at > firstDur * 1000 + 500;
          set(sGrow, past ? 'ok' : 'fail', (past ? 'played on past the first part: ' : 'stopped within the first part: ') + (r.at / 1000).toFixed(1) + ' s of ' + total().toFixed(1) + ' s (first part ' + firstDur.toFixed(1) + ' s, ' + Math.min(added, parts.length) + ' parts written)' + (r.why ? ' · ' + r.why : '') + (r.uri ? ' · ' + r.uri : ''));
          playHls();
        });
      });
    }
    /* hls.js in a hidden video element, reading the list and the parts from the drive: it plays,
       then jumps 4 s before the end. Also: can the page read the drive with plain requests? */
    function playHls() {
      if (!alive()) return;
      set(sHls, 'busy', 'loading hls.js');
      loadHls(function (Hls) {
        if (!alive()) return;
        if (!Hls) { set(sHls, 'fail', 'hls.js did not load'); mse(); return; }
        if (!Hls.isSupported()) { set(sHls, 'fail', 'hls.js ' + Hls.version + ': not supported here'); mse(); return; }
        io.uri(dir, 'vod.m3u8', function (e, uri) {
          if (!alive()) return;
          if (e) { set(sHls, 'fail', 'no address: ' + errText(e)); mse(); return; }
          var base = uri.replace(/vod\.m3u8$/, ''), xhr = '?';
          get(uri, '', 3000, function (e2, text) {
            xhr = !e2 && /#EXTM3U/.test(text || '') ? '✓' : '✗ ' + (e2 || 'empty');
            hlsRun(Hls, uri, base, function (out, ok) { if (!alive()) return; set(sHls, ok ? 'ok' : 'fail', 'hls.js ' + Hls.version + ': ' + out + ' · plain request to the drive ' + xhr); mse(); });
          });
        });
      });
    }
    function hlsRun(Hls, uri, base, done) {
      var Base = Hls.DefaultConfig.loader, video = document.createElement('video'), hls, t0 = now(), started = 0, startAt = 0, to = Math.max(0, total() - 4), jumped = 0, fin = false, tick, timer, reads = 0, readMs = 0;
      /* Addresses under the probe folder are read with the file API; anything else as usual. */
      function Drive(config) { this.inner = new Base(config); this.stats = this.inner.stats; this.gone = false; }
      Drive.prototype.load = function (context, config, callbacks) {
        var me2 = this, url = context.url, st = this.stats, t = now();
        if (url.indexOf(base) !== 0) { this.inner.load(context, config, callbacks); return; }
        st.loading.start = performance.now();
        io.read(dir + '/' + url.slice(base.length).replace(/[?#].*$/, ''), function (e, bytes) {
          if (me2.gone) return;
          reads++; readMs += now() - t;
          if (e) { callbacks.onError({ code: 404, text: errText(e) }, context, null, st); return; }
          var data;
          if (context.responseType === 'arraybuffer') data = bytes.buffer.byteLength === bytes.length ? bytes.buffer : bytes.slice(0).buffer;
          else { data = ''; for (var i = 0; i < bytes.length; i++) data += String.fromCharCode(bytes[i]); }
          st.loading.first = st.loading.end = performance.now();
          st.loaded = st.total = bytes.length;
          st.bwEstimate = st.total * 8000 / Math.max(1, st.loading.end - st.loading.start);
          callbacks.onSuccess({ url: url, data: data, code: 200 }, st, context, null);
        });
      };
      Drive.prototype.abort = function () { this.gone = true; this.stats.aborted = true; this.inner.abort(); };
      Drive.prototype.destroy = function () { this.gone = true; this.inner.destroy(); };
      function end(out, ok) {
        if (fin) return; fin = true; clearInterval(tick); clearTimeout(timer);
        var q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : null;
        try { hls.destroy(); } catch (e) { /* gone */ }
        try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* gone */ }
        if (video.parentNode) video.parentNode.removeChild(video);
        done(out + (q ? ' · dropped ' + q.droppedVideoFrames + ' of ' + q.totalVideoFrames + ' frames' : '') + ' · ' + reads + ' reads, ' + Math.round(readMs / Math.max(1, reads)) + ' ms each', ok);
      }
      video.muted = true;
      video.style.cssText = 'position:fixed;right:0;bottom:0;width:320px;height:180px;opacity:0.01';
      document.body.appendChild(video);
      try { hls = new Hls({ loader: Drive, maxBufferLength: 10 }); } catch (e) { done('could not start: ' + errText(e), false); return; }
      hls.on(Hls.Events.ERROR, function (ev, d) { if (d && d.fatal) end('error: ' + d.type + ' ' + d.details + (d.reason ? ' (' + d.reason + ')' : '') + (d.response && d.response.text ? ' (' + d.response.text + ')' : ''), false); });
      hls.on(Hls.Events.MANIFEST_PARSED, function () { var p = video.play(); if (p && p.catch) p.catch(function () { /* muted: allowed */ }); });
      hls.attachMedia(video);
      hls.loadSource(uri);
      tick = setInterval(function () {
        if (!alive()) { end('stopped', false); return; }
        var c = video.currentTime || 0;
        if (!started && c > 0.2) { started = now(); startAt = c; }
        if (started && !jumped && c > startAt + 1.5) { jumped = c; video.currentTime = to; }
        if (jumped && c > to + 1) end('started in ' + ((started - t0) / 1000).toFixed(1) + ' s, played to ' + jumped.toFixed(1) + ' s, jumped to ' + to.toFixed(1) + ' s and played on to ' + c.toFixed(1) + ' s', true);
      }, 200);
      timer = setTimeout(function () {
        var c = video.currentTime || 0;
        end(!started ? 'no start in 20 s' : !jumped ? 'stopped at ' + c.toFixed(1) + ' s' : 'jumped to ' + to.toFixed(1) + ' s but stayed at ' + c.toFixed(1) + ' s', false);
      }, 20000);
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
