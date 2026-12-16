import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { setData, expandLite, newestVersion } from "../public/static/js/lib.js";
import { statsBody } from "../public/static/js/views.js";
import { build } from "../public/static/js/stats.js";

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE = process.env.SITE || "https://dow4central.com";
const STATE = process.env.STATS_STATE || path.join(os.homedir(), ".local/share/dow4central/stats");
const dry = process.argv.includes("--dry");
const force = process.argv.includes("--force");
const MODES = ["", "1v1", "team"];

const rd = (p) => JSON.parse(fs.readFileSync(path.join(APP, "public", p), "utf8"));
setData(rd("static/data/names.json"), rd("static/data/units.json"), rd("static/data/icons.json"));

async function games() {
  const out = [];
  for (let i = 0; ; i++) {
    const r = await fetch(`${SITE}/api/games?part=${i}`, { headers: { "User-Agent": "dow4central-maint" } });
    if (!r.ok) throw new Error("games part " + i + ": " + r.status);
    const parts = Number(r.headers.get("X-Parts")) || 1;
    for (const g of await r.json()) {
      const meta = expandLite(g.lite);
      for (const p of meta.players) p.won = g.winner === null ? null : p.team === g.winner;
      out.push({ id: g.id, meta, played: g.played, map: g.map, version: g.version, winner: g.winner, duration: g.duration || 0 });
    }
    if (i + 1 >= parts) return out;
  }
}

function early(html, n) {
  if (n >= 50) return html;
  const note = `<p class="early"><b>Early numbers from ${n} game${n === 1 ? "" : "s"}.</b> With this few games, one result can swing a percentage a lot. Treat them as a first look, not a verdict.</p>`;
  const i = html.indexOf("</div>", html.indexOf('class="head'));
  return i < 0 ? html : html.slice(0, i + 6) + note + html.slice(i + 6);
}

async function main() {
  fs.mkdirSync(STATE, { recursive: true });
  const statePath = path.join(STATE, "state.json");
  const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, "utf8")) : { hashes: {} };
  const gs = await games();
  if (!gs.length) { console.log("no games"); return; }
  const nv = newestVersion(gs.map((g) => g.version));
  const versions = build(gs, "", "").versions;
  const files = [];
  const hashes = {};
  for (const patch of ["", ...versions]) {
    for (const mode of MODES) {
      const key = `stats:v:${patch}|${mode}`;
      const html = early(statsBody(gs, patch, mode, nv), gs.length);
      const hash = crypto.createHash("sha1").update(html).digest("hex");
      hashes[key] = hash;
      if (force || state.hashes[key] !== hash) files.push({ key, value: html });
    }
  }
  const meta = JSON.stringify({ at: Math.floor(Date.now() / 1000), games: gs.length, newest: nv, versions });
  if (files.length) files.push({ key: "stats:meta", value: meta });
  console.log(`${gs.length} games, ${Object.keys(hashes).length} views, ${files.length} keys changed`);
  if (!files.length) return;
  const bulk = path.join(STATE, "bulk.json");
  fs.writeFileSync(bulk, JSON.stringify(files));
  if (dry) { console.log("dry run, wrote", bulk); return; }
  execFileSync("npx", ["wrangler", "kv", "bulk", "put", "--remote", "--binding", "FILES", bulk], { cwd: APP, stdio: ["ignore", "inherit", "inherit"] });
  state.hashes = hashes;
  fs.writeFileSync(statePath, JSON.stringify(state));
  console.log("uploaded");
}

main().catch((e) => { console.error(e); process.exit(1); });
