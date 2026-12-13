/* Live TV programme guide: what is on now and next, from the XMLTV file a playlist names in its first
   line (#EXTM3U x-tvg-url="…"). ES5 only.

   A guide file is large (a country's file is about 2 MB packed, 14 MB as text), so the work is cut into
   short slices that leave the remote responsive: unpacking (the browser's own DecompressionStream where
   it has one, otherwise the small inflate below), then the scan for <programme> elements. Only the
   programmes of the playlist's own channels, from an hour ago to a day ahead, are kept.

   Guide channel ids rarely equal the playlist's tvg-id ("m1.HD.hu" for "M1.hu"), so both sides are
   reduced to keys: lower-case ASCII letters and digits, once whole and once without words such as HD or
   TV, from the id (without its country ending) and from the names. */
(function () {
  'use strict';
  var SLICE = 24, MAX_BYTES = 48 * 1024 * 1024, KEEP_BEFORE = 3600 * 1000, KEEP_AFTER = 30 * 3600 * 1000, MAX_FILES = 3;

  /* ---------- names to keys ---------- */
  var FOLD = { 'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'ą': 'a', 'ă': 'a', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'ę': 'e', 'ě': 'e',
    'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'ő': 'o', 'õ': 'o', 'ø': 'o', 'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
    'ű': 'u', 'ů': 'u', 'ý': 'y', 'ÿ': 'y', 'ç': 'c', 'č': 'c', 'ć': 'c', 'ď': 'd', 'ł': 'l', 'ľ': 'l', 'ĺ': 'l', 'ñ': 'n', 'ň': 'n', 'ń': 'n', 'ř': 'r',
    'ŕ': 'r', 'š': 's', 'ś': 's', 'ș': 's', 'ş': 's', 'ß': 'ss', 'ť': 't', 'ț': 't', 'ţ': 't', 'ž': 'z', 'ź': 'z', 'ż': 'z' };
  var SOFT = { hd: 1, fhd: 1, uhd: 1, sd: 1, tv: 1, channel: 1, csatorna: 1, televizio: 1, television: 1, televizija: 1 };
  function words(s) {
    s = String(s || '').toLowerCase().replace(/[^\u0000-\u007f]/g, function (c) { return FOLD[c] || ' '; });
    return s.match(/[a-z]+|\d+/g) || [];
  }
  function keysOf(s, out) {
    var w = words(s), whole = w.join(''), soft = w.filter(function (x) { return !SOFT[x]; }).join('');
    if (whole && out.indexOf(whole) < 0) out.push(whole);
    /* "TV2" stays "tv2": a key of a lone number would match too much. */
    if (soft.length > 1 && /[a-z]/.test(soft) && out.indexOf(soft) < 0) out.push(soft);
    return out;
  }
  /* "M1.hu" → "M1"; "EuronewsHungarian.fr" → "EuronewsHungarian". */
  function bareId(id) { return String(id || '').replace(/\.[a-z]{2}$/i, ''); }
  /* A playlist channel's keys, best first: its tvg-id, then its names, then the name before " / " or
     " (" and the part in brackets ("FEM3 (TV2 Klub)"). */
  function channelKeys(c) {
    var out = [], names = [c.tname, c.name, c.orig], i, m;
    if (c.id) keysOf(bareId(c.id), out);
    for (i = 0; i < names.length; i++) {
      if (!names[i]) continue;
      keysOf(names[i], out);
      keysOf(names[i].split(/\s+\/\s+|\s*\(/)[0], out);
      m = /\(([^)]+)\)/.exec(names[i]);
      if (m) keysOf(m[1], out);
    }
    return out;
  }

  /* ---------- which guide files ---------- */
  function fileName(u) { return String(u).split(/[?#]/)[0].split('/').pop(); }
  /* A playlist may name a hundred guide files (one per country). A short list is read whole; from a long
     one, only the files named after the playlist's own countries (tvg-country, or the ".hu" ending of
     tvg-id), such as epg_ripper_HU1.xml.gz. */
  function pick(urls, channels) {
    var count = {}, codes = [], out = [], i, m, c, k, re;
    urls = (urls || []).filter(function (u) { return /^https?:\/\/\S+$/i.test(u); });
    if (urls.length <= MAX_FILES) return urls.slice();
    for (i = 0; i < channels.length; i++) {
      c = channels[i];
      m = /^([a-z]{2})$/i.exec(c.country || '') || /\.([a-z]{2})$/i.exec(c.id || '');
      if (m) { k = m[1].toUpperCase(); count[k] = (count[k] || 0) + 1; }
    }
    for (k in count) if (count.hasOwnProperty(k)) codes.push(k);
    codes.sort(function (a, b) { return count[b] - count[a]; });
    for (i = 0; i < codes.length && out.length < MAX_FILES; i++) {
      if (count[codes[i]] * 5 < channels.length) break;
      re = new RegExp('(^|[^a-z])' + codes[i] + '\\d*\\.xml', 'i');
      urls.forEach(function (u) { if (out.length < MAX_FILES && out.indexOf(u) < 0 && re.test(fileName(u))) out.push(u); });
    }
    return out;
  }

  /* ---------- inflate (RFC 1951), in slices ---------- */
  var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258],
    LEXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
    DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577],
    DEXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13],
    CLORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function tree(lengths, num) {
    var t = { count: new Uint16Array(16), sym: new Uint16Array(num) }, offs = new Uint16Array(16), i, sum = 0;
    for (i = 0; i < num; i++) t.count[lengths[i]]++;
    t.count[0] = 0;
    for (i = 0; i < 16; i++) { offs[i] = sum; sum += t.count[i]; }
    for (i = 0; i < num; i++) if (lengths[i]) t.sym[offs[lengths[i]]++] = i;
    return t;
  }
  var FIXED = (function () {
    var l = new Uint8Array(288), d = new Uint8Array(30), i;
    for (i = 0; i < 144; i++) l[i] = 8;
    for (; i < 256; i++) l[i] = 9;
    for (; i < 280; i++) l[i] = 7;
    for (; i < 288; i++) l[i] = 8;
    for (i = 0; i < 30; i++) d[i] = 5;
    return { lit: tree(l, 288), dist: tree(d, 30) };
  }());
  function Inflater(data, at, size) {
    this.d = data; this.p = at; this.bits = 0; this.n = 0; this.out = new Uint8Array(Math.max(1024, size)); this.o = 0; this.last = false;
  }
  Inflater.prototype.bit = function () {
    if (!this.n) { if (this.p >= this.d.length) throw new Error('short'); this.bits = this.d[this.p++]; this.n = 8; }
    var b = this.bits & 1;
    this.bits >>>= 1; this.n--;
    return b;
  };
  Inflater.prototype.get = function (k) { var v = 0, i; for (i = 0; i < k; i++) v |= this.bit() << i; return v; };
  Inflater.prototype.sym = function (t) {
    var sum = 0, cur = 0, len = 0;
    do { cur = 2 * cur + this.bit(); len++; if (len > 15) throw new Error('code'); sum += t.count[len]; cur -= t.count[len]; } while (cur >= 0);
    return t.sym[sum + cur];
  };
  Inflater.prototype.room = function (k) {
    if (this.o + k <= this.out.length) return;
    var bigger = new Uint8Array(Math.max(this.out.length * 2, this.o + k));
    bigger.set(this.out.subarray(0, this.o)); this.out = bigger;
  };
  Inflater.prototype.codes = function (lit, dist) {
    var s, len, d, i, from;
    for (;;) {
      s = this.sym(lit);
      if (s < 256) { this.room(1); this.out[this.o++] = s; continue; }
      if (s === 256) return;
      s -= 257;
      if (s >= 29) throw new Error('length');
      len = LBASE[s] + this.get(LEXTRA[s]);
      s = this.sym(dist);
      if (s >= 30) throw new Error('distance');
      d = DBASE[s] + this.get(DEXTRA[s]);
      if (d > this.o) throw new Error('distance');
      this.room(len);
      for (i = 0, from = this.o - d; i < len; i++) this.out[this.o++] = this.out[from + i];
    }
  };
  Inflater.prototype.dynamic = function () {
    var hlit = this.get(5) + 257, hdist = this.get(5) + 1, hclen = this.get(4) + 4, cl = new Uint8Array(19), lens = new Uint8Array(hlit + hdist), i, n = 0, s, prev, rep, ct;
    for (i = 0; i < hclen; i++) cl[CLORDER[i]] = this.get(3);
    ct = tree(cl, 19);
    while (n < hlit + hdist) {
      s = this.sym(ct);
      if (s < 16) { lens[n++] = s; continue; }
      if (s === 16) { if (!n) throw new Error('repeat'); prev = lens[n - 1]; rep = 3 + this.get(2); }
      else if (s === 17) { prev = 0; rep = 3 + this.get(3); }
      else { prev = 0; rep = 11 + this.get(7); }
      if (n + rep > hlit + hdist) throw new Error('repeat');
      while (rep--) lens[n++] = prev;
    }
    this.codes(tree(lens.subarray(0, hlit), hlit), tree(lens.subarray(hlit), hdist));
  };
  /* One block; false once the last block is done. */
  Inflater.prototype.block = function () {
    if (this.last) return false;
    this.last = !!this.bit();
    var type = this.get(2), len;
    if (type === 0) {
      this.n = 0;
      if (this.p + 4 > this.d.length) throw new Error('short');
      len = this.d[this.p] | (this.d[this.p + 1] << 8); this.p += 4;
      if (this.p + len > this.d.length) throw new Error('short');
      this.room(len); this.out.set(this.d.subarray(this.p, this.p + len), this.o); this.o += len; this.p += len;
    } else if (type === 1) this.codes(FIXED.lit, FIXED.dist);
    else if (type === 2) this.dynamic();
    else throw new Error('block');
    return !this.last;
  };
  /* The gzip header's length; -1 when the bytes are not gzip. */
  function gzipStart(b) {
    if (b.length < 18 || b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) return -1;
    var flags = b[3], p = 10;
    if (flags & 4) p += 2 + (b[p] | (b[p + 1] << 8));
    if (flags & 8) { while (p < b.length && b[p]) p++; p++; }
    if (flags & 16) { while (p < b.length && b[p]) p++; p++; }
    if (flags & 2) p += 2;
    return p < b.length ? p : -1;
  }
  function gunzipSliced(b, done) {
    var start = gzipStart(b), size = b.length >= 4 ? (b[b.length - 4] | (b[b.length - 3] << 8) | (b[b.length - 2] << 16) | (b[b.length - 1] << 24)) >>> 0 : 0, inf;
    if (start < 0) { done(null); return; }
    inf = new Inflater(b, start, Math.min(size || b.length * 8, MAX_BYTES * 4));
    (function step() {
      var until = Date.now() + SLICE, more = true;
      try { while (more && Date.now() < until) more = inf.block(); } catch (e) { done(null); return; }
      if (more) setTimeout(step, 0); else done(inf.out.subarray(0, inf.o));
    }());
  }
  function gunzip(b, done) {
    var stream;
    if (gzipStart(b) < 0) { done(null); return; }
    try {
      if (window.DecompressionStream && window.Response && !FrameEPG.noNative) {
        stream = new Response(b).body.pipeThrough(new DecompressionStream('gzip'));
        new Response(stream).arrayBuffer().then(function (ab) { done(new Uint8Array(ab)); }, function () { gunzipSliced(b, done); });
        return;
      }
    } catch (e) { /* the inflate below */ }
    gunzipSliced(b, done);
  }

  /* ---------- bytes to text ---------- */
  function utf8(b, done) {
    var parts = [], i = 0, c, c2, c3, c4, buf, cp;
    if (window.TextDecoder) { try { done(new TextDecoder('utf-8').decode(b)); return; } catch (e) { /* below */ } }
    (function step() {
      var until = Date.now() + SLICE;
      while (i < b.length && Date.now() < until) {
        buf = [];
        while (i < b.length && buf.length < 8192) {
          c = b[i++];
          if (c < 0x80) buf.push(c);
          else if (c < 0xe0) { c2 = b[i++] & 63; buf.push(((c & 31) << 6) | c2); }
          else if (c < 0xf0) { c2 = b[i++] & 63; c3 = b[i++] & 63; buf.push(((c & 15) << 12) | (c2 << 6) | c3); }
          else { c2 = b[i++] & 63; c3 = b[i++] & 63; c4 = b[i++] & 63; cp = (((c & 7) << 18) | (c2 << 12) | (c3 << 6) | c4) - 0x10000; buf.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023)); }
        }
        parts.push(String.fromCharCode.apply(null, buf));
      }
      if (i < b.length) setTimeout(step, 0); else done(parts.join(''));
    }());
  }

  /* ---------- XMLTV ---------- */
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function unescapeXml(s) {
    return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (all, e) {
      if (e.charAt(0) === '#') { var n = e.charAt(1).toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0xffff ? String.fromCharCode(n) : ''; }
      return ENT.hasOwnProperty(e.toLowerCase()) ? ENT[e.toLowerCase()] : all;
    }).replace(/\s+/g, ' ').trim();
  }
  function xattr(s, name) { var m = new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"').exec(s) || new RegExp('\\b' + name + "\\s*=\\s*'([^']*)'").exec(s); return m ? m[1] : ''; }
  /* "20261209183000 +0100" → ms. Without an offset, the TV's own time. */
  function xtime(s) {
    var m = /^(\d{4})(\d\d)(\d\d)(\d\d)?(\d\d)?(\d\d)?\s*(?:([+-])(\d\d):?(\d\d))?/.exec(String(s || '').trim()), t;
    if (!m) return NaN;
    if (!m[7]) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
    t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    return t - (m[7] === '-' ? -1 : 1) * (+m[8] * 60 + +m[9]) * 60000;
  }
  /* Which playlist channels each guide channel feeds: the exact tvg-id first, then the keys. A playlist
     channel takes the first guide channel that matches it. */
  function Matcher(channels) {
    var i, j, k, c, keys, w;
    this.exact = {}; this.byKey = {}; this.byFirst = {}; this.taken = {}; this.decided = {}; this.names = {}; this.pins = {};
    for (i = 0; i < channels.length; i++) {
      c = channels[i];
      /* Paired by hand: that guide channel (or none, '-') and nothing else. */
      if (c.pin) { k = c.pin.toLowerCase(); (this.pins[k] = this.pins[k] || []).push(c.n); this.taken[c.n] = '-'; continue; }
      if (c.id) { k = c.id.toLowerCase(); (this.exact[k] = this.exact[k] || []).push(c.n); }
      keys = channelKeys(c);
      for (j = 0; j < keys.length; j++) (this.byKey[keys[j]] = this.byKey[keys[j]] || []).push(c.n);
      /* The first word of a longer name, for a channel that has dropped the rest ("RTL Klub" is "RTL"). */
      w = words(String(c.tname || c.name).split(/\s+\/\s+|\s*\(/)[0]);
      if (w.length > 1 && w[0].length > 1 && /[a-z]/.test(w[0])) (this.byFirst[w[0]] = this.byFirst[w[0]] || []).push(c.n);
    }
  }
  /* stage 1: the exact tvg-id; 2: the keys; 3 (the default): also the first word of a longer name, when
     only one channel left has it. Stages 1 and 2 decide only when they find a channel. */
  Matcher.prototype.channels = function (id, stage) {
    var got, keys, i, self = this, list, free = function (n) { return !self.taken[n]; }, pinned = this.pins[id.toLowerCase()] || [];
    if (this.decided.hasOwnProperty(id)) return this.decided[id];
    stage = stage || 3;
    got = (this.exact[id.toLowerCase()] || []).filter(free);
    if (!got.length && stage > 1) {
      keys = keysOf(bareId(id), []);
      (this.names[id] || []).forEach(function (n) { keysOf(n, keys); });
      for (i = 0; i < keys.length && !got.length; i++) got = (this.byKey[keys[i]] || []).filter(free);
      /* Here only the guide's whole names count: "Sláger TV" is not "Sláger FM". */
      keys = [words(bareId(id)).join('')].concat((this.names[id] || []).map(function (n) { return words(n).join(''); }));
      for (i = 0; stage > 2 && i < keys.length && !got.length; i++) {
        list = (this.byFirst[keys[i]] || []).filter(free);
        if (list.length === 1) got = list;
      }
    }
    if (!got.length && stage < 3) return pinned;
    got.forEach(function (n) { self.taken[n] = id; });
    this.decided[id] = pinned.length ? pinned.concat(got) : got;
    return this.decided[id];
  };
  /* by[n] = [{s, e, t, d, and o, y, g, x when the guide has them}] sorted by start, merged into what earlier files gave. all[id] = {id, name, n}
     counts every guide channel's programmes, for pairing a channel by hand. */
  function scan(text, matcher, by, done, all) {
    var first = text.indexOf('<programme'), head = first < 0 ? text : text.slice(0, first), m, re, now = Date.now(), from = now - KEEP_BEFORE, to = now + KEEP_AFTER, found = 0, ids = [];
    re = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/g;
    while ((m = re.exec(head))) {
      var id = xattr(m[1], 'id'), names = [], dn = /<display-name[^>]*>([\s\S]*?)<\/display-name>/g, d;
      while ((d = dn.exec(m[2]))) names.push(unescapeXml(d[1]));
      if (id) { matcher.names[id] = names; ids.push(id); if (all && !all.hasOwnProperty(id)) all[id] = { id: id, name: names[0] || id, n: 0 }; }
    }
    /* Exact ids first, then the keys, then first words, so a looser match earlier in the file cannot
       take a channel that a closer one names later. */
    [1, 2, 3].forEach(function (stage) { ids.forEach(function (x) { matcher.channels(x, stage); }); });
    if (first < 0) { done(0); return; }
    re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
    re.lastIndex = first;
    (function step() {
      var until = Date.now() + SLICE, count = 0, ns, s, e, t, d, tm, i, cid, x;
      for (;;) {
        if (++count % 256 === 0 && Date.now() >= until) break;
        m = re.exec(text);
        if (!m) { done(found); return; }
        cid = xattr(m[1], 'channel');
        if (all && all.hasOwnProperty(cid)) all[cid].n++;
        ns = matcher.channels(cid);
        if (!ns.length) continue;
        s = xtime(xattr(m[1], 'start')); e = xtime(xattr(m[1], 'stop'));
        if (isNaN(s) || s > to || (!isNaN(e) && e < from)) continue;
        tm = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(m[2]);
        t = tm ? unescapeXml(tm[1]).slice(0, 160) : '';
        if (!t) continue;
        tm = /<desc\b[^>]*>([\s\S]*?)<\/desc>/.exec(m[2]);
        d = tm ? unescapeXml(tm[1]).slice(0, 1600) : '';
        x = { s: s, e: isNaN(e) ? 0 : e, t: t, d: d };
        about(x, m[2]);
        for (i = 0; i < ns.length; i++) (by[ns[i]] = by[ns[i]] || []).push(x);
        found++;
      }
      setTimeout(step, 0);
    }());
  }
  /* What finds a film's ratings (assets/ratings.js): the original English title when the guide gives one
     beside the local title, the year, the director, and whether it is an episode of a series. Only kept
     when the guide has them, so a guide without them costs nothing. */
  function about(x, body) {
    var tm = /<title\b[^>]*\blang=["']en["'][^>]*>([\s\S]*?)<\/title>/.exec(body), o, y, g;
    o = tm ? unescapeXml(tm[1]).replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (o && o !== x.t) x.o = o;
    y = /<date>\s*(\d{4})/.exec(body);
    if (y && +y[1] > 1880 && +y[1] < 2100) x.y = +y[1];
    g = /<director>([\s\S]*?)<\/director>/.exec(body);
    if (g) { g = unescapeXml(g[1]).replace(/\s+/g, ' ').trim().slice(0, 60); if (g) x.g = g; }
    if (/<episode-num\b|<sub-title\b/.test(body)) x.x = 1;
  }
  function tidy(by) {
    var n, list, i, out;
    for (n in by) {
      if (!by.hasOwnProperty(n)) continue;
      list = by[n].sort(function (a, b) { return a.s - b.s; });
      out = [];
      for (i = 0; i < list.length; i++) {
        if (out.length && out[out.length - 1].s === list[i].s) continue;
        if (!list[i].e) list[i].e = i + 1 < list.length ? list[i + 1].s : list[i].s + 3600 * 1000;
        out.push(list[i]);
      }
      by[n] = out;
    }
    return by;
  }

  /* ---------- loading ---------- */
  function fetchBytes(url, done) {
    var x = new XMLHttpRequest(), finished = false;
    function finish(ok) {
      if (finished) return; finished = true;
      var b = ok && x.status === 200 && x.response ? new Uint8Array(x.response) : null;
      done(b && b.length && b.length <= MAX_BYTES ? b : null, x.status || 0);
    }
    try {
      x.open('GET', url, true);
      x.responseType = 'arraybuffer';
      x.timeout = 120000;
      x.onload = function () { finish(true); }; x.onerror = x.ontimeout = x.onabort = function () { finish(false); };
      x.send(null);
    } catch (e) { finish(false); }
  }
  function textOf(b, done) {
    if (gzipStart(b) >= 0) gunzip(b, function (raw) { if (raw) utf8(raw, done); else done(''); });
    else utf8(b, done);
  }
  /* The guide's channels that have programmes, by name: what a channel can be paired with by hand. */
  function listOf(all) {
    var out = [], id;
    for (id in all) if (all.hasOwnProperty(id) && all[id].n) out.push({ id: id, name: String(all[id].name).replace(/\s+/g, ' ').trim().slice(0, 80) || id });
    return out.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0; }).slice(0, 3000);
  }
  /* done(err, {by, at, files, list}, list): err '' when at least one file gave programmes for the list. */
  function load(urls, channels, done) {
    var files = pick(urls, channels), matcher = new Matcher(channels), by = {}, all = {}, i = 0, found = 0, last = '';
    if (!files.length) { done(urls && urls.length ? 'no file' : 'none', null); return; }
    (function next() {
      /* Without a match the guide's channels still come, to pair by hand. */
      if (i >= files.length) { done(found ? '' : last || 'no match', found ? { by: tidy(by), at: Date.now(), files: files.length, list: listOf(all) } : null, listOf(all)); return; }
      fetchBytes(files[i++], function (b, status) {
        if (!b) { last = status ? 'HTTP ' + status : 'offline'; next(); return; }
        textOf(b, function (text) {
          if (!/<tv\b/.test(text.slice(0, 4096))) { last = 'format'; next(); return; }
          scan(text, matcher, by, function (n) { found += n; text = null; next(); }, all);
        });
      });
    }());
  }
  /* The programme on at time t (now when left out) and the one after it. */
  function at(list, t) {
    var i;
    t = t || Date.now();
    if (!list) return null;
    for (i = 0; i < list.length; i++) {
      if (list[i].e <= t) continue;
      if (list[i].s > t) return { now: null, next: list[i] };
      return { now: list[i], next: list[i + 1] && list[i + 1].s - list[i].e < 6 * 3600 * 1000 ? list[i + 1] : null };
    }
    return null;
  }

  /* The programmes that overlap [from, to). */
  function between(list, from, to) {
    var out = [], i;
    for (i = 0; list && i < list.length; i++) if (list[i].e > from && list[i].s < to) out.push(list[i]);
    return out;
  }

  /* The guide channels most like playlist channel c, for pairing by hand: the same key first, then the
     most words in common ("RTL Klub" and "RTL"). */
  function suggest(c, list) {
    var mine = {}, keys = channelKeys(c), out = [];
    [c.name, c.orig, c.tname, bareId(c.id)].forEach(function (s) { words(s).forEach(function (w) { if ((w.length > 1 || /\d/.test(w)) && !SOFT[w]) mine[w] = 1; }); });
    (list || []).forEach(function (g, i) {
      var score = 0, gk = keysOf(bareId(g.id), keysOf(g.name, [])), j;
      for (j = 0; j < gk.length; j++) if (keys.indexOf(gk[j]) >= 0) { score = 10; break; }
      var own = words(g.name).filter(function (w) { return !SOFT[w]; }), inside = own.length > 0;
      words(g.name + ' ' + bareId(g.id)).forEach(function (w, k, all) { if (mine[w] && all.indexOf(w) === k) score += /\d/.test(w) ? 0.5 : 1; });
      /* "RTL" is wholly inside "RTL Klub"; "RTL Kettő" is not. */
      own.forEach(function (w) { if (!mine[w]) inside = false; });
      if (inside && score) score += 0.5;
      if (score >= 1) out.push({ g: g, s: score, i: i });
    });
    return out.sort(function (a, b) { return b.s - a.s || a.i - b.i; }).slice(0, 12).map(function (x) { return x.g; });
  }

  var FrameEPG = window.FrameEPG = { suggest: suggest, between: between, pick: pick, load: load, at: at, noNative: false, _keys: channelKeys, _time: xtime, _gunzip: gunzip, _scan: scan, _Matcher: Matcher };
}());
