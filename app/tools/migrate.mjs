import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { parse, sha256, MIN_TICKS } from "../public/static/js/parse.js";
import { makeLite, nameKey } from "../public/static/js/lib.js";

const [, , dumpPath, filesDir, outDir, ...admins] = process.argv;
const D = JSON.parse(readFileSync(dumpPath, "utf8"));
mkdirSync(outDir, { recursive: true });
const q = (v) => (v === null || v === undefined ? "null" : typeof v === "number" ? String(v) : typeof v === "boolean" ? (v ? "1" : "0") : "'" + String(v).replace(/'/g, "''") + "'");
const ins = (table, row) => `insert or replace into ${table}(${Object.keys(row).join(",")}) values(${Object.values(row).map(q).join(",")});`;
const sql = [];
const kv = [];
const keep = new Set();
for (const u of D.users) sql.push(ins("users", { steam_id: u.steam_id, name: u.name, avatar: u.avatar, created: u.created, last_login: u.last_login, banned: u.banned || 0 }));
for (const a of admins) sql.push(ins("admins", { steam_id: a }));
for (const r of D.replays) {
  const path = `${filesDir}/${r.id}.replay`;
  if (!existsSync(path)) { console.log("skip, no file", r.id); continue; }
  const bytes = readFileSync(path);
  const meta = await parse(bytes);
  if (meta.ticks < MIN_TICKS) { console.log("skip, too short", r.id, r.map); continue; }
  keep.add(r.id);
  const lite = makeLite(meta);
  const sha = await sha256(bytes);
  sql.push(ins("replays", {
    id: r.id, sha256: sha, uploader_id: r.uploader_id, uploaded: r.uploaded, played: r.played, title: r.title, version: meta.version,
    scenario: meta.scenario, map: meta.map, duration: meta.duration, single: meta.single ? 1 : 0, balance: r.balance, spectator: r.spectator,
    size: bytes.length, downloads: r.downloads || 0, source: r.source || "upload", match_id: r.match_id, winner_team: r.winner_team,
    lite: JSON.stringify(lite), stream: meta.stream, kcover: meta.killlog ? meta.killlog.to : -1,
  }));
  for (const p of meta.players) {
    const old = D.replay_players.find((x) => x.replay_id === r.id && x.slot === p.slot) || {};
    sql.push(ins("replay_players", {
      replay_id: r.id, slot: p.slot, team: p.team, name: p.name, name_key: nameKey(p.name), faction: p.faction, commander: p.commander,
      opm: p.opm, units: p.units, lost: p.lost, won: old.won === undefined ? (p.won === null ? null : p.won ? 1 : 0) : old.won, steam_id: old.steam_id || null,
    }));
  }
  kv.push({ key: "file:" + r.id, value: bytes.toString("base64"), base64: true });
  kv.push({ key: "meta:" + r.id, value: JSON.stringify(meta) });
  console.log("ok", r.id, meta.map, meta.duration + "s", (bytes.length / 1048576).toFixed(1) + " MB");
}
const mine = (t, f) => D[t].filter(f);
for (const c of mine("comments", (c) => keep.has(c.replay_id))) sql.push(ins("comments", c));
for (const c of mine("reviews", (c) => keep.has(c.replay_id))) sql.push(ins("reviews", c));
for (const c of mine("review_requests", (c) => keep.has(c.replay_id))) sql.push(ins("review_requests", c));
for (const c of D.inquiries) sql.push(ins("inquiries", c));
for (const c of D.player_claims) sql.push(ins("player_claims", c));
for (const c of D.matches) sql.push(ins("matches", c));
for (const c of D.match_players) sql.push(ins("match_players", c));
writeFileSync(`${outDir}/data.sql`, sql.join("\n") + "\n");
writeFileSync(`${outDir}/kv.json`, JSON.stringify(kv));
console.log(`${keep.size} replays, ${sql.length} sql rows, ${kv.length} kv entries`);
