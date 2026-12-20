# A private relay

HomeDeck's phone pages pass what you enter on the phone (a sign-in code, an encrypted address, a picture, a backup file) to the TV through a relay, and the TV sends its backups to the phone the same way. The relay was [ntfy.sh](https://ntfy.sh). On 16 December 2026 ntfy.sh [stopped accepting messages published from web pages](https://blog.ntfy.sh/2026/12/16/abuse-cross-site-publishing/): a page on any other site gets HTTP 403 `{"code":40399,"error":"blocked"}`, with or without an account. Reading still works, and so does publishing from scripts and servers. HomeDeck's pages are web pages, and so is the TV app, so with ntfy.sh alone they can no longer send.

[`relay/worker.js`](../relay/worker.js) is a small stand-in for the part of ntfy.sh HomeDeck uses. It runs on your own Cloudflare account (the free plan is plenty for one home) and answers only requests that carry its secret key.

## How it works

- Every address starts with the secret key: HomeDeck uses `https://<relay>/<key>` where it used `https://ntfy.sh`. A request without the key gets HTTP 403.
- It answers what HomeDeck asks of ntfy.sh: publishing a message (`POST /<key>/<channel>`) or a file (`PUT` with a `Filename` header), polling (`GET /<key>/<channel>/json?poll=1&since=all|<time>|<message id>`) and a stream of new messages (`GET /<key>/<channel>/json`, for up to a minute at a time). A file is fetched from its own unguessable address, which is in the message.
- Each channel (named `framehome-…`, as the TV makes them) is a Durable Object with its own SQLite storage. Messages and files are deleted after 12 hours. Limits per channel: 16 KB per text message, 16 MB per file, 64 MB of files, 2,000 messages.
- **The address and the key are not in the repository.** They are in `.local/relay.json` (ignored by git):

  ```json
  { "url": "https://homedeck-relay.<your-subdomain>.workers.dev", "key": "<a long random key>" }
  ```

  A local build (`write_widget_archive` in [`scripts/font_assets.py`](../scripts/font_assets.py), which both the Samsung package and the Android builds use) writes them into `relay.js` and the relay's host into `config.xml`'s access list (Tizen silently blocks hosts that are not listed). The repository's [`app/relay.js`](../app/relay.js) stays empty, and a build without `.local/relay.json` uses ntfy.sh.
- **The phone pages learn the relay from the QR code.** The TV adds `&relay=<address with the key>` to the fragment of every QR code, next to its page key (`&o=`). A fragment never reaches GitHub. [`docs/relay.js`](relay.js) reads it and keeps it for the tab, so it survives a sign-in that leaves the page and comes back (Spotify).
- With a private relay, the TV's and the pages' texts say *your relay* (*a saját továbbítód*) where they said ntfy.sh.

Anyone who scans one of your TV's QR codes sees the key. To change it, make a new key, set it on the Worker and rebuild the apps (below); the old one stops working at once.

## Set it up

You need a Cloudflare account (free), Node.js, and [wrangler](https://developers.cloudflare.com/workers/wrangler/).

1. In the Cloudflare dashboard open **Workers & Pages** once; it gives the account its `workers.dev` subdomain. Choose a name that says nothing about you: it is part of the relay's address, which your QR codes carry.
2. Publish the Worker from this folder:

   ```sh
   cd relay
   npx wrangler login        # or: export CLOUDFLARE_API_TOKEN=… (a token from the "Edit Cloudflare Workers" template)
   npx wrangler deploy
   ```

   It prints the relay's address, `https://homedeck-relay.<subdomain>.workers.dev`. A new subdomain's certificate can take a few minutes.
3. Make a key and give it to the Worker:

   ```sh
   python3 -c "import secrets; print(secrets.token_urlsafe(32).replace('-', 'x').replace('_', 'y'))"
   npx wrangler secret put RELAY_KEY
   ```

4. Put the address and the key in `.local/relay.json` (above), then build the TV package and the Android apps as usual. The phone pages need no change.

## Check it

`scripts/check-relay.mjs` runs the Worker in Cloudflare's local runtime (no account needed) and checks it on its own, then with HomeDeck in Chromium: a backup from the TV to the phone page and back, and a picture from the send page that the TV takes as its background.

```sh
WRANGLER=relay/node_modules/.bin/wrangler CLEANFRAME_CHROMIUM=/path/to/chromium node scripts/check-relay.mjs
```
