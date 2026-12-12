import { pyRound, display, median, cmpVersion } from "./lib.js";
import { MIN_GAME, TIMINGS, gameStats } from "./analysis.js";

export const MIN_RESULT_GAME = 120;
export const MIN_SAMPLE = 5;
export const PERF = [
  ["eopm", "Effective orders/min", 1, "Orders per minute, not counting the same order repeated within a second."],
  ["units_pm", "Squads ordered/min", 1, "Different squads given an order in each minute, averaged: how much of the army is actually being controlled."],
  ["areas_pm", "Map areas/min", 1, "Different 30 m squares squads were sent to in each minute, averaged: how spread out the play is."],
  ["abilities_10", "Abilities per 10 min", 1, "Unit and commander abilities used."],
  ["captures_5", "Capture orders by 5:00", 1, "Orders to capture a point in the first five minutes."],
  ["idle", "Longest pause", -1, "Longest stretch with no orders at all after the first minute, in seconds."],
];
export const AREAS = [
  ["Tempo", ["eopm", "idle"]],
  ["Army control", ["units_pm"]],
  ["Map presence", ["areas_pm", "captures_5"]],
  ["Abilities", ["abilities_10"]],
];

export function perfRows(games) {
  const out = [];
  for (const g of games) {
    if (g.duration < MIN_GAME) continue;
    for (const p of g.meta.players) {
      const pf = p.perf;
      if (pf && (p.orders || 0) >= 30) out.push({ rid: g.id, slot: p.slot, name: p.name, faction: p.faction, perf: pf });
    }
  }
  return out;
}

export function pool(rows, exclude = new Set()) {
  const out = {};
  for (const r of rows) {
    if (exclude.has(r.rid + "|" + r.slot)) continue;
    for (const [k] of PERF) {
      const v = r.perf[k];
      if (v !== null && v !== undefined) (out[k] = out[k] || []).push(v);
    }
  }
  for (const k in out) out[k].sort((a, b) => a - b);
  return out;
}

export function percentile(values, x, direction) {
  if (x === null || x === undefined || !values || values.length < 10) return null;
  let below = 0, same = 0;
  for (const v of values) {
    if (v < x) below++;
    else if (v === x) same++;
  }
  const pct = (100 * (below + same / 2)) / values.length;
  return pyRound(direction > 0 ? pct : 100 - pct);
}

export function opening(p, n = 3) {
  const units = p.events.slice().sort((a, b) => a[0] - b[0]).filter((e) => e[1] === "unit");
  if (units.length < n) return null;
  return units.slice(0, n).map((e) => display(e[2]));
}

export function modeOf(meta) {
  const teams = new Map();
  for (const p of meta.players) teams.set(p.team, (teams.get(p.team) || 0) + 1);
  if (teams.size !== 2) return "other";
  return Math.max(...teams.values()) === 1 ? "1v1" : "team";
}

export function build(games, patch = "", mode = "") {
  const gs = games.filter((g) => g.duration >= 60 && (!patch || g.version === patch) && (!mode || modeOf(g.meta) === mode));
  const fac = new Map(), match = new Map(), maps = new Map(), units = new Map(), opens = new Map(), pf = new Map(), timing = new Map();
  const totalLen = [];
  let known = 0;
  for (const g of gs) {
    const meta = g.meta;
    const players = meta.players;
    if (g.duration >= MIN_RESULT_GAME) totalLen.push(g.duration);
    const hasResult = g.winner !== null && g.winner !== undefined && g.duration >= MIN_RESULT_GAME;
    if (hasResult) known++;
    if (!maps.has(g.map)) maps.set(g.map, { games: 0, lens: [], fac: new Map() });
    const m = maps.get(g.map);
    m.games++;
    m.lens.push(g.duration);
    for (const p of players) {
      if (!fac.has(p.faction)) fac.set(p.faction, { picks: 0, w: 0, l: 0, opm: [] });
      const f = fac.get(p.faction);
      f.picks++;
      if (p.orders) f.opm.push(p.opm);
      if (hasResult) {
        f[p.won ? "w" : "l"]++;
        if (!m.fac.has(p.faction)) m.fac.set(p.faction, [0, 0]);
        m.fac.get(p.faction)[p.won ? 0 : 1]++;
      }
      const active = g.duration >= MIN_GAME && p.events.some((e) => e[1] === "unit");
      if (!active) continue;
      if (!units.has(p.faction)) units.set(p.faction, new Map());
      const u = units.get(p.faction);
      const seen = new Set();
      const built = new Map(), lost = new Map();
      for (const e of p.events) {
        if (e[1] === "unit") { const n = display(e[2]); built.set(n, (built.get(n) || 0) + 1); }
      }
      for (const e of p.events) {
        if (e[1] === "lost") { const n = display(e[2]); lost.set(n, (lost.get(n) || 0) + 1); }
      }
      for (const [name, c] of built) {
        if (!u.has(name)) u.set(name, { built: 0, lost: 0, games: 0, w: 0, l: 0 });
        const row = u.get(name);
        row.built += c;
        row.lost += Math.min(lost.get(name) || 0, c);
        if (!seen.has(name)) {
          row.games++;
          seen.add(name);
          if (hasResult) row[p.won ? "w" : "l"]++;
        }
      }
      const op = opening(p);
      if (op) {
        if (!opens.has(p.faction)) opens.set(p.faction, new Map());
        const om = opens.get(p.faction), key = JSON.stringify(op);
        if (!om.has(key)) om.set(key, { op, games: 0, w: 0, l: 0, rid: g.id });
        const o = om.get(key);
        o.games++;
        if (hasResult) o[p.won ? "w" : "l"]++;
      }
      const st = gameStats(g.id, meta, p.slot, g.played, g.map);
      if (st) {
        if (!timing.has(p.faction)) timing.set(p.faction, {});
        const t = timing.get(p.faction);
        for (const [k] of TIMINGS) (t[k] = t[k] || []).push(st[k]);
        for (const k of ["squads_10", "research_10", "opm"]) (t[k] = t[k] || []).push(st[k]);
      }
      if (p.perf && (p.orders || 0) >= 30) {
        if (!pf.has(p.faction)) pf.set(p.faction, {});
        const q = pf.get(p.faction);
        for (const [k] of PERF) (q[k] = q[k] || []).push(p.perf[k] === undefined ? null : p.perf[k]);
      }
    }
    if (modeOf(meta) === "1v1" && hasResult && players.length === 2) {
      const [a, b] = players;
      for (const [x, y] of [[a, b], [b, a]]) {
        const key = x.faction + "|" + y.faction;
        if (!match.has(key)) match.set(key, [0, 0]);
        match.get(key)[x.won ? 0 : 1]++;
      }
    }
  }
  const versions = [...new Set(games.map((g) => g.version))].sort((a, b) => cmpVersion(b, a));
  return { games: gs.length, known, avg_len: median(totalLen), factions: fac, matchups: match, maps, units, openings: opens, perf: pf, timing, versions };
}
