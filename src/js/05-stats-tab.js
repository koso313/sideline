/* =====================================================================
   STATS TAB: players (deep lists), teams (rankings), fantasy
   ===================================================================== */
S.stSeg = S.stSeg || "players";
const PSTAT = [
  { k: "passYds", label: "Passing yards", cat: "offense:passing", sort: "passing.passingYards", group: "passing", main: "passingYards", extra: [["completions", "CMP"], ["passingAttempts", "ATT"], ["passingTouchdowns", "TD"], ["interceptions", "INT"]] },
  { k: "passTD", label: "Passing TDs", cat: "offense:passing", sort: "passing.passingTouchdowns", group: "passing", main: "passingTouchdowns", extra: [["passingYards", "YDS"], ["interceptions", "INT"], ["QBRating", "RTG"]] },
  { k: "rating", label: "QB rating", cat: "offense:passing", sort: "passing.QBRating", group: "passing", main: "QBRating", extra: [["passingYards", "YDS"], ["passingTouchdowns", "TD"], ["interceptions", "INT"]] },
  { k: "rushYds", label: "Rushing yards", cat: "offense:rushing", sort: "rushing.rushingYards", group: "rushing", main: "rushingYards", extra: [["rushingAttempts", "CAR"], ["yardsPerRushAttempt", "AVG"], ["rushingTouchdowns", "TD"]] },
  { k: "rushTD", label: "Rushing TDs", cat: "offense:rushing", sort: "rushing.rushingTouchdowns", group: "rushing", main: "rushingTouchdowns", extra: [["rushingYards", "YDS"], ["rushingAttempts", "CAR"]] },
  { k: "recYds", label: "Receiving yards", cat: "offense:receiving", sort: "receiving.receivingYards", group: "receiving", main: "receivingYards", extra: [["receptions", "REC"], ["receivingTargets", "TGT"], ["receivingTouchdowns", "TD"]] },
  { k: "rec", label: "Receptions", cat: "offense:receiving", sort: "receiving.receptions", group: "receiving", main: "receptions", extra: [["receivingYards", "YDS"], ["receivingTargets", "TGT"], ["receivingTouchdowns", "TD"]] },
  { k: "recTD", label: "Receiving TDs", cat: "offense:receiving", sort: "receiving.receivingTouchdowns", group: "receiving", main: "receivingTouchdowns", extra: [["receptions", "REC"], ["receivingYards", "YDS"]] },
  { k: "tackles", label: "Tackles", cat: "defense:defensive", sort: "defensive.totalTackles", group: "defensive", main: "totalTackles", extra: [["soloTackles", "SOLO"], ["sacks", "SACK"], ["tacklesForLoss", "TFL"]] },
  { k: "sacks", label: "Sacks", cat: "defense:defensive", sort: "defensive.sacks", group: "defensive", main: "sacks", extra: [["totalTackles", "TOT"], ["tacklesForLoss", "TFL"]] },
  { k: "ints", label: "Interceptions", cat: "defense:defensiveInterceptions", sort: "defensiveInterceptions.interceptions", group: "defensiveInterceptions", main: "interceptions", extra: [] }
];
S.pstat = S.pstat || "passYds"; S.pteam = S.pteam || ""; S.ppos = S.ppos || "";
async function statList(s) {
  return cached("plist-" + s.k, 15 * 60e3, async () => {
    const d = await getJSON(`${WAPI}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=${s.k === "rating" ? "true" : "false"}&page=1&limit=100&category=${encodeURIComponent(s.cat)}&sort=${encodeURIComponent(s.sort + ":desc")}&season=${D.season}&seasontype=2`);
    const names = {}; for (const c of d.categories || []) names[c.name.toLowerCase()] = c.names || [];
    return (d.athletes || []).map(a => {
      const grp = (a.categories || []).find(c => c.name.toLowerCase() === s.group.toLowerCase()) || {};
      const nm = names[s.group.toLowerCase()] || [];
      const get = n => { const i = nm.indexOf(n); return i < 0 ? "" : (grp.totals || [])[i]; };
      const at = a.athlete || {}, g = s.group.toLowerCase(), vals = {};
      nm.forEach((n, i) => { const v = numOf((grp.totals || [])[i]); if (v != null) vals[g + "." + n] = v; });
      return { id: at.id, name: at.displayName, team: at.teamId, pos: (at.position || {}).abbreviation, vals, main: get(s.main), extra: s.extra.map(([n, l]) => [l, get(n)]) };
    });
  });
}
function renderStats() {
  const segs = [["players", "Players"], ["teams", "Team rankings"], ["fantasy", "Fantasy"], ["injuries", "Injuries"]];
  $("#subnav").innerHTML = segs.map(([k, l]) => `<button class="chip" data-act="stseg" data-id="${k}" aria-pressed="${S.stSeg === k}">${l}</button>`).join("");
  if (S.stSeg === "players") return renderPlayersStats();
  if (!D.live) { $("#view").innerHTML = liveOnly(S.stSeg === "teams" ? "Team rankings" : "Fantasy"); return; }
  if (S.stSeg === "teams") return renderTeamRankings();
  if (S.stSeg === "injuries") return renderInjuries();
  renderFantasy();
}
/* ---------- player card with a color-coded weekly game log (any season), like Sleeper ----------
   Wide screens: tap a player in the list to load them into the card on the left.
   Phones: the card's "Game log" button expands it in place. */
S.pcard = S.pcard || null; S.pcardSeason = S.pcardSeason || null; S.pcardOpen = S.pcardOpen || false;
const RND = { 1: "WC", 2: "DIV", 3: "CONF", 4: "PB", 5: "SB" };
function pcardLog(p) {
  const season = +(S.pcardSeason || D.season), cur = season === +D.season && !D.past;
  const key = cur ? "athlog-" + p.id : `athlogy-${p.id}-${season}`;
  const lg = peek(key);
  const again = () => { if ($("#view").dataset.tab === "stats" && S.stSeg === "players") softRerender(); };
  if (!lg) { cached(key, cur ? 10 * 60e3 : 24 * 3600e3, () => getJSON(`${WAPI}/athletes/${p.id}/gamelog?season=${season}`)).then(again).catch(() => { S.pcardErr = key; again(); }); return S.pcardErr === key ? `<p class="empty">No game log for ${season}.</p>` : spinner("Loading the game log…"); }
  const seasons = (((lg.filters || []).find(x => x.name === "season") || {}).options || []).map(o => +o.value).filter(Boolean);
  const pick = seasons.length > 1 ? `<label class="sel pcseason">Season <select data-pcseason="1">${seasons.map(y => `<option value="${y}" ${y === season ? "selected" : ""}>${y}</option>`).join("")}</select></label>` : "";
  const names = lg.names || [], labels = lg.labels || [], PG = posGroup(p.pos);
  const types = lg.seasonTypes || [], reg = types.find(t => /regular/i.test(t.displayName)), post = types.find(t => /post/i.test(t.displayName));
  const evOf = t => t ? (t.categories || []).flatMap(c => c.events || []) : [];
  const byWk = {}; for (const e of evOf(reg)) { const m = (lg.events || {})[e.eventId] || {}; if (m.week) byWk[m.week] = { e, m }; }
  // the player's team that season (most games), for bye weeks and games he missed
  const tc = {}; for (const { m } of Object.values(byWk)) { const t = (m.team || {}).id; if (t) tc[t] = (tc[t] || 0) + 1; }
  const tid = Object.keys(tc).sort((a, b) => tc[b] - tc[a])[0] || p.team;
  const skey = `schedy-${tid}-${season}`, sched = tid ? peek(skey) : null;
  if (tid && !sched) cached(skey, 6 * 3600e3, () => getJSON(`${API}/teams/${tid}/schedule?season=${season}&seasontype=2`)).then(again).catch(() => {});
  const fut = {}; if (sched) for (const ev of schedEvents(sched)) fut[ev.week] = ev;
  const bye = sched && sched.byeWeek;
  const bx = cur ? BOX[p.id] : null, curWk = (D.weeks[D.week - 1] || {}).num;
  const cell = (v, i) => { const c = heat(PG, names[i], v); return `<td${c ? ` class="hc ${c}"` : ""}>${esc(v)}</td>`; };
  const row = (wk, r) => { const m = r.m, tm = (m.team || {}).id; return `<tr><td>${wk}</td><td>${esc((m.atVs || "") + " " + ((m.opponent || {}).abbreviation || ""))}${tm && tm !== tid ? `<small class="trd">${esc((m.team || {}).abbreviation || "")}</small>` : ""}</td><td class="res"><i class="${esc(m.gameResult || "")}">${esc(m.gameResult || "")}</i> ${esc(m.score || "")}</td>${r.e.stats.map(cell).join("")}</tr>`; };
  const maxWk = Math.max(18, ...Object.keys(byWk).map(Number), ...Object.keys(fut).map(Number));
  const rows = [];
  for (let wk = 1; wk <= maxWk; wk++) {
    const r = byWk[wk];
    if (r) rows.push(row(wk, r));
    else if (bx && wk === curWk) { const g = bx.g, home = g.home.id === tid, me = home ? g.home : g.away, op = home ? g.away : g.home; rows.push(`<tr class="${bx.live ? "liverow" : ""}"><td>${wk}</td><td>${home ? "vs" : "@"} ${esc(op.abbr)}</td><td>${bx.live ? liveTag : esc(me.score + "-" + op.score)}</td>${labels.map(() => "<td>…</td>").join("")}</tr>`); }
    else if (wk === bye) rows.push(`<tr class="byerow"><td>${wk}</td><td colspan="${labels.length + 2}">Bye week</td></tr>`);
    else if (fut[wk] && fut[wk].state !== "post") rows.push(`<tr class="futrow"><td>${wk}</td><td>${fut[wk].home ? "vs" : "@"} ${esc(abbr(fut[wk].opp))}</td><td>${esc(fmtShortDay(fut[wk].date))}</td>${labels.map(() => "<td></td>").join("")}</tr>`);
    else if (fut[wk]) rows.push(`<tr class="futrow"><td>${wk}</td><td>${fut[wk].home ? "vs" : "@"} ${esc(abbr(fut[wk].opp))}</td><td>Did not play</td>${labels.map(() => "<td>–</td>").join("")}</tr>`);
    else if (wk <= 18) rows.push(`<tr class="futrow"><td>${wk}</td><td>–</td><td>Did not play</td>${labels.map(() => "<td>–</td>").join("")}</tr>`);
  }
  for (const e of evOf(post).sort((a, b) => ((lg.events[a.eventId] || {}).week || 0) - ((lg.events[b.eventId] || {}).week || 0))) { const m = (lg.events || {})[e.eventId] || {}; rows.push(row(RND[m.week] || "PO", { e, m }).replace("<tr>", '<tr class="porow">')); }
  const tot = reg && reg.summary && ((reg.summary.stats || []).find(x => x.type === "total") || (reg.summary.stats || [])[0]);
  const totRow = tot ? `<tr class="totrow"><td colspan="3">${season} totals</td>${tot.stats.map(v => `<td>${esc(v)}</td>`).join("")}</tr>` : "";
  return `<div class="pclog"><div class="pchead"><b>${season} game log</b>${pick}</div><div class="scroll-x" tabindex="0" role="region" aria-label="Game log, scrolls sideways"><table class="glog${heatOn() ? " heat" : ""}"><thead><tr><th>WK</th><th>OPP</th><th>RES</th>${labels.map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}${totRow}</tbody></table></div>
    <p class="pmeta">Green very good, yellow okay, red poor, for a single game at his position.${post && evOf(post).length ? " Playoff games are at the bottom." : ""}</p></div>`;
}
function playerCard(p, leaderTxt, valHTML, label) {
  const sel = S.pcard && S.pcard.id === p.id && !leaderTxt;
  const wideNow = wide(), open = wideNow || S.pcardOpen;
  // the same team treatment as the player page: team color, a stripe in the second color, the big logo
  const t2 = D.teams[p.team] || {}, sec = /^[0-9a-f]{6}$/i.test(t2.alt || "") ? "#" + t2.alt : "rgba(255,255,255,.4)";
  const big = p.team && D.live ? `<span class="hstripe"></span><img class="hlogo" src="${esc(`https://a.espncdn.com/i/teamlogos/nfl/500/${String(abbr(p.team)).toLowerCase()}.png`)}" alt="" onerror="this.src='${esc(logoSrc(p.team))}'">` : "";
  return `<section class="lhero pcard${big ? " haslogo" : ""}" style="--pc:${deep(p.team)};--sc:${sec}">${big}
      ${pbtn(p.id, headshot(p.id, p.name, p.team), p.name)}
      <div><div class="rk2">${leaderTxt || "Selected"} · ${esc(abbr(p.team))}${p.pos ? " · " + esc(p.pos) : ""}</div>${pbtn(p.id, `<div class="nm">${esc(p.name)}</div>`)}<div class="vl num">${valHTML}<small>${esc(label)}</small></div></div>
      <div class="pcbar">${sel ? `<button class="pcbtn" data-act="pcardlead">← League leader</button>` : ""}${wideNow ? "" : `<button class="pcbtn" data-act="pcardtoggle" aria-expanded="${open}">${open ? "Hide game log" : "Game log"}</button>`}<button class="pcbtn" data-act="player" data-id="${esc(p.id)}">Player page ›</button></div></section>
    ${open ? `<div class="card pclogcard">${pcardLog(p)}</div>` : ""}${wideNow && !sel ? `<p class="pmeta pctip">Tap any player in the list to see their game log here.</p>` : ""}`;
}
function renderPlayersStats() {
  // league leader hero (existing leaders data) + deep list
  if (D.live && !D.leaders) ensureTab("leaders").then(() => { if ($("#view").dataset.tab === "stats") rerender(); }).catch(() => {});
  const s = PSTAT.find(x => x.k === S.pstat) || PSTAT[0];
  const chips = `<div class="chips inview">${PSTAT.map(x => `<button class="chip" data-act="pstat" data-id="${x.k}" aria-pressed="${x.k === s.k}">${esc(x.label)}</button>`).join("")}</div>`;
  const lc = (D.leaders || []).find(c => c.label.toLowerCase().includes(s.label.toLowerCase().replace("tds", "touchdowns").replace("qb rating", "quarterback rating"))) || null;
  const top = lc && lc.rows[0];
  let hero = top ? `<section class="lhero" style="background:linear-gradient(120deg, ${deep(top.team)}, ${deep(top.team)} 55%, rgba(0,0,0,.55)), ${deep(top.team)}">
      ${pbtn(top.id, headshot(top.id, top.name, top.team), top.name)}
      <div><div class="rk2">League leader · ${esc(abbr(top.team))}${top.pos ? " · " + esc(top.pos) : ""}</div>${pbtn(top.id, `<div class="nm">${esc(top.name)}</div>`)}<div class="vl num">${esc(top.val)}<small>${esc(s.label)}</small></div></div></section>` : "";
  if (!D.live) { $("#view").innerHTML = chips + hero + (lc ? `<div class="llist">${lc.rows.slice(1).map((r, i) => `<div class="lrow"><span class="r">${i + 2}</span>${headshot(r.id, r.name, r.team)}<div class="pl"><div class="txt"><b>${esc(r.name)}</b><span>${esc(abbr(r.team))}</span></div></div><span class="v num">${esc(r.val)}</span></div>`).join("")}</div>` : ""); centerChipIn(); return; }
  const list = peek("plist-" + s.k);
  BOX = boxLines();
  if (recentGames().some(g => !D.summaries[g.id])) ensureLiveBoxes().then(ch => { if (ch && $("#view").dataset.tab === "stats") softRerender(); }).catch(() => {});
  const g0 = s.group.toLowerCase(), mk = g0 + "." + s.main;
  const filters = `<div class="filters"><label class="sel">Team <select id="pteam"><option value="">All teams</option>${Object.keys(D.teams).sort((a, b) => abbr(a) < abbr(b) ? -1 : 1).map(id => `<option value="${esc(id)}" ${S.pteam === id ? "selected" : ""}>${esc(abbr(id))} · ${esc(tName(id))}</option>`).join("")}</select></label>
    <label class="sel">Position <select id="ppos"><option value="">All</option>${["QB", "RB", "WR", "TE", "LB", "DE", "DT", "CB", "S"].map(p => `<option ${S.ppos === p ? "selected" : ""}>${p}</option>`).join("")}</select></label></div>`;
  let body, adjTop = null;
  if (!list) { body = spinner(); statList(s).then(() => { if (S.stSeg === "players" && S.pstat === s.k) rerender(); }).catch(() => {}); }
  else {
    const adj = list.map(r => Object.assign({}, r, { A: liveAdjust(r.id, r.vals) })).sort((x, y) => (y.A.vals[mk] ?? -1e9) - (x.A.vals[mk] ?? -1e9));
    adjTop = adj[0];
    const rows = adj.filter(r => (!S.pteam || r.team === S.pteam) && (!S.ppos || r.pos === S.ppos || (S.ppos === "S" && /^(S|FS|SS)$/.test(r.pos)) || (S.ppos === "DE" && /^(DE|EDGE)$/.test(r.pos))));
    const nLive = adj.filter(r => r.A.live).length;
    // your team's players with real volume at this stat (no trick-play passes by a punter)
    const POS = { passing: /^QB$/, rushing: /^(RB|FB|HB|QB|WR)$/, receiving: /^(WR|TE|RB|FB|HB)$/ }, lead = adj[0] ? adj[0].A.vals[mk] || 0 : 0;
    const volume = r => { const v = r.A.vals[mk] || 0; if (POS[g0] && !POS[g0].test(r.pos)) return false; if (s.k === "rating") return (r.A.vals["passing.passingAttempts"] || 0) >= 50; return v > 0 && v >= lead * .12; };
    const minePin = PREF.my.length && !S.pteam ? adj.map((r, i) => [r, i]).filter(([r]) => isMine(r.team) && volume(r)).slice(0, 6) : [];
    const pinHTML = minePin.length ? `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams" : "Your team"}</h3>${minePin.map(([r, i]) => `<button class="ytrow" data-act="player" data-id="${esc(r.id)}"><span class="sn">${i + 1}</span>${headshot(r.id, r.name, r.team)}<b>${esc(r.name)}${r.A.live ? " " + liveTag : ""}</b><span class="v num">${fmtStat(mk, r.A.vals[mk])}${dlt(mk, r.A.delta[mk])}</span></button>`).join("")}<p class="pmeta">League rank in ${esc(s.label.toLowerCase())}.</p></div>` : (PREF.my.length && !S.pteam ? `<p class="pmeta">None of your teams' players are in the top 100 here.</p>` : "");
    body = pinHTML + (nLive ? `<p class="pmeta">${liveTag} ${nLive} player${nLive > 1 ? "s" : ""} on this list ${nLive > 1 ? "are" : "is"} playing now. Their totals include today's game so far.</p>` : "") +
      (rows.length ? `<div class="llist">${rows.slice(0, 50).map((r, i) => { const A = r.A;
        const ex = s.extra.map(([n, l]) => { const k = g0 + "." + n; return k in A.vals ? `${fmtStat(k, A.vals[k])} ${l}` : ""; }).filter(Boolean).join(" · ");
        return `<button class="lrow${isMine(r.team) ? " mine" : ""}${S.pcard && S.pcard.id === r.id ? " sel" : ""}" data-act="${wide() ? "pcard" : "player"}" data-id="${esc(r.id)}"><span class="r">${i + 1}</span>${headshot(r.id, r.name, r.team)}<div class="pl"><div class="txt"><b class="nmrow"><span class="nmt">${esc(r.name)}</span>${A.live ? liveTag : ""}</b><span>${esc(abbr(r.team))}${r.pos ? " · " + esc(r.pos) : ""}${ex ? " · " + ex : ""}</span></div></div><span class="v num">${fmtStat(mk, A.vals[mk])}${dlt(mk, A.delta[mk])}</span></button>`; }).join("")}</div>` : `<p class="empty">No players match those filters.</p>`);
  }
  const chosen = S.pcard && list && list.find(r => r.id === S.pcard.id);
  if (chosen) { const A = liveAdjust(chosen.id, chosen.vals); hero = playerCard(chosen, "", `${A.vals[mk] != null ? fmtStat(mk, A.vals[mk]) : "–"}${dlt(mk, A.delta[mk])}`, s.label); }
  else if (adjTop) { const A = adjTop.A; hero = playerCard(adjTop, "League leader", `${fmtStat(mk, A.vals[mk])}${dlt(mk, A.delta[mk])}`, s.label); }
  $("#view").innerHTML = chips + panes(hero, filters + body);
  centerChipIn();
}
function centerChipIn() { const r = document.querySelector("#view .chips.inview"); if (r) centerChip(r); }
/* advanced team stats from the weekly nflverse file (optional: the chips only show when it's there) */
const e3 = v => (v > 0 ? "+" : "") + v.toFixed(3), pc1 = v => (v * 100).toFixed(1) + "%";
const ADV = [
  { k: "epaO", label: "EPA per play", side: "off", key: "epa", fmt: e3, help: "Expected points added per play: how much each snap moves the offense toward scoring, compared with an average play." },
  { k: "epaD", label: "EPA per play allowed", side: "def", key: "epa", fmt: e3, low: true, help: "The same for the defense: lower is better." },
  { k: "srO", label: "Success rate", side: "off", key: "sr", fmt: pc1, help: "Share of plays that gain positive expected points." },
  { k: "srD", label: "Success rate allowed", side: "def", key: "sr", fmt: pc1, low: true, help: "Share of opponents' plays that succeed: lower is better." },
  { k: "passO", label: "Pass EPA per play", side: "off", key: "pass", fmt: e3, help: "EPA per dropback." },
  { k: "rushO", label: "Rush EPA per play", side: "off", key: "rush", fmt: e3, help: "EPA per designed run." },
  { k: "pressD", label: "Pressure rate (defense)", side: "def", key: "press", fmt: pc1, help: "Share of opponents' dropbacks that end in a sack or a hit on the quarterback." },
  { k: "pressO", label: "Pressure rate allowed", side: "off", key: "press", fmt: pc1, low: true, help: "Share of the offense's dropbacks with a sack or quarterback hit: lower is better." }
];
function renderAdvRankings(s, chips) {
  const d = nflverseFor(0);
  if (!d) { $("#view").innerHTML = chips + `<p class="empty">Advanced stats aren't available right now.</p>`; return; }
  const val = id => { const t = d.teams[id]; return t && t[s.side] && isFinite(+t[s.side][s.key]) ? +t[s.side][s.key] : null; };
  const ids = Object.keys(D.teams).filter(id => val(id) != null).sort((a, b) => s.low ? val(a) - val(b) : val(b) - val(a));
  const ranks = {}; ids.forEach((id, i) => ranks[id] = i + 1);
  const vals = ids.map(val), lo = Math.min(...vals), hi = Math.max(...vals);
  const w = id => Math.max(4, (s.low ? hi - val(id) : val(id) - lo) / ((hi - lo) || 1) * 100).toFixed(1);
  const row = id => `<button class="trank${isMine(id) ? " mine" : ""}" data-act="team" data-id="${esc(id)}"><span class="r">${ranks[id]}</span>${logo(id)}<b class="nmrow"><span class="nmt">${esc(tName(id))}</span></b><span class="tbar"><i style="width:${w(id)}%;background:${tcolor(id)}"></i></span><span class="v num">${esc(s.fmt(val(id)))}</span></button>`;
  const half = Math.ceil(ids.length / 2);
  const ytr = PREF.my.filter(id => ranks[id]).map(id => `<div class="ytrow">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}<span class="v num">${esc(s.fmt(val(id)))}</span>${rankChip(ranks[id])}</div>`).join("");
  $("#view").innerHTML = chips + (ytr ? `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams" : "Your team"} · ${esc(s.label)}</h3>${ytr}</div>` : "") + `<h2 class="sect-h">${esc(s.label)} · ${s.low ? "lowest first" : "highest first"}</h2><p class="pmeta">${esc(s.help)} Through Week ${esc(d.week)}, from nflverse play-by-play (CC BY 4.0).</p>` + panes(`<div class="card tlist">${ids.slice(0, half).map(row).join("")}</div>`, `<div class="card tlist">${ids.slice(half).map(row).join("")}</div>`);
  centerChipIn();
}
function renderTeamRankings() {
  const bt = peek("byteam");
  S.tstat = S.tstat || "pts";
  if (peek("nfv") === undefined && D.live) loadNflverse().then(() => { if (S.stSeg === "teams") rerender(); }).catch(() => {});
  const hasAdv = D.live && !!nflverseFor(0);
  const all = hasAdv ? [...TSTAT, ...ADV] : TSTAT;
  const s = all.find(x => x.k === S.tstat) || TSTAT[0];
  const chip = x => `<button class="chip" data-act="tstat" data-id="${x.k}" aria-pressed="${x.k === s.k}">${esc(x.label)}</button>`;
  const chips = `<div class="chips inview">${TSTAT.map(chip).join("")}${hasAdv ? `<span class="chipsep">Advanced</span>${ADV.map(chip).join("")}` : ""}</div>`;
  if (ADV.includes(s)) return renderAdvRankings(s, chips);
  if (!bt) { $("#view").innerHTML = chips + spinner(); ensureByTeam().then(() => { if (S.stSeg === "teams") rerender(); }).catch(() => { $("#view").innerHTML = `<p class="empty">Couldn't load team stats.</p>`; }); return; }
  needTeamBoxes(); BOX = boxLines();
  const TL = teamLiveAdjust(bt), B = TL.bt;
  const { ids, ranks } = tstatRanks(B, s);
  const max = Math.max(...ids.map(id => Math.abs(tstatVal(B, id, s).v))) || 1;
  const row = id => { const v = tstatVal(B, id, s).v, lv = TL.live[id] && TL.live[id].live; return `<button class="trank${isMine(id) ? " mine" : ""}" data-act="team" data-id="${esc(id)}"><span class="r">${ranks[id]}</span>${logo(id)}<b class="nmrow"><span class="nmt">${esc(tName(id))}</span>${lv ? liveTag : ""}</b><span class="tbar"><i style="width:${Math.max(4, Math.abs(v) / max * 100).toFixed(1)}%;background:${tcolor(id)}"></i></span><span class="v num">${esc(s.fmt(v))}${tdl(s, teamDelta(TL, id, s))}</span></button>`; };
  const half = Math.ceil(ids.length / 2);
  const ytr = PREF.my.filter(id => ranks[id]).map(id => `<div class="ytrow">${tbtn(id, `${logo(id)}<b>${esc(tName(id))}</b>`)}${TL.live[id] && TL.live[id].live ? liveTag : ""}<span class="v num">${esc(s.fmt(tstatVal(B, id, s).v))}${tdl(s, teamDelta(TL, id, s))}</span>${rankChip(ranks[id])}</div>`).join("");
  $("#view").innerHTML = chips + (ytr ? `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams" : "Your team"} · ${esc(s.label)}</h3>${ytr}</div>` : "") + `<h2 class="sect-h">${esc(s.label)} · ${s.low ? "fewest first" : "most first"}</h2>` + panes(`<div class="card tlist">${ids.slice(0, half).map(row).join("")}</div>`, `<div class="card tlist">${ids.slice(half).map(row).join("")}</div>`);
  centerChipIn();
}
/* fantasy points from box scores */
S.fwk = S.fwk || null; S.fpos = S.fpos || ""; S.fppr = S.fppr == null ? 1 : S.fppr;
function boxNum(row, labels, label) { const i = labels.indexOf(label); if (i < 0) return 0; const v = String(row[3][i] || "0"); if (v.includes("/")) return +v.split("/")[1] || 0; if (v.includes("-")) return +v.split("-")[0] || 0; return parseFloat(v.replace(/,/g, "")) || 0; }
let RPOS = null;
function fantasyFrom(sm, g) {
  const P = {};
  for (const t of sm.players || []) for (const gr of t.groups || []) for (const row of gr.rows) {
    const [id, name] = row; if (!id) continue;
    const p = P[id] = P[id] || { id, name, team: t.id, pass: 0, ptd: 0, int: 0, rush: 0, rtd: 0, car: 0, rec: 0, ryd: 0, rctd: 0, fum: 0, patt: 0 };
    const L = gr.labels;
    if (gr.name === "passing") { const ca = String(row[3][L.indexOf("C/ATT")] || "0/0").split("/"); p.patt = +ca[1] || 0; p.pass = boxNum(row, L, "YDS"); p.ptd = boxNum(row, L, "TD"); p.int = boxNum(row, L, "INT"); }
    if (gr.name === "rushing") { p.car = boxNum(row, L, "CAR"); p.rush = boxNum(row, L, "YDS"); p.rtd = boxNum(row, L, "TD"); }
    if (gr.name === "receiving") { p.rec = boxNum(row, L, "REC"); p.ryd = boxNum(row, L, "YDS"); p.rctd = boxNum(row, L, "TD"); }
    if (gr.name === "fumbles") { p.fum = boxNum(row, L, "LOST"); }
  }
  return Object.values(P).map(p => {
    const base = p.pass / 25 + p.ptd * 4 - p.int * 2 + p.rush / 10 + p.rtd * 6 + p.ryd / 10 + p.rctd * 6 - p.fum * 2;
    // the roster position when we have it; otherwise a guess from how the player was used
    const known = RPOS && RPOS[String(p.id)], guess = p.patt >= 5 ? "QB" : p.car > p.rec ? "RB" : (p.rec || p.ryd) ? "WR" : "";
    const pos = known ? (FPOS.includes(known) ? known : "") : guess;
    return Object.assign(p, { pos, std: base, ppr: base + p.rec, game: g });
  }).filter(p => p.pos);
}
const FPOS = ["QB", "RB", "WR", "TE"];
const posBadge = (p, inner) => `<span class="hsw">${inner}${FPOS.includes(p.pos) ? `<span class="posb p${p.pos}" aria-label="${p.pos}">${p.pos}</span>` : ""}</span>`;
function renderFantasy() {
  if (S.fpos === "WR/TE") S.fpos = "";
  RPOS = peek("rpos") || null;
  if (!RPOS && !D.past) loadRosterInjuries().then(() => { if (peek("rpos") && S.stSeg === "fantasy" && S.tab === "stats") rerender(); }).catch(() => {});
  const reg = D.weeks.filter(w => w.type === 2 && w.games !== undefined);
  if (!S.fwk) S.fwk = (D.weeks[D.week - 1] || {}).week || 1;
  const w = D.weeks.find(x => x.week === S.fwk) || D.weeks[D.week - 1];
  const head = `<div class="filters"><label class="sel">Week <select id="fwk">${D.weeks.filter(x => x.week <= D.week).map(x => `<option value="${x.week}" ${x.week === w.week ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></label>
    <div class="seg mini"><button data-act="fppr" data-id="1" aria-pressed="${S.fppr === 1}">PPR</button><button data-act="fppr" data-id="0" aria-pressed="${S.fppr === 0}">Standard</button></div></div>
    <div class="fchips" role="group" aria-label="Position">${["", "QB", "RB", "WR", "TE", "FLEX"].map(p => `<button class="chip${FPOS.includes(p) ? " p" + p : ""}" data-act="fpos" data-id="${p}" aria-pressed="${S.fpos === p}">${FPOS.includes(p) ? '<i class="pd"></i>' : ""}${p || "All"}</button>`).join("")}</div>`;
  if (!w.games) { $("#view").innerHTML = head + spinner(); ensureWeek(w).then(() => S.stSeg === "fantasy" && rerender()).catch(() => {}); return; }
  const done = w.games.filter(g => g.state !== "pre");
  const missing = done.filter(g => !D.summaries[g.id]);
  if (missing.length) {
    $("#view").innerHTML = head + spinner(`Adding up ${done.length} box scores…`);
    (async () => { for (let i = 0; i < missing.length; i += 6) await Promise.all(missing.slice(i, i + 6).map(g => ensureSummary(g.id).catch(() => {}))); if (S.stSeg === "fantasy") rerender(); })();
    return;
  }
  const all = done.flatMap(g => fantasyFrom(D.summaries[g.id], g)).filter(p => !S.fpos || p.pos === S.fpos || (S.fpos === "FLEX" && p.pos !== "QB"));
  const key = S.fppr ? "ppr" : "std";
  all.sort((a, b) => b[key] - a[key]);
  const line = p => [p.pos === "QB" ? `${p.pass} pass yds, ${p.ptd} TD${p.int ? ", " + p.int + " INT" : ""}` : "", p.car ? `${p.rush} rush yds${p.rtd ? ", " + p.rtd + " TD" : ""}` : "", p.rec ? `${p.rec} rec, ${p.ryd} yds${p.rctd ? ", " + p.rctd + " TD" : ""}` : ""].filter(Boolean).join(" · ");
  const fpin = PREF.my.length ? all.map((p, i) => [p, i]).filter(([p]) => isMine(p.team)).slice(0, 8) : [];
  const fpinHTML = fpin.length ? `<div class="card yt"><h3>${PREF.my.length > 1 ? "Your teams" : "Your team"}</h3>${fpin.map(([p, i]) => `<button class="ytrow" data-act="player" data-id="${esc(p.id)}"><span class="sn">${i + 1}</span>${posBadge(p, headshot(p.id, p.name, p.team))}<b>${esc(p.name)}</b><span class="v num">${p[key].toFixed(1)}</span></button>`).join("")}<p class="pmeta">Rank among all players this week.</p></div>` : "";
  const rows = all.slice(0, 40).map((p, i) => `<button class="lrow fr${isMine(p.team) ? " mine" : ""}" data-act="player" data-id="${esc(p.id)}"><span class="r">${i + 1}</span>${posBadge(p, headshot(p.id, p.name, p.team))}<div class="pl"><div class="txt"><b>${esc(p.name)}</b><span>${esc(abbr(p.team))} · ${esc(line(p))}</span></div></div><span class="v num fpts ${fantHeat(p.pos, p[key], S.fppr)}">${p[key].toFixed(1)}</span></button>`);
  const half = Math.ceil(rows.length / 2);
  $("#view").innerHTML = head + fpinHTML + (rows.length ? panes(`<div class="llist">${rows.slice(0, half).join("")}</div>`, `<div class="llist">${rows.slice(half).join("")}</div>`) : `<p class="empty">No games played yet this week.</p>`) +
    `<p class="note">Points worked out from box scores: 1 per 25 passing yards, 4 per passing TD, −2 per interception, 1 per 10 rushing or receiving yards, 6 per rushing or receiving TD, −2 per lost fumble${S.fppr ? ", 1 per catch (PPR)" : ""}.${RPOS ? "" : " Positions are estimated until team rosters load."} FLEX is running backs, receivers and tight ends.</p>`;
}

