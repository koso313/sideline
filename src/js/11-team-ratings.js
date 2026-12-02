/* =====================================================================
   TEAM RATINGS: a Madden-style OVR from 62 to 99, rebuilt from data every week.
   One scale for everything: 77 is league average, each standard deviation is 7.5.
   OVR = 35% results + 30% units + 20% roster + 15% form, then injuries, the record
   cap, the 99 rule and the weekly ±4 limit (injuries skip the limit).
   ===================================================================== */
const RSCALE = z => Math.round(Math.max(62, Math.min(99, 77 + 7.5 * z)));
const tierOf = v => v >= 90 ? "t5" : v >= 85 ? "t4" : v >= 80 ? "t3" : v >= 75 ? "t2" : v >= 70 ? "t1" : "t0";
const ovrB = (v, cls = "") => v == null ? "" : `<span class="ovrb ${tierOf(v)} ${cls}">${v}</span>`;
const UNITS = ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "DB", "K/P"];
const OVR_TIERS = [[90, "Elite", "A true favorite. 99 needs the No. 1 results score plus a top-3 offense and defense."], [85, "Contender", "Should win a playoff game."], [80, "Playoff team", "In the hunt."], [75, "Average", "League middle."], [70, "Below average", "Clear holes in at least one unit."], [62, "Rebuilding", "The floor is 62."]];
const unitOfDef = pos => /^(DE|DT|NT|DL|EDGE)$/.test(pos) ? "DL" : /LB$/.test(pos) ? "LB" : "DB";
// starters (from season usage) so an injury only counts when it hits a starter; weights are in OVR points
const MS_KEYS = ["passing.passingYards", "passing.passingTouchdowns", "rushing.rushingYards", "rushing.rushingTouchdowns", "receiving.receivingYards", "receiving.receptions", "receiving.receivingTouchdowns", "defensive.sacks"];   // season totals kept for milestone watch
async function loadPlayerFeed() {
  return cached("pfeed3", 60 * 60e3, async () => {
    // ESPN only fills in the category asked for, so ask for each one (sorted by usage, so the starters are always included)
    const Q = [["offense:passing", "passing.passingAttempts", 100], ["offense:rushing", "rushing.rushingAttempts", 200], ["offense:receiving", "receiving.receptions", 400], ["defense:defensive", "defensive.totalTackles", 600], ["specialTeams:kicking", "kicking.fieldGoalAttempts", 40]];
    const pages = await Promise.all(Q.map(([c, so, n]) => getJSON(`${WAPI}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=1&limit=${n}&category=${encodeURIComponent(c)}&sort=${encodeURIComponent(so + ":desc")}&season=${D.season}&seasontype=2`).catch(() => ({}))));
    const ath = {};
    for (const d of pages) {
      const cats = {}; for (const c of d.categories || []) cats[c.name] = c.names || [];
      for (const a of d.athletes || []) {
        const at = a.athlete || {}, tid = String(at.teamId || ""); if (!tid) continue;
        const o = ath[at.id] = ath[at.id] || { id: String(at.id), tid, name: at.shortName || at.displayName, pos: String((at.position || {}).abbreviation || "").toUpperCase(), s: {} };
        for (const c of a.categories || []) (cats[c.name] || []).forEach((nm, i) => { const v = parseFloat(String((c.totals || [])[i] ?? "").replace(/,/g, "")); if (!isNaN(v)) o.s[c.name + "." + nm] = Math.max(v, o.s[c.name + "." + nm] || 0); });
      }
    }
    const by = {}; for (const o of Object.values(ath)) (by[o.tid] = by[o.tid] || []).push(o);
    // each team's receiving production split by position: what the wide receivers did, and what the tight ends did
    const agg = {};
    for (const [tid, ps] of Object.entries(by)) {
      const a = agg[tid] = { WR: { rec: 0, yds: 0, td: 0, tgt: 0, fd: 0 }, TE: { rec: 0, yds: 0, td: 0, tgt: 0, fd: 0 } };
      for (const p of ps) { const g = p.pos === "TE" ? a.TE : p.pos === "WR" ? a.WR : null; if (!g) continue;
        g.rec += p.s["receiving.receptions"] || 0; g.yds += p.s["receiving.receivingYards"] || 0; g.td += p.s["receiving.receivingTouchdowns"] || 0;
        g.tgt += p.s["receiving.receivingTargets"] || 0; g.fd += p.s["receiving.receivingFirstDowns"] || 0; }
    }
    const e = { at: Date.now(), data: agg }; CACHE.set("pfeedagg", e); if (!D.past) IDB.set("c:pfeedagg", e).catch(() => {});
    const out = {};
    for (const [tid, ps] of Object.entries(by)) {
      const top = (re, key, n) => ps.filter(p => re.test(p.pos) && (p.s[key] || 0) > 0).sort((a, b) => b.s[key] - a.s[key]).slice(0, n);
      const roles = {};
      const add = (p, role, w, unit) => { if (!p) return; const r = roles[p.id] = roles[p.id] || { id: p.id, name: p.name, pos: p.pos, gp: p.s["general.gamesPlayed"] || 0, w: 0, roles: [], unit, s: Object.fromEntries(MS_KEYS.filter(k => p.s[k] != null).map(k => [k, p.s[k]])) }; r.w += w; r.roles.push(role); };
      add(top(/^QB$/, "passing.passingAttempts", 1)[0], "Starting QB", 4, "QB");
      add(top(/^(RB|FB|HB)$/, "rushing.rushingAttempts", 1)[0], "Lead back", 1, "RB");
      top(/^(WR|TE)$/, "receiving.receivingTargets", 3).forEach((p, i) => add(p, i ? "No. " + (i + 1) + " target" : "Top target", i ? .75 : 1.5, p.pos === "TE" ? "TE" : "WR"));
      const te = top(/^TE$/, "receiving.receivingTargets", 1)[0]; if (te && !roles[te.id]) add(te, "Starting TE", .5, "TE");
      top(/^(DE|DT|NT|DL|EDGE|LB|OLB|ILB|MLB|CB|S|FS|SS|DB)$/, "defensive.totalTackles", 7).forEach(p => add(p, "Defensive starter", .5, unitOfDef(p.pos)));
      const sk = top(/^(DE|DT|NT|DL|EDGE|LB|OLB)$/, "defensive.sacks", 1)[0]; add(sk, "Sack leader", .75, sk ? unitOfDef(sk.pos) : "DL");
      add(top(/^(CB|S|FS|SS|DB)$/, "defensive.passesDefended", 1)[0], "Top cover man", .5, "DB");
      add(top(/^(K|PK)$/, "kicking.fieldGoalAttempts", 1)[0], "Kicker", .5, "K/P");
      out[tid] = Object.values(roles);
    }
    return out;
  });
}
const loadInjuries = () => cached("inj", 15 * 60e3, async () => {
  const d = await getJSON(`${API}/injuries`), out = {};
  for (const t of d.injuries || []) for (const e of t.injuries || []) {
    const a = e.athlete || {}, m = JSON.stringify(a.links || []).match(/\/id\/(\d+)/); if (!m) continue;
    out[m[1]] = { status: e.status || "", tid: String((a.team || {}).id || ""), what: ((e.details || {}).type) || "", date: e.date || "" };
  }
  return out;
});
/* game-day designations expire once that game is played: a "Questionable" or "Doubtful" tag filed
   before the team's last game no longer applies, and neither does "Out" for a player who played in it.
   Injured reserve, PUP and suspensions stay until ESPN changes them. */
function injExpired(i, pid, last) {
  if (!i || !i.date || !last || /reserve|pup|physically|suspen|non-football/i.test(i.status)) return false;
  if (new Date(i.date) >= new Date(last.date)) return false;
  if (/question|doubt/i.test(i.status)) return true;
  const sm = D.summaries[last.id];
  return !!(sm && (sm.players || []).some(t => (t.groups || []).some(g => (g.rows || []).some(r => String(r[0]) === String(pid)))));
}
/* nflverse supplement (CC BY 4.0), built weekly by a GitHub Action into data/nflverse.json.
   Strictly optional: if it's missing, broken, from another season or more than a week behind,
   the ratings use the ESPN-only formula. */
const loadNflverse = () => cached("nfv", 3 * 3600e3, async () => {
  for (const u of ["data/nflverse.json", "https://raw.githubusercontent.com/koso313/sideline/main/data/nflverse.json"]) {
    try { const d = await getJSON(u, 8000); if (d && d.teams && typeof d.teams === "object") return d; } catch (e) {}
  }
  return null;
});
function nflverseFor(lastWk) {
  if (D.past) return null;
  const d = peek("nfv");
  if (!d || +d.season !== +D.season || !(+d.week >= lastWk - 1) || Object.keys(d.teams).length < 30) return null;
  for (const t of Object.values(d.teams)) if (!t.off || !t.def || !isFinite(+t.off.epa) || !isFinite(+t.def.epa)) return null;
  return d;
}
const NFV_W = { QB: 4, T: 1, OT: 1, G: .6, OG: .6, C: .6, OL: .6, RB: .75, FB: .2, WR: .9, TE: .6, DE: .9, OLB: .75, DT: .6, NT: .6, DL: .6, LB: .6, ILB: .6, MLB: .6, CB: .9, S: .6, FS: .6, SS: .6, DB: .6 };
const nfvUnit = pos => pos === "QB" ? "QB" : /^(RB|FB)$/.test(pos) ? "RB" : pos === "WR" ? "WR" : pos === "TE" ? "TE" : /^(T|OT|G|OG|C|OL)$/.test(pos) ? "OL" : /^(DE|DT|NT|DL)$/.test(pos) ? "DL" : /LB$/.test(pos) ? "LB" : "DB";
// the league feed only carries recent updates, so long-term injured reserve comes from each team's roster
const loadRosterInjuries = () => cached("rinj", 60 * 60e3, async () => {
  const ids = Object.keys(D.teams), out = {}, pos = {}; let ok = 0;
  for (let i = 0; i < ids.length; i += 8) await Promise.all(ids.slice(i, i + 8).map(async tid => {
    try { const d = await getJSON(`${API}/teams/${tid}/roster`, 15000); ok++;
      for (const g of d.athletes || []) for (const a of g.items || []) { const pa = (a.position || {}).abbreviation; if (pa) pos[String(a.id)] = posGroup(pa) || "X"; const j = (a.injuries || [])[0]; if (j && j.status) out[String(a.id)] = { status: j.status, tid: String(tid), what: ((j.details || {}).type) || "", name: a.displayName, pos: (a.position || {}).abbreviation || "", ret: (j.details || {}).returnDate || "", date: j.date || "" }; }
    } catch (e) {}
  }));
  if (ok < 24) throw new Error("rosters unavailable");
  // every player's real position, from the same roster download (Fantasy uses it; box scores carry no positions)
  const e = { at: Date.now(), data: pos }; CACHE.set("rpos", e); if (!D.past) IDB.set("c:rpos", e).catch(() => {});
  return out;
});
/* one merged injury list for the ratings and the Injuries tab: each team's roster (long-term IR),
   with ESPN's league feed on top for the latest status of anyone it lists */
function injuryMap() {
  const ri = peek("rinj"), feed = peek("inj"); if (!ri && !feed) return null;
  const all = Object.assign({}, ri || {});
  for (const [id, v] of Object.entries(feed || {})) all[id] = all[id] ? Object.assign({}, all[id], { status: v.status, what: v.what || all[id].what, date: v.date || all[id].date, tid: v.tid || all[id].tid }) : v;
  return all;
}
const injSev = st => /out|reserve|doubtful|suspen|pup|non-football/i.test(st) ? 1 : /question/i.test(st) ? .25 : 0;
let RLOAD = {}, RMEMO = {};
function ovrNow(onReady) {
  if (!D.live) return null;
  const stale = RLOAD.at && Date.now() - RLOAD.at > 30 * 60e3;
  if (RLOAD.key !== D.season || stale) {
    const was = RLOAD.key === D.season && RLOAD.done;
    RLOAD = { key: D.season, done: was, at: Date.now() };
    RLOAD.p = Promise.all([ensureSeason(), loadFPI().catch(() => null), ensureByTeam().catch(() => null), loadPlayerFeed().catch(() => null), D.past ? null : loadInjuries().catch(() => null), D.past ? null : loadRosterInjuries().catch(() => null), D.past ? null : loadNflverse().catch(() => null)]).then(() => { RLOAD.done = true; RMEMO = {}; });
    if (was && onReady) RLOAD.p.then(onReady).catch(() => {});
  }
  if (!RLOAD.done) {
    if (onReady) RLOAD.p.then(onReady).catch(() => {});
    const have = D.weeks.filter(w => w.type === 2).every(w => w.games) && peek("byteam") && peek("fpi");   // saved from the last launch
    return have ? computeOVR() : null;
  }
  return computeOVR();
}
// a position group's receiving: yards per game, yards per target, touchdowns per game, catch rate, first downs per game
function recvUnit(ra, pos, gpOf) {
  const g = id => (ra[id] || {})[pos];
  const f = fn => id => { const x = g(id); return x && x.tgt > 0 ? fn(x, gpOf(id)) : null; };
  return [f((x, gp) => x.yds / gp), f(x => x.yds / x.tgt), f((x, gp) => x.td / gp), f(x => x.rec / x.tgt), f((x, gp) => x.fd ? x.fd / gp : null)];
}
function computeOVR() {
  const games = seasonGames(), ids = Object.keys(D.teams).filter(id => D.teams[id]);
  const done = games.filter(g => g.state === "post");
  const lastWk = Math.max(0, ...done.map(g => g.wk)); if (!lastWk) return null;
  const fpi = peek("fpi") || null, bt = peek("byteam") || null, pf = peek("pfeed3") || null, ra = peek("pfeedagg") || null;
  const inj = D.past ? null : injuryMap();
  const nfv = nflverseFor(lastWk);
  const key = [D.season, done.length, !!fpi, !!bt, !!pf, !!ra, inj ? Object.entries(inj).filter(([, v]) => injSev(v.status)).map(([k, v]) => k + v.status + (v.date || "")).join(",") : 0, nfv ? nfv.week : 0].join("|");
  if (RMEMO.key === key) return RMEMO.val;
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const zN = f => { const raw = ids.map(f), ok = raw.filter(v => v != null && isFinite(v)); const m = mean(ok), sd = Math.sqrt(mean(ok.map(v => (v - m) ** 2))) || 1; const o = {}; ids.forEach((id, i) => o[id] = raw[i] != null && isFinite(raw[i]) ? (raw[i] - m) / sd : 0); return o; };
  const blend = parts => { const live = parts.filter(p => p[1]); const tw = live.reduce((s, p) => s + p[0], 0) || 1; return zN(id => live.reduce((s, [w, z]) => s + w * z[id], 0) / tw); };
  const val = (id, side, k) => { const x = bt && bt[id] && bt[id][side] && bt[id][side][k]; const n = x ? parseFloat(String(x.v).replace(/,/g, "")) : NaN; return isNaN(n) ? null : n; };
  const per = (a, b) => a == null || !b ? null : a / b;
  const M = powerModel(games, lastWk);
  const gpOf = id => val(id, "own", "general.gamesPlayed") || M[id].gp || 1;
  const F = k => fpi ? zN(id => fpi[id] ? +fpi[id][k] : null) : null;
  const fOff = F("off"), fDef = F("def"), fSt = F("st");
  // units: each is the average of a few team stats, all oriented so higher is better
  const U = {
    QB: [id => val(id, "own", "passing.QBRating"), id => val(id, "own", "passing.netYardsPerPassAttempt"), id => { const i = val(id, "own", "passing.interceptions"), a = val(id, "own", "passing.passingAttempts"); return a ? -i / a : null; }],
    RB: [id => val(id, "own", "rushing.yardsPerRushAttempt"), id => val(id, "own", "rushing.rushingYardsPerGame"), id => per(val(id, "own", "rushing.rushingTouchdowns"), gpOf(id))],
    // receivers and tight ends from their own production (per-player stats grouped by position); team totals if that's missing
    WR: ra ? recvUnit(ra, "WR", gpOf) : [id => val(id, "own", "receiving.yardsPerReception"), id => val(id, "own", "receiving.receivingYardsPerGame"), id => per(val(id, "own", "receiving.receivingTouchdowns"), gpOf(id))],
    TE: ra ? [...recvUnit(ra, "TE", gpOf), id => val(id, "own", "rushing.yardsPerRushAttempt")] : [id => val(id, "own", "receiving.yardsPerReception"), id => val(id, "own", "receiving.receivingYardsPerGame"), id => per(val(id, "own", "receiving.receivingTouchdowns"), gpOf(id))],
    OL: [id => { const s = val(id, "own", "passing.sacks"), a = val(id, "own", "passing.passingAttempts"); return a ? -s / (a + s) : null; }, id => val(id, "own", "rushing.yardsPerRushAttempt")],
    DL: [id => { const s = val(id, "opp", "passing.sacks"), a = val(id, "opp", "passing.passingAttempts"); return a ? s / (a + s) : null; }, id => { const v = val(id, "opp", "rushing.yardsPerRushAttempt"); return v == null ? null : -v; }],
    LB: [id => { const v = val(id, "opp", "rushing.rushingYardsPerGame"); return v == null ? null : -v; }, id => { const v = val(id, "opp", "miscellaneous.thirdDownConvPct"); return v == null ? null : -v; }, id => per(val(id, "own", "miscellaneous.totalTakeaways"), gpOf(id))],
    DB: [id => { const v = val(id, "opp", "passing.netYardsPerPassAttempt"); return v == null ? null : -v; }, id => { const v = val(id, "opp", "passing.QBRating"); return v == null ? null : -v; }, id => per(val(id, "own", "defensiveinterceptions.interceptions"), gpOf(id))],
    "K/P": [id => val(id, "own", "kicking.fieldGoalPct"), id => val(id, "own", "punting.netAvgPuntYards")]
  };
  if (nfv) {
    const T = (id, sd, k, sign = 1) => { const t = nfv.teams[id]; const v = t && t[sd] ? +t[sd][k] : NaN; return isFinite(v) ? sign * v : null; };
    U.QB.push(id => T(id, "off", "pass")); U.RB.push(id => T(id, "off", "rush")); U.OL.push(id => T(id, "off", "press", -1));
    U.DL.push(id => T(id, "def", "press")); U.LB.push(id => T(id, "def", "rush", -1)); U.DB.push(id => T(id, "def", "pass", -1));
  }
  const uz = {};
  for (const u of UNITS) {
    if (bt) { const zs2 = U[u].map(f => zN(f)); uz[u] = zN(id => mean(zs2.map(z => z[id]))); }
    else uz[u] = zN(id => /QB|RB|WR|TE|OL/.test(u) ? M[id].off : u === "K/P" ? (fpi && fpi[id] ? +fpi[id].st : 0) : M[id].def);
  }
  if (fSt) uz["K/P"] = blend([[.6, fSt], [.4, uz["K/P"]]]);
  // injuries to starters, scaled by how much of the season the player has played (long absences are already in the stats)
  const injury = {}, lastG = {};
  for (const g of games) if (g.state === "post") for (const t of [g.home.id, g.away.id]) if (!lastG[t] || g.date > lastG[t].date) lastG[t] = { date: g.date, id: g.id };
  for (const id of ids) {
    const list = [], unitPen = {}; let pts = 0;
    const nt = nfv && nfv.teams[id], starters = {};
    if (nt && nt.starters) {
      const qb = nt.starters.filter(x => x.pos === "QB").sort((a, b) => b.gp * b.pct - a.gp * a.pct)[0];
      for (const x of nt.starters) { if (!x.espn || (x.pos === "QB" && x !== qb)) continue;
        starters[x.espn] = { id: String(x.espn), name: x.name, pos: x.pos, gp: x.gp, games: nt.games, w: NFV_W[x.pos] || .5, roles: [x.pos === "QB" ? "Starting QB" : "Starter · " + Math.round(x.pct * 100) + "% of snaps"], unit: nfvUnit(x.pos) }; }
    }
    for (const p of (pf && pf[id]) || []) { const s0 = starters[p.id]; if (s0) { s0.w = Math.max(s0.w, p.w); for (const r of p.roles) if (!s0.roles.includes(r)) s0.roles.push(r); } else starters[p.id] = p; }
    for (const p of Object.values(starters)) {
      const i = inj && inj[p.id]; if (!i || (i.tid && i.tid !== String(id)) || injExpired(i, p.id, lastG[id])) continue; const sev = injSev(i.status); if (!sev) continue;   // traded players count for their current team only
      const share = Math.min(1, (p.gp || 0) / (p.games || gpOf(id))); const hit = p.w * sev * share; if (hit < .05) continue;
      pts += hit; unitPen[p.unit] = (unitPen[p.unit] || 0) + hit * 2.5;
      list.push({ id: p.id, name: p.name, pos: p.pos, role: (p.roles.some(r => /^Starter ·/.test(r)) ? p.roles.filter(r => r !== "Defensive starter") : p.roles).join(", "), status: i.status, what: i.what, pts: hit });
    }
    const hurt = inj ? Object.values(inj).filter(v => v.name && String(v.tid) === String(id) && injSev(v.status)).length : 0;
    injury[id] = { pts: Math.min(8, pts), list: list.sort((a, b) => b.pts - a.pts), unitPen, hurt };
  }
  const recv = id => .62 * uz.WR[id] + .38 * uz.TE[id];   // the pass catchers together count as one unit, weighted toward the receivers
  const offUnits = zN(id => (1.5 * uz.QB[id] + uz.RB[id] + recv(id) + uz.OL[id]) / 4.5), defUnits = zN(id => (uz.DL[id] + uz.LB[id] + uz.DB[id]) / 3);
  const ep = (sd, sign) => nfv ? blend([[.7, zN(id => sign * +nfv.teams[id]?.[sd]?.epa)], [.3, zN(id => sign * +nfv.teams[id]?.[sd]?.sr)]]) : null;
  const zOff = nfv ? blend([[.4, zN(id => M[id].off)], [.2, fOff], [.25, ep("off", 1)], [.15, offUnits]]) : blend([[.5, zN(id => M[id].off)], [.3, fOff], [.2, offUnits]]);
  const zDef = nfv ? blend([[.4, zN(id => M[id].def)], [.2, fDef], [.25, ep("def", -1)], [.15, defUnits]]) : blend([[.5, zN(id => M[id].def)], [.3, fDef], [.2, defUnits]]);
  const zSt = uz["K/P"];
  const sorZ = fpi ? zN(id => fpi[id] && fpi[id].sor ? -fpi[id].sor : null) : null;
  const zSrs = zN(id => M[id].srs);
  const cR = blend([[.5, zSrs], [.25, zN(id => M[id].pct)], [.25, sorZ]]);
  const cU = blend([[.45, zOff], [.45, zDef], [.1, zSt]]);
  const cRo = zN(id => (2 * uz.QB[id] + uz.RB[id] + recv(id) + ["OL", "DL", "LB", "DB", "K/P"].reduce((s, u) => s + uz[u][id], 0)) / 9);
  const cF = zN(id => M[id].form);
  const comp = blend([[.35, cR], [.30, cU], [.20, cRo], [.15, cF]]);
  // week-by-week history from results only (team stats aren't available per week), shrunk early in the season
  const hist = {}; ids.forEach(id => hist[id] = []);
  const capRec = (v, m) => m.pct < .4 ? Math.min(79, v) : m.w < m.l ? Math.min(84, v) : v;
  for (let w = 1; w < lastWk; w++) {
    const Mw = powerModel(games, w);
    const c = blend([[.35, blend([[.6, zN(id => Mw[id].srs)], [.4, zN(id => Mw[id].pct)]])], [.5, blend([[.5, zN(id => Mw[id].off)], [.5, zN(id => Mw[id].def)]])], [.15, zN(id => Mw[id].form)]]);
    for (const id of ids) { const prev = hist[id][hist[id].length - 1]; let v = capRec(RSCALE(c[id] * Math.min(1, Mw[id].gp / 4)), Mw[id]); if (prev != null) v = Math.max(prev - 4, Math.min(prev + 4, v)); hist[id].push(v); }
  }
  const rRank = rankBy(ids, cR), oRank = rankBy(ids, zOff), dRank = rankBy(ids, zDef);
  const by = {};
  for (const id of ids) {
    const prev = hist[id][hist[id].length - 1], formula = RSCALE(comp[id]);
    const limited = prev != null ? Math.max(prev - 4, Math.min(prev + 4, formula)) : formula;
    let ovr = Math.round(limited - injury[id].pts); const notes = [];
    if (limited !== formula) notes.push(["Weekly limit (±4)", `Formula says ${formula}, held to ${limited}`]);
    if (M[id].pct < .4 && ovr > 79) { ovr = 79; notes.push(["Record cap (under .400 → max 79)", "Applied"]); }
    else if (M[id].w < M[id].l && ovr > 84) { ovr = 84; notes.push(["Record cap (losing record → max 84)", "Applied"]); }
    if (ovr >= 99 && !(rRank[id] === 1 && oRank[id] <= 3 && dRank[id] <= 3)) { ovr = 98; notes.push(["99 rule", "Held to 98"]); }
    ovr = Math.max(62, Math.min(99, ovr));
    const units = {}; for (const u of UNITS) units[u] = Math.max(55, Math.min(99, Math.round(RSCALE(uz[u][id]) - (injury[id].unitPen[u] || 0))));
    by[id] = { mgn: M[id].srs, mgnT: RSCALE(zSrs[id]), ovr, formula, off: RSCALE(zOff[id]), def: RSCALE(zDef[id]), st: RSCALE(zSt[id]), units, inj: injury[id], notes,
      comp: { results: RSCALE(cR[id]), units: RSCALE(cU[id]), roster: RSCALE(cRo[id]), form: RSCALE(cF[id]) }, hist: [...hist[id], ovr], rec: M[id], score: comp[id] };
  }
  const order = [...ids].sort((a, b) => by[b].ovr - by[a].ovr || by[b].score - by[a].score);
  order.forEach((id, i) => by[id].rank = i + 1);
  if (lastWk > 1) { const po = [...ids].sort((a, b) => by[b].hist[lastWk - 2] - by[a].hist[lastWk - 2] || by[b].score - by[a].score); po.forEach((id, i) => by[id].prevRank = i + 1); }
  const val2 = { by, order, lastWk, partial: !bt || !fpi, nfv: nfv ? nfv.week : null };
  RMEMO = { key, val: val2 };
  return val2;
}
function renderRatings() {
  if (!D.live) { $("#view").innerHTML = liveOnly("Team ratings"); return; }
  const R = ovrNow(() => { if ($("#view").dataset.tab === "standings" && S.stView === "ratings") rerender(); });
  if (!R) { $("#view").innerHTML = spinner("Building team ratings…"); return; }
  const row = id => { const r = R.by[id], mv = r.prevRank ? r.prevRank - r.rank : 0, n = r.inj.list.length;
    const injTip = n ? r.inj.list.map(p => `${p.name} (${p.status})`).join(", ") : "No injured starters";
    return `<button class="rrow${isMine(id) ? " mine" : ""}" data-act="rteam" data-id="${esc(id)}" aria-label="${esc(tName(id))}, overall ${r.ovr}, ${n} injured starters of ${r.inj.hurt} players hurt"><span class="rkc"><b>${r.rank}</b><i class="mv2 ${mv > 0 ? "up" : mv < 0 ? "dn" : ""}">${mv > 0 ? "▲" + mv : mv < 0 ? "▼" + -mv : "–"}</i></span>${logo(id)}<div class="txt"><b class="${tName(id).length > 9 ? "long" : ""}"><span class="fn">${esc(tName(id))}</span><span class="ab">${esc(abbr(id))}</span></b><span>${recStr(r.rec)}</span></div><span class="rsub mg ${tierOf(r.mgnT)}">${r.mgn >= 0 ? "+" : "−"}${Math.abs(r.mgn).toFixed(1)}</span><span class="injc" title="${esc(injTip)}">${n ? `<i>${n}</i>` : `<s>–</s>`}${r.inj.hurt > n ? `<small>of ${r.inj.hurt}</small>` : ""}</span><span class="rsub ${tierOf(r.off)}">${r.off}</span><span class="rsub ${tierOf(r.def)}">${r.def}</span><span class="rsub ${tierOf(r.st)}">${r.st}</span>${ovrB(r.ovr, "big")}</button>`; };
  const head = `<div class="rhdr"><span>#</span><span></span><span class="l">Team</span><span>Mgn</span><span>Inj</span><span>Off</span><span>Def</span><span>ST</span><span>OVR</span></div>`;
  const half = Math.ceil(R.order.length / 2);
  const moves = R.order.map(id => { const h = R.by[id].hist; return [id, h.length > 1 ? h[h.length - 1] - h[h.length - 2] : 0]; });
  const up = moves.filter(m => m[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3), dn = moves.filter(m => m[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 3);
  const mv = (list, cls) => list.map(([id, d]) => `<button class="mvr" data-act="rteam" data-id="${esc(id)}">${logo(id)}<b>${esc(tName(id))}</b><span class="${cls}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</span><em>${R.by[id].ovr}</em></button>`).join("") || `<p class="pmeta">None this week.</p>`;
  const movers = R.lastWk > 1 ? `<div class="card"><h3>This week's movers<small>OVR change since Week ${R.lastWk - 1}</small></h3><div class="pgrid"><div><div class="qh">Risers</div>${mv(up, "up")}</div><div><div class="qh">Fallers</div>${mv(dn, "dn")}</div></div></div>` : "";
  // rank by week, from each team's weekly OVR
  const ids = R.order, { rh, n } = rankHist(R);
  const focus = (PREF.my.length ? PREF.my : ids.slice(0, 3)).filter(id => rh[id]);
  const bump = n > 1 ? `<div class="card"><h3>Rank by week</h3>${bumpChart({ hist: rh, lastWk: n }, focus)}<div class="bleg">${focus.map(id => `<span><i style="background:${tcolor(id)}"></i>${esc(tName(id))}</span>`).join("")}</div></div>` : "";
  $("#view").innerHTML = `<div class="card rintro"><h3>Team rankings · after Week ${R.lastWk}</h3><p class="pmeta">Overall ratings from 62 to 99, rebuilt after every game. Tap a team for its breakdown. <button class="linkbtn" data-act="ovrhow">How ratings work</button></p></div>` +
    panes(`<div class="card rlist">${head}${R.order.slice(0, half).map(row).join("")}</div>`, `<div class="card rlist">${head}${R.order.slice(half).map(row).join("")}</div>`) + (movers && bump ? panes(movers, bump) : movers + bump) + sourcesHTML(R) + accuracyHTML(R) + ovrRulesHTML();
  saveRatingSnap(R);
}
/* how Sideline's order compares with other ways of ranking teams (what used to be the separate power rankings) */
function sourcesHTML(R) {
  const fpi = peek("fpi"), M = powerModel(seasonGames(), R.lastWk), ids = R.order;
  const rk = f => rankBy(ids, Object.fromEntries(ids.map(i => [i, f(i)])));
  const cols = [["Sideline", Object.fromEntries(ids.map(i => [i, R.by[i].rank]))], fpi ? ["ESPN FPI", rk(i => (fpi[i] || {}).fpi ?? -99)] : null, ["Margin", rk(i => M[i].srs)], ["Record", rk(i => M[i].pct + M[i].srs / 1000)], ["Last 4", rk(i => M[i].form)], fpi ? ["SOR", Object.fromEntries(ids.map(i => [i, (fpi[i] || {}).sor || "–"]))] : null].filter(Boolean);
  const cell = (v, base) => { const d = typeof v === "number" ? base - v : 0; return `<td class="${d >= 6 ? "hi" : d <= -6 ? "lo" : ""}">${esc(v)}</td>`; };
  return `<details class="card srcs2"><summary><h3>Compare with other rankings</h3></summary>
    <div class="scroll-x" tabindex="0" role="region" aria-label="Rankings table, scrolls sideways"><table class="srct"><thead><tr><th class="l">Team</th>${cols.map(c => `<th>${c[0]}</th>`).join("")}</tr></thead>
    <tbody>${ids.map(id => `<tr class="${isMine(id) ? "mine" : ""}"><td class="l"><button class="tcell" data-act="rteam" data-id="${esc(id)}">${logo(id)}<b>${esc(abbr(id))}</b></button></td>${cols.map((c, i) => i ? cell(c[1][id], R.by[id].rank) : `<td><b>${c[1][id]}</b></td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="pmeta">ESPN FPI is ESPN's Football Power Index. Margin is scoring margin adjusted for opponents, Last 4 is the same over the last four games, and SOR is ESPN's strength of record. Green means that source ranks the team at least six spots higher than Sideline, red six lower.</p></details>`;
}
function ovrRulesHTML() {
  return `<details class="card rrules" id="ovrhow"><summary><h3>How ratings work</h3></summary>
    <div class="wt2"><div><b>35%</b><span>Results</span><small>Opponent-adjusted point margin, record and ESPN's strength of record.</small></div><div><b>30%</b><span>Units</span><small>Offense and defense (opponent-adjusted points and ESPN's EPA per play) plus special teams.</small></div><div><b>20%</b><span>Roster</span><small>Position-unit grades from team stats, with the quarterback counted double.</small></div><div><b>15%</b><span>Form</span><small>Opponent-adjusted margin over the last four games.</small></div></div>
    <p><b>Mgn</b> is point margin per game, adjusted for each opponent's strength (half of the Results score). <b>Inj</b> counts injured starters only (players who normally play most snaps or lead their position in usage); backups on the injury report don't lower the rating. The small "of 5" underneath counts everyone on the team's injury report, matching Stats › Injuries.</p>
    <p><b>One scale.</b> Every rating is league-relative: 77 is exactly average and each standard deviation is worth 7.5 points, from a floor of 62 to 99.</p>
    <p><b>Injuries.</b> Starters (found from season usage) who are out, doubtful or on IR cost points, weighted by role: starting QB 4, top target 1.5, lead back 1, sack leader 0.75, other targets 0.75, defensive starters and kicker 0.5. Questionable counts a quarter. A player who has missed much of the season counts less, because his absence is already in the stats. When nflverse snap counts are available, every player who plays 60% or more of his side's snaps counts as a starter, linemen included (tackle 1, cornerback, edge and receiver 0.9, guard, center and other starters 0.6).</p>
    <p><b>nflverse supplement.</b> When available, EPA per play and success rate join offense and defense, and pressure rates and pass and run EPA join the units. It's optional: if it's missing or out of date, ratings use ESPN data alone.</p>
    <p><b>Record caps.</b> A losing record caps OVR at 84, and a win rate under .400 caps it at 79. <b>99 rule.</b> A 99 needs the No. 1 results score plus a top-3 offense and defense. <b>Weekly limit.</b> OVR moves at most ±4 a week; injuries apply right away.</p>
    <div class="tiers">${OVR_TIERS.map(([v, n, d], i) => `<div class="tier">${ovrB(v)}<div><b>${v}${i ? "–" + (OVR_TIERS[i - 1][0] - 1) : "–99"} · ${n}</b><small>${d}</small></div></div>`).join("")}</div>
    <p class="pmeta">Inputs: ESPN, plus snap counts and EPA from nflverse (CC BY 4.0; snap counts originate from Pro Football Reference). Nothing comes from EA or Madden.</p></details>`;
}
function ovrHeroTag(id, R) { const r = R && R.by[id]; return r ? `<span class="ovrtag ${tierOf(r.ovr)}">${r.ovr} <small>OVR</small></span>` : ""; }
function ratingsTabHTML(id) {
  const R = ovrNow(() => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.key === "team-" + id) { const t = sh.scrollTop; openTeam(id); sh.scrollTop = t; } });
  if (!R) return spinner("Building team ratings…");
  const r = R.by[id]; if (!r) return `<p class="empty">No rating yet.</p>`;
  const shield = `<div class="rshield" style="--pc:${deep(id)}"><div class="o ${tierOf(r.ovr)}"><b>${r.ovr}</b><small>OVR</small></div>${[["OFF", r.off], ["DEF", r.def], ["ST", r.st]].map(([l, v]) => `<div class="s"><b class="${tierOf(v)}">${v}</b><small>${l}</small></div>`).join("")}<div class="rk2"><b>No. ${r.rank}</b><small>of 32</small></div></div>`;
  const upos = v => Math.max(3, Math.min(100, (v - 50) / 49 * 100));
  const units = `<div class="card"><h3>Unit ratings<small>Injury-adjusted · dashed line = league average</small></h3><div class="units2">${UNITS.map(u => `<div class="unit"><span>${u}</span><div class="ubar"><i class="${tierOf(r.units[u])}" style="width:${upos(r.units[u])}%"></i><s style="left:${upos(77)}%"></s></div><b class="ub ${tierOf(r.units[u])}">${r.units[u]}</b></div>`).join("")}</div></div>`;
  const cmpId = (S.ratCmp || {})[id], c2 = cmpId && R.by[cmpId] ? R.by[cmpId] : null;
  const h = r.hist, W = 320, H = 96, lo = Math.min(70, ...h, ...(c2 ? c2.hist : [])) - 2, hi = Math.max(88, ...h, ...(c2 ? c2.hist : [])) + 2;
  const x = i => 10 + i * (W - 20) / Math.max(1, h.length - 1), y = v => H - 12 - (v - lo) / (hi - lo) * (H - 22);
  const chart = h.length > 1 ? `<div class="card"><h3>OVR by week<small>Moves at most ±4 a week</small></h3><svg viewBox="0 0 ${W} ${H}" class="rtrend" role="img" aria-label="OVR by week, now ${r.ovr}"><line x1="0" x2="${W}" y1="${y(77)}" y2="${y(77)}" class="avg"/>${c2 ? `<path d="M${c2.hist.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join("L")}" style="stroke:${tcolor(cmpId)};stroke-dasharray:5 4"/><text x="${x(c2.hist.length - 1) - 4}" y="${c2.ovr > r.ovr ? y(c2.ovr) - 8 : y(c2.ovr) + 18}" text-anchor="end" style="fill:${tcolor(cmpId)}">${esc(abbr(cmpId))} ${c2.ovr}</text>` : ""}<path d="M${h.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join("L")}" style="stroke:${tcolor(id)}"/>${h.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${i === h.length - 1 ? 4 : 2.4}" style="fill:${tcolor(id)}"/>`).join("")}<text x="${x(h.length - 1) - 4}" y="${c2 && c2.ovr > r.ovr ? y(r.ovr) + 18 : y(r.ovr) - 8}" text-anchor="end">${c2 ? esc(abbr(id)) + " " : ""}${r.ovr}</text></svg><div class="rax"><span>Wk 1</span><span>average 77</span><span>Wk ${h.length}</span></div>
    <label class="srow2 cmpsel"><span>Compare with</span><select data-ratcmp="${esc(id)}"><option value="">No comparison</option>${R.order.filter(x2 => x2 !== id).map(x2 => `<option value="${esc(x2)}" ${x2 === cmpId ? "selected" : ""}>${esc(tName(x2))} (${R.by[x2].ovr})</option>`).join("")}</select></label>${c2 ? `<div class="bleg"><span><i style="background:${tcolor(id)}"></i>${esc(tName(id))} ${r.ovr}</span><span><i style="background:${tcolor(cmpId)}"></i>${esc(tName(cmpId))} ${c2.ovr}</span></div>` : ""}${whyHTML(id, R)}</div>` : "";
  const comps = [["Results", "Adjusted point margin, record, strength of record", r.comp.results, 35], ["Units", "Offense, defense and special teams", r.comp.units, 30], ["Roster", "Position-unit grades, QB counted double", r.comp.roster, 20], ["Form", "Last four games", r.comp.form, 15]];
  const notes = [...r.notes]; if (!r.notes.length) notes.push(["Caps and limits", "None applied"]);
  const inj = r.inj.list.length ? r.inj.list.map(p => `<div class="adj">${pbtn(p.id, `<span>${esc(p.name)} <em>${esc(p.pos)} · ${esc(p.role)} · ${esc(p.status)}${p.what ? " (" + esc(p.what) + ")" : ""}</em></span>`)}<b>−${p.pts.toFixed(1)}</b></div>`).join("") : `<div class="adj"><span>No injured starters</span><b>0</b></div>`;
  const built = `<div class="card"><h3>How ${r.ovr} is built</h3>${comps.map(([n, d, v, w]) => `<div class="comp"><div class="ct"><b>${n}</b><small>${d}</small></div><span class="w">${w}%</span><b class="cv ${tierOf(v)}">${v}</b></div>`).join("")}
    <div class="total"><b>Formula score</b>${ovrB(r.formula)}</div><div class="qh" style="margin-top:10px">Injured starters · −${r.inj.pts.toFixed(1)}</div>${inj}<div class="qh" style="margin-top:10px">Data</div><div class="adj"><span>nflverse snap counts and EPA</span><em>${R.nfv ? "Through Week " + R.nfv : "Unavailable, using ESPN only"}</em></div><div class="qh" style="margin-top:10px">Caps and limits</div>${notes.map(([a, b]) => `<div class="adj"><span>${esc(a)}</span><em>${esc(b)}</em></div>`).join("")}</div>`;
  return `<div class="card">${shield}<button class="sharebtn" data-act="sharerating" data-id="${esc(id)}">${SHAREICON} Share rating card</button></div>` + panes(units + chart, built) + ovrRulesHTML();
}
/* what's at stake: each team's playoff and division odds if it wins vs. loses this game */
function stakesCard(g) {
  if (!D.live || D.past || g.state === "post") return "";
  const wk = D.weeks.find(w => (w.games || []).some(x => x.id === g.id)); if (!wk || wk.type !== 2) return "";
  const reopen = () => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game === g.id && S.gtab === "overview") { const t = sh.scrollTop; openGame(g.id); sh.scrollTop = t; } };
  const loaded = D.weeks.filter(w => w.type === 2).every(w => w.games) && D.standings;
  if (!loaded) { Promise.all([ensureStandings(), ensureSeason()]).then(reopen).catch(() => {}); return `<div class="card"><h3>What's at stake</h3><p class="loading">Loading the season…</p></div>`; }
  const games = seasonGames(), A = g.away.id, H = g.home.id;
  const now = simPlayoffs(games, null, reopen), hw = simPlayoffs(games, { [g.id]: H }, reopen), aw = simPlayoffs(games, { [g.id]: A }, reopen);
  if (!now || !hw || !aw) return `<div class="card"><h3>What's at stake</h3><p class="loading">Simulating the rest of the season…</p></div>`;
  const pc = p => Math.round(p * 100);
  const team = id => {
    const win = id === H ? hw : aw, lose = id === H ? aw : hw, sw = pc(win.po[id]) - pc(lose.po[id]);
    const bar = (lab, p, cls) => `<div class="stk"><span>${lab}</span><div class="stbar"><i class="${cls}" style="width:${Math.max(2, pc(p))}%"></i></div><b>${fmtP(p)}</b></div>`;
    return `<div class="stkt${isMine(id) ? " mine" : ""}"><div class="stkh">${logo(id)}<b>${esc(tName(id))}</b><span class="swing">${sw > 0 ? sw + "-pt swing" : "No change"}</span></div>
      ${bar("With a win", win.po[id], "w")}${bar("Today", now.po[id], "n")}${bar("With a loss", lose.po[id], "l")}
      <p class="pmeta">Division title: ${fmtP(win.div[id])} with a win, ${fmtP(lose.div[id])} with a loss.</p></div>`;
  };
  const big = [A, H].map(id => { const w = id === H ? hw : aw, l = id === H ? aw : hw; return [id, pc(w.po[id]) - pc(l.po[id])]; }).sort((a, b) => b[1] - a[1])[0];
  return `<div class="card stakes"><h3>What's at stake<small>Playoff chances</small></h3>${team(A)}${team(H)}
    <p class="pmeta">${big[1] >= 15 ? `A big one for the ${esc(tName(big[0]))}: their playoff chances swing ${big[1]} points on this result.` : big[1] >= 5 ? `This game moves the ${esc(tName(big[0]))}${/s$/.test(tName(big[0])) ? "'" : "'s"} playoff chances by ${big[1]} points.` : "Neither team's playoff chances move much on this result."} Based on simulating the rest of the season with NFL tiebreakers.</p></div>`;
}
function gameRatingsCard(g, inner) {
  const A = g.away.id, H = g.home.id;
  const R = ovrNow();
  if (!R) return D.live ? (inner ? `<p class="loading">Building ratings…</p>` : `<div class="card"><h3>Team ratings</h3><p class="loading">Building ratings…</p></div>`) : "";
  const a = R.by[A], h = R.by[H]; if (!a || !h) return "";
  const row = (label, va, vh) => `<div class="rcmp"><span class="v ${tierOf(va)}${va > vh ? " best" : ""}">${va}</span><div class="bar l"><i class="${tierOf(va)}" style="width:${Math.max(4, (va - 50) * 2)}%"></i></div><span class="lab">${label}</span><div class="bar"><i class="${tierOf(vh)}" style="width:${Math.max(4, (vh - 50) * 2)}%"></i></div><span class="v ${tierOf(vh)}${vh > va ? " best" : ""}">${vh}</span></div>`;
  const edge = (o, d) => { const diff = R.by[o].off - R.by[d].def; return `<div class="redge">${logo(o)}<span><b>${esc(abbr(o))} offense ${R.by[o].off}</b> vs <b>${esc(abbr(d))} defense ${R.by[d].def}</b><small>${Math.abs(diff) < 3 ? "Even matchup" : "Edge: " + esc(abbr(diff > 0 ? o : d)) + (diff > 0 ? " offense" : " defense") + " by " + Math.abs(diff)}</small></span></div>`; };
  return `${inner ? `<div class="rgame">` : `<div class="card rgame"><h3>Team ratings<small>No. ${a.rank} vs No. ${h.rank}</small></h3>`}
    <div class="rgh"><button data-act="rteam" data-id="${esc(A)}">${logo(A)}<b>${esc(abbr(A))}</b>${ovrB(a.ovr, "big")}</button><span>OVR</span><button data-act="rteam" data-id="${esc(H)}">${ovrB(h.ovr, "big")}<b>${esc(abbr(H))}</b>${logo(H)}</button></div>
    ${row("OFF", a.off, h.off)}${row("DEF", a.def, h.def)}${row("ST", a.st, h.st)}<div class="qh" style="margin-top:8px">Units</div>${UNITS.map(u => row(u, a.units[u], h.units[u])).join("")}
    <div class="qh" style="margin-top:8px">Key matchups</div>${edge(A, H)}${edge(H, A)}${[[A, a], [H, h]].filter(([, r]) => r.inj.pts >= 1).map(([id, r]) => `<p class="pmeta">${esc(abbr(id))} rating includes −${r.inj.pts.toFixed(1)} for injured starters (${r.inj.list.slice(0, 3).map(p => esc(p.name)).join(", ")}).</p>`).join("")}</div>`;
}


/* ---------- stat colors: green very good, yellow okay, red poor ----------
   Single-game cutoffs per position, set at roughly the top and bottom quarter of
   starters' games. [green-at, yellow-at, rule]: "inv" lower is better, "nz" zero stays
   neutral (not expected of that player), "soft" a bonus that never turns red
   (a quarterback's or receiver's rushing), "bad" any is bad and zero is neutral. */
const HEAT = {
  QB: { completions: [24, 18], passingAttempts: [36, 28], passingYards: [275, 200], completionPct: [68, 60], yardsPerPassAttempt: [8, 6.5], passingTouchdowns: [2, 1], interceptions: [0, 1, "inv"], sacks: [1, 3, "inv"], QBRating: [100, 80], adjQBR: [65, 45], longPassing: [40, 25],
    rushingAttempts: [6, 4, "soft"], rushingYards: [30, 15, "soft"], yardsPerRushAttempt: [5, 4, "soft"], rushingTouchdowns: [1, 1, "nz"], longRushing: [15, 10, "soft"] },
  RB: { rushingAttempts: [17, 10], rushingYards: [80, 45], yardsPerRushAttempt: [4.8, 3.8], rushingTouchdowns: [1, 1, "nz"], longRushing: [20, 10],
    receptions: [4, 2, "nz"], receivingTargets: [5, 3, "nz"], receivingYards: [40, 15, "nz"], yardsPerReception: [10, 6, "nz"], receivingTouchdowns: [1, 1, "nz"], longReception: [20, 10, "nz"] },
  WR: { receptions: [6, 4], receivingTargets: [8, 5], receivingYards: [80, 45], yardsPerReception: [14, 10], receivingTouchdowns: [1, 1, "nz"], longReception: [30, 15],
    rushingAttempts: [2, 1, "soft"], rushingYards: [15, 5, "soft"], yardsPerRushAttempt: [8, 4, "soft"], longRushing: [12, 5, "soft"], rushingTouchdowns: [1, 1, "nz"] },
  TE: { receptions: [5, 3], receivingTargets: [6, 4], receivingYards: [55, 30], yardsPerReception: [12, 8], receivingTouchdowns: [1, 1, "nz"], longReception: [25, 12] },
  DEF: { totalTackles: [8, 4], soloTackles: [5, 3], sacks: [1, .5, "nz"], tacklesForLoss: [1, 1, "nz"], passesDefended: [1, 1, "nz"], QBHits: [1, 1, "nz"], interceptions: [1, 1, "nz"] },
  ALL: { fumbles: [0, 0, "bad"], fumblesLost: [0, 0, "bad"] }
};
/* season stats where fewer is better are graded per game, not by ESPN's rank (which counts most-first) */
const HEAT_SEASON_BAD = { QB: { interceptions: [.5, .9], sacks: [1.8, 2.8], fumblesLost: [.15, .35] }, ALL: { fumblesLost: [.1, .25], fumbles: [.15, .35] } };
const posGroup = pos => { pos = String(pos || "").toUpperCase(); return pos === "QB" ? "QB" : /^(RB|FB|HB)$/.test(pos) ? "RB" : pos === "WR" ? "WR" : pos === "TE" ? "TE" : /^(LB|OLB|ILB|MLB|DE|DT|DL|NT|EDGE|CB|S|FS|SS|DB)$/.test(pos) ? "DEF" : null; };
const heatOn = () => PREF.heat !== false;
function heat(pg, name, v) {
  if (!heatOn() || !pg) return "";
  const spec = (HEAT[pg] || {})[name] || HEAT.ALL[name];
  const x = typeof v === "number" ? v : numOf(String(v ?? "").split(/[-/]/)[0]);
  if (!spec || x == null) return "";
  const [g, y, rule] = spec;
  if ((rule === "nz" || rule === "bad") && x === 0) return "h-n";
  if (rule === "bad") return "h-r";
  if (rule === "inv") return x <= g ? "h-g" : x <= y ? "h-y" : "h-r";
  if (rule === "soft") return x >= g ? "h-g" : x >= y ? "h-y" : "h-n";      // a bonus, never a penalty
  return x >= g ? "h-g" : x >= y ? "h-y" : "h-r";
}
function heatRank(rank, name, pg, perGame) {
  if (!heatOn()) return "";
  const bad = (HEAT_SEASON_BAD[pg] || {})[name] || HEAT_SEASON_BAD.ALL[name];
  if (bad) { if (perGame == null) return ""; return perGame <= bad[0] ? "h-g" : perGame <= bad[1] ? "h-y" : "h-r"; }
  const r = numOf(String(rank || "").replace(/\D+/g, " ").trim().split(" ")[0]); if (!r) return "";
  return r <= 8 ? "h-g" : r <= 20 ? "h-y" : "h-r";
}
const BOXNAME = {
  passing: { YDS: "passingYards", AVG: "yardsPerPassAttempt", TD: "passingTouchdowns", INT: "interceptions", SACKS: "sacks", QBR: "adjQBR", RTG: "QBRating" },
  rushing: { CAR: "rushingAttempts", YDS: "rushingYards", AVG: "yardsPerRushAttempt", TD: "rushingTouchdowns", LONG: "longRushing" },
  receiving: { REC: "receptions", YDS: "receivingYards", AVG: "yardsPerReception", TD: "receivingTouchdowns", LONG: "longReception", TGTS: "receivingTargets" },
  defensive: { TOT: "totalTackles", SOLO: "soloTackles", SACKS: "sacks", TFL: "tacklesForLoss", PD: "passesDefended", "QB HTS": "QBHits" },
  interceptions: { INT: "interceptions" }
};
const FANT = { QB: [[22, 14], [22, 14]], RB: [[18, 9], [15, 7]], WR: [[16, 8], [12, 6]], TE: [[13, 6], [9, 4]] };
const fantHeat = (pos, pts, ppr) => { if (!heatOn() || !FANT[pos]) return ""; const [g, y] = FANT[pos][ppr ? 0 : 1]; return pts >= g ? "h-g" : pts >= y ? "h-y" : "h-r"; };


