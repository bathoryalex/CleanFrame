/* BKK departures: the next departures of up to three chosen routes at their stops, from the public
   BKK FUTÁR API (futar.bkk.hu, realCity Query Server, `otp` dialect). Read only. ES5 only.

   FUTÁR needs a personal API key (free at opendata.bkk.hu). The phone page (docs/bkk/) takes the key,
   searches stops and picks the routes, then sends both to the TV encrypted, like the calendar: the
   32-byte key travels only in the QR code's URL fragment and the keystream is SHA-256(key | nonce |
   counter). The TV keeps the API key and the picks in its own storage. */
(function () {
  'use strict';
  var P = window.FramePKCE, STORE = 'cleanframe.bkk.v1', API = 'https://futar.bkk.hu/api/query/v1/ws/otp/api/where/', MAX = 3;
  if (!P) return;

  function okPick(p) { return p && /^[A-Za-z0-9_]{3,40}$/.test(p.stopId || '') && /^[A-Za-z0-9_]{2,40}$/.test(p.routeId || ''); }
  function hex(c) { return /^[0-9A-Fa-f]{6}$/.test(c || '') ? c.toUpperCase() : ''; }
  function clean(p) {
    return { stopId: p.stopId, stop: String(p.stop || '').slice(0, 60), routeId: p.routeId, route: String(p.route || '').slice(0, 12),
      color: hex(p.color) || '009FE3', text: hex(p.text) || 'FFFFFF', type: /^[A-Z_]{2,20}$/.test(p.type || '') ? p.type : 'BUS', dir: String(p.dir || '').slice(0, 60) };
  }
  var state = (function () { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }()) || {};
  if (typeof state.key !== 'string' || !/^[A-Za-z0-9-]{8,80}$/.test(state.key)) state.key = '';
  state.picks = (Array.isArray(state.picks) ? state.picks : []).filter(okPick).slice(0, MAX).map(clean);
  function persist() { try { localStorage.setItem(STORE, JSON.stringify({ key: state.key, picks: state.picks })); return true; } catch (e) { return false; } }

  /* ---------- what the phone sent ---------- */
  function fromB64url(s) {
    var b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '===='.slice(s.length % 4 || 4)), a = new Uint8Array(b.length), i;
    for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function keystream(key, nonce, n) {
    var out = new Uint8Array(n), block, i = 0, j, input = new Uint8Array(key.length + nonce.length + 4), ctr;
    input.set(key); input.set(nonce, key.length);
    for (ctr = 0; i < n; ctr++) {
      input[input.length - 4] = (ctr >>> 24) & 255; input[input.length - 3] = (ctr >>> 16) & 255; input[input.length - 2] = (ctr >>> 8) & 255; input[input.length - 1] = ctr & 255;
      block = P.sha256(input);
      for (j = 0; j < 32 && i < n; j++, i++) out[i] = block[j];
    }
    return out;
  }
  function decrypt(key, msg) {
    try {
      var nonce = fromB64url(msg.n || ''), data = fromB64url(msg.code), ks = keystream(key, nonce, data.length), s = '', i;
      for (i = 0; i < data.length; i++) s += String.fromCharCode(data[i] ^ ks[i]);
      return JSON.parse(decodeURIComponent(escape(s)));
    } catch (e) { return null; }
  }
  /* The phone sends { k: API key (kept on the phone when left out), p: [pick, …] }. */
  function pair(page, relay, onUrl, onCode, done) {
    var key = P.randomBytes(32), topic = P.topic('framehome-bkk-');
    onUrl(page + '#t=' + topic + '&k=' + P.b64url(key) + (state.key ? '&h=1' : ''));
    return P.listen(relay, topic, function (msg) {
      var got = decrypt(key, msg), picks;
      if (!got || !Array.isArray(got.p)) return false;
      picks = got.p.filter(okPick).slice(0, MAX).map(clean);
      if (typeof got.k === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(got.k)) state.key = got.k;
      if (!state.key) return false;
      onCode();
      state.picks = picks; persist();
      departures(function (err) { done(err === 'key' ? 'key' : null); });
      return true;
    });
  }
  function forget() { state.key = ''; state.picks = []; persist(); }
  function remove(i) { state.picks.splice(i, 1); persist(); }

  /* ---------- departures ---------- */
  function secs(v) { return typeof v === 'number' ? (v > 1e12 ? Math.round(v / 1000) : v) : 0; }
  var last = { at: 0, stops: [] };
  /* done(err, stops): per chosen stop { id, name, list: [{ routeId, route, color, text, type, to, at (s), live, picked }] }
     sorted by time; err 'key' when FUTÁR refuses the key, 'busy' when it limits, HTTP n otherwise. */
  function departures(done) {
    var ids = [], out = [], left, failed = '';
    if (!state.key || !state.picks.length) { done(state.key ? null : 'key', []); return; }
    state.picks.forEach(function (p) { if (ids.indexOf(p.stopId) < 0) ids.push(p.stopId); });
    left = ids.length;
    ids.forEach(function (id, n) {
      var url = API + 'arrivals-and-departures-for-stop.json?stopId=' + encodeURIComponent(id) + '&minutesBefore=0&minutesAfter=90&limit=40&onlyDepartures=true'
        + '&includeReferences=routes,trips,stops&version=4&appVersion=framehome-1&key=' + encodeURIComponent(state.key);
      P.request({ url: url, timeout: 15000 }, function (r) {
        var j = r.json, entry = j && j.data && j.data.entry, refs = j && j.data && j.data.references || {}, routes = refs.routes || {}, trips = refs.trips || {}, stops = refs.stops || {};
        if (r.status === 401 || r.status === 403) failed = 'key';
        else if (r.status === 429) failed = failed || 'busy';
        else if (!entry) failed = failed || P.why(r);
        else {
          out[n] = { id: id, name: stops[id] && stops[id].name || (state.picks.filter(function (p) { return p.stopId === id; })[0] || {}).stop || '',
            list: (entry.stopTimes || []).map(function (st) {
              var trip = trips[st.tripId] || {}, route = routes[trip.routeId] || {}, live = typeof st.predictedDepartureTime === 'number' || typeof st.predictedArrivalTime === 'number';
              var at = secs(st.predictedDepartureTime || st.departureTime || st.predictedArrivalTime || st.arrivalTime);
              return { routeId: trip.routeId || '', route: route.shortName || '', color: hex(route.color) || '009FE3', text: hex(route.textColor) || 'FFFFFF', type: route.type || '',
                to: st.stopHeadsign || trip.tripHeadsign || '', at: at, live: live,
                picked: state.picks.some(function (p) { return p.stopId === id && p.routeId === trip.routeId; }) };
            }).filter(function (d) { return d.at && d.routeId; }).sort(function (a, b) { return a.at - b.at; }) };
        }
        if (--left) return;
        out = out.filter(Boolean);
        if (out.length) last = { at: Date.now(), stops: out };
        done(out.length ? null : failed || 'offline', out);
      });
    });
  }

  window.FrameBKK = {
    configured: true,
    connected: function () { return !!state.key; },
    picks: function () { return state.picks.slice(); },
    max: MAX,
    pair: pair, forget: forget, remove: remove, departures: departures,
    last: function () { return last; }
  };
}());
