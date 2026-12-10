/* Live TV channel logos, made to sit on the dark glass tile. ES5 only.

   Many playlist logos are pictures with a flat white (sometimes black) background baked in, which shows
   as a white box on the glass. Each logo is looked at once, small (at most 264 × 176), when it first
   shows:

   - When most of its edge is one flat, colourless, very light or very dark colour, that background is
     removed: from the edge inwards, only through pixels close to it, so white lettering inside the logo
     stays. Pixels on the logo's soft edge turn partly transparent instead of keeping a pale fringe.
   - Empty margins are cut off, so the logo fills its tile.
   - Dark ink with nothing light in it (black or navy lettering) is lifted, so it shows on the dark glass:
     black turns the HomeDeck cream, colours keep their hue and turn brighter. Bright and coloured logos,
     and dark badges with light lettering in them, sit on the glass as they are.

   Coloured backgrounds (a red badge, a photo) are part of the logo and are left alone. The picture is
   read through a canvas, which the browser only allows when the logo's server sends CORS headers; a
   logo from a server that does not stays as it is. The work runs one logo at a time, with a pause in
   between. */
(function () {
  'use strict';
  var MAX_W = 264, MAX_H = 176, MAX_LOGOS = 3000, MAX_PICTURES = 800, GAP = 40;
  var NEAR = 22, FAR = 48;
  var cache = {}, waiting = {}, count = 0, pictures = 0, queue = [], busy = false;

  function process(url, done) {
    if (!url) return null;
    if (cache.hasOwnProperty(url)) return cache[url];
    if (waiting[url]) { if (done) waiting[url].push(done); return null; }
    if (count >= MAX_LOGOS) return null;
    count++;
    waiting[url] = done ? [done] : [];
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () { queue.push({ url: url, img: img }); next(); };
    img.onerror = function () { finish(url, null); };
    img.src = url;
    return null;
  }

  function next() {
    if (busy || !queue.length) return;
    busy = true;
    var job = queue.shift(), out = null;
    try { out = look(job.img); } catch (e) { out = null; }
    finish(job.url, out);
    setTimeout(function () { busy = false; next(); }, GAP);
  }

  function finish(url, out) {
    var list = waiting[url] || [], i;
    cache[url] = out || { src: '', dark: false };
    delete waiting[url];
    for (i = 0; i < list.length; i++) { try { list[i](cache[url], url); } catch (e) {} }
  }

  /* -> { src: a PNG data address, or '' to keep the logo's own, dark: true when it is dark ink that could
     not be lifted (then it gets the light pane) } */
  function look(img) {
    var nw = img.naturalWidth || img.width || MAX_W, nh = img.naturalHeight || img.height || MAX_H;
    var s = Math.min(MAX_W / nw, MAX_H / nh, 3), w = Math.max(1, Math.round(nw * s)), h = Math.max(1, Math.round(nh * s));
    var cv = document.createElement('canvas'), cx, data, d, paper, keyed, box, tone, wasDark, src = '';
    cv.width = w; cv.height = h;
    cx = cv.getContext('2d');
    cx.drawImage(img, 0, 0, w, h);
    data = cx.getImageData(0, 0, w, h); /* throws when the server does not allow it */
    d = data.data;
    paper = unback(d, w, h); keyed = !!paper;
    tone = measure(d, w, h, paper && paper[0] > 128 ? paper : null);
    if (!tone.n || (keyed && tone.n < w * h * 0.01)) return keyed ? { src: '', dark: false } : null;
    /* Dark ink with nothing light in it (black or navy lettering) would vanish on the dark glass, so it
       is lifted; a dark badge with light lettering in it shows as it is. */
    wasDark = tone.dark && tone.light < 0.08;
    if (wasDark) { lift(d); keyed = true; }
    box = tone.box;
    if (!keyed && box[0] === 0 && box[1] === 0 && box[2] === w - 1 && box[3] === h - 1) return { src: '', dark: false };
    if (pictures >= MAX_PICTURES) return { src: '', dark: wasDark };
    cx.putImageData(data, 0, 0);
    src = crop(cv, box, w, h);
    if (src) pictures++;
    return { src: src, dark: src ? false : wasDark };
  }

  /* Removes a flat white or black background from the edge inwards. -> its colour when it removed one */
  function unback(d, w, h) {
    var edge = [], x, y, i, n, opaque = 0, rs = [], gs = [], bs = [], bg, close = 0, seen, stack, p, k, dist, t, a, nx, ny;
    for (x = 0; x < w; x++) { edge.push(x); if (h > 1) edge.push((h - 1) * w + x); }
    for (y = 1; y < h - 1; y++) { edge.push(y * w); if (w > 1) edge.push(y * w + w - 1); }
    for (n = 0; n < edge.length; n++) {
      i = edge[n] * 4;
      if (d[i + 3] < 200) continue;
      opaque++; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
    }
    if (opaque < edge.length * 0.6) return null;
    bg = [median(rs), median(gs), median(bs)];
    if (Math.max(bg[0], bg[1], bg[2]) - Math.min(bg[0], bg[1], bg[2]) > 28) return null;
    if (Math.min(bg[0], bg[1], bg[2]) < 200 && Math.max(bg[0], bg[1], bg[2]) > 50) return null;
    for (n = 0; n < rs.length; n++) if (Math.max(Math.abs(rs[n] - bg[0]), Math.abs(gs[n] - bg[1]), Math.abs(bs[n] - bg[2])) <= FAR) close++;
    if (close < edge.length * 0.75) return null;
    seen = new Uint8Array(w * h);
    stack = [];
    for (n = 0; n < edge.length; n++) { seen[edge[n]] = 1; stack.push(edge[n]); }
    while (stack.length) {
      p = stack.pop(); i = p * 4; a = d[i + 3];
      dist = Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2]));
      if (a < 40 || dist <= NEAR) d[i + 3] = 0;
      else if (dist <= FAR) {
        t = (dist - NEAR) / (FAR - NEAR);
        for (k = 0; k < 3; k++) d[i + k] = clamp(bg[k] + (d[i + k] - bg[k]) / t);
        d[i + 3] = Math.round(a * t);
      } else continue;
      x = p % w; y = (p - x) / w;
      for (k = 0; k < 4; k++) {
        nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0); ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx]) continue;
        seen[ny * w + nx] = 1; stack.push(ny * w + nx);
      }
    }
    return bg;
  }

  /* How bright the logo is where it is not transparent (its strongest colour channel, so a red or green
     badge counts as bright), what share of it is near white, and the box it fills. With a white background
     removed, paper left inside the letters (the hole of an O) does not count as light. */
  function measure(d, w, h, paper) {
    var x, y, i, a, top, lum = 0, light = 0, weight = 0, n = 0, box = [w, h, -1, -1];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = (y * w + x) * 4; a = d[i + 3];
      if (a <= 24) continue;
      n++;
      if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y;
      a /= 255;
      top = Math.max(d[i], d[i + 1], d[i + 2]) / 255;
      lum += a * top;
      if (top > 0.7 && top * 255 - Math.min(d[i], d[i + 1], d[i + 2]) < 60 && !(paper && Math.max(Math.abs(d[i] - paper[0]), Math.abs(d[i + 1] - paper[1]), Math.abs(d[i + 2] - paper[2])) <= NEAR)) light += a;
      weight += a;
    }
    return { n: n, box: box, dark: !!weight && lum / weight < 0.45, light: weight ? light / weight : 0 };
  }

  /* Lifts dark ink, pixel by pixel. Colourless pixels turn the HomeDeck cream, their darkness becoming
     their opacity, so the paper inside the letters (the hole of an O, which the background removal does
     not reach) turns clear and greys turn see-through cream. Coloured pixels keep their hue and are
     brightened (navy turns a clear blue), so a red dot in a black logo stays red. */
  function lift(d) {
    var i, v, top, low, f;
    for (i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      top = Math.max(d[i], d[i + 1], d[i + 2]); low = Math.min(d[i], d[i + 1], d[i + 2]);
      if (top - low < 40) {
        v = 1 - (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        d[i] = 246; d[i + 1] = 241; d[i + 2] = 231;
        d[i + 3] = Math.round(d[i + 3] * Math.min(1, v * 1.15));
      } else if (top < 220) {
        /* scaled until its strongest channel is 220, then a fifth of the way towards white */
        f = 220 / Math.max(top, 1);
        d[i] = clamp(d[i] * f * 0.8 + 51); d[i + 1] = clamp(d[i + 1] * f * 0.8 + 51); d[i + 2] = clamp(d[i + 2] * f * 0.8 + 51);
      }
    }
  }

  function crop(cv, box, w, h) {
    var x0 = Math.max(0, box[0] - 2), y0 = Math.max(0, box[1] - 2), x1 = Math.min(w - 1, box[2] + 2), y1 = Math.min(h - 1, box[3] + 2);
    var out = document.createElement('canvas');
    out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    try { return out.toDataURL('image/png'); } catch (e) { return ''; }
  }

  function median(v) { v.sort(function (a, b) { return a - b; }); return v[v.length >> 1]; }
  function clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }

  window.FrameLogo = { process: process, look: look };
})();
