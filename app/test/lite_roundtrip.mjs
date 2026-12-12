import { readFileSync } from "node:fs";
import { parse } from "../public/static/js/parse.js";
import { makeLite, expandLite } from "../public/static/js/lib.js";
let bad = 0;
for (const f of process.argv.slice(2)) {
  const m = await parse(readFileSync(f));
  const lite = makeLite(m);
  const back = expandLite(JSON.parse(JSON.stringify(lite)));
  const a = JSON.stringify(m.players.map(({ events, ...p }) => ({ ...p, events })));
  const b = JSON.stringify(back.players.map(({ events, ...p }) => ({ ...p, events })));
  const keysA = JSON.stringify(m.players.map((p) => Object.keys(p).sort()));
  const keysB = JSON.stringify(back.players.map((p) => Object.keys(p).sort()));
  const sameEv = JSON.stringify(m.players.map((p) => p.events)) === JSON.stringify(back.players.map((p) => p.events));
  if (!sameEv || a !== b || keysA !== keysB) { bad++; console.log("FAIL", f, sameEv, keysA, keysB); }
  else console.log("ok", f.split("/").pop(), "full", JSON.stringify(m).length, "lite", JSON.stringify(lite).length);
}
process.exit(bad ? 1 : 0);
