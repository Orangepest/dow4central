import { setData, expandLite, newestVersion } from "./lib.js";
import { tradesHtml, perfHtml, statsBody, profileBody } from "./views.js";
import { perfRows } from "./stats.js";

const $ = (s) => document.querySelector(s);
let dataP = null, gamesP = null;

function loadData() {
  if (!dataP) {
    dataP = Promise.all(["/static/data/names.json", "/static/data/units.json"].map((p) => fetch(p).then((r) => r.json())))
      .then(([n, u]) => setData(n, u));
  }
  return dataP;
}

async function getPart(i) {
  const r = await fetch("/api/games?part=" + i);
  if (!r.ok) throw new Error("games " + r.status);
  return [r.headers.get("X-Parts"), await r.json()];
}

function loadGames() {
  if (!gamesP) {
    gamesP = (async () => {
      const [parts, first] = await getPart(0);
      const n = Math.max(1, Number(parts) || 1);
      const rest = await Promise.all(Array.from({ length: n - 1 }, (_, i) => getPart(i + 1).then((x) => x[1])));
      return [first, ...rest].flat().map((g) => {
        const meta = expandLite(g.lite);
        for (const p of meta.players) p.won = g.winner === null ? null : p.team === g.winner;
        return { id: g.id, meta, played: g.played, map: g.map, version: g.version, winner: g.winner, duration: g.duration || 0 };
      });
    })();
  }
  return gamesP;
}

function fail(el, what) {
  el.classList.remove("loading");
  el.innerHTML = `<p class="empty">Couldn't load ${what}. Reload the page to try again.</p>`;
}

async function stats(el) {
  try {
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const nv = newestVersion(games.map((g) => g.version));
    el.innerHTML = statsBody(games, el.dataset.patch || "", el.dataset.mode || "", nv);
    el.classList.remove("loading");
  } catch (e) {
    console.error(e);
    fail(el, "the stats");
  }
}

async function profile(el) {
  try {
    const cfg = JSON.parse($("#profilecfg").textContent);
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const f = new URLSearchParams(location.search).get("f") || "";
    el.innerHTML = profileBody(games, cfg, f);
    el.classList.remove("loading");
  } catch (e) {
    console.error(e);
    fail(el, "this profile");
  }
}

async function perf(el) {
  try {
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const g = games.find((x) => x.id === el.dataset.rid);
    if (g) el.outerHTML = perfHtml(g.meta, g.id, perfRows(games)) || "";
  } catch (e) {
    console.error(e);
  }
}

async function trades(el) {
  try {
    const [, meta] = await Promise.all([loadData(), fetch("/api/replays/" + encodeURIComponent(el.dataset.rid)).then((r) => r.json())]);
    el.outerHTML = tradesHtml(meta) || "";
  } catch (e) {
    console.error(e);
  }
}

const prof = $("#profile");
if (prof) {
  await profile(prof);
  await import("./app.js");
} else {
  import("./app.js");
  const st = $("#statsroot");
  if (st) stats(st);
  const ps = $("#perfsec");
  if (ps) perf(ps);
  const ts = $("#tradesec");
  if (ts) trades(ts);
  if ($(".uploader")) import("./upload.js");
}
