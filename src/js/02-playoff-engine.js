/* =====================================================================
   PLAYOFF ENGINE: records, NFL tiebreakers, seeding
   ===================================================================== */
function buildRecords(games, meta, winnerOf) {
  const R = {};
  for (const id in meta) R[id] = { id, w: 0, l: 0, t: 0, res: [], pf: 0, pa: 0 };
  for (const g of games) {
    const h = g.home.id, a = g.away.id; if (!R[h] || !R[a]) continue;
    const win = winnerOf(g); if (win == null) continue;
    const add = (me, opp, r) => { const x = R[me]; x.res.push({ opp, r }); if (r === 1) x.w++; else if (r === 0) x.l++; else x.t++; };
    if (win === "T") { add(h, a, .5); add(a, h, .5); } else { add(win, win === h ? a : h, 1); add(win === h ? a : h, win, 0); }
    if (g.state === "post") { R[h].pf += +g.home.score || 0; R[h].pa += +g.away.score || 0; R[a].pf += +g.away.score || 0; R[a].pa += +g.home.score || 0; }
  }
  for (const id in R) R[id].pct = pctOf(R[id].w, R[id].l, R[id].t);
  return R;
}
let TBLOG = null;
const TBNAMES = { div: ["Head-to-head", "Division record", "Record in common games", "Conference record", "Strength of victory", "Strength of schedule", "Point differential"],
  wild: ["Head-to-head", "Conference record", "Record in common games", "Strength of victory", "Strength of schedule", "Point differential"] };
function makeTB(R, meta) {
  const vs = (id, set) => { let s = 0, n = 0; for (const x of R[id].res) if (set.has(x.opp)) { s += x.r; n++; } return n ? s / n : null; };
  const divOf = id => meta[id].div, confOf = id => meta[id].conf;
  const divMates = id => new Set(Object.keys(meta).filter(x => x !== id && divOf(x) === divOf(id)));
  const confMates = id => new Set(Object.keys(meta).filter(x => x !== id && confOf(x) === confOf(id)));
  const opps = id => new Set(R[id].res.map(x => x.opp));
  const common = ids => { let s = null; for (const id of ids) { const o = opps(id); s = s ? new Set([...s].filter(x => o.has(x))) : o; } ids.forEach(i => s.delete(i)); return s; };
  const agg = list => { let w = 0, n = 0; for (const o of list) { w += R[o].w + R[o].t / 2; n += R[o].w + R[o].l + R[o].t; } return n ? w / n : 0; };
  const sov = id => agg(R[id].res.filter(x => x.r === 1).map(x => x.opp));
  const sos = id => agg(R[id].res.map(x => x.opp));
  const diff = id => R[id].pf - R[id].pa;
  const h2hAmong = (id, set) => vs(id, set);
  const sweep = (id, others) => {
    // wild-card H2H applies only when one club beat (or lost to) every other club
    let beatAll = true, lostAll = true;
    for (const o of others) { const g = R[id].res.filter(x => x.opp === o); if (!g.length) return 0; if (!g.every(x => x.r === 1)) beatAll = false; if (!g.every(x => x.r === 0)) lostAll = false; }
    return beatAll ? 1 : lostAll ? -1 : 0;
  };
  function pickBest(block, mode) {
    if (block.length === 1) return block[0];
    let cands = block;
    if (mode === "wild") {
      const by = {}; for (const id of block) (by[divOf(id)] = by[divOf(id)] || []).push(id);
      cands = Object.values(by).map(g => pickBest(g, "div"));
      if (cands.length === 1) return cands[0];
    }
    const set = new Set(cands);
    const steps = mode === "div" ? [
      id => h2hAmong(id, new Set([...set].filter(x => x !== id))),
      id => vs(id, divMates(id)),
      id => { const c = common(cands); return c.size ? vs(id, c) : null; },
      id => vs(id, confMates(id)),
      sov, sos, diff
    ] : [
      id => cands.length === 2 ? h2hAmong(id, new Set(cands.filter(x => x !== id))) : sweep(id, cands.filter(x => x !== id)),
      id => vs(id, confMates(id)),
      id => { const c = common(cands); if (!c || c.size === 0) return null; const n = R[id].res.filter(x => c.has(x.opp)).length; return cands.every(t => R[t].res.filter(x => c.has(x.opp)).length >= 4) ? vs(id, c) : null; },
      sov, sos, diff
    ];
    for (let si = 0; si < steps.length; si++) {
      const vals = cands.map(id => [id, steps[si](id)]);
      if (vals.some(v => v[1] == null)) continue;
      const max = Math.max(...vals.map(v => v[1]));
      const keep = vals.filter(v => Math.abs(v[1] - max) < 1e-9).map(v => v[0]);
      if (keep.length === 1) { if (TBLOG) TBLOG.push({ winner: keep[0], over: cands.filter(x => x !== keep[0]), how: TBNAMES[mode][si], mode, div: divOf(keep[0]) }); return keep[0]; }
      if (keep.length < cands.length) return pickBest(keep, mode);
    }
    const coin = [...cands].sort((a, b) => abbr(a) < abbr(b) ? -1 : 1)[0];
    if (TBLOG) TBLOG.push({ winner: coin, over: cands.filter(x => x !== coin), how: "Coin toss (all tiebreakers even)", mode, div: divOf(coin) });
    return coin;
  }
  function order(ids, mode) {
    const sorted = [...ids].sort((a, b) => R[b].pct - R[a].pct);
    const out = [];
    let i = 0;
    while (i < sorted.length) {
      let j = i; while (j + 1 < sorted.length && Math.abs(R[sorted[j + 1]].pct - R[sorted[i]].pct) < 1e-9) j++;
      let block = sorted.slice(i, j + 1);
      while (block.length) { const b = pickBest(block, mode); out.push(b); block = block.filter(x => x !== b); }
      i = j + 1;
    }
    return out;
  }
  return { order, divOf, confOf, sos };
}
function seedConference(conf, R, meta, tb) {
  const ids = Object.keys(meta).filter(id => meta[id].conf === conf);
  const divs = [...new Set(ids.map(id => meta[id].div))];
  const divOrder = {}; for (const d of divs) divOrder[d] = tb.order(ids.filter(id => meta[id].div === d), "div");
  const winners = tb.order(divs.map(d => divOrder[d][0]), "wild");
  // wild cards: within a division the order must respect division rank
  let rest = ids.filter(id => !winners.includes(id));
  const wild = [];
  while (rest.length) {
    const tops = divs.map(d => divOrder[d].find(id => rest.includes(id))).filter(Boolean);
    const best = tb.order(tops, "wild")[0];
    wild.push(best); rest = rest.filter(x => x !== best);
  }
  return { seeds: [...winners, ...wild], winners, divOrder };
}
function playoffPicture(winnerOf, games, withLog) {
  const meta = teamMeta(); if (!Object.keys(meta).length) return null;
  TBLOG = withLog ? [] : null;
  const R = buildRecords(games, meta, winnerOf), tb = makeTB(R, meta);
  const out = { R, meta, tb };
  for (const c of ["AFC", "NFC"]) out[c] = seedConference(c, R, meta, tb);
  out.tblog = TBLOG; TBLOG = null;
  return out;
}
const actualWinner = g => g.state !== "post" ? null : (+g.home.score > +g.away.score ? g.home.id : +g.home.score < +g.away.score ? g.away.id : "T");

/* simple, safe clinch / elimination bounds (ignores tiebreakers, so it never claims too much) */
function clinchMarks(P, games) {
  const left = {}; for (const id in P.R) left[id] = 0;
  for (const g of games) if (g.state !== "post") { if (g.home.id in left) left[g.home.id]++; if (g.away.id in left) left[g.away.id]++; }
  const marks = {};
  for (const id in P.R) {
    const r = P.R[id], conf = P.meta[id].conf, div = P.meta[id].div;
    const maxW = r.w + left[id] + r.t / 2, curW = r.w + r.t / 2;
    const confIds = Object.keys(P.R).filter(x => x !== id && P.meta[x].conf === conf);
    const divIds = confIds.filter(x => P.meta[x].div === div);
    const mx = x => P.R[x].w + left[x] + P.R[x].t / 2, cur = x => P.R[x].w + P.R[x].t / 2;
    if (divIds.every(x => mx(x) < curW)) marks[id] = "z";
    else if (confIds.filter(x => mx(x) >= curW).length <= 6) marks[id] = "x";
    else if (confIds.filter(x => cur(x) > maxW).length >= 7) marks[id] = "e";
  }
  return marks;
}
const MARK = { z: "Clinched division", x: "Clinched playoffs", e: "Eliminated" };
const markTag = m => m ? `<span class="mk mk-${m}" title="${MARK[m]}">${m === "e" ? "out" : m}</span>` : "";

