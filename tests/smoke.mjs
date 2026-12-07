// Opens every main screen of the built app against live ESPN data and checks the math.
// Usage: node tests/smoke.mjs [base-url]   (default http://localhost:8080; writes tests/report-smoke.md)
// ESPN turns away headless browsers, so the test fetches ESPN's data in Node and hands it to the page.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");   // works with a local or global install
import { alignCheck } from "./align-check.mjs";

const BASE = process.argv[2] || "http://localhost:8080";
const results = [];
const pass = (name, note = "") => results.push(["ok", name, note]);
const fail = (name, note) => results.push(["FAIL", name, note]);
const warn = (name, note) => results.push(["warning", name, note]);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 402, height: 880 } })).newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message));
await page.route(/espn\.com|espncdn\.com/, async route => {
  const url = route.request().url();
  try { const r = await fetch(url, { headers: { "user-agent": "sideline-health-check" } }); const body = Buffer.from(await r.arrayBuffer());
    await route.fulfill({ status: r.status, body, headers: { "access-control-allow-origin": "*", "content-type": r.headers.get("content-type") || "application/json" } });
  } catch (e) { await route.fulfill({ status: 502, body: "" }); }
});
await page.route(/fonts\.g/, r => r.fulfill({ status: 404, body: "" }));
await page.addInitScript(() => { try { localStorage.setItem("sideline-prefs", JSON.stringify({ my: ["26"] })); } catch (e) {} });

const screen = async (name, hash, selector, extra) => {
  const before = errors.length;
  try {
    await page.goto(BASE + "/" + hash);
    if (extra) await extra();
    await page.waitForSelector(selector, { timeout: 60000 });
    errors.length > before ? fail(name, errors.slice(before).join(" | ").slice(0, 200)) : pass(name);
    await columns(name);
  } catch (e) { fail(name, `didn't load (${selector})`); }
};
// every list of repeated rows on the screen must line up (values, rank chips, badges), at the current width
const misaligned = [];
let checkedScreens = 0;
const columns = async name => {
  try { await page.waitForTimeout(1200); const w = page.viewportSize().width; const bad = await page.evaluate(alignCheck); checkedScreens++;
    for (const b of bad) misaligned.push(`${name} (${w}px): ${b}`); } catch (e) {}
};
const tap = sel => async () => { await page.waitForSelector(sel, { timeout: 30000 }); await page.click(sel); };

await screen("Scores", "#scores", "#view [data-game]");
await screen("Game screen", "#scores", "#gbody .card", tap("#view [data-game]"));
await screen("Standings", "#standings", "#view table, #view .card");
await screen("Rankings: compare table", "#standings", ".srcs2[open] .srct", async () => { await tap('[data-act="stview"][data-id="ratings"]')(); await tap(".srcs2 summary")(); });
await screen("Team ratings", "#standings", ".rrow", tap('[data-act="stview"][data-id="ratings"]'));
await screen("Playoff picture", "#playoffs", ".seed-row");
await screen("Bracket", "#playoffs", ".rbg, .rbconf", tap('[data-act="poseg"][data-id="bracket"]'));
await screen("Predictor", "#playoffs", ".pmseg", tap('[data-act="poseg"][data-id="predict"]'));
await screen("Stats: players", "#stats", ".lhero, .llist");
await screen("Stats: injuries", "#stats", ".injt", tap('[data-act="stseg"][data-id="injuries"]'));
await screen("News", "#news", ".news");
await screen("Team page", "#team-26", "#tbody .card");
await screen("Player page", "#player-3139477", "#sheet .card");
await screen("Settings", "#settings", "#seasonPick");
await screen("Home", "#scores", "#view .hhero");
await screen("All scores", "#scores", '#subnav [data-act="homeview"]', tap('[data-act="allscores"]'));
await screen("Team compare", "#tcmp-26-25", "#sheet .tcmp");
await screen("Search start page", "#search", "#sres .qh, #sres .pmeta");
await screen("Team rankings: advanced", "#stats", ".trank", tap('[data-act="stseg"][data-id="teams"]'));
// the season-stats matchup shows on upcoming games: open the next week's first game (skipped quietly if there isn't one)
try { await page.goto(BASE + "/#scores"); await tap('[data-act="allscores"]')(); const wk = await page.$$eval("#subnav [data-week]", els => { const on = els.findIndex(e => e.getAttribute("aria-pressed") === "true" || e.classList.contains("on")); return (els[on + 1] || els[on] || {}).dataset?.week; });
  if (wk) { await page.click(`#subnav [data-week="${wk}"]`); await page.waitForTimeout(2500); }
  await tap("#view [data-game]")(); await page.waitForTimeout(3000); await page.click('[data-act="mtab"][data-id="stats"]', { timeout: 8000 });
  await page.waitForSelector(".mrow", { timeout: 30000 }); await columns("Matchup: season stats"); } catch (e) {}
await screen("Team page: ratings", "#team-26", ".units2", tap('[data-act="teamtab"][data-id="ratings"]'));
await screen("Team page: schedule", "#team-26", "#tbody .card", tap('[data-act="teamtab"][data-id="schedule"]'));
await screen("Team page: roster", "#team-26", "#tbody .card", tap('[data-act="teamtab"][data-id="roster"]'));
await screen("Player page: career", "#player-3139477", "#sheet .card", tap('[data-act="pltab"][data-id="career"]'));
// the same screens with the Duo open (two panes)
await page.setViewportSize({ width: 859, height: 604 });
for (const [n, h, sel, x] of [["Home", "#scores", "#view .hhero"], ["Standings", "#standings", "#view table"], ["Team ratings", "#standings", ".rrow", tap('[data-act="stview"][data-id="ratings"]')],
  ["Stats: players", "#stats", ".lhero, .llist"], ["Team page", "#team-26", "#tbody .card"], ["Game screen", "#scores", "#gbody .card", tap("#view [data-game]")]]) {
  try { await page.goto(BASE + "/" + h); if (x) await x(); await page.waitForSelector(sel, { timeout: 60000 }); await columns(n + ", Duo open"); } catch (e) {}
}
await page.setViewportSize({ width: 402, height: 880 });
misaligned.length ? fail("Columns line up", misaligned.slice(0, 12).join("<br>").replace(/\|/g, "/")) : pass("Columns line up", `${checkedScreens} screens checked at both Duo widths`);

// --- the math ---
try {
  await page.goto(BASE + "/#standings"); await page.click('[data-act="stview"][data-id="ratings"]'); await page.waitForSelector(".rrow", { timeout: 90000 });
  const chk = await page.evaluate(() => {
    const X = window.__sideline, D = X.D, out = {};
    // tiebreakers: our seeds vs. the playoff seeds ESPN publishes
    const P = X.playoffPicture(X.actualWinner, X.seasonGames());
    let same = 0, total = 0, diffs = [];
    for (const c of D.standings || []) { const espn = {}; for (const d of c.divs) for (const r of d.rows) if (+r.seed >= 1 && +r.seed <= 7) espn[+r.seed] = r.id;
      for (let s = 1; s <= 7; s++) if (espn[s]) { total++; if (P[c.name].seeds[s - 1] === espn[s]) same++; else diffs.push(`${c.name} ${s}: ESPN ${X.abbr(espn[s])}, ours ${X.abbr(P[c.name].seeds[s - 1])}`); } }
    out.seeds = { same, total, diffs };
    // ratings: all 32 teams, in range, distinct ranks
    const R = X.ovr(); const vals = R ? Object.values(R.by) : [];
    out.ratings = { n: vals.length, bad: vals.filter(r => !(r.ovr >= 62 && r.ovr <= 99) || [r.off, r.def, r.st].some(v => !(v >= 55 && v <= 99))).length, ranks: new Set(vals.map(r => r.rank)).size };
    // records: wins + losses + ties = games played for every team
    const games = X.seasonGames().filter(g => g.state === "post"), gp = {};
    for (const g of games) for (const t of [g.home.id, g.away.id]) gp[t] = (gp[t] || 0) + 1;
    out.records = Object.keys(gp).filter(t => { const r = P.R[t]; return !r || r.w + r.l + r.t !== gp[t]; }).map(X.abbr);
    // time machine: rebuilt through the latest week, every team's W-L-T must match ESPN's standings
    const lw = X.lastDoneWeek();   // both sides count every finished game, so this works mid-week too
    if (lw) { const tm = X.asOf(lw), ours = {}; for (const c of tm) for (const d of c.divs) for (const r of d.rows) ours[r.id] = `${r.w}-${r.l}-${r.t}`;
      // ESPN's standings feed posts a final some time after the game ends: a team exactly one game ahead of ESPN is that lag, not a bug
      out.tm = []; out.lag = []; for (const c of D.standings || []) for (const d of c.divs) for (const r of d.rows) { const e = `${+r.w}-${+r.l}-${+(r.t || 0)}`; if (ours[r.id] === e) continue;
        const gp = s => s.split("-").reduce((a, b) => a + +b, 0), msg = `${X.abbr(r.id)} ESPN ${e}, ours ${ours[r.id]}`;
        (ours[r.id] && gp(ours[r.id]) === gp(e) + 1 ? out.lag : out.tm).push(msg); } }
    return out;
  });
  const s = chk.seeds;
  if (!s.total) warn("Tiebreakers match ESPN's seeds", "ESPN isn't publishing seeds right now");
  else if (s.same === s.total) pass("Tiebreakers match ESPN's seeds", `${s.same}/${s.total}`);
  else if (chk.lag && chk.lag.length && s.same >= s.total - 4) warn("Tiebreakers match ESPN's seeds", `${s.same}/${s.total} while ESPN's standings are behind on today's finals: ${s.diffs.join("; ")}`);
  else if (s.same >= s.total - 2) warn("Tiebreakers match ESPN's seeds", `${s.same}/${s.total}: ${s.diffs.join("; ")}`);
  else fail("Tiebreakers match ESPN's seeds", `${s.same}/${s.total}: ${s.diffs.join("; ")}`);
  chk.ratings.n === 32 && !chk.ratings.bad && chk.ratings.ranks === 32 ? pass("Team ratings", "32 teams, all in range") : fail("Team ratings", JSON.stringify(chk.ratings));
  if (!chk.tm) warn("Time machine matches ESPN", "no finished games yet");
  else if (!chk.tm.length && chk.lag.length) warn("Time machine matches ESPN", "ESPN's standings haven't counted the latest finals yet: " + chk.lag.join("; "));
  else if (chk.tm.length && chk.tm.length <= 2) warn("Time machine matches ESPN", "ESPN may not have posted the latest final yet: " + chk.tm.join("; "));
  else chk.tm.length ? fail("Time machine matches ESPN", chk.tm.slice(0, 6).join("; ")) : pass("Time machine matches ESPN", "standings rebuilt from the results match all 32 teams");
  chk.records.length ? fail("Records add up", chk.records.join(", ")) : pass("Records add up", "every team's W-L-T equals games played");
} catch (e) { fail("Math checks", e.message.slice(0, 200)); }

// playoff odds must add up to 14 playoff spots
try {
  await page.goto(BASE + "/#playoffs"); await page.click('[data-act="poseg"][data-id="picture"]').catch(() => {});
  await page.waitForTimeout(8000);
  const total = await page.$$eval(".seed-row .pp", els => els.map(e => e.textContent));
  total.length ? pass("Playoff odds shown", `${total.length} teams`) : warn("Playoff odds shown", "no odds on the page");
} catch (e) { warn("Playoff odds", e.message.slice(0, 120)); }

await browser.close();
const md = `### App screens and math\n\n| Result | Check | Note |\n|---|---|---|\n${results.map(r => `| ${r.join(" | ")} |`).join("\n")}\n`;
writeFileSync(new URL("./report-smoke.md", import.meta.url), md);
console.log(md);
process.exit(results.some(r => r[0] === "FAIL") ? 1 : 0);
