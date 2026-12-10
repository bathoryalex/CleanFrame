/* HomeDeck: what a radio stream is playing now, read from the stream itself.
   - Icecast and Shoutcast streams (a plain MP3 or AAC address): asked with "Icy-MetaData: 1", they put
     StreamTitle='Artist - Title'; into the audio every few kilobytes. The first one is read, then the
     request stops.
   - HLS (.m3u8): the playlist's #EXTINF line may carry the title (title="…" or "Artist - Title"); else
     the start of the newest segment is read for an ID3 tag (TIT2 title, TPE1 artist), at the head of a
     packed-audio segment or in an MPEG-TS segment's timed metadata.
   Read again every 25 seconds while the page is in view; after three tries in a row with nothing,
   it stops until the channel is tuned again. ES5 for the TV. */
(function () {
  'use strict';
  var EVERY = 25000, GIVE_UP = 3, HEAD = 16384, ICY_MAX = 98304;
  var cur = null;

  /* Reads an address as bytes (a string of char codes 0–255), at most max of them. */
  function read(url, max, headers, done) {
    var x = new XMLHttpRequest(), over = false, k;
    function finish(ok) {
      var t = '';
      if (over) return;
      over = true;
      try { t = x.responseText || ''; } catch (e) { t = ''; }
      try { x.abort(); } catch (e) { /* done */ }
      done(ok || t.length ? t.slice(0, max) : '', x);
    }
    try {
      x.open('GET', url, true);
      x.overrideMimeType('text/plain; charset=x-user-defined');
      for (k in headers) if (headers.hasOwnProperty(k)) x.setRequestHeader(k, headers[k]);
      x.timeout = 10000;
      x.onprogress = function () { var t = ''; try { t = x.responseText || ''; } catch (e) { /* not yet */ } if (t.length >= max || (max === ICY_MAX && icy(t))) finish(true); };
      x.onload = function () { finish(x.status >= 200 && x.status < 300); };
      x.onerror = x.ontimeout = function () { finish(false); };
      x.send(null);
    } catch (e) { finish(false); }
    return x;
  }
  function bytes(s, from, to) { var out = [], i; for (i = from; i < to && i < s.length; i++) out.push(s.charCodeAt(i) & 255); return out; }
  /* UTF-8 when it is, else Latin-1. */
  function utf8(s) { try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }
  function tidy(t) { return String(t || '').replace(/[\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–|]+|[\s\-–|]+$/g, '').slice(0, 160); }

  /* ---------- Icecast / Shoutcast ---------- */
  function icy(text) {
    var m = /StreamTitle='([\s\S]*?)';/.exec(text);
    return m ? tidy(utf8(m[1])) || null : null;
  }

  /* ---------- ID3v2 ---------- */
  function syncsafe(b, i) { return (b[i] & 127) * 2097152 + (b[i + 1] & 127) * 16384 + (b[i + 2] & 127) * 128 + (b[i + 3] & 127); }
  function textOf(b, from, to) {
    var enc = b[from], s = '', i, c;
    from++;
    if (enc === 1 || enc === 2) {
      var le = enc === 1 && b[from] === 255 && b[from + 1] === 254;
      if (enc === 1 && ((b[from] === 255 && b[from + 1] === 254) || (b[from] === 254 && b[from + 1] === 255))) from += 2;
      for (i = from; i + 1 < to; i += 2) { c = le ? b[i] + b[i + 1] * 256 : b[i] * 256 + b[i + 1]; if (!c) break; s += String.fromCharCode(c); }
      return s;
    }
    for (i = from; i < to && b[i]; i++) s += String.fromCharCode(b[i]);
    return enc === 3 ? utf8(s) : s;
  }
  /* b: bytes starting with "ID3". -> {title, artist} or null */
  function id3(b) {
    var ver = b[3], size = syncsafe(b, 6) + 10, i = 10, id, len, out = {}, desc, j;
    if (b[0] !== 73 || b[1] !== 68 || b[2] !== 51 || ver < 2 || ver > 4) return null;
    if (ver === 2) {
      while (i + 6 <= size && i + 6 <= b.length && b[i]) {
        id = String.fromCharCode(b[i], b[i + 1], b[i + 2]); len = b[i + 3] * 65536 + b[i + 4] * 256 + b[i + 5];
        if (id === 'TT2') out.title = textOf(b, i + 6, i + 6 + len); else if (id === 'TP1') out.artist = textOf(b, i + 6, i + 6 + len);
        i += 6 + len;
      }
    } else {
      if (b[5] & 64) i += ver === 4 ? syncsafe(b, 10) : (b[10] * 16777216 + b[11] * 65536 + b[12] * 256 + b[13]) + 4;
      while (i + 10 <= size && i + 10 <= b.length && b[i]) {
        id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
        len = ver === 4 ? syncsafe(b, i + 4) : b[i + 4] * 16777216 + b[i + 5] * 65536 + b[i + 6] * 256 + b[i + 7];
        if (len <= 0) break;
        if (id === 'TIT2') out.title = textOf(b, i + 10, i + 10 + len);
        else if (id === 'TPE1') out.artist = textOf(b, i + 10, i + 10 + len);
        else if (id === 'TXXX' && (b[i + 10] === 0 || b[i + 10] === 3)) {
          /* A user text frame: its description, a zero, then the value ("StreamTitle", "Artist - Title"). */
          for (j = i + 11; j < i + 10 + len && b[j]; j++);
          desc = textOf(b, i + 10, j);
          if (/^StreamTitle$/i.test(desc)) out.stream = textOf([b[i + 10]].concat(b.slice(j + 1, i + 10 + len)), 0, len);
        }
        i += 10 + len;
      }
    }
    return out.title || out.artist || out.stream ? out : null;
  }
  function joined(t) {
    if (!t) return null;
    if (t.stream) return tidy(t.stream) || null;
    return tidy(t.artist && t.title ? t.artist + ' – ' + t.title : t.title || t.artist) || null;
  }
  /* The payloads of an MPEG-TS segment, stream by stream (so a tag split over packets reads whole). */
  function tsPayloads(s) {
    var by = {}, i, b1, pid, afc, at, k = [];
    for (i = 0; i + 188 <= s.length; i += 188) {
      if (s.charCodeAt(i) !== 71) return k;
      b1 = s.charCodeAt(i + 1); pid = ((b1 & 31) << 8) | s.charCodeAt(i + 2); afc = (s.charCodeAt(i + 3) >> 4) & 3;
      at = i + 4;
      if (afc & 2) at += 1 + s.charCodeAt(at);
      if (!(afc & 1) || at >= i + 188) continue;
      if (!by.hasOwnProperty(pid)) { by[pid] = ''; k.push(pid); }
      by[pid] += s.slice(at, i + 188);
    }
    return k.map(function (p) { return by[p]; });
  }
  /* The start of a segment: its ID3 tag (packed audio), or one inside its MPEG-TS streams. */
  function fromSegment(s) {
    var parts = s.charCodeAt(0) === 71 ? tsPayloads(s) : [s], i, at, got;
    for (i = 0; i < parts.length; i++) {
      at = parts[i].indexOf('ID3');
      while (at >= 0) {
        got = joined(id3(bytes(parts[i], at, at + 8192)));
        if (got) return got;
        at = parts[i].indexOf('ID3', at + 3);
      }
    }
    return icy(s);
  }

  /* ---------- HLS ---------- */
  function resolve(base, rel) {
    var m;
    if (/^[a-z]+:\/\//i.test(rel)) return rel;
    m = /^([a-z]+:\/\/[^\/?#]+)([^?#]*)/i.exec(base);
    if (!m) return rel;
    if (rel.charAt(0) === '/') return rel.charAt(1) === '/' ? base.split(':')[0] + ':' + rel : m[1] + rel;
    return m[1] + m[2].replace(/[^\/]*$/, '') + rel;
  }
  /* From a media playlist: a title on its newest #EXTINF line, and its newest segment. */
  function fromPlaylist(text, base) {
    var lines = String(text).split(/\r?\n/), i, l, seg = '', title = null, inf, m, a, t;
    for (i = lines.length - 1; i >= 0; i--) {
      l = lines[i].trim();
      if (!seg && l && l.charAt(0) !== '#') { seg = resolve(base, l); continue; }
      if (seg && /^#EXTINF:/i.test(l)) { inf = l; break; }
    }
    if (inf) {
      t = /title="([^"]*)"/i.exec(inf); a = /artist="([^"]*)"/i.exec(inf);
      if (t || a) title = tidy(utf8((a ? a[1] : '') + (a && t ? ' – ' : '') + (t ? t[1] : '')));
      else { m = /^#EXTINF:[^,]*,(.*)$/i.exec(inf); if (m && / - /.test(m[1])) title = tidy(utf8(m[1])); }
    }
    return { seg: seg, title: title || null };
  }
  function hls(url, done, hop) {
    read(url, 262144, {}, function (text) {
      var m, p;
      if (!/#EXTM3U/.test(text)) { done(null); return; }
      m = /#EXT-X-STREAM-INF[^\n]*\n\s*([^#\s][^\r\n]*)/i.exec(text);
      if (m && !hop) { hls(resolve(url, m[1].trim()), done, 1); return; }
      p = fromPlaylist(text, url);
      if (p.title) { done(p.title); return; }
      if (!p.seg) { done(null); return; }
      read(p.seg, HEAD, {}, function (s) { done(s ? fromSegment(s) : null); });
    });
  }

  /* Stations often send their name or a slogan where the song would be ("Kossuth Radio", "Zeneben
     elso!", "Danko Radio – a magyar zene radioja"). A song names an artist and a title: "A - B". */
  function plain(s) { s = String(s || '').toLowerCase(); try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* old TV */ } return s.replace(/[^a-z0-9]+/g, ' ').trim(); }
  function song(t, station) {
    var full = plain(station), n = full.replace(/\b(radio|fm|hd)\b/g, ' ').replace(/\s+/g, ' ').trim(), parts;
    if (!t || !/\s[-\u2013\u2014]\s/.test(t)) return null;
    parts = t.split(/\s[-\u2013\u2014]\s/).map(plain);
    if (parts.some(function (x) { return x === full || x === n; })) return null;
    return t;
  }
  function once(url, done) {
    if (/\.m3u8?(\?|#|$)/i.test(url)) hls(url, done, 0);
    else read(url, ICY_MAX, { 'Icy-MetaData': '1' }, function (s) { done(s ? icy(s) : null); });
  }
  /* Calls on(title) with what plays now ('' when nothing is known), until stop(). One at a time. */
  function watch(url, on, station) {
    var me = { url: url, misses: 0, timer: null, off: false };
    stop();
    cur = me;
    function tick() {
      if (me.off) return;
      if (document.hidden) { me.timer = setTimeout(tick, EVERY); return; }
      once(url, function (t) {
        if (me.off) return;
        t = song(t, station || '');
        if (t) me.misses = 0; else me.misses++;
        on(t || '');
        if (me.misses < GIVE_UP) me.timer = setTimeout(tick, EVERY);
      });
    }
    tick();
    return me;
  }
  function stop() { if (cur) { cur.off = true; clearTimeout(cur.timer); cur = null; } }

  window.FrameRadioMeta = { watch: watch, stop: stop, _icy: icy, _id3: function (s) { return joined(id3(bytes(s, 0, s.length))); }, _segment: fromSegment, _playlist: fromPlaylist, _song: song };
})();
