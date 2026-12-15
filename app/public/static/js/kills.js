import { TPS, DOMINION_RATE, unitInfo } from "./lib.js";

export const RES = ["req", "power", "dominion", "waaagh"];
export const RES_LABEL = { req: "req", power: "power", dominion: "dominion", waaagh: "waaagh" };
const WEIGHT = { req: 1, power: 1, waaagh: 1, dominion: DOMINION_RATE };
export const REINFORCE_PCT = { spm: 0.75, ork: 0.5, adm: 0.5, nec: 0.0 };
const REINFORCE_DEFAULT = 0.8;

export function zero() {
  return { req: 0, power: 0, dominion: 0, waaagh: 0 };
}

function add(a, b, n = 1) {
  for (const r of RES) a[r] += b[r] * n;
}

export function total(v) {
  let s = 0;
  for (const r in v) s += v[r] * (WEIGHT[r] ?? 1);
  return s;
}

function reinforcePct(ident) {
  const parts = (ident || "").split("_");
  return parts.length > 1 ? (parts[1] in REINFORCE_PCT ? REINFORCE_PCT[parts[1]] : REINFORCE_DEFAULT) : REINFORCE_DEFAULT;
}

function perModel(ident) {
  const u = ident ? unitInfo(ident) : null;
  if (!u || !("models" in u)) return [zero(), false];
  const m = Math.max(1, u.models || 1);
  const pct = reinforcePct(ident);
  const out = {};
  for (const r of RES) out[r] = ((u[r] || 0) / m) * pct;
  return [out, true];
}

function wipeValue(ident) {
  const u = ident ? unitInfo(ident) : null;
  if (!u || !("models" in u)) return zero();
  const [pm] = perModel(ident);
  const m = Math.max(1, u.models || 1);
  const out = {};
  for (const r of RES) out[r] = Math.max(0.0, Number(u[r] || 0) - pm[r] * m);
  return out;
}

function squadCost(ident) {
  const u = ident ? unitInfo(ident) : null;
  if (!u || !("models" in u)) return zero();
  const out = {};
  for (const r of RES) out[r] = Number(u[r] || 0);
  return out;
}

export function ratio(a, b) {
  if (b <= 0) return a <= 0 ? null : Infinity;
  return a / b;
}

class DefaultMap extends Map {
  constructor(make) {
    super();
    this.make = make;
  }
  at(k) {
    if (!this.has(k)) this.set(k, this.make());
    return this.get(k);
  }
}

export function summarize(meta) {
  const k = meta.killlog;
  if (!k) return null;
  const players = new Map(meta.players.map((p) => [p.slot, p]));
  const team = new Map(meta.players.map((p) => [p.slot, p.team]));
  const strings = k.strings || [];
  const order = k.squads.map((s, i) => [s, i]).sort((a, b) => {
    const ka = a[0][3] >= 0 ? a[0][3] : 2 ** 40, kb = b[0][3] >= 0 ? b[0][3] : 2 ** 40;
    return ka - kb || a[0][0] - b[0][0] || a[1] - b[1];
  }).map((x) => x[0]);
  const seen = new Map();
  const squads = new Map();
  for (const [sid, slot, ident, tick, kind] of order) {
    const key = slot + "|" + ident;
    seen.set(key, (seen.get(key) || 0) + 1);
    squads.set(sid, {
      id: sid, slot, ident, tick, kind, n: seen.get(key),
      k: 0, l: 0, st: 0, ff: 0, w: 0, wiped: 0, r: 0, rv: zero(),
      kv: zero(), lv: zero(), cost: squadCost(ident),
      victims: new DefaultMap(() => [0, zero()]), killers: new DefaultMap(() => [0, zero()]),
      first_kill: null, last_loss: null,
    });
  }
  const sides = new Map();
  for (const s of players.keys()) {
    sides.set(s, { k: 0, l: 0, st: 0, stl: 0, ff: 0, w: 0, wiped: 0, r: 0, rv: zero(), kv: zero(), lv: zero(), unknown: 0 });
  }
  for (const [, sq] of k.reinf || []) {
    const q = squads.get(sq);
    if (q === undefined) continue;
    const [pm] = perModel(q.ident);
    q.r += 1;
    add(q.rv, pm);
    const sd = sides.get(q.slot);
    if (sd !== undefined) {
      sd.r += 1;
      add(sd.rv, pm);
    }
  }
  const matrix = new DefaultMap(() => [0, zero()]);
  const matrixKeys = new Map();
  const other = new DefaultMap(() => [0, zero()]);
  const curve = new DefaultMap(() => []);
  const lcurve = new DefaultMap(() => []);
  for (let [t, kind, vs, vslot, asq, aslot, w, ab] of k.kills) {
    const v = squads.get(vs);
    const a = squads.get(asq);
    const vident = v ? v.ident : "";
    let val;
    if (kind === 2) val = zero();
    else if (kind === 3) val = wipeValue(vident);
    else [val] = perModel(vident);
    let friendly = team.has(aslot) && team.has(vslot) && team.get(aslot) === team.get(vslot);
    if (a !== undefined && a.slot !== aslot && team.has(a.slot)) {
      aslot = a.slot;
      friendly = team.has(vslot) && team.get(aslot) === team.get(vslot);
    }
    if (aslot === vslot) friendly = true;
    if (v !== undefined) {
      if (kind === 3) {
        v.wiped += 1;
        add(v.lv, val);
      } else if (kind !== 2) {
        v.l += 1;
        add(v.lv, val);
        v.last_loss = t;
      }
    }
    const vsSide = sides.get(vslot);
    if (vsSide !== undefined && kind !== 2) lcurve.at(vslot).push([t, total(val)]);
    if (vsSide !== undefined) {
      if (kind === 2) vsSide.stl += 1;
      else if (kind === 3) {
        vsSide.wiped += 1;
        add(vsSide.lv, val);
      } else {
        vsSide.l += 1;
        add(vsSide.lv, val);
      }
    }
    if (friendly) {
      if (a !== undefined) a.ff += 1;
      if (sides.has(aslot)) sides.get(aslot).ff += 1;
      continue;
    }
    const side = sides.get(aslot);
    const label = a !== undefined && a.ident ? a.ident : "";
    let cause = "";
    if (!label) {
      for (const i of [ab, w]) {
        if (i >= 0 && i < strings.length && strings[i]) {
          cause = strings[i];
          break;
        }
      }
    }
    if (a !== undefined && label && kind === 3) {
      a.w += 1;
      add(a.kv, val);
      const row = a.victims.at(vident || "?");
      add(row[1], val);
    } else if (a !== undefined && label) {
      if (kind === 2) a.st += 1;
      else {
        a.k += 1;
        add(a.kv, val);
        if (a.first_kill === null) a.first_kill = t;
      }
      const row = a.victims.at(vident || "?");
      row[0] += 1;
      add(row[1], val);
      if (kind !== 2) {
        const mk = `${aslot}\u0000${label}\u0000${vident || "?"}`;
        matrixKeys.set(mk, [aslot, label, vident || "?"]);
        const m = matrix.at(mk);
        m[0] += 1;
        add(m[1], val);
      }
    } else if (kind !== 2 && kind !== 3) {
      const ok = `${aslot}\u0000${cause || "unknown"}\u0000${vident || "?"}`;
      const o = other.at(ok);
      o[0] += 1;
      add(o[1], val);
    }
    if (v !== undefined && kind !== 2 && kind !== 3) {
      const kr = v.killers.at(label || cause || "unknown");
      kr[0] += 1;
      add(kr[1], val);
    }
    if (side !== undefined) {
      if (kind === 2) side.st += 1;
      else if (kind === 3) {
        side.w += 1;
        add(side.kv, val);
      } else {
        side.k += 1;
        add(side.kv, val);
        curve.at(aslot).push([t, total(val)]);
      }
      if (!label) side.unknown += 1;
    }
  }
  for (const s of sides.values()) s.trade = ratio(total(s.kv), total(s.lv));
  const out = [];
  for (const sq of squads.values()) {
    if (!players.has(sq.slot) || sq.kind === 2) continue;
    if (sq.k === 0 && sq.l === 0 && sq.st === 0 && sq.r === 0 && sq.w === 0 && sq.wiped === 0) continue;
    sq.trade = ratio(total(sq.kv), total(sq.lv));
    const cost = total(sq.cost);
    sq.payback = cost ? total(sq.kv) / cost : null;
    sq.victims = [...sq.victims.entries()].map(([i, [n, v]], idx) => [[i, n, v], idx])
      .sort((a, b) => (-total(a[0][2]) - a[0][1] * 1e-3) - (-total(b[0][2]) - b[0][1] * 1e-3) || a[1] - b[1]).map((x) => x[0]);
    sq.killers = [...sq.killers.entries()].map(([i, [n, v]], idx) => [[i, n, v], idx])
      .sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1]).map((x) => x[0]);
    out.push(sq);
  }
  const sorted = out.map((x, i) => [x, i]).sort((a, b) => {
    const ta = -total(a[0].kv), tb = -total(b[0].kv);
    return ta - tb || b[0].k - a[0].k || a[1] - b[1];
  }).map((x) => x[0]);
  return {
    from: k.from / TPS, to: k.to / TPS, mod: k.mod || "",
    sides, squads: sorted,
    matrix: [...matrix.entries()].map(([key, [n, v]]) => [...matrixKeys.get(key), n, v]),
    curve, lcurve,
  };
}

export function ledger(meta) {
  const rows = new Map();
  for (const p of meta.players) {
    const d = new Map();
    for (const [, what, ident] of p.events) {
      if (what !== "unit" && what !== "lost") continue;
      const val = Number(unitInfo(ident).value || 0);
      if (!d.has(ident)) d.set(ident, { built: 0, lost: 0, vb: 0.0, vl: 0.0 });
      const e = d.get(ident);
      if (what === "unit") {
        e.built += 1;
        e.vb += val;
      } else {
        e.lost += 1;
        e.vl += val;
      }
    }
    rows.set(p.slot, [...d.entries()].map((x, i) => [x, i])
      .sort((a, b) => b[0][1].vl - a[0][1].vl || b[0][1].built - a[0][1].built || a[1] - b[1]).map((x) => x[0]));
  }
  return rows;
}
