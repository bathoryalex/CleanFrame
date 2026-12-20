/* Where a HomeDeck phone page sends to. A TV built with a private relay (docs/relay.md) puts the relay's
   address, its secret key included, in the QR code's fragment (`&relay=`); the fragment never reaches
   GitHub. It is kept for this tab, so it survives a sign-in that leaves the page and comes back (Spotify).
   Without one the pages use ntfy.sh, which since 16 December 2026 refuses messages from web pages.
   Loaded in <head>, before the page's own script reads and clears the fragment. */
(function () {
  'use strict';
  var KEY = 'homedeck.relay', found = '';
  function ok(u) { return typeof u === 'string' && u.length < 300 && (/^https:\/\/[A-Za-z0-9.-]+(:\d+)?\/[A-Za-z0-9_-]{20,80}$/.test(u) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[A-Za-z0-9_-]{20,80}$/.test(u)); }
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (pair) {
    var i = pair.indexOf('='), v;
    if (i > 0 && pair.slice(0, i) === 'relay') { try { v = decodeURIComponent(pair.slice(i + 1)); } catch (e) { v = ''; } if (ok(v)) found = v; }
  });
  try { if (found) sessionStorage.setItem(KEY, found); else found = sessionStorage.getItem(KEY) || ''; } catch (e) { /* this load only */ }
  window.HomeDeckRelay = ok(found) ? found : 'https://ntfy.sh';
  /* With a private relay a page's words about ntfy.sh name the relay instead. */
  window.HomeDeckRelayWords = function (s) {
    if (!ok(found)) return s;
    return String(s).replace(/az ntfy\.sh-n\b/g, 'a saját továbbítódon').replace(/az ntfy\.sh-ig\b/g, 'a saját továbbítódig').replace(/az ntfy\.sh-hoz\b/g, 'a saját továbbítódhoz')
      .replace(/Az ntfy\.sh\b/g, 'A saját továbbítód').replace(/^ntfy\.sh\b/, 'Your relay').replace(/ntfy\.sh\b/g, 'your relay');
  };
}());
