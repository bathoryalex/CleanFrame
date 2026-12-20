/* HomeDeck relay: a small private stand-in for the part of ntfy.sh HomeDeck uses, on Cloudflare Workers.

   Why: since 16 December 2026 ntfy.sh refuses messages published from web pages (HTTP 403 "blocked"), and
   HomeDeck's phone pages and the TV's backup publish from web pages. This relay is run by the owner of a
   copy, on their own Cloudflare account, and answers only requests that carry its secret key.

   The key is the first part of every address, so HomeDeck uses `https://<relay>/<key>` where it used
   `https://ntfy.sh`, and nothing else in the app changes:
     POST|PUT /<key>/<topic>            a message (the body as text), or a file with a Filename header
     GET      /<key>/<topic>/json?poll=1&since=all|<unix seconds>|<message id>   the messages, one JSON per line
     GET      /<key>/<topic>/json?since=…   the same as a stream: an "open" line, then messages as they come,
                                            for up to a minute; the TV opens it again
     GET      /file/<topic>/<id>/<token>   a file; its address is in the message and needs no key
   Messages and files are deleted after 12 hours. Channels are named framehome-…, as the TV makes them.
   Setup: docs/relay.md. */
import { DurableObject } from 'cloudflare:workers';

const TOPIC = /^framehome-[A-Za-z0-9_-]{6,80}$/;
const KEEP = 12 * 3600;                  // seconds a message stays
const MAX_TEXT = 16384;                  // bytes of a text message
const MAX_FILE = 16 * 1024 * 1024;       // bytes of one file
const MAX_TOPIC_BYTES = 64 * 1024 * 1024; // bytes of files on one channel
const MAX_MESSAGES = 2000;               // messages on one channel
const CHUNK = 1000000;                   // a stored file is split into rows of this size (a row holds 2 MB)
const STREAM_FOR = 55000, STREAM_EVERY = 5000, KEEPALIVE = 25000;

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS', 'Access-Control-Allow-Headers': '*', 'Access-Control-Max-Age': '86400' };
function json(status, body) { return new Response(JSON.stringify(body) + '\n', { status, headers: { ...CORS, 'Content-Type': 'application/json' } }); }
function fail(status, error) { return json(status, { http: status, error }); }
function rid(n = 12) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', b = crypto.getRandomValues(new Uint8Array(n));
  let s = ''; for (const x of b) s += chars[x % 62]; return s;
}
function now() { return Math.floor(Date.now() / 1000); }
function sameKey(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  return x.length === y.length && crypto.subtle.timingSafeEqual(x, y);
}
function clean(s, max) { return String(s || '').replace(/[^\x20-\x7e]/g, '').slice(0, max); }
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url), parts = url.pathname.split('/').filter(Boolean);

    if (parts[0] === 'file' && parts.length === 4 && req.method === 'GET') {
      if (!TOPIC.test(parts[1]) || !/^[A-Za-z0-9]{12}$/.test(parts[2]) || !/^[A-Za-z0-9]{24}$/.test(parts[3])) return fail(404, 'not found');
      const f = await env.TOPICS.get(env.TOPICS.idFromName(parts[1])).file(parts[2], parts[3]);
      if (!f) return fail(404, 'not found');
      return new Response(f.data, { headers: { ...CORS, 'Content-Type': f.type || 'application/octet-stream', 'Content-Length': String(f.data.byteLength), 'Cache-Control': 'private, max-age=3600' } });
    }

    if (!env.RELAY_KEY || String(env.RELAY_KEY).length < 20 || parts.length < 2 || !sameKey(parts[0], env.RELAY_KEY)) return fail(403, 'forbidden');
    const topic = parts[1];
    if (!TOPIC.test(topic)) return fail(400, 'bad channel');
    const room = env.TOPICS.get(env.TOPICS.idFromName(topic));

    if (parts.length === 2 && (req.method === 'POST' || req.method === 'PUT')) {
      const name = req.headers.get('Filename') || req.headers.get('X-Filename') || '';
      const size = +(req.headers.get('Content-Length') || 0);
      if (size > (name ? MAX_FILE : MAX_TEXT)) return fail(413, 'too large');
      const body = await req.arrayBuffer();
      if (body.byteLength > (name ? MAX_FILE : MAX_TEXT)) return fail(413, 'too large');
      let text = '';
      if (!name) { try { text = new TextDecoder('utf-8', { fatal: true }).decode(body); } catch (e) { return fail(400, 'not text'); } }
      const r = await room.publish({
        topic, text, base: url.origin,
        title: clean(req.headers.get('Title') || req.headers.get('X-Title'), 200),
        tags: clean(req.headers.get('Tags') || req.headers.get('X-Tags'), 400).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10),
        file: name ? { name: clean(name, 100), type: clean((req.headers.get('Content-Type') || '').split(';')[0], 80), data: body } : null
      });
      return r.error ? fail(r.status, r.error) : json(200, r.message);
    }

    if (parts.length === 3 && parts[2] === 'json' && req.method === 'GET') {
      const since = url.searchParams.get('since') || '';
      const head = { ...CORS, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' };
      if (url.searchParams.has('poll')) {
        const list = await room.list(since || 'all');
        return new Response(list.map((m) => JSON.stringify(m) + '\n').join(''), { headers: head });
      }
      // A stream: "open", the messages since `since` (only new ones without it), then new ones as they come.
      const { readable, writable } = new TransformStream(), w = writable.getWriter(), enc = new TextEncoder();
      const line = (o) => w.write(enc.encode(JSON.stringify(o) + '\n'));
      (async () => {
        const seen = new Set(), end = Date.now() + STREAM_FOR;
        let after = since, quiet = Date.now();
        try {
          if (!after) { const old = await room.list('all'); for (const m of old) seen.add(m.id); after = old.length ? old[old.length - 1].id : 'all'; }
          await line({ id: rid(), time: now(), event: 'open', topic });
          for (;;) {
            const list = await room.list(after);
            for (const m of list) if (!seen.has(m.id)) { seen.add(m.id); await line(m); after = m.id; quiet = Date.now(); }
            if (Date.now() + STREAM_EVERY > end) break;
            if (Date.now() - quiet > KEEPALIVE) { await line({ id: rid(), time: now(), event: 'keepalive', topic }); quiet = Date.now(); }
            await sleep(STREAM_EVERY);
          }
          await w.close();
        } catch (e) { try { await w.abort(e); } catch (e2) { /* the TV went */ } }
      })();
      return new Response(readable, { headers: head });
    }
    return fail(404, 'not found');
  }
};

/* One channel: its messages and files, in the Durable Object's own SQLite storage. */
export class Topic extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS messages (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, time INTEGER, body TEXT);
      CREATE TABLE IF NOT EXISTS files (id TEXT, n INTEGER, token TEXT, type TEXT, data BLOB, PRIMARY KEY (id, n));`);
  }
  async publish({ topic, text, title, tags, file, base }) {
    this.expire();
    const count = this.sql.exec('SELECT COUNT(*) AS c FROM messages').one().c;
    if (count >= MAX_MESSAGES) return { status: 429, error: 'channel full' };
    const id = rid(), time = now(), m = { id, time, expires: time + KEEP, event: 'message', topic, message: text };
    if (title) m.title = title;
    if (tags.length) m.tags = tags;
    if (file) {
      const used = this.sql.exec('SELECT COALESCE(SUM(LENGTH(data)), 0) AS b FROM files').one().b;
      if (used + file.data.byteLength > MAX_TOPIC_BYTES) return { status: 507, error: 'channel storage full' };
      const token = rid(24), bytes = new Uint8Array(file.data);
      for (let i = 0, n = 0; i < Math.max(1, bytes.length); i += CHUNK, n++) {
        this.sql.exec('INSERT INTO files (id, n, token, type, data) VALUES (?, ?, ?, ?, ?)', id, n, token, file.type, bytes.slice(i, i + CHUNK));
      }
      m.message = text || 'You received a file: ' + file.name;
      m.attachment = { name: file.name, type: file.type, size: bytes.length, expires: time + KEEP, url: base + '/file/' + topic + '/' + id + '/' + token };
    }
    this.sql.exec('INSERT INTO messages (id, time, body) VALUES (?, ?, ?)', id, time, JSON.stringify(m));
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + (KEEP + 60) * 1000);
    return { message: m };
  }
  /* since: 'all', a time in unix seconds (messages from then on) or a message id (the ones after it). */
  async list(since) {
    this.expire();
    let rows;
    if (/^\d{1,12}$/.test(since)) rows = this.sql.exec('SELECT body FROM messages WHERE time >= ? ORDER BY seq', +since).toArray();
    else if (/^[A-Za-z0-9]{12}$/.test(since)) {
      const at = this.sql.exec('SELECT seq FROM messages WHERE id = ?', since).toArray();
      rows = at.length ? this.sql.exec('SELECT body FROM messages WHERE seq > ? ORDER BY seq', at[0].seq).toArray() : this.sql.exec('SELECT body FROM messages ORDER BY seq').toArray();
    } else rows = this.sql.exec('SELECT body FROM messages ORDER BY seq').toArray();
    return rows.map((r) => JSON.parse(r.body));
  }
  async file(id, token) {
    const rows = this.sql.exec('SELECT token, type, data FROM files WHERE id = ? ORDER BY n', id).toArray();
    if (!rows.length || !sameKey(rows[0].token, token)) return null;
    const size = rows.reduce((a, r) => a + r.data.byteLength, 0), out = new Uint8Array(size);
    let at = 0; for (const r of rows) { out.set(new Uint8Array(r.data), at); at += r.data.byteLength; }
    return { type: rows[0].type, data: out.buffer };
  }
  expire() {
    const old = now() - KEEP, gone = this.sql.exec('SELECT id FROM messages WHERE time < ?', old).toArray();
    for (const r of gone) this.sql.exec('DELETE FROM files WHERE id = ?', r.id);
    if (gone.length) this.sql.exec('DELETE FROM messages WHERE time < ?', old);
  }
  async alarm() {
    this.expire();
    const first = this.sql.exec('SELECT MIN(time) AS t FROM messages').one().t;
    if (first) await this.ctx.storage.setAlarm((first + KEEP + 60) * 1000);
    else await this.ctx.storage.deleteAll();
  }
}
