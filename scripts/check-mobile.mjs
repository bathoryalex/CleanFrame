// HomeDeck Live TV (the phone and tablet app) in Chromium: the web app as scripts/build-android.py packs it
// for the mobile APK (android.js, then mobile.js, before fork.js), on a phone-sized landscape screen with
// touch, over a mock of the Android bridge. Taps, drags and long presses go in as real touch events (CDP).
// No device is contacted.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { openPreview, root } from './browser.mjs';

const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + JSON.stringify(detail)));
}
function mockBridge() {
  window.ShoreQA = { instantSheets: true };
  const calls = window.__calls = [];
  window.HomeDeckAndroid = {
    version: () => 'test', apps: () => '[]', launch: () => 'missing', openSettings: () => '', openStockHome: () => '', homeButton: () => false, openAccessibility: () => '',
    avOpen: (url, gen) => { calls.push(['avOpen', url]); window.__gen = gen; setTimeout(() => window.HomeDeckAV && HomeDeckAV.emit(gen, 'prepared'), 30); },
    avPrepare: () => calls.push(['avPrepare']), avPlay: () => calls.push(['avPlay']), avPause: () => calls.push(['avPause']), avStop: () => calls.push(['avStop']), avClose: () => calls.push(['avClose']),
    avTracks: () => '[]', avCurrent: () => '[]', avSelectAudio: () => false, avShape: () => {}, avAhead: () => {},
    toBack: () => calls.push(['toBack']), pipAllow: on => calls.push(['pipAllow', on]), pipState: (playing, t, sub) => { calls.push(['pipState', playing, t, sub]); (window.__pipStates = window.__pipStates || []).push(['pipState', playing, t, sub]); },
    volume: () => (window.__vol === undefined ? 7 : window.__vol) + '/15', setVolume: v => { window.__vol = v; calls.push(['setVolume', v]); }
  };
}
const VIEWPORT = /^VIEWPORT = '(.*)'$/m.exec(readFileSync(root + 'scripts/build-android.py', 'utf8'))[1];
const MOBILE_HEAD = /^MOBILE_HEAD = '(.*)'$/m.exec(readFileSync(root + 'scripts/build-android.py', 'utf8'))[1];
const mobile = html => html.replace(/<meta name="viewport"[^>]*>/, VIEWPORT).replace('</head>', MOBILE_HEAD + '\n</head>')
  .replace('<script src="fork.js"></script>', '<script src="android.js"></script>\n<script src="mobile.js"></script>\n<script src="fork.js"></script>');

const preview = await openPreview();
const errors = [];
try {
  /* A phone held sideways: 915 × 412 CSS pixels. */
  const ctx = await preview.browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  const H = { 'Access-Control-Allow-Origin': '*' };
  /* More channels than the list shows at once, so it has somewhere to scroll. */
  const names = ['Harbour News', 'City 24', 'Weather Now', 'Cinema One', 'Classic Films', 'Sport Plus', 'Motor TV', 'Kids Club'].concat(Array.from({ length: 24 }, (_, i) => 'Sample ' + (i + 9)));
  /* Like iptv-org's lists: ids with the country (M1.hu@SD) and no guide file named. */
  const ids = names.map(n => n.replace(/\s+/g, '') + '.hu@SD');
  const list = '#EXTM3U\n' + names.map((n, i) => '#EXTINF:-1 tvg-id="' + ids[i] + '" group-title="' + (i < 3 ? 'News' : 'Other') + '",' + n + '\nhttp://phone.example/live/' + i + '/index.m3u8').join('\n') + '\n';
  const st8 = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + '00 +0000'; };
  const now = Date.now(), epgAsked = [];
  const xmltv = '<?xml version="1.0"?><tv>' + names.map((n, i) => '<channel id="' + ids[i].replace('@SD', '') + '"><display-name>' + n + '</display-name></channel>').join('')
    + names.map((n, i) => '<programme start="' + st8(now - 1800000) + '" stop="' + st8(now + 1800000) + '" channel="' + ids[i].replace('@SD', '') + '"><title>Sample show ' + (i + 1) + '</title></programme>').join('') + '</tv>';
  await ctx.route('**/home/', async route => { const res = await route.fetch(); await route.fulfill({ response: res, body: mobile(await res.text()) }); });
  await ctx.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await ctx.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await ctx.route('**/home/mobile.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/mobile.js', 'utf8') }));
  await ctx.route('http://phone.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: list })
    : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
  const omdbAsked = [];
  await ctx.route('https://www.omdbapi.com/**', route => { omdbAsked.push(route.request().url()); return route.fulfill({ headers: H, contentType: 'application/json', body: JSON.stringify({ Response: 'True', Title: 'Sample', imdbID: 'tt0111161' }) }); });
  await ctx.route('https://epgshare01.online/**', route => { epgAsked.push(route.request().url()); return route.fulfill({ headers: H, contentType: 'application/octet-stream', body: gzipSync(Buffer.from(xmltv)) }); });
  await page.addInitScript(mockBridge);
  await page.addInitScript(() => { window.__keys = []; document.addEventListener('keydown', e => window.__keys.push(e.keyCode), true); });
  const cdp = await ctx.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tap = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(250); };
  const drag = async (x, y, dx, dy) => { await touch('touchStart', x, y); for (let i = 1; i <= 8; i++) await touch('touchMove', x + dx * i / 8, y + dy * i / 8); await touch('touchEnd'); await page.waitForTimeout(550); };
  const hold = async (x, y) => { await touch('touchStart', x, y); await page.waitForTimeout(800); await touch('touchEnd'); await page.waitForTimeout(250); };
  const st = () => page.evaluate(() => Object.assign(HomeDeckLive.state(), { group: ShoreQA.state().settingsGroup, focus: (document.querySelector('.ltv-row.is-focus .ltv-name') || {}).textContent || '' }));
  const center = sel => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);

  await page.goto(preview.baseURL + '/home/');
  await page.waitForFunction(() => window.HomeDeckLive && HomeDeckLive.state().view !== 'home', null, { timeout: 15000 });
  let s = await st();
  const rows = await page.evaluate(() => [...document.querySelectorAll('#appearance [data-action]')].map(e => e.getAttribute('data-action')));
  const pivot = await page.evaluate(() => [...document.querySelectorAll('.pivot-item')].map(e => e.textContent));
  const title = await page.evaluate(() => [...document.querySelectorAll('.pivot-head .pivot-item, #appearanceTitle')].map(e => e.textContent.trim()));
  check('The phone app’s one Settings page is called Settings (not Live TV)', title.length && title.every(x => x === 'Settings'), title);
  check('Without a playlist it starts on Live TV’s settings, the only page, with no QR code to scan with itself', s.view === 'appearance' && s.group === 'livetv' && rows.includes('livetv.type') && !rows.includes('livetv.connect') && pivot.length <= 1, [s, rows, pivot]);
  check('The address is typed or pasted on the phone', await page.evaluate(() => /Type an address/.test(document.querySelector('[data-action="livetv.type"]').textContent) && !/on the TV/.test(document.querySelector('[data-action="livetv.type"]').textContent)));

  await page.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://phone.example/list.m3u8', last: 'http://phone.example/live/0/index.m3u8' })));
  await page.reload();
  await page.waitForFunction(() => window.HomeDeckLive && HomeDeckLive.state().view === 'livetv' && __calls.some(c => c[0] === 'avOpen'), null, { timeout: 15000 });
  s = await st();
  check('With a playlist it starts in Live TV, on the last channel', s.view === 'livetv' && /live\/0\//.test((await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').pop()[1]))), s);
  check('No Home: the stage has no home screen showing', await page.evaluate(() => getComputedStyle(document.querySelector('.ltv')).display !== 'none'));
  /* The guide: the playlist names none, so the public guide of its country is read. */
  await page.waitForFunction(() => FrameIPTV.guide().state === 'ready', null, { timeout: 20000 }).catch(() => {});
  const g = await page.evaluate(() => FrameIPTV.guide());
  check('A playlist with no guide file gets the public guide of its country (Hungarian ids: epgshare01 HU1)', g.state === 'ready' && g.channels >= 8 && epgAsked.some(u => /epg_ripper_HU1\.xml\.gz$/.test(u)), [g, epgAsked]);

  /* The controls over the picture. */
  await tap(450, 200);
  const ctl = () => page.evaluate(() => ({ on: document.querySelector('.mb-ui').classList.contains('is-on'), btns: [...document.querySelectorAll('.mb-ui .mb-btn')].map(b => b.getAttribute('data-mobile')),
    labels: [...document.querySelectorAll('.mb-side b')].map(b => b.textContent), vol: !document.querySelector('.mb-ui').classList.contains('no-vol') }));
  let c = await ctl();
  check('A tap on the picture shows the controls: back 10 s, pause, forward 10 s, the volume, and the channels, programme table and settings with their names', c.on && ['back10', 'playpause', 'fwd10', 'mute', 'list', 'guide', 'gear'].every(b => c.btns.includes(b)) && c.labels.join() === 'Channels,TV guide,Settings' && c.vol, c);
  const ex = () => page.evaluate(() => [...document.querySelectorAll('.mb-extra .mb-btn')].map(b => b.getAttribute('data-mobile') + (getComputedStyle(b).display === 'none' ? ':off' : ':' + b.textContent)));
  const ex0 = await ex();
  const [shx, shy] = await (async () => page.evaluate(() => { const r = document.querySelector('.mb-extra [data-mobile="shape"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }))();
  await page.touchscreen.tap(shx, shy); await page.waitForTimeout(400);
  const ex1 = await ex();
  const shp = await page.evaluate(() => FrameIPTV.shape(HomeDeckLive.state && 0) || JSON.parse(localStorage.getItem('cleanframe.iptv.v1')).shape);
  check('A tap shows the picture’s shape too, a tap on it goes round (as it comes → fill the screen); without storage no Record, with one sound track no Sound track', ex0.includes('shape:as it comes') && ex1.includes('shape:fill the screen') && ex0.includes('record:off') && ex0.includes('sound:off'), [ex0, ex1, shp]);
  await page.touchscreen.tap(shx, shy); await page.waitForTimeout(300); await page.touchscreen.tap(shx, shy); await page.waitForTimeout(300);
  const press = async name => { const [x, y] = await center('.mb-ui .mb-btn[data-mobile="' + name + '"]'); await page.evaluate(() => { window.__keys.length = 0; }); await tap(x, y); return page.evaluate(() => window.__keys.slice()); };
  check('Pause is the remote’s Play/Pause', (await press('playpause')).includes(10252));
  check('Back 10 s is the remote’s Left, which plays from the recording 10 s back', (await press('back10')).includes(37));
  check('Forward 10 s is the remote’s Right', (await press('fwd10')).includes(39));
  const tr = await page.evaluate(() => { const r = document.querySelector('.mb-track').getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; });
  await drag(tr[0] + tr[2] * 0.2, tr[1], tr[2] * 0.6, 0);
  const v = await page.evaluate(() => window.__vol);
  check('Dragging along the volume sets the device’s media volume', v >= 11 && v <= 13 && await page.evaluate(() => __calls.some(c => c[0] === 'setVolume')), v);
  await tap(250, 110);
  check('Another tap on the picture (away from the buttons) hides the controls', !(await ctl()).on);
  check('Timeshift is on from the first start, so pause and back have a recording to play', await page.evaluate(() => JSON.parse(localStorage.getItem('cleanframe.shift.v1')).minutes === 30));
  /* The channel list: dragging right on the picture, or Channels. */
  /* In the browser there is no storage to record to, so Pause said why it cannot; start afresh. */
  await page.reload();
  await page.waitForFunction(() => window.HomeDeckLive && HomeDeckLive.state().view === 'livetv' && HomeDeckLive.state().playing, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => { window.__keys.length = 0; });
  await drag(200, 200, 260, 0);
  s = await st();
  check('Dragging right on the picture opens the channel list', s.panel, [s, await page.evaluate(() => window.__keys.slice()), await ctl()]);
  await page.waitForTimeout(300);
  const before = s.focus;
  /* Where the list is scrolled to, in stage pixels: the first row drawn and how far it is pushed up. */
  const ly = () => page.evaluate(() => { const sl = document.querySelector('.ltv-chans .ltv-slide'), m = /translate3d\(0(?:px)?,\s*(-?[\d.]+)px/.exec(sl.style.transform); return +sl.firstChild.getAttribute('data-i') * 74 - (m ? +m[1] : 0); });
  const k = 412 / 1080;
  const [lx, lcy] = await center('#ltvChans');
  const y0 = await ly();
  /* Held still before letting go, so it does not glide on. */
  await touch('touchStart', lx, lcy + 60); for (let i = 1; i <= 8; i++) await touch('touchMove', lx, lcy + 60 - 120 * i / 8);
  await page.waitForTimeout(200);
  const y1 = await ly();
  await touch('touchEnd'); await page.waitForTimeout(550);
  s = await st();
  const lit = await page.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].filter(r => getComputedStyle(r).boxShadow !== 'none').map(r => r.classList.contains('is-now')));
  check('Dragging up scrolls the channel list with the finger itself, no row picked out but the channel watched', Math.abs((y1 - y0) - 120 / k) < 40 && lit.length === 1 && lit[0] === true, [y0, y1, before, s.focus, lit]);
  await touch('touchStart', lx, lcy + 40); await touch('touchMove', lx, lcy + 25); await touch('touchMove', lx, lcy + 5); await touch('touchMove', lx, lcy - 15); await touch('touchEnd');
  await page.waitForTimeout(1600);
  const y2 = await ly();
  check('A quick flick glides on past the finger and slows down', y2 - y1 > 55 / k + 60, [y1, y2]);
  const sb = await page.evaluate(() => { const b = document.querySelector('.ltv-chans .ltv-bar').getBoundingClientRect(), l = document.querySelector('.ltv-chans .ltv-list').getBoundingClientRect(); return [Math.round(b.height), Math.round(l.height)]; });
  check('The scroll bar is as long as the list', Math.abs(sb[0] - sb[1]) <= 2, sb);
  await drag(lx, lcy + 60, 0, 300);
  check('Dragging down scrolls back up to the top', (await ly()) === 0, await ly());
  const g0 = await page.evaluate(() => document.querySelector('.ltv-tab.is-sel .ltv-name').textContent);
  await drag(lx + 80, lcy, -160, 0);
  const g1 = await page.evaluate(() => document.querySelector('.ltv-tab.is-sel .ltv-name').textContent);
  check('A swipe sideways over the list shows the next group', g1 !== g0 && (await st()).panel, [g0, g1]);
  await drag(lx - 80, lcy, 160, 0);
  const row = await center('.ltv-chans .ltv-row:nth-child(3)');
  await hold(row[0], row[1]);
  s = await st();
  const items = await page.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(e => e.textContent));
  check('A long press on a channel opens its options, without the TV’s sleep timer, with Programme guide…', s.menu && items.length > 2 && !items.some(x => /Sleep timer/.test(x)) && items.some(x => /Programme guide/.test(x)), [s, items]);
  await page.evaluate(() => { const ev = k => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => k }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => k }); document.dispatchEvent(u); }; ev(10009); });
  await page.waitForTimeout(200);
  const r4 = await center('.ltv-chans .ltv-row:nth-child(4)');
  const name4 = await page.evaluate(() => document.querySelector('.ltv-chans .ltv-row:nth-child(4) .ltv-name').textContent);
  const n0 = await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length);
  await tap(r4[0], r4[1]);
  await page.waitForTimeout(300);
  check('A tap on a channel watches it', (await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length)) > n0 && !(await st()).panel, name4);
  await drag(200, 200, 260, 0);
  await tap(760, 300);
  s = await st();
  check('A tap beside the open list closes it', !s.panel, s);
  const opens = await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length);
  await drag(450, 300, 0, -150);
  await page.waitForTimeout(400);
  check('Dragging up on the picture changes the channel once', (await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length)) === opens + 1, await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').map(c => c[1])));

  await tap(450, 200);
  await page.screenshot({ path: root + '.local/qa/mobile-controls.png' });
  const bar = await page.evaluate(() => { const b = document.getElementById('ltvBanner'), r = b.getBoundingClientRect(), hit = [...document.querySelectorAll('.mb-ui .mb-btn,.mb-ui .mb-track')].filter(e => { const q = e.getBoundingClientRect(); return q.width && q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right; }).map(e => e.getAttribute('data-mobile')); return { on: b.classList.contains('is-on'), hit }; });
  check('The channel bar shows with the controls, clear of their buttons', bar.on && !bar.hit.length, bar);
  const [gx, gy] = await center('.mb-ui .mb-btn[data-mobile="gear"]');
  await tap(gx, gy);
  s = await st();
  const back = await page.evaluate(() => (document.querySelector('#appearanceBack') || {}).textContent);
  check('Settings from the controls: Live TV’s page, its way back to Live TV, the controls gone', s.view === 'appearance' && s.group === 'livetv' && /Live TV/.test(back) && !(await ctl()).on, [s, back]);
  await page.screenshot({ path: root + '.local/qa/mobile-settings.png' });
  check('Behind the settings the picture and its veil fill the wide screen too', await page.evaluate(() => document.getElementById('sheetBg').getBoundingClientRect().width >= innerWidth - 2));
  const wide = await page.evaluate(() => ({ stage: document.getElementById('stage').offsetWidth, rows: Math.round(document.querySelector('#appearance .appearance-rows').getBoundingClientRect().width), screen: innerWidth }));
  check('Settings fill the phone’s wider screen: the stage as wide as it, the rows across it', wide.stage > 2300 && wide.rows > wide.screen * 0.8, wide);
  const gs = await page.evaluate(() => [...document.querySelectorAll('#appearance [data-action^="livetv.guide"]')].map(e => e.getAttribute('data-action') + ':' + e.textContent));
  check('Live TV’s settings have the programme guide: the public guide (on, in use) and adding an address', gs.some(x => /^livetv\.guide\.auto:.*In use: epg_ripper_HU1\.xml\.gz/.test(x)) && gs.some(x => /^livetv\.guide\.add:/.test(x)), gs);
  const tf = () => page.evaluate(() => { const el = document.querySelector('#appearance .set-scroll'); return { y: (/translate3d\(0px?,\s*(-?[\d.]+)px/.exec(el.style.transform) || [0, '0'])[1] * -1, focus: (document.querySelector('#appearance .set-row.is-focus, #appearance .set-row.is-at') || {}).getAttribute('data-action') }; });
  const sy = await center('#appearance .appearance-rows');
  const p0 = await tf();
  await drag(sy[0], sy[1] + 80, 0, -100);
  const p1 = await tf();
  check('Dragging up through the settings scrolls the page with the finger, the focus left where it was', p1.y > p0.y + 50 && p1.focus === p0.focus, [p0, p1]);
  await touch('touchStart', sy[0], sy[1] + 60); await touch('touchMove', sy[0], sy[1] + 30); await touch('touchMove', sy[0], sy[1] - 10); await touch('touchMove', sy[0], sy[1] - 60); await touch('touchEnd');
  await page.waitForTimeout(900);
  const p2 = await tf();
  check('A flick glides on past the finger', p2.y > p1.y + 120 * 0.38, [p1, p2]);
  /* Film ratings: no QR code to scan on the phone itself; the OMDb key is typed or pasted. */
  await page.evaluate(() => ShoreQA.activate('livetv.ratings')); await page.waitForTimeout(400);
  const om = await page.evaluate(() => ({ view: ShoreQA.state().view, qr: [...document.querySelectorAll('img, canvas, svg')].some(e => /qr/i.test(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className + ' ' + e.id + ' ' + (e.parentNode && e.parentNode.className)) && e.getBoundingClientRect().width > 20 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0'), title: (document.querySelector('.wifi-field-title, .kb-title, #sheetView h1, #sheetView h2') || {}).textContent || '' }));
  check('Film ratings in the phone app: no QR code, a field for the OMDb key', om.view === 'wifitype' && !om.qr && /OMDb key/.test(om.title), om);
  const fieldUp = () => page.evaluate(() => { const e = document.getElementById('mbInput'); return { keys: document.querySelectorAll('#sheetView .kb-key[data-action^="kb.char"]').length, input: !!e && e.style.display !== 'none' && document.activeElement === e, type: e && e.type, acts: [...document.querySelectorAll('[data-z="wact"]')].map(b => b.textContent) }; });
  const fu = await fieldUp();
  check('No keyboard on the screen: the field takes the phone’s own, focused at once, with Cancel and Save', !fu.keys && fu.input && fu.acts.join() === 'Cancel,Save', fu);
  await page.fill('#mbInput', 'abcd12345'); await page.waitForTimeout(200);
  await page.focus('#mbInput'); await page.keyboard.press('Backspace'); await page.waitForTimeout(300);
  const bs = await page.evaluate(() => ({ view: ShoreQA.state().view, value: document.getElementById('mbInput').value }));
  check('Backspace in a field deletes a letter, and stays in it (it is not Back)', bs.view === 'wifitype' && bs.value === 'abcd1234', bs);
  await page.evaluate(() => document.querySelector('[data-z="wact"][data-i="0"]').click()); await page.waitForTimeout(800);
  const omk = await page.evaluate(() => ({ view: ShoreQA.state().view, on: FrameRatings.connected(), row: (document.querySelector('[data-action="livetv.ratings"]') || {}).textContent || '' }));
  check('The typed key is tried with OMDb and kept: ratings on, back on Live TV’s settings', omk.view === 'appearance' && omk.on && omdbAsked.some(u => /apikey=abcd1234/.test(u)) && /: on/.test(omk.row), [omk, omdbAsked]);
  await page.evaluate(() => ShoreQA.activate('livetv.type')); await page.waitForTimeout(400);
  await page.screenshot({ path: root + '.local/qa/mobile-keyboard.png' });
  const kb = await page.evaluate(() => { const k = document.querySelector('#sheetView .kb-field').getBoundingClientRect(), e = document.getElementById('mbInput'), r = e.getBoundingClientRect(); return { view: ShoreQA.state().view, mid: Math.round(k.left + k.width / 2), screen: innerWidth, over: Math.abs(r.left - k.left) < 2 && Math.abs(r.width - k.width) < 2, type: e.type, value: e.value }; });
  check('The address field sits in the middle of the wide screen, the phone’s keyboard typing an address into it', kb.view === 'wifitype' && Math.abs(kb.mid - kb.screen / 2) < 20 && kb.over && kb.type === 'url' && kb.value === 'https://', kb);
  await page.fill('#mbInput', 'http://phone.example/list.m3u8');
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { get: () => 13 }); document.getElementById('mbInput').dispatchEvent(e); });
  await page.waitForTimeout(800);
  check('Enter on the phone’s keyboard adds the address, as the Add button does', (await page.evaluate(() => ShoreQA.state().view)) !== 'wifitype', await page.evaluate(() => ShoreQA.state().view));
  await page.evaluate(() => ShoreQA.activate('livetv.type')); await page.waitForTimeout(400);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  check('Back from the settings returns to Live TV', (await st()).view === 'livetv', await st());
  await tap(450, 200);
  const [bx, by] = await center('.mb-ui .mb-btn[data-mobile="guide"]');
  await tap(bx, by);
  check('The programme table from the controls', (await st()).grid, await st());
  const cells = await page.evaluate(() => [...document.querySelectorAll('.ltv-grid .ltg-row')].map(r => r.textContent).join(' | '));
  check('The programme table shows what is on', /Sample show \d/.test(cells) && !/No programme guide/.test(cells), cells.slice(0, 300));
  await page.screenshot({ path: root + '.local/qa/mobile-guide.png' });
  const gstate = () => page.evaluate(() => { const r = document.querySelector('.ltg-rows .ltg-row'), c = document.querySelector('.ltg-cell.is-focus');
    return { first: r ? r.querySelector('.ltv-name').textContent : '', top: (() => { const sl = document.querySelector('.ltg-slide'), m = sl && /translate3d\(0(?:px)?,\s*(-?[\d.]+)px/.exec(sl.style.transform); return m ? +m[1] : 0; })(), rows: document.querySelectorAll('.ltg-rows .ltg-row').length,
      lit: [...document.querySelectorAll('.ltg-cell')].filter(e => getComputedStyle(e).boxShadow !== 'none').map(e => e.classList.contains('is-watch') + ':' + e.querySelector('b').textContent),
      info: (document.querySelector('.ltg-info h2') || {}).textContent || '', day: (document.querySelector('.ltg-ticks span') || {}).textContent }; });
  let gs0 = await gstate();
  await page.evaluate(() => { if (window.FrameRatings) FrameRatings.of = () => ({ imdb: '7.5', meta: '81' }); });
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 40 }); document.dispatchEvent(e); const u = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 38 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  const meta = await page.evaluate(() => { const m = document.querySelector('.ltg-info .ltg-score.is-meta'), w = document.querySelector('.ltg-info .ltg-when'); const r = m && m.getBoundingClientRect(); return { wrap: w && getComputedStyle(w).flexWrap, shown: !!r && r.width > 0 && r.right <= innerWidth && r.left >= 0 }; });
  check('The programme’s line above the table wraps on the phone, so Metacritic (last after IMDb) stays on the screen', meta.wrap === 'wrap' && meta.shown, meta);
  check('The programme table picks out only the programme being watched, and the box above tells of it', gs0.lit.length === 1 && /^true:/.test(gs0.lit[0]) && gs0.lit[0].slice(5) === gs0.info, gs0);
  const [tx, ty] = await center('.ltg-rows');
  await touch('touchStart', tx, ty + 40); for (let i = 1; i <= 8; i++) await touch('touchMove', tx, ty + 40 - 100 * i / 8);
  await page.waitForTimeout(200); await touch('touchEnd'); await page.waitForTimeout(500);
  let gs1 = await gstate();
  check('Dragging up scrolls the programme table with the finger', gs1.first !== gs0.first || gs1.top < gs0.top - 50, [gs0, gs1]);
  const cell = await page.evaluate(() => { const v = document.querySelector('.ltg-rows').getBoundingClientRect(), c = [...document.querySelectorAll('.ltg-rows .ltg-cell[data-i]')].map(e => e.getBoundingClientRect()).find(r => r.width > 30 && r.top > v.top + 40 && r.bottom < v.bottom - 10); return [c.left + c.width / 2, c.top + c.height / 2]; });
  await hold(cell[0], cell[1]);
  check('A long press on a programme shows it whole', await page.evaluate(() => !!document.querySelector('.ltg-more')));
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  await drag(tx + 100, ty, -260, 0);
  const gs2 = await gstate();
  check('Dragging left over the table moves it on to later hours', gs2.day !== gs1.day, [gs1.day, gs2.day]);
  /* Out to the phone's home screen and back: Live TV again, playing, and the app stays in front. */
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { __calls.length = 0; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(2000);
  const back2 = await page.evaluate(() => ({ view: HomeDeckLive.state().view, calls: __calls.map(c => c[0]) }));
  check('Back from the phone’s home screen: Live TV plays again and the app stays in front', back2.view === 'livetv' && back2.calls.includes('avOpen') && !back2.calls.includes('toBack'), back2);
  /* An unfolded phone, nearly square: Settings and the channel list fill its height. */
  await page.setViewportSize({ width: 832, height: 750 });
  await page.waitForTimeout(400);
  await page.evaluate(() => HomeDeckLive.settings()); await page.waitForTimeout(500);
  const fold = await page.evaluate(() => { const r = document.querySelector('#appearance .appearance-rows').getBoundingClientRect(); return { view: HomeDeckLive.state().view, stage: document.getElementById('stage').offsetHeight, bottom: Math.round(r.bottom), screen: innerHeight }; });
  await page.screenshot({ path: root + '.local/qa/mobile-fold-settings.png' });
  check('On an unfolded phone Settings fill the screen: the stage as tall as its shape, the rows down to near the bottom', fold.view === 'appearance' && fold.stage > 1600 && fold.bottom > fold.screen * 0.85, fold);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 13 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 13 }); document.dispatchEvent(u); });
  await page.waitForTimeout(500);
  const flist = await page.evaluate(() => { const l = document.querySelector('.ltv-chans .ltv-list').getBoundingClientRect(); return { panel: HomeDeckLive.state().panel, rows: document.querySelectorAll('.ltv-chans .ltv-row').length, bottom: Math.round(l.bottom), screen: innerHeight }; });
  await page.screenshot({ path: root + '.local/qa/mobile-fold-list.png' });
  check('… and the channel list too, with more rows than the TV’s eleven', flist.panel && flist.rows > 13 && flist.bottom > flist.screen * 0.85, flist);
  /* Held upright: the stage 1080 across and as tall as the screen; the list and the table fill it. */
  await page.setViewportSize({ width: 412, height: 915 });
  await page.waitForTimeout(400);
  const up = await page.evaluate(() => { const st = document.getElementById('stage'), l = document.querySelector('.ltv-chans .ltv-list').getBoundingClientRect(); return { w: st.offsetWidth, h: st.offsetHeight, portrait: st.classList.contains('is-portrait'), rows: document.querySelectorAll('.ltv-chans .ltv-row').length, bottom: Math.round(l.bottom), screen: innerHeight, right: Math.round(l.right) }; });
  await page.screenshot({ path: root + '.local/qa/mobile-upright-list.png' });
  check('Held upright the stage is 860 across (everything a quarter larger than at 1080) and the channel list fills the screen', up.w === 860 && up.h > 1800 && up.portrait && up.rows > 18 && up.bottom > up.screen * 0.85 && up.right <= 412, up);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 458 }); document.dispatchEvent(e); });
  await page.waitForTimeout(500);
  const ug = await page.evaluate(() => ({ grid: HomeDeckLive.state().grid, rows: document.querySelectorAll('.ltg-rows .ltg-row').length, right: Math.round(document.querySelector('.ltg-rows').getBoundingClientRect().right) }));
  await page.screenshot({ path: root + '.local/qa/mobile-upright-guide.png' });
  check('… and the programme table too, more rows than the TV’s seven, within the screen', ug.grid && ug.rows > 14 && ug.right <= 412, ug);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(800);
  const within = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)), sel);
  await tap(206, 300);
  await page.waitForTimeout(300);
  const ub = await within('.ltv-banner.is-on, .ltv-banner.is-on *');
  await page.screenshot({ path: root + '.local/qa/mobile-upright-bar.png' });
  check('Upright the channel bar (its programme and times too) stays within the screen', (await page.evaluate(() => document.getElementById('ltvBanner').classList.contains('is-on'))) && !ub.length, ub);
  await tap(206, 300);
  await drag(60, 300, 200, 0);
  const um = await page.evaluate(() => HomeDeckLive.state().panel);
  await page.evaluate(() => HomeDeckLive.options(1)); await page.waitForTimeout(300);
  const umo = await within('.ltv-menu.is-on, .ltv-menu.is-on *');
  check('… and so does a channel’s options menu', um && (await page.evaluate(() => HomeDeckLive.state().menu)) && !umo.length, umo);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-z="ltfindbtn"]').click()); await page.waitForTimeout(400);
  const uf = await within('.ltv-find .ltf-side, .ltv-find .ltf-res, .ltv-find .kb');
  check('… and Search, its keyboard and its results', (await page.evaluate(() => HomeDeckLive.state().find)) && !uf.length, uf);
  /* Search by the phone's keyboard: no keys on the screen, results as one types, scrolled by the finger. */
  const sk = await page.evaluate(() => ({ keys: document.querySelectorAll('.ltv-find .kb-key').length, input: document.activeElement === document.getElementById('mbInput') }));
  await page.fill('#mbInput', 'Sample'); await page.waitForTimeout(300);
  const sr = await page.evaluate(() => document.querySelectorAll('.ltv-find .ltf-row').length);
  check('Search types with the phone’s keyboard (none on the screen), finding as one types', !sk.keys && sk.input && sr > 20, [sk, sr]);
  const fy = () => page.evaluate(() => { const m = /translate3d\(0(?:px)?,\s*(-?[\d.]+)px/.exec((document.querySelector('.ltf-slide') || { style: {} }).style.transform || ''); return m ? -m[1] : 0; });
  const [rx, ry] = await center('.ltv-find .ltf-list');
  const fy0 = await fy();
  await touch('touchStart', rx, ry + 100); for (let i = 1; i <= 8; i++) await touch('touchMove', rx, ry + 100 - 160 * i / 8);
  await page.waitForTimeout(200); await touch('touchEnd'); await page.waitForTimeout(400);
  check('… and its results scroll with the finger', (await fy()) > fy0 + 200, [fy0, await fy()]);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); }); await page.waitForTimeout(250); }
  await page.evaluate(() => HomeDeckLive.settings()); await page.waitForTimeout(500);
  await page.evaluate(() => ShoreQA.activate('livetv.type')); await page.waitForTimeout(400);
  const uk = await within('.kb, .kb-row');
  check('… and the keyboard for an address', (await page.evaluate(() => ShoreQA.state().view)) === 'wifitype' && !uk.length, uk);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); }); await page.waitForTimeout(300); }
  const key = (code, up = true) => page.evaluate(([c, u]) => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => c }); document.dispatchEvent(e); if (u) { const v = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(v, 'keyCode', { get: () => c }); document.dispatchEvent(v); } }, [code, up]);
  /* Size (Settings → Live TV): like a computer's display scaling, kept on the device. */
  await page.evaluate(() => HomeDeckLive.settings()); await page.waitForTimeout(500);
  const sz0 = await page.evaluate(() => ({ row: (document.querySelector('[data-action="livetv.scale"]') || {}).textContent || '', w: document.getElementById('stage').offsetWidth }));
  /* What the rows are drawn from (each time a value changes) must have no row picked out: the old way drew
     it picked out and took it off at once, after the screen had measured it white (a flash). */
  await page.evaluate(() => { window.__lit = 0; const el = document.getElementById('appearanceRows'), d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    Object.defineProperty(el, 'innerHTML', { configurable: true, get() { return d.get.call(this); }, set(v) { if (/class="[^"]*\bset-row\b[^"]*\bis-focus\b/.test(v)) window.__lit++; d.set.call(this, v); } }); });
  for (let i = 0; i < 3; i++) { await page.evaluate(() => ShoreQA.activate('livetv.scale')); await page.waitForTimeout(300); }
  const litRows = await page.evaluate(() => { delete document.getElementById('appearanceRows').innerHTML; return window.__lit; });
  check('Drawn again (a value changes), no Settings row is picked out even for a moment (it flashed white)', litRows === 0, litRows);
  const sz1 = await page.evaluate(() => ({ row: (document.querySelector('[data-action="livetv.scale"]') || {}).textContent || '', w: document.getElementById('stage').offsetWidth, kept: localStorage.getItem('homedeck.mobile.scale'), zoom: document.querySelector('.mb-ui').style.zoom }));
  check('Settings → Live TV → Size steps 100 → 110 → 125 → 140%: the stage that much smaller, so all is larger, kept on the device', /^Size/.test(sz0.row) && /100%$/.test(sz0.row) && /140%$/.test(sz1.row) && sz0.w === 860 && sz1.w === Math.round(860 / 1.4) && sz1.kept === '140' && sz1.zoom === '1.15', [sz0, sz1]);
  const so = await within('#appearance .set-row, #appearance .set-card');
  for (let i = 0; i < 2 && (await st()).view !== 'livetv'; i++) { await key(10009); await page.waitForTimeout(300); }
  await key(13); await page.waitForTimeout(500);
  const sl = await within('.ltv-chans .ltv-row, .ltv-tabs, .ltv-findbtn');
  await page.evaluate(() => HomeDeckLive.options(1)); await page.waitForTimeout(300);
  const sm = await within('.ltv-menu.is-on, .ltv-menu.is-on *');
  await page.screenshot({ path: root + '.local/qa/mobile-size-140.png' });
  check('At 140% held upright Settings, the channel list and a channel’s options stay within the screen', !so.length && !sl.length && !sm.length, [so, sl, sm]);
  await key(10009); await page.waitForTimeout(200); await key(10009); await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.setItem('homedeck.mobile.scale', '100'); window.dispatchEvent(new Event('resize')); HomeDeckScale(100); }); await page.waitForTimeout(400);
  /* An unfolded phone held upright, nearly square: 1920 across like the TV, taller. */
  await page.setViewportSize({ width: 749, height: 832 });
  await page.waitForTimeout(400);
  const uu = await page.evaluate(() => ({ view: HomeDeckLive.state().view, w: document.getElementById('stage').offsetWidth, h: document.getElementById('stage').offsetHeight }));
  check('Unfolded and upright the stage is 1920 across, as on the TV, and taller', uu.view === 'livetv' && uu.w === 1920 && uu.h > 2000, uu);
  /* The named buttons, unfolded and then folded while shown: a row in the middle, under the middle buttons, above the bar. */
  const sideAt = () => page.evaluate(() => { const s = document.querySelector('.mb-side').getBoundingClientRect(), m = document.querySelector('.mb-mid').getBoundingClientRect(), b = document.getElementById('ltvBanner').getBoundingClientRect();
    return { W: innerWidth, center: Math.round((s.left + s.right) / 2), left: Math.round(s.left), right: Math.round(s.right), top: Math.round(s.top), bottom: Math.round(s.bottom), midBottom: Math.round(m.bottom), barTop: Math.round(b.top), on: document.querySelector('.mb-ui').classList.contains('is-on') }; });
  const sideOk = a => a.on && Math.abs(a.center - a.W / 2) <= 3 && a.left >= 0 && a.right <= a.W && a.top >= a.midBottom && a.bottom <= a.barTop;
  await tap(374, 150); await page.waitForTimeout(400);
  const sd1 = await sideAt();
  await page.setViewportSize({ width: 412, height: 915 }); await page.waitForTimeout(500);
  const sd2 = await sideAt();
  await page.setViewportSize({ width: 749, height: 832 }); await page.waitForTimeout(500);
  const sd3 = await sideAt();
  check('Unfolded, folded and unfolded again with the controls shown, their named buttons stay a row in the middle, between the middle buttons and the channel bar', sideOk(sd1) && sideOk(sd2) && sideOk(sd3), [sd1, sd2, sd3]);
  await tap(374, 150); await page.waitForTimeout(400);
  /* Settings there: no row picked out, and a drag up or down never moves a focus (keys) through them. */
  await page.evaluate(() => HomeDeckLive.settings()); await page.waitForTimeout(500);
  const sf0 = await page.evaluate(() => ({ lit: document.querySelectorAll('#appearance .set-row.is-focus').length, at: (document.querySelector('#appearance .set-row.is-at') || {}).getAttribute('data-action') }));
  await page.evaluate(() => { window.__keys.length = 0; });
  const [sx2, sy2] = await center('#appearance .appearance-rows');
  await drag(sx2, sy2 + 100, 0, -200); await drag(sx2, sy2 - 100, 0, 200);
  const sf1 = await page.evaluate(() => ({ lit: document.querySelectorAll('#appearance .set-row.is-focus').length, at: (document.querySelector('#appearance .set-row.is-at') || {}).getAttribute('data-action'), keys: window.__keys.slice() }));
  check('Settings on the phone pick out no row, and dragging up and down sends no key to move one', sf0.lit === 0 && sf1.lit === 0 && sf1.at === sf0.at && !sf1.keys.some(k => k === 38 || k === 40), [sf0, sf1]);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(400);
  await page.setViewportSize({ width: 412, height: 915 });
  await page.waitForTimeout(400);
  /* Picture in picture: allowed while Live TV plays alone; in the window only the picture shows. */
  const pip = await page.evaluate(() => { const a = __calls.filter(c => c[0] === 'pipAllow'); return { view: HomeDeckLive.state().view, last: a.length ? a[a.length - 1][1] : null }; });
  check('While Live TV plays, Home may shrink it to a picture-in-picture window', pip.view === 'livetv' && pip.last === true, pip);
  await page.evaluate(() => HomeDeckPip(true)); await page.waitForTimeout(200);
  const inPip = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('is-pip'), banner: getComputedStyle(document.getElementById('ltvBanner')).visibility, screen: getComputedStyle(document.getElementById('ltvScreen')).visibility, ui: getComputedStyle(document.querySelector('.mb-ui')).display }));
  check('In the picture-in-picture window only the picture shows', inPip.cls && inPip.banner === 'hidden' && inPip.screen === 'visible' && inPip.ui === 'none', inPip);
  await page.evaluate(() => HomeDeckPip(false));
  await page.evaluate(() => HomeDeckLive.settings()); await page.waitForTimeout(800);
  check('In the settings it may not', await page.evaluate(() => { const a = __calls.filter(c => c[0] === 'pipAllow'); return a[a.length - 1][1] === false; }));
  check('The remote’s hints are left out', await page.evaluate(() => getComputedStyle(document.getElementById('ltvHint')).display === 'none'));
  for (let i = 0; i < 3 && (await st()).view !== 'livetv'; i++) { await key(10009); await page.waitForTimeout(400); }
  /* What plays goes to the picture-in-picture window and the media controls. */
  const ps = await page.evaluate(() => (window.__pipStates || []).slice(-1)[0]);
  check('The page tells Android what plays (for the window’s play / pause and the media controls)', ps && ps[1] === true && /Harbour News|City 24|Weather Now|Cinema One|Classic Films|Sport Plus|Motor TV|Kids Club|Sample/.test(ps[2]) && /Sample show/.test(ps[3]), ps);
  /* Sound only: away, it is not stopped; back, it is not started afresh. */
  await page.evaluate(() => { __calls.length = 0; HomeDeckSound(true); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  const away = await page.evaluate(() => ({ calls: __calls.map(c => c[0]), view: HomeDeckLive.state().view, playing: HomeDeckLive.state().playing }));
  await page.evaluate(() => { HomeDeckSound(false, false); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(1800);
  const back3 = await page.evaluate(() => ({ calls: __calls.map(c => c[0]), view: HomeDeckLive.state().view, playing: HomeDeckLive.state().playing }));
  check('Sound only: going away does not stop Live TV, and coming back does not start it afresh', !away.calls.some(c => /avStop|avClose/.test(c)) && away.playing && back3.view === 'livetv' && back3.playing && !back3.calls.some(c => /avOpen|avStop|toBack/.test(c)), [away, back3]);
  /* Opened again from its icon or the media controls (Android's onNewIntent): it stays as it is. */
  await page.evaluate(() => { __calls.length = 0; window.dispatchEvent(new Event('appcontrol')); });
  await page.waitForTimeout(1800);
  const again = await page.evaluate(() => ({ calls: __calls.map(c => c[0]), view: HomeDeckLive.state().view }));
  check('Opened again while it runs, the phone app stays on Live TV (no Home, not sent away)', again.view === 'livetv' && !again.calls.includes('toBack') && !again.calls.includes('avOpen'), again);
  /* Several channels at once: from a channel's options, then tapped; hidden together, or put in a new group together. */
  await key(13); await page.waitForTimeout(500);
  /* The bottom row too: the channel bar, not shown, lies there and must take no touch. */
  const lastRow = () => page.evaluate(() => { const v = document.querySelector('.ltv-chans .ltv-list').getBoundingClientRect(); const rows = [...document.querySelectorAll('.ltv-chans .ltv-row')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= v.top && b.bottom <= v.bottom + 1; }); const r = rows[rows.length - 1].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, +rows[rows.length - 1].getAttribute('data-n')]; });
  const lr = await lastRow();
  await hold(lr[0], lr[1]);
  check('A long press on the list’s bottom row opens its options too', (await st()).menu, [lr, await st()]);
  await page.waitForTimeout(800); await key(10009); await page.waitForTimeout(300);
  const pickRows = async (n, from = 2) => { for (let i = from; i < from + n; i++) { const c = await page.evaluate(i => { const r = document.querySelector('.ltv-chans .ltv-row[data-i="' + i + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i); await tap(c[0], c[1]); } };
  const r1 = await page.evaluate(() => { const r = document.querySelector('.ltv-chans .ltv-row[data-i="1"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await hold(r1[0], r1[1]);
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelector('[data-action="livetv.menu.multi"]').click()); await page.waitForTimeout(300);
  await pickRows(2);
  const ms = await page.evaluate(() => ({ count: (document.querySelector('.ltv-multi-count') || {}).textContent, picked: [...document.querySelectorAll('.ltv-row.is-picked')].map(r => +r.getAttribute('data-n')), btns: [...document.querySelectorAll('.ltv-multi-btn b')].map(b => b.textContent), playing: HomeDeckLive.state().playing }));
  await page.screenshot({ path: root + '.local/qa/mobile-several.png' });
  check('Select several…: taps pick channels (not play them), and a bar says how many and what can be done', ms.count === '3 channels selected' && ms.picked.length === 3 && ms.btns.join() === 'Hide,Favourite,Add to a group…,Done', ms);
  await page.evaluate(() => document.querySelector('.ltv-multi-btn[data-i="0"]').click()); await page.waitForTimeout(400);
  const hid = await page.evaluate(ns => ({ hidden: ns.map(n => FrameIPTV.isHidden(n)), bar: !!document.querySelector('.ltv-multi.is-on'), shown: [...document.querySelectorAll('.ltv-chans .ltv-row')].map(r => +r.getAttribute('data-n')) }), ms.picked);
  check('Hide hides all three at once, and the list lets them go', hid.hidden.every(Boolean) && !hid.bar && !ms.picked.some(n => hid.shown.includes(n)), hid);
  await page.evaluate(ns => ns.forEach(n => FrameIPTV.toggleHidden(n)), ms.picked);
  await key(10009); await page.waitForTimeout(300); await key(13); await page.waitForTimeout(500);
  const r2 = await page.evaluate(() => { const r = document.querySelector('.ltv-chans .ltv-row[data-i="1"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await hold(r2[0], r2[1]);
  await page.waitForTimeout(800); await page.evaluate(() => document.querySelector('[data-action="livetv.menu.multi"]').click()); await page.waitForTimeout(300);
  await pickRows(1);
  const two = await page.evaluate(() => [...document.querySelectorAll('.ltv-row.is-picked')].map(r => +r.getAttribute('data-n')));
  await page.evaluate(() => document.querySelector('.ltv-multi-btn[data-i="2"]').click()); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('.ltp-row')].find(r => r.classList.contains('is-new')).click()); await page.waitForTimeout(400);
  await page.fill('#mbInput', 'Evening'); await page.waitForTimeout(150);
  await page.evaluate(() => document.querySelector('[data-z="wact"][data-i="0"]').click()); await page.waitForTimeout(600);
  const grp = await page.evaluate(ns => { const g = FrameIPTV.sets().find(x => x.name === 'Evening'); return { made: !!g, all: !!g && ns.every(n => FrameIPTV.inSet(g.id, n)), count: g ? g.list.length : 0 }; }, two);
  check('Add to a group… → New group… puts both picked channels in the new group', two.length === 2 && grp.made && grp.all && grp.count === 2, [two, grp]);
  /* A channel's options and the lists from them: no row picked out, all the rows, scrolled by the phone itself. */
  await page.evaluate(() => { for (let i = 1; i <= 40; i++) FrameIPTV.addSet('Group ' + i, 0); });
  for (let i = 0; i < 3 && !(await st()).panel; i++) { await key(13); await page.waitForTimeout(400); }
  await page.evaluate(() => HomeDeckLive.options(1)); await page.waitForTimeout(400);
  const mlit = await page.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].filter(e => getComputedStyle(e).boxShadow !== 'none' || !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)).length);
  await page.evaluate(() => document.querySelector('[data-action="livetv.menu.sets"]').click()); await page.waitForTimeout(500);
  const gl = await page.evaluate(() => { const l = document.querySelector('.ltv-pick.is-on .ltp-list'), f = l && l.querySelector('.ltp-row.is-focus'); return { rows: l ? l.querySelectorAll('.ltp-row').length : 0, scrollable: !!l && l.scrollHeight > l.clientHeight + 1, lit: f ? getComputedStyle(f).boxShadow : 'none', top: l ? l.scrollTop : -1 }; });
  const gc = await page.evaluate(() => { const r = document.querySelector('.ltv-pick.is-on .ltp-list').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.7]; });
  await touch('touchStart', gc[0], gc[1]); for (let i = 1; i <= 12; i++) { await touch('touchMove', gc[0], gc[1] - 200 * i / 12); await page.waitForTimeout(16); }
  await touch('touchEnd'); await page.waitForTimeout(700);
  const gl2 = await page.evaluate(() => ({ top: document.querySelector('.ltv-pick.is-on .ltp-list').scrollTop, keys: 0, focusAt: [...document.querySelectorAll('.ltv-pick.is-on .ltp-row')].findIndex(r => r.classList.contains('is-focus')) }));
  check('A channel’s options and its Add to a group… list pick out no row; the list has all its rows (40 groups and more) and the phone scrolls it under the finger, moving no focus', mlit === 0 && gl.rows >= 41 && gl.scrollable && gl.lit === 'none' && gl2.top > gl.top + 40 && gl2.focusAt === 0, [mlit, gl, gl2]);
  await key(10009); await page.waitForTimeout(300); await key(10009); await page.waitForTimeout(300);
  /* The row of groups, upright: scrolled sideways by the phone itself; a drag moves no group, a tap chooses one and keeps it in sight. */
  for (let i = 0; i < 3 && !(await st()).panel; i++) { await key(13); await page.waitForTimeout(400); }
  const tv0 = await page.evaluate(() => { const v = document.querySelector('.ltv-tabview'); return { sw: v.scrollWidth, cw: v.clientWidth, sl: v.scrollLeft, sel: document.querySelector('.ltv-tab.is-sel .ltv-name').textContent, arrows: getComputedStyle(document.querySelector('.ltv-tabs'), '::after').display }; });
  const tvc = await page.evaluate(() => { const r = document.querySelector('.ltv-tabview').getBoundingClientRect(); return [r.left + r.width * 0.8, r.top + r.height / 2]; });
  await touch('touchStart', tvc[0], tvc[1]); for (let i = 1; i <= 12; i++) { await touch('touchMove', tvc[0] - 160 * i / 12, tvc[1]); await page.waitForTimeout(16); }
  await touch('touchEnd'); await page.waitForTimeout(700);
  const tv1 = await page.evaluate(() => { const v = document.querySelector('.ltv-tabview'); return { sl: v.scrollLeft, sel: document.querySelector('.ltv-tab.is-sel .ltv-name').textContent }; });
  const pickTab = await page.evaluate(() => { const v = document.querySelector('.ltv-tabview').getBoundingClientRect(); const t = [...document.querySelectorAll('.ltv-tab')].find(e => { const r = e.getBoundingClientRect(); return r.left > v.left + 20 && r.right < v.right - 20 && !e.classList.contains('is-sel'); }); const r = t.getBoundingClientRect(); return { name: t.querySelector('.ltv-name').textContent, at: [r.left + r.width / 2, r.top + r.height / 2] }; });
  await tap(pickTab.at[0], pickTab.at[1]); await page.waitForTimeout(400);
  const tv2 = await page.evaluate(() => { const v = document.querySelector('.ltv-tabview').getBoundingClientRect(), s = document.querySelector('.ltv-tab.is-sel'), r = s.getBoundingClientRect(); return { sel: s.querySelector('.ltv-name').textContent, seen: r.left >= v.left - 1 && r.right <= v.right + 1 }; });
  check('Upright, the groups scroll sideways under the finger (no arrows, no group moved by it), and a tap chooses one, kept in sight', tv0.sw > tv0.cw && tv0.arrows === 'none' && tv1.sl > tv0.sl + 60 && tv1.sel === tv0.sel && tv2.sel === pickTab.name && tv2.seen, [tv0, tv1, pickTab.name, tv2]);
  /* No Home in the phone app, not even for the moment before its scripts run: hidden from <head>. */
  check('Home is never drawn in the phone app, hidden from the page’s head before any script', await page.evaluate(() => /\.home,\.bg\{visibility:hidden/.test(document.head.innerHTML) && getComputedStyle(document.querySelector('.home')).visibility === 'hidden'));
  /* Recordings held upright, on a device with storage: the free space beside the title, not over the tabs. */
  const rp = await ctx.newPage();
  rp.on('pageerror', e => errors.push(String(e)));
  await rp.setViewportSize({ width: 412, height: 915 });
  await rp.addInitScript(mockBridge);
  await rp.addInitScript(() => {
    const files = {}, enc = t => btoa(unescape(encodeURIComponent(t)));
    Object.assign(window.HomeDeckAndroid, {
      fsStorages: () => JSON.stringify([{ label: 'Box storage', type: 'EXTERNAL', state: 'MOUNTED', free: 12e9, total: 64e9 }]),
      fsOp: (name, args, id) => { const a = JSON.parse(args); let v = '';
        if (name === 'b64') files[a.path] = a.append && files[a.path] ? btoa(atob(files[a.path]) + atob(a.data)) : a.data;
        else if (name === 'text') files[a.path] = enc(a.text);
        else if (name === 'read') v = files[a.path] || '';
        else if (name === 'size') v = String(files[a.path] ? atob(files[a.path]).length : 0);
        else if (name === 'del') delete files[a.path];
        else if (name === 'move') { files[a.to] = files[a.from]; delete files[a.from]; }
        setTimeout(() => window.HomeDeckIO && HomeDeckIO.done(id, null, v), 5); }
    });
  });
  await rp.goto(preview.baseURL + '/home/');
  await rp.waitForFunction(() => window.HomeDeckLive && HomeDeckLive.state().view === 'livetv', null, { timeout: 15000 });
  await rp.waitForTimeout(800);
  /* With storage, a tap shows Record: what plays is recorded, the button says Stop recording. */
  await rp.touchscreen.tap(206, 300); await rp.waitForTimeout(400);
  const recBtn = await rp.evaluate(() => { const b = document.querySelector('.mb-extra [data-mobile="record"]'), r = b.getBoundingClientRect(); return { shown: getComputedStyle(b).display !== 'none', at: [r.left + r.width / 2, r.top + r.height / 2], text: b.textContent }; });
  if (recBtn.shown) { await rp.touchscreen.tap(recBtn.at[0], recBtn.at[1]); await rp.waitForTimeout(1200); }
  const recd = await rp.evaluate(() => ({ list: FrameRecord.list().length, text: document.querySelector('.mb-extra [data-mobile="record"]').textContent, on: document.querySelector('.mb-extra [data-mobile="record"]').classList.contains('is-on') }));
  check('With storage, Record shows with the controls; a tap records what plays and it says Stop recording', recBtn.shown && recBtn.text === 'Record' && recd.list >= 1 && recd.text === 'Stop recording' && recd.on, [recBtn, recd]);
  const nt = await rp.evaluate(() => { const n = document.getElementById('ltvNote'), e = document.querySelector('.mb-extra'), a = n.getBoundingClientRect(), b = e.getBoundingClientRect(); return { on: n.classList.contains('is-on'), text: n.textContent, noteTop: Math.round(a.top), rowBottom: Math.round(b.bottom), clear: a.top >= b.bottom || a.bottom <= b.top || a.right <= b.left || a.left >= b.right }; });
  check('Its note (Recording: …) shows under the row of buttons, not behind them', nt.on && /Recording/.test(nt.text) && nt.clear, nt);
  if (recd.on) { await rp.touchscreen.tap(recBtn.at[0], recBtn.at[1]); await rp.waitForTimeout(600); }
  await rp.touchscreen.tap(206, 300); await rp.waitForTimeout(300);
  await rp.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 13 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 13 }); document.dispatchEvent(u); });
  await rp.waitForTimeout(400);
  const rb = await rp.evaluate(() => { const b = document.querySelector('.ltv-recbtn.is-on'), f = document.querySelector('.ltv-findbtn'), st = document.getElementById('stage'), k = st.getBoundingClientRect().width / st.offsetWidth; return { w: Math.round(b.getBoundingClientRect().width / k), fw: Math.round(f.getBoundingClientRect().width / k), name: getComputedStyle(b.querySelector('.ltv-name')).display }; });
  check('In the phone app Recordings is a round button like Search, leaving the groups room', rb.w === rb.fw && rb.name === 'none', rb);
  await rp.evaluate(() => document.querySelector('[data-z="ltrecbtn"]').click());
  await rp.waitForFunction(() => !!document.querySelector('.lrv-space svg'), null, { timeout: 8000 }).catch(() => {});
  await rp.screenshot({ path: root + '.local/qa/mobile-upright-recordings.png' });
  const rv = await rp.evaluate(() => { const box = e => e.getBoundingClientRect(), sp = document.querySelector('.lrv-space'), tabs = [...document.querySelectorAll('.lrv-tab')], over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return { space: !!(sp && sp.querySelector('svg')), hits: sp ? tabs.filter(t => over(box(t), box(sp))).length : -1, out: [...document.querySelectorAll('.lrv-head, .lrv-head *, .lrv-tab, .lrv-list')].filter(e => { const r = box(e); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(e => e.className.baseVal !== undefined ? e.className.baseVal : e.className) }; });
  check('Upright, Recordings show the free space beside the title, over none of the tabs, and nothing sticks out', rv.space && rv.hits === 0 && !rv.out.length, rv);
  /* Recordings by touch: a tab is tapped, the list scrolls with the finger, no row picked out. */
  await rp.evaluate(() => { const now = Date.now(), items = Array.from({ length: 16 }, (_, i) => ({ id: 'r' + i, kind: 'done', t: 'A sample programme ' + (i + 1), c: 'Sample', s: now - (i + 1) * 3600000, e: now - (i + 1) * 3600000 + 1800000, bytes: 13e6, u: 'http://x/' + i, secs: 1800 })); FrameRecord.list = () => items; });
  const tabAt = async cat => rp.evaluate(c => { const r = document.querySelector('.lrv-tab[data-cat="' + c + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, cat);
  let ta = await tabAt('plan'); await rp.touchscreen.tap(ta[0], ta[1]); await rp.waitForTimeout(400);
  const selPlan = await rp.evaluate(() => (document.querySelector('.lrv-tab.is-sel') || {}).getAttribute('data-cat'));
  ta = await tabAt('done'); await rp.touchscreen.tap(ta[0], ta[1]); await rp.waitForTimeout(400);
  const rr = await rp.evaluate(() => { const f = document.querySelector('.lrv-row.is-focus'); return { sel: document.querySelector('.lrv-tab.is-sel').getAttribute('data-cat'), rows: document.querySelectorAll('.lrv-row').length, lit: f ? getComputedStyle(f).boxShadow : 'none', count: getComputedStyle(document.querySelector('.lrv-count') || document.body).display }; });
  const recY = () => rp.evaluate(() => { const m = /translate3d\(0(?:px)?,\s*(-?[\d.]+)px/.exec((document.querySelector('.lrv-slide') || { style: {} }).style.transform || ''); return m ? -m[1] : 0; });
  const lc = await rp.evaluate(() => { const r = document.querySelector('.lrv-list').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const recY0 = await recY();
  const cdp2 = await ctx.newCDPSession(rp);
  await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: lc[0], y: lc[1] + 80 }] });
  for (let i = 1; i <= 8; i++) await cdp2.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: lc[0], y: lc[1] + 80 - 160 * i / 8 }] });
  await rp.waitForTimeout(200); await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await rp.waitForTimeout(400);
  const recY1 = await recY();
  check('Recordings by touch: a tab is tapped, all of them are listed with no row picked out, and the list scrolls with the finger', selPlan === 'plan' && rr.sel === 'done' && rr.rows === 16 && rr.lit === 'none' && recY1 > recY0 + 100, [selPlan, rr, recY0, recY1]);
  check('No page errors', !errors.length, errors);
  await ctx.close();
} finally {
  await preview.close();
}
const failed = results.filter(r => !r.pass).length;
console.log(results.length - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
