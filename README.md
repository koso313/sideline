# Sideline

A personal NFL scoreboard: scores, box scores, standings, stat leaders and news, laid out for phones (including foldables).

Unofficial and non-commercial. Scores, stats, logos, player photos and stories are loaded live from ESPN in your browser; none of them are stored in this repository. Not affiliated with, endorsed by, or sponsored by the NFL, its teams, or ESPN. Team names and logos are trademarks of their respective owners.

Team ratings also use a weekly summary of snap counts and EPA from nflverse (github.com/nflverse, CC BY 4.0; snap counts originate from Pro Football Reference), built by the GitHub Action in .github/workflows into data/nflverse.json. The app works without it.

## Working on it

The app is built from `src/` (`shell.html`, `css/app.css`, `js/NN-*.js` in load order, `sw.js`). Run `python3 tools/build.py` to regenerate `index.html`, and `node tests/smoke.mjs` to test it against live data. A daily GitHub Action runs the same checks and opens an issue if anything breaks.
