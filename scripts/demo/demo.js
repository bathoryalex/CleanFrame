/* HomeDeck browser demo (docs/demo/). Loaded before the app: it seeds sample settings on the first visit and
   answers the app's calls to Spotify, Alexa, Kifli, BKK and the calendar with sample data, inside the page.
   Weather and public holidays come from the real public services. Nothing is sent anywhere else: the QR
   sign-ins never receive a code, and no account of the visitor is used. ?reset starts the demo again. */
(function () {
  'use strict';
  var KEYS = ['cleanframe.home.v1', 'cleanframe.alexa.v1', 'cleanframe.spotify.v1', 'cleanframe.calendar.v1', 'cleanframe.kifli.v1', 'cleanframe.bkk.v1', 'homedeck.demo'];
  var now = Date.now(), DAY = 86400000;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* ---------- sample settings, first visit only ---------- */
  try {
    if (/[?&]reset\b/.test(location.search)) { KEYS.forEach(function (k) { localStorage.removeItem(k); }); history.replaceState(null, '', location.pathname); }
    if (!localStorage.getItem('homedeck.demo')) {
      localStorage.setItem('cleanframe.home.v1', JSON.stringify({
        version: 2, wallpaper: 'night', mode: 'fixed', theme: 'shore', lastApp: 'youtube',
        dockStyle: 'modern', apps: 'both', iconStyle: 'minimal', controls: 'icons', switchStyle: 'both', topStyle: 'bar',
        clockPos: 'center', clockStyle: 'thin', seconds: 'on', date: 'on', weather: 'day', namedays: 'on', settingsLook: 'metro',
        alexaReadings: [{ id: 'demo.temp-1', key: 'temp', name: 'Living room', label: 'Temperature' }],
        alexaSwitches: [{ id: 'demo.tree', name: 'Tree' }, { id: 'demo.lamp-1', name: 'Floor lamp' }, { id: 'demo.lamp-2', name: 'Desk lamp' }, { id: 'group:g1', name: '' }, { id: 'demo.fan', name: 'Fan' }],
        alexaGroups: [{ id: 'g1', name: 'Bedroom', members: [{ id: 'demo.lamp-3', name: 'Bedside lamp' }, { id: 'demo.lamp-4', name: 'Reading lamp' }] }],
        alexaIcons: { 'demo.tree': 'tree', 'demo.fan': 'fan' }
      }));
      localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'DEMO', domain: 'com', site: 'com', refresh: 'Atzr|demo', access: 'Atza|demo', at: now }));
      localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQdemo', access: 'BQdemo', until: now + 3600000 }));
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [
        { id: 'c1', url: 'https://calendar.google.com/calendar/ical/demo/private-family/basic.ics', name: 'Family', colour: 'teal' },
        { id: 'c2', url: 'https://calendar.google.com/calendar/ical/demo/private-work/basic.ics', name: 'Work', colour: 'pink' }] }));
      localStorage.setItem('cleanframe.kifli.v1', JSON.stringify({ refresh: 'KFdemo', access: 'KFdemo', until: now + 3600000 }));
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'DEMOKEY123', picks: [
        { stopId: 'BKK_D0001', stop: 'Harbour square', routeId: 'BKK_D7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Hill park' },
        { stopId: 'BKK_D0001', stop: 'Harbour square', routeId: 'BKK_D4', route: '4', color: 'FFD800', text: '000000', type: 'TRAM', dir: 'River bridge' },
        { stopId: 'BKK_D0002', stop: 'Central station', routeId: 'BKK_DM2', route: 'M2', color: 'E41F18', text: 'FFFFFF', type: 'SUBWAY', dir: 'East terminal' }] }));
      localStorage.setItem('homedeck.demo', '1');
    }
  } catch (e) { /* private mode: the app starts with its own defaults */ }

  /* ---------- sample services ---------- */
  var alexa = { 'demo.temp-1': { name: 'Living room sensor', temp: 22.4, humidity: 46 }, 'demo.tree': { name: 'Tree', power: 'ON' }, 'demo.lamp-1': { name: 'Floor lamp', power: 'OFF' },
    'demo.lamp-2': { name: 'Desk lamp', power: 'ON' }, 'demo.lamp-3': { name: 'Bedside lamp', power: 'OFF' }, 'demo.lamp-4': { name: 'Reading lamp', power: 'OFF' }, 'demo.fan': { name: 'Fan', power: 'OFF' } };
  function alexaFeatures(id) {
    var d = alexa[id], f = [];
    if (!d) return null;
    if (d.temp !== undefined) f.push({ name: 'temperatureSensor', properties: [{ __typename: 'TemperatureSensor', name: 'temperature', value: { value: d.temp, scale: 'CELSIUS' } }] });
    if (d.humidity !== undefined) f.push({ name: 'range', instance: 'Humidity', configuration: { __typename: 'RangeConfiguration', friendlyName: { value: { text: 'Humidity' } }, unitOfMeasure: { value: { text: 'Alexa.Unit.Percent' } } }, properties: [{ __typename: 'RangeValue', name: 'rangeValue', rangeValue: { value: d.humidity } }] });
    if (d.power) f.push({ name: 'power', operations: [{ name: 'turnOn' }, { name: 'turnOff' }], properties: [{ __typename: 'Power', name: 'powerState', powerStateValue: d.power }] });
    return { endpointId: id, features: f };
  }
  function alexaGraph(body) {
    var ops = Array.isArray(body) ? body : [body], op = ops[0], data;
    if (op.operationName === 'getDevicesBaseData') data = { listEndpoints: { endpoints: Object.keys(alexa).map(function (id) { return { endpointId: id, friendlyNameObject: { value: { text: alexa[id].name } } }; }) } };
    else if (op.operationName === 'getEndpointFeatures') data = { listEndpoints: { endpoints: (op.variables.endpointIds || []).map(alexaFeatures).filter(Boolean) } };
    else if (op.operationName === 'setEndpointFeatures') {
      var reqs = op.variables.setEndpointFeaturesInput.featureControlRequests;
      reqs.forEach(function (r) { if (alexa[r.endpointId]) alexa[r.endpointId].power = r.featureOperationName === 'turnOn' ? 'ON' : 'OFF'; });
      data = { setEndpointFeatures: { featureControlResponses: reqs.map(function (r) { return { endpointId: r.endpointId, code: 'SUCCESS' }; }), errors: [] } };
    } else return { status: 400, body: '' };
    return { status: 200, json: Array.isArray(body) ? [{ data: data }] : { data: data } };
  }

  var song = { playing: true, at: now, progress: 58000, liked: true, volume: 40, device: 'Living room speaker' };
  function spotifyNow() {
    var p = song.progress + (song.playing ? Date.now() - song.at : 0);
    if (p > 213000) { p = p % 213000; }
    return { is_playing: song.playing, progress_ms: p, device: { id: 'demo-speaker', name: song.device, volume_percent: song.volume, supports_volume: true },
      item: { id: 'demoTrack0001', name: 'Northern Lights', duration_ms: 213000, artists: [{ name: 'The Sample Band' }],
        album: { name: 'Night Drive', release_date: '2021-03-12', album_type: 'album', images: [] } } };
  }
  function spotify(method, path, url) {
    if (/^\/v1\/me\/(library|tracks)/.test(path)) {
      if (/contains/.test(path)) return { status: 200, json: [song.liked] };
      song.liked = method === 'PUT'; return { status: 200, body: '' };
    }
    if (method === 'GET' && /\/devices$/.test(path)) return { status: 200, json: { devices: [
      { id: 'demo-speaker', is_active: true, is_restricted: false, name: 'Living room speaker', type: 'Speaker' },
      { id: 'demo-pc', is_active: false, is_restricted: false, name: 'Desk PC', type: 'Computer' },
      { id: 'demo-phone', is_active: false, is_restricted: false, name: 'Phone', type: 'Smartphone' }] } };
    if (method === 'GET') return { status: 200, json: spotifyNow() };
    var keep = spotifyNow().progress_ms;
    if (/\/pause$/.test(path)) { song.progress = keep; song.at = Date.now(); song.playing = false; }
    else if (/\/play$/.test(path)) { song.progress = keep; song.at = Date.now(); song.playing = true; }
    else if (/\/(next|previous)$/.test(path)) { song.progress = 0; song.at = Date.now(); song.playing = true; }
    else if (/\/seek/.test(path)) { song.progress = +(/position_ms=(\d+)/.exec(url) || [0, 0])[1]; song.at = Date.now(); }
    else if (/\/volume/.test(path)) song.volume = +(/volume_percent=(\d+)/.exec(url) || [0, 40])[1];
    else if (method === 'PUT' && path === '/v1/me/player') song.device = 'Desk PC';
    return { status: 204, body: '' };
  }
  var lyrics = { trackName: 'Northern Lights', duration: 213, instrumental: false, plainLyrics: '',
    syncedLyrics: ['[00:12.00] Green light over the water', '[00:20.00] Slow wind on the hill', '[00:28.00] We drive with the windows down', '[00:36.00] And the night is still',
      '[00:46.00] Northern lights, northern lights', '[00:54.00] Show us the way back home', '[01:02.00] Northern lights, northern lights', '[01:10.00] We are never alone',
      '[01:22.00] Stars on the dashboard glass', '[01:30.00] Radio low and warm', '[01:38.00] Every mile is a quiet song', '[01:46.00] Far away from the storm',
      '[01:56.00] Northern lights, northern lights', '[02:04.00] Show us the way back home', '[02:12.00] Northern lights, northern lights', '[02:20.00] We are never alone'].join('\n') };

  function ics(url) {
    var family = /family/.test(url), t = new Date(), at = function (days, h, m) { var d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + days, h, m); return d; };
    function stamp(d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'; }
    var soon = new Date(now + 50 * 60000), later = new Date(now + 150 * 60000);
    var ev = family ? [['Piano lesson', soon], ['Dentist', at(1, 9, 30)], ['Swimming', at(3, 17, 30)], ['Birthday party', at(6, 15, 0)], ['Parents’ evening', at(9, 18, 0)], ['Weekend trip', at(13, 9, 0)], ['Piano lesson', at(16, 16, 0)]]
      : [['Dinner with friends', later], ['Team call', at(1, 10, 0)], ['Planning day', at(2, 9, 0)], ['Workshop', at(5, 13, 0)], ['Team call', at(8, 10, 0)], ['Year review', at(12, 14, 0)]];
    var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HomeDeck demo//EN'];
    ev.forEach(function (e, i) { out.push('BEGIN:VEVENT', 'UID:demo-' + (family ? 'f' : 'w') + i, 'SUMMARY:' + e[0], 'DTSTART:' + stamp(e[1]), 'DURATION:PT1H', 'END:VEVENT'); });
    out.push('END:VCALENDAR');
    return out.join('\r\n');
  }

  var day = isoDay(new Date()), etaAt = new Date(now + 17 * 60000), slotFrom = new Date(now + 12 * 60000), slotTo = new Date(now + 27 * 60000);
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function snapQuarter(d) { return new Date(Math.floor(d.getTime() / 900000) * 900000); }
  slotFrom = snapQuarter(slotFrom); slotTo = new Date(slotFrom.getTime() + 15 * 60000);
  var kifliItems = [['Sourdough bread', '500 g', 1], ['Milk 1.5%', '1 l', 2], ['Apples', '1 kg', 1], ['Eggs, size M', '10 pcs', 1], ['Natural yoghurt', '150 g', 4], ['Tomatoes', '500 g', 1],
    ['Apple juice', '1 l', 2], ['Cheese slices', '250 g', 1], ['Bananas', '1 kg', 1], ['Butter', '200 g', 1], ['Cucumber', '1 pc', 1], ['Penne pasta', '500 g', 1], ['Mineral water', '1.5 l', 6], ['Rolled oats', '500 g', 1]];
  function kifliOrders() {
    return { success: true, orders: [{ id: 1020000001, itemsCount: kifliItems.length, deliveryType: 'COURIER', orderTime: day + 'T' + hm(new Date(now - 4 * 3600000)) + ':00.000+0100',
      deliverySlot: { type: 'ON_TIME', timeRange: day + ' ' + hm(slotFrom) + '-' + hm(slotTo) }, state: 'UPCOMING',
      items: kifliItems.map(function (it) { return { name: it[0], textualAmount: it[1], amount: it[2] }; }) }],
      deliveryAnnouncements: [{ type: 'positive', title: 'A rendelésed úton van!', content: 'A rendelésed körülbelül <span>17</span> percen belül érkezik, kb. <span>' + hm(etaAt) + '-kor</span>.',
        additionalContent: '<span>A futár</span> <span>3</span> táskát kézbesít neked.', isDelayed: false }] };
  }
  function kifli(body) {
    var b = body ? JSON.parse(body) : {};
    if (!b.id) return { status: 202, body: '' };
    if (b.method === 'initialize') return { status: 200, headers: { 'mcp-session-id': 'demo-session' }, json: { jsonrpc: '2.0', id: b.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'kifli', version: '1' } } } };
    var a = b.params && b.params.arguments || {}, data = a.order_type === 'delivered' ? { success: true, data: null, is_empty: true } : kifliOrders();
    return { status: 200, json: { jsonrpc: '2.0', id: b.id, result: { content: [{ type: 'text', text: JSON.stringify({ result: data }) }] } } };
  }

  var bkkStops = { BKK_D0001: { name: 'Harbour square', deps: [['BKK_D7E', 'Hill park', 3, true], ['BKK_D4', 'River bridge', 5, false], ['BKK_D100', 'Airport', 7, true], ['BKK_D7E', 'Hill park', 11, true], ['BKK_D4', 'River bridge', 14, false], ['BKK_D7E', 'Hill park', 19, false], ['BKK_D4', 'River bridge', 26, false]] },
    BKK_D0002: { name: 'Central station', deps: [['BKK_DM2', 'East terminal', 1, true], ['BKK_DM2', 'East terminal', 5, true], ['BKK_DM2', 'East terminal', 9, false], ['BKK_DM2', 'East terminal', 13, false]] } };
  var bkkRoutes = { BKK_D7E: { shortName: '7E', color: '0A5FA8', textColor: 'FFFFFF', type: 'BUS' }, BKK_D4: { shortName: '4', color: 'FFD800', textColor: '000000', type: 'TRAM' },
    BKK_D100: { shortName: '100E', color: '1E1E1E', textColor: 'FFFFFF', type: 'BUS' }, BKK_DM2: { shortName: 'M2', color: 'E41F18', textColor: 'FFFFFF', type: 'SUBWAY' } };
  function bkk(url) {
    var id = (/stopId=([^&]+)/.exec(url) || [])[1], st = bkkStops[id], base = Math.floor(Date.now() / 60000) * 60, trips = {}, stops = {};
    if (!st) return { status: 200, json: { code: 404, data: null } };
    stops[id] = { id: id, name: st.name };
    var stopTimes = st.deps.map(function (d, i) {
      var tid = id + '_t' + i, at = base + d[2] * 60 + 20, o = { stopId: id, tripId: tid, stopHeadsign: d[1], departureTime: at };
      trips[tid] = { id: tid, routeId: d[0], tripHeadsign: d[1] };
      if (d[3]) o.predictedDepartureTime = at;
      return o;
    });
    return { status: 200, json: { code: 200, currentTime: Date.now(), data: { entry: { stopId: id, stopTimes: stopTimes }, references: { routes: bkkRoutes, trips: trips, stops: stops } } } };
  }

  /* Each answer: { status, json | body, headers }. Unlisted addresses go to the network as usual. */
  function answer(method, url, body) {
    var path = url.replace(/^https:\/\/[^/]+/, '').split('?')[0];
    if (/^https:\/\/ntfy\.sh\//.test(url)) return { status: 200, body: '' };
    if (/^https:\/\/accounts\.spotify\.com\//.test(url)) return { status: 200, json: { access_token: 'BQdemo', refresh_token: 'AQdemo', expires_in: 3600, token_type: 'Bearer' } };
    if (/^https:\/\/api\.spotify\.com\//.test(url)) return spotify(method, path, url);
    if (/^https:\/\/lrclib\.net\//.test(url)) return { status: 200, json: lyrics };
    if (/^https:\/\/(en\.wikipedia\.org|www\.wikidata\.org)\//.test(url)) return { status: 200, json: { batchcomplete: '' } };
    if (/^https:\/\/api\.amazon\.com\//.test(url)) return { status: 200, json: { access_token: 'Atza|demo', expires_in: 3600 } };
    if (/^https:\/\/alexa\.amazon\.[a-z.]+\/api\/users\/me/.test(url)) return { status: 200, json: { marketPlaceDomainName: 'https://www.amazon.com' } };
    if (/^https:\/\/alexa\.amazon\.[a-z.]+\//.test(url)) return alexaGraph(body ? JSON.parse(body) : {});
    if (/^https:\/\/identity\.kifli\.hu\//.test(url)) return { status: 200, json: { access_token: 'KFdemo', refresh_token: 'KFdemo', expires_in: 3600, token_type: 'Bearer' } };
    if (/^https:\/\/mcp\.kifli\.hu\//.test(url)) return kifli(body);
    if (/^https:\/\/futar\.bkk\.hu\//.test(url)) return bkk(url);
    if (/^https:\/\/(calendar\.google\.com|outlook\.[a-z0-9.]+)\//.test(url)) return { status: 200, body: ics(url), headers: { 'content-type': 'text/calendar' } };
    return null;
  }

  var HANDLED = /^https:\/\/(ntfy\.sh|accounts\.spotify\.com|api\.spotify\.com|lrclib\.net|en\.wikipedia\.org|www\.wikidata\.org|api\.amazon\.com|alexa\.amazon\.[a-z.]+|identity\.kifli\.hu|mcp\.kifli\.hu|futar\.bkk\.hu|calendar\.google\.com|outlook\.[a-z0-9.]+)\//;
  var XHR = window.XMLHttpRequest.prototype, open = XHR.open, send = XHR.send, setHeader = XHR.setRequestHeader, abort = XHR.abort;
  function own(x, name, value) { Object.defineProperty(x, name, { configurable: true, value: value }); }
  XHR.open = function (method, url) {
    this.__demo = HANDLED.test(String(url)) ? { method: String(method).toUpperCase(), url: String(url) } : null;
    if (!this.__demo) return open.apply(this, arguments);
  };
  XHR.setRequestHeader = function () { if (!this.__demo) return setHeader.apply(this, arguments); };
  XHR.abort = function () { if (!this.__demo) return abort.apply(this, arguments); this.__demo.aborted = true; };
  XHR.send = function (body) {
    if (!this.__demo) return send.apply(this, arguments);
    var x = this, d = this.__demo, r = answer(d.method, d.url, typeof body === 'string' ? body : null) || { status: 404, body: '' };
    var text = r.json !== undefined ? JSON.stringify(r.json) : r.body || '', headers = r.headers || {};
    headers['content-type'] = headers['content-type'] || (r.json !== undefined ? 'application/json' : 'text/plain');
    setTimeout(function () {
      if (d.aborted) return;
      own(x, 'readyState', 4); own(x, 'status', r.status); own(x, 'statusText', r.status === 200 ? 'OK' : '');
      own(x, 'responseText', text); own(x, 'response', text); own(x, 'responseURL', d.url);
      x.getResponseHeader = function (n) { return headers[String(n).toLowerCase()] || null; };
      x.getAllResponseHeaders = function () { return Object.keys(headers).map(function (k) { return k + ': ' + headers[k]; }).join('\r\n'); };
      ['readystatechange', 'progress', 'load', 'loadend'].forEach(function (type) { try { x.dispatchEvent(new Event(type)); } catch (e) { /* old engines */ } });
    }, 80 + Math.random() * 120);
  };

  /* A small note on top: this is a demo with sample data, and how to drive it with a keyboard. */
  function note() {
    var el = document.createElement('div');
    el.setAttribute('role', 'note');
    el.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:99999;padding:8px 16px;border-radius:14px;background:rgba(12,16,18,.78);color:#f6f1e7;'
      + 'font:500 14px/1.4 Manrope,Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.35);transition:opacity .6s;pointer-events:auto;white-space:nowrap';
    el.innerHTML = 'HomeDeck demo with sample data · arrows move, Enter opens, Esc goes back · <a href="?reset" style="color:#ffd58a">start again</a>';
    document.body.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; setTimeout(function () { el.style.display = 'none'; }, 700); }, 9000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note); else note();
}());
