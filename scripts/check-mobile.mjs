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
    toBack: () => calls.push(['toBack'])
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
  const cdp = await ctx.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tap = async (x, y) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(250); };
  const drag = async (x, y, dx, dy) => { await touch('touchStart', x, y); for (let i = 1; i <= 8; i++) await touch('touchMove', x + dx * i / 8, y + dy * i / 8); await touch('touchEnd'); await page.waitForTimeout(250); };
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

  await tap(450, 200);
  s = await st();
  check('A tap on the picture opens the channel list', s.panel, s);
  await page.waitForTimeout(300);
  const before = s.focus;
  const [lx, ly] = await center('#ltvChans');
  await drag(lx, ly + 60, 0, -120);
  s = await st();
  check('Dragging up through the list moves down it', s.focus && s.focus !== before, [before, s.focus]);
  const row = await center('.ltv-chans .ltv-row:nth-child(3)');
  await hold(row[0], row[1]);
  s = await st();
  const items = await page.evaluate(() => [...document.querySelectorAll('.ltv-menu.is-on .ltv-mi')].map(e => e.textContent));
  check('A long press on a channel opens its options, without the TV’s sleep timer', s.menu && items.length > 2 && !items.some(x => /Sleep timer/.test(x)), [s, items]);
  await page.evaluate(() => { const ev = k => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => k }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => k }); document.dispatchEvent(u); }; ev(10009); });
  await page.waitForTimeout(200);
  const r4 = await center('.ltv-chans .ltv-row:nth-child(4)');
  const name4 = await page.evaluate(() => document.querySelector('.ltv-chans .ltv-row:nth-child(4) .ltv-name').textContent);
  await tap(r4[0], r4[1]);
  await page.waitForTimeout(300);
  check('A tap on a channel watches it', await page.evaluate(n => document.querySelector('.ltv-banner b') && document.querySelector('.ltv-banner b').textContent === n, name4) || (await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length)) >= 2, name4);
  await tap(450, 200);
  s = await st();
  if (!s.panel) { await tap(450, 200); s = await st(); }
  await tap(760, 300);
  s = await st();
  check('A tap beside the open list closes it', !s.panel, s);
  const opens = await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length);
  await drag(450, 300, 0, -150);
  await page.waitForTimeout(400);
  check('Dragging up on the picture changes the channel once', (await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').length)) === opens + 1, await page.evaluate(() => __calls.filter(c => c[0] === 'avOpen').map(c => c[1])));

  await tap(450, 200); await tap(760, 300);
  await page.touchscreen.tap(400, 100); await page.waitForTimeout(200);
  const barOn = await page.evaluate(() => document.querySelector('.mb-bar').classList.contains('is-on'));
  check('A touch shows the bar at the right edge: channels, programme table, settings', barOn && (await page.evaluate(() => [...document.querySelectorAll('.mb-btn')].map(b => b.getAttribute('data-mobile')).join())) === 'list,guide,gear');
  const [gx, gy] = await center('.mb-btn[data-mobile="gear"]');
  await tap(gx, gy);
  s = await st();
  const back = await page.evaluate(() => (document.querySelector('#appearanceBack') || {}).textContent);
  check('Settings from the bar: Live TV’s page, its way back to Live TV', s.view === 'appearance' && s.group === 'livetv' && /Live TV/.test(back), [s, back]);
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300);
  check('Back from the settings returns to Live TV', (await st()).view === 'livetv', await st());
  await page.touchscreen.tap(400, 100); await page.waitForTimeout(150);
  const [bx, by] = await center('.mb-btn[data-mobile="guide"]');
  await tap(bx, by);
  check('The programme table from the bar', (await st()).grid, await st());
  await page.screenshot({ path: root + '.local/qa/mobile-guide.png' });
  await page.evaluate(() => { const e = new KeyboardEvent('keydown', { bubbles: true }); Object.defineProperty(e, 'keyCode', { get: () => 10009 }); document.dispatchEvent(e); const u = new KeyboardEvent('keyup', { bubbles: true }); Object.defineProperty(u, 'keyCode', { get: () => 10009 }); document.dispatchEvent(u); });
  await page.waitForTimeout(300); await tap(450, 200); await page.touchscreen.tap(400, 100); await page.waitForTimeout(400);
  await page.screenshot({ path: root + '.local/qa/mobile-list.png' });
  check('The remote’s hints are left out', await page.evaluate(() => getComputedStyle(document.getElementById('ltvHint')).display === 'none'));
  check('No page errors', !errors.length, errors);
  await ctx.close();
} finally {
  await preview.close();
}
const failed = results.filter(r => !r.pass).length;
console.log(results.length - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
