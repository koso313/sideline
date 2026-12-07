/* =====================================================================
   GAME SCREEN ADDITIONS: drive tracker, plays, injuries, info, matchup, betting
   ===================================================================== */
/* ---------- the live field: broadcast-style turf, the line of scrimmage, the first-down line, this drive,
   and a ball that slides to each new spot. On the open Duo it turns into a tilted, end-zone camera
   view that follows the ball with the offense always driving up the screen. ---------- */
const FIELDPOS = {};   // where each game's ball was last drawn, so the next draw can slide from there
// timeouts, kickoffs and period breaks aren't plays from scrimmage: they don't move the ball on the field
const fromScrimmage = p => p.yl != null && !/timeout|kickoff|end (of )?(period|quarter|half|game)|two-minute/i.test(`${p.ty || ""} ${String(p.t || "").slice(0, 40)}`);
const FFONT = `font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="800"`;
function fieldSVG(g, sm, opt = {}) {
  const home = g.home.id, away = g.away.id, dr = sm && sm.drive;
  const allPlays = ((dr && dr.plays) || []).filter(fromScrimmage), last = allPlays[allPlays.length - 1];
  // the live game status has the true spot; the play list can end on a timeout or a kickoff
  let yl = g.yl != null && g.yl !== "" ? +g.yl : last ? +last.yl : NaN;
  if (!isFinite(yl)) return "";
  yl = Math.max(0, Math.min(100, yl));
  const poss = g.poss || (dr && dr.team), toward = poss === home ? 1 : -1;   // yard lines count from the home goal line
  const W = 1200, H = 400, EZ = 100, X = y => EZ + Math.max(0, Math.min(100, y)) * 10;
  const dist = +g.dist || 0, fdY = poss && dist > 0 && !/goal/i.test(g.down || "") ? Math.max(0, Math.min(100, yl + dist * toward)) : null;
  // ESPN can still list the last team's finished drive as "current" after a punt or score: only trail the team with the ball
  const sameDrive = dr && poss && dr.team === poss, plays = sameDrive ? allPlays : [], startY = sameDrive && plays.length && plays[0].ylS != null ? Math.max(0, Math.min(100, +plays[0].ylS)) : null;
  const cur = { poss, x: X(yl), fd: fdY != null ? X(fdY) : null, s: startY != null ? X(startY) : null };
  const prev = FIELDPOS[g.id] && FIELDPOS[g.id].poss === poss ? FIELDPOS[g.id] : null;
  FIELDPOS[g.id] = cur;
  const was = k => prev && prev[k] != null ? prev[k] : cur[k];
  const slide = (k, inner, y = 0) => `<g class="fanim" style="transform:translate(${was(k)}px,${y}px)" data-to="translate(${cur[k]}px,${y}px)">${inner}</g>`;
  const nm = id => esc(String((D.teams[id] || {}).name || abbr(id)).toUpperCase());
  // turf: mowing stripes every 5 yards, a soft light in the middle
  const stripes = Array.from({ length: 20 }, (_, i) => `<rect x="${EZ + i * 50}" y="0" width="50" height="${H}" fill="${i % 2 ? "#2F8A4C" : "#348F51"}"/>`).join("");
  const ylines = Array.from({ length: 21 }, (_, i) => { const x = EZ + i * 50, goal = i === 0 || i === 20; return `<rect x="${x - (goal ? 3 : 1.5)}" y="0" width="${goal ? 6 : 3}" height="${H}" fill="#fff" fill-opacity="${goal ? .95 : i % 2 ? .45 : .7}"/>`; }).join("");
  const hashes = Array.from({ length: 99 }, (_, i) => i + 1).filter(y => y % 5).map(y => { const x = X(y); return [10, H * .37, H * .63 - 12, H - 22].map(t => `<rect x="${x - 1}" y="${t}" width="2" height="12" fill="#fff" fill-opacity=".5"/>`).join(""); }).join("");
  // the upright view turns the numbers, end zone names and logo back to read straight; a turf-colored edge breaks the yard line around each number
  const rr = toward > 0 ? 90 : -90;
  const numsUp = () => [10, 20, 30, 40, 50, 60, 70, 80, 90].map(y => { const x = X(y), n = Math.min(y, 100 - y);
    return [H - 60, 60].map(cy => `<text x="${x}" y="${cy}" dy=".36em" ${FFONT} font-size="46" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="2" stroke="#328D4F" stroke-width="8" stroke-linejoin="round" paint-order="stroke" transform="rotate(${rr} ${x} ${cy})">${n}</text>${y === 50 ? "" : y < 50 ? `<path d="M${x - 27} ${cy - 6}l-10 6 10 6z" fill="#fff" fill-opacity=".8"/>` : `<path d="M${x + 27} ${cy - 6}l10 6-10 6z" fill="#fff" fill-opacity=".8"/>`}`).join(""); }).join("");
  const nums = opt.cam ? numsUp() : [10, 20, 30, 40, 50, 60, 70, 80, 90].map(y => { const x = X(y), n = Math.min(y, 100 - y), arrow = y === 50 ? "" : y < 50 ? `<path d="M${x - 44} ${H - 62}l-10 6 10 6z" fill="#fff" fill-opacity=".8"/>` : `<path d="M${x + 44} ${H - 62}l10 6-10 6z" fill="#fff" fill-opacity=".8"/>`;
    return `<text x="${x}" y="${H - 42}" ${FFONT} font-size="48" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="10">${n}</text>${arrow}<text x="${x}" y="${H - 42}" ${FFONT} font-size="48" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="10" transform="rotate(180 ${x} ${H / 2})">${n}</text>`; }).join("");
  const endzone = (id, x, rot) => `<rect x="${x}" y="0" width="${EZ}" height="${H}" fill="${deep(id)}"/><rect x="${x}" y="0" width="${EZ}" height="${H}" fill="url(#ezp)"/>
    <text x="${x + EZ / 2}" y="${H / 2 + 15}" ${FFONT} font-size="42" fill="#fff" text-anchor="middle" letter-spacing="7" transform="rotate(${rot} ${x + EZ / 2} ${H / 2})">${nm(id)}</text>`;
  const rz = g.redzone && poss ? (toward > 0 ? `<rect x="${X(80)}" y="0" width="200" height="${H}" fill="#FF3B47" fill-opacity=".16"/>` : `<rect x="${X(0)}" y="0" width="200" height="${H}" fill="#FF3B47" fill-opacity=".16"/>`) : "";
  const dots = plays.slice(0, -1).filter(p => isFinite(+p.yl)).map(p => `<circle cx="${X(+p.yl)}" cy="${H / 2}" r="7" fill="#fff" fill-opacity=".9" stroke="rgba(0,0,0,.25)" stroke-width="2"/>`).join("");
  const trail = cur.s != null ? `<g style="transform:translate(${cur.s}px,0)"><rect class="fanim" x="0" y="${H / 2 - 22}" width="1" height="44" fill="${tcolor(poss)}" fill-opacity=".7" style="transform:scaleX(${(prev && prev.s === cur.s ? was("x") : cur.s) - cur.s})" data-to="scaleX(${cur.x - cur.s})"/></g>` : "";
  const ball = `<circle class="fpulse" r="20" fill="none" stroke="#fff" stroke-width="2.5"/><ellipse rx="17" ry="10" fill="url(#fbg)" stroke="#fff" stroke-width="2"/><path d="M-7 0h14M-4 -3v6M0 -3v6M4 -3v6" stroke="#fff" stroke-width="1.6"/>
    ${poss ? `<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path class="fchev" d="M${toward * 30} -10l${toward * 11} 10 ${-toward * 11} 10" opacity=".95"/><path class="fchev two" d="M${toward * 46} -10l${toward * 11} 10 ${-toward * 11} 10" opacity=".6"/></g>` : ""}`;
  // goal posts on both end lines, drawn with a little height: "up" leans up the screen (toward the far goal in the upright view;
  // up and into the field on the flat side view, where the end lines are the picture's edges), with a soft shadow on the turf
  const goalpost = (gx, inn) => {
    const upx = opt.cam ? toward * .55 : inn * .3, upy = opt.cam ? 0 : -.45;
    if (!opt.cam) gx += inn * 12;
    const m = H / 2, hw = 23, cb = 33, top = 150, base = gx - inn * 20;   // 18'6" wide, crossbar at 10', uprights to 45' (across the field 7.5 units a yard)
    const shape = (vx, vy) => { const P = (x, y, z) => `${(x + vx * z).toFixed(1)} ${(y + vy * z).toFixed(1)}`;
      return `M${P(base, m, 0)}L${P(base, m, cb * .75)}Q${P(base, m, cb)} ${P(gx, m, cb)}M${P(gx, m - hw, cb)}L${P(gx, m + hw, cb)}M${P(gx, m - hw, cb)}L${P(gx, m - hw, top)}M${P(gx, m + hw, cb)}L${P(gx, m + hw, top)}`; };
    const d = shape(upx, upy);
    return `<g class="fpost" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${shape(.28, .3)}" stroke="#000" stroke-opacity=".22" stroke-width="5"/>
      <circle cx="${base}" cy="${m}" r="7" fill="#1b2a20" fill-opacity=".85" stroke="none"/><path d="${d}" stroke="#4A3B00" stroke-opacity=".55" stroke-width="9"/><path d="${d}" stroke="#FFD43B" stroke-width="5"/></g>`;
  };
  const posts = goalpost(0, 1) + goalpost(W, -1);
  // the last play, replayed until the next one (only on the game screen, where opt.play is set)
  const art = opt.play ? lastPlayArt(g, sm, { home, X, H, next: { poss, x: cur.x } }) : null;
  // the zoomed window on the outer screen: 60 yards around the play and the next snap
  const span = art ? [art.x0, art.x1, cur.x, cur.fd].filter(v => v != null) : null;
  // long plays (kicks, deep balls) widen the window; its shape stays the same so the card never changes height
  const vb = span && !opt.cam ? (() => { const lo = Math.min(...span), hi = Math.max(...span), w = Math.max(600, Math.min(W, hi - lo + 180)), c = (lo + hi) / 2; return [Math.max(0, Math.min(W - w, c - w / 2)), w]; })() : [0, W];
  const vbH = !opt.cam && art ? vb[1] / 1.5 : H, vbY = (H - vbH) / 2;
  // down & distance, like the box on a broadcast: sits on the line of scrimmage, sized to read at about 13 points
  const dd = String(g.down || "").replace(/\s+at\s+.*$/i, "").trim().toUpperCase();
  const fu = opt.cam ? 15 * H / 360 : 13 * vb[1] / 360 * (art ? 1 : 1), bw = Math.max(5, dd.length) * fu * .62 + fu * 1.6, bh = fu * 1.75;
  const by = opt.cam ? (toward > 0 ? fu * 3 : H - fu * 3) : Math.max(0, (H - (art ? vb[1] / 1.5 : H)) / 2) * 0 + bh / 2 + fu * .5;
  const badge = dd && poss ? slide("x", `<g transform="translate(${opt.cam ? -toward * (bh / 2 + 24) : 0} ${opt.cam ? (toward > 0 ? bw / 2 + 6 : H - bw / 2 - 6) : by})${opt.cam ? ` rotate(${toward > 0 ? 90 : -90})` : ""}"><rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="${fu * .38}" fill="#0B120E" fill-opacity=".9" stroke="#FFD43B" stroke-width="${fu * .14}"/>
      <text x="0" y="${fu * .36}" ${FFONT} font-size="${fu}" fill="#fff" text-anchor="middle" letter-spacing="${fu * .04}">${esc(dd)}</text></g>`) : "";
  const field = `<rect x="-400" y="-400" width="${W + 800}" height="${H + 800}" fill="#1E5E34"/>${stripes}<rect x="${EZ}" y="0" width="1000" height="${H}" fill="url(#fsh)"/>
    ${endzone(home, 0, opt.cam ? rr : -90)}${endzone(away, W - EZ, opt.cam ? rr : 90)}${rz}${ylines}${hashes}${nums}
    <image href="${esc(logoSrc(home))}" x="${W / 2 - 75}" y="${H / 2 - 75}" width="150" height="150" opacity=".28"${opt.cam ? ` transform="rotate(${rr} ${W / 2} ${H / 2})"` : ""}/>
    ${art ? "" : trail + dots}
    ${fdY != null ? slide("fd", `<rect x="-3" y="0" width="6" height="${H}" fill="#FFD43B" filter="url(#fgl)"/>`) : ""}
    ${slide("x", `<rect x="-3" y="0" width="6" height="${H}" fill="#3D8BFF" filter="url(#fgl)"/>`)}
    ${art ? art.svg : slide("x", ball, H / 2)}
    ${posts}${badge}`;
  const defs = `<defs><linearGradient id="fsh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <radialGradient id="fbg" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#B5652E"/><stop offset="1" stop-color="#6E3412"/></radialGradient>
    <pattern id="ezp" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="24" fill="#fff" fill-opacity=".07"/></pattern>
    <filter id="fgl" x="-3" y="-.1" width="7" height="1.2"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  const label = `${esc(abbr(poss))} has the ball${g.down ? ", " + esc(g.down) : ""}`;
  if (!opt.cam) return `<svg viewBox="${vb[0]} ${vbY} ${vb[1]} ${vbH}" class="field${art ? " zoom" : ""}" role="img" aria-label="${label}">${defs}<g>${field}</g></svg>`;
  // end-zone camera: the field turned so the offense drives up, panned to keep the ball low in the frame
  const V = opt.V || 520, rot = toward > 0 ? "rotate(-90)" : "rotate(90)";
  // the camera keeps the ball low in the frame, with room to see the field ahead
  const cam = (x, f) => { const s = f ? f.s : 1, px = f ? f.c : x, vc = f ? V * .5 : V * .66;
    return toward > 0 ? `translate(${H / 2 - s * H / 2}px,${vc + s * px}px) scale(${s})` : `translate(${H / 2 + s * H / 2}px,${vc - s * px}px) scale(${s})`; };
  // during a replay the camera rides with the ball (paFrame moves it), full width the whole time; otherwise it glides to the new spot
  const follow = art ? ` data-follow="${toward},${H},${V},${V * .66}"` : "";
  return `<svg viewBox="0 0 ${H} ${V}" class="field cam" role="img" aria-label="${label}">${defs}<g class="fanim fcam"${follow} data-rest="${esc(cam(cur.x))}" style="transform:${art ? cam(cur.x) : cam(was("x"))}"${art ? "" : ` data-to="${cam(cur.x)}"`}><g transform="${rot}">${field}</g></g></svg>`;
}
/* ---------- the last play, replayed on the field until the next snap ----------
   ESPN describes each play in words ("pass short right to C.Godwin to TB 32 for 6 yards"), with where it started
   and ended. That's turned into a short animation: the formation, the targeted receiver's route toward the side
   and depth ESPN names, the ball's flight, and the run to the exact spot where the play ended. The formation and
   the other routes are an illustration (player tracking isn't public); the spots, direction, players and yards are real. */
const PLAYSEEN = {};   // when each game's latest play was first drawn, so the replay keeps its rhythm across refreshes
const PA_CYCLE = 6500;
function parsePlay(p) {
  const t = String(p.t || ""), ty = String(p.ty || "");
  if (p.ylS == null || p.yl == null) return null;
  const foul = (t.match(/penalty on ([A-Z]{2,3})-[^,]*,\s*([^,]+?),\s*(\d+) yards?/i) || []);
  // a foul that wipes out the play: the flag, then the ball walked off
  if (/penalty/i.test(t) && (/no play/i.test(t) || /penalty/i.test(ty)) && !/declined/i.test(t)) return { kind: "pen", ylS: +p.ylS, yl: +p.yl, on: foul[1] || "", what: foul[2] || "", yds: +foul[3] || 0 };
  if (/timeout|end (of )?(period|quarter|half|game)|two-minute|no play/i.test(`${ty} ${t.slice(0, 60)}`)) return null;
  const nm = (t.match(/ to ([A-Z][a-z]*\.\s?[A-Z][\w'.-]+)/) || [])[1] || (t.match(/^\(?[^)]*\)?\s*([A-Z][a-z]*\.\s?[A-Z][\w'.-]+)/) || [])[1] || "";
  const side = /\bleft\b/i.test(t) ? -1 : /\bright\b/i.test(t) ? 1 : 0;
  const base = { ylS: +p.ylS, yl: +p.yl, td: /touchdown/i.test(t), who: nm.replace(/\s+/g, "") };
  // spots ESPN names in the text ("to TB 3", "at CAR 40"), kept as team + yard line and placed on the field later
  const spot = re => { const m = t.match(re); return m ? { team: m[1], n: +m[2] } : null; };
  base.land = spot(/(?:kicks|punts)\b[^.]*?\bto\s+([A-Z]{2,3})\s+(-?\d+)/);
  base.ez = /(?:kicks|punts)\b[^.]*?\bto end zone/i.test(t) || /touchback/i.test(t);
  base.noRet = base.ez || /fair catch|downed|out of bounds at/i.test(t);
  base.intAt = spot(/intercepted by [^,.]*?\bat\s+([A-Z]{2,3})\s+(-?\d+)/i);
  base.flag = /penalty on/i.test(t) && !/declined/i.test(t);   // a flag on a play that still counts
  if (/kneels/i.test(t)) return Object.assign(base, { kind: "run", qb: true, gap: 0, kneel: true });
  if (/spiked/i.test(t)) return Object.assign(base, { kind: "inc", side: 0, spike: true });
  base.fum = /fumbles/i.test(t) ? { at: spot(/(?:to|at)\s+([A-Z]{2,3})\s+(-?\d+)[^.]*\.\s*[^.]*fumbles/i) || spot(/sacked at\s+([A-Z]{2,3})\s+(-?\d+)/i), rec: (t.match(/recovered by ([A-Z]{2,3})-/i) || [])[1] || "", recAt: spot(/recovered by [A-Z]{2,3}-[^,.]*?\bat\s+([A-Z]{2,3})\s+(-?\d+)/i) } : null;
  if (/kicks? (?:\d+ yards )?(?:from|onside)/i.test(t) || /kickoff/i.test(ty)) return Object.assign(base, { kind: "kick" });
  if (/punts?\b/i.test(t)) return Object.assign(base, { kind: "punt" });
  if (/field goal|extra point/i.test(t)) return Object.assign(base, { kind: "fg", good: !/no good|blocked/i.test(t) });
  if (/sacked/i.test(t)) return Object.assign(base, { kind: "sack" });
  if (/intercepted/i.test(t)) return Object.assign(base, { kind: "int", side, deep: /deep/i.test(t) });
  if (/pass incomplete/i.test(t)) return Object.assign(base, { kind: "inc", side, deep: /deep/i.test(t) });
  if (/\bpass\b/i.test(t)) return Object.assign(base, { kind: "pass", side, deep: /deep/i.test(t) });
  if (/scrambles/i.test(t)) return Object.assign(base, { kind: "run", qb: true, gap: side * 60 });
  const gap = /\bend\b/i.test(t) ? 75 : /tackle/i.test(t) ? 45 : /guard/i.test(t) ? 18 : 0;
  if (/\b(left|right|middle|rush|run)\b/i.test(t) || /rush/i.test(ty)) return Object.assign(base, { kind: "run", gap: side * gap });
  return null;
}
// where 22 players line up for a snap at this spot (offense facing dir): where a replay sends everyone when it ends
function formation(los, dir, H) {
  const mid = H / 2, at = (dx, v) => [los + dx * dir, mid + v * dir];
  return { o: [[-8, 0], [-8, 28], [-8, -28], [-8, 56], [-8, -56], [-55, 0], [-55, 36], [-8, 168], [-14, 118], [-8, -168], [-8, 84]].map(([dx, v]) => at(dx, v)),
    d: [[16, 30], [16, -30], [16, 78], [16, -78], [60, 0], [60, 70], [60, -70], [45, 168], [45, -168], [130, 90], [130, -90]].map(([dx, v]) => at(dx, v)) };
}
function lastPlayArt(g, sm, { home, X, H, next }) {
  // the newest real play: the current drive's, or the drive that just ended (a punt, a score)
  const drives = [sm && sm.drive, ...((sm && sm.drives) || []).slice(0, 1)].filter(Boolean);
  let pl = null, team = null;
  for (const d of drives) { for (let i = (d.plays || []).length - 1; i >= 0 && !pl; i--) { const q = parsePlay(d.plays[i]); if (q) { pl = Object.assign(q, { t: d.plays[i].t }); team = d.team; } } if (pl) break; }
  if (!pl || !team) return null;
  const key = `${pl.t}|${pl.ylS}`, seen = PLAYSEEN[g.id];
  if (!seen || seen.key !== key) PLAYSEEN[g.id] = { key, t0: Date.now() };
  const dir = team === home ? 1 : -1, L = X(pl.ylS), E = X(pl.yl), mid = H / 2, sv = v => mid + v * dir, at = (dx, v) => [L + dx * dir, sv(v)];
  const kick = pl.kind === "kick" || pl.kind === "punt" || pl.kind === "fg";
  const other = team === g.home.id ? g.away.id : g.home.id, oc = tcolor(team), dc = tcolor(other);
  const K = (pts) => esc(JSON.stringify(pts.map(p => p.map(v => Math.round(v * 1000) / 1000))));
  const ACT = [], actor = (pts, inner) => { ACT.push({ pts, inner }); return `@@A${ACT.length - 1}@@`; };
  const man = (c, big) => `<circle r="${big ? 15 : 12}" fill="${c}" stroke="#fff" stroke-width="${big ? 4 : 3}"/>`;
  const xman = c => `<path d="M-9 -9l18 18M9 -9l-18 18" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/>`;
  const fball = `<ellipse cx="4" cy="9" rx="15" ry="8" fill="#000" opacity=".25"/><ellipse rx="16" ry="10" fill="#8B4A1F" stroke="#fff" stroke-width="2"/><path d="M-6 0h12" stroke="#fff" stroke-width="1.8"/>`;
  // the play runs in the first 80% of the clip; then everyone walks to the next snap's formation (or fades if there isn't one yet)
  const done = Date.now() - PLAYSEEN[g.id].t0 >= PA_CYCLE;
  const finish = (svg, x0, x1) => {
    const nx = next && next.poss ? next : null, slots = nx ? formation(nx.x, nx.poss === home ? 1 : -1, H) : null, used = { o: 0, d: 0 };
    const colorOf = { [tcolor(g.home.id)]: g.home.id, [tcolor(g.away.id)]: g.away.id };
    const body = svg.replace(/@@A(\d+)@@/g, (_, i) => {
      const a = ACT[+i], pts = a.pts.map(p => [p[0] * .8, ...p.slice(1)]), last = pts[pts.length - 1];
      const isBall = a.inner === fball, isMan = /^<(circle r="1[25]"|path d="M-9 -9l18 18|g><path d="M-9 -9l18 18)/.test(a.inner);
      const team = isMan ? Object.keys(colorOf).find(c => a.inner.includes(`"${c}"`)) : null;
      let tail;
      if (isBall && nx) tail = [[.86, nx.x, H / 2, 1, 1], [1, nx.x, H / 2, 1, 1]];
      else if (team && slots) { const role = colorOf[team] === nx.poss ? "o" : "d", spot = slots[role][used[role]++]; tail = spot ? [[.86, ...spot, 1, 1], [1, ...spot, 1, 1]] : [[.86, last[1], last[2], 0, 1], [1, last[1], last[2], 0, 1]]; }
      else tail = [[.82, last[1], last[2], last[3] ?? 1, last[4] ?? 1], [.88, last[1], last[2], 0, 1], [1, last[1], last[2], 0, 1]];
      const k = [...pts.map(p => [p[0], p[1], p[2], p[3] ?? 1, p[4] ?? 1, p[5] ?? 0]), ...tail], show = done ? k[k.length - 1] : k[0];
      return `<g data-k="${K(k)}"${isBall ? ' data-ball="1"' : ""} transform="translate(${show[1]} ${show[2]})"${show[3] === 0 ? ' style="opacity:0"' : ""}>${a.inner}</g>`;
    });
    return { svg: `<g class="pa" data-gid="${esc(g.id)}" data-cycle="${PA_CYCLE}" data-t0="${PLAYSEEN[g.id].t0}"${done ? ' data-done="1"' : ""}>${body}</g>`, x0: Math.min(x0, nx ? nx.x - 90 : x0), x1: Math.max(x1, nx ? nx.x + 90 : x1) };
  };
  const hold = (p, t0 = 0) => [[t0, ...p], [1, ...p]];
  // a ball in flight: a fine curve at an even pace (the 6th value marks "no easing between these points", so it doesn't surge and stall)
  const arc = (a, b, lift, t0, t1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const k = i / n, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k - Math.sin(Math.PI * k) * lift; return [t0 + (t1 - t0) * k, x, y, 1, 1 + Math.sin(Math.PI * k) * .3, i ? 1 : 0]; });
  const pathOf = pts => "M" + pts.map(p => `${Math.round(p[0])} ${Math.round(p[1])}`).join(" L");
  const draw = (pts, t0, t1, c, w, dash) => `<path d="${pathOf(pts)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""} data-draw="[${t0},${t1}]" opacity="0"/>`;
  let out = "";
  const OL = [0, 28, -28, 56, -56].map(v => at(-8, v)), C = OL[0];
  // ESPN spots are a team's side + yards; on the field, yard lines count from the home goal
  const abs = sp => sp ? (sp.team === g.home.abbr ? sp.n : 100 - sp.n) : null, XA = y => 100 + y * 10;   // XA isn't clamped: end zones are 0..100 and 1100..1200
  if (kick) {
    // a kickoff sits in the receiving team's drive; punts and field goals in the kicking team's
    const kickTeam = pl.kind === "kick" ? other : team, recTeam = kickTeam === team ? other : team;
    const kdir = pl.kind === "kick" ? -dir : dir, kc = tcolor(kickTeam), rc = tcolor(recTeam), kat = (dx, v) => [L + dx * kdir, mid + v * kdir];
    const kicker = pl.kind === "kick" ? kat(-12, 0) : pl.kind === "punt" ? kat(-140, 0) : kat(-75, 0);
    if (pl.kind === "fg") {
      const holder = kat(-70, 6), post = [XA(kdir > 0 ? 112 : -12), mid];
      out += [0, 28, -28, 56, -56, 84, -84].map(v => actor(hold(kat(-8, v)), man(kc))).join("") + actor(hold(holder), man(kc)) + actor(hold(kicker), man(kc, true));
      out += [30, -30, 78, -78, 0].map(v => { const s0 = kat(16, v), s1 = kat(-30, v * .4); return actor([[0, ...s0], [.12, ...s0], [.3, ...s1], [1, ...s1]], xman(rc)); }).join("");
      const flight = arc(holder, post, 70, .24, .56, 18);
      out += draw(flight.map(p => [p[1], p[2]]), .24, .56, "#FFD43B", 4, "14 10");
      out += actor([[0, ...post, 0], [.56, ...post, 0], [.6, ...post, 1], [1, ...post, 1]], `<circle r="28" fill="none" stroke="${pl.good ? "#5EE08A" : "#FF5A63"}" stroke-width="6"/>`);
      out += actor([[0, ...kat(-8, 0)], [.1, ...kat(-8, 0)], [.18, ...holder], [.24, ...holder], ...flight, [1, ...post]], fball);
      return finish(out, Math.min(kicker[0], post[0]), Math.max(kicker[0], post[0]));
    }
    // where the ball came down, and where the return ended (ESPN's end spot)
    const landY = pl.ez ? (kdir > 0 ? 105 : -5) : abs(pl.land) != null ? abs(pl.land) : pl.yl, land = [XA(landY), mid + (pl.kind === "kick" ? 0 : 24) * kdir];
    const end = [XA(pl.yl), mid - 30 * kdir], ret = !pl.noRet && Math.abs(end[0] - land[0]) > 8;
    // a kickoff's kicking team covers like a defense (Xs); on a punt the punting team is still the offense (circles) until the kick
    const kMan = pl.kind === "kick" ? xman : man, rMan = pl.kind === "kick" ? man : xman;
    if (pl.kind === "punt") out += [0, 28, -28, 56, -56].map(v => actor(hold(kat(-8, v)), man(kc))).join("");
    // the coverage: spread across the field in lanes, sprint straight down, then angle in on the ball (the nearest makes the stop)
    const goal = ret ? end : land, lanes = pl.kind === "kick" ? [-175, -135, -95, -55, -20, 20, 55, 95, 135, 175] : [-170, -110, 110, 170, -50, 50];
    const wallX = land[0] - kdir * 210;   // where the return team's front line meets them
    const near = lanes.reduce((b, v, i) => Math.abs(mid + v - goal[1]) < Math.abs(mid + lanes[b] - goal[1]) ? i : b, 0);
    // each cover man gets his own speed, depth and angle (repeatable for the same play), so they fan out instead of moving as a wall
    const rnd = k => { const x = Math.sin(k * 12.9898 + pl.ylS * 7.13) * 43758.5453; return x - Math.floor(x); };
    out += lanes.map((v, i) => {
      const r1 = rnd(i + 1), r2 = rnd(i + 21), r3 = rnd(i + 41);
      const s0 = pl.kind === "kick" ? kat(-6, v) : kat(-8, v * 1.05);
      const down = [wallX - kdir * (15 + r1 * 110), mid + v * (.8 + r2 * .15)];                 // sprinting down, staggered
      const squeeze = [wallX + kdir * (r3 * 70 - 25), mid + v * (.42 + r1 * .25) + (r2 - .5) * 30];   // working through the wall
      const fin = i === near ? [goal[0] + kdir * 16, goal[1] + 14] : [goal[0] + kdir * (30 + r2 * 120), goal[1] + v * (.2 + r3 * .25)];
      const tDown = .38 + r1 * .08, tSq = .54 + r3 * .08;
      return actor([[0, ...s0], [.14, ...s0], [tDown, ...down], [tSq, ...squeeze], [.8, ...fin], [1, ...fin]], kMan(kc)); }).join("");
    out += actor(pl.kind === "kick" ? [[0, ...kicker], [.14, ...kicker], [.5, kicker[0] + kdir * 180, mid], [1, kicker[0] + kdir * 180, mid]] : hold(kicker), kMan(kc, true));
    // the return team: a front line that drops back and engages, a second wall, and the returner deep
    const front = (pl.kind === "kick" ? [-150, -75, 0, 75, 150] : [-120, -40, 40, 120]).map(v => { const s0 = [land[0] - kdir * 330, mid + v], s1 = [wallX - kdir * 10, mid + v * .8]; return actor([[0, ...s0], [.2, ...s0], [.5, ...s1], [1, ...s1]], rMan(rc)); }).join("");
    const second = pl.kind === "kick" ? [-90, 0, 90].map(v => { const s0 = [land[0] - kdir * 150, mid + v], s1 = [land[0] - kdir * 120, mid + v * .6]; return actor([[0, ...s0], [.3, ...s0], [.6, ...s1], [1, ...s1]], rMan(rc)); }).join("") : "";
    out += front + second;
    const kickArc = arc(kicker, land, pl.kind === "kick" ? 170 : 150, .2, .55, 24);
    out += draw(kickArc.map(p => [p[1], p[2]]), .2, .55, "#FFD43B", 4, "14 10");
    if (ret) {
      const cut = [(land[0] + end[0]) / 2, mid + 50 * kdir * (pl.yl % 2 ? 1 : -1)];
      out += draw([land, cut, end], .56, .8, rc, 10);
      out += actor([[0, ...land], [.55, ...land], [.68, ...cut], [.8, ...end], [1, ...end]], rMan === man ? man(rc, true) : `<g>${xman(rc)}<circle r="17" fill="none" stroke="#FFD43B" stroke-width="3"/></g>`);
      out += actor([[0, ...(pl.kind === "kick" ? kicker : kat(-8, 0))], [.12, ...(pl.kind === "kick" ? kicker : kat(-8, 0))], [.2, ...kicker], ...kickArc, [.68, cut[0], cut[1] - 20], [.8, end[0], end[1] - 20], [1, end[0], end[1] - 20]], fball);
    } else {
      out += actor(hold(land), rMan === man ? man(rc, true) : `<g>${xman(rc)}<circle r="17" fill="none" stroke="#FFD43B" stroke-width="3"/></g>`);
      out += actor([[0, ...(pl.kind === "kick" ? kicker : kat(-8, 0))], [.12, ...(pl.kind === "kick" ? kicker : kat(-8, 0))], [.2, ...kicker], ...kickArc, [1, land[0], land[1] - 20]], fball);
      if (pl.ez) out += actor([[0, ...land, 0], [.55, ...land, 0], [.6, ...land, 1], [1, ...land, 1]], `<circle r="26" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="8 6"/>`);
    }
    if (pl.td) out = `<rect x="${kdir < 0 ? XA(100) : 0}" y="0" width="100" height="${H}" fill="#FFD43B" data-k="${K([[0, 0, 0, 0], [.78, 0, 0, 0], [.84, 0, 0, .35], [.92, 0, 0, .35], [1, 0, 0, 0]])}"/>` + out;
    const xs = [kicker[0], land[0], end[0]];
    return finish(out, Math.min(...xs), Math.max(...xs));
  }
  const flagSVG = `<g><path d="M0 0v-30" stroke="#fff" stroke-width="3"/><path d="M0 -30h22l-5 8 5 8H0z" fill="#FFD43B" stroke="#8a6d00" stroke-width="1.5"/></g>`;
  const flagThrow = (to, t0) => { const from = [to[0] - dir * 60, to[1] < mid ? -40 : H + 40]; return actor([[0, ...from, 0], [t0, ...from, 0], ...arc(from, to, 50, t0, t0 + .14, 10).map(p => [p[0], p[1], p[2], 1, 1, p[5]]), [1, ...to, 1]], flagSVG); };
  if (pl.kind === "pen") {
    // both sides set at the line, the flag flies in, then the ball is marked off to the new spot
    const OLp = [0, 28, -28, 56, -56].map(v => at(-8, v)), skill = [at(-55, 0), at(-55, 36), at(-8, 168), at(-14, 118), at(-8, -168), at(-8, 84)];
    out += [...OLp, ...skill].map(p => actor(hold(p), man(oc))).join("");
    out += [[16, 30], [16, -30], [16, 78], [16, -78], [60, 0], [60, 70], [60, -70], [45, 168], [45, -168], [130, 90], [130, -90]].map(([dx, v]) => actor(hold(at(dx, v)), xman(dc))).join("");
    out += flagThrow([L + dir * 6, mid - 70], .1);
    const from = [L, mid + 30], to = [E, mid + 30];
    if (Math.abs(E - L) > 4) out += draw([from, to], .42, .72, "#FFD43B", 6, "16 10") + actor([[0, ...to, 0], [.72, ...to, 0], [.76, ...to, 1], [1, ...to, 1]], `<path d="M0 -26v52" stroke="#FFD43B" stroke-width="7" stroke-linecap="round"/>`);
    out += actor([[0, ...from], [.42, ...from], [.72, ...to], [1, ...to]], fball);
    return finish(out, Math.min(L, E) - 120, Math.max(L, E) + 160);
  }
  // offense: 5 linemen, the quarterback in the gun, a back, two wide receivers, a slot and a tight end
  const QB = at(-55, 0), RB = at(-55, 36), WR = { R: at(-8, 168), L: at(-8, -168), S: at(-14, 118), T: at(-8, 84) };
  const def = [[16, 30], [16, -30], [16, 78], [16, -78], [60, 0], [60, 70], [60, -70], [45, 168], [45, -168], [130, 90], [130, -90]].map(([dx, v]) => at(dx, v));
  // a fumble: the carrier gets as far as the spot where it came loose; the ball then bounces to where it was recovered
  const FE = pl.fum && abs(pl.fum.at) != null ? XA(abs(pl.fum.at)) : E, RE = pl.fum ? (abs(pl.fum.recAt) != null ? XA(abs(pl.fum.recAt)) : E) : E;
  const endPt = [FE, sv(pl.kind === "run" ? (pl.gap || 0) * 1.1 : (pl.side || 0) * 150)];
  const recPt = [RE, endPt[1] + 34];
  const ballEnd = (t, p) => !pl.fum ? [[t, ...p], [1, ...p]] : [[t, ...p], ...arc(p, [(p[0] + recPt[0]) / 2 + 12, (p[1] + recPt[1]) / 2], 26, t + .02, t + .07, 8).slice(1), ...arc([(p[0] + recPt[0]) / 2 + 12, (p[1] + recPt[1]) / 2], recPt, 14, t + .07, t + .11, 8).slice(1), [1, ...recPt]];
  const gain = (pl.yl - pl.ylS) * dir;
  let carrier = null, extra = "";
  if (pl.kind === "pass" || pl.kind === "inc" || pl.kind === "int") {
    const tgt = pl.side < 0 ? WR.L : pl.side > 0 ? (pl.deep ? WR.R : WR.S) : WR.T;
    const air = pl.kind === "pass" ? (pl.deep ? Math.max(15, gain - 6) : Math.max(1, Math.min(gain, 6))) : pl.deep ? 22 : 7;
    const cp = pl.kind === "pass" ? [L + air * 10 * dir, endPt[1] * .7 + tgt[1] * .3] : pl.kind === "int" && abs(pl.intAt) != null ? [XA(abs(pl.intAt)), tgt[1] * .6 + sv(pl.side * 150) * .4] : [L + air * 10 * dir, tgt[1] * .6 + sv(pl.side * 150) * .4];
    const stem = [tgt[0] + dir * Math.min(60, Math.abs(cp[0] - tgt[0]) * .5), tgt[1]];
    const routePts = [tgt, stem, cp];
    extra += draw(routePts, .1, .44, oc, 8) + draw(routePts, .1, .44, "#fff", 2.5, "2 10");
    // the other receivers' routes (decoys), faint
    for (const r of [WR.L, WR.R, WR.S, WR.T].filter(r => r !== tgt)) { const e = [r[0] + dir * 110, r[1] + (r[1] > mid ? -40 : 40)]; extra += draw([r, [r[0] + dir * 70, r[1]], e], .1, .4, "#fff", 4, "10 9").replace('opacity="0"', 'opacity="0" data-faint="1"'); out += actor([[0, ...r], [.1, ...r], [.42, ...e], [1, ...e]], man(oc)); }
    const qbBack = [QB[0] - dir * 22, QB[1]];
    out += actor([[0, ...QB], [.12, ...QB], [.24, ...qbBack], [1, ...qbBack]], man(oc));
    out += actor(hold(RB), man(oc));
    const ballPts = [[0, ...C], [.1, ...C], [.14, ...QB], [.26, ...qbBack], ...arc(qbBack, cp, 60, .27, .44)];
    extra += draw(arc(qbBack, cp, 60, 0, 1, 10).map(p => [p[1], p[2]]), .27, .44, "#FFD43B", 4, "14 10");
    if (pl.kind === "pass") { carrier = actor([[0, ...tgt], [.1, ...tgt], [.3, ...stem], [.44, ...cp], [.62, ...endPt], [1, ...endPt]], man(oc, true)); ballPts.push(...ballEnd(.62, [endPt[0], endPt[1] - 20])); extra += draw([cp, endPt], .44, .62, oc, 10); }
    else if (pl.kind === "inc") { carrier = actor([[0, ...tgt], [.1, ...tgt], [.3, ...stem], [.46, cp[0] - dir * 18, cp[1] + 14], [1, cp[0] - dir * 18, cp[1] + 14]], man(oc, true)); ballPts.push([.5, cp[0] + dir * 24, cp[1] + 22, 1, 1], [.58, cp[0] + dir * 34, cp[1] + 30, 0, 1], [1, cp[0] + dir * 34, cp[1] + 30, 0, 1]); extra += actor([[0, ...cp, 0], [.46, ...cp, 0], [.5, ...cp, 1], [1, ...cp, 1]], `<path d="M-14 -14l28 28M14 -14l-28 28" stroke="#FF5A63" stroke-width="7" stroke-linecap="round"/>`); }
    else { const ret = [E, sv(pl.side * 120)]; carrier = actor([[0, ...tgt], [.1, ...tgt], [.3, ...stem], [.46, ...cp], [1, ...cp]], man(oc, true)); out += actor([[0, cp[0] + dir * 50, cp[1]], [.3, cp[0] + dir * 50, cp[1]], [.44, ...cp], [.66, ...ret], [1, ...ret]], `<g>${xman(dc)}<circle r="17" fill="none" stroke="#FFD43B" stroke-width="3"/></g>`); ballPts.push([.66, ret[0], ret[1] - 18], [1, ret[0], ret[1] - 18]); extra += draw([cp, ret], .44, .66, dc, 10); }
    out += actor(ballPts, fball);
  } else if (pl.kind === "sack") {
    const qbBack = [QB[0] - dir * 22, QB[1]], spot = [FE, mid];
    out += [WR.L, WR.R, WR.S, WR.T].map(r => actor([[0, ...r], [.1, ...r], [.4, r[0] + dir * 90, r[1]], [1, r[0] + dir * 90, r[1]]], man(oc))).join("") + actor(hold(RB), man(oc));
    carrier = actor([[0, ...QB], [.12, ...QB], [.24, ...qbBack], [.36, ...spot], [1, ...spot]], man(oc, true));
    out += actor([[0, ...def[0]], [.14, ...def[0]], [.34, spot[0] + dir * 16, spot[1] - 12], [1, spot[0] + dir * 16, spot[1] - 12]], xman(dc));
    out += actor([[0, ...C], [.1, ...C], [.14, ...QB], [.24, ...qbBack], ...ballEnd(.36, [spot[0], spot[1] - 18])], fball);
    extra += actor([[0, ...spot, 0], [.35, ...spot, 0], [.38, ...spot, 1], [1, ...spot, 1]], `<circle r="30" fill="none" stroke="#FF5A63" stroke-width="5"/>`);
  } else {   // a run: the handoff (or a scramble), through the hole ESPN names, to where he was stopped
    const runner = pl.qb ? QB : RB, mesh = [QB[0] + dir * 6, QB[1] + (pl.qb ? 0 : 14)], hole = at(4, pl.gap || 0);
    out += [WR.L, WR.R, WR.S, WR.T].map(r => actor([[0, ...r], [.1, ...r], [.4, r[0] + dir * 30, r[1]], [1, r[0] + dir * 30, r[1]]], man(oc))).join("");
    if (!pl.qb) out += actor([[0, ...QB], [.12, ...QB], [.2, QB[0] - dir * 8, QB[1] - 10], [1, QB[0] - dir * 8, QB[1] - 10]], man(oc));
    const path = [runner, mesh, hole, endPt];
    carrier = actor([[0, ...runner], [.12, ...runner], [.2, ...mesh], [.36, ...hole], [.58, ...endPt], [1, ...endPt]], man(oc, true));
    extra += draw(path.slice(1), .2, .58, oc, 10);
    out += actor([[0, ...C], [.1, ...C], [.14, ...QB], [.2, ...mesh], [.36, hole[0], hole[1] - 18], ...ballEnd(.58, [endPt[0], endPt[1] - 18])], fball);
  }
  if (pl.flag) extra += flagThrow([endPt[0] + dir * 30, endPt[1] < mid ? endPt[1] + 60 : endPt[1] - 60], .5);
  // who fell on the fumble: a ring in their color where it was recovered
  if (pl.fum) {
    const lostT = pl.kind === "sack" ? .36 : pl.kind === "run" ? .58 : .62, recTeam = pl.fum.rec === g.home.abbr ? g.home.id : pl.fum.rec === g.away.abbr ? g.away.id : other, rcol = tcolor(recTeam);
    const from = recTeam === team ? [recPt[0] - dir * 40, recPt[1] - 30] : [recPt[0] + dir * 46, recPt[1] + 26];
    extra += actor([[0, ...from], [lostT, ...from], [lostT + .12, recPt[0] + dir * 8, recPt[1] + 4], [1, recPt[0] + dir * 8, recPt[1] + 4]], recTeam === team ? man(rcol) : xman(rcol));
    extra += actor([[0, ...recPt, 0], [lostT + .11, ...recPt, 0], [lostT + .14, ...recPt, 1], [1, ...recPt, 1]], `<circle r="30" fill="none" stroke="${rcol}" stroke-width="6"/><circle r="38" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 6"/>`);
  }
  // blockers push forward a step, defenders react; the nearest one closes on the ball's last spot
  out = OL.map(p => actor([[0, ...p], [.12, ...p], [.3, p[0] + dir * 12, p[1]], [1, p[0] + dir * 12, p[1]]], man(oc))).join("") + out;
  const tackle = pl.kind === "int" || pl.kind === "inc" ? null : [(pl.kind === "sack" ? FE : endPt[0]) + dir * 18, (pl.kind === "sack" ? mid : endPt[1]) + 16];
  const near = tackle ? def.reduce((b, d, i) => (Math.hypot(d[0] - tackle[0], d[1] - tackle[1]) < Math.hypot(def[b][0] - tackle[0], def[b][1] - tackle[1]) ? i : b), 0) : -1;
  const defs = def.map((d, i) => i === near ? actor([[0, ...d], [.14, ...d], [.58, ...tackle], [1, ...tackle]], xman(dc)) : actor([[0, ...d], [.14, ...d], [.4, d[0] - dir * 14, d[1] + (d[1] > mid ? -10 : 10)], [1, d[0] - dir * 14, d[1] + (d[1] > mid ? -10 : 10)]], xman(dc))).join("");
  if (pl.td) extra += `<rect x="${dir > 0 ? X(100) : 0}" y="0" width="100" height="${H}" fill="#FFD43B" data-k="${K([[0, 0, 0, 0], [.58, 0, 0, 0], [.64, 0, 0, .35], [.9, 0, 0, .35], [1, 0, 0, 0]])}"/>`;
  return finish(`${extra}${defs}${out}${carrier || ""}`, Math.min(L - 90 * dir, E, FE, RE, L + 140 * dir), Math.max(L - 90 * dir, E, FE, RE, L + 140 * dir));
}
// the replay loop: positions come from each actor's keyframes ([time 0..1, x, y, opacity, scale]) and the time since the play was first drawn
const PA = { raf: 0 };
function paFrame() {
  const groups = document.querySelectorAll(".field .pa"); if (!groups.length) { PA.raf = 0; return; }
  const still = calm(); let busy = false;
  groups.forEach(gp => {
    const cyc = +gp.dataset.cycle, raw = (performance.timeOrigin + performance.now() - +gp.dataset.t0) / cyc, t = still ? 1 : Math.min(1, raw);
    if (raw < 1 && !still) busy = true;
    const wrap = gp.closest(".fieldwrap"); if (wrap) wrap.classList.toggle("pdone", t >= 1);
    // the upright view's camera rides with the ball while the play runs, then settles on the next snap
    const camEl = gp.closest("svg") && gp.closest("svg").querySelector(".fcam[data-follow]");
    if (camEl && t >= 1) camTo(camEl, 0, true);
    let ballX = null;
    if (gp.dataset.drawn === "1" && t >= 1) return;   // already resting at the next formation
    gp.style.opacity = t < .03 ? t / .03 : 1;
    gp.querySelectorAll("[data-k]").forEach(el => {
      const k = el._k || (el._k = JSON.parse(el.dataset.k)); let i = 0; while (i < k.length - 2 && t > k[i + 1][0]) i++;
      const a = k[i], b = k[i + 1] || a, f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 1;
      // easing only at real starts and stops; points along a flight are passed through at an even speed
      const e = b[5] === 1 ? f : f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      const v = j => (a[j] ?? 1) + ((b[j] ?? 1) - (a[j] ?? 1)) * e;
      if (el.dataset.ball) ballX = v(1);
      if (el.tagName !== "rect") el.setAttribute("transform", `translate(${v(1).toFixed(2)} ${v(2).toFixed(2)}) scale(${v(4).toFixed(3)})`);
      el.style.opacity = v(3).toFixed(3);
    });
    const fade = t > .8 ? Math.max(0, 1 - (t - .8) / .06) : 1;
    gp.querySelectorAll("[data-draw]").forEach(el => {
      const d = el._d || (el._d = JSON.parse(el.dataset.draw)), tt = t / .8, L = el._L || (el._L = el.getTotalLength() || 1), f = Math.min(1, Math.max(0, (tt - d[0]) / (d[1] - d[0])));
      if (el.dataset.dash == null) el.dataset.dash = el.getAttribute("stroke-dasharray") || "";
      if (el.dataset.dash) el.style.opacity = f > 0 ? (el.dataset.faint ? .35 : .95) * Math.min(1, f * 3) * fade : 0;
      else { el.style.strokeDasharray = L; el.style.strokeDashoffset = L * (1 - f); el.style.opacity = f > 0 ? fade : 0; }
    });
    if (camEl && t < 1 && ballX != null) camTo(camEl, ballX, false);
    gp.dataset.drawn = t >= 1 ? "1" : "";
  });
  PA.raf = busy ? requestAnimationFrame(paFrame) : 0;
}
function camTo(el, x, final) {
  const [tw, fh, , vc] = el.dataset.follow.split(",").map(Number), now = performance.now();
  if (final) { if (el._cx != null) { el._cx = null; el._ct = 0; el.style.transition = ""; el.style.transform = el.dataset.rest; } return; }
  const dt = el._ct ? Math.min(.1, (now - el._ct) / 1000) : 1; el._ct = now;
  // eased chase: a long kick stays in frame without the picture jerking
  el._cx = el._cx == null || Math.abs(x - el._cx) > 320 ? x : el._cx + (x - el._cx) * Math.min(1, dt * 5);
  el.style.transition = "none";
  el.style.transform = tw > 0 ? `translate(0px,${(vc + el._cx).toFixed(1)}px)` : `translate(${fh}px,${(vc - el._cx).toFixed(1)}px)`;
}
// tap the field to see the last play again (once it has finished, plus a moment); a new play always takes over
document.addEventListener("click", e => {
  const wrap = e.target.closest && e.target.closest(".fieldwrap"); if (!wrap) return;
  const gp = wrap.querySelector(".pa"); if (!gp) return;
  const id = gp.dataset.gid, seen = PLAYSEEN[id], now = Date.now();
  if (!seen || now - seen.t0 < PA_CYCLE + 1200) return;
  seen.t0 = now; gp.dataset.t0 = String(now); gp.dataset.drawn = ""; wrap.classList.remove("pdone");
  if (!PA.raf) PA.raf = requestAnimationFrame(paFrame);
});
new MutationObserver(() => { if (!PA.raf && document.querySelector('.field .pa:not([data-drawn="1"])')) PA.raf = requestAnimationFrame(paFrame); }).observe(document.documentElement, { childList: true, subtree: true });
// slide anything drawn with a starting position to where it belongs now (CSS transitions do the motion)
new MutationObserver(() => { const els = document.querySelectorAll(".fanim[data-to]"); if (!els.length) return; requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(el => { el.style.transform = el.dataset.to; el.removeAttribute("data-to"); }))); })
  .observe(document.documentElement, { childList: true, subtree: true });
function driveCard(g, sm) {
  if (g.state !== "in") return "";
  // upright on every screen, the offense driving up: tilted like a broadcast camera on the open Duo, flat (and a little shorter) on the phone
  const big = wide(), f = fieldSVG(g, sm, { cam: true, V: big ? 520 : 470, play: true }); if (!f) return "";
  const dr = sm && sm.drive, poss = g.poss || (dr && dr.team), sameDrive = dr && dr.team === poss;
  const plays = sameDrive ? ((dr.plays || []).filter(fromScrimmage)) : [];
  const yds = (dr && dr.desc || "").match(/(\d+) plays?, (-?\d+) yards?, ([\d:]+)/);
  const chips = [g.down ? `<b>${esc(g.down)}</b>` : "", g.redzone ? `<em class="rz">Red zone</em>` : "", sameDrive && yds ? `<span>${yds[1]} plays · ${yds[2]} yds · ${yds[3]}</span>` : ""].filter(Boolean).join("");
  // what each play did: yards, and whether it moved the chains
  const res = p => { const d = poss === g.home.id ? 1 : -1, gain = Math.round((+p.yl - +p.ylS) * d), need = /goal/i.test(p.dd || "") ? Infinity : +(((p.dd || "").match(/&\s*(\d+)/) || [])[1] || 0);
    if (!isFinite(gain) || /penalty|no play/i.test(p.t || "")) return "";
    const tags = [/touchdown/i.test(p.t) ? "Touchdown" : "", /intercepted|fumbles.*recovered by/i.test(p.t) ? "Turnover" : "", gain ? `${gain > 0 ? "+" : ""}${gain} yds` : "No gain", need && gain >= need && !/touchdown/i.test(p.t) ? "First down" : ""].filter(Boolean);
    return `<em class="fres">${tags.map(esc).join(" · ")}</em>`; };
  const recent = big && plays.length ? `<ol class="frecent">${plays.slice(-3).reverse().map(p => `<li><small>${esc(p.dd || "")}${res(p)}</small>${esc(p.t || "")}</li>`).join("")}</ol>` : (g.lastPlay ? `<p class="lastplay">${esc(g.lastPlay)}</p>` : "");
  return `<div class="card fcard${big ? " big" : ""}"><div class="fhead">${poss ? logo(poss) : ""}<div><b>${poss ? esc(tName(poss)) + " ball" : "Live"}</b><div class="fchips">${chips}</div></div></div>
    <div class="fieldwrap ${big ? "cam" : "vert"}">${f}${/class="pa"/.test(f) ? `<span class="freplay" aria-hidden="true">↻ Tap to replay</span>` : ""}</div>${recent}</div>`;
}
function playsHTML(g, sm) {
  const all = [sm.drive, ...(sm.drives || [])].filter(Boolean);
  if (!all.length) return `<p class="empty">No plays yet.</p>`;
  return `<div class="card">${all.map((d, i) => `<details class="drive"${i === 0 ? " open" : ""}><summary>${logo(d.team)}<div class="txt"><b>${esc(d.res || (i === 0 && g.state === "in" ? "Current drive" : "Drive"))}</b><span>${esc(d.desc || "")}${d.start ? " · from " + esc(d.start) : ""}</span></div>${d.score ? `<span class="sc-tag">${d.sc ? `${esc(g.away.abbr)} ${esc(d.sc[0])}–${esc(d.sc[1])} ${esc(g.home.abbr)}` : "Score"}</span>` : ""}</summary>
    <ol class="plays">${[...(d.plays || [])].reverse().map(p => `<li${p.s ? ' class="scoring"' : ""}><small>${esc(p.dd || "")}${p.c ? " · Q" + esc(p.q) + " " + esc(p.c) : ""}</small>${esc(p.t || "")}</li>`).join("")}</ol></details>`).join("")}</div>`;
}
const shortInj = s => /injured reserve/i.test(s) ? "IR" : /questionable/i.test(s) ? "Quest." : /doubtful/i.test(s) ? "Doubt." : /physically unable|pup/i.test(s) ? "PUP" : /suspend/i.test(s) ? "Susp." : s;
function injuryCard(g, sm) {
  const inj = (sm && sm.injuries || []).filter(t => t.items && t.items.length);
  if (!inj.length) return "";
  const byId = Object.fromEntries(inj.map(t => [t.id, t.items]));
  const col = id => (byId[id] || []).map(i => `<button class="irow" data-act="player" data-id="${esc(i.id)}"><b>${esc(i.name)}</b><span>${esc(i.pos || "")}${i.type ? " · " + esc(i.type) : ""}</span>${injBadge(i.status)}</button>`).join("") || `<p class="pmeta">None listed</p>`;
  return `<div class="card"><h3>Injury report</h3><div class="ldr"><div><div class="cat">${esc(g.away.abbr)}</div>${col(g.away.id)}</div><div><div class="cat">${esc(g.home.abbr)}</div>${col(g.home.id)}</div></div></div>`;
}
function infoCard(g, sm) {
  if (!sm) return "";
  const v = sm.venueInfo || {};
  const rows = [["Stadium", [g.venue, v.city && v.state ? v.city + ", " + v.state : g.city].filter(Boolean).join(" · ")], ["Surface", v.grass == null ? "" : v.grass ? "Grass" : "Turf"], ["Weather", sm.weather], ["Attendance", sm.att ? Number(sm.att).toLocaleString() : ""], ["TV", g.tv]].filter(r => r[1]);
  const off = (sm.officials || []).slice(0, 7), ref = off.find(([p]) => /^referee$/i.test(p)) || off[0], rest = off.filter(o => o !== ref);
  return `<div class="card"><h3>Game info</h3>${rows.map(([k, val]) => `<div class="srank"><span>${esc(k)}</span><b>${esc(val)}</b></div>`).join("")}${ref ? `<div class="srank"><span>${esc(ref[0])}</span><b>${esc(ref[1])}</b></div>` : ""}${rest.length ? `<details class="offs"><summary>${rest.length} more officials</summary>${rest.map(([p, n]) => `<div class="srank"><span>${esc(p)}</span><b>${esc(n)}</b></div>`).join("")}</details>` : ""}</div>`;
}
function matchupCard(g, inner) {
  if (!D.live) return "";
  const bt = peek("byteam");
  if (!bt) { ensureByTeam().then(() => reGame(g)).catch(() => {}); return inner ? spinner() : `<div class="card"><h3>Season matchup</h3>${spinner()}</div>`; }
  const A = g.away.id, H = g.home.id;
  needTeamBoxes(); BOX = boxLines();
  const TL = teamLiveAdjust(bt), B = TL.bt;
  const keys = ["pts", "ptsA", "yds", "ydsA", "pass", "rush", "third", "to", "sacks"];
  const rows = keys.map(k => { const s = TSTAT.find(x => x.k === k), { ranks } = tstatRanks(B, s), a = tstatVal(B, A, s), h = tstatVal(B, H, s); if (!a || !h) return ""; const aBetter = s.low ? a.v < h.v : a.v > h.v, same = a.v === h.v;
    return `<div class="mrow"><span class="${!same && aBetter ? "b" : ""}"><i>${esc(s.fmt(a.v))}${tdl(s, teamDelta(TL, A, s))}</i>${rankChip(ranks[A])}</span><em>${esc(s.label)}</em><span class="${!same && !aBetter ? "b" : ""}">${rankChip(ranks[H])}<i>${esc(s.fmt(h.v))}${tdl(s, teamDelta(TL, H, s))}</i></span></div>`; }).join("");
  const sched = peek("sched-" + A);
  let h2h = "";
  if (sched) {
    const met = mergeMeet(schedEvents(sched).filter(e => e.opp === H && e.state === "post" && e.type !== 1), liveMeetings(A, H)).filter(e => e.id !== g.id).reverse();
    if (met.length) h2h = `<div class="qh">Earlier this season</div>${met.map(e => `<button class="srow" data-act="game" data-id="${esc(e.id)}"><span class="wk">W${esc(e.week)}</span><span class="vs"></span>${logo(e.win ? A : H)}<b>${esc(abbr(e.win ? A : H))} won ${esc(Math.max(+e.my, +e.their))}-${esc(Math.min(+e.my, +e.their))}</b></button>`).join("")}`;
  } else teamSchedule(A).then(() => reGame(g)).catch(() => {});
  const body = `<div class="mhead"><span>${logo(A)}${esc(g.away.abbr)}</span><span>${esc(g.home.abbr)}${logo(H)}</span></div>${rows}${h2h}<p class="pmeta">Season averages with each team's league rank. <a class="linkbtn" href="#tcmp-${esc(A)}-${esc(H)}">Full comparison ›</a></p>`;
  return inner ? body : `<div class="card"><h3>Season matchup</h3>${body}</div>`;
}
/* ---------- head-to-head: every meeting over the last six seasons ---------- */
// this season's meetings come from the app's own live scores, so a game counts the moment it ends
// (the fetched list is cached for hours and can predate it)
function liveMeetings(A, H) {
  const out = [];
  for (const w of D.weeks || []) if (w.type !== 1) for (const x of w.games || []) {
    if (x.state !== "post" || !x.away || !x.home) continue;
    const aHome = x.home.id === A;
    if (!(aHome ? x.away.id === H : x.away.id === A && x.home.id === H)) continue;
    const me = aHome ? x.home : x.away, op = aHome ? x.away : x.home;
    out.push({ id: x.id, season: D.season, date: x.date, week: w.num, type: w.type, po: w.type === 3, home: aHome, opp: H, state: "post", win: +me.score > +op.score, my: me.score, their: op.score });
  }
  return out;
}
const mergeMeet = (list, live) => { const m = new Map((list || []).map(e => [String(e.id), e])); for (const e of live) m.set(String(e.id), Object.assign({}, m.get(String(e.id)), e)); return [...m.values()].sort((a, b) => a.date < b.date ? 1 : -1); };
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
    }).then(() => reGame(g)).catch(() => {});
    return `<div class="card"><h3>Head to head</h3>${spinner(`Looking up past meetings…`)}</div>`;
  }
  const met = mergeMeet(c, liveMeetings(A, H)).filter(e => e.id !== g.id || g.state === "post");   // a finished game is part of the series
  if (!met.length) return `<div class="card"><h3>Head to head</h3><p class="pmeta">These teams haven't met since ${D.season - 5}.</p></div>`;
  const aw = met.filter(e => e.win).length, ties = met.filter(e => !e.win && +e.my === +e.their).length, hw = met.length - aw - ties;
  const lead = aw === hw ? `Series tied ${aw}-${hw}${ties ? "-" + ties : ""}` : `${esc(tName(aw > hw ? A : H))} lead ${Math.max(aw, hw)}-${Math.min(aw, hw)}${ties ? "-" + ties : ""}`;
  // plain rows (not tappable): year, winner and score, then date and place
  const md = d => { const t = new Date(d); return isNaN(t) ? "" : `${t.getMonth() + 1}/${t.getDate()}`; };
  const row = e => { const w = e.win ? A : +e.my === +e.their ? null : H, hi = Math.max(+e.my, +e.their), lo = Math.min(+e.my, +e.their);
    return `<div class="h2r"><span class="wk">${e.season}${e.po ? " PO" : ""}</span>${w ? logo(w) : "<i></i>"}<b>${w ? esc(abbr(w)) + " won " : "Tie "}<span class="num">${hi}-${lo}</span></b><span class="res">${esc(md(e.date))} · at ${esc(abbr(e.home ? A : H))}</span></div>`; };
  return `<div class="card h2h"><h3>Head to head<small>Since ${D.season - 5}</small></h3><div class="h2hs"><span>${logo(A)}<b>${aw}</b></span><em>${lead}</em><span><b>${hw}</b>${logo(H)}</span></div>${met.slice(0, 8).map(row).join("")}${met.length > 8 ? `<p class="pmeta">${met.length - 8} earlier meetings not shown.</p>` : ""}</div>`;
}
function bettingCard(g, sm, inner) {
  const L = sm && sm.lines; if (!L || PREF.odds === false) return "";
  const r = (lbl, o, c) => (o || c) ? `<div class="srank"><span>${esc(lbl)}</span><b class="num">${o ? esc(o) + " → " : ""}${esc(c || "–")}</b></div>` : "";
  const ats = (sm.ats || []).filter(t => t.recs.length);
  return `${inner ? `<details class="betd"><summary>Betting lines, opening → latest</summary>` : `<div class="card"><h3>Betting</h3>`}<p class="pmeta">Opening line → latest${sm.odds && sm.odds.book ? " (" + esc(sm.odds.book) + ")" : ""}</p>
    ${r(g.away.abbr + " spread", L.sAo, L.sAc)}${r(g.home.abbr + " spread", L.sHo, L.sHc)}${r("Total (over/under)", L.to, L.tc)}${r(g.away.abbr + " moneyline", L.mAo, L.mAc)}${r(g.home.abbr + " moneyline", L.mHo, L.mHc)}
    ${ats.length ? `<div class="qh">Against the spread</div>${ats.map(t => `<div class="srank"><span>${esc(abbr(t.id))}</span><b>${t.recs.map(([k, v]) => esc(k) + " " + esc(v)).join(" · ")}</b></div>`).join("")}` : ""}${inner ? "</details>" : "</div>"}`;
}


/* ---------- one Prediction card: Sideline's pick, ESPN's FPI, the betting favorite, and your pick ---------- */
function predictionCard(g, sm) {
  const pre = g.state === "pre", win = g.state === "post" ? actualWinner(g) : null, A = g.away, H = g.home;
  const res = id => win && id ? (id === win ? ' <i class="ok">✓</i>' : ' <i class="no">✗</i>') : "";
  const rows = [];
  const bar = (pa, ph) => `<div class="split pbar" role="img" aria-label="${esc(A.abbr)} ${Math.round(pa)} percent, ${esc(H.abbr)} ${Math.round(ph)} percent"><i style="flex:${pa};background:${tcolor(A.id)}"></i><i style="flex:${ph};background:${tcolor(H.id)}"></i></div>`;
  const R = D.live && !D.past ? ovrNow() : null, sp = R ? slPick(g, R) : null;
  if (sp) { const pa = (sp.id === A.id ? sp.p : 1 - sp.p) * 100; rows.push(`<div class="prow3"><span class="src">Sideline</span><b>${esc(abbr(sp.id))} ${Math.round(sp.p * 100)}%${res(sp.id)}</b>${bar(pa, 100 - pa)}</div>`); }
  if (sm && sm.predictor && pre) { const pa = parseFloat(sm.predictor.away) || 0, ph = parseFloat(sm.predictor.home) || 0; if (pa + ph) rows.push(`<div class="prow3"><span class="src">ESPN FPI</span><b>${esc(pa >= ph ? A.abbr : H.abbr)} ${Math.max(pa, ph).toFixed(0)}%</b>${bar(pa, ph)}</div>`); }
  const line = PREF.odds === false ? "" : (sm && sm.odds && sm.odds.line) || g.odds || "", ou = (sm && sm.odds && sm.odds.ou) || g.ou;
  const fav = favFromOdds(Object.assign({}, g, { odds: line })) || (pre ? null : lsJSON(LINEKEY(), {})[g.id]);
  if (PREF.odds !== false && (fav || line)) rows.push(`<div class="prow3 nob"><span class="src">Betting</span><b>${line ? esc(line) : esc(abbr(fav)) + " favored"}${ou ? ` <small>O/U ${esc(ou)}</small>` : ""}${res(fav)}</b></div>`);
  let mine = "";
  if (D.live && !D.past && weekOf(g)) {
    const my = lsJSON(PEKEY(), {})[g.id];
    const btn = t => `<button class="pkb${my === t.id ? " on" : ""}" ${pre ? `data-act="pkset1" data-id="${esc(g.id)}" data-team="${esc(t.id)}"` : "disabled"}>${logo(t.id)}<span><b>${esc(t.abbr)}</b></span></button>`;
    if (pre || my) mine = `<div class="qh" style="margin-top:10px">${pre ? "Your pick (locks at kickoff)" : "Your pick"}${my ? res(my) : ""}</div><div class="pkrow2">${btn(A)}${btn(H)}</div><button class="cal" data-act="pickem" data-id="${weekOf(g)}">All of this week's picks ›</button>`;
  }
  const bet = bettingCard(g, sm, true);
  if (!rows.length && !mine && !bet) return "";
  return `<div class="card pred"><h3>Prediction${win ? "<small>How the picks did</small>" : ""}</h3>${rows.join("")}${mine}${bet}</div>`;
}
/* ---------- one Matchup card: team ratings and season stats, side by side ---------- */
function matchupCombined(g) {
  const hasR = D.live && !D.past;
  if (!D.live) return "";
  const tab = hasR && S.mtab !== "stats" ? "ratings" : "stats";
  const R = hasR ? ovrNow() : null, a = R && R.by[g.away.id], h = R && R.by[g.home.id];
  return `<div class="card mcomb"><h3>Matchup${tab === "ratings" && a && h ? `<small>No. ${a.rank} vs No. ${h.rank}</small>` : ""}</h3>${hasR ? `<div class="seg"><button data-act="mtab" data-id="ratings" aria-pressed="${tab === "ratings"}">Ratings</button><button data-act="mtab" data-id="stats" aria-pressed="${tab === "stats"}">Season stats</button></div>` : ""}${tab === "ratings" ? gameRatingsCard(g, true) : matchupCard(g, true)}</div>`;
}

/* ---------- the plays that swung win probability most, inside the Win probability card ---------- */
function swingsHTML(g, sm) {
  const sw = (sm.swings || []).filter(x => Math.abs(x.d) >= .04); if (!sw.length) return "";
  const row = x => { const forH = x.d > 0, team = forH ? g.home : g.away, pct = Math.round(Math.abs(x.d) * 100), now = Math.round((forH ? x.after : 1 - x.after) * 100);
    return `<div class="swing"><span class="swd" style="background:${tcolor(team.id)}">+${pct}</span><div><b>${esc(team.abbr)} ${now}% after</b><span>${x.q ? (x.q > 4 ? "OT" : "Q" + x.q) + " " + esc(x.c || "") + " · " : ""}${esc(x.t)}</span></div></div>`; };
  return `<div class="qh" style="margin-top:12px">Biggest swings</div>${sw.map(row).join("")}`;
}
/* ---------- highlight clips: play right in the app ---------- */
/* highlight clips. ESPN's game summary rarely carries them now, but it files each game's clips under the
   game in its news feed; every clip's own record has the video file, thumbnail and length */
const CLIPS = "https://content.core.api.espn.com/v1/video/clips/";
// ESPN's feed only keeps a game's clips for a few days, so every list found is also kept on the phone
const CLIPKEY = () => "sideline-clips-" + D.season;
const clipStore = () => lsJSON(CLIPKEY(), {});
function keepClips(id, list) {
  if (!list.length) return;
  const all = clipStore(); all[id] = list.map(({ cid, t, img, mp4, web, dur }) => ({ cid, t, img, mp4, web, dur }));
  const ids = Object.keys(all); if (ids.length > 400) ids.slice(0, ids.length - 400).forEach(k => delete all[k]);   // a season's worth
  lsPut(CLIPKEY(), all);
}
const loadClips = id => cached("clips-" + id, 20 * 60e3, async () => {
  const d = await getJSON(`${API}/news?event=${encodeURIComponent(id)}&limit=20`);
  const seen = new Set(), list = [];
  for (const a of d.articles || []) {
    if (a.type !== "Media") continue;
    const cid = (String(((((a.links || {}).api || {}).self || {}).href) || "").match(/clips\/(\d+)/) || [])[1];
    if (!cid || seen.has(cid)) continue; seen.add(cid);
    // the news item's thumbnail sits next to the video file: …/media/common/…/ID.jpg ↔ …/media/16x9/…/ID.mp4
    const img = ((a.images || [])[0] || {}).url || "", guess = /\/media\/common\/.+\.jpg$/.test(img) ? img.replace("/media/common/", "/media/16x9/").replace(/\.jpg$/, ".mp4") : "";
    list.push({ cid, t: a.headline, img, mp4: guess, web: ((a.links || {}).web || {}).href, dur: 0 });
  }
  const found = list.slice(0, 8).filter(v => v.mp4 || v.web);
  if (found.length) { keepClips(id, found); return found; }
  return clipStore()[id] || [];   // gone from the feed: what was kept earlier
});
// each clip's own record has the exact file and its length; read in the background so the tab shows right away
function clipDetails(id, list) {
  Promise.all(list.filter(v => !v.dur).map(v => getJSON(CLIPS + v.cid, 6000).then(x => { const c = (x.videos || [x])[0] || {}, L = c.links || {}, src = L.source || {}; v.mp4 = (src.HD && src.HD.href) || src.href || v.mp4; v.dur = c.duration || 0; v.img = c.thumbnail || v.img; return true; }).catch(() => false)))
    .then(ok => { if (!ok.some(Boolean)) return; keepClips(id, list); const sh = $("#sheet"); if (sh.hidden || sh.dataset.game !== id || S.gtab !== "video") return;
      if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return;   // never interrupt a clip that's playing
      const tp = sh.scrollTop; S.keepTabs = true; try { openGame(id); } finally { S.keepTabs = false; } sh.scrollTop = tp; });
}
// the clips for a game: the summary's own if it has any, else the news feed's or the ones kept on the phone
function gameClips(g, sm) {
  if (sm && sm.videos && sm.videos.length) return sm.videos;
  const have = peek("clips-" + g.id); if (have) { if (!have.length) gameClips.none[g.id] = true; return have; }   // already looked (Home looks ahead)
  const kept = D.live ? clipStore()[g.id] : null;
  if (D.live && !D.past && g.state !== "pre" && !gameClips.asked[g.id]) {
    gameClips.asked[g.id] = true;
    loadClips(g.id).then(list => { if (!list.length) { gameClips.none[g.id] = true; } else clipDetails(g.id, list);
      const sh = $("#sheet"); if (!sh.hidden && sh.dataset.game === g.id && (list.length || S.gtab === "video")) { if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return; const tp = sh.scrollTop; S.keepTabs = true; try { openGame(g.id); } finally { S.keepTabs = false; } sh.scrollTop = tp; } })
      .catch(() => { delete gameClips.asked[g.id]; gameClips.none[g.id] = true; });   // try again next time the game opens
  }
  return kept || [];
}
gameClips.asked = {}; gameClips.none = {};
// Home looks up the shown week's finished games quietly, so their clips are kept before they leave ESPN's feed
function prefetchClips(w) {
  if (!D.live || D.past || !w || !w.games || prefetchClips.done[w.week]) return;
  prefetchClips.done[w.week] = true;
  const todo = w.games.filter(g => g.state === "post" && !clipStore()[g.id]).map(g => g.id);
  (async () => { for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(id => loadClips(id).catch(() => null))); })();
}
prefetchClips.done = {};
function highlightsHTML(v) {
  v = v || []; if (!v.length) return "";
  const mmss = s => s ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : "";
  const card = x => { const src = safeUrl(x.mp4), img = safeUrl(x.img), web = safeUrl(x.web), link = web ? ` · <a href="${esc(web)}" target="_blank" rel="noopener">ESPN</a>` : "";
    // if the file won't play here, the card turns into a link to the clip on ESPN
    const media = src ? `<video controls playsinline preload="none" ${img ? `poster="${esc(img)}"` : ""} src="${esc(src)}" onerror="this.closest('.vcard').classList.add('verr')"></video>` : "";
    const out = web ? `<a class="vout" href="${esc(web)}" target="_blank" rel="noopener">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}<span>▶ Watch on ESPN</span></a>` : "";
    return `<div class="card vcard${src ? "" : " verr"}">${media}${out}<div class="vt"><b>${esc(x.t)}</b><span>${esc(mmss(x.dur))}${x.dur ? link : link.replace(" · ", "")}</span></div></div>`; };
  return `<div class="vgrid">${v.map(card).join("")}</div><p class="note">Video from ESPN.</p>`;
}

/* the NFL's own game highlights on YouTube: the Sideline service watches the NFL channel and matches
   each "Game Highlights" video to its game; the app plays it in YouTube's embedded player */
const loadYT = () => cached("yt", 10 * 60e3, () => getJSON(PUSH_URL + "/hl", 6000));
function ytFor(g) {
  const m = peek("yt");
  if (!m && D.live && !D.past && PUSH_URL && !ytFor.asked) {
    ytFor.asked = true;
    loadYT().then(map => { const sh = $("#sheet"), id = sh.dataset.game; if (map && id && map[id] && !sh.hidden) { if ([...sh.querySelectorAll("video")].some(v => !v.paused)) return; const tp = sh.scrollTop; S.keepTabs = true; try { openGame(id); } finally { S.keepTabs = false; } sh.scrollTop = tp; } })
      .catch(() => { ytFor.asked = false; });
  }
  return m && m[g.id] && /^[\w-]{6,20}$/.test(m[g.id].v) ? m[g.id] : null;
}
// The NFL doesn't allow its game highlights to play inside other apps (YouTube shows "Video unavailable"),
// so the video is a thumbnail that opens it in the YouTube app
const ytHTML = y => { const url = `https://www.youtube.com/watch?v=${esc(y.v)}`, title = (y.t || "Game highlights").replace(/\s*\|.*$/, "");
  return `<a class="card vcard ytcard" href="${url}" target="_blank" rel="noopener" aria-label="Watch ${esc(title)} on YouTube"><div class="ytwrap"><img src="https://i.ytimg.com/vi/${esc(y.v)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><span class="ytplay" aria-hidden="true"></span></div>
  <div class="vt"><b>${esc(title)}</b><span>The NFL on YouTube · opens in the YouTube app</span></div></a>`; };
/* the Highlights tab is always there: the NFL's video (opens in YouTube) with ESPN's clips (play here)
   below it, and otherwise a reason and a YouTube search */
function highlightsTab(g, sm) {
  const y = ytFor(g), v = gameClips(g, sm);
  if (y) return ytHTML(y) + (v.length ? `<h2 class="sect-h">More clips from ESPN</h2>` + highlightsHTML(v) : "");
  if (v.length) return highlightsHTML(v);
  const A = D.teams[g.away.id] || {}, H = D.teams[g.home.id] || {}, w = D.weeks.find(x => (x.games || []).some(y => y.id === g.id));
  const q = encodeURIComponent(`${A.full || g.away.abbr} vs ${H.full || g.home.abbr} ${w ? w.label : ""} ${D.season} highlights`);
  const yt = `<a class="cal" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Find this game's highlights on YouTube ›</a>`;
  if (g.state === "pre") return `<p class="empty">Highlights show up here once the game starts.</p>`;
  if (!gameClips.none[g.id] && D.live && !D.past) return `${spinner(`Looking for highlights…`)}`;
  // just finished: the video is probably on its way; days later it simply isn't in the feed
  const fresh = g.state === "in" || (g.date && Date.now() - new Date(g.date).getTime() < 12 * 3600e3);
  return fresh ? `<div class="card"><h3>No highlights here yet</h3><p class="pmeta">The NFL's highlight video usually posts an hour or two after the final whistle.</p>${yt}</div>`
    : `<div class="card"><h3>No highlights in the app</h3><p class="pmeta">ESPN's feed doesn't have video for this game.</p>${yt}</div>`;
}
