import { FACTIONS, TPS, pyRound, clean } from "./parse.js";

export { FACTIONS, TPS, pyRound, clean };
export const PREFIX = "";
export const DOMINION_RATE = 10;

let NAMES = {};
let UNITS = {};
let ICONS = {};
const ICACHE = new Map();
const FALLBACK = new Map();
const UCACHE = new Map();

export function setData(names, units, icons) {
  NAMES = names || {};
  UNITS = units || {};
  if (icons) {
    ICONS = icons;
    ICACHE.clear();
  }
  for (const v of Object.values(UNITS)) {
    if ("req" in v) v.value = pyRound((v.req || 0) + (v.power || 0) + (v.waaagh || 0) + (v.dominion || 0) * DOMINION_RATE);
  }
  FALLBACK.clear();
  UCACHE.clear();
}

export function h(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
}

export function u(path = "") {
  return PREFIX + path;
}

export function quote(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%2F/g, "/");
}

export function mmss(sec) {
  sec = Math.trunc(Number(sec) || 0);
  const pad = (n) => String(n).padStart(2, "0");
  if (sec >= 3600) return `${Math.floor(sec / 3600)}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}`;
  return `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
}

export function mmssRound(sec) {
  sec = pyRound(sec || 0);
  return `${Math.floor(sec / 60)}:${String(((sec % 60) + 60) % 60).padStart(2, "0")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dayMonYear(t) {
  const d = new Date((t || 0) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function dayMonYearTime(t) {
  const d = new Date((t || 0) * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${dayMonYear(t)}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function ymd(t) {
  return new Date((t || 0) * 1000).toISOString().slice(0, 10);
}

export function now() {
  return Date.now() / 1000;
}

export function ago(t) {
  const s = now() - (t || 0);
  if (s < 90) return "just now";
  if (s < 5400) return `${pyRound(s / 60)} min ago`;
  if (s < 24 * 3600) return `${pyRound(s / 3600)} h ago`;
  if (s < 21 * 86400) {
    const d = Math.max(1, Math.floor(s / 86400));
    return `${d} day${d === 1 ? "" : "s"} ago`;
  }
  return dayMonYear(t);
}

export function iso(t) {
  return new Date((t || 0) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function verShort(v) {
  const m = /^([\d.]+)\+(\d+)/.exec(v || "");
  return m ? `${m[1]} (${m[2]})` : v || "?";
}

export function versionKey(v) {
  return ((v || "").match(/\d+/g) || []).slice(0, 5).map(Number);
}

export function cmpVersion(a, b) {
  const x = versionKey(a), y = versionKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (i >= x.length) return -1;
    if (i >= y.length) return 1;
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return 0;
}

export function newestVersion(versions) {
  let best = "";
  let first = true;
  for (const v of versions) {
    if (first || cmpVersion(v, best) > 0) best = v;
    first = false;
  }
  return best;
}

export function jsonScript(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

export function fmtG(v) {
  if (v === null || v === undefined) return "";
  if (Number.isInteger(v)) return String(v);
  const s = Number(v.toPrecision(6));
  if (Math.abs(s) >= 1e6 || (Math.abs(s) < 1e-4 && s !== 0)) {
    return s.toExponential().replace(/e([+-])(\d)$/, "e$10$2");
  }
  return String(s);
}

export function fmtComma(x) {
  const r = pyRound(x);
  return r.toLocaleString("en-US");
}

export function iconKey(ident) {
  if (!ident) return null;
  if (Object.prototype.hasOwnProperty.call(ICONS, ident)) return ICONS[ident];
  if (ICACHE.has(ident)) return ICACHE.get(ident);
  const parts = ident.split("_");
  let hit = null;
  for (let n = parts.length - 1; n > 2 && !hit; n--) {
    const stem = parts.slice(0, n).join("_") + "_";
    for (const k in ICONS) {
      if (k.startsWith(stem)) {
        hit = ICONS[k];
        break;
      }
    }
  }
  ICACHE.set(ident, hit);
  return hit;
}

export function icon(ident, cls = "ic") {
  const k = iconKey(ident);
  return k ? `<img class="${cls}" src="${h(u("/static/img/i/" + k + ".webp"))}" alt="" loading="lazy" decoding="async">` : `<span class="${cls} noic" aria-hidden="true"></span>`;
}

export const RES_NAME = { req: "Requisition", power: "Power", dominion: "Dominion", waaagh: "Waaagh!" };
const RES_IMG = { req: "generic_icon_requisition", power: "generic_icon_power", dominion: "generic_icon_dominion" };

export function resIcon(r) {
  if (RES_IMG[r]) return `<img class="ri" src="${h(u("/static/img/i/" + RES_IMG[r] + ".webp"))}" alt="${h(RES_NAME[r])}" title="${h(RES_NAME[r])}">`;
  return `<b class="ri wa" title="${h(RES_NAME[r] || r)}">W</b>`;
}

export function resVal(n, r) {
  return `<span class="rv ${h(r)}">${resIcon(r)}${fmtComma(n)}</span>`;
}

export function costHtml(c, keys = ["req", "power", "dominion", "waaagh"]) {
  const out = keys.filter((r) => (c[r] || 0) >= 0.5).map((r) => resVal(c[r], r));
  return out.length ? out.join("") : '<span class="mute">0</span>';
}

export function fmt2(x) {
  return x.toFixed(2);
}

export function nameKey(name) {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function display(ident) {
  if (!ident) return "";
  if (Object.prototype.hasOwnProperty.call(NAMES, ident)) return NAMES[ident];
  if (FALLBACK.has(ident)) return FALLBACK.get(ident);
  const parts = ident.split("_");
  let found = null;
  for (let n = parts.length - 1; n > 2; n--) {
    const stem = parts.slice(0, n).join("_") + "_";
    for (const k in NAMES) {
      if (k.startsWith(stem)) { found = NAMES[k]; break; }
    }
    if (found) break;
  }
  if (!found) {
    const words = parts.slice(2).filter((w) => !["default", "standard", "s1", "uniq"].includes(w));
    found = titleCase(words.join(" ")) || ident;
  }
  FALLBACK.set(ident, found);
  return found;
}

function titleCase(s) {
  return s.replace(/[A-Za-z]+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

export function commanderName(ident) {
  return ident ? display(ident) : "";
}

export function unitInfo(ident) {
  if (Object.prototype.hasOwnProperty.call(UNITS, ident)) return UNITS[ident];
  if (UCACHE.has(ident)) return UCACHE.get(ident);
  const parts = (ident || "").split("_");
  let hit = null;
  for (let n = parts.length - 1; n > 2; n--) {
    const stem = parts.slice(0, n).join("_") + "_";
    for (const k in UNITS) {
      if (k.startsWith(stem)) { hit = UNITS[k]; break; }
    }
    if (hit) break;
  }
  const v = hit || { value: 150, kind: "infantry", phase: "", role: "" };
  UCACHE.set(ident, v);
  return v;
}

export function median(xs) {
  const v = xs.filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function quantiles4(data) {
  const ld = data.length, m = ld + 1, n = 4, out = [];
  for (let i = 1; i < n; i++) {
    let j = Math.floor((i * m) / n);
    j = j < 1 ? 1 : j > ld - 1 ? ld - 1 : j;
    const delta = i * m - j * n;
    out.push((data[j - 1] * (n - delta) + data[j] * delta) / n);
  }
  return out;
}

export function spread(xs) {
  const v = xs.filter((x) => x !== null && x !== undefined).sort((a, b) => a - b);
  if (!v.length) return null;
  if (v.length < 4) return { p25: v[0], p50: median(v), p75: v[v.length - 1], n: v.length };
  const q = quantiles4(v);
  return { p25: q[0], p50: q[1], p75: q[2], n: v.length };
}

export function counterMostCommon(map) {
  return [...map.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1]).map((x) => x[0]);
}

export function fac(code, withName = false) {
  const name = FACTIONS[code] || "Unknown faction";
  const sw = `<i class="sw ${h(code || "none")}" title="${h(name)}" aria-hidden="true"></i>`;
  return sw + (withName ? h(name) : `<span class="vh">${h(name)}</span>`);
}

export function playersHtml(players, link = true) {
  const teams = new Map();
  for (const p of players) {
    const k = p.team || p.slot;
    if (!teams.has(k)) teams.set(k, []);
    teams.get(k).push(p);
  }
  const out = [];
  let i = 0;
  for (const team of teams.values()) {
    if (i++) out.push('<span class="vs">vs</span>');
    const names = team.map((p) => {
      let label = h(p.name);
      if (link && p.name !== "AI Player") label = `<a href="${h(u("/p/" + quote(nameKey(p.name))))}">${label}</a>`;
      const cls = p.won === 1 || p.won === true ? "pl won" : "pl";
      return `<span class="${cls}">${fac(p.faction)}${label}</span>`;
    });
    out.push(names.join(" &amp; "));
  }
  return out.join("");
}

const NORES = '<span class="mute" title="Not recorded. Only surrenders are saved in the replay.">–</span>';

export function resultText(r, players) {
  if (r.winner_team === null || r.winner_team === undefined) return NORES;
  const win = players.filter((p) => p.team === r.winner_team).map((p) => p.name);
  return win.length ? `<span class="spoil">${h(win.join(" & "))} won</span>` : NORES;
}

export function replayTable(rows, players, ccount, newest, empty = "No replays match.", reviewed = new Set()) {
  if (!rows.length) return `<p class="empty">${h(empty)}</p>`;
  const body = rows.map((r) => {
    const ps = players.get(r.id) || [];
    const old = r.version !== newest;
    const rev = reviewed.has(r.id)
      ? `<a class="rev" href="${h(u("/r/" + r.id))}#take"><img src="${h(u("/static/img/logo.jpg"))}" alt="" width="16" height="16">Bikerush reviewed</a>`
      : "";
    const tour = r.tname ? `<a class="tag" href="${h(u("/t/" + r.tslug))}">${h(r.tname)}${r.t_round ? ", " + h(r.t_round) : ""}</a>` : "";
    const note = r.title || r.source === "ranked"
      ? `<span class="note">${h((r.source === "ranked" ? "Ranked. " : "") + (r.title || ""))}</span>` : "";
    return `<tr><td class="map"><a href="${h(u("/r/" + r.id))}">${h(r.map)}</a>${tour}${rev}${note}</td><td class="players">${playersHtml(ps)}</td><td>${resultText(r, ps)}</td>`
      + `<td class="num">${mmss(r.duration)}</td><td class="patch${old ? " old" : ""}" title="${h(r.version)}">${old ? "old patch" : h(verShort(r.version))}</td><td class="num">${ccount.get(r.id) || ""}</td>`
      + `<td class="when"><time datetime="${iso(r.played)}">${h(ago(r.played))}</time></td></tr>`;
  });
  return '<div class="scroll"><table class="ledger"><thead><tr><th>Map</th><th>Players</th><th title="Click a result to reveal it">Result</th>'
    + '<th class="num">Length</th><th>Patch</th><th class="num" title="Comments">Talk</th><th>Played</th>'
    + `</tr></thead><tbody>${body.join("")}</tbody></table></div>`;
}

const URL_RE = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;
export const TIME_RE = /(?<![\d:])(\d{1,2}):([0-5]\d)(?![\d:])/g;

export function renderComment(body, duration) {
  const paras = [];
  for (const block of body.trim().split(/\n\s*\n/)) {
    const lines = block.split("\n");
    const isQuote = lines.every((l) => l.startsWith(">"));
    const text = lines.map((l) => (isQuote ? l.slice(1).replace(/^\s+/, "") : l)).join("\n");
    let t = h(text);
    t = t.replace(URL_RE, (m) => `<a href="${m}" rel="nofollow ugc noopener" target="_blank">${m}</a>`);
    t = t.replace(TIME_RE, (m, a, b) => {
      const sec = Number(a) * 60 + Number(b);
      if (duration && sec > duration + 5) return m;
      return `<a class="ts" href="#t=${sec}" data-t="${sec}">${m}</a>`;
    });
    t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/\n/g, "<br>");
    paras.push(isQuote ? `<blockquote>${t}</blockquote>` : `<p>${t}</p>`);
  }
  return paras.join("");
}

export function preview(body, n = 140) {
  let t = body.replace(/\*\*(.+?)\*\*/g, "$1");
  t = t.replace(/^>\s?/gm, "");
  t = t.replace(/\s+/g, " ").trim();
  const cp = Array.from(t);
  return cp.slice(0, n).join("") + (cp.length > n ? "…" : "");
}

export function pctHtml(pct) {
  if (pct === null || pct === undefined) return "";
  const cls = pct >= 70 ? "hi" : pct <= 30 ? "lo" : "";
  return `<span class="pct ${cls}" title="Better than ${pct}% of player-games on the site">`
    + `<svg viewBox="0 0 40 6" aria-hidden="true"><rect class="trk" width="40" height="6"/><rect class="fil" width="${Math.max(1, pyRound(pct * 0.4))}" height="6"/></svg>${pct}</span>`;
}

const KINDS = ["unit", "research", "lost", "req", "power", "strat", "structure_lost"];
const PKEYS = ["slot", "team", "name", "faction", "commander", "orders", "opm", "units", "lost", "research", "strats", "req", "power", "perf", "won"];

export function makeLite(meta) {
  const strings = [], idx = new Map();
  const sid = (s) => {
    if (!idx.has(s)) {
      idx.set(s, strings.length);
      strings.push(s);
    }
    return idx.get(s);
  };
  const players = meta.players.map((p) => {
    const o = {};
    for (const k of PKEYS) o[k] = p[k] === undefined ? null : p[k];
    o.ev = p.events.map((e) => [e[0], Math.max(0, KINDS.indexOf(e[1])), sid(e[2])]);
    return o;
  });
  return {
    v: 1, version: meta.version, scenario: meta.scenario, map: meta.map, duration: meta.duration, ticks: meta.ticks,
    single: meta.single, parser: meta.parser, result: meta.result, spectators: meta.spectators, stream: meta.stream,
    kl: meta.killlog ? 1 : 0, seed: meta.seed === undefined ? null : meta.seed, strings, players,
  };
}

export function expandLite(lite) {
  const players = lite.players.map((p) => {
    const o = {};
    for (const k of PKEYS) o[k] = p[k];
    o.events = p.ev.map((e) => [e[0], KINDS[e[1]], lite.strings[e[2]]]);
    return o;
  });
  return {
    version: lite.version, scenario: lite.scenario, map: lite.map, duration: lite.duration, ticks: lite.ticks, single: lite.single,
    parser: lite.parser, result: lite.result, spectators: lite.spectators || [], stream: lite.stream, killlog: lite.kl ? true : null, players,
  };
}
