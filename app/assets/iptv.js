/* Live TV: the channels of one M3U playlist, played full screen. ES5 only.

   The playlist address often holds a user name and password, so the phone page (docs/livetv/) encrypts
   it like the calendar address before it passes through ntfy.sh: the 32-byte key travels only in the QR
   code's URL fragment and the keystream is SHA-256(key | nonce | counter). The TV keeps the address in
   its own storage and reads the list again when Live TV opens (at most every few hours).

   On the TV the channels play through Samsung's AVPlay (HLS, MPEG-TS and the rest the TV can decode),
   loaded from $WEBAPIS on first use; where it is missing (a browser), a plain <video> element plays. */
(function () {
  'use strict';
  var P = window.FramePKCE, STORE = 'cleanframe.iptv.v1', MAX_CHANNELS = 20000, MAX_OWN = 500, STALE = 6 * 3600 * 1000;
  if (!P) return;

  function okUrl(u) { return typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u) && u.length < 2000; }
  /* A channel's stream address: also rtmp:// and rtsp://, which a playlist may list. Everything kept by
     channel (favourites, hidden, names, logos, guide pairing, reminders) is kept by it; before 0.80.4 only
     http(s) ones survived a restart, so a hidden rtmp channel came back. */
  function okStream(u) { return okUrl(u) || typeof u === 'string' && /^(rtmp|rtsp):\/\/[^\s]+$/i.test(u) && u.length < 2000; }
  /* A GitHub file page (github.com/owner/repo/blob/branch/path) is a web page; the file itself is on
     raw.githubusercontent.com. */
  function rawUrl(u) {
    var m = /^https?:\/\/(?:www\.)?github\.com\/([^\/?#]+)\/([^\/?#]+)\/(?:blob|raw)\/([^?#]+)/i.exec(u || '');
    return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] : u;
  }
  var state = (function () { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }()) || {};
  if (!okUrl(state.url)) state.url = '';
  else state.url = rawUrl(state.url);
  /* Channels of one's own: single stream addresses sent from the phone, kept beside the playlist. */
  function ownOf(a) {
    var out = [], seen = {};
    (a instanceof Array ? a : []).forEach(function (c) {
      if (!c || !okStream(c.url) || seen[c.url] || out.length >= MAX_OWN) return;
      seen[c.url] = 1;
      out.push({ url: c.url, name: String(c.name || '').slice(0, 120) || nameFromUrl(c.url), logo: okUrl(c.logo) ? c.logo : '' });
    });
    return out;
  }
  state.own = ownOf(state.own);
  /* Playlists beside the first (0.80.35): [{ url, name }], at most MAX_LISTS in all. The first stays in
     state.url, as before; removing it moves the next one up. */
  var MAX_LISTS = 5;
  function moreOf(a) {
    var out = [], seen = {};
    seen[state.url] = 1;
    (a instanceof Array ? a : []).forEach(function (x) {
      var u = x && okUrl(x.url) ? rawUrl(x.url) : '';
      if (!u || seen[u] || out.length >= MAX_LISTS - 1) return;
      seen[u] = 1; out.push({ url: u, name: String(x.name || '').slice(0, 60) });
    });
    return out;
  }
  state.more = state.url ? moreOf(state.more) : [];
  if (!state.url && !state.own.length) state = { own: [], more: [] };
  if (!okStream(state.last)) state.last = '';
  /* Favourites and hidden channels, by their stream address. */
  function marksOf(a) { return (a instanceof Array ? a : []).filter(okStream).slice(0, 5000); }
  state.fav = marksOf(state.fav); state.hide = marksOf(state.hide);
  /* Names typed on the TV and guide channels paired by hand ('-' for none), by stream address. */
  function mapOf(o, max) {
    var out = {}, k, n = 0;
    if (o && typeof o === 'object') for (k in o) if (o.hasOwnProperty(k) && okStream(k) && typeof o[k] === 'string' && o[k] && n++ < 2000) out[k] = o[k].slice(0, max);
    return out;
  }
  state.names = mapOf(state.names, 40); state.epg = mapOf(state.epg, 160);
  /* Guide files of one's own (an XMLTV address, .xml or .xml.gz), read beside the playlists' ones; and
     whether a playlist that names none gets the public guide of its country (autoGuides). */
  var MAX_GUIDES = 5, AUTO_GUIDE = 'https://epgshare01.online/epgshare01/epg_ripper_{0}1.xml.gz';
  function okGuide(u) { return /^https?:\/\/[^\s"'<>]+$/i.test(String(u || '')) && String(u).length <= 400; }
  state.guides = (state.guides instanceof Array ? state.guides : []).filter(okGuide).slice(0, MAX_GUIDES);
  /* On by default in the phone app (android/web/mobile.js), off in the TV app until turned on. */
  state.guideAuto = typeof state.guideAuto === 'boolean' ? state.guideAuto : window.HomeDeckMode === 'livetv';
  /* The logo chosen for a channel: a logo address, or '-' for the initials. */
  state.logo = mapOf(state.logo, 1000);
  /* Reminders for programmes later on: the channel's address, start, end, title and channel name. */
  function remindOf(a) {
    var now = Date.now();
    return (a instanceof Array ? a : []).filter(function (r) { return r && okStream(r.u) && typeof r.s === 'number' && typeof r.e === 'number' && r.e > now; }).slice(0, 200)
      .map(function (r) { return { u: r.u, s: r.s, e: r.e, t: String(r.t || '').slice(0, 160), c: String(r.c || '').slice(0, 120) }; });
  }
  state.remind = remindOf(state.remind);
  /* The group tabs as one arranged them: their order, names of one's own and the hidden ones, by key
     ('g:' + the playlist's group name, 'own' for one's own channels). */
  function tabsOf(o) {
    var out = { order: [], names: {}, hidden: [] }, k, n = 0;
    function key(x) { return typeof x === 'string' && x.length > 0 && x.length <= 90; }
    if (!o || typeof o !== 'object') return out;
    out.order = (o.order instanceof Array ? o.order : []).filter(key).slice(0, 500);
    out.hidden = (o.hidden instanceof Array ? o.hidden : []).filter(key).slice(0, 500);
    if (o.names && typeof o.names === 'object') for (k in o.names) if (o.names.hasOwnProperty(k) && key(k) && typeof o.names[k] === 'string' && o.names[k] && n++ < 500) out.names[k] = o.names[k].slice(0, 40);
    return out;
  }
  state.tabs = tabsOf(state.tabs);
  /* Groups of one's own ("Kids"): a name and the channels' addresses; a channel stays in its playlist
     group too. */
  function setsOf(a) {
    var out = [], seen = {};
    (a instanceof Array ? a : []).forEach(function (x) {
      if (!x || typeof x.id !== 'string' || !/^[a-z0-9]{1,12}$/.test(x.id) || seen[x.id] || typeof x.name !== 'string' || !x.name || out.length >= 40) return;
      seen[x.id] = 1;
      out.push({ id: x.id, name: x.name.slice(0, 40), list: marksOf(x.list).slice(0, 2000) });
    });
    return out;
  }
  state.sets = setsOf(state.sets);
  /* The order of the channels in every group: the playlist's, by number, or by name. */
  var SORTS = ['list', 'num', 'abc'];
  if (SORTS.indexOf(state.sort) < 0) state.sort = 'list';
  /* Logos found in iptv-org's database for channels without one (assets/logo-db.js): an address, or
     '-' when there was none; looked up again after a month. */
  state.found = mapOf(state.found, 1000);
  /* The sound track chosen for a channel: 'lang:hun' (its language), or 'at:2' (its place) without one. */
  state.audio = mapOf(state.audio, 40);
  /* The picture's shape chosen for a channel: 'fill' (stretched to the screen) or 'zoom' (cut at the edges);
     none keeps the picture's own shape. */
  state.shape = mapOf(state.shape, 4);
  if (typeof state.foundAt !== 'number') state.foundAt = 0;
  /* Seconds the TV loads ahead before it plays: more rides out a slow server, but tunes slower.
     0 = automatic: 6 seconds, and a channel that keeps stopping (state.slow, by stream address) plays
     from the timeshift recording, behind live. 6 was the setting before 0.79 and becomes automatic once
     (bufv). */
  var BUFFERS = [0, 6, 15, 30];
  if (state.bufv !== 2) { if (state.buf === 6 || state.buf === undefined) state.buf = 0; state.bufv = 2; }
  if (BUFFERS.indexOf(state.buf) < 0) state.buf = 0;
  state.slow = mapOf(state.slow, 3);
  var marksAt = 1;
  function persist() {
    try { if (state.url || state.own.length) localStorage.setItem(STORE, JSON.stringify({ url: state.url || '', more: state.more || [], own: state.own, last: state.last || '', fav: state.fav || [], hide: state.hide || [], buf: state.buf || 0, bufv: 2, slow: state.slow || {}, names: state.names || {}, epg: state.epg || {}, guides: state.guides || [], guideAuto: state.guideAuto === true, logo: state.logo || {}, remind: state.remind || [], tabs: state.tabs, sets: state.sets || [], sort: state.sort || 'list', found: state.found || {}, foundAt: state.foundAt || 0, audio: state.audio || {}, shape: state.shape || {} })); else localStorage.removeItem(STORE); return true; } catch (e) { return false; }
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
  /* What the phone sends: one address, or many lines (a playlist and/or single channels), encrypted
     in parts of at most 700 bytes ({code, n, p, of, id}) because a relay message is small. A single
     playlist address replaces the playlist as before. Anything else is checked first and shown for
     review: more.progress(done, all) while the TV checks, then more.review(r), where r.items are the
     results and r.save(items) keeps the chosen ones. done(err) when the list is ready ('cancelled'
     when nothing was kept). */
  function pair(page, relay, onUrl, onCode, done, more) {
    var key = P.randomBytes(32), topic = P.topic('framehome-tv-'), parts = {};
    more = more || {};
    onUrl(page + '#t=' + topic + '&k=' + P.b64url(key));
    return P.listen(relay, topic, function (msg) {
      var text = String(decrypt(key, msg) || ''), of = +msg.of, id = String(msg.id || ''), got, i;
      if (of > 1) {
        if (of > 80 || !/^[A-Za-z0-9_-]{4,40}$/.test(id) || !(msg.p >= 0 && msg.p < of) || !text) return false;
        got = parts[id] = parts[id] || [];
        got[msg.p] = text;
        for (i = 0; i < of; i++) if (typeof got[i] !== 'string') return false;
        text = got.join('');
      }
      return received(text, onCode, done, more);
    });
  }
  function received(text, onCode, done, more) {
    var entries = readPaste(text), one = entries.length === 1 && !entries[0].named ? entries[0] : null;
    if (!entries.length) return false;
    onCode();
    check(entries, more.progress || function () {}, function (items) {
      var it = one && items[0];
      /* One playlist address: it is read at once, as the playlist or beside it (0.80.35). */
      if (it && it.kind === 'list') { done(adopt(it.url, it.text) ? null : 'full'); return; }
      /* The first address that is not a stream: set up as the playlist, so what went wrong shows as before.
         With a playlist already there, a failed address is only shown for review and replaces nothing. */
      if (it && !it.ok && !it.stream && !state.url) { setPlaylist(it.url); load(true, done); return; }
      if (!more.review) { save(items.filter(function (x) { return x.keep; })); done(null); return; }
      more.review({ items: items, save: function (keep) { save(keep); done(keep.length ? null : 'cancelled'); } });
    });
    return true;
  }
  function setPlaylist(url) {
    var mine = {}, k;
    if (url !== state.url) {
      /* The new playlist starts clean; one's own channels keep their marks and names. */
      state.own.forEach(function (o) { mine[o.url] = 1; });
      state.url = url; state.last = mine[state.last] ? state.last : '';
      state.fav = state.fav.filter(function (u) { return mine[u]; }); state.hide = state.hide.filter(function (u) { return mine[u]; });
      for (k in state.names) if (state.names.hasOwnProperty(k) && !mine[k]) delete state.names[k];
      for (k in state.epg) if (state.epg.hasOwnProperty(k) && !mine[k]) delete state.epg[k];
      for (k in state.logo) if (state.logo.hasOwnProperty(k) && !mine[k]) delete state.logo[k];
      for (k in state.audio) if (state.audio.hasOwnProperty(k) && !mine[k]) delete state.audio[k];
      state.remind = state.remind.filter(function (r) { return mine[r.u]; });
      marksAt++; base = null; list = null;
    }
    persist();
  }
  /* A playlist already read while it was checked: no second download. */
  /* With a playlist there already, another one joins it (0.80.35): the same one is read again, and with
     MAX_LISTS already it is not added. */
  function adopt(url, text, name) {
    var got = parse(text);
    if (state.url && url !== state.url) {
      if (!listOf(url)) {
        if (state.more.length >= MAX_LISTS - 1) return false;
        state.more.push({ url: url, name: String(name || '').slice(0, 60) }); persist();
      }
      if (got && got.channels.length) { others[url] = { got: got, err: '', at: Date.now() }; compose(); guideFor(list); laterFind(); }
      else load(true, function () {});
      return true;
    }
    setPlaylist(url);
    if (got && got.channels.length) { base = got; loadErr = ''; loadWhat = null; compose(); guideFor(list); }
    else load(true, function () {});
    return true;
  }
  function listOf(url) { for (var i = 0; i < state.more.length; i++) if (state.more[i].url === url) return state.more[i]; return null; }
  /* The playlists for Settings: the first, then the others, with their channels and how the last reading went. */
  function lists() {
    var out = [];
    if (!state.url) return out;
    out.push({ url: state.url, name: '', host: hostOf(state.url), count: base ? base.channels.length : 0, err: loadErr, first: true });
    state.more.forEach(function (m) { var x = others[m.url] || {}; out.push({ url: m.url, name: m.name, host: hostOf(m.url), count: x.got ? x.got.channels.length : 0, err: x.err || '', first: false }); });
    return out;
  }
  /* Removes a playlist; removing the first moves the next one up. Marks of its channels stay, as with a
     channel that leaves a playlist. */
  function removeList(url) {
    if (url === state.url) {
      if (!state.more.length) return false;
      state.url = state.more.shift().url;
      base = others[state.url] && others[state.url].got || null; loadErr = ''; loadWhat = null;
    } else {
      if (!listOf(url)) return false;
      state.more = state.more.filter(function (m) { return m.url !== url; });
    }
    delete others[url];
    marksAt++; persist(); compose(); guideFor(list);
    if (!base) load(true, function () {});
    return true;
  }
  /* Keeps the chosen results: the first playlist replaces the playlist, streams join one's own channels. */
  function save(keep) {
    var have = {}, lists1 = [], added = 0;
    state.own.forEach(function (c) { have[c.url] = 1; });
    keep.forEach(function (it) {
      if (it.kind === 'list') { lists1.push(it); return; }
      if (have[it.url] || state.own.length >= MAX_OWN) return;
      have[it.url] = 1; added++;
      state.own.push({ url: it.url, name: it.name.slice(0, 120), logo: it.logo || '' });
    });
    lists1.forEach(function (it) { adopt(it.url, it.text, it.named ? it.name : ''); });
    if (added) { marksAt++; persist(); if (list || !state.url) compose(); if (list) guideFor(list); laterFind(); }
  }
  /* Forgets one channel of one's own (by its address). */
  function removeOwn(n) {
    var c = channel(n), before = state.own.length;
    if (!c || !c.own) return false;
    state.own = state.own.filter(function (x) { return x.url !== c.url; });
    if (state.own.length === before) return false;
    marksAt++; persist(); compose();
    if (list && list.epg.length) guideFor(list);
    return true;
  }

  /* ---------- reading what was pasted ---------- */
  var STREAM = /(?:https?|rtmp|rtsp):\/\/[^\s"'<>]+/i;
  /* A name from the address when none was given: the last part of its path, unless it is a generic
     file name (index.m3u8, playlist.m3u8, …), then the host. */
  function nameFromUrl(u) {
    var m = /^[a-z]+:\/\/(?:[^@\/]*@)?([^\/:?#]+)[^?#]*?\/([^\/?#]*)(?:[?#]|$)/i.exec(u || ''), file = m ? m[2].replace(/\.[a-z0-9]{2,5}$/i, '') : '';
    try { file = decodeURIComponent(file); } catch (e) { /* as it is */ }
    if (!file || /^(index|playlist|master|stream|live|chunklist|mono|tracks?-?v?\d*|main|video|hls|manifest|\d+)$/i.test(file) || file.length > 40) return m ? m[1] : 'Stream';
    return cleanName(file.replace(/[_+]+/g, ' '));
  }
  /* -> [{url, name, logo, named}]: from M3U lines (#EXTINF), or from plain lines: an address alone, or
     with a name before it ("Name: https://…", "Name - https://…"), or under a line that names it. */
  function readPaste(text) {
    var out = [], seen = {}, t = String(text || ''), lines, pending = '', got, i, line, m, before;
    function add(url, name, logo) {
      url = rawUrl(url.replace(/[),.;]+$/, ''));
      if (!okStream(url) || seen[url] || out.length >= 300) return;
      seen[url] = 1;
      out.push({ url: url, name: (cleanName(name) || nameFromUrl(url)).slice(0, 120), logo: logo || '', named: !!cleanName(name) });
    }
    if (/^#EXTINF/im.test(t) && !/#EXT-X-/i.test(t)) {
      got = parse(t);
      if (got) got.channels.forEach(function (c) { add(c.url, c.orig, c.logo); });
      return out;
    }
    lines = t.split(/\r?\n/);
    for (i = 0; i < lines.length; i++) {
      line = lines[i].trim();
      if (!line || line.charAt(0) === '#') continue;
      m = STREAM.exec(line);
      if (!m) { pending = line.length <= 60 ? line : ''; continue; }
      before = line.slice(0, m.index).replace(/[\s:|=,;\-–—>"'\t]+$/, '').replace(/^["'\s]+/, '');
      add(m[0], before || pending, '');
      pending = '';
    }
    return out;
  }

  /* ---------- the mini check ---------- */
  /* Reads an address for at most 10 seconds. A picture stream (video/…, MPEG-TS) is not downloaded:
     its answer is enough. -> {status, type, text} */
  function probe(url, done) {
    var x = new XMLHttpRequest(), finished = false;
    function finish(r) { if (finished) return; finished = true; try { x.abort(); } catch (e) { /* done */ } done(r); }
    function type() { try { return String(x.getResponseHeader('Content-Type') || '').toLowerCase(); } catch (e) { return ''; } }
    try {
      x.open('GET', url, true);
      x.timeout = 10000;
      x.onreadystatechange = function () {
        var ty;
        if (x.readyState === 2 || x.readyState === 3) {
          ty = type();
          if (x.status === 200 && /^(video\/|audio\/|application\/octet-stream)/.test(ty) && !/mpegurl/.test(ty)) finish({ status: 200, type: ty, text: '', media: true });
          else if (x.readyState === 3 && (x.responseText || '').length > 4 * 1024 * 1024) finish({ status: x.status, type: ty, text: x.responseText.slice(0, 4 * 1024 * 1024) });
        }
      };
      x.onload = function () { finish({ status: x.status, type: type(), text: x.responseText || '' }); };
      x.onerror = x.ontimeout = function () { finish({ status: 0, type: '', text: '' }); };
      x.send(null);
    } catch (e) { finish({ status: 0, type: '', text: '' }); }
  }
  function resolve(baseUrl, rel) {
    var m;
    if (/^[a-z]+:\/\//i.test(rel)) return rel;
    m = /^([a-z]+:\/\/[^\/?#]+)([^?#]*)/i.exec(baseUrl);
    if (!m) return rel;
    if (rel.charAt(0) === '/') return rel.charAt(1) === '/' ? baseUrl.split(':')[0] + ':' + rel : m[1] + rel;
    return m[1] + m[2].replace(/[^\/]*$/, '') + rel;
  }
  /* -> {ok, stream, why}: a live HLS stream lists its segments; a master list is followed to its first
     variant. */
  function judge(url, r, depth, done) {
    var t = r.text, v;
    if (r.media) { done({ ok: true, stream: true, why: '' }); return; }
    if (r.status !== 200) { done({ ok: false, stream: false, why: r.status ? 'HTTP ' + r.status : 'offline' }); return; }
    if (/<MPD[\s>]/.test(t)) { done({ ok: true, stream: true, why: '' }); return; }
    if (/^\s*</.test(t)) { done({ ok: false, stream: false, why: 'page' }); return; }
    if (/#EXT-X-STREAM-INF/i.test(t)) {
      v = /#EXT-X-STREAM-INF[^\n]*\r?\n(?:#[^\n]*\r?\n|\s*\r?\n)*([^#\s][^\r\n]*)/i.exec(t);
      if (!v || depth > 1) { done({ ok: false, stream: true, why: 'empty' }); return; }
      probe(resolve(url, v[1].trim()), function (r2) { judge(resolve(url, v[1].trim()), r2, depth + 1, function (j) { done({ ok: j.ok, stream: true, why: j.why }); }); });
      return;
    }
    if (/#EXT-X-/i.test(t)) { done({ ok: /#EXTINF/i.test(t), stream: true, why: /#EXTINF/i.test(t) ? '' : 'empty' }); return; }
    done({ ok: false, stream: false, why: t.trim() ? 'format' : 'empty' });
  }
  /* What is already there, by address and by name (the guide's name keys: "RTL Klub HD" = "RTL Klub"). */
  function known() {
    var E = window.FrameEPG, byUrl = {}, byKey = {};
    (list ? list.channels : []).forEach(function (c) {
      byUrl[c.url] = c;
      if (E && E._keys) E._keys({ id: '', tname: c.tname, name: c.orig, orig: c.orig }).forEach(function (k) { if (!byKey.hasOwnProperty(k)) byKey[k] = c; });
    });
    return { url: byUrl, key: byKey };
  }
  /* Checks the entries three at a time. -> items [{url, name, logo, kind, ok, why, count, text, same,
     sameBy, keep}] in the order sent; same is the channel already there with that address or name. */
  function check(entries, progress, done) {
    var E = window.FrameEPG, have = known(), items = [], next = 0, left = entries.length, finished = 0;
    function one(i) {
      var e = entries[i];
      probe(e.url, function (r) {
        var got = !r.media && r.status === 200 && !/#EXT-X-/i.test(r.text) ? parse(r.text) : null;
        function out(j) {
          var it = { url: e.url, name: e.name, named: !!e.named, logo: e.logo, kind: got && got.channels.length ? 'list' : 'stream', ok: !!(got && got.channels.length) || j.ok, stream: j.stream, why: got ? (got.channels.length ? '' : 'empty') : j.why,
            count: got ? got.channels.length : 0, text: got && got.channels.length ? r.text : '', same: null, sameBy: '' }, ks, k;
          if (it.kind === 'stream') {
            if (have.url[e.url]) { it.same = have.url[e.url]; it.sameBy = 'url'; }
            else if (E && E._keys) { ks = E._keys({ id: '', tname: '', name: e.name, orig: e.name }); for (k = 0; k < ks.length; k++) if (have.key.hasOwnProperty(ks[k])) { it.same = have.key[ks[k]]; it.sameBy = 'name'; break; } }
          }
          it.keep = it.ok && !it.same;
          items[i] = it; finished++; progress(finished, entries.length);
          if (next < entries.length) one(next++);
          if (--left === 0) done(items);
        }
        if (got) out({ ok: true, stream: false, why: '' }); else judge(e.url, r, 0, out);
      });
    }
    progress(0, entries.length);
    while (next < Math.min(3, entries.length)) one(next++);
  }
  function forget() { stop(); others = {}; state = { url: '', more: [], own: [], guides: [], guideAuto: window.HomeDeckMode === 'livetv', fav: [], hide: [], buf: 0, bufv: 2, slow: {}, names: {}, epg: {}, logo: {}, remind: [], tabs: tabsOf(null), sets: [], sort: 'list', found: {}, foundAt: 0, audio: {} }; marksAt++; base = null; list = null; guide.by = null; guide.of = null; guide.state = 'none'; guide.list = []; guide.run++; persist(); }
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
  /* The logo chosen for channel n: '' automatic, a logo address, or '-' for the initials. */
  function setLogo(n, v) {
    var c = channel(n);
    if (!c) return false;
    if (v === '-' || okUrl(v)) state.logo[c.url] = v; else delete state.logo[c.url];
    marksAt++; persist();
    return true;
  }
  /* Reminders: one per programme (channel and start). */
  function reminders() { var now = Date.now(); return state.remind.filter(function (r) { return r.e > now; }); }
  function remindAt(n, s) { var c = channel(n), i; if (c) for (i = 0; i < state.remind.length; i++) if (state.remind[i].u === c.url && state.remind[i].s === s) return i; return -1; }
  function toggleRemind(n, p) {
    var c = channel(n), at;
    if (!c || !p) return false;
    state.remind = remindOf(state.remind);
    at = remindAt(n, p.s);
    if (at >= 0) state.remind.splice(at, 1);
    else state.remind.push({ u: c.url, s: p.s, e: p.e, t: String(p.t || '').slice(0, 160), c: c.name.slice(0, 120) });
    state.remind.sort(function (a, b) { return a.s - b.s; });
    marksAt++; persist();
    return at < 0;
  }
  function dropRemind(r) {
    var before = state.remind.length;
    state.remind = state.remind.filter(function (x) { return !(x.u === r.u && x.s === r.s); });
    if (state.remind.length !== before) { marksAt++; persist(); }
  }
  function byUrl(u) { var i, a = list ? list.channels : []; for (i = 0; i < a.length; i++) if (a[i].url === u) return i; return -1; }
  function setTabs(o) { state.tabs = tabsOf(o); marksAt++; persist(); }
  /* Groups of one's own: as channel numbers of the list on screen. */
  function sets() {
    var at = {}, i, a = list ? list.channels : [];
    for (i = 0; i < a.length; i++) at[a[i].url] = i;
    return state.sets.map(function (x) { return { id: x.id, name: x.name, list: x.list.filter(function (u) { return at.hasOwnProperty(u); }).map(function (u) { return at[u]; }) }; });
  }
  function setOf(id) { for (var i = 0; i < state.sets.length; i++) if (state.sets[i].id === id) return state.sets[i]; return null; }
  function addSet(name, n) {
    var c = channel(n), id;
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name || state.sets.length >= 40) return '';
    do { id = Math.floor(Math.random() * 2176782336).toString(36); } while (setOf(id));
    state.sets.push({ id: id, name: name, list: c ? [c.url] : [] });
    marksAt++; persist();
    return id;
  }
  function renameSet(id, name) {
    var x = setOf(id);
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!x || !name) return false;
    x.name = name; marksAt++; persist();
    return true;
  }
  function dropSet(id) { state.sets = state.sets.filter(function (x) { return x.id !== id; }); marksAt++; persist(); }
  function inSet(id, n) { var x = setOf(id), c = channel(n); return !!(x && c) && x.list.indexOf(c.url) >= 0; }
  function toggleInSet(id, n) {
    var x = setOf(id), c = channel(n), at;
    if (!x || !c) return false;
    at = x.list.indexOf(c.url);
    if (at >= 0) x.list.splice(at, 1); else if (x.list.length < 2000) x.list.push(c.url);
    marksAt++; persist();
    return at < 0;
  }
  /* ---------- logos from the open database ----------
     Once the list is there, the channels without a logo are looked up (a few seconds later, off the way
     of the first channel); the result is kept, so this happens again only for new channels, and for
     the ones not found after a month. */
  var finding = false, findFailed = 0, foundOn = [], MONTH = 30 * 86400000;
  /* tvg-country, or the country ending of tvg-id (M1.hu, or iptv-org's M1.hu@SD). */
  function countryOf(c) { var m = /^([a-z]{2})$/i.exec(c.country || '') || /\.([a-z]{2})$/i.exec(String(c.id || '').replace(/@.*$/, '')); return m ? m[1].toUpperCase() : ''; }
  /* The playlist's countries, the most common first (at most three). */
  function countries() {
    var count = {}, out = [], k;
    (list ? list.channels : []).forEach(function (c) { var cc = countryOf(c); if (cc) count[cc] = (count[cc] || 0) + 1; });
    for (k in count) if (count.hasOwnProperty(k)) out.push(k);
    return out.sort(function (a, b) { return count[b] - count[a]; }).slice(0, 3);
  }
  function findLogos() {
    var need, now = Date.now();
    if (!list || finding || !window.FrameLogoDB || now - findFailed < 3600000) return;
    need = list.channels.filter(function (c) { var f = state.found[c.url]; return !c.logo && (!f || (f === '-' && now - state.foundAt > MONTH)); });
    if (!need.length) return;
    finding = true;
    FrameLogoDB.find(need, countries(), function (err, urls) {
      finding = false;
      if (err) { findFailed = Date.now(); return; }
      need.forEach(function (c, i) { state.found[c.url] = urls[i] || '-'; });
      state.foundAt = Date.now();
      marksAt++; persist();
      foundOn.forEach(function (fn) { fn(); });
    });
  }
  function laterFind() { setTimeout(findLogos, 4000); }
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
  var base = null, list = null, loading = [], loadErr = '', loadWhat = null, others = {};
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
        info = { name: cleanName(comma >= 0 ? line.slice(comma + 1) : ''), logo: attr(line, 'tvg-logo'), group: attr(line, 'group-title'), num: attr(line, 'tvg-chno'), tname: cleanName(attr(line, 'tvg-name')), id: attr(line, 'tvg-id'), country: attr(line, 'tvg-country'), radio: attr(line, 'radio') };
        grp = '';
        continue;
      }
      if (/^#EXTGRP:/i.test(line)) { grp = line.slice(8).trim(); continue; }
      if (line.charAt(0) === '#') continue;
      if (!/^(https?|rtmp|rtsp|udp|rtp):\/\//i.test(line)) { info = null; continue; }
      name = (info && (info.name || info.tname)) || line.split('/').pop().split('?')[0] || line;
      group = (info && (info.group || grp)) || '';
      ch = { n: out.length, name: (state.names[line] || name).slice(0, 120), orig: name.slice(0, 120), pin: state.epg[line] || '', group: group.slice(0, 80), logo: info && /^https?:\/\//i.test(info.logo) ? info.logo.slice(0, 1000) : '', num: info && /^\d{1,5}$/.test(info.num) ? +info.num : 0, url: line,
        id: info ? info.id.slice(0, 120) : '', tname: info ? info.tname.slice(0, 120) : '', country: info ? info.country.slice(0, 8) : '', radio: !!info && /^(true|1|yes)$/i.test(info.radio) };
      out.push(ch);
      if (!seen.hasOwnProperty('g' + group)) { seen['g' + group] = groups.length; groups.push({ name: group, list: [] }); }
      groups[seen['g' + group]].list.push(ch.n);
      info = null; grp = '';
    }
    return { channels: out, groups: groups, at: Date.now(), epg: epg };
  }
  /* Every channel a number of its own (c.no): its tvg-chno, unless an earlier channel has it already;
     without one (one's own channels too), its place in the list. A number that is taken either way goes
     to the next free one after the highest. */
  function numbers(out) {
    var taken = {}, top = 0;
    out.forEach(function (c) { c.no = 0; if (c.num && !taken[c.num]) { taken[c.num] = 1; c.no = c.num; top = Math.max(top, c.num); } });
    out.forEach(function (c) { if (!c.num && !taken[c.n + 1]) { c.no = c.n + 1; taken[c.no] = 1; top = Math.max(top, c.no); } });
    out.forEach(function (c) { if (c.no) return; while (taken[++top]); c.no = top; taken[top] = 1; });
  }
  /* The channels on screen: the playlist's, then one's own channels as their own group. */
  /* A playlist that names no guide file (as iptv-org's lists): the public guide of its country from
     epgshare01 (epg_ripper_HU1.xml.gz for Hungarian channels), unless turned off. The country is the
     channels' (countryOf) or the playlist file's name (…/hu.m3u). */
  function autoGuides(chans) {
    var count = {}, best = '', k, m;
    if (state.guideAuto !== true || !chans.length) return [];
    chans.forEach(function (c) { var cc = countryOf(c); if (cc) count[cc] = (count[cc] || 0) + 1; });
    for (k in count) if (count.hasOwnProperty(k) && (!best || count[k] > count[best])) best = k;
    if (!best) [state.url].concat(state.more.map(function (x) { return x.url; })).forEach(function (u) { m = /\/([a-z]{2})\.m3u8?(?:[?#].*)?$/i.exec(u || ''); if (m && !best) best = m[1].toUpperCase(); });
    return best ? [AUTO_GUIDE.replace('{0}', best === 'GB' ? 'UK' : best)] : [];
  }
  function guidesChanged() { persist(); compose(); if (list) guideFor(list, true); tell(); }
  function compose() {
    var auto, b = base || { channels: [], groups: [], at: Date.now(), epg: [] }, out = b.channels.slice(), groups = b.groups.map(function (g) { return { name: g.name, list: g.list.slice() }; }), mine = [], seen = {}, at = {}, epg = b.epg.slice();
    /* The other playlists' channels follow, each once (by address), in groups of the same name together. */
    out.forEach(function (c) { seen[c.url] = 1; });
    groups.forEach(function (g, i) { at['g' + g.name] = i; });
    state.more.forEach(function (m, k) {
      var x = others[m.url];
      if (!x || !x.got) return;
      x.got.channels.forEach(function (c0) {
        var c, g;
        if (seen[c0.url] || out.length >= MAX_CHANNELS) return;
        seen[c0.url] = 1;
        c = {}; for (g in c0) if (c0.hasOwnProperty(g)) c[g] = c0[g];
        c.n = out.length; c.name = (state.names[c0.url] || c0.orig).slice(0, 120); c.pin = state.epg[c0.url] || ''; c.pl = k + 1;
        out.push(c);
        if (!at.hasOwnProperty('g' + c.group)) { at['g' + c.group] = groups.length; groups.push({ name: c.group, list: [] }); }
        groups[at['g' + c.group]].list.push(c.n);
      });
      x.got.epg.forEach(function (u) { if (epg.indexOf(u) < 0 && epg.length < 200) epg.push(u); });
    });
    state.own.forEach(function (o) {
      if (out.length >= MAX_CHANNELS + MAX_OWN) return;
      var name = o.name || nameFromUrl(o.url), c = { n: out.length, name: (state.names[o.url] || name).slice(0, 120), orig: name, pin: state.epg[o.url] || '', group: '', logo: o.logo || '', num: 0, url: o.url, id: '', tname: '', country: '', own: true };
      out.push(c); mine.push(c.n);
    });
    if (mine.length) groups.push({ name: '', own: true, list: mine });
    numbers(out);
    state.guides.forEach(function (u) { if (epg.indexOf(u) < 0) epg.push(u); });
    auto = epg.length ? [] : autoGuides(out);
    list = { channels: out, groups: groups, at: Date.now(), read: b.at, epg: epg.length ? epg : auto, auto: auto };
    return list;
  }
  /* done(err): '' when the list is ready; 'empty' (no channel), 'format' (not M3U), 'HTTP 404', 'offline'. */
  function load(force, done) {
    done = done || function () {};
    if (!state.url) {
      if (!state.own.length) { done('signed out'); return; }
      if (!list) { compose(); laterFind(); }
      done(null); return;
    }
    if (list && base && !force && Date.now() - base.at < STALE) { done(null); return; }
    loading.push(done);
    if (loading.length > 1) return;
    /* The first playlist and the others side by side; the screen is put together once all have answered. */
    var urls = [state.url].concat(state.more.map(function (m) { return m.url; })), left = urls.length, first = state.url, any = false;
    urls.forEach(function (u) {
      P.request({ url: u, timeout: 45000 }, function (r) {
        var got = r.status === 200 ? parse(r.text) : null, err = got && got.channels.length ? '' : r.status !== 200 ? (r.status ? 'HTTP ' + r.status : 'offline') : got ? 'empty' : 'format', waiting;
        if (u === first) {
          if (!err) { base = got; loadErr = ''; loadWhat = null; }
          else { loadErr = err; loadWhat = err === 'format' ? what(r) : null; }
        } else others[u] = { got: err ? (others[u] && others[u].got) || null : got, err: err, at: Date.now() };
        if (!err) any = true;
        if (--left) return;
        waiting = loading; loading = [];
        /* One's own channels and the other playlists still play when the first cannot be read. */
        if (base || any || state.own.length) { compose(); if (any) { guideFor(list); laterFind(); } }
        waiting.forEach(function (fn) { fn(base ? null : loadErr || null); });
      });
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
  function hostOf(u) { var m = /^https?:\/\/(?:[^@\/]*@)?([^\/:?#]+)/i.exec(u || ''); return m ? m[1] : ''; }
  function host() { return hostOf(state.url); }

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
  /* How many seconds the player loads ahead. */
  function aheadFor() { return state.buf || 6; }
  /* A channel that stops twice within two minutes of playing has a server that sends the picture late:
     with the automatic setting it is remembered (state.slow), and 'slow' tells Live TV, which can play it
     from the timeshift recording instead (main.js ltSmooth). Loading more ahead in the TV's player did
     not help on the owner's TV: after each stop it only waited longer. */
  function stalled(url) {
    var now = Date.now();
    player.stalls++;
    if (now - (player.resumedAt || 0) < 15000) return; /* waking from a pause is not the server */
    player.stallAt = (player.stallAt || []).filter(function (t) { return now - t < 120000; });
    player.stallAt.push(now);
    if (state.buf || player.stallAt.length < 2 || player.slowTold) return;
    player.slowTold = true;
    state.slow[url] = '1';
    trimSlow(); persist();
    setTimeout(function () { if (player.url === url) emit('slow'); }, 0);
  }
  /* Some channels never say they stop: the TV's player stays playing while only a still picture now and
     then comes, without sound (seen on the owner's TV). Its play time then falls behind the clock: when
     over 8 s it moves less than half as far, that counts as a stop too. */
  var WATCH = 8000;
  function watch(a, url) {
    var last = null;
    clearInterval(player.watch);
    if (typeof a.getCurrentTime !== 'function') return;
    player.watch = setInterval(function () {
      var st, t, now = Date.now();
      if (player.url !== url || player.mode !== 'avplay') { clearInterval(player.watch); return; }
      try { st = a.getState(); t = +a.getCurrentTime() || 0; } catch (e) { last = null; return; }
      if (st !== 'PLAYING' || player.pct >= 0 || !player.played) { last = null; return; }
      /* A player that gives no play time (always 0) is not judged. */
      if (!last || t < last.t || t <= 0) { last = { at: now, t: t }; return; }
      if (now - last.at < WATCH) return;
      if (t - last.t < (now - last.at) * 0.5) { player.lags = (player.lags || 0) + 1; stalled(url); }
      last = { at: now, t: t };
    }, 1000);
  }
  function trimSlow() { var k = Object.keys(state.slow); if (k.length > 300) k.slice(0, k.length - 300).forEach(function (u) { delete state.slow[u]; }); }
  /* ---------- the picture's shape (0.80.21) ----------
     As it comes (the TV keeps its shape, with black bars where it does not fit), filling the screen
     (stretched), or, on Android, zoomed in by a third (a 4:3 picture sent inside a 16:9 one, a film
     with bars above and below: its edges are cut off). A 16:9 picture looks the same as it comes and
     filled. Samsung's AVPlay knows letterbox, full screen and its own automatic mode, and its picture box
     takes no negative place, so it cannot zoom (0.80.22); the box's player is a box larger than the
     screen. The browser's video (timeshift, recordings) takes it from a class on the page. */
  var SHAPES = ['fit', 'fill', 'zoom'];
  function zoomable() { return !!window.HomeDeckAndroid || !window.tizen; }
  function shapes() { return zoomable() ? SHAPES : SHAPES.slice(0, 2); }
  function shapeOf(url) { return shapes().indexOf(state.shape[url]) > 0 ? state.shape[url] : 'fit'; }
  function shapeAv(a, m) {
    if (m === 'zoom' && zoomable()) a.setDisplayRect(-320, -180, 2560, 1440); else a.setDisplayRect(0, 0, 1920, 1080);
    try { a.setDisplayMethod(m === 'fill' ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN' : 'PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e) { /* older TVs */ }
    return true;
  }
  function shapeClass(m) {
    var el = document.documentElement;
    el.className = el.className.replace(/(^|\s)ltv-shape-\w+/g, '') + (m !== 'fit' ? ' ltv-shape-' + m : '');
  }
  /* The shape for this stream, now: the TV's player if it plays, and the page's video. */
  function useShape(url) {
    var m = shapeOf(url), a = av(), ok = true;
    shapeClass(m);
    if (a && player.mode === 'avplay' && player.url === url) { try { ok = shapeAv(a, m); } catch (e) { ok = m !== 'zoom'; } }
    return ok;
  }
  /* -> false when this TV's player would not zoom. */
  function setShape(n, m) {
    var c = channel(n);
    if (!c || shapes().indexOf(m) < 0) return true;
    if (m === 'fit') delete state.shape[c.url]; else state.shape[c.url] = m;
    persist();
    /* Only the channel playing changes on the screen. */
    return c.url === player.url ? useShape(c.url) : true;
  }
  function play(url, host, on) {
    shapeClass(shapeOf(url));
    player.on = on; player.url = url; player.stalls = 0; player.played = false; player.stallAt = []; player.slowTold = false; player.pct = -1;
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
    player.played = false; player.stallAt = []; player.slowTold = false; player.pct = -1; player.ahead = aheadFor(url);
    try {
      a.open(url);
      shapeAv(a, shapeOf(url));
      /* Start an adaptive stream at its best quality instead of its lowest, and keep a few seconds in
         hand, so a slow moment on the server does not freeze or blur the picture at once. */
      try { a.setStreamingProperty('ADAPTIVE_INFO', 'STARTBITRATE=HIGHEST'); } catch (e) { /* not adaptive, or an older TV */ }
      try { a.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', player.ahead); a.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', player.ahead); } catch (e) { /* the TV's own */ }
      a.setListener({
        onbufferingstart: function () { if (player.url === url) { player.pct = 0; emit('buffering'); if (player.played) stalled(url); } },
        onbufferingprogress: function (pc) { if (player.url === url) player.pct = +pc || 0; },
        onbufferingcomplete: function () { if (player.url === url) { player.pct = -1; emit('playing'); } },
        onstreamcompleted: function () { if (player.url === url) emit('ended'); },
        onerror: function (e) { if (player.url === url) emit('error', String(e && (e.name || e) || '')); }
      });
      emit('loading');
      watch(a, url);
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
      v.addEventListener('waiting', function () { emit('buffering'); if (player.played) stalled(player.url); });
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
      if (player.mode === 'avplay' && a) { player.resumedAt = Date.now(); a.play(); emit('playing'); return true; }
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
  /* ---------- whether a channel answers (0.80.20) ----------
     Two things are kept by stream address: how the channel last went when it was played (it played, or
     the player gave up), and what a short check found. The check asks for the channel's list (a master
     list is followed to its first stream) and for the newest part it names, only until the part's answer
     starts: nothing is downloaded. The channel list and the guide mark a channel that did not answer;
     from 0.80.40 the mark stays until the channel answers again (no longer for a set time): a check
     that answers, or a play. A channel the player gave up on stays marked until it plays, or until a
     check at least 30 minutes later finds its server answering, since a server can answer while the
     stream still does not play. While Live TV is open, every channel is asked in turn (sweep). */
  var UP_KEY = 'cleanframe.iptv.up.v1', up = {}, upQueue = [], upBack = [], upBusy = 0, upHear = null, upSaveT = null;
  /* Turned off in Settings (for providers that allow one connection at a time): kept apart from the
     playlist, so forgetting it, or having none yet, keeps the choice. */
  var OFF_KEY = 'cleanframe.iptv.nocheck.v1', upOff = false;
  /* The ad marker test (0.80.27–0.80.28) is gone; its switch is forgotten. */
  try { localStorage.removeItem('cleanframe.iptv.adtest.v1'); } catch (e) { /* nothing kept */ }
  try { upOff = localStorage.getItem(OFF_KEY) === '1'; } catch (e) { upOff = false; }
  try { up = JSON.parse(localStorage.getItem(UP_KEY) || '{}') || {}; } catch (e) { up = {}; }
  if (typeof up !== 'object' || up instanceof Array) up = {};
  function upSave() {
    clearTimeout(upSaveT);
    upSaveT = setTimeout(function () {
      var now = Date.now(), keys = Object.keys(up);
      /* Old answers go; a channel still marked is kept until it answers. */
      keys.forEach(function (k) { var u = up[k], t = Math.max(u.p ? u.p.at : 0, u.c ? u.c.at : 0); if (now - t > 12 * 3600000 && !down(k)) delete up[k]; });
      keys = Object.keys(up);
      if (keys.length > 400) keys.sort(function (a, b) { return Math.max(up[a].p ? up[a].p.at : 0, up[a].c ? up[a].c.at : 0) - Math.max(up[b].p ? up[b].p.at : 0, up[b].c ? up[b].c.at : 0); })
        .slice(0, keys.length - 400).forEach(function (k) { delete up[k]; });
      try { localStorage.setItem(UP_KEY, JSON.stringify(up)); } catch (e) { /* this session only */ }
    }, 1500);
  }
  /* by: 'play' (the player) or 'check'. */
  function upMark(url, ok, why, by) {
    var u;
    if (!url) return;
    u = up[url] = up[url] || {};
    u[by === 'play' ? 'p' : 'c'] = { ok: !!ok, at: Date.now(), why: ok ? '' : String(why || '').slice(0, 40) };
    upSave();
    if (upHear) try { upHear(url); } catch (e) { /* the screen redraws later */ }
  }
  /* -> null, or { why, at, by } when the channel did not answer. */
  function down(url) {
    var u = up[url], p = u && u.p, c = u && u.c;
    if (!u) return null;
    if (p && !p.ok && !(c && c.ok && c.at - p.at >= 30 * 60000)) return { why: p.why, at: p.at, by: 'play' };
    if (c && !c.ok && !(p && p.ok && p.at > c.at)) return { why: c.why, at: c.at, by: 'check' };
    return null;
  }
  /* The answer of an address only, until it starts: { status }. */
  function reach(url, done) {
    var x = new XMLHttpRequest(), over = false;
    function finish(st) { if (over) return; over = true; try { x.abort(); } catch (e) { /* done */ } done(st); }
    try {
      x.open('GET', url, true);
      x.timeout = 8000;
      x.onreadystatechange = function () { if (x.readyState >= 2) finish(x.status); };
      x.onerror = x.ontimeout = function () { finish(0); };
      x.send(null);
    } catch (e) { finish(0); }
  }
  /* -> done(ok, why): why is 'offline', 'HTTP 404', 'page', 'empty' or 'format'. */
  function answers(url, depth, done) {
    probe(url, function (r) {
      var t = r.text, v, segs;
      if (r.media) { done(true, ''); return; }
      if (r.status !== 200) { done(false, r.status ? 'HTTP ' + r.status : 'offline'); return; }
      if (/<MPD[\s>]/.test(t)) { done(true, ''); return; }
      if (/^\s*</.test(t)) { done(false, 'page'); return; }
      if (/#EXT-X-STREAM-INF/i.test(t)) {
        v = /#EXT-X-STREAM-INF[^\n]*\r?\n(?:#[^\n]*\r?\n|\s*\r?\n)*([^#\s][^\r\n]*)/i.exec(t);
        if (!v || depth > 1) { done(false, 'empty'); return; }
        answers(resolve(url, v[1].trim()), depth + 1, done);
        return;
      }
      if (/#EXTINF/i.test(t)) {
        segs = t.split(/\r?\n/).filter(function (l) { return l && l.charAt(0) !== '#' && /\S/.test(l); });
        if (!segs.length) { done(true, ''); return; }
        reach(resolve(url, segs[segs.length - 1].trim()), function (st) { done(st >= 200 && st < 400, st ? 'HTTP ' + st : 'offline'); });
        return;
      }
      done(false, t.trim() ? 'format' : 'empty');
    });
  }
  /* An answer holds for 10 minutes, a failure for 2 (0.80.40: 15 and 3 before). */
  function upFresh(url) { var c = up[url] && up[url].c; return !!c && Date.now() - c.at < (c.ok ? 10 : 2) * 60000; }
  function upNext() {
    var url;
    while (upBusy < 1 && (upQueue.length || upBack.length)) {
      url = upQueue.length ? upQueue.shift() : upBack.shift();
      if (upFresh(url)) continue;
      upBusy++;
      (function (u) { answers(u, 0, function (ok, why) { upBusy--; upMark(u, ok, why, 'check'); upNext(); }); }(url));
    }
  }
  /* Checks these addresses, one at a time, unless checked a little while ago; the newest ask comes first. */
  function checkUp(urls) {
    var add = (urls || []).filter(function (u) { return u && !upFresh(u); });
    upQueue = add.concat(upQueue.filter(function (u) { return add.indexOf(u) < 0; })).slice(0, 60);
    upNext();
  }
  /* Every channel of the playlists, in the background after the ones on the screen: those asked longest
     ago (or never) first; the one playing (skip) is left alone. Called again and again while Live TV is
     open, it asks only what is no longer fresh. */
  function sweep(skip) {
    var seen = {}, out = [];
    if (upOff) { upBack = []; return; }
    (list ? list.channels : []).forEach(function (c) { if (c.url && c.url !== skip && !seen[c.url] && !upFresh(c.url) && upQueue.indexOf(c.url) < 0) { seen[c.url] = 1; out.push(c.url); } });
    out.sort(function (a, b) { return (up[a] && up[a].c ? up[a].c.at : 0) - (up[b] && up[b].c ? up[b].c.at : 0); });
    upBack = out;
    upNext();
  }
  /* How the playlists' channels answered, for Settings (0.80.42): { ok, down, unknown }. */
  function upCount() {
    var out = { ok: 0, down: 0, unknown: 0 }, seen = {};
    (list ? list.channels : []).forEach(function (c) {
      var u = c.url && up[c.url];
      if (!c.url || seen[c.url]) return;
      seen[c.url] = 1;
      if (down(c.url)) out.down++; else if (u && ((u.c && u.c.ok) || (u.p && u.p.ok))) out.ok++; else out.unknown++;
    });
    return out;
  }
  /* The channel being tuned, now: done(ok, why) (the result is kept too). */
  function checkNow(url, done) { answers(url, 0, function (ok, why) { upMark(url, ok, why, 'check'); if (done) done(ok, why); }); }


  /* ---------- sound tracks ----------
     A stream can carry more than one sound track (a dubbed film with its original sound, say). With
     AVPlay: getTotalTrackInfo lists them, getCurrentStreamInfo says which plays, setSelectTrack changes
     it. -> { list: [{ index, lang, codec, ch }], cur: index or -1 }; an empty list where the player cannot
     tell (the browser's own video). */
  function extra(t) { try { return typeof t.extra_info === 'string' ? JSON.parse(t.extra_info) : t.extra_info || {}; } catch (e) { return {}; } }
  function audio() {
    var a = av(), out = { list: [], cur: -1 }, all, now, i, x;
    if (player.mode !== 'avplay' || !a || !a.getTotalTrackInfo) return out;
    try {
      all = a.getTotalTrackInfo() || [];
      for (i = 0; i < all.length; i++) {
        if (all[i].type !== 'AUDIO') continue;
        x = extra(all[i]);
        out.list.push({ index: +all[i].index, lang: String(x.language || x.lang || '').toLowerCase().slice(0, 12), codec: String(x.fourCC || x.codec || '').slice(0, 12), ch: +x.channels || 0 });
      }
      now = a.getCurrentStreamInfo ? a.getCurrentStreamInfo() || [] : [];
      for (i = 0; i < now.length; i++) if (now[i].type === 'AUDIO') out.cur = +now[i].index;
    } catch (e) { /* not ready yet */ }
    return out;
  }
  function selectAudio(index) {
    var a = av();
    if (player.mode !== 'avplay' || !a || !a.setSelectTrack) return false;
    try { a.setSelectTrack('AUDIO', index); return true; } catch (e) { return false; }
  }
  /* Channel n plays the track chosen (and kept) for it. */
  function chooseAudio(n, index) {
    var c = channel(n), t = audio(), i, at = -1;
    for (i = 0; i < t.list.length; i++) if (t.list[i].index === index) at = i;
    if (!c || at < 0 || !selectAudio(index)) return false;
    /* By language, unless the stream has none, or two of the same: then by place. */
    state.audio[c.url] = t.list[at].lang && t.list[at].lang !== 'und' && t.list.filter(function (x) { return x.lang === t.list[at].lang; }).length === 1 ? 'lang:' + t.list[at].lang : 'at:' + at;
    persist();
    return true;
  }
  /* A track chosen while the channel plays from timeshift: kept the same way, for live and later. */
  function keepAudio(n, lang, at, single) {
    var c = channel(n);
    if (!c || at < 0) return false;
    state.audio[c.url] = lang && lang !== 'und' && single ? 'lang:' + lang : 'at:' + at;
    persist();
    return true;
  }
  /* Once a channel plays: the track kept for it, when the stream has it and it is not playing already. */
  /* Once the channel plays, its kept track. A TV was seen to go on reporting the track chosen on the
     last stream after the next one opened, while it played that stream's first track; asked for the
     track it believed was playing, it did nothing. So when the kept track is the one reported, another
     is chosen first and the kept one a moment later. done() follows the change. */
  function keptAudio(n, done) {
    var c = channel(n), want = c && state.audio[c.url], url = player.url, t, i, pick = null, other = null;
    if (!want || c.url !== url) return false;
    t = audio();
    for (i = 0; i < t.list.length; i++) if (!pick && (want === 'lang:' + t.list[i].lang || want === 'at:' + i)) pick = t.list[i]; else if (other === null) other = t.list[i];
    if (!pick) return false;
    function later(f, ms) { setTimeout(function () { if (player.url === url) f(); }, ms); }
    if (pick.index !== t.cur) { if (!selectAudio(pick.index)) return false; if (done) later(done, 400); return true; }
    if (!other || !selectAudio(other.index)) return false;
    later(function () { selectAudio(pick.index); if (done) later(done, 400); }, 800);
    return true;
  }
  /* ---------- radio ----------
     A channel is taken for a radio before it plays when the playlist marks it (radio="true"), or its
     name, its playlist group or a group of one's own that holds it says Radio, Rádió or FM. Once it
     plays, the stream decides: no picture track, a radio; a picture, not. */
  var RADIO = /(^|[^a-z0-9\u00c0-\u024f])(r[a\u00e1]di[o\u00f3][sk]?|fm)([^a-z\u00c0-\u024f]|$)/i;
  function radioGuess(n) {
    var c = channel(n);
    if (!c) return false;
    return !!c.radio || RADIO.test(c.name) || RADIO.test(c.orig) || RADIO.test(c.group) || state.sets.some(function (s) { return RADIO.test(s.name) && s.list.indexOf(c.url) >= 0; });
  }
  /* true: the stream has a picture; false: sound only; null: not known (yet). */
  function hasVideo() {
    var a = av(), all, i, sound = false;
    try {
      if (player.mode === 'avplay' && a && a.getTotalTrackInfo) {
        all = a.getTotalTrackInfo() || [];
        for (i = 0; i < all.length; i++) { if (all[i].type === 'VIDEO') return true; if (all[i].type === 'AUDIO') sound = true; }
        return sound ? false : null;
      }
      if (player.mode === 'video' && player.video && player.video.readyState >= 2) return player.video.videoWidth > 0;
    } catch (e) { /* unknown */ }
    return null;
  }
  function stop() {
    var a = av();
    player.url = ''; player.on = null; clearInterval(player.watch);
    if (player.mode === 'avplay' && a) { try { a.stop(); } catch (e) { /* idle */ } try { a.close(); } catch (e) { /* idle */ } }
    if (player.video) { try { player.video.pause(); } catch (e) { /* idle */ } player.video.removeAttribute('src'); try { player.video.load(); } catch (e) { /* idle */ } }
    if (player.object && player.object.parentNode) player.object.parentNode.removeChild(player.object);
    player.mode = '';
  }

  window.FrameIPTV = {
    connected: function () { return !!(state.url || state.own.length); },
    hasPlaylist: function () { return !!state.url; },
    lists: lists, removeList: removeList, maxLists: MAX_LISTS,
    /* An address typed on the TV (0.80.38): checked and kept as one sent from the phone. */
    addText: function (text, onCode, done, more) { return received(String(text || ''), onCode || function () {}, done || function () {}, more || {}); },
    ownCount: function () { return state.own.length; },
    removeOwn: removeOwn,
    host: host, pair: pair, forget: forget, load: load,
    ready: function () { return !!list; },
    error: function () { return loadErr; },
    what: function () { return loadWhat; },
    loading: function () { return loading.length > 0; },
    channels: function () { return list ? list.channels : []; },
    groups: function () { return list ? list.groups : []; },
    loadedAt: function () { return list ? list.at : 0; },
    readAt: function () { return list && base ? base.at : 0; },
    channel: channel, lastIndex: lastIndex, remember: remember,
    play: play, stop: stop, pause: pause, resume: resume, info: info, mode: function () { return player.mode; },
    isFav: function (n) { return marked('fav', n); }, isHidden: function (n) { return marked('hide', n); },
    toggleFav: function (n) { return toggleMark('fav', n); }, toggleHidden: function (n) { return toggleMark('hide', n); },
    marksAt: function () { return marksAt; },
    /* How often the picture stopped to load since the channel started. */
    stalls: function () { return player.stalls || 0; },
    /* The setting: 0 = automatic. Changing it forgets which channels were found slow. */
    buffer: function () { return state.buf || 0; },
    nextBuffer: function () { state.buf = BUFFERS[(BUFFERS.indexOf(state.buf) + 1) % BUFFERS.length]; state.slow = {}; persist(); return state.buf; },
    /* How many channels load more ahead (automatic), and how far ahead the one playing loads, with how
       much of it is in (0-100, -1 when it is not loading). */
    slowCount: function () { return state.buf ? 0 : Object.keys(state.slow).length; },
    isSlow: function (url) { return !state.buf && !!state.slow[url]; },
    shape: function (n) { var c = channel(n); return c ? shapeOf(c.url) : 'fit'; }, shapes: shapes, setShape: setShape, useShape: useShape,
    checking: function () { return !upOff; }, setChecking: function (on) { upOff = !on; if (upOff) { upQueue = []; upBack = []; } try { if (upOff) localStorage.setItem(OFF_KEY, '1'); else localStorage.removeItem(OFF_KEY); } catch (e) { /* this session only */ } },
    down: down, upMark: upMark, checkUp: checkUp, checkNow: checkNow, sweep: sweep, upCount: upCount, onUp: function (fn) { upHear = fn; }, _up: function () { return up; },
    /* By hand, from the channel's options: play it from the recording (or no longer). */
    setSlow: function (url, on) { if (on) state.slow[url] = '1'; else delete state.slow[url]; trimSlow(); persist(); return !!state.slow[url]; },
    /* How often the play time fell behind the clock while the player said it was playing. */
    lags: function () { return player.lags || 0; },
    ahead: function () { return player.mode === 'avplay' ? { secs: player.ahead || aheadFor(player.url), pct: player.pct } : null; },
    /* Loads the TV's player while the playlist is read, so the first channel starts sooner. */
    prepare: function () { loadWebapis(function () {}); },
    onAir: onAir, schedule: schedule, hasGuide: function (n) { return !!(guide.by && guide.by[n]); },
    rename: rename, renamed: function (n) { var c = channel(n); return !!c && c.name !== c.orig; },
    logo: function (n) { var c = channel(n); return c ? state.logo[c.url] || '' : ''; }, setLogo: setLogo,
    reminders: reminders, toggleRemind: toggleRemind, dropRemind: dropRemind, reminded: function (n, s) { return remindAt(n, s) >= 0; }, byUrl: byUrl,
    tabs: function () { return tabsOf(state.tabs); }, setTabs: setTabs,
    sets: sets, addSet: addSet, renameSet: renameSet, dropSet: dropSet, inSet: inSet, toggleInSet: toggleInSet,
    sort: function () { return state.sort; }, nextSort: function () { state.sort = SORTS[(SORTS.indexOf(state.sort) + 1) % SORTS.length]; marksAt++; persist(); return state.sort; },
    radioGuess: radioGuess, hasVideo: hasVideo,
    audio: audio, chooseAudio: chooseAudio, keptAudio: keptAudio, keepAudio: keepAudio, audioKept: function (n) { var c = channel(n); return c ? state.audio[c.url] || '' : ''; },
    countries: countries, found: function (n) { var c = channel(n), f = c ? state.found[c.url] || '' : ''; return f === '-' ? '' : f; }, onFound: function (fn) { foundOn.push(fn); }, findLogos: findLogos,
    pairGuide: pairGuide, pairedGuide: function (n) { var c = channel(n); return c ? c.pin || '' : ''; },
    guideChannels: function () { return guide.list; },
    guide: function () { return { state: guide.state, why: guide.why, files: list ? list.epg.length : 0, channels: guide.by ? Object.keys(guide.by).length : 0, auto: list && list.auto ? list.auto.slice() : [] }; },
    guides: function () { return state.guides.slice(); },
    /* -> '' (added), 'bad', 'have' or 'full'. */
    addGuide: function (url) {
      url = String(url || '').trim();
      if (!okGuide(url)) return 'bad';
      if (state.guides.indexOf(url) >= 0) return 'have';
      if (state.guides.length >= MAX_GUIDES) return 'full';
      state.guides.push(url); guidesChanged(); return '';
    },
    removeGuide: function (url) { var n = state.guides.length; state.guides = state.guides.filter(function (u) { return u !== url; }); if (state.guides.length !== n) guidesChanged(); },
    guideAuto: function () { return state.guideAuto === true; },
    setGuideAuto: function (on) { state.guideAuto = !!on; guidesChanged(); },
    onGuide: function (fn) { guide.on.push(fn); },
    _parse: parse, _clean: cleanName, _paste: readPaste, _check: check, _received: received
  };
}());
