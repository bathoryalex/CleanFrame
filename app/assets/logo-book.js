/* Live TV: clean logos for well-known channels, from Wikimedia Commons ("SVG logos of television
   channels of Hungary"). ES5 only.

   Playlist logos are often small pictures with a white box around them; the Commons ones are drawn
   (SVG) with a transparent background. A channel whose name matches an entry here shows the Commons
   logo instead, as a PNG that Wikimedia draws from the SVG at 330 px wide; when it does not load, the
   playlist's own logo is used. Only channels of a Hungarian list (tvg-country HU, or none given) are
   matched, by the same name keys as the programme guide ("RTL Klub HD" → "rtlklub").

   Each entry: the Commons file's path under /wikipedia/commons/ (the two folders are the start of the
   MD5 of its name), then the name keys it stands for. The logos are trademarks of their channels;
   they are not part of HomeDeck and are only linked, like the playlist's own logos. */
(function () {
  'use strict';
  var BASE = 'https://upload.wikimedia.org/wikipedia/commons/thumb/', WIDTH = 330;
  var BOOK = [
  ];
  var byKey = {}, i, j;
  for (i = 0; i < BOOK.length; i++) for (j = 1; j < BOOK[i].length; j++) if (!byKey.hasOwnProperty(BOOK[i][j])) byKey[BOOK[i][j]] = BOOK[i][0];

  function urlOf(path) {
    var file = path.split('/').pop();
    return BASE + path + '/' + WIDTH + 'px-' + file + '.png';
  }
  /* -> the Commons logo address for a playlist channel, or '' */
  function find(c) {
    var keys, k;
    if (!c || (c.country && !/^hu$/i.test(c.country)) || !window.FrameEPG || !FrameEPG._keys) return '';
    keys = FrameEPG._keys({ id: c.id, tname: c.tname, name: c.orig || c.name, orig: c.orig });
    for (k = 0; k < keys.length; k++) if (byKey.hasOwnProperty(keys[k])) return urlOf(byKey[keys[k]]);
    return '';
  }
  window.FrameLogoBook = { find: find, size: BOOK.length };
})();
