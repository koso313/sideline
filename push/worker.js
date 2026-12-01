/* Sideline push notifications: a Cloudflare Worker.
   - POST /subscribe   { subscription, teams: [teamIds], prefs }  saves a phone's push subscription
   - POST /unsubscribe { endpoint }                                removes it
   - GET  /vapid                                                   the public key the app subscribes with
   - every minute (cron): reads ESPN's scoreboard, compares it with the last check, and sends
     kickoff, scoring, final and close-game alerts to the phones that follow those teams.
   - every 10 minutes: reads the NFL's official YouTube channel feed and remembers which video is each
     game's "Game Highlights" (the feed only lists the newest 15 videos, so it's checked often)
   - every 30 minutes, if a YouTube Data API key is set (secret YT_KEY): searches the NFL channel for finished
     games this season that still have no video (older games, or any the feed skipped), at most 90 searches a
     day so it stays inside YouTube's free allowance (each search costs 100 of 10,000 daily units)
   - GET  /hl                                                       { gameId: { v: videoId, t: title } } for the app's embedded player
   Storage (KV binding SIDELINE): "subs" = all subscriptions, "state" = last scoreboard snapshot, "yt" = highlight videos.
   Secret VAPID_PRIVATE_JWK signs pushes; VAPID_PUBLIC is the matching public key (base64url). */

const SCOREBOARD = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";
const ALLOWED_ORIGIN = "https://koso313.github.io";
const SUBJECT = "https://koso313.github.io/sideline/";
const APP_URL = "https://koso313.github.io/sideline/";

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const enc = new TextEncoder();
const concat = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };

/* ---------- Web Push: VAPID signature (RFC 8292) and aes128gcm encryption (RFC 8291) ---------- */
async function vapidHeader(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_PRIVATE_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC}`;
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function encryptPayload(sub, text) {
  const uaPublic = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))));
  const header = concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPublic.length]), asPublic);   // record size 4096
  return concat(header, ct);
}
async function sendPush(sub, msg, env) {
  const body = await encryptPayload(sub, JSON.stringify(msg));
  const r = await fetch(sub.endpoint, { method: "POST", body, headers: { Authorization: await vapidHeader(sub.endpoint, env), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "1800", Urgency: "high", Topic: String(msg.tag || "sideline").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) } });
  return r.status;
}

/* ---------- scoreboard → events ---------- */
function snapshot(sb) {
  const out = {};
  for (const e of sb.events || []) {
    const c = (e.competitions || [])[0] || {}, st = (c.status || e.status || {}), t = st.type || {};
    const team = side => { const x = (c.competitors || []).find(k => k.homeAway === side) || {}; return { id: String((x.team || {}).id || ""), abbr: (x.team || {}).abbreviation || "", score: +(x.score || 0) }; };
    out[e.id] = { st: t.state || "pre", a: team("away"), h: team("home"), per: st.period || 0, clk: st.displayClock || "", detail: t.shortDetail || "" };
  }
  return out;
}
const clockSecs = c => { const m = String(c || "").match(/(\d+):(\d+)/); return m ? +m[1] * 60 + +m[2] : 999; };
function events(prev, cur) {
  const out = [];
  for (const [id, g] of Object.entries(cur)) {
    const p = prev[id]; if (!p) continue;
    const teams = [g.a.id, g.h.id], line = `${g.a.abbr} ${g.a.score}, ${g.h.abbr} ${g.h.score}`;
    if (p.st === "pre" && g.st === "in") out.push({ kind: "start", id, teams, title: `Kickoff: ${g.a.abbr} at ${g.h.abbr}`, body: "The game is on.", safe: "The game is on." });
    if (g.st === "in" && (g.a.score !== p.a.score || g.h.score !== p.h.score)) {
      const dA = g.a.score - p.a.score, dH = g.h.score - p.h.score, by = dA > 0 ? g.a : g.h, d = Math.max(dA, dH);
      const what = d >= 6 ? "Touchdown" : d === 3 ? "Field goal" : d === 2 ? "Safety or 2-point try" : d === 1 ? "Extra point" : "Score";
      if (d > 0) out.push({ kind: "score", id, teams, title: `${what}, ${by.abbr}`, body: `${line} · ${g.detail}`, safe: `${g.a.abbr} at ${g.h.abbr}: someone scored. Open the app to see.` });
    }
    if (p.st === "in" && g.st === "post") out.push({ kind: "final", id, teams, title: `Final: ${g.a.abbr} at ${g.h.abbr}`, body: `${line} · ${g.detail}`, safe: `${g.a.abbr} at ${g.h.abbr} is over. Open the app for the result.` });
    if (g.st === "in" && g.per >= 4 && Math.abs(g.a.score - g.h.score) <= 8 && clockSecs(g.clk) <= 300 && !p.closeSent) {
      out.push({ kind: "close", id, teams, title: `Close game: ${g.a.abbr} at ${g.h.abbr}`, body: `${line} · ${g.detail}`, safe: `${g.a.abbr} at ${g.h.abbr} is close late in the 4th.` });
      g.closeSent = true;
    }
    if (p.closeSent) g.closeSent = true;
  }
  return out;
}
function wants(s, ev) {
  const pr = s.prefs || {}, mine = (s.teams || []).some(t => ev.teams.includes(String(t)));
  if (ev.kind === "close") return pr.close !== false && (mine || pr.closeAll);
  if (!mine) return false;
  return pr[ev.kind] !== false;
}

async function tick(env) {
  const r = await fetch(SCOREBOARD, { headers: { "user-agent": "sideline-push" } });
  if (!r.ok) return;
  const cur = snapshot(await r.json());
  const prev = JSON.parse((await env.SIDELINE.get("state")) || "{}");
  const evs = events(prev, cur);
  const changed = JSON.stringify(cur) !== JSON.stringify(prev);
  if (evs.length) {
    const subs = JSON.parse((await env.SIDELINE.get("subs")) || "[]"); let dropped = false;
    for (const ev of evs) for (const s of subs) {
      if (s.gone || !wants(s, ev)) continue;
      const msg = { title: ev.title, body: (s.prefs || {}).hideScores ? ev.safe : ev.body, tag: ev.id + "-" + ev.kind, url: APP_URL + "#game-" + ev.id };
      try { const st = await sendPush(s.sub, msg, env); if (st === 404 || st === 410) { s.gone = true; dropped = true; } } catch (e) {}
    }
    if (dropped) await env.SIDELINE.put("subs", JSON.stringify(subs.filter(s => !s.gone)));
  }
  if (changed) await env.SIDELINE.put("state", JSON.stringify(cur));   // only write when something changed (KV free tier: 1,000 writes a day)
}

/* ---------- the NFL's game highlight videos on YouTube ---------- */
const NFL_FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCDVYQ4Zhbm3S2dlz7P1GBDg";   // the NFL's official channel
const unent = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const norm = s => unent(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ");
async function scoreboardFor(week, year) {
  const u = week ? `${SCOREBOARD}?week=${week}&seasontype=2&dates=${year}` : SCOREBOARD;
  const r = await fetch(u, { headers: { "user-agent": "sideline-push" } }); if (!r.ok) return [];
  return ((await r.json()).events || []).map(e => { const c = (e.competitions || [])[0] || {}; return { id: e.id, teams: (c.competitors || []).map(t => (t.team || {})), state: ((e.status || {}).type || {}).state }; });
}
async function ytTick(env) {
  const r = await fetch(NFL_FEED, { headers: { "user-agent": "sideline-push" } }); if (!r.ok) return;
  const xml = await r.text();
  const vids = [...xml.matchAll(/<yt:videoId>([\w-]{6,20})<\/yt:videoId>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].map(m => ({ v: m[1], t: unent(m[2]) })).filter(x => /game highlights/i.test(x.t));
  if (!vids.length) return;
  const known = JSON.parse((await env.SIDELINE.get("yt")) || "{}"), have = new Set(Object.values(known).map(x => x.v));
  const fresh = vids.filter(x => !have.has(x.v)); if (!fresh.length) return;
  const boards = {}, board = async (wk, yr) => boards[wk + "-" + yr] || (boards[wk + "-" + yr] = await scoreboardFor(wk, yr).catch(() => []));
  let added = 0;
  for (const x of fresh) {
    const t = norm(x.t), wk = +((x.t.match(/week (\d+)/i) || [])[1] || 0), yr = +((x.t.match(/(20\d\d)/) || [])[1] || 0);
    // both teams' full names in the title ("Las Vegas Raiders vs Cleveland Browns Game Highlights | 2026 NFL Season Week 12")
    const hit = list => list.find(g => g.teams.length === 2 && g.teams.every(tm => t.includes(norm(tm.displayName || "")) || t.includes(norm(tm.name || "") + " ")));
    let g = hit(await board(0, 0));
    if (!g && wk && yr) g = hit(await board(wk, yr));
    if (g && !known[g.id]) { known[g.id] = { v: x.v, t: x.t }; added++; }
  }
  if (added) await env.SIDELINE.put("yt", JSON.stringify(known));
}

/* ---------- filling in games the feed didn't catch, with YouTube search (needs YT_KEY) ---------- */
const NFL_CHANNEL = "UCDVYQ4Zhbm3S2dlz7P1GBDg", DAILY_SEARCHES = 90, PER_RUN = 10;
async function ytBackfill(env) {
  if (!env.YT_KEY) return;
  const day = new Date().toISOString().slice(0, 10);
  const book = JSON.parse((await env.SIDELINE.get("ytb")) || "{}"); book.miss = book.miss || {};
  if (book.day !== day) { book.day = day; book.n = 0; }
  if (book.n >= DAILY_SEARCHES) return;
  const now = await fetch(SCOREBOARD, { headers: { "user-agent": "sideline-push" } }).then(r => r.json()).catch(() => null); if (!now) return;
  const year = (now.season || {}).year, cur = (now.season || {}).type === 2 ? (now.week || {}).number : 18;
  const known = JSON.parse((await env.SIDELINE.get("yt")) || "{}");
  let searched = 0, found = 0;
  for (let wk = cur; wk >= 1 && searched < PER_RUN && book.n < DAILY_SEARCHES; wk--) {   // newest weeks first
    const games = (await scoreboardFor(wk, year).catch(() => [])).filter(g => g.state === "post" && !known[g.id] && (book.miss[g.id] || 0) < 2);
    for (const g of games) {
      if (searched >= PER_RUN || book.n >= DAILY_SEARCHES) break;
      const [a, h] = g.teams, q = `${a.displayName} vs ${h.displayName} Game Highlights ${year} Week ${wk}`;
      const u = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=5&channelId=${NFL_CHANNEL}&q=${encodeURIComponent(q)}&key=${encodeURIComponent(env.YT_KEY)}`;
      const r = await fetch(u); searched++; book.n++;
      if (r.status === 403) { book.n = DAILY_SEARCHES; break; }   // allowance used up (or key restricted): stop until tomorrow
      if (!r.ok) continue;
      const items = ((await r.json()).items || []).map(it => ({ v: (it.id || {}).videoId, t: unent((it.snippet || {}).title || "") }));
      const both = x => { const t = norm(x.t); return /game highlights/i.test(x.t) && g.teams.every(tm => t.includes(norm(tm.displayName || ""))) && (!/week \d+/i.test(x.t) || new RegExp(`week ${wk}\\b`, "i").test(x.t)); };
      const pick = items.find(x => x.v && both(x));
      if (pick) { known[g.id] = pick; found++; delete book.miss[g.id]; } else book.miss[g.id] = (book.miss[g.id] || 0) + 1;
    }
  }
  if (found) await env.SIDELINE.put("yt", JSON.stringify(known));
  if (searched) await env.SIDELINE.put("ytb", JSON.stringify(book));
}

const cors = origin => ({ "Access-Control-Allow-Origin": origin === ALLOWED_ORIGIN || /^http:\/\/localhost(:\d+)?$/.test(origin || "") ? origin : ALLOWED_ORIGIN, "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" });
const json = (data, origin, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...cors(origin) } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get("origin") || "";
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (url.pathname === "/vapid") return json({ key: env.VAPID_PUBLIC }, origin);
    if (req.method === "POST" && (url.pathname === "/subscribe" || url.pathname === "/unsubscribe")) {
      let b; try { b = await req.json(); } catch (e) { return json({ error: "bad json" }, origin, 400); }
      const endpoint = url.pathname === "/subscribe" ? b.subscription && b.subscription.endpoint : b.endpoint;
      if (!endpoint || !/^https:\/\//.test(endpoint)) return json({ error: "no endpoint" }, origin, 400);
      const subs = JSON.parse((await env.SIDELINE.get("subs")) || "[]").filter(s => s.sub.endpoint !== endpoint);
      if (url.pathname === "/subscribe") {
        const k = (b.subscription.keys || {});
        if (!k.p256dh || !k.auth) return json({ error: "no keys" }, origin, 400);
        if (subs.length >= 50) return json({ error: "full" }, origin, 429);
        subs.push({ sub: { endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, teams: (b.teams || []).map(String).slice(0, 32), prefs: b.prefs || {}, at: Date.now() });
      }
      await env.SIDELINE.put("subs", JSON.stringify(subs));
      if (url.pathname === "/subscribe" && b.test) { try { await sendPush(subs[subs.length - 1].sub, { title: "Sideline notifications are on", body: "You'll get alerts for your teams here, even when the app is closed.", tag: "welcome", url: APP_URL }, env); } catch (e) {} }
      return json({ ok: true, devices: subs.length }, origin);
    }
    if (url.pathname === "/hl") return new Response((await env.SIDELINE.get("yt")) || "{}", { headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...cors(origin) } });
    return json({ ok: true, service: "sideline-push" }, origin);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(tick(env));
    const m = new Date(event.scheduledTime).getUTCMinutes();
    if (m % 10 === 0) ctx.waitUntil(ytTick(env).catch(() => {}));
    if (m % 30 === 5) ctx.waitUntil(ytBackfill(env).catch(() => {}));
  }
};
