// Checks the Worker's push encryption by decrypting it the way a phone would (RFC 8291),
// verifies the VAPID signature, and runs the game-event logic on sample scoreboards.
// Usage: node push/test.mjs
import worker, { encryptPayload } from "./worker.js";
const subtle = crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => Buffer.from(buf).toString("base64url"), unb64u = s => new Uint8Array(Buffer.from(s, "base64url"));
const hkdf = async (salt, ikm, info, len) => new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), len * 8));
let failures = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) failures++; };

// 1. a fake phone subscription
const ua = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
const sub = { endpoint: "https://web.push.apple.com/test", keys: { p256dh: b64u(uaPublic), auth: b64u(auth) } };
const text = JSON.stringify({ title: "Touchdown, SEA", body: "SEA 14, SF 10 · 3rd 4:12" });
const body = await encryptPayload(sub, text);
// decrypt like the phone
const salt = body.slice(0, 16), rs = new DataView(body.buffer).getUint32(16), idlen = body[20], asPublic = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
const asKey = await subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
const ecdh = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
const ikm = await hkdf(auth, ecdh, new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...asPublic]), 32);
const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
const plain = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce }, await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
ok(rs === 4096 && idlen === 65, "record header (size 4096, 65-byte key)");
ok(plain[plain.length - 1] === 2 && dec.decode(plain.slice(0, -1)) === text, "phone decrypts the alert exactly");

// 2. VAPID signature verifies with the public key
const vk = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const env = { VAPID_PRIVATE_JWK: JSON.stringify(await subtle.exportKey("jwk", vk.privateKey)), VAPID_PUBLIC: b64u(await subtle.exportKey("raw", vk.publicKey)) };
const sent = [], store = { subs: JSON.stringify([{ sub, teams: ["26"], prefs: {} }, { sub: { ...sub, endpoint: "https://other.example/x" }, teams: ["12"], prefs: { hideScores: true, closeAll: true } }]) };
env.SIDELINE = { get: async k => store[k] ?? null, put: async (k, v) => { store[k] = v; } };
const realFetch = globalThis.fetch;
let board;
globalThis.fetch = async (url, opt) => {
  if (String(url).includes("scoreboard")) return new Response(JSON.stringify(board));
  const a = opt.headers.Authorization, [, jwt, k] = a.match(/^vapid t=([^,]+), k=(.+)$/), [h, p, s] = jwt.split(".");
  const pub = await subtle.importKey("raw", unb64u(k), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const valid = await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, unb64u(s), enc.encode(h + "." + p));
  sent.push({ to: url, valid, aud: JSON.parse(Buffer.from(p, "base64url")).aud, len: opt.body.length });
  return new Response(null, { status: 201 });
};
const game = (state, a, h, per, clk, detail) => ({ events: [{ id: "401", competitions: [{ status: { period: per, displayClock: clk, type: { state, shortDetail: detail } }, competitors: [{ homeAway: "away", score: String(a), team: { id: "26", abbreviation: "SEA" } }, { homeAway: "home", score: String(h), team: { id: "25", abbreviation: "SF" } }] }] }] });
const run = async b => { board = b; sent.length = 0; await worker.scheduled({}, env, { waitUntil: p => p }); await new Promise(r => setTimeout(r, 30)); return sent.slice(); };
await run(game("pre", 0, 0, 0, "", "Sun 1:00 PM"));
let s1 = await run(game("in", 0, 0, 1, "15:00", "1st 15:00"));
ok(s1.length === 1 && s1[0].valid && s1[0].aud === "https://web.push.apple.com", "kickoff alert to the Seahawks fan, signed correctly");
let s2 = await run(game("in", 7, 0, 1, "10:02", "1st 10:02"));
ok(s2.length === 1, "touchdown alert");
let s3 = await run(game("in", 7, 0, 1, "9:40", "1st 9:40"));
ok(s3.length === 0, "no alert when nothing changed");
let s4 = await run(game("in", 20, 17, 4, "3:10", "4th 3:10"));
ok(s4.length === 3, "score + close-game alerts (close game also reaches the all-close-games follower)");
let s5 = await run(game("in", 20, 17, 4, "2:00", "4th 2:00"));
ok(s5.length === 0, "close-game alert sent only once");
let s6 = await run(game("post", 20, 24, 4, "0:00", "Final"));
ok(s6.length === 1, "final alert");
// pick'em reminder: an hour before the week's first kickoff, once, only to people who haven't finished the week
store.subs = JSON.stringify([{ sub, teams: ["26"], prefs: {}, picked: { "2026-14": "all" } }, { sub: { ...sub, endpoint: "https://other.example/x" }, teams: ["12"], prefs: {}, picked: { "2026-14": "some" } }]);
const wk = (mins, state = "pre") => ({ season: { year: 2026, type: 2 }, week: { number: 14 }, events: [{ ...game(state, 0, 0, 0, "", "Thu 8:15 PM").events[0], date: new Date(Date.now() + mins * 60e3).toISOString(), shortName: "SEA @ SF" }] });
let p1 = await run(wk(180));
ok(p1.length === 0, "no pick'em reminder three hours out");
let p2 = await run(wk(58));
ok(p2.length === 1 && p2[0].to === "https://other.example/x", "pick'em reminder an hour before, only to the one who hasn't finished");
let p3 = await run(wk(55));
ok(p3.length === 0, "pick'em reminder sent once a week");
globalThis.fetch = realFetch;
console.log(failures ? `${failures} failed` : "all push checks passed");
process.exit(failures ? 1 : 0);
