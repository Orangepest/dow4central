import { readFileSync } from "node:fs";
import { parse } from "../public/static/js/parse.js";

const [, , pyJson, ...files] = process.argv;
const want = JSON.parse(readFileSync(pyJson, "utf8"));
let bad = 0;

function diff(a, b, path, out) {
  if (typeof a === "number" && typeof b === "number") {
    if (Math.abs(a - b) > 1e-9) out.push(`${path}: js=${a} py=${b}`);
    return;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    if (a !== b) out.push(`${path}: js=${JSON.stringify(a)} py=${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return out.push(`${path}: array mismatch`);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (!(k in a)) out.push(`${path}.${k}: missing in js`);
    else if (!(k in b)) out.push(`${path}.${k}: missing in py`);
    else diff(a[k], b[k], `${path}.${k}`, out);
  }
}

for (const f of files) {
  const name = f.split("/").pop();
  const got = await parse(readFileSync(f));
  const out = [];
  diff(got, want[name], name, out);
  if (out.length) {
    bad++;
    console.log(`FAIL ${name} (${out.length} differences)`);
    for (const l of out.slice(0, 15)) console.log("  " + l);
  } else console.log(`ok   ${name}  ${got.map} ${got.duration}s players=${got.players.length} kills=${got.killlog ? got.killlog.kills.length : 0}`);
}
process.exit(bad ? 1 : 0);
