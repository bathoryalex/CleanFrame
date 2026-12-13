// Android TV build checks in Chromium: the web app with android/web/device.js and android/web/android.js
// in place, as scripts/build-android.py packs it, over a mock of the Android bridge (MainActivity,
// Bridge, NativePlayer). No device is contacted; the Java side is checked by building the APK.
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
  const apps = [
    { pkg: 'com.google.android.youtube.tv', name: 'YouTube', tv: true, icon: 'file:///homedeck-icon/com.google.android.youtube.tv.png' },
    { pkg: 'com.example.weather', name: 'Weather Plus', tv: true, icon: 'file:///homedeck-icon/com.example.weather.png' },
    { pkg: 'com.nuvio.tv', name: 'Nuvio', tv: true, icon: '' },
    { pkg: 'com.example.phone', name: 'Phone Only', tv: false, icon: '' }
  ];
  window.__tracks = '[]'; window.__current = '[]'; window.__homeButton = false;
  window.HomeDeckAndroid = {
    version: () => 'test',
    apps: () => { calls.push(['apps']); return JSON.stringify(apps); },
    launch: pkg => { calls.push(['launch', pkg]); return apps.some(a => a.pkg === pkg) ? '' : 'missing'; },
    openSettings: () => { calls.push(['openSettings']); return ''; },
    openStockHome: () => { calls.push(['openStockHome']); return ''; },
    homeButton: () => window.__homeButton,
    openAccessibility: () => { calls.push(['openAccessibility']); return ''; },
    avOpen: (url, gen) => { calls.push(['avOpen', url, gen]); window.__gen = gen; },
    avPrepare: () => calls.push(['avPrepare']),
    avPlay: () => calls.push(['avPlay']),
    avPause: () => calls.push(['avPause']),
    avStop: () => calls.push(['avStop']),
    avClose: () => calls.push(['avClose']),
    avTracks: () => window.__tracks,
    avCurrent: () => window.__current,
    avSelectAudio: i => { calls.push(['avSelectAudio', i]); return i >= 0 && i < JSON.parse(window.__tracks).length; }
  };
}

// index.html as scripts/build-android.py writes it: its viewport, android.js before fork.js.
const VIEWPORT = /^VIEWPORT = '(.*)'$/m.exec(readFileSync(root + 'scripts/build-android.py', 'utf8'))[1];
const android = html => html.replace(/<meta name="viewport"[^>]*>/, VIEWPORT).replace('<script src="fork.js"></script>', '<script src="android.js"></script>\n<script src="fork.js"></script>');

const preview = await openPreview();
const errors = [];
try {
  const page = await preview.browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/home/', async route => {
    const res = await route.fetch(), html = await res.text();
    await route.fulfill({ response: res, body: android(html) });
  });
  await page.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await page.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await page.route('file:///homedeck-icon/**', route => route.fulfill({ status: 404, body: '' }));
  await page.addInitScript(mockBridge);
  await page.goto(preview.baseURL + '/home/');
  await page.waitForFunction(() => window.ShoreQA && ShoreQA.ready && ShoreQA.ready(), null, { timeout: 15000 });

  const base = await page.evaluate(() => ({ android: document.documentElement.classList.contains('is-android'), home: FrameDevice.homeName, av: !!(window.webapis && webapis.avplay), version: document.getElementById('buildVersion') ? document.getElementById('buildVersion').hidden : true }));
  check('The Android shim loads before the app: webapis.avplay is there, FrameDevice names Google TV Home, no preview badge', base.android && base.home === 'Google TV Home' && base.av && base.version, base);

  // The remote
  const before = await page.evaluate(() => ShoreQA.state().selected);
  await page.evaluate(() => HomeDeckKey('keydown', 39, false));
  await page.evaluate(() => HomeDeckKey('keyup', 39, false));
  const after = await page.evaluate(() => ShoreQA.state().selected);
  check('A key from MainActivity (Right, 39) moves the selection the way the Samsung remote does', before !== after, { before, after });

  // Apps
  const list = await page.evaluate(() => new Promise(r => FrameDevice.apps((e, l) => r(l))));
  const yt = list.find(a => a.brand === 'youtube'), nv = list.find(a => a.brand === 'nuvio'), other = list.find(a => a.appId === 'com.example.weather');
  check('Installed Android apps are listed; YouTube for Android TV stands for the YouTube shortcut under its Samsung id', yt && yt.appId === '9Ur5IzDKqV.TizenYouTube' && other && other.name === 'Weather Plus' && /^file:\/\/\/homedeck-icon\//.test(other.icon), list);
  check('A shortcut without a known package is matched by name (Nuvio)', nv && nv.appId === 'NuvioTV002.Nuvio', nv);
  check('Shortcuts come first, then Android TV apps, then the rest', list.map(a => a.appId).join() === ['NuvioTV002.Nuvio', '9Ur5IzDKqV.TizenYouTube', 'com.example.weather', 'com.example.phone'].join(), list.map(a => a.appId));
  const launched = await page.evaluate(() => new Promise(r => FrameDevice.launchApp('9Ur5IzDKqV.TizenYouTube', e => r({ e, calls: __calls.filter(c => c[0] === 'launch') }))));
  check('Opening the YouTube shortcut opens the Android TV YouTube app', !launched.e && launched.calls.pop()[1] === 'com.google.android.youtube.tv', launched);
  const spot = await page.evaluate(() => new Promise(r => FrameDevice.launchApp('rJeHak5zRg.Spotify', e => r(e))));
  check('A shortcut whose app is not installed says so', spot && /Spotify/.test(spot.message), spot);
  const hdmi = await page.evaluate(() => new Promise(r => FrameDevice.launchApp('hdmi-1', e => r(e))));
  check('An HDMI shortcut explains that the box has no TV inputs', hdmi && /no TV inputs/.test(hdmi.message), hdmi);
  const pkg = await page.evaluate(() => new Promise(r => FrameDevice.launchApp('com.example.weather', e => r({ e, last: __calls[__calls.length - 1] }))));
  check('Any other app opens by its package', !pkg.e && pkg.last[1] === 'com.example.weather', pkg);
  await page.evaluate(() => ShoreQA.scene && ShoreQA.scene('home'));
  await page.evaluate(() => ShoreQA.activate('util.apps'));
  await page.waitForFunction(() => ShoreQA.state().catalog.loaded);
  const ids = await page.evaluate(() => ShoreQA.state().catalog.ids);
  check('All apps shows the Android apps', ids.includes('com.example.weather') && ids.includes('youtube'), ids);

  // Settings → System
  await page.evaluate(() => ShoreQA.scene('settings'));
  await page.waitForFunction(() => ShoreQA.actions().includes('settings.group.system'));
  await page.evaluate(() => ShoreQA.activate('settings.group.system'));
  await page.waitForFunction(() => ShoreQA.state().settingsGroup === 'system');
  const sys = await page.evaluate(() => ShoreQA.actions());
  check('Settings → System has Google TV Home, Android settings and the Home button', ['system.samsung', 'system.device.settings', 'system.device.home'].every(a => sys.includes(a)), sys);
  const sysText = await page.evaluate(() => document.body.innerText);
  check('The Home button row says it is off and how to turn it on', /Accessibility/.test(sysText) && /Google TV Home/.test(sysText));
  await page.evaluate(() => ShoreQA.activate('system.device.home'));
  await page.evaluate(() => ShoreQA.activate('system.samsung'));
  const sysCalls = await page.evaluate(() => __calls.map(c => c[0]));
  check('Its rows open Accessibility and Google TV Home', sysCalls.includes('openAccessibility') && sysCalls.includes('openStockHome'), sysCalls);

  // Live TV player
  const live = await page.evaluate(async () => {
    const seen = [], host = document.createElement('div');
    document.body.appendChild(host);
    FrameIPTV.play('http://example.test/one.m3u8', host, st => seen.push(st));
    await new Promise(r => setTimeout(r, 50));
    const first = window.__gen;
    HomeDeckAV.emit(first, 'prepared', '');
    const afterPrepared = seen.slice();
    __tracks = JSON.stringify([{ index: 0, type: 'VIDEO', extra_info: '{"Width":"1920","Height":"1080","Bit_rate":"5000000"}' }, { index: 1, type: 'AUDIO', extra_info: '{"language":"hun","channels":"2","fourCC":"AAC"}' }, { index: 2, type: 'AUDIO', extra_info: '{"language":"eng","channels":"6","fourCC":"AC3"}' }]);
    __current = JSON.stringify([JSON.parse(__tracks)[0], JSON.parse(__tracks)[1]]);
    const info = FrameIPTV.info(), audio = FrameIPTV.audio(), video = FrameIPTV.hasVideo();
    const sel = i => { try { webapis.avplay.setSelectTrack('AUDIO', i); return true; } catch (e) { return false; } };
    const picked = sel(2), bad = sel(7);
    HomeDeckAV.emit(first, 'bufferingstart', ''); HomeDeckAV.emit(first, 'bufferingcomplete', '');
    FrameIPTV.play('http://example.test/two.m3u8', host, st => seen.push('2:' + st));
    await new Promise(r => setTimeout(r, 50));
    const n = seen.length;
    HomeDeckAV.emit(first, 'prepared', '');
    const stale = seen.length === n;
    HomeDeckAV.emit(window.__gen, 'preparefailed', 'ERROR_CODE_IO_BAD_HTTP_STATUS');
    FrameIPTV.stop();
    return { afterPrepared, seen, info, audio, video, picked, bad, stale, calls: __calls.filter(c => /^av/.test(c[0])).map(c => c[0] + (c[1] !== undefined ? ':' + c[1] : '')) };
  });
  check('Live TV plays through the native player: open, prepare, then play once prepared', live.afterPrepared.join() === 'loading,playing' && live.calls.slice(0, 5).join() === ['avStop', 'avClose', 'avOpen:http://example.test/one.m3u8', 'avPrepare', 'avPlay'].join(), live);
  check('The picture size and the sound tracks read as on the Samsung TV', live.info && live.info.w === 1920 && live.info.kbps === 5000 && live.audio.list.length === 2 && live.audio.cur === 1 && live.video === true, live);
  check('Choosing a sound track reaches the player; an unknown one is refused', live.picked === true && live.bad === false && live.calls.includes('avSelectAudio:2'), live.calls);
  check('Buffering is reported, a late event from the last channel is dropped, a failed start is an error', live.seen.join() === 'loading,playing,buffering,playing,2:loading,2:error' && live.stale, live.seen);
  check('Stopping stops and closes the native player', live.calls.slice(-2).join() === 'avStop,avClose', live.calls);

  // Settings → Live TV on Android: no USB timeshift, recordings or USB test, and the automatic load-ahead does not promise them.
  const lp = await preview.browser.newPage({ viewport: { width: 1920, height: 1080 } });
  lp.on('pageerror', e => errors.push(String(e)));
  await lp.route('**/home/', async route => { const res = await route.fetch(); await route.fulfill({ response: res, body: android(await res.text()) }); });
  await lp.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await lp.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await lp.route('file:///homedeck-icon/**', route => route.fulfill({ status: 404, body: '' }));
  await lp.route('http://iptv.example/**', route => route.fulfill({ status: 200, contentType: 'audio/x-mpegurl', body: '#EXTM3U\n#EXTINF:-1,Sample One\nhttp://iptv.example/one.m3u8\n' }));
  await lp.addInitScript(mockBridge);
  await lp.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://iptv.example/list.m3u8', last: '' })); } } catch (e) {} });
  await lp.goto(preview.baseURL + '/home/');
  await lp.waitForFunction(() => window.ShoreQA && ShoreQA.ready && ShoreQA.ready(), null, { timeout: 15000 });
  await lp.evaluate(() => ShoreQA.scene('settings'));
  await lp.waitForFunction(() => ShoreQA.actions().includes('settings.group.connections'));
  await lp.evaluate(() => ShoreQA.activate('settings.group.connections'));
  await lp.waitForFunction(() => ShoreQA.actions().includes('conn.livetv'));
  await lp.evaluate(() => ShoreQA.activate('conn.livetv'));
  await lp.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
  const ltv = await lp.evaluate(() => ({ actions: ShoreQA.actions(), buffer: (document.querySelector('[data-action="livetv.buffer"]') || {}).textContent || '' }));
  check('Settings → Live TV on Android has no USB timeshift, recordings or USB test', ['livetv.buffer', 'livetv.sort'].every(a => ltv.actions.includes(a)) && !['livetv.shift', 'livetv.reclate', 'livetv.usbprobe'].some(a => ltv.actions.includes(a)), ltv.actions);
  check('Automatic load-ahead on Android does not promise the timeshift recording', /automatic/.test(ltv.buffer) && /start after 6 seconds/.test(ltv.buffer) && !/timeshift|USB/i.test(ltv.buffer), ltv.buffer);
  await lp.close();

  // A phone-sized WebView: the stage fits the screen instead of widening the page.
  const phone = await preview.browser.newContext({ viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true });
  const pp = await phone.newPage();
  await pp.route('**/home/', async route => { const res = await route.fetch(); await route.fulfill({ response: res, body: android(await res.text()) }); });
  await pp.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await pp.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await pp.addInitScript(mockBridge);
  await pp.goto(preview.baseURL + '/home/');
  await pp.waitForFunction(() => window.ShoreQA && ShoreQA.ready && ShoreQA.ready(), null, { timeout: 15000 });
  const fitted = await pp.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { iw: innerWidth, vw: visualViewport.width, w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; });
  check('On a phone-sized screen the whole stage fits, not zoomed in', fitted.iw === 915 && fitted.vw === 915 && fitted.right <= 915 && fitted.bottom <= 412 && fitted.h >= 410, fitted);
  await phone.close();

  check('No page errors', errors.length === 0, errors);
} finally {
  await preview.close();
}
const failed = results.filter(r => !r.pass).length;
console.log(results.length - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
