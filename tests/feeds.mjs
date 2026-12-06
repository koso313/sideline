// Checks every ESPN feed Sideline depends on, and that each still has the shape the app reads.
// Usage: node tests/feeds.mjs   (writes tests/report-feeds.md; exits 1 if a required feed broke)
import { writeFileSync } from "node:fs";

const UA = { "user-agent": "sideline-health-check" };
const API = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const WAPI = "https://site.web.api.espn.com/apis/common/v3/sports/football/nfl";
const CORE = "https://sports.core.api.espn.com/v2/sports/football/leagues/nfl";
const get = async url => { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };

const sb = await get(`${API}/scoreboard`).catch(e => ({ error: e.message }));
const season = sb.season?.year || new Date().getFullYear();
const ev = sb.events?.[0]?.id;
const checks = [
  ["Scoreboard (scores, weeks)", `${API}/scoreboard`, d => d.events && d.leagues?.[0]?.calendar],
  ["Teams", `${API}/teams`, d => d.sports?.[0]?.leagues?.[0]?.teams?.length >= 32],
  ["Standings", `https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3&season=${season}`, d => d.children?.length === 2],
  ["Stat leaders", `https://site.api.espn.com/apis/site/v3/sports/football/nfl/leaders?season=${season}&seasontype=2`, d => (d.leaders?.categories || d.categories)?.length],
  ["News", `${API}/news?limit=5`, d => d.articles?.length],
  ["Team news", `${API}/news?team=26&limit=5`, d => d.articles?.length],
  ["Game summary (box scores, plays)", ev ? `${API}/summary?event=${ev}` : null, d => d.header?.competitions],
  ["Team schedule", `${API}/teams/26/schedule?season=${season}`, d => d.events?.length],
  ["Team roster (salaries, injuries)", `${API}/teams/26/roster`, d => d.athletes?.length],
  ["League injury feed", `${API}/injuries`, d => d.injuries?.length >= 25],
  ["ESPN FPI (power index)", `https://site.api.espn.com/apis/fitt/v3/sports/football/nfl/powerindex?season=${season}`, d => d.teams?.length >= 30 && ["fpi", "epaoffense", "epadefense", "epaspecialteams"].every(n => (d.categories?.[0]?.names || []).includes(n))],
  ["Team stats", `${WAPI}/statistics/byteam?region=us&lang=en&contentorigin=espn&season=${season}&seasontype=2`, d => d.teams?.length >= 32],
  ["Player stats", `${WAPI}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=1&limit=20&category=offense:passing&sort=passing.passingAttempts:desc&season=${season}&seasontype=2`, d => d.athletes?.length && d.categories?.length],
  ["Player search", `https://site.web.api.espn.com/apis/common/v3/search?query=allen&limit=5&mode=prefix&type=player&sport=football&league=nfl`, d => d.items?.length],
  ["Player page", `${WAPI}/athletes/3139477`, d => d.athlete?.displayName],
  ["Player game log", `${WAPI}/athletes/3139477/gamelog`, d => d.seasonTypes || d.events],
  ["Depth chart", `${CORE}/seasons/${season}/teams/26/depthcharts`, d => d.items?.length],
  ["Kickoff weather: place lookup (optional, Open-Meteo)", `https://geocoding-api.open-meteo.com/v1/search?name=Green%20Bay&count=5&language=en&format=json`, d => d.results?.some(r => r.country_code === "US" && r.admin1 === "Wisconsin"), true],
  ["Kickoff weather: forecast (optional, Open-Meteo)", `https://api.open-meteo.com/v1/forecast?latitude=44.5&longitude=-88&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=GMT&forecast_days=16`, d => d.hourly?.time?.length >= 300 && ["temperature_2m", "precipitation_probability", "wind_speed_10m", "wind_gusts_10m", "weather_code"].every(k => d.hourly[k]?.length === d.hourly.time.length), true],
  ["nflverse snap counts (optional)", `https://raw.githubusercontent.com/koso313/sideline/main/data/nflverse.json`, d => d.teams && Object.keys(d.teams).length >= 30, true]
];

const rows = [];
let broken = 0;
for (const [name, url, ok, optional] of checks) {
  if (!url) { rows.push([name, "skipped", "no game on the scoreboard"]); continue; }
  try {
    const d = await get(url);
    if (ok(d)) rows.push([name, "ok", ""]);
    else { rows.push([name, optional ? "warning" : "BROKEN", "unexpected shape"]); if (!optional) broken++; }
  } catch (e) { rows.push([name, optional ? "warning" : "BROKEN", e.message]); if (!optional) broken++; }
}
// Sideline's own notification service: the calendar feed it serves to the iPhone Calendar
try {
  const r = await fetch("https://sideline-push.sl-97dcf8aa.workers.dev/cal/26.ics", { headers: UA }), t = r.ok ? await r.text() : "";
  const n = (t.match(/BEGIN:VEVENT/g) || []).length;
  rows.push(["Calendar feed (Sideline notification service)", /^BEGIN:VCALENDAR/.test(t) && n >= 17 ? "ok" : "warning", r.ok ? `${n} games` : `HTTP ${r.status}`]);
} catch (e) { rows.push(["Calendar feed (Sideline notification service)", "warning", e.message]); }
const md = `### ESPN feeds\n\n| Feed | Status | Note |\n|---|---|---|\n${rows.map(r => `| ${r.join(" | ")} |`).join("\n")}\n`;
writeFileSync(new URL("./report-feeds.md", import.meta.url), md);
console.log(md);
process.exit(broken ? 1 : 0);
