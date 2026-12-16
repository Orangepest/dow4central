import { readFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { homedir } from "node:os";

const ACCOUNT = process.env.CF_ACCOUNT;
const NS = "be5c2002696649b298988b3fcc092d26";
const DB = "2fd850e1-8edc-407f-8f81-885adf382b2e";
const token = process.env.CF_TOKEN || readFileSync(homedir() + "/.config/.wrangler/config/default.toml", "utf8").match(/oauth_token = "([^"]+)"/)[1];
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;
const auth = { Authorization: "Bearer " + token };
const limit = Number(process.argv[2] || 1e9);
const verify = process.argv.includes("--verify");
const dry = process.argv.includes("--dry");

async function sql(q, params = []) {
  const r = await fetch(`${API}/d1/database/${DB}/query`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ sql: q, params }) });
  const d = await r.json();
  if (!d.success) throw new Error("d1: " + JSON.stringify(d.errors));
  return d.result[0].results;
}

async function getRaw(key) {
  const k = encodeURIComponent(key);
  const m = await fetch(`${API}/storage/kv/namespaces/${NS}/metadata/${k}`, { headers: auth }).then((r) => r.json());
  const v = await fetch(`${API}/storage/kv/namespaces/${NS}/values/${k}`, { headers: auth });
  if (v.status === 404) return null;
  if (!v.ok) throw new Error(`get ${key}: ${v.status}`);
  return { bytes: Buffer.from(await v.arrayBuffer()), z: !!(m.result && m.result.z) };
}

async function putGz(key, gz) {
  const fd = new FormData();
  fd.append("value", new Blob([gz]));
  fd.append("metadata", JSON.stringify({ z: 1 }));
  const r = await fetch(`${API}/storage/kv/namespaces/${NS}/values/${encodeURIComponent(key)}`, { method: "PUT", headers: auth, body: fd });
  const d = await r.json();
  if (!d.success) throw new Error(`put ${key}: ` + JSON.stringify(d.errors));
}

async function pack(key, sha) {
  const got = await getRaw(key);
  if (!got) return { missing: true, n: 0 };
  if (got.z) {
    if (sha && createHash("sha256").update(gunzipSync(got.bytes)).digest("hex") !== sha) throw new Error(`${key}: stored gzip does not match the database`);
    return { n: got.bytes.length, already: true };
  }
  if (sha && createHash("sha256").update(got.bytes).digest("hex") !== sha) throw new Error(`${key}: sha256 does not match the database, left alone`);
  const gz = gzipSync(got.bytes, { level: 9 });
  if (!gunzipSync(gz).equals(got.bytes)) throw new Error(`${key}: round trip failed, left alone`);
  if (!dry) await putGz(key, gz);
  return { n: gz.length, raw: got.bytes.length };
}

if (verify) {
  const site = process.env.SITE || "https://dow4central.com";
  const all = await sql("select id, sha256 from replays where stored is not null");
  let bad = 0;
  for (const r of all) {
    const res = await fetch(`${site}/r/${r.id}/download`, { method: "GET", headers: { "Accept-Encoding": "identity", "User-Agent": "dow4central-verify" } });
    const got = createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex");
    const m = await fetch(`${site}/api/replays/${r.id}`).then((x) => x.json()).catch(() => null);
    if (got !== r.sha256 || !m || !m.players) { bad++; console.log(r.id, "BAD", res.status, got.slice(0, 12), r.sha256.slice(0, 12), !!m); }
  }
  console.log(`verified ${all.length - bad}/${all.length}`);
  process.exit(bad ? 1 : 0);
}
const rows = await sql("select id, sha256, size from replays where stored is null order by uploaded limit ?", [limit]);
let before = 0, after = 0, done = 0;
for (const r of rows) {
  try {
    const f = await pack("file:" + r.id, r.sha256);
    const m = await pack("meta:" + r.id, null);
    if (f.missing) { console.log(r.id, "file missing, skipped"); continue; }
    before += (f.raw || f.n) + (m.raw || m.n);
    after += f.n + m.n;
    if (!dry) await sql("update replays set stored=? where id=? and stored is null", [f.n + m.n, r.id]);
    done++;
    console.log(r.id, `${((f.raw || f.n) / 1e6).toFixed(2)} MB -> ${(f.n / 1e6).toFixed(2)} MB, meta ${((m.raw || m.n) / 1e6).toFixed(2)} -> ${(m.n / 1e6).toFixed(2)}`);
  } catch (e) {
    console.log(r.id, "ERROR", e.message);
  }
}
console.log(`${dry ? "dry run: " : ""}${done}/${rows.length} replays, ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
