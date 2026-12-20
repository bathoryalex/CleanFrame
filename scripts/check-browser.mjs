// Production UI checks. Mock only the public Tizen boundary; never contact a TV.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { openPreview, root } from './browser.mjs';

const KEY = 'cleanframe.home.v1';
const PRIMARY = ['hdmi-1', 'hdmi-2', 'nuvio', 'youtube', 'spotify', 'hbomax', 'smartthings', 'browser'];
const IDS = ['hdmi-1', 'hdmi-2', 'NuvioTV002.Nuvio', '9Ur5IzDKqV.TizenYouTube', 'rJeHak5zRg.Spotify', '5b8c3eb16b.BeamCTVDev', 'com.samsung.tv.SmartThingsApp', 'org.tizen.browser'];
const NAMES = ['Xbox', 'Nintendo Switch', 'Nuvio Legacy', 'YouTube', 'Spotify', 'HBO Max', 'SmartThings', 'Internet'];
const EXTRA = 'AbCdEf1234.FamilyApp', SPOTIFY = 'rJeHak5zRg.Spotify';
const UNSAFE_NAME = 'Family <img src=x onerror="window.__catalogXss=1"> & TV';
const CATALOG = IDS.map((id, i) => ({ id, name: NAMES[i], show: true, iconPath: '' })).concat([
  { id: EXTRA, name: UNSAFE_NAME, show: true, iconPath: '' },
  { id: SPOTIFY, name: 'Spotify', show: true, iconPath: '' },
  { id: '5b8c3eb16b.BeamCTVDev', name: 'HBO Max', show: true, iconPath: '' },
  { id: 'AlexFrmH01.FrameHome', name: 'CleanFrame', show: true },
  { id: 'AbCdEf1234.worker', name: 'Background worker', show: true },
  { id: 'com.samsung.tv.cobalt-yt', name: 'YouTube', show: true }
]);
const walls = JSON.parse(readFileSync(root + 'app/assets/wallpapers/SOURCES.json', 'utf8'));
const out = root + '.local/qa/';
mkdirSync(out, { recursive: true });
const sourceFiles = ['app/main.js', 'app/device.js', 'app/index.html', 'app/style.css', 'app/config.xml', 'app/assets/wallpapers/SOURCES.json', 'app/assets/wallpapers/catalog.js', 'app/assets/adaptive-ink.js', 'app/assets/icons/metrics.js'];
const hashes = () => Object.fromEntries(sourceFiles.map(f => [f, createHash('sha256').update(readFileSync(root + f)).digest('hex')]));
const report = { scope: 'Production UI in Chromium; mock public Tizen API only; no TV contacted.', sourceBefore: hashes(), checks: [], failures: [], pageErrors: [], expectedNetworkFailures: [] };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const baseline = (patch = {}) => ({ dock: PRIMARY.slice(), wallpaper: walls[0].id, mode: 'fixed', lastApp: 'youtube', theme: 'shore', ...patch });
let preview, current, section = '';

function check(name, pass, detail) {
  const result = { section, name, passed: !!pass, ...(pass ? {} : { detail }) };
  report.checks.push(result);
  if (!pass) { report.failures.push(result); throw Error(name + (detail ? ': ' + JSON.stringify(detail).slice(0, 500) : '')); }
}
async function run(name, fn) {
  if (process.env.CHECK_SECTION && !name.toLowerCase().includes(process.env.CHECK_SECTION.toLowerCase())) return;
  section = name;
  try { await fn(); console.log(name + ': passed'); }
  catch (error) { if (!report.failures.some(f => f.section === name)) report.failures.push({ section: name, error: error.stack }); console.error(name + ': ' + error.message + (process.env.CHECK_DEBUG ? '\n' + error.stack : '')); }
  finally { await closePage(); }
}
async function closePage() { if (current) { current.__closing = true; await current.close(); current = null; } }

// Production still calls its unmodified device.js adapter.
function installHarness({ seed, legacy, mock, catalog, minuteMs, catalogFailure, noFontAPI, storageFailure, animatedSheets, upCheck }) {
  if (!sessionStorage.getItem('__cleanframe_seeded')) {
    if (seed !== undefined) localStorage.setItem('cleanframe.home.v1', typeof seed === 'string' ? seed : JSON.stringify(seed));
    if (legacy !== undefined) localStorage.setItem('cleanframe.shore.v1', typeof legacy === 'string' ? legacy : JSON.stringify(legacy));
    sessionStorage.setItem('__cleanframe_seeded', '1');
  }
  // Sheets open at once in the checks; the run about the opening animation turns it on.
  window.ShoreQA = { minuteMs, instantSheets: !animatedSheets };
  window.__failWrites = !!storageFailure;
  window.__storageAttempts = 0;
  const set = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (key === 'cleanframe.home.v1') window.__storageAttempts++;
    if (window.__failWrites && key === 'cleanframe.home.v1') throw new DOMException('QA storage failure', 'QuotaExceededError');
    return set.call(this, key, value);
  };
  /* Live TV asks the servers of the channels on the screen whether they answer (0.80.20). The runs
     written before that serve no such answers, so they start with the asking off; the runs about it
     pass upCheck. */
  if (!upCheck && localStorage.getItem('cleanframe.iptv.nocheck.v1') === null) set.call(localStorage, 'cleanframe.iptv.nocheck.v1', '1');
  window.__setHidden = value => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value ? 'hidden' : 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  if (noFontAPI) Object.defineProperty(document, 'fonts', { configurable: true, value: undefined });
  if (!mock) return;
  window.__tv = { catalog, catalogFailure: !!catalogFailure, launchFailure: false, holdCatalog: false, pending: [], calls: [], catalogCalls: 0 };
  window.__keys = [];
  window.tizen = {
    tvinputdevice: {
      registerKey(name) { if (!window.__keys.includes(name)) window.__keys.push(name); },
      registerKeyBatch(names) { names.forEach(n => window.tizen.tvinputdevice.registerKey(n)); },
      unregisterKey(name) { window.__keys = window.__keys.filter(n => n !== name); },
      getSupportedKeys() { return []; }
    },
    ApplicationControlData: function (key, value) { this.key = key; this.value = value; },
    ApplicationControl: function (operation, uri, mime, category, data) { Object.assign(this, { operation, uri, mime, category, data }); },
    application: {
      getCurrentApplication() { return { appInfo: { id: localStorage.getItem('qa.selfId') || 'AlexFrmH01.FrameHome' }, getRequestedAppControl() { return null; } }; },
      getAppsInfo(ok, fail) {
        const tv = window.__tv;
        tv.catalogCalls++;
        const finish = () => tv.catalogFailure ? fail({ name: 'UnknownError', message: 'Catalogue unavailable for QA' }) : ok(tv.catalog.map(a => ({ ...a })));
        if (tv.holdCatalog) tv.pending.push({ ok, fail }); else setTimeout(finish, 0);
      },
      launch(id, ok, fail) {
        const tv = window.__tv; tv.calls.push({ method: 'launch', id });
        setTimeout(() => tv.launchFailure ? fail({ name: 'NotFoundError', message: 'App unavailable for QA' }) : ok(), 0);
      },
      launchAppControl(control, id, ok, fail) {
        const tv = window.__tv; tv.calls.push({ method: 'launchAppControl', id, control });
        setTimeout(() => tv.launchFailure ? fail({ name: 'UnknownError', message: 'Screen unavailable for QA' }) : ok(), 0);
      }
    }
  };
}
async function page(options = {}) {
  current = await preview.browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const owner = current;
  current.setDefaultTimeout(10000);
  const expected = [];
  current.__expectedFailures = expected;
  current.on('pageerror', error => report.pageErrors.push({ section, error: error.message }));
  current.on('response', response => { if (response.status() >= 400 && !expected.some(s => response.url().includes(s))) report.pageErrors.push({ section, status: response.status(), url: response.url() }); });
  current.on('requestfailed', request => {
    if (owner.__closing) return;
    const failure = { section, url: request.url(), error: request.failure()?.errorText };
    if (expected.some(s => request.url().includes(s))) report.expectedNetworkFailures.push(failure);
    else if (failure.error !== 'net::ERR_ABORTED') report.pageErrors.push(failure);
  });
  // Your picture's relay: an empty channel unless a check publishes into it.
  current.__relay = null;
  await current.route('https://ntfy.sh/**', route => {
    const url = route.request().url(), relay = current.__relay;
    const list = relay ? relay.messages || [{ id: relay.id, image: relay.image, type: relay.type, name: relay.name }] : [];
    if (url.includes('/file/')) { const m = list.find(x => url.includes('/file/' + x.id + '.')); return m ? route.fulfill({ contentType: m.type || 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' }, body: m.slice ? readFileSync(root + m.image).subarray(m.slice[0], m.slice[1]) : readFileSync(root + m.image) }) : route.fulfill({ status: 404 }); }
    if (url.includes('/framehome-cal-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__calMsg ? JSON.stringify({ id: 'c1', event: 'message', message: current.__calMsg }) + '\n' : '' });
    if (url.includes('/framehome-spotify-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__spotify && current.__spotify.code ? JSON.stringify({ id: 's1', event: 'message', message: JSON.stringify({ code: 'SPcode123' }) }) + '\n' : '' });
    if (url.includes('/framehome-tv-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: [].concat(current.__tvMsg || []).map((m, i) => JSON.stringify({ id: 'v' + (i + 1), event: 'message', message: m }) + '\n').join('') });
    if (url.includes('/framehome-ratings-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__ratingsMsg ? JSON.stringify({ id: 'r1', event: 'message', message: current.__ratingsMsg }) + '\n' : '' });
    if (url.includes('/framehome-bkk-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__bkkMsg ? JSON.stringify({ id: 'b1', event: 'message', message: current.__bkkMsg }) + '\n' : '' });
    if (url.includes('/framehome-kifli-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__kifli && current.__kifli.code ? JSON.stringify({ id: 'k1', event: 'message', message: JSON.stringify({ code: 'KFcode123' }) }) + '\n' : '' });
    if (url.includes('/framehome-alexa-')) return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body: current.__alexa && current.__alexa.code ? JSON.stringify({ id: 'a1', event: 'message', message: JSON.stringify({ code: 'ANtestCode123', domain: 'com' }) }) + '\n' : '' });
    const open = url.includes('poll=1') ? '' : JSON.stringify({ event: 'open' }) + '\n';
    const body = open + (relay && relay.ready() ? list.map(m => JSON.stringify({ id: m.id, time: 1, event: 'message', topic: 't', message: 'photo', tags: m.tags, title: m.title, attachment: { name: m.name || 'IMG_0001.jpg', type: m.type || 'image/jpeg', size: 1, url: 'https://ntfy.sh/file/' + m.id + '.jpg' } }) + '\n').join('') : '');
    return route.fulfill({ contentType: 'application/x-ndjson', headers: { 'Access-Control-Allow-Origin': '*' }, body });
  });
  // Alexa: a local stand-in for Amazon's sign-in, token and GraphQL endpoints.
  current.__alexa = { code: false, register: null, sets: [], devices: [
    { id: 'amzn1.alexa.endpoint.temp-1', name: 'TIMMERFLOTTE', temp: 22.43, humidity: 45 },
    { id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp', power: 'OFF' },
    { id: 'amzn1.alexa.endpoint.lamp-2', name: 'Right lamp', power: 'OFF' },
    { id: 'amzn1.alexa.endpoint.lamp-3', name: 'Piano lamp', power: 'OFF' },
    { id: 'amzn1.alexa.endpoint.echo-1', name: 'Alex\'s Echo Dot Max', temp: 26.3 },
    { id: 'amzn1.alexa.endpoint.plug-1', name: 'Fan', power: 'ON' },
    { id: 'amzn1.alexa.endpoint.none-1', name: 'Speaker group' }] };
  const amazon = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, accept-language', 'Access-Control-Allow-Methods': 'GET, POST' };
  await current.route('https://api.amazon.com/**', route => {
    const r = route.request(), A = current.__alexa;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: amazon });
    if (r.url().endsWith('/auth/register')) { A.register = JSON.parse(r.postData()); return route.fulfill({ headers: amazon, contentType: 'application/json', body: JSON.stringify({ response: { success: { tokens: { bearer: { access_token: 'Atza|test', refresh_token: 'Atzr|test', expires_in: 3600 } } } } }) }); }
    return route.fulfill({ headers: amazon, contentType: 'application/json', body: JSON.stringify({ access_token: 'Atza|renewed', expires_in: 3600 }) });
  });
  await current.route('https://alexa.amazon.com/**', route => {
    const r = route.request(), A = current.__alexa;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: amazon });
    if (!/^Bearer Atza\|/.test(r.headers()['authorization'] || '')) return route.fulfill({ status: 401, headers: amazon, body: '' });
    if (r.url().endsWith('/api/users/me')) return route.fulfill({ headers: amazon, contentType: 'application/json', body: JSON.stringify({ marketPlaceDomainName: 'https://www.amazon.com' }) });
    const body = JSON.parse(r.postData()), op = Array.isArray(body) ? body[0] : body;
    const wrap = data => route.fulfill({ headers: amazon, contentType: 'application/json', body: JSON.stringify(Array.isArray(body) ? [{ data }] : { data }) });
    if (op.operationName === 'getDevicesBaseData') return wrap({ listEndpoints: { endpoints: A.devices.map(d => ({ endpointId: d.id, friendlyNameObject: { value: { text: d.name } } })) } });
    // Like Alexa when an asked id is no longer known: no endpoints at all for the whole batch, and no error.
    if (op.operationName === 'getEndpointFeatures') A.asked = (A.asked || []).concat(op.variables.endpointIds);
    if (op.operationName === 'getEndpointFeatures' && A.strict && op.variables.endpointIds.some(id => !A.devices.some(d => d.id === id))) return wrap({ listEndpoints: { endpoints: [] } });
    if (op.operationName === 'getEndpointFeatures') return wrap({ listEndpoints: { endpoints: A.devices.filter(d => op.variables.endpointIds.includes(d.id)).map(d => ({ endpointId: d.id, features: [].concat(
      d.temp !== undefined ? [{ name: 'temperatureSensor', properties: [{ __typename: 'TemperatureSensor', name: 'temperature', value: { value: d.temp, scale: 'CELSIUS' } }] }] : [],
      d.humidity !== undefined ? [{ name: 'range', instance: 'Humidity', configuration: { __typename: 'RangeConfiguration', friendlyName: { value: { text: 'Humidity' } }, unitOfMeasure: { value: { text: 'Alexa.Unit.Percent' } } }, properties: [{ __typename: 'RangeValue', name: 'rangeValue', rangeValue: { value: d.humidity } }] }] : [],
      d.power ? [{ name: 'power', operations: [{ name: 'turnOn' }, { name: 'turnOff' }], properties: [{ __typename: 'Power', name: 'powerState', powerStateValue: d.power }] }] : []) })) } });
    if (op.operationName === 'setEndpointFeatures') {
      const reqs = op.variables.setEndpointFeaturesInput.featureControlRequests;
      A.sets.push(reqs);
      reqs.forEach(req => { const d = A.devices.find(x => x.id === req.endpointId); if (d) d.power = req.featureOperationName === 'turnOn' ? 'ON' : 'OFF'; });
      return wrap({ setEndpointFeatures: { featureControlResponses: reqs.map(req => ({ endpointId: req.endpointId, code: 'SUCCESS' })), errors: [] } });
    }
    return route.fulfill({ status: 400, headers: amazon, body: '' });
  });
  // Spotify: token endpoint and the player API, answered locally.
  // BKK FUTÁR: stops, routes and departures relative to now; the key must match.
  current.__bkk = { key: 'BKKKEY12345', calls: [], routes: { BKK_R7E: { shortName: '7E', color: '0A5FA8', textColor: 'FFFFFF', type: 'BUS' }, BKK_R4: { shortName: '4', color: 'FFD800', textColor: '000000', type: 'TRAM' },
      BKK_R100: { shortName: '100E', color: '1E1E1E', textColor: 'FFFFFF', type: 'BUS' }, BKK_RM2: { shortName: 'M2', color: 'E41F18', textColor: 'FFFFFF', type: 'SUBWAY' } },
    stops: { BKK_F01234: { name: 'Sample square', deps: [['BKK_R7E', 'Sample terminus', 3, true], ['BKK_R4', 'Sample bridge', 5, false], ['BKK_R100', 'Airport sample', 7, true], ['BKK_R7E', 'Sample terminus', 11, true], ['BKK_R4', 'Sample bridge', 14, false], ['BKK_R7E', 'Sample terminus', 19, false]] },
      BKK_F05678: { name: 'Sample station', deps: [['BKK_RM2', 'Sample end', 0, true], ['BKK_RM2', 'Sample end', 4, true], ['BKK_RM2', 'Sample end', 8, false]] } } };
  await current.route('https://futar.bkk.hu/**', route => {
    const B = current.__bkk, u = new URL(route.request().url()), h = { 'Access-Control-Allow-Origin': '*' };
    B.calls.push(u.pathname.split('/').pop() + '?' + u.searchParams.get('stopId'));
    if (u.searchParams.get('key') !== B.key) return route.fulfill({ status: 401, headers: h, contentType: 'text/plain', body: 'Invalid API key. Please register at https://opendata.bkk.hu' });
    const now = Math.floor(Date.now() / 1000), refs = { routes: B.routes, trips: {}, stops: {} };
    if (u.pathname.endsWith('/search.json')) {
      Object.keys(B.stops).forEach(id => { refs.stops[id] = { id, name: B.stops[id].name, routeIds: [...new Set(B.stops[id].deps.map(d => d[0]))] }; });
      return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ code: 200, currentTime: Date.now(), data: { entry: { stopIds: Object.keys(B.stops), routeIds: [] }, references: refs } }) });
    }
    const id = u.searchParams.get('stopId'), st = B.stops[id];
    if (!st) return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ code: 404, data: null }) });
    refs.stops[id] = { id, name: st.name };
    const stopTimes = st.deps.map((d, i) => { const tid = id + '_t' + i; refs.trips[tid] = { id: tid, routeId: d[0], tripHeadsign: d[1] }; const at = now + d[2] * 60 + 20;
      return Object.assign({ stopId: id, tripId: tid, stopHeadsign: d[1], departureTime: at }, d[3] ? { predictedDepartureTime: at } : {}); });
    return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ code: 200, currentTime: Date.now(), data: { entry: { stopId: id, stopTimes }, references: refs } }) });
  });
  // Kifli: a local stand-in for identity.kifli.hu (registration, tokens) and the MCP server (JSON-RPC).
  const kday = (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'))(new Date());
  current.__kifli = { code: false, registers: [], tokens: [], calls: [], sse: false, day: kday,
    upcoming: { success: true, orders: [{ id: 1020000001, itemsCount: 25, deliveryType: 'COURIER', deliverySlot: { type: 'ON_TIME', timeRange: kday + ' 17:30-17:45' }, state: 'UPCOMING', items: [{ name: 'Sample bread', textualAmount: '500 g', amount: 2, images: ['https://cdn.kifli.hu/images/grocery/products/1/1.jpg'] }, { name: 'Sample juice', textualAmount: '1 l', amount: 1, images: ['https://cdn.kifli.hu/images/grocery/products/2/2.jpg'] }, { name: 'Sample photo elsewhere with a very long product name that goes on and on, sliced and smoked slowly for a long time', textualAmount: '1 db', amount: 1, images: ['https://example.com/x.jpg'] }].concat(Array.from({ length: 22 }, (_, i) => ({ name: 'Sample item ' + (i + 4), textualAmount: '100 g', amount: 1 }))), orderTime: kday + 'T11:01:24.000+0100', address: 'Sample street 1', deliveryNote: 'Sample note' }],
      message: 'Found 1 upcoming orders.', deliveryAnnouncements: [{ type: 'positive', closable: false, title: 'Készül a rendelésed!', content: 'A termékeket most helyezzük a táskákba. A rendelésed várhatóan <span>17:22-kor</span> kézbesíti a futár. Nemsokára találkozunk!',
        buttons: [{ text: 'A rendeléshez', link: '/felhasznalo/rendelesek?orderId=1020000001' }], updatedAt: '2026-11-26T13:49:19+01:00', isDelayed: false }] },
    delivered: { success: true, data: null, is_empty: true },
    byId: { success: true, orders: [{ id: 1020000001, itemsCount: 25, state: 'DELIVERED', deliverySlot: { type: 'ON_TIME', timeRange: kday + ' 17:30-17:45' }, items: [{ name: 'Sample bread', textualAmount: '500 g', quantity: 2 }, { name: 'Sample juice', textualAmount: '1 l', quantity: 1 }], address: 'Sample street 1' }], message: 'Found 1 order.' } };
  const kh = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type, accept, mcp-session-id, mcp-protocol-version', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Expose-Headers': 'Mcp-Session-Id' };
  await current.route('https://identity.kifli.hu/**', route => {
    const r = route.request(), K = current.__kifli;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: kh });
    if (r.url().endsWith('/connect/register')) { K.registers.push(JSON.parse(r.postData())); return route.fulfill({ status: 201, headers: kh, contentType: 'application/json', body: JSON.stringify({ client_id: 'fh-client-1', client_name: 'Frame Home' }) }); }
    K.tokens.push(Object.fromEntries(new URLSearchParams(r.postData())));
    return route.fulfill({ headers: kh, contentType: 'application/json', body: JSON.stringify({ access_token: 'KFaccess', refresh_token: 'KFrefresh', expires_in: 3600, token_type: 'Bearer' }) });
  });
  await current.route('https://cdn.kifli.hu/**', route => route.fulfill({ contentType: 'image/jpeg', headers: { 'Access-Control-Allow-Origin': '*' }, body: readFileSync(root + 'app/assets/wallpapers/peaks-thumb.jpg') }));
  await current.route('https://mcp.kifli.hu/**', route => {
    const r = route.request(), K = current.__kifli;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: kh });
    const b = JSON.parse(r.postData() || '{}'), h = r.headers();
    K.calls.push({ method: b.method, name: b.params && b.params.name, args: b.params && b.params.arguments, auth: h['authorization'], session: h['mcp-session-id'] || '', protocol: h['mcp-protocol-version'] || '' });
    if (!b.id) return route.fulfill({ status: 202, headers: kh, body: '' });
    if (b.method === 'initialize') return route.fulfill({ headers: { ...kh, 'Mcp-Session-Id': 'sess-1' }, contentType: 'application/json', body: JSON.stringify({ jsonrpc: '2.0', id: b.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'kifli', version: '1' } } }) });
    const a = b.params.arguments || {}, data = a.order_id ? K.byId : a.order_type === 'delivered' ? K.delivered : K.upcoming;
    const answer = JSON.stringify({ jsonrpc: '2.0', id: b.id, result: { content: [{ type: 'text', text: JSON.stringify({ result: data }) }] } });
    if (K.sse) return route.fulfill({ headers: kh, contentType: 'text/event-stream', body: 'event: message\ndata: ' + answer + '\n\n' });
    return route.fulfill({ headers: kh, contentType: 'application/json', body: answer });
  });
  current.__spotify = { code: false, tokens: [], calls: [], playing: true, refuse: '' };
  const sp = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE' };
  await current.route('https://accounts.spotify.com/**', route => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: sp });
    current.__spotify.tokens.push(Object.fromEntries(new URLSearchParams(r.postData())));
    return route.fulfill({ headers: sp, contentType: 'application/json', body: JSON.stringify({ access_token: 'BQtest', refresh_token: 'AQtest', expires_in: 3600, token_type: 'Bearer' }) });
  });
  await current.route('https://api.spotify.com/**', route => {
    const r = route.request(), Q = current.__spotify, path = new URL(r.url()).pathname;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: sp });
    if (r.headers()['authorization'] !== 'Bearer BQtest') return route.fulfill({ status: 401, headers: sp, contentType: 'application/json', body: '{"error":{"status":401}}' });
    // Liked Songs: the 2026 /me/library endpoints, or only the old /me/tracks ones (Q.lib 'old'), or a sign-in without the library scope (Q.lib 'scope').
    if (/^\/v1\/me\/(library|tracks)/.test(path)) {
      const old = path.startsWith('/v1/me/tracks'), u = new URL(r.url());
      Q.libCalls = (Q.libCalls || []).concat(r.method() + ' ' + path + u.search);
      if (Q.lib === 'scope') return route.fulfill({ status: 403, headers: sp, contentType: 'application/json', body: JSON.stringify({ error: { status: 403, message: 'Insufficient client scope' } }) });
      if ((Q.lib === 'old') !== old) return route.fulfill({ status: 404, headers: sp, contentType: 'application/json', body: JSON.stringify({ error: { status: 404, message: 'Not found.' } }) });
      if (path.endsWith('/contains')) return route.fulfill({ headers: sp, contentType: 'application/json', body: JSON.stringify([!!Q.liked]) });
      Q.liked = r.method() === 'PUT';
      return route.fulfill({ status: 200, headers: sp, body: '' });
    }
    if (r.method() === 'GET' && path.endsWith('/devices') && Q.slowDevices) { setTimeout(() => route.fulfill({ headers: sp, contentType: 'application/json', body: JSON.stringify({ devices: [{ id: 'dev-echo', is_active: true, is_restricted: false, name: 'Echo Dot Max', type: 'Speaker' }, { id: 'dev-pc', is_active: false, is_restricted: false, name: 'Desk PC', type: 'Computer' }, { id: 'dev-car', is_active: false, is_restricted: true, name: 'Car', type: 'Automobile' }] }) }), 900); return; }
    if (r.method() === 'GET' && path.endsWith('/devices')) return route.fulfill({ headers: sp, contentType: 'application/json', body: JSON.stringify({ devices: [
      { id: 'dev-echo', is_active: true, is_restricted: false, name: 'Echo Dot Max', type: 'Speaker' }, { id: 'dev-pc', is_active: false, is_restricted: false, name: 'Desk PC', type: 'Computer' },
      { id: 'dev-car', is_active: false, is_restricted: true, name: 'Car', type: 'Automobile' }, { id: null, name: 'Ghost', type: 'Speaker' }]
      .concat(Q.many ? Array.from({ length: 11 }, (_, i) => ({ id: 'dev-x' + i, is_active: false, is_restricted: false, name: 'Echo ' + (i + 1), type: 'Speaker' })) : []) }) });
    if (r.method() === 'GET') return route.fulfill({ headers: sp, contentType: 'application/json', body: JSON.stringify({ is_playing: Q.playing, device: { id: Q.deviceId || 'dev-echo', name: Q.device || 'Echo Dot Max', volume_percent: Q.volume == null ? 40 : Q.volume + (Q.volumeDrift ? Q.volumeDrift[(Q.gets = (Q.gets || 0) + 1) % Q.volumeDrift.length] : 0), supports_volume: Q.supportsVolume !== false },
      progress_ms: 61000, item: { id: Q.id || '4uLU6hMCjMI75M1A2tKUQC', name: Q.title || 'Song A', duration_ms: 210000, artists: Q.artists || [{ name: 'Artist A' }, { name: 'Guest B' }], album: { name: Q.album || 'Album A', release_date: Q.releaseDate || '2001-05-01', album_type: Q.albumType || 'album', images: [{ url: 'https://i.scdn.co/image/big', width: 640 }, { url: 'https://i.scdn.co/image/small', width: 64 }] } } }) });
    Q.calls.push(r.method() + ' ' + path); if (/seek/.test(path)) Q.seekUrl = r.url(); if (/volume/.test(path)) { Q.volumeUrl = r.url(); Q.volume = Number(new URL(r.url()).searchParams.get('volume_percent')); }
    if (r.method() === 'PUT' && path === '/v1/me/player') { Q.transfer = JSON.parse(r.postData() || '{}'); Q.device = 'Desk PC'; return route.fulfill({ status: 204, headers: sp, body: '' }); }
    if (Q.refuse) return route.fulfill({ status: 403, headers: sp, contentType: 'application/json', body: JSON.stringify({ error: { status: 403, message: 'Player command failed: Premium required', reason: Q.refuse } }) });
    if (path.endsWith('/pause')) Q.playing = false; if (path.endsWith('/play')) Q.playing = true;
    return route.fulfill({ status: 204, headers: sp, body: '' });
  });
  // Song facts: English Wikipedia search + full text, and Wikidata's publication date. Empty unless a check fills them.
  current.__wiki = { search: [], full: {}, claims: {}, calls: [] };
  await current.route('https://en.wikipedia.org/**', route => { const u = new URL(route.request().url()), W = current.__wiki, ok = b => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(b) });
    W.calls.push(u.search);
    if (u.searchParams.get('gsrsearch')) { const pages = {}; W.search.forEach((p, i) => { pages[p.pageid] = Object.assign({ index: i + 1 }, p); }); return ok(W.search.length ? { query: { pages } } : { batchcomplete: '' }); }
    const id = u.searchParams.get('pageids'); return ok({ query: { pages: { [id]: { pageid: +id, extract: W.full[id] || '' } } } }); });
  await current.route('https://www.wikidata.org/**', route => { const u = new URL(route.request().url()), t = current.__wiki.claims[u.searchParams.get('entity')];
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ claims: t ? { P577: [{ mainsnak: { datavalue: { value: { time: t } } } }] } : {} }) }); });
  current.__lyrics = [];
  await current.route('https://lrclib.net/**', route => { current.__lyrics.push(route.request().url()); return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json',
    body: JSON.stringify({ trackName: 'Song A', duration: 210, instrumental: false, plainLyrics: 'First line\nSecond line\nThird line', syncedLyrics: '[00:50.00] First line\n[01:00.00] Second line\n[01:50.00] Third line' }) }); });
  await current.route('https://date.nager.at/**', route => { const d = new Date(), iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify([{ date: iso, localName: 'Próbaünnep', name: 'Test holiday' }]) }); });
  await current.route('https://calendar.google.com/**', route => { const d = new Date(Date.now() + 40 * 60000), z = n => String(n).padStart(2, '0');
    const stamp = d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + 'T' + z(d.getUTCHours()) + z(d.getUTCMinutes()) + '00Z';
    current.__icsFetched = route.request().url();
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'text/calendar', body: ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', 'SUMMARY:Fogorvos', 'DTSTART:' + stamp, 'DURATION:PT1H', 'END:VEVENT'].concat(current.__icsExtra || [], ['END:VCALENDAR']).join('\r\n') }); });
  await current.route('https://i.scdn.co/**', route => route.fulfill({ contentType: 'image/jpeg', body: readFileSync(root + 'scripts/fixtures/still-red.jpg') }));
  // Live TV's Commons logos: a local stand-in, so checks never leave the machine.
  current.__commons = [];
  await current.route('https://upload.wikimedia.org/**', route => { current.__commons.push(route.request().url());
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="330" height="150"><rect x="20" y="20" width="290" height="110" rx="20" fill="#2b6cd8"/><rect x="60" y="60" width="210" height="30" fill="#fff"/></svg>' }); });
  // Live TV's open logo database (iptv-org): a few entries, so checks never leave the machine. Kids Corner
  // is found in its own country; Film Night is in two other countries, so it is not guessed.
  current.__iptvorg = 0;
  await current.route('https://iptv-org.github.io/**', route => { current.__iptvorg++;
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify([
      { channel: 'KidsCorner.hu', feed: null, in_use: true, tags: [], width: 300, height: 200, format: 'PNG', url: 'https://logos.example/kids-old.png' },
      { channel: 'KidsCorner.hu', feed: null, in_use: true, tags: [], width: 600, height: 400, format: 'PNG', url: 'https://logos.example/kids.png' },
      { channel: 'KidsCorner.hu', feed: 'HD', in_use: true, tags: [], width: 900, height: 600, format: 'PNG', url: 'https://logos.example/kids-hd.png' },
      { channel: 'FilmNight.us', feed: null, in_use: true, tags: [], width: 300, height: 200, format: 'PNG', url: 'https://logos.example/fn-us.png' },
      { channel: 'FilmNight.gb', feed: null, in_use: true, tags: [], width: 300, height: 200, format: 'PNG', url: 'https://logos.example/fn-gb.png' }]) }); });
  await current.route('https://logos.example/**', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><circle cx="150" cy="100" r="80" fill="#f0a020"/></svg>' }));
  // The weather caption is optional; answer it locally so checks never leave the machine.
  // Weather: the current hour and 48 more, six days; dry unless a check sets __wx.rainIn (hours from now).
  current.__wx = { rainIn: null, base: null };
  await current.route('https://api.open-meteo.com/**', route => {
    const W = current.__wx, z = n => String(n).padStart(2, '0'), loc = d => d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
    const start = new Date(W.base || Date.now()); start.setMinutes(0, 0, 0);
    const hours = Array.from({ length: 49 }, (_, i) => new Date(start.getTime() + i * 3600000));
    const wet = i => W.rainIn !== null && i >= W.rainIn && i < W.rainIn + 3;
    const days = Array.from({ length: 6 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ current: { temperature_2m: 12, weather_code: 2, is_day: 1 },
      hourly: { time: hours.map(d => loc(d) + 'T' + z(d.getHours()) + ':00'), temperature_2m: hours.map((d, i) => 12 - Math.round(i / 6)), precipitation_probability: hours.map((d, i) => wet(i) ? 80 : 10),
        weather_code: hours.map((d, i) => wet(i) ? 61 : 3), is_day: hours.map(d => d.getHours() >= 7 && d.getHours() < 16 ? 1 : 0) },
      daily: { time: days.map(loc), weather_code: [2, 61, 3, 71, 0, 2], temperature_2m_max: [15, 13, 11, 4, 6, 8], temperature_2m_min: [7, 6, 3, -1, -2, 1], precipitation_probability_max: [10, 80, 20, 60, 0, 10] } }) });
  });
  await current.addInitScript(installHarness, { mock: true, catalog: CATALOG, minuteMs: 60000, seed: baseline(), ...options });
  await current.goto(preview.baseURL + '/home/');
  await ready();
  await current.waitForLoadState('networkidle');
  return current;
}
const state = () => current.evaluate(() => ShoreQA.state());
const stored = () => current.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
const call = (method, ...args) => current.evaluate(([m, a]) => ShoreQA[m](...a), [method, args]);
const ready = () => current.waitForFunction(() => window.ShoreQA && typeof ShoreQA.ready === 'function' && ShoreQA.ready(), null, { timeout: 15000 });
const nav = (...keys) => call('nav', keys);
/* Live TV: from anywhere in the channel list to Search or Recordings at the left of the top row. */
const ltTop = async which => {
  const sel = which === 'rec' ? '.ltv-recbtn.is-focus' : '.ltv-findbtn.is-focus';
  for (let i = 0; i < 80 && !(await current.evaluate(s => !!document.querySelector(s), sel)); i++) {
    const at = await current.evaluate(() => document.querySelector('.ltv-findbtn.is-focus') ? 'find' : document.querySelector('.ltv-tab.is-focus,.ltv-recbtn.is-focus') ? 'row' : 'list');
    await nav(at === 'find' ? 'right' : at === 'row' ? 'left' : 'up');
  }
};
/* Up from the apps lands on the weather first (0.54); this goes on to the top row. */
const upTop = async () => { await nav('up'); for (let i = 0; i < 3 && ['transit', 'calendar', 'weather'].includes((await call('where')).zone); i++) await nav('up'); };
async function act(action) { const result = await call('activate', action); if (result === null || result === false) throw Error('Action unavailable: ' + action); return result; }
/* The on-screen keyboard (0.80.24): types each character with its own key, turning Shift or the
   ?123 layer on first where it needs them. */
async function kbType(text) {
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    for (let tries = 0; tries < 4; tries++) {
      if (await current.evaluate(c => !!document.querySelector('[data-action="kb.char.' + c + '"]'), code)) { await act('kb.char.' + code); break; }
      const st = await current.evaluate(() => ({ sym: /ABC/.test((document.querySelector('.kb-layer') || {}).textContent || ''), shift: !!document.querySelector('.kb-shift') }));
      if (/[A-Za-zÁÉÍÓÖŐÚÜŰáéíóöőúüű]/.test(ch) && !st.sym && st.shift) await act('kb.shift'); else await act('kb.layer');
    }
  }
}
async function scene(name) { await call('scene', name); await current.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }
async function look(patch) { await call('look', patch); await ready(); }
async function group(name) {
  if (name === 'focus') name = 'typography'; // Focus lives on the Style page since 0.32
  await scene('settings'); await act('settings.group.' + name);
  await current.waitForFunction(expected => ShoreQA.state().settingsGroup === expected, name);
}
const settingsSnapshot = () => current.evaluate(() => {
  const s = ShoreQA.state();
  const rendered = [...document.getElementById('stage').classList].filter(c => /^(bg|l|a|u|f|m|font)-/.test(c)).sort();
  return { stored: localStorage.getItem('cleanframe.home.v1'), committed: s.committed, shown: s.shown, rendered, writes: s.writes, storageAttempts: window.__storageAttempts };
});
const choice = (axis, value) => act('choice.' + axis + '.' + value);
const radios = () => current.evaluate(() => [...document.querySelectorAll('#stage [role="radio"]')].filter(e => e.getAttribute('data-drop') || e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map(e => ({ action: e.getAttribute('data-action'), checked: e.getAttribute('aria-checked'), disabled: e.getAttribute('aria-disabled') === 'true', focused: e.classList.contains('is-focus'), text: e.textContent.trim() })));
async function focusedChoice() {
  const action = (await state()).focusAction;
  return (await radios()).find(r => r.action === action);
}
// Settings pages show each setting as a select row; OK opens its list, where Up/Down reach the choices.
async function unselectedChoice() {
  for (let row = 0; row < 8; row++) {
    await nav('down');
    const select = (await state()).focusAction;
    if (!/^select\./.test(select)) continue;
    await nav('ok');
    for (let step = 0; step < 6; step++) {
      const radio = await focusedChoice();
      if (radio && radio.checked === 'false' && !radio.disabled) return { ...radio, select };
      await nav(step < 3 ? 'down' : 'up');
    }
    await nav('back');
  }
  throw Error('Remote could not reach an unselected choice');
}
async function walkEnabledChoices() {
  const visited = [];
  for (const direction of ['down', 'down', 'right', 'right', 'up', 'left', 'left', 'down', 'down', 'up', 'up']) {
    await nav(direction);
    const focus = await current.evaluate(() => {
      const action = ShoreQA.state().focusAction;
      const el = [...document.querySelectorAll('#stage [data-action]')].find(e => e.getAttribute('data-action') === action && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      return { action, exists: !!el, disabled: el?.getAttribute('aria-disabled') === 'true', count: ShoreQA.where().focusCount };
    });
    visited.push(focus.action);
    if (!focus.exists || focus.disabled || focus.count !== 1) throw Error('Remote ' + direction + ' focused an unavailable choice: ' + JSON.stringify(focus));
  }
  return visited;
}
async function wallpaper() {
  await group('background'); await act('background.wallpaper');
  await current.waitForFunction(() => ShoreQA.state().view === 'wallpaper' && ShoreQA.state().settingsGroup === 'wallpaper');
}
const wallpaperSettled = id => current.waitForFunction(expected => !ShoreQA.state().pending && ShoreQA.state().shown.wall === expected, id);
const wallpaperRowVisible = id => current.waitForFunction(expected => {
  const list = document.querySelector('.wallpaper-list'), row = document.querySelector('[data-action="wallpaper.choose.' + expected + '"]');
  if (!list || !row || getComputedStyle(row).visibility === 'hidden') return false;
  const bounds = list.getBoundingClientRect(), r = row.getBoundingClientRect();
  return r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1;
}, id);
const wallpaperSaved = () => current.evaluate(() => {
  const s = ShoreQA.state(), bg = document.getElementById('sheetBg'), veil = document.querySelector('.sheet-veil');
  const bgStyle = getComputedStyle(bg), veilStyle = getComputedStyle(veil);
  return { stored: localStorage.getItem('cleanframe.home.v1'), committed: s.committed, writes: s.writes, attempts: window.__storageAttempts,
    backdrop: { src: bg.currentSrc || bg.src, opacity: bgStyle.opacity, filter: bgStyle.filter, veil: veilStyle.background, veilOpacity: veilStyle.opacity } };
});
const wallpaperApplied = () => current.locator('.wallpaper-choice[aria-checked="true"]').evaluateAll(elements => elements.map(e => e.getAttribute('data-action')));
const wallpaperBundle = () => current.evaluate(() => Object.fromEntries(['photo', 'matImg'].map(id => [id, document.getElementById(id).currentSrc || document.getElementById(id).src])));
const previewFrame = () => current.evaluate(() => {
  const e = document.getElementById('scene'), r = e.getBoundingClientRect(), css = getComputedStyle(e);
  return { x: r.x, y: r.y, width: r.width, height: r.height, radius: css.borderRadius, transform: css.transform };
});
const wallpaperListGeometry = () => current.evaluate(() => {
  const list = document.querySelector('.wallpaper-list'), bounds = list.getBoundingClientRect(), rows = [...list.querySelectorAll('.wallpaper-choice')];
  const fullyVisible = [], partlyVisible = [], clippedParts = [];
  rows.forEach(row => {
    const r = row.getBoundingClientRect(), action = row.getAttribute('data-action');
    const visible = getComputedStyle(row).visibility !== 'hidden';
    if (visible && r.bottom > bounds.top + 1 && r.top < bounds.bottom - 1) partlyVisible.push(action);
    if (visible && r.top >= bounds.top - 1 && r.bottom <= bounds.bottom + 1) fullyVisible.push(action);
    const parts = [...row.querySelectorAll('.setting-name, .setting-tick svg')].map(e => e.getBoundingClientRect());
    if (parts.some(p => p.x < r.x - 1 || p.right > r.right + 1 || p.y < r.y - 1 || p.bottom > r.bottom + 1)) clippedParts.push(action);
    const name = row.querySelector('.setting-name'), tick = row.querySelector('.setting-tick svg');
    if (name && tick && name.getBoundingClientRect().right > tick.getBoundingClientRect().left + 1) clippedParts.push(action);
  });
  return { fullyVisible, partlyVisible, clippedParts, focus: ShoreQA.state().focusAction, bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, top: ShoreQA.state().wallpaperPicker.top };
});
async function editor() { await scene('settings'); await act('settings.editor'); await current.waitForFunction(() => document.querySelector('[data-action^="editor.tile."]')); await current.waitForFunction(() => !ShoreQA.state().catalog.loading); }
async function remove(id) { await act('editor.tile.' + id); await act('editor.remove.' + id); }
async function library() { await scene('home'); await act('util.apps'); await current.waitForFunction(() => !ShoreQA.state().catalog.loading); }
async function noLiveFilters() {
  return current.evaluate(() => [...document.querySelectorAll('#stage, #stage *')].filter(e => e.getClientRects().length).map(e => {
    const s = getComputedStyle(e); return { tag: e.tagName, cls: e.className, filter: s.filter, backdrop: s.backdropFilter || s.webkitBackdropFilter || 'none' };
  }).filter(s => /blur|url\(/.test(s.filter) || s.backdrop !== 'none'));
}

try {
  preview = await openPreview();
  await run('Legacy preference migration', async () => {
    for (const theme of ['list', 'shore', 'grid']) {
      await page({ seed: baseline({ theme, dock: ['youtube', 'spotify'], wallpaper: walls[1].id, lastApp: 'youtube', mode: '15' }) });
      const s = await state();
      check(theme + ' preserves order, wallpaper and rotation', same(s.dock, ['youtube', 'spotify']) && s.wallpaper === walls[1].id && s.mode === '15' && s.lastApp === 'youtube', s);
      check(theme + ' opens the Dock on a photo (the List layout is gone)', s.look.layout === 'dock' && s.look.bg === 'photo', s.look);
      await closePage();
    }
    await page({ seed: undefined, legacy: baseline({ theme: 'list', dock: ['youtube'], lastApp: 'youtube' }) });
    check('Old shore key is read', (await state()).dock.length === 1 && (await state()).look.layout === 'dock');
    await look({ controls: 'text' });
    check('Next completed edit writes stable home key', (await stored()).dock[0] === 'youtube');
    await current.reload(); await ready();
    check('Migrated preferences survive reload', (await state()).look.controls === 'text' && (await state()).dock[0] === 'youtube');
    await closePage();
    await page({ seed: baseline({ look: { layout: 'list', bg: 'photo', apps: 'text', controls: 'both', focus: 'glass', material: 'soft', font: 'manrope', wall: walls[0].id } }) });
    await closePage(); await page({ seed: baseline({ look: { bg: 'light', layout: 'dock', apps: 'both', controls: 'both', focus: 'glass', material: 'soft', font: 'manrope', wall: walls[0].id } }) });
    check('A saved Light background opens as the photo', (await state()).look.bg === 'photo');
    check('A saved List layout opens as the Dock', (await state()).look.layout === 'dock' && await current.evaluate(() => /\bl-dock\b/.test(document.getElementById('stage').className)));
  });
  await run('Invalid preferences and saved native pins', async () => {
    await page({ seed: '{broken', legacy: baseline({ dock: ['youtube'], lastApp: 'youtube' }) });
    check('Malformed primary recovers valid legacy key', same((await state()).dock, ['youtube']));
    await closePage();
    await page({ seed: { dock: [], wallpaper: 'missing', mode: 'constructor', theme: 'constructor' } });
    const s = await state();
    check('Invalid values recover usable bounded Home', s.dock.length >= 1 && s.dock.length <= 9 && walls.some(w => w.id === s.wallpaper) && ['fixed', 'open', '5', '15', '60'].includes(s.mode), s);
    await closePage();
    await page({ seed: baseline({ dock: [EXTRA, 'youtube'], lastApp: EXTRA }), catalogFailure: true });
    await library();
    check('Discovery failure preserves saved native pin', (await state()).dock.includes(EXTRA));
  });
  await run('Startup fallbacks remain usable', async () => {
    await page({ noFontAPI: true });
    check('Missing font-loading API has usable baseline Home', (await state()).look.font === 'manrope' && (await call('where')).focusCount === 1);
    await closePage();
    await page({ seed: baseline({ mode: 'open' }), storageFailure: true });
    check('Failed open-mode write retains prior photo', (await state()).wallpaper === walls[0].id && (await stored()).wallpaper === walls[0].id);
  });
  await run('Real catalogue and native launch boundary', async () => {
    await page(); await library();
    const names = await current.locator('[data-action^="apps.open."] .label').allTextContents();
    check('Consumer catalogue excludes services, self and duplicate YouTube', names.length === 12 && names.filter(n => n === 'YouTube').length === 1 && !names.includes('CleanFrame') && !names.includes('Background worker'), names);
    check('Installed names stay text, including HTML punctuation', names.includes(UNSAFE_NAME) && !(await current.evaluate(() => window.__catalogXss)));
    check('Exploration fixtures do not appear', !names.includes('Plex') && !names.includes('Jellyfin'));
    await act('apps.open.' + SPOTIFY); await current.waitForFunction(() => __tv.calls.length > 0);
    check('Extra-brand app launches native ID', (await current.evaluate(() => __tv.calls.at(-1))).id === SPOTIFY);
    await current.evaluate(() => window.dispatchEvent(new Event('focus')));
    await scene('home'); await act('home.app.youtube'); await current.waitForFunction(() => __tv.calls.length === 2);
    check('Primary app keeps verified target', (await current.evaluate(() => __tv.calls.at(-1))).id === IDS[3]);
    await current.evaluate(() => window.dispatchEvent(new Event('focus'))); await scene('settings'); await act('settings.group.system'); await act('system.samsung');
    await current.waitForFunction(() => __tv.calls.length === 3);
    check('Samsung escape keeps CSFS target', (await current.evaluate(() => __tv.calls.at(-1))).id === 'com.samsung.tv.csfs');
    await current.evaluate(() => { window.dispatchEvent(new Event('focus')); __tv.launchFailure = true; });
    await scene('home'); await act('home.app.youtube'); await current.waitForFunction(() => ShoreQA.where().view === 'message');
    check('Launch failure is shown', /could not|unavailable|try again/i.test(await current.locator('#stage').innerText()));
  });
  await run('Catalogue failure and retry', async () => {
    await page({ catalogFailure: true }); await library();
    check('Catalogue failure leaves Home intact', same((await state()).dock, PRIMARY));
    await current.evaluate(() => { __tv.catalogFailure = false; }); await act('apps.retry');
    await current.waitForSelector('[data-action="apps.open.' + EXTRA + '"]');
    check('Retry displays real installed names', (await current.locator('[data-action^="apps.open."]').count()) === 12);
  });
  await run('Native icon and failed-image fallback', async () => {
    await page({ catalog: CATALOG.map(a => a.id === EXTRA ? { ...a, iconPath: '/home/assets/icons/youtube.svg' } : a) });
    await library();
    await current.waitForFunction(id => { const row = document.querySelector('[data-action="apps.open.' + id + '"]'); const img = row && row.querySelector('img'); return img && img.complete && img.naturalWidth > 0; }, EXTRA);
    check('Unbranded installed app uses its native icon', await current.evaluate(id => { const img = document.querySelector('[data-action="apps.open.' + id + '"] img'); return img && getComputedStyle(img).display !== 'none' && img.parentNode.classList.contains('has-native-icon'); }, EXTRA));
    current.__expectedFailures.push('/missing-native-icon.png');
    await current.evaluate(id => { __tv.catalog.find(a => a.id === id).iconPath = '/home/assets/icons/missing-native-icon.png'; }, EXTRA);
    await library();
    await current.waitForFunction(id => { const img = document.querySelector('[data-action="apps.open.' + id + '"] img'); return img && img.src.includes('/missing-native-icon.png') && img.complete; }, EXTRA);
    const fallback = await current.evaluate(id => {
      const row = document.querySelector('[data-action="apps.open.' + id + '"]'), mark = row.querySelector('.native-icon'), img = mark && mark.querySelector('img');
      return { html: row.innerHTML, src: img && img.src, imageDisplay: img && getComputedStyle(img).display, initialsVisibility: mark && getComputedStyle(mark.firstChild).visibility, complete: img && img.complete, width: img && img.naturalWidth, text: row.textContent };
    }, EXTRA);
    check('Failed native icon leaves readable initials and app name', fallback.imageDisplay === 'none' && fallback.initialsVisibility === 'visible' && fallback.text.includes('Family'), fallback);
  });
  await run('Catalogue response after closing and reopening', async () => {
    await page();
    await current.evaluate(() => { __tv.holdCatalog = true; });
    await act('util.apps'); await nav('back'); await act('util.apps');
    const count = await current.evaluate(() => __tv.pending.length);
    check('Concurrent catalogue entry is coalesced', count === 1, count);
    await current.evaluate(() => { __tv.holdCatalog = false; __tv.pending.shift().ok(__tv.catalog); });
    await current.waitForFunction(() => !ShoreQA.state().catalog.loading);
    check('Delayed catalogue safely fills reopened view', (await call('where')).view === 'apps' && (await state()).catalog.ids.includes(EXTRA) && (await call('where')).focusCount === 1);
  });
  await run('Immediate edits, undo, move cancellation and limits', async () => {
    await page(); await editor();
    const start = (await state()).dock;
    await remove('youtube');
    check('Remove persists membership and keeps installation', !(await stored()).dock.includes('youtube') && (await current.evaluate(() => __tv.catalog.some(a => a.id === '9Ur5IzDKqV.TizenYouTube'))));
    check('Focus follows removal into addable apps', (await state()).focusAction === 'editor.add.youtube', (await state()).focusAction);
    await nav('ok'); check('Second OK restores same position', same((await stored()).dock, start));
    await act('editor.tile.youtube'); await act('editor.move.youtube'); await nav('right'); check('Unfinished move does not write', same((await stored()).dock, start));
    await nav('back'); check('Back cancels unfinished move', same((await state()).dock, start));
    await act('editor.tile.youtube'); await act('editor.move.youtube'); await nav('right', 'ok');
    const moved = start.slice(), yi = start.indexOf('youtube'); [moved[yi], moved[yi + 1]] = [moved[yi + 1], moved[yi]];
    check('Placed move persists immediately', same((await stored()).dock, moved));
    // The fixture has nine installed apps, eight of them on Home: adding the ninth fills Home. Live TV, a HomeDeck tile, stays to add.
    await act('editor.add.' + EXTRA);
    check('Native app can be pinned with stable ID', (await stored()).dock.includes(EXTRA) && (await state()).dock.length === 9);
    check('With nine apps Home is full and only Live TV is left to add', same(await current.evaluate(() => [...document.querySelectorAll('.ed-add-tile')].map(e => e.getAttribute('data-action'))), ['editor.add.livetv']), await current.evaluate(() => [...document.querySelectorAll('.ed-add-tile')].map(e => e.getAttribute('data-action'))));
    await remove('nuvio');
    check('Removing one makes room: it is offered again to add', await current.evaluate(() => !!document.querySelector('[data-action="editor.add.nuvio"]')) && (await state()).dock.length === 8);
    await act('editor.add.nuvio');
    check('Native pin retains readable metadata for failed discovery', (await stored()).appRecords.some(a => a.id === EXTRA && a.name === UNSAFE_NAME));
    await current.reload(); await ready(); check('Native pin survives reload', (await state()).dock.includes(EXTRA));
    await editor(); const ids = (await state()).dock;
    for (const id of ids.slice(1)) await remove(id);
    await remove(ids[0]); check('Last Home app cannot be removed', same((await state()).dock, [ids[0]]) && same((await stored()).dock, [ids[0]]));
    check('Editor has no Save action', !(await current.locator('#stage').innerText()).match(/\bSave\b/));
  });
  await run('Actual storage failures are atomic', async () => {
    await page(); await editor(); const before = await stored();
    await current.evaluate(() => { window.__failWrites = true; }); await remove('youtube');
    check('Failed removal changes neither committed state nor storage', same((await state()).dock, before.dock) && same(await stored(), before));
    check('Failed write gives visible feedback', /not saved|couldn.t save|tries again/i.test(await current.locator('#stage').innerText()));
    await current.evaluate(() => { window.__failWrites = false; }); await nav('ok');
    check('Retry commits through same action', !(await stored()).dock.includes('youtube'));
    await scene('home'); const old = await state(), oldStored = await stored();
    await current.evaluate(() => { window.__failWrites = true; }); await call('look', { bg: old.look.bg === 'dark' ? 'photo' : 'dark' });
    await current.waitForFunction(() => !ShoreQA.state().pending);
    check('Failed appearance write keeps display and preferences', (await state()).look.bg === old.look.bg && same(await stored(), oldStored));
  });
  await run('Appearance axes, fonts, scaling and matching materials', async () => {
    await page();
    for (const bg of ['dark', 'photo']) for (const layout of ['dock']) for (const focus of ['type', 'glass']) {
      await look({ bg, layout, focus }); const s = await state();
      check('Independent axes ' + [bg, layout, focus].join('/'), s.look.bg === bg && s.look.layout === layout && s.look.focus === focus && s.shown.bg === bg, s.look);
    }
    for (const axis of ['apps', 'controls']) for (const value of ['icons', 'both', 'text']) { await look({ [axis]: value }); check(axis + ' ' + value + ' persists', (await state()).look[axis] === value); }
    await look({ bg: 'photo', layout: 'dock', focus: 'glass', apps: 'both', controls: 'icons' });
    for (const material of ['soft', 'frost', 'tint']) { await look({ material }); check(material + ' matches displayed bundle', (await state()).shown.material === material && (await state()).look.material === material); }
    const fonts = (await state()).fonts.available; check('Font catalogue includes default', fonts.includes('manrope'));
    /* Hungarian ő and ű come from Manrope too (its Latin Extended part), as wide as ö and ü, not from a
       fallback font (0.80.20). */
    const hu = await current.evaluate(async () => { await document.fonts.load('400 100px Manrope', 'őűŐŰ'); await document.fonts.load('400 100px Manrope', 'öü');
      const x = document.createElement('canvas').getContext('2d'), w = (f, t) => { x.font = f; return Math.round(x.measureText(t).width * 10) / 10; };
      return { long: w('400 100px Manrope', 'őű'), short: w('400 100px Manrope', 'öü'), fallback: w('400 100px monospace', 'őű'), ext: [...document.fonts].some(f => f.family.replace(/["']/g, '') === 'Manrope' && f.status === 'loaded' && /U\+0*100-/i.test(f.unicodeRange)) }; });
    check('ő and ű are drawn in Manrope, from its Latin Extended part', hu.ext && hu.long === hu.short && hu.long !== hu.fallback, hu);
    for (const font of fonts) {
      await look({ font }); check('Font ' + font + ' settles', (await state()).look.font === font && (await state()).shown.font === font);
      if (font === 'newsreader') {
        for (const layout of ['dock']) for (const controls of ['icons', 'both', 'text']) {
          await look({ layout, controls });
          const wrong = await current.evaluate(() => [...document.querySelectorAll('.home .clock, .home .u, .home .u-label, .home .tile .label, .home .util-focus-label, .home .wall-keep')].filter(e => !/Newsreader/.test(getComputedStyle(e).fontFamily)).map(e => ({ cls: e.className, font: getComputedStyle(e).fontFamily })));
          check('Newsreader covers Home text ' + layout + '/' + controls, wrong.length === 0, wrong);
        }
      }
    }
    await look({ font: 'manrope' });
    for (const wall of walls) { await look({ wall: wall.id }); check('Wallpaper ' + wall.id + ' has matching bundle', (await state()).shown.wall === wall.id && (await state()).wallpaper === wall.id); }
    for (const layout of ['dock']) for (const width of [1920, 1280]) {
      await current.setViewportSize({ width, height: width * 9 / 16 }); await look({ layout });
      await current.waitForFunction(w => Math.abs(document.getElementById('stage').getBoundingClientRect().width - w) < 1, width);
      const g = await current.evaluate(() => { const b = document.getElementById('stage').getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, focus: ShoreQA.where().focusCount }; });
      check(layout + ' fits ' + width + ' with one focus', Math.abs(g.x) < 1 && Math.abs(g.y) < 1 && Math.abs(g.width - width) < 1 && Math.abs(g.height - width * 9 / 16) < 1 && g.focus === 1, g);
      await current.screenshot({ path: out + 'production-' + layout + '-' + width + '.jpg', quality: 90 });
    }
    check('No live blur/backdrop filters', (await noLiveFilters()).length === 0, await noLiveFilters());
    check('No prototype lab controls in production', await current.evaluate(() => !document.querySelector('[data-lab], #lab, #side') && !document.querySelector('script[src*="prototype"]')));
    const before = (await state()).look; await current.reload(); await ready(); check('Appearance survives reload', same((await state()).look, before));
  });
  await run('Settings overview and visible choices', async () => {
    await page(); await scene('settings');
    const expected = ['settings.group.background', 'settings.group.layout', 'settings.group.typography', 'settings.editor', 'settings.group.wifiqr', 'settings.group.region', 'settings.group.lang', 'settings.group.system'];
    check('Overview has all eight settings cards', same((await call('actions')).filter(a => expected.includes(a)).sort(), expected.slice().sort()));
    const specs = {
      background: { bg: ['dark', 'photo'] },
      layout: { layoutView: ['dock', 'tiles', 'modern'], apps: ['icons', 'both', 'text'], controls: ['icons', 'both', 'text'] },
      typography: { font: (await state()).fonts.available },
      focus: { focus: ['type', 'glass'], material: ['soft', 'frost', 'tint'] }
    };
    for (const [name, axes] of Object.entries(specs)) {
      await group(name);
      const options = await radios(), committed = (await state()).committed;
      for (const [axis, values] of Object.entries(axes)) {
        const rows = options.filter(r => r.action?.startsWith('choice.' + axis + '.'));
        check(name + ' shows every ' + axis + ' choice together', same(rows.map(r => r.action).sort(), values.map(v => 'choice.' + axis + '.' + v).sort()), rows);
        check(axis + ' checked state identifies only the applied choice', same(rows.filter(r => r.checked === 'true').map(r => r.action), ['choice.' + axis + '.' + committed[axis]]), rows);
      }
      check(name + ' detail has no persistent category rail', !(await call('actions')).some(a => a.startsWith('settings.group.')));
      await nav('back');
      check(name + ' Back restores overview category focus', (await state()).view === 'settings' && (await state()).focusAction === 'settings.group.' + (name === 'focus' ? 'typography' : name), await call('where'));
    }
    await group('background');
    const backgroundActions = await call('actions');
    check('Photo tools are reachable from Background', backgroundActions.includes('background.wallpaper') && backgroundActions.includes('background.rotation'), backgroundActions);
    await act('background.rotation');
    const rotationRows = await radios();
    check('All five rotation modes are visible together', same(rotationRows.map(r => r.action).sort(), ['fixed', 'open', '5', '15', '60'].map(v => 'rotation.' + v).sort()), rotationRows);
    await nav('back');
    check('Rotation Back restores its Background row', (await state()).settingsGroup === 'background' && (await state()).focusAction === 'background.rotation', await call('where'));
    await scene('settings');
    check('System is the last Settings card', (await call('actions')).filter(a => a.indexOf('settings.') === 0).pop() === 'settings.group.system');
  });
  await run('Language, clock and weather preferences', async () => {
    await page(); await group('region');
    const actions = await call('actions');
    check('Date and time offers every choice', ['choice.clock.24', 'choice.clock.12', 'choice.weather.off', 'choice.weather.now', 'choice.weather.day', 'choice.clockPos.corner', 'choice.clockPos.center', 'choice.clockPos.large'].every(a => actions.includes(a)), actions);
    await nav('back'); await act('settings.group.lang');
    check('The Language tile switches to Hungarian at once', (await state()).lang === 'hu' && (await state()).view === 'settings' && await current.evaluate(() => document.documentElement.lang === 'hu' && /Magyar/.test(document.querySelector('.settings-card.card-lang').textContent)));
    await act('settings.group.region');
    check('Date and time is titled in Hungarian', await current.evaluate(() => document.getElementById('appearanceTitle').textContent === 'Dátum és idő'));
    await act('choice.clock.12');
    const clock = await current.evaluate(() => document.querySelector('#caption .clock').textContent);
    check('12-hour clock shows the Hungarian period first', /^(de\.|du\.)\d{1,2}:\d{2}$/.test(clock) && Number(clock.replace(/^\D+/, '').split(':')[0]) <= 12, clock);
    await current.waitForFunction(() => !!document.querySelector('#caption .weather .wx-range'));
    check('Weather shows icon, temperature and range', await current.evaluate(() => { const w = document.querySelector('#caption .weather'); return !!w.querySelector('.wx-icon') && w.querySelector('.wx-temp').textContent === '12°' && w.querySelector('.wx-range').textContent === '15° / 7°'; }));
    await act('choice.date.on');
    const dated = await current.evaluate(() => document.querySelector('#caption .cap-date').textContent);
    check('Date shows month name first in Hungarian', /^(Január|Február|Március|Április|Május|Június|Július|Augusztus|Szeptember|Október|November|December) \d{1,2}$/.test(dated), dated);
    await act('choice.weather.off');
    check('Weather can be hidden', await current.evaluate(() => !document.querySelector('#caption .weather')));
    await act('choice.clockPos.large');
    check('Large centred clock is applied and saved', (await state()).clockPos === 'large' && await current.evaluate(() => document.getElementById('stage').classList.contains('clock-large')));
    await scene('home');
    check('Home controls follow the language', await current.evaluate(() => [...document.querySelectorAll('#utils .u-label')].map(e => e.textContent).join('|') === 'Wi‑Fi QR|Összes app|Beállítások'));
    await current.reload(); await ready();
    const after = await state();
    check('Preferences survive a restart', after.lang === 'hu' && after.clock === '12' && after.weather === 'off' && after.clockPos === 'large', after);
  });
  await run('Alexa: phone sign-in, readings, switches, groups and colour buttons', async () => {
    await page(); await scene('settings');
    const cards = await current.evaluate(() => [...document.querySelectorAll('.settings-card')].map(e => { return { id: e.getAttribute('data-id'), left: e.offsetLeft, top: e.offsetTop, bottom: e.offsetTop + e.offsetHeight + e.offsetParent.getBoundingClientRect().top }; }));
    const cardGroups = await current.evaluate(() => [...document.querySelectorAll('.settings-group')].map(g => [...g.querySelectorAll('.settings-card')].map(e => e.getAttribute('data-id'))));
    check('Settings shows three equal columns of three equal cards, Connections before System', cardGroups.length === 3 && cardGroups[0].join() === 'background,layout,typography' && cardGroups[1].join() === 'editor,wifiqr,region' && cardGroups[2].join() === 'lang,connections,system' && await current.evaluate(() => new Set([...document.querySelectorAll('.settings-card')].map(e => e.offsetWidth + 'x' + e.offsetHeight)).size === 1 && new Set([...document.querySelectorAll('.settings-group')].map(e => e.offsetWidth + 'x' + e.offsetHeight)).size === 1) && cards.every(c => c.bottom <= 1000), cardGroups);
    await nav('down', 'down', 'right', 'right');
    check('Arrows move down a column and across to the same place in the next', await current.evaluate(() => document.querySelector('.settings-card.is-focus').getAttribute('data-id')) === 'system');
    await act('settings.group.connections'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'connections');
    await act('conn.alexa'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'alexa');
    await act('alexa.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload);
    const frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code opens the Alexa sign-in page with a channel, a challenge and a client id', /\/alexa\/#t=framehome-alexa-/.test(url) && /^[A-Za-z0-9_-]{43}$/.test(frag.get('c')) && Buffer.from(frag.get('i'), 'hex').toString().endsWith('#A2IVLV5VM2W81'), url);
    const cardWait = await current.evaluate(() => ({ title: document.querySelector('.qrc-title').textContent, steps: [...document.querySelectorAll('.qrc-step')].map(e => e.className.replace('qrc-step', '').trim() || '-'), done: document.querySelector('.qrc').classList.contains('is-done') }));
    check('The QR card names the service and lights its first step while it waits', cardWait.title === 'Alexa' && cardWait.steps.join() === 'is-now,-,-' && !cardWait.done, cardWait);
    current.__alexa.code = true;
    await current.waitForFunction(() => /Connected|Csatlakoztatva/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    const cardDone = await current.evaluate(() => ({ steps: [...document.querySelectorAll('.qrc-step')].map(e => e.className.replace('qrc-step', '').trim()), done: document.querySelector('.qrc').classList.contains('is-done') }));
    check('Once connected every step is ticked and the code fades', cardDone.steps.join() === 'is-done,is-done,is-done' && cardDone.done, cardDone);
    const reg = current.__alexa.register;
    check('Registration sends the code with the verifier that matches the challenge', reg && reg.auth_data.authorization_code === 'ANtestCode123' && createHash('sha256').update(reg.auth_data.code_verifier).digest('base64url') === frag.get('c'));
    check('The refresh token is stored apart from the preferences', await current.evaluate(() => /Atzr\|test/.test(localStorage.getItem('cleanframe.alexa.v1') || '') && !/Atzr/.test(localStorage.getItem('cleanframe.home.v1'))));
    await nav('ok');
    check('Done returns to the Alexa settings', (await state()).settingsGroup === 'alexa');
    const rowsText = () => current.evaluate(() => [...document.querySelectorAll('.alexa-row')].map(e => e.textContent));
    // Lists show seven rows at a time: move down until the row is in view.
    const pick = async re => { let rows = [], r; for (let n = 0; n < 40; n++) { rows = await current.evaluate(() => [...document.querySelectorAll('.alexa-row')].map(e => [e.textContent, e.getAttribute('data-action')])); r = rows.find(x => re.test(x[0])); if (r) break; await nav('down'); } if (!r) throw Error('No row ' + re + ' in ' + rows.map(x => x[0])); await act(r[1]); };
    await act('alexa.list.readings');
    await current.waitForFunction(() => document.querySelectorAll('.alexa-row').length >= 3);
    const readings = await rowsText();
    check('Readings list every temperature and the humidity', readings.some(t => /TIMMERFLOTTE.*Temperature.*22.4°/.test(t)) && readings.some(t => /TIMMERFLOTTE.*Humidity.*45%/.test(t)) && readings.some(t => /Echo Dot Max/.test(t)) && !readings.some(t => /lamp/.test(t)), readings);
    await pick(/TIMMERFLOTTE.*Temperature/); await pick(/TIMMERFLOTTE.*Humidity/);
    check('Both readings are saved', (await stored()).alexaReadings.map(r => r.key).join() === 'temp,range:Humidity', (await stored()).alexaReadings);
    await nav('back');
    await act('alexa.list.groups'); await act('alexa.row.0');
    check('New group opens the name keyboard', (await state()).view === 'wifitype');
    const chars = await current.evaluate(() => [...document.querySelectorAll('[data-action^="kb.char."]')].map(e => e.textContent));
    check('A name starts with a capital: Shift is on by itself', await current.evaluate(() => !!document.querySelector('.kb-shift.is-on')) && chars.includes('Q') && chars.includes('Ő'), chars);
    await kbType('Nap');
    await current.waitForTimeout(150);
    await current.screenshot({ path: root + '.local/qa/keyboard.png' });
    /* 0.80.41: centred, with Delete, Clear all and the action key in a column at the right. */
    const kbl = await current.evaluate(() => { const r = e => e.getBoundingClientRect(), keys = [...document.querySelectorAll('.kb-key')], side = keys.filter(k => k.classList.contains('kb-side')), kb = r(document.querySelector('.kb')), W = document.documentElement.clientWidth;
      return { side: side.map(k => k.getAttribute('data-action')), apart: Math.min(...side.map(k => r(k).left)) > Math.max(...keys.filter(k => !k.classList.contains('kb-side')).map(k => r(k).right)), centred: Math.abs(kb.left - (W - kb.right)) < 40,
        bottom: [...document.querySelectorAll('.kb-row:last-child .kb-key')].map(k => k.getAttribute('data-action')) }; });
    check('The keyboard is centred; Delete, Clear all and Save are in a column at the right, not in the bottom row', same(kbl.side, ['kb.del', 'kb.clear', 'kb.ok']) && kbl.apart && kbl.centred && !kbl.bottom.some(a => /kb\.(del|clear|ok)$/.test(a)), kbl);
    const kf = () => current.evaluate(() => (document.querySelector('.kb-key.is-focus') || {}).getAttribute('data-action'));
    const walk = [];
    for (const k of ['right', 'down', 'down', 'left', 'right', 'up']) { await nav(k); walk.push(await kf()); }
    check('Right from the last letter of the top row reaches Delete; Down goes down the column; Left goes back to the letters', walk[0] === 'kb.del' && walk[1] === 'kb.clear' && walk[2] === 'kb.ok' && /^kb\.char\./.test(walk[3]) && walk[4] === 'kb.ok' && walk[5] === 'kb.clear', walk);
    await kbType('pali');
    check('After the first letter it types small ones, and the keyboard has Hungarian letters', await current.evaluate(() => !document.querySelector('.kb-shift.is-on') && ['á', 'ő', 'ű'].every(c => !!document.querySelector('[data-action="kb.char.' + c.charCodeAt(0) + '"]'))));
    await act('kb.ok');
    await current.waitForFunction(() => ShoreQA.state().view === 'alexalist' && document.querySelectorAll('.alexa-row').length >= 3);
    await pick(/Left lamp/); await pick(/Right lamp/);
    const groups = (await stored()).alexaGroups;
    check('The named group keeps its lights', groups.length === 1 && groups[0].name === 'Nappali' && groups[0].members.map(m => m.name).join() === 'Left lamp,Right lamp', groups);
    await nav('back', 'back', 'back');
    check('Back returns to the Alexa settings', (await state()).settingsGroup === 'alexa', await state());
    await act('alexa.list.switches');
    await current.waitForFunction(() => document.querySelectorAll('.alexa-row').length >= 4);
    await pick(/Left lamp/); await pick(/^.?Nappali/);
    check('A light and a group are on Home', (await stored()).alexaSwitches.map(x => x.id).join() === 'amzn1.alexa.endpoint.lamp-1,group:' + groups[0].id, (await stored()).alexaSwitches);
    await nav('back');
    check('Remote buttons are only in Connections, not repeated under Alexa', await current.evaluate(() => !document.querySelector('[data-action="alexa.list.keys"]')));
    await group('connections'); await act('alexa.list.keys'); await act('alexa.row.1');
    await current.waitForFunction(() => document.querySelectorAll('.alexa-row').length >= 4);
    await pick(/Piano lamp/);
    check('The green button switches the piano lamp', (await stored()).alexaKeys.green.id === 'amzn1.alexa.endpoint.lamp-3' && (await state()).view === 'alexalist');
    await scene('home');
    await current.waitForFunction(() => document.querySelectorAll('.weather.indoor').length === 2);
    check('Home shows the temperature and the humidity', await current.evaluate(() => [...document.querySelectorAll('.weather.indoor')].map(e => e.textContent).join(' ')) === '22.4° 45%');
    check('The remote-button legend names the green button', /Piano lamp/.test(await current.locator('#keyLegend').textContent()) && await current.locator('#keyLegend .key-green').count() === 1);
    check('Home controls start with the light and the group', await current.evaluate(() => [...document.querySelectorAll('#utils .u')].map(b => b.getAttribute('data-action')).join()) === 'util.sw0,util.sw1,util.wifi,util.apps,util.settings');
    await act('util.sw1');
    await current.waitForFunction(() => document.querySelectorAll('.u-lamp.is-lit').length === 2);
    const groupSet = current.__alexa.sets[0];
    check('The group switches both lights in one request', groupSet.length === 2 && groupSet.every(r => r.featureOperationName === 'turnOn'), groupSet);
    check('A toast says what happened', /Nappali · On/.test(await current.locator('#alexaToast').textContent()));
    await act('util.sw0');
    await current.waitForFunction(() => document.querySelectorAll('.u-lamp.is-lit').length === 0);
    check('The left lamp alone goes off, and the group no longer shows as on with one light off', current.__alexa.sets[1].length === 1 && current.__alexa.sets[1][0].featureOperationName === 'turnOff');
    await current.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 404, bubbles: true })));
    await current.waitForFunction(() => /Piano lamp · On/.test(document.getElementById('alexaToast').textContent));
    check('The green remote button turns the piano lamp on', current.__alexa.sets[2][0].endpointId === 'amzn1.alexa.endpoint.lamp-3' && current.__alexa.sets[2][0].featureOperationName === 'turnOn');
    await current.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 403, bubbles: true })));
    check('An unassigned colour button says how to assign it', /Red button.*Connections/.test(await current.locator('#alexaToast').textContent()) && current.__alexa.sets.length === 3);
    await group('connections'); await act('conn.alexa'); await act('alexa.signout');
    await current.waitForFunction(() => ShoreQA.where().view === 'message');
    await act('message.alexaout');
    const out = await stored();
    check('Sign out forgets the sign-in, readings, switches and buttons', !out.alexaReadings.length && !out.alexaSwitches.length && !out.alexaKeys.green && await current.evaluate(() => !localStorage.getItem('cleanframe.alexa.v1')));
    await scene('home');
    check('Home has no Alexa values after sign-out', await current.evaluate(() => !document.querySelector('.weather.indoor') && !document.querySelector('[data-action^="util.sw"]')));
  });
  await run('Spotify: phone sign-in, now playing and the remote', async () => {
    await page(); await group('connections');
    check('Connections lists Alexa, Spotify, the calendar, BKK, Live TV and Kifli', same(await current.evaluate(() => [...document.querySelectorAll('[data-action^="conn."]')].map(e => e.getAttribute('data-action'))), ['conn.alexa', 'conn.spotify', 'conn.calendar', 'conn.bkk', 'conn.livetv', 'conn.kifli']));
    await act('conn.spotify'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'spotify');
    check('Spotify settings go back to Connections', /Connections|Kapcsolatok/.test(await current.locator('.setting-back').first().textContent()));
    await act('spotify.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code opens the Spotify page with a channel, a challenge and the client id', url.startsWith('https://bathoryalex.github.io/CleanFrame/spotify/#t=framehome-spotify-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('c')) && frag.get('i') === '46baaffd46624e648beec0c38bc3d070', url);
    current.__spotify.code = true;
    await current.waitForFunction(() => /Connected|Csatlakoztatva/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    const tok = current.__spotify.tokens[0];
    check('The code is exchanged with the verifier, the redirect URI and no secret', tok.grant_type === 'authorization_code' && tok.code === 'SPcode123' && tok.redirect_uri === 'https://bathoryalex.github.io/CleanFrame/spotify/'
      && tok.client_id === '46baaffd46624e648beec0c38bc3d070' && createHash('sha256').update(tok.code_verifier).digest('base64url') === frag.get('c') && !tok.client_secret, tok);
    check('Tokens are stored apart from the preferences', await current.evaluate(() => /AQtest/.test(localStorage.getItem('cleanframe.spotify.v1') || '') && !/AQtest/.test(localStorage.getItem('cleanframe.home.v1'))));
    await nav('ok');
    check('Done returns to the Spotify settings', (await state()).settingsGroup === 'spotify');
    await scene('home');
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    check('Home shows the song, the artists and the small cover', await current.evaluate(() => { const m = document.querySelector('.cap-music'); return /Song A/.test(m.querySelector('.music-title').textContent) && m.querySelector('.music-artist').textContent === 'Artist A, Guest B' && /\/small$/.test(m.querySelector('.music-art').src); }));
    check('The song shows its progress and length', await current.evaluate(() => /^\d+:\d\d$/.test(document.querySelector('[data-music-pos]').textContent) && /3:30/.test(document.querySelector('.music-progress').textContent)));
    await upTop(); await nav('left');
    check('Left from the first Home control focuses the song', (await current.evaluate(() => ShoreQA.where())).zone === 'music' && await current.evaluate(() => !!document.querySelector('.cap-music.is-focus')), await state());
    await nav('ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    check('OK opens Now playing with the large cover, three controls and Lyrics', await current.evaluate(() => /\/big$/.test(document.querySelector('.np-art').src) && /Song A/.test(document.querySelector('.np-title').textContent) && document.querySelectorAll('.np-controls .np-btn').length === 4 && document.querySelector('.np-btn.is-focus').getAttribute('data-action') === 'np.toggle'));
    await nav('right', 'ok');
    await current.waitForFunction(() => /Next track|Következő/.test(document.getElementById('alexaToast').textContent));
    check('Its controls drive Spotify', current.__spotify.calls[0] === 'POST /v1/me/player/next');
    current.__spotify.calls.length = 0;
    await current.waitForTimeout(400); await nav('up', 'right');
    await current.waitForFunction(() => document.querySelector('.np-progress.is-focus'));
    await current.waitForTimeout(1200);
    const seekAt = Number(new URL(current.__spotify.seekUrl || 'http://x/?position_ms=0').searchParams.get('position_ms'));
    check('Up focuses the progress bar and Right moves ten seconds into the song', current.__spotify.calls[0] === 'PUT /v1/me/player/seek' && seekAt > 68000 && seekAt < 80000, [current.__spotify.calls, seekAt]);
    current.__spotify.calls.length = 0; await nav('down');
    await current.waitForTimeout(400); await nav('right', 'ok');
    await current.waitForFunction(() => document.querySelector('.np.is-lyrics .lyric.is-now'));
    check('Lyrics load from LRCLIB and the current line follows the song', await current.evaluate(() => document.querySelector('.lyric.is-now').textContent) === 'Second line' && current.__lyrics.length === 1 && /track_name=Song%20A&artist_name=Artist%20A/.test(current.__lyrics[0]), current.__lyrics);
    await nav('back');
    check('Back returns to Home', (await state()).view === 'home');
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(10252);
    await current.waitForFunction(() => document.querySelector('.cap-music.is-paused') && /Paused|Szünet/.test(document.getElementById('alexaToast').textContent));
    check('Play/Pause pauses', current.__spotify.calls[0] === 'PUT /v1/me/player/pause');
    await current.waitForTimeout(100); await key(10252);
    await current.waitForFunction(() => document.querySelector('.cap-music.is-playing') && /Playing|Lejátszás/.test(document.getElementById('alexaToast').textContent));
    check('Play/Pause again plays', current.__spotify.calls[1] === 'PUT /v1/me/player/play');
    await key(417); await current.waitForFunction(() => /Next track|Következő/.test(document.getElementById('alexaToast').textContent));
    check('Fast-forward skips to the next track', current.__spotify.calls[2] === 'POST /v1/me/player/next');
    await group('connections'); await act('conn.spotify');
    check('Remote buttons are not repeated under Spotify', await current.evaluate(() => !document.querySelector('[data-action="alexa.list.keys"]')));
    await group('connections'); await act('alexa.list.keys'); await act('alexa.row.3');
    for (let i = 0; i < 9; i++) await nav('down');
    const rows = await current.evaluate(() => [...document.querySelectorAll('.alexa-row')].map(e => [e.textContent, e.getAttribute('data-action')]));
    await act(rows.find(t => /previous track|előző/.test(t[0]))[1]);
    check('A colour button can skip back, even without Alexa', (await stored()).alexaKeys.blue.id === 'spotify:prev', rows);
    await scene('home'); await key(406);
    await current.waitForFunction(() => /Previous track|Előző/.test(document.getElementById('alexaToast').textContent));
    check('The blue button goes to the previous track', current.__spotify.calls[3] === 'POST /v1/me/player/previous');
    current.__spotify.refuse = 'PREMIUM_REQUIRED'; current.__expectedFailures.push('api.spotify.com/v1/me/player/pause');
    await current.waitForTimeout(100); await key(10252);
    await current.waitForFunction(() => /Premium/.test(document.getElementById('alexaToast').textContent));
    check('Without Premium the remote says so and the state reverts', await current.evaluate(() => !!document.querySelector('.cap-music.is-playing')));
    await group('connections'); await act('conn.spotify'); await act('choice.spotifyShow.off');
    await scene('home');
    check('Now playing can be hidden', await current.evaluate(() => !document.querySelector('.cap-music')));
    await group('connections'); await act('conn.spotify'); await act('spotify.signout');
    await current.waitForFunction(() => ShoreQA.where().view === 'message');
    await act('message.spotifyout');
    check('Sign out forgets the tokens and the Spotify colour button', await current.evaluate(() => !localStorage.getItem('cleanframe.spotify.v1')) && !(await stored()).alexaKeys.blue);
  });
  await run('Spotify: choose the device it plays on', async () => {
    await page();
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    await current.reload(); await ready();
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    await nav('up', 'up');
    check('Up from the progress bar focuses "Playing on"', await current.evaluate(() => document.querySelector('.np-device.is-focus') && /Echo Dot Max/.test(document.querySelector('.np-device').textContent)));
    current.__spotify.slowDevices = true;
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.np-devices.is-open .np-dev-note'));
    await current.waitForTimeout(350);
    const loadingTop = await current.evaluate(() => document.querySelector('.np-devices').getBoundingClientRect().top);
    await current.evaluate(() => { const p = document.querySelector('.np-devices'), h = window.__devGrow = [], t0 = performance.now(); const tick = () => { const m = getComputedStyle(p, '::before').transform, v = m === 'none' ? 1 : Math.round(parseFloat(m.split(',')[3]) * 1000) / 1000; if (h[h.length - 1] !== v) h.push(v); if (performance.now() - t0 < 1800) requestAnimationFrame(tick); }; tick(); });
    current.__spotify.slowDevices = false;
    await current.waitForFunction(() => document.querySelectorAll('.np-dev-row').length > 0);
    await current.waitForTimeout(1500);
    const listTop = await current.evaluate(() => document.querySelector('.np-devices').getBoundingClientRect().top);
    const grow = await current.evaluate(() => window.__devGrow);
    check('The card grows smoothly to the list with a transform, not a jump', grow.length > 4 && grow[grow.length - 1] === 1 && grow.slice(1).every((v, i) => v >= grow[i] || grow[i] === 1), grow);
    check('The list keeps its top edge when the devices arrive (no jump)', Math.abs(loadingTop - listTop) < 1, { loadingTop, listTop });
    const rows = await current.evaluate(() => [...document.querySelectorAll('.np-dev-row')].map(e => e.textContent + (e.classList.contains('is-focus') ? '*' : '') + (e.classList.contains('is-restricted') ? '!' : '')));
    check('OK lists the devices Spotify reports, the current one focused and restricted ones marked', rows.length === 3 && /Echo Dot Max\*/.test(rows[0]) && /Desk PC/.test(rows[1]) && /!$/.test(rows[2]), rows);
    await nav('down', 'ok');
    await current.waitForFunction(() => !document.querySelector('.np-devices.is-open'));
    const tr = current.__spotify.transfer;
    check('OK moves playback there and keeps it playing', tr && tr.device_ids[0] === 'dev-pc' && tr.play === true, tr);
    await current.waitForFunction(() => /Desk PC/.test(document.querySelector('.np-device').textContent));
    check('Now playing shows the new device', true);
    current.__spotify.many = true;
    await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.np-dev-row').length > 0);
    await nav('down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down');
    await current.waitForTimeout(450);
    const box = await current.evaluate(() => { const p = document.querySelector('.np-devices').getBoundingClientRect(), f = document.querySelector('.np-dev-row.is-focus').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect();
      return { rows: document.querySelectorAll('.np-dev-row').length, top: p.top - s.top, bottom: p.bottom - s.top, focusIn: f.top >= p.top && f.bottom <= p.bottom, count: document.querySelector('.np-dev-count') && document.querySelector('.np-dev-count').textContent }; });
    check('A long device list shows seven rows on screen and follows the focus', box.rows === 7 && box.top >= 0 && box.bottom <= 1080 && box.focusIn && box.count === '11 / 14', box);
    current.__spotify.many = false;
    await nav('back');
    check('Back closes the list and keeps Now playing', (await current.evaluate(() => ShoreQA.where().view)) === 'nowplaying' && await current.evaluate(() => !document.querySelector('.np-devices.is-open')));
  });
  await run('Spotify: volume on the big Now playing screen', async () => {
    await page();
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    current.__spotify.volume = 40; current.__spotify.supportsVolume = true;
    await current.reload(); await ready();
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    const pct = () => current.evaluate(() => document.querySelector('.np-vol-pct').textContent);
    const focused = () => current.evaluate(() => { const f = document.querySelector('.np-vol-btn.is-focus'); return f ? f.getAttribute('data-i') : null; });
    const geo = () => current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(); return { art: r('.np-art-wrap'), dev: r('.np-device'), row: r('.np-ctl-row'), vol: r('.np-volume'), lyr: r('.np-lyrics-btn'), title: r('.np-title').top }; });
    const g0 = await geo();
    check('Without lyrics the text column fits the cover height: device line at its top, buttons at its bottom', Math.abs(g0.dev.top - g0.art.top) <= 2 && Math.abs(g0.row.bottom - g0.art.bottom) <= 2, g0);
    check('The volume is a pill beside Lyrics, as tall as it, with the level on it', Math.abs(g0.vol.height - g0.lyr.height) <= 2 && Math.abs(g0.vol.top - g0.lyr.top) <= 2 && g0.vol.left > g0.lyr.right && g0.vol.width <= 360 && (await pct()) === '40%', g0);
    await nav('up');
    const g1 = await geo();
    check('Focusing the progress bar shows its hint without moving anything', g1.title === g0.title && g1.row.top === g0.row.top && g1.dev.top === g0.dev.top && await current.evaluate(() => !!document.querySelector('.np-progress.is-focus')), { g0, g1 });
    await nav('down', 'right', 'right', 'right');
    check('Right from Lyrics focuses the minus button of the volume', (await focused()) === '0');
    const g2 = await geo();
    check('Focusing the volume moves nothing', g2.title === g0.title && g2.row.top === g0.row.top, { g0, g2 });
    await nav('ok');
    check('OK on minus lowers the volume by 5 %', (await pct()) === '35%');
    await nav('right', 'ok', 'ok', 'ok');
    check('Right moves to plus; OK raises the volume by 5 % each time', (await focused()) === '1' && (await pct()) === '50%');
    await current.waitForTimeout(600);
    check('The new volume is sent to Spotify', /\/me\/player\/volume\?volume_percent=50/.test(current.__spotify.volumeUrl || ''), current.__spotify.volumeUrl);
    await nav('left', 'left');
    check('Left from minus goes back to Lyrics', await current.evaluate(() => !!document.querySelector('.np-lyrics-btn.is-focus') && !document.querySelector('.np-vol-btn.is-focus')));
    await nav('ok'); await current.waitForTimeout(400);
    const gl = await current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), mid = b => (b.left + b.right) / 2;
      const bar = r('.np-progress .music-bar'), prev = r('.np-btn[data-i="0"]'), next = r('.np-btn[data-i="2"]'), lyr = r('.np-lyrics-btn'), vol = r('.np-volume'), play = r('.np-main'), last = document.querySelector('.np-like') ? r('.np-like') : vol;
      return { bar: mid(bar), row1: (prev.left + next.right) / 2, row2: (lyr.left + last.right) / 2, row1Top: play.top, row1Bottom: play.bottom, lyrTop: lyr.top, volTop: vol.top, lyrMid: (lyr.top + lyr.bottom) / 2, volMid: (vol.top + vol.bottom) / 2 }; });
    check('With lyrics open: previous, play and next in one row, Lyrics and the volume in a row below, both centred under the progress bar',
      Math.abs(gl.row1 - gl.bar) <= 3 && Math.abs(gl.row2 - gl.bar) <= 3 && gl.lyrTop >= gl.row1Bottom && Math.abs(gl.lyrMid - gl.volMid) <= 2, gl);
    check('Lyrics stays focused after opening', await current.evaluate(() => !!document.querySelector('.np-lyrics-btn.is-focus')));
    await nav('right');
    check('With lyrics open Right from Lyrics reaches the volume beside it', (await focused()) === '0');
    await nav('left', 'up');
    check('Up from the second row goes to play/pause', await current.evaluate(() => !!document.querySelector('.np-main.is-focus')));
    await nav('right', 'down');
    check('Down from the first row goes to Lyrics; Right stops at next in the first row', await current.evaluate(() => !!document.querySelector('.np-lyrics-btn.is-focus')));
    await nav('up');
    check('Up returns to the button you came from', await current.evaluate(() => document.querySelector('.np-btn.is-focus') && document.querySelector('.np-btn.is-focus').getAttribute('data-i') === '2'));
    // A device that cannot set volume through the API hides the pill.
    current.__spotify.supportsVolume = false;
    await current.reload(); await ready();
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    await nav('right', 'right', 'right');
    check('Without volume support the volume is hidden and Right from Lyrics reaches the heart', await current.evaluate(() => !!document.querySelector('.np-volume.is-off') && !!document.querySelector('.np-like.is-focus')));
    await nav('left');
    check('Left from the heart goes back to Lyrics when there is no volume', await current.evaluate(() => !!document.querySelector('.np-lyrics-btn.is-focus')));
    current.__spotify.supportsVolume = true;
  });
  await run('Spotify: Liked Songs heart, and a volume the speaker ignores', async () => {
    const Q = () => current.__spotify;
    await page();
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    Q().volume = 32; Q().supportsVolume = true; Q().liked = false; Q().lib = ''; Q().libCalls = [];
    current.__expectedFailures.push('api.spotify.com/v1/me/library');
    const open = async () => { await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music')); await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying'); await current.waitForFunction(() => document.querySelector('.np-like')); await current.waitForTimeout(300); };
    await open();
    const look = () => current.evaluate(() => { const b = document.querySelector('.np-like'), r = e => document.querySelector(e).getBoundingClientRect(), ico = getComputedStyle(b.querySelector('.ico'));
      return { on: b.classList.contains('is-on'), focus: b.classList.contains('is-focus'), fill: ico.fill, stroke: ico.stroke, like: r('.np-like'), vol: r('.np-volume'), copy: r('.np-copy'), row: r('.np-ctl-row'), art: r('.np-art-wrap') }; });
    const l0 = await look();
    check('The heart sits after the volume pill, inside the text column, on the cover bottom edge', l0.like.left > l0.vol.right && l0.like.right <= l0.copy.right + 1 && Math.abs(l0.row.bottom - l0.art.bottom) <= 2, l0);
    check('A song that is not in Liked Songs shows a white outline heart', !l0.on && l0.fill === 'none' && /255, 255, 255|246, 241, 231/.test(l0.stroke), l0);
    check('Whether it is liked is asked with the 2026 library endpoint', Q().libCalls.some(c => c === 'GET /v1/me/library/contains?uris=spotify%3Atrack%3A4uLU6hMCjMI75M1A2tKUQC'), Q().libCalls);
    await nav('right', 'right', 'right', 'right', 'right');
    check('Right from plus on the volume reaches the heart', (await look()).focus);
    await nav('ok'); await current.waitForTimeout(400);
    const l1 = await look();
    check('OK adds the song to Liked Songs and the heart turns green', Q().liked === true && l1.on && /30, 215, 96|19, 156, 69/.test(l1.fill) && Q().libCalls.some(c => /^PUT \/v1\/me\/library\?uris=spotify%3Atrack%3A/.test(c)), { l1, calls: Q().libCalls });
    check('A toast says it was added', await current.evaluate(() => /Added to Liked Songs/.test(document.body.textContent)));
    await nav('ok'); await current.waitForTimeout(400);
    check('OK again removes it and the heart is white again', Q().liked === false && !(await look()).on && Q().libCalls.some(c => /^DELETE \/v1\/me\/library\?uris=/.test(c)));
    await nav('left');
    check('Left from the heart goes back to plus', await current.evaluate(() => { const f = document.querySelector('.np-vol-btn.is-focus'); return !!f && f.getAttribute('data-i') === '1'; }));
    // Liked elsewhere (on the phone): green when the song comes up.
    Q().liked = true; await open();
    check('A song already in Liked Songs shows a green heart', (await look()).on);
    // Only the old endpoints: the fallback still works.
    Q().lib = 'old'; Q().liked = false; Q().libCalls = []; await open();
    await nav('right', 'right', 'right', 'right', 'right', 'ok'); await current.waitForTimeout(400);
    check('If Spotify has only the old /me/tracks endpoints the heart still works', Q().liked === true && (await look()).on && Q().libCalls.some(c => /^PUT \/v1\/me\/tracks\?ids=4uLU6hMCjMI75M1A2tKUQC/.test(c)), Q().libCalls);
    // A sign-in from before 0.37 lacks the library permission: the heart says how to fix it instead of failing silently.
    Q().lib = 'scope'; Q().liked = false; await open();
    await nav('right', 'right', 'right', 'right', 'right', 'ok'); await current.waitForTimeout(400);
    check('Without the library permission the heart stays white and asks you to connect again', !(await look()).on && await current.evaluate(() => /needs one more Spotify permission/.test(document.body.textContent)));
    Q().lib = '';
    // With lyrics open the heart is in the second row after the volume, and the row stays centred.
    await open(); await nav('right', 'right', 'ok'); await current.waitForTimeout(500);
    const g = await current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), bar = r('.np-progress .music-bar'), lyr = r('.np-lyrics-btn'), like = r('.np-like'), copy = r('.np-copy');
      return { bar: (bar.left + bar.right) / 2, row2: (lyr.left + like.right) / 2, likeMid: (like.top + like.bottom) / 2, lyrMid: (lyr.top + lyr.bottom) / 2, left: lyr.left, right: like.right, copyL: copy.left, copyR: copy.right }; });
    check('With lyrics open the heart follows the volume in the centred second row', Math.abs(g.row2 - g.bar) <= 3 && Math.abs(g.likeMid - g.lyrMid) <= 2 && g.left >= g.copyL - 1 && g.right <= g.copyR + 1, g);
    await nav('right', 'right', 'right');
    check('With lyrics open Right from plus reaches the heart', (await look()).focus);
    // An Echo reports back a volume near the one set (42 → 38, 41 …): the pill keeps what you chose.
    Q().volume = 32;
    await open();
    await nav('right', 'right', 'right', 'right', 'ok', 'ok'); await current.waitForTimeout(800);
    Q().volumeDrift = [-4, -1, -3];
    const seen = [];
    for (let i = 0; i < 4; i++) { await current.waitForTimeout(1500); seen.push(await current.evaluate(() => document.querySelector('.np-vol-pct').textContent)); }
    check('While the speaker reports a volume near the one set, the pill keeps showing the one you chose', Q().volume === 42 && seen.every(v => v === '42%'), { seen, volume: Q().volume });
    await nav('ok'); await current.waitForTimeout(800);
    check('The next press steps from the value shown, not from the drifting report', Q().volume === 47 && await current.evaluate(() => document.querySelector('.np-vol-pct').textContent) === '47%', Q().volume);
    // Changed elsewhere (phone, Alexa by voice): the pill follows Spotify again.
    Q().volumeDrift = null; Q().volume = 70;
    await current.waitForFunction(() => document.querySelector('.np-vol-pct').textContent === '70%', null, { timeout: 15000 });
    check('A volume changed elsewhere shows up on the pill', true);
  });
  await run('Spotify: the remote’s volume keys set the music on Now playing', async () => {
    await page();
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    current.__spotify.volume = 40; current.__spotify.supportsVolume = true; current.__spotify.volumeUrl = '';
    await current.reload(); await ready();
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    const vk = () => current.evaluate(() => window.__keys.filter(n => /^Volume/.test(n)).sort());
    const pct = () => current.evaluate(() => document.querySelector('.np-vol-pct').textContent);
    const press = (code, repeat) => current.evaluate(([c, r]) => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, repeat: r, bubbles: true })); if (!r) document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, [code, !!repeat]);
    check('On Home the volume keys stay with the TV', same(await vk(), []), await vk());
    await press(447);
    check('On Home a volume key changes nothing in the app', current.__spotify.volume === 40 && !current.__spotify.volumeUrl);
    await upTop(); await nav('left', 'ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    check('Now playing takes Volume up, down and mute from the TV', same(await vk(), ['VolumeDown', 'VolumeMute', 'VolumeUp']), await vk());
    await press(447); await press(447);
    check('Volume up raises the music by 5 % a press', (await pct()) === '50%');
    await press(448);
    check('Volume down lowers it by 5 %', (await pct()) === '45%');
    await current.waitForTimeout(600);
    check('The new volume is sent to the Spotify device', /volume_percent=45/.test(current.__spotify.volumeUrl || ''), current.__spotify.volumeUrl);
    await press(449);
    check('Mute sets the music to 0 % with the muted icon', (await pct()) === '0%' && await current.evaluate(() => /M16 9\.5l5 5/.test(document.querySelector('.np-vol-val').innerHTML)));
    await press(449);
    check('Mute again brings back the volume before', (await pct()) === '45%');
    await press(447); await press(447, true); await press(447, true); await press(447, true);
    check('A held key steps at most every 200 ms, not with every repeat', (await pct()) === '50%');
    await current.waitForTimeout(250); await press(447, true);
    check('After 200 ms the held key steps again', (await pct()) === '55%');
    for (let i = 0; i < 12; i++) await press(447);
    check('The volume stops at 100 %', (await pct()) === '100%');
    await nav('back');
    check('Leaving Now playing gives the volume keys back to the TV', (await current.evaluate(() => ShoreQA.where().view)) === 'home' && same(await vk(), []), await vk());
    current.__spotify.supportsVolume = false;
    await current.reload(); await ready();
    await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    check('When the device takes no volume, the keys stay with the TV', same(await vk(), []), await vk());
    current.__spotify.supportsVolume = true;
  });
  await run('Spotify: song facts from Wikipedia on Now playing', async () => {
    const W = () => current.__wiki;
    await page();
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    const unit = await current.evaluate(() => ({
      clean: [FrameSongFacts._cleanTitle('Bohemian Rhapsody - Remastered 2011'), FrameSongFacts._cleanTitle('Song A (feat. B)'), FrameSongFacts._cleanTitle('Song A (Live)')],
      film: FrameSongFacts._matches({ title: 'Song A (film)', extract: 'Song A is a song by Artist A.' }, 'Song A', 'Artist A'),
      other: FrameSongFacts._matches({ title: 'Song A (Other Band song)', extract: '"Song A" is a song by Other Band.' }, 'Song A', 'Artist A'),
      right: FrameSongFacts._matches({ title: 'Song A (Artist A song)', extract: '"Song A" is a song by American band Artist A.' }, 'Song A', 'Artist A'),
      pick: FrameSongFacts._pick('"Song A" is a song by Artist A. It was released in 1999 as a single.\n\n== Charts ==\nIt was written in ten minutes in a hotel.\n\n== Background ==\nThe band toured Europe in 1998. The idea for the song came to the singer in the shower one morning.\n'),
      none: FrameSongFacts._pick('"Song A" is a song by Artist A. It reached number five.\n\n== Charts ==\nWeekly charts.\n'),
      // A cover: the article is about the original, and this artist only turns up later in it.
      cover: FrameSongFacts._matches({ title: "Beggin'", extract: '"Beggin\'" is a song written by Bob Gaudio and Peggy Farina, originally recorded by the Four Seasons in 1967. Norwegian duo Artist A covered it in 2007.' }, 'Beggin', 'Artist A'),
      // "Parker …" means nothing on its own; the sentence that names him in full is fine.
      bare: FrameSongFacts._pickFull('"Song A" is a song by Artist A, the project of Kevin Parker.\n\n== Background ==\nParker originally wrote the song in a hotel room after a long breakup.\nThe chorus was written later. Kevin Parker originally sang it in falsetto on a whim one night.\n', 'Artist A'),
      dull: FrameSongFacts._pick('"Song A" is a song by Artist A.\n\n== Background ==\nThe song was written by Nina Persson and Peter Svensson in Malmo.\n', 'Artist A')
    }));
    check('A cover is not given the original\'s article', unit.cover === false, unit);
    check('A sentence about someone named only by surname is skipped; the read-more text adds the sentences after it', unit.bare.text === 'Kevin Parker originally sang it in falsetto on a whim one night.' && unit.bare.more === unit.bare.text, unit.bare);
    check('A sentence that only says who wrote the song is not worth showing', unit.dull === '', unit.dull);
    check('Song titles are cleaned of remaster, featuring and live tags', unit.clean.join('|') === 'Bohemian Rhapsody|Song A|Song A', unit.clean);
    check('Only the article about this song by this artist matches', !unit.film && !unit.other && unit.right, unit);
    check('The fact is a story sentence from Background, not from the charts or the opening line', unit.pick === 'The idea for the song came to the singer in the shower one morning.' && unit.none === '', unit);
    W().search = [{ pageid: 2, title: 'Song A (film)', extract: 'Song A is a 2003 film.', pageprops: { wikibase_item: 'Q2' } },
      { pageid: 1, title: 'Song A (Artist A song)', extract: '"Song A" is a song by American band Artist A, released in 1999.', pageprops: { wikibase_item: 'Q1' } }];
    W().full = { 1: '"Song A" is a song by Artist A.\n\n== Background ==\nThe idea for the song came to the singer in the shower in 1998, during a long winter tour of small Scandinavian towns with the band.\n' };
    W().claims = { Q1: '+1999-03-02T00:00:00Z' };
    current.__spotify.title = 'Song A - Remastered 2011'; current.__spotify.releaseDate = '2011-05-01';
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    await current.waitForFunction(() => document.querySelector('.np-fact') && document.querySelector('.np-fact').textContent.length > 0);
    const shown = await current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(); return { album: document.querySelector('.np-album').textContent, fact: document.querySelector('.np-fact').textContent, row: r('.np-ctl-row').bottom, art: r('.np-art-wrap').bottom, factBottom: r('.np-fact').bottom, bar: r('.np-progress').top, visible: getComputedStyle(document.querySelector('.np-fact')).display !== 'none' && r('.np-fact').height > 20, lines: Math.round(r('.np-fact').height / 30) }; });
    check('The album line shows the song\'s own year from Wikidata, not the remaster album year', shown.album === 'Album A · 1999', shown);
    check('A short Wikipedia fact is shown, labelled, between the album line and the progress bar', /^From Wikipedia/.test(shown.fact) && /shower/.test(shown.fact) && shown.visible && shown.lines === 2 && shown.factBottom <= shown.bar && Math.abs(shown.row - shown.art) <= 2, shown);
    await nav('up', 'up');
    const ff = await current.evaluate(() => { const f = document.querySelector('.np-fact'), r = e => document.querySelector(e).getBoundingClientRect(); return { focus: f.classList.contains('is-focus'), bar: r('.np-progress').top, row: r('.np-ctl-row').bottom, art: r('.np-art-wrap').bottom }; });
    check('Up from the progress bar focuses the fact, and nothing moves', ff.focus && Math.abs(ff.row - ff.art) <= 2 && ff.bar === shown.bar, { ff, shown });
    await nav('ok'); await current.waitForTimeout(400);
    const fp = await current.evaluate(() => { const p = document.querySelector('.np-factpanel'); return { open: p.classList.contains('is-open') && getComputedStyle(p).visibility === 'visible', text: p.textContent }; });
    check('OK opens the whole fact in a panel, labelled From Wikipedia with the article title', fp.open && /From Wikipedia/.test(fp.text) && /Song A/.test(fp.text) && /Scandinavian/.test(fp.text) && /CC BY-SA/.test(fp.text), fp);
    await nav('back'); await current.waitForTimeout(300);
    check('Back closes the panel and stays on Now playing', await current.evaluate(() => !document.querySelector('.np-factpanel.is-open') && ShoreQA.where().view === 'nowplaying' && document.querySelector('.np-fact').classList.contains('is-focus')));
    await nav('up', 'down', 'down');
    check('Up from the fact reaches the device line; Down goes fact, then progress bar', await current.evaluate(() => !!document.querySelector('.np-progress.is-focus')));
    await nav('down');
    check('The search asked for the cleaned title and the artist', W().calls.some(c => /gsrsearch=Song\+A\+Artist\+A\+song|gsrsearch=Song%20A%20Artist%20A%20song/.test(c)), W().calls);
    await nav('right', 'right', 'ok'); await current.waitForTimeout(500);
    check('With lyrics open the fact is hidden', await current.evaluate(() => getComputedStyle(document.querySelector('.np-fact')).display === 'none'));
    // A long title like Spotify's "I'll Be There for You - Theme From "Friends"" shrinks onto one line, so the fact still fits.
    W().search = [{ pageid: 4, title: "I'll Be There for You (The Rembrandts song)", extract: '"I\'ll Be There for You" is a song by American rock duo the Rembrandts, best known as the theme song of the sitcom Friends.', pageprops: {} }];
    // Excerpt of the English Wikipedia article "I'll Be There for You (The Rembrandts song)", CC BY-SA 4.0, as the API's plain text.
    W().full = { 4: readFileSync(root + 'scripts/fixtures/wiki-ill-be-there-for-you.txt', 'utf8') };
    current.__spotify.title = 'I\'ll Be There for You - Theme From "Friends"'; current.__spotify.artists = [{ name: 'The Rembrandts' }];
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    await current.waitForFunction(() => document.querySelector('.np-fact').textContent.length > 0); await current.waitForTimeout(300);
    const fr = await current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), f = document.querySelector('.np-fact'), t = document.querySelector('.np-title');
      return { size: parseFloat(getComputedStyle(t).fontSize), titleH: Math.round(r('.np-title').height), factShown: getComputedStyle(f).display !== 'none' && r('.np-fact').height > 20, whole: f.scrollHeight <= f.clientHeight + 1, text: f.textContent, row: r('.np-ctl-row').bottom, art: r('.np-art-wrap').bottom }; });
    check('A long title stays on one line at full size and the Wikipedia fact still shows', fr.size === 68 && fr.titleH < 90 && fr.factShown && Math.abs(fr.row - fr.art) <= 2, fr);
    check('From the real article it picks the story sentence about R.E.M. turning the theme down, shown whole', /R\.E\.M\. was originally asked .* turned the opportunity down\.$/.test(fr.text) && fr.whole, fr);
    current.__spotify.artists = null;
    // A long title never wraps: it waits a second, then runs like a ticker, out to the left and back in from the right.
    const longTitle = 'A Very Long Song Title That Certainly Would Have Wrapped Onto Two Lines';
    W().search = [{ pageid: 3, title: longTitle, extract: '"' + longTitle + '" is a song by Artist A.', pageprops: {} }];
    W().full = { 3: 'x\n== Background ==\nThe idea for the song came to the singer in the shower in 1998, during a long winter tour of small Scandinavian towns with the band.\n' };
    current.__spotify.title = longTitle;
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying');
    await current.waitForFunction(() => document.querySelector('.np-title .mq.is-moving'));
    const tick = () => current.evaluate(() => { const box = document.querySelector('.np-title .mq'), inner = box.firstChild, cs = getComputedStyle(box), m = new DOMMatrix(getComputedStyle(inner).transform);
      return { cls: box.className, x: m.m41, texts: [...inner.children].map(c => c.textContent), mask: cs.webkitMaskImage || cs.maskImage, dur: parseFloat(getComputedStyle(inner).animationDuration), w: inner.firstChild.offsetWidth, gap: parseFloat(inner.children[1] ? inner.children[1].style.paddingLeft : 0), lines: Math.round(document.querySelector('.np-title').getBoundingClientRect().height / 78) }; });
    const t0 = await tick();
    check('A long title stays on one line, waits at its start with only the right edge faded', t0.lines === 1 && t0.cls === 'mq is-moving' && Math.abs(t0.x) < 1 && /(transparent|rgba\(0, 0, 0, 0\)) 100%\)$/.test(t0.mask) && /^linear-gradient\(90deg, (#000|rgb\(0, 0, 0\)) 0/.test(t0.mask), t0);
    await current.waitForTimeout(1900);
    const t1 = await tick();
    check('After a second it runs left at a steady pace, with both edges faded and a copy following', /is-run/.test(t1.cls) && t1.x < -30 && t1.texts.length === 2 && t1.texts[0] === t1.texts[1] && t1.texts[0] === longTitle && /^linear-gradient\(90deg, (transparent|rgba\(0, 0, 0, 0\)) 0/.test(t1.mask) && /(transparent|rgba\(0, 0, 0, 0\)) 100%\)$/.test(t1.mask), t1);
    check('One lap is the text and its gap, at 1.8 font sizes a second', Math.abs(t1.dur - (t1.w + t1.gap) / (68 * 1.8)) < 0.05, t1);
    const lt = await current.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), f = document.querySelector('.np-fact'); return { factH: getComputedStyle(f).display === 'none' ? 0 : Math.round(r('.np-fact').height), row: r('.np-ctl-row').bottom, art: r('.np-art-wrap').bottom }; });
    check('With a long title the fact keeps its two lines and the buttons stay on the cover bottom', Math.round(lt.factH / 30) === 2 && Math.abs(lt.row - lt.art) <= 2, lt);
    await nav('right', 'right', 'ok'); await current.waitForTimeout(900);
    check('A short artist does not move', await current.evaluate(() => document.querySelector('.np-artist .mq').className === 'mq' && document.querySelector('.np-artist .mq-in').children.length === 1));
    // No article about this song: only the album year, nothing invented.
    W().search = [{ pageid: 2, title: 'Song A (film)', extract: 'Song A is a 2003 film.' }]; W().full = {}; W().claims = {};
    current.__spotify.title = 'Song A'; current.__spotify.releaseDate = '2001-05-01';
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying'); await current.waitForTimeout(600);
    check('Without a matching article only the album year shows', await current.evaluate(() => document.querySelector('.np-album').textContent === 'Album A · 2001' && document.querySelector('.np-fact').textContent === ''));
    // A compilation's year is not the song's.
    current.__spotify.albumType = 'compilation';
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music'));
    await upTop(); await nav('left', 'ok'); await current.waitForFunction(() => ShoreQA.where().view === 'nowplaying'); await current.waitForTimeout(600);
    check('A compilation album shows no year', await current.evaluate(() => document.querySelector('.np-album').textContent === 'Album A'));
    current.__spotify.albumType = ''; current.__spotify.title = ''; current.__spotify.releaseDate = '';
  });
  await run('Alexa: a reading missing from one answer stays on Home', async () => {
    await page({ seed: baseline({ alexaReadings: [{ id: 'amzn1.alexa.endpoint.temp-1', key: 'temp', name: 'Living room', label: 'Temperature' }], alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp' }] }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    await current.waitForFunction(() => /22\.4/.test((document.querySelector('.weather.indoor') || {}).textContent || ''));
    const dev = current.__alexa.devices.find(d => d.id.endsWith('temp-1')), saved = dev.temp;
    delete dev.temp; current.__alexa.reads = 0;
    const before = await current.evaluate(() => ShoreQA.alexaReads ? ShoreQA.alexaReads() : 0);
    await current.waitForTimeout(6500);
    check('A sensor that answers without its value keeps showing its last temperature', await current.evaluate(() => /22\.4/.test((document.querySelector('.weather.indoor') || {}).textContent || '')), before);
    dev.temp = 23.1;
    await current.waitForTimeout(6000);
    check('A fresh value replaces it on the next read', await current.evaluate(() => /23\.1/.test((document.querySelector('.weather.indoor') || {}).textContent || '')));
    dev.temp = saved;
    // Device details say how often Home reads Alexa and when the last answer came, to tell a stalled read from a stale Alexa state.
    await group('connections'); await act('conn.alexa'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'alexa'); await act('alexa.list.details');
    await current.waitForFunction(() => /Home reads Alexa/.test(document.querySelector('.alexa-pick .s-sub').textContent));
    const sub = await current.evaluate(() => document.querySelector('.alexa-pick .s-sub').textContent);
    check('Device details show the read interval and the last answer', /Home reads Alexa every 5 s\. Last answer \d+ s ago\./.test(sub), sub);
    // An error while drawing the clock line must not keep the switches from showing a light switched elsewhere.
    await scene('home'); await current.waitForTimeout(500);
    await current.evaluate(() => { const c = document.querySelector('.caption'); Object.defineProperty(c, 'innerHTML', { configurable: true, set() { throw new Error('test: caption broken'); }, get() { return ''; } }); });
    const lamp = current.__alexa.devices.find(d => d.id.endsWith('lamp-1')), was = lamp.power;
    lamp.power = was === 'ON' ? 'OFF' : 'ON'; dev.temp = 24.5;
    await current.waitForFunction(on => !!document.querySelector('.u-lamp') && document.querySelector('.u-lamp').classList.contains('is-lit') === on, lamp.power === 'ON', { timeout: 9000 });
    check('With the clock line failing to draw, a light switched elsewhere still shows on Home', true);
    await current.evaluate(() => delete document.querySelector('.caption').innerHTML);
    await group('connections'); await act('conn.alexa'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'alexa'); await act('alexa.list.details');
    await current.waitForFunction(() => /Drawing error \d+ s ago: caption: test: caption broken/.test(document.querySelector('.alexa-pick .s-sub').textContent));
    check('Device details name the drawing error', true);

    report.pageErrors = report.pageErrors.filter(e => !/test: caption broken/.test(e.error || ''));
    lamp.power = was;
  });
  await run('Alexa: a device Alexa no longer knows does not freeze the switches', async () => {
    await page({ seed: baseline({ alexaReadings: [{ id: 'amzn1.alexa.endpoint.temp-1', key: 'temp', name: 'Living room', label: 'Temperature' }, { id: 'amzn1.alexa.endpoint.gone-1', key: 'temp', name: 'Old sensor', label: 'Temperature' }], alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp' }] }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    current.__alexa.strict = true;
    const lamp = current.__alexa.devices.find(d => d.id.endsWith('lamp-1'));
    lamp.power = 'OFF';
    await current.reload(); await ready();
    await current.waitForFunction(() => /22\.4/.test((document.querySelector('.weather.indoor') || {}).textContent || ''), null, { timeout: 12000 });
    check('With an unknown device among them, the others are still read', await current.evaluate(() => !document.querySelector('.u-lamp').classList.contains('is-lit')));
    lamp.power = 'ON';
    await current.waitForFunction(() => document.querySelector('.u-lamp').classList.contains('is-lit'), null, { timeout: 9000 });
    check('A light switched elsewhere (by voice) shows on Home within a read', true);
    await group('connections'); await act('conn.alexa'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'alexa'); await act('alexa.list.details');
    await current.waitForFunction(() => /No answer for: Old sensor/.test(document.querySelector('.alexa-pick .s-sub').textContent), null, { timeout: 12000 });
    check('Device details name the device Alexa did not answer for', true);
    current.__alexa.strict = false; lamp.power = 'OFF';
  });
  await run('Alexa: a remote button set to the Home screen is not asked from Alexa', async () => {
    await page({ seed: baseline({ alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp' }], alexaKeys: { red: { id: 'frame:home', name: '' }, green: { id: 'spotify:next', name: '' } } }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    current.__alexa.strict = true; current.__alexa.asked = [];
    const lamp = current.__alexa.devices.find(d => d.id.endsWith('lamp-1'));
    lamp.power = 'OFF';
    await current.reload(); await ready(); await current.waitForTimeout(1500);
    lamp.power = 'ON';
    await current.waitForFunction(() => document.querySelector('.u-lamp') && document.querySelector('.u-lamp').classList.contains('is-lit'), null, { timeout: 9000 });
    check('Only Alexa devices are read: not the Home screen or Spotify buttons', current.__alexa.asked.length > 0 && current.__alexa.asked.every(id => /^amzn1\.alexa\.endpoint\./.test(id)), [...new Set(current.__alexa.asked)]);
    current.__alexa.strict = false; lamp.power = 'OFF';
  });
  await run('Settings: Metro look with live tiles and pivots', async () => {
    await page();
    await group('typography');
    check('Style offers the Settings look: Original or Metro', same(await current.evaluate(() => [...document.querySelectorAll('[data-action^="choice.settingsLook."]')].map(e => e.getAttribute('data-action'))), ['choice.settingsLook.original', 'choice.settingsLook.metro']));
    await act('choice.settingsLook.metro');
    check('Metro is saved', (await stored()).settingsLook === 'metro');
    await scene('settings'); await current.waitForTimeout(400);
    const ov = await current.evaluate(() => { const g = document.querySelector('.settings-grid'), t = id => document.querySelector('.metro-tile[data-id="' + id + '"]');
      return { cls: g.className, groups: [...g.querySelectorAll('.metro-head')].map(e => e.textContent), sizes: ['background', 'editor', 'lang', 'connections'].map(id => t(id) ? t(id).className.match(/is-(large|wide|small)/)[1] : ''),
        title: getComputedStyle(document.querySelector('.settings-page-title')).textTransform, time: (t('region').querySelector('.mt-time') || {}).textContent, apps: t('editor').querySelectorAll('.mark').length, photo: !!t('background').querySelector('img.mt-photo'),
        now: (d => (d.getHours()) + ':' + String(d.getMinutes()).padStart(2, '0'))(new Date()) }; });
    check('The overview is live tiles in three groups, with a thin lowercase title', /is-metro/.test(ov.cls) && ov.groups.length === 3 && same(ov.sizes, ['large', 'wide', 'small', 'large']) && ov.title === 'lowercase', ov);
    check('Live tiles show the picture, the time and the app icons', ov.photo && ov.time === ov.now && ov.apps >= 6, ov);
    check('Tile values wrap rather than end in an ellipsis', await current.evaluate(() => [...document.querySelectorAll('.mt-value')].every(e => getComputedStyle(e).textOverflow !== 'ellipsis' && e.scrollWidth <= e.clientWidth + 1)));
    const at = () => current.evaluate(() => document.querySelector('.metro-tile.is-focus').getAttribute('data-id'));
    const path = [];
    for (const k of ['up', 'down', 'right', 'right', 'up', 'right', 'left', 'up']) { await nav(k); path.push(await at()); }
    check('Arrows move to the nearest tile in that direction across the groups', same(path, ['background', 'layout', 'typography', 'region', 'wifiqr', 'connections', 'wifiqr', 'editor']), path);
    await nav('left', 'down', 'ok'); await current.waitForTimeout(300);
    const piv = await current.evaluate(() => ({ group: ShoreQA.state().settingsGroup, items: [...document.querySelectorAll('.pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : '')), metro: document.getElementById('appearance').classList.contains('is-metro') }));
    check('A page opens with its group as a pivot: Background, Layout, Style', piv.group === 'layout' && piv.metro && same(piv.items, ['Background', 'Layout*', 'Style']), piv);
    await nav('right');
    check('Right moves to the next page of the pivot', (await state()).settingsGroup === 'typography');
    await nav('right');
    check('The last page stays put', (await state()).settingsGroup === 'typography');
    await nav('left', 'left');
    check('Left goes back through Layout to Background', (await state()).settingsGroup === 'background');
    await nav('right');
    check('Moving along the pivot keeps the header in place and slides the rows in softly', await current.evaluate(() => /slide-next[01]/.test(document.getElementById('appearance').className) && getComputedStyle(document.querySelector('#appearance .appearance-rows')).animationName.startsWith('pv-soft-next') && getComputedStyle(document.querySelector('#appearance .settings-title')).animationName === 'none' && document.querySelectorAll('.pivot-head .pivot-item').length === 3));
    await nav('right', 'back'); await current.waitForTimeout(300);
    check('Back returns to the overview with the page you ended on focused', (await state()).view === 'settings' && await at() === 'typography', await state());
    await current.evaluate(() => ShoreQA.activate('settings.group.system')); await current.waitForTimeout(200);
    check('The System pivot reads like the tiles: System, then Connections', same(await current.evaluate(() => [...document.querySelectorAll('.pivot-item')].map(e => e.textContent)), ['System', 'Connections']));
    /* 0.80.45: every setting is a card of its own across the page (beside the Home preview where it shows);
       no panel beside the rows; the small values are a soft cream. */
    await group('connections'); await current.waitForTimeout(300);
    const pg = await current.evaluate(() => { const rows = document.querySelector('#appearance .appearance-rows').getBoundingClientRect(), d = document.getElementById('appearanceDetail');
      return { rowsW: Math.round(rows.width), panel: !!d.textContent.trim() && getComputedStyle(d).display !== 'none', cardBg: getComputedStyle(document.querySelector('#appearance .set-card')).backgroundColor,
        rowBg: [...document.querySelectorAll('#appearance .set-row:not(.is-focus)')].map(r => getComputedStyle(r).backgroundColor), bar: getComputedStyle(document.querySelector('.pivot-bar')).backgroundColor,
        values: [...document.querySelectorAll('#appearance .set-row:not(.is-focus) .set-value')].map(e => getComputedStyle(e).color) }; });
    check('A page without the Home preview: card rows across the page, no panel beside them', pg.rowsW >= 1600 && !pg.panel && pg.cardBg === 'rgba(0, 0, 0, 0)' && pg.rowBg.length > 3 && pg.rowBg.every(c => c !== 'rgba(0, 0, 0, 0)'), pg);
    check('The small values are a soft cream, and so is the bar under the page name', pg.values.length > 2 && pg.values.every(c => c === 'rgba(246, 241, 231, 0.62)') && pg.bar === 'rgb(246, 241, 231)', pg);
    check('Every row starts with an icon', await current.evaluate(() => [...document.querySelectorAll('#appearance .set-row')].every(r => !!r.querySelector('.set-ico svg, .setting-swatch'))));
    const mid = await current.evaluate(() => [...document.querySelectorAll('#appearance .set-row:not(.has-desc)')].map(r => { const i = r.querySelector('.set-ico'), l = r.querySelector('.set-label'); if (!i) return 0; const a = i.getBoundingClientRect(), b = l.getBoundingClientRect(); return Math.round(Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)); }));
    check('Each row\'s name stands at the middle of its icon', mid.length > 3 && mid.every(d => d <= 3), mid);
    await group('connections'); await act('conn.alexa'); await current.waitForTimeout(200);
    const hero = await current.evaluate(() => { const h = document.querySelector('#appearance .set-hero-card'); return h ? h.querySelector('.hero-text').textContent : ''; });
    check('A connection\'s page starts with a card of how it stands', /^AlexaNot connected$/.test(hero), hero);
    /* An expander: OK opens the choices under the row, in its card; pictures where they say more. */
    await group('typography'); await current.waitForTimeout(300);
    const sel = await current.evaluate(() => { const row = document.querySelector('#appearance .set-select'), v = row.querySelector('.set-value'), l = row.querySelector('.set-label');
      return { pill: v.getBoundingClientRect().left > l.getBoundingClientRect().right && parseFloat(getComputedStyle(v).borderRadius) > 10, scene: document.querySelector('.scene').getBoundingClientRect().left > document.querySelector('#appearance .appearance-rows').getBoundingClientRect().right }; });
    check('Beside the Home preview a choice shows as a capsule at the right of its row', sel.pill && sel.scene, sel);
    for (let k = 0; k < 8; k++) await nav('up');
    await nav('down', 'ok');
    const ex = () => current.evaluate(() => { const w = document.querySelector('#appearance .set-select-wrap.is-open'), pop = w && w.querySelector('.select-pop'), row = w && w.querySelector('.set-row');
      return { open: !!w, under: !!pop && getComputedStyle(pop).display !== 'none' && pop.getBoundingClientRect().top >= row.getBoundingClientRect().bottom - 2 && pop.getBoundingClientRect().bottom <= w.getBoundingClientRect().bottom + 2,
        opts: pop ? [...pop.querySelectorAll('.select-opt')].map(o => o.querySelector('.setting-name').textContent + (o.classList.contains('is-focus') ? '*' : '') + (o.classList.contains('is-applied') ? '✓' : '')) : [], minis: pop ? pop.querySelectorAll('.cm-clock').length : 0 }; });
    let e = await ex();
    check('OK on Clock style opens its choices under the row, in its card, a small clock each', e.open && e.under && same(e.opts, ['Classic*✓', 'Thin', 'LED', 'Flip']) && e.minis >= 3, e);
    await nav('right', 'right');
    e = await ex();
    check('Right (or Down) moves along the choices; the applied one stays marked', same(e.opts, ['Classic✓', 'Thin', 'LED*', 'Flip']), e);
    await nav('back');
    check('Back closes it and changes nothing', !(await ex()).open && (await stored()).clockStyle !== 'led', await stored());
    await nav('ok', 'right', 'ok');
    check('OK on a choice applies it and closes the row', (await stored()).clockStyle === 'thin' && !(await ex()).open, await stored());
    /* On and Off is a switch, which OK flips at once. */
    await group('region'); for (let k = 0; k < 8; k++) await nav('up');
    await nav('down', 'down', 'down');
    const sw = () => current.evaluate(() => { const r = document.querySelector('#appearance .set-row.is-focus'); return { label: r.querySelector('.set-label').textContent, on: !!r.querySelector('.set-switch.is-on'), sw: !!r.querySelector('.set-switch'), open: !!document.querySelector('#appearance .set-select-wrap.is-open') }; });
    let st = await sw(); const sec = (await stored()).seconds;
    check('Seconds is a switch', st.sw && st.label === 'Seconds' && st.on === (sec === 'on'), st);
    await nav('ok');
    st = await sw();
    check('OK flips it at once, with no list', st.on === (sec !== 'on') && !st.open && (await stored()).seconds === (sec === 'on' ? 'off' : 'on'), [st, (await stored()).seconds]);
    await nav('ok');
    /* Telling pictures (0.80.43) inside the expander. */
    await group('layout'); for (let k = 0; k < 8; k++) await nav('up');
    await nav('down', 'down', 'down', 'down', 'ok');
    const ctl = await current.evaluate(() => [...document.querySelectorAll('#appearance .set-select-wrap.is-open .select-opt')].map(c => c.querySelector('.setting-name').textContent + ':' + c.querySelectorAll('.cm-ctl svg').length + ':' + c.querySelectorAll('.cm-ctl b').length));
    check('Wi‑Fi, All apps and Settings: each choice shows the three controls as Home would, words, icons or both', same(ctl, ['Text:0:3', 'Icons:3:0', 'Icons and text:3:3']), ctl);
    await nav('back');
    await group('background'); for (let k = 0; k < 8; k++) await nav('up');
    await nav('down', 'down', 'ok'); await current.waitForTimeout(300);
    const wc = () => current.evaluate(() => ({ view: ShoreQA.state().view, cards: document.querySelectorAll('.wall-card').length, focus: [...document.querySelectorAll('.wall-card')].findIndex(c => c.classList.contains('is-focus')), applied: [...document.querySelectorAll('.wall-card')].findIndex(c => c.classList.contains('is-applied')),
      under: (() => { const a = document.querySelector('.choice-area'), p = document.querySelector('.scene'); return a && p ? a.getBoundingClientRect().top >= p.getBoundingClientRect().bottom - 2 : false; })(), rows: !!document.querySelector('#appearance .set-row.is-open-row'), list: !!document.querySelector('.wallpaper-list') }));
    let w = await wc();
    check('Wallpaper opens its pictures as a row of cards under the preview, the Background page on the left', w.view === 'wallpaper' && w.cards > 5 && w.focus === w.applied && w.under && w.rows && !w.list, w);
    const was = (await stored()).wall;
    await nav('right'); await current.waitForTimeout(200);
    w = await wc();
    check('Right moves to the next picture, and the saved one stays until OK', w.focus === w.applied + 1 && (await stored()).wall === was, w);
    await nav('back'); await current.waitForTimeout(200);
    check('Back returns to the Background page', (await state()).settingsGroup === 'background' && (await state()).view !== 'wallpaper', await state());
    /* A list a row opens is a page of its own, with the way there in the title. */
    await group('connections'); for (let k = 0; k < 8; k++) await nav('down');
    await nav('ok'); await current.waitForTimeout(200);
    const lp = () => current.evaluate(() => ({ view: ShoreQA.state().view, title: (document.querySelector('#sheetView .s-title') || {}).textContent, rows: [...document.querySelectorAll('#sheetView .alexa-row')].map(r => r.querySelector('.alexa-name').textContent + (r.classList.contains('is-focus') ? '*' : '')),
      card: (r => r ? getComputedStyle(r).backgroundColor : '')(document.querySelector('#sheetView .alexa-row:not(.is-focus)')), page: !document.getElementById('appearance').hidden, row: (document.querySelector('#appearance .set-row.is-focus') || {}).getAttribute('data-action') }));
    let l = await lp();
    const kp = await current.evaluate(() => ({ items: [...document.querySelectorAll('.pivot-head.is-on .pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : '')), label: document.querySelector('.pivot-label').textContent }));
    check('OK on Remote buttons opens its page under the Connections pivot (0.80.51), its rows as cards', l.view === 'alexalist' && l.title === '' && kp.items[kp.items.length - 1] === 'Remote buttons*' && /Connections/i.test(kp.label) && l.rows[0] === 'Red button*' && l.card !== 'rgba(0, 0, 0, 0)' && !l.page, [l, kp]);
    await nav('down', 'down', 'ok'); await current.waitForTimeout(200);
    l = await lp();
    check('A list it opens says where it came from', /^Remote buttons›Yellow button$/.test(l.title), l);
    await nav('back'); l = await lp();
    check('Back returns to the list it came from, under the pivot again', l.view === 'alexalist' && l.title === '' && await current.evaluate(() => /Remote buttons/.test((document.querySelector('.pivot-head.is-on .pivot-item.is-current') || {}).textContent || '')) && l.rows[2] === 'Yellow button*', l);
    await nav('back'); await current.waitForTimeout(200); l = await lp();
    check('Back again returns to the row on the page', l.view === 'appearance' && l.page && l.row === 'alexa.list.keys', l);
    await nav('back'); await current.waitForTimeout(200);
    await current.evaluate(() => ShoreQA.activate('settings.group.typography')); await current.waitForTimeout(200); await act('choice.settingsLook.original'); await scene('settings'); await current.waitForTimeout(300);
    check('Original brings back the three columns of cards', await current.evaluate(() => /is-columns/.test(document.querySelector('.settings-grid').className) && !document.querySelector('.metro-tile')));
  });
  await run('Apps on Home in the pivot, where Home starts to scroll, Type focus and one hint', async () => {
    await page({ seed: baseline({ settingsLook: 'metro', dockStyle: 'modern' }) });
    await scene('settings'); await current.waitForTimeout(300);
    await current.evaluate(() => ShoreQA.activate('settings.group.wifiqr')); await current.waitForTimeout(300);
    check('Home and time is a pivot of Apps on Home, Wi‑Fi QR and Date and time', same(await current.evaluate(() => [...document.querySelectorAll('.pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : ''))), ['Apps on Home', 'Wi‑Fi QR*', 'Date and time']));
    await current.evaluate(() => { document.querySelector('.pivot-head .pivot-item').__same = true; });
    await nav('left'); await current.waitForTimeout(300);
    check('The pivot header stays the same element and only its highlight moves; Apps on Home shows the SETTINGS label', await current.evaluate(() => document.querySelector('.pivot-head .pivot-item').__same === true && document.querySelector('.pivot-head').classList.contains('has-label') && /Settings/i.test(document.querySelector('.pivot-label').textContent)));
    const ed = await current.evaluate(() => ({ view: ShoreQA.where().view, items: [...document.querySelectorAll('.pivot-head .pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : '')) }));
    check('Left from Wi‑Fi QR opens Apps on Home with the same pivot', ed.view === 'editor' && same(ed.items, ['Apps on Home*', 'Wi‑Fi QR', 'Date and time']), ed);
    const cut = await current.evaluate(() => { const b = document.querySelector('.ed-cut'), tiles = [...document.querySelectorAll('.ed-tile')], r = e => e.getBoundingClientRect();
      return { on: b.classList.contains('is-on'), between: r(b).left > r(tiles[6]).right && r(b).right < r(tiles[7]).left, scrolled: tiles.map(t => t.classList.contains('is-scrolled')).join() }; });
    check('In the Modern dock seven apps fit, so the scroll line sits after the seventh of eight', cut.on && cut.between && cut.scrolled === 'false,false,false,false,false,false,false,true', cut);
    check('Apps on Home has no Undo or Done: Back keeps what was changed', await current.evaluate(() => !document.querySelector('[data-action="editor.undo"],[data-action="editor.done"]')));
    for (let k = 0; k < 9 && (await call('where')).view === 'editor'; k++) await nav('right');
    await current.waitForTimeout(300);
    check('Right past the last app goes on to Wi‑Fi QR', (await state()).settingsGroup === 'wifiqr');
    await nav('back'); await current.waitForTimeout(200);
    check('Back from there returns to the overview on the Wi‑Fi QR tile', await current.evaluate(() => document.querySelector('.metro-tile.is-focus').getAttribute('data-id')) === 'wifiqr');
    await current.evaluate(() => ShoreQA.activate('settings.group.connections')); await current.waitForTimeout(200); await act('conn.alexa'); await current.waitForTimeout(200);
    check('Pages under Connections are a pivot in the order of its rows, Remote buttons last', same(await current.evaluate(() => [...document.querySelectorAll('.pivot-head .pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : ''))), ['Alexa*', 'Spotify', 'Calendar', 'BKK departures', 'Live TV', 'Kifli', 'Remote buttons']));
    await nav('right'); await current.waitForTimeout(200);
    check('Right moves from Alexa to Spotify', (await state()).settingsGroup === 'spotify');
    await nav('back'); await current.waitForTimeout(200);
    check('Back returns to Connections on the Spotify row', (await state()).settingsGroup === 'connections' && (await call('where')).focusAction === 'conn.spotify', await call('where'));
    const connRows = await current.evaluate(() => [...document.querySelectorAll('#appearance [data-action]')].map(e => e.getAttribute('data-action')).filter(a => /^conn\.|^alexa\.list\.keys$/.test(a)));
    check('The pivot follows the rows of Connections', same(connRows, ['conn.alexa', 'conn.spotify', 'conn.calendar', 'conn.bkk', 'conn.livetv', 'conn.kifli', 'alexa.list.keys']), connRows);
    await act('conn.kifli'); await current.waitForTimeout(200); await nav('right'); await current.waitForTimeout(300);
    const keysPage = await current.evaluate(() => ({ view: ShoreQA.state().view, items: [...document.querySelectorAll('.pivot-head.is-on .pivot-item')].map(e => e.textContent + (e.classList.contains('is-current') ? '*' : '')), label: document.querySelector('.pivot-head').classList.contains('has-label') && document.querySelector('.pivot-label').textContent, title: document.querySelector('.alexa-pick .s-title').textContent, rows: document.querySelectorAll('.alexa-list .alexa-row').length }));
    check('Right from Kifli opens Remote buttons under the same pivot, with the way back above it', keysPage.view === 'alexalist' && keysPage.items[6] === 'Remote buttons*' && /Connections/i.test(keysPage.label) && keysPage.title === '' && keysPage.rows > 4, keysPage);
    await nav('left'); await current.waitForTimeout(300);
    check('Left from Remote buttons returns to Kifli', (await state()).settingsGroup === 'kifli');
    await nav('right'); await current.waitForTimeout(300); await nav('back'); await current.waitForTimeout(200);
    check('Back from Remote buttons returns to Connections on its row', (await state()).settingsGroup === 'connections' && (await call('where')).focusAction === 'alexa.list.keys', await call('where'));
    await nav('back'); await current.waitForTimeout(200);
    await current.evaluate(() => ShoreQA.activate('settings.group.system')); await nav('back'); await current.waitForTimeout(200);
    const hints = await current.evaluate(() => document.querySelector('.settings-overview-hint').textContent);
    check('The System tile shows the same hint as the other groups', /Open selected group/.test(hints), hints);
    await page({ seed: baseline({ dockStyle: 'modern', home: ['hdmi-1', 'hdmi-2', 'nuvio', 'youtube', 'spotify', 'hbomax', 'smartthings'] }) });
    await scene('settings'); await current.evaluate(() => ShoreQA.activate('settings.editor')); await current.waitForTimeout(300);
    check('With seven apps, all of them fit the Modern dock and no scroll line shows', await current.evaluate(() => ShoreQA.state().home.length === 7 && !document.querySelector('.ed-cut').classList.contains('is-on')));
    await page({ seed: baseline({ dockStyle: 'modern', focus: 'type' }) }); await scene('home'); await current.waitForTimeout(300);
    check('Type focus in the Modern dock dims the other apps', await current.evaluate(() => getComputedStyle(document.querySelector('.dock .tile:not(.is-focus) .tile-content')).opacity === '0.55'));
  });
  await run('Sheets open behind a curtain, like the Wi‑Fi QR card', async () => {
    await page({ animatedSheets: true, seed: baseline({ settingsLook: 'metro' }) }); await scene('home'); await current.waitForTimeout(400);
    const trace = await current.evaluate(() => new Promise(done => {
      const out = [], t0 = performance.now(), clock = document.querySelector('.caption .clock').getBoundingClientRect();
      ShoreQA.activate('util.settings');
      (function tick() {
        const sh = document.getElementById('sheet'), cur = document.querySelector('.sheet-curtain-shade'), v = document.getElementById('sheetView');
        const top = document.elementFromPoint(clock.left + clock.width / 2, clock.top + clock.height / 2);
        const cs = getComputedStyle(document.querySelector('.sheet-curtain'));
        out.push({ t: Math.round(performance.now() - t0), curtain: +getComputedStyle(cur).opacity, curtainShown: cs.visibility === 'visible' && +getComputedStyle(cur).opacity > 0, sheetZ: getComputedStyle(sh).zIndex, sheetShown: getComputedStyle(sh).visibility === 'visible' && !sh.hidden, view: +getComputedStyle(v).opacity, clockOnTop: !!(top && top.closest('.caption')) });
        if (performance.now() - t0 < 1300) requestAnimationFrame(tick); else done(out);
      })();
    }));
    const firstShown = trace.find(f => f.sheetShown);
    check('The curtain covers Home before the sheet shows', !!firstShown && trace.filter(f => f.t < firstShown.t).some(f => f.curtain > 0.3 && f.curtain < 1) && firstShown.t >= 200, trace.filter((f, i) => i % 4 === 0));
    check('The sheet content then fades in on top', trace.some(f => f.sheetShown && f.view > 0.1 && f.view < 0.95) && trace[trace.length - 1].view === 1, trace.filter((f, i) => i % 4 === 0));
    const shown = trace.filter(f => f.sheetShown);
    check('The content only ever grows more visible: it starts hidden and never drops back', shown.length && shown[0].view <= 0.15 && shown.every((f, i) => i === 0 || f.view >= shown[i - 1].view - 0.02), shown.map(f => f.view));
    check('While the curtain is visible the open sheet always stacks above it (no flash of the empty backdrop at the end)', trace.filter(f => f.sheetShown && f.curtainShown).every(f => f.sheetZ === '12'), trace.filter(f => f.sheetShown && f.curtainShown && f.sheetZ !== '12'));
    check('Home\'s clock never shows over the opening sheet', trace.filter(f => f.sheetShown).every(f => !f.clockOnTop), trace.filter(f => f.sheetShown && f.clockOnTop));
    await current.waitForTimeout(300);
    check('Afterwards the curtain is gone and the sheet is plain', await current.evaluate(() => !document.querySelector('.sheet-curtain').classList.contains('is-on') && !/is-waiting|is-revealing/.test(document.getElementById('sheet').className)));
    check('While a sheet is open, Home stays drawn beneath it (covered by the sheet), so closing has nothing to paint', await current.evaluate(() => {
      const c = document.querySelector('.caption .clock'), r = c.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return getComputedStyle(c).visibility === 'visible' && getComputedStyle(document.getElementById('home')).visibility === 'visible' && document.getElementById('sheet').contains(top); }));
    const back = await current.evaluate(() => new Promise(done => {
      const out = [], t0 = performance.now(), clock = document.querySelector('.caption .clock').getBoundingClientRect();
      ShoreQA.nav(['back']);
      (function tick() {
        const sh = document.getElementById('sheet'), c = document.querySelector('.caption .clock'), r = c.getBoundingClientRect();
        // The closing sheet ignores the pointer; let the hit test see it for a moment to learn what stacks on top.
        sh.style.pointerEvents = 'auto'; const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); sh.style.pointerEvents = '';
        out.push({ t: Math.round(performance.now() - t0), hidden: sh.hidden, sheet: +getComputedStyle(sh).opacity, view: +getComputedStyle(document.getElementById('sheetView')).opacity, veil: +getComputedStyle(sh.querySelector('.sheet-veil')).opacity, scale: getComputedStyle(document.getElementById('sheetView')).transform, home: getComputedStyle(c).visibility, onTop: !!top && sh.contains(top) });
        if (performance.now() - t0 < 800) requestAnimationFrame(tick); else done(out);
      })();
    }));
    const shownBack = back.filter(f => !f.hidden);
    check('Back to Home: Home is drawn beneath at once, and the sheet stays on top of it until it is gone', back.every(f => f.home === 'visible') && shownBack.every(f => f.onTop), back.filter((f, i) => i % 3 === 0));
    check('It holds still for a moment, then, like Now playing, the content fades while it sinks and shrinks and the backdrop fades on its own layer; hidden at the end', shownBack.length && shownBack[0].view === 1 && shownBack.every(f => f.sheet === 1) && shownBack.some(f => f.view > 0.1 && f.view < 0.9 && /matrix\(0\.9/.test(f.scale)) && shownBack.some(f => f.veil > 0.1 && f.veil < 0.9) && back[back.length - 1].hidden, back.filter((f, i) => i % 3 === 0));
    check('Then it is hidden and Home has the keys again', (await state()).view === 'home' && await current.evaluate(() => document.getElementById('sheet').hidden && !document.getElementById('sheet').classList.contains('is-closing')));
  });
  await run('Kifli: phone sign-in, the next delivery beside the song, details, delay and delivered', async () => {
    await page(); await group('connections'); await act('conn.kifli');
    await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'kifli');
    check('Kifli settings go back to Connections', /Connections|Kapcsolatok/.test(await current.locator('.setting-back').first().textContent()));
    await act('kifli.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const K = current.__kifli, url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('With the client registered once in fork.js the TV does not register itself', K.registers.length === 0, K.registers);
    check('The QR code opens the Kifli page with a channel, a challenge, the client id and the local return address', url.startsWith('https://bathoryalex.github.io/CleanFrame/kifli/#t=framehome-kifli-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('c'))
      && frag.get('i') === 'RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8' && frag.get('r') === 'http://localhost:53682/callback', url);
    K.code = true;
    await current.waitForFunction(() => /Connected|Összekapcsolva/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    const tok = K.tokens[0];
    check('The code is exchanged with the verifier, the redirect address, the MCP resource and no secret', tok.grant_type === 'authorization_code' && tok.code === 'KFcode123' && tok.redirect_uri === 'http://localhost:53682/callback'
      && tok.client_id === 'RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8' && tok.resource === 'https://mcp.kifli.hu/mcp' && createHash('sha256').update(tok.code_verifier).digest('base64url') === frag.get('c') && !tok.client_secret, tok);
    check('Kifli tokens are stored apart from the preferences', await current.evaluate(() => /KFrefresh/.test(localStorage.getItem('cleanframe.kifli.v1') || '') && !/KFrefresh/.test(localStorage.getItem('cleanframe.home.v1'))));
    await nav('ok'); await scene('home');
    await current.waitForFunction(() => document.querySelector('.cap-kifli'));
    check('MCP: initialize first, then fetch_orders for upcoming orders, with the token and the session', K.calls[0].method === 'initialize' && K.calls[0].auth === 'Bearer KFaccess' && K.calls[0].protocol === '2025-06-18'
      && K.calls.some(c => c.method === 'tools/call' && c.args.order_type === 'upcoming' && c.session === 'sess-1') && K.calls.every(c => c.method === 'initialize' || c.method === 'notifications/initialized' || c.method === 'tools/call'), K.calls);
    check('Only the read-only fetch_orders tool is called', K.calls.filter(c => c.method === 'tools/call').every(c => c.name === 'fetch_orders'), K.calls);
    check('The card shows today and Kifli’s estimate', await current.evaluate(() => { const c = document.querySelector('.cap-kifli'); return /Kifli · (Today|Ma)/.test(c.querySelector('.kifli-k').textContent) && /(about|kb\.) 17:22/.test(c.querySelector('.kifli-t').textContent) && !!c.querySelector('.kifli-mark svg'); }));
    check('The TV stores no items, address or courier note, and shows no address or note', await current.evaluate(() => !/Sample (bread|street|note)/.test(JSON.stringify(localStorage)) && !/Sample (street|note)/.test(document.body.innerHTML)));
    await upTop(); await nav('left');
    check('Left from the first Home control focuses the Kifli card', (await call('where')).zone === 'kifli' && await current.evaluate(() => document.querySelector('.cap-kifli').classList.contains('is-focus')), await call('where'));
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.kf-big'));
    check('OK opens the details: the estimate, the slot, Kifli’s message and the item count over the list', await current.evaluate(() => /(about|kb\.) 17:22/.test(document.querySelector('.kf-big').textContent) && /17:30–17:45/.test(document.querySelector('.kf-slot').textContent)
      && /várhatóan 17:22-kor kézbesíti/.test(document.querySelector('.kf-msg').textContent) && /25/.test(document.querySelector('.kf-items-head').textContent)));
    check('The timeline shows placed at its time and packing as the current step', await current.evaluate(() => { const st = [...document.querySelectorAll('.kf-st')];
      return st.length === 4 && /11:01/.test(st[0].textContent) && st[1].classList.contains('is-now') && /Készül a rendelésed!/.test(st[1].textContent) && !st[2].classList.contains('is-on') && !document.querySelector('.kf-ck'); }));
    check('Without an estimate the booked slot is set smaller, so it fits the card', await current.evaluate(() => { const m = document.querySelector('.kf-main'), b = document.createElement('p'); b.className = 'kf-big is-slot'; b.textContent = '20:00–20:15'; m.appendChild(b);
      const r = b.getBoundingClientRect(), w = b.scrollWidth, box = m.getBoundingClientRect(); b.remove(); return r.left + w <= box.right - 30; }));
    check('The details list the products with count, pack size and photo', await current.evaluate(() => { const rows = [...document.querySelectorAll('.kf-row')];
      return rows.length === 18 && rows[0].querySelector('.kf-name').textContent === 'Sample bread' && rows[0].querySelector('.kf-qty').textContent === '2 × 500 g' && /^https:\/\/cdn\.kifli\.hu\//.test(rows[0].querySelector('.kf-img').getAttribute('src'))
        && rows[1].querySelector('.kf-qty').textContent === '1 l' && rows[2].querySelector('.kf-img.is-empty'); }));
    check('Before delivery the sheet opens on Close', await current.evaluate(() => document.querySelector('.kf-close').classList.contains('is-focus') && !document.querySelector('.kf-row.is-focus')));
    await nav('down');
    check('Down moves onto the list; a long name runs like the song title', await current.evaluate(() => { const r = document.querySelectorAll('.kf-row'); return r[0].classList.contains('is-focus') && !document.querySelector('.kf-close.is-focus'); }));
    await nav('right'); await nav('down'); await current.waitForTimeout(1600);
    check('The focused long name scrolls, the others end with an ellipsis', await current.evaluate(() => { const r = document.querySelectorAll('.kf-row'); return r[3].classList.contains('is-focus') && !!r[3].querySelector('.mq') && !r[2].querySelector('.mq'); }));
    await nav('left'); await current.waitForTimeout(1600);
    check('On the long name the ticker runs', await current.evaluate(() => !!document.querySelectorAll('.kf-row')[2].querySelector('.mq.is-moving')));
    const kfPage = () => current.evaluate(() => ({ t: [...document.querySelectorAll('.kf-row')].map(r => r.getAttribute('data-i')).join(','), more: document.querySelector('.kf-more').textContent, shown: [...document.querySelectorAll('.kf-row')].filter(r => { const x = r.getBoundingClientRect(), v = document.querySelector('.kf-view').getBoundingClientRect(); return x.top >= v.top - 1 && x.bottom <= v.bottom + 1; }).length }));
    const p1 = await kfPage();
    check('Nine rows, eighteen items, fit on a page; the page number and what follows show under the list', /^0,1,2,.*,17$/.test(p1.t) && p1.t.split(',').length === 18 && p1.shown === 18 && /(Page 1 of 2|1\/2\. oldal)/.test(p1.more) && /7/.test(p1.more), p1);
    for (let i = 0; i < 7; i++) await nav('down');
    const p2 = await kfPage();
    await current.evaluate(() => { document.querySelector('.kf-row img').__kept = 1; });
    await nav('up'); await nav('down');
    check('Moving between items keeps the rows and photos; only the focus moves', p2.t === p1.t && await current.evaluate(() => document.querySelector('.kf-row img').__kept === 1 && document.querySelectorAll('.kf-row.is-focus').length === 1 && document.querySelectorAll('.kf-row .mq').length === 1), p2);
    await nav('down');
    const p3 = await kfPage();
    check('Down past the last row turns a whole page: the next page alone, fading in', p3.t === '18,19,20,21,22,23,24' && /(Page 2 of 2|2\/2\. oldal)/.test(p3.more) && await current.evaluate(() => document.querySelector('.kf-row[data-i="18"]').classList.contains('is-focus') && /^kf-turn-next/.test(document.querySelector('.kf-list').style.animationName)), p3);
    for (let i = 0; i < 5; i++) await nav('down');
    const kfDown = await current.evaluate(() => document.querySelector('.kf-row').getAttribute('data-i') + ' ' + document.querySelector('.kf-list').style.animationName);
    for (let i = 0; i < 3; i++) await nav('up');
    const kfMid = await current.evaluate(() => document.querySelector('.kf-row').getAttribute('data-i') + ' ' + document.querySelector('.kf-list').style.animationName);
    await nav('up');
    const kfUp = await current.evaluate(() => document.querySelector('.kf-row').getAttribute('data-i') + ' ' + document.querySelector('.kf-list').style.animationName);
    check('A very long product name does not push the columns off the screen', await current.evaluate(() => { const v = document.querySelector('.kf-view').getBoundingClientRect();
      return [...document.querySelectorAll('.kf-row')].every(r => { const x = r.getBoundingClientRect(); return x.left >= v.left - 1 && x.right <= v.right + 1; }) && document.querySelector('.kf-view').getBoundingClientRect().right <= 1800 + 1; }));
    check('The last page stays put at the end; Up past its first row turns back a whole page', /^18 /.test(kfDown) && kfMid === kfDown && /^0 kf-turn-prev/.test(kfUp), [kfDown, kfMid, kfUp]);
    check('The page fits in the sheet above the remote hints', await current.evaluate(() => { const m = document.querySelector('.kf-more').getBoundingClientRect(), v = document.querySelector('.kf-view').getBoundingClientRect(), h = document.querySelector('.kf-hint').getBoundingClientRect(), k = document.querySelector('.kf').getBoundingClientRect();
      return v.bottom <= k.bottom + 1 && m.bottom <= k.bottom + 1 && m.top >= v.bottom - 1 && h.top >= k.bottom; }), await current.evaluate(() => ['.kf', '.kf-view', '.kf-more', '.kf-hint', '.kf-items'].map(e => { const r = document.querySelector(e).getBoundingClientRect(); return e + ' ' + r.top + '-' + r.bottom; })));
    check('The products stay in memory only', await current.evaluate(() => !/Sample bread/.test(JSON.stringify(localStorage))));
    await nav('back');
    check('Back closes the details', (await state()).view === 'home');
    // On the way: Kifli's message now starts with the minutes; the time is the second highlighted part.
    K.upcoming.deliveryAnnouncements[0] = { type: 'positive', closable: false, title: 'A rendelésed úton van!', content: 'A rendelésed körülbelül <span>17</span> percen belül érkezik, kb. <span>16:34-kor</span>.',
      additionalContent: '<span>Courier</span>  <span>3</span> táskát kézbesít neked.', buttons: [{ text: 'A rendeléshez', link: '/felhasznalo/rendelesek?orderId=1020000001' }], updatedAt: '2026-11-29T16:16:25+01:00', isDelayed: false };
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli') && /16:34/.test(document.querySelector('.kifli-t').textContent));
    check('On the way the card says so and takes the time, not the minutes', await current.evaluate(() => /(On the way|Úton)/.test(document.querySelector('.kifli-k').textContent) && /(about|kb\.) 16:34/.test(document.querySelector('.kifli-t').textContent)));
    await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.kf-st.is-on').length === 3);
    check('On the way the timeline moves on and shows Kifli’s extra line', await current.evaluate(() => { const st = [...document.querySelectorAll('.kf-st')]; return st[2].classList.contains('is-now') && /3 táskát kézbesít/.test(st[2].textContent) && /16:34/.test(document.querySelector('.kf-big').textContent); }));
    await nav('back');
    // Kifli says the order is late; the answer arrives as an event stream this time.
    K.upcoming.deliveryAnnouncements[0].isDelayed = true; K.upcoming.deliveryAnnouncements[0].content = 'Sajnos késünk. A rendelésed várhatóan <span>17:58-kor</span> érkezik.'; K.sse = true;
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli.is-late'));
    check('A late order turns the card amber and shows the new estimate', await current.evaluate(() => /(Delayed|Késik)/.test(document.querySelector('.kifli-k').textContent) && /17:58/.test(document.querySelector('.kifli-t').textContent)));
    // The courier arrives: Kifli withdraws its message a few minutes before the order counts as delivered.
    K.sse = false; const late = K.upcoming.deliveryAnnouncements; K.upcoming.deliveryAnnouncements = [];
    await upTop(); await nav('left'); await nav('ok');
    await current.waitForFunction(() => /(Arriving|Érkezik)/.test((document.querySelector('.kf-k') || {}).textContent || ''), null, { timeout: 10000 });
    check('Without Kifli’s message after On the way the order is arriving: the progress and the last estimate stay', await current.evaluate(() => { const st = [...document.querySelectorAll('.kf-st')];
      return st[2].classList.contains('is-now') && st[1].classList.contains('is-on') && /3 táskát kézbesít/.test(st[2].textContent) && /17:58/.test(document.querySelector('.kf-big').textContent) && !document.querySelector('.kf-big.is-slot')
        && /(The courier is arriving|Érkezik a futár)/.test(document.querySelector('.kf-msg').textContent); }));
    check('While it arrives every item has a tick circle and the count shows', await current.evaluate(() => document.querySelectorAll('.kf-ck').length === 18 && !!document.querySelector('.kf-prog .kf-bar')));
    if (await current.evaluate(() => !!document.querySelector('.kf-close.is-focus'))) await nav('right');
    await nav('ok');
    check('OK ticks an item while the order arrives', await current.evaluate(() => document.querySelector('.kf-row[data-i="0"]').classList.contains('is-ticked') && /1 \/ 25/.test(document.querySelector('.kf-prog').textContent)));
    await nav('ok'); await nav('back');
    check('The Home card says it is arriving, with the last estimate', await current.evaluate(() => /(Arriving|Érkezik)/.test(document.querySelector('.kifli-k').textContent) && /17:58/.test(document.querySelector('.kifli-t').textContent)));
    K.upcoming.deliveryAnnouncements = late;
    // Delivered: the order leaves the upcoming list and Kifli reports it delivered.
    K.upcoming = { success: true, data: null, message: 'No upcoming orders found. You don\'t have any active or upcoming orders at the moment.', is_empty: true }; K.sse = false;
    await upTop(); await nav('left'); await nav('ok');
    await current.waitForFunction(() => document.querySelector('.cap-kifli.is-done') || /(Delivered|Kiszállítva)/.test((document.querySelector('.kf-k') || {}).textContent || ''), null, { timeout: 10000 });
    check('After delivery Kifli is asked about that one order', K.calls.some(c => c.method === 'tools/call' && c.args.order_id === 1020000001));
    await nav('back'); await current.waitForFunction(() => document.querySelector('.cap-kifli.is-done'));
    check('The card says Delivered with a tick', await current.evaluate(() => /(Delivered|Kiszállítva)/.test(document.querySelector('.kifli-k').textContent) && !!document.querySelector('.cap-kifli.is-done .kifli-mark svg')));
    await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.kf-row').length);
    check('After delivery the details still list the products, with their photos and a tick circle each', await current.evaluate(() => /(Delivered|Kiszállítva)/.test(document.querySelector('.kf-k').textContent)
      && document.querySelectorAll('.kf-row').length === 18 && !!document.querySelector('.kf-row img.kf-img') && document.querySelectorAll('.kf-ck').length === 18 && document.querySelectorAll('.kf-st.is-on').length === 4));
    await nav('ok'); await nav('right'); await nav('ok'); await nav('down'); await nav('ok'); await nav('ok');
    check('OK ticks the focused item and again unticks it; the arrows move between the two columns', await current.evaluate(() => { const r = [...document.querySelectorAll('.kf-row')];
      return r[0].classList.contains('is-ticked') && r[1].classList.contains('is-ticked') && !r[3].classList.contains('is-ticked') && r[3].classList.contains('is-focus') && /2 \/ 25/.test(document.querySelector('.kf-prog').textContent); }));
    for (let i = 0; i < 8; i++) await nav('down');
    check('Moving down past the first page turns to the next page', await current.evaluate(() => document.querySelector('.kf-row').getAttribute('data-i') === '18' && document.querySelector('.kf-row[data-i="19"]').classList.contains('is-focus')));
    await nav('back'); await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelector('.kf-prog'));
    check('The ticks stay while the TV is on', await current.evaluate(() => /2 \/ 25/.test(document.querySelector('.kf-prog').textContent)));
    await nav('left');
    check('Left from the left column reaches Close', await current.evaluate(() => document.querySelector('.kf-close').classList.contains('is-focus') && !document.querySelector('.kf-row.is-focus')));
    await nav('right');
    check('Right goes back to the list', await current.evaluate(() => document.querySelectorAll('.kf-row')[0].classList.contains('is-focus')));
    await nav('left'); await nav('ok');
    check('OK on Close closes the details', (await state()).view === 'home');
    await nav('back');
    check('Only the delivered order’s number and time are stored', await current.evaluate(() => { const k = JSON.parse(localStorage.getItem('cleanframe.kifli.v1')); return k.done && k.done.id === 1020000001 && typeof k.done.at === 'number' && !/Sample/.test(JSON.stringify(localStorage)); }));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli.is-done'), null, { timeout: 10000 });
    await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.kf-row').length === 2);
    check('After a restart the Delivered card and its list come back from Kifli', await current.evaluate(() => document.querySelector('.kf-row .kf-qty').textContent === '2 × 500 g'));
    await nav('back');
    await current.evaluate(() => { const k = JSON.parse(localStorage.getItem('cleanframe.kifli.v1')); k.done.at = Date.now() - 61 * 60000; localStorage.setItem('cleanframe.kifli.v1', JSON.stringify(k)); });
    await current.reload(); await ready(); await current.waitForTimeout(800);
    check('An hour after delivery, with nothing on its way, the card stays away', await current.evaluate(() => !document.querySelector('.cap-kifli')));
    await group('connections'); await act('conn.kifli');
    check('Settings say no delivery is on the way', await current.evaluate(() => /No delivery on the way|Nincs úton rendelés/.test(document.body.innerText)));
    await act('kifli.signout'); await nav('right'); await nav('ok');
    check('Sign out forgets the tokens', await current.evaluate(() => { const k = JSON.parse(localStorage.getItem('cleanframe.kifli.v1')); return !k.refresh && !k.access; }));
    check('Refreshing uses the configured client', K.tokens.filter(t => t.grant_type === 'refresh_token').every(t => t.client_id === 'RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8'));
  });
  await run('Kifli: a delivery the TV did not see arrive still shows for an hour after its slot', async () => {
    await page();
    const K = current.__kifli, z = n => String(n).padStart(2, '0'), at = ms => { const d = new Date(ms); return z(d.getHours()) + ':' + z(d.getMinutes()); };
    const slotFrom = Date.now() - 50 * 60000, slotTo = Date.now() - 35 * 60000;
    K.upcoming = { success: true, data: null, is_empty: true };
    K.delivered = { success: true, orders: [{ id: 1020000002, itemsCount: 2, state: 'DELIVERED', orderTime: K.day + 'T11:01:24.000+0100', deliverySlot: { type: 'EXPRESS', timeRange: K.day + ' ' + at(slotFrom) + '-' + at(slotTo) }, items: [{ name: 'Sample bread', textualAmount: '500 g', quantity: 2 }, { name: 'Sample juice', textualAmount: '1 l', quantity: 1 }] }] };
    K.byId = K.delivered;
    await current.evaluate(() => localStorage.setItem('cleanframe.kifli.v1', JSON.stringify({ refresh: 'KFrefresh', access: 'KFaccess', until: Date.now() + 3600000 })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli.is-done'), null, { timeout: 10000 });
    check('Without a remembered delivery the TV asks for the latest delivered order once', K.calls.filter(c => c.method === 'tools/call' && c.args.order_type === 'delivered').length === 1);
    check('The card says Delivered without a made-up time', await current.evaluate(() => /(Delivered|Kiszállítva)/.test(document.querySelector('.kifli-t').textContent)));
    await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.kf-ck').length === 2);
    check('Its details list the products to tick', await current.evaluate(() => /(Delivered|Kiszállítva)/.test(document.querySelector('.kf-big').textContent) && document.querySelectorAll('.kf-st.is-on').length === 4));
    await nav('back');
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli.is-done'), null, { timeout: 10000 });
    check('After another restart it comes back from what the TV stored, still without a time', await current.evaluate(() => /(Delivered|Kiszállítva)/.test(document.querySelector('.kifli-t').textContent)));
    K.delivered.orders[0].deliverySlot.timeRange = K.day + ' ' + at(Date.now() - 140 * 60000) + '-' + at(Date.now() - 125 * 60000);
    await current.evaluate(() => localStorage.setItem('cleanframe.kifli.v1', JSON.stringify({ refresh: 'KFrefresh', access: 'KFaccess', until: Date.now() + 3600000 })));
    await current.reload(); await ready(); await current.waitForTimeout(1200);
    check('An order whose slot ended more than an hour ago is not shown', await current.evaluate(() => !document.querySelector('.cap-kifli')));
  });
  await run('Kifli: the card says until when items can still be added', async () => {
    await page();
    const K = current.__kifli, z = n => String(n).padStart(2, '0'), d = new Date(Date.now() + 3 * 3600000);
    K.upcoming.orders[0].addItemsUntil = d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + ':' + z(d.getMinutes());
    K.upcoming.deliveryAnnouncements = [];
    await current.evaluate(() => localStorage.setItem('cleanframe.kifli.v1', JSON.stringify({ refresh: 'KFrefresh', access: 'KFaccess', until: Date.now() + 3600000 })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli'));
    check('While the order can be extended the card says until when, with the day and slot below', await current.evaluate(() => /Add items until/.test(document.querySelector('.kifli-k').textContent) && /(Today|Tomorrow|Ma|Holnap).*17:30–17:45/.test(document.querySelector('.kifli-t').textContent)));
    await upTop(); await nav('left'); await nav('ok'); await current.waitForFunction(() => document.querySelector('.kf-st'));
    check('The details say it under Placed', await current.evaluate(() => /Add items until/.test(document.querySelector('.kf-st').textContent)));
    await nav('back');
    K.upcoming.orders[0].addItemsUntil = '2020-01-01 09:00';
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-kifli'));
    check('Once the time has passed the card shows the day again', await current.evaluate(() => /^Kifli · (Today|Ma)$/.test(document.querySelector('.kifli-k').textContent)));
  });
  await run('Weather: rain alert, Up from the apps, the forecast sheet and a remote button', async () => {
    await page({ seed: baseline({ clockPos: 'center', alexaKeys: { blue: { id: 'frame:weather', name: '' } } }) });
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const dropCache = () => current.evaluate(() => Object.keys(localStorage).filter(k => /^cleanframe\.weather\./.test(k)).forEach(k => localStorage.removeItem(k)));
    current.__wx.rainIn = 3; await dropCache();
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.weather .wx-temp'));
    check('Rain on its way shows beside the weather', await current.evaluate(() => /Rain around \d{1,2}:00/.test((document.querySelector('.wx-rain') || {}).textContent || '')));
    await nav('up');
    check('Up from the apps focuses the weather', (await call('where')).zone === 'weather' && await current.evaluate(() => document.querySelector('.weather').classList.contains('is-focus')));
    await nav('up');
    check('Up again reaches the top row', (await call('where')).zone === 'util');
    await nav('down'); await nav('up'); await nav('down');
    check('Down from the weather goes back to the apps', (await call('where')).zone === 'apps');
    await nav('up'); await nav('ok'); await current.waitForFunction(() => document.querySelector('.wxs-hour'));
    check('OK opens the forecast: now, twelve hours and six days', await current.evaluate(() => document.querySelectorAll('.wxs-hour').length === 12 && /Now/.test(document.querySelector('.wxs-hour').textContent)
      && document.querySelectorAll('.wxs-day').length === 6 && /Today/.test(document.querySelector('.wxs-day').textContent) && /Tomorrow/.test(document.querySelectorAll('.wxs-day')[1].textContent)
      && /Partly cloudy/.test(document.querySelector('.wxs-name').textContent) && /High 15°, low 7°/.test(document.querySelector('.wxs-range').textContent) && /Rain around/.test(document.querySelector('.wxs-rain').textContent)));
    check('Wet hours are marked', await current.evaluate(() => document.querySelectorAll('.wxs-pop.is-wet').length === 3));
    await nav('back');
    check('Back closes it', (await state()).view === 'home');
    await key(406); await current.waitForFunction(() => document.querySelector('.wxs-hour'));
    check('A colour button set to the forecast opens it', (await state()).view === 'weather');
    await nav('back');
    current.__wx.rainIn = null;
    await dropCache();
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.weather .wx-temp'));
    check('Without rain ahead there is no alert', await current.evaluate(() => !document.querySelector('.wx-rain')));
    await group('region'); await act('choice.weather.off'); await scene('home');
    await nav('up');
    check('With the weather off, Up goes straight to the top row', (await call('where')).zone === 'util');
  });
  await run('BKK: departures from the phone, under the calendar, the sheet and the switch', async () => {
    await page({ seed: baseline({ clockPos: 'center' }) });
    const B = current.__bkk;
    await group('connections'); await act('conn.bkk');
    await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'bkk');
    await act('bkk.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code opens the BKK page with a channel and an encryption key', url.startsWith('https://bathoryalex.github.io/CleanFrame/bkk/#t=framehome-bkk-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('k')), url);
    const enc = (keyB64, text) => { const key = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from('0123456789abcdef'), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify({ code: out.toString('base64url'), n: nonce.toString('base64url') }); };
    const picks = [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' },
      { stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R4', route: '4', color: 'FFD800', text: '000000', type: 'TRAM', dir: 'Sample bridge' },
      { stopId: 'BKK_F05678', stop: 'Sample station', routeId: 'BKK_RM2', route: 'M2', color: 'E41F18', text: 'FFFFFF', type: 'SUBWAY', dir: 'Sample end' }];
    current.__bkkMsg = enc(frag.get('k'), JSON.stringify({ k: B.key, p: picks }));
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    check('The TV keeps the key and the three routes', await current.evaluate(() => { const b = JSON.parse(localStorage.getItem('cleanframe.bkk.v1')); return b.key === 'BKKKEY12345' && b.picks.length === 3 && b.picks[2].route === 'M2'; }));
    current.__bkkMsg = null; await nav('ok'); await scene('home');
    await current.waitForFunction(() => document.querySelectorAll('.tr-panel .tr-row').length === 3 && /3/.test(document.querySelector('.tr-row b').textContent));
    check('Home lists the three routes under the calendar with their colours and minutes', await current.evaluate(() => { const r = [...document.querySelectorAll('.tr-row')], b = r[0].querySelector('.tr-badge');
      return b.textContent === '7E' && b.style.background.replace(/\s/g, '') === 'rgb(10,95,168)' && /Sample terminus/.test(r[0].textContent) && /3 min/.test(r[0].querySelector('b').textContent) && /11, 19/.test(r[0].querySelector('.tr-more').textContent)
        && !!r[0].querySelector('.tr-live') && !r[1].querySelector('.tr-live') && /now/.test(r[2].querySelector('b').textContent); }));
    check('Both stops are asked, each once', B.calls.filter(c => /^arrivals/.test(c)).length === 2, B.calls);
    await nav('up');
    check('Up from the apps focuses the departures first', (await call('where')).zone === 'transit' && await current.evaluate(() => document.querySelector('.tr-panel').classList.contains('is-focus')));
    await nav('up');
    check('Up again goes to the weather, Down comes back', (await call('where')).zone === 'weather' && (await nav('down'), (await call('where')).zone === 'transit'));
    await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.trs-stop').length === 2);
    check('OK opens every departure at the two stops, the chosen routes stand out', await current.evaluate(() => { const st = [...document.querySelectorAll('.trs-stop')], deps = [...st[0].querySelectorAll('.trs-dep')];
      return /Sample square/.test(st[0].querySelector('.trs-name').textContent) && deps.length === 6 && deps.filter(d => d.classList.contains('is-picked')).length === 5 && /100E/.test(deps[2].textContent) && !deps[2].classList.contains('is-picked')
        && /\d{1,2}:\d{2}/.test(deps[0].querySelector('small').textContent) && /Sample station/.test(st[1].textContent); }));
    await nav('back');
    check('Back closes it', (await state()).view === 'home');
    await group('connections'); await act('conn.bkk'); await act('choice.bkkShow.off'); await scene('home');
    check('Departures can be hidden', await current.evaluate(() => !document.querySelector('.tr-panel')));
    await nav('up');
    check('Hidden, Up goes to the weather', (await call('where')).zone === 'weather');
    await group('connections'); await act('conn.bkk'); await act('choice.bkkShow.on');
    check('Full view shows where each route goes', await current.evaluate(() => document.querySelectorAll('.tr-panel .tr-to').length === 3));
    await act('choice.bkkView.compact'); await scene('home');
    check('Compact view shows only the route number and when it leaves, in a narrower card', await current.evaluate(() => { const p = document.querySelector('.tr-panel');
      return p.classList.contains('is-compact') && !p.querySelector('.tr-to') && p.querySelectorAll('.tr-row .tr-badge').length === 3 && p.querySelectorAll('.tr-row .tr-times').length === 3 && p.getBoundingClientRect().width < 400 * p.getBoundingClientRect().width / p.offsetWidth; }));
    await group('connections'); await act('conn.bkk'); await act('choice.bkkView.full');
    B.key = 'OTHER'; current.__expectedFailures.push('futar.bkk.hu/api');
    await current.reload(); await ready(); await current.waitForTimeout(1500);
    await group('connections'); await act('conn.bkk');
    check('A refused key is explained in Settings', /did not accept|nem fogadta el/.test(await current.evaluate(() => document.body.innerText)));
    await act('bkk.signout'); await nav('right'); await nav('ok');
    check('Forget clears the key and the routes', await current.evaluate(() => { const b = JSON.parse(localStorage.getItem('cleanframe.bkk.v1')); return !b.key && !b.picks.length; }));
  });
  await run('Live TV: a playlist from the phone, the tile on Home, channels, groups and the remote', async () => {
    await page();
    const AV = `window.__av = { calls: [], listener: null, url: '' };
      window.webapis = { avplay: {
        open(u) { __av.calls.push('open ' + u); __av.url = u; },
        setDisplayRect(...a) { __av.calls.push('rect ' + a.join(',')); },
        setDisplayMethod(m) { __av.calls.push('method ' + m); },
        setListener(l) { __av.listener = l; },
        prepareAsync(ok, fail) { __av.calls.push('prepare'); const u = __av.url; setTimeout(() => /down/.test(u) ? fail({ name: 'PLAYER_ERROR_CONNECTION_FAILED' }) : ok(), 20); },
        play() { __av.calls.push('play'); },
        stop() { __av.calls.push('stop'); },
        close() { __av.calls.push('close'); } } };`;
    let webapisLoads = 0;
    current.__expectedFailures.push('iptv.example/epg.xml');
    await current.route('**/webapis/webapis.js', route => { webapisLoads++; return route.fulfill({ contentType: 'text/javascript', body: AV }); });
    const lines = ['#EXTM3U x-tvg-url="http://iptv.example/epg.xml"',
      '#EXTINF:-1 tvg-id="n1" tvg-chno="101" tvg-logo="http://iptv.example/logo/1.png" group-title="News",News One', 'http://iptv.example/live/u/p/1.ts',
      '#EXTINF:-1 tvg-logo="" group-title="News",News, Two', '#EXTVLCOPT:http-user-agent=Sample', 'http://iptv.example/live/u/p/2.ts',
      '#EXTINF:-1 group-title="News",Down News', 'http://iptv.example/live/u/p/down.ts'];
    for (let i = 1; i <= 14; i++) lines.push('#EXTINF:-1 group-title="Sport",Sport ' + i, 'http://iptv.example/live/u/p/s' + i + '.m3u8');
    lines.push('#EXTINF:-1,Loose music', '#EXTGRP:Music', 'http://iptv.example/live/u/p/m1.ts', '#EXTINF:-1,No group', 'http://iptv.example/live/u/p/x1.ts', 'not a stream line');
    const playlist = lines.join('\r\n') + '\r\n';
    let lists = 0;
    await current.route('http://iptv.example/**', route => { const u = route.request().url();
      if (u.includes('/get.php')) { lists++; return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'audio/x-mpegurl', body: playlist }); }
      if (u.includes('/logo/')) return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/jpeg', body: readFileSync(root + 'scripts/fixtures/still-red.jpg') });
      return route.fulfill({ status: 404, body: '' }); });
    await group('connections');
    check('Connections lists Live TV, not connected', /Live TV/.test(await current.evaluate(() => document.querySelector('[data-action="conn.livetv"]').textContent)) && /Not connected/.test(await current.evaluate(() => document.querySelector('[data-action="conn.livetv"]').textContent)));
    await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    await act('livetv.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code opens the Live TV page with a channel, a key and the phone pages code', url.startsWith('https://bathoryalex.github.io/CleanFrame/livetv/#t=framehome-tv-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('k')) && !!frag.get('o'), url);
    const enc = (keyB64, text) => { const key = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from('0123456789abcdef'), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify({ code: out.toString('base64url'), n: nonce.toString('base64url') }); };
    const address = 'http://iptv.example/get.php?username=u&password=p&type=m3u_plus&output=ts';
    current.__tvMsg = enc(frag.get('k'), address);
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    current.__tvMsg = null;
    check('The TV keeps the address and reads the playlist once', await current.evaluate(a => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).url === a, address) && lists === 1);
    await nav('ok');
    check('The Live TV settings show the channel count and only the host', await current.evaluate(() => { const t = document.querySelector('[data-action="livetv.open"]').textContent; return /19 channels/.test(t) && /iptv\.example/.test(t) && !/password|get\.php/.test(document.body.innerText); }), await current.evaluate(() => [ShoreQA.where().view, document.querySelector('[data-action="livetv.open"]') && document.querySelector('[data-action="livetv.open"]').textContent]));
    await scene('home');
    check('The tile joins Home at the end', (await state()).committed.home.at(-1) === 'livetv' && await current.evaluate(() => !!document.querySelector('[data-action="home.app.livetv"] .mark')));
    await act('home.app.livetv');
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    check('Nothing watched yet: the list opens on All channels, with the groups as tabs above it', await current.evaluate(() => {
      const g = [...document.querySelectorAll('.ltv-tabs .ltv-tab .ltv-name')].map(e => e.textContent), c = [...document.querySelectorAll('.ltv-chans .ltv-row')];
      return g.join('|') === 'All channels|News|Sport|Music|Other' && c.length === 11 && /19/.test(document.querySelector('.ltv-chans .ltv-head').textContent)
        && c[0].querySelector('.ltv-num').textContent === '101' && c[1].querySelector('.ltv-num').textContent === '2' && c[1].querySelector('.ltv-name').textContent === 'News, Two' && c[0].classList.contains('is-focus'); }));
    check('No picture yet, and the TV’s player is loaded only now', webapisLoads === 1 && await current.evaluate(() => !__av.calls.length));
    await nav('down', 'ok');
    await current.waitForFunction(() => __av.calls.includes('play'));
    check('OK plays the channel through AVPlay, full screen', await current.evaluate(() => __av.calls.join('|') === 'stop|close|open http://iptv.example/live/u/p/2.ts|rect 0,0,1920,1080|method PLAYER_DISPLAY_MODE_LETTER_BOX|prepare|play'), await current.evaluate(() => __av.calls));
    check('The page is clear over the picture and the list is closed', await current.evaluate(() => document.documentElement.classList.contains('ltv-av') && !document.querySelector('.ltv').classList.contains('has-panel')
      && getComputedStyle(document.getElementById('stage')).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(document.getElementById('scene')).visibility === 'hidden' && !!document.querySelector('.ltv object[type="application/avplayer"]')));
    check('A banner names the channel', await current.evaluate(() => document.querySelector('.ltv-banner').classList.contains('is-on') && /News, Two/.test(document.querySelector('.ltv-banner b').textContent)));
    check('The channel buttons belong to Live TV now', await current.evaluate(() => ['ChannelUp', 'ChannelDown', 'Guide'].every(k => __keys.includes(k))));
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await current.evaluate(() => { __av.calls = []; });
    await key(427); await current.waitForFunction(() => /down\.ts/.test(__av.url));
    await current.waitForFunction(() => /does not play/.test(document.querySelector('.ltv-status').textContent));
    check('CH + goes to the next channel of All channels; a stream that fails says so', await current.evaluate(() => /PLAYER_ERROR_CONNECTION_FAILED/.test(document.querySelector('.ltv-status').textContent)));
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel') && document.querySelector('.ltv-status.is-on p'));
    const note = await current.evaluate(() => { const r = document.querySelector('.ltv-status.is-on p').getBoundingClientRect(), l = document.querySelector('.ltv-chans').getBoundingClientRect(); return { left: r.left, right: r.right, list: l.right, lines: Math.round(r.height / 30) }; });
    check('With the list open the note sits right of it and stays on the screen, the long error name broken onto a line of its own', note.left >= note.list && note.right <= 1920 - 40, note);
    await current.screenshot({ path: out + 'livetv-error-note.png' });
    await nav('back');
    await key(428); await key(428);
    await current.waitForFunction(() => /1\.ts$/.test(__av.url) && __av.calls.filter(c => c === 'play').length >= 1);
    check('CH − twice goes back past it', await current.evaluate(() => ShoreQA.where().view === 'livetv' && /News One/.test(document.querySelector('.ltv-banner b').textContent)));
    await key(428);
    await current.waitForFunction(() => /x1\.ts$/.test(__av.url));
    check('CH − from the first channel goes round to the last', true);
    await nav('ok');
    check('OK opens the list on the channel being watched; All channels holds the 19 but those under Not answering', await current.evaluate(() => { const f = document.querySelector('.ltv-chans .ltv-row.is-focus'); return !!f && /No group/.test(f.textContent) && f.classList.contains('is-now') && !!f.querySelector('.ltv-live') && (() => { const m = /(\d+) of (\d+)/.exec(document.querySelector('.ltv-chans .ltv-head').textContent), d = [...document.querySelectorAll('.ltv-tab')].find(t => /Not answering/.test(t.textContent));
        return !!m && m[1] === m[2] && +m[1] + (d ? +d.querySelector('.ltv-count').textContent : 0) === 19; })(); }), await current.evaluate(() => ({ head: document.querySelector('.ltv-chans .ltv-head').textContent, focus: (document.querySelector('.ltv-chans .ltv-row.is-focus') || {}).textContent, tabs: [...document.querySelectorAll('.ltv-tab')].map(t => t.textContent) })));
    await nav('left'); await nav('right', 'right');
    check('Left goes to the group tabs (after the Search button, which lines up with the list); moving along them shows that group’s channels', await current.evaluate(() => document.querySelector('.ltv-panel').classList.contains('at-tabs') && /Sport/.test(document.querySelector('.ltv-tabs .ltv-tab.is-focus').textContent)
      && document.querySelectorAll('.ltv-chans .ltv-row').length === 11 && /Sport 1$/.test(document.querySelector('.ltv-chans .ltv-row .ltv-name').textContent)
      && document.querySelector('.ltv-tabs').getBoundingClientRect().bottom <= document.querySelector('.ltv-chans').getBoundingClientRect().top + 1 && Math.abs(document.querySelector('.ltv-chans').getBoundingClientRect().left - document.querySelector('.ltv-findbtn').getBoundingClientRect().left) < 2
      && document.querySelector('.ltv-tabs').getBoundingClientRect().left > document.querySelector('.ltv-findbtn').getBoundingClientRect().right));
    await nav('down');
    await key(428);
    check('CH − in the list turns a page', await current.evaluate(() => /Sport 12/.test(document.querySelector('.ltv-chans .ltv-row.is-focus').textContent) && /Sport 14/.test([...document.querySelectorAll('.ltv-chans .ltv-row')].at(-1).textContent)));
    await nav('ok');
    await current.waitForFunction(() => /s12\.m3u8$/.test(__av.url));
    await key(458);
    check('The programme table shows seven channels of a long group', await current.evaluate(() => document.querySelectorAll('.ltv-grid.is-on .ltg-row').length === 7 && /Sport 12/.test(document.querySelector('.ltg-row.is-focus').textContent)), await current.evaluate(() => document.querySelectorAll('.ltg-row').length));
    await key(458);
    await key(427); await key(427); await key(427);
    await current.waitForFunction(() => /s1\.m3u8$/.test(__av.url));
    check('CH + then stays in the group it was chosen from, and goes round', await current.evaluate(() => /Sport/.test(document.querySelector('.ltv-banner i').textContent)));
    await nav('back', 'back');
    check('Two quick Backs leave Live TV: the picture stops and the keys go back', (await state()).view === 'home' && await current.evaluate(() => __av.calls.slice(-2).join('|') === 'stop|close' && !document.documentElement.classList.contains('ltv-av') && !__keys.includes('ChannelUp') && !document.querySelector('.ltv').classList.contains('is-on')));
    await act('home.app.livetv');
    await current.waitForFunction(() => /s1\.m3u8$/.test(__av.url) && __av.calls.at(-1) === 'play');
    check('Opening it again tunes the channel watched last, without reading the list again', lists === 1 && await current.evaluate(() => !document.querySelector('.ltv').classList.contains('has-panel') && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).last.endsWith('s1.m3u8')));
    await current.evaluate(() => __setHidden(true));
    check('Going to the background stops the picture', await current.evaluate(() => __av.calls.at(-1) === 'close'));
    await current.evaluate(() => __setHidden(false));
    check('Coming back lands on Home', (await state()).view === 'home');
    await current.evaluate(() => { const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    await key(405);
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && window.__av && /s1\.m3u8$/.test(__av.url));
    check('A remote button set to Live TV opens it, after reading the playlist again at start', lists === 2);
    await nav('back');
    await group('connections'); await act('conn.livetv'); await act('livetv.forget'); await nav('right'); await nav('ok');
    check('Forget clears the address and takes the tile off Home', await current.evaluate(() => !localStorage.getItem('cleanframe.iptv.v1')) && !(await state()).committed.home.includes('livetv'));
  });
  await run('Live TV: more than one playlist, read side by side and shown together', async () => {
    await page();
    const H = { 'Access-Control-Allow-Origin': '*' }, hls = '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\nseg1.ts\n';
    const first = '#EXTM3U x-tvg-url="http://iptv.example/epg/a.xml"\n#EXTINF:-1 group-title="News",Harbour News\nhttp://iptv.example/live/hn.m3u8\n#EXTINF:-1 group-title="News",City 24\nhttp://iptv.example/live/c24.m3u8\n';
    const second = '#EXTM3U x-tvg-url="http://two.example/epg/b.xml"\n#EXTINF:-1 group-title="News",Bay News\nhttp://two.example/live/bn.m3u8\n#EXTINF:-1 group-title="Kids",Kids Fun\nhttp://two.example/live/kf.m3u8\n#EXTINF:-1 group-title="News",City 24 again\nhttp://iptv.example/live/c24.m3u8\n';
    const asked = [];
    for (const host of ['iptv.example', 'two.example']) await current.route('http://' + host + '/**', route => { const u = route.request().url(); asked.push(u);
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'audio/x-mpegurl', body: host === 'iptv.example' ? first : second });
      if (/\/epg\//.test(u)) return route.fulfill({ headers: H, contentType: 'text/xml', body: '<?xml version="1.0"?><tv></tv>' });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: hls }); });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.webapis = { avplay: { open() {}, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener() {}, setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {} } };' }));
    await current.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' })));
    await current.reload(); await ready();
    await current.evaluate(() => new Promise(ok => FrameIPTV.load(true, ok)));
    await group('connections'); await act('conn.livetv');
    await act('livetv.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), k = new URLSearchParams(url.split('#')[1]).get('k');
    const enc = (keyB64, text) => { const key = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from(createHash('sha256').update(text).digest().subarray(0, 16)), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify({ code: out.toString('base64url'), n: nonce.toString('base64url') }); };
    current.__tvMsg = enc(k, 'http://two.example/list.m3u8');
    await current.waitForFunction(() => FrameIPTV.lists().length === 2, null, { timeout: 15000 });
    current.__tvMsg = null;
    const st = () => current.evaluate(() => ({ lists: FrameIPTV.lists().map(l => l.host + ':' + l.count + (l.first ? '*' : '')), names: FrameIPTV.channels().map(c => c.name), groups: FrameIPTV.groups().map(g => (g.name || 'own') + ':' + g.list.length), epg: FrameIPTV.channels().length && FrameIPTV.guide ? 1 : 0, saved: JSON.parse(localStorage.getItem('cleanframe.iptv.v1')) }));
    let s = await st();
    check('A second playlist from the phone joins the first instead of replacing it', same(s.lists, ['iptv.example:2*', 'two.example:3']) && s.saved.url === 'http://iptv.example/list.m3u8' && same(s.saved.more.map(m => m.url), ['http://two.example/list.m3u8']), s);
    check('Their channels show together, each once; groups of the same name are one', same(s.names, ['Harbour News', 'City 24', 'Bay News', 'Kids Fun']) && same(s.groups, ['News:3', 'Kids:1']), s);
    for (let i = 0; i < 50 && !asked.some(u => /two\.example\/epg\/b\.xml/.test(u)); i++) await current.waitForTimeout(200);
    check('The guide files of both are read', asked.some(u => /iptv\.example\/epg\/a\.xml/.test(u)) && asked.some(u => /two\.example\/epg\/b\.xml/.test(u)), asked);
    await nav('back');
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    const rowsText = () => current.evaluate(() => [...document.querySelectorAll('[data-action^="livetv.list."]')].map(e => e.textContent));
    let rows = await rowsText();
    check('Settings list the playlists with their channels', rows.length === 2 && /iptv\.example · the first/.test(rows[0]) && /2 channels/.test(rows[0]) && /two\.example/.test(rows[1]) && /3 channels/.test(rows[1]), rows);
    await current.reload(); await ready();
    await current.evaluate(() => new Promise(ok => FrameIPTV.load(false, ok)));
    s = await st();
    check('After a restart both are read again', same(s.lists, ['iptv.example:2*', 'two.example:3']) && s.names.length === 4, s);
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    await act('livetv.list.1');
    rows = await rowsText();
    check('OK once asks for OK again', /OK again removes it/.test(rows[1]) && (await st()).lists.length === 2, rows);
    await act('livetv.list.1');
    s = await st();
    check('OK again removes the playlist and its channels; the first keeps its own', same(s.lists, ['iptv.example:2*']) && same(s.names, ['Harbour News', 'City 24']) && !(s.saved.more || []).length, s);
    /* Typed on the TV (0.80.38): the keyboard in its address mode, then the same checks. */
    await act('livetv.type');
    const kb = await current.evaluate(() => ({ view: ShoreQA.where().view, text: document.querySelector('.kb-text').textContent, quick: [...document.querySelectorAll('.kb-quick')].map(e => e.textContent), space: !!document.querySelector('.kb-space') }));
    check('Type an address opens the keyboard in its address mode: https:// to begin with, its pieces on keys of their own, no space', kb.view === 'wifitype' && kb.text === 'https://' && same(kb.quick, ['https://', '/', '.', '.m3u', '.m3u8']) && !kb.space, kb);
    await act('kb.clear');
    await kbType('http:');
    await act('kb.quick.1'); await act('kb.quick.1');
    await kbType('two'); await act('kb.quick.2'); await kbType('example'); await act('kb.quick.1'); await kbType('list'); await act('kb.quick.4');
    await current.waitForTimeout(150); await current.screenshot({ path: out + 'type-address.png' });
    check('…typed with letters and those keys', await current.evaluate(() => document.querySelector('.kb-text').textContent) === 'http://two.example/list.m3u8');
    /* The TV's own keyboard: a real text field, filled by typing (or by a phone app), Enter closes it. */
    await act('kb.native');
    check('TV keyboard puts a real text field over the address, focused, with what was typed', await current.evaluate(() => document.activeElement && document.activeElement.id === 'kbNative' && document.activeElement.value === 'http://two.example/list.m3u8'));
    await current.keyboard.press('End'); await current.keyboard.type('?x=1');
    await current.keyboard.press('Enter');
    check('What it holds comes back to the keyboard when it closes', await current.evaluate(() => document.activeElement.id !== 'kbNative' && document.querySelector('.kb-text').textContent === 'http://two.example/list.m3u8?x=1' && ShoreQA.where().view === 'wifitype'));
    for (let i = 0; i < 4; i++) await act('kb.del');
    await act('kb.ok');
    await current.waitForFunction(() => FrameIPTV.lists().length === 2, null, { timeout: 15000 });
    check('Add checks it and keeps it beside the first, as one sent from the phone', same((await st()).lists, ['iptv.example:2*', 'two.example:3']));
  });
  await run('Live TV: several addresses from the phone are checked; only the chosen ones are kept, beside the playlist', async () => {
    await page();
    const H = { 'Access-Control-Allow-Origin': '*' }, hls = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\nseg1.ts\n#EXTINF:6.0,\nseg2.ts\n';
    const playlist = '#EXTM3U\n#EXTINF:-1 group-title="News",Harbour News\nhttp://iptv.example/live/hn.m3u8\n#EXTINF:-1 group-title="News",City 24\nhttp://iptv.example/live/c24.m3u8\n';
    const asked = [];
    await current.route('http://iptv.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'audio/x-mpegurl', body: playlist });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: hls }); });
    await current.route('http://src.example/**', route => { const u = route.request().url(); asked.push(u.replace('http://src.example', ''));
      if (u.endsWith('/one/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1280x720\n\nhd/chunks.m3u8\n' });
      if (u.endsWith('/one/hd/chunks.m3u8') || u.endsWith('/two.m3u8') || u.endsWith('/c24.m3u8') || u.endsWith('/c24b.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: hls });
      if (u.endsWith('/ts1.ts')) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: Buffer.alloc(188 * 50, 0x47) });
      if (u.endsWith('/page')) return route.fulfill({ headers: H, contentType: 'text/html', body: '<!doctype html><title>x</title>' });
      return route.fulfill({ status: 404, headers: H, body: '' }); });
    current.__expectedFailures.push('src.example/dead.m3u8');
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.webapis = { avplay: { open() {}, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener() {}, setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {} } };' }));
    await current.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' })));
    await current.reload(); await ready();
    await current.evaluate(() => new Promise(ok => FrameIPTV.load(true, ok)));
    await group('connections'); await act('conn.livetv');
    check('Settings offer adding from the phone, not only replacing', await current.evaluate(() => /Add from the phone/.test(document.querySelector('[data-action="livetv.connect"]').textContent) && /checks them first/.test(document.querySelector('[data-action="livetv.connect"]').textContent)));
    await act('livetv.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), k = new URLSearchParams(url.split('#')[1]).get('k');
    const enc = (keyB64, text, extra) => { const key = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from(createHash('sha256').update(text).digest().subarray(0, 16)), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify(Object.assign({ code: out.toString('base64url'), n: nonce.toString('base64url') }, extra || {})); };
    const text = ['Sample One: http://src.example/one/index.m3u8', 'Sample Two - http://src.example/two.m3u8', 'http://src.example/dead.m3u8', 'Nature Ádám', 'http://src.example/c24.m3u8',
      'City 24 HD: http://src.example/c24b.m3u8', 'http://iptv.example/live/hn.m3u8', 'Web: http://src.example/page', 'Ts One: http://src.example/ts1.ts'].join('\n');
    const half = text.indexOf('\n', text.length >> 1);
    current.__tvMsg = [enc(k, text.slice(half), { p: 1, of: 2, id: 'abcd1234' })];
    await current.waitForTimeout(5000);
    check('One part alone is not enough: the TV waits for the rest', await current.evaluate(() => ShoreQA.where().view === 'pair' && !/Checking/.test(document.querySelector('.phone-status').textContent)));
    current.__tvMsg = [enc(k, text.slice(half), { p: 1, of: 2, id: 'abcd1234' }), enc(k, text.slice(0, half), { p: 0, of: 2, id: 'abcd1234' })];
    await current.waitForFunction(() => ShoreQA.where().view === 'ltreview' && document.querySelectorAll('.ltr-row').length, null, { timeout: 20000 });
    current.__tvMsg = null;
    const rows = () => current.evaluate(() => [...document.querySelectorAll('.ltr-row')].map(r => ({ name: r.querySelector('.alexa-name').textContent, value: r.querySelector('.alexa-value').textContent, keep: r.classList.contains('is-applied'), on: r.classList.contains('is-on') })));
    let r = await rows();
    check('The parts come together: every address is listed with its name (given, from the line above, or from the address)', same(r.map(x => x.name), ['Sample One', 'Sample Two', 'dead', 'Nature Ádám', 'City 24 HD', 'hn', 'Web']), r);
    check('Which are on air: a master list followed to its variant, a list of segments; a missing one and a web page are not', r[0].on && r[1].on && !r[2].on && /Not on air now \(HTTP 404\)/.test(r[2].value) && r[6].value === 'Not on air now (a web page)' && /src\.example\/one\/hd\/chunks\.m3u8/.test(asked.map(a => 'src.example' + a).join(' ')), r);
    check('Already there: the same name in the playlist, or the same address', /^On air · already in the playlist: City 24$/.test(r[4].value) && /already in the list as Harbour News/.test(r[5].value), r);
    check('Ticked to begin with: only what is on air and new', same(r.map(x => x.keep), [true, true, false, true, false, false, false]), r);
    await nav('down'); await nav('ok');
    for (let i = 0; i < 10; i++) await nav('down');
    r = await rows();
    check('The list scrolls to the last address, a stream whose answer is a picture (MPEG-TS)', r.at(-1).name === 'Ts One' && r.at(-1).on && r.at(-1).keep && await current.evaluate(() => /^Keep 3$/.test(document.querySelector('.ltr-acts .btn.is-focus').textContent)), r);
    await nav('ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'pair' && /Done/.test(document.querySelector('.phone-status').textContent));
    const kept = await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')));
    check('Only the ticked ones are kept as one’s own channels; the playlist stays', kept.url === 'http://iptv.example/list.m3u8' && same(kept.own.map(o => o.name), ['Sample One', 'Nature Ádám', 'Ts One']), kept);
    await nav('ok');
    await act('livetv.open');
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    check('One’s own channels are their own group after the playlist’s', await current.evaluate(() => [...document.querySelectorAll('.ltv-tabs .ltv-tab .ltv-name')].map(e => e.textContent).join('|') === 'All channels|News|My channels'
      && document.querySelectorAll('.ltv-chans .ltv-row').length === 5));
    await nav('left'); await nav('right', 'right'); await nav('down');
    check('The My channels tab shows them', await current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row .ltv-name')].map(e => e.textContent).join('|') === 'Sample One|Nature Ádám|Ts One'));
    await nav('down', 'right');
    check('A channel of one’s own can be removed from its options', await current.evaluate(() => [...document.querySelectorAll('.ltv-mi')].some(e => /Remove this channel/.test(e.textContent))));
    for (let i = 0; i < 9 && !(await current.evaluate(() => /Remove this channel/.test((document.querySelector('.ltv-mi.is-focus') || {}).textContent || ''))); i++) await nav('down');
    await nav('ok');
    check('Removing it forgets it and leaves the others', await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).own.map(o => o.name).join('|') === 'Sample One|Ts One'
      && [...document.querySelectorAll('.ltv-chans .ltv-row .ltv-name')].map(e => e.textContent).join('|') === 'Sample One|Ts One'));
  });
  await run('Live TV: what came instead of a playlist is named; a list without its first line still works', async () => {
    await page();
    let body = '<!doctype html><html><body>Login</body></html>', type = 'text/html; charset=utf-8';
    await current.route('http://iptv.example/**', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: type, body }));
    await group('connections'); await act('conn.livetv'); await act('livetv.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), k = new URLSearchParams(url.split('#')[1]).get('k');
    const enc = (keyB64, text) => { const key = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from('0123456789abcdef'), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify({ code: out.toString('base64url'), n: nonce.toString('base64url') }); };
    current.__tvMsg = enc(k, 'http://iptv.example/get.php?username=u&password=p');
    await current.waitForFunction(() => /could not be read/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    current.__tvMsg = null;
    const status = await current.evaluate(() => document.querySelector('.phone-status').textContent);
    check('A web page instead of a playlist is named with its type and size, and nothing of its content', /not an M3U playlist: a web page · text\/html · 46 B/.test(status) && !/Login|password/.test(status) && !/Sign-in/.test(status), status);
    body = '#EXTINF:-1 group-title="News",Headless One\nhttp://iptv.example/live/1.ts\n'; type = 'text/plain';
    await nav('back'); await act('livetv.refresh');
    await current.waitForFunction(() => /1 channels/.test(document.querySelector('[data-action="livetv.open"]').textContent));
    check('A list without the #EXTM3U line is read', true);
    let rawAsked = '';
    await current.route('https://raw.githubusercontent.com/**', route => { rawAsked = route.request().url(); return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1,Sample A\nhttp://iptv.example/a.m3u8\n#EXTINF:-1,Sample B\nhttp://iptv.example/b.m3u8\n' }); });
    await act('livetv.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload && /phone-dot is-waiting/.test(document.querySelector('.phone-status').innerHTML));
    const k2 = new URLSearchParams((await current.evaluate(() => document.querySelector('.phone-qr')._payload)).split('#')[1]).get('k');
    current.__tvMsg = enc(k2, 'https://github.com/sample-owner/sample-repo/blob/master/playlists/sample.m3u8');
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    current.__tvMsg = null;
    check('A GitHub file page address reads the file itself from raw.githubusercontent.com (beside a playlist already there, since 0.80.35)', rawAsked === 'https://raw.githubusercontent.com/sample-owner/sample-repo/master/playlists/sample.m3u8'
      && await current.evaluate(() => { const st = JSON.parse(localStorage.getItem('cleanframe.iptv.v1')), u = 'https://raw.githubusercontent.com/sample-owner/sample-repo/master/playlists/sample.m3u8'; return st.url === u || (st.more || []).some(m => m.url === u); }), rawAsked);
  });
  await run('Live TV: clean channel names, logos on one tile, and what is on now from the programme guide', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', calls: [], delay: 10, props: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.calls.push('open'); }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, __av.delay); }, setListener(l) { __av.l = l; },
        setStreamingProperty(k, v) { __av.props.push(k + '=' + v); }, setBufferingParam(a, b, c) { __av.props.push(a + ':' + c); },
        play() { __av.calls.push('play'); }, pause() { __av.calls.push('pause'); }, stop() { __av.calls.push('stop'); }, close() {},
        getCurrentStreamInfo() { return [{ type: 'AUDIO', extra_info: '{}' }, { type: 'VIDEO', extra_info: JSON.stringify({ Width: '1280', Height: '720', Bit_rate: '3000000' }) }]; } } };` }));
    current.__expectedFailures.push('/logo/missing.png');
    const files = ['AL1', 'AR1', 'HU1', 'DE1', 'UK1'].map(c => 'http://iptv.example/epg/epg_sample_' + c + '.xml.gz');
    const playlist = ['#EXTM3U x-tvg-url="' + files.join(', ') + '"',
      '#EXTINF:-1 tvg-name="M1" tvg-logo="http://iptv.example/logo/1.png" tvg-id="M1.hu" tvg-chno="1" tvg-country="HU" group-title="Hungary",M1 Ⓖ', 'http://iptv.example/live/m1.m3u8',
      '#EXTINF:-1 tvg-name="Viasat3." tvg-id="Viasat3.hu" tvg-chno="2" tvg-country="HU" group-title="Hungary",Viasat3.', 'http://iptv.example/live/v3.m3u8',
      '#EXTINF:-1 tvg-name="Sample TV" tvg-id="Sample.hu" tvg-chno="3" tvg-country="HU" group-title="Hungary",Sample TV Ⓨ', 'http://iptv.example/live/st.m3u8',
      '#EXTINF:-1 tvg-logo="http://iptv.example/logo/missing.png" tvg-chno="4" tvg-country="HU" group-title="Hungary",Broken Logo', 'http://iptv.example/live/bl.m3u8',
      '#EXTINF:-1 tvg-logo="http://iptv.example/logo/ink.svg" tvg-chno="5" tvg-country="HU" group-title="Hungary",No Guide', 'http://iptv.example/live/ng.m3u8'].join('\n') + '\n';
    const now = Date.now(), min = 60000, stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const prog = (ch, a, b, title, desc) => '  <programme start="' + stamp(now + a * min) + '" stop="' + stamp(now + b * min) + '" channel="' + ch + '">\n    <title lang="hu">' + title + '</title>\n' + (desc ? '    <desc lang="hu">' + desc + '</desc>\n' : '') + '  </programme>\n';
    /* Sample logos, 200 × 100: black lettering (a frame with a hole) on white; a red badge with a white
       window on white; a white disc on black; a red full badge; a navy bar, a black bar with a red square, and a black
       badge with a white window, on transparent; and one from a server without CORS. */
    const svgOf = (bg, body) => '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="' + bg + '"/>' + body + '</svg>';
    const logoSvg = { 'ink.svg': svgOf('#fff', '<path fill="#000" fill-rule="evenodd" d="M40 20h120v60H40zM70 40v20h60V40z"/>'),
      'badge.svg': svgOf('#fefefe', '<path fill="#d0021b" fill-rule="evenodd" d="M50 25h100v50H50zM85 40v20h30V40z"/>'), 'night.svg': svgOf('#000', '<circle cx="100" cy="50" r="30" fill="#fff"/>'),
      'red.svg': svgOf('#d0021b', '<rect x="60" y="30" width="80" height="40" fill="#fff"/>'), 'nocors.svg': svgOf('#fff', '<rect x="60" y="30" width="80" height="40" fill="#000"/>'),
      'navy.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="30" y="40" width="140" height="20" fill="#14215a"/></svg>',
      'dot.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="20" y="40" width="100" height="20" fill="#111"/><rect x="140" y="30" width="40" height="40" fill="#e01020"/></svg>',
      'blackbadge.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="30" y="20" width="140" height="60" fill="#000"/><rect x="60" y="38" width="80" height="24" fill="#fff"/></svg>' };
    const longDesc = 'A sample film about a quiet harbour town and the people who keep its lighthouse running through one long winter. '.repeat(13).trim();
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE tv SYSTEM "xmltv.dtd">\n<tv>\n'
      + '  <channel id="m1.HD.hu"><display-name lang="hu">M1 HD</display-name></channel>\n  <channel id="Viasat.3.hu"><display-name>Viasat 3</display-name></channel>\n  <channel id="Sample.hu"><display-name>Sample</display-name></channel>\n  <channel id="Other.hu"><display-name>Other</display-name></channel>\n'
      + prog('m1.HD.hu', -300, -30, 'Earlier show') + prog('m1.HD.hu', -30, 30, 'Evening News &amp; Weather') + prog('m1.HD.hu', 30, 90, 'Late Film', longDesc) + prog('m1.HD.hu', 3000, 3060, 'Far ahead')
      + prog('Viasat.3.hu', -10, 50, 'Crime Hour') + prog('Sample.hu', 20, 80, 'Morning Show') + prog('Other.hu', -10, 50, 'Not in the list') + '</tv>\n';
    const asked = [];
    await current.route('http://iptv.example/**', route => { const u = route.request().url(), h = { 'Access-Control-Allow-Origin': '*' };
      if (u.includes('/epg/')) { asked.push(u); return u.endsWith('_HU1.xml.gz') ? route.fulfill({ headers: h, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) }) : route.fulfill({ status: 404, headers: h, body: '' }); }
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: h, contentType: 'text/plain', body: playlist });
      if (u.endsWith('/logo/1.png')) return route.fulfill({ headers: h, contentType: 'image/jpeg', body: readFileSync(root + 'scripts/fixtures/still-red.jpg') });
      const svg = logoSvg[(u.split('/logo/')[1] || '').split('?')[0]];
      if (svg) return route.fulfill({ headers: h, contentType: 'image/svg+xml', body: svg });
      return route.fulfill({ status: 404, headers: h, body: '' }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 405, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 405, bubbles: true })); });
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    const rows = () => current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].map(r => ({ name: r.querySelector('.ltv-name').textContent, prog: r.querySelector('.ltv-prog') ? r.querySelector('.ltv-prog').textContent : '',
      img: !!r.querySelector('.ltv-logo img'), none: r.querySelector('.ltv-logo').classList.contains('is-none'), ini: getComputedStyle(r.querySelector('.ltv-ini')).display === 'none' ? '' : r.querySelector('.ltv-ini').textContent })));
    check('Circled marks and closing full stops are gone from the names', same((await rows()).map(r => r.name), ['M1', 'Viasat3', 'Sample TV', 'Broken Logo', 'No Guide']), await rows());
    await current.waitForFunction(() => document.querySelector('.ltv-chans .ltv-prog'), null, { timeout: 15000 });
    await current.waitForTimeout(300);
    await current.screenshot({ path: out + 'livetv-guide-list.jpg', quality: 90 });
    check('Of a long list of guide files only the playlist’s own country’s is read', same(asked, ['http://iptv.example/epg/epg_sample_HU1.xml.gz']), asked);
    await current.waitForFunction(() => document.querySelectorAll('.ltv-chans .ltv-logo.is-none').length === 3);
    const r = await rows();
    check('Every logo sits on the same glass tile; without one, or when it does not load, the initials stand in', r[0].img && !r[0].none && !r[0].ini && r[1].ini === 'V3' && r[2].none && r[2].ini === 'ST' && r[3].none && !r[3].img && r[3].ini === 'BL' && r[4].img && !r[4].none && !r[4].ini
      && await current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-logo')].every(e => /linear-gradient/.test(getComputedStyle(e).backgroundImage)) && new Set([...document.querySelectorAll('.ltv-chans .ltv-logo')].map(e => getComputedStyle(e).width)).size === 1), r);
    await current.waitForFunction(() => /^data:image\/png/.test(document.querySelector('.ltv-chans .ltv-row:nth-child(5) .ltv-logo img').getAttribute('src')), null, { timeout: 5000 });
    check('Every tile stays on the glass: a red picture logo, black lettering turned light, and the tiles without a logo', await current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-logo')].map(e => e.classList.contains('is-dark')).join() === 'false,false,false,false,false'));
    check('A well-known channel of a Hungarian list shows its Commons logo, with the playlist’s own kept as the fallback', await current.evaluate(() => { const img = document.querySelector('.ltv-chans .ltv-row .ltv-logo img');
      return img.getAttribute('data-logo') === 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/M1_HD_Logo.svg/330px-M1_HD_Logo.svg.png' && img.getAttribute('data-own') === 'http://iptv.example/logo/1.png'; })
      && current.__commons.some(u => /M1_HD_Logo/.test(u)));
    check('The Commons book matches by name keys, encodes the file name, and only for Hungarian lists', await current.evaluate(() => /\/6\/62\/RTL_Kett%C5%91_2024\.svg\/330px-RTL_Kett%C5%91_2024\.svg\.png$/.test(FrameLogoBook.find({ name: 'RTL Kettő HD', orig: 'RTL Kettő HD', country: 'HU' }))
      && /Film%2B\.svg/.test(FrameLogoBook.find({ name: 'Film+', orig: 'Film+', country: '' })) && FrameLogoBook.find({ name: 'M1', orig: 'M1', country: 'DE' }) === '' && FrameLogoBook.find({ name: 'Sample TV', orig: 'Sample TV' }) === ''));
    check('When the Commons logo does not load, the playlist’s own takes its place', await current.evaluate(() => { const t = document.createElement('span'), img = document.createElement('img'); t.className = 'ltv-logo'; t.appendChild(img);
      img.setAttribute('data-logo', 'https://upload.wikimedia.org/x.png'); img.setAttribute('data-own', 'http://iptv.example/logo/1.png'); ltLogoFailed(img); const a = img.getAttribute('src') === 'http://iptv.example/logo/1.png' && !img.hasAttribute('data-own');
      ltLogoFailed(img); return a && /is-none/.test(t.className) && !t.querySelector('img'); }));
    check('A logo with a white background shows without it, from the same tile', await current.evaluate(() => { const t = document.querySelector('.ltv-chans .ltv-row:nth-child(5) .ltv-logo');
      return !t.classList.contains('is-dark') && t.querySelector('img').getAttribute('data-logo') === 'http://iptv.example/logo/ink.svg'; }));
    const plain = createServer((q, res) => { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); res.end(logoSvg['nocors.svg']); });
    await new Promise(ok => plain.listen(0, '127.0.0.1', ok));
    const plainUrl = 'http://127.0.0.1:' + plain.address().port + '/logo/nocors.svg';
    current.__expectedFailures.push('/logo/nocors.svg');
    const logos = await current.evaluate(plainUrl => Promise.all(['ink', 'badge', 'night', 'red', 'navy', 'dot', 'blackbadge', 'nocors'].map(n => new Promise(done => {
      const url = n === 'nocors' ? plainUrl : 'http://iptv.example/logo/' + n + '.svg?unit', read = got => {
        if (!got.src) return done({ n, src: '', dark: got.dark });
        const img = new Image(); img.onload = () => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const px = (fx, fy) => [...x.getImageData(Math.min(img.width - 1, Math.floor(fx * img.width)), Math.min(img.height - 1, Math.floor(fy * img.height)), 1, 1).data];
          done({ n, src: 'png', dark: got.dark, w: img.width, h: img.height, corner: px(0, 0), edge: px(0.05, 0.5), mid: px(0.5, 0.5), right: px(0.92, 0.5) }); };
        img.src = got.src; };
      const now = FrameLogo.process(url, read); if (now) read(now); }))), plainUrl);
    plain.close();
    const L = Object.fromEntries(logos.map(l => [l.n, l]));
    check('A white background is cut away: black lettering turns light cream, and the paper inside the letters turns clear too', L.ink.src === 'png' && !L.ink.dark && L.ink.corner[3] === 0 && L.ink.mid[3] === 0
      && L.ink.edge[3] > 240 && L.ink.edge[0] === 246 && L.ink.edge[1] === 241 && L.ink.edge[2] === 231 && L.ink.w < 175 && L.ink.h < 90, L.ink);
    check('Around a coloured logo the white is cut away, the empty margin cropped; white inside the logo stays', L.badge.src === 'png' && L.badge.corner[3] === 0 && L.badge.edge[3] === 255 && L.badge.edge[0] > 180 && L.badge.edge[1] < 40
      && L.badge.mid[3] === 255 && L.badge.mid[0] > 240 && L.badge.mid[1] > 240 && L.badge.w < 150, L.badge);
    check('A black background is cut away too, and a light logo needs no pane', L.night.src === 'png' && !L.night.dark && L.night.corner[3] === 0 && L.night.mid[3] === 255 && L.night.mid[0] > 240, L.night);
    check('A coloured badge is the logo itself and is left as it is, on the glass; a logo whose server does not allow reading it stays too', L.red.src === '' && !L.red.dark && !L.badge.dark && L.nocors.src === '' && !L.nocors.dark, logos);
    check('Deep navy lettering keeps its hue and turns a clear blue, with no pane', L.navy.src === 'png' && !L.navy.dark && L.navy.mid[2] > 180 && L.navy.mid[2] > L.navy.mid[0] + 60 && L.navy.mid[3] === 255, L.navy);
    check('In a black logo with a red mark, the black turns cream and the red stays red', L.dot.src === 'png' && !L.dot.dark && L.dot.edge[0] === 246 && L.dot.edge[3] > 240 && L.dot.right[0] > 200 && L.dot.right[1] < 80 && L.dot.right[3] === 255, L.dot);
    check('A black badge with white lettering in it is left black, only its empty margin cropped', L.blackbadge.src === 'png' && !L.blackbadge.dark && L.blackbadge.edge[0] < 20 && L.blackbadge.edge[3] === 255 && L.blackbadge.mid[0] > 240 && L.blackbadge.w < 200, L.blackbadge);
    check('Each row says what is on now, or when the next programme starts; guide ids that differ from the playlist’s still match', r[0].prog === 'Evening News & Weather' && r[1].prog === 'Crime Hour' && /^\d{1,2}:\d\d Morning Show$/.test(r[2].prog) && !r[3].prog && !r[4].prog, r);
    check('Programmes of channels not in the list are not kept', await current.evaluate(() => FrameIPTV.guide().state === 'ready' && FrameIPTV.guide().channels === 3));
    await nav('ok');
    await current.waitForFunction(() => /m1\.m3u8$/.test(__av.url) && document.querySelector('.ltv-banner.is-on .ltv-epg'));
    check('The banner shows the programme now with its times and progress, and the next one', await current.evaluate(() => { const b = document.querySelector('.ltv-banner'), w = parseFloat(b.querySelector('.ltv-bfoot .ltv-shift.is-prog .ltv-shift-fill').style.width);
      return /M1/.test(b.querySelector('.ltv-bcopy b').textContent) && /^\d{1,2}:\d\d–\d{1,2}:\d\d$/.test(b.querySelector('.ltv-epg-now em').textContent) && b.querySelector('.ltv-epg-now b').textContent === 'Evening News & Weather'
        && w > 40 && w < 60 && /Late Film/.test(b.querySelector('.ltv-epg-next').textContent) && !!b.querySelector('.ltv-logo img'); }));
    check('One bar for the programme: in the row under it, from its start to its end, none beside the title', await current.evaluate(() => { const b = document.querySelector('.ltv-banner'), f = b.querySelector('.ltv-bfoot .ltv-shift.is-prog'), em = b.querySelector('.ltv-epg-now em').textContent.split('–');
      return b.querySelectorAll('.ltv-shift-bar').length === 1 && !b.querySelector('.ltv-epg-bar') && f.querySelector('.ltv-shift-time').textContent === em[0] && f.querySelector('.ltv-shift-end').textContent === em[1] && !f.querySelector('.ltv-shift-dot'); }));
    check('With the banner the time of day is in the top right corner', await current.evaluate(() => { const c = document.querySelector('.ltv-clock.is-on'), r = c && c.getBoundingClientRect(), d = new Date();
      return !!c && r.right > innerWidth * 0.85 && r.top < innerHeight * 0.1 && c.textContent === d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }));
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await current.evaluate(() => ShoreQA.clockFormat('12')); await key(457); await current.waitForTimeout(300);
    check('With the 12-hour clock in Settings it reads 12-hour with AM/PM', await current.evaluate(() => { const c = document.querySelector('.ltv-clock.is-on'), d = new Date(), h = d.getHours();
      return !!c && c.textContent === (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + (h < 12 ? 'AM' : 'PM') && !!c.querySelector('small'); }), await current.evaluate(() => (document.querySelector('.ltv-clock') || {}).textContent));
    await current.evaluate(() => ShoreQA.clockFormat('24')); await key(457); await current.waitForTimeout(300);
    await current.waitForTimeout(400);
    await current.screenshot({ path: out + 'livetv-guide-banner.jpg', quality: 90 });
    const back = await current.evaluate(async parts => { FrameEPG.noNative = true; const out = [];
      for (const b64 of parts) { const bin = atob(b64), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
        out.push(await new Promise(res => FrameEPG._gunzip(b, raw => res(raw ? new TextDecoder().decode(raw) : null)))); }
      FrameEPG.noNative = false; return out; }, [0, 1, 6, 9].map(level => gzipSync(Buffer.from(xml.repeat(60)), { level }).toString('base64')));
    const titleAt = () => current.evaluate(() => { const r = document.querySelector('.ltv-epg-now b').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; });
    const before = await titleAt();
    await current.waitForFunction(() => document.querySelector('.ltv-banner .ltv-q'));
    check('The picture size arrives in its own corner: the programme title does not move', same(await titleAt(), before), [before, await titleAt()]);
    check('The banner names the picture’s size and bit rate, and adaptive streams start at their best quality with a few seconds in hand', await current.evaluate(() => document.querySelector('.ltv-banner .ltv-q').textContent === '720p · 3.0 Mbit/s'
      && __av.props.includes('ADAPTIVE_INFO=STARTBITRATE=HIGHEST') && __av.props.includes('PLAYER_BUFFER_FOR_PLAY:6')), await current.evaluate(() => __av.props));
    await current.evaluate(() => { __av.l.onbufferingstart(); __av.l.onbufferingcomplete(); __av.l.onbufferingstart(); __av.l.onbufferingcomplete(); });
    await current.waitForFunction(() => document.querySelector('.ltv-q.is-warn'));
    check('Each time the picture stops to load after it started is counted in the banner', await current.evaluate(() => document.querySelector('.ltv-q.is-warn').textContent === '2 stalls'));
    /* Automatic: two stops within two minutes mark the channel slow; without timeshift it plays on, and says what would help. */
    await current.waitForFunction(() => /server sends the picture late\. With Timeshift/.test(document.querySelector('.ltv-note').textContent), null, { timeout: 3000 }).catch(() => {});
    check('A channel that stops twice soon is remembered as slow; without timeshift it plays on and says that timeshift would help', await current.evaluate(() => __av.calls.filter(c => c === 'open').length === 1
      && /server sends the picture late\. With Timeshift to a USB drive on/.test(document.querySelector('.ltv-note').textContent)
      && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).slow['http://iptv.example/live/m1.m3u8'] === '1'), await current.evaluate(() => [__av.calls, (document.querySelector('.ltv-note') || {}).textContent]));
    await current.evaluate(() => { __av.l.onbufferingstart(); });
    await current.waitForFunction(() => /The server sends the picture late…/.test(document.querySelector('.ltv-status').textContent), null, { timeout: 3000 }).catch(() => {});
    check('A playing channel that stops says the server is late, not “Still connecting”', await current.evaluate(() => document.querySelector('.ltv-status').textContent.trim() === 'The server sends the picture late…'), await current.evaluate(() => document.querySelector('.ltv-status').textContent));
    await current.evaluate(() => { __av.l.onbufferingcomplete(); });
    check('Play and pause belong to Live TV while it is open', await current.evaluate(() => ['MediaPlayPause', 'MediaPlay', 'MediaPause'].every(k => __keys.includes(k))));
    await key(10252);
    check('Play/pause pauses the channel and says for how long on the programme’s bar (a dot where it paused), with no box over the picture', await current.evaluate(() => __av.calls.at(-1) === 'pause' && !document.querySelector('.ltv-status').classList.contains('is-on') && document.querySelector('.ltv-banner .ltv-shift.is-paused.is-prog .ltv-shift-ico svg') && document.querySelector('.ltv-banner .ltv-shift.is-paused .ltv-shift-dot') && /0:0\d/.test(document.querySelector('.ltv-shift-time').textContent) && document.querySelector('.ltv-banner').classList.contains('is-on')));
    await current.waitForTimeout(300);
    await current.screenshot({ path: out + 'livetv-paused.jpg', quality: 90 });
    await key(10252);
    check('Play/pause again goes on', await current.evaluate(() => __av.calls.at(-1) === 'play' && !document.querySelector('.ltv-status').classList.contains('is-on')));
    await current.evaluate(() => { __av.delay = 1500; });
    await key(427);
    await current.waitForFunction(() => /v3\.m3u8$/.test(__av.url));
    check('While a channel tunes a ring turns, with no words', await current.evaluate(() => !!document.querySelector('.ltv-status.is-on.is-wait .ltv-spin svg') && !document.querySelector('.ltv-status').textContent.trim()
      && getComputedStyle(document.querySelector('.ltv-spin svg')).animationName === 'ltv-turn'));
    await current.waitForTimeout(300);
    await current.screenshot({ path: out + 'livetv-tuning.jpg', quality: 90 });
    await current.waitForFunction(() => !document.querySelector('.ltv-status').classList.contains('is-on'), null, { timeout: 5000 });
    await current.evaluate(() => { __av.delay = 10; });
    await nav('ok'); await nav('right');
    check('Right in the channel list offers favourite, hide, a name of one’s own and the programme guide for that channel', await current.evaluate(() => document.querySelector('.ltv-menu').classList.contains('is-on') && [...document.querySelectorAll('.ltv-mi')].map(e => e.textContent).join('|') === 'Add to favourites|Hide from the list|Rename|Programme guide…|Logo…|Add to a group…|Pictureas it comes|Sleep timeroff|Select several…'));
    await current.screenshot({ path: out + 'livetv-options.jpg', quality: 90 });
    await nav('ok');
    const names = () => current.evaluate(() => ({ groups: [...document.querySelectorAll('.ltv-tabs:not([hidden]) .ltv-tab .ltv-name')].map(e => e.textContent), chans: [...document.querySelectorAll('.ltv-chans .ltv-row .ltv-name')].map(e => e.textContent), fav: [...document.querySelectorAll('.ltv-chans .ltv-row')].filter(r => r.querySelector('.ltv-mark.is-fav')).map(r => r.querySelector('.ltv-name').textContent) }));
    let seen = await names();
    check('A favourite gets a star and the Favourites group comes first', same(seen.groups, ['Favourites', 'All channels']) && same(seen.fav, ['Viasat3']), seen);
    await nav('down', 'down', 'right', 'down', 'ok');
    seen = await names();
    check('A hidden channel leaves All channels and waits under Hidden', same(seen.groups, ['Favourites', 'All channels', 'Hidden']) && same(seen.chans, ['M1', 'Viasat3', 'Sample TV', 'No Guide'])
      && await current.evaluate(() => { const s = JSON.parse(localStorage.getItem('cleanframe.iptv.v1')); return s.fav.length === 1 && s.fav[0].endsWith('v3.m3u8') && s.hide.length === 1 && s.hide[0].endsWith('bl.m3u8'); }), seen);
    await nav('up', 'up', 'up', 'up');
    await current.waitForTimeout(300);
    await current.screenshot({ path: out + 'livetv-tabs.jpg', quality: 90 });
    check('Up from the first channel reaches the group tabs', await current.evaluate(() => document.querySelector('.ltv-panel').classList.contains('at-tabs') && /All channels/.test(document.querySelector('.ltv-tab.is-focus').textContent)));
    check('A channel that dropped the rest of its name finds its guide by the first word, only when no other channel shares it', await current.evaluate(() => {
      const m = new FrameEPG._Matcher([{ n: 0, name: 'RTL Klub', id: 'RTLKlub.hu' }, { n: 1, name: 'RTL Kettő', id: 'RTLKetto.hu' }, { n: 2, name: 'Sláger FM' }]), ids = ['RTL.hu', 'RTL.KETTŐ.hu', 'Sláger.TV.hu'];
      m.names = { 'RTL.hu': ['RTL'], 'RTL.KETTŐ.hu': ['RTL KETTŐ'], 'Sláger.TV.hu': ['Sláger TV'] };
      [1, 2, 3].forEach(st => ids.forEach(id => m.channels(id, st)));
      return m.taken[0] === 'RTL.hu' && m.taken[1] === 'RTL.KETTŐ.hu' && !m.taken[2]; }));
    await nav('back');
    await key(458);
    const grid = () => current.evaluate(() => ({ on: document.querySelector('.ltv-grid').classList.contains('is-on'), rows: [...document.querySelectorAll('.ltg-row .ltv-name')].map(e => e.textContent), title: (document.querySelector('.ltg-copy h2') || {}).textContent,
      focus: (document.querySelector('.ltg-cell.is-focus b') || {}).textContent, row: (document.querySelector('.ltg-row.is-focus .ltv-name') || {}).textContent, now: !!document.querySelector('.ltg-now'), ticks: document.querySelectorAll('.ltg-ticks span').length }));
    let gr = await grid();
    check('Guide opens the programme table of the channels being watched, on the channel and programme now', gr.on && same(gr.rows, ['M1', 'Viasat3', 'Sample TV', 'No Guide']) && gr.row === 'Viasat3' && gr.focus === 'Crime Hour' && gr.title === 'Crime Hour' && gr.now && gr.ticks === 5, gr);
    await nav('up', 'right');
    gr = await grid();
    check('Up changes the channel and Right goes to the next programme', gr.row === 'M1' && gr.focus === 'Late Film' && gr.title === 'Late Film', gr);
    await current.screenshot({ path: out + 'livetv-table.jpg', quality: 90 });
    const more = () => current.evaluate(() => { const m = document.querySelector('.ltg-more'), t = m && m.querySelector('.ltg-more-text'); return m ? { title: m.querySelector('h2').textContent, text: t.textContent, top: t.scrollTop, more: t.classList.contains('has-more') } : null; });
    await current.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 13, bubbles: true })));
    check('A short wait while OK is held opens nothing yet', !(await more()));
    await current.waitForTimeout(750);
    let mo = await more();
    check('OK held in the table opens the programme’s whole description, more than fits above the table', !!mo && mo.title === 'Late Film' && mo.text === longDesc && mo.more && mo.top === 0, mo);
    await current.waitForTimeout(200);
    await current.screenshot({ path: out + 'livetv-about.jpg', quality: 90 });
    await current.evaluate(() => document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 13, bubbles: true })));
    check('Letting go of OK after the description opened watches nothing', await current.evaluate(() => /v3\.m3u8$/.test(__av.url) && document.querySelector('.ltv-grid').classList.contains('is-on')));
    await nav('down', 'down');
    mo = await more();
    check('Down scrolls the description', mo && mo.top > 100, mo);
    await nav('back');
    check('Back closes the description and stays in the table', !(await more()) && (await grid()).on && (await grid()).focus === 'Late Film');
    await key(457);
    check('The Info button opens it too, and closes it again', (await more() || {}).title === 'Late Film');
    await key(457);
    check('The table keeps the hints clear of its last row and gives the description five lines', !(await more()) && await current.evaluate(() => getComputedStyle(document.querySelector('.ltg-desc')).webkitLineClamp === '5'
      && document.querySelector('.ltg-rows').getBoundingClientRect().top + 7 * 72 + 6 * 6 <= document.querySelector('.ltv-hint').getBoundingClientRect().top - 20 * innerHeight / 1080));
    await nav('left');
    check('Left goes back', (await grid()).focus === 'Evening News & Weather');
    await nav('down', 'down');
    gr = await grid();
    check('A channel with nothing at that time says so', gr.row === 'Sample TV' && gr.title === 'No programme in the guide for this time' && !gr.focus, gr);
    await nav('right');
    check('Right finds its next programme', (await grid()).focus === 'Morning Show');
    /* OK on a programme still to come sets a reminder (a bell on it) and takes it back again. */
    await key(13);
    const bell = () => current.evaluate(() => ({ on: !!document.querySelector('.ltv-grid.is-on'), cell: !!document.querySelector('.ltg-cell.is-focus.is-remind .ltv-ico'), chip: !!document.querySelector('.ltg-info .ltg-live.is-remind'), hint: document.querySelector('.ltv-hint').textContent, saved: (JSON.parse(localStorage.getItem('cleanframe.iptv.v1') || '{}').remind || []).map(r => r.t) }));
    let b1 = await bell();
    check('OK on a programme to come sets a reminder and keeps the table open', b1.on && b1.cell && b1.chip && b1.saved.join() === 'Morning Show' && /No reminder/.test(b1.hint), b1);
    await key(13);
    b1 = await bell();
    check('OK again takes the reminder back', b1.on && !b1.cell && !b1.chip && !b1.saved.length && /Remind me/.test(b1.hint), b1);
    await nav('left');
    check('Before it, nothing in the guide', !(await grid()).focus, await grid());
    await key(13);
    await current.waitForFunction(() => /st\.m3u8$/.test(__av.url));
    check('OK pressed briefly watches that channel and closes the table', !(await grid()).on);
    /* A name of one's own: typed with the on-screen keyboard; "OTHER" finds the guide's "Other". */
    const progOf = name => current.evaluate(n => { const r = [...document.querySelectorAll('.ltv-chans .ltv-row')].find(x => x.querySelector('.ltv-name').textContent === n); return r ? (r.querySelector('.ltv-prog') || {}).textContent || '' : null; }, name);
    await nav('ok', 'down', 'right', 'down', 'down', 'ok');
    const typing = await current.evaluate(() => ({ view: ShoreQA.where().view, text: document.body.innerText }));
    check('Rename opens the keyboard with the channel’s name, and the channel stops meanwhile', typing.view === 'wifitype' && /Channel name/.test(typing.text) && /No Guide/.test(typing.text) && await current.evaluate(() => __av.calls.at(-1) === 'stop'), typing.view);
    await act('kb.clear');
    const emptied = await current.evaluate(() => document.body.innerText);
    check('With the name deleted, the playlist’s own name shows as the way back', /The playlist’s name: No Guide/.test(emptied), emptied.slice(0, 400));
    await kbType('OTHER');
    await act('kb.ok');
    await current.waitForFunction(() => /st\.m3u8$/.test(__av.url) && __av.calls.at(-1) === 'play' && document.querySelector('.ltv.has-panel'));
    check('Saving goes back to the list where it was, and the channel plays again', await current.evaluate(() => ShoreQA.where().view === 'livetv' && document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-name').textContent === 'OTHER'
      && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).names['http://iptv.example/live/ng.m3u8'] === 'OTHER'), await current.evaluate(() => [ShoreQA.where().view, (document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-name') || {}).textContent, localStorage.getItem('cleanframe.iptv.v1')]));
    await current.waitForFunction(() => FrameIPTV.guide().state === 'ready' && FrameIPTV.hasGuide(4), null, { timeout: 15000 });
    await current.waitForTimeout(100);
    check('A channel without a guide is matched again by its new name', await progOf('OTHER') === 'Not in the list', await progOf('OTHER'));
    /* Pairing by hand. */
    await nav('up', 'right', 'down', 'down', 'down', 'ok');
    const pick = () => current.evaluate(() => { const p = document.querySelector('.ltv-pick.is-on'); return p ? { head: p.querySelector('h2').textContent, rows: [...p.querySelectorAll('.ltp-row b')].map(e => e.textContent), focus: p.querySelector('.ltp-row.is-focus b').textContent,
      tick: [...p.querySelectorAll('.ltp-row')].filter(r => r.querySelector('.ltp-tick svg')).map(r => r.querySelector('b').textContent).join('|') } : null; });
    let pk = await pick();
    check('Programme guide… lists Automatic, none, the likely match, then every guide channel by name', !!pk && pk.head === 'Sample TV' && same(pk.rows, ['Automatic', 'No programme guide', 'Sample', 'M1 HD', 'Other', 'Viasat 3']) && pk.focus === 'Automatic' && pk.tick === 'Automatic', pk);
    await nav('right');
    check('Right jumps to the guide’s channels by letter', (await pick()).focus === 'M1 HD');
    await nav('right', 'right', 'left');
    check('Left jumps back a letter', (await pick()).focus === 'Other');
    await nav('right');
    await current.screenshot({ path: out + 'livetv-pair.jpg', quality: 90 });
    await nav('ok');
    check('Choosing one keeps the pairing', !(await pick()) && await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).epg['http://iptv.example/live/st.m3u8'] === 'Viasat.3.hu'));
    await current.waitForFunction(() => { const r = [...document.querySelectorAll('.ltv-chans .ltv-row')].find(x => x.querySelector('.ltv-name').textContent === 'Sample TV'); return r && /Crime Hour/.test(r.textContent); }, null, { timeout: 15000 });
    check('The guide is read again with the channel paired by hand, beside the channel it matched by itself', await progOf('Sample TV') === 'Crime Hour' && await progOf('Viasat3') === 'Crime Hour');
    await nav('up', 'up', 'right', 'down', 'down', 'down', 'ok', 'down', 'ok');
    await current.waitForFunction(() => FrameIPTV.guide().state === 'ready' && !FrameIPTV.hasGuide(0), null, { timeout: 15000 });
    check('No programme guide keeps a channel from a wrong match', await progOf('M1') === '' && await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).epg['http://iptv.example/live/m1.m3u8'] === '-'));
    check('Suggestions put the same key first, then a guide name wholly inside this one, then shared words', await current.evaluate(() => FrameEPG.suggest({ name: 'RTL Klub', id: 'RTLKlub.hu' }, [{ id: 'RTL.Kettő.hu', name: 'RTL Kettő' }, { id: 'Sport1.hu', name: 'Sport 1' }, { id: 'RTL.hu', name: 'RTL' }, { id: 'RTLKlub.hu', name: 'RTL Klub' }]).map(g => g.id).join('|') === 'RTLKlub.hu|RTL.hu|RTL.Kettő.hu'));
    await nav('back');
    check('Without the browser’s own unpacking, the built-in inflate gives the same text (stored, fast and best compression)', back.every(t => t === xml.repeat(60)), back.map(t => t && t.length));
    await nav('back');
    await group('connections'); await act('conn.livetv');
    check('Load ahead is automatic, and says how many channels load more', await current.evaluate(() => /Load ahead: automatic.*\(1 so far\)/.test(document.querySelector('[data-action="livetv.buffer"]').textContent)), await current.evaluate(() => document.querySelector('[data-action="livetv.buffer"]').textContent));
    await act('livetv.buffer');
    check('OK sets it to 6 seconds for every channel and forgets the slow ones', await current.evaluate(() => /Load ahead: 6 seconds/.test(document.querySelector('[data-action="livetv.buffer"]').textContent) && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).buf === 6 && !Object.keys(JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).slow).length));
    await act('livetv.buffer');
    check('Load ahead goes from 6 to 15 seconds and is kept', await current.evaluate(() => /Load ahead: 15 seconds/.test(document.querySelector('[data-action="livetv.buffer"]').textContent) && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).buf === 15));
    const rowOf = async target => { for (let i = 0; i < 14; i++) { const d = await current.evaluate(t => { const all = [...document.querySelectorAll('#appearanceRows [data-action]')].map(e => e.getAttribute('data-action')); return all.indexOf(t) - all.indexOf(ShoreQA.state().focusAction); }, target); if (!d) break; await nav(d > 0 ? 'down' : 'up'); } return current.evaluate(t => { const r = document.querySelector('[data-action="' + t + '"]'), v = r.querySelector('.set-value'), l = r.querySelector('.set-label'); return { focus: ShoreQA.state().focusAction, hint: document.getElementById('appearanceDesc').textContent, chev: !!r.querySelector('.set-chev'), value: v ? v.textContent : '', wraps: v ? v.scrollWidth <= v.clientWidth + 1 : false, under: v && l ? v.getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 2 : false, cut: !!l && l.scrollWidth > l.clientWidth + 1 }; }, target); };
    const buf = await rowOf('livetv.buffer');
    check('A row that changes its value says Change on OK, with no ▸ at its end', buf.focus === 'livetv.buffer' && /^OK\s*Change/.test(buf.hint) && !buf.chev, buf);
    check('…and its long description goes under the name in full, wrapping instead of “…”, without “OK changes it”', buf.under && buf.wraps && !buf.cut && !/OK changes it/.test(buf.value), buf);
    const opens = await rowOf('livetv.open');
    check('A row that opens something still says Open, with its ▸', opens.focus === 'livetv.open' && /^OK\s*Open/.test(opens.hint) && opens.chev, opens);
    await current.screenshot({ path: out + 'settings-livetv-rows.png' });
    check('Settings say how many channels the guide covers', await current.evaluate(() => /5 channels · iptv\.example · Programme guide for 3 channels/.test(document.querySelector('[data-action="livetv.open"]').textContent)), await current.evaluate(() => document.querySelector('[data-action="livetv.open"]').textContent));
  });
  await run('Live TV: tabs arranged by hand, a logo of one’s choice, and reminders for programmes to come', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', calls: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.calls.push('open'); }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.calls.push('play'); }, pause() {}, stop() {}, close() {}, getCurrentStreamInfo() { return []; } } };` }));
    const playlist = ['#EXTM3U x-tvg-url="http://iptv.example/epg/guide_HU1.xml.gz"',
      '#EXTINF:-1 tvg-id="RTLKlub.hu" tvg-country="HU" tvg-logo="http://iptv.example/logo/rtl.svg" group-title="News",RTL Klub HD', 'http://iptv.example/live/rtl.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="News",Harbour News', 'http://iptv.example/live/hn.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="Films",Film Night', 'http://iptv.example/live/fn.m3u8',
      '#EXTINF:-1 tvg-id="Kids.hu" tvg-country="HU" group-title="Kids",Kids Corner', 'http://iptv.example/live/kc.m3u8'].join('\n') + '\n';
    const now = Date.now(), stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="Kids.hu"><display-name>Kids Corner</display-name></channel>\n'
      + '  <programme start="' + stamp(now - 1800000) + '" stop="' + stamp(now + 90000) + '" channel="Kids.hu"><title>Morning Tales</title></programme>\n'
      + '  <programme start="' + stamp(now + 90000) + '" stop="' + stamp(now + 3600000) + '" channel="Kids.hu"><title>Cartoon Hour</title></programme>\n</tv>\n';
    const H = { 'Access-Control-Allow-Origin': '*' };
    await current.route('http://iptv.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: playlist });
      if (u.endsWith('.xml.gz')) return route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) });
      if (u.endsWith('/logo/rtl.svg')) return route.fulfill({ headers: H, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="20" y="20" width="160" height="60" fill="#e01020"/></svg>' });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    const tabs = () => current.evaluate(() => [...document.querySelectorAll('.ltv-tab')].map(t => t.querySelector('.ltv-name').textContent + (t.classList.contains('is-focus') ? '*' : '') + (t.classList.contains('is-moving') ? '~' : '')));
    const menu = () => current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent + (m.classList.contains('is-focus') ? '*' : '')));
    const saved = () => current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')));
    check('The tabs: All channels, then the playlist’s groups as it has them', same(await tabs(), ['All channels', 'News', 'Films', 'Kids']), await tabs());
    await nav('up', 'right');
    check('On a group of the playlist, OK offers its options', same(await tabs(), ['All channels', 'News*', 'Films', 'Kids']) && /Group options/.test(await current.evaluate(() => document.querySelector('.ltv-hint').textContent)));
    await nav('left');
    await nav('ok');
    check('All channels has only the order in its options; Down goes to the channels', same(await menu(), ['Order: As in the playlist*']), await menu());
    await nav('back', 'right', 'ok');
    check('The group’s options: rename, move and hide', same(await menu(), ['Rename*', 'Move', 'Hide this group', 'Order: As in the playlist']), await menu());
    await nav('down', 'ok');
    check('Move: the tab is marked and the hints say how', same(await tabs(), ['All channels', 'News*~', 'Films', 'Kids']) && /Move the group/.test(await current.evaluate(() => document.querySelector('.ltv-hint').textContent)), await tabs());
    await nav('right');
    check('Right moves it past the next group', same(await tabs(), ['All channels', 'Films', 'News*~', 'Kids']), await tabs());
    await nav('left', 'left');
    check('It does not pass All channels', same(await tabs(), ['All channels', 'News*~', 'Films', 'Kids']), await tabs());
    await nav('right', 'right', 'ok');
    check('OK keeps the new order, and the TV remembers it', same(await tabs(), ['All channels', 'Films', 'Kids', 'News*']) && same((await saved()).tabs.order, ['g:Films', 'g:Kids', 'g:News']), [await tabs(), (await saved()).tabs]);
    await nav('ok', 'ok');
    const typing = await current.evaluate(() => ({ view: ShoreQA.where().view, text: document.body.innerText }));
    check('Rename opens the keyboard with the group’s name', typing.view === 'wifitype' && /Group name/.test(typing.text) && /News/.test(typing.text), typing.view);
    await act('kb.clear');
    check('With the name deleted, the playlist’s own name shows as the way back', /The playlist’s name: News/.test(await current.evaluate(() => document.body.innerText)));
    await kbType('HÍREK');
    await act('kb.ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && document.querySelector('.ltv.has-panel .ltv-tab'));
    check('Saved: the tab has its new name and keeps the focus', same(await tabs(), ['All channels', 'Films', 'Kids', 'HÍREK*']) && (await saved()).tabs.names['g:News'] === 'HÍREK', [await tabs(), (await saved()).tabs]);
    await nav('left', 'ok', 'down', 'down', 'ok');
    check('Hide this group: its tab goes, its channels stay in All channels', same(await tabs(), ['All channels', 'Films', 'HÍREK*']) && same((await saved()).tabs.hidden, ['g:Kids'])
      && await current.evaluate(() => FrameIPTV.channels().length === 4), await tabs());
    await nav('ok');
    check('The options then offer the hidden group back', same(await menu(), ['Rename*', 'Move', 'Hide this group', 'Show 1 hidden group', 'Order: As in the playlist']), await menu());
    await nav('back');
    /* Settings: the groups as the playlist has them again. */
    await nav('back');
    await current.waitForFunction(() => ShoreQA.where().view !== 'livetv');
    await group('connections'); await act('conn.livetv');
    check('Settings offer the groups as the playlist has them, and say what is changed', await current.evaluate(() => { const r = document.querySelector('[data-action="livetv.tabs"]'); return !!r && /Groups as the playlist has them/.test(r.textContent) && /1 hidden group/.test(r.textContent) && /1 renamed/.test(r.textContent); }));
    await act('livetv.tabs');
    check('…and undo it', same((await saved()).tabs, { order: [], names: {}, hidden: [] }) && await current.evaluate(() => !document.querySelector('[data-action="livetv.tabs"]')));
    /* A logo of one's choice, in the channel's options. */
    await act('livetv.open');
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    check('The tabs are the playlist’s again', same((await tabs()).map(x => x.replace('*', '')), ['All channels', 'News', 'Films', 'Kids']), await tabs());
    await nav('right');
    check('A channel with logos to choose from has Logo… in its options', (await menu()).includes('Logo…'), await menu());
    await nav('down', 'down', 'down', 'down', 'ok');
    const pick = () => current.evaluate(() => ({ head: (document.querySelector('.ltv-pick.is-on .ltp-head p') || {}).textContent, rows: [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.classList.contains('is-focus') ? '*' : '') + (r.querySelector('.ltp-tick .ltv-ico') ? '✓' : '')),
      imgs: [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => (r.querySelector('.ltv-logo img') || { getAttribute: () => '' }).getAttribute('data-logo')) }));
    let pk = await pick();
    check('It lists every logo with a preview: automatic, the Commons ones (the current one first), the playlist’s own and none', pk.head === 'Logo for this channel'
      && same(pk.rows, ['Automatic*✓', 'RTL (Hungary) (2022)', 'RTL Klub (2017)', 'RTL Klub logo', 'RTL Klub', 'The playlist’s logo', 'No logo'])
      && /RTL_\(Hungary\)_\(2022\)/.test(pk.imgs[0]) && /RTL_Klub_\(2017\)/.test(pk.imgs[2]) && pk.imgs[5] === 'http://iptv.example/logo/rtl.svg' && pk.imgs[6] === '', pk);
    await current.waitForTimeout(300);
    await current.screenshot({ path: out + 'livetv-logo-pick.jpg', quality: 90 });
    await nav('down', 'down', 'ok');
    const logoNow = () => current.evaluate(() => (document.querySelector('.ltv-chans .ltv-row .ltv-logo img') || { getAttribute: () => '' }).getAttribute('data-logo'));
    check('The chosen logo shows in the list and is remembered', /RTL_Klub_\(2017\)/.test(await logoNow()) && /RTL_Klub_\(2017\)/.test((await saved()).logo['http://iptv.example/live/rtl.m3u8']) && !(await pick()).head, await logoNow());
    await nav('right', 'down', 'down', 'down', 'down', 'ok');
    check('The choice is ticked when the list opens again', (await pick()).rows[2] === 'RTL Klub (2017)*✓', await pick());
    await nav('down', 'down', 'down', 'down', 'ok');
    check('No logo: the initials', await current.evaluate(() => document.querySelector('.ltv-chans .ltv-row .ltv-logo').classList.contains('is-none') && !document.querySelector('.ltv-chans .ltv-row:first-child .ltv-logo img')));
    await nav('right', 'down', 'down', 'down', 'down', 'ok', 'up', 'ok');
    check('The playlist’s own logo', (await logoNow()) === 'http://iptv.example/logo/rtl.svg', await logoNow());
    await nav('right', 'down', 'down', 'down', 'down', 'ok', 'up', 'up', 'up', 'up', 'up', 'up', 'ok');
    check('Automatic again: the Commons logo', /RTL_\(Hungary\)_\(2022\)/.test(await logoNow()) && !(await saved()).logo['http://iptv.example/live/rtl.m3u8'], await logoNow());
    await nav('down', 'right');
    check('Every channel has Logo…, one without any logo too', (await menu()).includes('Logo…'), await menu());
    await nav('back');
    /* A reminder: set in the programme table, announced while watching another channel. */
    await nav('ok');
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url));
    await current.waitForFunction(() => FrameIPTV.guide().state === 'ready', null, { timeout: 15000 });
    await key(458);
    await current.waitForFunction(() => document.querySelector('.ltv-grid.is-on'));
    const grid = () => current.evaluate(() => ({ row: (document.querySelector('.ltg-row.is-focus .ltv-name') || {}).textContent, title: document.querySelector('.ltg-info h2').textContent }));
    for (let i = 0; i < 4 && (await grid()).row !== 'Kids Corner'; i++) await nav('down');
    await nav('right');
    check('In the table, a programme to come on another channel', (await grid()).row === 'Kids Corner' && (await grid()).title === 'Cartoon Hour', await grid());
    await nav('ok', 'back');
    check('OK set its reminder', same((await saved()).remind.map(r => r.t + '@' + r.c), ['Cartoon Hour@Kids Corner']), (await saved()).remind);
    await current.waitForFunction(() => document.querySelector('.ltv-alert.is-on'), null, { timeout: 45000 });
    const alert = await current.evaluate(() => ({ text: document.querySelector('.ltv-alert').textContent, video: __av.url }));
    check('A minute before it starts, a notice names the programme and the channel, while the other channel plays on', /Cartoon Hour/.test(alert.text) && /Kids Corner/.test(alert.text) && /Starts at \d{1,2}:\d\d/.test(alert.text)
      && /Switch to it/.test(alert.text) && /Not now/.test(alert.text) && /hn\.m3u8$/.test(alert.video), alert);
    await current.waitForTimeout(400);
    await current.screenshot({ path: out + 'livetv-reminder.jpg', quality: 90 });
    await nav('ok');
    await current.waitForFunction(() => /kc\.m3u8$/.test(__av.url));
    check('OK switches to it; the reminder is done', await current.evaluate(() => !document.querySelector('.ltv-alert.is-on')) && !(await saved()).remind.length);
    /* Back lets one go. */
    await current.evaluate(() => { const n = FrameIPTV.byUrl('http://iptv.example/live/hn.m3u8'); FrameIPTV.toggleRemind(n, { s: Date.now() + 20000, e: Date.now() + 600000, t: 'Late News' }); });
    await current.waitForFunction(() => document.querySelector('.ltv-alert.is-on') && /Late News/.test(document.querySelector('.ltv-alert').textContent), null, { timeout: 20000 });
    await nav('back');
    check('Back lets it go: the channel plays on and the reminder is done', await current.evaluate(() => !document.querySelector('.ltv-alert.is-on') && /kc\.m3u8$/.test(__av.url) && !FrameIPTV.reminders().some(r => r.t === 'Late News')));
  });
  await run('Live TV: groups of one’s own, the channels by number or name, and logos from the open database', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', calls: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {}, getCurrentStreamInfo() { return []; } } };` }));
    const playlist = ['#EXTM3U',
      '#EXTINF:-1 tvg-chno="3" tvg-country="HU" tvg-logo="http://iptv.example/logo/rtl.svg" group-title="News",RTL Klub HD', 'http://iptv.example/live/rtl.m3u8',
      '#EXTINF:-1 tvg-chno="1" tvg-country="HU" group-title="News",Harbour News', 'http://iptv.example/live/hn.m3u8',
      '#EXTINF:-1 tvg-chno="1" tvg-country="HU" group-title="Films",Film Night', 'http://iptv.example/live/fn.m3u8',
      '#EXTINF:-1 tvg-chno="2" tvg-country="HU" group-title="Kids",Kids Corner', 'http://iptv.example/live/kc.m3u8'].join('\n') + '\n';
    const H = { 'Access-Control-Allow-Origin': '*' };
    await current.route('http://iptv.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: playlist });
      if (u.endsWith('/logo/rtl.svg')) return route.fulfill({ headers: H, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect x="20" y="20" width="160" height="60" fill="#e01020"/></svg>' });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    const tabs = () => current.evaluate(() => [...document.querySelectorAll('.ltv-tab')].map(t => t.querySelector('.ltv-name').textContent + (t.classList.contains('is-sel') ? '*' : '')));
    const names = () => current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].map(r => r.querySelector('.ltv-name').textContent + (r.classList.contains('is-focus') ? '*' : '')));
    const menu = () => current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent + (m.classList.contains('is-focus') ? '*' : '')));
    const saved = () => current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')));
    /* Logos from the open database, for channels without one. */
    await current.waitForFunction(() => document.querySelector('.ltv-chans .ltv-row:nth-child(4) .ltv-logo img'), null, { timeout: 12000 });
    const found = await current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].map(r => { const i = r.querySelector('.ltv-logo img'); return i ? i.getAttribute('data-logo') : ''; }));
    check('A channel without a logo gets the one the open database has for it: its own, in use, the widest; a name the database has only abroad is not guessed', found[3] === 'https://logos.example/kids.png' && found[1] === '' && found[2] === '' && current.__iptvorg === 1, found);
    check('What was found is kept, so the database is not read again', await current.evaluate(() => { const s = JSON.parse(localStorage.getItem('cleanframe.iptv.v1')); return s.found['http://iptv.example/live/kc.m3u8'] === 'https://logos.example/kids.png' && s.found['http://iptv.example/live/fn.m3u8'] === '-' && !s.found['http://iptv.example/live/rtl.m3u8'] && s.foundAt > 0; }));
    check('The matching: by guide id, then by name in the playlist’s country', await current.evaluate(() => { const ix = FrameLogoDB._index([{ channel: 'BudapestEuropaTelevizio.hu', url: 'https://x.example/b.png' }, { channel: 'Sport1.hu', url: 'https://x.example/s-hu.png' }, { channel: 'Sport1.cz', url: 'https://x.example/s-cz.png' }]);
      return FrameLogoDB._match({ name: 'Budapest Európa TV' }, ix, ['HU']) === 'https://x.example/b.png' && FrameLogoDB._match({ name: 'Sport 1' }, ix, ['CZ', 'HU']) === 'https://x.example/s-cz.png'
        && FrameLogoDB._match({ name: 'Sport 1' }, ix, []) === '' && FrameLogoDB._match({ name: 'Other', id: 'sport1.HU' }, ix, []) === 'https://x.example/s-hu.png'; }));
    check('A number the playlist gives twice goes to the first channel; the other gets the next one after the highest', same(await current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row .ltv-num')].map(e => e.textContent)), ['3', '1', '4', '2']));
    /* The order: OK on any tab. */
    await nav('up');
    await nav('ok');
    check('OK on All channels offers the order', same(await menu(), ['Order: As in the playlist*']), await menu());
    await nav('ok');
    check('By number: tvg-chno first', same((await menu()), ['Order: By number*']) && same((await names()).map(x => x.replace('*', '')), ['Harbour News', 'Kids Corner', 'RTL Klub HD', 'Film Night']), await names());
    await nav('ok');
    check('A to Z, and the TV remembers it', same((await menu()), ['Order: A to Z*']) && same((await names()).map(x => x.replace('*', '')), ['Film Night', 'Harbour News', 'Kids Corner', 'RTL Klub HD']) && (await saved()).sort === 'abc', await names());
    check('The focus stays on the channel it was on (RTL Klub, first in the playlist)', await current.evaluate(() => document.querySelector('.ltv-chans .ltv-row:nth-child(4)').classList.contains('is-focus')));
    await nav('back', 'down', 'up');
    check('The order holds in the list', same(await names(), ['Film Night', 'Harbour News', 'Kids Corner*', 'RTL Klub HD']), await names());
    /* A group of one's own. */
    await nav('right');
    check('Add to a group… in the channel’s options, and Logo… with the database’s logo', (await menu()).includes('Add to a group…') && (await menu()).includes('Logo…'), await menu());
    await nav('down', 'down', 'down', 'ok');
    const lp = await current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + '|' + (r.querySelector('i') || {}).textContent));
    check('…which offers it: from the open database', lp.includes('From the open database|iptv-org') && lp[0] === 'Automatic|iptv-org', lp);
    await nav('back', 'right', 'down', 'down', 'down', 'down', 'ok');
    const sp = () => current.evaluate(() => ({ head: (document.querySelector('.ltv-pick.is-on .ltp-head p') || {}).textContent, rows: [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.querySelector('i') ? ' (' + r.querySelector('i').textContent + ')' : '') + (r.querySelector('.ltp-tick .ltv-ico path[d^="M5 12.5"]') ? '✓' : '') + (r.classList.contains('is-focus') ? '*' : '')) }));
    check('With no group yet, the list offers a new one', same((await sp()).rows, ['New group…*']) && (await sp()).head === 'Groups of your own', await sp());
    await nav('ok');
    const typing = await current.evaluate(() => ({ view: ShoreQA.where().view, text: document.body.innerText }));
    check('New group… asks for its name', typing.view === 'wifitype' && /Group name/.test(typing.text) && /For example: Kids/.test(typing.text), typing.view);
    await kbType('GYEREK');
    await act('kb.ok');
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && document.querySelector('.ltv.has-panel .ltv-tab'));
    check('Saved: the new group comes first among the groups, open, with the channel in it', same(await tabs(), ['All channels', 'GYEREK*', 'News', 'Films', 'Kids']) && same(await names(), ['Kids Corner*'])
      && same((await saved()).sets.map(x => x.name + ':' + x.list.join()), ['GYEREK:http://iptv.example/live/kc.m3u8']), [await tabs(), await names()]);
    await nav('up', 'left', 'down');
    /* Film Night has no logo and none was found for it: Logo… suggests similar names from the database. */
    await nav('right', 'down', 'down', 'down', 'ok');
    await current.waitForFunction(() => !/similar names…/.test(document.querySelector('.ltv-pick.is-on').textContent));
    const fp = await current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + '|' + (r.querySelector('i') || {}).textContent));
    check('Logo… for a channel without one suggests the database’s channels of the same name, No logo still last', same(fp, ['Automatic|The channel’s initials', 'Film Night|iptv-org · US', 'Film Night|iptv-org · GB', 'No logo|The channel’s initials']), fp);
    await nav('down', 'ok');
    await current.waitForFunction(() => document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-logo img'));
    check('A suggestion chosen shows and is kept', await current.evaluate(() => document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-logo img').getAttribute('data-logo') === 'https://logos.example/fn-us.png'
      && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).logo['http://iptv.example/live/fn.m3u8'] === 'https://logos.example/fn-us.png'));
    await nav('right', 'down', 'down', 'down', 'ok');
    await current.waitForFunction(() => !/similar names…/.test(document.querySelector('.ltv-pick.is-on').textContent));
    check('Opened again, the chosen suggestion is ticked and focused', await current.evaluate(() => { const r = document.querySelector('.ltv-pick.is-on .ltp-row.is-focus'); return !!r && r.querySelector('b').textContent === 'Film Night' && !!r.querySelector('.ltp-tick .ltv-ico'); }));
    await nav('back');
    await nav('right', 'down', 'down', 'down', 'down', 'ok');
    check('Another channel: the group is listed with its count, unticked', same((await sp()).rows, ['GYEREK (1 channel)*', 'New group…']), await sp());
    await nav('ok');
    check('OK puts the channel in, and the list stays open', same((await sp()).rows, ['GYEREK (2 channels)✓*', 'New group…']), await sp());
    await nav('back');
    check('The group’s tab counts both, in the chosen order', await current.evaluate(() => [...document.querySelectorAll('.ltv-tab')][1].textContent === 'GYEREK2') && (await saved()).sets[0].list.length === 2);
    await nav('up', 'right', 'ok');
    check('The group’s own options: rename, move, delete and the order', same(await menu(), ['Rename*', 'Move', 'Delete this group', 'Order: A to Z']), await menu());
    await nav('down', 'down', 'ok');
    check('Delete this group: the tab goes, the channels stay', same((await tabs()).map(x => x.replace('*', '')), ['All channels', 'News', 'Films', 'Kids']) && !(await saved()).sets.length
      && await current.evaluate(() => FrameIPTV.channels().length === 4));
    await nav('back');
    await current.waitForFunction(() => ShoreQA.where().view !== 'livetv');
    await group('connections'); await act('conn.livetv');
    check('Settings name the order too', await current.evaluate(() => /Channel order: A to Z/.test(document.querySelector('[data-action="livetv.sort"]').textContent)));
    await act('livetv.sort');
    check('…and change it', (await saved()).sort === 'list' && await current.evaluate(() => /Channel order: As in the playlist/.test(document.querySelector('[data-action="livetv.sort"]').textContent)));
  });
  await run('Live TV: several channels at once with the remote: picked with OK, hidden together, put in a group together', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '' };
      window.webapis = { avplay: { open(u) { __av.url = u; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {}, getCurrentStreamInfo() { return []; } } };` }));
    const names = ['Harbour News', 'Film Night', 'Kids Corner', 'Sport Plus', 'Motor TV'];
    const playlist = '#EXTM3U\n' + names.map((n, i) => '#EXTINF:-1 group-title="All",' + n + '\nhttp://multi.example/live/' + i + '.m3u8').join('\n') + '\n';
    const H = { 'Access-Control-Allow-Origin': '*' };
    await current.route('http://multi.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: playlist })
      : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://multi.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => document.querySelectorAll('.ltv.has-panel .ltv-chans .ltv-row').length === 5);
    const st = () => current.evaluate(() => ({ picked: [...document.querySelectorAll('.ltv-chans .ltv-row.is-picked .ltv-name')].map(e => e.textContent), rings: document.querySelectorAll('.ltv-chans .ltv-row .ltv-pickbox').length,
      card: document.querySelector('.ltv-multi.is-on') ? document.querySelector('.ltv-multi-count').textContent : null, btns: [...document.querySelectorAll('.ltv-multi.is-on .ltv-multi-btn')].map(b => b.textContent + (b.classList.contains('is-focus') ? '*' : '')),
      focus: (document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-name') || {}).textContent, hint: document.getElementById('ltvHint').textContent, panel: !!document.querySelector('.ltv.has-panel') }));
    const items = () => current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent));
    const pickMulti = async () => { await nav('right'); await current.waitForFunction(() => document.querySelector('.ltv-menu.is-on')); const at = (await items()).findIndex(t => /Select several/.test(t)); await nav(...Array(at).fill('down')); await nav('ok'); return at; };
    const at = await pickMulti();
    let s = await st();
    check('A channel’s options offer Select several…; it picks that channel, rings on every row and a card beside the list', at >= 0 && same(s.picked, ['Harbour News']) && s.rings === 5 && s.card === '1 channel selected' && same(s.btns, ['Hide', 'Favourite', 'Add to a group…', 'Done']), s);
    await nav('down', 'ok', 'down', 'ok', 'up', 'ok');
    s = await st();
    check('OK picks the focused channel or lets it go; ▲ ▼ move as ever, nothing plays', same(s.picked, ['Harbour News', 'Kids Corner']) && s.card === '2 channels selected' && s.focus === 'Film Night' && /Select/.test(s.hint) && /What to do/.test(s.hint) && !(await current.evaluate(() => __av.url)), s);
    await nav('right');
    s = await st();
    check('▶ goes to the card, its first button focused, the hints say so', same(s.btns, ['Hide*', 'Favourite', 'Add to a group…', 'Done']) && /Apply/.test(s.hint), s);
    await current.screenshot({ path: out + 'livetv-several.png' });
    await nav('ok');
    s = await st();
    const hid = await current.evaluate(() => [0, 2].map(n => FrameIPTV.isHidden(n)));
    check('Hide hides both at once; the card goes, the list stays, a note says so', hid.every(Boolean) && s.card === null && s.panel && await current.evaluate(() => /2 channels are hidden/.test(document.querySelector('.ltv-note').textContent)), [hid, s]);
    await current.evaluate(() => { [0, 2].forEach(n => FrameIPTV.toggleHidden(n)); FrameIPTV.addSet('Evening', 4); });
    await nav('down', 'up');
    await current.waitForFunction(() => document.querySelectorAll('.ltv.has-panel .ltv-chans .ltv-row').length >= 5);
    for (let i = 0; i < 6 && (await st()).focus !== 'Film Night'; i++) await nav((await st()).focus && names.indexOf((await st()).focus) > 1 ? 'up' : 'down');
    await pickMulti();
    await nav('down', 'ok', 'right', 'down', 'down');
    s = await st();
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv-pick.is-on'));
    const pick = await current.evaluate(() => ({ head: document.querySelector('.ltv-pick .ltp-head h2').textContent, rows: [...document.querySelectorAll('.ltv-pick .ltp-row b')].map(b => b.textContent) }));
    await nav('ok');
    const inSet = await current.evaluate(() => { const g = FrameIPTV.sets().find(x => x.name === 'Evening'); return [1, 2, 4].map(n => FrameIPTV.inSet(g.id, n)); });
    check('Add to a group… lists the groups for both channels together; OK puts both in it', same(s.btns, ['Hide', 'Favourite', 'Add to a group…*', 'Done']) && pick.head === '2 channels' && pick.rows[0] === 'Evening' && same(inSet, [true, true, true]), [s.btns, pick, inSet]);
    await nav('back');
    await pickMulti();
    await nav('back');
    s = await st();
    check('Back in the list leaves Select several…, the list still open', s.card === null && s.rings === 0 && s.panel, s);
  });
  await run('Live TV: Search and Recordings at the left, then the groups; a row longer than the screen shows there is more', async () => {
    await page();
    const H = { 'Access-Control-Allow-Origin': '*' }, lines = ['#EXTM3U'];
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.webapis = { avplay: { open() {}, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener() {}, setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {} } };' }));
    for (let i = 1; i <= 16; i++) lines.push('#EXTINF:-1 group-title="Sample group ' + i + '",Channel ' + i, 'http://many.example/live/' + i + '.m3u8');
    await current.route('http://many.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: lines.join('\n') + '\n' })
      : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://many.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 405, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 405, bubbles: true })); });
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    const look = () => current.evaluate(() => { const v = document.querySelector('.ltv-tabs'), r = v.getBoundingClientRect(), f = document.querySelector('.ltv-findbtn').getBoundingClientRect(), b = document.querySelector('.ltv-recbtn.is-on'), t = document.querySelector('.ltv-tab.is-focus') || document.querySelector('.ltv-tab.is-sel'), tr = t.getBoundingClientRect();
      return { before: v.classList.contains('has-before'), after: v.classList.contains('has-after'), left: r.left, right: r.right, find: f.right, rec: b ? b.getBoundingClientRect().right : 0, tab: t.textContent, last: t === [...document.querySelectorAll('.ltv-tab')].pop(), tabIn: tr.left >= r.left - 1 && tr.right <= r.right + 1, focus: (document.querySelector('.ltv-tab.is-focus,.ltv-findbtn.is-focus,.ltv-recbtn.is-focus') || {}).className || '' }; });
    let l = await look();
    check('The groups start after the Search (and Recordings) button, and reach the right of the panel', l.left > l.find && l.left > l.rec && l.right > 1400, l);
    check('At the start of a long row it shows only that more is to the right', !l.before && l.after, l);
    await current.waitForTimeout(400); await current.screenshot({ path: out + 'livetv-tabs-start.png' });
    await nav('up');
    for (let i = 0; i < 8; i++) await nav('right');
    await current.waitForTimeout(400);
    await current.screenshot({ path: out + 'livetv-tabs-middle.png' });
    check('In the middle it shows both ways', (await look()).before && (await look()).after && (await look()).tabIn, await look());
    for (let i = 0; i < 12; i++) await nav('right');
    await current.waitForTimeout(400);
    l = await look();
    check('At the end of the row it shows that more is to the left, the focused tab whole on screen', l.before && !l.after && l.last && l.tabIn, l);
    await current.screenshot({ path: out + 'livetv-tabs-more.png' });
    for (let i = 0; i < 30 && !/ltv-findbtn/.test((await look()).focus); i++) await nav('left');
    l = await look();
    check('Left along the row reaches Recordings (when there is one) and Search at the left end', /ltv-findbtn/.test(l.focus) && !l.before, l);
    await nav('right');
    l = await look();
    check('Right from the buttons goes back to the first group', /ltv-(recbtn|tab)/.test(l.focus), l);
  });

  await run('Live TV: every channel is asked in the background; one that does not answer leaves every group, Favourites too, until it answers again', async () => {
    await page({ upCheck: true });
    const H = { 'Access-Control-Allow-Origin': '*' }, lines = ['#EXTM3U'], far = 'http://sweep.example/live/25/index.m3u8', fav = 'http://sweep.example/live/28/index.m3u8';
    for (let i = 1; i <= 30; i++) lines.push('#EXTINF:-1,Channel ' + i, 'http://sweep.example/live/' + i + '/index.m3u8');
    let farUp = false;
    current.__expectedFailures.push('sweep.example/live/25/', 'sweep.example/live/28/');
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.webapis = { avplay: { open() {}, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener() {}, setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {} } };' }));
    await current.route('http://sweep.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: lines.join('\n') + '\n' });
      if (/\/live\/(25|28)\//.test(u) && !farUp) return route.fulfill({ status: 404, headers: H, body: 'gone' });
      if (/\.ts$/.test(u)) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: Buffer.alloc(188 * 4, 0x47) });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\np1.ts\n' }); });
    await current.evaluate(fav => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://sweep.example/list.m3u8', last: '', fav: [fav] })); localStorage.removeItem('cleanframe.iptv.nocheck.v1'); localStorage.removeItem('cleanframe.iptv.up.v1');
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); }, fav);
    await current.reload(); await ready();
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 405, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 405, bubbles: true })); });
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    const tabs = () => current.evaluate(() => [...document.querySelectorAll('.ltv-tab')].map(t => t.querySelector('.ltv-name').textContent + ':' + t.querySelector('.ltv-count').textContent));
    check('Favourites holds the favourite at first (Channel 28; it is on the screen, Channel 25 is not)', (await tabs()).includes('Favourites:1') && !(await current.evaluate(() => /Channel 25\b/.test(document.querySelector('.ltv-chans').textContent))), await tabs());
    await current.waitForFunction(f => !!FrameIPTV.down(f) && Object.keys(FrameIPTV._up()).filter(k => FrameIPTV._up()[k].c).length >= 29, far, { timeout: 30000 }).catch(() => {});
    const asked = await current.evaluate(() => ({ n: Object.keys(FrameIPTV._up()).filter(k => FrameIPTV._up()[k].c).length, keys: Object.keys(FrameIPTV._up()).slice(0, 3), t: performance.now() }));
    check('Every channel is asked in the background, also those not on the screen (Channel 25 does not answer)', !!(await current.evaluate(f => FrameIPTV.down(f), far)) && asked.n >= 29, asked);
    await current.waitForFunction(f => !!FrameIPTV.down(f), fav, { timeout: 15000 }).catch(() => {});
    await nav('up', 'right', 'down', 'ok'); await current.waitForFunction(() => !document.querySelector('.ltv.has-panel'));
    check('Channel 1 is tuned from All channels', await current.evaluate(() => /^Channel 1$/.test((document.querySelector('.ltv-banner b') || {}).textContent || '')), await current.evaluate(() => (document.querySelector('.ltv-banner') || {}).textContent));
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    let t = await tabs();
    check('Opened again: they have left All channels and Favourites, and wait under Not answering', !t.some(x => /^Favourites/.test(x)) && t.includes('All channels:28') && t.includes('Not answering:2'), t);
    /* It answers again: a later check (the background one, called at once here) brings it back. */
    farUp = true;
    await current.evaluate(([a, b]) => { FrameIPTV._up()[a].c.at -= 3 * 60000; FrameIPTV._up()[b].c.at -= 3 * 60000; FrameIPTV.sweep(''); }, [far, fav]);
    await current.waitForFunction(([a, b]) => !FrameIPTV.down(a) && !FrameIPTV.down(b), [far, fav], { timeout: 15000 }).catch(() => {});
    await nav('back'); await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    t = await tabs();
    check('Once they answer, they are back in All channels and Favourites the next time the list opens', t.includes('Favourites:1') && t.includes('All channels:30') && !t.some(x => /^Not answering/.test(x)), t);
    /* No set time brings a channel back: only an answer. */
    const rule = await current.evaluate(() => { const u = FrameIPTV._up(), h = 3600000, now = Date.now();
      u['http://rule.example/a'] = { c: { ok: false, at: now - 5 * h, why: 'HTTP 404' } };
      u['http://rule.example/b'] = { p: { ok: false, at: now - 5 * h, why: 'x' } };
      u['http://rule.example/c'] = { p: { ok: false, at: now - 5 * h, why: 'x' }, c: { ok: true, at: now - 5 * h + 10 * 60000 } };
      u['http://rule.example/d'] = { p: { ok: false, at: now - 5 * h, why: 'x' }, c: { ok: true, at: now - 4 * h } };
      u['http://rule.example/e'] = { c: { ok: false, at: now - 5 * h, why: 'HTTP 404' }, p: { ok: true, at: now - 4 * h } };
      return ['a', 'b', 'c', 'd', 'e'].map(k => !!FrameIPTV.down('http://rule.example/' + k)); });
    check('A mark does not run out: a failed check or play stays until an answer (a play, or for a play failure a check at least 30 minutes later)', same(rule, [true, true, true, false, false]), rule);
    /* 0.80.45: in Metro, Open Live TV is the page's head card: the counts, how many answer, and its button; a long page fades at its foot. */
    await group('typography'); await act('choice.settingsLook.metro');
    await group('connections'); await act('conn.livetv'); await current.waitForTimeout(300);
    const lp = await current.evaluate(() => { const h = document.querySelector('#appearance .set-hero'); return { focus: (document.querySelector('#appearance .set-row.is-focus') || {}).getAttribute('data-action'), head: h ? h.querySelector('.hero-text b').textContent : '', btn: h ? h.querySelector('.hero-btn').textContent : '', chips: h ? [...h.querySelectorAll('.sd-chip')].map(e => e.textContent) : [], fade: document.querySelector('#appearance .appearance-rows').classList.contains('has-after') }; });
    check('In Metro, Open Live TV is the head card: 30 channels and 1 playlist, how many answer, and its button', lp.focus === 'livetv.open' && lp.head === '30 channels · 1 playlist' && lp.btn === 'Open Live TV' && lp.chips.some(c => /^\d+ answering$/.test(c)), lp);
    check('The Live TV page is longer than the screen: its foot fades', lp.fade, lp);
    /* 0.80.46: a "Name: value" row shows its value at the right; the channel check is a switch OK flips. */
    for (let k = 0; k < 20 && (await current.evaluate(() => (document.querySelector('#appearance .set-row.is-focus') || {}).getAttribute('data-action'))) !== 'livetv.check'; k++) await nav('down');
    const ck = () => current.evaluate(() => { const r = document.querySelector('#appearance .set-row.is-focus'); return { label: r.querySelector('.set-label').textContent, sw: !!r.querySelector('.set-switch'), on: !!r.querySelector('.set-switch.is-on'), checking: FrameIPTV.checking() }; });
    let c = await ck();
    check('Check the channels is a switch, named without its value', c.label === 'Check the channels' && c.sw && c.on && c.checking, c);
    await nav('ok'); c = await ck();
    check('OK flips it', !c.on && !c.checking, c);
    await nav('ok');
    const buf = await current.evaluate(() => { const r = document.querySelector('#appearance [data-action="livetv.buffer"]'); return r ? r.querySelector('.set-label').textContent + '|' + r.querySelector('.set-pill').textContent : ''; });
    check('Load ahead: the name on the left, the value in a capsule at the right', /^Load ahead\|(Automatic|\d+ seconds)$/.test(buf), buf);
  });

  await run('Live TV: a channel whose server does not answer gets a ! in the channel list and the guide, and says so at once', async () => {
    await page({ upCheck: true });
    /* A stand-in AVPlay: Glitch One never plays (its server answers, the player gives up); Dead One only
       waits; the others play. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '' };
      window.webapis = { avplay: { open(u) { __av.url = u; }, setDisplayRect() {}, setDisplayMethod() {}, setListener(l) { __av.l = l; }, setStreamingProperty() {}, setBufferingParam() {},
        prepareAsync(ok, err) { const u = __av.url; setTimeout(() => /glitch/.test(u) ? err({ name: 'InvalidAccessError' }) : /dead/.test(u) ? 0 : ok(), 30); }, play() {}, pause() {}, stop() {}, close() {} } };` }));
    const H = { 'Access-Control-Allow-Origin': '*' }, asked = [];
    const playlist = ['#EXTM3U', '#EXTINF:-1,Good One', 'http://up.example/good/index.m3u8', '#EXTINF:-1,Dead One', 'http://up.example/dead/index.m3u8',
      '#EXTINF:-1,Broken One', 'http://up.example/broken/index.m3u8', '#EXTINF:-1,Glitch One', 'http://up.example/glitch/index.m3u8'].join('\n') + '\n';
    const live = '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXT-X-MEDIA-SEQUENCE:7\n#EXTINF:6.0,\np7.ts\n#EXTINF:6.0,\np8.ts\n';
    current.__expectedFailures.push('up.example/dead/', 'up.example/broken/p8.ts');
    await current.route('http://up.example/**', route => { const u = route.request().url(); asked.push(u);
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: playlist });
      if (/\/dead\//.test(u)) return route.fulfill({ status: 404, headers: H, body: 'gone' });
      if (/\/broken\/p8\.ts$/.test(u)) return route.fulfill({ status: 403, headers: H, body: 'no' });
      if (/\.ts$/.test(u)) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: Buffer.alloc(188 * 20, 0x47) });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: live }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://up.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const rows = () => current.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].map(r => ({ name: r.querySelector('.ltv-name').textContent, down: !!r.querySelector('.ltv-mark.is-down'), line: (r.querySelector('.ltv-prog') || {}).textContent || '' })));
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await current.waitForFunction(() => document.querySelectorAll('.ltv-chans .ltv-mark.is-down').length >= 2, null, { timeout: 15000 });
    let r = await rows();
    const by = n => r.find(x => x.name === n) || {};
    check('The channels on the screen are asked: one whose server says 404, and one whose newest part is refused, get a !', by('Dead One').down && by('Broken One').down && !by('Good One').down && !by('Glitch One').down, r);
    check('Their line says when and why, in place of the programme', /^Not answering at \d?\d:\d\d \(HTTP 404\)$/.test(by('Dead One').line) && /^Not answering at \d?\d:\d\d \(HTTP 403\)$/.test(by('Broken One').line), r);
    check('Only the lists and the newest part of each are asked for, once each', asked.filter(u => /good\/p8\.ts$/.test(u)).length === 1 && !asked.some(u => /p7\.ts$/.test(u)), asked);
    await current.screenshot({ path: out + 'livetv-down.png' });
    /* Tuning to Dead One: its server is asked as it tunes, and the note comes at once, while the player
       would still wait. */
    await nav('down', 'ok');
    const t0 = Date.now();
    await current.waitForFunction(() => /the server: HTTP 404/.test(document.querySelector('.ltv').textContent), null, { timeout: 5000 });
    check('Tuned to a channel whose server does not answer, it says so within seconds', Date.now() - t0 < 4000 && /\/dead\//.test(await current.evaluate(() => __av.url)), Date.now() - t0);
    /* Glitch One: its server answers, but the player gives up: marked too, until it plays. */
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    await nav('down', 'down', 'ok');
    await current.waitForFunction(() => /glitch/.test(__av.url) && /does not play right now/.test(document.querySelector('.ltv').textContent));
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    r = await rows();
    check('A channel the player gave up on gets a ! too, with when, though its server answers', by('Glitch One').down && /^Did not play at \d?\d:\d\d \(InvalidAccessError\)$/.test(by('Glitch One').line), r);
    /* Opened again, the channels that do not answer have a group of their own at the end, out of the others;
       the one playing stays where it is. */
    const tabs = () => current.evaluate(() => [...document.querySelectorAll('.ltv-tab')].map(t => t.querySelector('.ltv-name').textContent + ':' + ((t.querySelector('.ltv-count') || {}).textContent || '') + (t.querySelector('.ltv-mark.is-down') ? '!' : '')));
    let tb = await tabs();
    check('The channels that do not answer get a Not answering group of their own, with a !', tb.some(x => /^Not answering:2!$/.test(x)) && /^Not answering/.test(tb[tb.length - 1]), tb);
    check('All channels no longer lists them; the one playing stays', same(r.map(x => x.name), ['Good One', 'Glitch One']), r);
    for (let i = 0; i < 4 && !(await current.evaluate(() => !!document.querySelector('.ltv-tab.is-focus'))); i++) await nav('up');
    for (let i = 0; i < 4 && !(await current.evaluate(() => /Not answering/.test((document.querySelector('.ltv-tab.is-focus') || {}).textContent || ''))); i++) await nav('right');
    r = await rows();
    check('The Not answering group holds them, each with its !', same(r.map(x => x.name + (x.down ? ' !' : '')), ['Dead One !', 'Broken One !']), r);
    await current.screenshot({ path: out + 'livetv-down-group.png' });
    await nav('left');
    /* The guide marks them too, and names it beside the focused channel. */
    await nav('back'); await current.waitForTimeout(300);
    await key(458);
    await current.waitForFunction(() => document.querySelector('.ltv-grid .ltg-row'));
    const g = await current.evaluate(() => [...document.querySelectorAll('.ltg-row')].map(x => x.querySelector('.ltg-ch .ltv-name').textContent + (x.querySelector('.ltg-ch .ltv-mark.is-down') ? ' !' : '')));
    check('The guide shows the group playing from: the one playing is marked with a !, the ones that do not answer are in their own group', same(g, ['Good One', 'Glitch One !']), g);
    await current.waitForFunction(() => /Did not play at|Not answering at/.test((document.querySelector('.ltg-info .ltg-live.is-down') || {}).textContent || ''));
    check('Beside the focused channel the guide says when it did not play', /^Did not play at \d?\d:\d\d/.test(await current.evaluate(() => document.querySelector('.ltg-info .ltg-live.is-down').textContent)));
    await current.screenshot({ path: out + 'livetv-down-guide.png' });
    await nav('back'); await nav('back'); await nav('back'); await current.waitForTimeout(300);
    /* Off in Settings: nothing is asked. */
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    check('Settings → Live TV can turn the check off', /Check the channels: on/.test(await current.evaluate(() => document.querySelector('[data-action="livetv.check"]').textContent)));
    await act('livetv.check');
    check('…and keeps it', /Check the channels: off/.test(await current.evaluate(() => document.querySelector('[data-action="livetv.check"]').textContent)) && await current.evaluate(() => localStorage.getItem('cleanframe.iptv.nocheck.v1') === '1'));
    await current.evaluate(() => { const u = FrameIPTV._up(); Object.keys(u).forEach(k => { delete u[k]; }); });
    asked.length = 0;
    await nav('back'); await nav('back'); await current.waitForTimeout(300);
    await key(405);
    await current.waitForFunction(() => ShoreQA.state().view === 'livetv');
    if (!(await current.evaluate(() => !!document.querySelector('.ltv.has-panel')))) await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await current.waitForTimeout(1500);
    check('Turned off, opening the channel list asks no server', !asked.some(u => !/list\.m3u8$/.test(u) && !/glitch/.test(u)), asked);
  });
  await run('Live TV: search, the picture’s shape and the sleep timer', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', calls: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.calls.push('open'); }, setDisplayRect(x, y, w, h) { __av.calls.push('rect ' + [x, y, w, h].join()); }, setDisplayMethod(m) { __av.calls.push('method ' + m); },
        setListener() {}, setStreamingProperty() {}, setBufferingParam() {}, prepareAsync(ok) { setTimeout(ok, 10); }, play() { __av.calls.push('play'); }, pause() {}, stop() { __av.calls.push('stop'); }, close() {} } };` }));
    const H = { 'Access-Control-Allow-Origin': '*' }, now = Date.now(), min = 60000;
    const stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const prog = (ch, a, b, title) => '  <programme start="' + stamp(now + a * min) + '" stop="' + stamp(now + b * min) + '" channel="' + ch + '"><title lang="hu">' + title + '</title></programme>\n';
    const playlist = ['#EXTM3U x-tvg-url="http://find.example/epg.xml.gz"', '#EXTINF:-1 tvg-id="News.hu",Sample News', 'http://find.example/news.m3u8',
      '#EXTINF:-1 tvg-id="Film.hu",Film Plus', 'http://find.example/film.m3u8', '#EXTINF:-1 tvg-id="Kids.hu",Kids Zone', 'http://find.example/kids.m3u8'].join('\n') + '\n';
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="News.hu"><display-name>Sample News</display-name></channel>\n  <channel id="Film.hu"><display-name>Film Plus</display-name></channel>\n  <channel id="Kids.hu"><display-name>Kids Zone</display-name></channel>\n'
      + prog('News.hu', -10, 50, 'Évening Néws') + prog('Film.hu', -20, 40, 'Harbour Story') + prog('Film.hu', 40, 120, 'Late Film') + prog('Film.hu', 120, 210, 'Harbour Story') + prog('Kids.hu', 60, 90, 'Ocean Friends') + '</tv>\n';
    await current.route('http://find.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: playlist });
      if (u.endsWith('/epg.xml.gz')) return route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXTINF:6,\na.ts\n' }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://find.example/list.m3u8', last: '' }));
      localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'S', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await current.waitForFunction(() => FrameIPTV.guide().state === 'ready', null, { timeout: 15000 });
    /* Search: over Live TV, with its own keyboard; the channel plays on behind it. */
    await ltTop('find');
    check('A round Search button sits at the left end, before Recordings and the group tabs, with its hint', await current.evaluate(() => !!document.querySelector('.ltv-findbtn.is-focus .ltv-ico') && /Search channels and programmes/.test(document.querySelector('.ltv-hint').textContent)));
    const type = async text => { for (const c of text) await act(c === ' ' ? 'kb.space' : 'kb.char.' + c.charCodeAt(0)); };
    const rows = () => current.evaluate(() => [...document.querySelectorAll('.ltv-find .ltf-row')].map(r => ({ name: r.querySelector('b').textContent, note: (r.querySelector('i') || {}).textContent || '', chan: r.classList.contains('is-chan'), focus: r.classList.contains('is-focus') })));
    const openFind = async () => {
      if (!(await current.evaluate(() => !!document.querySelector('.ltv.has-panel')))) await nav('ok');
      await ltTop('find');
      await nav('ok');
      await current.waitForFunction(() => document.querySelector('.ltv-find.is-on'));
      await act('kb.clear');
    };
    await current.evaluate(() => { __av.calls = []; });
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv-find.is-on'));
    const opened = await current.evaluate(() => ({ view: ShoreQA.where().view, text: document.querySelector('.ltv-find').textContent, keys: document.querySelectorAll('.ltv-find .kb-key').length, panel: getComputedStyle(document.querySelector('.ltv-panel')).display, calls: __av.calls.slice() }));
    check('OK opens Search over Live TV: a field and a keyboard of its own, the channel playing on', opened.view === 'livetv' && opened.keys >= 40 && opened.panel === 'none' && !opened.calls.includes('stop') && /A channel or a programme/.test(opened.text) && /Type a channel’s name or a programme’s title/.test(opened.text), opened);
    await type('harb');
    let r = await rows();
    check('Every key finds again: the programme guide from now on, on now first, then later, each with its channel', r.length === 2 && r.every(x => x.name === 'Harbour Story' && !x.chan) && /^On now · Film Plus$/.test(r[0].note) && /^(Today|Tomorrow) \d?\d:\d\d · Film Plus$/.test(r[1].note)
      && await current.evaluate(() => document.querySelector('.ltf-text').textContent === 'harb'), r);
    for (let i = 0; i < 12 && !(await current.evaluate(() => !!document.querySelector('.ltf-row.is-focus'))); i++) await nav('right');
    check('▶ from the keyboard’s right edge goes to the results', (await rows())[0].focus && await current.evaluate(() => /Keyboard/.test(document.querySelector('.ltv-hint').textContent)));
    await current.waitForTimeout(250);
    await current.screenshot({ path: out + 'livetv-search.png' });
    await nav('left');
    check('◀ goes back to the keyboard', await current.evaluate(() => !!document.querySelector('.ltv-find .kb-key.is-focus') && !document.querySelector('.ltf-row.is-focus')));
    await act('kb.clear');
    await type('evening news');
    r = await rows();
    check('Accents and capitals do not matter', r.length === 1 && r[0].name === 'Évening Néws', r);
    await act('kb.del');
    check('Delete takes the last letter back', await current.evaluate(() => document.querySelector('.ltf-text').textContent === 'evening new'));
    await nav('back');
    check('Back closes Search, back on its button; the text stays for the next time', await current.evaluate(() => !document.querySelector('.ltv-find.is-on') && !!document.querySelector('.ltv-findbtn.is-focus')));
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv-find.is-on'));
    check('…and is there again', await current.evaluate(() => document.querySelector('.ltf-text').textContent === 'evening new'));
    await act('kb.clear');
    await type('plus');
    r = await rows();
    check('A channel’s name comes first, with what is on', r.length >= 1 && r[0].chan && r[0].name === 'Film Plus' && /On now: Harbour Story/.test(r[0].note), r);
    await act('livetv.findrow.0');
    await current.waitForFunction(() => /film\.m3u8$/.test(__av.url) && __av.calls.includes('play'));
    check('OK on a channel watches it, and Search closes', await current.evaluate(() => !document.querySelector('.ltv-find.is-on')));
    await nav('ok');
    check('The channel watched has a green dot in the list (red is for recording)', await current.evaluate(() => getComputedStyle(document.querySelector('.ltv-row.is-now .ltv-live')).backgroundColor === 'rgb(62, 207, 122)' && !document.querySelector('.ltv-recdot')));
    await nav('back');
    await openFind();
    await type('ocean');
    r = await rows();
    check('Nothing matches in a channel’s name: only the programme', r.length === 1 && r[0].name === 'Ocean Friends' && /Kids Zone/.test(r[0].note), r);
    for (let i = 0; i < 12 && !(await current.evaluate(() => !!document.querySelector('.ltf-row.is-focus'))); i++) await nav('right');
    await nav('ok');
    if (await current.evaluate(() => !!document.querySelector('.ltv-pick.is-on'))) {
      await nav('ok');
      check('OK on a programme to come offers its options; a reminder goes back to Search with a bell', await current.evaluate(() => FrameIPTV.reminders().some(x => x.t === 'Ocean Friends') && !!document.querySelector('.ltv-find.is-on .ltf-row.is-focus .ltf-mark .ltv-ico')));
    } else check('OK on a programme to come sets a reminder, marked with a bell', await current.evaluate(() => FrameIPTV.reminders().some(x => x.t === 'Ocean Friends') && !!document.querySelector('.ltv-find.is-on .ltf-row.is-focus .ltf-mark .ltv-ico')));
    await nav('back');
    if (await current.evaluate(() => !!document.querySelector('.ltv-pick.is-on'))) await nav('back');
    /* The picture's shape, from the channel's options */
    const menu = () => current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(e => e.querySelector('span').textContent + (e.querySelector('.ltv-mv') ? ': ' + e.querySelector('.ltv-mv').textContent : '')));
    const openMenu = async name => {
      if (!(await current.evaluate(() => !!document.querySelector('.ltv.has-panel')))) await nav('ok');
      for (let i = 0; i < 4 && (await current.evaluate(() => !document.querySelector('.ltv-panel.at-channels'))); i++) await nav('down');
      for (let i = 0; i < 4 && !(await current.evaluate(n => (document.querySelector('.ltv-chans .ltv-row.is-focus .ltv-name') || {}).textContent === n, name)); i++) await nav('down');
      await nav('right');
      await current.waitForFunction(() => document.querySelector('.ltv-menu.is-on'));
    };
    const pickItem = async re => {
      const items = await menu(), at = items.findIndex(t => re.test(t));
      const cur = await current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on [data-z="ltmenu"]')].findIndex(e => e.classList.contains('is-focus')));
      await nav(...Array(Math.abs(at - cur)).fill(at > cur ? 'down' : 'up'));
      return at;
    };
    await openMenu('Film Plus');
    check('The channel’s options offer the picture’s shape and the sleep timer', (await menu()).some(t => t === 'Picture: as it comes') && (await menu()).some(t => t === 'Sleep timer: off'), await menu());
    await pickItem(/^Picture/);
    await current.evaluate(() => { __av.calls = []; });
    await nav('ok');
    check('OK fills the screen, at once, and the options stay open', (await menu()).includes('Picture: fill the screen') && await current.evaluate(() => __av.calls.includes('method PLAYER_DISPLAY_MODE_FULL_SCREEN') && document.documentElement.classList.contains('ltv-shape-fill')), await current.evaluate(() => __av.calls));
    check('…saying that only a picture that is not 16:9 changes', await current.evaluate(() => /Only a picture that is not 16:9 changes/.test(document.querySelector('.ltv-note').textContent)));
    await current.evaluate(() => { __av.calls = []; });
    await nav('ok');
    check('The TV’s player cannot zoom: again goes back to as it comes', (await menu()).includes('Picture: as it comes') && await current.evaluate(() => __av.calls.join('|') === 'rect 0,0,1920,1080|method PLAYER_DISPLAY_MODE_LETTER_BOX' && !/ltv-shape/.test(document.documentElement.className)), await current.evaluate(() => __av.calls));
    await nav('ok');
    check('The channel keeps it', await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).shape['http://find.example/film.m3u8'] === 'fill'));
    await nav('back', 'back');
    await current.evaluate(() => { __av.calls = []; });
    await nav('ok');
    for (let i = 0; i < 4 && !(await current.evaluate(() => /Sample News/.test((document.querySelector('.ltv-chans .ltv-row.is-focus') || {}).textContent || ''))); i++) await nav('up');
    await nav('ok');
    await current.waitForFunction(() => /news\.m3u8$/.test(__av.url) && __av.calls.includes('play'));
    check('Another channel plays as it comes', await current.evaluate(() => __av.calls.includes('rect 0,0,1920,1080') && __av.calls.includes('method PLAYER_DISPLAY_MODE_LETTER_BOX') && !/ltv-shape/.test(document.documentElement.className)), await current.evaluate(() => __av.calls));
    /* The sleep timer */
    await current.evaluate(() => { window.__skip = 0; const real = Date.now; Date.now = () => real() + window.__skip; window.__off = 0;
      window.__realOff = FramePower.off; FramePower.off = done => { window.__off++; done(true, ''); }; });
    await openMenu('Sample News');
    await pickItem(/^Sleep timer/);
    await nav('ok');
    check('OK sets the sleep timer to 30 minutes, with the time it ends, and says so', (await menu()).some(t => /^Sleep timer: 30 min \(\d?\d:\d\d\)$/.test(t)) && await current.evaluate(() => /The TV turns off at \d?\d:\d\d/.test(document.querySelector('.ltv-note').textContent)), await menu());
    await nav('ok', 'ok', 'ok', 'ok');
    check('…then 60, 90, 120 and the end of the programme on now, short enough for one line; the note names it', /^Sleep timer: end of the programme \(\d?\d:\d\d\)$/.test((await menu()).find(t => /^Sleep/.test(t)))
      && await current.evaluate(() => /when Évening Néws ends/.test(document.querySelector('.ltv-note').textContent) && [...document.querySelectorAll('.ltv-mi')].every(e => e.offsetHeight === 62)), await menu());
    await current.screenshot({ path: out + 'livetv-menu.png' });
    await nav('ok');
    check('…and off again', (await menu()).includes('Sleep timer: off'));
    await nav('ok');
    await nav('back', 'back');
    await nav('down');
    await current.waitForFunction(() => document.querySelector('.ltv-banner.is-on'));
    check('The banner shows how long is left, with a moon', await current.evaluate(() => /30 min|29 min/.test((document.querySelector('.ltv-q.is-sleep') || {}).textContent || '') && !!document.querySelector('.ltv-q.is-sleep .ltv-ico')));
    await current.evaluate(() => { window.__skip = 29 * 60000 + 15000; });
    await current.waitForFunction(() => document.querySelector('#ltvSleep.is-on'), null, { timeout: 4000 });
    check('A minute before, a card says so and offers 30 minutes more', await current.evaluate(() => /The TV turns off in \d+ s/.test(document.querySelector('#ltvSleep').textContent) && /30 minutes more/.test(document.querySelector('#ltvSleep').textContent) && /Keep watching/.test(document.querySelector('#ltvSleep').textContent)));
    await current.screenshot({ path: out + 'livetv-sleep.png' });
    await nav('ok');
    check('OK gives 30 minutes more', await current.evaluate(() => !document.querySelector('#ltvSleep.is-on') && /The TV turns off at/.test(document.querySelector('.ltv-note').textContent)));
    await current.evaluate(() => { window.__skip += 31 * 60000; });
    await current.waitForFunction(() => ShoreQA.where().view !== 'livetv', null, { timeout: 4000 });
    check('At the end the channel stops, Home comes back and the TV is turned off', await current.evaluate(() => window.__off === 1 && ShoreQA.where().view === 'home' && __av.calls.at(-1) === 'stop'), await current.evaluate(() => [window.__off, ShoreQA.where().view, __av.calls.slice(-3)]));
    /* How the Samsung TV is turned off: its own remote control service, the power key held. */
    const ws = await current.evaluate(() => new Promise(resolve => {
      const sent = [], urls = [];
      window.WebSocket = function (u) { const me = this; urls.push(u); me.send = m => sent.push(JSON.parse(m)); me.close = () => {};
        setTimeout(() => { if (/^wss:/.test(u)) { me.onerror && me.onerror(); return; } me.onmessage({ data: JSON.stringify({ event: 'ms.channel.connect', data: { token: '12345678' } }) }); }, 20); };
      window.__realOff((ok, why) => resolve({ ok, why, urls, sent, token: JSON.parse(localStorage.getItem('cleanframe.power.v1') || '{}').token }));
    }));
    check('On the Samsung TV: the TV’s remote control service holds the power key, and its token is kept', ws.ok && ws.urls.length === 2 && /^wss:\/\/127\.0\.0\.1:8002\/api\/v2\/channels\/samsung\.remote\.control\?name=/.test(ws.urls[0]) && /^ws:\/\/127\.0\.0\.1:8001\//.test(ws.urls[1])
      && same(ws.sent.map(m => m.params.Cmd + ' ' + m.params.DataOfCmd), ['Press KEY_POWER', 'Release KEY_POWER']) && ws.token === '12345678', ws);
    /* Nothing answers: each address is named with what it said, and the service's page is asked for. */
    current.__expectedFailures.push('127.0.0.1:8001/api/v2/');
    const fail = await current.evaluate(() => new Promise(resolve => {
      window.WebSocket = function () { const me = this; me.send = () => {}; me.close = () => {}; setTimeout(() => me.onerror && me.onerror(), 10); };
      window.__realOff((ok, why) => resolve({ ok, why, steps: FramePower.steps() }));
    }));
    check('When nothing answers, every address and port is kept with what it said, and whether the service’s page is there', !fail.ok && fail.why === 'no connection'
      && fail.steps.some(x => /^wss:\/\/127\.0\.0\.1:8002: no connection$/.test(x)) && fail.steps.some(x => /^ws:\/\/127\.0\.0\.1:8001: no connection$/.test(x)) && fail.steps.some(x => /^127\.0\.0\.1 page: (no|HTTP \d+)$/.test(x)), fail);
    /* With Alexa: the TV chosen among the Alexa devices is turned off alone. */
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    check('With Alexa connected, Settings offers to turn the TV off with Alexa, not set yet', /Not set/.test(await current.evaluate(() => (document.querySelector('[data-action="livetv.poweralexa"]') || {}).textContent || '')));
    await act('livetv.poweralexa');
    await current.waitForFunction(() => [...document.querySelectorAll('.alexa-row')].some(e => /Left lamp/.test(e.textContent)), null, { timeout: 10000 });
    const tvRows = await current.evaluate(() => [...document.querySelectorAll('.alexa-row')].map(e => e.textContent));
    check('It lists the Alexa devices that switch on and off, after Not with Alexa', /Not with Alexa/.test(tvRows[0]) && tvRows.some(t => /Right lamp/.test(t)) && !tvRows.some(t => /TIMMERFLOTTE/.test(t)), tvRows);
    await act('alexa.row.' + tvRows.findIndex(t => /Left lamp/.test(t)));
    await current.waitForFunction(() => ShoreQA.where().view !== 'alexalist' && !!document.querySelector('[data-action="livetv.poweralexa"]'));
    check('The choice is kept and named in Settings', /Left lamp/.test(await current.evaluate(() => document.querySelector('[data-action="livetv.poweralexa"]').textContent)) && await current.evaluate(() => FramePower.alexa().name === 'Left lamp'));
    const before = current.__alexa.sets.length;
    await act('livetv.power');
    for (let i = 0; i < 40 && current.__alexa.sets.length === before; i++) await current.waitForTimeout(100);
    const sent = current.__alexa.sets[current.__alexa.sets.length - 1] || [];
    check('Trying it asks Alexa to turn that device off, alone', current.__alexa.sets.length === before + 1 && sent.length === 1 && sent[0].endpointId === 'amzn1.alexa.endpoint.lamp-1' && sent[0].featureOperationName === 'turnOff', sent);
  });
  await run('Live TV: a stream’s sound tracks, chosen from the banner and kept for the channel', async () => {
    await page();
    /* A stand-in AVPlay: Film Night carries three sound tracks (Hungarian 5.1, English, one without a
       language), Harbour News one; each opening plays the first. Like a TV seen doing so, it goes on
       reporting the track last chosen after the next opening (rep), while it plays the first (cur),
       and asked for the track it reports, it does nothing. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', cur: 1, rep: 1, sel: [] };
      window.__tracks = () => /fn\.m3u8/.test(__av.url) ? [{ index: 1, type: 'AUDIO', extra_info: JSON.stringify({ language: 'hun', fourCC: 'AC3', channels: '6' }) },
        { index: 2, type: 'AUDIO', extra_info: JSON.stringify({ language: 'eng', fourCC: 'AAC', channels: '2' }) }, { index: 3, type: 'AUDIO', extra_info: JSON.stringify({ language: 'und', fourCC: 'AAC', channels: '1' }) }]
        : [{ index: 1, type: 'AUDIO', extra_info: JSON.stringify({ language: 'hun', fourCC: 'AAC', channels: '2' }) }];
      window.webapis = { avplay: { open(u) { __av.url = u; __av.cur = 1; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.sel.push('play'); }, pause() {}, stop() {}, close() {},
        getTotalTrackInfo() { return [{ index: 0, type: 'VIDEO', extra_info: '{}' }].concat(__tracks()); },
        setSelectTrack(type, i) { __av.sel.push(type + ':' + i); if (i !== __av.rep) __av.cur = __av.rep = i; },
        getCurrentStreamInfo() { return [{ index: __av.rep, type: 'AUDIO', extra_info: '{}' }, { index: 0, type: 'VIDEO', extra_info: JSON.stringify({ Width: '1920', Height: '1080', Bit_rate: '5000000' }) }]; } } };` }));
    const playlist = ['#EXTM3U x-tvg-url="http://iptv.example/epg/guide_HU1.xml.gz"', '#EXTINF:-1 tvg-country="HU",Harbour News', 'http://iptv.example/live/hn.m3u8', '#EXTINF:-1 tvg-id="Film.hu" tvg-country="HU",Film Night', 'http://iptv.example/live/fn.m3u8'].join('\n') + '\n';
    const H = { 'Access-Control-Allow-Origin': '*' }, now = Date.now(), stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="Film.hu"><display-name>Film Night</display-name></channel>\n'
      + '  <programme start="' + stamp(now - 1800000) + '" stop="' + stamp(now + 1800000) + '" channel="Film.hu"><title>Garage Sale Puzzles: The Deadly Room</title></programme>\n'
      + '  <programme start="' + stamp(now + 1800000) + '" stop="' + stamp(now + 7200000) + '" channel="Film.hu"><title>Garage Sale Puzzles: The Wedding Dress That Nobody Wanted To Wear</title></programme>\n</tv>\n';
    await current.route('http://iptv.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: playlist })
      : route.request().url().endsWith('.xml.gz') ? route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) })
      : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const chip = () => current.evaluate(() => { const e = document.querySelector('.ltv-banner.is-on .ltv-q.is-audio'); return e ? e.textContent : ''; });
    const hint = () => current.evaluate(() => document.querySelector('.ltv-hint').textContent);
    const saved = () => current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')));
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await nav('ok');
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url) && document.querySelector('.ltv-banner.is-on .ltv-q'));
    check('One sound track: no sound track chip and no hint for it', !(await chip()) && !/Sound track/.test(await hint()), [await chip(), await hint()]);
    await key(427);
    await current.waitForFunction(() => /fn\.m3u8$/.test(__av.url) && document.querySelector('.ltv-banner.is-on .ltv-q.is-audio'));
    check('Three tracks: the banner names the one playing and says how many there are', await chip() === 'Hungarian · 3 sound tracks', await chip());
    check('The hints offer ▶ for the sound track', /▶Sound track/.test(await hint()), await hint());
    /* A narrower row (the TV's, with the channel before named): hints go, CH ± first, before the name
       of the channel before gives way; its BACK key is never cut (it shrank to "BA" on the TV). */
    await current.evaluate(() => { document.querySelector('.ltv-hint').style.right = '640px'; });
    await key(457); await current.waitForTimeout(300);
    const nm = await current.evaluate(() => { const h = document.querySelector('.ltv-hint'), sp = [...h.children], vis = sp.filter(e => getComputedStyle(e).display !== 'none'), n = h.querySelector('.is-name'), k = n.querySelector('.remote-key').getBoundingClientRect(), b = n.getBoundingClientRect(), t = n.querySelector('.ltv-hname');
      return { fits: h.scrollWidth <= h.clientWidth + 1, hidden: sp.filter(e => getComputedStyle(e).display === 'none').map(e => e.getAttribute('data-drop')), key: k.left >= b.left - 1 && k.right <= b.right + 1 && k.width > 40, name: t.textContent, full: t.scrollWidth <= t.clientWidth + 1, shown: vis.map(e => e.textContent) }; });
    check('With little room the other hints go first, CH ± first; the BACK key and the channel before stay whole', nm.fits && nm.hidden[0] === '1' && nm.key && nm.full && nm.name === 'Harbour News', nm);
    await current.evaluate(() => { document.querySelector('.ltv-hint').style.right = '1560px'; });
    await key(457); await current.waitForTimeout(300);
    const nm2 = await current.evaluate(() => { const h = document.querySelector('.ltv-hint'), n = h.querySelector('.is-name'), k = n.querySelector('.remote-key').getBoundingClientRect(), b = n.getBoundingClientRect(), t = n.querySelector('.ltv-hname');
      return { key: k.left >= b.left - 1 && k.right <= b.right + 1 && k.width > 40, cut: t.scrollWidth > t.clientWidth, ell: getComputedStyle(t).textOverflow, hidden: [...h.children].filter(e => getComputedStyle(e).display === 'none').length, drops: h.querySelectorAll('[data-drop]').length }; });
    check('With no room even then, only the name is cut with an ellipsis, the BACK key stays whole', nm2.key && nm2.cut && nm2.ell === 'ellipsis' && nm2.hidden === nm2.drops, nm2);
    await current.evaluate(() => { document.querySelector('.ltv-hint').style.right = ''; });
    await key(457); await current.waitForTimeout(300);
    await current.waitForFunction(() => document.querySelector('.ltv-banner.is-on .ltv-epg-next'));
    const clear = await current.evaluate(() => { const t = document.querySelector('.ltv-banner .ltv-epg-nt'), m = document.querySelector('.ltv-banner .ltv-bmeta').getBoundingClientRect();
      const r = document.createRange(); r.selectNodeContents(t); const box = t.getBoundingClientRect(), text = r.getBoundingClientRect();
      const ban = document.querySelector('.ltv-banner').getBoundingClientRect();
      return { shown: Math.min(box.right, text.right), lineBottom: box.bottom, chips: m.left, chipsTop: m.top, edge: ban.right, tall: ban.height, cut: t.scrollWidth <= t.clientWidth || getComputedStyle(t).textOverflow === 'ellipsis' }; });
    check('The channel banner is taller: the chips have a row of their own, and the next programme takes the whole width', clear.tall === 222 && clear.lineBottom <= clear.chipsTop && clear.shown > clear.chips && clear.shown <= clear.edge - 40 && clear.cut, clear);
    await nav('right');
    const pick = () => current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.querySelector('i') ? ' (' + r.querySelector('i').textContent + ')' : '') + (r.querySelector('.ltp-tick svg') ? ' ✓' : '') + (r.classList.contains('is-focus') ? '*' : '')));
    check('Right lists the tracks by language, with codec and channels, the playing one ticked and focused', same(await pick(), ['Hungarian (AC3 · 6-channel) ✓*', 'English (AAC · stereo)', 'Sound track 3 (AAC · mono)']), await pick());
    check('The picker has no letter hint and names what the TV keeps', !/Letters/.test(await hint()) && await current.evaluate(() => /keeps the choice for this channel/.test(document.querySelector('.ltv-pick').textContent)), await hint());
    await nav('down', 'ok');
    check('OK switches to the English track and the TV keeps it for the channel by its language', await current.evaluate(() => __av.sel.join('|') === 'play|play|AUDIO:2' && !document.querySelector('.ltv-pick.is-on'))
      && (await saved()).audio['http://iptv.example/live/fn.m3u8'] === 'lang:eng' && await chip() === 'English · 3 sound tracks', [await current.evaluate(() => __av.sel), (await saved()).audio, await chip()]);
    await key(428);
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url));
    await key(427);
    await current.waitForFunction(() => /fn\.m3u8$/.test(__av.url) && /English/.test((document.querySelector('.ltv-banner.is-on .ltv-q.is-audio') || {}).textContent || ''), null, { timeout: 8000 });
    await current.waitForFunction(() => __av.sel.length >= 6);
    check('Back on the channel: the player says the kept track plays but plays the first, so another is chosen and then the kept one', await current.evaluate(() => __av.sel.slice(3).join('|') === 'play|AUDIO:1|AUDIO:2' && __av.cur === 2), await current.evaluate(() => [__av.sel, __av.cur]));
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    await nav('right');
    const menu = () => current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent));
    check('The playing channel’s options offer Sound track…', (await menu()).includes('Sound track…'), await menu());
    await nav('back', 'up');
    await nav('right');
    check('Another channel’s options do not', !(await menu()).includes('Sound track…'), await menu());
    await nav('back', 'back');
    await nav('right');
    check('Back in the picture, the tracks open again from Right', (await pick()).length === 3 && (await pick())[1] === 'English (AAC · stereo) ✓*', await pick());
  });
  await run('Live TV: radios get a screen of their own, with the song read from the stream', async () => {
    await page();
    /* A stand-in AVPlay: the radio addresses carry sound only, the others a picture too. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '' };
      window.__sound = () => /radio\.example/.test(__av.url);
      window.webapis = { avplay: { open(u) { __av.url = u; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {},
        getTotalTrackInfo() { return (__sound() ? [] : [{ index: 0, type: 'VIDEO', extra_info: '{}' }]).concat([{ index: 1, type: 'AUDIO', extra_info: JSON.stringify({ language: 'hun', fourCC: 'AAC', channels: '2' }) }]); },
        getCurrentStreamInfo() { return [{ index: 1, type: 'AUDIO', extra_info: '{}' }].concat(__sound() ? [] : [{ index: 0, type: 'VIDEO', extra_info: JSON.stringify({ Width: '1920', Height: '1080', Bit_rate: '5000000' }) }]); } } };` }));
    const playlist = ['#EXTM3U',
      '#EXTINF:-1 tvg-country="HU" group-title="Music",Wave FM', 'http://radio.example/wave.mp3',
      '#EXTINF:-1 tvg-country="HU" group-title="Music",Night Rádió', 'http://radio.example/night/index.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="Other",Talk Corner', 'http://radio.example/talk.aac',
      '#EXTINF:-1 tvg-country="HU" group-title="Other",Radio Bar TV', 'http://iptv.example/live/bar.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="Other",Harbour News', 'http://iptv.example/live/hn.m3u8'].join('\n') + '\n';
    const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Icy-MetaData', 'Access-Control-Allow-Methods': 'GET' };
    const ss = n => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
    const frame = (id, text) => { const body = [3, ...Buffer.from(text, 'utf8')]; return [...Buffer.from(id), ...ss(body.length), 0, 0, ...body]; };
    const id3 = (...frames) => { const b = frames.flat(); return Buffer.from([...Buffer.from('ID3'), 4, 0, 0, ...ss(b.length), ...b]); };
    current.__radio = { icy: [], night: 0, talk: 0 };
    await current.route('http://radio.example/**', route => { const r = route.request(), u = r.url();
      if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
      if (u.endsWith('/wave.mp3')) { current.__radio.icy.push(r.headers()['icy-metadata'] || ''); return route.fulfill({ headers: { ...H, 'icy-metaint': '16' }, contentType: 'audio/mpeg', body: Buffer.concat([Buffer.alloc(16, 0x55), Buffer.from([4]), Buffer.from("StreamTitle='Wave Singers - Ocean Song';\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0", 'utf8'), Buffer.alloc(4096, 0x55)]) }); }
      if (u.endsWith('/night/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=128000,CODECS="mp4a.40.2"\nhi/playlist.m3u8\n' });
      if (u.endsWith('/night/hi/playlist.m3u8')) { current.__radio.night++; return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:10.0,\nseg100.aac\n#EXTINF:10.0,\nseg101.aac\n' }); }
      if (u.endsWith('/night/hi/seg101.aac')) return route.fulfill({ headers: H, contentType: 'audio/aac', body: Buffer.concat([id3(frame('TPE1', 'Éjjeli Zenekar'), frame('TIT2', 'Hold dala')), Buffer.alloc(2048, 0xff)]) });
      if (u.endsWith('/talk.aac')) { current.__radio.talk++; return route.fulfill({ headers: H, contentType: 'audio/aac', body: Buffer.concat([Buffer.alloc(64, 0xff), Buffer.from("StreamTitle='Talk Corner - the voice of the town';", 'utf8'), Buffer.alloc(4096, 0xff)]) }); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.route('http://iptv.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: playlist })
      : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const radio = () => current.evaluate(() => { const r = document.getElementById('ltvRadio'), q = s => (r.querySelector(s) || {}).textContent || '';
      return { on: r.classList.contains('is-on') && getComputedStyle(r).display !== 'none', name: q('h1'), kicker: q('.ltr-kicker'), song: q('.ltr-song b'), eq: !!r.querySelector('.ltr-eq i'), logo: !!r.querySelector('.ltr-logo .ltv-logo') }; });
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await nav('ok');
    await current.waitForFunction(() => /wave\.mp3$/.test(__av.url) && document.querySelector('#ltvRadio.is-on h1'));
    let r = await radio();
    check('A radio by its name: its own screen at once, with the logo tile, the name and its number', r.on && r.name === 'Wave FM' && r.kicker === 'Radio · 1' && r.logo && r.eq, r);
    check('The banner still comes over it', await current.evaluate(() => document.querySelector('.ltv-banner').classList.contains('is-on')));
    await current.waitForFunction(() => /Ocean Song/.test((document.querySelector('#ltvRadio .ltr-song b') || {}).textContent || ''));
    check('Icecast: the song is read from the stream, asked with Icy-MetaData', (await radio()).song === 'Wave Singers - Ocean Song' && current.__radio.icy[0] === '1', [await radio(), current.__radio.icy]);
    check('The backdrop and the card move by transform only, with no blur', await current.evaluate(() => [...document.querySelectorAll('#ltvRadio .ltr-blob, #ltvRadio .ltr-body, #ltvRadio .ltr-eq i')].every(e => { const s = getComputedStyle(e); return s.animationName !== 'none' && s.filter === 'none'; })));
    await key(427);
    await current.waitForFunction(() => /night\/index\.m3u8$/.test(__av.url) && /Hold dala/.test((document.querySelector('#ltvRadio .ltr-song b') || {}).textContent || ''));
    r = await radio();
    check('HLS: the master list is followed, and the newest segment’s ID3 tag gives artist and title', r.name === 'Night Rádió' && r.song === 'Éjjeli Zenekar – Hold dala', r);
    const icyBefore = current.__radio.icy.length;
    await key(427);
    await current.waitForFunction(() => /talk\.aac$/.test(__av.url));
    check('No name to go by: no radio screen while it starts', !(await radio()).on);
    await current.waitForFunction(() => document.querySelector('#ltvRadio.is-on'), null, { timeout: 5000 });
    r = await radio();
    for (let i = 0; i < 40 && !current.__radio.talk; i++) await current.waitForTimeout(100);
    await current.waitForTimeout(300); r = await radio();
    check('Once it plays with sound only, the stream makes it a radio; its name and slogan sent as the title are no song, so it says On air', r.on && r.name === 'Talk Corner' && r.song === 'On air' && current.__radio.talk >= 1, [r, current.__radio.talk]);
    await key(427);
    await current.waitForFunction(() => /bar\.m3u8$/.test(__av.url));
    check('Radio in a TV channel’s name: the radio screen first', (await radio()).on);
    await current.waitForFunction(() => !document.querySelector('#ltvRadio.is-on'), null, { timeout: 5000 });
    check('…until its picture shows it is not one', !(await radio()).on && current.__radio.icy.length === icyBefore, current.__radio.icy);
    await key(427);
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url));
    await current.waitForTimeout(1800);
    check('A TV channel never shows it', !(await radio()).on);
  });
  await run('Live TV: Back goes to the channel watched before, two quick presses go Home', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', opens: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.opens.push(u.split('/').pop()); }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() {}, pause() {}, stop() {}, close() {}, getCurrentStreamInfo() { return []; } } };` }));
    const playlist = ['#EXTM3U', '#EXTINF:-1 tvg-country="HU" group-title="News",Harbour News', 'http://iptv.example/live/hn.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="News",City Report', 'http://iptv.example/live/cr.m3u8',
      '#EXTINF:-1 tvg-country="HU" group-title="Films",Film Night', 'http://iptv.example/live/fn.m3u8'].join('\n') + '\n';
    const H = { 'Access-Control-Allow-Origin': '*' };
    await current.route('http://iptv.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: playlist })
      : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const hint = () => current.evaluate(() => document.querySelector('.ltv-hint').textContent);
    const where = () => current.evaluate(() => ShoreQA.where().view);
    await key(405);
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-chans .ltv-row'));
    await nav('ok');
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url) && document.querySelector('.ltv-banner.is-on'));
    check('Nothing watched before: the hints say Back goes Home', /BACKHome/.test(await hint()) && !/2× BACK/.test(await hint()), await hint());
    await key(427);
    await current.waitForFunction(() => /cr\.m3u8$/.test(__av.url));
    check('After CH +, the hints name the channel before for Back, and two presses for Home', /BACKHarbour News/.test(await hint()) && /2× BACKHome/.test(await hint()), await hint());
    await nav('back');
    check('One Back waits a moment for a second press', await where() === 'livetv' && /cr\.m3u8$/.test(await current.evaluate(() => __av.url)));
    await current.waitForFunction(() => /hn\.m3u8$/.test(__av.url));
    check('…then plays the channel before, and the hints offer the other one back', await where() === 'livetv' && /BACKCity Report/.test(await hint()), await hint());
    await nav('back');
    await current.waitForFunction(() => /cr\.m3u8$/.test(__av.url));
    check('Back again: the two channels in turn', await current.evaluate(() => __av.opens.join('|') === 'hn.m3u8|cr.m3u8|hn.m3u8|cr.m3u8'), await current.evaluate(() => __av.opens));
    await current.evaluate(() => { __av.opens = []; });
    await nav('back', 'back');
    await current.waitForFunction(() => ShoreQA.where().view !== 'livetv');
    await current.waitForTimeout(700);
    check('Two quick presses go Home, and no channel is changed on the way', await where() !== 'livetv' && await current.evaluate(() => !__av.opens.length && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).last === 'http://iptv.example/live/cr.m3u8'),
      [await where(), await current.evaluate(() => [__av.opens, JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).last])]);
    await key(405);
    await current.waitForFunction(() => ShoreQA.where().view === 'livetv' && /cr\.m3u8$/.test(__av.url));
    check('Back in Live TV, the pair is remembered: Back names the channel before', /BACKHarbour News/.test(await hint()), await hint());
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.ltv.has-panel'));
    await nav('back');
    await current.waitForTimeout(700);
    check('In the channel list Back only closes the list, as before', await where() === 'livetv' && await current.evaluate(() => !document.querySelector('.ltv.has-panel') && /cr\.m3u8$/.test(__av.url)));
  });
  await run('Live TV phone page sends the playlist address encrypted', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [];
    await phone.route('https://ntfy.sh/**', async route => { posts.push({ url: route.request().url(), body: route.request().postData(), tags: route.request().headers()['tags'] }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const topic = 'framehome-tv-abcdefghijklmnopqrst', k = Buffer.alloc(32, 9).toString('base64url');
    try {
      await phone.goto('file://' + root + 'docs/livetv/index.html#t=' + topic + '&k=' + k);
      await phone.fill('#paste', 'ftp://nope'); await phone.click('#send');
      check('Something that is not an http(s) address is refused', /http/.test(await phone.textContent('#status')) && !posts.length);
      const address = 'http://iptv.example/get.php?username=u&password=p&type=m3u_plus';
      await phone.fill('#paste', '  ' + address + ' '); await phone.click('#send');
      await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
      const msg = JSON.parse(posts[0].body), key = Buffer.alloc(32, 9), nonce = Buffer.from(msg.n, 'base64url'), data = Buffer.from(msg.code, 'base64url'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      check('Only the encrypted address goes to the TV channel', posts.length === 1 && posts[0].url === 'https://ntfy.sh/' + topic && posts[0].tags === 'frame-home-livetv' && !/password|iptv/.test(posts[0].body) && out.toString('utf8') === address);
      /* The relay asks to slow down (HTTP 429) once: the page waits and sends the same message again. */
      let refuse = 1; posts.length = 0;
      await phone.unroute('https://ntfy.sh/**');
      await phone.route('https://ntfy.sh/**', async route => { if (refuse-- > 0) return route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
        posts.push({ body: route.request().postData() }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{}' }); });
      await phone.fill('#paste', 'http://iptv.example/second.m3u8'); await phone.click('#send');
      await phone.waitForFunction(() => /slow down|lassítást/.test(document.getElementById('status').textContent), null, { timeout: 3000 });
      await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent), null, { timeout: 12000 });
      check('A relay that asks to slow down is waited for, and the message goes', posts.length === 1);
      refuse = 0;
      await phone.unroute('https://ntfy.sh/**');
      await phone.route('https://ntfy.sh/**', route => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }));
      await phone.fill('#paste', 'http://iptv.example/third.m3u8'); await phone.click('#send');
      await phone.waitForFunction(() => /HTTP 503/.test(document.getElementById('status').textContent), null, { timeout: 5000 });
      check('Another refusal says its HTTP status', true);
    } finally { await phone.close(); }
  });
  await run('BKK phone page: search a stop, pick routes and send them encrypted', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [];
    await phone.route('https://ntfy.sh/**', async route => { posts.push({ url: route.request().url(), body: route.request().postData(), tags: route.request().headers()['tags'] }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const stops = { BKK_F01234: { name: 'Sample square', deps: [['BKK_R7E', 'Sample terminus', 3], ['BKK_R4', 'Sample bridge', 5], ['BKK_R7E', 'Sample terminus', 11]] }, BKK_F05678: { name: 'Sample station', deps: [['BKK_RM2', 'Sample end', 1]] }, BKK_F09999: { name: 'Sample night stop', deps: [], sched: [['BKK_R9', 'Sample night end']], also: ['BKK_R4'] } };
    const routes = { BKK_R7E: { shortName: '7E', color: '0A5FA8', textColor: 'FFFFFF', type: 'BUS' }, BKK_R4: { shortName: '4', color: 'FFD800', textColor: '000000', type: 'TRAM' }, BKK_RM2: { shortName: 'M2', color: 'E41F18', textColor: 'FFFFFF', type: 'SUBWAY' }, BKK_R9: { shortName: '9', color: '009FE3', textColor: 'FFFFFF', type: 'BUS' } };
    await phone.route('https://futar.bkk.hu/**', route => { const u = new URL(route.request().url()), h = { 'Access-Control-Allow-Origin': '*' };
      if (u.searchParams.get('key') !== 'BKKKEY12345') return route.fulfill({ status: 401, headers: h, body: 'Invalid API key' });
      if (u.pathname.endsWith('/search.json')) return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ data: { entry: { stopIds: Object.keys(stops) }, references: { routes, stops: Object.fromEntries(Object.entries(stops).map(([id, s]) => [id, { id, name: s.name, routeIds: [...new Set(s.deps.map(d => d[0]).concat((s.sched || []).map(d => d[0]), s.also || []))] }])) } } }) });
      const id = u.searchParams.get('stopId'), trips = {};
      if (u.pathname.endsWith('/schedule-for-stop.json')) return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ data: { entry: { stopId: id, date: u.searchParams.get('date'),
        schedules: (stops[id].sched || []).map(d => ({ routeId: d[0], directions: [{ directionId: '0', groups: { g1: { groupId: 'g1', headsign: d[1] } }, stopTimes: [] }] })) }, references: { routes } } }) });
      const stopTimes = stops[id].deps.map((d, i) => { trips[id + i] = { routeId: d[0], tripHeadsign: d[1] }; return { tripId: id + i, stopHeadsign: d[1], departureTime: 1 }; });
      return route.fulfill({ headers: h, contentType: 'application/json', body: JSON.stringify({ data: { entry: { stopId: id, stopTimes }, references: { routes, trips } } }) }); });
    const topic = 'framehome-bkk-abcdefghijklmnopqrst', k = Buffer.alloc(32, 7).toString('base64url');
    try {
      await phone.goto('file://' + root + 'docs/bkk/index.html#t=' + topic + '&k=' + k);
      await phone.fill('#key', 'WRONG'); await phone.fill('#q', 'Sample'); await phone.click('#find');
      await phone.waitForFunction(() => /did not accept|nem fogadta el/.test(document.getElementById('fstatus').textContent));
      check('A wrong API key is reported on the phone', true);
      await phone.fill('#key', 'BKKKEY12345'); await phone.click('#find'); await phone.waitForFunction(() => document.querySelectorAll('.stop').length === 3);
      check('Search lists the stops with their route colours', await phone.evaluate(() => /Sample square/.test(document.querySelector('.stop').textContent) && document.querySelectorAll('.stop')[0].querySelectorAll('.chip').length === 2));
      await phone.click('.stop .stop-head'); await phone.waitForFunction(() => document.querySelectorAll('.route').length === 2);
      check('A stop shows each route once with where it goes', await phone.evaluate(() => [...document.querySelectorAll('.route')].map(r => r.querySelector('.chip').textContent + ' ' + r.querySelector('.to').textContent).join('|') === '7E → Sample terminus|4 → Sample bridge'));
      await phone.click('.route'); await phone.click('.stop:nth-child(2) .stop-head'); await phone.waitForFunction(() => document.querySelectorAll('.route').length === 3);
      await phone.click('.stop:nth-child(2) .route');
      await phone.click('.stop:nth-child(3) .stop-head'); await phone.waitForFunction(() => document.querySelectorAll('.stop:nth-child(3) .route').length === 2);
      check('A stop with nothing in the next two hours still offers its routes, from the timetable and the search', await phone.evaluate(() => [...document.querySelectorAll('.stop:nth-child(3) .route')].map(r => r.querySelector('.chip').textContent + ' ' + r.querySelector('.to').textContent).join('|')) === '9 → Sample night endNothing in the next two hours; the TV shows it when it runs.|4 Sample night stopNothing in the next two hours; the TV shows it when it runs.', await phone.evaluate(() => [...document.querySelectorAll('.stop:nth-child(3) .route')].map(r => r.textContent)));
      await phone.click('.stop:nth-child(3) .route');
      check('Chosen routes are listed with a count', await phone.evaluate(() => document.querySelectorAll('.pick').length === 3 && /3 \/ 3/.test(document.getElementById('count').textContent)));
      await phone.click('#send'); await phone.waitForFunction(() => /Done|Kész/.test(document.getElementById('status').textContent));
      const msg = JSON.parse(posts[0].body), key = Buffer.alloc(32, 7), nonce = Buffer.from(msg.n, 'base64url'), data = Buffer.from(msg.code, 'base64url'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      const got = JSON.parse(out.toString('utf8'));
      check('The phone sends the key and the routes, encrypted, to the TV channel only', posts.length === 1 && posts[0].url === 'https://ntfy.sh/' + topic && posts[0].tags === 'frame-home-bkk' && !/BKKKEY/.test(posts[0].body)
        && got.k === 'BKKKEY12345' && got.p.length === 3 && got.p[0].route === '7E' && got.p[1].route === 'M2' && got.p[1].dir === 'Sample end' && got.p[2].route === '9' && got.p[2].dir === 'Sample night end', got);
    } finally { await phone.close(); }
  });
  await run('Calendar: the panel takes focus and opens the month, months turn', async () => {
    await page({ seed: baseline({ clockPos: 'center', date: 'on' }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] }));
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'BKKKEY12345', picks: [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' }] })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-cal') && document.querySelector('.tr-panel .tr-row b'));
    check('With departures under it the calendar panel is a card of its own, clear of them', await current.evaluate(() => { const a = document.querySelector('.cap-panel.has-next').getBoundingClientRect(), b = document.querySelector('.tr-panel').getBoundingClientRect(); return b.top - a.bottom >= 18; }));
    await nav('up'); await nav('up');
    check('Up from the apps: departures, then the calendar', (await call('where')).zone === 'calendar' && await current.evaluate(() => document.querySelector('.cap-panel.has-next').classList.contains('is-focus')));
    await nav('up');
    check('Then the weather', (await call('where')).zone === 'weather');
    await nav('down'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.cms-day').length === 42);
    const now = new Date(), months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    check('OK opens this month with today ringed and the event dotted', await current.evaluate(() => !!document.querySelector('.cms-day.is-today .cms-dots i')) && (await current.textContent('.cms-title')) === months[now.getMonth()] + ' ' + now.getFullYear());
    check('The coming events are listed beside it', await current.evaluate(() => /Fogorvos/.test(document.querySelector('.cms-list').textContent) && /Today/.test(document.querySelector('.cms-date').textContent)));
    await nav('right');
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    check('Right turns to the next month', (await current.textContent('.cms-title')) === months[next.getMonth()] + ' ' + next.getFullYear());
    await nav('left'); await nav('left');
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    check('Left turns back, past months say so', (await current.textContent('.cms-title')) === months[prev.getMonth()] + ' ' + prev.getFullYear() && /Past month/.test(await current.textContent('.cms-right .kf-k')));
    await nav('back');
    check('Back closes it', (await state()).view === 'home');
  });
  await run('Calendar month: events in date order, the list scrolls', async () => {
    await page({ seed: baseline({ clockPos: 'center', date: 'on' }) });
    const n = new Date(), y = n.getMonth() === 11 ? n.getFullYear() + 1 : n.getFullYear(), m = (n.getMonth() + 1) % 12, z = v => String(v).padStart(2, '0'), ymd = d => y + z(m + 1) + z(d);
    const ev = [];
    // An all-day event late in the month first in the file, then timed events from the 1st.
    ev.push('BEGIN:VEVENT', 'UID:ad1', 'SUMMARY:Late all-day', 'DTSTART;VALUE=DATE:' + ymd(20), 'DTEND;VALUE=DATE:' + ymd(21), 'END:VEVENT');
    for (let d = 1; d <= 18; d++) ev.push('BEGIN:VEVENT', 'UID:t' + d, 'SUMMARY:Event ' + z(d), 'DTSTART:' + ymd(d) + 'T090000', 'DURATION:PT1H', 'END:VEVENT');
    ev.push('BEGIN:VEVENT', 'UID:ad2', 'SUMMARY:Same-day all-day', 'DTSTART;VALUE=DATE:' + ymd(3), 'DTEND;VALUE=DATE:' + ymd(4), 'END:VEVENT');
    current.__icsExtra = ev;
    await current.evaluate(() => localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-cal'));
    await nav('up'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.cms-day').length === 42);
    await nav('right'); await current.waitForTimeout(100);
    const titles = await current.evaluate(() => Array.prototype.map.call(document.querySelectorAll('.cms-what'), e => e.textContent));
    check('Every event of the month is listed (no cut at twelve)', titles.length === 20, titles);
    check('Listed by day: the 3rd\'s all-day event before its timed one, the 20th\'s after the 18th', titles.indexOf('Same-day all-day') === titles.indexOf('Event 03') - 1 && titles.indexOf('Late all-day') === titles.length - 1 && titles[0] === 'Event 01', titles);
    const before = await current.evaluate(() => ({ t: getComputedStyle(document.querySelector('.cms-list')).transform, bar: getComputedStyle(document.querySelector('.cms-bar')).display, more: document.querySelector('.cms-right').classList.contains('is-more') }));
    check('The list does not fit, so it shows a scroll bar and fades at the bottom', before.bar !== 'none' && before.more && (before.t === 'none' || before.t === 'matrix(1, 0, 0, 1, 0, 0)'), before);
    check('The hint offers Up and Down', /▲ ▼/.test(await current.textContent('.kf-hint')));
    await nav('down'); await nav('down'); await current.waitForTimeout(300);
    const moved = await current.evaluate(() => { const v = document.querySelector('.cms-view').getBoundingClientRect(), first = Array.prototype.filter.call(document.querySelectorAll('.cms-what'), e => e.getBoundingClientRect().top >= v.top - 1)[0]; return first && first.textContent; });
    check('Down scrolls the list an event at a time', moved === 'Event 02' || moved === 'Same-day all-day', moved);
    for (let i = 0; i < 30; i++) await nav('down');
    await current.waitForTimeout(300);
    const end = await current.evaluate(() => { const v = document.querySelector('.cms-view').getBoundingClientRect(), all = document.querySelectorAll('.cms-ev'), last = all[all.length - 1].getBoundingClientRect(); return { fits: last.bottom <= v.bottom + 1, more: document.querySelector('.cms-right').classList.contains('is-more') }; });
    check('It stops with the last event in view', end.fits && !end.more, end);
    await nav('up');
    check('Up scrolls back', await current.evaluate(() => document.querySelector('.cms-right').classList.contains('is-more')));
    await nav('right'); await current.waitForTimeout(400);
    check('Turning the month starts the list from the top', await current.evaluate(() => { const t = getComputedStyle(document.querySelector('.cms-list')).transform; return t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'; }));
    const grid = await current.evaluate(() => { const g = document.querySelector('.cms-left').getBoundingClientRect(), r = document.querySelector('.cms-right').getBoundingClientRect(); return { g: g.width, r: r.width }; });
    check('The events take more room than the grid', grid.r > grid.g * 1.4, grid);
    current.__icsExtra = null;
  });
  await run('Custom Home arrangement: a 7 × 5 grid, arranged with the remote', async () => {
    await page({ seed: baseline({ clockPos: 'center', date: 'on', homeLayout: 'custom' }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] }));
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'BKKKEY12345', picks: [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' }] })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.hg .cap-cal') && document.querySelector('.hg .tr-panel .tr-row b'));
    const box = sel => current.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, cx: (b.left + b.right) / 2 }; }, sel);
    const stageW = await current.evaluate(() => document.querySelector('.stage').getBoundingClientRect().width), scale = stageW / 1920;
    let clock = await box('.hg-b-clock'), cal = await box('.hg-b-calendar'), tr = await box('.hg-b-transit');
    check('Custom starts like the default: clock, date and weather, calendar and departures in the middle column, exactly centred, without overlapping', Math.abs(clock.cx - stageW / 2) < 2 && Math.abs(cal.cx - stageW / 2) < 2 && cal.t >= clock.b && tr.t >= cal.b, { clock, cal, tr });
    await current.evaluate(() => ShoreQA.activate('settings')).catch(() => {}); await scene('settings'); await current.evaluate(() => ShoreQA.activate('settings.group.layout')); await current.waitForTimeout(400);
    check('Layout has the arrangement choice and Arrange Home', await current.evaluate(() => !!document.querySelector('[data-action="choice.homeLayout.custom"]') && !!document.querySelector('[data-action="home.arrange"]')));
    await current.evaluate(() => ShoreQA.activate('home.arrange')); await current.waitForFunction(() => document.querySelectorAll('.hg-guide i').length === 35);
    check('Arranging shows the 35 cells on Home, the clock chosen first', (await state()).view === 'home' && await current.evaluate(() => document.querySelector('.hg-b.is-sel').getAttribute('data-block') === 'clock'));
    await nav('right'); await nav('right');
    check('Left and Right choose the block', await current.evaluate(() => document.querySelector('.hg-b.is-sel').getAttribute('data-block') === 'calendar'));
    await nav('ok'); await nav('ok'); for (let i = 0; i < 4; i++) await nav('left'); await nav('down');
    check('OK, then Move, picks it up; the arrows move it a cell at a time and stop at the edge', await current.evaluate(() => !!document.querySelector('.hg-b.is-held') && document.querySelector('.hg-guide i.is-target') === document.querySelectorAll('.hg-guide i')[2 * 7 + 0]));
    await nav('ok'); await nav('back');
    cal = await box('.hg-b-calendar');
    const saved = await current.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).filter(v => /homeCells/.test(v)).map(v => JSON.parse(v).homeCells)[0]);
    check('OK puts it down, Back finishes; the place is saved and the panel stands at the left edge', !(await current.evaluate(() => document.querySelector('.hg-guide'))) && saved.calendar === '20' && Math.abs(cal.l - 72 * scale) < 3, { saved, cal });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.hg .cap-cal'));
    cal = await box('.hg-b-calendar'); const text = await current.evaluate(() => { const e = document.querySelector('.hg-b-transit .tr-to'); return e.scrollWidth <= e.clientWidth + 1; });
    check('After a restart the panel is still there, and nothing is cut off', Math.abs(cal.l - 72 * scale) < 3 && text);
    await current.evaluate(() => ShoreQA.activate('settings')).catch(() => {}); await scene('settings'); await current.evaluate(() => ShoreQA.activate('settings.group.layout')); await current.waitForTimeout(300);
    await current.evaluate(() => ShoreQA.activate('choice.homeLayout.default')); await nav('back'); await nav('back'); await current.waitForTimeout(300);
    check('Default brings back the usual centred Home', await current.evaluate(() => !document.querySelector('.hg') && !!document.querySelector('.caption > .caption-head')));
  });
  await run('Custom Home arrangement: the arrows follow where the widgets stand', async () => {
    await page({ seed: baseline({ clockPos: 'center', date: 'on', homeLayout: 'custom', homeCells: { clock: '13', info: '23', calendar: '00', transit: '46' } }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] }));
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'BKKKEY12345', picks: [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' }] })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.hg [data-z="calendar"]') && document.querySelector('.hg .tr-panel .tr-row b') && document.querySelector('.hg [data-z="weather"]'));
    const zone = async () => (await call('where')).zone;
    await nav('up');
    check('Up from the apps takes the lowest widget: the departures at the bottom right', await zone() === 'transit');
    await nav('up');
    check('Up from there goes to the weather in the middle', await zone() === 'weather');
    await nav('left');
    check('Left from the weather reaches the calendar at the top left', await zone() === 'calendar');
    await nav('right');
    check('Right from the calendar comes back to the weather', await zone() === 'weather');
    await nav('down');
    check('Down from the weather goes to the departures below it', await zone() === 'transit');
    await nav('down');
    check('Down from the lowest widget goes to the apps', await zone() === 'apps');
    await nav('up'); await nav('up'); await nav('left'); await nav('up');
    check('Up from the top widget reaches the top row', await zone() === 'util');
  });
  await run('Custom Home arrangement: the calendar and the departures can be widened and matched', async () => {
    await page({ seed: baseline({ clockPos: 'center', date: 'on', homeLayout: 'custom' }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] }));
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'BKKKEY12345', picks: [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' }] })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.hg .cap-cal') && document.querySelector('.hg .tr-panel .tr-row b'));
    const widths = () => current.evaluate(() => { const w = s => document.querySelector(s).offsetWidth; return { cal: w('.hg-b-calendar .cap-panel'), tr: w('.hg-b-transit .cap-panel') }; });
    const before = await widths();
    await scene('settings'); await current.evaluate(() => ShoreQA.activate('settings.group.layout')); await current.waitForTimeout(300);
    check('Default widths is listed under Arrange Home, idle while nothing is widened', await current.evaluate(() => { const e = document.querySelector('[data-action="home.widths"]'); return !!e && /is-disabled/.test(e.className); }));
    await current.evaluate(() => ShoreQA.activate('home.arrange')); await current.waitForFunction(() => document.querySelector('.hg-guide'));
    await nav('right'); await nav('right'); await nav('ok');
    check('OK on the calendar opens a menu: Move, Width, Same width as Departures', await current.evaluate(() => [...document.querySelectorAll('.hg-opt')].map(e => e.textContent).join('|')) === 'Move|Width|Same width as Departures');
    await nav('down'); await nav('ok'); await nav('right'); await nav('right'); await nav('right'); await current.waitForTimeout(200);
    let w = await widths();
    check('Width: Right makes the calendar 40 px wider each time, the px shown', w.cal === Math.max(before.cal, before.cal) + 120 && new RegExp(w.cal + ' px').test(await current.textContent('.hg-hint')), { before, w });
    await nav('left'); await current.waitForTimeout(100); w = await widths();
    check('Left makes it narrower again', w.cal === before.cal + 80, { before, w });
    for (let i = 0; i < 10; i++) await nav('left');
    w = await widths();
    check('Never narrower than its own width', w.cal === before.cal, { before, w });
    await nav('ok'); await nav('right'); await nav('ok'); await nav('down'); await nav('down'); await nav('ok'); await current.waitForTimeout(200);
    w = await widths();
    check('Same width as Calendar makes the two panels equally wide (the wider one)', w.cal === w.tr && w.tr === Math.max(before.cal, before.tr), { before, w });
    await nav('back');
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.hg .cap-cal') && document.querySelector('.hg .tr-panel .tr-row b'));
    w = await widths();
    check('The widths are kept after a restart', w.cal === w.tr && w.tr === Math.max(before.cal, before.tr), { before, w });
    // A long event makes the calendar wider on its own: the linked departures follow without being asked again.
    const d = new Date(Date.now() + 50 * 60000), z = n => String(n).padStart(2, '0');
    current.__icsExtra = ['BEGIN:VEVENT', 'UID:long', 'SUMMARY:A much longer event title that makes the calendar panel wider', 'DTSTART:' + d.getUTCFullYear() + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + 'T' + z(d.getUTCHours()) + z(d.getUTCMinutes()) + '00Z', 'DURATION:PT1H', 'END:VEVENT'];
    await current.evaluate(() => Object.keys(localStorage).filter(k => /calendar/.test(k) && !/v1$/.test(k)).forEach(k => localStorage.removeItem(k)));
    await current.reload(); await ready(); await current.waitForFunction(() => /much longer/.test((document.querySelector('.hg-b-calendar') || {}).textContent || '') && document.querySelector('.hg .tr-panel .tr-row b'));
    const grown = await widths();
    check('When the calendar grows, the linked departures follow on their own', grown.cal > w.cal && grown.cal === grown.tr, { w, grown });
    current.__icsExtra = null;
    await scene('settings'); await current.evaluate(() => ShoreQA.activate('settings.group.layout')); await current.waitForTimeout(300);
    await current.evaluate(() => ShoreQA.activate('home.widths')); await nav('back'); await nav('back'); await current.waitForTimeout(300);
    w = await widths();
    check('Default widths unlinks them: each panel has its own width again', w.tr === before.tr && w.cal === grown.cal && w.cal !== w.tr, { before, grown, w });
  });
  await run('Settings pages: every row can be reached; BKK routes; the version under System', async () => {
    await page({ seed: baseline({}) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.bkk.v1', JSON.stringify({ key: 'BKKKEY12345', picks: [{ stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R7E', route: '7E', color: '0A5FA8', text: 'FFFFFF', type: 'BUS', dir: 'Sample terminus' }, { stopId: 'BKK_F01234', stop: 'Sample square', routeId: 'BKK_R4', route: '4', color: 'FFD800', text: '000000', type: 'TRAM', dir: 'Sample bridge' }, { stopId: 'BKK_F05678', stop: 'Sample station', routeId: 'BKK_RM2', route: 'M2', color: 'E41F18', text: 'FFFFFF', type: 'SUBWAY', dir: 'Sample end' }] }));
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] })); });
    await current.reload(); await ready();
    const dupes = {};
    for (const g of ['background', 'layout', 'typography', 'region', 'system', 'connections']) {
      await group(g); await current.waitForTimeout(150);
      const d = await current.evaluate(() => { const a = [...document.querySelectorAll('#appearanceRows [data-action]')].map(e => e.getAttribute('data-action')); return a.filter((x, i) => a.indexOf(x) !== i); });
      if (d.length) dupes[g] = d;
    }
    await group('connections'); await act('conn.bkk'); await current.waitForTimeout(200);
    const bd = await current.evaluate(() => { const a = [...document.querySelectorAll('#appearanceRows [data-action]')].map(e => e.getAttribute('data-action')); return a.filter((x, i) => a.indexOf(x) !== i); });
    if (bd.length) dupes.bkk = bd;
    check('No Settings page has two rows with the same action (focus is kept by action)', !Object.keys(dupes).length, dupes);
    const seen = [];
    for (let i = 0; i < 9; i++) { seen.push((await call('where')).focusAction); await nav('down'); }
    for (let i = 0; i < 9; i++) { await nav('up'); seen.push((await call('where')).focusAction); }
    check('BKK departures: Down walks every route and Up comes back to the top', ['bkk.route.0', 'bkk.route.1', 'bkk.route.2', 'bkk.connect', 'bkk.signout'].every(a => seen.includes(a)) && seen.slice(9).includes('select.bkkShow') && seen[seen.length - 1] === 'settings.back', seen);
    await group('system'); await current.waitForTimeout(150);
    check('System shows the installed version', await current.evaluate(() => { const r = document.querySelector('[data-action="system.version"]'); return !!r && r.textContent.indexOf((ShoreQA.state().appVersion || '').trim()) >= 0 && /Version|Verzió/.test(r.textContent); }));
    check('System shows this TV’s phone pages code: the start of its key’s SHA-256', await current.evaluate(() => { const r = document.querySelector('[data-action="system.pagecode"]'), k = localStorage.getItem('cleanframe.pages.v1');
      return !!r && /^[A-Za-z0-9_-]{24}$/.test(k || '') && /(Phone pages code|Telefonos oldalak kódja)/.test(r.textContent) && /[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}/.test(r.textContent) ? r.textContent.match(/[0-9A-F]{4}(-[0-9A-F]{4}){3}/)[0] + ' ' + k : ''; })
      .then(v => { const [code, key] = v.split(' '); const h = createHash('sha256').update(key || '').digest('hex').slice(0, 16).toUpperCase(); return !!v && code === h.match(/.{4}/g).join('-'); }));
  });
  await run('Under a derived ID from the installer, the app still hides itself from All apps', async () => {
    await page();
    await current.evaluate(() => localStorage.setItem('qa.selfId', 'AlexFrmH0x.HomeDeck'));
    await current.reload(); await ready();
    await current.evaluate(() => { window.__tv.catalog.push({ id: 'AlexFrmH0x.HomeDeck', name: 'HomeDeck', show: true, iconPath: '' }); });
    await act('util.apps'); await current.waitForFunction(() => !ShoreQA.state().catalog.loading);
    const ids = (await state()).catalog.ids;
    check('The running copy is not listed among the apps', !ids.includes('AlexFrmH0x.HomeDeck') && ids.length > 3, ids);
    await current.evaluate(() => localStorage.removeItem('qa.selfId'));
  });
  await run('A first start with nothing saved opens with the README layout and Metro Settings', async () => {
    await page({ seed: undefined });
    const st = await state();
    check('Fresh install: Modern dock, minimal icons with names, icon controls, centred thin clock with seconds and date, Metro Settings', st.dockStyle === 'modern' && st.iconStyle === 'minimal' && st.apps === 'both' && st.controls === 'icons' && st.clockPos === 'center' && st.clockStyle === 'thin' && st.seconds === 'on' && st.date === 'on' && st.settingsLook === 'metro' && st.topStyle === 'bar', st);
    await page();
    const old = await state();
    check('Saved preferences keep their own values (an update changes nothing)', old.dockStyle === 'shelf' && old.clockPos === 'corner' && old.settingsLook === 'original', old);
  });
  await run('A saved separate-widgets top bar comes back as the Dock bar', async () => {
    await page({ seed: baseline({ topStyle: 'cards', controls: 'icons' }) });
    check('The stage uses the top Dock bar', await current.evaluate(() => /top-bar/.test(document.getElementById('stage').className)));
  });
  await run('Settings lists keep their place when the focus moves; the calendar month fetches again', async () => {
    await page({ seed: baseline({ homeLayout: 'custom', homeWidths: { same: true } }) }); await group('layout');
    for (let i = 0; i < 9; i++) { await nav('down'); await current.waitForTimeout(260); }
    const tr = await current.evaluate(() => new Promise(done => { const out = [], t0 = performance.now(); ShoreQA.nav(['up']);
      (function tick() { const el = document.querySelector('#appearanceRows .set-scroll'); out.push(new DOMMatrix(getComputedStyle(el).transform).m42); if (performance.now() - t0 < 300) requestAnimationFrame(tick); else done(out); })(); }));
    check('Scrolled down in Layout, Up does not slide the rebuilt list in from the top', tr[0] < -40 && tr.every(y => Math.abs(y - tr[0]) < 2), tr);
    await page({ seed: baseline({ clockPos: 'center', date: 'on' }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Family', colour: 'teal' }] })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-cal'));
    const before = await current.evaluate(() => window.__icsCount = 0);
    let fetched = 0; current.on('request', r => { if (/calendar\.google\.com/.test(r.url())) fetched++; });
    await nav('up'); await nav('ok'); await current.waitForFunction(() => document.querySelectorAll('.cms-day').length === 42); await current.waitForTimeout(600);
    check('Opening the calendar month fetches the calendar again', fetched >= 1, fetched);
  });
  await run('Kifli: the card shares the top Dock bar with the song', async () => {
    await page({ seed: baseline({ topStyle: 'bar', controls: 'both', clockPos: 'center', alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp' }, { id: 'amzn1.alexa.endpoint.lamp-2', name: 'Right lamp' }, { id: 'amzn1.alexa.endpoint.lamp-3', name: 'Piano lamp' }, { id: 'amzn1.alexa.endpoint.plug-1', name: 'Fan' }, { id: 'amzn1.alexa.endpoint.temp-1', name: 'Bedroom' }, { id: 'amzn1.alexa.endpoint.echo-1', name: 'Globe' }] }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() }));
      localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 }));
      localStorage.setItem('cleanframe.kifli.v1', JSON.stringify({ client: 'fh-client-1', redirect: 'https://bathoryalex.github.io/CleanFrame/kifli/', refresh: 'KFrefresh', access: 'KFaccess', until: Date.now() + 3600000 })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music') && document.querySelector('.cap-kifli') && document.querySelectorAll('.u-lamp').length === 6);
    await current.waitForTimeout(300);
    const r = await current.evaluate(() => { const b = e => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom }; };
      return { music: b(document.querySelector('.cap-music')), kifli: b(document.querySelector('.cap-kifli')), util: b(document.querySelector('.utils .u')) }; });
    check('Song, Kifli card and six switches sit in one row without overlapping', r.music.r <= r.kifli.l && r.kifli.r <= r.util.l && Math.abs(r.music.t - r.kifli.t) < 2 && Math.abs(r.music.b - r.kifli.b) < 2, r);
    await upTop(); await nav('left');
    check('Left from the first control reaches Kifli, then the song', (await call('where')).zone === 'kifli' && (await nav('left'), (await call('where')).zone === 'music'), await call('where'));
    await nav('right');
    check('Right from the song goes back to Kifli', (await call('where')).zone === 'kifli');
  });
  await run('Live TV: the USB timeshift test writes, fetches, plays back and cleans up', async () => {
    await page();
    /* A USB drive in memory (Tizen 5.0 file handles) and a player that plays a file as far as it is
       written, and jumps. The file:// address of the recording is refused, so the test has to try the
       plain path. Like the owner's TV, one partition refuses a folder ('no space') and pieces over 64 KB
       fail to write, so the test has to move on and find what works. The channel's parts are real
       (scripts/fixtures/live-part*.ts, 3 × 4 s), so hls.js really plays them from the drive. */
    await current.addInitScript(() => {
      const files = window.__files = {}; window.__deleted = ''; window.__refuse = false;
      const text = d => { let s = ''; for (let i = 0; i < d.length; i++) s += String.fromCharCode(d[i]); return s; };
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'internal0', type: 'INTERNAL', state: 'MOUNTED' }, { label: 'removable_sdb9', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok, err) { setTimeout(() => /^removable_sdb9/.test(p) || (__refuse && /^removable/.test(p)) ? err({ name: 'IOError', message: 'No space left on device' }) : ok(), 5); },
        openFile(p, mode) { if (mode === 'w') files[p] = { size: 0, text: '', chunks: [] }; const f = files[p]; if (!f) throw { name: 'NotFoundError' };
          const all = () => { const out = new Uint8Array(f.size); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          return { writeData(d) { if (d.length > 65536) throw { name: 'IOError', message: 'Error during file write.' }; f.size += d.length; f.chunks.push(new Uint8Array(d)); if (/\.m3u8$/.test(p)) f.text += text(d); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 5); }, seek() { return f.size; }, close() {} }; },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); window.__deleted = p; setTimeout(ok, 5); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { opened: [], url: '', t0: 0, playing: false };
      window.webapis = { avplay: {
        open(u) { __av.url = u; __av.opened.push(u); __av.playing = false; },
        setDisplayRect() {}, setListener(l) { __av.l = l; },
        prepareAsync(ok, err) { setTimeout(() => /^file:.*all\\.ts$/.test(__av.url) ? err({ name: 'PLAYER_ERROR_INVALID_URI' }) : ok(), 20); },
        play() { __av.playing = true; __av.t0 = Date.now(); },
        seekTo(ms, ok) { __av.t0 = Date.now() - ms; setTimeout(ok, 5); },
        /* 4 s of picture per written part, as far as the file is written now. */
        getCurrentTime() { if (!__av.playing) return 0; const f = __files['removable_sda1/HomeDeck-probe/' + __av.url.split('/').pop()];
          return Math.min(Date.now() - __av.t0, f ? f.chunks.reduce((a, c) => a + c.length, 0) / __partSize * 4000 : 0); },
        stop() { __av.playing = false; }, close() { __av.playing = false; } } };` }));
    /* The test also tries to read the drive with a plain request; in a browser that is refused. */
    current.__expectedFailures.push('file:///opt/media/USBDriveA1/');
    const H = { 'Access-Control-Allow-Origin': '*' };
    const realParts = [0, 1, 2].map(i => readFileSync(root + 'scripts/fixtures/live-part' + i + '.ts'));
    await current.addInitScript(size => { window.__partSize = size; }, realParts.reduce((a, b) => a + b.length, 0) / 3);
    await current.route('http://hls.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Harbour News\nhttp://hls.example/ch/index.m3u8\n#EXTINF:-1 group-title="News",Plain Stream\nhttp://hls.example/plain.ts\n' });
      if (u.endsWith('/ch/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.4d401e,mp4a.40.2"\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=4800000,RESOLUTION=1920x1080,CODECS="avc1.640028,mp4a.40.2"\nhi.m3u8\n' });
      if (u.endsWith('/ch/hi.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:40\n' + [40, 41, 42, 43, 44].map(n => '#EXTINF:4.000,\nseg' + n + '.ts').join('\n') + '\n' });
      const seg = /\/ch\/seg4([234])\.ts$/.exec(u);
      if (seg) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: realParts[seg[1] - 2] });
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://hls.example/list.m3u8', last: 'http://hls.example/ch/index.m3u8' })));
    await current.reload(); await ready();
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    check('Settings → Live TV offers the USB timeshift test', (await call('actions')).includes('livetv.usbprobe'));
    await act('livetv.usbprobe');
    await current.waitForFunction(() => FrameUsbProbe.current() && FrameUsbProbe.current().done, null, { timeout: 60000 });
    const r = await current.evaluate(() => { const c = FrameUsbProbe.current(); return { channel: c.channel, steps: Object.fromEntries(c.steps.map(s => [s.id, s.state + ' | ' + s.detail])), view: ShoreQA.state().view,
      shown: [...document.querySelectorAll('.usbp-step')].map(e => e.className.replace('usbp-step is-', '') + ' ' + e.querySelector('b').textContent), files: Object.keys(__files), deleted: __deleted, opened: __av.opened }; });
    const st = id => r.steps[id] || '';
    check('It tries the channel last watched, on the USB drives it finds', r.channel === 'Harbour News' && /^ok \| removable_sdb9, removable_sda1 · /.test(st('drive')), r.steps);
    check('A partition that refuses a folder is skipped, and the next one is tried', /^ok \| removable_sdb9: folder ✗ IOError: No space left on device \| removable_sda1: /.test(st('write')), st('write'));
    check('Each way of writing is tried: small pieces work, large ones fail', /data 1K ✓ [\d.]+ MB\/s · data 16K ✓ .*data 256K ✗ IOError: Error during file write\..*async 64K ✗ .*blob 64K ✗ /.test(st('write')), st('write'));
    check('It writes 4 MB the best way that worked and says how fast', / → removable_sda1, data (1|16|64)K: 4\.0 MB in [\d.]+ s = [\d.]+ MB\/s/.test(st('write')), st('write'));
    check('It fetches the last three parts of the best stream and says how fast the server sent them', /^ok \| Harbour News: 3 parts, 12\.0 s, .*× real time\) · 1920x1080 · avc1\.640028,mp4a\.40\.2/.test(st('fetch')), st('fetch'));
    check('One recorded file plays and jumps 4 s before its end; the plain path is tried when the file:// address is refused', /^ok \| played to (8|9|10|11|12)\.\d s · jumped to 8\.0 s of 12\.0 s: got there \(jump ✓\) \(as file:\/\/ first: prepare: PLAYER_ERROR_INVALID_URI\) · \/opt\/media\/USBDriveA1\/HomeDeck-probe\/all\.ts$/.test(st('file')), st('file'));
    check('A file that grows while it plays plays on past its first part, at the address form that worked', /^ok \| played on past the first part: [\d.]+ s of 12\.0 s \(first part 4\.0 s, 3 parts written\) · \/opt\/media\/USBDriveA1\/HomeDeck-probe\/grow\.ts$/.test(st('grow')), st('grow'));
    check('hls.js plays the parts from the drive and jumps', /^ok \| hls\.js 1\.6\.15: started in [\d.]+ s, played to [\d.]+ s, jumped to 8\.0 s and played on to (9|10|11|12)\.\d s · dropped \d+ of \d+ frames · \d+ reads, \d+ ms each · plain request to the drive ✗/.test(st('hls')), st('hls'));
    check('The JavaScript player route lists what it supports', /^ok \| [✓✗] avc1\.640028,mp4a\.40\.2 · /.test(st('mse')), st('mse'));
    check('Everything written is deleted at the end', /^ok \| HomeDeck-probe deleted/.test(st('clean')) && r.deleted === 'removable_sda1/HomeDeck-probe' && r.files.length === 0, { clean: st('clean'), files: r.files });
    const box = await current.evaluate(() => { const l = document.querySelector('.usbp-list').getBoundingClientRect(), f = document.querySelector('.usbp-foot').getBoundingClientRect(); return { list: l.bottom, foot: f.top }; });
    check('The steps stay clear of the line at the bottom', box.list <= box.foot, box);
    await current.screenshot({ path: root + '.local/qa/usb-probe.png' });
    check('The screen lists the eight steps with their results', r.view === 'usbprobe' && r.shown.length === 8 && r.shown.every(x => /^ok /.test(x)), r.shown);
    await nav('ok');
    check('OK closes it once done', (await state()).view === 'appearance');
    /* Back while it runs: it stops, the player stops, the folder goes. */
    await current.evaluate(() => { __deleted = ''; });
    await act('livetv.usbprobe');
    await current.waitForFunction(() => /fetch|file/.test((FrameUsbProbe.current().steps.find(s => s.state === 'busy') || {}).id || ''), null, { timeout: 20000 });
    await nav('back');
    await current.waitForTimeout(300);
    const b = await current.evaluate(() => ({ view: ShoreQA.state().view, deleted: __deleted, playing: __av.playing, cancelled: FrameUsbProbe.current().cancelled }));
    check('Back stops the test and deletes what it wrote', b.view === 'appearance' && b.deleted === 'removable_sda1/HomeDeck-probe' && !b.playing && b.cancelled, b);
    /* No partition takes a folder: the app's own storage is tried, to tell a refusing drive from a TV
       that writes nothing. */
    await current.evaluate(() => { __refuse = true; __deleted = ''; });
    await act('livetv.usbprobe');
    await current.waitForFunction(() => FrameUsbProbe.current() && FrameUsbProbe.current().done, null, { timeout: 30000 });
    const w = await current.evaluate(() => Object.fromEntries(FrameUsbProbe.current().steps.map(s => [s.id, s.state + ' | ' + s.detail])));
    check('When no partition writes, the app’s own storage is tried and the drive is named as the cause', /^fail \| removable_sdb9: folder ✗ .* \| removable_sda1: folder ✗ IOError: No space left on device \| app storage: ✓ writes, so the drive refuses$/.test(w.write) && w.fetch.indexOf('skip') === 0 && w.clean.indexOf('skip') === 0, w);
    await nav('ok');
  });

  await run('Live TV: a hidden rtmp:// channel stays hidden after a restart, and keeps its other marks', async () => {
    await page();
    const H = { 'Access-Control-Allow-Origin': '*' };
    await current.route('http://marks.example/**', route => route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="Local",Plain One\nhttp://marks.example/a.m3u8\n#EXTINF:-1 group-title="Local",Flash Era\nrtmp://marks.example/live/stream1\n#EXTINF:-1 group-title="Local",Plain Two\nhttps://marks.example/b.m3u8\n' }));
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://marks.example/list.m3u8' })); });
    await current.reload(); await ready();
    await current.evaluate(() => new Promise(ok => FrameIPTV.load(true, ok)));
    const find = () => current.evaluate(() => FrameIPTV.channels().findIndex(c => c.url === 'rtmp://marks.example/live/stream1'));
    const n = await find();
    await current.evaluate(n => { FrameIPTV.toggleHidden(n); FrameIPTV.toggleFav(n); FrameIPTV.rename(n, 'Old Flash'); }, n);
    const before = await current.evaluate(n => ({ hidden: FrameIPTV.isHidden(n), fav: FrameIPTV.isFav(n) }), n);
    await current.reload(); await ready();
    await current.evaluate(() => new Promise(ok => FrameIPTV.load(true, ok)));
    const m = await find();
    const after = await current.evaluate(m => ({ hidden: FrameIPTV.isHidden(m), fav: FrameIPTV.isFav(m), name: FrameIPTV.channel(m).name, stored: JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).hide }), m);
    check('An rtmp:// channel hidden (and made a favourite, renamed) is still so after the app starts again', before.hidden && before.fav && after.hidden && after.fav && after.name === 'Old Flash' && after.stored.includes('rtmp://marks.example/live/stream1'), [before, after]);
  });
  await run('Live TV: the guide shows IMDb and Metacritic scores from OMDb, with a key sent from the phone', async () => {
    await page();
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', calls: [] };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.calls.push('open'); }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.calls.push('play'); }, pause() {}, stop() {}, close() {}, getCurrentStreamInfo() { return []; } } };` }));
    const H = { 'Access-Control-Allow-Origin': '*' }, now = Date.now(), min = 60000, stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const prog = (a, b, body) => '  <programme start="' + stamp(now + a * min) + '" stop="' + stamp(now + b * min) + '" channel="Film.hu">\n' + body + '  </programme>\n';
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="Film.hu"><display-name>Film Sample</display-name></channel>\n'
      + prog(-30, 30, '    <title lang="hu">A csendes kikötő</title>\n    <title lang="en">Quiet Harbour, The; Il porto tranquillo</title>\n    <desc lang="hu">Egy kikötőváros egy hosszú telen át.</desc>\n    <credits>\n      <director>Ann Sample</director>\n      <actor>Bo Example</actor>\n    </credits>\n    <date>2006</date>\n')
      + prog(30, 90, '    <title lang="hu">Másik történet</title>\n    <title lang="en">Another Story</title>\n    <credits><director>Bob Example</director></credits>\n    <date>2001</date>\n')
      + prog(90, 150, '    <title lang="hu">Esti híradó</title>\n')
      + prog(150, 210, '    <title lang="hu">Kórházi napok</title>\n    <title lang="en">HOSPITAL DAYS II. EP. 04 - THE NEW DOCTOR</title>\n    <sub-title lang="hu">Az új orvos</sub-title>\n    <episode-num system="onscreen">S2E4</episode-num>\n    <date>2019</date>\n')
      + '</tv>\n';
    await current.route('http://rate.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U x-tvg-url="http://rate.example/guide.xml.gz"\n#EXTINF:-1 tvg-id="Film.hu" group-title="Films",Film Sample\nhttp://rate.example/live/film.m3u8\n' });
      if (u.endsWith('.xml.gz')) return route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) });
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }); });
    const omdb = [];
    current.__expectedFailures.push('apikey=wrong123');
    await current.route('https://www.omdbapi.com/**', route => { const u = new URL(route.request().url()), q = Object.fromEntries(u.searchParams); omdb.push(q);
      const json = b => route.fulfill({ status: b.Error === 'Invalid API key!' ? 401 : 200, headers: H, contentType: 'application/json', body: JSON.stringify(b) });
      if (q.apikey !== 'ab12cd34') return json({ Response: 'False', Error: 'Invalid API key!' });
      if (q.i) return json({ Response: 'True', Title: 'Check', imdbID: q.i });
      if (q.t === 'The Quiet Harbour' && q.y === '2006') return json({ Response: 'True', Title: q.t, Year: '2006', Director: 'Ann Sample', imdbRating: '7.3', Metascore: '65', imdbID: 'tt0000001' });
      if (q.t === 'Another Story') return json({ Response: 'True', Title: q.t, Year: '2001', Director: 'Carl Other', imdbRating: '5.0', Metascore: '30', imdbID: 'tt0000002' });
      if (q.t === 'HOSPITAL DAYS' && q.type === 'series') return json({ Response: 'True', Title: q.t, Year: '2018–', Director: 'N/A', imdbRating: '8.1', Metascore: 'N/A', imdbID: 'tt0000003' });
      return json({ Response: 'False', Error: 'Movie not found!' }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://rate.example/list.m3u8', last: 'http://rate.example/live/film.m3u8' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const scores = sel => current.evaluate(sel => [...document.querySelectorAll(sel + ' .ltg-score')].map(e => e.textContent + (e.classList.contains('is-good') ? '+' : '')), sel);
    const title = () => current.evaluate(() => document.querySelector('.ltg-info h2').firstChild.textContent.trim());
    const year = sel => current.evaluate(s => (document.querySelector(s + ' h2 .ltg-year') || {}).textContent || '', sel || '.ltg-info');
    const liveSettings = async () => { await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv'); };
    const openGuide = async () => { await key(405); await current.waitForFunction(() => window.__av && /film\.m3u8$/.test(__av.url)); await current.waitForFunction(() => FrameIPTV.hasGuide(0), null, { timeout: 15000 }); await key(458); await current.waitForFunction(() => document.querySelector('.ltv-grid.is-on .ltg-info h2')); };
    await openGuide();
    await current.waitForTimeout(1100);
    check('Without an OMDb key the guide shows no scores and asks nobody', (await title()) === 'A csendes kikötő' && !(await scores('.ltg-info')).length && !omdb.length, omdb);
    check('A film shows its year beside its title, from the guide (no OMDb needed)', (await year()) === '2006');
    await nav('back'); await nav('back');
    await scene('home'); await liveSettings();
    check('Settings offer the ratings with what they need', await current.evaluate(() => /Film ratings in the guide: off/.test(document.querySelector('[data-action="livetv.ratings"]').textContent) && /OMDb key/.test(document.querySelector('[data-action="livetv.ratings"]').textContent)));
    await act('livetv.ratings');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    let url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code opens the ratings page with a channel and an encryption key', url.startsWith('https://bathoryalex.github.io/CleanFrame/ratings/#t=framehome-ratings-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('k')), url);
    const enc = (keyB64, text) => { const k = Buffer.from(keyB64, 'base64url'), nonce = Buffer.from('0123456789abcdef'), data = Buffer.from(text, 'utf8'), out = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); out[i] = data[i] ^ createHash('sha256').update(Buffer.concat([k, nonce, ctr])).digest()[i % 32]; }
      return JSON.stringify({ code: out.toString('base64url'), n: nonce.toString('base64url') }); };
    current.__ratingsMsg = enc(frag.get('k'), JSON.stringify({ k: 'wrong123' }));
    await current.waitForFunction(() => /did not accept|nem fogadta el/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    check('A key OMDb refuses is reported and not kept', await current.evaluate(() => !(JSON.parse(localStorage.getItem('cleanframe.ratings.v1') || '{}').key)));
    await nav('ok');
    await current.waitForFunction(u => document.querySelector('.phone-qr')._payload && document.querySelector('.phone-qr')._payload !== u, url);
    url = await current.evaluate(() => document.querySelector('.phone-qr')._payload); frag = new URLSearchParams(url.split('#')[1]);
    current.__ratingsMsg = enc(frag.get('k'), JSON.stringify({ k: 'ab12cd34' }));
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    check('A key OMDb takes is kept on the TV', await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.ratings.v1')).key === 'ab12cd34'));
    current.__ratingsMsg = null; await nav('ok');
    check('Settings say the ratings are on', await current.evaluate(() => /Film ratings in the guide: on/.test(document.querySelector('[data-action="livetv.ratings"]').textContent)));
    omdb.length = 0;
    await scene('home');
    await openGuide();
    await current.waitForFunction(() => document.querySelector('.ltg-info .ltg-score'), null, { timeout: 5000 });
    check('The film in focus shows its IMDb rating and Metascore beside the time, found by its English title (the article put back in front) and year', same(await scores('.ltg-info'), ['IMDb7.3', 'Metacritic65+']) && omdb.length === 1 && omdb[0].t === 'The Quiet Harbour' && omdb[0].y === '2006' && !omdb[0].type, omdb);
    await key(457);
    check('The whole description shows them too', same(await scores('.ltg-more'), ['IMDb7.3', 'Metacritic65+']));
    check('…and the year', (await year('.ltg-more')) === '2006');
    await key(457);
    await nav('right'); await current.waitForTimeout(1300);
    check('A film of the same title by another director shows no score, also when asked once more without the year', (await title()) === 'Másik történet' && !(await scores('.ltg-info')).length && omdb.length === 3 && omdb[1].t === 'Another Story' && omdb[1].y === '2001' && omdb[2].t === 'Another Story' && !omdb[2].y, omdb);
    await nav('right'); await current.waitForTimeout(1100);
    check('A programme without an original title or year is not looked up', (await title()) === 'Esti híradó' && omdb.length === 3, omdb);
    check('…and shows no year', (await year()) === '');
    await nav('right');
    await current.waitForFunction(() => document.querySelector('.ltg-info .ltg-score'), null, { timeout: 5000 });
    check('An episode is looked up as a series by its title without the season and episode, without the year, and shows only the score OMDb has', same(await scores('.ltg-info'), ['IMDb8.1']) && omdb.length === 4 && omdb[3].t === 'HOSPITAL DAYS' && omdb[3].type === 'series' && !omdb[3].y, omdb);
    check('An episode shows no year, though the guide gives one (it is the episode’s)', (await year()) === '');
    await nav('left', 'left', 'left'); await current.waitForTimeout(1100);
    check('Moving back shows the known scores at once and asks again for none', same(await scores('.ltg-info'), ['IMDb7.3', 'Metacritic65+']) && omdb.length === 4, omdb);
    await current.reload(); await ready();
    await openGuide(); await current.waitForTimeout(1100);
    check('The scores are kept after a restart, without asking again', same(await scores('.ltg-info'), ['IMDb7.3', 'Metacritic65+']) && omdb.length === 4, omdb);
    check('Guide titles are cleaned the ways the Hungarian guide writes them', same(await current.evaluate(() => [
      { t: 'x', o: 'THE SAMPLE SHOW V. EP. 10 - AN EPISODE', x: 1 }, { t: 'x', o: 'Sample 7; Fast Sample 7', y: 2015 }, { t: 'x', o: 'Sample Film, The (2006)', y: 2006 },
      { t: 'x', o: 'Sample Docs: Season 13', y: 2024 }, { t: 'x', o: 'Der Beispiel (aka Sample Medic) V.', x: 1 }, { t: 'x', o: 'SAMPLE STRIKE V. - THE LONG CASE EP. 01', x: 1 }, { t: 'x', o: 'Danny Sample aka Unleashed Sample (2005)', y: 2005 }
    ].map(p => FrameRatings._query(p).tries.map(q => q.t + (q.y ? ' ' + q.y : '') + (q.type ? ' ' + q.type : '') + (q.near ? ' ~' + q.near : '')).join(' | '))), [
      'THE SAMPLE SHOW series', 'Sample 7 2015 | Fast Sample 7 2015 | Sample 7 ~2015', 'The Sample Film 2006 | The Sample Film ~2006',
      'Sample Docs series', 'Der Beispiel series | Sample Medic series', 'SAMPLE STRIKE series', 'Danny Sample 2005 | Unleashed Sample 2005 | Danny Sample ~2005']));
    await current.screenshot({ path: out + 'livetv-ratings.jpg', quality: 90 });
    await nav('back'); await nav('back'); await scene('home'); await liveSettings();
    check('Settings count what is known and today’s lookups', await current.evaluate(() => /Scores of 2 programmes known · 4 lookups today/.test(document.querySelector('[data-action="livetv.ratings"]').textContent)), await current.evaluate(() => document.querySelector('[data-action="livetv.ratings"]').textContent));
    await act('livetv.ratingsForget');
    check('Forgetting the key takes the scores with it', await current.evaluate(() => !JSON.parse(localStorage.getItem('cleanframe.ratings.v1')).key && !localStorage.getItem('cleanframe.ratings.cache.v2') && /: off/.test(document.querySelector('[data-action="livetv.ratings"]').textContent)));
  });
  await run('Live TV ratings phone page: tries the OMDb key, then sends it encrypted', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [], tried = [];
    await phone.route('https://ntfy.sh/**', async route => { posts.push({ url: route.request().url(), body: route.request().postData(), tags: route.request().headers()['tags'] }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    await phone.route('https://www.omdbapi.com/**', route => { const k = new URL(route.request().url()).searchParams.get('apikey'); tried.push(k);
      return route.fulfill({ status: k === 'ab12cd34' ? 200 : 401, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(k === 'ab12cd34' ? { Response: 'True', imdbID: 'tt0111161' } : { Response: 'False', Error: 'Invalid API key!' }) }); });
    const topic = 'framehome-ratings-abcdefghijklmnopqrst', k = Buffer.alloc(32, 5).toString('base64url');
    try {
      await phone.goto('file://' + root + 'docs/ratings/index.html#t=' + topic + '&k=' + k);
      check('The page explains where the free key comes from', await phone.evaluate(() => /omdbapi\.com/.test(document.body.textContent) && document.querySelectorAll('ol li').length === 3));
      await phone.fill('#key', 'wrong123'); await phone.click('#send');
      await phone.waitForFunction(() => /does not accept|nem fogadja el/.test(document.getElementById('status').textContent));
      check('A key OMDb refuses is reported on the phone and not sent', !posts.length && tried[0] === 'wrong123');
      await phone.fill('#key', ' ab12cd34 '); await phone.click('#send');
      await phone.waitForFunction(() => /Done|Kész/.test(document.getElementById('status').textContent));
      const msg = JSON.parse(posts[0].body), key = Buffer.alloc(32, 5), nonce = Buffer.from(msg.n, 'base64url'), data = Buffer.from(msg.code, 'base64url'), dec = Buffer.alloc(data.length);
      for (let i = 0; i < data.length; i++) { const ctr = Buffer.alloc(4); ctr.writeUInt32BE(Math.floor(i / 32)); dec[i] = data[i] ^ createHash('sha256').update(Buffer.concat([key, nonce, ctr])).digest()[i % 32]; }
      check('The phone sends the key encrypted, to the TV channel only', posts.length === 1 && posts[0].url === 'https://ntfy.sh/' + topic && posts[0].tags === 'frame-home-ratings' && !/ab12cd34/.test(posts[0].body) && JSON.parse(dec.toString('utf8')).k === 'ab12cd34');
    } finally { await phone.close(); }
  });
  await run('Live TV: a drive that stops taking writes: the recorder stops trying, and goes on when it takes them again', async () => {
    await page();
    /* A drive in memory like the owner's: sda2 refuses every write, sda1 takes them. Non-blocking
       writes and reads, moves and deletes as Tizen 5.0 has them. */
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { window.__wtries = (window.__wtries || 0) + 1; if (stor(p) || window.__wall) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle', opens: 0 };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.opens++; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* A live channel: three 2 s parts in its list, one more every 2 s (real parts, so hls.js really
       plays them), and a second channel the same way. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' };
    let t0 = 0;
    await current.route('http://shift.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Harbour News\nhttp://shift.example/a/index.m3u8\n#EXTINF:-1 group-title="News",Bay Sport\nhttp://shift.example/b/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=640x360\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=1280x720\nhi.m3u8\n' });
      if (u.endsWith('/hi.m3u8')) { if (!t0) t0 = Date.now(); const top = 2 + Math.floor((Date.now() - t0) / 2000), first = Math.max(0, top - 2);
        return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + (100 + first) + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\nseg' + (100 + first + i) + '.ts').join('\n') + '\n' }); }
      const m = /\/seg(\d+)\.ts$/.exec(u);
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[(+m[1] - 100) % 10] });
      return route.fulfill({ status: 404, headers: H }); });
    current.__expectedFailures.push('lo.m3u8');
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://shift.example/list.m3u8', last: 'http://shift.example/a/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const look = () => current.evaluate(() => { const v = document.querySelector('video.ltv-shift-video'), q = s => (document.querySelector(s) || {}).textContent || '';
      return { av: __av.state, avUrl: __av.url, video: !!v, t: v ? +v.currentTime.toFixed(1) : -1, paused: v ? v.paused : null, pos: FrameShift.position(), range: FrameShift.range(), st: FrameShift.status(),
        bar: q('.ltv-shift-time'), pbar: !!document.querySelector('.ltv-banner .ltv-shift.is-paused'), track: !!document.querySelector('.ltv-banner .ltv-shift-bar'), hint: q('.ltv-hint'), status: q('.ltv-status'), files: Object.keys(__files).sort() }; });
    await key(405);
    await current.waitForFunction(() => window.__av && /a\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(() => FrameShift.status().seconds >= 4, null, { timeout: 15000 });
    await current.evaluate(() => { window.__wall = true; window.__wtries = 0; });
    await current.waitForFunction(() => FrameShift.status().why === 'write', null, { timeout: 20000 });
    await current.waitForTimeout(16000);
    const t1 = await current.evaluate(() => window.__wtries);
    await current.waitForTimeout(10000);
    const halted = await current.evaluate(t => ({ tries: window.__wtries - t, why: FrameShift.status().why, detail: FrameShift.status().detail, chip: (document.querySelector('.ltv-q.is-warn') || {}).textContent || '' }), t1);
    check('Every write refused: after three in a row the recorder stops writing, saying why', halted.tries === 0 && halted.why === 'write' && /IOError/.test(halted.detail), halted);
    await current.evaluate(() => { window.__wall = false; });
    await current.waitForFunction(() => FrameShift.status().why === '', null, { timeout: 75000 });
    const back = await current.evaluate(() => FrameShift.status().seconds);
    await current.waitForTimeout(6000);
    check('A minute later a small test file goes, and the recording goes on', (await current.evaluate(() => FrameShift.status().seconds)) > back);
  });
  await run('Live TV: timeshift records to the USB drive and plays back from it', async () => {
    await page();
    /* A drive in memory like the owner's: sda2 refuses every write, sda1 takes them. Non-blocking
       writes and reads, moves and deletes as Tizen 5.0 has them. */
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { window.__wtries = (window.__wtries || 0) + 1; if (stor(p) || window.__wall) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle', opens: 0 };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.opens++; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* A live channel: three 2 s parts in its list, one more every 2 s (real parts, so hls.js really
       plays them), and a second channel the same way. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' };
    let t0 = 0;
    await current.route('http://shift.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Harbour News\nhttp://shift.example/a/index.m3u8\n#EXTINF:-1 group-title="News",Bay Sport\nhttp://shift.example/b/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000,RESOLUTION=640x360\nlo.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=1280x720\nhi.m3u8\n' });
      if (u.endsWith('/hi.m3u8')) { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 2);
        return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + (100 + first) + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\nseg' + (100 + first + i) + '.ts').join('\n') + '\n' }); }
      const m = /\/seg1(\d\d)\.ts$/.exec(u);
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1]] });
      return route.fulfill({ status: 404, headers: H }); });
    current.__expectedFailures.push('lo.m3u8');
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://shift.example/list.m3u8', last: 'http://shift.example/a/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const look = () => current.evaluate(() => { const v = document.querySelector('video.ltv-shift-video'), q = s => (document.querySelector(s) || {}).textContent || '';
      return { av: __av.state, avUrl: __av.url, video: !!v, t: v ? +v.currentTime.toFixed(1) : -1, paused: v ? v.paused : null, pos: FrameShift.position(), range: FrameShift.range(), st: FrameShift.status(),
        bar: q('.ltv-shift-time'), pbar: !!document.querySelector('.ltv-banner .ltv-shift.is-paused'), track: !!document.querySelector('.ltv-banner .ltv-shift-bar'), hint: q('.ltv-hint'), status: q('.ltv-status'), files: Object.keys(__files).sort() }; });
    await key(405);
    await current.waitForFunction(() => window.__av && /a\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(() => FrameShift.status().seconds >= 4, null, { timeout: 15000 });
    let r = await look();
    check('While the channel plays live, it is recorded to the partition that takes files, best stream first', r.st.drive === 'removable_sda1' && r.files.includes('removable_sda1/HomeDeck-timeshift/g1p0.ts') && r.files.includes('removable_sda1/HomeDeck-timeshift/rec1.m3u8') && !r.files.some(f => /sda2/.test(f)), r);
    check('The recorded list lists the parts it saved', await current.evaluate(() => { const f = __files['removable_sda1/HomeDeck-timeshift/rec1.m3u8']; const t = new TextDecoder().decode(f.chunks[0]); return /#EXT-X-MEDIA-SEQUENCE:0/.test(t) && /g1p0\.ts\n/.test(t) && /g1p1\.ts\n/.test(t); }));
    await nav('right');
    check('Live with a recording, the hints offer ◀ to go back', /10 seconds back/.test((await look()).hint), (await look()).hint);
    await current.evaluate(() => { document.querySelector('.ltv-hint').style.right = '420px'; });
    await nav('right');
    const fit = await current.evaluate(() => { const h = document.querySelector('.ltv-hint'), sp = [...h.children], vis = sp.filter(e => getComputedStyle(e).display !== 'none');
      return { fits: h.scrollWidth <= h.clientWidth + 1, oneLine: vis.every(e => e.getBoundingClientRect().height < 50), hidden: sp.filter(e => getComputedStyle(e).display === 'none').map(e => e.getAttribute('data-drop')), shown: vis.map(e => e.textContent) }; });
    check('Hints that do not fit on the line are left out, CH ± first, and none breaks in two', fit.fits && fit.oneLine && fit.hidden[0] === '1' && fit.shown.some(t => /Channel list/.test(t)), fit);
    await current.evaluate(() => { document.querySelector('.ltv-hint').style.right = ''; });
    await nav('right');
    check('With room again they all come back', await current.evaluate(() => [...document.querySelector('.ltv-hint').children].every(e => getComputedStyle(e).display !== 'none')));
    check('Watching live, the banner shows neither how much it can rewind nor REC', !(await current.evaluate(() => document.querySelector('.ltv-banner .ltv-q.is-rec, .ltv-banner .ltv-q.is-buf'))));
    await key(19);
    await current.waitForTimeout(1500);
    const chip = await current.evaluate(() => { const b = document.querySelector('.ltv-banner .ltv-q.is-buf'); return { text: b ? b.textContent : '', icon: !!(b && b.querySelector('svg')), rec: !!document.querySelector('.ltv-banner .ltv-q.is-rec') }; });
    check('Paused, the banner says how far back it can go (timeshift icon, not REC: nothing is being recorded on purpose)', /^0:\d\d to rewind$/.test(chip.text) && chip.icon && !chip.rec, chip);
    r = await look();
    check('Pause: the TV’s player pauses (live, as before), and the bar shows where it paused and how far behind live, not a box over the picture', r.av === 'paused' && r.pbar && r.track && /^−0:0[1-9]$/.test(r.bar) && !r.status, r);
    await current.screenshot({ path: root + '.local/qa/timeshift-paused.png' });
    await key(415);
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 20000 });
    r = await look();
    check('Play goes on from the recording: the TV’s player stops, hls.js plays the parts from the drive', r.av === 'closed' && r.video && r.pos >= 0, r);
    check('The banner shows how far behind live it plays, with Live at the end of a bar', /^−0:\d\d$/.test(r.bar) && /Live/.test(r.hint) && /10 seconds/.test(r.hint), r);
    check('From the recording the hints offer the red key to record too', /Record/.test(r.hint) && await current.evaluate(() => !!document.querySelector('.ltv-hint .remote-key.is-red')), r.hint);
    /* With a guide for this channel, the one bar is the programme: the dot where the picture is, the recorded part up to now brighter. */
    await current.evaluate(() => { const F = window.FrameIPTV, t = Date.now(), p = { s: t - 20 * 60000, e: t + 40 * 60000, t: 'Harbour Report' }; window.__sched = [F.schedule, F.onAir];
      F.schedule = () => [p]; F.onAir = () => ({ now: p, next: { s: p.e, e: p.e + 1800000, t: 'Weather' } }); });
    await key(457); await current.waitForTimeout(1200);
    const pb = await current.evaluate(() => { const f = document.querySelector('.ltv-banner .ltv-bfoot .ltv-shift.is-prog'), px = e => e ? parseFloat(e.style.width) : -1;
      return f && { time: f.querySelector('.ltv-shift-time').textContent, end: f.querySelector('.ltv-shift-end').textContent, fill: px(f.querySelector('.ltv-shift-fill')), past: px(f.querySelector('.ltv-shift-past')), rec: !!f.querySelector('.ltv-shift-rec'), dot: !!f.querySelector('.ltv-shift-dot'), bars: document.querySelectorAll('.ltv-banner .ltv-shift-bar').length }; });
    check('From the recording with a guide, the one bar is the programme: a dot where the picture is, just behind now, and the recorded part up to now', pb && /^−0:\d\d$/.test(pb.time) && pb.dot && pb.rec && pb.bars === 1 && pb.past > 33 && pb.past < 34.5 && pb.fill <= pb.past && pb.fill > 32, pb);
    await current.screenshot({ path: root + '.local/qa/timeshift-prog.png' });
    await current.evaluate(() => { const F = window.FrameIPTV; [F.schedule, F.onAir] = window.__sched; });
    await current.screenshot({ path: root + '.local/qa/timeshift.png' });
    await current.waitForTimeout(3000);
    const before = (await look()).pos;
    await nav('left');
    await current.waitForTimeout(800);
    r = await look();
    check('◀ goes 10 s back in the recording (no further than its start)', r.pos < before - 1 && r.pos >= r.range.start, [before, r]);
    await key(19);
    await current.waitForTimeout(400);
    r = await look();
    check('Pause pauses the recording, and the bar says so', r.paused === true && r.pbar && r.track && !r.status, r);
    await key(415);
    await current.waitForTimeout(600);
    check('Play goes on in it', (await look()).paused === false);
    await current.waitForTimeout(5600);
    r = await look();
    check('Playing from the recording, the hints go away with the banner', r.video && !r.paused && !r.hint && !(await current.evaluate(() => document.querySelector('.ltv-banner').classList.contains('is-on'))), r);
    await nav('down');
    r = await look();
    check('▼ brings back the bar and the hints without moving or opening the list', r.video && /10 seconds/.test(r.hint) && /^−\d:\d\d$/.test(r.bar) && !(await current.evaluate(() => document.querySelector('.ltv').classList.contains('has-panel'))), r);
    for (let i = 0; i < 6 && (await look()).video; i++) { await nav('right'); await current.waitForTimeout(300); }
    r = await look();
    check('▶ moves on, and reaching the end of the recording goes back to the TV’s player, live', !r.video && r.av === 'playing' && /a\/index\.m3u8$/.test(r.avUrl), r);
    check('Going live keeps the same recording', r.files.includes('removable_sda1/HomeDeck-timeshift/rec1.m3u8'), r.files);
    await nav('left');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.2; }, null, { timeout: 20000 });
    check('From live, ◀ starts the recording 10 s back', (await look()).video);
    await nav('up');
    await current.waitForTimeout(300);
    r = await look();
    check('▲ goes back to live', !r.video && r.av === 'playing', r);
    /* A recording that never starts playing (here: the video refuses to play). */
    await current.evaluate(() => { window.__realPlay = HTMLMediaElement.prototype.play; window.__plays = 0; window.__videos = new Set();
      HTMLMediaElement.prototype.play = function () { if (this.classList.contains('ltv-shift-video')) { __plays++; __videos.add(this); return Promise.resolve(); } return __realPlay.call(this); }; });
    await nav('left');
    await current.waitForFunction(() => !!document.querySelector('.ltv-banner.is-on .ltv-stats.is-mini'), null, { timeout: 8000 });
    await nav('down');
    await current.waitForFunction(() => [...document.querySelectorAll('.ltv-banner .ltv-stats .lts-status')].some(e => /loaded|Waiting for the recording/.test(e.textContent)), null, { timeout: 12000 });
    check('While it waits for the recording, the banner says how far it got', true);
    const clear = await current.evaluate(() => { const st = document.querySelector('.ltv-status.is-on .ltv-spin, .ltv-status.is-on p'), pn = document.querySelector('.ltv-banner.is-on .ltv-stats');
      if (!st || !pn) return { st: !!st, pn: !!pn }; const a = st.getBoundingClientRect(), b = pn.getBoundingClientRect(); return { stBottom: Math.round(a.bottom), panelTop: Math.round(b.top), ok: a.bottom <= b.top - 16 }; });
    check('What the picture waits for sits clear above the recorder’s panel, not under it', clear.ok === true, clear);
    await current.waitForFunction(() => /did not start playing/.test(document.getElementById('ltvNote').textContent), null, { timeout: 45000 });
    const stuck = await current.evaluate(() => ({ note: document.getElementById('ltvNote').textContent, videos: __videos.size, video: !!document.querySelector('video.ltv-shift-video') }));
    await current.waitForFunction(() => __av.state === 'playing');
    check('A recording that does not start playing is set up once more, then live plays again and the note says how far it got', /did not start playing: (\d+ s loaded, the video did not play|\d+ parts loaded, no picture decoded|no part of it loaded)/.test(stuck.note) && stuck.videos === 2 && !stuck.video, stuck);
    await current.waitForTimeout(6000);
    check('The note stays long enough to read', await current.evaluate(() => /did not start playing/.test(document.getElementById('ltvNote').textContent) && document.getElementById('ltvNote').classList.contains('is-on')));
    await current.evaluate(() => { HTMLMediaElement.prototype.play = window.__realPlay; });
    await current.waitForTimeout(10000);
    await key(19); await current.waitForTimeout(300);
    check('Paused live with a recording, the hints offer ◀ ▶ and the red key', /◀ ▶10 seconds/.test((await look()).hint) && /Record/.test((await look()).hint), (await look()).hint);
    await nav('right');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.2; }, null, { timeout: 20000 });
    check('Paused, ▶ also starts the recording, from a little after the pause', (await look()).video);
    await nav('up'); await current.waitForTimeout(300);
    await key(427);
    await current.waitForFunction(() => /b\/index\.m3u8$/.test(__av.url) && FrameShift.ready(__av.url), null, { timeout: 15000 });
    r = await look();
    check('Another channel: the old recording is deleted and the new one starts', !r.files.some(f => /\/g1p|rec1/.test(f)) && r.files.includes('removable_sda1/HomeDeck-timeshift/rec2.m3u8'), r.files);
    await nav('back'); await nav('back');
    await current.waitForTimeout(500);
    r = await look();
    check('Leaving Live TV deletes the recording', !r.files.some(f => /\.ts$|\.m3u8$/.test(f)) && (await state()).view !== 'livetv', r.files);
    await group('connections'); await act('conn.livetv'); await current.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
    check('Settings → Live TV has the timeshift row, with how long it keeps', (await call('actions')).includes('livetv.shift') && /Timeshift to a USB drive: 30 minutes/.test(await current.evaluate(() => document.body.textContent)));
    const lateRow = await current.evaluate(() => { const r = document.querySelector('[data-action="livetv.reclate"]'); if (!r) return null; const v = r.querySelector('.set-value'), l = r.querySelector('.set-label'); return { chev: !!r.querySelector('.set-chev'), value: v.textContent, fits: v.scrollWidth <= v.clientWidth + 1, under: v.getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 2, lines: Math.round(v.getBoundingClientRect().height / parseFloat(getComputedStyle(v).lineHeight)) }; });
    check('Recordings go on after the end: no ▸, and the whole description shows under the name, on more lines', !!lateRow && !lateRow.chev && lateRow.fits && lateRow.under && lateRow.lines >= 2 && /what records now too\.$/.test(lateRow.value), lateRow);
    await act('livetv.shift');
    const okChanges =  /Timeshift to a USB drive: 1 hour/.test(await current.evaluate(() => document.body.textContent)) && await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.shift.v1')).minutes === 60);
    check('OK changes how long it keeps: 30 minutes, 1 hour, 2 hours, Off', okChanges);
    await act('livetv.shift'); await act('livetv.shift');
    check('… and Off', /Timeshift to a USB drive: Off/.test(await current.evaluate(() => document.body.textContent)));
    /* Off: Pause works as before, and ◀ says where to turn timeshift on, over the picture. */
    await nav('back'); await nav('back'); await current.waitForTimeout(400);
    await key(405);
    await current.waitForFunction(() => window.__av && __av.state === 'playing' && ShoreQA.state().view === 'livetv');
    await key(19); await current.waitForTimeout(300); await nav('left'); await current.waitForTimeout(300);
    const note = await current.evaluate(() => { const n = document.getElementById('ltvNote'); return { on: n.classList.contains('is-on'), text: n.textContent, z: +getComputedStyle(n).zIndex, rec: Object.keys(__files).filter(f => /\.ts$/.test(f)).length }; });
    check('Timeshift off: ◀ while paused says how to turn it on, over the picture, and nothing is recorded', note.on && /Timeshift to a USB drive/.test(note.text) && note.rec === 0, note);
  });

  await run('Live TV: timeshift records a channel with separate sound tracks, and plays back the one chosen', async () => {
    await page();
    /* The same drive in memory as above (sda2 refuses writes, sda1 takes them). */
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    /* The TV's player names two sound tracks, English and Hungarian, and plays the second. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; },
        getTotalTrackInfo() { return [{ type: 'VIDEO', index: 0, extra_info: '{}' }, { type: 'AUDIO', index: 1, extra_info: '{"language":"eng"}' }, { type: 'AUDIO', index: 2, extra_info: '{"language":"hun"}' }]; },
        getCurrentStreamInfo() { return [{ type: 'AUDIO', index: 2 }]; }, setSelectTrack() {} } };` }));
    /* A live channel whose picture and two sound tracks come as three lists, with clock times; one
       more 2 s part in each every 2 s. Real parts (a test picture, a 440 Hz and a 660 Hz tone). */
    const fx = n => readFileSync(root + 'scripts/fixtures/shift-audio/' + n + '.ts');
    const v = [...Array(10).keys()].map(i => fx('v' + i)), en = [...Array(10).keys()].map(i => fx('a' + i)), hu = [...Array(10).keys()].map(i => fx('b' + i));
    const H = { 'Access-Control-Allow-Origin': '*' }, T0 = Date.parse('2026-12-12T18:00:00Z');
    let t0 = 0;
    const media = kind => { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 2);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXT-X-PROGRAM-DATE-TIME:' + new Date(T0 + (first + i) * 2000).toISOString() + '\n#EXTINF:2.000,\n' + kind + (first + i) + '.ts').join('\n') + '\n'; };
    await current.route('http://dub.example/**', route => { const u = route.request().url(), M = { headers: H, contentType: 'application/vnd.apple.mpegurl' };
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="Films",Dub Cinema\nhttp://dub.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill(Object.assign({ body: '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="English",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES,URI="audio_en.m3u8"\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="Magyar",LANGUAGE="hu",AUTOSELECT=YES,URI="audio_hu.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=300000,CODECS="avc1.42c00c,mp4a.40.2",RESOLUTION=320x180,AUDIO="aud"\nvideo.m3u8\n' }, M));
      if (u.endsWith('/video.m3u8')) return route.fulfill(Object.assign({ body: media('v') }, M));
      if (u.endsWith('/audio_en.m3u8')) return route.fulfill(Object.assign({ body: media('a') }, M));
      if (u.endsWith('/audio_hu.m3u8')) return route.fulfill(Object.assign({ body: media('b') }, M));
      const m = /\/([vab])(\d)\.ts$/.exec(u);
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: { v, a: en, b: hu }[m[1]][+m[2]] });
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://dub.example/list.m3u8', last: 'http://dub.example/c/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const D = 'removable_sda1/HomeDeck-timeshift/';
    const text = n => current.evaluate(f => { const x = __files[f]; return x ? new TextDecoder().decode(x.chunks.reduce((a, c) => { const o = new Uint8Array(a.length + c.length); o.set(a); o.set(c, a.length); return o; }, new Uint8Array(0))) : ''; }, D + n);
    await key(405);
    await current.waitForFunction(() => window.__av && /c\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(id => FrameShift.ready(id) && FrameShift.status().seconds >= 4, 'http://dub.example/c/index.m3u8', { timeout: 20000 });
    const files = await current.evaluate(() => Object.keys(__files).sort());
    check('A channel with separate sound: the picture and each sound track are recorded, each with its own list', ['rec1.m3u8', 'rec1v.m3u8', 'rec1a0.m3u8', 'rec1a1.m3u8', 'g1p0.ts', 'g1a0p0.ts', 'g1a1p0.ts'].every(f => files.includes(D + f)), files);
    const master = await text('rec1.m3u8');
    check('The master list names the recorded sound tracks (with their names and languages) and the picture', /NAME="English",LANGUAGE="en".*URI="rec1a0\.m3u8"/.test(master) && /NAME="Magyar",LANGUAGE="hu".*URI="rec1a1\.m3u8"/.test(master)
      && /#EXT-X-STREAM-INF:BANDWIDTH=300000,CODECS="avc1\.42c00c,mp4a\.40\.2",RESOLUTION=320x180,AUDIO="aud"\nrec1v\.m3u8/.test(master), master);
    const vl = await text('rec1v.m3u8'), al = await text('rec1a1.m3u8');
    const first = l => (/#EXT-X-PROGRAM-DATE-TIME:(\S+)/.exec(l) || [])[1];
    check('The recorded lists keep the clock times, and the sound starts with the picture', !!first(vl) && Date.parse(first(al)) <= Date.parse(first(vl)), [vl, al]);
    await current.waitForTimeout(1600);
    await key(19); await current.waitForTimeout(1200);
    check('Paused, the banner says how much is recorded (no “separate sound” warning)', /^0:\d\d to rewind$/.test(await current.evaluate(() => (document.querySelector('.ltv-banner .ltv-q.is-buf') || {}).textContent || '')));
    check('Pause shows the bar over the recording', await current.evaluate(() => !!document.querySelector('.ltv-banner .ltv-shift.is-paused .ltv-shift-bar')));
    await key(415);
    await current.waitForFunction(() => { const x = document.querySelector('video.ltv-shift-video'); return x && x.currentTime > 1.5 && !x.paused; }, null, { timeout: 25000 });
    const snd = await current.evaluate(() => FrameShift.sound());
    check('Played from the recording, picture and sound play together, with the sound that played live (Hungarian)', !!snd && snd.list.length === 2 && snd.cur === 1 && snd.list[1].lang === 'hu', snd);
    const info = await current.evaluate(() => FrameShift.startInfo());
    check('With separate sound, the picture and sound parts are counted apart, and how far each is loaded ahead is known', info.pic > 0 && info.sound > 0 && info.pic + info.sound === info.parts && info.picAhead >= 0 && info.soundAhead >= 0, info);
    /* From timeshift, the channel's options offer the recording's tracks; English plays at once. */
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    await nav('right');
    const opts = await current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent));
    check('From timeshift, the channel’s options offer Sound track…', opts.includes('Sound track…'), opts);
    for (let i = 0; i < opts.indexOf('Sound track…'); i++) await nav('down');
    await nav('ok');
    const sp = await current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.querySelector('.ltp-tick svg') ? ' ✓' : '')));
    check('…listing the recording’s tracks, Hungarian ticked', sp.length === 2 && sp[1] === 'Hungarian ✓' && /^English/.test(sp[0]), sp);
    await nav('up', 'ok');
    await current.waitForFunction(() => { const s = FrameShift.sound(); return s && s.cur === 0; }, null, { timeout: 5000 });
    check('Chosen from timeshift, the recording plays English, and the channel keeps it for live', await current.evaluate(() => !document.querySelector('.ltv-pick.is-on') && JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).audio['http://dub.example/c/index.m3u8'] === 'lang:en'),
      await current.evaluate(() => [FrameShift.sound(), JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).audio]));
    await nav('up'); await current.waitForTimeout(300);
    await nav('back'); await nav('back'); await current.waitForTimeout(500);
    check('Leaving Live TV deletes every track of the recording', !(await current.evaluate(() => Object.keys(__files))).some(f => /\.ts$|\.m3u8$/.test(f)));
  });
  await run('Live TV: a channel whose sound tracks come inside its parts plays the chosen one from timeshift and from a recording', async () => {
    await page();
    /* A finished recording of the channel is on the drive: three of the same parts, with both tracks. */
    const seed = [0, 1, 2].map(i => readFileSync(root + 'scripts/fixtures/shift-muxed/m' + i + '.ts').toString('base64'));
    await current.addInitScript(seed => {
      const files = window.__files = {}, R = 'removable_sda1/HomeDeck-recordings/';
      const bin = b => { const t = atob(b), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
      seed.forEach((b, i) => { files[R + 'r1-' + i + '.ts'] = { chunks: [bin(b)] }; });
      files[R + 'r1.m3u8'] = { chunks: [new TextEncoder().encode('#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n' + seed.map((b, i) => '#EXTINF:2.000,\nr1-' + i + '.ts\n').join('') + '#EXT-X-ENDLIST\n')] };
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok) { setTimeout(() => { put(d); ok(); }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    }, seed);
    /* The TV's player names the two tracks of the parts, Hungarian then English, and plays English. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; },
        getTotalTrackInfo() { return [{ type: 'VIDEO', index: 0, extra_info: '{}' }, { type: 'AUDIO', index: 1, extra_info: '{"language":"hun"}' }, { type: 'AUDIO', index: 2, extra_info: '{"language":"eng"}' }]; },
        getCurrentStreamInfo() { return [{ type: 'AUDIO', index: 2 }]; }, setSelectTrack() {} } };` }));
    /* One list; each 2 s part carries a test picture and two sound tracks: Hungarian (a 440 Hz tone) and
       English (1000 Hz), as most IPTV channels send them. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift-muxed/m' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' };
    let t0 = 0;
    const media = () => { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 2);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\nm' + (first + i) + '.ts').join('\n') + '\n'; };
    await current.route('http://mux.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="Films",Two Tongues\nhttp://mux.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/m(\d)\.ts$/.exec(u);
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1]] });
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://mux.example/list.m3u8', last: 'http://mux.example/c/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const t = Date.now() - 3600000;
      localStorage.setItem('cleanframe.recordings.v1', JSON.stringify({ next: 2, plans: [], series: [], late: 15, done: [{ id: 1, u: 'http://mux.example/c/index.m3u8', c: 'Two Tongues', t: 'Twin Film', s: t, e: t + 6000, at: t, dir: 'removable_sda1/HomeDeck-recordings', list: 'r1.m3u8', lists: ['r1.m3u8'], tracks: [], secs: 6, bytes: 150000 }] }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    /* The loudest frequency of what the recording's video plays now. */
    const tone = () => current.evaluate(() => new Promise(res => {
      const v = document.querySelector('video.ltv-shift-video'); if (!v) return res(-1);
      const C = window.__ac || (window.__ac = new AudioContext()); C.resume();
      const src = v.__src || (v.__src = C.createMediaElementSource(v)), an = C.createAnalyser(); an.fftSize = 8192; src.connect(an); an.connect(C.destination);
      setTimeout(() => { const d = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(d); let k = 1; for (let i = 2; i < d.length; i++) if (d[i] > d[k]) k = i; src.disconnect(an); res(Math.round(k * C.sampleRate / an.fftSize)); }, 800); }));
    const near = (f, want) => Math.abs(f - want) < want * 0.06;
    const playing = () => current.waitForFunction(() => { const x = document.querySelector('video.ltv-shift-video'); return x && x.currentTime > 0.8 && !x.paused; }, null, { timeout: 25000 });
    await key(405);
    await current.waitForFunction(() => window.__av && /c\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(id => FrameShift.ready(id) && FrameShift.status().seconds >= 4, 'http://mux.example/c/index.m3u8', { timeout: 20000 });
    await current.waitForTimeout(1600);
    await key(19); await current.waitForTimeout(1200);
    await key(415);
    await playing();
    const s1 = await current.evaluate(() => FrameShift.sound()), f1 = await tone();
    check('From timeshift, both tracks inside the parts are read, and the one that played live (English) plays, not the first', !!s1 && s1.kind === 'parts' && s1.list.map(t => t.lang).join() === 'hun,eng' && s1.cur === 1
      && await current.evaluate(() => FrameShift.keptParts() > 0) && near(f1, 1000), [s1, f1]);
    check('The banner names the track that plays from timeshift', /English · 2 sound tracks/.test(await current.evaluate(() => (document.querySelector('.ltv-banner .ltv-q.is-audio') || {}).textContent || '')),
      await current.evaluate(() => (document.querySelector('.ltv-banner .ltv-q.is-audio') || {}).textContent));
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    await nav('right');
    const opts = await current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent));
    for (let i = 0; i < opts.indexOf('Sound track…'); i++) await nav('down');
    await nav('ok');
    const sp = await current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.querySelector('i') ? ' (' + r.querySelector('i').textContent + ')' : '') + (r.querySelector('.ltp-tick svg') ? ' ✓' : '')));
    check('The options offer the tracks of the parts, English ticked', opts.includes('Sound track…') && same(sp, ['Hungarian (AAC)', 'English (AAC) ✓']), [opts, sp]);
    const pos = await current.evaluate(() => FrameShift.position());
    await nav('up', 'ok');
    await current.waitForFunction(() => { const s = FrameShift.sound(); return s && s.cur === 0; }, null, { timeout: 8000 });
    await playing();
    const f2 = await tone(), pos2 = await current.evaluate(() => FrameShift.position());
    check('Hungarian chosen: the recording plays on from about where it was, now with the Hungarian sound', near(f2, 440) && pos2 >= pos - 3, [f2, pos, pos2]);
    check('…and the channel keeps Hungarian for live too', await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).audio['http://mux.example/c/index.m3u8'] === 'lang:hun'));
    /* The finished recording: it starts with the track the channel keeps (Hungarian now); OK lists its
       tracks, English plays from where it was, and ▶ ❚❚ still pauses. */
    await nav('up'); await current.waitForTimeout(600);
    await nav('ok'); await current.waitForFunction(() => document.querySelector('.ltv.has-panel .ltv-row.is-focus'));
    await ltTop('rec');
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('.lrv'));
    await nav('ok'); await nav('ok');
    await playing();
    const r1 = await current.evaluate(() => ({ s: FrameShift.sound(), hint: document.querySelector('.ltv-hint').textContent })), f3 = await tone();
    check('A recording of the channel starts with the track the channel keeps (Hungarian), and the hints offer OK for the sound track', !!r1.s && r1.s.cur === 0 && near(f3, 440) && /OKSound track/.test(r1.hint), [r1, f3]);
    await nav('ok');
    const rp = await current.evaluate(() => ({ rows: [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.querySelector('b').textContent + (r.querySelector('.ltp-tick svg') ? ' ✓' : '')), head: (document.querySelector('.ltv-pick.is-on h2') || {}).textContent, note: (document.querySelector('.ltv-pick.is-on .ltp-note') || {}).textContent }));
    await current.screenshot({ path: out + 'recording-sound.png' });
    check('OK on a recording lists its tracks, under its title, for this playing only', same(rp.rows, ['Hungarian ✓', 'English']) && rp.head === 'Twin Film' && /this playback only/.test(rp.note), rp);
    await nav('down', 'ok');
    await current.waitForFunction(() => { const s = FrameShift.sound(); return s && s.cur === 1; }, null, { timeout: 8000 });
    await playing();
    const f4 = await tone();
    check('English chosen: the recording plays on with the English sound', near(f4, 1000), f4);
    check('…and the channel still keeps Hungarian for live', await current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).audio['http://mux.example/c/index.m3u8'] === 'lang:hun'));
    await key(19); await current.waitForTimeout(400);
    check('▶ ❚❚ still pauses the recording', await current.evaluate(() => document.querySelector('video.ltv-shift-video').paused && !document.querySelector('.ltv-pick.is-on')));
  });
  await run('Live TV: the recorder keeps up with a slow server by fetching parts side by side, and asks again for a lost one', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* One stream only; every part takes 3 s for 2 s of picture (a slow server), and part 4 fails once. */
    current.__expectedFailures.push('late.example/c/p4.ts');
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' }, asked = {};
    let t0 = 0;
    const media = () => { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 5);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\np' + (first + i) + '.ts').join('\n') + (top === 9 ? '\n#EXT-X-ENDLIST' : '') + '\n'; };
    await current.route('http://late.example/**', async route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Late News\nhttp://late.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/p(\d)\.ts$/.exec(u);
      if (m) { asked[m[1]] = (asked[m[1]] || 0) + 1; await new Promise(ok => setTimeout(ok, 3000));
        if (m[1] === '4' && asked[4] === 1) return route.fulfill({ status: 500, headers: H });
        return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1]] }); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://late.example/list.m3u8', last: 'http://late.example/c/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => window.__av && /c\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(() => { const f = __files['removable_sda1/HomeDeck-timeshift/rec1.m3u8']; return f && f.chunks.some(c => /g1p7\.ts/.test(new TextDecoder().decode(c))); }, null, { timeout: 40000, polling: 500 }).catch(() => {});
    const list = await current.evaluate(() => { const f = __files['removable_sda1/HomeDeck-timeshift/rec1.m3u8']; return f ? new TextDecoder().decode(f.chunks.reduce((a, c) => { const o = new Uint8Array(a.length + c.length); o.set(a); o.set(c, a.length); return o; }, new Uint8Array(0))) : ''; });
    const st = await current.evaluate(() => FrameShift.status());
    const names = list.match(/g1p\d+\.ts/g) || [];
    check('Parts that each take longer than their length still all arrive, in order, with no gap', names.length >= 8 && names.length === new Set(names).size && !/#EXT-X-DISCONTINUITY\n/.test(list) && !st.skipped, [names, st.skipped, asked, list]);
    check('A part that fails is asked for again and kept', asked[4] === 2 && names.length >= 8, asked);
    check('The recorder tells how long a picture part takes against its length, and the last download error; nothing missing', st.pace > 1.2 && st.pace < 2.5 && st.lastErr === 'HTTP 500' && !Object.keys(st.miss).length, st);
    await nav('back'); await nav('back');
  });
  await run('Live TV: a server that sends each part in four times its length: more downloads side by side, and the recording keeps up', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* One stream only; every part takes 8 s for 2 s of picture (seen on the TV: 2.5×), and the list keeps
       only its last 8 parts: three downloads side by side fall behind and lose parts. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' }, asked = {};
    let t0 = 0, most = 0, now = 0;
    const top = () => { if (!t0) t0 = Date.now(); return 3 + Math.floor((Date.now() - t0) / 2000); };
    const media = () => { const tp = top(), first = Math.max(0, tp - 7);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(tp - first + 1).keys()].map(k => { const i = first + k; return (i % 10 === 0 && i > 0 ? '#EXT-X-DISCONTINUITY\n' : '') + '#EXTINF:2.000,\nw' + i + '.ts'; }).join('\n') + '\n'; };
    await current.route('http://wide.example/**', async route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Wide News\nhttp://wide.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/w(\d+)\.ts$/.exec(u);
      if (m) { asked[m[1]] = (asked[m[1]] || 0) + 1; now++; most = Math.max(most, now);
        /* Part 6 is stuck the first time: nothing comes for 50 s. */
        await new Promise(ok => setTimeout(ok, m[1] === '6' && asked[6] === 1 ? 50000 : 8000)); now--;
        return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1] % 10] }).catch(() => {}); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://wide.example/list.m3u8', last: 'http://wide.example/c/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => window.__av && /c\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForTimeout(60000);
    const st = await current.evaluate(() => FrameShift.status());
    const lost = Object.keys(st.miss).reduce((a, k) => a + st.miss[k], 0);
    check('Parts that each take four times their length: more downloads run side by side (at most 8)', st.par > 3 && st.par <= 8 && most > 3 && most <= 8, { par: st.par, most });
    check('The recording keeps up with the channel (at least 0.95× real time over the last half minute) and loses nothing', st.speed >= 0.95 && !lost && !st.skipped, { speed: st.speed, miss: st.miss, skipped: st.skipped, pace: st.pace });
    check('A part whose download sends nothing for 12 s is asked for again, and kept', asked[6] === 2 && !lost, { asked: asked[6], miss: st.miss, lastErr: st.lastErr });
    await key(19); await current.waitForTimeout(1000); await key(415);
    await current.waitForFunction(() => !!document.querySelector('video.ltv-shift-video'), null, { timeout: 10000 }).catch(() => {});
    await current.waitForTimeout(1500);
    await current.waitForFunction(() => !document.querySelector('.ltv-banner.is-on'), null, { timeout: 12000 }).catch(() => {});
    await nav('down'); await current.waitForTimeout(300);
    const mini = await current.evaluate(() => { const m = document.querySelector('.ltv-banner.is-on .ltv-stats'); return m && { mini: m.classList.contains('is-mini'), tiles: m.querySelectorAll('.lts-tile').length, text: m.textContent, hint: document.querySelector('.ltv-hint').textContent }; });
    check('▼ once: the banner with only a small “Timeshift” mark above it, and a hint that ▼ shows details', mini && mini.mini && !mini.tiles && /^Timeshift$/.test(mini.text.trim()) && /▼Details/.test(mini.hint), mini);
    await current.screenshot({ path: root + '.local/qa/stats-mini.png' });
    await nav('down'); await current.waitForTimeout(80);
    const opening = await current.evaluate(() => { const m = document.querySelector('.ltv-banner.is-on .ltv-stats'); return m && { open: !m.classList.contains('is-mini'), head: (m.querySelector('.lts-head b') || {}).textContent, anim: getComputedStyle(m).animationName, hint: document.querySelector('.ltv-hint').textContent }; });
    check('▼ again, with the banner up: the mark unfolds into the panel (Timeshift recorder) with an animation', opening && opening.open && opening.head === 'Timeshift recorder' && opening.anim === 'lts-open' && /▼Fewer details/.test(opening.hint), opening);
    await current.waitForTimeout(700);
    await current.screenshot({ path: root + '.local/qa/stats-open.png' });
    const tiles = await current.evaluate(() => [...document.querySelectorAll('.ltv-stats .lts-tile')].map(e => [e.querySelector('i').textContent, e.querySelector('b').textContent, (e.querySelector('small') || {}).textContent || '']));
    const tv = name => (tiles.find(t => t[0] === name) || [])[1] || '';
    check('Playing from the recording, a panel shows how fast it records and how many downloads run side by side', /^[01]\.\d\d×$/.test(tv('Recording')) && +tv('Downloads') > 3 && /^\d\.\d×$/.test(tv('Picture part')), tiles);
    const box = await current.evaluate(() => { const r = e => e && e.getBoundingClientRect(), p = r(document.querySelector('.ltv-stats')), ban = r(document.querySelector('.ltv-banner')), bar = r(document.querySelector('.ltv-banner .ltv-shift')), name = r(document.querySelector('.ltv-bcopy'));
      return { panel: p && [p.left, p.top, p.right, p.bottom], ban: ban.top, banRight: ban.right, bar: bar && [bar.top, bar.bottom], name: name && name.bottom, w: innerWidth }; });
    check('The panel sits above the banner, within the screen; the timeline is in the banner, under the channel’s name', box.panel && box.panel[3] <= box.ban - 8 && box.panel[0] >= 0 && Math.abs(box.panel[2] - box.banRight) < 1 && box.bar && box.bar[0] >= box.name, box);
    await nav('down'); await current.waitForTimeout(80);
    const closing = await current.evaluate(() => { const m = document.querySelector('.ltv-banner.is-on .ltv-stats'); return m && { closing: m.classList.contains('is-closing'), anim: getComputedStyle(m).animationName, tiles: m.querySelectorAll('.lts-tile').length }; });
    check('▼ a third time folds the panel back with an animation, shrinking into the mark', closing && closing.closing && closing.anim === 'lts-close' && closing.tiles > 0, closing);
    await current.waitForTimeout(450);
    const back = await current.evaluate(() => { const m = document.querySelector('.ltv-banner.is-on .ltv-stats'); return m && { mini: m.classList.contains('is-mini'), anim: getComputedStyle(m).animationName }; });
    check('Then the small mark is back (fading in)', back && back.mini && back.anim === 'lts-back', back);
    await current.waitForFunction(() => !document.querySelector('.ltv-banner.is-on'), null, { timeout: 9000 }).catch(() => {});
    await nav('down'); await current.waitForTimeout(300);
    check('When the banner has gone, ▼ brings it back with the panel folded again', await current.evaluate(() => !!document.querySelector('.ltv-banner.is-on .ltv-stats.is-mini')));
    await nav('back'); await nav('back');
  });
  await run('Live TV: a channel whose server keeps sending late plays from the USB recording, about 30 s behind live', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* The list offers 16 s back at once and grows to 20 s; each part takes 1 s. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' }, asked = {};
    let t0 = 0;
    const media = () => { if (!t0) t0 = Date.now(); const top = Math.min(9, 7 + Math.floor((Date.now() - t0) / 2000));
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n' + [...Array(top + 1).keys()].map(i => '#EXTINF:2.000,\np' + i + '.ts').join('\n') + '\n'; };
    await current.route('http://lag.example/**', async route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Lag News\nhttp://lag.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/p(\d)\.ts$/.exec(u);
      if (m) { asked[m[1]] = (asked[m[1]] || 0) + 1; await new Promise(ok => setTimeout(ok, 1000)); return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1]] }); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://lag.example/list.m3u8', last: 'http://lag.example/c/index.m3u8', bufv: 2, buf: 0, slow: { 'http://lag.example/c/index.m3u8': '1' } }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => /Recording ahead to play from it…/.test((document.querySelector('.ltv-status') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    check('A channel known to be slow does not start on the TV’s player: the spinner says it records ahead to play from it', await current.evaluate(() => /^Recording ahead to play from it…/.test(document.querySelector('.ltv-status').textContent.trim()) && !(window.__av && /lag\.example/.test(__av.url))), await current.evaluate(() => [document.querySelector('.ltv-status').textContent, window.__av && __av.url]));
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 40000 }).catch(() => {});
    const on = await current.evaluate(() => ({ video: !!document.querySelector('video.ltv-shift-video'), av: window.__av ? __av.url : '', bar: (document.querySelector('.ltv-banner .ltv-shift-time') || {}).textContent || '', at: FrameShift.position(), live: FrameShift.live() }));
    check('Then it plays from the recording, about 30 seconds behind live, with the parts the list offered at once', on.video && !/lag\.example/.test(on.av) && on.live - on.at > 10 && Object.keys(asked).length >= 8 && asked[0] === 1, [on, asked]);
    await nav('back'); await nav('back');
  });
  await run('Live TV: a channel that stutters while the TV’s player says it plays is found slow too, and can be set by hand', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    /* The TV's player: says it plays, never that it stops, but its play time moves at a fifth of the clock. */
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'NONE', opens: 0, t: 0, at: 0, rate: 0.2 };
      window.__tick = () => { if (__av.state === 'PLAYING') __av.t += (Date.now() - __av.at) * __av.rate; __av.at = Date.now(); };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.opens++; __av.state = 'IDLE'; __av.t = 0; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { __av.state = 'READY'; setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __tick(); __av.state = 'PLAYING'; }, pause() { __tick(); __av.state = 'PAUSED'; }, stop() { __av.state = 'IDLE'; }, close() { __av.state = 'NONE'; },
        getState() { return __av.state; }, getCurrentTime() { __tick(); return Math.round(__av.t); } } };` }));
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' };
    let t0 = 0;
    const media = () => { if (!t0) t0 = Date.now(); const top = 15 + Math.floor((Date.now() - t0) / 2000), first = Math.max(0, top - 30);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(k => { const i = first + k; return (i % 10 === 0 && i > 0 ? '#EXT-X-DISCONTINUITY\n' : '') + '#EXTINF:2.000,\nr' + i + '.ts'; }).join('\n') + '\n'; };
    await current.route('http://stutter.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="Film",Still Film\nhttp://stutter.example/s/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/r(\d+)\.ts$/.exec(u);
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1] % 10] });
      return route.fulfill({ status: 404, headers: H }); });
    const URL = 'http://stutter.example/s/index.m3u8';
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://stutter.example/list.m3u8', last: 'http://stutter.example/s/index.m3u8', bufv: 2, buf: 0 }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const look = () => current.evaluate(u => { const v = document.querySelector('video.ltv-shift-video');
      return { av: __av.state, video: !!v, playing: !!v && !v.paused && v.currentTime > 0.3, slow: FrameIPTV.isSlow(u), lags: FrameIPTV.lags(), buffering: !!document.querySelector('.ltv-status.is-wait'), note: (document.querySelector('.ltv-note') || {}).textContent || '' }; }, URL);
    await key(405);
    await current.waitForFunction(() => window.__av && __av.state === 'PLAYING', null, { timeout: 15000 });
    await current.waitForFunction(() => FrameIPTV.lags() >= 1, null, { timeout: 15000 }).catch(() => {});
    let r = await look();
    check('While the TV’s player says it plays but its play time falls behind, Live TV shows no spinner, and it is counted', r.lags === 1 && !r.slow && !r.buffering && !r.video, r);
    await current.waitForFunction(() => document.querySelector('video.ltv-shift-video') && document.querySelector('video.ltv-shift-video').currentTime > 0.3, null, { timeout: 30000 }).catch(() => {});
    r = await look();
    check('The second time within two minutes, the channel is remembered as slow and plays from the recording, with a note', r.lags >= 2 && r.slow && r.playing && /plays from the USB drive, about 30 seconds behind live/.test(r.note), r);
    /* By hand, in the channel's options: back to live, and again from the recording. */
    await nav('ok'); await nav('right');
    const items = () => current.evaluate(() => [...document.querySelectorAll('.ltv-mi')].map(e => e.textContent));
    let list = await items();
    check('The channel’s options offer to play it live instead', list.includes('Play live, not from the recording'), list);
    for (let i = 0; i < list.indexOf('Play live, not from the recording'); i++) await nav('down');
    await nav('ok');
    await current.waitForTimeout(500);
    r = await look();
    check('… which plays it live on the TV’s player, and forgets that it is slow', !r.slow && !r.video && (r.av === 'PLAYING' || r.av === 'READY'), r);
    await current.evaluate(() => { __av.rate = 1; });
    await nav('ok'); await nav('right');
    list = await items();
    for (let i = 0; i < list.indexOf('Play from the recording (late server)'); i++) await nav('down');
    await nav('ok');
    await current.waitForFunction(() => document.querySelector('video.ltv-shift-video') && document.querySelector('video.ltv-shift-video').currentTime > 0.3, null, { timeout: 30000 }).catch(() => {});
    r = await look();
    check('Play from the recording, by hand: remembered, and it plays from the recording', list.includes('Play from the recording (late server)') && r.slow && r.playing, [list, r]);
    await nav('back'); await nav('back'); await nav('back');
  });
  await run('Live TV: playing from a recording that stops growing pauses itself, and nothing the list still offers is skipped', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* A live channel of 2 s parts (the ten fixture parts over and over, each round after a discontinuity).
       Its list stops growing while __hold is set; when it goes on, 20 new parts come at once (40 s,
       more than the 15 parts after which the recorder used to skip). */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' }, asked = {};
    const L = { t0: 0, held: false, extra: 0, frozenAt: 0 };
    const topNow = () => { if (!L.t0) L.t0 = Date.now(); return L.held ? L.frozenAt : 3 + Math.floor((Date.now() - L.t0) / 2000) + L.extra; };
    const media = () => { const top = topNow(), first = Math.max(0, top - 30);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(k => { const i = first + k; return (i % 10 === 0 && i > 0 ? '#EXT-X-DISCONTINUITY\n' : '') + '#EXTINF:2.000,\nq' + i + '.ts'; }).join('\n') + '\n'; };
    await current.route('http://gate.example/**', route => { const u = route.request().url();
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Gate News\nhttp://gate.example/g/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: media() });
      const m = /\/q(\d+)\.ts$/.exec(u);
      if (m) { asked[m[1]] = (asked[m[1]] || 0) + 1; return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1] % 10] }); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://gate.example/list.m3u8', last: 'http://gate.example/g/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const look = () => current.evaluate(() => { const v = document.querySelector('video.ltv-shift-video');
      return { video: !!v, t: v ? +v.currentTime.toFixed(2) : -1, paused: v ? v.paused : null, holds: FrameShift.holds(), pos: FrameShift.position(), end: FrameShift.live(), skipped: FrameShift.status().skipped, wait: document.querySelector('.ltv-status').classList.contains('is-wait') && !!document.querySelector('.ltv-status .ltv-spin'), note: (document.getElementById('ltvNote') || {}).textContent || '' }; });
    await key(405);
    await current.waitForFunction(() => window.__av && /g\/index\.m3u8$/.test(__av.url) && __av.state === 'playing', null, { timeout: 15000 });
    await current.waitForFunction(() => FrameShift.status().seconds >= 6, null, { timeout: 20000 });
    await key(19); await current.waitForTimeout(1000); await key(415);
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 20000 });
    /* The list stops growing at once: playback reaches the end of what is recorded within the first
       15 s (which used to send it back to live, as for a recording that does not start). */
    L.frozenAt = topNow(); L.held = true;
    const until = (await look()).end - (await look()).pos + 6;
    await current.waitForFunction(() => FrameShift.holds() > 0, null, { timeout: until * 1000 + 8000 }).catch(() => {});
    await current.waitForTimeout(1500);
    let r = await look();
    if (r.video) { await current.waitForTimeout(Math.max(0, 16000 - until * 1000)); r = await look(); }
    check('Near the end of what is recorded, the video pauses itself, with the spinner, instead of running dry', r.holds === 1 && r.paused === true && r.end - r.pos < 3 && r.wait, r);
    /* 5 new parts (10 s) come: 8 s are loaded, but it waits for 20 s recorded after where it stopped. */
    L.frozenAt += 5; await current.waitForTimeout(9000);
    r = await look();
    check('With only 10 s more recorded it stays held: it goes on once 20 s are recorded after where it stopped', r.paused === true && r.wait && r.end - r.pos > 8 && r.end - r.pos < 20, r);
    /* It goes on: 20 new parts at once. */
    L.extra = L.frozenAt - (3 + Math.floor((Date.now() - L.t0) / 2000)) + 20; L.held = false;
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && !v.paused; }, null, { timeout: 30000 }).catch(() => {});
    const a = await look(); await current.waitForTimeout(2000); r = await look();
    check('When 8 seconds are loaded again it plays on from where it paused', !r.paused && r.t > a.t + 1 && a.t >= 0 && Math.abs(a.pos - (await look()).pos) < 30, [a, r]);
    await current.waitForTimeout(4000);
    r = await look();
    const missing = [...Array(L.frozenAt + 20).keys()].filter(i => i > 3 && i <= L.frozenAt + 20 && !asked[i]);
    check('The 20 parts the list offered at once are all recorded, none skipped', r.skipped === 0 && missing.length === 0, { skipped: r.skipped, missing, frozenAt: L.frozenAt });
    /* The picture stops on one frame while the play time (and the sound) goes on: no new frame is decoded. */
    await current.evaluate(() => { const v = document.querySelector('video.ltv-shift-video'); window.__seeks = 0; window.__recovers = 0;
      v.addEventListener('seeking', () => __seeks++); const R = Hls.prototype.recoverMediaError; Hls.prototype.recoverMediaError = function () { __recovers++; return R.apply(this, arguments); };
      const n = v.getVideoPlaybackQuality().totalVideoFrames; v.getVideoPlaybackQuality = () => ({ totalVideoFrames: n }); });
    await current.waitForFunction(() => FrameShift.freezes() >= 1, null, { timeout: 6000 }).catch(() => {});
    const f1 = await current.evaluate(() => ({ n: FrameShift.freezes(), seeks: __seeks, recovers: __recovers }));
    check('A picture stuck on one frame while the play time goes on is restarted with a step in place', f1.n === 1 && f1.seeks >= 1 && f1.recovers === 0, f1);
    await current.waitForFunction(() => FrameShift.freezes() >= 2, null, { timeout: 8000 }).catch(() => {});
    await current.evaluate(() => { delete document.querySelector('video.ltv-shift-video').getVideoPlaybackQuality; });
    const f2 = await current.evaluate(() => ({ n: FrameShift.freezes(), recovers: __recovers }));
    check('Stuck again soon after: hls.js sets the video up afresh', f2.n === 2 && f2.recovers === 1, f2);
    await current.waitForTimeout(3000);
    for (let i = 0; i < 3 && !(await current.evaluate(() => !!document.querySelector('.ltv-banner.is-on .ltv-stats:not(.is-mini)'))); i++) { await nav('down'); await current.waitForTimeout(300); }
    const f3 = await current.evaluate(() => ({ n: FrameShift.freezes(), playing: !document.querySelector('video.ltv-shift-video').paused, chip: [...document.querySelectorAll('.ltv-stats .lts-tile')].map(e => e.querySelector('i').textContent + ': ' + e.querySelector('b').textContent) }));
    check('Once frames come again it plays on, and the banner counts the restarts', f3.n === 2 && f3.playing && f3.chip.includes('Picture restarted: 2'), f3);
    /* A TV that never counts frames (always 0) is not taken for a stuck picture: live, then ◀ starts a new playback. */
    await current.evaluate(() => { HTMLVideoElement.prototype.getVideoPlaybackQuality = () => ({ totalVideoFrames: 0 }); });
    await nav('up'); await current.waitForTimeout(500); await nav('left');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 20000 }).catch(() => {});
    await current.waitForTimeout(4000);
    const f4 = await current.evaluate(() => { const v = document.querySelector('video.ltv-shift-video'); return { n: FrameShift.freezes(), playing: !!v && !v.paused && v.currentTime > 3 }; });
    check('A TV whose frame count never moves is not taken for a stuck picture', f4.n === 0 && f4.playing, f4);
    await key(19); await current.waitForTimeout(300);
    r = await look();
    check('Pause still pauses it, and it does not count as loading', r.paused && r.holds === 0 && !r.wait, r);
    /* A gap in what is loaded (seen on the TV: the gate waited for 8 s ahead that never came): held 2 s
       before it, the video jumps to what is loaded after it, and plays once 8 s are there. */
    const g = await current.evaluate(() => {
      const rng = a => ({ length: a.length, start: i => a[i][0], end: i => a[i][1] }), out = [];
      const v = { currentTime: 10, paused: false, seeking: false, buffered: rng([[0, 10.5], [13, 30]]), pause() { this.paused = true; }, play() { this.paused = false; } };
      const p = { video: v, started: true }, at = () => ({ held: !!p.held, paused: v.paused, t: v.currentTime, jumps: p.jumps || 0 });
      FrameShift._gate(p); out.push(at());
      FrameShift._gate(p); out.push(at());
      p.heldAt -= 2100; FrameShift._gate(p); out.push(at());
      FrameShift._gate(p); out.push(at());
      const w = { currentTime: 10, paused: false, seeking: false, buffered: rng([[0, 10.5]]), pause() { this.paused = true; }, play() { this.paused = false; } }, q = { video: w, started: true };
      FrameShift._gate(q); q.heldAt -= 5000; FrameShift._gate(q); out.push({ held: !!q.held, t: w.currentTime, jumps: q.jumps || 0 });
      return out; });
    check('Before a gap the video holds first, and does not jump at once (a part may still come)', g[0].held && g[0].paused && g[0].t === 10 && g[1].t === 10 && g[1].jumps === 0, g);
    check('Held 2 s before a gap, it jumps over it, and plays once 8 s are loaded after it', Math.abs(g[2].t - 13.1) < 0.01 && g[2].jumps === 1 && g[2].held && !g[3].held && !g[3].paused, g);
    check('With nothing loaded after it, it waits and does not jump', g[4].held && g[4].t === 10 && g[4].jumps === 0, g);
    await nav('back'); await nav('back');
  });
  await run('Live TV: timeshift steps down to a lower stream when the best one downloads too slowly', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; } } };` }));
    /* A slow line: a part of the best stream takes 1.4 s for 2 s of picture; the lower one comes at once. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const H = { 'Access-Control-Allow-Origin': '*' }, got = { hi: 0, lo: 0 };
    let t0 = 0;
    const media = kind => { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 2);
      return '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\n' + kind + (first + i) + '.ts').join('\n') + '\n'; };
    await current.route('http://slow.example/**', async route => { const u = route.request().url(), M = { headers: H, contentType: 'application/vnd.apple.mpegurl' };
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Slow News\nhttp://slow.example/c/index.m3u8\n' });
      if (u.endsWith('/index.m3u8')) return route.fulfill(Object.assign({ body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080\nhi.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=960x540\nlo.m3u8\n' }, M));
      if (u.endsWith('/hi.m3u8')) return route.fulfill(Object.assign({ body: media('hi') }, M));
      if (u.endsWith('/lo.m3u8')) return route.fulfill(Object.assign({ body: media('lo') }, M));
      const m = /\/(hi|lo)(\d)\.ts$/.exec(u);
      if (m) { got[m[1]]++; if (m[1] === 'hi') await new Promise(ok => setTimeout(ok, 1400)); return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[2]] }); }
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://slow.example/list.m3u8', last: 'http://slow.example/c/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    await key(405);
    await current.waitForFunction(() => window.__av && /c\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(() => FrameShift.status().level === 1500000, null, { timeout: 20000, polling: 300 });
    const st = await current.evaluate(() => FrameShift.status()), at = st.seconds, hiSeen = got.hi;
    check('The best stream first; slower than half its length, it steps down to the lower stream and says so', hiSeen >= 2 && st.best === 6000000 && st.level === 1500000 && st.lower === 1, st);
    await current.waitForFunction(a => FrameShift.status().seconds >= a + 6, at, { timeout: 20000 });
    const list = await current.evaluate(() => { const f = __files['removable_sda1/HomeDeck-timeshift/rec1.m3u8']; return new TextDecoder().decode(f.chunks.reduce((a, c) => { const o = new Uint8Array(a.length + c.length); o.set(a); o.set(c, a.length); return o; }, new Uint8Array(0))); });
    const names = list.match(/g1p\d+\.ts/g) || [];
    check('It records on from the lower stream (the parts already waiting from the best one first), the change marked, and none twice', got.lo >= 2 && /#EXT-X-DISCONTINUITY\n#EXTINF:2\.000,\ng1p\d+\.ts/.test(list) && got.hi <= hiSeen + 2 && names.length === new Set(names).size, [got, hiSeen, list]);
    /* ▼ brings the banner back once it has gone; with the banner up, ▼ opens the list. */
    await current.waitForFunction(() => !document.querySelector('.ltv-banner.is-on'), null, { timeout: 12000 });
    await nav('down');
    check('▼ brings the banner back without opening the list', await current.evaluate(() => !!document.querySelector('.ltv-banner.is-on') && !document.querySelector('.ltv.has-panel')));
    await current.screenshot({ path: root + '.local/qa/live-hints.png', clip: { x: 0, y: 900, width: 1920, height: 180 } });
    await nav('down');
    check('▼ again, with the banner up, opens the channel list', await current.evaluate(() => !!document.querySelector('.ltv.has-panel')));
    await nav('back');
    await nav('back'); await nav('back');
  });
  await run('Live TV: recordings from the programme table and a reminder, every episode of a series, Recordings, playback and delete', async () => {
    await page();
    await current.addInitScript(() => {
      const files = window.__files = {};
      const stor = p => /^removable_sda2/.test(p);
      window.tizen.filesystem = {
        listStorages(ok) { setTimeout(() => ok([{ label: 'removable_sda2', type: 'EXTERNAL', state: 'MOUNTED' }, { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' }]), 5); },
        pathExists() { return false; },
        createDirectory(p, mk, ok) { setTimeout(ok, 2); },
        openFile(p, mode) {
          if (mode === 'w') files[p] = { chunks: [] };
          const f = files[p]; if (!f) throw { name: 'NotFoundError', message: p };
          const all = () => { const n = f.chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(n); let at = 0; f.chunks.forEach(c => { out.set(c, at); at += c.length; }); return out; };
          const put = d => { if (stor(p)) throw { name: 'IOError', message: 'Error during file write.' }; f.chunks.push(new Uint8Array(d)); };
          return { writeData: put, writeDataNonBlocking(d, ok, err) { setTimeout(() => { try { put(d); ok(); } catch (e) { err(e); } }, 1); },
            readDataNonBlocking(ok) { const b = all(); setTimeout(() => ok(b), 3); }, readData() { return all(); }, seek() { return all().length; }, close() {} };
        },
        moveFile(a, b, over, ok, err) { setTimeout(() => { if (!files[a]) return err({ name: 'NotFoundError' }); files[b] = files[a]; delete files[a]; ok(); }, 1); },
        deleteFile(p, ok) { delete files[p]; setTimeout(ok, 1); },
        toURI(p) { return 'file:///opt/media/USBDriveA1/' + p.split('/').slice(1).join('/'); },
        deleteDirectory(p, r, ok) { Object.keys(files).forEach(k => { if (k.indexOf(p + '/') === 0) delete files[k]; }); setTimeout(ok, 1); }
      };
      /* Tizen's alarms, and what HomeDeck was started with. */
      window.__alarms = [];
      window.tizen.alarm = { add(a, id, ac) { __alarms.push({ at: a.date.getTime(), id, data: ac && ac.data }); }, removeAll() { __alarms.length = 0; } };
      /* The drive's size and free space, as Tizen's system info gives them (0.80.31). */
      window.tizen.systeminfo = Object.assign(window.tizen.systeminfo || {}, { getPropertyValueArray(k, ok) { setTimeout(() => ok(k === 'STORAGE' ? [{ type: 'INTERNAL', isRemovable: false, capacity: 8e9, availableCapacity: 2e9 }, { type: 'USB_HOST', isRemovable: true, capacity: 500e9, availableCapacity: 300e9 }] : []), 5); } });
      window.tizen.AlarmAbsolute = function (d) { this.date = d; };
      window.tizen.ApplicationControl = function (op, uri, mime, cat, data) { this.operation = op; this.data = data; };
      window.tizen.ApplicationControlData = function (key, value) { this.key = key; this.value = value; };
      const app = window.tizen.application.getCurrentApplication;
      window.tizen.application.getCurrentApplication = () => Object.assign(app(), { getRequestedAppControl() { return window.__rc || null; }, hide() { window.__hid = (window.__hid || 0) + 1; } });
    });
    await current.route('**/webapis/webapis.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.__av = { url: '', state: 'idle' };
      window.webapis = { avplay: { open(u) { __av.url = u; __av.state = 'open'; __av.opens = (__av.opens || 0) + 1; }, setDisplayRect() {}, setDisplayMethod() {}, prepareAsync(ok) { setTimeout(ok, 10); }, setListener(l) { __av.l = l; },
        setStreamingProperty() {}, setBufferingParam() {}, play() { __av.state = 'playing'; }, pause() { __av.state = 'paused'; }, stop() { __av.state = 'stopped'; }, close() { __av.state = 'closed'; }, getCurrentStreamInfo() { return []; } } };` }));
    /* Two live channels (real 2 s parts, one more every 2 s) and a guide: a short quiz soon on the
       second channel, and the same quiz again tomorrow. */
    const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
    const now = Date.now(), stamp = t => new Date(t + 3600000).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0100';
    const quiz = now + 30000, quizEnd = now + 40000, tomorrow = now + 86400000;
    const playlist = ['#EXTM3U x-tvg-url="http://rec.example/guide.xml.gz"',
      '#EXTINF:-1 tvg-id="HN.hu" group-title="News",Harbour News', 'http://rec.example/a/index.m3u8',
      '#EXTINF:-1 tvg-id="QZ.hu" group-title="Shows",Quiz TV', 'http://rec.example/b/index.m3u8'].join('\n') + '\n';
    const prog = (ch, a, b, t) => '  <programme start="' + stamp(a) + '" stop="' + stamp(b) + '" channel="' + ch + '"><title>' + t + '</title></programme>\n';
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<tv>\n  <channel id="HN.hu"><display-name>Harbour News</display-name></channel>\n  <channel id="QZ.hu"><display-name>Quiz TV</display-name></channel>\n'
      + prog('HN.hu', now - 1800000, now + 3 * 3600000, 'Morning Show') + prog('QZ.hu', now - 1800000, quiz, 'Talk Hour') + prog('QZ.hu', quiz, quizEnd, 'Quiz Night')
      + prog('QZ.hu', quizEnd, tomorrow, 'Films') + prog('QZ.hu', tomorrow, tomorrow + 1800000, 'Quiz Night') + '</tv>\n';
    const H = { 'Access-Control-Allow-Origin': '*' }, t0 = {};
    await current.route('http://rec.example/**', route => { const u = route.request().url(), m = /\/([ab])\/(index\.m3u8|seg(\d+)\.ts)$/.exec(u);
      if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: playlist });
      if (u.endsWith('.xml.gz')) return route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xml)) });
      if (m && m[2] === 'index.m3u8') { t0[m[1]] = t0[m[1]] || Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0[m[1]]) / 2000)), first = Math.max(0, top - 2);
        return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + first + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\nseg' + (first + i) + '.ts').join('\n') + '\n' }); }
      if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[3]] });
      return route.fulfill({ status: 404, headers: H }); });
    await current.evaluate(() => { localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://rec.example/list.m3u8', last: 'http://rec.example/a/index.m3u8' }));
      const s = JSON.parse(localStorage.getItem('cleanframe.home.v1')); s.alexaKeys = Object.assign({}, s.alexaKeys, { yellow: { id: 'frame:livetv', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(s)); });
    await current.reload(); await ready();
    const key = code => current.evaluate(c => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: c, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: c, bubbles: true })); }, code);
    const D = 'removable_sda1/HomeDeck-recordings/';
    const pick = () => current.evaluate(() => [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].map(r => r.textContent + (r.classList.contains('is-focus') ? '*' : '')));
    const recs = () => current.evaluate(() => FrameRecord.list());
    const files = () => current.evaluate(d => Object.keys(__files).filter(f => f.indexOf(d) === 0).map(f => f.slice(d.length)).sort(), D);
    await current.evaluate(() => FrameRecord.setTiming(60000, 2000));
    await key(405);
    await current.waitForFunction(() => window.__av && /a\/index\.m3u8$/.test(__av.url) && __av.state === 'playing');
    await current.waitForFunction(() => FrameIPTV.guide().state === 'ready', null, { timeout: 15000 });
    await key(458);
    await current.waitForFunction(() => document.querySelector('.ltv-grid.is-on'));
    const grid = () => current.evaluate(() => ({ row: (document.querySelector('.ltg-row.is-focus .ltv-name') || {}).textContent, title: document.querySelector('.ltg-info h2').textContent, hint: document.querySelector('.ltv-hint').textContent, info: document.querySelector('.ltg-info .ltg-when').textContent }));
    for (let i = 0; i < 3 && (await grid()).row !== 'Quiz TV'; i++) await nav('down');
    await nav('right');
    check('In the table, a programme to come: OK says it reminds or records', (await grid()).title === 'Quiz Night' && /OKRemind or record/.test((await grid()).hint), await grid());
    await nav('ok');
    check('OK offers a reminder, recording it and recording every episode, over the table', same((await pick()).map(x => x.replace(/Quiz Night.*$/, 'Quiz Night')), ['Remind me*', 'Record', 'Record every episodeQuiz Night']) && await current.evaluate(() => document.querySelector('.ltv-grid.is-on') && document.querySelector('.ltv-pick.is-on.is-top')), await pick());
    await nav('down', 'ok');
    let l = await recs();
    check('Record: the programme is planned, and the table marks it', l.length === 1 && l[0].t === 'Quiz Night' && l[0].c === 'Quiz TV' && /Recorded/.test((await grid()).info)
      && await current.evaluate(() => !!document.querySelector('.ltg-cell.is-focus.is-rec .ltv-rec')), [l, await grid()]);
    await current.waitForFunction(() => { FrameRecord.tick(); return FrameRecord.list().some(x => x.kind === 'rec' && x.secs >= 2); }, null, { timeout: 20000, polling: 1000 });
    check('A minute before it starts, it records to the drive, in a folder of its own', (await files()).includes('r1-p0.ts') && (await files()).includes('r1.m3u8'), await files());
    await nav('ok');
    check('Its options now offer to stop recording it', same((await pick()).map(x => x.replace(/Quiz Night.*$/, 'Quiz Night')), ['Remind me*', 'Stop recording', 'Record every episodeQuiz Night']), await pick());
    await nav('down', 'down', 'ok');
    l = await recs();
    check('Every episode: tomorrow’s Quiz Night on the same channel is planned too', l.some(x => x.kind === 'plan' && x.t === 'Quiz Night' && x.s === Math.floor(tomorrow / 1000) * 1000 && x.series) && l.some(x => x.kind === 'rec'), l);
    await current.waitForTimeout(800);
    const alarms = await current.evaluate(() => __alarms);
    check('The TV is asked to start HomeDeck 90 seconds before the episode to come, saying why (none for the one under way)', alarms.length === 1 && alarms[0].at === Math.floor(tomorrow / 1000) * 1000 - 90000 && alarms[0].id === 'AlexFrmH01.FrameHome'
      && alarms[0].data[0].key === 'homedeck.record', alarms);
    await nav('back');
    /* Recordings has its own button at the left end of the row, after Search; not in a channel's options. */
    await nav('ok', 'right');
    const items = await current.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(m => m.textContent));
    check('A channel’s options start with recording what is on, and do not hold Recordings', !items.some(x => /Recordings/.test(x)) && /^(Record: (Morning Show|Talk Hour|Quiz Night)|Stop recording)$/.test(items[0]), items);
    const recIcon = await current.evaluate(() => { const m = document.querySelector('.ltv-menu.is-on .ltv-mi'); return m ? !!m.querySelector('svg.ltv-rec') : false; });
    check('The record row shows the red record dot, not the hidden-channel eye', recIcon);
    await nav('left', 'left');
    await ltTop('rec');
    const btn = await current.evaluate(() => ({ text: (document.querySelector('.ltv-recbtn.is-on.is-focus') || {}).textContent, hint: document.querySelector('.ltv-hint').textContent, live: !!document.querySelector('.ltv-recbtn.is-live') }));
    check('▶ from the last group tab reaches Recordings’ own button, with how many and a live dot while one records', btn.text === 'Recordings2' && btn.live && /OKOpen Recordings/.test(btn.hint), btn);
    await current.screenshot({ path: root + '.local/qa/recordings-button.png' });
    await nav('ok');
    const rv = () => current.evaluate(() => ({ full: !!document.querySelector('.ltv-pick.is-on.is-full .lrv'), title: (document.querySelector('.lrv-head h1') || {}).textContent,
      tabs: [...document.querySelectorAll('.lrv-tab')].map(t => t.textContent + (t.classList.contains('is-sel') ? '*' : '')),
      rows: [...document.querySelectorAll('.lrv-list .lrv-row')].map(r => r.textContent + (r.classList.contains('is-focus') ? '*' : '')),
      card: (document.querySelector('.lrv-side') || {}).textContent || '', hint: document.querySelector('.ltv-hint').textContent }));
    let v = await rv();
    check('Recordings is a page of its own, in four categories, at what is under way: the one recording first, then the one to come', v.full && v.title === 'Recordings' && same(v.tabs, ['Finished0', 'Scheduled2*', 'Series1', 'Not recorded0'])
      && v.rows.length === 2 && /Quiz Night.*Recording now.*\*$/.test(v.rows[0]) && /^Tomorrow.*Quiz Night.*Starts at Tomorrow.*series$/.test(v.rows[1]) && /◀ ▶Categories/.test(v.hint), v);
    await current.waitForFunction(() => document.querySelector('.lrv-space'), null, { timeout: 5000 });
    const space = await current.evaluate(() => ({ text: document.querySelector('.lrv-space').textContent, rec: !!document.querySelector('.lrv-space .lrs-rec, .lrv-space .lrs-other') }));
    check('Recordings’ head shows how full the drive is: a ring with the share used, the free space and the whole', /40%/.test(space.text) && /300 GB free of 500 GB/.test(space.text) && /Recordings/.test(space.text) && /Other 200 GB/.test(space.text) && space.rec, space);
    await current.screenshot({ path: out + 'recordings-space.png' });
    const shapes = await current.evaluate(() => new Promise(res => {
      const si = tizen.systeminfo, keep = si.getPropertyValueArray, out = [];
      si.getPropertyValueArray = (k, ok) => setTimeout(() => ok([{ units: [{ type: 'INTERNAL', capacity: 8e9, availableCapacity: 1e9 }, { type: 'USB_HOST', capacity: 1e12, availableCapacity: 1e11 }] }]), 1);
      FrameShift.space(a => { out.push(a);
        si.getPropertyValueArray = (k, ok) => setTimeout(() => ok([{ type: 'INTERNAL', isRemovable: false, capacity: 8e9, availableCapacity: 1e9 }]), 1);
        FrameShift.space(b => { out.push(b); si.getPropertyValueArray = keep; res(out); }); });
    }));
    check('Tizen’s list of storages with their units counts too; without a drive among them it says why', shapes[0].total === 1e12 && shapes[0].free === 1e11 && /no removable storage among INTERNAL/.test(shapes[1].why), shapes);
    await nav('left');
    check('◀ goes to Finished, though it is empty', same((await rv()).tabs, ['Finished0*', 'Scheduled2', 'Series1', 'Not recorded0']), (await rv()).tabs);
    await nav('right');
    check('…and ▶ from an empty category goes on (0.80.21 held it there)', same((await rv()).tabs, ['Finished0', 'Scheduled2*', 'Series1', 'Not recorded0']), (await rv()).tabs);
    check('The card beside it tells about the chosen one: the channel, how much is recorded so far', /Recording now/.test(v.card) && /Quiz TV/.test(v.card) && /Recorded so far/.test(v.card), v.card);
    await nav('right');
    v = await rv();
    check('▶ goes to the next category: the series, with what it has planned', same(v.tabs, ['Finished0', 'Scheduled2', 'Series1*', 'Not recorded0']) && v.rows.length === 1 && /Quiz Night.*Quiz TV.*0 recorded · 2 planned/.test(v.rows[0]) && /Next/.test(v.card), v);
    await nav('left');
    await current.screenshot({ path: root + '.local/qa/recordings.png' });
    await current.waitForFunction(() => { FrameRecord.tick(); return FrameRecord.list().some(x => x.kind === 'done'); }, null, { timeout: 45000, polling: 1000 });
    l = await recs();
    const done = l.find(x => x.kind === 'done');
    check('When it ends, it joins Recordings with its length', !!done && done.secs >= 4 && done.bytes > 0, l);
    check('Its lists are closed (they play as a whole)', /#EXT-X-ENDLIST/.test(await current.evaluate(d => new TextDecoder().decode(__files[d + 'r1.m3u8'].chunks[0]), D)));
    await nav('left');
    v = await rv();
    check('Finished: it shows its length and size, the card too', v.tabs[0] === 'Finished1*' && v.rows.length === 1 && /Quiz Night.*\d:\d\d · \d+ MB\*$/.test(v.rows[0]) && /Length/.test(v.card) && /Ready to play/.test(v.card) && /▶ ❚❚Play/.test(v.hint), v);
    await nav('ok');
    check('OK on a recording: play or delete, over Recordings', same((await pick()), ['Play*', 'Delete']) && await current.evaluate(() => !!document.querySelector('.ltv-pick.is-full .lrv') && !!document.querySelector('.lrv-over .ltp-card')), await pick());
    await nav('ok');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 1 && !v.paused; }, null, { timeout: 20000 });
    const play = await current.evaluate(() => ({ av: __av.state, banner: document.querySelector('.ltv-banner').textContent, on: document.querySelector('.ltv-banner').classList.contains('is-on'), hint: document.querySelector('.ltv-hint').textContent }));
    check('Play plays it from the drive in place of the channel, with its title and a bar with its length', /stopped|closed/.test(play.av) && /Quiz Night/.test(play.banner) && /Quiz TV/.test(play.banner) && /\d:\d\d\d:\d\d/.test(play.banner) && /BACKRecordings/.test(play.hint), play);
    await current.screenshot({ path: root + '.local/qa/recording-play.png' });
    const at = await current.evaluate(() => FrameShift.position());
    await key(19); await current.waitForTimeout(300);
    check('Pause pauses it, and the bar says so', await current.evaluate(() => document.querySelector('video.ltv-shift-video').paused && !!document.querySelector('.ltv-shift.is-file.is-paused')));
    await key(415); await current.waitForTimeout(300);
    await nav('left');
    check('◀ goes back in it', await current.evaluate(a => FrameShift.position() < a + 0.5, at));
    await nav('back');
    await current.waitForFunction(() => /a\/index\.m3u8$/.test(__av.url) && __av.state === 'playing' && !document.querySelector('video.ltv-shift-video'));
    v = await rv();
    check('Back returns to Recordings, at the same recording, and the channel plays again', v.tabs[0] === 'Finished1*' && /Quiz Night.*\*$/.test(v.rows[0]), v);
    /* Where it stopped is kept: OK then offers to go on from there, or to play from the start. */
    await current.evaluate(() => FrameRecord.setResume(1, 0.5));
    await nav('ok', 'ok');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 2.5 && !v.paused; }, null, { timeout: 20000 });
    await nav('right', 'right', 'right');
    const stepTag = await current.evaluate(() => (document.querySelector('.ltv-banner .ltv-shift-step') || {}).textContent);
    check('◀ ▶ pressed again quickly take bigger steps (10, 10, 20 s), shown in the bar; a step past the end stops short of it', stepTag === '+20 s' && await current.evaluate(() => !!document.querySelector('.ltv-shift.is-file') && FrameShift.position() < FrameShift.length() - 1.5), stepTag);
    await current.evaluate(() => FrameShift.seek(-60));
    await current.waitForTimeout(400);
    await current.evaluate(() => FrameShift.seek(2.5));
    await current.waitForTimeout(600);
    const left = await current.evaluate(() => FrameShift.position());
    await nav('back');
    await current.waitForFunction(() => !document.querySelector('video.ltv-shift-video') && document.querySelector('.lrv'));
    v = await rv();
    check('Back keeps where it stopped: the row and the card say how far it was watched', /watched to 0:0\d/.test(v.rows[0]) && /Watched to/.test(v.card), [v, left]);
    await nav('ok');
    const resume = await pick();
    check('OK offers to go on from there first, then to play from the start', resume.length === 3 && /^Go on from 0:0\d\*$/.test(resume[0]) && resume[1] === 'Play from the start' && resume[2] === 'Delete', resume);
    await nav('ok');
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && !v.paused && v.currentTime > 0.2; }, null, { timeout: 20000 });
    const back = await current.evaluate(() => FrameShift.position());
    check('It goes on from there, not from the start', back >= Math.floor(left) - 1, [left, back]);
    check('Playing a recording from the drive never says “Still connecting”', !/Still connecting/.test(await current.evaluate(() => document.querySelector('.ltv').textContent)));
    await nav('back');
    await current.waitForFunction(() => !document.querySelector('video.ltv-shift-video') && document.querySelector('.lrv'));
    await current.evaluate(() => FrameRecord.setResume(15, 30));
    check('Recordings go on 15 minutes after the guide’s end unless set otherwise, and the setting is kept', await current.evaluate(() => FrameRecord.late() === 15 && FrameRecord.nextLate() === 30 && JSON.parse(localStorage.getItem('cleanframe.recordings.v1')).late === 30 && FrameRecord.nextLate() === 60 && FrameRecord.nextLate() === 3 && FrameRecord.nextLate() === 15));
    await key(415);
    await current.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5; }, null, { timeout: 20000 });
    check('▶ ❚❚ in Recordings plays it at once', await current.evaluate(() => !!document.querySelector('.ltv-shift.is-file')));
    await nav('back');
    await current.waitForFunction(() => !document.querySelector('video.ltv-shift-video') && document.querySelector('.lrv'));
    await nav('ok');
    await nav('down', 'ok');
    await current.waitForTimeout(300);
    l = await recs();
    v = await rv();
    check('Delete removes it from the list and its files from the drive', !l.some(x => x.kind === 'done') && !(await files()).some(f => /^r1[-.v]/.test(f)) && v.tabs[0] === 'Finished0*' && !v.rows.length && /Nothing recorded yet/.test(await current.evaluate(() => document.querySelector('.lrv-list').textContent)), [l, await files(), v]);
    await nav('back');
    check('Back closes Recordings, back to its button in the channel list', await current.evaluate(() => !document.querySelector('.ltv-pick.is-on') && !!document.querySelector('.ltv-recbtn.is-focus') && !!document.querySelector('.ltv.has-panel')));
    await nav('back');
    /* A reminder can record instead. */
    await current.evaluate(() => { const n = FrameIPTV.byUrl('http://rec.example/b/index.m3u8'); FrameIPTV.toggleRemind(n, { s: Date.now() + 20000, e: Date.now() + 600000, t: 'Late Quiz' }); });
    await current.waitForFunction(() => document.querySelector('.ltv-alert.is-on') && /Late Quiz/.test(document.querySelector('.ltv-alert').textContent), null, { timeout: 30000 });
    check('A reminder offers to record (▶)', /▶Record/.test(await current.evaluate(() => document.querySelector('.ltv-alert').textContent)));
    await nav('right');
    l = await recs();
    check('▶ records it, and the channel watched plays on', l.some(x => x.t === 'Late Quiz' && (x.kind === 'plan' || x.kind === 'rec')) && await current.evaluate(() => /a\/index\.m3u8$/.test(__av.url) && !document.querySelector('.ltv-alert.is-on')), l);
    /* The red key records what is on the channel watched; again, it stops. */
    await nav('left');
    check('Watching, the hints offer the red key to record', /Record/.test(await current.evaluate(() => document.querySelector('.ltv-hint').textContent)) && await current.evaluate(() => !!document.querySelector('.ltv-hint .remote-key.is-red')),
      await current.evaluate(() => document.querySelector('.ltv-hint').textContent));
    await key(403);
    await current.waitForFunction(() => FrameRecord.list().some(x => x.kind === 'rec' && x.t === 'Morning Show'), null, { timeout: 10000 });
    l = await recs();
    check('Red: what is on now (Morning Show on Harbour News) records at once, and a note says so', l.some(x => x.kind === 'rec' && x.t === 'Morning Show' && x.c === 'Harbour News')
      && /Recording: Morning Show/.test(await current.evaluate(() => document.body.textContent)), l);
    await nav('left');
    await current.waitForFunction(() => /^REC$/.test((document.querySelector('.ltv-banner.is-on .ltv-q.is-rec') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    check('While the channel is really being recorded, the banner shows a red REC', await current.evaluate(() => /^REC$/.test((document.querySelector('.ltv-banner.is-on .ltv-q.is-rec') || {}).textContent || '')),
      await current.evaluate(() => [(document.querySelector('.ltv-banner') || {}).className, (document.querySelector('.ltv-banner .ltv-bmeta') || {}).textContent]));
    check('The hints then offer to stop it', /Stop recording/.test(await current.evaluate(() => document.querySelector('.ltv-hint').textContent)));
    await key(403);
    await current.waitForFunction(() => !FrameRecord.list().some(x => (x.kind === 'rec' || x.kind === 'plan') && x.t === 'Morning Show'), null, { timeout: 10000 });
    check('Red again stops it', /Recording stopped: Morning Show/.test(await current.evaluate(() => document.body.textContent)));
    await nav('left'); await current.waitForTimeout(300);
    check('Stopped, the banner shows no REC', await current.evaluate(() => !document.querySelector('.ltv-banner .ltv-q.is-rec')));
    /* In the table, red records the programme focused. */
    await key(458);
    await current.waitForFunction(() => document.querySelector('.ltv-grid.is-on'));
    for (let i = 0; i < 3 && (await grid()).row !== 'Quiz TV'; i++) await nav('down');
    for (let i = 0; i < 6 && (await grid()).title !== 'Quiz Night'; i++) await nav('right');
    check('In the table the hints offer red too: tomorrow’s Quiz Night is planned (series), so red takes it back', /Do not record/.test((await grid()).hint) && await current.evaluate(() => !!document.querySelector('.ltv-hint .remote-key.is-red')), await grid());
    const tq = x => x.kind === 'plan' && x.t === 'Quiz Night' && x.s === Math.floor(tomorrow / 1000) * 1000;
    await key(403);
    l = await recs();
    check('Red in the table takes back the programme focused', !l.some(tq) && /Recording cancelled: Quiz Night/.test(await current.evaluate(() => document.body.textContent)), l);
    await key(403);
    l = await recs();
    check('Red again plans it', l.some(tq) && /Recording planned: Quiz Night/.test(await current.evaluate(() => document.body.textContent)), l);
    await nav('back');
    /* HomeDeck started for a recording while it is on screen: nothing changes; any other start goes Home. */
    await current.evaluate(() => { window.__rc = { appControl: { operation: 'http://tizen.org/appcontrol/operation/default', data: [{ key: 'homedeck.record', value: ['1'] }] } }; window.dispatchEvent(new Event('appcontrol')); });
    check('Started for a recording while it is watched: Live TV stays, and HomeDeck stays in front', await current.evaluate(() => !!document.querySelector('.ltv.is-on') && !window.__hid));
    await current.evaluate(() => { window.__rc = { appControl: { operation: 'http://tizen.org/appcontrol/operation/default', data: [] } }; window.dispatchEvent(new Event('appcontrol')); });
    check('Any other start returns to the Home screen as before', await current.evaluate(() => !document.querySelector('.ltv.is-on')));
    /* A remote button can open Recordings from anywhere: from Home it opens on Recordings, without a channel. */
    await current.evaluate(() => { const st = JSON.parse(localStorage.getItem('cleanframe.home.v1')); st.alexaKeys = Object.assign({}, st.alexaKeys, { green: { id: 'frame:recordings', name: '' } }); localStorage.setItem('cleanframe.home.v1', JSON.stringify(st)); });
    await current.reload(); await ready();
    await key(404);
    await current.waitForFunction(() => !!document.querySelector('.ltv.is-on .ltv-pick.is-on.is-full .lrv'), null, { timeout: 15000 });
    await current.waitForTimeout(800);
    check('A remote button set to Recordings opens it from Home, with no channel tuned behind it', await current.evaluate(() => !window.__av || !window.__av.opens));
    await nav('back');
    check('Back from it returns Home', await current.evaluate(() => !document.querySelector('.ltv.is-on')));
  });
  await run('The owner’s phone pages open only for the TVs listed in docs/lock.js', async () => {
    const key = 'TestTvKey_0123456789abcd', code = createHash('sha256').update(key).digest('hex').slice(0, 16).toUpperCase().match(/.{4}/g).join('-');
    const types = { html: 'text/html', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json' };
    const serve = (listed) => async route => {
      const path = new URL(route.request().url()).pathname.replace(/^\/CleanFrame\//, '').replace(/\/$/, '/index.html');
      let body; try { body = readFileSync(root + 'docs/' + path); } catch (e) { return route.fulfill({ status: 404, body: '' }); }
      if (path === 'lock.js' && listed !== 'real') body = String(body).replace(/CODES = \[[^\]]*\]/, 'CODES = [' + (listed ? JSON.stringify(code) : '') + ']');
      return route.fulfill({ contentType: types[path.split('.').pop()] || 'application/octet-stream', body });
    };
    const open = async (url, listed, ctx) => { const c = ctx || await preview.browser.newContext(), p = await c.newPage(); await c.route('https://bathoryalex.github.io/**', serve(listed)); await c.route('https://example.github.io/**', serve(listed));
      await p.route('https://ntfy.sh/**', r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' })); await p.route('https://accounts.spotify.com/**', r => r.abort());
      await p.goto(url); await p.waitForTimeout(300); return { c, p, locked: await p.evaluate(() => /belongs to another HomeDeck|másik HomeDeckhez/.test(document.body.innerText)), ran: await p.evaluate(() => document.querySelectorAll('[data-t]').length > 0 && !!document.documentElement.lang) }; };
    const owner = 'https://bathoryalex.github.io/CleanFrame/';
    let r = await open(owner + 'send/#framehome-abcdefghij&o=' + key, false);
    check('With no TV listed the owner’s pages open for anyone', !r.locked && r.ran); await r.c.close();
    r = await open(owner + 'send/#framehome-abcdefghij&o=' + key, true);
    check('A listed TV’s key opens the page', !r.locked && r.ran); await r.c.close();
    r = await open(owner + 'send/#framehome-abcdefghij&o=OtherTvKey_0123456789ab', true);
    const shown = await r.p.evaluate(() => document.body.innerText);
    check('Another TV gets the note instead of the page, with its own code and the setup link, and the page script does not run', r.locked && !r.ran && /[0-9A-F]{4}(-[0-9A-F]{4}){3}/.test(shown) && await r.p.evaluate(() => /#your-own-copy$/.test(document.querySelector('a').href)), shown); await r.c.close();
    r = await open(owner + 'calendar/#t=framehome-cal-abc&k=' + 'A'.repeat(43), true);
    check('A QR code without a key, as from an older HomeDeck, gets the note too', r.locked && !r.ran); await r.c.close();
    r = await open(owner + 'spotify/#t=framehome-sp-abc&c=' + 'B'.repeat(43) + '&i=' + '0'.repeat(32) + '&s=x&o=' + key, true);
    await r.p.goto(owner + 'spotify/?code=SPx&state=framehome-sp-abc'); await r.p.waitForTimeout(300);
    const back = await r.p.evaluate(() => /belongs to another HomeDeck|másik HomeDeckhez/.test(document.body.innerText));
    check('Spotify’s return to the page, which has no fragment, opens in the tab the TV’s key opened', back === false); await r.c.close();
    r = await open(owner + 'spotify/?code=SPx&state=framehome-sp-abc', true);
    check('The same return address in a fresh tab gets the note', r.locked); await r.c.close();
    r = await open(owner + 'send/#framehome-abcdefghij&o=' + key, 'real');
    check('The published lock lists the owner’s TVs (codes only) and turns any other away', r.locked && !r.ran && /CODES = \['[0-9A-F]{4}(-[0-9A-F]{4}){3}'(, '[0-9A-F]{4}(-[0-9A-F]{4}){3}')*\]/.test(readFileSync(root + 'docs/lock.js', 'utf8'))); await r.c.close();
    r = await open('https://example.github.io/CleanFrame/send/#framehome-abcdefghij', true);
    check('On any other address, such as a fork’s own Pages, the lock does nothing', !r.locked && r.ran); await r.c.close();
  });
  await run('Kifli phone page takes the pasted address and sends only the code to the TV', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [];
    await phone.route('https://ntfy.sh/**', async route => { const r = route.request(); posts.push({ url: r.url(), body: r.postData(), tags: r.headers()['tags'] }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const pageUrl = 'file://' + root + 'docs/kifli/index.html', topic = 'framehome-kifli-abcdefghijklmnopqrst', challenge = 'B'.repeat(43), back = 'http://localhost:53682/callback';
    try {
      await phone.goto(pageUrl + '#t=' + topic + '&c=' + challenge + '&i=RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8&r=' + encodeURIComponent(back));
      const go = new URL(await phone.getAttribute('#go', 'href'));
      check('The sign-in link asks Kifli for a PKCE code for the MCP server, returning to the local address, with the TV channel as state', go.origin + go.pathname === 'https://identity.kifli.hu/oauth2/authorize' && go.searchParams.get('code_challenge') === challenge
        && go.searchParams.get('code_challenge_method') === 'S256' && go.searchParams.get('state') === topic && go.searchParams.get('client_id') === 'RWx1I77VFzjDQCr76nSqkhrgbEJwlhyW19Q9XrIP9_8'
        && go.searchParams.get('redirect_uri') === back && go.searchParams.get('resource') === 'https://mcp.kifli.hu/mcp' && /offline_access/.test(go.searchParams.get('scope')) && await phone.getAttribute('#go', 'target') === '_blank');
      await phone.fill('#paste', back + '?code=KFcode-123_x&state=' + topic); await phone.click('#send');
      await phone.waitForFunction(() => /Done|Kész/.test(document.getElementById('status').textContent));
      check('The pasted address sends only the code to the channel', posts.length === 1 && posts[0].url === 'https://ntfy.sh/' + topic && posts[0].body === '{"code":"KFcode-123_x"}' && posts[0].tags === 'frame-home-kifli', posts);
      await phone.fill('#paste', back + '?code=KFother&state=framehome-kifli-zzzzzzzzzzzzzzzzzzzz'); await phone.click('#send');
      check('An address from another sign-in is not sent', posts.length === 1 && /another sign-in|másik belépéshez/.test(await phone.textContent('#status')));
      await phone.fill('#paste', 'https://www.kifli.hu/'); await phone.click('#send');
      check('An address without a code is not sent', posts.length === 1 && /no sign-in code|nincs belépési kód/.test(await phone.textContent('#status')));
      await phone.goto('about:blank');
      await phone.goto(pageUrl + '#t=' + topic + '&c=' + challenge + '&i=x1234&r=' + encodeURIComponent('https://evil.example/cb'));
      check('A return address that is not local is refused', await phone.evaluate(() => document.body.className === 'no-channel'));
    } finally { await phone.close(); }
  });
  await run('Spotify phone page sends the code back to the TV', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [];
    await phone.route('https://ntfy.sh/**', async route => { const r = route.request(); posts.push({ url: r.url(), body: r.postData(), tags: r.headers()['tags'] }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const pageUrl = 'file://' + root + 'docs/spotify/index.html', topic = 'framehome-spotify-abcdefghijklmnopqrst', challenge = 'A'.repeat(43);
    try {
      await phone.goto(pageUrl + '#t=' + topic + '&c=' + challenge + '&i=46baaffd46624e648beec0c38bc3d070');
      const go = new URL(await phone.getAttribute('#go', 'href'));
      check('The sign-in link asks Spotify for a PKCE code with the TV channel as state', go.origin + go.pathname === 'https://accounts.spotify.com/authorize' && go.searchParams.get('code_challenge') === challenge
        && go.searchParams.get('code_challenge_method') === 'S256' && go.searchParams.get('state') === topic && go.searchParams.get('response_type') === 'code' && /user-modify-playback-state/.test(go.searchParams.get('scope')));
      await phone.goto(pageUrl + '?code=AQcode-123_x&state=' + topic);
      await phone.waitForFunction(() => /Done|Kész/.test(document.getElementById('status').textContent));
      check('Back from Spotify the page posts only the code to the channel', posts.length === 1 && posts[0].url === 'https://ntfy.sh/' + topic && posts[0].body === '{"code":"AQcode-123_x"}', posts);
      await phone.goto(pageUrl + '?code=AQcode&state=someone-else');
      check('A code for another channel is not sent', posts.length === 1 && /not from HomeDeck|nem a HomeDecktől/.test(await phone.textContent('#status')));
    } finally { await phone.close(); }
  });
  await run('Clock styles, seconds and the Tiles layout', async () => {
    await page({ seed: baseline({ clockPos: 'center', seconds: 'on', clockStyle: 'flip' }) });
    check('Flip shows a card per digit, seconds included', await current.evaluate(() => document.querySelectorAll('.caption .flip').length === (new Date().getHours() < 10 ? 5 : 6)));
    const before = await current.evaluate(() => document.querySelector('.caption .clock').textContent);
    await current.waitForTimeout(2200);
    check('Seconds tick without re-rendering the caption', await current.evaluate(() => document.querySelector('.caption .clock').textContent) !== before);
    await group('typography'); await act('choice.clockStyle.led'); await scene('home');
    check('LED draws seven segments per digit', await current.evaluate(() => (n => document.querySelectorAll('.caption .clock-led .clock-glyph').length === n && document.querySelectorAll('.caption .clock-led .clock-glyph polygon').length === n * 7)(new Date().getHours() < 10 ? 5 : 6)));
    await group('typography'); await act('choice.clockStyle.thin'); await scene('home');
    check('Thin draws stroked digits', await current.evaluate(() => document.querySelectorAll('.caption .clock-thin .clock-glyph').length === (new Date().getHours() < 10 ? 5 : 6)));
    await group('layout'); await act('choice.layoutView.tiles');
    await current.waitForFunction(() => ShoreQA.ready && ShoreQA.ready());
    check('Layout offers Dock, Tiles and Modern dock', same(await current.evaluate(() => [...document.querySelectorAll('[data-action^="choice.layoutView."]')].map(e => e.getAttribute('data-action'))), ['choice.layoutView.dock', 'choice.layoutView.tiles', 'choice.layoutView.modern']));
    check('Tiles is saved as the Dock with separate tiles', (await stored()).dockStyle === 'tiles' && (await stored()).layout === 'dock' && await current.evaluate(() => document.getElementById('stage').className.indexOf('dock-tiles') >= 0));
    await scene('home');
    const ring = async () => current.evaluate(() => getComputedStyle(document.querySelector('.dock .tile.is-focus'), '::before').boxShadow);
    const glassRing = await ring();
    await group('focus'); await act('choice.focus.type'); await scene('home'); await current.waitForTimeout(400);
    const typeLook = { ring: await ring(), dim: await current.evaluate(() => getComputedStyle(document.querySelector('.dock .tile:not(.is-focus) .tile-content')).opacity) };
    check('Settings → Focus changes how a focused tile looks', glassRing !== typeLook.ring && typeLook.dim === '0.6', { glassRing, typeLook });
    check('Wi-Fi, All apps and Settings share one card in the top row', await current.evaluate(() => { const g = document.querySelector('.utils .u-group'); return !!g && ['util.wifi', 'util.apps', 'util.settings'].every(a => !document.querySelector('[data-action="' + a + '"]') || g.contains(document.querySelector('[data-action="' + a + '"]'))); }));
    await nav('up');
    check('With focus in the top row no app looks selected', await current.evaluate(() => !document.querySelector('.dock .tile.is-sel') && !document.querySelector('.dock .tile.is-focus')));
  });
  await run('Date details: holidays, name days and a calendar from the phone', async () => {
    await page({ seed: baseline({ date: 'on' }) });
    await group('region');
    const fit = await current.evaluate(() => { const rows = document.getElementById('appearanceRows').getBoundingClientRect(), hint = document.getElementById('appearanceDesc').getBoundingClientRect(); return { rows: Math.round(rows.bottom), hint: Math.round(hint.top) }; });
    check('Date and time still fits above the OK hint', fit.rows <= fit.hint, fit);
    await act('region.dateinfo');
    check('Date details open from Date and time', (await state()).settingsGroup === 'dateinfo');
    await act('choice.holidays.on'); await act('choice.namedays.on');
    check('Date details point to Connections for calendars', await current.evaluate(() => /Set in Connections/.test((document.querySelector('[data-action="dateinfo.calendars"]') || {}).textContent || '') && !document.querySelector('[data-action="calendar.connect"]')));
    await act('dateinfo.calendars');
    check('The calendars row opens Connections → Calendar', (await state()).settingsGroup === 'calendar');
    await act('calendar.connect');
    await current.waitForFunction(() => document.querySelector('.phone-qr') && document.querySelector('.phone-qr')._payload);
    const url = await current.evaluate(() => document.querySelector('.phone-qr')._payload), frag = new URLSearchParams(url.split('#')[1]);
    check('The QR code carries a channel and a 32-byte key in the fragment', url.startsWith('https://bathoryalex.github.io/CleanFrame/calendar/#t=framehome-cal-') && /^[A-Za-z0-9_-]{43}$/.test(frag.get('k')), url);
    check('The QR code ends with this TV’s page key', frag.get('o') === await current.evaluate(() => localStorage.getItem('cleanframe.pages.v1')) && /^[A-Za-z0-9_-]{24}$/.test(frag.get('o') || ''), url);
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), posts = [];
    await phone.route('https://ntfy.sh/**', async route => { posts.push(route.request().postData()); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const secret = 'https://calendar.google.com/calendar/ical/me%40example.com/private-abc123/basic.ics';
    try {
      await phone.goto('file://' + root + 'docs/calendar/index.html#' + url.split('#')[1]);
      await phone.fill('#paste', secret); await phone.click('#send');
      await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
    } finally { await phone.close(); }
    check('The phone sends the address encrypted, never in the clear', posts.length === 1 && !posts[0].includes('calendar.google') && !posts[0].includes('abc123') && /"code":"[A-Za-z0-9_-]+"/.test(posts[0]), posts);
    current.__calMsg = posts[0];
    await current.waitForFunction(() => /Connected|Összekötve/.test(document.querySelector('.phone-status').textContent), null, { timeout: 15000 });
    check('The TV decrypts the address and reads the calendar', current.__icsFetched === secret);
    check('The address is kept apart from the preferences', await current.evaluate(() => /abc123/.test(localStorage.getItem('cleanframe.calendar.v1') || '') && !/abc123/.test(localStorage.getItem('cleanframe.home.v1'))));
    await nav('ok'); await scene('home');
    await current.waitForFunction(() => document.querySelector('.cap-cal'));
    check('Home shows the next event', /Fogorvos/.test(await current.evaluate(() => document.querySelector('.cap-cal').textContent)));
    await current.waitForFunction(() => document.querySelector('.cap-holiday'));
    const line = await current.evaluate(() => document.querySelector('.cap-date').textContent);
    const nd = await current.evaluate(() => { const d = new Date(); return (window.FrameNamedaysHU[d.getMonth()][d.getDate() - 1] || [])[0] || ''; });
    const panel = await current.evaluate(() => [...document.querySelectorAll('.cap-panel .cap-row')].map(e => e.className.replace('cap-row ', '') + ':' + e.textContent));
    check('One panel under the date: the holiday, then the name days without a label, then the calendar', /^cap-holiday:.*Próbaünnep/.test(panel[0]) && (!nd || panel.some(r => /^cap-nameday:/.test(r) && r.includes(nd))) && /^cap-cal:/.test(panel[panel.length - 1]) && !/Name day|Névnap/.test(panel.join()) && !/Próbaünnep/.test(line), { line, panel });
  });
  await run('Two calendars, each named and marked on Home', async () => {
    await page({ seed: baseline({ date: 'on' }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ url: 'https://calendar.google.com/calendar/ical/a/private-1/basic.ics' })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-cal'));
    check('A 0.22 calendar carries over as the first one', await current.evaluate(() => FrameCalendar.list().length === 1 && !document.querySelector('.cap-cal-who')));
    await current.evaluate(() => localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/a/private-1/basic.ics', name: '' }, { id: 'c2', url: 'https://calendar.google.com/calendar/ical/b/private-2/basic.ics', name: 'Ági' }] })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelectorAll('.cap-cal').length === 2);
    const rows = await current.evaluate(() => [...document.querySelectorAll('.cap-cal')].map(e => [e.querySelector('.cap-cal-who') && e.querySelector('.cap-cal-who').textContent, e.querySelector('.cap-cal-who') && getComputedStyle(e.querySelector('.cap-cal-who')).backgroundColor]));
    check('With two calendars each event shows its calendar by name and colour', rows.length === 2 && rows.some(r => r[0] === 'Ági') && rows.some(r => /Calendar 1|1\. naptár/.test(r[0])) && rows[0][1] !== rows[1][1], rows);
    await group('connections'); await act('conn.calendar');
    check('Connections → Calendar lists the calendars and offers another', await current.evaluate(() => !!document.querySelector('[data-action="calendar.item.c1"]') && !!document.querySelector('[data-action="calendar.item.c2"]') && !!document.querySelector('[data-action="calendar.connect"]')));
    await act('calendar.item.c1'); await act('alexa.row.0');
    await act('kb.clear');
    await kbType('Alex');
    await act('kb.ok');
    check('The first calendar can be named', await current.evaluate(() => FrameCalendar.list()[0].name === 'Alex'));
    await scene('home');
    check('Home shows both names', await current.evaluate(() => [...document.querySelectorAll('.cap-cal-who')].map(e => e.textContent).sort().join() === 'Alex,Ági'));
    const size = await current.evaluate(() => { const t = document.querySelector('.cap-cal-title'), w = document.querySelector('.cap-cal-who'); return [parseFloat(getComputedStyle(t).fontSize), parseFloat(getComputedStyle(w).fontSize)]; });
    check('An event is written as large as its calendar\'s name', size[0] === size[1], size);
    const layout = await current.evaluate(() => { const p = document.querySelector('.cap-panel'), r = e => e.getBoundingClientRect(), whos = [...p.querySelectorAll('.cap-cal-who')], times = [...p.querySelectorAll('.cap-cal-time')], titles = [...p.querySelectorAll('.cap-cal-title')];
      return { heads: [...p.querySelectorAll('.cap-when')].map(e => e.textContent), timeLefts: times.map(e => Math.round(r(e).left)), titleLefts: titles.map(e => Math.round(r(e).left)), whoLeft: whos.map(e => Math.round(r(e).left)), whoWidth: whos.map(e => Math.round(r(e).width)), whoInk: whos.length ? getComputedStyle(whos[0]).color : '', sepBetween: !!p.querySelector('.cap-day + .cap-sep + .cap-events') || !p.querySelector('.cap-day') }; });
    check('Events sit under a TODAY heading with names, times and titles in aligned columns', layout.heads[0] === 'Today' && new Set(layout.timeLefts).size === 1 && new Set(layout.titleLefts).size === 1 && new Set(layout.whoLeft).size === 1 && new Set(layout.whoWidth).size === 1 && layout.whoInk !== 'rgb(17, 22, 26)' && layout.sepBetween, layout);
    // A colour of one's own for a calendar's dot.
    await group('connections'); await act('conn.calendar'); await act('calendar.item.c2');
    const swatches = await current.evaluate(() => [...document.querySelectorAll('.alexa-row .cal-swatch')].length);
    check('A calendar offers dot colours with its default ticked', swatches >= 4 && await current.evaluate(() => /Pink|Rózsaszín/.test([...document.querySelectorAll('.alexa-row.is-applied')].map(e => e.textContent).join())), swatches);
    const yellow = await current.evaluate(() => { const r = [...document.querySelectorAll('.alexa-row')].find(e => /Yellow|Sárga/.test(e.textContent)); return r && r.getAttribute('data-action'); });
    for (let i = 0; i < 12; i++) await nav('down');
    check('The list scrolls down to the ninth colour, White', await current.evaluate(() => [...document.querySelectorAll('.alexa-row')].some(e => /White|Fehér/.test(e.textContent) && e.querySelector('.cal-swatch'))));
    for (let i = 0; i < 12; i++) await nav('up');
    await act(yellow);
    check('Choosing a colour keeps it with the calendar', await current.evaluate(() => FrameCalendar.list()[1].colour === 'yellow' && JSON.parse(localStorage.getItem('cleanframe.calendar.v1')).cals[1].colour === 'yellow'));
    await scene('home');
    check('Home draws the calendar\'s dot in its colour', await current.evaluate(() => [...document.querySelectorAll('.cap-cal')].some(e => /Ági/.test(e.textContent) && getComputedStyle(e.querySelector('.cap-cal-who')).backgroundColor === 'rgba(233, 211, 156, 0.36)')));
    // Tomorrow's events: from 18:00 under today's, otherwise only when today has nothing left.
    const evening = await current.evaluate(() => { const d = new Date(), at = h => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 0).getTime(), ev = {};
      const real = FrameCalendar.upcoming, end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      FrameCalendar.upcoming = (from, to) => [{ title: 'Today all day', allDay: true, start: end - 86400000, end }, { title: 'Tomorrow 9', allDay: false, start: end + 9 * 3600000, end: end + 10 * 3600000 }, { title: 'Tomorrow 11', allDay: false, start: end + 11 * 3600000, end: end + 12 * 3600000 }, { title: 'Tomorrow 13', allDay: false, start: end + 13 * 3600000, end: end + 14 * 3600000 }].filter(e => e.start < to && e.end > from);
      ev.noon = ShoreQA.calendarEvents(at(12)); ev.night = ShoreQA.calendarEvents(at(21));
      FrameCalendar.upcoming = (from, to) => real(from, to).filter(e => e.start >= end) .concat([{ title: 'Tomorrow 9', allDay: false, start: end + 9 * 3600000, end: end + 10 * 3600000 }].filter(e => e.start < to && e.end > from));
      ev.empty = ShoreQA.calendarEvents(at(12));
      FrameCalendar.upcoming = real; return ev; });
    check('At noon an all-day event today keeps tomorrow away', evening.noon.today.join() === 'Today all day' && evening.noon.tomorrow.length === 0, evening);
    check('From 18:00 tomorrow\'s first two show under today\'s', evening.night.today.join() === 'Today all day' && evening.night.tomorrow.join() === 'Tomorrow 9,Tomorrow 11', evening);
    check('With nothing left today tomorrow shows at any time', evening.empty.today.length === 0 && evening.empty.tomorrow.join() === 'Tomorrow 9', evening);
  });
  await run('Settings backup: encrypt, send, restore and the phone page', async () => {
    await page({ seed: baseline({ dockStyle: 'tiles', clock: '24', wifiSsid: 'HomeNet', wifiPass: 'secretwifi' }) });
    await current.evaluate(() => {
      localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|t', access: 'Atza|t', at: Date.now() }));
      localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.google.com/calendar/ical/x/private-1/basic.ics', name: 'Ági' }] }));
    });
    await current.reload(); await ready();
    const typeKeys = kbType;
    const joinParts = (msgs) => { const byId = {}; msgs.forEach(m => { (byId[m.id] = byId[m.id] || [])[m.i] = m.code; }); const id = Object.keys(byId)[0]; const joined = byId[id].join('').replace(/\.$/, ''); return Buffer.from(joined.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); };

    // 1) crypto round-trip
    const rt = await current.evaluate(() => {
      const text = FrameBackup.make('secret12', '9.9.9');
      return { hasText: text.length > 60, bad: FrameBackup.read('wrongpass', text).ok, ok: FrameBackup.read('secret12', text) };
    });
    check('make/read round-trips and a wrong pass-phrase is rejected', rt.hasText && rt.bad === false && rt.ok.ok === true
      && Object.keys(rt.ok.keys).sort().join() === 'cleanframe.alexa.v1,cleanframe.calendar.v1,cleanframe.home.v1' && /Ági/.test(rt.ok.keys['cleanframe.calendar.v1']), rt);

    // 2) the export UI sends numbered parts that decrypt back
    const posts = []; let refuse = 1; current.__expectedFailures.push('ntfy.sh/framehome-bk-');
    await current.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'https://example.com/list.m3u', hide: ['https://example.com/a.m3u8'], found: { 'https://example.com/b.m3u8': 'https://example.com/b.png' }, foundAt: 5 })));
    await current.route(u => /framehome-bk-/.test(u.href), async route => {
      if (route.request().method() === 'POST' && refuse > 0) { refuse--; return route.fulfill({ status: 429, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"code":42901,"http":429,"error":"limit reached"}' }); }
      if (route.request().method() === 'POST') { posts.push(route.request().postData()); return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); }
      return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
    });
    await scene('settings'); await act('settings.group.system'); await act('backup.create');
    check('Create a backup opens the pass-phrase keyboard', (await state()).view === 'wifitype');
    await typeKeys('secret12'); await act('kb.ok');
    check('The export view opens on its own channel', (await state()).view === 'backup' && (await state()).backup.mode === 'export' && /\/backup\/#t=framehome-bk-/.test((await state()).backup.url));
    await current.waitForFunction(() => ShoreQA.state().backup.send && ShoreQA.state().backup.send.busy, null, { timeout: 4000 }).catch(() => {});
    const busy = await state();
    check('A part ntfy.sh refuses (429) waits, and the TV says so', busy.backup.send && busy.backup.send.busy && /refuses more messages for now \(0 of \d+ parts sent; HTTP 429 · limit reached\)/.test(await current.locator('.stage').textContent()), busy.backup.send);
    await current.waitForFunction(() => ShoreQA.state().backup.send && ShoreQA.state().backup.send.done, null, { timeout: 20000 });
    await new Promise(r => setTimeout(r, 1500));
    const sentParts = posts.map(p => JSON.parse(p));
    const file1 = joinParts(sentParts);
    const dec = await current.evaluate(t => { const r = FrameBackup.read('secret12', t); return { ok: r.ok, keys: r.ok ? Object.keys(r.keys).sort().join() : '', iptv: r.ok ? r.keys['cleanframe.iptv.v1'] : '' }; }, file1);
    check('The sent file decrypts with the pass-phrase', posts.length >= 1 && dec.ok && /cleanframe.home.v1/.test(dec.keys), { posts: posts.length, dec });
    const bkCard = await current.evaluate(() => ({ bar: document.querySelector('.qrc').classList.contains('has-bar'), sent: document.querySelector('.qrc').classList.contains('is-sent'), width: (document.querySelector('.qrc-bar i') || {}).style && document.querySelector('.qrc-bar i').style.width, status: document.querySelector('.phone-status').textContent }));
    check('A backup in several parts shows a bar, full and green once all are sent', sentParts[0].n < 2 || (bkCard.bar && bkCard.sent && bkCard.width === '100%' && /Sent|Elküldve/.test(bkCard.status)), bkCard);
    check('Each part goes once, not again every few seconds', sentParts.length === sentParts[0].n && new Set(sentParts.map(m => m.i)).size === sentParts.length, { posts: sentParts.length, n: sentParts[0].n });
    check('The backup keeps the Live TV settings but not the logo cache', /a\.m3u8/.test(dec.iptv) && !/found/.test(dec.iptv), dec.iptv);
    await act('backup.ok');
    check('Close (OK) on the export screen closes it', (await state()).view !== 'backup' && (await state()).view !== 'wifitype', (await state()).view);

    // 3) restore: a received file is applied and the app reloads
    const file = await current.evaluate(() => { localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c9', url: 'https://calendar.google.com/calendar/ical/z/private-9/basic.ics', name: 'FromBackup' }] })); return FrameBackup.make('pw123', '1'); });
    const parts = await current.evaluate(t => FrameBackup._parts(t), file);
    await current.evaluate(() => { localStorage.removeItem('cleanframe.calendar.v1'); window.ShoreQA.noReload = true; });
    await current.unroute(u => /framehome-bk-/.test(u.href)).catch(() => {});
    await current.route(u => /framehome-bk-[a-z0-9]+\/json/i.test(u.href), route => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' },
      body: parts.map(p => JSON.stringify({ event: 'message', message: JSON.stringify(p) })).join('\n') + '\n' }));
    await scene('settings'); await act('settings.group.system'); await act('backup.restore');
    await current.waitForFunction(() => ShoreQA.state().view === 'wifitype' && ShoreQA.state().backup.hasFile);
    await typeKeys('pw123'); await act('kb.ok');
    const restored = await current.evaluate(() => { try { return JSON.parse(localStorage.getItem('cleanframe.calendar.v1') || '{}'); } catch (e) { return {}; } });
    await current.waitForFunction(() => ShoreQA.state().backup.phase === 'reloaded');
    check('Restore decrypts the file and writes the settings back', restored.cals && restored.cals[0] && restored.cals[0].name === 'FromBackup', restored);
    await current.unroute(u => /framehome-bk-[a-z0-9]+\/json/i.test(u.href)).catch(() => {});

    // 3a) a relay that does not answer: after a few tries the state says so, with the reason
    current.__expectedFailures.push('relay.invalid/');
    await current.route('https://relay.invalid/**', route => route.abort());
    const lost = await current.evaluate(() => new Promise(res => { let last = null; const s = FrameBackup.send('https://relay.invalid', 'framehome-bk-lost', 'x'.repeat(100), st => { last = st; if (st.failed) { s.stop(); res(st); } }); setTimeout(() => { s.stop(); res(last); }, 16000); }));
    check('A relay that does not answer is reported as such, with why', lost && lost.failed && !lost.busy && lost.why === 'no answer' && lost.sent === 0, lost);

    // 3b) the export phone page reads the channel from its start, so parts sent before it opened count
    const big = await current.evaluate(() => { localStorage.setItem('cleanframe.pages.v1', JSON.stringify({ filler: 'x'.repeat(9000) })); return FrameBackup.make('pw7', '1'); });
    const bigParts = await current.evaluate(t => FrameBackup._parts(t, 3600), big);
    const ephone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), asked = [];
    await ephone.route('https://ntfy.sh/**', async route => { asked.push(route.request().url());
      const all = /since=all/.test(route.request().url());
      await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: all ? bigParts.map(p => JSON.stringify({ event: 'message', message: JSON.stringify(p) })).join('\n') + '\n' : '' }); });
    await ephone.goto('file://' + root + 'docs/backup/index.html#t=framehome-bk-abcdefghijklmnopqrst');
    const eok = await ephone.waitForFunction(() => /ok/.test(document.getElementById('eStatus').className), null, { timeout: 8000 }).then(() => true, () => false);
    check('The export phone page catches parts sent before it opened', bigParts.length > 1 && eok && /since=all/.test(asked[0] || ''), { parts: bigParts.length, asked: asked.slice(0, 2) });
    await ephone.close();

    // 4) the restore phone page turns a chosen file into the same numbered parts the TV reads
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } }), pposts = [];
    await phone.route('https://ntfy.sh/**', async route => { if (route.request().method() === 'POST') pposts.push(route.request().postData()); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    await phone.goto('file://' + root + 'docs/backup/index.html#t=framehome-bk-abcdefghijklmnopqrst&r=1');
    const phoneFile = await current.evaluate(() => FrameBackup.make('zzz9', '1'));
    await phone.setInputFiles('#rFile', { name: 'frame-home-backup.json', mimeType: 'application/json', buffer: Buffer.from(phoneFile) });
    await phone.waitForFunction(() => !document.getElementById('rSend').disabled);
    await phone.click('#rSend');
    await phone.waitForFunction(() => /ok/.test(document.getElementById('rStatus').className));
    const phoneBack = joinParts(pposts.map(p => JSON.parse(p)));
    const phoneDec = await current.evaluate(t => FrameBackup.read('zzz9', t).ok, phoneBack);
    check('The phone restore page sends parts the TV decrypts', pposts.length >= 1 && phoneBack === phoneFile && phoneDec === true, { posts: pposts.length });
    await phone.close();
  });
  await run('Remote buttons can open apps and use CH and Guide', async () => {
    await page({ seed: baseline({ alexaKeys: { chup: { id: 'app:9Ur5IzDKqV.TizenYouTube', name: 'YouTube' } } }) });
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 427, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 427, bubbles: true })); });
    await current.waitForTimeout(300);
    check('CH + opens the app assigned to it', (await current.evaluate(() => __tv.calls.filter(c => /launch/i.test(c.method)).map(c => c.id))).includes('9Ur5IzDKqV.TizenYouTube'));
    check('The legend shows CH + with the app', /CH\+/.test(await current.locator('#keyLegend').textContent()) && /YouTube/.test(await current.locator('#keyLegend').textContent()));
  });
  await run('Remote buttons legend only when a button is pressed', async () => {
    await page({ seed: baseline({ keyHints: 'pressed', alexaKeys: { chup: { id: 'app:9Ur5IzDKqV.TizenYouTube', name: 'YouTube' } } }) });
    await current.waitForTimeout(300);
    check('Opening Home does not show the legend', await current.evaluate(() => !document.getElementById('keyLegend').classList.contains('is-on')));
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 427, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 427, bubbles: true })); });
    await current.waitForTimeout(300);
    check('An assigned button shows it', await current.evaluate(() => document.getElementById('keyLegend').classList.contains('is-on')));
    await group('connections'); await act('alexa.list.keys');
    await nav('down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down');
    check('The setting names the choice', /Only when a button is pressed|Csak gombnyomáskor/.test(await current.evaluate(() => document.querySelector('.alexa-pick').textContent)));
  });
  await run('Remote test lists what the TV sends', async () => {
    await page({ seed: baseline({ alexaKeys: { red: { id: 'spotify:next', name: '' } } }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })));
    await current.reload(); await ready();
    await group('connections'); await act('alexa.list.keys');
    await nav('down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down');
    check('The last row is the remote test', /Test the remote|tesztje/.test(await current.evaluate(() => document.querySelector('.alexa-row.is-focus').textContent)));
    await nav('ok');
    check('The remote test opens', (await state()).view === 'remotetest');
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 404, bubbles: true })); window.dispatchEvent(new Event('blur')); });
    const log = await current.evaluate(() => document.querySelector('.rt-log').textContent);
    check('Keys and focus changes are listed, and keys do nothing else', /keydown\s+404/.test(log) && /window blur/.test(log) && !(await current.evaluate(() => document.getElementById('alexaToast').textContent)), log);
    await current.evaluate(() => { for (let i = 0; i < 2; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 27, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 27, bubbles: true })); } });
    check('Back twice leaves the test', (await state()).view === 'alexalist');
  });
  await run('Top bar: always one Dock bar', async () => {
    await page({ seed: baseline({ clockPos: 'center', controls: 'icons', alexaTemp: 'amzn1.alexa.endpoint.temp-1', alexaTempName: 'Living room', alexaLamp: 'amzn1.alexa.endpoint.lamp-1', alexaLampName: 'Floor lamp' }) });
    await current.evaluate(() => { localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() }));
      localStorage.setItem('cleanframe.spotify.v1', JSON.stringify({ refresh: 'AQtest', access: 'BQtest', until: Date.now() + 3600000 })); });
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelector('.cap-music') && document.querySelector('.u-lamp'));
    await group('layout');
    const heads = await current.evaluate(() => [...document.querySelectorAll('.set-card-head')].map(e => e.textContent));
    check('Layout has a bottom bar card, a top bar card and the arrangement card', heads.length === 3 && /Bottom bar/i.test(heads[0]) && /Top bar/i.test(heads[1]) && /Between the bars/i.test(heads[2]), heads);
    check('There is no top bar style to choose any more (separate widgets were dropped)', await current.evaluate(() => !document.querySelector('[data-action^="choice.topStyle."]')));
    for (let i = 0; i < 12; i++) await nav('down');
    await current.waitForTimeout(400);
    const fit = await current.evaluate(() => { const rows = document.querySelector('#appearanceRows .set-card:last-child').getBoundingClientRect(), hint = document.getElementById('appearanceDesc').getBoundingClientRect(), f = document.querySelector('#appearanceRows .is-focus'); return { rows: Math.round(rows.bottom), hint: Math.round(hint.top), focus: f && f.getAttribute('data-action') }; });
    check('Layout scrolls: its last row, the arrangement, comes into view above the OK hint', /homeLayout/.test(fit.focus || '') && fit.rows <= fit.hint, fit);
    await scene('home'); await current.waitForTimeout(300);
    const g = await current.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), r = e => { const b = e.getBoundingClientRect(); return { top: b.top - s.top, bottom: b.bottom - s.top, left: b.left - s.left, right: b.right - s.left, height: b.height }; };
      return { stage: document.getElementById('stage').className.indexOf('top-bar') >= 0, bar: r(document.getElementById('topBar')), music: r(document.querySelector('.cap-music')), tiles: [...document.querySelectorAll('.utils .u')].map(e => r(e)) }; });
    check('Dock: one bar across the top edge, with the song and every control inside at the same height', g.stage && g.bar.top === 0 && g.bar.left === 0 && g.bar.right === 1920 && g.music.top >= 0 && g.music.bottom <= g.bar.bottom
      && g.tiles.length === 4 && g.tiles.every(t => Math.abs(t.height - g.music.height) < 1 && t.bottom <= g.bar.bottom), g);
    check('The bar content keeps the same margin at the screen edges as above and below', Math.abs(g.music.left - g.music.top) < 1.5 && Math.abs((1920 - g.tiles[g.tiles.length - 1].right) - g.music.top) < 1.5, g);
    check('The bar fades out at its lower edge (no hard line)', await current.evaluate(() => { const st = getComputedStyle(document.getElementById('topBar')); return /rgba\(12, 16, 18, 0\) 100%/.test(st.backgroundImage) && st.boxShadow === 'none'; }));
    await upTop();
    check('Icons only shows no name under the focused icon', await current.evaluate(() => { const l = document.getElementById('utilFocusLabel'); return !l.classList.contains('is-on'); }));
    await nav('left');
    check('The song in the bar is still reached with Left', (await call('where')).zone === 'music');
  });
  await run('Alexa switches can show another icon', async () => {
    await page({ seed: baseline({ alexaLamp: 'amzn1.alexa.endpoint.lamp-1', alexaLampName: 'Left lamp' }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    await group('connections'); await act('conn.alexa'); await act('alexa.list.icons');
    check('Switch icons lists the switches with their icon', /Left lamp/.test(await current.evaluate(() => document.querySelector('.alexa-list').textContent)));
    await act('alexa.row.0');
    const names = await current.evaluate(() => [...document.querySelectorAll('.alexa-row .alexa-name')].map(e => e.textContent));
    check('Name on Home comes first, then the icons', /Name on Home/.test(names[0]) && names[1] === 'Light bulb' && names.length >= 5, names);
    check('A Christmas tree is offered right after the bulb', names[2] === 'Christmas tree', names);
    await act('alexa.row.4');
    check('The choice is saved for that light', (await stored()).alexaIcons['amzn1.alexa.endpoint.lamp-1'] === 'fan', (await stored()).alexaIcons);
    await scene('home');
    check('Home shows the fan icon on the switch', await current.evaluate(() => document.querySelector('[data-action="util.sw0"]').innerHTML.indexOf('rotate(120 12 12)') >= 0));
  });
  await run('Top Dock: fixed Alexa tiles and an even divider', async () => {
    await page({ seed: baseline({ topStyle: 'bar', controls: 'icons', switchStyle: 'both', alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Lamp' }, { id: 'group:gabc', name: '' }], alexaGroups: [{ id: 'gabc', name: 'Living room', members: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Lamp' }] }] }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready(); await current.waitForFunction(() => document.querySelectorAll('.u-lamp').length === 2);
    const m = await current.evaluate(() => { const lamps = [...document.querySelectorAll('.u-lamp')].map(e => e.getBoundingClientRect()), g = document.querySelector('.utils .u-group'), gr = g.getBoundingClientRect(), first = g.querySelector('.u').getBoundingClientRect(), lab = [...document.querySelectorAll('.u-lamp .u-label')].map(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis');
      return { widths: lamps.map(r => Math.round(r.width)), left: Math.round(gr.left - lamps[lamps.length - 1].right), right: Math.round(first.left - gr.left), labels: lab }; });
    check('Alexa tiles share one width, names fit or end with an ellipsis', m.widths[0] === m.widths[1] && m.labels.every(Boolean), m);
    check('The divider has the same space on both sides', Math.abs(m.left - m.right) <= 1, m);
  });
  await run('Six switches with the top Dock bar', async () => {
    const gs = ['ga', 'gb', 'gc', 'gd', 'ge', 'gf'].map((id, i) => ({ id, name: 'Room ' + (i + 1), members: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Lamp' }] }));
    await page({ seed: baseline({ topStyle: 'bar', controls: 'icons', alexaGroups: gs, alexaSwitches: gs.map(g => ({ id: 'group:' + g.id, name: '' })) }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    const bar = await current.evaluate(() => { const r = [...document.querySelectorAll('.utils .u')].map(e => e.getBoundingClientRect()), s = document.getElementById('stage').getBoundingClientRect(); return { lamps: document.querySelectorAll('.u-lamp').length, inside: r.every(x => x.left >= s.left && x.right <= s.right) }; });
    check('The Dock bar shows six switches, all on screen', bar.lamps === 6 && bar.inside, bar);
    await group('connections'); await act('conn.alexa'); await act('alexa.list.switches');
    await current.waitForFunction(() => !/Loading|betölt/i.test(document.querySelector('.alexa-pick .s-sub').textContent));
    check('The Switches text says devices, up to 6', /up to 6 devices or groups|Legfeljebb 6 eszközt/.test(await current.evaluate(() => document.querySelector('.alexa-pick').textContent)));
  });
  await run('Switches: chosen ones first, and they can be reordered', async () => {
    await page({ seed: baseline({ alexaSwitches: [{ id: 'amzn1.alexa.endpoint.lamp-1', name: 'Left lamp' }, { id: 'amzn1.alexa.endpoint.lamp-3', name: 'Piano lamp' }] }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    await group('connections'); await act('conn.alexa'); await act('alexa.list.switches');
    await current.waitForFunction(() => document.querySelectorAll('.alexa-row').length >= 3);
    const names = async () => current.evaluate(() => [...document.querySelectorAll('.alexa-row .alexa-name')].map(e => e.textContent));
    const first = await names();
    check('The chosen switches come first, in their Home order', first[0] === 'Left lamp' && first[1] === 'Piano lamp' && await current.evaluate(() => !!document.querySelector('.alexa-head')), first);
    await nav('right', 'down', 'ok');
    check('Right, then Down moves the first switch below the second', (await stored()).alexaSwitches.map(x => x.name).join() === 'Piano lamp,Left lamp' && (await names())[0] === 'Piano lamp', (await stored()).alexaSwitches);
    await scene('home');
    check('Home shows them in the new order', await current.evaluate(() => document.querySelector('[data-action="util.sw0"]').getAttribute('aria-label').indexOf('Piano lamp') === 0));
  });
  await run('Modern dock: a bottom bar like the top Dock bar', async () => {
    await page(); await group('layout'); await act('choice.layoutView.modern'); await scene('home'); await current.waitForTimeout(300);
    const m = await current.evaluate(() => { const st = document.getElementById('stage'), b = document.getElementById('bottomBar'), r = b.getBoundingClientRect(), s = st.getBoundingClientRect(), tile = document.querySelector('.dock .tile.is-focus');
      return { cls: st.className.indexOf('dock-modern') >= 0, shown: getComputedStyle(b).display === 'block', bottom: Math.round(r.bottom - s.bottom), left: Math.round(r.left - s.left), width: Math.round(r.width), fade: /rgba\(12, 16, 18, 0\) 100%/.test(getComputedStyle(b).backgroundImage), ring: tile ? getComputedStyle(tile, '::before').boxShadow : '' }; });
    check('Modern dock is saved and draws a full-width bar from the bottom edge that fades upwards', (await stored()).dockStyle === 'modern' && m.cls && m.shown && m.bottom === 0 && m.left === 0 && m.width === 1920 && m.fade, m);
    const t = await current.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), r = [...document.querySelectorAll('.dock .tile')].map(e => e.getBoundingClientRect()), d = document.querySelector('.dock .tile.is-focus').getBoundingClientRect();
      return { bottom: Math.round(s.bottom - Math.max(...r.map(x => x.bottom))), h: Math.round(d.height) }; });
    check('Modern dock tiles are low (96 px) and sit 14 px above the bottom edge', Math.abs(t.bottom - 14) <= 1 && Math.abs(t.h - 96) <= 1, t);
    const both = await current.evaluate(() => { const tiles = [...document.querySelectorAll('.dock .tile')].slice(0, 4), r = tiles.map(e => e.getBoundingClientRect());
      return { widths: r.map(x => Math.round(x.width)), beside: tiles.every(e => { const i = e.querySelector('.dock-icon .mark').getBoundingClientRect(), l = e.querySelector('.label').getBoundingClientRect(); return i.right <= l.left + 1 && Math.abs((i.top + i.bottom) / 2 - (l.top + l.bottom) / 2) < 6; }) }; });
    check('Both: the name sits beside the icon, in tiles of one width', new Set(both.widths).size === 1 && both.beside, both);
    const row = await current.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), vis = [...document.querySelectorAll('.dock .tile')].filter(e => { const r = e.getBoundingClientRect(); return r.left >= s.left && r.right <= s.right; });
      const cues = [...document.querySelectorAll('.cue.is-on')].map(e => e.getBoundingClientRect()).every(r => r.left >= s.left && r.right <= s.right);
      const mid = vis.every(t => { const r = t.getBoundingClientRect(), c = e => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2; }; return Math.abs(c(t.querySelector('.dock-icon .mark')) - (r.top + r.bottom) / 2) < 2 && Math.abs(c(t.querySelector('.label-ink')) - (r.top + r.bottom) / 2) < 2; });
      return { count: vis.length, cues, mid, names: vis.map(e => e.querySelector('.label-ink').textContent) }; });
    check('Both shows seven apps with short names, icon and name centred, cues on screen', row.count === 7 && row.cues && row.mid && row.names[1] === 'Nintendo' && row.names[2] === 'Nuvio', row);
    await group('layout'); await act('choice.apps.icons'); await scene('home'); await current.waitForTimeout(300);
    const ic = await current.evaluate(() => { const t = document.querySelector('.dock .tile.is-focus'); return { h: Math.round(t.getBoundingClientRect().height), name: getComputedStyle(t.querySelector('.label.icon-name')).opacity }; });
    check('Icons only keeps the Tiles row at 80 % and shows the name of the focused app', Math.abs(ic.h - 156 * 0.8) <= 1 && ic.name === '1', ic);
    check('Its focused app has the same white ring as the top widgets', /255, 255, 255\) 0px 0px 0px 3px inset|inset 0px 0px 0px 3px rgb\(255, 255, 255\)/.test(m.ring), m.ring);
  });
  await run('A Home switch can get its own short name', async () => {
    await page({ seed: baseline({ alexaSwitches: [{ id: 'amzn1.alexa.endpoint.plug-1', name: 'Air conditioner' }] }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    await group('connections'); await act('conn.alexa'); await act('alexa.list.icons'); await act('alexa.row.0'); await act('alexa.row.0');
    check('Name on Home opens the keyboard with the current name', (await state()).view === 'wifitype' && /Air conditi/.test(await current.evaluate(() => document.querySelector('.wifi-field-value').textContent)));
    await current.evaluate(() => { const t = ShoreQA.state(); });
    await act('kb.clear');
    await kbType('AC'); await act('kb.ok');
    check('The short name is saved apart from the Alexa name', (await stored()).alexaNames['amzn1.alexa.endpoint.plug-1'] === 'AC' && (await stored()).alexaSwitches[0].name === 'Air conditioner', (await stored()).alexaNames);
    await scene('home');
    check('Home shows the short name on the tile', await current.evaluate(() => document.querySelector('[data-action="util.sw0"] .u-label').textContent === 'AC'));
  });
  await run('A remote button can open the Home screen', async () => {
    await page({ seed: baseline({ alexaKeys: { red: { id: 'frame:home', name: '' } } }) });
    await group('layout');
    await current.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 403, bubbles: true })); document.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 403, bubbles: true })); });
    check('The red button set to Home screen closes Settings', (await state()).view === 'home');
  });
  await run('Settings pages: cards, lists that open with OK, preview only where it helps', async () => {
    await page(); await group('layout');
    const cards = await current.evaluate(() => [...document.querySelectorAll('.set-card')].map(c => [c.querySelector('.set-card-head') && c.querySelector('.set-card-head').textContent, c.querySelectorAll('.set-row').length]));
    check('Layout is cards: bottom bar, top bar and the arrangement (Arrange Home only with Custom)', cards.length === 3 && cards[0][1] === 3 && cards[1][1] >= 2 && /Between the bars/.test(cards[2][0]) && cards[2][1] === 1, cards);
    const before = await settingsSnapshot();
    await nav('up', 'up', 'up', 'up', 'down', 'down');
    check('Each setting is one row with its value', (await state()).focusAction === 'select.apps' && /Icons and text/.test(await current.evaluate(() => document.querySelector('.set-row.is-focus .set-value').textContent)));
    await nav('left', 'right');
    check('Left and Right do not change a setting', same(await settingsSnapshot(), before));
    await nav('ok');
    check('OK opens the list with the applied choice focused', await current.evaluate(() => !!document.querySelector('.set-select-wrap.is-open') && document.querySelector('.select-opt.is-focus').getAttribute('aria-checked') === 'true' && ShoreQA.where().focusCount === 1));
    const over = await current.evaluate(() => { const next = document.querySelector('.set-row[data-action="select.iconStyle"]').getBoundingClientRect(), pop = document.querySelector('.set-select-wrap.is-open .select-pop').getBoundingClientRect(), card = document.querySelector('.set-card').getBoundingClientRect(), scene = document.getElementById('scene').getBoundingClientRect(); return { nextTop: Math.round(next.top), popTop: Math.round(pop.top), popBottom: Math.round(pop.bottom), card: Math.round(card.top), scene: Math.round(scene.top) }; });
    check('The list opens over the rows below instead of pushing them down', over.nextTop < over.popBottom && over.nextTop > over.popTop - 120, over);
    check('The preview lines up with the first card', Math.abs(over.card - over.scene) <= 6, over);
    await nav('up', 'back');
    check('Back closes the list without applying', same(await settingsSnapshot(), before) && await current.evaluate(() => !document.querySelector('.set-select-wrap.is-open')) && (await state()).view === 'appearance');
    await nav('ok', 'up', 'ok');
    check('OK in the list applies the choice and closes it', (await stored()).look ? (await stored()).look.apps === 'icons' : (await stored()).apps === 'icons');
    check('Layout keeps the live preview', await current.evaluate(() => document.getElementById('stage').className.indexOf('no-preview') < 0));
    await group('wifiqr');
    check('Wi‑Fi settings drop the preview and use the width', await current.evaluate(() => /no-preview/.test(document.getElementById('stage').className) && document.getElementById('appearanceRows').getBoundingClientRect().width > 1000 * (document.getElementById('stage').getBoundingClientRect().width / 1920)));
    await group('background');
    check('Background offers Photo and Dark only', same(await current.evaluate(() => [...document.querySelectorAll('[data-action^="choice.bg."]')].map(e => e.getAttribute('data-action'))), ['choice.bg.photo', 'choice.bg.dark']));
  });
  await run('Alexa: 0.13 choices carry over', async () => {
    await page({ seed: baseline({ alexaTemp: 'amzn1.alexa.endpoint.temp-1', alexaTempName: 'TIMMERFLOTTE', alexaLamp: 'amzn1.alexa.endpoint.lamp-1', alexaLampName: 'Left lamp' }) });
    await current.evaluate(() => localStorage.setItem('cleanframe.alexa.v1', JSON.stringify({ serial: 'X', domain: 'com', site: 'com', refresh: 'Atzr|test', access: 'Atza|test', at: Date.now() })));
    await current.reload(); await ready();
    const s = await stored();
    check('The old sensor and light become a reading and a switch', s.alexaReadings.length === 1 && s.alexaReadings[0].key === 'temp' && s.alexaSwitches[0].id === 'amzn1.alexa.endpoint.lamp-1' && s.alexaTemp === undefined, s);
    await current.waitForFunction(() => document.querySelector('.weather.indoor'));
    check('Home shows them at once', /22.4°/.test(await current.evaluate(() => document.querySelector('.weather.indoor').textContent)) && await current.evaluate(() => !!document.querySelector('[data-action="util.sw0"]')));
  });
  await run('Your picture arrives from a phone', async () => {
    await page(); await group('background');
    let polls = 0;
    current.__relay = { id: 'Ab12Cd34Ef56', image: 'app/assets/wallpapers/golden.jpg', ready: () => ++polls > 1 };
    await act('background.custom');
    const opened = await state();
    check('Opening creates a private channel and shows its QR code', /^framehome-[a-z0-9]{20}$/.test(opened.relayTopic) && opened.view === 'phone' && await current.evaluate(() => /github\.io\/CleanFrame\/send|ntfy\.sh\/framehome-/.test(document.querySelector('.phone-url').textContent)));
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    const after = await state();
    check('The picture becomes the saved photo background', after.bg === 'photo' && after.customAt > 0 && after.relaySince === 'Ab12Cd34Ef56', after);
    await current.waitForTimeout(3500);
    check('An already handled message is not processed again', (await state()).customAt === after.customAt && !(await state()).pending);
    check('Every material is generated on the TV', await current.evaluate(() => ['photo', 'matImg', 'sheetBg'].every(id => { const im = document.getElementById(id); return im && /^blob:/.test(im.src) && im.naturalWidth > 0; })));
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent));
    await nav('ok');
    check('Done returns to Background', (await state()).settingsGroup === 'background');
    await act('background.wallpaper');
    const picker = await current.evaluate(() => ({ view: ShoreQA.state().view, ids: [...document.querySelectorAll('[data-action^="wallpaper.choose."]')].map(e => e.getAttribute('data-action')) }));
    check('Your picture is in the wallpaper list', picker.ids.includes('wallpaper.choose.custom'), picker);
    current.__relay = null;
    await current.reload(); await ready();
    check('The picture is restored after a restart', (await state()).wall === 'custom' && await current.evaluate(() => /^blob:/.test(document.getElementById('photo').src) && document.getElementById('photo').naturalWidth === 1920));
  });
  await run('Your picture arrives after the screen is closed', async () => {
    await page(); await group('background');
    await act('background.custom');
    await current.waitForFunction(() => /Waiting|Várakozás/.test(document.querySelector('.phone-status').textContent));
    await nav('ok');
    check('Closing returns to Background', (await state()).settingsGroup === 'background');
    await act('background.custom');
    check('Reopening still shows the QR code', await current.evaluate(() => { const c = document.querySelector('.phone-qr'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 64) dark++; return dark > 5000; }));
    await nav('ok');
    current.__relay = { id: 'Bg12Cd34Ef56', image: 'app/assets/wallpapers/golden.jpg', ready: () => true };
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    check('The TV keeps listening and applies the picture', (await state()).relaySince === 'Bg12Cd34Ef56');
  });
  await run('Your picture plays a short video', async () => {
    await page(); await group('background');
    current.__relay = { id: 'Vd12Cd34Ef56', image: 'scripts/fixtures/loop.mp4', type: 'video/mp4', name: 'aurora.mp4', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    check('The first frame becomes the photo and glass', await current.evaluate(() => { const photo = document.getElementById('photo'), mat = document.getElementById('matImg'); return /^blob:/.test(photo.src) && photo.naturalWidth === 1920 && /^blob:/.test(mat.src) && mat.naturalWidth > 0; }));
    check('The video waits while a sheet covers Home', await current.evaluate(() => { const v = document.getElementById('photoVideo'); return /^blob:/.test(v.src) && v.paused; }));
    await nav('ok'); await scene('home');
    await current.waitForFunction(() => { const v = document.getElementById('photoVideo'); return !v.paused && v.loop && v.muted && /is-playing/.test(v.className); }, null, { timeout: 10000 });
    check('On Home the video loops muted over the photo', true);
    await scene('settings');
    check('Opening Settings pauses it', await current.evaluate(() => document.getElementById('photoVideo').paused));
    current.__relay = null;
    await current.reload(); await ready();
    await current.waitForFunction(() => { const v = document.getElementById('photoVideo'); return /^blob:/.test(v.src) && !v.paused; }, null, { timeout: 10000 });
    check('The video is restored after a restart', (await state()).wall === 'custom');
    await look({ wall: 'misty' });
    check('Another wallpaper releases the video', await current.evaluate(() => !document.getElementById('photoVideo').getAttribute('src')));
  });
  await run('Your picture uses the cover of a video when the TV cannot read frames', async () => {
    await page(); await group('background');
    // Samsung TVs draw video on a hardware plane: a canvas copy of a frame is black.
    await current.evaluate(() => { const draw = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (source) { if (source instanceof HTMLVideoElement) { this.fillStyle = '#000'; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } return draw.apply(this, arguments); }; });
    current.__relay = { id: 'Cv12Cd34Ef56', image: 'scripts/fixtures/loop-cover.mp4', type: 'video/mp4', name: 'aurora.mp4', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    const red = await current.evaluate(() => { const im = document.getElementById('photo'), c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let r = 0, g = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; } return r > g * 3; });
    check('The embedded cover becomes the photo, not a black frame', red);
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent));
  });
  await run('Your picture keeps neutral glass when a video has no readable still', async () => {
    await page(); await group('background');
    await current.evaluate(() => { const draw = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (source) { if (source instanceof HTMLVideoElement) { this.fillStyle = '#000'; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } return draw.apply(this, arguments); }; });
    current.__relay = { id: 'Ns12Cd34Ef56', image: 'scripts/fixtures/loop.mp4', type: 'video/mp4', name: 'clip.mp4', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    await current.waitForFunction(() => /neutral|semleges/.test(document.querySelector('.phone-status').textContent), null, { timeout: 10000 });
    const lit = await current.evaluate(() => { const im = document.getElementById('matImg'), c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4 * 3); });
    check('The glass is a neutral tint, not black', lit > 8, lit);
  });
  await run('Your picture uses the still the send page puts before a video', async () => {
    await page(); await group('background');
    await current.evaluate(() => { const draw = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (source) { if (source instanceof HTMLVideoElement) { this.fillStyle = '#000'; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } return draw.apply(this, arguments); }; });
    current.__relay = { ready: () => true, messages: [
      { id: 'St12Cd34Ef56', image: 'scripts/fixtures/still-red.jpg', type: 'image/jpeg', name: 'still.jpg', tags: ['frame-home-still'] },
      { id: 'Vs12Cd34Ef56', image: 'scripts/fixtures/loop.mp4', type: 'video/mp4', name: 'clip.mp4' }] };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent)).catch(async e => { throw Error('status: ' + await current.evaluate(() => document.querySelector('.phone-status') && document.querySelector('.phone-status').textContent + ' view=' + ShoreQA.state().view)); });
    const red = await current.evaluate(() => { const im = document.getElementById('photo'), c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let r = 0, g = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; } return r > g * 3; });
    check('The still sent before the video becomes the photo', red);
    check('The still alone does not become the background', (await state()).relaySince === 'Vs12Cd34Ef56');
  });
  await run('Send page prepares photos and videos within 1.9 MB', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const puts = [];
    await phone.route('https://ntfy.sh/**', async route => { const r = route.request(); puts.push({ method: r.method(), url: r.url(), filename: r.headers()['filename'], tags: r.headers()['tags'] || '', size: (r.postDataBuffer() || Buffer.alloc(0)).length, jpeg: (r.postDataBuffer() || Buffer.alloc(2))[0] === 0xff }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    const pageUrl = 'file://' + root + 'docs/send/index.html';
    try {
      await phone.goto(pageUrl);
      check('Without a channel the page explains where to open it', await phone.evaluate(() => document.body.className === 'no-channel'));
      await phone.goto(pageUrl + '#framehome-abcdefghijk234567890'); await phone.reload();
      // A noisy 3000 x 2000 bitmap: about 18 MB raw, well over the limit as a plain JPEG.
      const w = 3000, h = 2000, row = w * 3 + ((4 - w * 3 % 4) % 4), bmp = Buffer.alloc(54 + row * h);
      bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(w, 18); bmp.writeInt32LE(h, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28);
      for (let i = 54; i < bmp.length; i++) bmp[i] = (i * 2654435761 >>> 24) ^ (i >> 7);
      await phone.setInputFiles('#file', { name: 'IMG_0001.bmp', mimeType: 'image/bmp', buffer: bmp });
      await phone.waitForFunction(() => !document.getElementById('send').disabled, null, { timeout: 30000 });
      await phone.click('#send'); await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
      check('A large photo is resized to a JPEG under 1.9 MB', puts.length === 1 && puts[0].method === 'PUT' && puts[0].jpeg && puts[0].size <= 1900000 && /\/framehome-abcdefghijk234567890$/.test(puts[0].url) && puts[0].filename === 'IMG_0001.jpg', puts);
      puts.length = 0;
      await phone.setInputFiles('#file', { name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(2000000) });
      await phone.waitForFunction(() => /cannot open|nem tudja megnyitni/.test(document.getElementById('status').textContent));
      check('A file that is not a playable video is refused before sending', puts.length === 0 && await phone.evaluate(() => document.getElementById('send').disabled));
      await phone.setInputFiles('#file', root + 'scripts/fixtures/loop.mp4');
      await phone.waitForFunction(() => !document.getElementById('send').disabled, null, { timeout: 30000 });
      await phone.click('#send'); await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
      check('A video goes after a tagged still of its first frame', puts.length === 2 && puts[0].tags === 'frame-home-still' && puts[0].jpeg && puts[1].filename === 'loop.mp4' && puts[1].tags === '', puts);
    } finally { await phone.close(); }
  });
  await run('Send page sends a larger video unchanged, in parts', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } });
    const puts = [];
    // A 200 kB part size splits the 483 kB fixture into three parts.
    await phone.addInitScript(() => { window.__frameHomeLimit = 200000; });
    await phone.route('https://ntfy.sh/**', async route => { const r = route.request(); puts.push({ filename: r.headers()['filename'], tags: r.headers()['tags'] || '', title: r.headers()['title'] || '', data: r.postDataBuffer() || Buffer.alloc(0) }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    try {
      await phone.goto('file://' + root + 'docs/send/index.html#framehome-abcdefghijk234567890');
      await phone.setInputFiles('#file', root + 'scripts/fixtures/big.mp4');
      await phone.waitForFunction(() => !document.getElementById('send').disabled, null, { timeout: 30000 });
      check('A video within the total goes in original quality', /original|eredeti/.test(await phone.textContent('#meta')), await phone.textContent('#meta'));
      await phone.click('#send'); await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
      const parts = puts.slice(1), original = readFileSync(root + 'scripts/fixtures/big.mp4');
      check('The still goes first, then three numbered parts', puts.length === 4 && puts[0].tags === 'frame-home-still' && parts.every((x, i) => new RegExp('^frame-home-part,u-[a-z0-9]{10},i-' + i + ',n-3$').test(x.tags) && x.data.length <= 200000 && x.title === 'big.mp4'), puts.map(x => [x.filename, x.tags, x.data.length]));
      check('The parts join back into the original file', Buffer.concat(parts.map(x => x.data)).equals(original));
    } finally { await phone.close(); }
  });
  await run('Send page compresses only videos over the total, at good quality', async () => {
    const phone = await preview.browser.newPage({ viewport: { width: 390, height: 844 } });
    const puts = [];
    // A 400 kB total forces the 483 kB fixture through the encoder; the bitrate floor is lowered to match.
    await phone.addInitScript(() => { window.__frameHomeLimit = 200000; window.__frameHomeTotal = 400000; window.__frameHomeMinRate = 100000; });
    await phone.route('https://ntfy.sh/**', async route => { const r = route.request(); puts.push({ tags: r.headers()['tags'] || '', data: r.postDataBuffer() || Buffer.alloc(0) }); await route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
    try {
      await phone.goto('file://' + root + 'docs/send/index.html#framehome-abcdefghijk234567890');
      await phone.setInputFiles('#file', root + 'scripts/fixtures/big.mp4');
      await phone.waitForFunction(() => !document.getElementById('send').disabled || /cannot|nem|could not/i.test(document.getElementById('status').textContent), null, { timeout: 60000 });
      const metaText = await phone.textContent('#meta');
      check('The page re-encodes at 720p or better', /→.*(720|1080)p/.test(metaText), metaText + ' | ' + await phone.textContent('#status'));
      await phone.click('#send'); await phone.waitForFunction(() => /Sent|Elküldve/.test(document.getElementById('status').textContent));
      const video = Buffer.concat(puts.slice(1).map(x => x.data));
      check('The result is an MP4 within the total', puts[0].tags === 'frame-home-still' && video.slice(4, 8).toString() === 'ftyp' && video.length <= 400000, puts.map(x => [x.tags, x.data.length]));
      await phone.addInitScript(() => { window.__frameHomeMinRate = 50000000; });
      await phone.reload(); await phone.setInputFiles('#file', root + 'scripts/fixtures/big.mp4');
      await phone.waitForFunction(() => /good quality|jó minőségben/.test(document.getElementById('status').textContent), null, { timeout: 30000 });
      check('When the quality floor cannot be kept the video is refused, not degraded', await phone.evaluate(() => document.getElementById('send').disabled));
    } finally { await phone.close(); }
  });
  await run('Your picture joins a video sent in parts', async () => {
    await page(); await group('background');
    await current.evaluate(() => { const draw = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (source) { if (source instanceof HTMLVideoElement) { this.fillStyle = '#000'; this.fillRect(0, 0, this.canvas.width, this.canvas.height); return; } return draw.apply(this, arguments); }; });
    const size = readFileSync(root + 'scripts/fixtures/loop-cover.mp4').length, cut = [0, 15000, 30000, size];
    current.__relay = { ready: () => true, messages: [0, 1, 2].map(i => ({ id: 'Pt' + i + 'aCd34Ef56', image: 'scripts/fixtures/loop-cover.mp4', slice: [cut[i], cut[i + 1]], type: 'application/octet-stream', name: 'abcdefghij-' + i + '.part', title: 'holiday.mp4', tags: ['frame-home-part', 'u-abcdefghij', 'i-' + i, 'n-3'] })) };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    await current.waitForFunction(() => /Done|Kész/.test(document.querySelector('.phone-status').textContent));
    const red = await current.evaluate(() => { const im = document.getElementById('photo'), c = document.createElement('canvas'); c.width = 16; c.height = 9; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let r = 0, g = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; } return r > g * 3; });
    check('The joined file is the original video with its cover', red && (await state()).relaySince === 'Pt2aCd34Ef56');
    await nav('ok'); await scene('home');
    await current.waitForFunction(() => { const v = document.getElementById('photoVideo'); return !v.paused && /is-playing/.test(v.className); }, null, { timeout: 10000 });
    check('The joined video plays on Home', true);
  });
  await run('Your picture survives slow or failing storage at power-on', async () => {
    await page(); await group('background');
    current.__relay = { id: 'Sl12Cd34Ef56', image: 'app/assets/wallpapers/golden.jpg', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    current.__relay = null;
    const savedWall = () => current.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.home.v1')).look.wall);
    // Power-on with storage answering only after 9 s: Home starts on borrowed files, and a write
    // made meanwhile (a launched app, a changed setting) must not replace the saved choice.
    await current.addInitScript(() => { let v; Object.defineProperty(window, 'FrameCustomWallpaper', { configurable: true, get() { return v; }, set(x) { const load = x.load; x.load = cb => setTimeout(() => load(cb), 9000); v = x; } }); });
    await current.reload();
    await current.waitForFunction(() => window.ShoreQA && ShoreQA.ready && ShoreQA.ready(), null, { timeout: 15000 });
    check('Home starts on the first wallpaper while storage is slow', await current.evaluate(() => /wallpapers\//.test(document.getElementById('photo').src)) && (await state()).wall === 'custom');
    await scene('settings'); await act('settings.group.region'); await act('choice.date.on');
    check('A write while waiting keeps the saved picture', await savedWall() === 'custom', await savedWall());
    await current.waitForFunction(() => /^blob:/.test(document.getElementById('photo').src), null, { timeout: 20000 });
    check('The picture comes back once storage answers', (await state()).wall === 'custom' && await savedWall() === 'custom');
    // Storage that errors twice before answering.
    await current.addInitScript(() => { let v, n = 0; Object.defineProperty(window, 'FrameCustomWallpaper', { configurable: true, get() { return v; }, set(x) { const load = x.load; x.load = cb => (++n <= 2 ? setTimeout(() => cb(null, true), 50) : load(cb)); v = x; } }); });
    await current.reload();
    await current.waitForFunction(() => window.ShoreQA && /^blob:/.test(document.getElementById('photo').src), null, { timeout: 30000 });
    check('Failing storage is retried, not treated as a lost picture', (await state()).wall === 'custom' && await savedWall() === 'custom');
  });
  await run('Your picture that is really gone says so', async () => {
    await page(); await group('background');
    current.__relay = { id: 'Gn12Cd34Ef56', image: 'app/assets/wallpapers/golden.jpg', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => ShoreQA.state().wall === 'custom' && ShoreQA.ready(), null, { timeout: 30000 });
    current.__relay = null;
    await current.evaluate(() => new Promise(done => { const r = indexedDB.open('framehome', 1); r.onsuccess = () => { const tx = r.result.transaction('files', 'readwrite'); tx.objectStore('files').clear(); tx.oncomplete = () => { r.result.close(); done(); }; }; }));
    await current.reload(); await ready();
    const after = await state();
    check('A missing picture switches to the first wallpaper and is saved that way', after.wall !== 'custom' && !after.customAt, after.wall);
    await group('background'); await act('background.custom');
    await current.waitForFunction(() => /no longer|már nem/.test(document.querySelector('.phone-status').textContent), null, { timeout: 10000 });
    check('The Your picture screen asks to send it again', true);
  });
  await run('Your picture ignores files that are not pictures', async () => {
    await page(); await group('background');
    current.__relay = { id: 'Zz98Yy76Xx54', image: 'app/assets/wallpapers/golden.jpg', type: 'application/pdf', name: 'tickets.pdf', ready: () => true };
    await act('background.custom');
    await current.waitForFunction(() => /picture|kép/.test(document.querySelector('.phone-status').textContent) && ShoreQA.state().relaySince === 'Zz98Yy76Xx54');
    check('A PDF leaves the background unchanged', (await state()).wall !== 'custom' && !(await state()).customAt);
  });
  await run('Settings focus never changes the applied Home', async () => {
    await page();
    for (const name of ['background', 'layout', 'typography', 'focus', 'region']) {
      await group(name); const before = await settingsSnapshot();
      const visited = new Set();
      for (const direction of ['right', 'right', 'down', 'left', 'left', 'down', 'right', 'right', 'down', 'left', 'up', 'up', 'up', 'right']) {
        await nav(direction); visited.add((await state()).focusAction);
        const after = await settingsSnapshot();
        if (!same(after, before)) throw Error(name + ' navigation changed committed state, Home preview or storage: ' + JSON.stringify({ before, after }));
        if ((await call('where')).focusCount !== 1) throw Error(name + ' navigation did not keep one focus');
      }
      check(name + ' arrows browse choices without preview or storage writes', visited.size > 1, [...visited]);
      const firstRadio = (await radios())[0];
      if (firstRadio) {
        await current.locator('[data-action="' + firstRadio.action + '"]').dispatchEvent('mouseover');
        check(name + ' pointer hover does not apply a choice', same(await settingsSnapshot(), before));
      }
      await nav('back');
      check(name + ' Back cancels the unconfirmed choice', same(await settingsSnapshot(), before) && (await state()).focusAction === 'settings.group.' + (name === 'focus' ? 'typography' : name));
    }
    check('Browsing Settings does not launch a native app', (await current.evaluate(() => __tv.calls.length)) === 0);
    await group('background'); await act('background.rotation'); const before = await settingsSnapshot();
    await nav('down', 'down', 'up', 'right', 'left');
    check('Rotation arrows do not save a mode', same(await settingsSnapshot(), before));
    await nav('back'); check('Unconfirmed Rotation choice is cancelled', same(await settingsSnapshot(), before) && (await state()).settingsGroup === 'background');
  });
  await run('Settings on-screen Back preserves choice focus', async () => {
    await page(); await group('layout'); const before = await settingsSnapshot();
    const candidate = await unselectedChoice();
    await act('settings.back');
    check('On-screen Back returns to the matching overview category', (await state()).view === 'settings' && (await state()).focusAction === 'settings.group.layout');
    check('On-screen Back keeps unconfirmed choice unapplied', same(await settingsSnapshot(), before));
    await act('settings.group.layout');
    check('Reopening restores the last real setting after on-screen Back', (await state()).focusAction === candidate.select, { expected: candidate.select, actual: (await state()).focusAction });
    await nav('back'); await act('settings.group.layout');
    check('Physical Back also preserves the last real setting', (await state()).focusAction === candidate.select);
  });
  await run('Settings OK applies explicit choices atomically', async () => {
    await page();
    const specs = [
      ['background', 'bg', ['dark', 'photo']],
      ['layout', 'apps', ['icons', 'text', 'both']],
      ['layout', 'controls', ['text', 'both', 'icons']],
      ['typography', 'font', (await state()).fonts.available],
      ['focus', 'focus', ['type', 'glass']],
      ['focus', 'material', ['frost', 'tint', 'soft']]
    ];
    for (const [name, axis, values] of specs) {
      await group(name);
      const selected = await settingsSnapshot(); await choice(axis, selected.committed[axis]); await ready();
      check(axis + ' OK on applied choice does not write again', same(await settingsSnapshot(), selected));
      for (const value of values) {
        const before = await settingsSnapshot(); await choice(axis, value); await ready();
        const after = await settingsSnapshot(), rows = await radios();
        const expectedWrites = before.writes + (before.committed[axis] === value ? 0 : 1);
        const untouched = { ...after.committed, [axis]: before.committed[axis] };
        const prefix = { bg: 'bg', layout: 'l', apps: 'a', controls: 'u', focus: 'f', material: 'm', font: 'font' }[axis];
        const shown = !Object.hasOwn(after.shown, axis) || after.shown[axis] === value;
        check(axis + ' OK applies ' + value + ' once', after.committed[axis] === value && shown && after.rendered.includes(prefix + '-' + value) && same(untouched, before.committed) && expectedWrites === after.writes && after.storageAttempts - before.storageAttempts === expectedWrites - before.writes && rows.some(r => r.action === 'choice.' + axis + '.' + value && r.checked === 'true'), { before, after, rows });
      }
      const applied = await settingsSnapshot(); await nav('back');
      check(axis + ' applied choice survives Back', same(await settingsSnapshot(), applied) && (await state()).focusAction === 'settings.group.' + (name === 'focus' ? 'typography' : name));
    }
    await group('background'); await act('background.rotation');
    const selected = await settingsSnapshot(); await act('rotation.' + selected.committed.mode);
    check('Rotation OK on applied mode does not write again', same(await settingsSnapshot(), selected));
    for (const value of ['open', '5', '15', '60', 'fixed']) {
      const before = await settingsSnapshot(); await act('rotation.' + value);
      check('Rotation OK applies ' + value + ' once', (await state()).mode === value && (await stored()).mode === value && (await state()).writes === before.writes + 1 && (await radios()).some(r => r.action === 'rotation.' + value && r.checked === 'true'));
    }
    await group('layout'); const before = await settingsSnapshot(), candidate = await unselectedChoice();
    const [, axis, value] = candidate.action.split('.');
    await current.keyboard.down('Enter'); await current.keyboard.down('Enter'); await ready();
    check('Held physical OK applies the focused choice once', (await state()).committed[axis] === value && (await state()).writes === before.writes + 1);
    await current.keyboard.up('Enter');
    await current.keyboard.down('Escape'); await current.keyboard.down('Escape');
    check('Held physical Back closes one settings layer', (await state()).view === 'settings' && (await state()).focusAction === 'settings.group.layout');
    await current.keyboard.up('Escape');
  });
  await run('Settings inactive Material retains its choice', async () => {
    await page(); await look({ material: 'tint' });
    for (const patch of [{ bg: 'dark' }]) {
      await look(patch); await group('focus'); const before = await settingsSnapshot();
      const materials = (await radios()).filter(r => r.action.startsWith('choice.material.'));
      check('Material stays visible but inactive for ' + JSON.stringify(patch), materials.length === 3 && materials.every(r => r.disabled) && materials.some(r => r.action === 'choice.material.tint' && r.checked === 'true'), materials);
      const focusBefore = (await state()).focusAction;
      await current.locator('[data-action="choice.material.frost"]').dispatchEvent('click');
      check('Inactive Material ignores pointer focus and application', same(await settingsSnapshot(), before) && (await state()).focusAction === focusBefore);
      await walkEnabledChoices();
      check('Remote navigation skips inactive Material', same(await settingsSnapshot(), before));
      const reason = await current.locator('.set-note:visible').allTextContents();
      check('Inactive Material has a visible explanation', reason.some(text => /material/i.test(text) && text.length > 20), reason);
    }
    await look({ bg: 'photo', layout: 'dock', focus: 'glass' }); await group('focus');
    const materials = (await radios()).filter(r => r.action.startsWith('choice.material.'));
    check('Applicable Material restores the remembered selection', materials.every(r => !r.disabled) && materials.some(r => r.action === 'choice.material.tint' && r.checked === 'true'));
  });
  await run('Settings inactive photo tools retain wallpaper preferences', async () => {
    await page();
    for (const bg of ['dark']) {
      await look({ bg }); await group('background'); const before = await settingsSnapshot();
      for (const action of ['background.wallpaper', 'background.rotation']) {
        check(bg + ' marks ' + action + ' inactive', await current.locator('[data-action="' + action + '"]').getAttribute('aria-disabled') === 'true');
        const focusBefore = (await state()).focusAction;
        await current.locator('[data-action="' + action + '"]').click({ force: true });
        check('Inactive ' + action + ' ignores pointer focus and keeps preferences', same(await settingsSnapshot(), before) && (await state()).settingsGroup === 'background' && (await state()).focusAction === focusBefore);
      }
      await walkEnabledChoices();
      check(bg + ' remote navigation skips inactive photo tools', same(await settingsSnapshot(), before));
      const reason = await current.locator('.set-note:visible').allTextContents();
      check(bg + ' explains how to enable photo tools', reason.some(text => /photo/i.test(text) && /wallpaper|rotation/i.test(text)), reason);
    }
  });
  await run('Settings normalises remembered inactive focus', async () => {
    await page(); await group('focus'); await choice('material', 'tint'); await ready();
    await nav('back'); await act('settings.group.background'); await choice('bg', 'dark'); await ready();
    await nav('back'); await act('settings.group.typography');
    const focus = (await state()).focusAction;
    check('Inactive remembered Material returns to an enabled setting on the Style page', /^select\./.test(focus) && focus !== 'select.material', focus);
    check('Changing Background preserves remembered Material', (await state()).look.material === 'tint');
    await look({ bg: 'photo' }); await group('background'); await act('background.rotation'); await act('rotation.fixed');
    await look({ bg: 'dark' }); const before = await settingsSnapshot();
    check('All-inactive Rotation restores its enabled Back action', (await state()).focusAction === 'settings.back');
    const visited = await walkEnabledChoices();
    check('All-inactive Rotation traps focus on its enabled Back action', visited.every(a => a === 'settings.back') && same(await settingsSnapshot(), before), visited);
    await current.locator('[data-action="rotation.5"]').dispatchEvent('click');
    check('Inactive Rotation ignores pointer clicks', (await state()).focusAction === 'settings.back' && same(await settingsSnapshot(), before));
    await nav('back');
    const returned = (await state()).focusAction;
    check('Rotation Back skips its now-inactive Background row', (await state()).settingsGroup === 'background' && returned === 'select.bg', returned);
  });
  await run('Settings Back cancels pending assets and late callbacks', async () => {
    await page(); await group('focus'); const before = await settingsSnapshot();
    const held = [], pattern = '**/*-field-frost.jpg';
    let releaseImages;
    const blocked = new Promise(resolve => { releaseImages = resolve; });
    await current.route(pattern, async route => { held.push(route.request().url()); await blocked; await route.continue(); });
    try {
      await choice('material', 'frost'); await current.waitForFunction(() => !!ShoreQA.state().pending);
      check('Pending choice keeps the committed Home and storage', same(await settingsSnapshot(), before));
      await nav('back'); await ready();
      check('Back cancels pending choice and restores category focus', same(await settingsSnapshot(), before) && (await state()).view === 'settings' && (await state()).focusAction === 'settings.group.typography');
      releaseImages();
      await current.waitForLoadState('networkidle');
      check('Late image completion cannot commit a cancelled choice', held.length > 0 && same(await settingsSnapshot(), before) && !(await state()).pending);
    } finally { releaseImages(); await current.unroute(pattern); }
  });
  await run('Settings Back cancels a delayed font choice', async () => {
    await page(); await group('typography'); const before = await settingsSnapshot();
    const held = [], pattern = '**/fonts/newsreader/*';
    let releaseFont;
    const blocked = new Promise(resolve => { releaseFont = resolve; });
    await current.route(pattern, async route => { held.push(route.request().url()); await blocked; await route.continue(); });
    try {
      await choice('font', 'newsreader'); await current.waitForFunction(() => !!ShoreQA.state().pending);
      check('Loading a font keeps applied typography and its checked choice', same(await settingsSnapshot(), before) && (await radios()).some(r => r.action === 'choice.font.manrope' && r.checked === 'true'));
      await nav('back'); await ready();
      check('Back cancels the font choice and restores Typography focus', same(await settingsSnapshot(), before) && (await state()).focusAction === 'settings.group.typography');
      releaseFont(); await current.waitForLoadState('networkidle');
      check('Late font completion cannot apply the cancelled choice', held.length > 0 && same(await settingsSnapshot(), before) && !(await state()).pending);
      await group('typography'); await choice('font', 'newsreader'); await ready();
      check('Cancelled font remains available for a fresh explicit apply', (await state()).look.font === 'newsreader' && (await state()).shown.font === 'newsreader' && (await state()).writes === before.writes + 1);
    } finally { releaseFont(); await current.unroute(pattern); }
  });
  await run('Settings choice failure and explicit retry', async () => {
    await page(); await group('focus'); const original = await settingsSnapshot();
    current.__expectedFailures.push('-field-frost.jpg');
    await current.route('**/*-field-frost.jpg', route => route.abort('failed'));
    await choice('material', 'frost'); await current.waitForFunction(() => !ShoreQA.state().pending);
    check('Failed image keeps the applied radio and Home', same(await settingsSnapshot(), original) && (await radios()).some(r => r.action === 'choice.material.soft' && r.checked === 'true'));
    check('Failed explicit choice exposes Retry', (await call('actions')).includes('settings.retry'));
    await current.unroute('**/*-field-frost.jpg'); await act('settings.retry'); await ready();
    check('Retry applies the same failed choice', (await state()).look.material === 'frost' && (await state()).shown.material === 'frost' && (await state()).writes === original.writes + 1);
    await group('background'); const before = await settingsSnapshot();
    await current.evaluate(() => { __failWrites = true; }); await choice('bg', 'dark');
    await current.waitForFunction(() => !ShoreQA.state().pending);
    const failed = await settingsSnapshot();
    check('Failed choice write keeps the committed radio and preview', same(failed.committed, before.committed) && same(failed.shown, before.shown) && failed.stored === before.stored && failed.writes === before.writes && (await radios()).some(r => r.action === 'choice.bg.photo' && r.checked === 'true'));
    await current.evaluate(() => { __failWrites = false; }); await act('settings.retry'); await ready();
    check('Storage Retry applies once through the explicit choice', (await state()).look.bg === 'dark' && (await state()).shown.bg === 'dark' && (await state()).writes === before.writes + 1);
  });
  await run('Settings choices fit both target viewports', async () => {
    await page();
    for (const width of [1920, 1280]) {
      await current.setViewportSize({ width, height: width * 9 / 16 });
      await current.waitForFunction(w => Math.abs(document.getElementById('stage').getBoundingClientRect().width - w) < 1, width);
      for (const name of ['background', 'layout', 'typography', 'focus', 'region', 'rotation']) {
        await group(name === 'rotation' ? 'background' : name);
        if (name === 'rotation') await act('background.rotation');
        const geometry = await current.evaluate(() => {
          const stage = document.getElementById('stage').getBoundingClientRect();
          const actions = ShoreQA.actions();
          return [...document.querySelectorAll('#stage [data-action]')].filter(e => actions.includes(e.getAttribute('data-action')) && e.getClientRects().length).map(e => {
            const r = e.getBoundingClientRect();
            const parts = [...e.querySelectorAll('.setting-name, .setting-tick svg')].map(part => part.getBoundingClientRect());
            const partsFit = parts.every(p => p.x >= r.x - 1 && p.y >= r.y - 1 && p.right <= r.right + 1 && p.bottom <= r.bottom + 1);
            const name = e.querySelector('.setting-name'), tick = e.querySelector('.setting-tick svg');
            const noOverlap = !name || !tick || name.getBoundingClientRect().right <= tick.getBoundingClientRect().left + 1;
            return { action: e.getAttribute('data-action'), inside: r.x >= stage.x - 1 && r.y >= stage.y - 1 && r.right <= stage.right + 1 && r.bottom <= stage.bottom + 1, fits: e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1 && partsFit && noOverlap, width: r.width, height: r.height };
          });
        });
        check(name + ' choices fit ' + width + ' without clipping', geometry.length > 0 && geometry.every(g => g.inside && g.fits) && (await call('where')).focusCount === 1, geometry);
        await current.screenshot({ path: out + 'settings-' + name + '-' + width + '.jpg', quality: 90 });
      }
    }
    check('Settings retains pre-rendered materials without live blur', (await noLiveFilters()).length === 0, await noLiveFilters());
  });
  await run('Wallpaper failure, preview cancellation and lazy loading', async () => {
    await page();
    const resources = await current.evaluate(() => performance.getEntriesByType('resource').map(r => r.name));
    check('No wallpaper thumbnails loaded at startup', !resources.some(u => /-thumb\./.test(u)), resources.filter(u => /thumb/.test(u)));
    await wallpaper();
    const original = (await stored()).wallpaper;
    await nav('down'); await wallpaperSettled(walls[1].id);
    check('Preview leaves saved photo unchanged', (await stored()).wallpaper === original);
    await nav('back'); await ready(); check('Back restores committed photo', (await state()).shown.wall === original);
    check('Wallpaper Back returns to its Background row', (await state()).settingsGroup === 'background' && (await state()).focusAction === 'background.wallpaper');
    await scene('home'); const target = walls.find(w => w.id !== original && w.id !== walls[1].id).id;
    current.__expectedFailures.push('/' + target + '-');
    await current.route('**/*' + target + '-*.jpg', route => route.abort('failed'));
    const before = await stored(); await call('look', { wall: target });
    await current.waitForFunction(() => !ShoreQA.state().pending, null, { timeout: 15000 });
    check('Failed load keeps saved and displayed photo', same(await stored(), before) && (await state()).shown.wall === original);
    await current.unroute('**/*' + target + '-*.jpg'); await look({ wall: target });
    check('Material can recover after failure', (await state()).shown.wall === target);
  });
  await run('Wallpaper child keeps the Settings frame at both sizes', async () => {
    await page();
    for (const width of [1920, 1280]) for (const layout of ['dock']) {
      await scene('home'); await look({ layout });
      await current.setViewportSize({ width, height: width * 9 / 16 });
      await current.waitForFunction(w => Math.abs(document.getElementById('stage').getBoundingClientRect().width - w) < 1, width);
      await group('background'); const frame = await previewFrame(), before = await wallpaperSaved();
      await act('background.wallpaper');
      await current.waitForFunction(() => ShoreQA.state().view === 'wallpaper');
      const names = await current.locator('.wallpaper-choice .setting-name').allTextContents();
      check(layout + ' Wallpaper shows all fifteen named choices at ' + width, same(names, walls.map(w => w.name)), names);
      check('Wallpaper entry keeps the existing Home frame ' + layout + '/' + width, same(await previewFrame(), frame));
      const first = await wallpaperListGeometry();
      check('Wallpaper list shows about six rows with contained labels ' + layout + '/' + width, first.fullyVisible.length >= 5 && first.fullyVisible.length <= 6 && first.partlyVisible.length <= 7 && first.clippedParts.length === 0 && first.fullyVisible.includes(first.focus) && (await call('where')).focusCount === 1, first);
      await nav('down', 'down'); await wallpaperSettled(walls[2].id);
      check('Browsing preserves saved photo and Settings backdrop ' + layout + '/' + width, same(await wallpaperSaved(), before));
      check('Browsing stays in the same right Home frame ' + layout + '/' + width, same(await previewFrame(), frame));
      check('Applied tick stays separate from preview focus ' + layout + '/' + width, same(await wallpaperApplied(), ['wallpaper.choose.' + before.committed.wall]) && (await state()).focusAction === 'wallpaper.choose.' + walls[2].id && (await state()).shown.wall === walls[2].id && (await call('where')).focusCount === 1);
      await current.screenshot({ path: out + 'wallpaper-' + layout + '-' + width + '.jpg', quality: 90 });
      await nav('back'); await ready();
      check('Wallpaper Back restores its Background row ' + layout + '/' + width, (await state()).settingsGroup === 'background' && (await state()).focusAction === 'background.wallpaper' && (await state()).shown.wall === before.committed.wall && same(await previewFrame(), frame));
    }
  });
  await run('Wallpaper applies in place and Back keeps the latest applied photo', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    check('Applied wallpaper omits the redundant Apply hint', !/apply.*photo/i.test(await current.locator('#appearanceDesc').innerText()));
    await nav('down'); await wallpaperSettled(walls[1].id);
    check('A browsed photo is not saved by focus', same(await wallpaperSaved(), before));
    check('Unsaved preview explains the OK action', /apply.*photo/i.test(await current.locator('#appearanceDesc').innerText()));
    await nav('ok'); await ready();
    const applied = await wallpaperSaved();
    check('OK applies once while staying inside Wallpaper', (await state()).view === 'wallpaper' && applied.committed.wall === walls[1].id && applied.writes === before.writes + 1 && applied.attempts === before.attempts + 1 && same(await wallpaperApplied(), ['wallpaper.choose.' + walls[1].id]));
    check('Successful apply clears its redundant Apply hint', !/apply.*photo/i.test(await current.locator('#appearanceDesc').innerText()));
    check('Applied photo updates the committed Settings backdrop', applied.backdrop.src.includes('/' + walls[1].id + '-panel.jpg'));
    await nav('ok'); await current.keyboard.down('Enter'); await current.keyboard.down('Enter'); await current.keyboard.up('Enter');
    check('Repeated OK on the applied photo is a no-op', same(await wallpaperSaved(), applied));
    await nav('down'); await wallpaperSettled(walls[2].id); await nav('back'); await ready();
    check('Back after apply restores the latest applied photo', (await state()).shown.wall === walls[1].id && same(await wallpaperSaved(), applied) && (await state()).focusAction === 'background.wallpaper');
    await act('background.wallpaper');
    check('Reopening starts at the applied photo', (await state()).focusAction === 'wallpaper.choose.' + walls[1].id && (await state()).wallpaperPicker.candidate === walls[1].id);
    await current.locator('[data-action="wallpaper.choose.' + walls[3].id + '"]').hover();
    check('Pointer hover does not apply or preview another photo', same(await wallpaperSaved(), applied) && (await state()).shown.wall === walls[1].id);
    await current.locator('[data-action="wallpaper.choose.' + walls[3].id + '"]').click(); await ready();
    check('A pointer row click applies that photo once', (await state()).committed.wall === walls[3].id && (await state()).writes === applied.writes + 1 && (await state()).view === 'wallpaper');
    await act('wallpaper.back'); await ready();
    check('On-screen Wallpaper Back restores Background focus', (await state()).settingsGroup === 'background' && (await state()).focusAction === 'background.wallpaper' && (await state()).shown.wall === walls[3].id);
  });
  await run('Wallpaper navigation is bounded and scrolls the catalogue', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    await nav('up');
    check('Up from the first wallpaper reaches Back without wrapping', (await state()).focusAction === 'wallpaper.back' && (await state()).shown.wall === walls[0].id);
    check('Back still shows its return hint', /background|return/i.test(await current.locator('#appearanceDesc').innerText()));
    await nav('down');
    check('Down from Back restores the current candidate', (await state()).focusAction === 'wallpaper.choose.' + walls[0].id);
    await nav(...Array(walls.length - 1).fill('down')); await wallpaperSettled(walls.at(-1).id); await wallpaperRowVisible(walls.at(-1).id);
    const end = await wallpaperListGeometry();
    check('Last wallpaper scrolls fully into view', end.fullyVisible.includes('wallpaper.choose.' + walls.at(-1).id) && end.top > 0 && end.clippedParts.length === 0, end);
    await nav('down', 'down');
    check('Down at the catalogue end does not wrap', (await state()).focusAction === 'wallpaper.choose.' + walls.at(-1).id && same(await wallpaperSaved(), before));
    await nav('left'); check('Left from a scrolled row reaches Back', (await state()).focusAction === 'wallpaper.back');
    await nav('right'); check('Right from Back restores the scrolled candidate', (await state()).focusAction === 'wallpaper.choose.' + walls.at(-1).id);
    const top = (await state()).wallpaperPicker.top;
    await nav(...Array(walls.length - 1 - top).fill('up')); await wallpaperSettled(walls[top].id);
    await nav('up'); await wallpaperSettled(walls[top - 1].id);
    check('Up from a scrolled top row continues the catalogue', (await state()).focusAction === 'wallpaper.choose.' + walls[top - 1].id && (await state()).view === 'wallpaper');
    await nav(...Array(top - 1).fill('up')); await wallpaperSettled(walls[0].id); await wallpaperRowVisible(walls[0].id);
    const start = await wallpaperListGeometry();
    check('Returning to the first wallpaper resets scrolling', start.top === 0 && start.fullyVisible.includes('wallpaper.choose.' + walls[0].id), start);
    await nav('up', 'up');
    check('Repeated Up stops at Back with no preference writes', (await state()).focusAction === 'wallpaper.back' && same(await wallpaperSaved(), before));
  });
  await run('Wallpaper rapid browsing debounces work and OK is never lost', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    const immediate = await current.evaluate(() => {
      const at = performance.now(); ShoreQA.nav('down', 'down', 'down');
      return { at, action: ShoreQA.state().focusAction, shown: ShoreQA.state().shown.wall };
    });
    check('Rapid browsing updates row focus before loading the preview', immediate.action === 'wallpaper.choose.' + walls[3].id && immediate.shown === walls[0].id, immediate);
    await wallpaperSettled(walls[3].id);
    const resources = await current.evaluate(() => performance.getEntriesByType('resource').map(r => ({ name: r.name, start: r.startTime })));
    const latest = resources.find(r => r.name.endsWith('/wallpapers/' + walls[3].id + '.jpg'));
    check('Preview work waits for focus to settle', latest && latest.start - immediate.at >= 100, { delay: latest && latest.start - immediate.at });
    check('Fast skipped rows do not load their full wallpaper bundles', !resources.some(r => [walls[1].id, walls[2].id].some(id => r.name.endsWith('/wallpapers/' + id + '.jpg') || r.name.includes('/materials/' + id + '-'))));
    check('Debounced preview never saves from focus', same(await wallpaperSaved(), before));
    await nav('down', 'ok');
    await current.waitForFunction(id => ShoreQA.state().committed.wall === id && !ShoreQA.state().pending, walls[4].id);
    check('OK during focus debounce applies the current candidate once', (await state()).writes === before.writes + 1 && (await state()).shown.wall === walls[4].id && (await state()).view === 'wallpaper');
  });
  await run('Wallpaper newer previews cancel older queued applies', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    const first = walls[1].id, latest = walls[2].id, pattern = '**/wallpapers/' + first + '.jpg', held = [];
    let release;
    const blocked = new Promise(resolve => { release = resolve; });
    await current.route(pattern, async route => { held.push(route.request().url()); await blocked; await route.continue(); });
    try {
      await nav('down'); await current.waitForFunction(id => ShoreQA.state().pending && ShoreQA.state().pending.target.wall === id, first);
      await nav('ok'); check('OK while loading records one explicit apply request', !!(await state()).wallpaperPicker.applyPending && same(await wallpaperSaved(), before));
      await nav('down'); await wallpaperSettled(latest);
      check('Browsing away cancels the queued apply', !(await state()).wallpaperPicker.applyPending && same(await wallpaperSaved(), before));
      check('Latest preview installs a matching photo and material bundle', Object.values(await wallpaperBundle()).every(src => src.includes('/' + latest)), await wallpaperBundle());
      release(); await current.waitForLoadState('networkidle');
      check('Older completion cannot overwrite or apply the latest preview', held.length > 0 && (await state()).shown.wall === latest && Object.values(await wallpaperBundle()).every(src => src.includes('/' + latest)) && same(await wallpaperSaved(), before));
      await nav('back'); await ready();
      check('Back restores the complete committed bundle after rapid browsing', Object.values(await wallpaperBundle()).every(src => src.includes('/' + before.committed.wall)));
    } finally { release(); await current.unroute(pattern); }
  });
  await run('Wallpaper Back cancels loading and queued applies', async () => {
    await page(); await wallpaper();
    await current.locator('[data-action="wallpaper.choose.' + walls[1].id + '"]').click(); await ready();
    const applied = await wallpaperSaved();
    for (const [index, back] of [[2, 'remote'], [3, 'pointer']]) {
      if ((await state()).view !== 'wallpaper') await act('background.wallpaper');
      const target = walls[index].id, pattern = '**/wallpapers/' + target + '.jpg', held = [];
      let release;
      const blocked = new Promise(resolve => { release = resolve; });
      await current.route(pattern, async route => { held.push(route.request().url()); await blocked; await route.continue(); });
      try {
        await act('wallpaper.choose.' + target);
        await current.waitForFunction(() => !!ShoreQA.state().pending && !!ShoreQA.state().wallpaperPicker.applyPending);
        if (back === 'remote') await nav('back'); else await current.locator('[data-action="wallpaper.back"]').click();
        await ready();
        check(back + ' Back cancels pending apply and returns to Wallpaper row', (await state()).focusAction === 'background.wallpaper' && (await state()).shown.wall === applied.committed.wall && same(await wallpaperSaved(), applied));
        release(); await current.waitForLoadState('networkidle');
        check(back + ' Back ignores late completion and keeps latest applied photo', held.length > 0 && (await state()).shown.wall === applied.committed.wall && same(await wallpaperSaved(), applied));
      } finally { release(); await current.unroute(pattern); }
    }
  });
  await run('Wallpaper preview failure restores committed photo and retries preview only', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    await nav('down'); await wallpaperSettled(walls[1].id);
    const target = walls[2].id, pattern = '**/wallpapers/' + target + '.jpg';
    current.__expectedFailures.push('/wallpapers/' + target + '.jpg');
    await current.route(pattern, route => route.abort('failed'));
    await nav('down'); await current.waitForFunction(() => ShoreQA.actions().includes('wallpaper.retry'));
    check('Failed browse restores the committed frame rather than another unsaved preview', (await state()).shown.wall === before.committed.wall && same(await wallpaperSaved(), before) && same(await wallpaperApplied(), ['wallpaper.choose.' + before.committed.wall]));
    check('Failed candidate remains identified for retry', (await state()).wallpaperPicker.candidate === target && /couldn.t|failed|try again/i.test(await current.locator('#appearance').innerText()));
    await current.unroute(pattern); await act('wallpaper.retry'); await wallpaperSettled(target);
    check('Retrying a failed browse does not authorise a save', same(await wallpaperSaved(), before) && !(await state()).wallpaperPicker.applyPending);
    check('Successful preview Retry returns focus to its candidate', (await state()).focusAction === 'wallpaper.choose.' + target);
    await nav('ok'); await ready();
    check('Explicit OK can apply the recovered preview', (await state()).committed.wall === target && (await state()).writes === before.writes + 1);
  });
  await run('Wallpaper explicit apply and storage failures preserve applied state', async () => {
    await page(); await wallpaper(); const before = await wallpaperSaved();
    const target = walls[2].id, pattern = '**/wallpapers/' + target + '.jpg';
    current.__expectedFailures.push('/wallpapers/' + target + '.jpg');
    await current.route(pattern, route => route.abort('failed'));
    await act('wallpaper.choose.' + target); await current.waitForFunction(() => ShoreQA.actions().includes('wallpaper.retry'));
    check('Failed explicit apply changes no committed photo, tick or storage', same(await wallpaperSaved(), before) && same(await wallpaperApplied(), ['wallpaper.choose.' + before.committed.wall]));
    await current.unroute(pattern); await act('wallpaper.retry'); await ready();
    check('Retry preserves explicit apply intent and stays in the picker', (await state()).committed.wall === target && (await state()).writes === before.writes + 1 && (await state()).view === 'wallpaper');
    const applied = await wallpaperSaved(), requests = [];
    current.on('request', request => { if (request.url().endsWith('/wallpapers/' + walls[3].id + '.jpg') || request.url().includes('/materials/' + walls[3].id + '-')) requests.push(request.url()); });
    await nav('down'); await wallpaperSettled(walls[3].id);
    const loadedRequests = requests.length;
    await current.evaluate(() => { __failWrites = true; }); await nav('ok');
    await current.waitForFunction(() => ShoreQA.actions().includes('wallpaper.retry'));
    const failed = await wallpaperSaved();
    check('Failed wallpaper save preserves applied photo, tick and backdrop', failed.stored === applied.stored && same(failed.committed, applied.committed) && same(failed.backdrop, applied.backdrop) && failed.writes === applied.writes && same(await wallpaperApplied(), ['wallpaper.choose.' + target]));
    check('Storage failure restores the committed frame and names the failed candidate', (await state()).shown.wall === target && Object.values(await wallpaperBundle()).every(src => src.includes('/' + target)) && (await state()).wallpaperPicker.candidate === walls[3].id && (await current.locator('#appearance').innerText()).includes(walls[3].name));
    await current.evaluate(() => { __failWrites = false; }); await act('wallpaper.retry'); await ready();
    check('Storage Retry applies the candidate exactly once', (await state()).committed.wall === walls[3].id && (await state()).writes === applied.writes + 1 && (await state()).view === 'wallpaper');
    check('Storage Retry reuses the already-loaded wallpaper bundle', loadedRequests > 0 && requests.length === loadedRequests, requests);
  });
  await run('Wallpaper thumbnails fail without breaking the list or full photo', async () => {
    await page(); const target = walls[5], pattern = '**/wallpapers/' + target.id + '-thumb.jpg';
    current.__expectedFailures.push('/wallpapers/' + target.id + '-thumb.jpg');
    await current.route(pattern, route => route.abort('failed'));
    await wallpaper();
    await current.waitForFunction(id => {
      const slot = document.querySelector('[data-action="wallpaper.choose.' + id + '"] .wallpaper-thumb');
      return slot && slot.classList.contains('is-missing');
    }, target.id);
    await nav(...Array(5).fill('down')); await wallpaperSettled(target.id);
    const fallback = await current.evaluate(id => {
      const row = document.querySelector('[data-action="wallpaper.choose.' + id + '"]'), slot = row.querySelector('.wallpaper-thumb'), img = slot.querySelector('img');
      const r = row.getBoundingClientRect(), b = slot.getBoundingClientRect();
      return { name: row.textContent, slotVisible: getComputedStyle(slot).display !== 'none' && b.width > 0 && b.height > 0,
        ratio: b.width / b.height, inside: b.left >= r.left && b.right <= r.right && b.top >= r.top && b.bottom <= r.bottom,
        imageHidden: !img || getComputedStyle(img).display === 'none' || getComputedStyle(img).visibility === 'hidden' };
    }, target.id);
    check('Broken thumbnail keeps its named 16:9 slot without a broken image glyph', fallback.name.includes(target.name) && fallback.slotVisible && fallback.inside && Math.abs(fallback.ratio - 16 / 9) < 0.05 && fallback.imageHidden, fallback);
    await nav('ok'); await ready();
    check('A missing thumbnail does not prevent applying its full photo', (await state()).committed.wall === target.id && Object.values(await wallpaperBundle()).every(src => src.includes('/' + target.id)));
  });
  await run('Physical-key repeats and Back hierarchy', async () => {
    await page(); await editor(); const before = (await state()).dock.length; await remove('youtube');
    await current.keyboard.down('Enter'); await current.keyboard.down('Enter');
    check('Held OK restores once without removing again', (await state()).dock.includes('youtube') && (await state()).dock.length === before);
    await current.keyboard.up('Enter');
    await current.keyboard.down('Escape'); await current.keyboard.down('Escape');
    check('Held Back closes one layer only', (await call('where')).view === 'settings' && (await state()).focusAction === 'settings.editor');
    await current.keyboard.up('Escape'); await current.keyboard.press('Escape');
    check('Released Back reaches Home', (await call('where')).view === 'home');
  });
  await run('Rotation pauses and warm return', async () => {
    await page({ minuteMs: 120 });
    await group('background'); await act('background.rotation'); await act('rotation.5'); await scene('home');
    const first = (await state()).wallpaper;
    await current.waitForFunction(id => ShoreQA.state().wallpaper !== id, first, { timeout: 4000 });
    check('Timed rotation advances on photo Home', (await state()).mode === '5');
    await scene('settings'); const paused = (await state()).wallpaper; await current.waitForTimeout(850);
    check('Rotation pauses in settings', (await state()).wallpaper === paused);
    await scene('home'); await current.evaluate(() => __setHidden(true)); const hidden = (await state()).wallpaper; await current.waitForTimeout(850);
    check('Rotation pauses when hidden', (await state()).wallpaper === hidden);
    await current.evaluate(() => __setHidden(false));
    await current.waitForFunction(id => ShoreQA.state().wallpaper !== id, hidden, { timeout: 4000 });
    await look({ bg: 'dark' }); const flat = (await state()).wallpaper; await current.waitForTimeout(850);
    check('Flat background retains photo without rotation', (await state()).wallpaper === flat);
    await look({ bg: 'photo' }); const photoAgain = (await state()).wallpaper;
    await current.waitForFunction(id => ShoreQA.state().wallpaper !== id, photoAgain, { timeout: 4000 });
    check('Photo background rotates again', (await state()).look.bg === 'photo');
    await current.evaluate(() => { __setHidden(true); document.getElementById('stage').blur(); __setHidden(false); window.dispatchEvent(new Event('focus')); });
    const focus = (await state()).focusAction; await current.keyboard.press('ArrowUp');
    check('Warm return restores remote focus', (await state()).focusAction !== focus && (await call('where')).focusCount === 1);
    const clock = await current.locator('#caption .clock').textContent();
    check('Live 12-hour clock has no AM/PM', /^\s*\d{1,2}:\d{2}\s*$/.test(clock), clock);
  });
  await run('Returning to the app always shows the Home screen', async () => {
    await page(); await group('layout');
    check('Settings are open before leaving', (await state()).view !== 'home');
    await current.evaluate(() => { __setHidden(true); __setHidden(false); });
    check('Coming back (Home button) shows Home with the apps focused', (await state()).view === 'home' && (await call('where')).zone === 'apps' && (await call('where')).focusCount === 1, await call('where'));
    await scene('apps');
    await current.evaluate(() => { __setHidden(true); __setHidden(false); });
    check('All apps is closed too', (await state()).view === 'home');
  });
  await run('Open rotation and browser fallback', async () => {
    await page({ seed: baseline({ mode: 'open' }) }); check('Open mode advances at cold start', (await state()).wallpaper === walls[1].id);
    const first = (await state()).wallpaper;
    await current.evaluate(() => { __setHidden(true); __setHidden(false); window.dispatchEvent(new Event('focus')); });
    check('Warm return does not repeat open rotation', (await state()).wallpaper === first);
    await current.reload(); await ready(); check('Next cold start advances again', (await state()).wallpaper === walls[2].id);
    await closePage();
    await page({ mock: false }); await act('home.app.youtube'); await current.waitForFunction(() => ShoreQA.where().view === 'message');
    check('Browser launch honestly requires TV', /TV/.test(await current.locator('#stage').innerText()));
    await nav('back'); await library();
    check('Browser All Apps has no installed fixtures', /TV/.test(await current.locator('#stage').innerText()) && !(await current.locator('[data-action^="apps.open."]').count()));
  });
  section = 'Run integrity';
  report.sourceAfter = hashes();
  check('No unexpected browser/resource failures', report.pageErrors.length === 0, report.pageErrors);
  check('Sources stayed stable during run', same(report.sourceBefore, report.sourceAfter));
} catch (error) { report.failures.push({ section, error: error.stack }); }
finally {
  await closePage();
  if (preview) await preview.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(out + 'checks.json', JSON.stringify(report, null, 2) + '\n');
}
console.log(report.checks.filter(c => c.passed).length + ' checks passed; ' + report.failures.length + ' failure(s). Report: .local/qa/checks.json');
if (report.failures.length) process.exitCode = 1;
