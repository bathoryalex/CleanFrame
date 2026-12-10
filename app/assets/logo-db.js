/* Live TV: logos for channels that come without one, from iptv-org's open channel database
   (iptv-org.github.io/api/logos.json, about 36 000 logos, sent compressed). ES5 only.

   Single streams sent from the phone, and some playlist entries, have no tvg-logo. The database is read
   once (on demand, only when such channels are there) and each channel is matched by its guide id, or
   by the same name keys as the programme guide against the database's channel ids ("RTLKlub.hu" →
   "RTL Klub"): first among the channel's own country (or the playlist's), else only when one channel in
   the whole database has that name. The logos are links to pictures hosted elsewhere (mostly imgur and
   Wikimedia); HomeDeck keeps only the address of the one found. */
(function () {
  'use strict';
  var URL = 'https://iptv-org.github.io/api/logos.json';

  /* "BudapestEuropaTelevizio.hu" → "Budapest Europa Televizio" */
  function nameOf(id) {
    return String(id).replace(/\.[a-z]{2}$/i, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([0-9])([A-Za-z])/g, '$1 $2');
  }
  /* One logo per channel: the channel's own (not a feed's), in use, a PNG or SVG, the widest. */
  function score(l) { return (l.feed ? 0 : 8) + (l.in_use === false ? 0 : 4) + (/^(png|svg)$/i.test(l.format || '') ? 2 : 0) + Math.min(1, (l.width || 0) / 1000); }
  function index(logos) {
    var best = {}, byId = {}, byKey = {}, i, l, id, keys, k, m;
    for (i = 0; i < logos.length; i++) {
      l = logos[i];
      if (!l || typeof l.channel !== 'string' || !/^https:\/\/\S+$/i.test(l.url || '') || l.url.length > 1000) continue;
      if (!best[l.channel] || score(l) > score(best[l.channel])) best[l.channel] = l;
    }
    for (id in best) if (best.hasOwnProperty(id)) {
      m = /\.([a-z]{2})$/i.exec(id);
      byId[id.toLowerCase()] = best[id].url;
      keys = window.FrameEPG && FrameEPG._keys ? FrameEPG._keys({ name: nameOf(id) }) : [];
      for (k = 0; k < keys.length; k++) (byKey[keys[k]] = byKey[keys[k]] || []).push({ id: id, cc: m ? m[1].toUpperCase() : '', url: best[id].url });
    }
    return { byId: byId, byKey: byKey };
  }
  /* -> a logo address for channel c, or ''. countries: the ones to look in first, e.g. ['HU']. */
  function match(c, ix, countries) {
    var keys, i, j, list, cc;
    if (c.id && ix.byId.hasOwnProperty(String(c.id).toLowerCase())) return ix.byId[String(c.id).toLowerCase()];
    keys = FrameEPG._keys({ id: c.id, tname: c.tname, name: c.orig || c.name, orig: c.orig });
    for (j = 0; j < countries.length; j++) {
      cc = countries[j];
      for (i = 0; i < keys.length; i++) {
        list = (ix.byKey[keys[i]] || []).filter(function (x) { return x.cc === cc; });
        if (list.length) return list[0].url;
      }
    }
    /* Elsewhere only a name no other channel has. */
    for (i = 0; i < keys.length; i++) { list = ix.byKey[keys[i]] || []; if (list.length === 1) return list[0].url; }
    return '';
  }
  /* done(err, urls): one address (or '') per channel, in order. */
  function find(channels, countries, done) {
    window.FramePKCE.request({ url: URL, timeout: 60000 }, function (r) {
      var ix;
      if (r.status !== 200 || !(r.json instanceof Array)) { done(r.status ? 'HTTP ' + r.status : 'offline', null); return; }
      ix = index(r.json);
      done(null, channels.map(function (c) { return match(c, ix, countries); }));
    });
  }
  window.FrameLogoDB = { find: find, url: URL, _index: index, _match: match, _name: nameOf };
})();
