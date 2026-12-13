/* Film ratings in the Live TV guide: the IMDb rating and the Metascore (Metacritic) of a film or series
   that the guide lists, from OMDb (www.omdbapi.com). Read only. ES5 only.

   IMDb and Metacritic offer no free public API; OMDb serves both scores and needs a personal API key
   (free at omdbapi.com, 1,000 requests a day). The phone page (docs/ratings/) takes the key and sends it
   to the TV encrypted, like the BKK key: the 32-byte key travels only in the QR code's URL fragment and
   the keystream is SHA-256(key | nonce | counter).

   A programme is looked up by the original English title the guide gives beside the local one, with its
   year when it is not an episode. Without an English title, only a film the guide gives a year and a
   director for is looked up by its own title. When the guide names the director, OMDb's answer must name
   the same one, so a different film of the same title shows no score rather than a wrong one. Answers
   are kept on the TV (scores for 30 days, "not found" for 7), so a programme costs one request. */
(function () {
  'use strict';
  var P = window.FramePKCE, STORE = 'cleanframe.ratings.v1', CACHE = 'cleanframe.ratings.cache.v1', API = 'https://www.omdbapi.com/',
    HIT_DAYS = 30, MISS_DAYS = 7, MAX_CACHE = 600, DAY = 86400000;
  if (!P) return;

  var state = (function () { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }()) || {};
  if (typeof state.key !== 'string' || !/^[A-Za-z0-9]{6,40}$/.test(state.key)) state.key = '';
  state.bad = !!state.bad;
  /* Requests today (OMDb counts per day), and when to try again after "Request limit reached". */
  state.day = typeof state.day === 'string' ? state.day : ''; state.used = +state.used || 0; state.wait = +state.wait || 0;
  function persist() { try { localStorage.setItem(STORE, JSON.stringify({ key: state.key, bad: state.bad, day: state.day, used: state.used, wait: state.wait })); } catch (e) { /* full */ } }

  var cache = (function () { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; } }()) || {};
  if (typeof cache !== 'object' || Array.isArray(cache)) cache = {};
  var saveTimer = 0;
  function saveCache(now) {
    clearTimeout(saveTimer); saveTimer = 0;
    if (now === true) { writeCache(); return; }
    saveTimer = setTimeout(writeCache, 300);
  }
  /* Kept also when the app is closed right after an answer. */
  window.addEventListener('pagehide', function () { if (saveTimer) saveCache(true); });
  function writeCache() {
    var keys = Object.keys(cache), now = Date.now();
    keys.forEach(function (k) { var c = cache[k]; if (!c || now - c.a > (c.n ? MISS_DAYS : HIT_DAYS) * DAY) delete cache[k]; });
    keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) keys.sort(function (a, b) { return cache[a].a - cache[b].a; }).slice(0, keys.length - MAX_CACHE).forEach(function (k) { delete cache[k]; });
    saveTimer = 0;
    try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch (e) { cache = {}; }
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
      return JSON.parse(decodeURIComponent(escape(s)));
    } catch (e) { return null; }
  }
  /* The phone sends { k: OMDb API key }. The TV tries it once before keeping it. */
  function pair(page, relay, onUrl, onCode, done) {
    var key = P.randomBytes(32), topic = P.topic('framehome-ratings-');
    onUrl(page + '#t=' + topic + '&k=' + P.b64url(key) + (state.key ? '&h=1' : ''));
    return P.listen(relay, topic, function (msg) {
      var got = decrypt(key, msg);
      if (!got || typeof got.k !== 'string' || !/^[A-Za-z0-9]{6,40}$/.test(got.k)) return false;
      onCode();
      P.request({ url: API + '?apikey=' + encodeURIComponent(got.k) + '&i=tt0111161', timeout: 15000 }, function (r) {
        var j = r.json;
        if (j && j.Response === 'False' && /invalid api key|no api key/i.test(j.Error || '')) { done('key'); return; }
        state.key = got.k; state.bad = false; state.wait = 0; persist();
        done(null);
      });
      return true;
    });
  }
  function forget() { state.key = ''; state.bad = false; persist(); cache = {}; try { localStorage.removeItem(CACHE); } catch (e) { /* gone */ } }

  /* ---------- looking a programme up ---------- */
  function fold(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.replace(/[^a-z0-9]+/g, ' ').trim();
  }
  /* What to ask OMDb for p, or null when the guide does not say enough to find it safely. */
  function query(p) {
    if (!p || !p.t) return null;
    var title = p.o || (p.y && p.g && !p.x ? p.t : '');
    title = String(title || '').replace(/\s*\((?:\d{4}|[^)]*(?:film|movie|sorozat|series)[^)]*)\)\s*$/i, '').trim();
    if (!title || title.length < 2) return null;
    return { t: title, y: p.x ? 0 : p.y || 0, type: p.x ? 'series' : '', g: p.g || '' };
  }
  function idOf(q) { return fold(q.t) + '|' + (q.y || '') + '|' + q.type; }
  /* The guide's director and OMDb's must share a surname, when both name one. */
  function sameDirector(a, b) {
    if (!a || !b || b === 'N/A') return true;
    var mine = fold(a).split(' '), theirs = ' ' + fold(b) + ' ';
    return mine.some(function (w) { return w.length > 2 && theirs.indexOf(' ' + w + ' ') >= 0; });
  }
  function score(v) { return /^\d+(\.\d+)?$/.test(v || '') ? v : ''; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  var asking = {}, queue = [], busy = 0, listeners = [];
  function changed() { listeners.forEach(function (f) { try { f(); } catch (e) { /* listener failed */ } }); }
  /* null: not for this programme (no key, or not enough to find it); { wait: true } while asking;
     { imdb: '7.3', meta: '65', id: 'tt…' } (either can be empty); { none: true } when OMDb has no match. */
  function of(p) {
    if (!state.key || state.bad) return null;
    var q = query(p), c;
    if (!q) return null;
    c = cache[idOf(q)];
    if (c && Date.now() - c.a < (c.n ? MISS_DAYS : HIT_DAYS) * DAY) return c.n ? { none: true } : { imdb: c.r || '', meta: c.m || '', id: c.i || '' };
    return asking[idOf(q)] ? { wait: true } : null;
  }
  /* Asks OMDb for p's scores unless they are known; onChange listeners hear when they come. */
  function want(p) {
    if (!state.key || state.bad || Date.now() < state.wait) return false;
    var q = query(p), id;
    if (!q) return false;
    id = idOf(q);
    if (asking[id] || (cache[id] && Date.now() - cache[id].a < (cache[id].n ? MISS_DAYS : HIT_DAYS) * DAY)) return false;
    asking[id] = 1;
    queue = queue.filter(function (x) { return x.id !== id; });
    queue.unshift({ id: id, q: q });
    if (queue.length > 4) queue.slice(4).forEach(function (x) { delete asking[x.id]; });
    queue = queue.slice(0, 4);
    pump();
    return true;
  }
  function pump() {
    if (busy || !queue.length) return;
    var job = queue.shift(), q = job.q, url;
    if (state.day !== today()) { state.day = today(); state.used = 0; }
    if (state.used >= 950) { state.wait = Date.now() + 3 * 3600000; persist(); delete asking[job.id]; queue.forEach(function (x) { delete asking[x.id]; }); queue = []; changed(); return; }
    busy = 1; state.used++; persist();
    url = API + '?apikey=' + encodeURIComponent(state.key) + '&t=' + encodeURIComponent(q.t) + (q.y ? '&y=' + q.y : '') + (q.type ? '&type=' + q.type : '');
    P.request({ url: url, timeout: 12000 }, function (r) {
      var j = r.json, err = j && j.Response === 'False' ? String(j.Error || '') : '';
      busy = 0; delete asking[job.id];
      if (/invalid api key|no api key/i.test(err)) { state.bad = true; persist(); }
      else if (/limit/i.test(err) || r.status === 429) { state.wait = Date.now() + 3 * 3600000; persist(); }
      else if (j && j.Response === 'True' && sameDirector(q.g, j.Director)) { cache[job.id] = { a: Date.now(), r: score(j.imdbRating), m: score(j.Metascore), i: /^tt\d+$/.test(j.imdbID || '') ? j.imdbID : '' }; saveCache(); }
      else if (j && (j.Response === 'True' || /not found/i.test(err))) { cache[job.id] = { a: Date.now(), n: 1 }; saveCache(); }
      changed();
      setTimeout(pump, 250);
    });
  }

  window.FrameRatings = {
    configured: true,
    connected: function () { return !!state.key; },
    bad: function () { return !!state.key && state.bad; },
    limited: function () { return Date.now() < state.wait; },
    usedToday: function () { return state.day === today() ? state.used : 0; },
    known: function () { var n = 0, k; for (k in cache) if (cache.hasOwnProperty(k) && !cache[k].n) n++; return n; },
    pair: pair, forget: forget, of: of, want: want,
    onChange: function (f) { listeners.push(f); },
    _query: query
  };
}());
