/* =====================================================================
   TEAM PAGE
   ===================================================================== */
S.teamTab = S.teamTab || "schedule";
function openTeam(id) {
  const t = D.teams[id]; if (!t) { goBack(); return; }
  const sh = showSheet("team-" + id, () => { const n = S.teamTabNext; const fresh = n && n.id === id && Date.now() - n.at < 3000; S.teamTab = fresh ? n.tab : "schedule"; S.rosterInj = !!(fresh && n.inj); S.rosterDepth = false; });
  if (S.teamTab === "injuries") { S.teamTab = "roster"; S.rosterInj = true; }
  if (S.teamTab === "depth") { S.teamTab = "roster"; S.rosterDepth = true; S.rosterInj = false; }   // the depth chart is a view of the roster
  const sched = peek("sched-" + id);
  const tm = sched && sched.team || {};
  const head = `<section class="thero" style="background:linear-gradient(120deg, ${deep(id)}, ${deep(id)} 60%, rgba(0,0,0,.6)), ${deep(id)}">
      ${logo(id)}<div class="ti"><div class="tn2">${esc(t.full || tName(id))}</div><div class="ts">${esc(tm.recordSummary || "")}${tm.standingSummary ? " · " + esc(tm.standingSummary) : ""}</div>${(() => { const R = ovrNow(() => { const s2 = $("#sheet"); if (!s2.hidden && s2.dataset.key === "team-" + id && !s2.querySelector(".tovr")) { const tp = s2.scrollTop; openTeam(id); s2.scrollTop = tp; } }), r = R && R.by[id]; return r ? `<button class="tovr" data-act="teamtab" data-id="ratings">${ovrB(r.ovr)}<span>OVR</span><i>OFF <b>${r.off}</b></i><i>DEF <b>${r.def}</b></i><i>ST <b>${r.st}</b></i></button>` : ""; })()}</div>
      <div class="hacts">${D.live && !D.past ? `<button class="star" data-act="tcmpgo" data-id="${esc(id)}" aria-label="Compare with another team" title="Compare">${CMPI}</button>` : ""}<button class="star${isMine(id) ? " on" : ""}" data-act="mine" data-id="${esc(id)}" aria-pressed="${isMine(id)}" aria-label="${isMine(id) ? "Remove from" : "Add to"} My Teams">${STAR}</button></div></section>`;
  const tabs = [["schedule", "Schedule"], ["ratings", "Ratings"], ...(D.past ? [] : [["outlook", "Playoff path"]]), ["roster", "Roster"], ["tstats", "Stats"]];
  sh.innerHTML = sheetBar(t.name || abbr(id), [id]) + `<div class="wrap">${head}<div class="seg scroll">${tabs.map(([k, l]) => `<button data-act="teamtab" data-id="${k}" aria-pressed="${S.teamTab === k}">${l}</button>`).join("")}</div><div id="tbody"></div></div>`;
  { const sg = sh.querySelector(".seg.scroll"), on = sg && sg.querySelector('[aria-pressed="true"]'); if (on && on.offsetLeft + on.offsetWidth > sg.clientWidth) sg.scrollLeft = on.offsetLeft - (sg.clientWidth - on.offsetWidth) / 2; }
  renderTeamBody(id);
}
function renderTeamBody(id) {
  const el = $("#tbody"); if (!el) return;
  if (!D.live) { el.innerHTML = liveOnly("Team details"); return; }
  const again = () => { const sh = $("#sheet"); if (!sh.hidden && sh.dataset.key === "team-" + id) { const t = sh.scrollTop; openTeam(id); sh.scrollTop = t; } };
  const need = (key, fn) => { if (peek(key)) return false; el.innerHTML = spinner(); fn().then(again).catch(() => { el.innerHTML = `<p class="empty">Couldn't load this. Check your connection.</p>`; }); return true; };
  if (need("sched-" + id, () => teamSchedule(id))) return;
  const sched = peek("sched-" + id);
  if (S.teamTab === "schedule") el.innerHTML = teamScheduleHTML(id, sched);
  else if (S.teamTab === "roster") { if (need("roster-" + id, () => teamRoster(id))) return; const ro = peek("roster-" + id), nInj = injuredList(ro).length;
    const seg = `<div class="seg rosseg"><button data-act="rosinj" data-id="all" aria-pressed="${!S.rosterInj && !S.rosterDepth}">All players</button><button data-act="rosinj" data-id="depth" aria-pressed="${!!S.rosterDepth}">Depth chart</button><button data-act="rosinj" data-id="inj" aria-pressed="${!!S.rosterInj}">Injured <small>${nInj}</small></button></div>`;
    if (S.rosterDepth) { if (need("depth-" + id, () => teamDepth(id))) return; el.innerHTML = seg + depthHTML(peek("depth-" + id), ro); }
    else el.innerHTML = seg + (S.rosterInj ? injuriesHTML(ro) : rosterHTML(ro)); }
  else if (S.teamTab === "outlook") el.innerHTML = outlookHTML(id);
  else if (S.teamTab === "ratings") el.innerHTML = ratingsTabHTML(id);
  else { if (need("byteam", ensureByTeam)) return; el.innerHTML = teamStatsHTML(id, peek("byteam")); }
}
const SHAREICON = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
const CMPI = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4L3 8l4 4M3 8h13M17 20l4-4-4-4M21 16H8"/></svg>`;
const STAR = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9L3.4 9.4l6-.7z" fill="currentColor"/></svg>`;
function schedEvents(sched) {
  return (sched.events || []).map(e => {
    const c = (e.competitions || [])[0] || {}, cs = c.competitors || [];
    const me = cs.find(x => x.team && String(x.team.id) === String(sched.team.id)) || {}, op = cs.find(x => x !== me) || {};
    const st = (c.status || {}).type || {};
    const sc = x => x.score && (x.score.displayValue || x.score.value);
    return { id: e.id, date: e.date, week: (e.week || {}).number, type: (e.seasonType || {}).type, home: me.homeAway === "home", opp: (op.team || {}).id, state: st.state, detail: st.shortDetail, win: me.winner, my: sc(me), their: sc(op), tv: (c.broadcasts || []).map(b => (b.media || {}).shortName || "").filter(Boolean).join(", "), venue: (c.venue || {}).fullName };
  });
}
function teamScheduleHTML(id, sched) {
  const ev = schedEvents(sched);
  ev.forEach(e => { const w = D.weeks.find(x => x.type === e.type && x.num === e.week); if (w) S.eventWeek[e.id] = w.week; });
  const played = ev.filter(e => e.state === "post");
  const hid = e => spoilOn({ id: e.id, state: e.state, date: e.date }, [String(id), String(e.opp)]);
  const rows = ev.map(e => `<button class="srow${e.state === "in" ? " live" : ""}" data-act="game" data-id="${esc(e.id)}"><span class="wk">${e.type === 3 ? "PO" : "W" + esc(e.week)}</span><span class="vs">${e.home ? "vs" : "@"}</span>${logo(e.opp)}<b>${esc(tName(e.opp))}</b><span class="res">${e.state !== "pre" && hid(e) ? `<i class="hid">🙈</i> Hidden` : e.state === "post" ? `<i class="${e.win ? "W" : (+e.my === +e.their ? "T" : "L")}">${e.win ? "W" : (+e.my === +e.their ? "T" : "L")}</i> ${esc(e.my)}-${esc(e.their)}` : e.state === "in" ? `<i class="lv">LIVE</i> ${esc(e.my)}-${esc(e.their)}` : esc(fmtShortDay(e.date) + " · " + fmtTime(e.date))}</span></button>`);
  const upcoming = ev.filter(e => e.state === "pre").length;
  // the bye week, in its place among the regular-season games
  const bye = +sched.byeWeek, at = bye ? ev.findIndex(e => e.type !== 3 && +e.week > bye) : -1;
  if (bye && !ev.some(e => e.type !== 3 && +e.week === bye)) rows.splice(at < 0 ? ev.filter(e => e.type !== 3).length : at, 0, `<div class="srow byes"><span class="wk">W${bye}</span><span class="vs"></span><b>Bye week</b></div>`);
  return `
    <div class="card"><h3>${esc(D.season)} schedule</h3>${rows.join("")}${upcoming ? `<button class="cal" data-act="ics" data-id="${esc(id)}">${CAL} Add the ${esc(tName(id))} schedule to Calendar</button><p class="pmeta calnote">Kickoff times that change later update in your calendar by themselves.</p>` : ""}</div>`;
}
const CAL = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>`;
/* Madden-style ordering: offense, defense, special teams; positions in on-field order */
const POS_ORDER = ["QB", "RB", "HB", "FB", "WR", "TE", "OT", "LT", "T", "OG", "LG", "G", "C", "RG", "RT", "OL",
  "DE", "LDE", "RDE", "EDGE", "DT", "NT", "DL", "OLB", "LOLB", "ROLB", "WLB", "SLB", "LB", "ILB", "MLB", "LILB", "RILB", "CB", "LCB", "RCB", "NB", "S", "FS", "SS", "DB",
  "PK", "K", "P", "LS", "H", "KR", "PR"];
const posRank = p => { const i = POS_ORDER.indexOf(String(p || "").toUpperCase()); return i < 0 ? 99 : i; };
const money = n => !n ? "" : n >= 1e6 ? "$" + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, "") + "M" : "$" + Math.round(n / 1e3) + "K";
const GROUP_LABEL = { offense: "Offense", defense: "Defense", specialTeam: "Special teams", injuredReserveOrOut: "Injured reserve / out", suspended: "Suspended", practiceSquad: "Practice squad" };
const GROUP_ORDER = ["offense", "defense", "specialTeam", "injuredReserveOrOut", "suspended", "practiceSquad"];
function rosterHTML(r) {
  const groups = (r.athletes || []).filter(g => g.items && g.items.length).sort((x, y) => GROUP_ORDER.indexOf(x.position) - GROUP_ORDER.indexOf(y.position));
  const total = groups.flatMap(g => g.items).length;
  return `<p class="pmeta">${total} players · salaries are this season's base pay from ESPN, with the year each contract runs through.</p>` + groups.map(g => {
    const items = g.items.slice().sort((x, y) => posRank((x.position || {}).abbreviation) - posRank((y.position || {}).abbreviation) || ((y.contract || {}).salary || 0) - ((x.contract || {}).salary || 0));
    const pay = items.reduce((t, a) => t + ((a.contract || {}).salary || 0), 0);
    return `<div class="card ros"><h3>${esc(GROUP_LABEL[g.position] || g.position)} <span class="hcount">${items.length}${pay ? " · " + money(pay) : ""}</span></h3>${items.map(a => {
      const inj = (a.injuries || [])[0], c = a.contract || {};
      return `<button class="rrow2" data-act="player" data-id="${esc(a.id)}"><span class="rpos">${esc((a.position || {}).abbreviation || "")}</span>${headshot(a.id, a.displayName)}<div class="txt"><b><span class="nmt">${esc(a.displayName)}</span>${inj ? `${injBadge(inj.status)}` : ""}</b><span class="rbio">${[`#${esc(a.jersey || "–")}`, a.age ? esc(a.age) : "", (a.experience || {}).years === 0 ? "Rookie" : "", esc(a.displayHeight || ""), (a.college || {}).name ? esc(a.college.name) : ""].filter(Boolean).join(" · ")}</span></div><span class="sal">${c.salary ? `<b>${money(c.salary)}</b><small>${c.signedThrough ? "thru " + esc(c.signedThrough) : ""}</small>` : `<small>–</small>`}</span></button>`;
    }).join("")}</div>`;
  }).join("") || `<p class="empty">No roster listed.</p>`;
}
const injuredList = r => ((r && r.athletes) || []).flatMap(g => (g.items || []).map(a => ({ a, inj: (a.injuries || [])[0], ir: g.position === "injuredReserveOrOut" }))).filter(x => x.inj || x.ir);
function injuriesHTML(r) {
  const list = injuredList(r);
  if (!list.length) return `<div class="card"><h3>Injury report</h3><p style="margin:0;color:var(--muted)">No players listed as injured.</p></div>`;
  const order = s => /out|reserve/i.test(s) ? 0 : /doubt/i.test(s) ? 1 : /quest/i.test(s) ? 2 : 3;
  list.sort((x, y) => order((x.inj || {}).status || "Out") - order((y.inj || {}).status || "Out"));
  return `<div class="card"><h3>Injury report</h3>${list.map(({ a, inj, ir }) => `<button class="prow" data-act="player" data-id="${esc(a.id)}">${headshot(a.id, a.displayName)}<div class="txt"><b>${esc(a.displayName)}</b><span>${esc((a.position || {}).abbreviation || "")}${inj && inj.date ? " · updated " + esc(fmtShortDay(inj.date)) : ""}</span></div>${injBadge(inj ? inj.status : "Injured Reserve")}</button>`).join("")}</div>`;
}
/* ---------- league-wide injury report ---------- */
S.injScope = S.injScope || "all"; S.injStarters = S.injStarters ?? false; S.injOpen = S.injOpen || {};
/* one look for injuries everywhere: a status badge colored by how serious it is, and a player row
   (photo, position, what's wrong, expected return, and for starters what it costs the rating) */
const injBadge = st => { st = String(st || ""); return `<span class="injb ${/question/i.test(st) ? "st-q" : /doubt/i.test(st) ? "st-d" : "st-o"}" title="${esc(st)}">${esc(shortInj(st))}</span>`; };
const injRow = (p, tid, st) => `<button class="injr" data-act="player" data-id="${esc(p.id)}">${headshot(p.id, p.name || "", tid)}<div class="txt"><b>${esc(p.name || "")}</b><span>${esc(p.pos || "")}${p.what ? " · " + esc(p.what) : ""}${p.ret ? " · back " + esc(fmtShortDay(p.ret)) : ""}</span>${st ? `<span class="injst">${esc(st.role)} · −${st.pts.toFixed(2)} OVR</span>` : ""}</div>${injBadge(p.status)}</button>`;
function renderInjuries() {
  const ri = peek("rinj");
  if (!ri) { $("#view").innerHTML = spinner("Loading every team's injury report…"); loadRosterInjuries().then(() => { if ($("#view").dataset.tab === "stats" && S.stSeg === "injuries") rerender(); }).catch(() => { $("#view").innerHTML = `<p class="empty">Couldn't load the injury reports. Pull down to try again.</p>`; }); return; }
  const R = ovrNow(() => { if ($("#view").dataset.tab === "stats" && S.stSeg === "injuries") softRerender(); });
  const all = injuryMap() || {};   // the same merged list the ratings use
  const byTeam = {};
  for (const [id, v] of Object.entries(all)) { if (!v.name || !injSev(v.status)) continue; (byTeam[v.tid] = byTeam[v.tid] || []).push(Object.assign({ id }, v)); }
  const starterOf = tid => { const r = R && R.by[tid]; const m = {}; if (r) for (const p of r.inj.list) m[p.id] = p; return m; };
  let teams = Object.keys(byTeam).filter(tid => D.teams[tid]);
  if (S.injScope === "mine") teams = teams.filter(isMine);
  teams.sort((a, b) => ((R && R.by[b] ? R.by[b].inj.pts : 0) - (R && R.by[a] ? R.by[a].inj.pts : 0)) || byTeam[b].length - byTeam[a].length);
  const order = { "Out": 0, "Doubtful": 1, "Injured Reserve": 2, "Questionable": 3 };
  const team = tid => {
    const st = starterOf(tid); let list = byTeam[tid].sort((a, b) => (st[b.id] ? 1 : 0) - (st[a.id] ? 1 : 0) || (order[a.status] ?? 5) - (order[b.status] ?? 5) || posRank(a.pos) - posRank(b.pos));
    if (S.injStarters) list = list.filter(p => st[p.id]);
    if (!list.length) return "";
    // the starters who are out first; backups wait behind "+N more" so 32 teams don't make a 40-screen page
    const open = S.injOpen[tid] || S.injScope === "mine", lead = list.filter(p => st[p.id]), shown = open ? list : lead.length ? lead : list.slice(0, 2), more = list.length - shown.length;
    const r = R && R.by[tid];
    return `<div class="card injt${isMine(tid) ? " mine" : ""}"><div class="injh">${tbtn(tid, `${logo(tid)}<b>${esc(tName(tid))}</b>`)}<span>${byTeam[tid].length} hurt · ${Object.keys(st).length} ${Object.keys(st).length === 1 ? "starter" : "starters"}</span>${r ? `<em title="Rating cost of injured starters">−${r.inj.pts.toFixed(1)} OVR</em>` : ""}</div>
      ${shown.map(p => injRow(p, tid, st[p.id])).join("")}${more ? `<button class="injmore" data-act="injmore" data-id="${esc(tid)}">+${more} more</button>` : S.injOpen[tid] ? `<button class="injmore" data-act="injmore" data-id="${esc(tid)}">Show fewer</button>` : ""}</div>`;
  };
  const chips = `<div class="chips inview"><button class="chip" data-act="injscope" data-id="all" aria-pressed="${S.injScope === "all"}">All teams</button><button class="chip" data-act="injscope" data-id="mine" aria-pressed="${S.injScope === "mine"}">My teams</button><button class="chip" data-act="injstart" aria-pressed="${S.injStarters}">Starters only</button></div>`;
  const cards = teams.map(team).filter(Boolean);
  const half = Math.ceil(cards.length / 2);
  $("#view").innerHTML = chips + `<p class="pmeta">Teams sorted by how much their injured starters cost their rating.</p>` +
    (cards.length ? (wide() ? panes(cards.slice(0, half).join(""), cards.slice(half).join(""), true) : cards.join("")) : `<p class="empty">${S.injScope === "mine" ? "No injuries on your teams right now, or you haven't picked a favorite yet." : "No injuries listed."}</p>`);
}

/* ---------- snap counts and usage (nflverse, optional) ---------- */
function nfvPlayer(id) {
  if (D.past) return null;
  const d = peek("nfv"); if (!d || !d.players || +d.season !== +D.season) { if (D.live && !d) loadNflverse().then(v => v && softRerender()).catch(() => {}); return null; }
  return d.players[String(id)] || null;
}
function usageCard(id) {
  const u = nfvPlayer(id); if (!u || !u.wk || !u.wk.length) return "";
  const side = u.side === "o" ? "offensive" : u.side === "d" ? "defensive" : "special teams";
  const lastWk = Math.max(...u.wk.map(x => x[0]));
  const bars = Array.from({ length: lastWk }, (_, i) => { const w = u.wk.find(x => x[0] === i + 1); return `<i style="height:${w ? Math.max(3, w[1]) : 0}%" class="${w ? (w[1] >= 70 ? "hi" : w[1] >= 40 ? "md" : "lo") : "none"}" title="Week ${i + 1}: ${w ? w[1] + "%" : "did not play"}"></i>`; }).join("");
  const sh = (n, s, l) => n ? `<div class="kpi"><b class="num">${s}%</b><span>${l}</span><em>${n} total</em></div>` : "";
  return `<div class="card usage"><h3>Usage<small>Snap counts</small></h3><div class="kpis"><div class="kpi"><b class="num">${u.snap}%</b><span>Snap share</span><em>of ${side} snaps</em></div><div class="kpi"><b class="num">${u.last3}%</b><span>Last 3 games</span><em>${u.last3 > u.snap + 4 ? "trending up" : u.last3 < u.snap - 4 ? "trending down" : "steady"}</em></div>${sh(u.tgt, u.tgtSh, "Target share")}${sh(u.car, u.carSh, "Carry share")}</div>
    <div class="ubars" role="img" aria-label="Snap share by week">${bars}</div><div class="rax"><span>Wk 1</span><span>Snap share by week</span><span>Wk ${lastWk}</span></div><p class="pmeta">Snap counts and shares from nflverse (CC BY 4.0), updated weekly.</p></div>`;
}
function depthHTML(d, r) {
  const byId = {}; for (const g of r.athletes || []) for (const a of g.items || []) byId[a.id] = a;
  const idFrom = ref => (String(ref || "").match(/athletes\/(\d+)/) || [])[1];
  const side = f => { const ks = Object.keys(f.positions || {}).join(" "); return /\b(qb|lt|rt|wr|te)\b/.test(ks) ? "off" : /\b(pk|p|ls|kr|pr|h)\b/.test(ks) && !/\b(cb|lb|de)\b/.test(ks) ? "st" : "def"; };
  const forms = { off: [], def: [], st: [] }; for (const f of d.items || []) forms[side(f)].push(f);
  const card = (aid, slot) => { const a = byId[aid]; if (!a) return ""; const inj = (a.injuries || [])[0];
    return `<button class="dcard${slot === 1 ? " starter" : ""}" data-act="player" data-id="${esc(aid)}">${headshot(aid, a.displayName)}<span class="dnm">${esc(a.shortName || a.displayName)}</span><span class="dsub">#${esc(a.jersey || "–")} · ${slot === 1 ? "Starter" : ordinal(slot)}${(() => { const u = nfvPlayer(aid); return u ? ` · <b class="snp">${u.snap}% snaps</b>` : ""; })()}</span>${inj ? `${injBadge(inj.status)}` : ""}</button>`; };
  const section = (title, list) => !list.length ? "" : `<div class="card dsec"><h3>${title}</h3>${list.map(f => `${list.length > 1 ? `<div class="qh">${esc(f.name)}</div>` : `<p class="pmeta">${esc(f.name)}</p>`}${Object.values(f.positions || {}).sort((x, y) => posRank((x.position || {}).abbreviation) - posRank((y.position || {}).abbreviation)).map(p => {
    // ESPN marks each on-field spot with a slot (WR1, WR2, slot WR...) and depth with rank
    const bySlot = {}; for (const x of p.athletes || []) (bySlot[x.slot] = bySlot[x.slot] || []).push(x);
    const slots = Object.keys(bySlot).sort((x, y) => Math.min(...bySlot[x].map(a => a.rank ?? 9)) - Math.min(...bySlot[y].map(a => a.rank ?? 9)));
    const ab = (p.position || {}).abbreviation || "";
    return slots.map((sl, si) => { const ath = bySlot[sl].slice().sort((x, y) => (x.rank ?? 9) - (y.rank ?? 9)).map(x => idFrom((x.athlete || {}).$ref)).filter(Boolean);
      return `<div class="dline"><span class="dpos">${esc(ab)}${slots.length > 1 ? `<small>${si + 1}</small>` : ""}</span><div class="dcards">${ath.slice(0, 4).map((aid, i) => card(aid, i + 1)).join("")}</div></div>`; }).join("");
  }).join("")}`).join("")}</div>`;
  const ir = ((r.athletes || []).find(g => g.position === "injuredReserveOrOut") || {}).items || [];
  const irHTML = ir.length ? `<div class="card dsec"><h3>Injured reserve / out <span class="hcount">${ir.length}</span></h3><div class="dline"><span class="dpos">IR</span><div class="dcards wrapc">${ir.slice().sort((x, y) => posRank((x.position || {}).abbreviation) - posRank((y.position || {}).abbreviation)).map(a => { const inj = (a.injuries || [])[0]; return `<button class="dcard out" data-act="player" data-id="${esc(a.id)}">${headshot(a.id, a.displayName)}<span class="dnm">${esc(a.shortName || a.displayName)}</span><span class="dsub">${esc((a.position || {}).abbreviation || "")} · #${esc(a.jersey || "–")}</span>${injBadge(inj ? inj.status : "Injured Reserve")}</button>`; }).join("")}</div></div></div>` : "";
  const out = section("Offense", forms.off) + section("Defense", forms.def) + irHTML + section("Special teams", forms.st);
  return out || `<p class="empty">No depth chart available.</p>`;
}
function teamStatsHTML(id, bt) {
  needTeamBoxes(); BOX = boxLines();
  const TL = teamLiveAdjust(bt), B = TL.bt, L = TL.live[id];
  const rows = TSTAT.map(s => { const v = tstatVal(B, id, s); if (!v) return ""; const { ranks } = tstatRanks(B, s); return `<div class="tsrow"><span>${esc(s.label)}</span><b class="num">${esc(s.fmt(v.v))}${tdl(s, teamDelta(TL, id, s))}</b>${rankChip(ranks[id])}</div>`; }).join("");
  return `<div class="card"><h3>Season stats · NFL rank${L && L.live ? " " + liveTag : ""}</h3>${L && L.live ? `<p class="pmeta">Includes today's game so far.</p>` : ""}${rows}</div><p class="note">Ranks run 1–32, where 1st is best (most points, fewest allowed, and so on).</p>`;
}
function downloadICS(id) {
  // Apple devices subscribe: Calendar refreshes the feed, so flexed kickoff times and playoff games appear on their own
  if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && PUSH_URL) { location.href = PUSH_URL.replace(/^https:/, "webcal:") + "/cal/" + encodeURIComponent(id) + ".ics"; toast("Opening Calendar…"); return; }
  icsFile(id);
}
function icsFile(id) {
  const sched = peek("sched-" + id); if (!sched) return;
  const ev = schedEvents(sched).filter(e => e.state === "pre");
  const z = d => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sideline//NFL//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:" + (D.teams[id].full || tName(id))];
  for (const e of ev) {
    const end = new Date(new Date(e.date).getTime() + 3.25 * 3600e3);
    const me = abbr(id), op = abbr(e.opp);
    lines.push("BEGIN:VEVENT", "UID:sideline-" + e.id + "@sideline", "DTSTAMP:" + z(Date.now()), "DTSTART:" + z(e.date), "DTEND:" + z(end), "SUMMARY:" + (e.home ? `${op} at ${me}` : `${me} at ${op}`), e.venue ? "LOCATION:" + e.venue.replace(/[,;]/g, " ") : "", e.tv ? "DESCRIPTION:TV: " + e.tv.replace(/[,;]/g, " ") : "", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  const blob = new Blob([lines.filter(Boolean).join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `sideline-${abbr(id).toLowerCase()}.ics`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  toast("Opening your games in Calendar…");
}

