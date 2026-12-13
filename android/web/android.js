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
    setDisplayRect: noop, setDisplayMethod: noop, setStreamingProperty: noop,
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
}());
