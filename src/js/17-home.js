/* =====================================================================
   HOME: the first tab, built around your team.
   A ribbon of the week's scores, your team's header, its season week by week,
   the next game with your pick, then playoff chances, injured starters,
   milestones and news (what used to be the My Team sheet).
   "All scores" opens the full scoreboard. With no favorite team, or when
   looking at a past season, the tab is the scoreboard.
   ===================================================================== */
S.allScores = S.allScores || false;
const homeFavs = () => PREF.my.filter(id => D.teams[id]);
const homeOn = () => !!(D && D.live && !D.past && homeFavs().length && !S.allScores);
function homeTeam() { const f = homeFavs(); if (!f.includes(S.hubTeam)) S.hubTeam = f[0] || null; return S.hubTeam; }
const homeAgain = () => { if (($("#view").dataset.tab || "scores") === "scores" && homeOn()) softRerender(); };
const teamGameIn = (w, id) => ((w && w.games) || []).find(g => g.home.id === id || g.away.id === id);

/* the season week by week: result, running record, bye weeks */
function seasonItems(id) {
  let w = 0, l = 0, t = 0, gap = false;
  return D.weeks.filter(x => x.type === 2).map(wk => {
    if (!wk.games) { gap = true; return { wk, unknown: true }; }
    const g = teamGameIn(wk, id); if (!g) return { wk, bye: true };
    const me = g.home.id === id ? g.home : g.away, op = g.home.id === id ? g.away : g.home, post = g.state === "post";
    let res = "";
    if (post) { const a = +me.score, b = +op.score; res = a > b ? "W" : a < b ? "L" : "T"; if (res === "W") w++; else if (res === "L") l++; else t++; }
    // with an earlier week still loading, a count would come up short: use ESPN's record from this game instead
    return { wk, g, me, op, post, res, rec: gap ? (me.record || "") : `${w}-${l}${t ? "-" + t : ""}` };
  });
}
function homeTile(x, selWeek, nextId) {
  const sel = x.wk.week === selWeek, num = x.wk.num;
  if (x.unknown) return `<button class="hwk" data-act="homewk" data-id="${x.wk.week}" aria-pressed="${sel}"><em>W${num}</em><i class="hwi"></i><b>…</b></button>`;
  if (x.bye) return `<button class="hwk bye" data-act="homewk" data-id="${x.wk.week}" aria-pressed="${sel}" aria-label="Week ${num}: bye"><em>W${num}</em><i class="hwi">BYE</i><b>&nbsp;</b></button>`;
  const g = x.g, hide = spoilOn(g), live = g.state === "in", at = g.home.id === x.op.id ? "at" : "vs";
  const sc = (a, b) => `${Math.max(a, b)}-${Math.min(a, b)}`;
  const txt = live ? (hide ? "Live" : `${esc(x.me.score)}-${esc(x.op.score)}`) : x.post ? (hide ? "Final" : `${x.res} ${sc(+x.me.score, +x.op.score)}`) : esc(new Date(g.date).toLocaleDateString([], { month: "numeric", day: "numeric" }));
  const cls = [live ? "live" : "", x.post && !hide ? x.res.toLowerCase() : "", g.id === nextId ? "nx" : ""].join(" ");
  const label = `Week ${num} ${at} ${x.op.abbr}: ${live ? "live" : x.post ? (hide ? "final" : `${x.res === "W" ? "won" : x.res === "L" ? "lost" : "tied"} ${sc(+x.me.score, +x.op.score)}`) : fmtShortDay(g.date)}`;
  return `<button class="hwk ${cls}" data-act="homewk" data-id="${x.wk.week}" aria-pressed="${sel}" aria-label="${esc(label)}"><em>${live ? "LIVE" : "W" + num}</em>${logo(x.op.id)}<b>${txt}</b></button>`;
}
/* one game in the score ribbon */
function ribbonTile(g) {
  const hide = spoilOn(g), post = g.state === "post", pre = g.state === "pre";
  const row = (t, o) => `<div class="${post && !hide && +t.score < +o.score ? "lose" : ""}">${logo(t.id)}<b>${esc(t.abbr)}</b><span class="num">${pre || hide ? "" : esc(t.score)}</span></div>`;
  const meta = hide ? "Score hidden" : g.state === "in" ? esc(g.detail) : post ? esc(g.detail || "Final") : `${esc(fmtShortDay(g.date))} · ${esc(fmtTime(g.date))}${wxFlag(g)}`;
  return `<button class="rbn${isMine(g.home.id) || isMine(g.away.id) ? " mine" : ""}${g.state === "in" ? " live" : ""}${g.state === "in" && g.redzone && !hide ? " rz" : ""}" data-game="${esc(g.id)}">${row(g.away, g.home)}${row(g.home, g.away)}<small>${meta}</small></button>`;
}
function homeSubnav(cw) {
  const sub = $("#subnav"), id = homeTeam(), gdOn = gameDayAvail(cw);
  S.gameday = false;   // live games are in the score strip here; the Live view is in All scores
  sub.innerHTML = homeFavs().map(f => `<button class="chip nchip" data-act="hub" data-id="${esc(f)}" aria-pressed="${!S.gameday && f === id}">${logo(f)}${esc(tName(f))}</button>`).join("") +
    `<button class="chip" data-act="settings" aria-label="Add a favorite team">+ Team</button>`;
  sub.dataset.kind = "home";
}
function nextCardHTML(id, n, R) {
  if (n.live) return `<h2 class="sect-h">Playing now</h2><div class="grid">${gameCard(n.live)}</div>`;
  const g = n.next; if (!g) return "";
  const PE = lsJSON(PEKEY(), {}), my = PE[g.id], sp = R ? slPick(g, R) : null, w = D.weeks.find(x => (x.games || []).some(y => y.id === g.id));
  const btn = t => `<button class="hpk${my === t.id ? " on" : ""}" data-act="pkset" data-id="${esc(g.id)}" data-team="${esc(t.id)}" aria-pressed="${my === t.id}">${logo(t.id)}<b>${esc(t.abbr)}</b><small>${esc(t.record || "")}</small></button>`;
  const line = g.odds && PREF.odds !== false ? ` · ${esc(g.odds)}` : "";
  return `<div class="card hnext"><div class="cardh"><h3>Next${w ? " · " + esc(w.label) : ""}</h3><button class="linkbtn" data-game="${esc(g.id)}">Preview ›</button></div>
    <p class="pmeta">${esc(fmtShortDay(g.date))} · ${esc(fmtTime(g.date))}${g.tv ? " · " + esc(g.tv) : ""}${g.indoor ? "" : wxShort(g)}</p>
    <div class="hpkrow">${btn(g.away)}<span>@</span>${btn(g.home)}</div>
    <div class="hnm"><span>${my ? `Your pick: <b>${esc(abbr(my))}</b> · locks at kickoff` : "Tap a team to make your pick"}</span><span>${sp ? `Sideline: ${esc(abbr(sp.id))} ${Math.round(sp.p * 100)}%` : ""}${line}</span></div></div>`;
}
function renderHome() {
  const id = homeTeam(), cw = curWeek() || D.weeks[D.week - 1];
  homeSubnav(cw);
  const reg = D.weeks.filter(w => w.type === 2), loaded = reg.every(w => w.games) && !!D.standings;
  if (!loaded && !renderHome.asked) { renderHome.asked = true; Promise.all([ensureStandings(), ensureSeason()]).then(homeAgain).catch(() => {}); }
  const R = ovrNow(homeAgain), n = teamNow(id);
  // the score ribbon: the chosen week, live games first, then yours, then by kickoff
  const w = D.weeks.find(x => x.week === S.week) || cw;
  if (!w.games) ensureWeek(w).then(homeAgain).catch(() => {});
  else prefetchClips(w);
  const order = g => (g.state === "in" ? 0 : 2) + (isMine(g.home.id) || isMine(g.away.id) ? 0 : 1);
  const games = [...(w.games || [])].sort((a, b) => order(a) - order(b) || (a.date < b.date ? -1 : 1));
  const PE = lsJSON(PEKEY(), {}), picked = (w.games || []).filter(g => PE[g.id]).length;
  const pk = w.type === 2 && w.games && w.games.length ? `<button class="linkbtn" data-act="pickem" data-id="${w.num}">Pick'em ${picked}/${w.games.length}</button>` : "";
  const ribbon = `<div class="ribh"><h2 class="sect-h">${esc(w.label)} scores</h2>${pk}<button class="linkbtn" data-act="allscores">All scores ›</button></div>
    <div class="rib" data-keepx>${w.games ? (games.length ? games.map(ribbonTile).join("") : `<p class="pmeta">No games this week.</p>`) : `<p class="pmeta">Loading…</p>`}</div>`;
  // header: record, division place, live score, playoff chance
  let place = "", rec = "";
  for (const c of D.standings || []) for (const d of c.divs) { const i = d.rows.findIndex(x => x.id === id); if (i >= 0) { const x = d.rows[i]; rec = `${x.w}-${x.l}${+x.t ? "-" + x.t : ""}`; place = `${ordinal(i + 1)} in the ${d.name}${+x.seed && +x.seed <= 7 ? ` · No. ${x.seed} seed` : ""}`; } }
  const items = seasonItems(id), lastPost = [...items].reverse().find(x => x.post);
  if (!rec && lastPost) rec = lastPost.rec;
  const sim = loaded ? simPlayoffs(seasonGames(), null, homeAgain) : null, po = sim ? sim.po[id] : null;
  const lv = n.live, lvHide = lv && spoilOn(lv);
  const sub = lv ? (lvHide ? `<b class="lv">LIVE</b> ${esc(atVs(lv, id))} ${esc(oppOf(lv, id).abbr)}` : `<b class="lv">LIVE</b> ${esc(lv.away.abbr)} ${esc(lv.away.score)}, ${esc(lv.home.abbr)} ${esc(lv.home.score)} · ${esc(lv.detail)}`) : [rec, place].filter(Boolean).join(" · ").split(" · ").map(x => `<span class="nw">${esc(x)}</span>`).join(" · ");
  const r = R && R.by[id];
  const hero = `<div class="card hhero" style="--pc:${deep(id)}">${logo(id)}${lv ? `<button class="hht hgo" data-game="${esc(lv.id)}" aria-label="Open the live game">` : `<div class="hht">`}<b>${esc((D.teams[id] || {}).full || tName(id))}${r ? ovrB(r.ovr) : ""}</b><span>${sub}${lv ? ' <i class="hgoi">›</i>' : ""}</span>${lv && !lvHide ? liveHeroExtra(lv, id) : ""}${lv ? "</button>" : "</div>"}${sim ? `<div class="hodds3">${[["Make playoffs", po, "po"], ["Win division", sim.div[id], "dv"], ["Win Super Bowl", sim.rounds.champ[id], ""]].map(([l, p, k]) => `<button class="hodds" data-act="goteamtab" data-id="${esc(id)}" data-tab="outlook"><b${p == null ? "" : ` data-dk="h${k || "sb"}-${esc(id)}" data-dv="${p}"`}>${p == null ? "…" : fmtP(p)}${k && p != null ? oddsTrend(id, p, k) : ""}</b><span>${l}</span></button>`).join("")}</div>` : ""}</div>`;
  // the season week by week; tap a week for your game and that week's scores in the ribbon
  const nextId = n.live ? n.live.id : n.next ? n.next.id : null;
  const streak = (() => { const p = items.filter(x => x.post); if (!p.length) return ""; const last = p[p.length - 1].res; let k = 0; for (let i = p.length - 1; i >= 0 && p[i].res === last; i--) k++; return `Streak ${last}${k}`; })();
  const selItem = items.find(x => x.wk.week === S.week);
  // the latest result already has its story card right below: no second score box for it
  const story = storyData(id);
  let selHTML = "";
  if (selItem && selItem.bye) selHTML = `<p class="pmeta hsel">${esc(selItem.wk.label)}: bye week.</p>`;
  else if (selItem && selItem.g && selItem.g.id !== nextId && !wide() && !(story && story.g.id === selItem.g.id)) selHTML = `<div class="grid hsel">${gameCard(selItem.g)}</div>`;
  const season = `<div class="card"><div class="cardh"><h3>${esc(D.season)} season</h3><small>${streak && !(lv && lvHide) ? streak : ""}</small>${D.live && !D.past ? `<button class="hcal" data-act="ics" data-id="${esc(id)}" aria-label="Add ${esc(tName(id))} games to Calendar" title="Add games to Calendar">${CAL}</button>` : ""}</div>
    <div class="hgrid">${items.map(x => homeTile(x, S.week, nextId)).join("")}</div>${selHTML}</div>`;
  const T = teamSections(id, R, loaded, homeAgain);
  $("#view").innerHTML = ribbon + hero + season + (wide() && story && S.sel === story.g.id ? "" : storyCard(id, story)) + whatIfCard(id, loaded) + nextCardHTML(id, n, R) + agendaHTML(id) + T.odds + T.inj + milestonesCard(id, 2) + T.news +
    `<button class="cal" data-act="team" data-id="${esc(id)}">Full team page ›</button>`;
  wxPrefetch([...((cw && cw.games) || []), n.next].filter(Boolean));
}
