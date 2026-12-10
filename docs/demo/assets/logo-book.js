/* Live TV: clean logos for well-known channels, from Wikimedia Commons ("SVG logos of television
   channels of Hungary"). ES5 only.

   Playlist logos are often small pictures with a white box around them; the Commons ones are drawn
   (SVG) with a transparent background. A channel whose name matches an entry here shows the Commons
   logo instead, as a PNG that Wikimedia draws from the SVG at 330 px wide; when it does not load, the
   playlist's own logo is used. Only channels of a Hungarian list (tvg-country HU, or none given) are
   matched, by the same name keys as the programme guide ("RTL Klub HD" → "rtlklub").

   Each entry: the Commons file's path under /wikipedia/commons/ (the two folders are the start of the
   MD5 of its name), then the name keys it stands for. BOOK is shown by itself; MORE only when chosen. The logos are trademarks of their channels;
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
  /* Other logos of the same channels (older ones, stacked ones, a different drawing) and of channels
     whose Commons logo is too old to show by itself: offered in the channel's options (Logo…), never
     chosen without asking. */
  var MORE = [
    ['a/ae/Magyar_Egy.svg', 'm1'],
    ['0/0a/Magyar_tv1_hd.svg', 'm1'],
    ['a/ae/Magyar_Ketto.svg', 'm2'],
    ['4/42/Magyar_tv2_hd.svg', 'm2'],
    ['8/82/Duna_tv_hd.svg', 'dunatv', 'duna'],
    ['b/b1/RTL_Klub_(2017).svg', 'rtlklub', 'rtl'],
    ['2/2d/RTL_Klub_logo.svg', 'rtlklub', 'rtl'],
    ['4/4c/RTL_Klub.svg', 'rtlklub', 'rtl'],
    ['0/02/RTL_Kettő_(2024,_stacked).svg', 'rtlketto', 'rtl2'],
    ['6/66/RTL_Kettő_(2022,_stacked).svg', 'rtlketto', 'rtl2'],
    ['5/5b/RTL_Három_(2024,_stacked).svg', 'rtlharom', 'rtl3'],
    ['4/43/RTL_Három_(2022,_stacked).svg', 'rtlharom', 'rtl3'],
    ['5/5e/RTL_Gold_2022.svg', 'rtlgold'],
    ['2/26/RTL_Gold_(2024,_stacked).svg', 'rtlgold'],
    ['c/c5/RTL_Gold_(2022,_stacked).svg', 'rtlgold'],
    ['b/b2/RTL_Otthon_(2024,_stacked).svg', 'rtlotthon'],
    ['4/4a/RTL_Otthon.svg', 'rtlotthon'],
    ['7/7f/Story4_logo.svg', 'story4'],
    ['1/1c/Mozi+_logo.svg', 'mozi'],
    ['b/b4/TV2_2008.svg', 'tv2'],
    ['2/21/ATV_new_logo.svg', 'atv'],
    ['9/93/ATV_logo.svg', 'atv'],
    ['8/86/ATV_first_logo.svg', 'atv'],
    ['5/53/ATV_Extra.svg', 'atvextra'],
    ['4/46/Cool_TV_2010.svg', 'cooltv', 'cool'],
    ['b/b6/Cool_TV_logo_2004.svg', 'cooltv', 'cool'],
    ['8/8f/FEM3_New_Logo.svg', 'fem3'],
    ['9/91/FEM3_Logo.svg', 'fem3'],
    ['d/d8/Echo_tv.svg', 'echotv', 'echo'],
    ['f/f2/Spíler_TV_logo.svg', 'spilertv', 'spiler', 'spiler1', 'spiler1tv'],
    ['c/cd/Chili_TV_logo.svg', 'chilitv', 'chili'],
    ['1/13/Doq_logo.svg', 'doq'],
    ['a/a8/Humor+_logo.svg', 'humor'],
    ['4/4b/KiWi_TV_logo.svg', 'kiwitv', 'kiwi'],
    ['1/11/VIVA_2011_logo.svg', 'viva'],
    ['f/f5/Zenebutik_logo.svg', 'zenebutik'],
    ['9/99/Sorozatklub.svg', 'sorozatklub'],
    ['c/c6/Film_Mania_logo.svg', 'filmmania'],
    ['2/21/Anime+_logo.svg', 'anime']
  ];
  var byKey = {}, allByKey = {}, i, j;
  for (i = 0; i < BOOK.length; i++) for (j = 1; j < BOOK[i].length; j++) if (!byKey.hasOwnProperty(BOOK[i][j])) byKey[BOOK[i][j]] = BOOK[i][0];
  BOOK.concat(MORE).forEach(function (e) {
    for (var k = 1; k < e.length; k++) {
      if (!allByKey.hasOwnProperty(e[k])) allByKey[e[k]] = [];
      if (allByKey[e[k]].indexOf(e[0]) < 0) allByKey[e[k]].push(e[0]);
    }
  });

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
  /* "6/6b/RTL_(Hungary)_(2022).svg" → "RTL (Hungary) (2022)" */
  function titleOf(path) { return path.split('/').pop().replace(/\.svg$/i, '').replace(/_/g, ' '); }
  /* -> every Commons logo that fits the channel, the one shown by itself first: [{ url, title }] */
  function candidates(c) {
    var keys, out = [], seen = {}, k;
    if (!c || (c.country && !/^hu$/i.test(c.country)) || !window.FrameEPG || !FrameEPG._keys) return out;
    keys = FrameEPG._keys({ id: c.id, tname: c.tname, name: c.orig || c.name, orig: c.orig });
    for (k = 0; k < keys.length; k++) if (allByKey.hasOwnProperty(keys[k])) allByKey[keys[k]].forEach(function (p) {
      if (!seen[p]) { seen[p] = 1; out.push({ url: urlOf(p), title: titleOf(p) }); }
    });
    return out;
  }
  window.FrameLogoBook = { find: find, candidates: candidates, size: BOOK.length + MORE.length };
})();
