import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { nameKey } from "../public/static/js/lib.js";

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = process.env.LADDER_OUT || path.join(os.homedir(), ".steam/steam/steamapps/common/DawnOfWar4/DawnOfWar4/BepInEx/ladder/out");
const STATE = process.env.LADDER_STATE || path.join(os.homedir(), ".local/share/dow4central/ladder");
const SHARDS = 16;
const HIST_DAYS = 120;
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const force = args.includes("--force");
const seedIdx = args.indexOf("--seed");

fs.mkdirSync(path.join(STATE, "snap"), { recursive: true });

export function shardOf(key) {
  let x = 0;
  for (const ch of key) x = (Math.imul(x, 31) + ch.codePointAt(0)) >>> 0;
  return x % SHARDS;
}

const readJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return d; } };
const clean = (s) => String(s || "").replace(/[\t\n\r|]/g, " ").trim();

function loadOut(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "refresh.json"), "utf8"));
  const boards = {};
  for (const b of meta.boards) {
    const rows = [];
    for (const line of fs.readFileSync(path.join(dir, b + ".tsv"), "utf8").split("\n")) {
      if (!line) continue;
      const [rank, uid, name, avatar, rating, won, lost, pct] = line.split("\t");
      rows.push({ rank: +rank, uid, name: clean(name), avatar: clean(avatar), rating: Math.round(+rating), won: +won, lost: +lost, pct: +pct });
    }
    boards[b] = rows;
  }
  return { at: meta.at, season: meta.season, boards };
}

function loadSeed(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, "boards.out.json"), "utf8"));
  const boards = {};
  let at = 0;
  for (const m of meta) {
    at = Math.max(at, m.updated);
    boards[m.board] = fs.readFileSync(path.join(dir, m.board + ".tsv"), "utf8").split("\n").filter(Boolean).map((line) => {
      const [, rank, uid, name, rating, won, lost, pct] = line.split("\t");
      return { rank: +rank, uid, name: clean(name), avatar: "", rating: Math.round(+rating), won: +won, lost: +lost, pct: +pct };
    });
  }
  return { at: new Date(at * 1000).toISOString(), season: meta[0].season, boards };
}

const snapPath = (at) => path.join(STATE, "snap", at.replace(/[:.]/g, "-") + ".json.gz");

function saveSnap(cur) {
  const compact = { at: cur.at, season: cur.season, boards: {} };
  for (const [b, rows] of Object.entries(cur.boards)) compact.boards[b] = rows.map((r) => [r.uid, r.rank, r.rating, r.won, r.lost]);
  fs.writeFileSync(snapPath(cur.at), zlib.gzipSync(JSON.stringify(compact)));
}

function listSnaps() {
  return fs.readdirSync(path.join(STATE, "snap")).filter((f) => f.endsWith(".json.gz")).sort().map((f) => path.join(STATE, "snap", f));
}

const readSnap = (p) => JSON.parse(zlib.gunzipSync(fs.readFileSync(p)).toString());
const day = (iso) => iso.slice(0, 10);

function prune(snaps) {
  const now = Date.now();
  const byDay = new Map();
  for (const p of snaps) {
    const at = readSnapAt(p);
    if (now - Date.parse(at) < 3 * 86400e3) continue;
    const d = day(at);
    if (byDay.has(d)) fs.unlinkSync(byDay.get(d).p);
    byDay.set(d, { p });
  }
  for (const [d, { p }] of byDay) if (now - Date.parse(d) > (HIST_DAYS + 3) * 86400e3) fs.unlinkSync(p);
}

function readSnapAt(p) {
  const m = /(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d)/.exec(path.basename(p));
  return m ? m[1].replace(/T(\d\d)-(\d\d)-(\d\d)/, "T$1:$2:$3") + "Z" : "1970-01-01T00:00:00Z";
}

function main() {
  const statePath = path.join(STATE, "state.json");
  const state = readJson(statePath, { built: "", names: {} });
  let cur;
  if (seedIdx >= 0) cur = loadSeed(args[seedIdx + 1]);
  else {
    if (!fs.existsSync(path.join(OUT, "refresh.json"))) { console.log("no refresh from the mod yet"); return; }
    cur = loadOut(OUT);
  }
  if (!force && state.built && Date.parse(cur.at) <= Date.parse(state.built)) { console.log("nothing new since", state.built); return; }

  saveSnap(cur);
  let snaps = listSnaps();
  prune(snaps);
  snaps = listSnaps();

  const curT = Date.parse(cur.at);
  let base = null;
  for (const p of snaps) {
    const t = Date.parse(readSnapAt(p));
    if (t <= curT - 20 * 3600e3) base = p;
  }
  const baseSnap = base ? readSnap(base) : null;
  const baseMap = {};
  if (baseSnap) for (const [b, rows] of Object.entries(baseSnap.boards)) baseMap[b] = new Map(rows.map((r) => [r[0], r]));

  const players = new Map();
  for (const [b, rows] of Object.entries(cur.boards)) {
    for (const r of rows) {
      let p = players.get(r.uid);
      if (!p) players.set(r.uid, (p = { uid: r.uid, name: r.name, avatar: r.avatar, boards: [] }));
      if (r.name) p.name = r.name;
      if (r.avatar) p.avatar = r.avatar;
      const bm = baseMap[b];
      const old = bm && bm.get(r.uid);
      r.drank = bm ? (old ? String(old[1] - r.rank) : "N") : "";
      r.drating = old ? String(r.rating - old[2]) : "";
      p.boards.push([b, r.rank, r.rating, r.won, r.lost, r.pct, r.drank, r.drating]);
    }
  }

  const today = day(cur.at);
  for (const p of players.values()) {
    if (!p.name) continue;
    const list = state.names[p.uid] || [];
    const last = list[list.length - 1];
    if (last && last[0] === p.name) last[2] = today;
    else list.push([p.name, today, today]);
    state.names[p.uid] = list.slice(-10);
  }

  const daily = new Map();
  for (const p of snaps) daily.set(day(readSnapAt(p)), p);
  const hist = new Map();
  for (const [d, p] of [...daily.entries()].sort()) {
    const s = readSnap(p);
    for (const [b, rows] of Object.entries(s.boards)) {
      for (const [uid, rank, rating] of rows) {
        if (!players.has(uid)) continue;
        let m = hist.get(uid);
        if (!m) hist.set(uid, (m = {}));
        (m[b] ||= []).push(`${d.replace(/-/g, "")},${rating},${rank}`);
      }
    }
  }

  const files = [];
  const boardsMeta = [];
  for (const [b, rows] of Object.entries(cur.boards)) {
    const text = rows.map((r) => [r.name ? nameKey(r.name) : "", r.rank, r.uid, r.name, r.rating, r.won, r.lost, r.pct, r.drank, r.drating, r.avatar].join("\t")).join("\n");
    files.push({ key: "ladder:" + b, value: text });
    boardsMeta.push({ board: b, season: cur.season, players: rows.length, updated: curT / 1000, compared: baseSnap ? Date.parse(baseSnap.at) / 1000 : null });
  }

  const summary = { at: cur.at, compared: baseSnap ? baseSnap.at : null, boards: {} };
  if (baseSnap) {
    for (const [b, rows] of Object.entries(cur.boards)) {
      const moved = rows.filter((r) => r.name && r.drating !== "" && r.won + r.lost >= 5);
      const pick = (arr) => arr.slice(0, 8).map((r) => ({ name: r.name, key: nameKey(r.name), rank: r.rank, drank: r.drank, drating: +r.drating, avatar: r.avatar }));
      summary.boards[b] = {
        climbers: pick([...moved].filter((r) => +r.drating > 0).sort((x, y) => +y.drating - +x.drating)),
        fallers: pick([...moved].filter((r) => +r.drating < 0).sort((x, y) => +x.drating - +y.drating)),
        entered: rows.filter((r) => r.name && r.drank === "N" && r.rank <= 500).slice(0, 8).map((r) => ({ name: r.name, key: nameKey(r.name), rank: r.rank, avatar: r.avatar })),
      };
    }
  }
  files.push({ key: "ladder:summary", value: JSON.stringify(summary) });

  const shards = Array.from({ length: SHARDS }, () => []);
  for (const p of players.values()) {
    if (!p.name) continue;
    const key = nameKey(p.name);
    const h = hist.get(p.uid) || {};
    const histStr = Object.entries(h).map(([b, pts]) => `${b}=${pts.slice(-HIST_DAYS).join(";")}`).join("|");
    const former = (state.names[p.uid] || []).filter((x) => x[0] !== p.name).map((x) => `${clean(x[0])},${x[1]},${x[2]}`).join(";");
    shards[shardOf(key)].push([key, p.uid, p.name, p.avatar, p.boards.map((x) => x.join(",")).join("|"), histStr, former].join("\t"));
  }
  shards.forEach((lines, i) => files.push({ key: "ladder:p:" + i, value: lines.join("\n") }));
  const best = new Map();
  for (const p of players.values()) {
    if (!p.name) continue;
    const key = nameKey(p.name);
    const r = Math.min(...p.boards.map((x) => x[1]));
    if (!best.has(key) || r < best.get(key)) best.set(key, r);
  }
  const keys = [...best.entries()].filter((x) => x[1] <= 500).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  const PART = 10000;
  const parts = Math.ceil(keys.length / PART);
  for (let i = 0; i < parts; i++) files.push({ key: "ladder:sitemap:" + i, value: keys.slice(i * PART, (i + 1) * PART).join("\n") });
  files.push({ key: "ladder:sitemap", value: JSON.stringify({ parts, day: today, players: keys.length }) });
  files.push({ key: "ladder:boards", value: JSON.stringify(boardsMeta) });

  const total = files.reduce((a, f) => a + f.value.length, 0);
  console.log(`${players.size} players, ${files.length} keys, ${(total / 1e6).toFixed(1)} MB, compared with ${baseSnap ? baseSnap.at : "nothing yet"}`);
  const bulk = path.join(STATE, "bulk.json");
  fs.writeFileSync(bulk, JSON.stringify(files));
  if (dry) { console.log("dry run, wrote", bulk); return; }
  execFileSync("npx", ["wrangler", "kv", "bulk", "put", "--remote", "--binding", "FILES", bulk], { cwd: APP, stdio: ["ignore", "inherit", "inherit"] });
  state.built = cur.at;
  fs.writeFileSync(statePath, JSON.stringify(state));
  console.log("uploaded");
}

main();
