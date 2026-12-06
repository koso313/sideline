/* =====================================================================
   PLAYOFFS TAB
   ===================================================================== */
/* ---------- playoff odds: Monte Carlo over the games left ----------
   Each open game gets a home-win probability from the betting line when there is one,
   otherwise from each team's scoring margin (shrunk toward average) plus home field.
   Every simulated season is seeded with the full tiebreaker engine. */
const SIMC = new Map(), SIMRUN = new Set();
const ncdf = x => { const t = 1 / (1 + .2316419 * Math.abs(x)), d = .3989423 * Math.exp(-x * x / 2); const p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
function teamRatings(games) {
  const m = {}, n = {};
  for (const g of games) if (g.state === "post") { const d = (+g.home.score) - (+g.away.score); m[g.home.id] = (m[g.home.id] || 0) + d; m[g.away.id] = (m[g.away.id] || 0) - d; n[g.home.id] = (n[g.home.id] || 0) + 1; n[g.away.id] = (n[g.away.id] || 0) + 1; }
  const r = {}; for (const id in m) r[id] = m[id] / (n[id] + 4); return r;
}
function homeWinProb(g, R) {
  const mm = String(g.odds || "").match(/^([A-Z]{2,4})\s*-([\d.]+)/);
  let margin = (R[g.home.id] || 0) - (R[g.away.id] || 0) + 1.5;
  if (mm) { const fav = [g.home.id, g.away.id].find(x => abbr(x) === mm[1]); if (fav) margin = fav === g.home.id ? +mm[2] : -mm[2]; }
  if (g.state === "in") { const d = (+g.home.score || 0) - (+g.away.score || 0); return ncdf((d + margin * .4) / 9); }
  return ncdf(margin / 13.5);
}
/* walk the NFL bracket: pick(conf, round, higherSeed, lowerSeed) → winner id or null. Reseeds after the wild card round. */
function runBracket(P, pick) {
  const out = {};
  for (const c of ["AFC", "NFC"]) {
    const s = P[c].seeds.slice(0, 7), seedOf = id => s.indexOf(id) + 1;
    const wc = [[s[1], s[6]], [s[2], s[5]], [s[3], s[4]]].map(([a, b]) => ({ a, b, w: a && b ? pick(c, "WC", a, b) : null }));
    let div = [{ a: null, b: null, w: null }, { a: null, b: null, w: null }];
    if (wc.every(g => g.w)) { const rem = [s[0], ...wc.map(g => g.w)].sort((x, y) => seedOf(x) - seedOf(y)); div = [{ a: rem[0], b: rem[3] }, { a: rem[1], b: rem[2] }]; div.forEach(g => g.w = pick(c, "DIV", g.a, g.b)); }
    let conf = { a: null, b: null, w: null };
    if (div.every(g => g.w)) { const [x, y] = div.map(g => g.w).sort((x, y) => seedOf(x) - seedOf(y)); conf = { a: x, b: y, w: pick(c, "CONF", x, y) }; }
    out[c] = { seeds: s, bye: s[0], wc, div, conf };
  }
  const sb = { a: out.AFC.conf.w || null, b: out.NFC.conf.w || null, w: null };
  if (sb.a && sb.b) sb.w = pick("SB", "SB", sb.a, sb.b);
  out.SB = sb;
  return out;
}
const postGames = () => D.weeks.filter(w => w.type === 3).flatMap(w => (w.games || []).map(g => Object.assign({ rnd: w.label }, g)));
const findPost = (a, b) => postGames().find(g => (g.home.id === a && g.away.id === b) || (g.home.id === b && g.away.id === a));
function simPlayoffs(games, fixed, onDone, probFn, tag) {
  fixed = fixed || {};
  const PG = postGames();
  const key = games.filter(g => g.state === "post").length + "|" + games.filter(g => g.state === "in").map(g => g.id + ":" + g.home.score + "-" + g.away.score).join(",") + "|" + Object.keys(fixed).sort().map(k => k + "=" + fixed[k]).join(",") + "|" + PG.filter(g => g.state !== "pre").map(g => g.id + ":" + g.state + g.home.score + "-" + g.away.score).join(",") + (tag ? "|" + tag : "");
  if (SIMC.has(key)) return SIMC.get(key);
  if (SIMRUN.has(key)) return null;
  SIMRUN.add(key);
  // a seeded random stream: the same games and picks always give the same odds on every screen
  let seed = 2166136261; for (let i = 0; i < key.length; i++) seed = Math.imul(seed ^ key.charCodeAt(i), 16777619);
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const R = teamRatings(games), open = games.filter(g => g.state !== "post" && !fixed[g.id]);
  const prob = new Map(open.map(g => [g.id, probFn ? probFn(g) : homeWinProb(g, R)]));
  const made = {}, div = {}, seedN = {}, N = 1000; let done = 0;
  // playoff rounds: strength from team ratings when available (1 OVR point ≈ 0.8 points of margin), else adjusted margin
  const OV = ovrNow(), str = id => OV && OV.by[id] ? OV.by[id].ovr * .8 : (R[id] || 0);
  const rDiv = {}, rConf = {}, rSB = {}, rWin = {};
  const pickSim = (c, rd, a, b) => {
    const g = PG.find(x => (x.home.id === a && x.away.id === b) || (x.home.id === b && x.away.id === a));
    if (g && g.state === "post") { const w = actualWinner(g); return w === "T" ? a : w; }
    let pa;
    if (g && g.state === "in") { const ph = homeWinProb(g, R); pa = g.home.id === a ? ph : 1 - ph; }
    else pa = ncdf((str(a) - str(b) + (c === "SB" ? 0 : 1.5)) / 13.5);
    return rnd() < pa ? a : b;
  };
  const step = () => {
    const end = Math.min(N, done + 80);
    for (; done < end; done++) {
      const out = {}; for (const g of open) out[g.id] = rnd() < prob.get(g.id) ? g.home.id : g.away.id;
      const P = playoffPicture(g => g.state === "post" ? actualWinner(g) : (fixed[g.id] || out[g.id]), games);
      for (const c of ["AFC", "NFC"]) { P[c].seeds.slice(0, 7).forEach((id, i) => { made[id] = (made[id] || 0) + 1; (seedN[id] = seedN[id] || [0, 0, 0, 0, 0, 0, 0])[i]++; }); P[c].winners.forEach(id => div[id] = (div[id] || 0) + 1); }
      if (!Object.keys(fixed).length) {
        const br = runBracket(P, pickSim), inc = (o, id) => { if (id) o[id] = (o[id] || 0) + 1; };
        for (const c of ["AFC", "NFC"]) { br[c].div.forEach(g => { inc(rDiv, g.a); inc(rDiv, g.b); }); inc(rConf, br[c].conf.a); inc(rConf, br[c].conf.b); }
        inc(rSB, br.SB.a); inc(rSB, br.SB.b); inc(rWin, br.SB.w);
      }
    }
    if (done < N) setTimeout(step, 0);
    else { const res = { po: {}, div: {}, seed: {}, prob: Object.fromEntries(prob), rounds: { div: {}, conf: {}, sb: {}, champ: {} } }; for (const id in D.teams) { res.po[id] = (made[id] || 0) / N; res.div[id] = (div[id] || 0) / N; res.rounds.div[id] = (rDiv[id] || 0) / N; res.rounds.conf[id] = (rConf[id] || 0) / N; res.rounds.sb[id] = (rSB[id] || 0) / N; res.rounds.champ[id] = (rWin[id] || 0) / N; res.seed[id] = (seedN[id] || [0, 0, 0, 0, 0, 0, 0]).map(x => x / N); } SIMC.set(key, res); SIMRUN.delete(key); if (onDone) onDone(); }
  };
  setTimeout(step, 0);
  return null;
}
const fmtP = (p, mark) => mark === "x" || mark === "z" ? "100%" : mark === "e" ? "0%" : p == null ? "…" : p >= .995 ? ">99%" : p <= .005 ? (p === 0 ? "0%" : "<1%") : Math.round(p * 100) + "%";
const pClass = p => p == null ? "" : p >= .75 ? "hi" : p <= .2 ? "lo" : "mid";
const rerenderIf = (tab, seg) => () => { if ($("#view").dataset.tab === tab && (!seg || S.poSeg === seg)) softRerender(); };
/* scroll the first highlighted (My Teams) row into view once per view */
function centerMine(key) {
  if (!PREF.my.length || S.centeredKey === key) return;
  const el = document.querySelector("#view .mine"); if (!el) return;
  S.centeredKey = key;
  requestAnimationFrame(() => el.scrollIntoView({ block: "center", behavior: "smooth" }));
}
// the predictor's one-line status for your teams (records, seeds and odds include your picks)
function mineLine(P, pct, marks, picks) {
  if (!PREF.my.length || !P || D.past) return "";
  const n = Object.keys(picks || {}).length;
  return `<div class="ytline">${PREF.my.map(id => { const c = P.meta[id] && P.meta[id].conf; if (!c) return ""; const s = P[c].seeds.indexOf(id) + 1, p = pct && pct.po[id];
    return `<button class="ytl" data-act="team" data-id="${esc(id)}">${logo(id)}<b>${esc(abbr(id))}</b><span class="num">${recStr(P.R[id])}</span><span>${s <= 7 ? "No. " + s : ordinal(s)}</span><em class="pp ${pClass(p)}">${fmtP(p, marks && marks[id])}</em></button>`; }).join("")}<small>${n ? "With your picks" : "If it ended today · playoff chance"}</small></div>`;
}
function mineSummary(P, pct, marks, pk) {
  if (!PREF.my.length || !P) return "";
  // in the predictor, say plainly that records and odds include your picks
  const pickNote = id => {
    if (!pk) return "";
    const left = pk.games.filter(g => g.state !== "post" && (g.home.id === id || g.away.id === id)), mine = left.filter(g => pk.picks[g.id]);
    if (!mine.length) return `<span class="ytpk">Now ${recStr(pk.base.R[id])} · none of ${left.length} remaining games picked</span>`;
    const w = mine.filter(g => pk.picks[g.id] === id).length, t = mine.filter(g => pk.picks[g.id] === "T").length, l = mine.length - w - t;
    return `<span class="ytpk">Now ${recStr(pk.base.R[id])} · your picks: ${w}-${l}${t ? "-" + t : ""} in ${mine.length} of ${left.length} remaining games</span>`;
  };
  return `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams" : "Your team"}</h3>${PREF.my.map(id => {
    const c = P.meta[id] && P.meta[id].conf; if (!c) return "";
    const s = P[c].seeds.indexOf(id) + 1, p = pct && pct.po[id], m = marks && marks[id];
    return `<div class="ytrow">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}<span class="rec num" title="${pk ? "Record with your picks" : "Record"}">${recStr(P.R[id])}</span><span class="ytseed">${s <= 7 ? (s <= 4 ? "Division leader · " : "Wild card · ") + "No. " + s + " seed" : ordinal(s) + " in " + c}</span>${D.past ? "" : `<span class="pp ${pClass(p)}">${fmtP(p, m)}</span>`}${pickNote(id)}</div>`;
  }).join("")}<p class="pmeta">${D.past ? `Final ${esc(D.season)} regular-season standings.` : pk && Object.keys(pk.picks).length ? "Records, seeds and playoff chances include your picks. Games you haven't picked are simulated; once every game is picked, the result is set." : "Playoff chances from simulating the games left."}</p></div>`;
}

