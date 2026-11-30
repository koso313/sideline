/* =====================================================================
   GAME SCREEN ADDITIONS: drive tracker, plays, injuries, info, matchup, betting
   ===================================================================== */
function fieldSVG(g, sm) {
  const home = g.home.id, away = g.away.id;
  const dr = sm && sm.drive, last = dr && dr.plays && dr.plays[dr.plays.length - 1];
  let yl = last && last.yl != null ? last.yl : g.yl;
  if (yl == null) return "";
  const poss = g.poss || (dr && dr.team);
  const toward = poss === home ? 1 : -1;          // yard line counts from the home goal line
  const dist = g.dist || 0;
  const X = y => 50 + Math.max(0, Math.min(100, y)) * 5;
  const lines = Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map(y => `<line x1="${X(y)}" x2="${X(y)}" y1="8" y2="112" stroke="#fff" stroke-opacity="${y === 50 ? .7 : .35}" stroke-width="${y === 50 ? 2 : 1}"/><text x="${X(y)}" y="104" text-anchor="middle" fill="#fff" fill-opacity=".75" font-size="13" font-weight="700">${y <= 50 ? y : 100 - y}</text>`).join("");
  const startYl = dr && dr.plays && dr.plays[0] ? dr.plays[0].ylS : null;
  const fd = dist && dist < 100 ? X(yl + dist * toward) : null;
  return `<svg viewBox="0 0 600 120" class="field" role="img" aria-label="${esc(abbr(poss))} has the ball, ${esc(g.down || "")}">
    <rect x="0" y="0" width="600" height="120" rx="10" fill="#1F7A44"/>
    <rect x="0" y="0" width="50" height="120" rx="10" fill="${deep(home)}"/><rect x="40" y="0" width="10" height="120" fill="${deep(home)}"/>
    <rect x="550" y="0" width="50" height="120" rx="10" fill="${deep(away)}"/><rect x="550" y="0" width="10" height="120" fill="${deep(away)}"/>
    <text x="25" y="66" fill="#fff" font-size="16" font-weight="800" text-anchor="middle" transform="rotate(-90 25 60)">${esc(abbr(home))}</text>
    <text x="575" y="66" fill="#fff" font-size="16" font-weight="800" text-anchor="middle" transform="rotate(90 575 60)">${esc(abbr(away))}</text>
    ${lines}
    ${startYl != null ? `<rect x="${Math.min(X(startYl), X(yl))}" y="44" width="${Math.abs(X(yl) - X(startYl))}" height="32" fill="${tcolor(poss)}" fill-opacity=".45"/>` : ""}
    <line x1="${X(yl)}" x2="${X(yl)}" y1="8" y2="112" stroke="#4FA3FF" stroke-width="3"/>
    ${fd ? `<line x1="${fd}" x2="${fd}" y1="8" y2="112" stroke="#FFD43B" stroke-width="3"/>` : ""}
    <g transform="translate(${X(yl)} 60) scale(${toward} 1)"><ellipse cx="0" cy="0" rx="13" ry="8" fill="#8B4A1F" stroke="#fff" stroke-width="1.5"/><path d="M-5 0h10" stroke="#fff" stroke-width="1.5"/><path d="M16 0l8 0m-4 -4l4 4l-4 4" stroke="#fff" stroke-width="2" fill="none"/></g>
  </svg>`;
}
function driveCard(g, sm) {
  if (g.state !== "in") return "";
  const f = fieldSVG(g, sm); if (!f) return "";
  const dr = sm && sm.drive;
  return `<div class="card"><h3>On the field</h3>${f}<div class="dmeta"><b>${esc(abbr(g.poss || (dr && dr.team)))} ball</b>${g.down ? ` · ${esc(g.down)}` : ""}${g.redzone ? ' · <span class="rz">Red zone</span>' : ""}${dr && dr.desc ? `<br>This drive: ${esc(dr.desc)}` : ""}</div>${g.lastPlay ? `<p class="lastplay">${esc(g.lastPlay)}</p>` : ""}</div>`;
}
function playsHTML(g, sm) {
  const all = [sm.drive, ...(sm.drives || [])].filter(Boolean);
  if (!all.length) return `<p class="empty">No plays yet.</p>`;
  return `<div class="card">${all.map((d, i) => `<details class="drive"${i === 0 ? " open" : ""}><summary>${logo(d.team)}<div class="txt"><b>${esc(d.res || (i === 0 && g.state === "in" ? "Current drive" : "Drive"))}</b><span>${esc(d.desc || "")}${d.start ? " · from " + esc(d.start) : ""}</span></div>${d.score ? '<span class="sc-tag">SCORE</span>' : ""}</summary>
    <ol class="plays">${[...(d.plays || [])].reverse().map(p => `<li${p.s ? ' class="scoring"' : ""}><small>${esc(p.dd || "")}${p.c ? " · Q" + esc(p.q) + " " + esc(p.c) : ""}</small>${esc(p.t || "")}</li>`).join("")}</ol></details>`).join("")}</div>`;
}
const shortInj = s => /injured reserve/i.test(s) ? "IR" : /questionable/i.test(s) ? "Quest." : /doubtful/i.test(s) ? "Doubt." : /physically unable|pup/i.test(s) ? "PUP" : /suspend/i.test(s) ? "Susp." : s;
function injuryCard(g, sm) {
  const inj = (sm && sm.injuries || []).filter(t => t.items && t.items.length);
  if (!inj.length) return "";
  const byId = Object.fromEntries(inj.map(t => [t.id, t.items]));
  const col = id => (byId[id] || []).map(i => `<button class="irow" data-act="player" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${esc(i.pos || "")}${i.type ? " · " + esc(i.type) : ""}</span><em class="inj" title="${esc(i.status)}">${esc(shortInj(i.status))}</em></button>`).join("") || `<p class="pmeta">None listed</p>`;
  return `<div class="card"><h3>Injury report</h3><div class="ldr"><div><div class="cat">${esc(g.away.abbr)}</div>${col(g.away.id)}</div><div><div class="cat">${esc(g.home.abbr)}</div>${col(g.home.id)}</div></div></div>`;
}
function infoCard(g, sm) {
  if (!sm) return "";
  const v = sm.venueInfo || {};
  const rows = [["Stadium", [g.venue, v.city && v.state ? v.city + ", " + v.state : g.city].filter(Boolean).join(" · ")], ["Surface", v.grass == null ? "" : v.grass ? "Grass" : "Turf"], ["Weather", sm.weather], ["Attendance", sm.att ? Number(sm.att).toLocaleString() : ""], ["TV", g.tv]].filter(r => r[1]);
  const off = (sm.officials || []).slice(0, 7);
  return `<div class="card"><h3>Game info</h3>${rows.map(([k, val]) => `<div class="srank"><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join("")}${off.length ? `<div class="qh">Officials</div>${off.map(([p, n]) => `<div class="srank"><span>${esc(p)}</span><b>${esc(n)}</b></div>`).join("")}` : ""}</div>`;
}
function matchupCard(g) {
  if (!D.live) return "";
  const bt = peek("byteam");
  if (!bt) { ensureByTeam().then(() => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game === g.id && S.gtab === "overview") { const t = sh.scrollTop; openGame(g.id); sh.scrollTop = t; } }).catch(() => {}); return `<div class="card"><h3>Season matchup</h3>${spinner()}</div>`; }
  const A = g.away.id, H = g.home.id;
  needTeamBoxes(); BOX = boxLines();
  const TL = teamLiveAdjust(bt), B = TL.bt;
  const keys = ["pts", "ptsA", "yds", "ydsA", "pass", "rush", "third", "to", "sacks"];
  const rows = keys.map(k => { const s = TSTAT.find(x => x.k === k), { ranks } = tstatRanks(B, s), a = tstatVal(B, A, s), h = tstatVal(B, H, s); if (!a || !h) return ""; const aBetter = s.low ? a.v < h.v : a.v > h.v, same = a.v === h.v;
    return `<div class="mrow"><span class="${!same && aBetter ? "b" : ""}">${esc(s.fmt(a.v))}${tdl(s, teamDelta(TL, A, s))} ${rankChip(ranks[A])}</span><em>${esc(s.label)}</em><span class="${!same && !aBetter ? "b" : ""}">${rankChip(ranks[H])} ${esc(s.fmt(h.v))}${tdl(s, teamDelta(TL, H, s))}</span></div>`; }).join("");
  const sched = peek("sched-" + A);
  let h2h = "";
  if (sched) {
    const met = schedEvents(sched).filter(e => e.opp === H && e.state === "post" && e.id !== g.id);
    if (met.length) h2h = `<div class="qh">Earlier this season</div>${met.map(e => `<button class="srow" data-act="game" data-id="${esc(e.id)}"><span class="wk">W${esc(e.week)}</span>${logo(e.win ? A : H)}<b>${esc(abbr(e.win ? A : H))} won ${esc(Math.max(+e.my, +e.their))}-${esc(Math.min(+e.my, +e.their))}</b></button>`).join("")}`;
  } else teamSchedule(A).catch(() => {});
  return `<div class="card"><h3>Season matchup</h3><div class="mhead"><span>${logo(A)}${esc(g.away.abbr)}</span><span>${esc(g.home.abbr)}${logo(H)}</span></div>${rows}${h2h}</div>`;
}
/* ---------- head-to-head: every meeting over the last six seasons ---------- */
function h2hCard(g) {
  if (!D.live) return "";
  const A = g.away.id, H = g.home.id, key = "h2h-" + [A, H].sort().join("-") + "-" + D.season;
  const c = peek(key);
  if (c === undefined) {
    cached(key, 6 * 3600e3, async () => {
      const years = Array.from({ length: 6 }, (_, i) => D.season - i);
      const out = [];
      await Promise.all(years.map(async y => { try { const sc = y === D.season && peek("sched-" + A) ? peek("sched-" + A) : await getJSON(`${API}/teams/${A}/schedule?season=${y}&seasontype=2`); for (const e of schedEvents(sc)) if (e.opp === H && e.state === "post") out.push(Object.assign({ season: y }, e)); } catch (e) {}
        if (y < D.season) try { const po = await getJSON(`${API}/teams/${A}/schedule?season=${y}&seasontype=3`); for (const e of schedEvents(po)) if (e.opp === H && e.state === "post") out.push(Object.assign({ season: y, po: true }, e)); } catch (e) {} }));
      return out.filter((e, i, arr) => arr.findIndex(x => x.id === e.id) === i).sort((a, b) => a.date < b.date ? 1 : -1);
    }).then(() => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game === g.id && S.gtab === "overview") { const t = sh.scrollTop; openGame(g.id); sh.scrollTop = t; } }).catch(() => {});
    return `<div class="card"><h3>Head to head</h3><p class="loading">Looking up past meetings…</p></div>`;
  }
  const met = (c || []).filter(e => e.id !== g.id);
  if (!met.length) return `<div class="card"><h3>Head to head</h3><p class="pmeta">These teams haven't met since ${D.season - 5}.</p></div>`;
  const aw = met.filter(e => e.win).length, ties = met.filter(e => !e.win && +e.my === +e.their).length, hw = met.length - aw - ties;
  const lead = aw === hw ? `Series tied ${aw}-${hw}${ties ? "-" + ties : ""}` : `${esc(tName(aw > hw ? A : H))} lead ${Math.max(aw, hw)}-${Math.min(aw, hw)}${ties ? "-" + ties : ""}`;
  const row = e => { const w = e.win ? A : +e.my === +e.their ? null : H, hi = Math.max(+e.my, +e.their), lo = Math.min(+e.my, +e.their);
    return `<button class="srow" data-act="game" data-id="${esc(e.id)}"><span class="wk">${e.season}${e.po ? " PO" : ""}</span>${w ? logo(w) : ""}<b>${w ? esc(abbr(w)) + " won " + hi + "-" + lo : "Tie " + hi + "-" + lo}</b><span class="res">${esc(fmtShortDay(e.date))} · ${e.home ? "at " + esc(abbr(A)) : "at " + esc(abbr(H))}</span></button>`; };
  return `<div class="card h2h"><h3>Head to head<small>Since ${D.season - 5}</small></h3><div class="h2hs"><span>${logo(A)}<b>${aw}</b></span><em>${lead}</em><span><b>${hw}</b>${logo(H)}</span></div>${met.slice(0, 8).map(row).join("")}${met.length > 8 ? `<p class="pmeta">${met.length - 8} earlier meetings not shown.</p>` : ""}</div>`;
}
function bettingCard(g, sm) {
  const L = sm && sm.lines; if (!L || PREF.odds === false) return "";
  const r = (lbl, o, c) => (o || c) ? `<div class="srank"><span>${esc(lbl)}</span><b class="num">${o ? esc(o) + " → " : ""}${esc(c || "–")}</b></div>` : "";
  const ats = (sm.ats || []).filter(t => t.recs.length);
  return `<div class="card"><h3>Betting</h3><p class="pmeta">Opening line → latest${sm.odds && sm.odds.book ? " (" + esc(sm.odds.book) + ")" : ""}</p>
    ${r(g.away.abbr + " spread", L.sAo, L.sAc)}${r(g.home.abbr + " spread", L.sHo, L.sHc)}${r("Total (over/under)", L.to, L.tc)}${r(g.away.abbr + " moneyline", L.mAo, L.mAc)}${r(g.home.abbr + " moneyline", L.mHo, L.mHc)}
    ${ats.length ? `<div class="qh">Against the spread</div>${ats.map(t => `<div class="srank"><span>${esc(abbr(t.id))}</span><b>${t.recs.map(([k, v]) => esc(k) + " " + esc(v)).join(" · ")}</b></div>`).join("")}` : ""}</div>`;
}

