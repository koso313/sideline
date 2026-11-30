/* =====================================================================
   GAME DAY: every live game as a compact tile, the most exciting first.
   Replaces the old wide-screen Dual view. On the open Duo the right screen
   follows the most exciting game until you tap one to follow yourself.
   ===================================================================== */
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const gdChip = w => `<button class="chip gdchip" data-act="gameday" aria-pressed="${!!S.gameday}">${w.games.some(g => g.state === "in") ? '<i class="dot"></i>' : ""}Game Day</button>`;
function gameDayAvail(w) { return !!(w && w.games && D.live && !D.past && w.games.some(g => g.state === "in" || (sameDay(g.date, Date.now()) && g.state !== "post"))); }
function gameClock(g) {
  const d = String(g.detail || ""), m = d.match(/(\d+):(\d+)/), secs = m ? +m[1] * 60 + +m[2] : 900;
  const per = /OT/i.test(d) ? 5 : /half/i.test(d) ? 2.5 : /^end of 1st/i.test(d) ? 1.99 : /^end of 2nd/i.test(d) ? 2.5 : /^end of 3rd/i.test(d) ? 3.99 : /^end of 4th/i.test(d) ? 4.99 : +((d.match(/^(\d)(st|nd|rd|th)/) || [])[1] || 0);
  return { per, secs };
}
/* how worth watching a live game is right now, plus the tags that say why */
function excitement(g) {
  if (g.state !== "in" || spoilOn(g)) return { s: g.state === "in" ? 1 : 0, tags: [] };
  const { per, secs } = gameClock(g), diff = Math.abs((+g.home.score || 0) - (+g.away.score || 0)), tags = [];
  let s = 5;
  if (per >= 5) { s += 60; tags.push("Overtime"); }
  else if (per >= 4 && diff <= 8) { s += 40 + (1 - Math.min(secs, 900) / 900) * 30; tags.push(secs <= 120 ? "Final minutes" : "One-score 4th"); }
  else if (per >= 3 && diff <= 8) s += 15;
  if (diff <= 3) s += 8;
  if (g.redzone) { s += 25; tags.push("Red zone"); }
  if (isMine(g.home.id) || isMine(g.away.id)) s += 6;
  return { s, tags };
}
function gdTile(g, big) {
  const hide = spoilOn(g), ex = excitement(g), live = g.state === "in", post = g.state === "post";
  const row = (t, o) => `<div class="gdr${post && !hide && !t.winner && o.winner ? " lost" : ""}">${logo(t.id)}<b>${esc(t.abbr)}</b>${isMine(t.id) ? '<span class="mystar">★</span>' : ""}${live && g.poss === t.id && !hide ? '<i class="gdposs" aria-label="has the ball"></i>' : ""}<span class="num">${g.state === "pre" || hide ? "" : esc(t.score)}</span></div>`;
  const meta = hide ? "Score hidden" : live ? `${esc(g.detail)}${g.down ? ` · ${esc(g.down)}` : ""}` : g.state === "pre" ? `${esc(fmtTime(g.date))}${g.tv ? " · " + esc(g.tv) : ""}` : esc(g.detail);
  const field = big && live && !hide ? fieldSVG(g, D.summaries[g.id]) : "";
  return `<button class="gdt${big ? " big" : ""}${ex.tags.length ? " hot" : ""}${S.sel === g.id && wide() ? " sel" : ""}" data-game="${esc(g.id)}" data-gd="1">${ex.tags.length ? `<span class="gdtags">${ex.tags.map(t => `<em>${esc(t)}</em>`).join("")}</span>` : ""}${row(g.away, g.home)}${row(g.home, g.away)}<span class="gdm${live ? " gdlive" : ""}">${meta}</span>${field}</button>`;
}
function gameDayHTML(w) {
  const gs = w.games || [], live = gs.filter(g => g.state === "in").sort((a, b) => excitement(b).s - excitement(a).s);
  const later = gs.filter(g => g.state === "pre" && sameDay(g.date, Date.now())).sort((a, b) => a.date < b.date ? -1 : 1);
  const done = gs.filter(g => g.state === "post" && sameDay(g.date, Date.now()));
  // the open Duo: the right screen follows the hottest game unless you picked one
  if (wide() && live.length) { if (!S.gdPin || !live.some(g => g.id === S.gdPin)) { S.gdPin = null; S.sel = live[0].id; } }
  const follow = wide() && live.length ? `<div class="gdfollow">${S.gdPin ? `Following your pick · <button class="linkbtn" data-act="gdauto">Follow the best game</button>` : "Right screen follows the most exciting game. Tap any game to follow it instead."}</div>` : "";
  const sect = (t, list, big) => list.length ? `<h2 class="sect-h">${t}</h2><div class="gdgrid">${list.map((g, i) => gdTile(g, big && i === 0 && !wide())).join("")}</div>` : "";
  const h = (live.length ? sect(`Live now · ${live.length}`, live, true) : `<p class="empty">No games on right now.${later.length ? ` Next kickoff ${esc(fmtTime(later[0].date))}.` : ""}</p>`) + sect("Later today", later) + sect("Final today", done);
  return follow + h + `<p class="note">Most exciting first: overtime, close games late, then the red zone.</p>`;
}
// tapping a Game Day tile on the open Duo pins that game to the right screen
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest('[data-gd="1"]'); if (b && wide()) S.gdPin = b.dataset.game; }, true);
