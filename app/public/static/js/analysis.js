import { TPS, pyRound, display, unitInfo, median, spread, counterMostCommon, mmssRound as mmss, fmtG } from "./lib.js";

export { mmss };
export const STALL_SECONDS = 90;
const STALL_FROM = 120, STALL_UNTIL = 720;
const FIGHT_GAP = 25;
export const MIN_GAME = 300;
export const TIMINGS = [
  ["first_squad", "First squad"],
  ["third_squad", "Third squad"],
  ["first_research", "First research"],
  ["first_point", "First point taken"],
  ["first_strat", "First stratagem"],
];
export const COUNTS = [
  ["squads_10", "Squads by 10:00", 1],
  ["research_10", "Research by 10:00", 1],
  ["points_10", "Points taken by 10:00", 1],
  ["opm", "Orders per minute", 1],
  ["strats_10", "Stratagems per 10 min", 1],
  ["trade", "Resources killed per resource lost", 1],
  ["stall_count", "Production gaps of 1:30+ per game", 1],
];

function cmpTuple(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

const GCACHE = new Map();

export function gameStats(rid, meta, slot, played = null, mapname = null) {
  const key = `${rid}|${slot}|${meta.parser}|${meta.ticks}`;
  if (GCACHE.has(key)) return GCACHE.get(key);
  const players = meta.players;
  const me = players.find((p) => p.slot === slot);
  if (!me) return null;
  const opps = players.filter((p) => p.team !== me.team);
  const dur = meta.duration;
  const observed = (p) => {
    const n = p.events.filter((e) => e[1] === "unit").length;
    return n >= 3 && n >= (dur / 600) * 2;
  };
  const complete = opps.length > 0 && opps.every(observed);
  const ev = me.events.map((e) => [e[0] / TPS, e[1], e[2]]).sort((a, b) => a[0] - b[0]);
  const units = ev.filter((e) => e[1] === "unit");
  const lost = ev.filter((e) => e[1] === "lost");
  const research = ev.filter((e) => e[1] === "research");
  const strats = ev.filter((e) => e[1] === "strat");
  const points = ev.filter((e) => e[1] === "req" || e[1] === "power");
  const nth = (xs, n) => (xs.length >= n ? pyRound(xs[n - 1][0]) : null);
  const by = (xs, sec) => (dur >= sec ? xs.filter((e) => e[0] <= sec).length : null);
  const builtValue = units.reduce((s, e) => s + unitInfo(e[2]).value, 0);
  const lostValue = lost.reduce((s, e) => s + unitInfo(e[2]).value, 0);
  const oppLost = [];
  for (const o of opps) for (const e of o.events) if (e[1] === "lost") oppLost.push([e[0] / TPS, unitInfo(e[2]).value]);
  const oppLostValue = oppLost.reduce((s, x) => s + x[1], 0);

  const times = units.filter((e) => e[0] <= STALL_UNTIL).map((e) => e[0]);
  const stalls = [];
  let prev = null;
  for (const t of times) {
    if (prev !== null && t - prev >= STALL_SECONDS && prev >= STALL_FROM) stalls.push({ t: pyRound(prev), len: pyRound(t - prev) });
    prev = t;
  }
  if (prev !== null && STALL_FROM <= prev && prev < STALL_UNTIL && Math.min(dur, STALL_UNTIL) - prev >= STALL_SECONDS * 1.5 && dur > STALL_UNTIL)
    stalls.push({ t: pyRound(prev), len: pyRound(STALL_UNTIL - prev), open: true });

  const losses = [...lost.map((e) => [e[0], unitInfo(e[2]).value, 1]), ...oppLost.map(([t, v]) => [t, v, 0])].sort(cmpTuple);
  const fights = [];
  let cur = [];
  for (const item of losses) {
    if (cur.length && item[0] - cur[cur.length - 1][0] > FIGHT_GAP) {
      fights.push(cur);
      cur = [];
    }
    cur.push(item);
  }
  if (cur.length) fights.push(cur);
  const trades = [];
  for (const f of fights) {
    const mine = f.filter((x) => x[2]);
    const theirs = f.filter((x) => !x[2]);
    if (f.length < 3) continue;
    const mv = mine.reduce((s, x) => s + x[1], 0), tv = theirs.reduce((s, x) => s + x[1], 0);
    let kind = null;
    if (mine.length >= 2 && mv >= 300 && mv >= 2 * Math.max(tv, 1)) kind = "bad";
    else if (theirs.length >= 2 && tv >= 300 && tv >= 2 * Math.max(mv, 1)) kind = "good";
    trades.push({ t: pyRound(f[0][0]), mine: mine.length, mine_v: mv, theirs: theirs.length, theirs_v: tv, kind });
  }

  const alive = new Map(players.map((p) => [p.slot, 0]));
  const timeline = [];
  for (const p of players) for (const e of p.events) if (e[1] === "unit" || e[1] === "lost") timeline.push([e[0] / TPS, p.slot, e[1] === "unit" ? 1 : -1]);
  timeline.sort(cmpTuple);
  let maxLead = 0, maxLeadT = null, maxDef = 0, maxDefT = null;
  for (const [t, s, d] of timeline) {
    alive.set(s, Math.max(0, alive.get(s) + d));
    const bestOpp = Math.max(...(opps.length ? opps.map((o) => alive.get(o.slot)) : [0]));
    const diff = alive.get(slot) - bestOpp;
    if (diff > maxLead) { maxLead = diff; maxLeadT = pyRound(t); }
    if (-diff > maxDef) { maxDef = -diff; maxDefT = pyRound(t); }
  }

  const comp = new Map();
  for (const e of units) {
    const n = display(e[2]);
    comp.set(n, (comp.get(n) || 0) + 1);
  }
  const kinds = {};
  for (const e of units) {
    const info = unitInfo(e[2]);
    kinds[info.kind] = (kinds[info.kind] || 0) + info.value;
  }
  const st = {
    rid, slot, map: mapname || meta.map, played, faction: me.faction,
    name: me.name, won: me.won === undefined ? null : me.won, duration: dur, active: units.length > 0 && dur >= MIN_GAME,
    opponents: opps.map((o) => ({ name: o.name, faction: o.faction })),
    first_squad: nth(units, 1), third_squad: nth(units, 3), first_research: nth(research, 1),
    first_point: nth(points, 1), first_strat: nth(strats, 1),
    squads_10: by(units, 600), research_10: by(research, 600), points_10: by(points, 600),
    opm: me.opm, strats_10: pyRound(strats.length / Math.max(dur / 600, 1), 2),
    squads: units.length, lost: lost.length, built_value: builtValue, lost_value: lostValue,
    opp_lost_value: oppLostValue,
    trade: lostValue >= 200 && complete ? pyRound(oppLostValue / lostValue, 2) : null,
    complete, stalls, stall_count: dur > STALL_UNTIL ? stalls.length : null,
    fights: complete ? trades : [],
    max_lead: maxLead, max_lead_t: maxLeadT, max_def: maxDef, max_def_t: maxDefT,
    comp: counterMostCommon(comp), kinds,
  };
  GCACHE.set(key, st);
  return st;
}

export function allStats(games) {
  const out = [];
  for (const g of games) {
    for (const p of g.meta.players) {
      const st = gameStats(g.id, g.meta, p.slot, g.played, g.map);
      if (st) out.push(st);
    }
  }
  return out;
}

export function benchmarks(stats, exclude) {
  const bench = new Map();
  for (const st of stats) {
    if (!st.active || exclude.has(st.rid + "|" + st.slot)) continue;
    if (!bench.has(st.faction)) bench.set(st.faction, {});
    const b = bench.get(st.faction);
    for (const [k] of TIMINGS) (b[k] = b[k] || []).push(st[k]);
    for (const [k] of COUNTS) (b[k] = b[k] || []).push(st[k]);
  }
  const out = {};
  for (const [f, m] of bench) {
    out[f] = {};
    for (const k in m) out[f][k] = spread(m[k]);
  }
  return out;
}

function evLink(st, t, label) {
  return { rid: st.rid, t, label, map: st.map };
}

export function findings(mine, bench) {
  const games = mine.filter((g) => g.active);
  const out = [];
  if (!games.length) return out;
  const n = games.length;
  const add = (kind, weight, title, detail, evidence = []) => out.push({ kind, weight, title, detail, evidence: evidence.slice(0, 5) });
  const deltas = Object.fromEntries(TIMINGS.map(([k]) => [k, []]));
  for (const g of games) {
    const b = bench[g.faction] || {};
    for (const [k] of TIMINGS) {
      const s = b[k];
      if (s && s.n >= 3 && g[k] !== null) deltas[k].push(g[k] - s.p50);
    }
  }
  const labels = Object.fromEntries(TIMINGS);
  for (const k of ["third_squad", "first_research", "first_point", "first_strat"]) {
    const d = median(deltas[k]);
    if (d === null || deltas[k].length < 2) continue;
    const mineMed = median(games.map((g) => g[k]));
    const slow = games.filter((g) => g[k] !== null && (bench[g.faction] || {})[k] && g[k] - bench[g.faction][k].p50 > 20);
    if (d >= 25) {
      add("issue", Math.min(d / 10, 12), `${labels[k]} comes ${mmss(d)} late`,
        `Your median is ${mmss(mineMed)}, about ${mmss(d)} later than other players of the same faction.`,
        slow.map((g) => evLink(g, g[k], `${labels[k].toLowerCase()} at ${mmss(g[k])}`)));
    } else if (d <= -20) {
      add("strength", Math.min(-d / 10, 10), `Quick ${labels[k].toLowerCase()}`,
        `Your median is ${mmss(mineMed)}, about ${mmss(-d)} earlier than other players of the same faction.`);
    }
  }

  const stalls = [];
  for (const g of games) for (const s of g.stalls) stalls.push([g, s]);
  const stallGames = new Set(stalls.map(([g]) => g.rid)).size;
  const myRate = median(games.map((g) => g.stall_count));
  const others = games.map((g) => (bench[g.faction] || {}).stall_count).filter((o) => o && o.n >= 3);
  const theirRate = others.length ? median(others.map((o) => o.p50)) : null;
  const flag = stalls.length && stallGames / n >= 0.34 && (myRate || 0) >= 1
    && ((theirRate !== null && myRate >= theirRate + 1) || (theirRate === null && myRate >= 2));
  if (flag) {
    add("issue", 4 + ((2 * stallGames) / n) * 4, "Production stops for long stretches",
      `In ${stallGames} of ${n} games no new squad finished for ${STALL_SECONDS} seconds or more between 2:00 and 12:00, `
      + (theirRate !== null ? `${fmtG(myRate)} gaps per game where other players of your faction have ${fmtG(theirRate)}` : `${fmtG(myRate)} gaps per game`)
      + ". Unless you were at the unit cap, that is requisition sitting unspent.",
      stalls.slice().sort((a, b) => b[1].len - a[1].len).map(([g, s]) => evLink(g, s.t, `${mmss(s.len)} with no new squad from ${mmss(s.t)}`)));
  }

  const bad = [], good = [];
  for (const g of games) for (const f of g.fights) {
    if (f.kind === "bad") bad.push([g, f]);
    else if (f.kind === "good") good.push([g, f]);
  }
  if (bad.length && bad.length >= Math.max(2, good.length)) {
    add("issue", 5 + (bad.length / n) * 3, "Fights you lose badly",
      `${bad.length} fights where you lost at least twice the resources the enemy did, against ${good.length} where it went the other way.`,
      bad.slice().sort((a, b) => (a[1].theirs_v - a[1].mine_v) - (b[1].theirs_v - b[1].mine_v))
        .map(([g, f]) => evLink(g, f.t, `lost ${f.mine} squads (${Math.trunc(f.mine_v)}) for ${f.theirs} (${Math.trunc(f.theirs_v)})`)));
  } else if (good.length && good.length >= 2 * Math.max(1, bad.length)) {
    add("strength", 4 + (good.length / n) * 2, "You win your fights",
      `${good.length} one-sided fights in your favour, ${bad.length} against you.`,
      good.slice().sort((a, b) => (a[1].mine_v - a[1].theirs_v) - (b[1].mine_v - b[1].theirs_v))
        .map(([g, f]) => evLink(g, f.t, `killed ${f.theirs} squads (${Math.trunc(f.theirs_v)}) for ${f.mine} (${Math.trunc(f.mine_v)})`)));
  }

  const traded = games.map((g) => g.trade).filter((x) => x !== null);
  const tr = median(traded);
  if (tr !== null && traded.length >= 2) {
    if (tr < 0.8) add("issue", 6 + (0.8 - tr) * 8, "You trade inefficiently",
      `Across ${traded.length} games with full data on both sides, the enemy loses ${tr.toFixed(2)} resources of army for every 1 you lose.`);
    else if (tr > 1.25) add("strength", 4 + Math.min(tr - 1.25, 2) * 3, "Efficient trading",
      `Across ${traded.length} games with full data on both sides, the enemy loses ${tr.toFixed(2)} resources of army for every 1 you lose.`);
  }

  const thrown = games.filter((g) => g.won === false && g.max_lead >= 5 && g.complete);
  if (thrown.length) {
    add("issue", 6 + 2 * thrown.length, "Leads that slipped away",
      `${thrown.length} game${thrown.length === 1 ? "" : "s"} lost after being ${thrown.slice(0, 4).map((g) => g.max_lead).join(" / ")} squads ahead. Look at what happened after the peak.`,
      thrown.map((g) => evLink(g, g.max_lead_t, `${g.max_lead} squads ahead at ${mmss(g.max_lead_t)}`)));
  }
  const comebacks = games.filter((g) => g.won === true && g.max_def >= 5 && g.complete);
  if (comebacks.length) {
    add("strength", 3 + comebacks.length, "Comebacks",
      `${comebacks.length} game${comebacks.length === 1 ? "" : "s"} won from ${comebacks.slice(0, 4).map((g) => g.max_def).join(" / ")} squads behind.`,
      comebacks.map((g) => evLink(g, g.max_def_t, `${g.max_def} squads behind at ${mmss(g.max_def_t)}`)));
  }

  const longGames = games.filter((g) => g.duration >= 600);
  if (longGames.length) {
    const spm = median(longGames.map((g) => g.strats_10));
    const late = longGames.filter((g) => g.first_strat === null || g.first_strat > 480);
    if (spm !== null && spm < 1.0) {
      add("issue", 3 + (1 - spm) * 3, "Stratagems sit unused",
        `You use ${spm.toFixed(1)} stratagems per 10 minutes; in ${late.length} of ${longGames.length} longer games the first one came after 8:00 or never.`,
        late.map((g) => evLink(g, g.first_strat || 480, `first stratagem ${g.first_strat ? mmss(g.first_strat) : "never"}`)));
    }
  }

  const rq = median(games.map((g) => g.research_10).filter((x) => x !== null));
  const brq = median(games.map((g) => (bench[g.faction] || {}).research_10).filter((b) => b && b.n >= 3).map((b) => b.p50));
  if (rq !== null && brq !== null && rq <= brq - 1.5) {
    add("issue", 3 + (brq - rq), "Light on early research",
      `${fmtG(rq)} research done by 10:00 at the median, where other players of your faction have ${fmtG(brq)}.`);
  }

  const total = new Map();
  for (const g of games) for (const [name, c] of g.comp) total.set(name, (total.get(name) || 0) + c);
  let squads = 0;
  for (const v of total.values()) squads += v;
  if (squads >= 15) {
    const [top, c] = counterMostCommon(total)[0];
    if (c / squads >= 0.5) {
      add("note", 2 + (c / squads) * 3, `Leaning on ${top}`,
        `${top} make up ${pyRound((100 * c) / squads)}% of the squads you build. Easy to read and easy to counter.`);
    }
  }
  const built = games.reduce((s, g) => s + g.squads, 0);
  const lr = games.reduce((s, g) => s + g.lost, 0) / Math.max(1, built);
  if (lr >= 0.7 && built >= 15) {
    add("issue", 4 + (lr - 0.7) * 10, "Most of your army dies",
      `You lose ${pyRound(100 * lr)}% of the squads you build. Pull back damaged squads to reinforce.`);
  }
  return out.map((f, i) => [f, i]).sort((a, b) => b[0].weight - a[0].weight || a[1] - b[1]).map((x) => x[0]);
}

export function summary(mine, bench) {
  const games = mine.filter((g) => g.active);
  const rows = [];
  const one = (k, label, time) => {
    const you = median(games.map((g) => g[k]));
    const b = games.map((g) => (bench[g.faction] || {})[k]).filter((x) => x && x.n >= 3);
    rows.push({
      key: k, label, you, typical: b.length ? median(b.map((x) => x.p50)) : null,
      n: b.length ? Math.floor(b.reduce((s, x) => s + x.n, 0) / Math.max(1, b.length)) : 0, time,
    });
  };
  for (const [k, label] of TIMINGS) one(k, label, true);
  for (const [k, label] of COUNTS) one(k, label, false);
  return rows;
}

export function plotData(mine, bench, faction) {
  const games = mine.filter((g) => g.active && g.faction === faction);
  const b = bench[faction] || {};
  const metrics = TIMINGS.map(([k, label]) => {
    const pts = games.filter((g) => g[k] !== null).map((g) => [g[k], g.rid, g.map]);
    const s = b[k];
    return { label, you: pts, bench: s && s.n >= 3 ? s : null };
  });
  return { faction, metrics };
}
