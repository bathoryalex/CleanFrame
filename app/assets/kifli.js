/* Kifli: the next grocery delivery (time slot, Kifli's estimated arrival and delay notice) from
   Kifli's official MCP server. Read only: the TV only ever calls the `fetch_orders` tool. ES5 only.

   Sign-in is OAuth 2.1 with PKCE against identity.kifli.hu, the authorization server that
   mcp.kifli.hu names in its protected-resource metadata. The TV registers itself once as a public
   client ("Frame Home", dynamic client registration, no secret). The QR code opens docs/kifli/ with
   the channel, the PKCE challenge and the client id in the fragment; that page sends you to Kifli's
   sign-in, and Kifli returns there with a one-time code that the page posts to the TV's ntfy.sh
   channel. The code is useless without the verifier that stays on the TV.

   The MCP server speaks JSON-RPC over HTTP (Streamable HTTP transport): initialize once, then
   tools/call. Answers come as JSON or as a short event stream; both are read. */
(function () {
  'use strict';
  var P = window.FramePKCE, cfg = window.FrameFork && window.FrameFork.kifli || {};
  var STORE = 'cleanframe.kifli.v1', MCP = 'https://mcp.kifli.hu/mcp', ID = 'https://identity.kifli.hu';
  var TOKEN = ID + '/oauth2/token', REGISTER = ID + '/connect/register', PROTOCOL = '2025-06-18', SCOPE = 'openid offline_access roles profile email';
  var REDIRECT = cfg.redirect || cfg.page;
  if (!P) return;

  /* { client: registered client id, redirect: the page it was registered for, refresh, access, until } */
  var state = (function () { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }()) || {};
  if (typeof state.client !== 'string') state.client = '';
  if (typeof state.refresh !== 'string') state.refresh = '';
  function persist() { try { localStorage.setItem(STORE, JSON.stringify(state)); return true; } catch (e) { return false; } }
  var session = '', sessionBusy = null;

  /* A client registered once for the sign-in page (fork.js `kifli.clientId`) is used as it is: then the
     TV never calls the registration endpoint, whose JSON request needs a preflight that Kifli's server
     answers with a redirect. Without one, the TV registers itself once and keeps it after a sign-out. */
  function client(done) {
    if (cfg.clientId) { done(null, cfg.clientId); return; }
    if (state.client && state.redirect === REDIRECT) { done(null, state.client); return; }
    P.request({ method: 'POST', url: REGISTER, headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ client_name: 'Frame Home', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'], token_endpoint_auth_method: 'none', scope: SCOPE }) }, function (r) {
      var id = r.json && r.json.client_id;
      if (typeof id === 'string' && /^[A-Za-z0-9._~:-]{4,200}$/.test(id)) { state.client = id; state.redirect = REDIRECT; persist(); done(null, id); return; }
      done('register ' + P.why(r));
    });
  }
  function pair(relay, onUrl, onCode, done) {
    var stopped = false, stop = null;
    client(function (err, id) {
      if (stopped) return;
      if (err) { done(err); return; }
      var pk = P.pkce(), topic = P.topic('framehome-kifli-');
      onUrl(cfg.page + '#t=' + topic + '&c=' + pk.challenge + '&i=' + encodeURIComponent(id) + '&r=' + encodeURIComponent(REDIRECT));
      stop = P.listen(relay, topic, function (msg) {
        onCode();
        tokenRequest({ grant_type: 'authorization_code', code: msg.code, redirect_uri: REDIRECT, client_id: id, code_verifier: pk.verifier, resource: MCP }, function (e) { done(e); });
        return true;
      });
    });
    return function () { stopped = true; if (stop) stop(); };
  }
  function tokenRequest(fields, done) {
    P.request({ method: 'POST', url: TOKEN, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' }, body: P.form(fields) }, function (r) {
      var j = r.json;
      if (j && j.access_token) {
        state.refresh = j.refresh_token || state.refresh; state.access = j.access_token;
        state.until = Date.now() + Math.max(60, (j.expires_in || 3600) - 120) * 1000;
        session = ''; persist(); done(null, state.access); return;
      }
      done(j && (j.error === 'invalid_grant' || j.error === 'invalid_client') ? 'revoked' : 'token ' + P.why(r));
    });
  }
  function token(force, done) {
    if (!state.refresh) { done('signed out'); return; }
    if (!force && state.access && Date.now() < state.until) { done(null, state.access); return; }
    tokenRequest({ grant_type: 'refresh_token', refresh_token: state.refresh, client_id: cfg.clientId || state.client, resource: MCP }, done);
  }
  function forget() { state.refresh = ''; state.access = ''; state.until = 0; state.done = null; session = ''; persist(); }

  /* A JSON-RPC answer, as JSON or as server-sent events (the last `data:` line with our id). */
  function rpcAnswer(r, id) {
    if (r.json && (r.json.result || r.json.error)) return r.json;
    var lines = String(r.text || '').split(/\r?\n/), i, m, out = null;
    for (i = 0; i < lines.length; i++) {
      if (lines[i].indexOf('data:') !== 0) continue;
      try { m = JSON.parse(lines[i].slice(5)); } catch (e) { continue; }
      if (m && m.id === id) out = m;
    }
    return out;
  }
  var seq = 0;
  function post(body, access, done) {
    var headers = { 'Authorization': 'Bearer ' + access, 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOCOL };
    if (session) headers['Mcp-Session-Id'] = session;
    P.request({ method: 'POST', url: MCP, headers: headers, body: JSON.stringify(body), timeout: 20000 }, done);
  }
  function initialize(access, done) {
    var id = ++seq;
    post({ jsonrpc: '2.0', id: id, method: 'initialize', params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'Frame Home', version: '1' } } }, access, function (r) {
      var a = rpcAnswer(r, id);
      if (r.status === 401) { done('401'); return; }
      if (!a || !a.result) { done('mcp ' + P.why(r)); return; }
      session = r.header && r.header('Mcp-Session-Id') || '';
      post({ jsonrpc: '2.0', method: 'notifications/initialized' }, access, function () { done(null); });
    });
  }
  /* tools/call with one retry: a fresh token on 401, a fresh session when the server dropped ours. */
  function call(name, args, done, retried) {
    token(retried === 'token', function (err, access) {
      if (err) { done(err); return; }
      function go() {
        var id = ++seq;
        post({ jsonrpc: '2.0', id: id, method: 'tools/call', params: { name: name, arguments: args } }, access, function (r) {
          var a = rpcAnswer(r, id);
          if (r.status === 401 && !retried) { session = ''; call(name, args, done, 'token'); return; }
          if (r.status === 401) { done('revoked'); return; }
          if ((r.status === 404 || r.status === 400) && session && !retried) { session = ''; call(name, args, done, 'session'); return; }
          if (r.status === 429) { done('busy'); return; }
          if (!a) { done('mcp ' + P.why(r)); return; }
          if (a.error) { done('mcp ' + (a.error.code || '') + ' ' + (a.error.message || '')); return; }
          done(null, toolData(a.result));
        });
      }
      if (session) { go(); return; }
      initialize(access, function (e) {
        if (e === '401' && !retried) { call(name, args, done, 'token'); return; }
        if (e) { done(e === '401' ? 'revoked' : e); return; }
        go();
      });
    });
  }
  /* The tool's JSON: structuredContent when the server sends it, else the text content. Kifli wraps it
     in { result: … } in some answers. */
  function toolData(res) {
    var j = res && res.structuredContent || null, c = res && res.content || [], i;
    for (i = 0; !j && i < c.length; i++) if (c[i] && c[i].type === 'text') { try { j = JSON.parse(c[i].text); } catch (e) { j = null; } }
    if (j && j.result && typeof j.result === 'object' && !j.orders) j = j.result;
    return j || {};
  }

  /* ---------- What the TV keeps: no address, no notes; the products only in memory ---------- */
  function plain(html) { return String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
  /* "2026-11-26 17:30-17:45" → { day: '2026-11-26', from: '17:30', to: '17:45' }. */
  function slotOf(o) {
    var m = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/.exec(o && o.deliverySlot && o.deliverySlot.timeRange || '');
    return m ? { day: m[1], from: pad(m[2]), to: pad(m[3]), type: String(o.deliverySlot.type || '') } : null;
  }
  function pad(t) { return t.length === 4 ? '0' + t : t; }
  /* Kifli's estimate is free text. While packing: "…várhatóan <span>17:22-kor</span> kézbesíti a futár…";
     on the way: "…körülbelül <span>17</span> percen belül érkezik, kb. <span>16:34-kor</span>." The first
     highlighted part that is a time, else the first time anywhere in the message. */
  var TIME = /\b(\d{1,2})[:.](\d{2})\b/;
  function etaOf(content) {
    var re = /<span[^>]*>([^<]*)<\/span>/gi, s, m = null;
    while (!m && (s = re.exec(content || ''))) m = TIME.exec(s[1]);
    m = m || TIME.exec(plain(content));
    return m && +m[1] < 24 && +m[2] < 60 ? pad(m[1] + ':' + m[2]) : '';
  }
  function announcementFor(list, id, only) {
    var hit = null;
    (list || []).forEach(function (a) {
      var links = (a && a.buttons || []).map(function (b) { return String(b && b.link || ''); }).join(' ');
      if (!hit && new RegExp('[?&](?:orderId|id)=' + id + '\\b').test(links)) hit = a;
    });
    return hit || (only && list && list[0]) || null;
  }
  /* The products, for the details sheet: name, count, pack size and Kifli's product photo. Kept in
     memory only, never stored. Upcoming orders say `amount`, delivered ones `quantity`. */
  function itemsOf(o) {
    return (o.items || []).filter(function (it) { return it && it.name; }).slice(0, 80).map(function (it) {
      var img = (it.images || [])[0];
      return { name: String(it.name).slice(0, 120), n: +(it.amount || it.quantity) || 1, size: String(it.textualAmount || '').slice(0, 24),
        img: typeof img === 'string' && /^https:\/\/cdn\.kifli\.hu\/[^"'<>\s]+$/.test(img) ? img : '' };
    });
  }
  function summary(o, list, only) {
    var a = announcementFor(list, o.id, only), slot = slotOf(o);
    var placed = /T(\d{2}:\d{2})/.exec(String(o.orderTime || '')), add = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})/.exec(String(o.addItemsUntil || ''));
    return { id: +o.id || 0, state: String(o.state || ''), slot: slot, items: +o.itemsCount || 0, list: itemsOf(o), placed: placed ? placed[1] : '', addUntil: add ? { day: add[1], time: pad(add[2]) } : null,
      eta: a ? etaOf(a.content) : '', title: a ? plain(a.title) : '', message: a ? plain(a.content) : '', extra: a ? plain(a.additionalContent) : '',
      onWay: !!(a && /úton|on the way|unterwegs/i.test(plain(a.title))),
      delayed: !!(a && a.isDelayed), tone: a ? String(a.type || '') : '', updated: a && a.updatedAt || '' };
  }
  /* done(err, next) with next null when nothing is on its way. The soonest upcoming order wins. */
  function next(done) {
    call('fetch_orders', { order_type: 'upcoming', limit: 3, context: 'Show the next delivery time on the TV home screen.' }, function (err, j) {
      if (err) { done(err); return; }
      var orders = (j.orders || []).filter(function (o) { return o && o.id && slotOf(o); }), list = j.deliveryAnnouncements || [];
      orders.sort(function (a, b) { var x = slotOf(a), y = slotOf(b); return (x.day + x.from) < (y.day + y.from) ? -1 : 1; });
      done(null, orders.length ? summary(orders[0], list, orders.length === 1) : null);
    });
  }
  /* After an order leaves the upcoming list: was it delivered (and not cancelled)? */
  /* done(err, order) with order null unless Kifli reports it delivered. A delivered order lists its
     products with `quantity` and without photos. */
  function delivered(id, done) {
    call('fetch_orders', { order_id: id, context: 'Check whether the delivery shown on the TV has arrived.' }, function (err, j) {
      if (err) { done(err); return; }
      var o = (j.orders || [])[0];
      done(null, o && +o.id === +id && /DELIVERED/i.test(o.state || '') ? summary(o, [], false) : null);
    });
  }
  /* The most recently delivered order, for when the TV did not see it arrive (it was off, or the app was
     updated): done(err, order) with order null when there is none. */
  function lastDelivered(done) {
    call('fetch_orders', { order_type: 'delivered', limit: 1, context: 'Show a delivery that has just arrived on the TV.' }, function (err, j) {
      if (err) { done(err); return; }
      var o = (j.orders || [])[0];
      done(null, o && /DELIVERED/i.test(o.state || '') && slotOf(o) ? summary(o, [], false) : null);
    });
  }
  /* The last delivered order's number and when the TV noticed it, so the "Delivered" card and its list
     survive a restart (for an hour). Only these two numbers are stored; the products are asked for again. */
  function markDone(id, at, noTime) { state.done = id ? { id: +id, at: +at, noTime: !!noTime } : null; persist(); }
  function lastDone() { var d = state.done; return d && d.id && d.at ? { id: d.id, at: d.at, noTime: !!d.noTime } : null; }

  window.FrameKifli = {
    configured: !!cfg.page,
    connected: function () { return !!state.refresh; },
    pair: pair, forget: forget, next: next, delivered: delivered, lastDelivered: lastDelivered, markDone: markDone, lastDone: lastDone,
    _test: { etaOf: etaOf, plain: plain, toolData: toolData }
  };
}());
