export const TPS = 16;
export const FACTIONS = { adm: "Adeptus Mechanicus", nec: "Necrons", ork: "Orks", spm: "Space Marines" };
const CMD_TICK = 1, CMD_SELECT = 6, CMD_STRATAGEM = 34, CMD_SURRENDER = 43, CMD_NOTIFY = 53;
const CMD_MOVE = 2, CMD_ATTACK = 7, CMD_HALT = 8, CMD_ABILITY = 11, CMD_COVER = 19, CMD_ATTACK_MOVE = 21, CMD_CAPTURE = 39;
const UNIT_ORDERS = new Set([CMD_MOVE, CMD_ATTACK, CMD_HALT, CMD_ABILITY, CMD_COVER, CMD_ATTACK_MOVE, CMD_CAPTURE]);
const CELL = 30;
export const MIN_TICKS = 30 * TPS;
const NOT_ORDERS = new Set([CMD_TICK, CMD_SELECT, 27, 51, CMD_NOTIFY]);
const NOTIFY_KIND = { 4: "unit", 8: "research", 0: "lost", 10: "req", 13: "power", 7: "structure_lost" };
const IDENT = /((?:unit|res|bdg|upg|strat|abi)_[a-z0-9_]{3,90})/;
const CONTROL = /[\x00-\x1f\x7f]/g;
export const PARSER = 4;

export class ReplayError extends Error {}

const RB = new DataView(new ArrayBuffer(8));

export function pyRound(x, n = 0) {
  if (n === 0) {
    const f = Math.floor(x), d = x - f;
    if (d === 0.5) return f % 2 === 0 ? f : f + 1;
    return Math.round(x);
  }
  if (!Number.isFinite(x) || x === 0 || Number.isInteger(x)) return x;
  RB.setFloat64(0, x);
  const hi = RB.getUint32(0), lo = RB.getUint32(4);
  const neg = hi >>> 31 === 1;
  const bexp = (hi >>> 20) & 0x7ff;
  let mant = (BigInt(hi & 0xfffff) << 32n) | BigInt(lo);
  let exp;
  if (bexp === 0) exp = -1074;
  else {
    mant |= 1n << 52n;
    exp = bexp - 1075;
  }
  if (exp >= 0) return x;
  const scale = 10n ** BigInt(n);
  const num = mant * scale, den = 1n << BigInt(-exp);
  let q = num / den;
  const r2 = (num % den) * 2n;
  if (r2 > den || (r2 === den && q % 2n === 1n)) q += 1n;
  const v = Number(q) / Number(scale);
  return neg ? -v : v;
}

export function clean(s, n) {
  const t = Array.from((s || "").trim().replace(CONTROL, ""));
  return t.slice(0, n).join("");
}

export function prettyMap(scenario) {
  const parts = scenario.split("_");
  const name = parts.length > 1 ? parts[1] : scenario;
  return name.replace(/(?<=[a-z])(?=[A-Z])/g, " ");
}

class Bin {
  constructor(str) {
    this.s = str;
    this.b = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) this.b[i] = str.charCodeAt(i);
    this.v = new DataView(this.b.buffer);
  }
  get length() { return this.b.length; }
  i32(o) { return this.v.getInt32(o, true); }
  f32(o) { return this.v.getFloat32(o, true); }
}

function b64(s) {
  try {
    return atob(s || "");
  } catch {
    return "";
  }
}

const utf8 = new TextDecoder("utf-8", { fatal: true });

function setupPlayers(raw) {
  const bin = new Bin(raw);
  const commanders = new Map();
  const cre = /\x60\x04\x00[\s\S]{4}([\s\S]{16})[\x01-\x7f]unit_([a-z]{3})_(\w+?)uniq_default/g;
  let m;
  while ((m = cre.exec(raw))) {
    const at = m.index + 7;
    const slot = bin.i32(at), team = bin.i32(at + 4);
    if (!commanders.has(slot)) commanders.set(slot, [m[2], m[3], team]);
  }
  const players = [], seen = new Set();
  const nre = /\x95\x05\x00[\s\S]{4}[\s\S]{4}([\x01-\x7f])/g;
  while ((m = nre.exec(raw))) {
    const start = m.index + m[0].length;
    const n = m[1].charCodeAt(0);
    const end = start + n;
    if (end + 4 > raw.length) continue;
    let name;
    try {
      name = utf8.decode(bin.b.subarray(start, end));
    } catch {
      continue;
    }
    const slot = bin.i32(end);
    if (seen.has(slot) || !(slot > 0 && slot < 16)) continue;
    seen.add(slot);
    const [fac, cmd, team] = commanders.get(slot) || ["", "", 0];
    players.push({
      slot, team, name: clean(name, 40) || "Player " + slot,
      faction: fac, commander: fac ? `unit_${fac}_${cmd}uniq_default` : "",
    });
  }
  players.sort((a, b) => a.slot - b.slot);
  return players;
}

function isInt(x) {
  return typeof x === "number" && Number.isInteger(x);
}

function ints(xs, n) {
  return Array.isArray(xs) && xs.length >= n && xs.slice(0, n).every(isInt);
}

function killLog(d) {
  const k = d.Dow4Kills;
  if (!k || typeof k !== "object" || Array.isArray(k) || k.v !== 1) return null;
  const squads = [];
  for (const s of (k.squads || []).slice(0, 20000)) {
    if (Array.isArray(s) && s.length >= 5 && ints([s[0], s[1], s[3], s[4]], 4) && typeof s[2] === "string")
      squads.push([s[0], s[1], clean(s[2], 100), s[3], s[4]]);
  }
  const strings = (k.strings || []).slice(0, 5000).map((x) => (typeof x === "string" ? clean(x, 100) : ""));
  const kills = (k.kills || []).slice(0, 200000).filter((r) => ints(r, 8)).map((r) => r.slice(0, 8));
  const reinf = (k.reinf || []).slice(0, 100000).filter((r) => ints(r, 3)).map((r) => r.slice(0, 3));
  if (!kills.length && !squads.length) return null;
  return {
    from: isInt(k.from) ? k.from : 0, to: isInt(k.to) ? k.to : 0,
    mod: clean(String(k.mod || ""), 40), squads, strings, kills, reinf,
  };
}

function* commands(bin) {
  let i = 0;
  const n = bin.length;
  while (i + 14 <= n) {
    const kind = bin.b[i];
    const op = bin.i32(i + 1);
    const size = bin.b[i + 13];
    if (i + 14 + size > n) throw new ReplayError("command stream ends mid-command at byte " + i);
    yield [kind, op, i + 14, size];
    i += 14 + size;
  }
}

class Counter extends Map {
  add(k, n = 1) { this.set(k, (this.get(k) || 0) + n); }
  top() {
    let best = null, bv = -Infinity;
    for (const [k, v] of this) if (v > bv) { best = k; bv = v; }
    return best;
  }
}

class Perf {
  constructor() {
    this.perMin = new Counter();
    this.eff = 0;
    this.last = null;
    this.sel = [];
    this.units = new Map();
    this.cells = new Map();
    this.moves = 0; this.amoves = 0; this.attacks = 0; this.halts = 0; this.cover = 0;
    this.abilities = [];
    this.captures = [];
    this.times = [];
  }

  order(tick, kind, bin, off, size) {
    const payload = bin.s.substr(off, size);
    const minute = Math.floor(tick / (TPS * 60));
    this.perMin.add(minute);
    const key = kind + ":" + payload;
    if (!(this.last && this.last[1] === key && tick - this.last[0] < TPS)) this.eff += 1;
    this.last = [tick, key];
    this.times.push(tick);
    if (UNIT_ORDERS.has(kind) && this.sel.length) {
      if (!this.units.has(minute)) this.units.set(minute, new Set());
      const s = this.units.get(minute);
      for (const e of this.sel) s.add(e);
    }
    if ((kind === CMD_MOVE || kind === CMD_ATTACK_MOVE) && size >= 8) {
      const x = bin.f32(off), z = bin.f32(off + 4);
      if (x === x && z === z && Math.abs(x) < 1e5 && Math.abs(z) < 1e5) {
        if (!this.cells.has(minute)) this.cells.set(minute, new Set());
        this.cells.get(minute).add(Math.floor(x / CELL) + "," + Math.floor(z / CELL));
      }
    }
    if (kind === CMD_MOVE) this.moves += 1;
    else if (kind === CMD_ATTACK_MOVE) this.amoves += 1;
    else if (kind === CMD_ATTACK) this.attacks += 1;
    else if (kind === CMD_HALT) this.halts += 1;
    else if (kind === CMD_COVER) this.cover += 1;
    else if (kind === CMD_ABILITY) {
      const m = IDENT.exec(payload);
      this.abilities.push([tick, m ? m[1] : "#" + (size >= 4 ? bin.i32(off) : -1)]);
    } else if (kind === CMD_CAPTURE) this.captures.push(tick);
  }

  select(bin, off, size) {
    if (size >= 5 && bin.b[off] === 0) {
      const n = bin.i32(off + 1);
      if (n >= 0 && n <= 200 && size >= 5 + 4 * n) {
        const sel = [];
        for (let j = 0; j < n; j++) sel.push(bin.i32(off + 5 + 4 * j));
        this.sel = sel;
      }
    }
  }

  summary(ticks) {
    const minutes = Math.max(ticks / TPS / 60, 1 / 60);
    const full = Math.max(1, Math.floor(ticks / (TPS * 60)));
    const gaps = [];
    for (let i = 0; i + 1 < this.times.length; i++) {
      if (this.times[i] >= 60 * TPS) gaps.push(this.times[i + 1] - this.times[i]);
    }
    const lastT = this.times[this.times.length - 1];
    if (this.times.length && ticks - lastT > 0 && lastT >= 60 * TPS) gaps.push(ticks - lastT);
    const idle = gaps.length ? Math.max(...gaps) / TPS : null;
    const ab = new Set(this.abilities.map((a) => a[1]));
    const mins = ticks / TPS / 600;
    const len = full + ((ticks % (TPS * 60)) >= TPS * 20 ? 1 : 0);
    const series = [];
    for (let i = 0; i < len; i++) series.push(this.perMin.get(i) || 0);
    let units = 0, cells = 0;
    for (const v of this.units.values()) units += v.size;
    for (const v of this.cells.values()) cells += v.size;
    return {
      eopm: pyRound(this.eff / minutes, 1),
      series,
      units_pm: pyRound(units / minutes, 1),
      areas_pm: pyRound(cells / minutes, 1),
      amove_pct: this.amoves + this.moves >= 20 ? pyRound(100 * this.amoves / (this.amoves + this.moves)) : null,
      attacks: this.attacks, halts: this.halts, cover: this.cover, moves: this.moves, amoves: this.amoves,
      abilities: this.abilities.length, abilities_10: pyRound(this.abilities.length / Math.max(mins, 0.1), 1),
      ability_kinds: ab.size, first_ability: this.abilities.length ? pyRound(this.abilities[0][0] / TPS) : null,
      captures: this.captures.length,
      captures_5: ticks >= 300 * TPS ? this.captures.filter((t) => t < 300 * TPS).length : null,
      first_capture: this.captures.length ? pyRound(this.captures[0] / TPS) : null,
      idle: idle !== null ? pyRound(idle) : null,
    };
  }
}

function cmpTuple(a, b) {
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export function fillFromKilllog(players, kl, window = 30) {
  if (!kl) return;
  const slots = new Map(players.map((p) => [p.slot, p]));
  const squads = new Map();
  for (const q of kl.squads || []) squads.set(q[0], q);
  const want = [];
  for (const q of squads.values()) if (q[4] === 0 && q[3] > 0) want.push([q[3], q[1], "unit", q[2]]);
  for (const k of kl.kills || []) {
    const q = squads.get(k[2]);
    if (k[1] === 3 && q !== undefined && q[4] === 0) want.push([k[0], q[1], "lost", q[2]]);
  }
  if ((kl.from || 0) <= TPS * 5) {
    for (const p of players) p.events = p.events.filter((e) => e[1] !== "lost");
  }
  want.sort(cmpTuple);
  const usedBy = new Map();
  for (const [t, slot, what, ident] of want) {
    const p = slots.get(slot);
    if (!p) continue;
    if (!usedBy.has(p)) usedBy.set(p, new Set());
    const used = usedBy.get(p);
    let hit = -1;
    for (let i = 0; i < p.events.length; i++) {
      const e = p.events[i];
      if (!used.has(i) && e[1] === what && e[2] === ident && Math.abs(e[0] - t) <= window) { hit = i; break; }
    }
    if (hit < 0) {
      p.events.push([t, what, ident]);
      used.add(p.events.length - 1);
    } else used.add(hit);
  }
  for (const p of players) {
    p.events.sort((a, b) => a[0] - b[0]);
    p.units = p.events.filter((e) => e[1] === "unit").length;
    p.lost = p.events.filter((e) => e[1] === "lost").length;
  }
}

async function sha256hex(bytes) {
  const h = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(h), (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function sha256(bytes) {
  return sha256hex(bytes);
}

export async function parse(bytes) {
  let d;
  try {
    d = JSON.parse(new TextDecoder("utf-8").decode(bytes));
  } catch {
    throw new ReplayError("not a Dawn of War IV replay (not JSON)");
  }
  if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.Version !== "string" || typeof d.Scenario !== "string"
      || !d.Replays || typeof d.Replays !== "object" || Array.isArray(d.Replays) || !Object.keys(d.Replays).length)
    throw new ReplayError("not a Dawn of War IV replay (missing Version, Scenario or Replays)");
  const stream = Object.values(d.Replays).find((v) => typeof v === "string") || "";
  const bin = new Bin(b64(stream));
  let players = setupPlayers(b64(typeof d.BattleSetup === "string" ? d.BattleSetup : ""));
  let tick = 0;
  const orders = new Counter(), events = [], opfac = new Map(), surrenders = [];
  const perf = new Map();
  const perfOf = (op) => {
    if (!perf.has(op)) perf.set(op, new Perf());
    return perf.get(op);
  };
  try {
    for (const [kind, op, off, size] of commands(bin)) {
      if (kind === CMD_TICK) {
        if (size >= 4) tick = Math.max(tick, bin.i32(off));
        continue;
      }
      if (!NOT_ORDERS.has(kind)) {
        orders.add(op);
        perfOf(op).order(tick, kind, bin, off, size);
      } else if (kind === CMD_SELECT) perfOf(op).select(bin, off, size);
      if (kind === CMD_NOTIFY && size >= 4) {
        const what = NOTIFY_KIND[bin.i32(off)];
        const m = IDENT.exec(bin.s.substr(off, size));
        const ident = m ? m[1] : "";
        if (what) events.push([tick, op, what, ident]);
        if (m && ident.split("_").length - 1 >= 2) {
          if (!opfac.has(op)) opfac.set(op, new Counter());
          opfac.get(op).add(ident.split("_")[1]);
        }
      } else if (kind === CMD_STRATAGEM) {
        const m = IDENT.exec(bin.s.substr(off, size));
        if (m) events.push([tick, op, "strat", m[1]]);
      } else if (kind === CMD_SURRENDER) surrenders.push([tick, op]);
    }
  } catch (e) {
    if (!(e instanceof ReplayError)) throw e;
  }
  let spectators = [];
  if (/_2p_/i.test(d.Scenario) && players.length > 2) {
    spectators = players.filter((p) => p.slot > 2);
    players = players.filter((p) => p.slot <= 2);
  }
  const humans = players.filter((p) => p.name !== "AI Player");
  const active = Array.from(new Set([...orders.keys(), ...events.map((e) => e[1])])).sort((a, b) => a - b);
  const byOp = new Map(), taken = new Set();
  for (const op of active) {
    if (!opfac.has(op)) continue;
    const fac = opfac.get(op).top();
    const same = humans.filter((p) => p.faction === fac && !taken.has(p.slot));
    same.sort((a, b) => (a.slot !== op + 1) - (b.slot !== op + 1));
    if (same.length) {
      byOp.set(op, same[0]);
      taken.add(same[0].slot);
    }
  }
  for (const op of active) {
    if (byOp.has(op)) continue;
    const free = humans.filter((p) => !taken.has(p.slot));
    free.sort((a, b) => (a.slot !== op + 1) - (b.slot !== op + 1) || a.slot - b.slot);
    if (free.length) {
      byOp.set(op, free[0]);
      taken.add(free[0].slot);
    }
  }
  const minutes = Math.max(tick / TPS / 60, 1 / 60);
  for (const p of players) {
    Object.assign(p, { events: [], orders: 0, opm: 0.0, units: 0, lost: 0, research: 0, strats: 0, req: 0, power: 0, perf: null });
  }
  for (const [op, p] of byOp) {
    p.orders = orders.get(op) || 0;
    if (perf.has(op) && tick) p.perf = perf.get(op).summary(tick);
    p.opm = tick ? pyRound(p.orders / minutes, 1) : 0.0;
  }
  const counts = { unit: "units", lost: "lost", research: "research", strat: "strats", req: "req", power: "power" };
  for (const [t, op, what, ident] of events) {
    const p = byOp.get(op);
    if (!p) continue;
    p.events.push([t, what, ident]);
    if (counts[what]) p[counts[what]] += 1;
  }
  const killlog = killLog(d);
  fillFromKilllog(players, killlog);
  let result = null;
  if (surrenders.length) {
    const [t, op] = surrenders[0];
    const loser = byOp.get(op);
    if (loser) {
      const teams = new Set(players.map((p) => p.team));
      const winners = players.filter((p) => p.team !== loser.team);
      result = {
        how: "surrender", tick: t, loser_slot: loser.slot, loser_team: loser.team,
        winner_team: winners.length && teams.size === 2 ? winners[0].team : null,
      };
    }
  }
  for (const p of players) p.won = !result || result.winner_team === null ? null : p.team === result.winner_team;
  const scenario = clean(d.Scenario, 120);
  return {
    version: clean(d.Version, 80),
    scenario,
    map: prettyMap(scenario),
    seed: isInt(d.Seed) ? d.Seed : null,
    single: Boolean(d.IsSinglePlayer),
    ticks: tick,
    duration: pyRound(tick / TPS),
    players,
    spectators: spectators.filter((p) => p.name !== "AI Player").map((p) => ({ slot: p.slot, name: p.name })),
    result,
    stream: await sha256hex(new TextEncoder().encode(stream)),
    killlog,
    parser: PARSER,
  };
}
