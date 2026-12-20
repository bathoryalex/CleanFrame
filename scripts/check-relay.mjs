// The private relay (relay/worker.js, docs/relay.md) in Cloudflare's local runtime, with HomeDeck and its phone
// pages in Chromium: the relay's own answers, then a backup from the TV to the phone page and back, and a
// picture from the send page, all through it. Needs wrangler: WRANGLER=/path/to/node_modules/.bin/wrangler.
// Nothing leaves this machine; the key is made up for the run.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openPreview, root } from './browser.mjs';

const WRANGLER = process.env.WRANGLER, LIVE = process.env.RELAY_LIVE === '1';
if (!WRANGLER && !LIVE) { console.log('SKIP set WRANGLER to the wrangler binary to run the relay checks (or RELAY_LIVE=1 for the published relay in .local/relay.json)'); process.exit(0); }
const results = [];
function check(name, pass, detail) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + JSON.stringify(detail).split(KEY).join('KEY').slice(0, 600)));
}
/* RELAY_LIVE=1: the published relay of .local/relay.json, whose key is never printed. */
const live = LIVE ? JSON.parse(readFileSync(root + '.local/relay.json', 'utf8')) : null;
const PORT = 8000 + Math.floor(Math.random() * 900), KEY = live ? live.key : 'checkkey-' + Math.random().toString(36).slice(2) + 'abcdefghij';
const BASE = live ? live.url.replace(/\/$/, '') : 'http://127.0.0.1:' + PORT, RELAY = BASE + '/' + KEY, state = mkdtempSync(join(tmpdir(), 'hd-relay-'));
const dev = live ? null : spawn(WRANGLER, ['dev', '--local', '--ip', '127.0.0.1', '--port', String(PORT), '--var', 'RELAY_KEY:' + KEY, '--persist-to', state],
  { cwd: root + 'relay', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = live ? 'Ready on' : ''; if (dev) { dev.stdout.on('data', d => { log += d; }); dev.stderr.on('data', d => { log += d; }); }
const until = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { try { const v = await fn(); if (v) return v; } catch (e) { /* not yet */ } if (Date.now() > end) return null; await new Promise(r => setTimeout(r, 250)); } };
let preview;
try {
  if (!(await until(() => /Ready on/.test(log), 60000))) throw Error('wrangler did not start: ' + log.slice(-800));
  const T = 'framehome-bk-check' + Math.random().toString(36).slice(2, 12);
  const post = (path, body, headers = {}) => fetch(BASE + path, { method: 'POST', body, headers });
  const lines = async r => (await r.text()).split('\n').filter(Boolean).map(l => JSON.parse(l));

  // 1) the relay itself
  check('A request without the key is refused', (await post('/wrong-key-0123456789abcdefghij/' + T, 'x')).status === 403 && (await post('/' + T + '/json', 'x')).status === 403);
  check('A channel not named framehome-… is refused', (await post('/' + KEY + '/other-topic-123456', 'x')).status === 400);
  const pr = await post('/' + KEY + '/' + T, 'one', { Origin: 'https://example.github.io' }), m1 = await pr.json();
  check('A web page may publish (the reason for the relay), and gets the message back', pr.status === 200 && m1.event === 'message' && m1.message === 'one' && /^[A-Za-z0-9]{12}$/.test(m1.id) && pr.headers.get('access-control-allow-origin') === '*', m1);
  await post('/' + KEY + '/' + T, 'two', { Title: 'Hello', Tags: 'a,b' });
  const all = await lines(await fetch(RELAY + '/' + T + '/json?poll=1&since=all'));
  const after = await lines(await fetch(RELAY + '/' + T + '/json?poll=1&since=' + m1.id));
  const fromTime = await lines(await fetch(RELAY + '/' + T + '/json?poll=1&since=' + (m1.time - 5)));
  check('Polling: since=all, since a message id and since a time, as ntfy.sh answers them', all.map(m => m.message).join() === 'one,two' && after.map(m => m.message).join() === 'two' && fromTime.length === 2 && after[0].title === 'Hello' && after[0].tags.join() === 'a,b', { all, after });
  const big = Buffer.alloc(2500000); for (let i = 0; i < big.length; i++) big[i] = (i * 7919) & 255;
  const fr = await fetch(RELAY + '/' + T, { method: 'PUT', body: big, headers: { Filename: 'clip.mp4', 'Content-Type': 'video/mp4', Tags: 'frame-home-part' } }), fm = await fr.json();
  const got = Buffer.from(await (await fetch(fm.attachment.url)).arrayBuffer());
  check('A file (2.5 MB) is kept in parts and comes back whole from its own address, without the key', fr.status === 200 && fm.attachment.size === big.length && got.equals(big) && !fm.attachment.url.includes(KEY), fm.attachment);
  check('A file address with a wrong token is not found', (await fetch(fm.attachment.url.slice(0, -1) + (fm.attachment.url.endsWith('A') ? 'B' : 'A'))).status === 404);
  check('Too large a text message is refused', (await post('/' + KEY + '/' + T, 'x'.repeat(20000))).status === 413);
  const ac = new AbortController(), seen = [];
  const streamed = (async () => { const r = await fetch(RELAY + '/' + T + '/json', { signal: ac.signal }); const rd = r.body.getReader(), dec = new TextDecoder(); let buf = ''; for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value); let i; while ((i = buf.indexOf('\n')) >= 0) { seen.push(JSON.parse(buf.slice(0, i))); buf = buf.slice(i + 1); } } })().catch(() => {});
  await until(() => seen.length >= 1, 5000);
  await post('/' + KEY + '/' + T, 'live');
  await until(() => seen.some(m => m.message === 'live'), 9000);
  ac.abort(); await streamed;
  check('A stream opens, leaves out what came before, and brings a new message within seconds', seen[0] && seen[0].event === 'open' && seen.some(m => m.message === 'live') && !seen.some(m => m.message === 'one'), seen.map(m => m.event + ':' + (m.message || '')));

  // 2) HomeDeck through it: a backup from the TV to the phone page, and back
  preview = await openPreview();
  const ctx = await preview.browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
  await ctx.route('**/home/relay.js', route => route.fulfill({ contentType: 'text/javascript', body: 'window.FrameRelay = ' + JSON.stringify(RELAY) + ';' }));
  const tv = await ctx.newPage(), errors = [];
  tv.on('pageerror', e => errors.push(String(e)));
  await tv.addInitScript(() => { window.ShoreQA = { instantSheets: true }; });
  await tv.goto(preview.baseURL + '/home/');
  await tv.waitForFunction(() => window.ShoreQA && ShoreQA.state && ShoreQA.activate, null, { timeout: 20000 });
  await tv.evaluate(() => localStorage.setItem('cleanframe.calendar.v1', JSON.stringify({ cals: [{ id: 'c1', url: 'https://calendar.example/basic.ics', name: 'Ági' }] })));
  const act = a => tv.evaluate(x => { if (!ShoreQA.activate(x)) throw Error('no action ' + x); }, a);
  const type = async text => { for (const ch of text) { const c = ch.charCodeAt(0); for (let i = 0; i < 4; i++) { if (await tv.evaluate(k => !!document.querySelector('[data-action="kb.char.' + k + '"]'), c)) { await act('kb.char.' + c); break; } await act('kb.layer'); } } };
  await tv.evaluate(() => ShoreQA.scene('settings')); await act('settings.group.system'); await act('backup.create');
  await type('pass1234'); await act('kb.ok');
  await tv.waitForFunction(() => ShoreQA.state().backup.send && ShoreQA.state().backup.send.done, null, { timeout: 20000 });
  const bk = await tv.evaluate(() => ShoreQA.state().backup);
  const frag = bk.url.slice(bk.url.indexOf('#'));
  check('The TV sends the backup to the relay, and the QR code carries the relay', bk.send.sent === bk.send.n && frag.includes('&relay=' + encodeURIComponent(RELAY)), { send: bk.send, frag: frag.replace(KEY, 'KEY') });
  check('The TV names the relay, not ntfy.sh', await tv.evaluate(() => /your relay/.test(document.body.textContent) && !/ntfy\.sh/.test(document.querySelector('.stage').textContent)));
  const phone = await ctx.newPage();
  await phone.goto('file://' + root + 'docs/backup/index.html' + frag);
  await phone.waitForFunction(() => /ok/.test(document.getElementById('eStatus').className), null, { timeout: 15000 });
  const [download] = await Promise.all([phone.waitForEvent('download'), phone.click('#eSave')]);
  const file = readFileSync(await download.path(), 'utf8');
  const dec = await tv.evaluate(t => { const r = FrameBackup.read('pass1234', t); return r.ok ? JSON.parse(r.keys['cleanframe.calendar.v1']).cals[0].name : r.code; }, file);
  check('The phone page gets the whole backup from the relay, and it decrypts', dec === 'Ági', dec);
  await act('backup.ok');
  await tv.evaluate(() => { localStorage.removeItem('cleanframe.calendar.v1'); ShoreQA.noReload = true; });
  await act('backup.restore');
  const rurl = await tv.evaluate(() => ShoreQA.state().backup.url);
  await phone.goto('about:blank');
  await phone.goto('file://' + root + 'docs/backup/index.html' + rurl.slice(rurl.indexOf('#')));
  await phone.setInputFiles('#rFile', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await phone.waitForFunction(() => !document.getElementById('rSend').disabled);
  await phone.click('#rSend');
  await phone.waitForFunction(() => /ok/.test(document.getElementById('rStatus').className), null, { timeout: 15000 });
  const back = await tv.waitForFunction(() => ShoreQA.state().view === 'wifitype' && ShoreQA.state().backup.hasFile, null, { timeout: 20000 }).then(() => true, () => false);
  check('Restore: the phone page sends the file through the relay and the TV has it', back);

  // 3) the send page puts a picture on the TV's channel, and the TV, listening to the relay's stream, takes it
  await tv.keyboard.press('Escape'); await tv.keyboard.press('Escape');
  await tv.evaluate(() => ShoreQA.scene('settings')); await act('settings.group.background'); await act('background.custom');
  const pic = await tv.evaluate(() => ShoreQA.state().relayTopic);
  const purl = await tv.evaluate(() => document.querySelector('[data-slot="qr"]') && ShoreQA.state().view);
  await phone.goto('about:blank');
  await phone.goto('file://' + root + 'docs/send/index.html#' + pic + '&relay=' + encodeURIComponent(RELAY));
  const words = await phone.evaluate(() => document.querySelector('[data-t="privacy"]').textContent);
  check('The send page names the relay, not ntfy.sh', /your relay|saját továbbítód/.test(words) && !/ntfy/.test(words), words);
  await phone.setInputFiles('#file', { name: 'sample.jpg', mimeType: 'image/jpeg', buffer: readFileSync(root + 'app/assets/wallpapers/golden.jpg') });
  await phone.waitForFunction(() => !document.getElementById('send').disabled, null, { timeout: 15000 });
  await phone.click('#send');
  await phone.waitForFunction(() => /ok/.test(document.getElementById('status').className), null, { timeout: 15000 });
  const pm = await lines(await fetch(RELAY + '/' + pic + '/json?poll=1&since=all'));
  const img = pm[0] && pm[0].attachment ? (await fetch(pm[0].attachment.url)).status : 0;
  check('The send page’s picture is on the channel with a file address that loads', pm.length === 1 && img === 200, pm);
  const onTv = await tv.waitForFunction(() => ShoreQA.state().wall === 'custom', null, { timeout: 30000 }).then(() => true, () => false);
  check('The TV, listening to the relay, sets the picture as its background', onTv && /^framehome-[a-z0-9]{20}$/.test(pic), { pic, view: purl, st: await tv.evaluate(() => ({ wall: ShoreQA.state().wall, link: document.querySelector('.phone-status') && document.querySelector('.phone-status').textContent })) });
  check('No page errors', errors.length === 0, errors);
} catch (e) {
  check('The relay checks ran', false, String(e && e.stack || e));
} finally {
  if (preview) await preview.close();
  if (dev) dev.kill('SIGTERM');
  rmSync(state, { recursive: true, force: true });
}
const failed = results.filter(r => !r.pass).length;
console.log(results.length - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
