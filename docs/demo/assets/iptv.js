/* Live TV: the channels of one M3U playlist, played full screen. ES5 only.

   The playlist address often holds a user name and password, so the phone page (docs/livetv/) encrypts
   it like the calendar address before it passes through ntfy.sh: the 32-byte key travels only in the QR
   code's URL fragment and the keystream is SHA-256(key | nonce | counter). The TV keeps the address in
   its own storage and reads the list again when Live TV opens (at most every few hours).

   On the TV the channels play through Samsung's AVPlay (HLS, MPEG-TS and the rest the TV can decode),
   loaded from $WEBAPIS on first use; where it is missing (a browser), a plain <video> element plays. */
(function () {
  'use strict';
  var P = window.FramePKCE, STORE = 'cleanframe.iptv.v1', MAX_CHANNELS = 20000, STALE = 6 * 3600 * 1000;
  if (!P) return;

  function okUrl(u) { return typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u) && u.length < 2000; }
  /* A GitHub file page (github.com/owner/repo/blob/branch/path) is a web page; the file itself is on
     raw.githubusercontent.com. */
  function rawUrl(u) {
    var m = /^https?:\/\/(?:www\.)?github\.com\/([^\/?#]+)\/([^\/?#]+)\/(?:blob|raw)\/([^?#]+)/i.exec(u || '');
    return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] : u;
  }
  var state = (function () { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }()) || {};
  if (!okUrl(state.url)) state = {};
  else state.url = rawUrl(state.url);
  if (!okUrl(state.last)) state.last = '';
  /* Favourites and hidden channels, by their stream address. */
  function marksOf(a) { return (a instanceof Array ? a : []).filter(okUrl).slice(0, 5000); }
  state.fav = marksOf(state.fav); state.hide = marksOf(state.hide);
  /* Names typed on the TV and guide channels paired by hand ('-' for none), by stream address. */
  function mapOf(o, max) {
    var out = {}, k, n = 0;
    if (o && typeof o === 'object') for (k in o) if (o.hasOwnProperty(k) && okUrl(k) && typeof o[k] === 'string' && o[k] && n++ < 2000) out[k] = o[k].slice(0, max);
    return out;
  }
  state.names = mapOf(state.names, 40); state.epg = mapOf(state.epg, 160);
  /* Seconds the TV loads ahead before it plays: more rides out a slow server, but tunes slower. */
  var BUFFERS = [6, 15, 30];
  if (BUFFERS.indexOf(state.buf) < 0) state.buf = 6;
  var marksAt = 1;
  function persist() {
    try { if (state.url) localStorage.setItem(STORE, JSON.stringify({ url: state.url, last: state.last || '', fav: state.fav || [], hide: state.hide || [], buf: state.buf || 6, names: state.names || {}, epg: state.epg || {} })); else localStorage.removeItem(STORE); return true; } catch (e) { return false; }
  }
  function marked(kind, n) { var c = channel(n); return !!c && (state[kind] || []).indexOf(c.url) >= 0; }
  function toggleMark(kind, n) {
    var c = channel(n), a, at;
    if (!c) return false;
    a = state[kind] = state[kind] || [];
    at = a.indexOf(c.url);
    if (at >= 0) a.splice(at, 1); else a.push(c.url);
    marksAt++; persist();
    return at < 0;
  }

  /* ---------- what the phone sent ---------- */
  function fromB64url(s) {
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '===='.slice(s.length % 4 || 4)), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function keystream(key, nonce, n) {
    var out = new Uint8Array(n), block, i = 0, j, input = new Uint8Array(key.length + nonce.length + 4), ctr;
    input.set(key); input.set(nonce, key.length);
    for (ctr = 0; i < n; ctr++) {
      input[input.length - 4] = (ctr >>> 24) & 255; input[input.length - 3] = (ctr >>> 16) & 255; input[input.length - 2] = (ctr >>> 8) & 255; input[input.length - 1] = ctr & 255;
      block = P.sha256(input);
      for (j = 0; j < 32 && i < n; j++, i++) out[i] = block[j];
    }
    return out;
  }
  function decrypt(key, msg) {
    try {
      var nonce = fromB64url(msg.n || ''), data = fromB64url(msg.code), ks = keystream(key, nonce, data.length), s = '', i;
      for (i = 0; i < data.length; i++) s += String.fromCharCode(data[i] ^ ks[i]);
      return decodeURIComponent(escape(s));
    } catch (e) { return ''; }
  }
  /* One playlist: a new address replaces the old one. done(err) after the list was read. */
  function pair(page, relay, onUrl, onCode, done) {
    var key = P.randomBytes(32), topic = P.topic('framehome-tv-');
    onUrl(page + '#t=' + topic + '&k=' + P.b64url(key));
    return P.listen(relay, topic, function (msg) {
      var url = rawUrl(String(decrypt(key, msg) || '').trim());
      if (!okUrl(url)) return false;
      onCode();
      if (url !== state.url) { state.url = url; state.last = ''; state.fav = []; state.hide = []; state.names = {}; state.epg = {}; marksAt++; list = null; }
      persist();
      load(true, done);
      return true;
    });
  }
  function forget() { stop(); state = { fav: [], hide: [], buf: 6, names: {}, epg: {} }; marksAt++; list = null; guide.by = null; guide.of = null; guide.state = 'none'; guide.list = []; guide.run++; persist(); }
  /* A name of one's own for channel n; '' (or the playlist's own) goes back to the playlist's. */
  function rename(n, name) {
    var c = channel(n);
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!c) return false;
    if (!name || name === c.orig) { delete state.names[c.url]; c.name = c.orig; } else { state.names[c.url] = name; c.name = name; }
    marksAt++; persist();
    /* A channel without a programme guide may find one under its new name. */
    if (!(guide.by && guide.by[n]) && !c.pin && list) guideFor(list, true);
    return true;
  }
  /* Pairs channel n with guide channel id by hand; '' is automatic again, '-' no guide at all. */
  function pairGuide(n, id) {
    var c = channel(n);
    if (!c || (c.pin || '') === (id || '')) return false;
    if (id) state.epg[c.url] = String(id).slice(0, 160); else delete state.epg[c.url];
    c.pin = state.epg[c.url] || '';
    persist();
    if (list) guideFor(list, true);
    return true;
  }

  /* ---------- the playlist ---------- */
  var list = null, loading = [], loadErr = '', loadWhat = null;
  function attr(line, name) {
    var m = new RegExp('(?:^|[\\s,:])' + name + '="([^"]*)"', 'i').exec(line);
    return m ? m[1].trim() : '';
  }
  /* Lists mark channels with circled letters (Free-TV: Ⓖ geo-blocked, Ⓨ YouTube, Ⓢ not HD) and some
     names end in a full stop; neither belongs on screen. */
  function cleanName(s) {
    return String(s || '').replace(/[\u2460-\u24ff\u2776-\u2793]|\ud83c[\udd00-\udd0c\udd10-\udd8f]/g, ' ')
      .replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
  }
  /* The guide files the first line names: x-tvg-url="a.xml.gz, b.xml.gz" (or url-tvg). */
  function guideUrls(line) {
    var v = attr(line, 'x-tvg-url') || attr(line, 'url-tvg'), out = [];
    v.split(/[,\s]+/).forEach(function (u) { u = rawUrl(u); if (okUrl(u) && out.indexOf(u) < 0 && out.length < 200) out.push(u); });
    return out;
  }
  /* #EXTINF:-1 tvg-logo="…" group-title="…",Name, then the stream's address on the next line that is not
     a comment. #EXTGRP gives the group where group-title is missing. */
  function parse(text) {
    var lines = String(text || '').split(/\r?\n/), out = [], groups = [], seen = {}, info = null, grp = '', i, line, name, group, ch, comma, epg = [];
    /* Some servers leave out the #EXTM3U line; channel lines are enough. */
    if (!/^\s*(\ufeff)?#EXTM3U/i.test(text || '') && !/^#EXTINF/im.test(text || '')) return null;
    for (i = 0; i < lines.length && out.length < MAX_CHANNELS; i++) {
      line = lines[i].trim();
      if (!line) continue;
      if (/^(\ufeff)?#EXTM3U/i.test(line)) { if (!epg.length) epg = guideUrls(line); continue; }
      if (/^#EXTINF/i.test(line)) {
        comma = line.indexOf(',', line.lastIndexOf('"') > 0 ? line.lastIndexOf('"') : 0);
        info = { name: cleanName(comma >= 0 ? line.slice(comma + 1) : ''), logo: attr(line, 'tvg-logo'), group: attr(line, 'group-title'), num: attr(line, 'tvg-chno'), tname: cleanName(attr(line, 'tvg-name')), id: attr(line, 'tvg-id'), country: attr(line, 'tvg-country') };
        grp = '';
        continue;
      }
      if (/^#EXTGRP:/i.test(line)) { grp = line.slice(8).trim(); continue; }
      if (line.charAt(0) === '#') continue;
      if (!/^(https?|rtmp|rtsp|udp|rtp):\/\//i.test(line)) { info = null; continue; }
      name = (info && (info.name || info.tname)) || line.split('/').pop().split('?')[0] || line;
      group = (info && (info.group || grp)) || '';
      ch = { n: out.length, name: (state.names[line] || name).slice(0, 120), orig: name.slice(0, 120), pin: state.epg[line] || '', group: group.slice(0, 80), logo: info && /^https?:\/\//i.test(info.logo) ? info.logo.slice(0, 1000) : '', num: info && /^\d{1,5}$/.test(info.num) ? +info.num : 0, url: line,
        id: info ? info.id.slice(0, 120) : '', tname: info ? info.tname.slice(0, 120) : '', country: info ? info.country.slice(0, 8) : '' };
      out.push(ch);
      if (!seen.hasOwnProperty('g' + group)) { seen['g' + group] = groups.length; groups.push({ name: group, list: [] }); }
      groups[seen['g' + group]].list.push(ch.n);
      info = null; grp = '';
    }
    return { channels: out, groups: groups, at: Date.now(), epg: epg };
  }
  /* done(err): '' when the list is ready; 'empty' (no channel), 'format' (not M3U), 'HTTP 404', 'offline'. */
  function load(force, done) {
    done = done || function () {};
    if (!state.url) { done('signed out'); return; }
    if (list && !force && Date.now() - list.at < STALE) { done(null); return; }
    loading.push(done);
    if (loading.length > 1) return;
    P.request({ url: state.url, timeout: 45000 }, function (r) {
      var got = r.status === 200 ? parse(r.text) : null, waiting = loading;
      loading = [];
      if (got && got.channels.length) { list = got; loadErr = ''; loadWhat = null; guideFor(list); }
      else { loadErr = r.status !== 200 ? (r.status ? 'HTTP ' + r.status : 'offline') : got ? 'empty' : 'format'; loadWhat = loadErr === 'format' ? what(r) : null; }
      waiting.forEach(function (fn) { fn(loadErr || null); });
    });
  }
  /* What came instead of a playlist, without any of its content: its kind, type and size. */
  function what(r) {
    var t = String(r.text || ''), type = String(r.header && r.header('Content-Type') || '').split(';')[0].trim().slice(0, 40);
    return { kind: !t.trim() ? 'empty' : /^\s*</.test(t) ? 'html' : /^\s*[\[{]/.test(t) ? 'json' : 'other', type: /^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : '', size: t.length };
  }
  function channel(n) { return list && list.channels[n] || null; }
  function lastIndex() {
    var i;
    if (!list) return -1;
    for (i = 0; i < list.channels.length; i++) if (list.channels[i].url === state.last) return i;
    return -1;
  }
  function remember(n) { var c = channel(n); if (c && c.url !== state.last) { state.last = c.url; persist(); } }
  /* The playlist's host only, for Settings: the rest of the address is the secret. */
  function host() { var m = /^https?:\/\/(?:[^@\/]*@)?([^\/:?#]+)/i.exec(state.url || ''); return m ? m[1] : ''; }

  /* ---------- the programme guide ---------- */
  /* The guide is read after the list, and again when it is six hours old; nothing waits for it. */
  var guide = { by: null, at: 0, state: 'none', why: '', of: null, on: [], list: [], run: 0 };
  /* force: read it again now, e.g. after a channel was paired by hand; what is shown stays meanwhile. */
  function guideFor(l, force) {
    var E = window.FrameEPG, run;
    if (!E || !l.epg.length) { guide = { by: null, at: 0, state: 'none', why: '', of: l, on: guide.on, list: [], run: guide.run + 1 }; tell(); return; }
    if (!force && guide.of === l && (guide.state === 'loading' || guide.state === 'ready' && Date.now() - guide.at < STALE)) return;
    if (guide.of !== l && guide.of && guide.of.epg.join(' ') !== l.epg.join(' ')) { guide.by = null; guide.list = []; }
    guide.of = l; guide.state = 'loading'; guide.why = ''; run = ++guide.run;
    E.load(l.epg, l.channels, function (err, got, names) {
      if (guide.of !== l || guide.run !== run) return;
      if (got) { guide.by = got.by; guide.at = got.at; guide.state = 'ready'; guide.list = got.list || []; }
      else { guide.state = 'failed'; guide.why = err; guide.at = Date.now(); guide.list = names && names.length ? names : guide.list; }
      tell();
    });
  }
  function tell() { guide.on.forEach(function (fn) { try { fn(); } catch (e) { /* the screen redraws later */ } }); }
  function schedule(n, from, to) { var E = window.FrameEPG; return E && guide.by ? E.between(guide.by[n], from, to) : []; }
  /* {now, next} for channel n, or null. */
  function onAir(n, t) {
    var E = window.FrameEPG;
    if (list && (guide.state === 'ready' || guide.state === 'failed') && Date.now() - guide.at > STALE) { guide.state = 'stale'; guideFor(list); }
    return E && guide.by ? E.at(guide.by[n], t) : null;
  }

  /* ---------- the player ---------- */
  var player = { mode: '', video: null, object: null, on: null, url: '', webapis: '' };
  function av() { return window.webapis && window.webapis.avplay || null; }
  /* $WEBAPIS is a path the TV's web runtime serves; a browser has no such file. */
  function loadWebapis(done) {
    if (av() || !window.tizen || player.webapis === 'failed') { done(); return; }
    if (player.webapis === 'loading') { player.webapisWait.push(done); return; }
    var s = document.createElement('script'), finished = false;
    player.webapis = 'loading'; player.webapisWait = [done];
    function finish(ok) {
      if (finished) return;
      finished = true; player.webapis = ok && av() ? 'ok' : 'failed';
      player.webapisWait.forEach(function (fn) { fn(); }); player.webapisWait = [];
    }
    s.onload = function () { finish(true); };
    s.onerror = function () { finish(false); };
    setTimeout(function () { finish(!!av()); }, 4000);
    s.src = '$WEBAPIS/webapis/webapis.js';
    document.head.appendChild(s);
  }
  function emit(st, detail) { if (player.on) player.on(st, detail || ''); }
  /* host: the element the picture sits in. The AVPlay picture is drawn under the page, behind an
     <object type="application/avplayer"> that must exist while it plays; the page above it stays clear. */
  function play(url, host, on) {
    player.on = on; player.url = url; player.stalls = 0; player.played = false;
    loadWebapis(function () {
      if (player.url !== url) return;
      var a = av();
      if (a) playAv(a, url, host); else playVideo(url, host);
    });
  }
  function playAv(a, url, host) {
    player.mode = 'avplay';
    if (!player.object) {
      player.object = document.createElement('object');
      player.object.setAttribute('type', 'application/avplayer');
      player.object.className = 'ltv-object';
    }
    if (player.object.parentNode !== host) host.appendChild(player.object);
    try { a.stop(); } catch (e) { /* idle */ }
    try { a.close(); } catch (e) { /* idle */ }
    try {
      a.open(url);
      a.setDisplayRect(0, 0, 1920, 1080);
      try { a.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e) { /* older TVs */ }
      /* Start an adaptive stream at its best quality instead of its lowest, and keep a few seconds in
         hand, so a slow moment on the server does not freeze or blur the picture at once. */
      try { a.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=HIGHEST'); } catch (e) { /* not adaptive, or an older TV */ }
      try { a.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', state.buf || 6); a.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', state.buf || 6); } catch (e) { /* the TV's own */ }
      a.setListener({
        onbufferingstart: function () { if (player.url === url) { if (player.played) player.stalls++; emit('buffering'); } },
        onbufferingcomplete: function () { if (player.url === url) emit('playing'); },
        onstreamcompleted: function () { if (player.url === url) emit('ended'); },
        onerror: function (e) { if (player.url === url) emit('error', String(e && (e.name || e) || '')); }
      });
      emit('loading');
      a.prepareAsync(function () {
        if (player.url !== url) return;
        try { a.play(); player.played = true; emit('playing'); } catch (e) { emit('error', e.name || String(e)); }
      }, function (e) { if (player.url === url) emit('error', String(e && (e.name || e) || '')); });
    } catch (e) { emit('error', e.name || String(e)); }
  }
  function playVideo(url, host) {
    var v = player.video;
    player.mode = 'video';
    if (!v) {
      v = player.video = document.createElement('video');
      v.className = 'ltv-video'; v.setAttribute('playsinline', ''); v.preload = 'auto';
      v.addEventListener('playing', function () { player.played = true; emit('playing'); });
      v.addEventListener('waiting', function () { if (player.played) player.stalls++; emit('buffering'); });
      v.addEventListener('ended', function () { emit('ended'); });
      v.addEventListener('error', function () { if (v.getAttribute('src')) emit('error', v.error ? 'MEDIA_ERR_' + v.error.code : ''); });
    }
    if (v.parentNode !== host) host.appendChild(v);
    emit('loading');
    v.src = url;
    try { var p = v.play(); if (p && p.catch) p.catch(function () { /* the error event reports it */ }); } catch (e) { emit('error', String(e)); }
  }
  /* Pausing a live channel: the TV keeps what it has buffered; how long it can wait depends on the
     stream. Both return false when the player cannot. */
  function pause() {
    var a = av();
    try {
      if (player.mode === 'avplay' && a) { a.pause(); return true; }
      if (player.mode === 'video' && player.video) { player.video.pause(); return true; }
    } catch (e) { /* below */ }
    return false;
  }
  function resume() {
    var a = av(), p;
    try {
      if (player.mode === 'avplay' && a) { a.play(); emit('playing'); return true; }
      if (player.mode === 'video' && player.video) { p = player.video.play(); if (p && p.catch) p.catch(function () { emit('error', 'resume'); }); return true; }
    } catch (e) { /* below */ }
    return false;
  }
  /* The picture's size and bit rate as the player reports them: {w, h, kbps}, or null. */
  function info() {
    var a = av(), list, i, x, w, h, b;
    try {
      if (player.mode === 'avplay' && a && a.getCurrentStreamInfo) {
        list = a.getCurrentStreamInfo() || [];
        for (i = 0; i < list.length; i++) {
          if (list[i].type !== 'VIDEO') continue;
          x = typeof list[i].extra_info === 'string' ? JSON.parse(list[i].extra_info) : list[i].extra_info || {};
          w = +x.Width; h = +x.Height; b = +x.Bit_rate;
          if (w && h) return { w: w, h: h, kbps: b > 0 ? Math.round(b / 1000) : 0 };
        }
      }
      if (player.mode === 'video' && player.video && player.video.videoWidth) return { w: player.video.videoWidth, h: player.video.videoHeight, kbps: 0 };
    } catch (e) { /* unknown */ }
    return null;
  }
  function stop() {
    var a = av();
    player.url = ''; player.on = null;
    if (player.mode === 'avplay' && a) { try { a.stop(); } catch (e) { /* idle */ } try { a.close(); } catch (e) { /* idle */ } }
    if (player.video) { try { player.video.pause(); } catch (e) { /* idle */ } player.video.removeAttribute('src'); try { player.video.load(); } catch (e) { /* idle */ } }
    if (player.object && player.object.parentNode) player.object.parentNode.removeChild(player.object);
    player.mode = '';
  }

  window.FrameIPTV = {
    connected: function () { return !!state.url; },
    host: host, pair: pair, forget: forget, load: load,
    ready: function () { return !!list; },
    error: function () { return loadErr; },
    what: function () { return loadWhat; },
    loading: function () { return loading.length > 0; },
    channels: function () { return list ? list.channels : []; },
    groups: function () { return list ? list.groups : []; },
    loadedAt: function () { return list ? list.at : 0; },
    channel: channel, lastIndex: lastIndex, remember: remember,
    play: play, stop: stop, pause: pause, resume: resume, info: info, mode: function () { return player.mode; },
    isFav: function (n) { return marked('fav', n); }, isHidden: function (n) { return marked('hide', n); },
    toggleFav: function (n) { return toggleMark('fav', n); }, toggleHidden: function (n) { return toggleMark('hide', n); },
    marksAt: function () { return marksAt; },
    /* How often the picture stopped to load since the channel started. */
    stalls: function () { return player.stalls || 0; },
    buffer: function () { return state.buf || 6; },
    nextBuffer: function () { state.buf = BUFFERS[(BUFFERS.indexOf(state.buf) + 1) % BUFFERS.length]; persist(); return state.buf; },
    /* Loads the TV's player while the playlist is read, so the first channel starts sooner. */
    prepare: function () { loadWebapis(function () {}); },
    onAir: onAir, schedule: schedule, hasGuide: function (n) { return !!(guide.by && guide.by[n]); },
    rename: rename, renamed: function (n) { var c = channel(n); return !!c && c.name !== c.orig; },
    pairGuide: pairGuide, pairedGuide: function (n) { var c = channel(n); return c ? c.pin || '' : ''; },
    guideChannels: function () { return guide.list; },
    guide: function () { return { state: guide.state, why: guide.why, files: list ? list.epg.length : 0, channels: guide.by ? Object.keys(guide.by).length : 0 }; },
    onGuide: function (fn) { guide.on.push(fn); },
    _parse: parse, _clean: cleanName
  };
}());
