import { setData, expandLite, newestVersion, TPS, display, mmss, h } from "./lib.js";
import { tradesParts, rosterFill, boFill, perfHtml, statsBody, profileBody } from "./views.js?4";
import { perfRows } from "./stats.js";
import { h2hHtml } from "./h2h.js";
import { playerCardHtml } from "./card.js";

const $ = (s) => document.querySelector(s);

for (const el of document.querySelectorAll("ins.adsbygoogle:not([data-adsbygoogle-status])")) {
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch (e) {
    console.warn(e);
  }
}
let dataP = null, gamesP = null;

function loadData() {
  if (!dataP) {
    dataP = Promise.all(["/static/data/names.json", "/static/data/units.json", "/static/data/icons.json?1"].map((p) => fetch(p).then((r) => r.json())))
      .then(([n, u, i]) => setData(n, u, i));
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
  if (el.dataset.ready) return;
  try {
    const [, games] = await Promise.all([loadData(), loadGames()]);
    if (!games.length) {
      el.innerHTML = '<div class="stats"><div class="head band a-stats"><span class="artbox"><img class="art" src="/static/img/ladder-hero.webp" alt="" width="1100" height="541"></span><h1>Dawn of War 4 stats</h1><p class="lede">No games yet on this patch. Faction win rates, matchups, openings and unit picks appear here as replays are uploaded.</p><a class="btn" href="/upload">Upload replays</a></div></div>';
      el.classList.remove("loading");
      return;
    }
    const nv = newestVersion(games.map((g) => g.version));
    el.innerHTML = statsBody(games, el.dataset.patch || "", el.dataset.mode || "", nv);
    if (games.length < 50) {
      const hd = el.querySelector(".head");
      if (hd) hd.insertAdjacentHTML("afterend", `<p class="early"><b>Early numbers from ${games.length} game${games.length === 1 ? "" : "s"}.</b> With this few games, one result can swing a percentage a lot. Treat them as a first look, not a verdict.</p>`);
    }
    el.classList.remove("loading");
  } catch (e) {
    console.error(e);
    fail(el, "the stats");
  }
}

async function unitGames(el) {
  try {
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const want = display(el.dataset.ident);
    const f = el.dataset.faction;
    let n = 0, built = 0, wb = 0, rb = 0, wn = 0, rn = 0, count = 0;
    const firsts = [], recent = [];
    for (const g of games) {
      if ((g.duration || 0) < 240) continue;
      for (const p of g.meta.players) {
        if (p.faction !== f || p.name === "AI Player") continue;
        n++;
        const ev = p.events.filter((e) => e[1] === "unit" && display(e[2]) === want);
        if (ev.length) {
          built++;
          count += ev.length;
          firsts.push(ev[0][0] / TPS);
          if (p.won !== null) { rb++; if (p.won) wb++; }
          if (recent.length < 6) recent.push([g, p]);
        } else if (p.won !== null) { rn++; if (p.won) wn++; }
      }
    }
    if (!n) { el.remove(); return; }
    firsts.sort((a, b) => a - b);
    const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "–";
    const med = firsts.length ? mmss(Math.round(firsts[firsts.length >> 1])) : "–";
    const rows = [
      ["Built in", `${built} of ${n} games as this faction (${pct(built, n)})`],
      built ? ["Squads per game", (count / built).toFixed(1)] : null,
      built ? ["Usual first one", `${med} in`] : null,
      rb ? ["Win rate when built", `${pct(wb, rb)} <span class="mute">(${rb} games)</span>`] : null,
      rn ? ["Win rate without it", `${pct(wn, rn)} <span class="mute">(${rn} games)</span>`] : null,
    ].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
    const list = recent.map(([g, p]) => `<li><a href="/r/${encodeURIComponent(g.id)}">${h(g.map)}</a> <span class="mute">${h(p.name)}, ${mmss(g.duration)}</span></li>`).join("");
    el.innerHTML = `<h2>In shared games</h2><p class="mute small">From ${n} player-game${n === 1 ? "" : "s"} uploaded to the site, 4 minutes or longer. Win rates with few games swing a lot.</p><div class="ugrid"><dl class="ustats">${rows}</dl>${list ? `<div><h3>Games with it</h3><ul class="ugames">${list}</ul></div>` : ""}</div>`;
  } catch (e) {
    console.error(e);
    el.remove();
  }
}

async function profile(el) {
  try {
    const cfg = JSON.parse($("#profilecfg").textContent);
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const f = new URLSearchParams(location.search).get("f") || "";
    if (cfg.nohead && !cfg.keys.length) {
      el.innerHTML = "";
    } else {
      cfg.card = f ? "" : playerCardHtml(games, cfg.keys);
      el.innerHTML = profileBody(games, cfg, f) + h2hHtml(games, cfg.keys);
    }
    el.classList.remove("loading");
  } catch (e) {
    console.error(e);
    fail(el, "this profile");
  }
}

function pane(name, html) {
  const p = document.querySelector(`.dtabs [data-pane="${name}"]`);
  const t = document.querySelector(`.dtabs [data-tab="${name}"]`);
  if (!p || !t) return;
  p.classList.remove("loading");
  if (html) {
    p.innerHTML = html;
    t.hidden = false;
  } else {
    p.innerHTML = "";
    t.hidden = true;
    if (t.getAttribute("aria-selected") === "true") {
      const next = document.querySelector(".dtabs [data-tab]:not([hidden])");
      if (next) next.click();
    }
  }
}

async function perf(el) {
  try {
    const [, games] = await Promise.all([loadData(), loadGames()]);
    const g = games.find((x) => x.id === el.dataset.rid);
    pane("perf", g ? perfHtml(g.meta, g.id, perfRows(games)) : "");
  } catch (e) {
    console.error(e);
    pane("perf", "");
  }
}

async function trades(el) {
  try {
    const [, meta] = await Promise.all([loadData(), fetch("/api/replays/" + encodeURIComponent(el.dataset.rid)).then((r) => r.json())]);
    const parts = tradesParts(meta);
    pane("trades", parts ? parts.trades : "");
    pane("squads", parts ? parts.squads : "");
    pane("matrix", parts ? parts.matrix : "");
    boFill(document.querySelector(".orders"), parts ? parts.summ : null);
    if (parts && parts.summ) {
      rosterFill(document.querySelector(".roster"), parts.summ);
      const conv = (m) => Object.fromEntries([...m.entries()].map(([k, v]) => [k, v.map(([t, x]) => [t / TPS, x])]));
      const detail = { curve: conv(parts.summ.curve), lcurve: conv(parts.summ.lcurve) };
      window.__drKills = detail;
      document.dispatchEvent(new CustomEvent("dr:kills", { detail }));
    }
    else {
      for (const x of document.querySelectorAll(".roster .rk")) x.remove();
      for (const x of document.querySelectorAll(".roster .rdet")) x.innerHTML = '<p class="mute">This replay has no kill log, so there are no per-unit combat numbers.</p>';
    }
  } catch (e) {
    console.error(e);
    for (const n of ["trades", "squads", "matrix"]) pane(n, "");
    boFill(document.querySelector(".orders"), null);
  }
}

function tabs() {
  const box = document.querySelector(".dtabs");
  if (!box) return;
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    for (const t of box.querySelectorAll("[data-tab]")) t.setAttribute("aria-selected", String(t === b));
    for (const p of box.querySelectorAll("[data-pane]")) p.hidden = p.dataset.pane !== b.dataset.tab;
    if (e.isTrusted) history.replaceState(null, "", "#tab-" + b.dataset.tab);
  });
  const want = location.hash.startsWith("#tab-") ? box.querySelector(`[data-tab="${CSS.escape(location.hash.slice(5))}"]`) : null;
  if (want) {
    want.click();
    box.scrollIntoView();
  }
}

const prof = $("#profile");
if (prof) {
  await profile(prof);
  await import("./app.js?4");
} else {
  import("./app.js?4");
  const st = $("#statsroot");
  if (st) stats(st);
  const ug = $("#unitgames");
  if (ug) unitGames(ug);
  tabs();
  const ps = $("#perfsec");
  if (ps) perf(ps);
  const ts = $("#tradesec");
  if (ts) trades(ts);
  if ($(".uploader")) import("./upload.js?2");
  if ($("form.logup")) import("./logs.js?1");
}

function openHash() {
  const id = location.hash.slice(1);
  if (!/^(logs|report)$/.test(id)) return;
  const d = document.getElementById(id);
  if (d) d.open = true;
}
openHash();
window.addEventListener("hashchange", openHash);
