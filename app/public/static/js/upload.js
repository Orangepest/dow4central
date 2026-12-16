import { parse, sha256, ReplayError, MIN_TICKS } from "./parse.js";
import { makeLite } from "./lib.js";

const $ = (s) => document.querySelector(s);
const box = $(".uploader");
const endpoint = box.dataset.endpoint, csrf = box.dataset.csrf;
const keep = (k, v) => {
  try {
    if (v === undefined) return JSON.parse(localStorage.getItem("dr." + k));
    localStorage.setItem("dr." + k, JSON.stringify(v));
  } catch {
    return null;
  }
};
let files = [];
const drop = $("#drop"), input = $("#file"), go = $("#go"), queue = $("#queue");
const bal = $("#balance"), hash = $("#hash"), hw = $("#hashwrap");
bal.checked = !!keep("balance");
hash.value = keep("hash") || "";
hw.hidden = !bal.checked;
bal.addEventListener("change", () => { hw.hidden = !bal.checked; keep("balance", bal.checked); });
hash.addEventListener("change", () => keep("hash", hash.value.trim()));
const li = (name, text, cls) => {
  const e = document.createElement("li");
  const a = document.createElement("span");
  a.textContent = name;
  const b = document.createElement("span");
  b.textContent = text;
  if (cls) e.className = cls;
  e.append(a, b);
  return e;
};
const pick = (list) => {
  files = [...list].filter((f) => /\.replay$/i.test(f.name));
  queue.replaceChildren(...files.map((f) => li(f.name, (f.size / 1048576).toFixed(1) + " MB")));
  if (list.length && !files.length) queue.replaceChildren(li("Only .replay files can be uploaded.", "", "bad"));
  go.disabled = !files.length;
};
drop.addEventListener("click", () => input.click());
drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); pick(e.dataTransfer.files); });
input.addEventListener("change", () => pick(input.files));

async function one(f, row) {
  const status = row.lastChild;
  const bad = (msg) => { status.textContent = msg; row.className = "bad"; };
  if (f.size > 20 * 1024 * 1024) return bad("replay is bigger than 20 MB");
  status.textContent = "reading";
  const bytes = new Uint8Array(await f.arrayBuffer());
  let meta;
  try {
    meta = await parse(bytes);
  } catch (e) {
    return bad(e instanceof ReplayError ? e.message : "could not read this file");
  }
  if (meta.ticks < MIN_TICKS) return bad("this replay is empty or under 30 seconds long. That usually means the match never started, or the game closed while it was loading");
  status.textContent = "uploading";
  const fd = new FormData();
  fd.append("sha", await sha256(bytes));
  fd.append("kcover", String(meta.killlog ? meta.killlog.to : -1));
  fd.append("lite", JSON.stringify(makeLite(meta)));
  if (typeof CompressionStream === "function") {
    const gz = (b) => new Response(b.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    fd.append("gz", "1");
    fd.append("rawsize", String(f.size));
    fd.append("meta", await gz(new Blob([JSON.stringify(meta)])), "meta.json.gz");
    fd.append("file", await gz(f), f.name);
  } else {
    fd.append("meta", JSON.stringify(meta));
    fd.append("file", f, f.name);
  }
  const qs = new URLSearchParams({
    title: $("#title").value.trim(), played: String(f.lastModified || 0),
    balance: bal.checked ? (hash.value.trim().replace(/^#/, "") || "yes") : "", spectator: $("#spectator").checked ? "1" : "",
    tournament: $("#tour") ? $("#tour").value : "", round: $("#round") ? $("#round").value.trim() : "",
  });
  const res = await fetch(endpoint + "?" + qs, { method: "POST", headers: { "X-CSRF": csrf }, body: fd });
  const d = await res.json().catch(() => ({ error: "upload failed (" + res.status + ")" }));
  status.replaceChildren();
  if (d.url) {
    const a = document.createElement("a");
    a.href = d.url;
    a.textContent = res.ok ? (d.updated ? "kill data added: " : "") + d.map + ", " + d.players.map((p) => p.name).join(" vs ") : "already uploaded, open it";
    status.append(a);
    row.className = res.ok ? "ok" : "";
  } else bad(d.error || "failed");
}

go.addEventListener("click", async () => {
  go.disabled = true;
  const rows = [...queue.children];
  for (let i = 0; i < files.length; i++) {
    try {
      await one(files[i], rows[i]);
    } catch {
      rows[i].lastChild.textContent = "network error";
      rows[i].className = "bad";
    }
  }
  files = [];
  input.value = "";
});
