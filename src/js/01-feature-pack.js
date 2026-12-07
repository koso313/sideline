/* =====================================================================
   Feature pack: My Teams, team & player pages, drive tracker, playoff
   picture + predictor, draft order, team rankings, deep stat lists,
   fantasy, search, calendar export, score alerts, Duo dual view.
   ===================================================================== */
const WAPI = "https://site.web.api.espn.com/apis/common/v3/sports/football/nfl";
const CORE = "https://sports.core.api.espn.com/v2/sports/football/leagues/nfl";
const CACHE = new Map();
const SEASONED = /^(byteam|sched-|plist-|fpi)/;
const ckey = key => SEASONED.test(key) && D && D.season ? D.season + ":" + key : key;
/* ---------- saved data (IndexedDB): instant launch and offline viewing ---------- */
const IDB = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => { try { const r = indexedDB.open("sideline", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } }));
  const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction("kv", mode), q = fn(t.objectStore("kv")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }));
  return {
    set: (k, v) => run("readwrite", st => st.put(v, k)),
    del: k => run("readwrite", st => st.delete(k)),
    all: () => open().then(db => new Promise((res, rej) => { const out = {}, t = db.transaction("kv"), c = t.objectStore("kv").openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }))
  };
})();
const PERSIST = /(^|:)(byteam|fpi|pfeed|inj|rinj|rpos|nfv|sched-|tnews-|roster-|plist-)/;
async function cached(key, ttl, fn) {
  key = ckey(key);
  const c = CACHE.get(key);
  if (c && Date.now() - c.at < ttl) return c.data;
  const data = await fn(); const entry = { at: Date.now(), data }; CACHE.set(key, entry);
  if (PERSIST.test(key) && !(D && D.past)) IDB.set("c:" + key, entry).catch(() => {});
  return data;
}
const peek = key => (CACHE.get(ckey(key)) || {}).data;
const liveOnly = what => `<div class="card"><h3>${esc(what)}</h3><p style="margin:0;color:var(--muted)">This needs live data. Open the app at koso313.github.io/sideline to use it.</p></div>`;
// loading: shimmering placeholder lines with the message underneath
const spinner = (t = "Loading…") => `<div class="skel" role="status"><i></i><i></i><i class="s"></i><span>${esc(t)}</span></div>`;
const pctOf = (w, l, t) => { const g = w + l + t; return g ? (w + t / 2) / g : 0; };
const fmtPct = p => p.toFixed(3).replace(/^0/, "");
const recStr = r => `${r.w}-${r.l}${r.t ? "-" + r.t : ""}`;
const tName = id => (D.teams[id] || {}).name || abbr(id);
const tbtn = (id, inner) => `<button class="tlink" data-act="team" data-id="${esc(id)}">${inner}</button>`;
const pbtn = (id, inner, label) => id ? `<button class="plink" data-act="player" data-id="${esc(id)}"${label ? ` aria-label="${esc(label)}"` : ""}>${inner}</button>` : inner;

/* ---------- prefs: my teams, sound ---------- */
const PREF = (() => { try { return JSON.parse(localStorage.getItem("sideline-prefs") || "{}"); } catch (e) { return {}; } })();
PREF.my = Array.isArray(PREF.my) ? PREF.my : [];
const savePref = () => { try { localStorage.setItem("sideline-prefs", JSON.stringify(PREF)); } catch (e) {} };
const isMine = id => PREF.my.includes(String(id));
function toggleMine(id) { id = String(id); PREF.my = isMine(id) ? PREF.my.filter(x => x !== id) : [...PREF.my, id]; savePref(); if (PREF.push && typeof pushSync === "function") pushSync().catch(() => {}); }   // alerts follow your teams

/* ---------- shared data loaders ---------- */
function teamMeta() {
  const out = {};
  for (const c of D.standings || []) for (const d of c.divs) for (const r of d.rows) out[r.id] = { conf: c.name, div: d.name };
  return out;
}
async function ensureStandings() { if (D.live) await ensureTab("standings"); return D.standings; }
async function ensureSeason() {
  if (!D.live) return null;
  const reg = D.weeks.filter(w => w.type === 2);
  const todo = reg.filter(w => !w.games || (w.games.some(g => g.state === "in") && Date.now() - w.at > 30e3) || (w.games.some(g => g.state === "pre") && Date.now() - w.at > 10 * 60e3));
  for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(w => ensureWeek(w, true).catch(() => {})));
  // a week that didn't load is tried again (twice, a little later each time): ratings and records need every game
  for (const wait of [1500, 4000]) { const miss = reg.filter(w => !w.games); if (!miss.length) break; await new Promise(r => setTimeout(r, wait)); await Promise.all(miss.map(w => ensureWeek(w, true).catch(() => {}))); }
  if (todo.length) saveSnap();   // keep the whole season for offline ratings and standings
  return reg;
}
const seasonGames = () => D.weeks.filter(w => w.type === 2).flatMap(w => (w.games || []).map(g => Object.assign({ wk: w.num }, g)));
async function ensureByTeam() {
  return cached("byteam", 30 * 60e3, async () => {
    const b = await getJSON(`${WAPI}/statistics/byteam?region=us&lang=en&contentorigin=espn&season=${D.season}&seasontype=2`);
    const names = {}; for (const c of b.categories || []) names[c.name] = c.names || [];
    const out = {};
    for (const t of b.teams || []) {
      const rec = { own: {}, opp: {} };
      for (const c of t.categories || []) {
        const side = /^Opp/.test(c.displayName) ? "opp" : "own";
        (names[c.name] || []).forEach((n, i) => { const k = c.name + "." + n; if (!(k in rec[side])) rec[side][k] = { v: (c.values || [])[i], d: (c.totals || [])[i], r: +(c.ranks || [])[i] || null }; });
      }
      out[t.team.id] = rec;
    }
    return out;
  });
}
const teamSchedule = id => cached("sched-" + id, 5 * 60e3, () => getJSON(`${API}/teams/${id}/schedule?season=${D.season}`));
const teamRoster = id => cached("roster-" + id, 60 * 60e3, () => getJSON(`${API}/teams/${id}/roster`));
const teamDepth = id => cached("depth-" + id, 60 * 60e3, () => getJSON(`${CORE}/seasons/${D.season}/teams/${id}/depthcharts`));
const ordinal = n => { n = +n; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

/* ---------- key team stats (used by team page, rankings, matchup card) ---------- */
const TSTAT = [
  { k: "pts", label: "Points per game", side: "own", key: "passing.totalPointsPerGame", fmt: v => v.toFixed(1) },
  { k: "ptsA", label: "Points allowed per game", side: "opp", key: "passing.totalPointsPerGame", fmt: v => v.toFixed(1), low: true },
  { k: "yds", label: "Yards per game", side: "own", key: "passing.yardsPerGame", fmt: v => v.toFixed(1) },
  { k: "ydsA", label: "Yards allowed per game", side: "opp", key: "passing.yardsPerGame", fmt: v => v.toFixed(1), low: true },
  { k: "pass", label: "Passing yards per game", side: "own", key: "passing.netPassingYardsPerGame", fmt: v => v.toFixed(1) },
  { k: "passA", label: "Passing yards allowed", side: "opp", key: "passing.netPassingYardsPerGame", fmt: v => v.toFixed(1), low: true },
  { k: "rush", label: "Rushing yards per game", side: "own", key: "rushing.rushingYardsPerGame", fmt: v => v.toFixed(1) },
  { k: "rushA", label: "Rushing yards allowed", side: "opp", key: "rushing.rushingYardsPerGame", fmt: v => v.toFixed(1), low: true },
  { k: "third", label: "Third-down conversion %", side: "own", key: "miscellaneous.thirdDownConvPct", fmt: v => v.toFixed(1) + "%" },
  { k: "to", label: "Turnover differential", side: "own", key: "miscellaneous.turnOverDifferential", fmt: v => (v > 0 ? "+" : "") + v },
  { k: "take", label: "Takeaways", side: "own", key: "miscellaneous.totalTakeaways", fmt: v => String(v) },
  { k: "sacks", label: "Sacks (defense)", side: "opp", key: "passing.sacks", fmt: v => String(v), high: true },
  { k: "sacked", label: "Sacks allowed", side: "own", key: "passing.sacks", fmt: v => String(v), low: true },
  { k: "pen", label: "Penalty yards", side: "own", key: "miscellaneous.totalPenaltyYards", fmt: v => String(v), low: true }
];
function tstatVal(bt, id, s) { const r = ((bt[id] || {})[s.side] || {})[s.key]; return r && r.v != null ? r : null; }
/* rank among 32 by our own sort so direction is always right */
function tstatRanks(bt, s) {
  const ids = Object.keys(bt).filter(id => tstatVal(bt, id, s));
  const better = s.low ? (a, b) => a - b : (a, b) => b - a;
  ids.sort((a, b) => better(tstatVal(bt, a, s).v, tstatVal(bt, b, s).v));
  const ranks = {}; ids.forEach((id, i) => { const v = tstatVal(bt, id, s).v; ranks[id] = i && tstatVal(bt, ids[i - 1], s).v === v ? ranks[ids[i - 1]] : i + 1; });
  return { ids, ranks };
}
// one line of explanation, with the detail one tap away
const howTo = (short, long) => `<details class="pmore"><summary>${short} <u>How it works</u></summary><p>${long}</p></details>`;
const rankChip = r => r ? `<span class="rk ${typeof PREF !== "undefined" && PREF.heat === false ? (r <= 8 ? "good" : r >= 25 ? "bad" : "") : (r <= 8 ? "h-g" : r <= 20 ? "h-y" : "h-r")}">${ordinal(r)}</span>` : "";

