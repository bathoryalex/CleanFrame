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
    ['5/55/M1_HD_Logo.svg', 'm1'],
    ['4/44/M2_HD_Logo.svg', 'm2', 'petofitv', 'petofi'],
    ['4/48/Duna_Logo_2012.svg', 'dunatv', 'duna'],
    ['b/b2/Duna_World_Logo_2012.svg', 'dunaworld'],
    ['6/6b/RTL_(Hungary)_(2022).svg', 'rtlklub', 'rtl'],
    ['6/62/RTL_Kettő_2024.svg', 'rtlketto', 'rtl2'],
    ['0/05/RTL_Három_2024.svg', 'rtlharom', 'rtl3'],
    ['a/a8/RTL_Gold_2024.svg', 'rtlgold'],
    ['b/b4/RTL_Otthon_2024.svg', 'rtlotthon'],
    ['9/9c/Hir_TV.svg', 'hirtv', 'hir'],
    ['7/71/TV4_2026.svg', 'tv4'],
    ['d/db/Galaxy4_2026.svg', 'galaxy4'],
    ['c/c7/Story4_2026.svg', 'story4'],
    ['b/bd/Max4_2026.svg', 'max4'],
    ['1/19/Film4_2026.svg', 'film4'],
    ['8/8f/Arena4_2026.svg', 'arena4'],
    ['5/55/Match4_2026.svg', 'match4'],
    ['d/d6/Viasat_6_2026.svg', 'viasat6'],
    ['b/b2/Film+.svg', 'film'],
    ['a/af/Mozi+_2022.svg', 'mozi'],
    ['f/fa/Izaura_TV_logo.svg', 'izauratv', 'izaura'],
    ['7/74/TV_Paprika_logo.svg', 'tvpaprika', 'paprika']
  ];
  var byKey = {}, i, j;
  for (i = 0; i < BOOK.length; i++) for (j = 1; j < BOOK[i].length; j++) if (!byKey.hasOwnProperty(BOOK[i][j])) byKey[BOOK[i][j]] = BOOK[i][0];

  /* "6/62/RTL_Kettő_2024.svg" → …/thumb/6/62/RTL_Kett%C5%91_2024.svg/330px-RTL_Kett%C5%91_2024.svg.png */
  function urlOf(path) {
    var parts = path.split('/'), file = encodeURIComponent(parts.pop());
    return BASE + parts.join('/') + '/' + file + '/' + WIDTH + 'px-' + file + '.png';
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
