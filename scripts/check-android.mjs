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
  check('The Home button row says it is off', /Google TV Home/.test(sysText) && await page.evaluate(() => { const r = document.querySelector('[data-action="system.device.home"] .set-status'); return !!r && r.textContent === 'Off' && getComputedStyle(r).display !== 'none'; }));
  for (let i = 0; i < 12 && !(await page.evaluate(() => !!document.querySelector('[data-action="system.device.home"].is-focus'))); i++) await page.evaluate(() => ShoreQA.nav('down'));
  check('Focused, the panel says how to turn it on', await page.evaluate(() => /Accessibility/.test((document.getElementById('appearanceDetail') || {}).textContent || '')), await page.evaluate(() => (document.getElementById('appearanceDetail') || {}).textContent));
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

  // Timeshift, recordings, the storage test, volume keys and HDMI on Android, with a stand-in for the
  // box: its storage in memory (Store.java), parts downloaded "by the box" through the test server, and
  // the recording's files answered at https://homedeck.files/ as MainActivity does.
  const lp = await preview.browser.newPage({ viewport: { width: 1920, height: 1080 } });
  lp.on('pageerror', e => errors.push(String(e)));
  await lp.route('**/home/', async route => { const res = await route.fetch(); await route.fulfill({ response: res, body: android(await res.text()) }); });
  await lp.route('**/home/device.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/device.js', 'utf8') }));
  await lp.route('**/home/android.js', route => route.fulfill({ contentType: 'text/javascript', body: readFileSync(root + 'android/web/android.js', 'utf8') }));
  await lp.route('file:///homedeck-icon/**', route => route.fulfill({ status: 404, body: '' }));
  const parts = [...Array(10).keys()].map(i => readFileSync(root + 'scripts/fixtures/shift/s' + i + '.ts'));
  const H = { 'Access-Control-Allow-Origin': '*' };
  let t0 = 0;
  await lp.route('http://shift.example/**', route => { const u = route.request().url();
    if (u.endsWith('/list.m3u8')) return route.fulfill({ headers: H, contentType: 'text/plain', body: '#EXTM3U\n#EXTINF:-1 group-title="News",Harbour News\nhttp://shift.example/a/index.m3u8\n#EXTINF:-1 group-title="News",Bay Sport\nhttp://shift.example/b/index.m3u8\n' });
    if (u.endsWith('/index.m3u8')) return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900000,RESOLUTION=1280x720\nhi.m3u8\n' });
    if (u.endsWith('/hi.m3u8')) { if (!t0) t0 = Date.now(); const top = Math.min(9, 2 + Math.floor((Date.now() - t0) / 2000)), first = Math.max(0, top - 2);
      return route.fulfill({ headers: H, contentType: 'application/vnd.apple.mpegurl', body: '#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:' + (100 + first) + '\n' + [...Array(top - first + 1).keys()].map(i => '#EXTINF:2.000,\nseg' + (100 + first + i) + '.ts').join('\n') + '\n' }); }
    const m = /\/seg1(\d\d)\.ts$/.exec(u);
    if (m) return route.fulfill({ headers: H, contentType: 'video/mp2t', body: parts[+m[1]] });
    return route.fulfill({ status: 404, headers: H }); });
  await lp.route('https://homedeck.files/**', async route => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
    const b64 = await lp.evaluate(p => { const f = __fs[p]; if (!f) return null; let s = ''; for (let i = 0; i < f.length; i += 32768) s += String.fromCharCode.apply(null, f.subarray(i, i + 32768)); return btoa(s); }, path);
    if (b64 === null) return route.fulfill({ status: 404, headers: H, body: '' });
    return route.fulfill({ status: 200, headers: H, contentType: /\.m3u8$/.test(path) ? 'application/vnd.apple.mpegurl' : 'video/mp2t', body: Buffer.from(b64, 'base64') });
  });
  await lp.addInitScript(mockBridge);
  await lp.addInitScript(() => {
    const B = window.HomeDeckAndroid, fs = window.__fs = {}, ops = window.__ops = [], box = window.__box = { wake: [], busy: [], back: 0, keys: [], hdmi: [] };
    window.__hdmi = 'none';
    const reply = (id, err, val) => setTimeout(() => window.HomeDeckIO && HomeDeckIO.done(id, err || '', val === undefined ? '' : String(val)), 2);
    const bin = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
    const ok = p => /^(Box storage|USB drive)\//.test(p) && !/\.\./.test(p);
    B.fsStorages = () => JSON.stringify([{ label: 'Box storage', type: 'EXTERNAL', state: 'MOUNTED', free: 5e9, total: 8e9 }]);
    B.fsOp = (name, json, id) => {
      const a = JSON.parse(json); ops.push(name);
      const p = a.path || a.from;
      if (p && !ok(p)) return reply(id, 'NotFoundError: ' + p);
      if (name === 'mkdir' || name === 'del') { if (name === 'del') delete fs[a.path]; return reply(id); }
      if (name === 'rmdir') { Object.keys(fs).forEach(k => { if (k.indexOf(a.path + '/') === 0) delete fs[k]; }); return reply(id); }
      if (name === 'text') { fs[a.path] = bin(a.text); return reply(id); }
      if (name === 'b64') { const d = bin(atob(a.data)), old = a.append && fs[a.path] ? fs[a.path] : new Uint8Array(0), n = new Uint8Array(old.length + d.length); n.set(old); n.set(d, old.length); fs[a.path] = n; return reply(id); }
      if (name === 'read') { const f = fs[a.path]; if (!f) return reply(id, 'NotFoundError'); let s = ''; for (let i = 0; i < f.length; i += 32768) s += String.fromCharCode.apply(null, f.subarray(i, i + 32768)); return reply(id, '', btoa(s)); }
      if (name === 'size') return fs[a.path] ? reply(id, '', fs[a.path].length) : reply(id, 'NotFoundError');
      if (name === 'move') { if (!fs[a.from]) return reply(id, 'NotFoundError'); fs[a.to] = fs[a.from]; delete fs[a.from]; return reply(id); }
      if (name === 'fetch') { const x = new XMLHttpRequest(); x.open('GET', a.url); x.responseType = 'arraybuffer';
        x.onload = () => { if (x.status !== 200) return reply(id, 'HTTP ' + x.status); fs[a.path] = new Uint8Array(x.response); reply(id, '', x.response.byteLength); };
        x.onerror = () => reply(id, 'network'); x.send(); return; }
      reply(id, 'unknown ' + name);
    };
    B.wakeSet = t => box.wake.push(JSON.parse(t));
    B.wokeAt = () => 0;
    B.busy = on => box.busy.push(on);
    B.toBack = () => { box.back++; };
    B.wantKey = (n, on) => box.keys.push(n + ':' + on);
    B.hdmi = n => { box.hdmi.push(n); return window.__hdmi; };
    /* The native player plays as soon as it is asked to. */
    B.avPrepare = () => { __calls.push(['avPrepare']); setTimeout(() => window.HomeDeckAV && HomeDeckAV.emit(window.__gen, 'prepared', ''), 10); };
    try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
      localStorage.setItem('cleanframe.iptv.v1', JSON.stringify({ url: 'http://shift.example/list.m3u8', last: 'http://shift.example/a/index.m3u8' }));
      localStorage.setItem('cleanframe.shift.v1', JSON.stringify({ minutes: 30 })); } } catch (e) { /* first run only */ }
  });
  await lp.goto(preview.baseURL + '/home/');
  await lp.waitForFunction(() => window.ShoreQA && ShoreQA.ready && ShoreQA.ready(), null, { timeout: 15000 });
  const key = c => lp.evaluate(k => { HomeDeckKey('keydown', k, false); HomeDeckKey('keyup', k, false); }, c);
  check('On Android timeshift and recordings are there: the box’s storage is listed, the recorder and the recordings are supported', await lp.evaluate(() => FrameShift.supported() && FrameRecord.supported() && !!window.HomeDeckWake));

  await lp.evaluate(() => ShoreQA.scene('settings'));
  await lp.waitForFunction(() => ShoreQA.actions().includes('settings.group.connections'));
  await lp.evaluate(() => ShoreQA.activate('settings.group.connections'));
  await lp.waitForFunction(() => ShoreQA.actions().includes('conn.livetv'));
  await lp.evaluate(() => ShoreQA.activate('conn.livetv'));
  await lp.waitForFunction(() => ShoreQA.state().settingsGroup === 'livetv');
  const ltv = await lp.evaluate(() => ({ actions: ShoreQA.actions(), text: document.body.innerText }));
  check('Settings → Live TV on Android has Timeshift, the recordings’ late margin and the storage test, in the box’s words', ['livetv.shift', 'livetv.reclate', 'livetv.usbprobe'].every(a => ltv.actions.includes(a)) && /Timeshift: 30 minutes/.test(ltv.text) && /Timeshift storage test/.test(ltv.text) && !/USB timeshift test/.test(ltv.text), ltv.actions);

  // Live TV: the channel plays on the native player and is recorded to the box's storage.
  await lp.evaluate(() => ShoreQA.activate('livetv.open'));
  await lp.waitForFunction(() => __calls.some(c => c[0] === 'avOpen' && /a\/index\.m3u8$/.test(c[1])), null, { timeout: 15000 });
  await lp.waitForFunction(() => FrameShift.status().seconds >= 4, null, { timeout: 20000 });
  let r = await lp.evaluate(() => ({ files: Object.keys(__fs).sort(), ops: __ops.slice(), st: FrameShift.status(), list: __fs['Box storage/HomeDeck-timeshift/rec1.m3u8'] ? new TextDecoder().decode(__fs['Box storage/HomeDeck-timeshift/rec1.m3u8']) : '' }));
  check('The channel is recorded to the box’s storage while it plays: the box downloads each part into a file (no part goes through the page)', r.st.drive === 'Box storage' && r.files.includes('Box storage/HomeDeck-timeshift/g1p0.ts') && /g1p1\.ts\n/.test(r.list) && r.ops.includes('fetch') && r.ops.includes('move') && r.ops.filter(o => o === 'b64').length <= 1, r);
  await key(19);
  await lp.waitForTimeout(1500);
  await key(415);
  await lp.waitForFunction(() => { const v = document.querySelector('video.ltv-shift-video'); return v && v.currentTime > 0.5 && !v.paused; }, null, { timeout: 25000 });
  r = await lp.evaluate(() => ({ closed: __calls.some(c => c[0] === 'avClose'), pos: FrameShift.position() }));
  check('Pause, then Play: the native player stops and hls.js plays the recording from the box’s files', r.closed && r.pos >= 0, r);
  await key(38);
  await lp.waitForTimeout(400);
  check('▲ goes back to live on the native player', await lp.evaluate(() => !document.querySelector('video.ltv-shift-video') && __calls.slice(-6).some(c => c[0] === 'avPlay')));
  await key(10009); await key(10009);
  await lp.waitForTimeout(600);
  check('Leaving Live TV deletes the recording from the box', await lp.evaluate(() => !Object.keys(__fs).some(k => /HomeDeck-timeshift\/.*\.(ts|m3u8|part)$/.test(k))), await lp.evaluate(() => Object.keys(__fs)));

  // Recordings: the box gets the alarm, keeps HomeDeck running, and the recording is made to its storage.
  const plan = await lp.evaluate(async () => {
    FrameRecord.setTiming(500, 1500);
    const now = Date.now(), later = FrameRecord.add({ s: now + 3600000, e: now + 5400000, t: 'Late Feature' }, { url: 'http://shift.example/b/index.m3u8', name: 'Bay Sport' });
    await new Promise(r => setTimeout(r, 900));
    const wake = __box.wake[__box.wake.length - 1] || [];
    FrameRecord.add({ s: now + 1500, e: now + 7000, t: 'Evening Report' }, { url: 'http://shift.example/a/index.m3u8', name: 'Harbour News' });
    return { wake, want: later.s - 500 - 30000 };
  });
  check('A planned recording sets the box’s alarm, 30 seconds before it starts', plan.wake.includes(plan.want), plan);
  await lp.waitForFunction(() => { HomeDeckPulse(); return FrameRecord.list().some(x => x.kind === 'rec'); }, null, { timeout: 20000, polling: 500 });
  check('A recording near or under way keeps HomeDeck running on the box (its recording service)', await lp.evaluate(() => __box.busy.includes(true)));
  await lp.waitForFunction(() => { HomeDeckPulse(); return FrameRecord.list().some(x => x.kind === 'done' && x.t === 'Evening Report'); }, null, { timeout: 30000, polling: 500 });
  r = await lp.evaluate(() => ({ done: FrameRecord.list().find(x => x.t === 'Evening Report'), files: Object.keys(__fs).filter(k => /HomeDeck-recordings/.test(k)) }));
  check('The recording is made to the box’s storage and joins Recordings', r.done.secs > 0 && r.files.some(f => /\.ts$/.test(f)) && r.files.some(f => /\.m3u8$/.test(f)), r);
  check('The pulse from the box’s service runs the recorder and the timeshift without errors', await lp.evaluate(() => { try { HomeDeckPulse(); return true; } catch (e) { return false; } }));

  // The storage test.
  const probe = await lp.evaluate(() => new Promise(res => { FrameUsbProbe.start({ name: 'Harbour News', url: 'http://shift.example/a/index.m3u8' }, r => { if (r.done) res(r.steps.map(s => s.id + ':' + s.state)); }); setTimeout(() => res(FrameUsbProbe.current().steps.map(s => s.id + ':' + s.state + ' ' + s.detail)), 60000); }));
  check('The storage test checks the box: storage, writing, fetching the channel, hls.js from the storage, clean up; the TV-player steps are skipped', probe.join() === 'drive:ok,write:ok,fetch:ok,file:skip,grow:skip,hls:ok,mse:ok,clean:ok', probe);

  // The remote's volume keys and HDMI.
  const vol = await lp.evaluate(() => { tizen.tvinputdevice.registerKey('VolumeUp'); tizen.tvinputdevice.unregisterKey('VolumeUp'); return __box.keys.slice(-2); });
  check('The page’s volume key registration reaches the box (Spotify’s volume on Now playing)', vol.join() === 'VolumeUp:true,VolumeUp:false', vol);
  const hd = await lp.evaluate(() => new Promise(r => { window.__hdmi = ''; FrameDevice.launchApp('hdmi-2', e => r({ e, asked: __box.hdmi.slice() })); }));
  check('On a Google TV television an HDMI shortcut opens that input', !hd.e && hd.asked.join() === '2', hd);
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
