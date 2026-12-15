/* HomeDeck phone pages lock. On the owner's GitHub Pages address the pages open only for the TVs whose
   code is listed below: the TV adds its random key to every QR code (`&o=` in the fragment) and its code is
   the first 16 hex digits of that key's SHA-256 (Settings -> System -> Phone pages code). Any other TV gets a
   note that it needs its own copy (README: Your own copy). On any other address, such as a fork's own
   GitHub Pages, this file does nothing. Loaded first in <head>, so a refused page never runs its script. */
(function () {
  'use strict';
  var OWNER = 'bathoryalex.github.io', CODES = ['65AF-FD5E-5280-EFC1', '8153-21EE-3AB1-0ABC', '2FEE-F5A3-03BB-CB7F'];
  if (location.hostname !== OWNER || !CODES.length) return;
  function sha256(msg) {
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
      0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
      0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
      0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = msg.length, total = ((len + 9 + 63) >> 6) << 6, p = new Uint8Array(total), w = new Array(64), i, j, t, bits = len * 8;
    p.set(msg); p[len] = 0x80;
    p[total - 4] = (bits >>> 24) & 255; p[total - 3] = (bits >>> 16) & 255; p[total - 2] = (bits >>> 8) & 255; p[total - 1] = bits & 255;
    p[total - 5] = Math.floor(len / 0x20000000) & 255;
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < total; i += 64) {
      for (j = 0; j < 16; j++) w[j] = (p[i + j * 4] << 24) | (p[i + j * 4 + 1] << 16) | (p[i + j * 4 + 2] << 8) | p[i + j * 4 + 3];
      for (j = 16; j < 64; j++) w[j] = (w[j - 16] + (rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3)) + w[j - 7] + (rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10))) | 0;
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        var t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[j] + w[j]) | 0;
        var t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) { t = H[i]; out[i * 4] = (t >>> 24) & 255; out[i * 4 + 1] = (t >>> 16) & 255; out[i * 4 + 2] = (t >>> 8) & 255; out[i * 4 + 3] = t & 255; }
    return out;
  }
  function code(key) {
    var b = new Uint8Array(key.length), s = '', d, i;
    for (i = 0; i < key.length; i++) b[i] = key.charCodeAt(i) & 255;
    d = sha256(b);
    for (i = 0; i < 8; i++) s += (d[i] < 16 ? '0' : '') + d[i].toString(16);
    return s.toUpperCase().match(/.{4}/g).join('-');
  }
  var m = /[#&]o=([A-Za-z0-9_-]{16,64})(?:&|$)/.exec(location.hash), mine = '', ok = false;
  /* Spotify sends the phone back to this page without the fragment: the first visit in the tab counts. */
  try { ok = sessionStorage.getItem('homedeck.pages') === 'ok'; } catch (e) { ok = false; }
  if (m) { mine = code(m[1]); ok = CODES.indexOf(mine) >= 0; try { sessionStorage.setItem('homedeck.pages', ok ? 'ok' : ''); } catch (e) { /* private mode */ } }
  if (ok) return;
  var hu = /^hu\b/i.test(navigator.language || ''), link = 'https://github.com/bathoryalex/CleanFrame#your-own-copy';
  var title = hu ? 'Ez az oldal egy másik HomeDeckhez tartozik' : 'This page belongs to another HomeDeck';
  var text = hu ? 'Ezek a telefonos oldalak csak a gazdájuk tévéjével működnek. A saját HomeDecked a saját GitHub Pages oldalaidat, Spotify-alkalmazásodat és Kifli-kliensedet használja: a leírás megmutatja, hogyan állítsd be.'
    : 'These phone pages only work with their owner’s TV. Your own HomeDeck uses your own GitHub Pages copy, Spotify app and Kifli client: the guide shows how to set them up.';
  document.write('<meta name="viewport" content="width=device-width, initial-scale=1"><div style="font:17px/1.5 system-ui,sans-serif;max-width:30em;margin:12vh auto;padding:0 22px;color:#f6f1e7">'
    + '<h1 style="font-size:24px;line-height:1.25;margin:0 0 14px">' + title + '</h1><p style="margin:0 0 18px;opacity:.85">' + text + '</p>'
    + '<p><a style="color:#f3cf96" href="' + link + '">' + (hu ? 'Saját példány beállítása' : 'Set up your own copy') + '</a></p>'
    + (mine ? '<p style="margin-top:28px;font-size:14px;opacity:.6">' + (hu ? 'A tévé kódja: ' : 'This TV’s code: ') + mine + '</p>' : '')
    + '</div><style>html,body{background:#11171a;margin:0}</style><plaintext style="display:none">');
}());
