/* Settings backup and restore. ES5 only.

   Everything the TV keeps for you — the look and layout, the Wi‑Fi QR, and the Alexa, Spotify and
   calendar sign-ins — is read from its storage, wrapped in one JSON file and encrypted with a
   pass-phrase you type on the TV. Only the encrypted file travels: it goes to your phone through a
   private ntfy.sh channel (in small numbered parts, since a channel message is short), and your phone
   saves it wherever you like. Restore sends the file back the same way; the TV decrypts it with the
   same pass-phrase and writes the settings back. The pass-phrase and the readable settings never
   leave the TV, and the relay and the saved file only ever hold ciphertext.

   The cipher is the project's keystream = SHA-256(key | nonce | counter), XORed over the bytes, the
   same construction the calendar uses; the key is stretched from the pass-phrase with repeated
   SHA-256 over a random salt. A short MAC over (key | plaintext) catches a wrong pass-phrase or a
   damaged file. All of it runs on the TV with the bundled SHA-256 (WebCrypto is not guaranteed on a
   file:// origin). */
(function () {
  'use strict';
  var P = window.FramePKCE;
  if (!P) return;

  /* The storage keys that make up a backup. Weather and holiday caches are left out (they refill on
     their own), and only these exact names are ever written back on restore. */
  var KEYS = ['cleanframe.home.v1', 'cleanframe.alexa.v1', 'cleanframe.spotify.v1', 'cleanframe.calendar.v1', 'cleanframe.kifli.v1', 'cleanframe.bkk.v1', 'cleanframe.pages.v1', 'cleanframe.iptv.v1'];
  var MAGIC = 'FHBK', VERSION = 1, ITERS = 20000, CHUNK = 1200, SEND_CHUNK = 3600;

  /* ---------- bytes and text ---------- */
  function utf8Bytes(str) {
    var bin = unescape(encodeURIComponent(str)), a = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i) & 255;
    return a;
  }
  function utf8String(bytes) {
    var bin = '', i;
    for (i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(bin)); } catch (e) { return null; }
  }
  function concat(a, b) { var out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; }
  function fromB64url(s) {
    s = String(s || '');
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '===='.slice(s.length % 4 || 4)), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }

  /* ---------- cipher ---------- */
  function keystream(key, nonce, n) {
    var out = new Uint8Array(n), block, i = 0, j, input = new Uint8Array(key.length + nonce.length + 4);
    input.set(key); input.set(nonce, key.length);
    for (var ctr = 0; i < n; ctr++) {
      input[input.length - 4] = (ctr >>> 24) & 255; input[input.length - 3] = (ctr >>> 16) & 255; input[input.length - 2] = (ctr >>> 8) & 255; input[input.length - 1] = ctr & 255;
      block = P.sha256(input);
      for (j = 0; j < 32 && i < n; j++, i++) out[i] = block[j];
    }
    return out;
  }
  function deriveKey(passBytes, salt, iters) {
    var h = P.sha256(concat(passBytes, salt)), i;
    for (i = 0; i < iters; i++) h = P.sha256(concat(h, salt));
    return h;
  }
  function xor(data, ks) { var out = new Uint8Array(data.length), i; for (i = 0; i < data.length; i++) out[i] = data[i] ^ ks[i]; return out; }

  /* ---------- the file ---------- */
  /* Live TV keeps a cache of the logos it found for every channel; it can be most of the backup, and
     the TV finds the logos again by itself, so the backup leaves it out. */
  function lean(v) {
    var o; try { o = JSON.parse(v); } catch (e) { return v; }
    if (!o || typeof o !== 'object' || !('found' in o || 'foundAt' in o)) return v;
    delete o.found; delete o.foundAt;
    return JSON.stringify(o);
  }
  function collect() {
    var keys = {}, i, v;
    for (i = 0; i < KEYS.length; i++) { try { v = localStorage.getItem(KEYS[i]); } catch (e) { v = null; } if (typeof v === 'string') keys[KEYS[i]] = KEYS[i] === 'cleanframe.iptv.v1' ? lean(v) : v; }
    return keys;
  }
  /* make(pass) → the encrypted file text, or '' if there is nothing worth saving. */
  function make(pass, version) {
    var keys = collect();
    var names = [], k; for (k in keys) if (keys.hasOwnProperty(k)) names.push(k);
    if (!names.length) return '';
    var payload = MAGIC + JSON.stringify({ at: Date.now(), app: version || '', keys: keys });
    var plain = utf8Bytes(payload);
    var salt = P.randomBytes(16), nonce = P.randomBytes(16), key = deriveKey(utf8Bytes(String(pass || '')), salt, ITERS);
    var cipher = xor(plain, keystream(key, nonce, plain.length));
    var mac = P.sha256(concat(key, plain)).subarray(0, 16);
    return JSON.stringify({ v: VERSION, at: Date.now(), app: version || '', kdf: { s: P.b64url(salt), it: ITERS }, n: P.b64url(nonce), d: P.b64url(cipher), m: P.b64url(mac) });
  }
  /* read(pass, text) → { ok:true, keys, at, app } or { ok:false, code:'bad-file'|'bad-version'|'bad-pass' }. */
  function read(pass, text) {
    var file, iters, salt, nonce, cipher, mac;
    try { file = JSON.parse(text); } catch (e) { return { ok: false, code: 'bad-file' }; }
    if (!file || typeof file !== 'object' || !file.kdf || !file.d || !file.n || !file.m) return { ok: false, code: 'bad-file' };
    if (file.v !== VERSION) return { ok: false, code: 'bad-version' };
    iters = file.kdf.it | 0;
    if (iters < 1 || iters > 500000) return { ok: false, code: 'bad-file' };
    try { salt = fromB64url(file.kdf.s); nonce = fromB64url(file.n); cipher = fromB64url(file.d); mac = fromB64url(file.m); }
    catch (e2) { return { ok: false, code: 'bad-file' }; }
    var key = deriveKey(utf8Bytes(String(pass || '')), salt, iters);
    var plain = xor(cipher, keystream(key, nonce, cipher.length));
    var want = P.sha256(concat(key, plain)).subarray(0, 16), i;
    for (i = 0; i < 16; i++) if (want[i] !== mac[i]) return { ok: false, code: 'bad-pass' };
    var str = utf8String(plain);
    if (!str || str.slice(0, 4) !== MAGIC) return { ok: false, code: 'bad-pass' };
    var payload; try { payload = JSON.parse(str.slice(4)); } catch (e3) { return { ok: false, code: 'bad-file' }; }
    if (!payload || !payload.keys || typeof payload.keys !== 'object') return { ok: false, code: 'bad-file' };
    return { ok: true, keys: payload.keys, at: +payload.at || 0, app: String(payload.app || '') };
  }
  /* apply(keys) writes back only the known keys, and returns how many it wrote. The caller reloads. */
  function apply(keys) {
    var n = 0, i, k, v;
    if (!keys || typeof keys !== 'object') return 0;
    for (i = 0; i < KEYS.length; i++) {
      k = KEYS[i]; v = keys[k];
      if (typeof v !== 'string' || v.length > 1000000) continue;
      try { localStorage.setItem(k, v); n++; } catch (e) { /* out of space or blocked */ }
    }
    return n;
  }
  /* What a restore would change, for a short summary before the reload. */
  function describe(keys) {
    return { settings: !!(keys && keys['cleanframe.home.v1']), alexa: !!(keys && keys['cleanframe.alexa.v1']),
      spotify: !!(keys && keys['cleanframe.spotify.v1']), calendar: !!(keys && keys['cleanframe.calendar.v1']), kifli: !!(keys && keys['cleanframe.kifli.v1']) };
  }

  /* ---------- relay: small numbered parts ---------- */
  /* Parts of up to 3600 characters still fit one ntfy.sh message (4096 bytes), so the TV sends a third as
     many as with the phone page's 1200. */
  function parts(text, size) {
    size = size || CHUNK;
    var body = P.b64url(utf8Bytes(text)), id = P.b64url(P.randomBytes(9)).replace(/[^A-Za-z0-9]/g, '').slice(0, 12),
      n = Math.max(1, Math.ceil(body.length / size)), out = [], i;
    for (i = 0; i < n; i++) out.push({ id: id, i: i, n: n, code: body.slice(i * size, (i + 1) * size) || '.' });
    return out;
  }
  function validPart(m) {
    return m && typeof m.id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(m.id) && typeof m.code === 'string'
      && m.code.length <= SEND_CHUNK + 1 && /^[A-Za-z0-9_.-]+$/.test(m.code)
      && typeof m.n === 'number' && m.n >= 1 && m.n <= 400 && typeof m.i === 'number' && m.i >= 0 && m.i < m.n;
  }
  /* send(relay, topic, text, onState) posts each part once, one after the other, and returns stop().
     ntfy.sh allows a burst of about 60 requests, then one every few seconds, and only so many messages a
     day; until 0.80.47 the TV posted every part again every 8 seconds, which soon used that up, so the
     relay refused the parts and the phone never had them all. Now a refused part waits and is tried again,
     and the phone page reads the channel from its start (since=all), so nothing has to be sent twice.
     Two late rounds still reach a phone page from before 0.80.48, which read only what came after it opened.
     onState({ sent, n, busy, failed, why, done }) follows the progress; why is what the relay last said. */
  function send(relay, topic, text, onState) {
    var ps = parts(text, SEND_CHUNK), stopped = false, timer = 0, at = 0, sent = 0, tries = 0, round = 0, ROUNDS = [45000, 120000];
    function tell(o) { if (onState && !stopped) { try { onState({ sent: sent, n: ps.length, busy: !!o.busy, failed: !!o.failed, why: o.why || '', done: sent >= ps.length }); } catch (e) { /* the screen went */ } } }
    /* What the relay said, for the screen: the HTTP status and ntfy's own short error, or that nothing came back. */
    function why(r) {
      var e = r.json && typeof r.json.error === 'string' ? r.json.error.replace(/[^\x20-\x7e]/g, '').slice(0, 80) : '';
      return r.status ? 'HTTP ' + r.status + (e ? ' · ' + e : '') : 'no answer';
    }
    function next() {
      if (stopped) return;
      if (at >= ps.length) {
        if (round < ROUNDS.length && ps.length <= 12) { timer = setTimeout(function () { at = 0; round++; next(); }, ROUNDS[round]); }
        return;
      }
      P.request({ method: 'POST', url: relay + '/' + encodeURIComponent(topic), body: JSON.stringify(ps[at]) }, function (r) {
        if (stopped) return;
        if (r.status >= 200 && r.status < 300) {
          tries = 0; at++; if (!round) { sent = at; tell({}); }
          timer = setTimeout(next, 250); return;
        }
        tries++;
        if (!round) tell({ busy: r.status === 429, failed: r.status !== 429 && tries >= 3, why: why(r) });
        if (round && tries >= 2) { tries = 0; at = ps.length; next(); return; }
        timer = setTimeout(next, r.status === 429 ? 12000 : 5000);
      });
    }
    tell({}); next();
    return { stop: function () { stopped = true; clearTimeout(timer); }, n: ps.length };
  }
  /* receive(relay, topic, onText) collects the parts of one transfer, joins them and calls onText(text). */
  function receive(relay, topic, onText) {
    /* The channel is new for every transfer, so all it holds is ours: reading it from the start (since=all)
       catches parts sent before this looked, and a clock that is off does not hide any. */
    var since = 'all', stopped = false, timer = 0, sets = {};
    function take(m) {
      if (!validPart(m)) return false;
      var set = sets[m.id] || (sets[m.id] = { n: m.n, parts: [], got: 0 });
      if (set.n !== m.n) return false;
      if (set.parts[m.i] === undefined) { set.parts[m.i] = m.code; set.got++; }
      if (set.got < set.n) return false;
      var body = set.parts.join('').replace(/\.$/, ''), text = utf8String(fromB64url(body));
      if (text) { onText(text); return true; }
      return false;
    }
    function poll() {
      if (stopped) return;
      P.request({ url: relay + '/' + encodeURIComponent(topic) + '/json?poll=1&since=' + since }, function (r) {
        if (stopped) return;
        var lines = String(r.text || '').split('\n'), i, env, msg, done = false;
        for (i = 0; i < lines.length && !done; i++) {
          try { env = JSON.parse(lines[i]); } catch (e) { continue; }
          if (!env || env.event !== 'message') continue;
          try { msg = JSON.parse(env.message || ''); } catch (e2) { msg = null; }
          if (msg && take(msg)) { done = true; stopped = true; return; }
        }
        timer = setTimeout(poll, r.status === 429 ? 15000 : 6000);
      });
    }
    poll();
    return { stop: function () { stopped = true; clearTimeout(timer); } };
  }

  window.FrameBackup = {
    KEYS: KEYS, make: make, read: read, apply: apply, describe: describe,
    topic: function () { return P.topic('framehome-bk-'); },
    send: send, receive: receive,
    _parts: parts
  };
}());
