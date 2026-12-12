import { readFileSync } from "node:fs";
import { setData } from "../public/static/js/lib.js";
import { tradesHtml, perfHtml, statsBody, profileBody } from "../public/static/js/views.js";
import { perfRows } from "../public/static/js/stats.js";

const D = JSON.parse(readFileSync(process.argv[2], "utf8"));
setData(JSON.parse(readFileSync("public/static/data/names.json", "utf8")), JSON.parse(readFileSync("public/static/data/units.json", "utf8")));
const games = D.games;
for (const g of games) for (const p of g.meta.players) p.won = g.winner === null ? null : p.team === g.winner;
let bad = 0, ok = 0;
function cmp(label, js, py) {
  py = py.replace(/\/dow4\/replays\//g, "/").replace(/(<script type="application\/json"[^>]*>)([^<]*)/g, (m, a, b) => a + b.replace(/(\d)\.0(?=[,}\]])/g, "$1"));
  if (js === py) { ok++; return; }
  bad++;
  let i = 0;
  while (i < js.length && js[i] === py[i]) i++;
  console.log(`FAIL ${label} at ${i}\n  js: ${JSON.stringify(js.slice(Math.max(0, i - 80), i + 120))}\n  py: ${JSON.stringify(py.slice(Math.max(0, i - 80), i + 120))}`);
}
const prow = perfRows(games);
for (const g of games) {
  cmp("trades " + g.id, tradesHtml(g.meta), D.trades[g.id]);
  cmp("perf " + g.id, perfHtml(g.meta, g.id, prow), D.perf[g.id]);
}
for (const [k, html] of Object.entries(D.stats)) {
  const [patch, mode] = k.split("|");
  cmp("stats " + k, statsBody(games, patch, mode, D.newest), html);
}
for (const p of D.profiles) cmp(`profile ${p.cfg.title} f=${p.f}`, profileBody(games, p.cfg, p.f), p.html);
console.log(`${ok} match, ${bad} differ`);
process.exit(bad ? 1 : 0);
