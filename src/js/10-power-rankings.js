/* =====================================================================
   RANKING HELPERS: ESPN FPI, an opponent-adjusted margin model (used by the
   team ratings and the "compare with other rankings" table) and the
   rank-by-week chart. Power rankings were merged into Team rankings.
   ===================================================================== */
S.stView = S.stView || "div";
async function loadFPI() {
  return cached("fpi", 60 * 60e3, async () => {
    const d = await getJSON(`https://site.api.espn.com/apis/fitt/v3/sports/football/nfl/powerindex?season=${D.season}`);
    const names = ((d.categories || [])[0] || {}).names || [];
    const ix = n => names.indexOf(n), out = {};
    for (const t of d.teams || []) { const c = (t.categories || []).find(x => x.name === "fpi") || {}; const v = c.values || []; out[t.team.id] = { fpi: v[ix("fpi")], off: v[ix("epaoffense")], def: v[ix("epadefense")], st: v[ix("epaspecialteams")], sor: v[ix("accomplishmentrank")], rank: v[ix("fpirank")] }; }
    return out;
  });
}
function powerModel(games, uptoWeek) {
  const done = games.filter(g => g.state === "post" && g.wk <= uptoWeek);
  const ids = Object.keys(D.teams), G = {};
  ids.forEach(id => G[id] = []);
  for (const g of done) { const h = g.home.id, a = g.away.id, hs = +g.home.score, as = +g.away.score; if (!G[h] || !G[a]) continue; G[h].push({ opp: a, f: hs, a: as, wk: g.wk }); G[a].push({ opp: h, f: as, a: hs, wk: g.wk }); }
  const all = done.flatMap(g => [+g.home.score, +g.away.score]); const L = all.length ? all.reduce((x, y) => x + y, 0) / all.length : 22;
  let o = {}, d = {}; ids.forEach(id => { o[id] = 0; d[id] = 0; });
  for (let it = 0; it < 40; it++) {
    const o2 = {}, d2 = {};
    for (const id of ids) { const gs = G[id]; if (!gs.length) { o2[id] = 0; d2[id] = 0; continue; }
      const cap = x => Math.max(-24, Math.min(24, x));
      o2[id] = gs.reduce((s, x) => s + cap(x.f - L) + d[x.opp], 0) / gs.length;
      d2[id] = gs.reduce((s, x) => s + cap(L - x.a) + o[x.opp], 0) / gs.length; }
    const mo = ids.reduce((s, i) => s + o2[i], 0) / ids.length, md = ids.reduce((s, i) => s + d2[i], 0) / ids.length;
    ids.forEach(i => { o[i] = o2[i] - mo; d[i] = d2[i] - md; });
  }
  const out = {};
  for (const id of ids) {
    const gs = G[id], w = gs.filter(x => x.f > x.a).length, t = gs.filter(x => x.f === x.a).length;
    const last = gs.slice().sort((x, y) => y.wk - x.wk).slice(0, 4);
    out[id] = { srs: o[id] + d[id], off: o[id], def: d[id], pct: gs.length ? (w + t / 2) / gs.length : 0, form: last.length ? last.reduce((s, x) => s + Math.max(-21, Math.min(21, x.f - x.a)) + (o[x.opp] + d[x.opp]), 0) / last.length : 0, w, l: gs.length - w - t, t, gp: gs.length };
  }
  return out;
}
const zs = (ids, f) => { const v = ids.map(f), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; const o = {}; ids.forEach((id, i) => o[id] = (v[i] - m) / sd); return o; };
const rankBy = (ids, score, asc) => { const s = [...ids].sort((a, b) => asc ? score[a] - score[b] : score[b] - score[a]); const r = {}; s.forEach((id, i) => r[id] = i + 1); return r; };
function bumpChart(P, focus) {
  const W = 600, Hh = 260, pl = 34, pr = 84, pt = 12, pb = 24, n = P.lastWk;
  if (n < 2) return "";
  const x = w => pl + (w - 1) / (n - 1) * (W - pl - pr), y = r => pt + (r - 1) / 31 * (Hh - pt - pb);
  const grid = [1, 8, 16, 24, 32].map(r => `<line x1="${pl}" x2="${W - pr}" y1="${y(r)}" y2="${y(r)}" stroke="var(--line)" stroke-dasharray="2 4"/><text x="${pl - 6}" y="${y(r) + 4}" text-anchor="end">${r}</text>`).join("");
  const xt = Array.from({ length: n }, (_, i) => i + 1).filter(w => w === 1 || w === n || w % 3 === 0).map(w => `<text x="${x(w)}" y="${Hh - 6}" text-anchor="middle">Wk ${w}</text>`).join("");
  const lines = focus.map(id => { const h = P.hist[id]; return `<path d="M${h.map((r, i) => x(i + 1).toFixed(1) + "," + y(r).toFixed(1)).join("L")}" fill="none" stroke="${tcolor(id)}" stroke-width="2.5" stroke-linejoin="round"/><circle cx="${x(n)}" cy="${y(h[n - 1])}" r="4.5" fill="${tcolor(id)}" stroke="var(--surface)" stroke-width="2"/><text x="${x(n) + 9}" y="${y(h[n - 1]) + 4}" font-weight="700" style="fill:var(--ink)">${esc(abbr(id))} ${h[n - 1]}</text>`; }).join("");
  return `<svg viewBox="0 0 ${W} ${Hh}" class="bump" role="img" aria-label="Power ranking by week for ${esc(focus.map(abbr).join(", "))}">${grid}${xt}${lines}</svg>`;
}
