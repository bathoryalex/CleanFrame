/* HomeDeck on Android TV / Google TV. Loaded before fork.js only in the Android app
   (scripts/build-android.py adds it). The Android side (MainActivity, Bridge, NativePlayer) passes
   the remote's keys in and plays Live TV under the page; this file gives the web app the shapes it
   already knows from the Samsung TV. ES5 only, like the rest of the app. */
(function () {
  'use strict';
  var B = window.HomeDeckAndroid;
  if (!B) return;
  document.documentElement.className += ' is-android';

  /* The remote: MainActivity sends each key with the code main.js knows from the Samsung remote. */
  var NAMES = { 13: 'Enter', 27: 'Escape', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
  window.HomeDeckKey = function (type, code, repeat) {
    var ev, target = document.activeElement || document.body || document;
    try { ev = new KeyboardEvent(type, { bubbles: true, cancelable: true, repeat: !!repeat, key: NAMES[code] || '' }); }
    catch (e) { ev = document.createEvent('Event'); ev.initEvent(type, true, true); }
    try {
      Object.defineProperty(ev, 'keyCode', { get: function () { return code; } });
      Object.defineProperty(ev, 'which', { get: function () { return code; } });
      if (ev.repeat !== !!repeat) Object.defineProperty(ev, 'repeat', { get: function () { return !!repeat; } });
    } catch (e) { /* read as it is */ }
    target.dispatchEvent(ev);
  };

  /* Live TV: the part of Samsung's webapis.avplay that iptv.js uses, over ExoPlayer. */
  var gen = 0, listener = null, prepared = null, state = 'NONE';
  function noop() {}
  function list(json) { try { return JSON.parse(json || '[]') || []; } catch (e) { return []; } }
  window.HomeDeckAV = {
    emit: function (g, what, detail) {
      var p = prepared, l = listener;
      if (g !== gen) return;
      if (what === 'prepared') { state = 'READY'; prepared = null; if (p && p.ok) p.ok(); }
      else if (what === 'preparefailed') { state = 'NONE'; prepared = null; if (p && p.err) p.err({ name: detail || 'PLAYER_ERROR' }); else if (l && l.onerror) l.onerror(detail); }
      else if (what === 'bufferingstart') { if (l && l.onbufferingstart) l.onbufferingstart(); }
      else if (what === 'bufferingcomplete') { if (l && l.onbufferingcomplete) l.onbufferingcomplete(); }
      else if (what === 'streamcompleted') { if (l && l.onstreamcompleted) l.onstreamcompleted(); }
      else if (what === 'error') { if (l && l.onerror) l.onerror(detail || 'PLAYER_ERROR'); }
    }
  };
  window.webapis = window.webapis || {};
  window.webapis.avplay = {
    open: function (url) { gen++; prepared = null; listener = null; state = 'IDLE'; B.avOpen(String(url), gen); },
    /* Where the picture goes and whether it keeps its shape (NativePlayer.shape): a box larger than the
       screen zooms in. */
    setDisplayRect: function (x, y, w, h) { if (B.avShape) B.avShape('', +x || 0, +y || 0, +w || 0, +h || 0); },
    setDisplayMethod: function (m) { if (B.avShape) B.avShape(String(m || ''), 0, 0, 0, 0); },
    setStreamingProperty: noop,
    /* Seconds to load ahead: a live stream then plays that far behind its live edge (NativePlayer.ahead). */
    setBufferingParam: function (kind, unit, secs) { if (kind === 'PLAYER_BUFFER_FOR_PLAY' && B.avAhead) B.avAhead(+secs || 0); },
    setListener: function (l) { listener = l || null; },
    prepareAsync: function (ok, err) { prepared = { ok: ok, err: err }; B.avPrepare(); },
    play: function () { state = 'PLAYING'; B.avPlay(); },
    pause: function () { state = 'PAUSED'; B.avPause(); },
    stop: function () { prepared = null; state = 'IDLE'; B.avStop(); },
    close: function () { gen++; prepared = null; listener = null; state = 'NONE'; B.avClose(); },
    getState: function () { return state; },
    getTotalTrackInfo: function () { return list(B.avTracks()); },
    getCurrentStreamInfo: function () { return list(B.avCurrent()); },
    setSelectTrack: function (type, index) {
      if (type !== 'AUDIO' || !B.avSelectAudio(+index)) throw { name: 'InvalidValuesError' };
    }
  };
  /* The remote's keys the page registers on the Samsung TV (main.js): here only the volume keys change
     anything, so they reach the page on Now playing (Spotify's volume) and set the box's elsewhere. */
  window.tizen = window.tizen || {};
  if (!window.tizen.tvinputdevice) window.tizen.tvinputdevice = {
    registerKey: function (name) { if (B.wantKey) B.wantKey(String(name), true); },
    unregisterKey: function (name) { if (B.wantKey) B.wantKey(String(name), false); },
    registerKeyBatch: noop
  };

  /* Timeshift and recordings: the box's storage over the bridge (Store.java), in the shape of
     assets/usb-io.js. A place is "<label>/<path>" (a USB drive, or "Box storage"). Parts of a channel are
     downloaded by the box straight into files (io.fetch); the recording plays with plain requests to
     Store.URL, which the box answers from those files (io.http). */
  var calls = {}, seq = 0, FILES = 'https://homedeck.files/';
  window.HomeDeckIO = { done: function (id, err, val) { var f = calls[id]; delete calls[id]; if (f) f(err || null, val); } };
  function op(name, args, done) { var id = ++seq; calls[id] = done || noop; B.fsOp(name, JSON.stringify(args), id); }
  function b64(u8) { var s = '', i; for (i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + 32768))); return btoa(s); }
  function bytes(text) { var bin = atob(text || ''), out = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  var FS = { listStorages: function (ok, err) { setTimeout(function () { var l; try { l = JSON.parse(B.fsStorages()); } catch (e) { if (err) err(e); return; } ok(l); }, 0); } };
  if (B.fsOp) window.FrameUsbIo = function (DIR) {
    var io = {
      android: true, http: true, how: 'data', chunk: 1048576,
      modern: function () { return true; },
      fsys: function () { return FS; },
      mkdir: function (root, done) { var path = root + '/' + DIR; op('mkdir', { path: path }, function (e) { done(e, e ? undefined : path); }); },
      pieces: function (parts) { return parts; },
      /* parts: Uint8Arrays written one after another into one file. */
      write: function (dir, name, parts, done, how, chunk, mode) {
        var i = 0, path = dir + '/' + name;
        (function next(e) {
          if (e || i >= parts.length) { done(e || null); return; }
          var first = i === 0;
          op('b64', { path: path, data: b64(parts[i++]), append: !first || mode === 'a' }, next);
        }());
      },
      append: function (dir, name, parts, done) { io.write(dir, name, parts, done, null, null, 'a'); },
      read: function (path, done) { op('read', { path: path }, function (e, v) { done(e, e ? null : bytes(v)); }); },
      text: function (dir, name, text, done) { op('text', { path: dir + '/' + name, text: String(text) }, function (e) { done(e); }); },
      size: function (dir, name, done) { op('size', { path: dir + '/' + name }, function (e, v) { done(e, e ? 0 : +v); }); },
      uri: function (dir, name, done) { done(null, FILES + (dir + '/' + name).split('/').map(encodeURIComponent).join('/')); },
      remove: function (root, done) { op('rmdir', { path: root + '/' + DIR }, function (e) { done(e); }); },
      fetch: function (url, path, ms, done) { op('fetch', { url: url, path: path, ms: ms }, function (e, v) { done(e, e ? 0 : +v); }); }
    };
    io.drop = function (path, done) { op('del', { path: path }, function (e) { (done || noop)(e); }); };
    io.move = function (from, to, done) { op('move', { from: from, to: to }, function (e) { done(e); }); };
    return io;
  };

  /* Planned recordings (assets/recordings.js): the box keeps an alarm for the soonest and starts or
     wakes HomeDeck for it (Wake.java); a foreground service keeps HomeDeck running while one is under
     way or near and calls HomeDeckPulse() every two seconds, which runs the recorder even when Android
     holds back the timers of a page that is not on screen. */
  var busyNow = null;
  if (B.wakeSet) window.HomeDeckWake = {
    set: function (times) { B.wakeSet(JSON.stringify(times || [])); },
    woke: function () { var at = +B.wokeAt() || 0; return at > 0 && Date.now() - at < 3 * 60000; },
    busy: function (on) { if (busyNow !== !!on) { busyNow = !!on; B.busy(busyNow); } },
    hide: function () { B.toBack(); }
  };
  window.HomeDeckPulse = function () {
    try { if (window.FrameRecord) window.FrameRecord.tick(); } catch (e) { /* next pulse */ }
    try { if (window.FrameShift && window.FrameShift.kick) window.FrameShift.kick(); } catch (e) { /* next pulse */ }
  };
}());
