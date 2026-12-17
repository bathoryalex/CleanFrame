// HomeDeck Live TV (the phone and tablet app) in Chromium: the web app as scripts/build-android.py packs it
// for the mobile APK (android.js, then mobile.js, before fork.js), on a phone-sized landscape screen with
// touch, over a mock of the Android bridge. Taps, drags and long presses go in as real touch events (CDP).
// No device is contacted.
import { readFileSync } from 'node:fs';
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
    toBack: () => calls.push(['toBack']),
    volume: () => (window.__vol === undefined ? 7 : window.__vol) + '/15', setVolume: v => { window.__vol = v; calls.push(['setVolume', v]); }
  };
}
const VIEWPORT = /^VIEWPORT = '(.*)'$/m.exec(readFileSync(root + 'scripts/build-android.py', 'utf8'))[1];
const mobile = html => html.replace(/<meta name="viewport"[^>]*>/, VIEWPORT)
  .replace('<script src="fork.js"></script>', '<script src="android.js"></script>\n<script src="mobile.js"></script>\n<script src="fork.js"></script>');

const preview = await openPreview();
const errors = [];
try {
  /* A phone held sideways: 915 × 412 CSS pixels. */
  const ctx = await preview.browser.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  const H = { 'Access-Control-Allow-Origin': '*' };
  const names = ['Harbour News', 'City 24', 'Weather Now', 'Cinema One', 'Classic Films', 'Sport Plus', 'Motor TV', 'Kids Club'];
  const list = '#EXTM3U\n' + names.map((n, i) => '#EXTINF:-1 group-title="' + (i < 3 ? 'News' : 'Other') + '",' + n + '\nhttp://phone.example/live/' + i + '/index.m3u8').join('\n') + '\n';
  await page.route('**/home/', async route => { const res = await route.fetch(); await route.fulfill({ response: res, body: mobile(await res.text()) }); });
  await page.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await page.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await page.route('**/home/mobile.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/mobile.js', 'utf8') }));
  await page.route('http://phone.example/**', route => route.request().url().endsWith('/list.m3u8') ? route.fulfill({ headers: H, contentType: 'text/plain', body: list })
    : route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6.0,\ns.ts\n' }));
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
  check('Without a playlist it starts on Live TV’s settings, the only page, with no QR code to scan with itself', s.view === 'appearance' && s.group === 'livetv' && rows.includes('livetv.type') && !rows.includes('livetv.connect') && pivot.length <= 1, [s, rows, pivot]);
  check('The address is typed or pasted on the phone', await page.evaluate(() => /Type an address/.test(document.querySelector('[data-action="livetv.type"]').textContent) && !/on the TV/.test(document.querySelector('[data-action="livetv.type"]').textContent)));

  await page.evaluate(() => localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://phone.example/list.m3u8', last: 'http://phone.example/live/0/index.m3u8' })));
  await page.reload();
  await page.waitForFunction(() => window.HomeDeckLive && HomeDeckLive.state().view === 'livetv' && __calls.some(c => c[0] === 'avOpen'), null, { timeout: 15000 });
  s = await st();
  check('With a playlist it starts in Live TV, on the last channel', s.view === 'livetv' && /live\/0\//.test((await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').pop()[1]))), s);
  check('No Home: the stage has no home screen showing', await page.evaluate(() => getComputedStyle(document.querySelector('.ltv')).display !== 'none'));

  /* The controls over the picture. */
  await tap(450, 200);
  const ctl = () => page.evaluate(() => ({ on: document.querySelector('.mb-ui').classList.contains('is-on'), btns: [...document.querySelectorAll('.mb-ui .mb-btn')].map(b => b.getAttribute('data-mobile')),
    labels: [...document.querySelectorAll('.mb-side b')].map(b => b.textContent), vol: !document.querySelector('.mb-ui').classList.contains('no-vol') }));
  let c = await ctl();
  check('A tap on the picture shows the controls: back 10 s, pause, forward 10 s, the volume, and the channels, programme table and settings with their names', c.on && ['back10', 'playpause', 'fwd10', 'mute', 'list', 'guide', 'gear'].every(b => c.btns.includes(b)) && c.labels.join() === 'Channels,TV guide,Settings' && c.vol, c);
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
  const [lx, ly] = await center('#ltvChans');
  await drag(lx, ly + 60, 0, -120);
  s = await st();
  check('Dragging up through the list moves down it', s.focus && s.focus !== before, [before, s.focus]);
  const idx = async () => page.evaluate(() => [...document.querySelectorAll('.ltv-chans .ltv-row')].findIndex(r => r.classList.contains('is-focus')) + 0);
  await page.evaluate(() => { const ev = k => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => k }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => k }); document.dispatchEvent(u); }; for (let i = 0; i < 9; i++) ev(38); });
  await page.waitForTimeout(150);
  const i0 = await idx();
  await touch('touchStart', lx, ly + 40); await touch('touchMove', lx, ly + 25); await touch('touchMove', lx, ly + 5); await touch('touchMove', lx, ly - 15); await touch('touchEnd');
  await page.waitForTimeout(1600);
  const i1 = await idx();
  check('A quick flick runs on past the finger and slows down', i1 - i0 >= 3, [i0, i1]);
  const row = await center('.ltv-chans .ltv-row:nth-child(3)');
  await hold(row[0], row[1]);
  s = await st();
  const items = await page.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(e => e.textContent));
  check('A long press on a channel opens its options, without the TV’s sleep timer', s.menu && items.length > 2 && !items.some(x => /Sleep timer/.test(x)), [s, items]);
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
  const [gx, gy] = await center('.mb-ui .mb-btn[data-mobile="gear"]');
  await tap(gx, gy);
  s = await st();
  const back = await page.evaluate(() => (document.querySelector('#appearanceBack') || {}).textContent);
  check('Settings from the controls: Live TV’s page, its way back to Live TV, the controls gone', s.view === 'appearance' && s.group === 'livetv' && /Live TV/.test(back) && !(await ctl()).on, [s, back]);
  await page.screenshot({ path: root + '.local/qa/mobile-settings.png' });
  const sy = await center('#appearance .appearance-rows');
  const f0 = await page.evaluate(() => (document.querySelector('#appearance .set-row.is-focus') || {}).getAttribute('data-action'));
  await drag(sy[0], sy[1] + 60, 0, -110);
  const f1 = await page.evaluate(() => (document.querySelector('#appearance .set-row.is-focus') || {}).getAttribute('data-action'));
  check('Dragging up through the settings moves down them', f1 && f1 !== f0, [f0, f1]);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  check('Back from the settings returns to Live TV', (await st()).view === 'livetv', await st());
  await tap(450, 200);
  const [bx, by] = await center('.mb-ui .mb-btn[data-mobile="guide"]');
  await tap(bx, by);
  check('The programme table from the controls', (await st()).grid, await st());
  await page.screenshot({ path: root + '.local/qa/mobile-guide.png' });
  check('The remote’s hints are left out', await page.evaluate(() => getComputedStyle(document.getElementById('ltvHint')).display === 'none'));
  check('No page errors', !errors.length, errors);
  await ctx.close();
} finally {
  await preview.close();
}
const failed = results.filter(r => !r.pass).length;
console.log(results.length - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
