import { EmailMessage } from "cloudflare:email";
import names from "../public/static/data/names.json";
import units from "../public/static/data/units.json";
import icons from "../public/static/data/icons.json";
import unitPages from "./unitpages.json";
import patchNotes from "./patchnotes.json";
import {
  FACTIONS, TPS, pyRound, clean, h, u, quote, mmss, ago, iso, ymd, dayMonYearTime, verShort, cmpVersion, newestVersion, jsonScript,
  nameKey, display, commanderName, fac, replayTable, renderComment, preview, TIME_RE, setData, expandLite, now, dayMonYear,
  icon, iconKey, resIcon, resVal, costHtml, unitInfo, fmtComma, DOMINION_RATE,
} from "../public/static/js/lib.js";
import { pyFloat } from "../public/static/js/views.js";

setData(names, units, icons);

const STEAM_OPENID = "https://steamcommunity.com/openid/login";
const COOKIE = "dr_s";
const STATE_COOKIE = "dr_st";
const SESSION_SECONDS = 60 * 86400;
const PER_PAGE = 40;
const MAX_BYTES = 20 * 1024 * 1024;
const UNITS_PUBLIC = false;
const LADDER_PUBLIC = true;
const LADDER_FACTION = { 1: "spm", 2: "ork", 3: "nec", 4: "adm" };
const SITEMAP_EXTRA = () => ["/about", ...(LADDER_PUBLIC ? ["/ladder"] : []), "/patches", ...patchNotes.map((x) => "/patches/" + x.build), ...(UNITS_PUBLIC ? ["/units", ...unitPages.units.map((x) => `/units/${x.faction}/${x.slug}`)] : [])];
const UCOST = ["req", "power", "dominion", "waaagh"];
const TYPE_NAME = { Type_Infantry: "Infantry", Type_HeavyInfantry: "Heavy infantry", Type_Vehicle: "Vehicle", Type_Walker: "Walker", Type_Bike: "Bike", Type_Cavalry: "Cavalry", Type_Hero: "Hero", Type_Monster: "Monster" };
const PHASE_NAME = { Phase_Early: "Early game", Phase_Mid: "Mid game", Phase_Late: "Late game" };
const MAX_TOTAL = 900 * 1024 * 1024;
const MIN_TICKS = 30 * TPS;
const MODS = "https://lunarmerlin.net/dow4/";
const INSTALLER = "https://lunarmerlin.net/dow4/Dow4Mods-Setup-latest.exe";
const DISCORD = "https://discord.gg/9tcbRabk7x";
const ADSENSE = "ca-pub-5491953583124992";
const AD_SLOT_REPLAY = "";
const BR_DISCORD = "https://discord.gg/dY3e8CM6Kx";
const VIDEOS = [
  ["iqCRuDrTzo0", "Ranked", "Dawn of War 4: vs the world's #1 ranked player"],
  ["9OD8sDBkcys", "Showmatch", "Bikerushownz vs Turin, ranked showdown"],
  ["M_ZdBMKHAug", "Guide", "How to play Orks like a pro: build order and tips"],
  ["ZdNiAT6AN4k", "Guide", "Beginner Space Marine guide (Chaplain)"],
  ["NzQp1SCLJhM", "Guide", "Beginner Necrons guide"],
];
const RATES = [
  ["1 hour", "£25", "One replay or one matchup, looked at properly."],
  ["2 hours", "£45", "Watch a replay, then work on what went wrong."],
  ["3 hours", "£65", "Several replays and matchups, and a practice plan for after."],
];
const EXTRAS = [
  ["Intro call, 15 minutes", "Free", "A quick chat before you book anything."],
  ["Matchup quick tip", "£5", "Tell me the matchup you keep losing and I'll tell you what to change."],
  ["Replay cast", "£10", "Send a replay and I'll cast it like a tournament game."],
  ["Build order check", "£10", "Send your build and I'll tell you what I'd change and why."],
  ["30-minute call", "£15", "Half an hour for one specific question."],
  ["Replay review", "from £15", "I go through your whole game and tell you what lost it."],
  ["Faction starter pack", "£20", "An opening and a simple game plan for a faction you are picking up."],
];
const ADS_SRC = "https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.google https://www.google.com https://*.gstatic.com https://fundingchoicesmessages.google.com https://www.googletagservices.com https://adservice.google.com";
const CSP = `default-src 'self'; script-src 'self' ${ADS_SRC}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; `
  + `font-src https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' ${ADS_SRC}; frame-src ${ADS_SRC}; `
  + "form-action 'self' https://steamcommunity.com; frame-ancestors 'none'; base-uri 'none'";

class HttpError extends Error {
  constructor(code, msg) {
    super(msg);
    this.code = code;
  }
}

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
}

function token(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function safeEq(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (a.length !== b.length || !a.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function f1(x) {
  return pyRound(x, 1).toFixed(1);
}

function teamsFirst(map, key, mk) {
  if (!map.has(key)) map.set(key, mk());
  return map.get(key);
}

let modLatest = { v: null, t: 0 };

async function latestModVersion() {
  if (Date.now() - modLatest.t < 600000) return modLatest.v;
  modLatest.t = Date.now();
  try {
    const r = await fetch("https://lunarmerlin.net/dow4/pkg/manifest.txt", { cf: { cacheTtl: 600, cacheEverything: true }, signal: AbortSignal.timeout(3000) });
    const m = /^replays\|(\d+\.\d+\.\d+)\|/m.exec(await r.text());
    if (m) modLatest.v = m[1];
  } catch {}
  return modLatest.v;
}

function semverCmp(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

class Ctx {
  constructor(req, env) {
    this.req = req;
    this.env = env;
    this.url = new URL(req.url);
    this.path = this.url.pathname;
    this.db = env.DB;
    this.site = env.SITE || this.url.origin;
    this.insecure = env.INSECURE === "1";
    this.test = env.TEST === "1";
    this._sess = undefined;
  }

  q(name, dflt = "") {
    const v = this.url.searchParams.get(name);
    return v === null || v === "" ? dflt : v;
  }

  ip() {
    return this.req.headers.get("CF-Connecting-IP") || "local";
  }

  cookies() {
    const out = {};
    for (const part of (this.req.headers.get("Cookie") || "").split(";")) {
      const i = part.indexOf("=");
      if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    return out;
  }

  cookie(name, value, maxAge) {
    const parts = [`${name}=${value}`, "Path=/", `Max-Age=${maxAge}`, "HttpOnly", "SameSite=Lax"];
    if (!this.insecure) parts.push("Secure");
    return parts.join("; ");
  }

  async session() {
    if (this._sess !== undefined) return this._sess;
    this._sess = null;
    const tok = this.cookies()[COOKIE];
    if (tok) {
      const r = await this.db.prepare(
        "select s.csrf, s.expires, u.*, (select count(*) from admins a where a.steam_id=u.steam_id) as is_admin, (select k.version from mod_keys k where k.steam_id=u.steam_id and k.version is not null order by k.last_used desc limit 1) as modver "
        + "from sessions s join users u on u.steam_id=s.steam_id where s.token_hash=?").bind(await sha(tok)).first();
      if (r && r.expires > now() && !r.banned) {
        r.admin = r.is_admin > 0;
        this._sess = r;
      }
    }
    return this._sess;
  }

  async rate(kind, key, limit, window) {
    const t = now();
    const r = await this.db.prepare("select count(*) as n from hits where kind=? and key=? and t>?").bind(kind, String(key), t - window).first();
    if (r.n >= limit) return false;
    const stmts = [this.db.prepare("insert into hits(kind, key, t) values(?,?,?)").bind(kind, String(key), t)];
    if (Math.random() < 0.02) stmts.push(this.db.prepare("delete from hits where t<?").bind(t - 2 * 86400));
    await this.db.batch(stmts);
    return true;
  }

  send(code, body, ctype = "text/html; charset=utf-8", extra = {}, init = {}) {
    const headers = new Headers({
      "Content-Type": ctype, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": CSP, "Cache-Control": "no-cache",
    });
    if (this.test) headers.set("X-Robots-Tag", "noindex");
    for (const [k, v] of Object.entries(extra)) {
      if (Array.isArray(v)) for (const one of v) headers.append(k, one);
      else headers.set(k, v);
    }
    if (body !== null && typeof body === "object" && !(body instanceof ReadableStream) && !(body instanceof ArrayBuffer)) {
      body = JSON.stringify(body);
      headers.set("Content-Type", "application/json; charset=utf-8");
    }
    return new Response(this.req.method === "HEAD" ? null : body, { status: code, headers, ...init });
  }

  async serveKv(key, ctype, extra = {}) {
    const got = await this.env.FILES.getWithMetadata(key, "stream");
    if (!got || !got.value) return null;
    if (!(got.metadata && got.metadata.z)) return this.send(200, got.value, ctype, extra);
    const vary = { ...extra, Vary: "Accept-Encoding" };
    if (/\bgzip\b/i.test(this.req.headers.get("Accept-Encoding") || "")) {
      return this.send(200, got.value, ctype, { ...vary, "Content-Encoding": "gzip" }, { encodeBody: "manual" });
    }
    return this.send(200, got.value.pipeThrough(new DecompressionStream("gzip")), ctype, vary);
  }

  text(code, msg) {
    return this.send(code, msg, "text/plain; charset=utf-8");
  }

  redirect(to, cookies = []) {
    return this.send(303, "", "text/plain", { Location: to, "Set-Cookie": cookies });
  }

  canonical() {
    const keep = new URLSearchParams();
    for (const k of ["b", "page", "patch"]) {
      const v = this.url.searchParams.get(k);
      if (v && !(k === "page" && v === "1")) keep.set(k, v);
    }
    const q = keep.toString();
    return this.url.origin + this.url.pathname + (q ? "?" + q : "");
  }

  async modBanner(s) {
    if (!s || !s.modver) return "";
    const latest = await latestModVersion();
    if (!latest || semverCmp(latest, s.modver) <= 0) return "";
    return `<div class="modupd">Your replay mod is ${h(s.modver)} and ${h(latest)} is out. Close the game and open the <b>Dow4 Mod Manager</b> to update, or <a href="${h(u("/downloads"))}">download it here</a>.</div>`;
  }

  async page(title, body, { code = 200, wide = false, og = null, script = "", noindex = false } = {}) {
    const s = await this.session();
    const who = s
      ? `<a class="me" href="${h(u("/me"))}">${s.avatar ? `<img src="${h(s.avatar)}" alt="" width="28" height="28">` : ""}<span>${h(s.name)}</span></a>`
      : `<a class="steam" href="${h(u("/login?next=" + quote(this.path + this.url.search)))}">Sign in<span class="lg"> with Steam</span></a>`;
    const path = this.path || "/";
    const nav = (href, label, cls = "") => {
      const here = path === href || (href !== "/" && path.startsWith(href)) || (href === "/" && path.startsWith("/r/"))
        || (href === "/upload" && path === "/guide") || (href === "/downloads" && path === "/mods") || (href === "/tournaments" && path.startsWith("/t/"));
      return `<a href="${h(u(href))}"${cls ? ` class="${cls}"` : ""}${here ? ' aria-current="page"' : ""}>${label}</a>`;
    };
    const links = [nav("/", "Replays"), nav("/tournaments", "Tournaments"), nav("/stats", "Stats"), ...(LADDER_PUBLIC ? [nav("/ladder", "Ladder")] : []), ...(UNITS_PUBLIC ? [nav("/units", "Units")] : []), nav("/upload", "Upload"), nav("/downloads", "Downloads")]
      .concat(s ? [nav("/u/" + s.steam_id, "Profile")] : [])
      .concat(s && s.admin ? [nav("/admin", "Admin")] : [])
      .concat([nav("/corner", `<img src="${h(u("/static/img/logo.jpg"))}" alt="" width="22" height="22"><span class="cn">Bikerush's corner</span>`, "cornerlink")]).join("");
    const find = path === "/" ? ""
      : `<form class="find" action="${h(u("/"))}" method="get" role="search"><input type="search" name="q" placeholder="Player or map" aria-label="Search replays" value="${h(this.q("q"))}"></form>`;
    const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)}</title>
${this.ogTags(title, og)}${this.test || noindex || code !== 200 ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${h(this.canonical())}">\n`}<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" sizes="64x64" href="${u("/static/img/dow4-64.png")}"><link rel="apple-touch-icon" href="${u("/static/img/dow4-180.png")}">
<script src="${u("/static/js/pre.js?2")}"></script>
${this.test ? "" : `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE}" crossorigin="anonymous"></script>`}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Michroma&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${u("/static/css/style.css?36")}">
</head>
<body>
${await this.modBanner(s)}<header class="top"><div class="bar">
<a class="brand" href="${u("/")}"><img src="${u("/static/img/dow4-64.png")}" alt="" width="32" height="32">DoW4<span>/</span>central</a>
<input type="checkbox" id="menuck" class="menuck" aria-label="Menu"><label for="menuck" class="menubtn">Menu</label>
<nav>${links}</nav>
${find}
${who}
</div></header>
${this.test ? '<div class="testbar">Preview of the new site. Data here is a copy and may be reset.</div>' : ""}<main class="${wide ? "wide" : ""}">
${body}
</main>
<footer class="foot"><div><span>Replays play back in game with <a href="${h(u("/downloads"))}">Dow4Replays or Dow4Observer</a>, on the patch they were recorded on. <a href="${DISCORD}">Discord: Dawn of War IV Tournament Hub</a></span><span>Fan site. Not affiliated with Games Workshop, King Art or Deep Silver. <a href="${h(u("/about"))}">About</a> · <a href="${h(u("/privacy"))}">Privacy</a></span></div></footer>
${script}<script type="module" src="${u("/static/js/client.js?23")}"></script>
</body>
</html>`;
    return this.send(code, doc);
  }

  ogTags(title, og) {
    og = og || {};
    const tags = [["og:site_name", "DoW4 Central"], ["og:type", "website"], ["og:title", og.title || title],
      ["og:url", this.site + this.path], ["og:description", og.description || "Dawn of War IV replays with build orders, army charts, trades and stats."]];
    let out = tags.map(([k, v]) => `<meta property="${k}" content="${h(v)}">\n`).join("");
    out += `<meta name="description" content="${h(tags[tags.length - 1][1])}">\n<meta name="theme-color" content="#101113">\n`;
    out += `<meta property="og:image" content="${h(this.site + (og.image || "/static/img/og.png"))}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">\n`;
    return out;
  }

  async form() {
    const n = Number(this.req.headers.get("Content-Length") || 0);
    if (n > 64 * 1024) return null;
    const text = await this.req.text();
    if (text.length > 64 * 1024) return null;
    const out = {};
    for (const [k, v] of new URLSearchParams(text)) if (!(k in out) && v !== "") out[k] = v;
    return out;
  }

  notFound(what = "Page not found") {
    return this.page(what, `<h1>${h(what)}</h1><p><a href="${h(u("/"))}">Back to the replays</a></p>`, { code: 404 });
  }
}

async function fetchPlayers(db, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const r = await db.prepare(`select * from replay_players where replay_id in (${ids.map(() => "?").join(",")}) order by slot`).bind(...ids).all();
  for (const p of r.results) teamsFirst(out, p.replay_id, () => []).push(p);
  return out;
}

async function commentCounts(db, ids) {
  const out = new Map();
  if (!ids.length) return out;
  const r = await db.prepare(`select replay_id, count(*) as n from comments where deleted=0 and replay_id in (${ids.map(() => "?").join(",")}) group by replay_id`).bind(...ids).all();
  for (const x of r.results) out.set(x.replay_id, x.n);
  return out;
}

async function newest(db) {
  const r = await db.prepare("select distinct version from replays").all();
  return newestVersion(r.results.map((x) => x.version));
}

async function steamProfile(sid) {
  try {
    const res = await fetch(`https://steamcommunity.com/profiles/${sid}/?xml=1`, { headers: { "User-Agent": "dow4central" }, signal: AbortSignal.timeout(6000) });
    const x = (await res.text()).slice(0, 300000);
    const name = /<steamID><!\[CDATA\[([\s\S]*?)\]\]><\/steamID>/.exec(x);
    const av = /<avatarMedium><!\[CDATA\[(https:\/\/[^\]\s]+)\]\]><\/avatarMedium>/.exec(x);
    return [name ? clean(name[1], 40) : null, av ? av[1] : null];
  } catch {
    return [null, null];
  }
}

async function steamVerify(C, q) {
  if (q["openid.mode"] !== "id_res" || q["openid.op_endpoint"] !== STEAM_OPENID) return null;
  if (!(q["openid.return_to"] || "").startsWith(C.site + "/auth/steam?")) return null;
  const m = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(q["openid.claimed_id"] || "");
  if (!m || q["openid.identity"] !== q["openid.claimed_id"]) return null;
  const check = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (k.startsWith("openid.")) check.set(k, v);
  check.set("openid.mode", "check_authentication");
  try {
    const res = await fetch(STEAM_OPENID, {
      method: "POST", body: check.toString(), signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "dow4central" },
    });
    const body = (await res.text()).slice(0, 4096);
    return /^is_valid\s*:\s*true\s*$/m.test(body) ? m[1] : null;
  } catch {
    return null;
  }
}

async function home(C) {
  const text = C.q("q").trim().slice(0, 60), fa = C.q("a"), fb = C.q("b"), mp = C.q("map"), patch = C.q("patch");
  let page = parseInt(C.q("page", "1"), 10);
  if (!(page >= 1)) page = 1;
  const where = [], args = [];
  if (text) {
    const like = "%" + text.toLowerCase().replace(/%/g, "") + "%";
    where.push("(lower(r.map) like ? or lower(r.title) like ? or exists(select 1 from replay_players x where x.replay_id=r.id and x.name_key like ?))");
    args.push(like, like, like);
  }
  for (const f of new Set([fa, fb].filter(Boolean))) {
    if (f in FACTIONS) {
      const need = fa === fb ? 2 : 1;
      where.push(`(select count(*) from replay_players x where x.replay_id=r.id and x.faction=?)>=${need}`);
      args.push(f);
    }
  }
  if (mp) { where.push("r.map=?"); args.push(mp); }
  if (patch) { where.push("r.version=?"); args.push(patch); }
  const sw = where.length ? " where " + where.join(" and ") : "";
  const db = C.db;
  const [totalR, rowsR, mapsR, versR, allR, revR, latestR, talkR] = await db.batch([
    db.prepare("select count(*) as n from replays r" + sw).bind(...args),
    db.prepare(`select r.id, r.map, r.title, r.source, r.version, r.duration, r.played, r.winner_team, r.t_round, t.name as tname, t.slug as tslug from replays r left join tournaments t on t.id=r.tournament_id${sw} order by r.played desc limit ? offset ?`).bind(...args, PER_PAGE, (page - 1) * PER_PAGE),
    db.prepare("select distinct map from replays order by map"),
    db.prepare("select distinct version from replays"),
    db.prepare("select count(*) as n from replays"),
    db.prepare("select replay_id from reviews"),
    db.prepare("select v.replay_id, v.body, r.map from reviews v join replays r on r.id=v.replay_id order by v.updated desc limit 1"),
    db.prepare("select c.body, c.created, c.replay_id, c.id, u.name, r.map from comments c join users u on u.steam_id=c.steam_id join replays r on r.id=c.replay_id where c.deleted=0 order by c.created desc limit 5"),
  ]);
  const total = totalR.results[0].n;
  const rows = rowsR.results;
  const ids = rows.map((r) => r.id);
  const latest = latestR.results[0];
  const [players, cc, latestPlayers] = await Promise.all([
    fetchPlayers(db, ids), commentCounts(db, ids), latest ? fetchPlayers(db, [latest.replay_id]) : new Map(),
  ]);
  const versions = versR.results.map((x) => x.version).sort((a, b) => cmpVersion(b, a));
  const nv = newestVersion(versR.results.map((x) => x.version));
  const maps = mapsR.results.map((x) => x.map);
  const reviewed = new Set(revR.results.map((x) => x.replay_id));
  const talk = talkR.results;
  const sel = (name, cur, options, anyLabel) => `<select name="${name}" aria-label="${h(anyLabel)}"><option value="">${h(anyLabel)}</option>`
    + options.map(([v, l]) => `<option value="${h(v)}"${v === cur ? " selected" : ""}>${h(l)}</option>`).join("") + "</select>";
  const facs = Object.entries(FACTIONS);
  const filters = `<form class="filters" method="get" action="${h(u("/"))}"><input type="hidden" name="q" value="${h(text)}">`
    + `<label>Faction${sel("a", fa, facs, "Any")}</label><span class="vs">vs</span><label>Faction${sel("b", fb, facs, "Any")}</label>`
    + `<label>Map${sel("map", mp, maps.map((m) => [m, m]), "Any map")}</label><label>Patch${sel("patch", patch, versions.map((v) => [v, verShort(v) + (v === nv ? " newest" : "")]), "Any patch")}</label><button type="submit">Filter</button></form>`
    + '<button type="button" class="link spoilbtn" data-spoil hidden>Show results</button>';
  let pages = "";
  if (total > PER_PAGE) {
    const qs = new URLSearchParams(C.url.search);
    qs.delete("page");
    const link = (p) => {
      const x = new URLSearchParams(qs);
      x.set("page", String(p));
      return h(x.toString());
    };
    const l = [];
    if (page > 1) l.push(`<a href="?${link(page - 1)}">Newer</a>`);
    l.push(`<span>Page ${page} of ${Math.ceil(total / PER_PAGE)}</span>`);
    if (page * PER_PAGE < total) l.push(`<a href="?${link(page + 1)}">Older</a>`);
    pages = `<nav class="pages">${l.join("")}</nav>`;
  }
  let side = "";
  if (talk.length) {
    side = '<section class="recent"><h2>Latest comments</h2><ul>' + talk.map((c) => `<li><a href="${h(u(`/r/${c.replay_id}#c${c.id}`))}"><b>${h(c.name)}</b> on ${h(c.map)}</a><p>${h(preview(c.body))}</p></li>`).join("") + "</ul></section>";
  }
  const rev = latest
    ? `<a class="item" href="${h(u("/r/" + latest.replay_id))}#take"><span class="k">Latest review</span><b>${h((latestPlayers.get(latest.replay_id) || []).map((p) => p.name).join(" v "))}, ${h(latest.map)}</b><span>${h(preview(latest.body, 110))}</span></a>`
    : "";
  const vid = VIDEOS[0];
  const card = `<section class="ccard" aria-label="Bikerush's corner"><a class="ban" href="${h(u("/corner"))}"><img src="${h(u("/static/img/banner.jpg"))}" alt="Bikerushownz"></a>`
    + `<div class="in"><div class="t"><h2>BIKERUSH'S CORNER</h2><a href="${h(u("/corner"))}">Open</a></div>${rev}`
    + `<a class="item vid" href="https://www.youtube.com/watch?v=${vid[0]}"><img src="${h(u(`/static/img/yt-${vid[0].toLowerCase().replace(/_/g, "-")}.jpg`))}" alt=""><span>${h(vid[2])}</span></a>`
    + `<a class="bbtn" href="${h(u("/corner#coaching"))}">Get coached, from £25</a></div></section>`;
  const mod = '<section class="recent"><h2>Get your games here</h2><p class="mute small">Install the free replay mod and every '
    + `match you play is saved with a kill log, ready to upload.</p><a class="btn" href="${h(u("/downloads"))}">Get the mod</a></section>`
    + `<section class="recent"><h2>Tournaments</h2><p class="mute small">Casts, brackets and replays from community events.</p><a href="${h(u("/tournaments"))}">Tournament replays</a> · <a href="${DISCORD}">Tournament Hub Discord</a></section>`;
  const aside = `<aside>${card}${side}${mod}</aside>`;
  const nall = allR.results[0].n;
  const intro = nall
    ? `<h1>Dawn of War IV replays, taken apart.</h1><p>${nall} game${nall === 1 ? "" : "s"} with build orders, kill logs, trades and a performance read. Results stay hidden until you click them.</p>`
    : "<h1>New patch, fresh start.</h1><p>Every game you upload gets build orders, an army chart, kill trades and a performance read. Install the replay mod, play, and upload the first games.</p>";
  const head = `<div class="hero band a-replays">${bandArt()}<div class="txt">${intro}</div>`
    + `<form class="go" action="${h(u("/"))}" method="get" role="search">${nall ? `<input type="search" name="q" value="${h(text)}" placeholder="Player or map" aria-label="Search replays">` : `<a class="btn btn2" href="${h(u("/downloads"))}">Get the mod</a>`}`
    + `<a class="btn" href="${h(u("/upload"))}">Upload</a></form></div>`;
  const shown = where.length ? `${total} match${total === 1 ? "" : "es"}` : "";
  const body = `${head}<div class="split"><section>${filters}${shown ? `<p class="count">${shown}</p>` : ""}`
    + replayTable(rows, players, cc, nv, where.length ? "No replays match." : "No replays yet. Upload the first one.", reviewed)
    + `${pages}</section>${aside}</div>`;
  return C.page("Dawn of War 4 replays, build orders and stats | DoW4 Central", body, { wide: true, og: { title: "DoW4 Central: Dawn of War 4 replays, build orders and stats", description: "Dawn of War 4 replays with build orders, army charts, kill trades and a performance read, plus the full ranked ladder, searchable by player name." } });
}

async function relatedHtml(C, r, players, nv) {
  const db = C.db;
  const humans = players.filter((p) => p.name && p.name !== "AI Player");
  const keys = [...new Set(humans.map((p) => nameKey(p.name)))];
  const facs = players.map((p) => p.faction).sort().join(",");
  const cols = "select r.id, r.map, r.title, r.source, r.version, r.duration, r.played, r.winner_team, r.t_round, null as tname, null as tslug from replays r";
  const [byPlayer, byMatchup, byMap] = await Promise.all([
    keys.length
      ? db.prepare(`${cols} where r.id<>? and exists(select 1 from replay_players x where x.replay_id=r.id and x.name_key in (${keys.map(() => "?").join(",")})) order by r.played desc limit 8`).bind(r.id, ...keys).all()
      : { results: [] },
    db.prepare(`${cols} where r.id<>? and (select group_concat(f) from (select faction as f from replay_players x where x.replay_id=r.id order by f))=? order by r.played desc limit 8`).bind(r.id, facs).all(),
    db.prepare(`${cols} where r.id<>? and r.map=? order by r.played desc limit 8`).bind(r.id, r.map).all(),
  ]);
  const seen = new Set();
  const pick = (rows) => rows.results.filter((x) => !seen.has(x.id) && seen.add(x.id)).slice(0, 5);
  const groups = [pick(byPlayer), pick(byMatchup), pick(byMap)];
  const ids = groups.flat().map((x) => x.id);
  if (!ids.length) return "";
  const [pl, cc] = await Promise.all([fetchPlayers(db, ids), commentCounts(db, ids)]);
  const one = players.length === 2;
  const fl = (f) => FACTIONS[f] || f;
  const mu = one ? `${fl(players[0].faction)} vs ${fl(players[1].faction)}` : `${players.map((p) => fl(p.faction)).join(", ")}`;
  const muLink = one ? u(`/?a=${encodeURIComponent(players[0].faction)}&b=${encodeURIComponent(players[1].faction)}`) : "";
  const heads = [
    [humans.length === 1 ? `More from ${humans[0].name}` : "More from these players",
      humans.length ? "Profiles: " + humans.map((p) => `<a href="${h(u("/p/" + quote(nameKey(p.name))))}">${h(p.name)}</a>`).join(" · ") : ""],
    [`Other ${mu} games`, muLink ? `<a href="${h(muLink)}">All ${h(mu)} games</a>` : ""],
    [`More on ${r.map}`, `<a href="${h(u("/?map=" + encodeURIComponent(r.map)))}">All games on ${h(r.map)}</a>`],
  ];
  const parts = groups.map((g, i) => g.length
    ? `<div class="relgrp"><h3>${h(heads[i][0])}</h3>${replayTable(g, pl, cc, nv)}${heads[i][1] ? `<p class="more">${heads[i][1]}</p>` : ""}</div>`
    : "").join("");
  return `<section class="related"><h2>More games</h2>${parts}</section>`;
}

async function sitemap(C) {
  const [rs, ps, ts] = await C.db.batch([
    C.db.prepare("select id, uploaded from replays order by uploaded desc"),
    C.db.prepare("select p.name_key, max(r.uploaded) as t from replay_players p join replays r on r.id=p.replay_id where p.name<>'AI Player' group by p.name_key"),
    C.db.prepare("select slug from tournaments"),
  ]);
  const day = (t) => new Date((t || now()) * 1000).toISOString().slice(0, 10);
  const urls = [["/", day(), "daily"], ["/stats", day(), "daily"], ["/tournaments", null, "weekly"],
    ["/downloads", null, "weekly"], ["/corner", null, "weekly"], ["/guide", null, "monthly"], ["/upload", null, "monthly"]];
  for (const x of SITEMAP_EXTRA()) urls.push([x, null, "weekly"]);
  for (const t of ts.results) urls.push(["/t/" + t.slug, null, "weekly"]);
  for (const r of rs.results) urls.push(["/r/" + r.id, day(r.uploaded), "monthly"]);
  for (const p of ps.results) urls.push(["/p/" + quote(p.name_key), day(p.t), "weekly"]);
  const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map(([p, d, f]) => `<url><loc>${esc(C.site + p)}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}<changefreq>${f}</changefreq></url>`).join("\n")
    + "\n</urlset>\n";
  return C.send(200, xml, "application/xml; charset=utf-8", { "Cache-Control": "public, max-age=3600" });
}

async function ladderSitemapMeta(C) {
  try {
    return (await C.env.FILES.get("ladder:sitemap", { type: "json", cacheTtl: 3600 })) || { parts: 0, day: null };
  } catch {
    return { parts: 0, day: null };
  }
}

async function sitemapIndex(C) {
  const m = await ladderSitemapMeta(C);
  const day = new Date().toISOString().slice(0, 10);
  const items = [`<sitemap><loc>${C.site}/sitemap-main.xml</loc><lastmod>${day}</lastmod></sitemap>`];
  for (let i = 0; i < Math.min(m.parts, 1); i++) items.push(`<sitemap><loc>${C.site}/sitemap-ladder-${i}.xml</loc>${m.day ? `<lastmod>${m.day}</lastmod>` : ""}</sitemap>`);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + items.join("\n") + "\n</sitemapindex>\n";
  return C.send(200, xml, "application/xml; charset=utf-8", { "Cache-Control": "public, max-age=3600" });
}

async function sitemapLadder(C, i) {
  const m = await ladderSitemapMeta(C);
  if (i >= Math.min(m.parts, 1)) return C.notFound("No such sitemap");
  let t = "";
  try {
    t = (await C.env.FILES.get("ladder:sitemap:" + i, { type: "text", cacheTtl: 3600 })) || "";
  } catch {
    return C.text(503, "Try again later.");
  }
  const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + t.split("\n").filter(Boolean).slice(0, LADDER_SITEMAP_MAX).map((k) => `<url><loc>${esc(C.site + "/p/" + quote(k))}</loc>${m.day ? `<lastmod>${m.day}</lastmod>` : ""}<changefreq>daily</changefreq></url>`).join("\n")
    + "\n</urlset>\n";
  return C.send(200, xml, "application/xml; charset=utf-8", { "Cache-Control": "public, max-age=3600" });
}

function unitLink(x) {
  return `<a class="ulink" href="${h(u(`/units/${x.faction}/${unitPages.units.find((y) => y.id === x.id)?.slug || ""}`))}">${icon(x.id)}${h(x.name)}</a>`;
}

const LADDER_PER_PAGE = 100;

function boardLabel(b) {
  const m = /(\d)v(\d)/i.exec(b.board);
  if (m) return `${m[1]}v${m[2]}`;
  if (b.board === "all" || b.board === "unranked") return "Overall";
  const f = /^faction-(.+)$/.exec(b.board);
  if (f) return FACTIONS[LADDER_FACTION[f[1]]] || `Faction ${f[1]}`;
  return b.board;
}

async function ladderBoards(C) {
  try {
    return (await C.env.FILES.get("ladder:boards", { type: "json", cacheTtl: 60 })) || [];
  } catch {
    return [];
  }
}

async function ladderRows(C, board) {
  try {
    return (await C.env.FILES.get("ladder:" + board, { type: "text", cacheTtl: 300 })) || "";
  } catch {
    return "";
  }
}

function ladderRow(line) {
  const [key, rank, uid, name, rating, won, lost, pct, drank, drating, avatar] = line.split("\t");
  return { name_key: key || null, rank: Number(rank), user_id: uid, name, rating: Number(rating), won: Number(won), lost: Number(lost), pct: Number(pct), drank: drank || "", drating: drating || "", avatar: avatar || "" };
}

const LADDER_INDEX_TOP = 500;
const LADDER_SITEMAP_MAX = 1500;
const LADDER_SHARDS = 16;

function ladderShardOf(key) {
  let x = 0;
  for (const ch of key) x = (Math.imul(x, 31) + ch.codePointAt(0)) >>> 0;
  return x % LADDER_SHARDS;
}

function parseLadderPlayer(line) {
  const [key, uid, name, avatar, boards, hist, former] = line.split("\t");
  const out = { key, uid, name, avatar: avatar || "", boards: [], hist: {}, former: [] };
  for (const b of (boards || "").split("|").filter(Boolean)) {
    const [board, rank, rating, won, lost, pct, drank, drating] = b.split(",");
    out.boards.push({ board, rank: +rank, rating: +rating, won: +won, lost: +lost, pct: +pct, drank: drank || "", drating: drating || "" });
  }
  for (const part of (hist || "").split("|").filter(Boolean)) {
    const i = part.indexOf("=");
    out.hist[part.slice(0, i)] = part.slice(i + 1).split(";").map((x) => { const [d, r, k] = x.split(","); return [d, +r, +k]; });
  }
  for (const f of (former || "").split(";").filter(Boolean)) {
    const [n, a, b] = f.split(",");
    out.former.push({ name: n, first: a, last: b });
  }
  return out;
}

async function ladderLookup(C, keys) {
  const want = [...new Set(keys.filter(Boolean))];
  const res = new Map();
  if (!want.length) return res;
  const shards = [...new Set(want.map(ladderShardOf))];
  const texts = new Map(await Promise.all(shards.map(async (i) => {
    try {
      return [i, (await C.env.FILES.get("ladder:p:" + i, { type: "text", cacheTtl: 300 })) || ""];
    } catch {
      return [i, ""];
    }
  })));
  for (const key of want) {
    const t = texts.get(ladderShardOf(key));
    const hits = [];
    const needle = key + "\t";
    let i = t.startsWith(needle) ? 0 : t.indexOf("\n" + needle);
    while (i !== -1) {
      const st = t[i] === "\n" ? i + 1 : i;
      let en = t.indexOf("\n", st);
      if (en === -1) en = t.length;
      hits.push(parseLadderPlayer(t.slice(st, en)));
      i = t.indexOf("\n" + needle, en);
    }
    if (hits.length) res.set(key, hits);
  }
  return res;
}

function avIcon(id, cls) {
  return id && iconKey(id) ? icon(id, cls) : "";
}

function moveHtml(drank) {
  if (drank === "N") return '<span class="mv new">new</span>';
  const d = Number(drank);
  if (!drank || !d) return '<span class="mv">–</span>';
  return d > 0 ? `<span class="mv up">▲${fmtComma(d)}</span>` : `<span class="mv down">▼${fmtComma(-d)}</span>`;
}

function bestBoard(p) {
  return [...p.boards].sort((a, b) => (b.board === "unranked") - (a.board === "unranked") || a.rank - b.rank)[0];
}

function ladderChip(entries) {
  if (!entries || !entries.length) return "";
  const p = entries[0];
  const all = p.boards.find((b) => b.board === "unranked");
  const fb = p.boards.filter((b) => b.board.startsWith("faction-")).sort((a, b) => a.rank - b.rank)[0];
  const parts = [];
  if (all) parts.push(`#${fmtComma(all.rank)}`);
  if (fb) parts.push(`${ladderEmblem(fb.board, "lemb xs")}#${fmtComma(fb.rank)}`);
  return parts.length ? `<span class="lchip" title="Ladder rank: overall${fb ? " and best faction" : ""}">${parts.join(" ")}</span>` : "";
}

function ratingChart(hist) {
  const order = (b) => (b === "unranked" ? "0" : "1" + b);
  const series = Object.entries(hist).filter(([, pts]) => pts.length).sort((x, y) => order(x[0]).localeCompare(order(y[0])));
  const days = [...new Set(series.flatMap(([, pts]) => pts.map((x) => x[0])))].sort();
  if (days.length < 2) return '<p class="mute small">The graphs fill in as the ladder is read on more days.</p>';
  const W = 300, H = 110, P = 6;
  const fmt = (d) => `${d.slice(6, 8)}/${d.slice(4, 6)}`;
  const charts = series.map(([b, pts]) => {
    const vals = pts.map((x) => x[1]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 40) { const m = (hi + lo) / 2; lo = m - 20; hi = m + 20; }
    const x = (d) => P + (W - 2 * P) * days.indexOf(d) / (days.length - 1);
    const y = (v) => 20 + (H - 40) * (1 - (v - lo) / (hi - lo));
    const d = pts.map((pt, i) => `${i ? "L" : "M"}${x(pt[0]).toFixed(1)},${y(pt[1]).toFixed(1)}`).join("");
    const last = pts[pts.length - 1], first = pts[0];
    const diff = last[1] - first[1];
    const dots = pts.length <= 40 ? pts.map((pt) => `<circle cx="${x(pt[0]).toFixed(1)}" cy="${y(pt[1]).toFixed(1)}" r="2.2"><title>${fmt(pt[0])}: ${pt[1]} rating, #${fmtComma(pt[2])}</title></circle>`).join("") : "";
    return `<figure class="rmini f-${ladderFac(b)}"><figcaption>${ladderEmblem(b, "lemb xs")}${h(boardLabel({ board: b }))}<span class="mv ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${diff > 0 ? "+" : ""}${diff}</span></figcaption>`
      + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(boardLabel({ board: b }))} rating over time"><line x1="${P}" x2="${W - P}" y1="${y(hi)}" y2="${y(hi)}"/><line x1="${P}" x2="${W - P}" y1="${y(lo)}" y2="${y(lo)}"/>`
      + `<text x="${W - P}" y="${y(hi) - 3}" text-anchor="end">${Math.round(hi)}</text><text x="${W - P}" y="${y(lo) + 12}" text-anchor="end">${Math.round(lo)}</text>`
      + `<path class="rl" d="${d}"/>${dots}<text x="${P}" y="${H - 4}">${fmt(days[0])}</text><text x="${W - P}" y="${H - 4}" text-anchor="end">${fmt(days[days.length - 1])}</text></svg></figure>`;
  }).join("");
  return `<div class="rgrid2">${charts}</div>`;
}

function ladderProfileBlock(entries, sizes) {
  if (!entries.length) return "";
  const parts = entries.map((p) => {
    const rows = [...p.boards].sort((a, b) => (b.board === "unranked") - (a.board === "unranked") || a.board.localeCompare(b.board)).map((b) => {
      const g = b.won + b.lost;
      const n = sizes.get(b.board) || 0;
      const top = n ? Math.max(1, Math.ceil(100 * b.rank / n)) : 0;
      const page = Math.ceil(b.rank / LADDER_PER_PAGE);
      return `<tr class="f-${ladderFac(b.board)}"><td>${ladderEmblem(b.board, "lemb sm")}${h(boardLabel(b))}</td><td class="num"><a href="${h(u(`/ladder?b=${encodeURIComponent(b.board)}&page=${page}`))}">#${fmtComma(b.rank)}</a></td><td class="num">${moveHtml(b.drank)}</td><td class="num lrat">${fmtComma(b.rating)}</td><td class="num lrec"><span class="w">${b.won}</span><span class="sep">–</span><span class="l">${b.lost}</span></td><td class="num">${g ? Math.round(100 * b.won / g) + "%" : "–"}</td><td class="num ltop">${top && top <= 50 ? `top ${top}%` : ""}</td></tr>`;
    }).join("");
    const former = p.former.length ? `<p class="mute small">Also played as ${p.former.map((f) => `<b>${h(f.name)}</b>`).join(", ")}.</p>` : "";
    return `<div class="lprof">${entries.length > 1 ? `<p class="mute small">Ladder account ${h(p.uid.slice(-6))}</p>` : ""}<div class="lscroll"><table class="ladder lptab"><thead><tr><th>Ladder</th><th class="num">Rank</th><th class="num">24h</th><th class="num">Rating</th><th class="num">Record</th><th class="num">Win rate</th><th class="num"></th></tr></thead><tbody>${rows}</tbody></table></div>${former}<h3 class="lsub">Rating history</h3>${ratingChart(p.hist)}</div>`;
  }).join("");
  return `<section class="lblock"><h2 class="ltitle">Ladder</h2>${parts}</section>`;
}

async function companions(C, key) {
  const r = await C.db.prepare(`select o.name_key as k, max(o.name) as name, (o.team = me.team) as mate, count(*) as n,
      sum(case when rp.winner_team is null then 0 when rp.winner_team = me.team then 1 else 0 end) as w,
      sum(case when rp.winner_team is null then 0 when rp.winner_team = me.team then 0 else 1 end) as l
    from replay_players me join replay_players o on o.replay_id = me.replay_id and o.slot != me.slot join replays rp on rp.id = me.replay_id
    where me.name_key = ? and o.name_key is not null and o.name_key != '' and o.name_key != 'ai' group by o.name_key, mate order by n desc limit 40`).bind(key).all();
  const list = (mate) => r.results.filter((x) => !!x.mate === mate).slice(0, 6);
  const tbl = (rows, label) => rows.length ? `<div><h3 class="lsub">${label}</h3><table class="ladder"><tbody>${rows.map((x) => `<tr><td><a href="${h(u("/p/" + quote(x.k)))}">${h(x.name)}</a></td><td class="num">${x.n} game${x.n === 1 ? "" : "s"}</td><td class="num lrec">${x.w + x.l ? `<span class="w">${x.w}</span><span class="sep">–</span><span class="l">${x.l}</span>` : '<span class="mute">no results</span>'}</td></tr>`).join("")}</tbody></table></div>` : "";
  const a = tbl(list(false), "Top opponents"), b = tbl(list(true), "Top teammates");
  return a || b ? `<section class="lblock comp">${a}${b}</section>` : "";
}

const GAMES_PER_PAGE = 50;

async function playerGames(C, key, total) {
  const pages = Math.max(1, Math.ceil(total / GAMES_PER_PAGE));
  let page = parseInt(C.q("gp", "1"), 10);
  if (!(page >= 1)) page = 1;
  page = Math.min(page, pages);
  const db = C.db;
  const sub = "select replay_id from replay_players where name_key=?";
  const [rowsR, nvR] = await db.batch([
    db.prepare(`select r.id, r.map, r.title, r.source, r.version, r.duration, r.played, r.winner_team, r.t_round, t.name as tname, t.slug as tslug from replays r left join tournaments t on t.id=r.tournament_id where r.id in (${sub}) order by r.played desc limit ? offset ?`).bind(key, GAMES_PER_PAGE, (page - 1) * GAMES_PER_PAGE),
    db.prepare("select distinct version from replays"),
  ]);
  const rows = rowsR.results;
  const nv = newestVersion(nvR.results.map((x) => x.version));
  const ids = rows.map((r) => r.id);
  const [pl, cc] = await Promise.all([fetchPlayers(db, ids), commentCounts(db, ids)]);
  const l = (p) => h(u(`/p/${quote(key)}${p > 1 ? "?gp=" + p : ""}#games`));
  const nav = pages > 1
    ? `<nav class="pages">${page > 1 ? `<a href="${l(page - 1)}">Newer</a>` : ""}<span>Page ${page} of ${pages}</span>${page < pages ? `<a href="${l(page + 1)}">Older</a>` : ""}</nav>`
    : "";
  return `<section class="lblock" id="games"><h2 class="ltitle">All games on the site (${fmtComma(total)})</h2>`
    + replayTable(rows, pl, cc, nv, "No games yet.") + nav + "</section>";
}

async function siteGameCounts(C, keys) {
  const out = new Map();
  const want = [...new Set(keys.filter(Boolean))];
  for (let i = 0; i < want.length; i += 90) {
    const part = want.slice(i, i + 90);
    const r = await C.db.prepare(`select name_key as k, count(*) as n from replay_players where name_key in (${part.map(() => "?").join(",")}) group by name_key`).bind(...part).all();
    for (const x of r.results) out.set(x.k, x.n);
  }
  return out;
}

function ladderAvatar(entries) {
  const av = entries.map((p) => p.avatar).find(Boolean);
  return avIcon(av, "ic pav");
}

async function apiModLadder(C) {
  const s = await modAuth(C);
  if (!s) return C.send(401, { error: "not linked" });
  if (!s.admin) return C.send(403, { error: "only the site admin can upload the ladder for now" });
  let buf = new Uint8Array(await C.req.arrayBuffer());
  if (buf.length > 8 * 1024 * 1024) return C.send(413, { error: "too large" });
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  let d;
  try {
    d = JSON.parse(new TextDecoder().decode(buf));
  } catch {
    return C.send(400, { error: "bad json" });
  }
  const board = clean(d.board, 60), season = clean(d.season, 60);
  if (!board || !/^[A-Za-z0-9_-]+$/.test(board) || !Array.isArray(d.rows) || d.rows.length > 200000) return C.send(400, { error: "bad ladder" });
  const boards = await ladderBoards(C);
  const prev = boards.find((b) => b.board === board);
  if (prev && now() - prev.updated < 3 * 3600 && C.q("force") !== "1") return C.send(200, { ok: true, skipped: "updated less than 3 hours ago" });
  const lines = [];
  for (const r of d.rows) {
    if (!Array.isArray(r) || r.length < 8) continue;
    const [rank, uid, name, , rating, won, lost, pct] = r;
    if (!Number.isInteger(rank) || typeof uid !== "string" || !/^[0-9a-f]{8,40}$/.test(uid)) continue;
    const nm = clean(String(name || ""), 40).replace(/[\t\n\r]/g, " ");
    lines.push([rank, `${nm ? nameKey(nm) : ""}\t${rank}\t${uid}\t${nm}\t${Math.round(Number(rating) || 0)}\t${Number(won) | 0}\t${Number(lost) | 0}\t${Number(pct) | 0}`]);
  }
  lines.sort((x, y) => x[0] - y[0]);
  await C.env.FILES.put("ladder:" + board, lines.map((x) => x[1]).join("\n"));
  const next = boards.filter((b) => b.board !== board);
  next.push({ board, season, players: lines.length, updated: now() });
  await C.env.FILES.put("ladder:boards", JSON.stringify(next));
  return C.send(200, { ok: true, board, players: lines.length });
}



function ladderFac(board) {
  const f = /^faction-(\d+)$/.exec(board);
  return f ? LADDER_FACTION[f[1]] || "none" : "all";
}

function ladderEmblem(board, cls = "lemb") {
  const f = ladderFac(board);
  const src = f === "all" ? "/static/img/dow4-64.png" : `/static/img/fac/${f}.webp`;
  return `<img class="${cls}" src="${h(u(src))}" alt="" width="40" height="40" loading="lazy">`;
}

async function ladderPage(C) {
  const db = C.db;
  const boards = (await ladderBoards(C)).sort((x, y) => (x.board.startsWith("faction-") - y.board.startsWith("faction-")) || x.board.localeCompare(y.board));
  const q = C.q("q").trim().slice(0, 40);
  const og = { title: "Dawn of War IV ladder", description: "Search the Dawn of War IV ladder by player name: rank, rating and record for the overall and every faction ladder." };
  if (!boards.length) {
    const body = '<section class="band a-ladder"><h1>The ladder</h1><p class="lede">The ladder will appear here soon, searchable by player name, which the game itself cannot do.</p></section>';
    return C.page("Dawn of War 4 ladder", body, { wide: true, og });
  }
  const cur = boards.find((b) => b.board === C.q("b")) || boards[0];
  let page = parseInt(C.q("page", "1"), 10);
  if (!(page >= 1)) page = 1;
  const players = new Map(boards.map((b) => [b.board, b.players]));
  const sum = !q && page === 1 ? await ladderSummary(C) : null;
  const tabs = boards.map((b) => {
    const on = b.board === cur.board && !q;
    return `<a class="lcard f-${ladderFac(b.board)}" href="${h(u("/ladder?b=" + encodeURIComponent(b.board)))}"${on ? ' aria-current="page"' : ""}>${ladderEmblem(b.board)}<span><b>${h(boardLabel(b))}</b><small>${fmtComma(b.players)} players</small></span></a>`;
  }).join("");
  let rows, title, pages = "", podium = "";
  if (q) {
    const needle = nameKey(q);
    rows = [];
    if (needle) {
      const texts = await Promise.all(boards.map((b) => ladderRows(C, b.board)));
      texts.forEach((t, bi) => {
        let i = 0;
        while (rows.length < 200 && (i = t.indexOf(needle, i)) !== -1) {
          const st = t.lastIndexOf("\n", i) + 1;
          let en = t.indexOf("\n", i);
          if (en === -1) en = t.length;
          const tab = t.indexOf("\t", st);
          if (i < tab) rows.push({ ...ladderRow(t.slice(st, en)), board: boards[bi].board });
          i = en;
        }
      });
      rows.sort((x, y) => x.rank - y.rank);
    }
    title = `${rows.length}${rows.length === 200 ? "+" : ""} record${rows.length === 1 ? "" : "s"} for “${h(q)}”`;
  } else {
    const t = await ladderRows(C, cur.board);
    let st = 0;
    for (let k = 0; k < (page - 1) * LADDER_PER_PAGE && st !== -1; k++) st = t.indexOf("\n", st) + 1 || -1;
    rows = [];
    if (st !== -1 && t) {
      for (let k = 0; k < LADDER_PER_PAGE && st < t.length; k++) {
        let en = t.indexOf("\n", st);
        if (en === -1) en = t.length;
        rows.push({ ...ladderRow(t.slice(st, en)), board: cur.board });
        st = en + 1;
      }
    }
    const n = Math.ceil(cur.players / LADDER_PER_PAGE);
    title = page === 1 ? `${h(boardLabel(cur))} standings` : `${h(boardLabel(cur))}: ranks ${fmtComma((page - 1) * LADDER_PER_PAGE + 1)} to ${fmtComma(Math.min(page * LADDER_PER_PAGE, cur.players))}`;
    if (n > 1) {
      const l = (p) => h(u(`/ladder?b=${encodeURIComponent(cur.board)}&page=${p}`));
      pages = `<nav class="pages lpages">${page > 1 ? `<a href="${l(1)}">« Top</a><a href="${l(page - 1)}">‹ Higher</a>` : ""}<span>Page ${page} of ${fmtComma(n)}</span>${page < n ? `<a href="${l(page + 1)}">Lower ›</a>` : ""}</nav>`;
    }
  }
  const blabel = new Map(boards.map((b) => [b.board, boardLabel(b)]));
  const games = await siteGameCounts(C, rows.map((r) => r.name_key));
  const gtag = (r) => { const n = games.get(r.name_key); return n ? `<a class="lgames" href="${h(u("/p/" + quote(r.name_key) + "#games"))}" title="Games of ${h(r.name)} on the site">${n} game${n === 1 ? "" : "s"}</a>` : ""; };
  const who = (r) => r.name ? `<a href="${h(u("/p/" + quote(r.name_key)))}">${avIcon(r.avatar, "ic xs")}${h(r.name)}</a>${gtag(r)}` : '<span class="mute">Unknown</span>';
  const wr = (r) => { const g = r.won + r.lost; return g ? Math.round(100 * r.won / g) : null; };
  const top = (r) => { const n = players.get(r.board) || 1; const t = Math.max(1, Math.ceil(100 * r.rank / n)); return t <= 50 ? `top ${t}%` : ""; };
  if (!q && page === 1 && rows.length >= 3) {
    const card = (r, i) => `<div class="pod p${i + 1}"><div class="pnum">#${i + 1}</div><div class="pname">${who(r)}</div><div class="prat">${fmtComma(Math.round(r.rating))}<small>rating</small></div><div class="prec"><span class="w">${r.won}</span> – <span class="l">${r.lost}</span>${wr(r) !== null ? ` · ${wr(r)}%` : ""}</div></div>`;
    podium = `<div class="podium">${card(rows[1], 1)}${card(rows[0], 0)}${card(rows[2], 2)}</div>`;
  }
  const tr = rows.map((r) => {
    const w = wr(r);
    const medal = r.rank <= 3 ? ` m${r.rank}` : r.rank <= 10 ? " m10" : "";
    return `<tr class="f-${ladderFac(r.board)}${medal}"><td class="lrank">${fmtComma(r.rank)}</td><td class="lmv">${moveHtml(r.drank)}</td>${q ? `<td class="lboard">${ladderEmblem(r.board, "lemb sm")}${h(blabel.get(r.board) || r.board)}</td>` : ""}<td class="lname">${who(r)}</td><td class="num lrat">${fmtComma(Math.round(r.rating))}</td><td class="num lrec"><span class="w">${r.won}</span><span class="sep">–</span><span class="l">${r.lost}</span></td><td class="lwr">${w === null ? "–" : `<span class="wbar"><i style="width:${w}%"></i></span>${w}%`}</td><td class="num ltop">${top(r)}</td></tr>`;
  }).join("");
  const updated = Math.max(...boards.map((b) => b.updated));
  const season = cur.season || boards[0].season || "";
  const body = `<section class="band a-ladder">${bandArt()}<p class="k">${h(season)} · updated ${h(ago(updated))}</p><h1>The ladder</h1>`
    + `<p class="lede">Every ranked player in Dawn of War IV, searchable by name, which the game itself cannot do. Click a name for their profile: ladder history and every replay on the site.</p>`
    + `<form class="lfind" action="${h(u("/ladder"))}" method="get" role="search"><input type="search" name="q" value="${h(q)}" placeholder="Find a player" aria-label="Find a player on the ladder"><button type="submit">Search</button></form></section>`
    + `<nav class="lcards" aria-label="Ladders">${tabs}</nav>`
    + `<div class="lbody f-${q ? "all" : ladderFac(cur.board)}">${podium}${summaryPanel(sum, cur.board)}<h2 class="ltitle">${title}</h2>`
    + (rows.length ? `<div class="lscroll"><table class="ladder"><thead><tr><th class="lrank">Rank</th><th class="lmv">24h</th>${q ? "<th>Ladder</th>" : ""}<th>Player</th><th class="num">Rating</th><th class="num">Record</th><th>Win rate</th><th class="num"></th></tr></thead><tbody>${tr}</tbody></table></div>` : '<p class="mute">No commander by that name is on any ladder.</p>')
    + pages + "</div>";
  return C.page(q ? `${q} on the Dawn of War 4 ladder` : `Dawn of War 4 ${boardLabel(cur)} ladder: ranks, ratings and player search`, body, { wide: true, og });
}

async function ladderSummary(C) {
  try {
    return (await C.env.FILES.get("ladder:summary", { type: "json", cacheTtl: 300 })) || null;
  } catch {
    return null;
  }
}

function summaryPanel(sum, board) {
  const b = sum && sum.boards && sum.boards[board];
  if (!b) return "";
  const li = (x, val) => `<li><a href="${h(u("/p/" + quote(x.key)))}">${avIcon(x.avatar, "ic xs")}${h(x.name)}</a><span class="mute">#${fmtComma(x.rank)}</span>${val}</li>`;
  const box = (title, arr, val) => arr && arr.length ? `<div class="sbox"><h3>${title}</h3><ol>${arr.map((x) => li(x, val(x))).join("")}</ol></div>` : "";
  const html = box("Climbers today", b.climbers, (x) => `<span class="mv up">+${x.drating}</span>`)
    + box("Biggest drops", b.fallers, (x) => `<span class="mv down">${x.drating}</span>`)
    + box("New in the top 500", b.entered, () => '<span class="mv new">new</span>');
  return html ? `<div class="lsum">${html}</div>` : "";
}

function patchTitle(x) {
  return `Patch ${x.version ? x.version + " " : ""}(build ${x.build})`;
}

function patchBody(x) {
  if (!x.changes.length) return '<p class="mute">No unit stat changes in this patch.</p>';
  return Object.keys(FACTIONS).map((f) => {
    const rows = x.changes.filter((c) => c.faction === f);
    if (!rows.length) return "";
    const tr = rows.map((c) => {
      const pg = unitPages.units.find((y) => y.id === c.id);
      const name = pg && UNITS_PUBLIC ? `<a class="ulink" href="${h(u(`/units/${f}/${pg.slug}`))}">${icon(c.id)}${h(c.name)}</a>` : `${icon(c.id)}${h(c.name)}`;
      return `<tr><td>${name}</td><td>${h(c.field)}</td><td class="mute">${h(c.old)}</td><td>${c.old && c.new ? "→ " : ""}<b>${h(c.new)}</b></td></tr>`;
    }).join("");
    return `<section class="ufac"><h2>${fac(f)}${h(FACTIONS[f])}</h2><table class="utable"><thead><tr><th>Unit</th><th>What</th><th>Before</th><th>After</th></tr></thead><tbody>${tr}</tbody></table></section>`;
  }).join("");
}

function patchesIndex(C) {
  const list = patchNotes.map((x) => `<li><a href="${h(u("/patches/" + x.build))}">${h(patchTitle(x))}</a>${x.date ? ` <span class="mute">${h(x.date)}</span>` : ""} <span class="mute">· ${x.changes.length} change${x.changes.length === 1 ? "" : "s"}</span></li>`).join("");
  const body = `<div class="head"><h1>Patch changes</h1><p class="lede">Unit changes in each Dawn of War IV patch, in numbers: costs, health, armour and weapons, read from the game files before and after the update. The newest patch is first.</p></div><ul class="plist">${list}</ul>`;
  return C.page("Dawn of War IV patch changes in numbers", body, { og: { title: "Dawn of War IV patch changes", description: "Every unit change in each Dawn of War IV patch: costs, health, armour and weapon damage before and after." } });
}

function patchPage(C, build) {
  const x = patchNotes.find((y) => y.build === build);
  if (!x) return C.notFound("Patch not found");
  const body = `<p class="crumbs"><a href="${h(u("/patches"))}">Patches</a></p><div class="head"><h1>${h(patchTitle(x))}</h1><p class="lede">${x.date ? `Released ${h(x.date)}. ` : ""}${x.changes.length} unit change${x.changes.length === 1 ? "" : "s"}. ${h(x.note || "Read from the game files before and after the update.")}</p></div>${patchBody(x)}`;
  const facs = [...new Set(x.changes.map((c) => FACTIONS[c.faction]))].join(", ");
  return C.page(`${patchTitle(x)}: unit changes`, body, { wide: true, og: { title: `Dawn of War IV ${patchTitle(x)}: what changed`, description: `${x.changes.length} unit changes${facs ? ` for ${facs}` : ""}, with the numbers before and after.` } });
}

function unitsIndex(C) {
  const cols = Object.keys(FACTIONS).map((f) => {
    const list = unitPages.units.filter((x) => x.faction === f);
    if (!list.length) return "";
    const rows = list.map((x) => `<tr><td><a class="ulink" href="${h(u(`/units/${f}/${x.slug}`))}">${icon(x.id)}<b>${h(x.name)}</b></a></td><td class="mute">${h(x.role)}</td>`
      + `<td>${Object.keys(x.cost).length ? costHtml(x.cost, UCOST) : '<span class="mute">not built</span>'}</td><td class="num">${fmtComma(x.hp)}</td><td class="num">${x.armor}</td></tr>`).join("");
    return `<section class="ufac"><h2>${fac(f)}${h(FACTIONS[f])}</h2><table class="utable"><thead><tr><th>Unit</th><th>Role</th><th>Cost</th><th class="num">HP</th><th class="num">Armour</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }).join("");
  const body = `<div class="head"><h1>Units</h1><p class="lede">Every Dawn of War IV multiplayer unit with its cost, health, armour and weapons, read from the game files (data build ${h(String(unitPages.build).split("\n")[0].split(".")[0])}). Each unit page shows which units it beats in a straight fight. <a href="${h(u("/patches"))}">What changed in each patch</a>.</p></div>${cols}`;
  return C.page("Dawn of War IV units: costs, HP, armour, weapons", body, { wide: true, og: { title: "Dawn of War IV units", description: "Costs, health, armour, weapons and matchups for every Dawn of War IV multiplayer unit, from the game files." } });
}

function unitPage(C, f, slug) {
  const x = unitPages.units.find((y) => y.faction === f && y.slug === slug);
  if (!x) return C.notFound("Unit not found");
  const groups = [];
  for (const m of x.models) {
    const key = JSON.stringify([m.hp, m.speed, m.weapons]);
    const g = groups.find((y) => y.key === key);
    if (g) g.count += m.count;
    else groups.push({ key, ...m });
  }
  const models = groups.reduce((a, g) => a + g.count, 0);
  const type = x.tags.map((t) => TYPE_NAME[t]).filter(Boolean).join(", ");
  const phase = x.tags.map((t) => PHASE_NAME[t]).filter(Boolean).join(", ");
  const facts = [
    ["Cost", Object.keys(x.cost).length ? costHtml(x.cost, UCOST) : '<span class="mute">Not built from a structure</span>'],
    x.build_time ? ["Build time", `${pyRound(x.build_time)} s`] : null,
    x.building ? ["Built at", h(x.building)] : null,
    ["Models", String(models)],
    ["Health", `${fmtComma(x.hp)}${models > 1 ? ` <span class="mute">(${groups.map((g) => `${g.count} × ${fmtComma(g.hp)}`).join(" + ")})</span>` : ""}`],
    ["Armour", String(x.armor)],
    x.invuln ? ["Invulnerable save", `${x.invuln}%`] : null,
    ["Speed", String(groups[0] ? groups[0].speed : "")],
    type ? ["Type", h(type)] : null,
    phase ? ["Tier", h(phase)] : null,
    x.melee_specialist ? ["Melee specialist", "Yes: takes 30% less melee damage"] : null,
  ].filter(Boolean).map(([k, v]) => `<dt>${h(k)}</dt><dd>${v}</dd>`).join("");
  const wrows = groups.flatMap((g) => g.weapons.map((w) => `<tr><td>${h(w.name)}${groups.length > 1 ? ` <span class="mute">(${g.count} model${g.count === 1 ? "" : "s"})</span>` : ""}</td><td>${w.kind === "melee" ? "Melee" : "Ranged"}${w.flame ? ", flame" : ""}${w.blast ? `, blast ${w.blast} m` : ""}</td><td class="num">${w.dps}</td><td class="num">${w.ap}</td></tr>`)).join("");
  const res = (r) => r.win ? `<span class="up">wins, ${r.left}% HP left</span>` : r.loss ? `<span class="down">loses, they keep ${r.left}%</span>` : "draw";
  const val = (r) => r.cost === null ? "" : r.cost >= 99 ? "<span class=\"mute\">free win</span>" : `<span class="mute">${r.cost.toFixed(2)}× per cost</span>`;
  const mlist = (title, list, note) => list.length ? `<div class="mu"><h3>${h(title)}</h3><ul>${list.map((r) => `<li>${unitLink(r)} <span class="fac-s">${h(FACTIONS[r.faction] || r.faction)}</span> ${res(r)} <span class="mute">in ${r.time} s, ${r.mode}</span> ${note ? val(r) : ""}</li>`).join("")}</ul></div>` : "";
  const same = unitPages.units.filter((y) => y.faction === f && y.id !== x.id);
  const body = `<p class="crumbs"><a href="${h(u("/units"))}">Units</a> / ${h(FACTIONS[f])}</p>`
    + `<div class="uhead">${icon(x.id, "ic xl")}<div><h1>${h(x.name)}</h1><p class="lede">${fac(f)}${h(FACTIONS[f])} · ${h(x.role)}</p>${x.desc.length ? `<ul class="udesc">${x.desc.map((d) => `<li>${h(d)}</li>`).join("")}</ul>` : ""}</div></div>`
    + `<div class="ugrid"><section><h2>Stats</h2><dl class="ustats">${facts}</dl></section>`
    + `<section><h2>Weapons</h2><table class="utable"><thead><tr><th>Weapon</th><th>Kind</th><th class="num">DPS per model</th><th class="num">Armour pierce</th></tr></thead><tbody>${wrows || '<tr><td colspan="4" class="mute">No weapons.</td></tr>'}</tbody></table></section></div>`
    + `<section class="ugame" id="unitgames" data-ident="${h(x.id)}" data-faction="${h(f)}"></section>`
    + `<section><h2>Matchups</h2><p class="mute small">A straight fight between one full squad of each, both untouched, simulated from the game's own weapon and armour values. Upgrades, abilities, cover and micro are left out, so treat it as a guide to who trades well, not a prediction. Summoned units are left out.</p>`
    + `<div class="mugrid">${mlist("Beats", x.best.filter((r) => r.win))}${mlist("Loses to", x.worst.filter((r) => r.loss))}</div></section>`
    + `<section><h2>Other ${h(FACTIONS[f])} units</h2><p class="ulinks">${same.map((y) => `<a class="ulink" href="${h(u(`/units/${f}/${y.slug}`))}">${icon(y.id)}${h(y.name)}</a>`).join("")}</p></section>`;
  const costTxt = Object.entries(x.cost).map(([k, v]) => `${v} ${k}`).join(", ");
  return C.page(`${x.name} (${FACTIONS[f]}): stats, weapons, matchups`, body, {
    wide: true,
    og: { title: `${x.name}, ${FACTIONS[f]}: Dawn of War IV unit`, description: `${x.name} in Dawn of War IV: ${costTxt ? costTxt + ", " : ""}${fmtComma(x.hp)} HP over ${models} model${models === 1 ? "" : "s"}, armour ${x.armor}. Weapons, damage and the units it beats.` },
  });
}

async function loadReplay(C, rid) {
  return C.db.prepare("select r.*, u.name as uploader_name, u.avatar as uploader_avatar from replays r left join users u on u.steam_id=r.uploader_id where r.id=?").bind(rid).first();
}

function takeHtml(r, review, ask, s, duration) {
  const rid = r.id;
  const admin = !!(s && s.admin);
  const owner = !!(s && s.steam_id === r.uploader_id);
  const logo = `<img src="${h(u("/static/img/logo.jpg"))}" alt="" width="40" height="40">`;
  let form = "";
  if (admin) {
    form = `<details${review ? "" : ask ? " open" : ""}><summary>${review ? "Edit the take" : "Write Bikerush's take"}</summary><form method="post" action="${h(u(`/r/${rid}/review`))}" class="stack">`
      + `<input type="hidden" name="csrf" value="${h(s.csrf)}"><label>What decided the game. Times like 7:58 become links to that moment.`
      + `<textarea name="body" maxlength="6000">${h(review ? review.body : "")}</textarea></label><button type="submit">Save</button>${
        review ? '<span class="mute small"> Save it empty to remove the take.</span>' : ""}</form></details>`;
  }
  if (review) {
    return `<section class="take" id="take"><div class="hd">${logo}<div><h2>BIKERUSH'S TAKE</h2><span>Reviewed ${h(ago(review.updated))}</span></div></div>`
      + `<div class="text">${renderComment(review.body, duration)}</div>${form}</section>`;
  }
  if (admin) {
    const who = ask ? `<p class="mute small">Review requested by ${h(ask.name || "the uploader")}, ${h(ago(ask.created))}.</p>` : "";
    return `<section class="take" id="take"><div class="hd">${logo}<div><h2>BIKERUSH'S TAKE</h2><span>Not reviewed yet</span></div></div>${who}${form}</section>`;
  }
  if (owner) {
    const inner = ask
      ? `<p class="mute small">You asked for a review ${h(ago(ask.created))}. Bikerush's notes will show up here.</p>`
      : `<form method="post" action="${h(u(`/r/${rid}/ask`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="bbtn" style="width:100%">`
        + "Ask Bikerush to review this game</button></form><p class=\"mute small\">From £15. He replies with times and a price first; nothing is paid until you agree.</p>";
    return `<section class="take" id="take"><div class="hd">${logo}<div><h2>BIKERUSH'S TAKE</h2><span>Get this game reviewed</span></div></div>${inner}</section>`;
  }
  return `<p style="margin:0 0 22px"><a class="bline" href="${h(u("/corner#coaching"))}">Want your own games reviewed by Bikerush? From £15</a></p>`;
}

function commentsHtml(C, r, comments, s, duration) {
  const live = comments.filter((c) => !c.deleted);
  const tops = comments.filter((c) => !c.parent_id);
  const kids = new Map();
  for (const c of comments) if (c.parent_id) teamsFirst(kids, c.parent_id, () => []).push(c);
  const replyTo = C.q("reply");
  const form = (parent = null) => {
    if (!s) return `<p class="signin"><a href="${h(u("/login?next=" + quote(u("/r/" + r.id))))}">Sign in with Steam</a> to join the discussion.</p>`;
    const id = parent ? `reply${parent}` : "say";
    return `<form class="say" method="post" action="${h(u(`/r/${r.id}/comment`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">${
      parent ? `<input type="hidden" name="parent" value="${parent}">` : ""}<label class="vh" for="${id}">Comment</label><textarea id="${id}" name="body" rows="${parent ? 2 : 4}" maxlength="2000" required `
      + `placeholder="${parent ? "Reply" : "What happened in this game?"}"></textarea><div class="row"><span class="help">Type a time like 12:40 to point at a moment. `
      + `**bold**, &gt; quote.</span><button type="submit">${parent ? "Reply" : "Post"}</button></div></form>`;
  };
  const one = (c, nested = false) => {
    let inner, meta;
    if (c.deleted) {
      inner = '<p class="gone">Comment deleted.</p>';
      meta = "";
    } else {
      const canDel = s && (s.steam_id === c.steam_id || s.admin);
      const acts = [];
      if (s && !nested) acts.push(`<a href="?reply=${c.id}#c${c.id}" data-reply="${c.id}">Reply</a>`);
      if (canDel) acts.push(`<form method="post" action="${h(u(`/c/${c.id}/delete`))}" data-confirm="Delete this comment?"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="link">Delete</button></form>`);
      meta = `<header>${c.avatar ? `<img src="${h(c.avatar)}" alt="" width="32" height="32" loading="lazy">` : '<span class="noav"></span>'}<a class="name" href="https://steamcommunity.com/profiles/${h(c.steam_id)}" rel="nofollow noopener" target="_blank">${h(c.name)}</a>`
        + `<a class="when" href="#c${c.id}"><time datetime="${iso(c.created)}">${h(ago(c.created))}</time></a>${acts.length ? `<span class="acts">${acts.join("")}</span>` : ""}</header>`;
      inner = `<div class="text">${renderComment(c.body, duration)}</div>`;
    }
    let sub = "";
    if (!nested) {
      const ks = kids.get(c.id) || [];
      const rf = s && replyTo === String(c.id) ? form(c.id) : "";
      if (ks.length || rf) sub = `<div class="replies">${ks.map((k) => one(k, true)).join("")}${rf}</div>`;
    }
    if (c.deleted && !sub) return "";
    return `<article class="c" id="c${c.id}">${meta}${inner}${sub}</article>`;
  };
  const thread = tops.map((c) => one(c)).join("");
  return `<section class="talk" id="talk"><h2>Discussion <span class="n">${live.length}</span></h2>${form()}<div class="thread">${thread}</div>${thread ? "" : '<p class="mute">No comments yet.</p>'}</section>`
    + `<template id="replyform">${s ? form(0) : ""}</template>`;
}

async function replay(C, rid) {
  const r = await loadReplay(C, rid);
  if (!r) return C.notFound("Replay not found");
  const meta = expandLite(JSON.parse(r.lite));
  const s = await C.session();
  const db = C.db;
  const [nv, ladderR, commentsR, reviewR, askR, logsR] = await Promise.all([
    newest(db),
    r.match_id ? db.prepare("select * from match_players where match_id=? order by slot").bind(r.match_id).all() : { results: [] },
    db.prepare("select c.*, u.name, u.avatar from comments c join users u on u.steam_id=c.steam_id where c.replay_id=? order by c.created").bind(rid).all(),
    db.prepare("select * from reviews where replay_id=?").bind(rid).first(),
    db.prepare("select q.*, u.name from review_requests q left join users u on u.steam_id=q.steam_id where q.replay_id=?").bind(rid).first(),
    db.prepare("select l.*, u.name from replay_logs l left join users u on u.steam_id=l.steam_id where l.replay_id=? order by l.created").bind(rid).all(),
  ]);
  const ladder = ladderR.results, comments = commentsR.results, logs = logsR.results;
  const tour = r.tournament_id ? await db.prepare("select id, name, slug from tournaments where id=?").bind(r.tournament_id).first() : null;
  const players = meta.players;
  for (const p of players) p.won = r.winner_team === null ? null : p.team === r.winner_team;
  const lranks = await ladderLookup(C, players.map((p) => nameKey(p.name)));
  const old = r.version !== nv;
  const facts = [["Length", mmss(r.duration)]];
  const res = meta.result;
  if (r.winner_team !== null) {
    const loser = players.find((p) => p.slot === (res || {}).loser_slot);
    let txt = h(players.filter((p) => p.won).map((p) => p.name).join(" & ")) + " won";
    if (loser && res.how === "objective") txt += `<span class="sub">${h(loser.name)}'s HQ fell at ${mmss((res.tick || 0) / TPS)}</span>`;
    else if (loser) txt += `<span class="sub">${h(loser.name)} surrendered at ${mmss(((res || {}).tick || 0) / TPS)}</span>`;
    else if (res && res.how) txt += `<span class="sub">${h({ objective: "Won on the objective", quit: "The other side quit", disconnect: "The other side disconnected", surrender: "The other side surrendered", reported: "Result reported by Dow4Replays" }[res.how] || "Result reported by Dow4Replays")}</span>`;
    facts.push(["Result", `<span class="spoil">${txt}</span>`]);
  } else facts.push(["Result", '<span class="mute">Not recorded</span><span class="sub">The replay file does not say who won. Dow4Replays records it for matches it uploads</span>']);
  facts.push(["Patch", h(verShort(r.version)) + (old ? '<span class="sub warn">Older than the newest patch. Will probably desync.</span>' : "")]);
  facts.push(["Played", `<time datetime="${iso(r.played)}">${h(dayMonYearTime(r.played))}</time>`]);
  const needs = [];
  if (r.balance) needs.push("Dow4Balance" + (r.balance !== "yes" ? " #" + r.balance : ""));
  if (r.spectator) needs.push("Dow4Observer");
  facts.push(["Needs", needs.length ? h(needs.join(", ")) : "Dow4Replays or Dow4Observer"]);
  if (ladder.length) {
    const lines = ladder.map((x) => {
      if (x.rating_after !== null && x.rating_before !== null) {
        const d = Math.trunc(x.rating_after - x.rating_before);
        return `${h(x.name)} ${Math.trunc(x.rating_after)}<span class="sub">${d >= 0 ? "+" : ""}${d} after this game</span>`;
      }
      return `${h(x.name)}<span class="sub">${h(x.result)}</span>`;
    });
    facts.splice(1, 0, ["Ranked match", lines.map((l) => `<span class="rk">${l}</span>`).join("")]);
  }
  if (meta.spectators.length) facts.push(["Spectating", h(meta.spectators.map((p) => p.name).join(", "))]);
  if (tour) facts.splice(1, 0, ["Tournament", `<a href="${h(u("/t/" + tour.slug))}">${h(tour.name)}</a>${r.t_round ? `<span class="sub">${h(r.t_round)}</span>` : ""}`]);
  const up = r.uploader_name || (r.source !== "upload" ? "Ranked match import" : "Unknown");
  facts.push(["Uploaded", `${h(up)}<span class="sub">${h(ago(r.uploaded))}</span>`]);
  const dl = `<a class="btn" href="${h(u(`/r/${rid}/download`))}">Download replay</a><span class="dlmeta">${f1(r.size / 1048576)} MB, ${r.downloads} download${r.downloads === 1 ? "" : "s"}</span><a class="loglink" href="#logs">${logs.length ? `Player logs (${logs.length}) · attach yours` : "Attach your Player.log"}</a>`;
  const owner = s && (s.steam_id === r.uploader_id || s.admin);
  let tools = "";
  if (owner) {
    const tours = await openTournaments(C, s);
    if (tour && !tours.some((t) => t.id === tour.id)) tours.unshift(tour);
    tools = `<details class="owner"><summary>Edit</summary><form method="post" action="${h(u(`/r/${rid}/edit`))}" class="stack">`
      + `<input type="hidden" name="csrf" value="${h(s.csrf)}"><label>Note<input name="title" maxlength="100" value="${h(r.title)}"></label>`
      + `<label>Dow4Balance hash<input name="balance" maxlength="12" value="${h(r.balance === "yes" ? "" : r.balance)}" placeholder="blank if unmodded"></label>`
      + `<label class="check"><input type="checkbox" name="spectator" value="1"${r.spectator ? " checked" : ""}> Needs Dow4Observer</label>`
      + `<label>Tournament<select name="tournament"><option value="">None</option>${tours.map((t) => `<option value="${t.id}"${t.id === r.tournament_id ? " selected" : ""}>${h(t.name)}</option>`).join("")}</select></label>`
      + `<label>Round or match<input name="round" maxlength="40" value="${h(r.t_round || "")}"></label>`
      + '<button type="submit">Save</button></form>'
      + `<form method="post" action="${h(u(`/r/${rid}/delete`))}" class="del" data-confirm="Delete this replay and its comments?">`
      + `<input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="danger">Delete replay</button></form></details>`;
  }
  const sides = players.map((p) => `<div class="side ${h(p.faction)}${p.won ? " won" : ""}"><div class="who">${fac(p.faction)}<a href="${h(u("/p/" + quote(nameKey(p.name))))}">${h(p.name)}</a>${ladderChip(lranks.get(nameKey(p.name)))}</div><div class="what">${
    h(FACTIONS[p.faction] || "")}${p.commander ? ", " + h(commanderName(p.commander)) : ""}</div>${p.won ? '<span class="flag spoil">Won</span>' : ""}</div>`);
  const spoiler = r.winner_team !== null ? '<button type="button" class="link spoilbtn" data-spoil hidden>Hide results</button>' : "";
  const head = `<div class="matchhead"><div class="titles"><h1>${h(r.map)}</h1>${r.title ? `<p class="note">${h(r.title)}</p>` : ""}<div class="sides">${sides.join('<span class="vs">vs</span>')}</div></div>`
    + `<div class="actions">${dl}${spoiler}${tools}</div></div>`;
  const tapeData = {
    duration: r.duration,
    players: players.map((p) => ({ name: p.name, slot: p.slot, faction: p.faction, team: p.team, events: p.events.map((e) => [e[0] / TPS, e[1], display(e[2]), e[1] === "unit" || e[1] === "lost" ? Number(unitInfo(e[2]).value || 0) : 0]) })),
    result: res,
  };
  const tape = '<figure class="tape" id="tape"><figcaption><span>Army value on the field</span>'
    + `<span class="hint">What each player's living squads cost (${resIcon("req")} + ${resIcon("power")}, dominion ×${DOMINION_RATE}). Click to mention that moment in a comment.</span></figcaption>`
    + '<div class="fig" id="tapefig"></div><div class="legend"><span><i class="k unit"></i>squad ready</span>'
    + '<span><i class="k research"></i>research done</span><span><i class="k strat"></i>stratagem</span>'
    + '<span><i class="k lost"></i>squad lost</span><span><i class="k cap"></i>point taken</span></div>'
    + `<script type="application/json" id="tapedata">${jsonScript(tapeData)}</script></figure>`;
  const factrows = facts.map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${v}</dd></div>`).join("");
  const statRows = players.map((p) => `<tr${p.won ? ' class="won"' : ""}><td>${fac(p.faction)}${h(p.name)}</td><td class="num">${pyFloat(p.opm)}</td><td class="num">${p.units}</td><td class="num">${p.lost}</td>`
    + `<td class="num">${p.research}</td><td class="num">${p.strats}</td><td class="num">${p.req}</td><td class="num">${p.power}</td></tr>`).join("");
  const board = '<div class="scroll"><table class="ledger board"><thead><tr><th>Player</th><th class="num" title="Orders per minute, '
    + 'not counting selection or camera">Orders/min</th><th class="num">Squads</th><th class="num">Lost</th>'
    + '<th class="num">Research</th><th class="num">Stratagems</th><th class="num" title="Requisition points taken">'
    + `${resIcon("req")} points</th><th class="num" title="Power nodes taken">${resIcon("power")} nodes</th></tr></thead><tbody>${statRows}</tbody></table></div>`;
  const kinds = { unit: "", research: "Research", strat: "Stratagem" };
  const COST = ["req", "power", "dominion", "waaagh"];
  const byTeam = players.map((p, i) => [p, i]).sort((a, b) => (a[0].team ?? 0) - (b[0].team ?? 0) || a[1] - b[1]).map((x) => x[0]);
  const cols = byTeam.map((p) => {
    let spent = 0;
    const lis = p.events.filter((e) => e[1] in kinds).map((e) => {
      const t = Math.floor(e[0] / TPS);
      let cost = "", run = "";
      if (e[1] === "unit") {
        const ui = unitInfo(e[2]);
        cost = costHtml(ui, COST);
        spent += Number(ui.value || 0);
        run = `<span class="run" title="Spent on squads so far">${fmtComma(spent)}</span>`;
      }
      return `<li data-t="${t}" class="${e[1]}"><time>${mmss(t)}</time>${icon(e[2])}<span class="nm">${h(display(e[2]))}${kinds[e[1]] ? `<em>${kinds[e[1]]}</em>` : ""}</span><span class="cost">${cost}</span>${run}</li>`;
    }).join("");
    return `<div class="bo ${h(p.faction)}"><h3>${fac(p.faction)}${h(p.name)}</h3>${lis ? `<ol>${lis}</ol>` : '<p class="mute">No build events. AI players and spectators send none.</p>'}`
      + `<details class="bosum" open><summary>Combat</summary><div class="bss" data-slot="${p.slot}"><p class="mute">Loading…</p></div></details></div>`;
  });
  const bo = `<section class="orders"><h2>Build orders</h2><p class="lede">Squads with their price, and on the right the running total spent on squads. Research and stratagems are marked.</p><div class="bocols n${cols.length}">${cols.join("")}</div></section>`;
  const rosterCols = byTeam.map((p) => {
    const m = new Map();
    for (const [t, what, ident] of p.events) {
      if (what !== "unit" && what !== "lost") continue;
      const key = display(ident) || ident;
      if (!m.has(key)) m.set(key, { ident, t, built: 0, lost: 0 });
      const r = m.get(key);
      if (what === "unit") r.built += 1;
      else r.lost += 1;
    }
    const cards = [...m.entries()].filter(([, r]) => r.built).sort((a, b) => a[1].t - b[1].t).map(([name, r]) => {
      const ui = unitInfo(r.ident);
      return `<details class="rc" data-rk="${h(p.slot + "|" + name)}"><summary title="${h(name)}: click for this unit's performance">${icon(r.ident, "ic lg")}<div class="rb"><b>${h(name)}</b>`
        + `<span class="rn">${r.built} built${r.lost ? ` · <span class="down">${r.lost} lost</span>` : ""}</span><span class="cost">${costHtml(ui, COST)}</span><span class="rk"></span></div></summary><div class="rdet"></div></details>`;
    });
    return `<div class="rcol ${h(p.faction)}"><h3>${fac(p.faction)}${h(p.name)}</h3>${cards.length ? `<div class="rgrid">${cards.join("")}</div>` : '<p class="mute">Nothing built.</p>'}</div>`;
  });
  const roster = `<section class="roster"><h2>Armies</h2><div class="rcols n${rosterCols.length}">${rosterCols.join("")}</div></section>`;
  const tabDefs = [["trades", "Trades"], ["squads", "Squads"], ["matrix", "What killed what"], ["perf", "Performance"]];
  const live = `<section class="dtabs" id="details"><div id="perfsec" data-rid="${h(rid)}" hidden></div><div id="tradesec" data-rid="${h(rid)}" hidden></div>`
    + `<div class="tabbar" role="tablist">${tabDefs.map(([k, l], i) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${i === 0}">${l}</button>`).join("")}</div>`
    + tabDefs.map(([k], i) => `<div class="tabpane loading" role="tabpanel" data-pane="${k}"${i ? " hidden" : ""}><p class="mute">Loading…</p></div>`).join("") + "</section>";
  const more = await relatedHtml(C, r, players, nv);
  const body = `${head}<div class="matchgrid"><div class="main">${tape}${board}</div><dl class="facts">${factrows}</dl></div>${takeHtml(r, reviewR, askR, s, meta.duration)}${roster}${adUnit(C)}${bo}${live}${adUnit(C)}${more}${commentsHtml(C, r, comments, s, meta.duration)}<div class="aftertalk">${logsHtml(C, r, logs, s)}${reportHtml(C, s, players, rid)}</div>`;
  const vs = players.map((p) => `${p.name} (${FACTIONS[p.faction] || "?"})`).join(" vs ");
  const desc = `${vs || "Replay"} on ${r.map}, ${mmss(r.duration)}, patch ${verShort(r.version)}. Build orders, army chart${meta.killlog ? ", trades" : ""} and discussion.`;
  const names = players.map((p) => p.name).join(" vs ") || "replay";
  const known = (f) => ["spm", "ork", "nec", "adm"].includes(f);
  const perTeam = Math.max(0, ...Object.values(players.reduce((a, p) => ((a[p.team] = (a[p.team] || 0) + 1), a), {})));
  const image = players.length === 2 && players.every((p) => known(p.faction))
    ? `/static/img/og/${players[0].faction}-${players[1].faction}.jpg`
    : perTeam >= 2 && perTeam <= 4 ? `/static/img/og/team-${perTeam}.jpg` : null;
  return C.page(`${r.map}, ${names}`, body, { wide: true, og: { title: `${r.map}: ${names}`, description: desc, image } });
}

async function corner(C) {
  const s = await C.session();
  const admin = !!(s && s.admin);
  const db = C.db;
  const revs = (await db.prepare("select v.replay_id, v.updated, v.body, r.map from reviews v join replays r on r.id=v.replay_id order by v.updated desc limit 20").all()).results;
  const queue = admin ? (await db.prepare("select q.replay_id, q.created, u.name, r.map from review_requests q join replays r on r.id=q.replay_id left join users u on u.steam_id=q.steam_id where q.done=0 order by q.created").all()).results : [];
  const inq = admin ? (await db.prepare("select * from inquiries where handled=0 order by created desc limit 50").all()).results : [];
  const players = await fetchPlayers(db, [...new Set([...revs.map((x) => x.replay_id), ...queue.map((x) => x.replay_id)])]);
  const flash = C.q("sent") ? "<p class=\"flash\">Thanks. Your inquiry was sent, and Bikerush will reply by email with the times he's free.</p>" : "";
  let adminbox = "";
  if (admin) {
    const qi = queue.map((x) => `<li><a href="${h(u("/r/" + x.replay_id))}#take"><b>${h((players.get(x.replay_id) || []).map((p) => p.name).join(" v "))}</b> on ${h(x.map)}</a> <span class="mute small">asked by ${h(x.name || "?")}, ${h(ago(x.created))}</span></li>`).join("") || '<li class="mute">No open requests.</li>';
    const ii = inq.map((x) => `<li><b>${h(x.name)}</b> <span class="mute small">${h(x.session)} · ${h(ago(x.created))}</span><br><span class="small">${h(x.email)}${x.discord ? " · Discord " + h(x.discord) : ""}${x.times ? " · " + h(x.times) : ""}</span><br><span class="small mute">${h(x.about || "")}</span>`
      + `<form method="post" action="${h(u(`/corner/inquiry/${x.id}/done`))}" style="margin-top:6px"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit">Mark handled</button></form></li>`).join("") || '<li class="mute">No new inquiries.</li>';
    adminbox = `<section class="csec" style="border-top:2px solid var(--br)"><div class="cgrid"><div><h2>Review requests</h2><ul class="queue2">${qi}</ul></div>`
      + `<div><h2>Coaching inquiries</h2><ul class="queue2">${ii}</ul></div></div><p class="mute small">Only admins see this box.</p></section>`;
  }
  const li = ([a, b, c]) => `<li><span class="row"><b>${h(a)}</b><i></i><span>${h(b)}</span></span><span class="d">${h(c)}</span></li>`;
  const rl = revs.map((x) => {
    const ps = players.get(x.replay_id) || [];
    return `<a href="${h(u("/r/" + x.replay_id))}#take"><b>${h(ps.map((p) => p.name).join(" v "))} <span>· ${h(ps.map((p) => FACTIONS[p.faction] || "?").join(" v "))}</span></b><em>${h(x.map)}</em><small>${h(ago(x.updated))}</small></a>`;
  }).join("") || '<p class="mute">No reviews yet.</p>';
  const thumb = (vid) => h(u(`/static/img/yt-${vid.toLowerCase().replace(/_/g, "-")}.jpg`));
  const big = VIDEOS[0];
  const vlist = VIDEOS.slice(1).map(([v, k, t]) => `<a href="https://www.youtube.com/watch?v=${v}"><img src="${thumb(v)}" alt=""><span><span class="k2">${h(k)}</span>${h(t)}</span></a>`).join("");
  const opts = [...RATES, ...EXTRAS].map(([a, b]) => `<option>${h(a + ", " + b)}</option>`).join("");
  const body = `<div class="cornerpage">${flash}
<div class="ban"><img src="${h(u("/static/img/banner.jpg"))}" alt="Bikerushownz banner: Twitch BikeRush, YouTube Bikerushownz"></div>
<div class="ctop"><div class="intro"><h1><img src="${h(u("/static/img/logo.jpg"))}" alt="" width="60" height="60">Bikerush's corner</h1>
<p>Games I've reviewed, my videos, and coaching. Upload a game and press "Ask Bikerush to review this" on its page, or book a session and we go through your games on a call.</p>
<p>I made my name in competitive Command &amp; Conquer and reached the last eight of the $75,000 Grey Goo finals at PAX South in 2016. Now I play Dawn of War IV ranked and stream it. I run every session myself.</p>
<div class="links"><a href="https://www.twitch.tv/bikerush">Twitch</a><a href="https://www.youtube.com/@BikeRush">YouTube, 15.1k</a><a href="${BR_DISCORD}">Discord</a></div></div>
<div class="cbox" id="coaching"><h2>Coaching</h2><p>One-to-one on a call. Nothing is paid until we've agreed a time, then by PayPal.</p><ul class="menu">${RATES.map(li).join("")}</ul><a class="bbtn" href="#inquiry">Send an inquiry</a></div></div>
${adminbox}
<section class="csec"><h2>Reviewed games</h2><p class="lede">Replays from this site with my notes at the moments that decided them.</p><div class="rlist">${rl}</div></section>
<section class="csec"><div class="vids"><a class="big" href="https://www.youtube.com/watch?v=${big[0]}"><img src="${thumb(big[0])}" alt=""><span class="k" style="color:#7BD83B">${h(big[1])}</span><strong>${h(big[2])}</strong></a><div class="list"><h2>Videos</h2>${vlist}</div></div></section>
<section class="csec"><h2>Smaller things</h2><p class="lede">No full session needed. Same deal: ask first, pay once I've said yes.</p><ul class="menu cgrid">${EXTRAS.map(li).join("")}</ul></section>
<section class="csec" id="inquiry"><h2>Send an inquiry</h2><p class="lede">It comes straight to me, and I reply by email with the times I'm free. Please don't include passwords or card details.</p>
<form class="inq" method="post" action="${h(u("/corner/inquiry"))}">
<label>Name or in-game name<input type="text" name="name" maxlength="80" required></label>
<label>Email<input type="email" name="email" maxlength="160" required></label>
<label>Session<select name="session">${opts}</select></label>
<label>Discord username (optional)<input type="text" name="discord" maxlength="60"></label>
<label class="full">When you're free, and your time zone<input type="text" name="times" maxlength="200"></label>
<label class="full">Faction, rank and what you want to work on. Paste a replay link from this site if you have one.<textarea name="about" rows="4" maxlength="2000"></textarea></label>
<label class="hp" aria-hidden="true">Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<label class="check full"><input type="checkbox" name="adult" value="1" required> I'm 18 or over, or my parent or guardian is booking for me.</label>
<div class="full"><button type="submit">Send inquiry</button></div>
</form></section></div>`;
  return C.page("Bikerush's corner, DoW4 Central", body, { wide: true, og: { title: "Bikerush's corner", description: "Dawn of War IV coaching, replay reviews and videos from Bikerush." } });
}

async function inquiry(C) {
  const f = await C.form();
  if (f === null) return C.text(413, "form too large");
  if (f.website) return C.redirect(u("/corner?sent=1#inquiry"));
  const name = (f.name || "").trim().slice(0, 80), email = (f.email || "").trim().slice(0, 160);
  if (!name || !email.includes("@") || !f.adult) return C.text(400, "Fill in your name, a valid email, and tick the age box.");
  if (!(await C.rate("inquiry", C.ip(), 5, 3600))) return C.text(429, "Too many inquiries from here. Try again later.");
  const s = await C.session();
  await C.db.prepare("insert into inquiries(steam_id, name, email, session, discord, times, about, created) values(?,?,?,?,?,?,?,?)")
    .bind(s ? s.steam_id : null, name, email, (f.session || "").slice(0, 80), (f.discord || "").trim().slice(0, 60), (f.times || "").trim().slice(0, 200), (f.about || "").trim().slice(0, 2000), now()).run();
  try {
    await mailInquiry(C, { name, email, session: (f.session || "").slice(0, 80), discord: (f.discord || "").trim().slice(0, 60), times: (f.times || "").trim().slice(0, 200), about: (f.about || "").trim().slice(0, 2000), steam: s ? `${s.name || ""} (Steam ${s.steam_id})` : "" });
  } catch (e) {
    console.log("inquiry mail failed", String(e));
  }
  return C.redirect(u("/corner?sent=1#inquiry"));
}

function looksLikeSpam(x) {
  return /^\s*(hello|hi|dear)\s+https?:\/\//i.test(x.about) || /(seo|search index|website traffic|backlinks|google ranking)/i.test(x.about);
}

function b64(str) {
  const b = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return btoa(bin).replace(/.{1,76}/g, "$&\r\n");
}

async function mailInquiry(C, x) {
  const to = C.env.INQUIRY_TO, from = C.env.INQUIRY_FROM || "corner@mail.dow4central.com";
  if (!C.env.MAIL || !to || looksLikeSpam(x)) return;
  const one = (v) => String(v || "").replace(/[\r\n]+/g, " ").trim();
  const reply = /^[^\s<>@"]+@[^\s<>@"]+$/.test(one(x.email)) ? one(x.email) : "";
  const subj = `Coaching inquiry: ${one(x.name)}${x.session ? ", " + one(x.session) : ""}`;
  const text = [
    `Name: ${x.name}`, `Email: ${x.email}`, `Session: ${x.session || "-"}`, `Discord: ${x.discord || "-"}`,
    `Free: ${x.times || "-"}`, x.steam ? `Signed in as: ${x.steam}` : "Not signed in", "", x.about || "(no message)", "",
    `Reply to this email to answer them. All inquiries: ${C.site}/corner#inquiry`,
  ].join("\r\n");
  const id = `<${crypto.randomUUID()}@mail.dow4central.com>`;
  const raw = [
    `From: "DoW4 Central" <${from}>`, `To: <${to}>`, reply ? `Reply-To: <${reply}>` : "", `Subject: =?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(subj)))}?=`,
    `Message-ID: ${id}`, `Date: ${new Date().toUTCString()}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64",
  ].filter(Boolean).join("\r\n") + "\r\n\r\n" + b64(text);
  await C.env.MAIL.send(new EmailMessage(from, to, raw));
}

function guide(C) {
  const up = h(u("/upload"));
  const body = `<div class="head"><h1>Uploading replays from Windows</h1><p class="lede">From a finished match to a shareable link in about two minutes. The game does not keep replay files by itself, so the first step is a small mod that saves them.</p><a class="btn" href="${up}">Go to upload</a></div>
<nav class="toc" aria-label="On this page"><a href="#install">1. Install the mod</a><a href="#play">2. Play a match</a><a href="#find">3. Find the file</a><a href="#signin">4. Sign in</a><a href="#upload">5. Upload</a><a href="#watch">Watching a replay</a><a href="#trouble">If something goes wrong</a></nav>
<section class="guide">
<h2 id="install"><span>1</span>Install Dow4Replays</h2>
<p>Dow4Replays saves every match you play or watch. Dow4Observer does the same and adds the observer bar and spectator slot; either one works.</p>
<p><b>Easiest on Windows:</b> run the <a href="${INSTALLER}">installer</a> (<a href="${h(u("/mods"))}">mod manager guide</a>), open <b>DoW4 Mod Manager</b> from your desktop and pick <b>Replays</b>. The manager keeps the mod up to date, and its <b>MY REPLAYS</b> button opens the folder you upload from (step 3). Windows may warn that the installer is unsigned: <b>More info</b>, then <b>Run anyway</b>.</p>
<p>By hand instead (also Linux and Steam Deck), get the zip from the <a href="${MODS}">mods page</a>:</p>
<ol class="steps">
<li>In Steam, right-click <b>Dawn of War IV</b>, then <b>Manage</b>, then <b>Browse local files</b>.</li>
<li>Open folders until you see <code>DawnOfWar4.exe</code>. It is usually one more <code>DawnOfWar4</code> folder down.</li>
<li>Extract everything in the zip next to <code>DawnOfWar4.exe</code>. Say yes if Windows asks to merge folders.</li>
<li>Check that <code>winhttp.dll</code> and the <code>BepInEx</code> folder now sit right beside <code>DawnOfWar4.exe</code>.</li>
<li>Start the game. The first start takes 1 to 5 minutes longer while the mod loader sets itself up; later starts are normal.</li>
</ol>
<p class="tip">Not the same folder as <code>Documents\\DawnOfWar4</code>. That one holds your settings and, later, your replays. The mod goes into the game's install folder.</p>

<h2 id="play"><span>2</span>Play a match</h2>
<p>Play as usual. When the match ends the replay is saved on its own, named after the date, time and map, for example <code>2026-12-07_12-38_BarrenFrontline.replay</code>.</p>
<p>To save a match by hand, press <kbd>F10</kbd> in game and choose <b>Save current/last match</b>.</p>
<p>From version 0.5 the mod also writes a <b>kill log</b> into the replay: which squad killed which models. The replay page then shows value killed and lost, trade ratios and what each squad killed. For an older replay, watch it through the <kbd>F10</kbd> browser and upload it again; the page updates with the part you watched.</p>

<h2 id="find"><span>3</span>Find the replay file</h2>
<p>With the mod manager: click <b>MY REPLAYS</b> at the bottom. It also finds a Documents folder that OneDrive has moved. Without it:</p>
<ol class="steps">
<li>Press <kbd>Win</kbd> + <kbd>R</kbd>.</li>
<li>Paste <code>%USERPROFILE%\\Documents\\DawnOfWar4\\Replays</code> and press <kbd>Enter</kbd>.</li>
<li>File Explorer opens on your replays, newest at the bottom. Click the <b>Date modified</b> column header to put the newest at the top.</li>
</ol>
<p class="tip">If Windows says the folder does not exist and you use OneDrive, your Documents folder has probably moved. Try <code>%OneDrive%\\Documents\\DawnOfWar4\\Replays</code> instead.</p>
<p>The <kbd>F10</kbd> menu in game lists the same files, if you want to check which one is which first.</p>

<h2 id="signin"><span>4</span>Sign in with Steam</h2>
<ol class="steps">
<li>Click <b>Sign in with Steam</b> at the top right of this site. On a phone it is under <b>Menu</b>.</li>
<li>You land on Steam's own page at <code>steamcommunity.com</code>. Sign in there, or click <b>Sign In</b> if you are already logged in.</li>
<li>Steam sends you back here. The site only receives your Steam ID, public name and avatar, never your password.</li>
</ol>

<h2 id="upload"><span>5</span>Upload</h2>
<ol class="steps">
<li>Open the <a href="${up}">Upload</a> page.</li>
<li>Drag one or more <code>.replay</code> files from File Explorer onto the box. Or click the box, paste the folder path from step 3 into the address bar of the window that opens, and pick the files.</li>
<li>Optional: write a short note, such as "Close game, Necron rush".</li>
<li>Tick <b>Played with Dow4Balance</b> if the match used the balance mod, and type the hash shown in the corner of the screen. Tick <b>Needs Dow4Observer</b> if someone sat in the spectator slot.</li>
<li>Click <b>Upload</b>. Each file shows its result in the list below; click it to open the replay page.</li>
</ol>
<p>Copy the address of the replay page to share it. That page shows the build orders, an army chart and comments. Click any moment on the chart to add its time to your comment.</p>

<h2 id="watch">Watching someone else's replay</h2>
<ol class="steps">
<li>On the replay page, click <b>Download replay</b>.</li>
<li>Move the file into <code>Documents\\DawnOfWar4\\Replays</code>, the folder from step 3.</li>
<li>In game, press <kbd>F10</kbd> and pick it from the list.</li>
</ol>
<p class="tip">You need the same game patch the replay was recorded on, plus Dow4Balance or Dow4Observer if the replay page says so under <b>Needs</b>.</p>

<h2 id="trouble">If something goes wrong</h2>
<dl class="faq">
<dt>The Replays folder does not exist</dt><dd>The mod has not loaded. Check that <code>winhttp.dll</code> sits next to <code>DawnOfWar4.exe</code>, not inside a subfolder, then start the game and finish one match.</dd>
<dt>Pressing F10 does nothing</dt><dd>Same cause: the mod is not loaded. Some antivirus programs remove <code>winhttp.dll</code>; extract the zip again and allow the file.</dd>
<dt>"Already uploaded, open it"</dt><dd>Someone, maybe your opponent, uploaded the same match first. Click the line to open its page; nothing is lost.</dd>
<dt>"Not a Dawn of War IV replay"</dt><dd>Files in <code>Savegames</code> are campaign saves, not replays. Only <code>.replay</code> files from the <code>Replays</code> folder work.</dd>
<dt>The file is over 20 MB</dt><dd>Very long matches can pass the limit. Post the file somewhere else and link it in a comment on another replay.</dd>
<dt>A downloaded replay will not play</dt><dd>It was recorded on another patch, or needs a mod you do not have. Check <b>Needs</b> on its page.</dd>
</dl>
</section>`;
  return C.page("How to upload replays", body);
}

const MANIFEST = "https://lunarmerlin.net/dow4/pkg/manifest.txt";
const MANUAL = "https://lunarmerlin.net/dow4/";

async function manifest() {
  try {
    const res = await fetch(MANIFEST, { cf: { cacheTtl: 300, cacheEverything: true }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return {};
    const out = {};
    for (const line of (await res.text()).split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const [id, version, , , size] = line.trim().split("|");
      out[id] = { version, size: Number(size) || 0 };
    }
    return out;
  } catch {
    return {};
  }
}

async function modsPage(C) {
  const m = await manifest();
  const v = (id) => (m[id] ? h(m[id].version) : "?");
  const vers = m.manager
    ? `<p class="mmvers"><span>Manager <b>${v("manager")}</b></span><span>Replays and Observer <b>${v("replays")}</b></span><span>Balance <b>${v("balance")}</b></span><span>Game patch <b>1.0.7</b></span></p>`
    : "";
  const shot = h(u("/static/img/mod-manager.png"));
  const body = `<div class="mmtop"><div><h1>DoW4 Mod Manager</h1>
<p class="lede">One installer for the Dawn of War IV replay mod, the spectator slot and the balance mod. The manager turns them on and off, keeps them up to date, and starts the game for you. Free, Windows 10 and 11.</p>${vers}</div>
<div class="mmdl"><a class="btn" href="${INSTALLER}">Download the installer</a><small>Dow4Mods-Setup.exe, about 35 MB</small></div></div>
<nav class="toc" aria-label="On this page"><a href="#which">Which mod do I need?</a><a href="#install">Install</a><a href="#screen">The manager screen</a><a href="#online">Playing online</a><a href="#updates">Updates</a><a href="#vanilla">Vanilla and uninstall</a><a href="#trouble">If something goes wrong</a><a href="#manual">Linux and manual install</a></nav>
<section class="guide">
<h2 id="which">Which mod do I need?</h2>
<p>You pick one of these in the manager. You can change it any time the game is closed.</p>
<div class="pick">
<div><h3>Replays</h3><p>Saves every match you play or watch, with a kill log. Adds a replay browser on <kbd>F10</kbd> and stat panels while watching.</p><p class="who">Only you need it. Safe in any lobby, including ranked.</p></div>
<div><h3>Replays + spectator slot</h3><p>Everything in Replays, plus a third slot on 1v1 maps so a friend or caster can watch live with fog off.</p><p class="who">Everyone in the lobby needs it on. Custom lobbies only.</p></div>
<div><h3>Balance mod</h3><p>Changes unit stats from a shared balance file. A separate switch, on top of either choice above.</p><p class="who">Everyone in the match needs the same version. Never in ranked.</p></div>
</div>
<p class="tip">Not sure? Pick <b>Replays</b>. It is the default, it never affects the other players, and it is what you need to upload games to this site.</p>

<h2 id="install"><span>1</span>Install</h2>
<ol class="steps">
<li>Close Dawn of War IV. If it is still running, the installer asks you to close it and click <b>Retry</b>.</li>
<li>Run <code>Dow4Mods-Setup.exe</code>. Windows may say <b>"Windows protected your PC"</b> because the installer is not code-signed: click <b>More info</b>, then <b>Run anyway</b>.</li>
<li>Click <b>Next</b> on the welcome page.</li>
<li>The <b>Dawn of War IV folder</b> is filled in for you: the installer looks through every Steam library. Check it is the folder with <code>DawnOfWar4.exe</code> in it, then click <b>Install</b>. If it is empty or wrong, click <b>Browse</b> and pick that folder.</li>
<li>Wait for it to finish. It takes under a minute.</li>
<li>Leave <b>Open DoW4 Mod Manager now</b> ticked and click <b>Finish</b>. The manager is also on your desktop and in the Start menu.</li>
</ol>
<p class="tip">The first time the game starts with mods it takes 1 to 5 minutes longer than usual while the mod loader sets itself up. That is normal and only happens once, and again after a game patch.</p>

<h2 id="screen"><span>2</span>The manager screen</h2>
<div class="anat"><img src="${shot}" alt="The DoW4 Mod Manager window: status, uplink, replay options, balance switch and play buttons" width="560" height="764" loading="lazy">
<ol>
<li><b>GAME FOUND</b><span>The game folder the manager is using. If it can't find the game, it asks you to pick the folder.</span></li>
<li><b>STATUS</b><span><b>MODS ON</b> with what is on, <b>VANILLA</b> when mods are off, or <b>GAME RUNNING</b>. While the game runs every switch is locked; close the game to change anything.</span></li>
<li><b>UPLINK</b><span>Update state. <b>UP TO DATE</b> lists your versions. <b>UPDATE</b> or <b>INSTALL</b> is a button: click it to download. <b>NO CONNECTION</b> means it couldn't check; your mods still work.</span></li>
<li><b>REPLAYS &amp; OBSERVER</b><span>Pick <b>Off</b>, <b>Replays</b> or <b>Replays + spectator slot</b>. See <a href="#which">which one</a>.</span></li>
<li><b>BALANCE MOD</b><span>On or off. Only turn it on when everyone in your match has it on too.</span></li>
<li><b>PLAY WITH MODS</b><span>Saves your choice and starts the game through Steam.</span></li>
<li><b>PLAY VANILLA</b><span>Starts the game with every mod off, including mods from other sites. Your choices are remembered for next time.</span></li>
<li><b>FOOTER</b><span><b>REPLAY SITE</b> opens the replay site, <b>MY REPLAYS</b> opens the folder your replays are saved in, <b>UNINSTALL</b> removes everything, <b>GAME FOLDER</b> opens the game folder.</span></li>
</ol></div>
<p>You don't have to start the game from the manager. Starting it from Steam uses whatever you last picked.</p>

<h2 id="online"><span>3</span>Playing online without desyncs</h2>
<p>Dawn of War IV runs the same simulation on every player's PC. If one PC runs different rules, the game notices within seconds and ends the match with a desync.</p>
<table class="rules"><thead><tr><th>Your setup</th><th>The other players</th><th>Result</th></tr></thead><tbody>
<tr><td>Replays</td><td>Anything, mods or not</td><td class="ok">Fine</td></tr>
<tr><td>Replays + spectator slot</td><td>Also on Replays + spectator slot</td><td class="ok">Fine</td></tr>
<tr><td>Replays + spectator slot, someone in the spectator slot</td><td>Replays, or no mods</td><td class="no">Desync</td></tr>
<tr><td>Replays + spectator slot, spectator slot empty</td><td>Anything</td><td class="ok">Fine</td></tr>
<tr><td>Balance mod</td><td>Same Balance version</td><td class="ok">Fine</td></tr>
<tr><td>Balance mod</td><td>No Balance, or another version</td><td class="no">Desync at the start</td></tr>
<tr><td>Anything</td><td>A mod from elsewhere that changes gameplay</td><td class="no">Can desync</td></tr>
</tbody></table>
<p class="tip">Desync in the first seconds of a match? Someone is running a mod that changes the game. Each player opens <code>BepInEx\\LogOutput.log</code> in the game folder: the lines that say <b>Loading [...]</b> list every mod that player had on. Compare them.</p>

<h2 id="updates"><span>4</span>Updates</h2>
<ul class="steps">
<li>Opening the manager checks for updates and installs them by itself. The UPLINK line then says <b>UPDATED</b>.</li>
<li>While the manager stays open it checks again every 30 minutes, and when you close the game.</li>
<li>Nothing is installed while the game is running.</li>
<li>The manager updates itself too. It restarts once when it does.</li>
<li>After a game patch, wait for a mod update before playing with mods. The manager picks it up as soon as it is out.</li>
</ul>
<p class="tip">Changed the balance file yourself? An update never overwrites your own version. It saves the new one next to it as <code>balance.txt.new</code> and the UPLINK line tells you.</p>

<h2 id="vanilla"><span>5</span>Vanilla and uninstall</h2>
<p><b>To play without mods for a while</b>, click <b>PLAY VANILLA</b>. Every mod stays installed but is switched off, including starting from Steam, until you click <b>PLAY WITH MODS</b> again.</p>
<p><b>To remove everything</b>, click <b>UNINSTALL</b> at the bottom of the manager, or uninstall <b>Dawn of War IV Mods</b> from Windows <b>Settings → Apps</b>. Your saved replays in <code>Documents\\DawnOfWar4\\Replays</code> are never deleted. If you have other mods that use the same mod loader (BepInEx), the loader stays so they keep working. If not, the uninstaller asks whether to remove it too: say yes to get the game completely back to normal.</p>

<h2 id="trouble">If something goes wrong</h2>
<dl class="faq">
<dt>"Windows protected your PC"</dt><dd>The installer is not code-signed. Click <b>More info</b>, then <b>Run anyway</b>.</dd>
<dt>The switches are greyed out</dt><dd>The game is still running. Close it fully and wait a couple of seconds.</dd>
<dt>UPLINK says UPDATE NEEDS ADMIN RIGHTS</dt><dd>Windows blocked a change in the game folder. Click the line; the manager asks to restart as administrator.</dd>
<dt>UPLINK says NO CONNECTION</dt><dd>The update server could not be reached. Your mods still work. Click <b>RETRY</b> later.</dd>
<dt>The game starts but nothing happens on F10</dt><dd>The mods did not load. Check the STATUS says MODS ON. Some antivirus programs delete <code>winhttp.dll</code> from the game folder: allow it, then click UPDATE or run the installer again.</dd>
<dt>The game takes ages to start</dt><dd>Normal on the first start after installing or after a game patch, 1 to 5 minutes. Later starts are normal speed.</dd>
<dt>Desync in multiplayer</dt><dd>See <a href="#online">playing online</a>. Usually the balance mod on one side only, or a gameplay mod from another site.</dd>
<dt>The manager can't find the game</dt><dd>Point it at the folder with <code>DawnOfWar4.exe</code>. In Steam: right-click Dawn of War IV, <b>Manage</b>, <b>Browse local files</b>, then one folder down.</dd>
</dl>

<h2 id="manual">Linux, Steam Deck and manual install</h2>
<p>The manager is Windows only. On Linux and Steam Deck, download the zip for your mod from the <a href="${MANUAL}">downloads page</a> and extract it next to <code>DawnOfWar4.exe</code>. Then set the game's Steam launch options to:</p>
<p><code>WINEDLLOVERRIDES="winhttp=n,b" %command%</code></p>
<p>Without that line Proton ignores the mod loader. The same zips work on Windows if you'd rather not use the installer.</p>
</section>`;
  return C.page("DoW4 Mod Manager, DoW4 Central", body, {
    wide: true, og: { title: "DoW4 Mod Manager", description: "Install and manage the Dawn of War IV replay, spectator and balance mods. One installer, automatic updates, one-click vanilla." },
  });
}

async function uploadPage(C) {
  const s = await C.session();
  const steps = `<ol class="steps3"><li><b>Get the replay mod</b><span>Free. Saves every match you play, with a kill log. <a href="${h(u("/downloads"))}">Downloads</a></span></li>`
    + `<li><b>Play a match</b><span>It is saved on its own to <code>Documents\\DawnOfWar4\\Replays</code>.</span></li>`
    + `<li><b>Upload it here</b><span>Sign in with Steam and drop the file. You get a page with build orders, an army chart and trades.</span></li></ol>`;
  if (!s) {
    const body = `<div class="head band a-up">${bandArt()}<h1>Upload replays</h1><p class="lede">Uploading needs a Steam sign-in, so every replay and comment has a name on it.</p><a class="btn" href="${h(u("/login?next=" + u("/upload")))}">Sign in with Steam</a></div>`
      + `${steps}<p>New to this? The <a href="${h(u("/guide"))}">step-by-step upload guide</a> walks through each part, with screenshots of where to click.</p>`;
    return C.page("Upload replays", body);
  }
  const tours = await openTournaments(C, s);
  const topts = tours.length
    ? `<label>Tournament, optional<select id="tour"><option value="">Not a tournament game</option>${tours.map((t) => `<option value="${t.id}">${h(t.name)}</option>`).join("")}</select></label>`
      + '<label>Round or match, optional<input type="text" id="round" maxlength="40" placeholder="Quarter-final, game 2"></label>'
    : "";
  const body = `<div class="head band a-up">${bandArt()}<h1>Upload replays</h1><p class="lede">Drop one or more <code>.replay</code> files. They are read in your browser as they upload: players, factions, length, build orders.</p></div>
<div class="uploader" data-csrf="${h(s.csrf)}" data-endpoint="${h(u("/api/upload"))}">
<div class="drop" id="drop" tabindex="0" role="button"><b>Drop replay files here</b><span>or click to choose. Your replays are in <code>Documents\\DawnOfWar4\\Replays</code>. <a href="${h(u("/guide"))}">Step-by-step guide</a></span></div>
<input type="file" id="file" accept=".replay" multiple hidden>
<div class="opts">
<label>Note, optional<input type="text" id="title" maxlength="100" placeholder="Close game, Necron rush"></label>
${topts}
<label class="check"><input type="checkbox" id="balance"> Played with Dow4Balance</label>
<label id="hashwrap" hidden>Balance hash from the corner of the screen<input type="text" id="hash" maxlength="12" placeholder="e049995d"></label>
<label class="check"><input type="checkbox" id="spectator"> Needs Dow4Observer (someone spectated)</label>
</div>
<button class="btn" id="go" disabled>Upload</button>
<ol class="queue" id="queue" aria-live="polite"></ol>
</div>
<p class="mute small">Limit 20 MB per file. A file that is already on the site links to the existing page.</p>`;
  return C.page("Upload replays", body);
}

async function openTournaments(C, s) {
  const q = s && s.admin ? "select id, name, slug, open from tournaments order by starts desc, id desc" : "select id, name, slug, open from tournaments where open=1 order by starts desc, id desc";
  return (await C.db.prepare(q).all()).results;
}

async function tournamentFor(C, s, raw) {
  const id = parseInt(raw || "", 10);
  if (!(id > 0)) return null;
  const t = await C.db.prepare("select id, open from tournaments where id=?").bind(id).first();
  if (!t || (!t.open && !(s && s.admin))) return null;
  return t.id;
}

function slugify(name) {
  return name.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "tournament";
}

function dateVal(t) {
  return t ? new Date(t * 1000).toISOString().slice(0, 10) : "";
}

function parseDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || "")) return null;
  const t = Date.parse(v + "T12:00:00Z") / 1000;
  return Number.isFinite(t) ? t : null;
}

function cleanUrl(v) {
  v = (v || "").trim().slice(0, 300);
  return /^https:\/\/[^\s"'<>]+$/.test(v) ? v : "";
}

function tourForm(s, t, action, label) {
  t = t || {};
  return `<form method="post" action="${h(u(action))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">`
    + `<label>Name<input name="name" maxlength="80" required value="${h(t.name || "")}"></label>`
    + `<label>Organiser<input name="organizer" maxlength="80" value="${h(t.organizer || "")}"></label>`
    + `<label>First day<input type="date" name="starts" value="${h(dateVal(t.starts))}"></label>`
    + `<label>Last day<input type="date" name="ends" value="${h(dateVal(t.ends))}"></label>`
    + `<label>Bracket or info link<input name="url" maxlength="300" placeholder="https://" value="${h(t.url || "")}"></label>`
    + `<label>Discord invite<input name="discord" maxlength="300" placeholder="https://discord.gg/..." value="${h(t.discord || "")}"></label>`
    + `<label class="full">About<textarea name="about" rows="3" maxlength="2000">${h(t.about || "")}</textarea></label>`
    + `<label class="check full"><input type="checkbox" name="open" value="1"${t.open === 0 ? "" : " checked"}> Open: anyone can tag their uploads with this tournament</label>`
    + `<div class="full"><button type="submit">${h(label)}</button></div></form>`;
}

function tourDates(t) {
  if (!t.starts) return "";
  const a = dayMonYear(t.starts), b = t.ends ? dayMonYear(t.ends) : "";
  return b && b !== a ? `${a} to ${b}` : a;
}

async function tournamentsPage(C) {
  const s = await C.session();
  const rows = (await C.db.prepare("select t.*, (select count(*) from replays r where r.tournament_id=t.id) as n from tournaments t order by coalesce(t.starts,t.created) desc").all()).results;
  const list = rows.length
    ? `<ul class="tlist">${rows.map((t) => `<li><div><a class="tn" href="${h(u("/t/" + t.slug))}">${h(t.name)}</a>${t.open ? "" : '<span class="tag">Finished</span>'}<div class="tm">${h([t.organizer, tourDates(t)].filter(Boolean).join(" · "))}</div></div>`
      + `<div class="tc">${t.n} replay${t.n === 1 ? "" : "s"}</div></li>`).join("")}</ul>`
    : '<p class="empty">No tournaments yet. Organising one? Ask in the Discord and it gets a page here.</p>';
  const admin = s && s.admin ? `<section class="tadmin"><h2>Add a tournament</h2>${tourForm(s, null, "/tournaments/new", "Add tournament")}<p class="mute small">Only admins see this.</p></section>` : "";
  const body = `<div class="head band a-tour">${bandArt()}<h1>Tournaments</h1><p class="lede">Replays from community tournaments, grouped by event and round. Players can tag their own uploads while a tournament is open.</p></div>`
    + `<div class="discord"><div><b>Dawn of War IV Tournament Hub</b><p>Brackets, sign-ups, casts and results are organised on Discord.</p></div><a class="btn" href="${DISCORD}">Join the Discord</a></div>`
    + list + admin;
  return C.page("Tournaments, DoW4 Central", body, { og: { title: "DoW4 tournaments", description: "Dawn of War IV tournament replays, grouped by event and round." } });
}

async function tournamentPage(C, slug) {
  const t = await C.db.prepare("select * from tournaments where slug=?").bind(slug).first();
  if (!t) return C.notFound("Tournament not found");
  const s = await C.session();
  const rows = (await C.db.prepare("select r.id, r.map, r.title, r.source, r.version, r.duration, r.played, r.winner_team, r.t_round from replays r where r.tournament_id=? order by r.played").bind(t.id).all()).results;
  const ids = rows.map((r) => r.id);
  const [players, cc, nv] = await Promise.all([fetchPlayers(C.db, ids), commentCounts(C.db, ids), newest(C.db)]);
  const rounds = new Map();
  for (const r of rows) teamsFirst(rounds, r.t_round || "Other games", () => []).push(r);
  const secs = rows.length
    ? [...rounds].map(([name, rs]) => `<h2 class="round">${h(name)} <span class="mute small">${rs.length}</span></h2>${replayTable(rs, players, cc, nv)}`).join("")
    : `<p class="empty">No replays yet.${t.open ? ` Played in this tournament? <a href="${h(u("/upload"))}">Upload</a> and pick it from the list.` : ""}</p>`;
  const links = [t.url ? `<a href="${h(t.url)}" rel="nofollow noopener">Bracket and info</a>` : "", `<a href="${h(t.discord || DISCORD)}">Discord</a>`].filter(Boolean).join(" · ");
  const admin = s && s.admin ? `<section class="tadmin"><h2>Edit tournament</h2>${tourForm(s, t, `/t/${t.slug}/edit`, "Save")}</section>` : "";
  const body = `<div class="head"><h1>${h(t.name)}${t.open ? "" : '<span class="tag">Finished</span>'}</h1><p class="lede">${h([t.organizer ? "Organised by " + t.organizer : "", tourDates(t)].filter(Boolean).join(" · "))}</p></div>`
    + (t.about ? `<div class="text">${t.about.split(/\n\s*\n/).map((x) => `<p>${h(x).replace(/\n/g, "<br>")}</p>`).join("")}</div>` : "") + `<p>${links}</p>`
    + '<button type="button" class="link spoilbtn" data-spoil hidden>Show results</button>' + secs + admin;
  return C.page(`${t.name}, DoW4 Central`, body, { wide: true, og: { title: t.name, description: `Replays from ${t.name}, Dawn of War IV tournament.` } });
}

async function saveTournament(C, s, f, slug) {
  if (!s.admin) return C.text(403, "Admins only.");
  const name = clean(f.name, 80).trim();
  if (!name) return C.text(400, "The tournament needs a name.");
  const vals = [name, clean(f.organizer, 80), parseDate(f.starts), parseDate(f.ends), cleanUrl(f.url), cleanUrl(f.discord), (f.about || "").trim().slice(0, 2000), f.open === "1" ? 1 : 0];
  if (slug) {
    const t = await C.db.prepare("select id from tournaments where slug=?").bind(slug).first();
    if (!t) return C.notFound("Tournament not found");
    await C.db.prepare("update tournaments set name=?, organizer=?, starts=?, ends=?, url=?, discord=?, about=?, open=? where id=?").bind(...vals, t.id).run();
    return C.redirect(u("/t/" + slug));
  }
  const base = slugify(name);
  let sl = base;
  for (let i = 2; await C.db.prepare("select 1 as x from tournaments where slug=?").bind(sl).first(); i++) sl = `${base}-${i}`;
  await C.db.prepare("insert into tournaments(slug, name, organizer, starts, ends, url, discord, about, open, created) values(?,?,?,?,?,?,?,?,?,?)").bind(sl, ...vals, now()).run();
  return C.redirect(u("/t/" + sl));
}

async function fileInfo(url) {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(3000) });
    return res.ok ? Number(res.headers.get("Content-Length")) || 0 : 0;
  } catch {
    return 0;
  }
}

function mb(n) {
  if (!n) return "";
  return n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${pyRound(n / 1048576, 1)} MB`;
}

async function downloadsPage(C) {
  const base = "https://lunarmerlin.net/dow4/";
  const files = { setup: "Dow4Mods-Setup-latest.exe", mgr: "Dow4ModManager-latest.exe", obs: "Dow4Observer-latest.zip", bal: "Dow4Balance-latest.zip", gore: "NoBloodNoGore-latest.zip" };
  const [m, ...sizes] = await Promise.all([manifest(), ...Object.values(files).map((f) => fileInfo(base + f))]);
  const sz = Object.fromEntries(Object.keys(files).map((k, i) => [k, mb(sizes[i])]));
  const v = (id) => (m[id] ? "version " + h(m[id].version) : "");
  const card = (cls, title, text, meta, href, btn) => `<div class="dlcard${cls ? " " + cls : ""}"><h3>${title}</h3><p>${text}</p><span class="meta">${h(meta.filter(Boolean).join(" · "))}</span><a class="btn" href="${href}">${h(btn)}</a></div>`;
  const body = `<div class="head band a-dl">${bandArt()}<h1>Downloads</h1><p class="lede">Everything we make for Dawn of War IV. Free, no account needed. Works on game patch 1.0.7.</p></div>
<div class="discord"><div><b>Dawn of War IV Tournament Hub</b><p>Questions, bug reports, tournaments and casts. Come say hi.</p></div><a class="btn" href="${DISCORD}">Join the Discord</a></div>
<h2>Start here</h2>
<div class="dlgrid">
${card("main", "DoW4 Mod Manager (installer)", "One installer for the replay mod, spectator slot and balance mod. Keeps them up to date and switches to vanilla in one click. Windows 10 and 11.", ["Windows", sz.setup, m.manager ? "manager " + m.manager.version : ""], INSTALLER, "Download installer")}
${card("", "Mod manager only", "Just the manager, 300 KB. Run it from anywhere: it finds the game and downloads the mods when you press INSTALL.", ["Windows", sz.mgr, m.manager ? "version " + m.manager.version : ""], base + files.mgr, "Download manager")}
</div>
<p><a href="${h(u("/mods"))}">Mod manager guide</a>: which mod to pick, installing, playing online without desyncs, updates and uninstalling.</p>
<h2>Mods</h2>
<div class="dlgrid">
${card("", "Dow4Replays and Dow4Observer", "Saves every match with a kill log, replay browser on F10, stat panels, unit inspector, and the optional spectator slot. Manual zip, also for Linux and Steam Deck.", ["zip", sz.obs, v("replays")], base + files.obs, "Download zip")}
${card("", "Dow4Balance", "Changes unit stats from a shared balance file. Everyone in the match needs the same version. Never use it in ranked.", ["zip", sz.bal, v("balance")], base + files.bal, "Download zip")}
${card("", "Reduced gore", "Hides blood, dismemberment and bodies, for players who can't stomach the gore. <span class='warn'>Under investigation after a desync report: if you desync with it on, turn it off and tell us on Discord.</span>", ["zip", sz.gore], base + files.gore, "Download zip")}
</div>
<h2>Install a zip by hand</h2>
<ol class="steps">
<li>In Steam, right-click <b>Dawn of War IV</b>, then <b>Manage</b>, then <b>Browse local files</b>, and open the folder with <code>DawnOfWar4.exe</code>.</li>
<li>Extract the zip into that folder, merging folders. <code>winhttp.dll</code> and the <code>BepInEx</code> folder end up next to <code>DawnOfWar4.exe</code>.</li>
<li>Linux and Steam Deck: set the launch options to <code>WINEDLLOVERRIDES="winhttp=n,b" %command%</code>.</li>
<li>Start the game. The first start takes 1 to 5 minutes longer while the mod loader sets itself up.</li>
</ol>
<h2>Keys in game</h2>
<dl class="keys"><dt>F10</dt><dd>Replay browser, replay and spectator controls</dd><dt>F9</dt><dd>Observer bar</dd><dt>F7</dt><dd>Game HUD on or off while watching</dd><dt>F6</dt><dd>Unit inspector: health, armour, weapons, veterancy, upgrades</dd><dt>F5</dt><dd>Research panel for every player</dd><dt>F4</dt><dd>Match stats: production, economy, army, combat, map</dd><dt>F3</dt><dd>Event feed, click to jump the camera</dd></dl>
<p class="mute small">Files are hosted on lunarmerlin.net. The installer isn't code-signed, so Windows may say "Windows protected your PC": click More info, then Run anyway.</p>`;
  return C.page("Downloads, DoW4 Central", body, { og: { title: "DoW4 downloads", description: "Dawn of War IV replay mod, spectator slot, balance mod, mod manager and reduced gore mod." } });
}

async function me(C) {
  const s = await C.session();
  if (!s) return C.redirect(u("/login?next=" + u("/me")));
  const rows = (await C.db.prepare("select * from replays where uploader_id=? order by uploaded desc").bind(s.steam_id).all()).results;
  const ids = rows.map((r) => r.id);
  const [players, cc, nv, keys] = await Promise.all([fetchPlayers(C.db, ids), commentCounts(C.db, ids), newest(C.db),
    C.db.prepare("select id, label, created, last_used from mod_keys where steam_id=? order by created desc").bind(s.steam_id).all()]);
  const klist = keys.results.length
    ? `<ul class="suglist">${keys.results.map((k) => `<li><b>${h(k.label || "Dawn of War IV")}</b><span class="mute">linked ${h(dayMonYear(k.created))}, last used ${h(ago(k.last_used))}</span>`
      + `<form class="inline" method="post" action="${h(u(`/me/modkey/${k.id}/delete`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="small">Unlink</button></form></li>`).join("")}</ul>`
    : '<p class="mute">No game linked yet.</p>';
  const games = `<section class="tadmin" id="games"><h2>Upload from the game</h2><p>The replay mod can upload your matches by itself when they end. `
    + `In the game press <b>F10</b>, then <b>Link account</b>: a browser tab opens here to confirm. After that, switch <b>Auto-upload</b> on or off in the same F10 window.</p>`
    + `<p class="mute small">Only matches you play or watch live are uploaded, never games against the AI. When both players upload the same match, the site keeps one copy (the longest one) and links it to both of you.</p>${klist}</section>`;
  const body = `<div class="head"><h1>${h(s.name)}</h1><p class="lede">Signed in with Steam as ${h(s.steam_id)}${s.admin ? ", admin" : ""}.</p></div>`
    + `<div class="acct"><form method="post" action="${h(u("/me/refresh"))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button>Update name and picture from Steam</button></form>`
    + `<form method="post" action="${h(u("/logout"))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button>Sign out</button></form></div>`
    + `<p><a class="btn" href="${h(u("/u/" + s.steam_id))}">Open your profile</a></p>${profileEdit(s)}${games}<h2>Your uploads</h2>${replayTable(rows, players, cc, nv, "You haven't uploaded anything yet.")}`;
  return C.page("Your account", body);
}

async function login(C) {
  if (!(await C.rate("login", C.ip(), 30, 600))) return C.text(429, "Too many sign-in attempts, wait a few minutes.");
  let nxt = C.q("next", u("/"));
  if (!nxt.startsWith("/") || nxt.startsWith("//") || nxt.startsWith("/login") || nxt.startsWith("/auth")) nxt = u("/");
  const state = token(16);
  const ret = C.site + "/auth/steam?" + new URLSearchParams({ state }).toString();
  const params = new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0", "openid.mode": "checkid_setup",
    "openid.return_to": ret, "openid.realm": C.site + "/",
    "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
    "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
  });
  return C.redirect(STEAM_OPENID + "?" + params.toString(), [C.cookie(STATE_COOKIE, encodeURIComponent(state + "|" + nxt), 900)]);
}

async function auth(C) {
  const q = Object.fromEntries(C.url.searchParams);
  const raw = decodeURIComponent(C.cookies()[STATE_COOKIE] || "");
  const i = raw.indexOf("|");
  const state = i >= 0 ? raw.slice(0, i) : raw;
  let nxt = i >= 0 ? raw.slice(i + 1) : "";
  if (!state || !safeEq(state, q.state)) {
    return C.page("Sign-in failed", `<h1>Sign-in failed</h1><p>The sign-in took too long or came from another tab. <a href="${h(u("/login"))}">Try again</a>.</p>`, { code: 400 });
  }
  const sid = await steamVerify(C, q);
  if (!sid) return C.page("Sign-in failed", `<h1>Sign-in failed</h1><p>Steam did not confirm the sign-in. <a href="${h(u("/login"))}">Try again</a>.</p>`, { code: 400 });
  const [name, avatar] = await steamProfile(sid);
  const t = now();
  const tok = token(32);
  const ex = await C.db.prepare("select * from users where steam_id=?").bind(sid).first();
  if (ex && ex.banned) return C.page("Sign-in refused", "<h1>This account can't sign in here.</h1>", { code: 403 });
  const stmts = [];
  if (ex) stmts.push(C.db.prepare("update users set last_login=?, name=coalesce(?,name), avatar=coalesce(?,avatar) where steam_id=?").bind(t, name, avatar, sid));
  else stmts.push(C.db.prepare("insert into users(steam_id,name,avatar,created,last_login) values(?,?,?,?,?)").bind(sid, name || "Steam user " + sid.slice(-4), avatar, t, t));
  stmts.push(C.db.prepare("delete from sessions where expires<?").bind(t));
  stmts.push(C.db.prepare("insert into sessions(token_hash,steam_id,csrf,created,expires) values(?,?,?,?,?)").bind(await sha(tok), sid, token(18), t, t + SESSION_SECONDS));
  await C.db.batch(stmts);
  if (!nxt.startsWith("/") || nxt.startsWith("//")) nxt = u("/");
  return C.redirect(nxt, [C.cookie(COOKIE, tok, SESSION_SECONDS), C.cookie(STATE_COOKIE, "", 0)]);
}

async function download(C, rid) {
  const r = await loadReplay(C, rid);
  if (!r) return C.notFound("Replay not found");
  const name = `${ymd(r.played)}_${r.map.replace(/[^A-Za-z0-9]/g, "") || "replay"}_${rid}.replay`;
  const res = await C.serveKv("file:" + rid, "application/octet-stream", { "Content-Disposition": `attachment; filename="${name}"` });
  if (!res) return C.notFound("Replay file missing");
  if (C.req.method === "GET") await C.db.prepare("update replays set downloads=downloads+1 where id=?").bind(rid).run().catch(() => null);
  return res;
}

function claimForm(s, key, action, label, next = "") {
  return `<form class="inline" method="post" action="${h(u(`/p/${quote(key)}/${action}`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">${next ? `<input type="hidden" name="next" value="${h(next)}">` : ""}`
    + `<button type="submit" class="small">${h(label)}</button></form>`;
}

function profileShell(C, title, cfg, og) {
  const body = `<div id="profile" class="loading"><div class="phead">${cfg.icon || ""}<div><h1>${h(title)}</h1><p class="lede">Reading games…</p>${cfg.extra}</div></div>${cfg.after || ""}</div>`
    + `<script type="application/json" id="profilecfg">${jsonScript(cfg)}</script>`;
  return C.page(title + " profile", body, { wide: true, og });
}

async function player(C, key) {
  key = nameKey(key);
  const [hit, claim, lad, boards] = await Promise.all([
    C.db.prepare("select name from replay_players where name_key=? order by rowid desc limit 1").bind(key).first(),
    C.db.prepare("select c.*, u.name as uname, u.avatar from player_claims c left join users u on u.steam_id=c.steam_id where c.name_key=?").bind(key).first(),
    ladderLookup(C, [key]),
    ladderBoards(C),
  ]);
  const entries = lad.get(key) || [];
  if (!hit && !entries.length) return C.notFound("No replays or ladder entry for that player");
  const sizes = new Map(boards.map((b) => [b.board, b.players]));
  const block = ladderProfileBlock(entries, sizes);
  const best = entries.length ? bestBoard(entries[0]) : null;
  const ladLine = best ? ` Ladder: #${fmtComma(best.rank)} ${boardLabel(best)}, rating ${best.rating}.` : "";
  if (!hit) {
    const name = entries[0].name;
    const body = `<div class="phead">${ladderAvatar(entries)}<div><h1>${h(name)}</h1><p class="lede">No replays of ${h(name)} on the site yet.</p></div></div>${block}`
      + `<section class="lblock"><p class="mute">Played ${h(name)}? <a href="${h(u("/upload"))}">Upload the replay</a>, or install Dow4Replays to upload your games automatically, and this profile fills in with win rates, openings and matches.</p></section>`;
    return C.page(`${name}: Dawn of War 4 ladder profile`, body, { wide: true, noindex: !(best && best.rank <= LADDER_INDEX_TOP), og: { title: `${name} on the Dawn of War IV ladder`, description: `${name}'s Dawn of War IV ladder ranks and rating history.${ladLine}` } });
  }
  const sum = await C.db.prepare("select count(*) as n, group_concat(distinct faction) as f from replay_players where name_key=?").bind(key).first();
  const s = await C.session();
  let extra;
  if (claim) {
    extra = `<p class="claim">Claimed by <a href="${h(u("/u/" + claim.steam_id))}">${h(claim.uname || "a Steam user")}</a>.${
      s && (s.steam_id === claim.steam_id || s.admin) ? claimForm(s, key, "unclaim", "Remove claim") : ""}</p>`;
  } else if (s) extra = `<p class="claim">Is this you? ${claimForm(s, key, "claim", "This is me")}</p>`;
  else extra = '<p class="claim mute">If this is you, sign in with Steam and claim the name to build one profile from all your names.</p>';
  const fl = String(sum.f || "").split(",").filter(Boolean).map((f) => FACTIONS[f] || f).join(", ");
  const og = { title: `${hit.name}: Dawn of War IV games`, description: `${hit.name}'s Dawn of War IV replays on DoW4 Central: ${sum.n} game${sum.n === 1 ? "" : "s"}${fl ? ` as ${fl}` : ""}, with build orders, armies, kill trades and win rates.${ladLine}` };
  const rep = `<details class="report lblock" id="report"${C.q("reported") ? " open" : ""}><summary>Report ${h(hit.name)}</summary>${reportFormHtml(C, s, [], "", key)}</details>`;
  const after = await playerGames(C, key, sum.n) + block + await companions(C, key) + rep;
  return profileShell(C, hit.name, { title: hit.name, keys: [key], avatar: null, extra, after, icon: ladderAvatar(entries) }, og);
}

function socialLinks(user) {
  const out = [];
  if (user.twitch) out.push(`<a href="https://www.twitch.tv/${h(user.twitch)}" rel="nofollow noopener">Twitch</a>`);
  if (user.youtube) out.push(`<a href="https://www.youtube.com/@${h(user.youtube)}" rel="nofollow noopener">YouTube</a>`);
  if (user.discord) out.push(`<span title="Discord username">Discord: ${h(user.discord)}</span>`);
  return out.join("");
}

async function steamUser(C, sid) {
  const [user, k1, k2, up] = await Promise.all([
    C.db.prepare("select * from users where steam_id=?").bind(sid).first(),
    C.db.prepare("select name_key from player_claims where steam_id=?").bind(sid).all(),
    C.db.prepare("select distinct name_key from replay_players where steam_id=?").bind(sid).all(),
    C.db.prepare("select count(*) as n from replays where uploader_id=?").bind(sid).first(),
  ]);
  if (!user) return C.notFound("No such profile");
  const keys = [...new Set([...k1.results, ...k2.results].map((x) => x.name_key))].sort();
  const s = await C.session();
  const mine = s && s.steam_id === sid;
  const names = keys.length
    ? `<p class="claim">In-game names: ${keys.map((k) => `<a href="${h(u("/p/" + quote(k)))}">${h(k)}</a>`).join(", ")}.${mine ? " Claim more from any player page." : ""}</p>`
    : `<p class="claim">${mine ? "No in-game names claimed yet." : "No in-game names claimed yet."}</p>`;
  let pick = "";
  if (mine && keys.length < 10) {
    const sug = (await C.db.prepare("select rp.name_key, max(rp.name) as name, count(*) as n from replay_players rp join replays r on r.id=rp.replay_id where r.uploader_id=? and rp.name_key not in (select name_key from player_claims) group by rp.name_key order by n desc limit 8").bind(sid).all()).results;
    if (!keys.length) {
      pick = `<section class="pick1"><h2>Which player is you?</h2><p>Your profile is built from replays: APM, playstyle, favourite commanders, openings and records. Replays only carry in-game names, so tell the site which name is yours.</p>`
        + (sug.length ? `<ul class="suglist">${sug.map((x) => `<li><a href="${h(u("/p/" + quote(x.name_key)))}">${h(x.name)}</a><span class="mute">${x.n} game${x.n === 1 ? "" : "s"} in your uploads</span>${claimForm(s, x.name_key, "claim", "This is me", "/u/" + sid)}</li>`).join("")}</ul>`
          : `<p class="mute">Upload a few of your games first, then pick your name here.</p><p><a class="btn" href="${h(u("/upload"))}">Upload replays</a></p>`)
        + `<p class="mute small">You can also open your name on any replay and press <b>This is me</b>. Up to 10 names per account, for smurfs and name changes.</p></section>`;
    } else if (sug.length) {
      pick = `<details class="more"><summary>Played under another name?</summary><ul class="suglist">${sug.map((x) => `<li><a href="${h(u("/p/" + quote(x.name_key)))}">${h(x.name)}</a><span class="mute">${x.n} game${x.n === 1 ? "" : "s"}</span>${claimForm(s, x.name_key, "claim", "This is me", "/u/" + sid)}</li>`).join("")}</ul></details>`;
    }
  }
  const mf = user.main_faction && FACTIONS[user.main_faction] ? `<span class="mainfac">${fac(user.main_faction)}${h(FACTIONS[user.main_faction])} main</span>` : "";
  const bio = user.bio ? `<div class="bio">${user.bio.split(/\n\s*\n/).map((x) => `<p>${h(x).replace(/\n/g, "<br>")}</p>`).join("")}</div>` : (mine ? '<p class="mute">No bio yet.</p>' : "");
  const social = socialLinks(user);
  const edit = mine ? `<a class="btn btn2" href="${h(u("/me#editprofile"))}">Edit profile</a>` : "";
  const head = `<div class="uhead">${user.avatar ? `<img class="uav" src="${h(user.avatar.replace(/_medium\.jpg$/, "_full.jpg"))}" alt="" width="112" height="112">` : '<span class="uav none"></span>'}`
    + `<div class="uinfo"><div class="utop"><h1>${h(user.name)}</h1>${edit}</div><div class="umeta">${mf}<span>Member since ${h(dayMonYear(user.created))}</span>`
    + `<span>${up.n} upload${up.n === 1 ? "" : "s"}</span><a href="https://steamcommunity.com/profiles/${h(sid)}" rel="nofollow noopener">Steam</a>${social ? `<span class="social">${social}</span>` : ""}</div>${bio}${names}</div></div>`;
  const cfg = { title: user.name, keys, avatar: null, extra: "", nohead: true };
  const body = `${head}${pick}<div id="profile" class="loading"><p class="lede">Reading games…</p></div>`
    + `<script type="application/json" id="profilecfg">${jsonScript(cfg)}</script>`;
  return C.page(user.name + ", DoW4 Central", body, { wide: true, og: { title: user.name + " on DoW4 Central", description: user.bio ? user.bio.slice(0, 160) : `${user.name}'s Dawn of War IV profile: record, factions, head to head.` } });
}

function profileEdit(s) {
  const opt = Object.entries(FACTIONS).map(([k, v]) => `<option value="${h(k)}"${s.main_faction === k ? " selected" : ""}>${h(v)}</option>`).join("");
  return `<section class="tadmin" id="editprofile"><h2>Your profile</h2><p class="mute small">Shown on your public profile page. Everything is optional.</p>`
    + `<form method="post" action="${h(u("/me/profile"))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">`
    + `<label class="full">Bio<textarea name="bio" rows="4" maxlength="500" placeholder="Who you are, what you play, when you stream.">${h(s.bio || "")}</textarea></label>`
    + `<label>Main faction<select name="main_faction"><option value="">None</option>${opt}</select></label>`
    + `<label>Twitch username<input name="twitch" maxlength="25" value="${h(s.twitch || "")}" placeholder="your Twitch name"></label>`
    + `<label>YouTube handle<input name="youtube" maxlength="40" value="${h(s.youtube || "")}" placeholder="@yourchannel"></label>`
    + `<label>Discord username<input name="discord" maxlength="32" value="${h(s.discord || "")}" placeholder="name"></label>`
    + `<div class="full"><button type="submit">Save profile</button></div></form></section>`;
}

async function saveProfile(C, s, f) {
  const bio = Array.from((f.bio || "").replace(/\r\n/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "").trim()).slice(0, 500).join("");
  const mf = f.main_faction && FACTIONS[f.main_faction] ? f.main_faction : null;
  const twitch = /^[A-Za-z0-9_]{3,25}$/.test((f.twitch || "").trim()) ? f.twitch.trim() : null;
  let yt = (f.youtube || "").trim().replace(/^https?:\/\/(www\.)?youtube\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  yt = /^[A-Za-z0-9._-]{3,30}$/.test(yt) ? yt : null;
  const dc = /^[a-z0-9_.]{2,32}$/i.test((f.discord || "").trim()) ? f.discord.trim() : null;
  if (!(await C.rate("profile", s.steam_id, 20, 3600))) return C.text(429, "Too many changes, try again later.");
  await C.db.prepare("update users set bio=?, main_faction=?, twitch=?, youtube=?, discord=? where steam_id=?").bind(bio || null, mf, twitch, yt, dc, s.steam_id).run();
  return C.redirect(u("/u/" + s.steam_id));
}

async function claim(C, key, s, action, next = "") {
  key = nameKey(key);
  const hit = await C.db.prepare("select name from replay_players where name_key=? limit 1").bind(key).first();
  if (!hit) return C.notFound("No replays for that player");
  const cur = await C.db.prepare("select steam_id from player_claims where name_key=?").bind(key).first();
  if (action === "claim") {
    if (cur && cur.steam_id !== s.steam_id) return C.text(409, "Someone else already claimed this name. Ask an admin if it is yours.");
    const n = await C.db.prepare("select count(*) as n from player_claims where steam_id=?").bind(s.steam_id).first();
    if (n.n >= 10) return C.text(429, "That is enough names for one account.");
    await C.db.prepare("insert or replace into player_claims(name_key,name,steam_id,created) values(?,?,?,?)").bind(key, hit.name, s.steam_id, now()).run();
  } else if (cur && (cur.steam_id === s.steam_id || s.admin)) {
    await C.db.prepare("delete from player_claims where name_key=?").bind(key).run();
  }
  return C.redirect(/^\/u\/\d{17}$/.test(next) ? u(next) : u("/p/" + quote(key)));
}

function aboutPage(C) {
  const body = `<div class="head"><h1>About DoW4 Central</h1><p class="lede">A fan-run site for Dawn of War 4 players: shared replays taken apart, community tournaments, and the full ranked ladder, searchable by name.</p></div>
<section class="guide">
<h2>What is here</h2>
<ul><li><b>Replays.</b> Every uploaded match gets build orders, an army value chart, kill trades and a performance read. Results stay hidden until you click them, so you can watch without spoilers.</li>
<li><b>Ladder.</b> Every ranked player on the overall and faction ladders, refreshed several times a day, with rating history and rank changes.</li>
<li><b>Stats.</b> Faction win rates, matchups, openings and unit picks, computed from the shared games on each patch.</li>
<li><b>Tournaments.</b> Replays from community events, grouped by event and round.</li>
<li><b>Mods.</b> Dow4Replays saves and uploads your matches and plays shared replays back in game. The Mod Manager installs and updates the mods.</li></ul>
<h2>Who runs it</h2>
<p>DoW4 Central is made by Dawn of War players in their free time. Coaching and match reviews on the site are by Bikerush. The site is paid for by ads and stays free to use.</p>
<h2>Contact</h2>
<p>For questions, bug reports, removal requests or tournament listings, message us on the <a href="${DISCORD}">Dawn of War IV Tournament Hub Discord</a>.</p>
<p class="mute">Fan site. Not affiliated with Games Workshop, King Art Games or Deep Silver. Dawn of War and Warhammer 40,000 are trademarks of their owners.</p>
</section>`;
  return C.page("About DoW4 Central", body, { og: { title: "About DoW4 Central", description: "A fan-run Dawn of War 4 site: shared replays with build orders and kill trades, the full ranked ladder, stats and community tournaments." } });
}

function privacyPage(C) {
  const body = `<div class="head"><h1>Privacy</h1><p class="lede">DoW4 Central is a fan-run site for sharing Dawn of War IV replays. This page explains what we store and what third parties do on the site.</p></div>
<section class="guide">
<h2>What we store</h2>
<ul><li><b>Steam sign-in.</b> If you sign in with Steam we store your SteamID, public Steam name and avatar, and a session cookie that keeps you signed in. We never see your Steam password.</li>
<li><b>Replays and comments.</b> Replays you upload (by hand or through the mod's auto-upload) and comments you post are public on the site. They include the in-game names of the players in each match.</li>
<li><b>Mod linking.</b> If you link the replay mod to your account, we store a random token for that PC so it can upload replays for you.</li>
<li><b>Basic logs.</b> Our host, Cloudflare, processes IP addresses to deliver and protect the site. We keep short-lived counters to stop abuse, deleted after two days.</li></ul>
<h2>Advertising</h2>
<p>We use Google AdSense to show ads. Google and its partners use cookies to serve ads based on your visits to this and other websites. You can turn off personalised ads in <a href="https://adssettings.google.com" rel="noopener">Google's ad settings</a>, and read how Google uses data at <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">policies.google.com/technologies/partner-sites</a>. Visitors in the UK, EEA and Switzerland are asked for consent before personalised ads are shown.</p>
<h2>Fonts</h2>
<p>Fonts load from Google Fonts, which receives your IP address when your browser fetches them.</p>
<h2>Removing your data</h2>
<p>To have your account, replays or comments removed, ask in the <a href="${DISCORD}">Discord</a> and we will delete them.</p>
<p>Last updated 14 December 2026.</p></section>`;
  return C.page("Privacy", body, { og: { title: "DoW4 Central: privacy", description: "What DoW4 Central stores and how ads work on the site." } });
}

async function statsPage(C) {
  const patch = C.q("patch").slice(0, 80), mode = ["", "1v1", "team"].includes(C.q("mode")) ? C.q("mode") : "";
  let pre = null, meta = null;
  try {
    [pre, meta] = await Promise.all([
      C.env.FILES.get(`stats:v:${patch}|${mode}`, { type: "text", cacheTtl: 300 }),
      C.env.FILES.get("stats:meta", { type: "json", cacheTtl: 300 }),
    ]);
  } catch {
    pre = null;
  }
  const n = meta ? meta.games : (await C.db.prepare("select count(*) as n from replays where duration>=60").first()).n;
  const body = pre
    ? `<div id="statsroot" data-ready="1" data-patch="${h(patch)}" data-mode="${h(mode)}">${pre}</div>`
    : `<div id="statsroot" class="loading" data-patch="${h(patch)}" data-mode="${h(mode)}"><div class="stats"><div class="head band a-stats">${bandArt()}<h1>Dawn of War 4 stats</h1><p class="lede">Reading games…</p></div></div></div>`;
  const which = patch ? ` on patch ${verShort(patch)}` : "";
  return C.page(`Dawn of War 4 faction win rates, matchups and openings${which} | DoW4 Central`, body, { wide: true, og: { title: `Dawn of War 4 faction win rates and matchups${which}`, description: `Faction win rates, matchups, openings and unit picks from ${n} shared Dawn of War 4 games${which}, updated hourly.` } });
}

async function comment(C, rid, s, f) {
  let body = (f.body || "").replace(/\r\n/g, "\n").trim();
  body = Array.from(body.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "")).slice(0, 2000).join("");
  if (!body) return C.redirect(u(`/r/${rid}#talk`));
  if (!(await C.rate("comment", s.steam_id, 6, 60)) || !(await C.rate("comment-day", s.steam_id, 200, 86400))) return C.text(429, "Slow down a little, then post again.");
  if (!(await C.db.prepare("select 1 as x from replays where id=?").bind(rid).first())) return C.notFound("Replay not found");
  let pid = null;
  const parent = f.parent;
  if (parent && /^\d+$/.test(parent) && parent !== "0") {
    const row = await C.db.prepare("select id, parent_id from comments where id=? and replay_id=?").bind(Number(parent), rid).first();
    if (row) pid = row.parent_id || row.id;
  }
  TIME_RE.lastIndex = 0;
  const m = TIME_RE.exec(body);
  TIME_RE.lastIndex = 0;
  const gt = m ? Number(m[1]) * 60 + Number(m[2]) : null;
  const res = await C.db.prepare("insert into comments(replay_id,steam_id,parent_id,body,game_time,created) values(?,?,?,?,?,?)").bind(rid, s.steam_id, pid, body, gt, now()).run();
  return C.redirect(u(`/r/${rid}#c${res.meta.last_row_id}`));
}

async function deleteReplay(C, rid) {
  await C.db.batch([
    C.db.prepare("delete from replay_players where replay_id=?").bind(rid),
    C.db.prepare("delete from comments where replay_id=?").bind(rid),
    C.db.prepare("delete from reviews where replay_id=?").bind(rid),
    C.db.prepare("delete from review_requests where replay_id=?").bind(rid),
    C.db.prepare("update matches set replay_id=null where replay_id=?").bind(rid),
    C.db.prepare("delete from replays where id=?").bind(rid),
  ]);
  const logs = (await C.db.prepare("select id from replay_logs where replay_id=?").bind(rid).all()).results;
  await C.db.prepare("delete from replay_logs where replay_id=?").bind(rid).run();
  await Promise.all([C.env.FILES.delete("file:" + rid), C.env.FILES.delete("meta:" + rid), ...logs.map((l) => C.env.FILES.delete("log:" + l.id))]);
}

const LOG_MAX = 20 * 1024 * 1024;
const LOG_RAW_MAX = 200 * 1024 * 1024;
const REPORT_REASONS = [["cheat", "Cheating (hacks, map hack, modified game)"], ["exploit", "Abusing a bug or exploit"], ["other", "Something else"]];

function canSeeLog(s, l) {
  return !!(s && (s.admin || s.steam_id === l.steam_id));
}

function logsHtml(C, r, logs, s) {
  const rid = r.id;
  const rows = logs.map((l) => {
    const mine = canSeeLog(s, l);
    const name = `${h(l.name || "Someone")}'s Player.log`;
    const del = mine ? `<form method="post" action="${h(u(`/r/${rid}/log/${l.id}/delete`))}" data-confirm="Delete this log?"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="link">Delete</button></form>` : "";
    return `<li>${mine ? `<a href="${h(u(`/r/${rid}/log/${l.id}`))}">${name}</a>` : name}<span class="mute small">${f1(l.size / 1048576)} MB, ${h(ago(l.created))}</span>${del}${l.note ? `<span class="lnote">${h(l.note)}</span>` : ""}</li>`;
  }).join("");
  const where = '<code>%USERPROFILE%\\AppData\\LocalLow\\KingArt GmbH\\DawnOfWar4\\Player.log</code>';
  const form = s
    ? `<form class="logup stack" method="post" enctype="multipart/form-data" action="${h(u(`/r/${rid}/log`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">`
      + `<label>Player.log<input type="file" name="file" accept=".log,.txt,text/plain" required></label>`
      + `<label>Note, optional<input name="note" maxlength="200" placeholder="Desynced at 14:20, I was the Necron player"></label>`
      + `<div class="row"><button type="submit">Attach log</button><span class="mute small logstat" aria-live="polite"></span></div></form>`
      + `<p class="mute small">Find it at ${where} (paste that into Win+R). The game overwrites it on the next launch, so grab it before you start another match; the match before that is in <code>Player-prev.log</code>. Logs can include your Windows user name, so only you and the site admins can open the logs you attach.</p>`
    : `<p class="signin"><a href="${h(u("/login?next=" + quote(u("/r/" + rid + "#logs"))))}">Sign in with Steam</a> to attach your Player.log.</p>`;
  return `<details class="logs" id="logs"${logs.length || C.q("log") ? " open" : ""}><summary>Game logs <span class="n">${logs.length}</span></summary>`
    + `${logs.length ? `<ul class="loglist">${rows}</ul>` : ""}${C.q("log") === "1" ? '<p class="okmsg">Log attached.</p>' : ""}${form}</details>`;
}

function reportFormHtml(C, s, players, rid, fixedKey) {
  if (!s) return `<p class="signin"><a href="${h(u("/login?next=" + quote(C.path + "#report")))}">Sign in with Steam</a> to report a player.</p>`;
  if (C.q("reported") === "1") return '<p class="okmsg">Thanks. The report went to the site admins.</p>';
  const who = fixedKey
    ? `<input type="hidden" name="key" value="${h(fixedKey)}">`
    : `<label>Player<select name="key" required><option value="">Choose</option>${players.map((p) => `<option value="${h(nameKey(p.name))}">${h(p.name)}</option>`).join("")}</select></label>`;
  const replayField = rid ? `<input type="hidden" name="replay" value="${h(rid)}">` : '<label>Replay link, optional<input name="replay" maxlength="200" placeholder="https://dow4central.com/r/..."></label>';
  return `<form class="stack" method="post" action="${h(u("/report"))}"><input type="hidden" name="csrf" value="${h(s.csrf)}">${who}${replayField}`
    + `<label>Reason<select name="reason">${REPORT_REASONS.map(([k, l]) => `<option value="${k}">${h(l)}</option>`).join("")}</select></label>`
    + `<label>What happened<textarea name="body" rows="4" maxlength="3000" required minlength="10" placeholder="What you saw and when, like 12:40 units moving through the fog"></textarea></label>`
    + `<button type="submit">Send report</button><span class="mute small">Only the site admins see reports.${rid ? " Attaching your Player.log above helps." : ""}</span></form>`;
}

function reportHtml(C, s, players, rid) {
  return `<details class="report" id="report"${C.q("reported") ? " open" : ""}><summary>Report a player</summary>${reportFormHtml(C, s, players, rid, null)}</details>`;
}

async function attachLog(C, rid) {
  const s = await C.session();
  const n = Number(C.req.headers.get("Content-Length") || 0);
  if (n > LOG_MAX + 1024 * 1024) return C.text(413, `That log is bigger than ${LOG_MAX / 1048576} MB. Zip it and post it in Discord instead.`);
  let form;
  try {
    form = await C.req.formData();
  } catch {
    return C.text(400, "Bad upload.");
  }
  if (!s || !safeEq(String(form.get("csrf") || ""), s.csrf)) return C.text(403, "Sign in again, the form expired.");
  const file = form.get("file");
  if (!file || typeof file === "string" || file.size <= 0) return C.text(400, "Choose your Player.log first.");
  if (file.size > LOG_MAX) return C.text(413, `That log is bigger than ${LOG_MAX / 1048576} MB.`);
  const packed = form.get("gz") === "1";
  const raw = packed ? Number(form.get("rawsize")) : file.size;
  if (!Number.isInteger(raw) || raw <= 0 || raw > LOG_RAW_MAX) return C.text(400, "Bad upload.");
  if (!(await C.db.prepare("select 1 as x from replays where id=?").bind(rid).first())) return C.notFound("Replay not found");
  const mine = await C.db.prepare("select count(*) as n from replay_logs where replay_id=? and steam_id=?").bind(rid, s.steam_id).first();
  if (mine.n >= 3) return C.text(429, "You already attached 3 logs to this replay. Delete one first.");
  if (!(await C.rate("log", s.steam_id, 20, 86400))) return C.text(429, "Too many logs today. Try again tomorrow.");
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  let peek;
  if (packed) {
    if (head[0] !== 0x1f || head[1] !== 0x8b) return C.text(400, "Bad upload (not gzip).");
    const rd = file.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
    try {
      const { value } = await rd.read();
      peek = value || new Uint8Array();
    } catch {
      return C.text(400, "Bad upload (broken gzip).");
    }
    rd.cancel().catch(() => null);
  } else peek = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (peek.subarray(0, 4096).includes(0)) return C.text(400, "That is not a text log. Pick Player.log.");
  const res = await C.db.prepare("insert into replay_logs(replay_id, steam_id, note, size, stored, created) values(?,?,?,?,?,?)")
    .bind(rid, s.steam_id, clean(String(form.get("note") || ""), 200) || null, raw, file.size, now()).run();
  const id = res.meta.last_row_id;
  try {
    await C.env.FILES.put("log:" + id, file.stream(), packed ? { metadata: { z: 1 } } : {});
  } catch (e) {
    await C.db.prepare("delete from replay_logs where id=?").bind(id).run();
    throw e;
  }
  return C.redirect(u(`/r/${rid}?log=1#logs`));
}

async function downloadLog(C, rid, id) {
  const l = await C.db.prepare("select * from replay_logs where id=? and replay_id=?").bind(id, rid).first();
  if (!l) return C.notFound("Log not found");
  const s = await C.session();
  if (!canSeeLog(s, l)) return C.text(403, "Only the person who attached this log and the site admins can open it.");
  const res = await C.serveKv("log:" + id, "text/plain; charset=utf-8", { "Content-Disposition": `attachment; filename="Player_${rid}_${id}.log"`, "Cache-Control": "private, no-store" });
  return res || C.notFound("Log file missing");
}

async function deleteLog(C, s, rid, id) {
  const l = await C.db.prepare("select * from replay_logs where id=? and replay_id=?").bind(id, rid).first();
  if (!l) return C.notFound("Log not found");
  if (l.steam_id !== s.steam_id && !s.admin) return C.text(403, "not your log");
  await C.db.prepare("delete from replay_logs where id=?").bind(id).run();
  await C.env.FILES.delete("log:" + id);
  return C.redirect(u(`/r/${rid}#logs`));
}

async function report(C, s, f) {
  const key = nameKey(f.key || "");
  const reason = REPORT_REASONS.some(([k]) => k === f.reason) ? f.reason : "other";
  let body = (f.body || "").replace(/\r\n/g, "\n").replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "").trim();
  body = Array.from(body).slice(0, 3000).join("");
  const rm = /(?:^|\/r\/)([A-Za-z0-9]{6,16})(?:[/?#].*)?$/.exec((f.replay || "").trim());
  let rid = rm ? rm[1] : "";
  if (!key || body.length < 10) return C.text(400, "Pick a player and say what happened (at least a sentence).");
  if (rid && !(await C.db.prepare("select 1 as x from replays where id=?").bind(rid).first())) rid = "";
  let name;
  if (rid) {
    const p = await C.db.prepare("select name from replay_players where replay_id=? and name_key=?").bind(rid, key).first();
    if (!p) return C.text(400, "That player is not in this replay.");
    name = p.name;
  } else {
    const p = await C.db.prepare("select name from replay_players where name_key=? order by rowid desc limit 1").bind(key).first()
      || await C.db.prepare("select name from ladder where name_key=? limit 1").bind(key).first();
    if (!p) return C.notFound("No such player");
    name = p.name;
  }
  if (!(await C.rate("report", s.steam_id, 5, 3600)) || !(await C.rate("report-day", s.steam_id, 20, 86400))) return C.text(429, "Too many reports. Try again later.");
  await C.db.prepare("insert into reports(reporter_id, replay_id, name_key, name, reason, body, created) values(?,?,?,?,?,?,?) "
    + "on conflict(reporter_id, replay_id, name_key) do update set reason=excluded.reason, body=excluded.body, created=excluded.created, status='open', handled_by=null, handled_at=null")
    .bind(s.steam_id, rid, key, name, reason, body, now()).run();
  return C.redirect(rid ? u(`/r/${rid}?reported=1#report`) : u(`/p/${quote(key)}?reported=1#report`));
}

function validLite(l) {
  return l && typeof l === "object" && l.v === 1 && typeof l.version === "string" && typeof l.scenario === "string" && typeof l.map === "string"
    && Number.isInteger(l.ticks) && Number.isInteger(l.duration) && Array.isArray(l.players) && l.players.length <= 16 && Array.isArray(l.strings)
    && typeof l.stream === "string" && /^[0-9a-f]{64}$/.test(l.stream)
    && l.players.every((p) => p && Number.isInteger(p.slot) && Number.isInteger(p.team) && typeof p.name === "string" && typeof p.faction === "string" && Array.isArray(p.ev));
}

async function newId(db) {
  for (;;) {
    const rid = token(6).replace(/-/g, "x").replace(/_/g, "y");
    if (!(await db.prepare("select 1 as x from replays where id=?").bind(rid).first())) return rid;
  }
}

function playerStmts(db, rid, lite) {
  return lite.players.map((p) => db.prepare("insert into replay_players(replay_id,slot,team,name,name_key,faction,commander,opm,units,lost,won) values(?,?,?,?,?,?,?,?,?,?,?)")
    .bind(rid, p.slot, p.team, clean(p.name, 40), nameKey(clean(p.name, 40)), clean(p.faction, 8), clean(p.commander || "", 120), Number(p.opm) || 0,
      Number(p.units) || 0, Number(p.lost) || 0, p.won === null || p.won === undefined ? null : p.won ? 1 : 0));
}

function matchFp(lite) {
  if (!Number.isInteger(lite.seed)) return null;
  const ps = lite.players.map((p) => p.slot + ":" + nameKey(clean(p.name, 40))).sort().join(",");
  return `${lite.seed}|${lite.scenario}|${ps}`;
}

async function linkSlot(db, rid, slot, sid) {
  if (!Number.isInteger(slot) || !sid) return;
  const row = await db.prepare("select name_key, steam_id from replay_players where replay_id=? and slot=?").bind(rid, slot).first();
  if (!row || row.steam_id === sid) return;
  const cl = await db.prepare("select steam_id from player_claims where name_key=?").bind(row.name_key).first();
  if (cl && cl.steam_id !== sid) return;
  await db.prepare("update replay_players set steam_id=? where replay_id=? and slot=?").bind(sid, rid, slot).run();
}

async function apiUpload(C) {
  const s = await C.session();
  if (!s || !safeEq(C.req.headers.get("X-CSRF"), s.csrf)) return C.send(401, { error: "sign in with Steam first" });
  return storeReplay(C, s, "upload");
}

async function modAuth(C) {
  const m = /^Bearer ([A-Za-z0-9_-]{20,80})$/.exec(C.req.headers.get("Authorization") || "");
  if (!m) return null;
  const hash = await sha(m[1]);
  const r = await C.db.prepare("select k.id, k.steam_id, u.name, u.banned, (select count(*) from admins a where a.steam_id=u.steam_id) as is_admin from mod_keys k join users u on u.steam_id=k.steam_id where k.hash=?").bind(hash).first();
  if (!r || r.banned) return null;
  const ua = /^Dow4(?:Replays|Observer)\/(\d+\.\d+\.\d+)/.exec(C.req.headers.get("User-Agent") || "");
  await C.db.prepare("update mod_keys set last_used=?, version=coalesce(?, version) where id=?").bind(now(), ua ? ua[1] : null, r.id).run();
  return { steam_id: r.steam_id, name: r.name, admin: r.is_admin > 0, key_id: r.id };
}

async function apiModUpload(C) {
  const s = await modAuth(C);
  if (!s) return C.send(401, { error: "this game is not linked to a site account, link it again" });
  return storeReplay(C, s, "mod");
}

async function apiModMe(C) {
  const s = await modAuth(C);
  if (!s) return C.send(401, { error: "not linked" });
  return C.send(200, { name: s.name, steam_id: s.steam_id, profile: C.site + "/u/" + s.steam_id });
}

const LINK_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function apiModStart(C) {
  if (!(await C.rate("modstart", C.ip(), 20, 3600))) return C.send(429, { error: "too many link attempts, try again later" });
  const b = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(b, (x) => LINK_ABC[x % LINK_ABC.length]).join("");
  const poll = token(24);
  await C.db.batch([
    C.db.prepare("delete from mod_links where t<?").bind(now() - 900),
    C.db.prepare("insert into mod_links(code, poll, sid, t) values(?,?,null,?)").bind(code, await sha(poll), now()),
  ]);
  return C.send(200, { code, poll, url: C.site + "/link?c=" + code, expires: 900 });
}

async function linkRow(C, code) {
  return C.db.prepare("select poll, sid, t from mod_links where code=? and t>?").bind(code, now() - 900).first();
}

async function apiModPoll(C) {
  let body;
  try {
    body = await C.req.json();
  } catch {
    return C.send(400, { error: "bad request" });
  }
  const code = String(body.code || "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return C.send(400, { error: "bad code" });
  const e = await linkRow(C, code);
  if (!e) return C.send(404, { error: "the link code expired, start again" });
  if (!safeEq(await sha(String(body.poll || "")), e.poll)) return C.send(403, { error: "bad code" });
  if (!e.sid) return C.send(200, { pending: true });
  const key = token(32);
  const label = clean(String(body.label || "Dawn of War IV"), 60);
  await C.db.prepare("insert into mod_keys(hash, steam_id, created, last_used, label) values(?,?,?,?,?)").bind(await sha(key), e.sid, now(), now(), label).run();
  await C.db.prepare("delete from mod_links where code=?").bind(code).run();
  const u2 = await C.db.prepare("select name from users where steam_id=?").bind(e.sid).first();
  return C.send(200, { key, name: u2 ? u2.name : "", steam_id: e.sid, profile: C.site + "/u/" + e.sid });
}

async function linkPage(C) {
  const code = String(C.q("c")).toUpperCase();
  const s = await C.session();
  if (!s) return C.redirect(u("/login?next=" + encodeURIComponent("/link?c=" + code)));
  const e = /^[A-Z0-9]{8}$/.test(code) ? await linkRow(C, code) : null;
  if (!e) return C.page("Link the game", '<div class="head"><h1>Link the game</h1><p class="lede">This link code has expired or was already used. Start again from the game: press F10, then <b>Link account</b>.</p></div>');
  if (e.sid) return C.page("Link the game", `<div class="head"><h1>Linked</h1><p class="lede">${e.sid === s.steam_id ? "Done. Go back to the game: it finishes linking by itself within a few seconds." : "This code was already used by another account."}</p></div>`);
  const body = `<div class="head"><h1>Link the game to ${h(s.name)}?</h1><p class="lede">The replay mod on your PC asked to upload replays to your account. Code <b class="mono">${h(code)}</b>: check that it matches the one in the game.</p></div>`
    + `<ul class="plain"><li>Uploads only happen while <b>Auto-upload</b> is on in the game (F10). You can switch it off any time.</li><li>Only matches you play or watch live are uploaded, never games against the AI.</li>`
    + `<li>The same match uploaded by both players shows up once.</li><li>You can unlink this PC on <a href="${h(u("/me#games"))}">your account page</a>.</li></ul>`
    + `<form method="post" action="${h(u("/link"))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><input type="hidden" name="c" value="${h(code)}"><button type="submit">Link this game</button></form>`;
  return C.page("Link the game", body);
}

async function linkConfirm(C, s, f) {
  const code = String(f.c || "").toUpperCase();
  const e = /^[A-Z0-9]{8}$/.test(code) ? await linkRow(C, code) : null;
  if (!e) return C.redirect(u("/link?c=" + code));
  if (!e.sid) await C.db.prepare("update mod_links set sid=? where code=? and sid is null").bind(s.steam_id, code).run();
  return C.redirect(u("/link?c=" + code));
}

async function storeReplay(C, s, source) {
  const n = Number(C.req.headers.get("Content-Length") || 0);
  if (n > MAX_BYTES * 2 + 4 * 1024 * 1024) return C.send(413, { error: `replay is bigger than ${MAX_BYTES / 1048576} MB` });
  if (!(await C.rate("upload", s.steam_id, 40, 3600))) return C.send(429, { error: "too many uploads this hour" });
  let form;
  try {
    form = await C.req.formData();
  } catch {
    return C.send(400, { error: "bad upload" });
  }
  const file = form.get("file"), metaPart = form.get("meta"), liteText = form.get("lite"), sha256 = String(form.get("sha") || "");
  const packed = form.get("gz") === "1";
  if (!file || typeof file === "string" || typeof liteText !== "string") return C.send(400, { error: "bad upload" });
  if (packed ? !metaPart || typeof metaPart === "string" : typeof metaPart !== "string") return C.send(400, { error: "bad upload" });
  if (file.size <= 0) return C.send(400, { error: "empty upload" });
  const rawSize = packed ? Number(form.get("rawsize")) : file.size;
  if (!Number.isInteger(rawSize) || rawSize <= 0) return C.send(400, { error: "bad upload" });
  if (file.size > MAX_BYTES || rawSize > MAX_BYTES) return C.send(413, { error: `replay is bigger than ${MAX_BYTES / 1048576} MB` });
  const metaSize = packed ? metaPart.size : new Blob([metaPart]).size;
  if (liteText.length > 1024 * 1024 || metaSize > MAX_BYTES) return C.send(413, { error: "replay data too large" });
  if (!/^[0-9a-f]{64}$/.test(sha256)) return C.send(400, { error: "bad upload" });
  let lite;
  try {
    lite = JSON.parse(liteText);
  } catch {
    lite = null;
  }
  if (!validLite(lite)) return C.send(400, { error: "not a Dawn of War IV replay" });
  if (lite.ticks < MIN_TICKS) {
    return C.send(422, { error: "this replay is empty or under 30 seconds long. That usually means the match never started, or the game closed while it was loading" });
  }
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (packed) {
    const mh = new Uint8Array(await metaPart.slice(0, 2).arrayBuffer());
    if (head[0] !== 0x1f || head[1] !== 0x8b || mh[0] !== 0x1f || mh[1] !== 0x8b) return C.send(400, { error: "bad upload (not gzip)" });
  } else if (String.fromCharCode(...head).trim()[0] !== "{") return C.send(400, { error: "not a Dawn of War IV replay (not JSON)" });
  const stored = file.size + metaSize;
  const keep = async (rid) => {
    const md = packed ? { metadata: { z: 1 } } : {};
    await C.env.FILES.put("file:" + rid, file.stream(), md);
    await C.env.FILES.put("meta:" + rid, packed ? metaPart.stream() : metaPart, md);
  };
  const kcover = Number.isInteger(Number(form.get("kcover"))) ? Number(form.get("kcover")) : -1;
  const db = C.db;
  const meSlot = source === "mod" && /^\d{1,2}$/.test(C.q("me")) ? Number(C.q("me")) : null;
  const fp = matchFp(lite);
  const dup = await db.prepare("select id from replays where sha256=?").bind(sha256).first();
  const url = (id) => C.site + "/r/" + id;
  if (dup) {
    await linkSlot(db, dup.id, meSlot, s.steam_id);
    await fillWinner(dup.id);
    return C.send(409, { error: "this replay is already on the site", id: dup.id, url: url(dup.id) });
  }
  const same = fp
    ? await db.prepare("select id, kcover, duration from replays where stream=? or fp=? order by uploaded limit 1").bind(lite.stream, fp).first()
    : await db.prepare("select id, kcover, duration from replays where stream=? limit 1").bind(lite.stream).first();
  let winner = (lite.result || {}).winner_team;
  let liteOut = liteText;
  const modRes = source === "mod" ? C.q("result") : "";
  const modHow = { outcome: "objective", quit: "quit", disconnect: "disconnect", surrender: "surrender" }[C.q("how")] || "reported";
  if (!Number.isInteger(winner) && meSlot && (modRes === "won" || modRes === "lost")) {
    const me = lite.players.find((p) => p.slot === meSlot);
    const teams = [...new Set(lite.players.map((p) => p.team))];
    if (me && teams.length === 2) {
      winner = modRes === "won" ? me.team : teams.find((t) => t !== me.team);
      lite.result = { how: modHow, winner_team: winner, reported_slot: meSlot };
      liteOut = JSON.stringify(lite);
    }
  }
  const fillWinner = (id) => Number.isInteger(winner) ? db.prepare("update replays set winner_team=? where id=? and winner_team is null").bind(winner, id).run().catch(() => null) : null;
  const out = { map: lite.map, duration: lite.duration, players: lite.players.map((p) => ({ name: p.name, faction: p.faction })) };
  if (same) {
    const better = lite.duration > (same.duration || 0) + 5 || (lite.duration >= (same.duration || 0) - 5 && kcover > (same.kcover ?? -1));
    if (!better) {
      await linkSlot(db, same.id, meSlot, s.steam_id);
      await fillWinner(same.id);
      return C.send(409, { error: "this match is already on the site", id: same.id, url: url(same.id), duplicate: true });
    }
    const rid = same.id;
    const links = (await db.prepare("select slot, steam_id from replay_players where replay_id=? and steam_id is not null").bind(rid).all()).results;
    await keep(rid);
    await db.batch([
      db.prepare("update replays set sha256=?, size=?, stored=?, lite=?, kcover=?, duration=?, winner_team=coalesce(?, winner_team), fp=coalesce(fp, ?), stream=? where id=?")
        .bind(sha256, rawSize, packed ? stored : null, liteOut, kcover, lite.duration, Number.isInteger(winner) ? winner : null, fp, lite.stream, rid),
      db.prepare("delete from replay_players where replay_id=?").bind(rid),
      ...playerStmts(db, rid, lite),
      ...links.map((l) => db.prepare("update replay_players set steam_id=? where replay_id=? and slot=?").bind(l.steam_id, rid, l.slot)),
    ]);
    await linkSlot(db, rid, meSlot, s.steam_id);
    return C.send(200, { id: rid, updated: true, url: url(rid), ...out });
  }
  const total = await db.prepare("select coalesce(sum(coalesce(stored,size)),0) as n from replays").first();
  if (total.n + stored > MAX_TOTAL) return C.send(507, { error: "replay storage is full" });
  const rid = await newId(db);
  await keep(rid);
  const t = now();
  let played = Number(C.q("played", "0")) / 1000;
  if (!played || !(t - 3 * 365 * 86400 < played && played <= t + 86400)) played = t;
  let bal = C.q("balance");
  bal = bal === "yes" ? "yes" : bal.replace(/[^0-9a-fA-F]/g, "").slice(0, 12).toLowerCase();
  const tid = await tournamentFor(C, s, C.q("tournament"));
  await db.batch([
    db.prepare("insert into replays(id,sha256,uploader_id,uploaded,played,title,version,scenario,map,duration,single,balance,spectator,size,stored,source,match_id,winner_team,lite,stream,kcover,tournament_id,t_round,fp) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(rid, sha256, s.steam_id, t, played, clean(C.q("title"), 100), clean(lite.version, 80), clean(lite.scenario, 120), clean(lite.map, 120), lite.duration,
        lite.single ? 1 : 0, clean(bal, 40), C.q("spectator") === "1" || (lite.spectators || []).length ? 1 : 0, rawSize, packed ? stored : null, source, null,
        Number.isInteger(winner) ? winner : null, liteOut, lite.stream, kcover, tid, tid ? clean(C.q("round"), 40) : null, fp),
    ...playerStmts(db, rid, lite),
  ]);
  await linkSlot(db, rid, meSlot, s.steam_id);
  return C.send(201, { id: rid, updated: false, url: url(rid), ...out });
}

function adUnit(C) {
  if (C.test || !AD_SLOT_REPLAY) return "";
  return `<aside class="adu" aria-label="Advertisement"><span>Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="${ADSENSE}" data-ad-slot="${AD_SLOT_REPLAY}" data-ad-format="horizontal" data-full-width-responsive="true"></ins></aside>`;
}

function bandArt() {
  return `<span class="artbox"><img class="art" src="${h(u("/static/img/ladder-hero.webp"))}" alt="" width="1100" height="541" decoding="async"></span>`;
}

async function apiList(C) {
  const text = C.q("q").trim().slice(0, 60);
  let page = parseInt(C.q("page", "1"), 10), per = parseInt(C.q("per", "200"), 10);
  if (!(page >= 1)) page = 1;
  if (!(per >= 1)) per = 200;
  per = Math.min(200, per);
  let where = "";
  const args = [];
  if (text) {
    const like = "%" + text.toLowerCase().replace(/%/g, "") + "%";
    where = " where (lower(r.map) like ? or lower(r.title) like ? or exists(select 1 from replay_players x where x.replay_id=r.id and x.name_key like ?))";
    args.push(like, like, like);
  }
  const [t, rowsR] = await C.db.batch([
    C.db.prepare("select count(*) as n from replays r" + where).bind(...args),
    C.db.prepare(`select r.id, r.map, r.duration, r.version, r.played, r.winner_team, r.source, r.title, r.balance, r.spectator from replays r${where} order by r.played desc limit ? offset ?`).bind(...args, per, (page - 1) * per),
  ]);
  const rows = rowsR.results;
  const players = await fetchPlayers(C.db, rows.map((r) => r.id));
  return C.send(200, {
    total: t.results[0].n, page, per, replays: rows.map((r) => ({
      id: r.id, url: C.site + "/r/" + r.id, download: C.site + `/r/${r.id}/download`, map: r.map, duration: r.duration, version: r.version, played: r.played,
      winner_team: r.winner_team, source: r.source, title: r.title || "", balance: r.balance || "", spectator: !!r.spectator,
      players: (players.get(r.id) || []).map((p) => ({ name: p.name, faction: p.faction, team: p.team })),
    })),
  });
}

async function apiOne(C, rid) {
  const r = await C.db.prepare("select id from replays where id=?").bind(rid).first();
  if (!r) return C.send(404, { error: "not found" });
  const res = await C.serveKv("meta:" + rid, "application/json; charset=utf-8", { "Cache-Control": "public, max-age=60" });
  return res || C.send(404, { error: "not found" });
}

const PART = 200;

async function apiGames(C) {
  const st = await C.db.prepare("select count(*) as n, coalesce(max(uploaded),0) as m, coalesce(sum(size),0) as s, coalesce(sum(coalesce(winner_team,0)),0) as w from replays").first();
  const etag = `"g${st.n}-${st.m}-${st.s}-${st.w}"`;
  const parts = Math.max(1, Math.ceil(st.n / PART));
  const extra = { ETag: etag, "X-Parts": String(parts), "Cache-Control": "no-cache" };
  if (C.req.headers.get("If-None-Match") === etag) return C.send(304, null, "application/json", extra);
  let part = parseInt(C.q("part", "0"), 10);
  if (!(part >= 0)) part = 0;
  const r = await C.db.prepare("select json_group_array(json_object('id',id,'played',played,'map',map,'version',version,'winner',winner_team,'duration',duration,'lite',json(lite))) as j "
    + "from (select * from replays order by uploaded, id limit ? offset ?)").bind(PART, part * PART).first();
  return C.send(200, r.j, "application/json; charset=utf-8", extra);
}

async function handleGet(C) {
  const p = C.path;
  if (p === "/") return home(C);
  let m;
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})$/.exec(p))) return replay(C, m[1]);
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/download$/.exec(p))) return download(C, m[1]);
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/log\/(\d+)$/.exec(p))) return downloadLog(C, m[1], Number(m[2]));
  if ((m = /^\/p\/([^/]{1,120})$/.exec(p))) {
    let key;
    try {
      key = decodeURIComponent(m[1]);
    } catch {
      return C.notFound();
    }
    return player(C, key);
  }
  if ((m = /^\/u\/(\d{17})$/.exec(p))) return steamUser(C, m[1]);
  if (p === "/upload") return uploadPage(C);
  if (p === "/guide") return guide(C);
  if (p === "/mods") return modsPage(C);
  if (p === "/downloads") return downloadsPage(C);
  if (p === "/tournaments") return tournamentsPage(C);
  if ((m = /^\/t\/([a-z0-9-]{1,60})$/.exec(p))) return tournamentPage(C, m[1]);
  if (p === "/stats") return statsPage(C);
  if (p === "/corner") return corner(C);
  if (p === "/privacy") return privacyPage(C);
  if (p === "/about") return aboutPage(C);
  if (p === "/admin" || p.startsWith("/admin/")) return admin(C, p.slice(6));
  if (p === "/sitemap.xml") return sitemapIndex(C);
  if (p === "/sitemap-main.xml") return sitemap(C);
  if ((m = /^\/sitemap-ladder-(\d{1,2})\.xml$/.exec(p))) return sitemapLadder(C, Number(m[1]));
  if (p === "/robots.txt") return C.send(200, `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /me\n\nSitemap: ${C.site}/sitemap.xml\n`, "text/plain; charset=utf-8", { "Cache-Control": "public, max-age=86400" });
  if (p === "/units" && UNITS_PUBLIC) return unitsIndex(C);
  if (p === "/patches") return patchesIndex(C);
  if (p === "/ladder") return ladderPage(C);
  if ((m = /^\/patches\/(\d{3,8})$/.exec(p))) return patchPage(C, m[1]);
  if (UNITS_PUBLIC && (m = /^\/units\/(spm|ork|nec|adm)\/([a-z0-9-]{1,80})$/.exec(p))) return unitPage(C, m[1], m[2]);
  if (p === "/ads.txt") return C.send(200, `google.com, ${ADSENSE.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n`, "text/plain; charset=utf-8");
  if (p === "/me") return me(C);
  if (p === "/login") return login(C);
  if (p === "/auth/steam") return auth(C);
  if (p === "/api/replays") return apiList(C);
  if (p === "/api/mod/me") return apiModMe(C);
  if (p === "/link") return linkPage(C);
  if (p === "/api/games") return apiGames(C);
  if ((m = /^\/api\/replays\/([A-Za-z0-9]{6,16})$/.exec(p))) return apiOne(C, m[1]);
  return C.notFound();
}

async function handlePost(C) {
  const p = C.path;
  if (p === "/api/upload") return apiUpload(C);
  if (p === "/api/mod/upload") return apiModUpload(C);
  if (p === "/api/mod/ladder") return apiModLadder(C);
  if (p === "/api/mod/start") return apiModStart(C);
  if (p === "/api/mod/poll") return apiModPoll(C);
  if (p === "/corner/inquiry") return inquiry(C);
  let lm;
  if ((lm = /^\/r\/([A-Za-z0-9]{6,16})\/log$/.exec(p))) return attachLog(C, lm[1]);
  const s = await C.session();
  const f = await C.form();
  if (f === null) return C.text(413, "form too large");
  if (!s || !safeEq(f.csrf, s.csrf)) return C.text(403, "Sign in again, the form expired.");
  let m;
  if (p === "/link") return linkConfirm(C, s, f);
  if ((m = /^\/me\/modkey\/(\d+)\/delete$/.exec(p))) {
    await C.db.prepare("delete from mod_keys where id=? and steam_id=?").bind(Number(m[1]), s.steam_id).run();
    return C.redirect(u("/me#games"));
  }
  if (p === "/tournaments/new") return saveTournament(C, s, f, null);
  if ((m = /^\/t\/([a-z0-9-]{1,60})\/edit$/.exec(p))) return saveTournament(C, s, f, m[1]);
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/comment$/.exec(p))) return comment(C, m[1], s, f);
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/log\/(\d+)\/delete$/.exec(p))) return deleteLog(C, s, m[1], Number(m[2]));
  if (p === "/report") return report(C, s, f);
  if ((m = /^\/admin\/reports\/(\d+)\/(done|open)$/.exec(p))) {
    if (!s.admin) return C.text(403, "Admins only.");
    const done = m[2] === "done";
    await C.db.prepare("update reports set status=?, handled_by=?, handled_at=? where id=?").bind(done ? "done" : "open", done ? s.steam_id : null, done ? now() : null, Number(m[1])).run();
    return C.redirect(u("/admin/reports" + (C.q("all") ? "?all=1" : "")));
  }
  if ((m = /^\/c\/(\d+)\/delete$/.exec(p))) {
    const c = await C.db.prepare("select * from comments where id=?").bind(Number(m[1])).first();
    if (!c) return C.notFound("Comment not found");
    if (c.steam_id !== s.steam_id && !s.admin) return C.text(403, "not your comment");
    await C.db.prepare("update comments set deleted=1, body='' where id=?").bind(c.id).run();
    return C.redirect(u(`/r/${c.replay_id}#talk`));
  }
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/delete$/.exec(p))) {
    const r = await loadReplay(C, m[1]);
    if (!r) return C.notFound("Replay not found");
    if (r.uploader_id !== s.steam_id && !s.admin) return C.text(403, "not your replay");
    await deleteReplay(C, m[1]);
    return C.redirect(u("/me"));
  }
  if ((m = /^\/corner\/inquiry\/(\d+)\/done$/.exec(p))) {
    if (!s.admin) return C.text(403, "Admins only.");
    await C.db.prepare("update inquiries set handled=1 where id=?").bind(Number(m[1])).run();
    return C.redirect(u("/corner#inquiry"));
  }
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/review$/.exec(p))) {
    if (!s.admin) return C.text(403, "Only Bikerush can write reviews.");
    const rid = m[1];
    const body = Array.from((f.body || "").trim()).slice(0, 6000).join("");
    if (!(await C.db.prepare("select 1 as x from replays where id=?").bind(rid).first())) return C.notFound("Replay not found");
    const t = now();
    if (body) {
      await C.db.batch([
        C.db.prepare("insert into reviews(replay_id, steam_id, body, created, updated) values(?,?,?,?,?) on conflict(replay_id) do update set body=excluded.body, updated=excluded.updated, steam_id=excluded.steam_id").bind(rid, s.steam_id, body, t, t),
        C.db.prepare("update review_requests set done=1 where replay_id=?").bind(rid),
      ]);
    } else await C.db.prepare("delete from reviews where replay_id=?").bind(rid).run();
    return C.redirect(u(`/r/${rid}#take`));
  }
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/ask$/.exec(p))) {
    const rid = m[1];
    const r = await C.db.prepare("select uploader_id from replays where id=?").bind(rid).first();
    if (!r) return C.notFound("Replay not found");
    if (r.uploader_id !== s.steam_id && !s.admin) return C.text(403, "Only the uploader can ask for a review.");
    await C.db.prepare("insert or ignore into review_requests(replay_id, steam_id, created) values(?,?,?)").bind(rid, s.steam_id, now()).run();
    return C.redirect(u(`/r/${rid}#take`));
  }
  if ((m = /^\/r\/([A-Za-z0-9]{6,16})\/edit$/.exec(p))) {
    const rid = m[1];
    const r = await loadReplay(C, rid);
    if (!r) return C.notFound("Replay not found");
    if (r.uploader_id !== s.steam_id && !s.admin) return C.text(403, "not your replay");
    let bal = (f.balance || "").replace(/[^0-9a-fA-F]/g, "").slice(0, 12).toLowerCase();
    if (!bal && r.balance === "yes" && (f.balance || "").trim()) bal = "yes";
    let tid = await tournamentFor(C, s, f.tournament);
    if (!tid && r.tournament_id && f.tournament === String(r.tournament_id)) tid = r.tournament_id;
    await C.db.prepare("update replays set title=?, balance=?, spectator=?, tournament_id=?, t_round=? where id=?")
      .bind(clean(f.title, 100), bal, f.spectator === "1" ? 1 : 0, tid, tid ? clean(f.round, 40) : null, rid).run();
    return C.redirect(u("/r/" + rid));
  }
  if ((m = /^\/p\/([^/]{1,120})\/(claim|unclaim)$/.exec(p))) {
    let key;
    try {
      key = decodeURIComponent(m[1]);
    } catch {
      return C.notFound();
    }
    return claim(C, key, s, m[2], f.next || "");
  }
  if (p === "/me/profile") return saveProfile(C, s, f);
  if (p === "/me/refresh") {
    const [name, avatar] = await steamProfile(s.steam_id);
    if (name) await C.db.prepare("update users set name=?, avatar=? where steam_id=?").bind(name, avatar, s.steam_id).run();
    return C.redirect(u("/me"));
  }
  if (p === "/logout") {
    await C.db.prepare("delete from sessions where token_hash=?").bind(await sha(C.cookies()[COOKIE] || "")).run();
    return C.redirect(u("/"), [C.cookie(COOKIE, "", 0)]);
  }
  return C.text(404, "not found");
}

export default {
  async fetch(req, env) {
    const C = new Ctx(req, env);
    try {
      if (C.url.protocol === "http:" && C.url.hostname !== "localhost" && C.url.hostname !== "127.0.0.1") {
        return Response.redirect("https://" + C.url.hostname.replace(/^www\./, "") + C.url.pathname + C.url.search, 301);
      }
      if (C.url.hostname.startsWith("www.")) {
        return Response.redirect(C.url.protocol + "//" + C.url.hostname.slice(4) + C.url.pathname + C.url.search, 301);
      }
      if (C.path.length > 1 && C.path.endsWith("/")) return C.redirect(C.path.replace(/\/+$/, "") + C.url.search);
      if (req.method === "GET" || req.method === "HEAD") return await handleGet(C);
      if (req.method === "POST") return await handlePost(C);
      return C.text(405, "method not allowed");
    } catch (e) {
      if (e instanceof HttpError) return C.text(e.code, e.message);
      console.error(e && e.stack ? e.stack : String(e));
      return C.text(500, "Something went wrong on our side. Try again in a minute.");
    }
  },
};

const ADM_TABLES = ["users", "replays", "replay_players", "comments", "matches", "match_players", "player_claims", "reviews",
  "review_requests", "inquiries", "tournaments", "mod_keys", "mod_links", "sessions", "admins", "hits", "reports", "replay_logs"];
const ADM_SECRET = /^(token_hash|api_token_hash|csrf|hash|poll|sid|code)$/;
const ADM_TIME = /^(created|last_login|uploaded|played|expires|edited|updated|started|ended|imported|last_used|starts|ends|t)$/;
const ADM_PAGE = 50;

async function admGate(C) {
  const s = await C.session();
  return s && s.admin ? s : null;
}

function admNav(here) {
  const a = (href, label) => `<a href="${h(u(href))}"${here === href ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<nav class="admnav">${a("/admin", "Overview")}${a("/admin/reports", "Reports")}${a("/admin/sql", "SQL")}${ADM_TABLES.map((t) => a("/admin/t/" + t, t)).join("")}</nav>`;
}

function admCell(col, v, full = false) {
  if (v === null || v === undefined) return '<span class="mute">null</span>';
  if (ADM_SECRET.test(col)) return `<span class="mute">${h(String(v).slice(0, 6))}…</span>`;
  if (ADM_TIME.test(col) && typeof v === "number" && v > 1e9 && v < 1e11) return `<span title="${h(String(v))}">${h(dayMonYearTime(v))}</span>`;
  const s = String(v);
  if (!full && s.length > 90) return `${h(s.slice(0, 90))}<span class="mute">… (${s.length})</span>`;
  if (full && /^[\[{]/.test(s)) {
    try { return `<pre>${h(JSON.stringify(JSON.parse(s), null, 1))}</pre>`; } catch {}
  }
  return full && s.length > 90 ? `<pre>${h(s)}</pre>` : h(s);
}

function admTable(rows, link) {
  if (!rows.length) return '<p class="mute">No rows.</p>';
  const cols = Object.keys(rows[0]).filter((c) => c !== "_rowid");
  return `<div class="admscroll"><table class="adm"><thead><tr>${link ? "<th></th>" : ""}${cols.map((c) => `<th>${h(c)}</th>`).join("")}</tr></thead><tbody>`
    + rows.map((r) => `<tr>${link ? `<td><a href="${h(u(link(r)))}">open</a></td>` : ""}${cols.map((c) => `<td>${admCell(c, r[c])}</td>`).join("")}</tr>`).join("")
    + "</tbody></table></div>";
}

async function admin(C, rest) {
  const s = await admGate(C);
  if (!s) return C.notFound();
  let m;
  if (rest === "" || rest === "/") return admOverview(C);
  if (rest === "/sql") return admSql(C);
  if (rest === "/reports") return admReports(C, s);
  if ((m = /^\/t\/([a-z_]+)$/.exec(rest)) && ADM_TABLES.includes(m[1])) return admBrowse(C, m[1]);
  if ((m = /^\/t\/([a-z_]+)\/(\d+)$/.exec(rest)) && ADM_TABLES.includes(m[1])) return admRow(C, m[1], +m[2]);
  return C.notFound();
}

async function admOverview(C) {
  const db = C.db;
  const counts = await db.batch(ADM_TABLES.map((t) => db.prepare(`select '${t}' as t, count(*) as n from ${t}`)));
  const tiles = counts.map((r) => r.results[0]).map((r) => `<a class="admtile" href="${h(u("/admin/t/" + r.t))}"><b>${r.n}</b><span>${h(r.t)}</span></a>`).join("");
  const day = 86400, t0 = Math.floor(now() / day) * day - 13 * day;
  const [perDay, src, recentR, recentU, recentC, fac, vers, keys] = await db.batch([
    db.prepare("select cast((uploaded-?)/86400 as int) as d, count(*) as n from replays where uploaded>=? group by d").bind(t0, t0),
    db.prepare("select coalesce(source,'?') as source, count(*) as n from replays group by source order by n desc"),
    db.prepare("select r.rowid as _rowid, r.id, r.uploaded, r.map, r.version, r.duration, r.source, u.name as uploader from replays r left join users u on u.steam_id=r.uploader_id order by r.uploaded desc limit 15"),
    db.prepare("select rowid as _rowid, steam_id, name, created, last_login, banned from users order by created desc limit 15"),
    db.prepare("select c.rowid as _rowid, c.replay_id, u.name, c.body, c.created, c.deleted from comments c left join users u on u.steam_id=c.steam_id order by c.created desc limit 10"),
    db.prepare("select faction, count(*) as n, sum(won) as won from replay_players group by faction order by n desc"),
    db.prepare("select version, count(*) as n from replays group by version order by n desc limit 10"),
    db.prepare("select k.rowid as _rowid, u.name, k.label, k.created, k.last_used from mod_keys k left join users u on u.steam_id=k.steam_id order by k.last_used desc limit 10"),
  ]);
  const byDay = new Map(perDay.results.map((r) => [r.d, r.n]));
  const days = Array.from({ length: 14 }, (_, i) => ({ t: t0 + i * day, n: byDay.get(i) || 0 }));
  const max = Math.max(1, ...days.map((d) => d.n));
  const bars = `<div class="admbars">${days.map((d) => `<div title="${h(ymd(d.t))}: ${d.n}"><i style="height:${Math.round((d.n / max) * 100)}%"></i><span>${d.n}</span><em>${h(ymd(d.t).slice(5))}</em></div>`).join("")}</div>`;
  const small = (rows) => `<table class="adm">${rows.map((r) => `<tr>${Object.values(r).map((v) => `<td>${h(String(v ?? ""))}</td>`).join("")}</tr>`).join("")}</table>`;
  const facRows = fac.results.map((r) => ({ faction: r.faction || "?", players: r.n, wins: r.won || 0, winrate: r.n ? Math.round((100 * (r.won || 0)) / r.n) + "%" : "" }));
  const open = (await db.prepare("select count(*) as n from reports where status='open'").first()).n;
  const body = `<div class="head"><h1>Admin</h1><p class="lede">Everything in the database, read-only. Only admins can open these pages.</p></div>${admNav("/admin")}${open ? `<p class="flash"><a href="${h(u("/admin/reports"))}">${open} open player report${open === 1 ? "" : "s"}</a></p>` : ""}
<div class="admtiles">${tiles}</div>
<h2>Uploads, last 14 days</h2>${bars}
<div class="admgrid"><div><h2>Sources</h2>${small(src.results)}</div><div><h2>Factions</h2>${small(facRows)}</div><div><h2>Versions</h2>${small(vers.results)}</div></div>
<h2>Latest replays</h2>${admTable(recentR.results, (r) => "/admin/t/replays/" + r._rowid)}
<h2>Latest users</h2>${admTable(recentU.results, (r) => "/admin/t/users/" + r._rowid)}
<h2>Latest comments</h2>${admTable(recentC.results, (r) => "/admin/t/comments/" + r._rowid)}
<h2>Linked PCs (mod auto-upload)</h2>${admTable(keys.results, (r) => "/admin/t/mod_keys/" + r._rowid)}`;
  return C.page("Admin", body, { wide: true });
}

async function admReports(C, s) {
  const all = C.q("all") === "1";
  const rows = (await C.db.prepare("select r.*, u.name as reporter, hb.name as handler, (select count(*) from replay_logs l where l.replay_id=r.replay_id) as logs, "
    + "(select count(*) from reports x where x.name_key=r.name_key) as total from reports r left join users u on u.steam_id=r.reporter_id left join users hb on hb.steam_id=r.handled_by "
    + `${all ? "" : "where r.status='open' "}order by r.status='open' desc, r.created desc limit 200`).all()).results;
  const why = Object.fromEntries(REPORT_REASONS);
  const items = rows.map((r) => {
    const act = r.status === "open" ? ["done", "Mark handled"] : ["open", "Reopen"];
    return `<article class="repitem${r.status === "open" ? "" : " handled"}"><header><a href="${h(u("/p/" + quote(r.name_key)))}"><b>${h(r.name)}</b></a>`
      + `<span class="tag">${h(why[r.reason] || r.reason)}</span>${r.total > 1 ? `<span class="tag warn">${r.total} reports</span>` : ""}`
      + `<span class="mute small">by <a href="${h(u("/u/" + r.reporter_id))}">${h(r.reporter || r.reporter_id)}</a>, ${h(ago(r.created))}</span></header>`
      + `<div class="text">${h(r.body).replace(/\n/g, "<br>")}</div><p class="small">${r.replay_id ? `<a href="${h(u("/r/" + r.replay_id))}">Open the replay</a>${r.logs ? ` · <a href="${h(u("/r/" + r.replay_id + "#logs"))}">${r.logs} log${r.logs === 1 ? "" : "s"} attached</a>` : " · no logs"}` : '<span class="mute">No replay given</span>'}`
      + `${r.status !== "open" ? ` · <span class="mute">handled by ${h(r.handler || "?")} ${h(ago(r.handled_at))}</span>` : ""}</p>`
      + `<form method="post" action="${h(u(`/admin/reports/${r.id}/${act[0]}${all ? "?all=1" : ""}`))}"><input type="hidden" name="csrf" value="${h(s.csrf)}"><button type="submit" class="small">${act[1]}</button></form></article>`;
  }).join("");
  const body = `<div class="head"><h1>Reports</h1><p class="lede">${all ? "Every player report, open ones first." : "Open player reports."} <a href="${h(u("/admin/reports" + (all ? "" : "?all=1")))}">${all ? "Show only open" : "Show handled too"}</a></p></div>${admNav("/admin/reports")}`
    + (items || '<p class="mute">Nothing to look at.</p>');
  return C.page("Reports, Admin", body, { wide: true });
}

async function admCols(C, t) {
  return (await C.db.prepare(`select name from pragma_table_info('${t}')`).all()).results.map((r) => r.name);
}

async function admBrowse(C, t) {
  const cols = await admCols(C, t);
  const sort = cols.includes(C.q("sort")) ? C.q("sort") : "rowid";
  const dir = C.q("dir") === "asc" ? "asc" : "desc";
  const page = Math.max(0, parseInt(C.q("page") || "0", 10) || 0);
  const q = C.q("q").trim().slice(0, 100);
  const where = q ? "where " + cols.filter((c) => !ADM_SECRET.test(c)).map((c) => `cast(${c} as text) like ?1`).join(" or ") : "";
  const bind = q ? ["%" + q + "%"] : [];
  const total = (await C.db.prepare(`select count(*) as n from ${t} ${where}`).bind(...bind).first()).n;
  const rows = (await C.db.prepare(`select rowid as _rowid, * from ${t} ${where} order by ${sort} ${dir} limit ${ADM_PAGE} offset ${page * ADM_PAGE}`).bind(...bind).all()).results;
  const link = (extra) => {
    const p = new URLSearchParams({ sort, dir, q, page: String(page), ...extra });
    for (const [k, v] of [...p]) if (!v || (k === "page" && v === "0")) p.delete(k);
    const s = p.toString();
    return "/admin/t/" + t + (s ? "?" + s : "");
  };
  const head = cols.map((c) => `<a href="${h(u(link({ sort: c, dir: sort === c && dir === "desc" ? "asc" : "desc", page: "0" })))}"${sort === c ? ' class="on"' : ""}>${h(c)}${sort === c ? (dir === "desc" ? " ↓" : " ↑") : ""}</a>`).join(" ");
  const pages = Math.max(1, Math.ceil(total / ADM_PAGE));
  const pager = `<p class="admpager">${page > 0 ? `<a href="${h(u(link({ page: String(page - 1) })))}">← newer</a>` : ""}<span>page ${page + 1} of ${pages}, ${total} rows</span>${page + 1 < pages ? `<a href="${h(u(link({ page: String(page + 1) })))}">older →</a>` : ""}</p>`;
  const body = `<div class="head"><h1>${h(t)}</h1><p class="lede">${total} rows${q ? ` matching “${h(q)}”` : ""}.</p></div>${admNav("/admin/t/" + t)}
<form class="admfind" method="get" action="${h(u("/admin/t/" + t))}"><input type="search" name="q" value="${h(q)}" placeholder="Search every column" aria-label="Search"><input type="hidden" name="sort" value="${h(sort)}"><input type="hidden" name="dir" value="${h(dir)}"><button>Search</button></form>
<p class="admsort small">Sort by: ${head}</p>
${admTable(rows, (r) => "/admin/t/" + t + "/" + r._rowid)}${pager}`;
  return C.page(t + ", Admin", body, { wide: true });
}

async function admRow(C, t, rowid) {
  const r = await C.db.prepare(`select * from ${t} where rowid=?`).bind(rowid).first();
  if (!r) return C.notFound();
  const extra = [];
  if (t === "replays") extra.push(`<a class="btn" href="${h(u("/r/" + r.id))}">Open on the site</a>`, `<a class="btn btn2" href="${h(u("/admin/t/replay_players?q=" + quote(r.id)))}">Players</a>`, `<a class="btn btn2" href="${h(u("/admin/t/comments?q=" + quote(r.id)))}">Comments</a>`);
  if (t === "users") extra.push(`<a class="btn" href="${h(u("/u/" + r.steam_id))}">Profile</a>`, `<a class="btn btn2" href="https://steamcommunity.com/profiles/${h(r.steam_id)}" rel="noopener">Steam</a>`, `<a class="btn btn2" href="${h(u("/admin/t/replays?q=" + quote(r.steam_id)))}">Their uploads</a>`);
  const rows = Object.entries(r).map(([k, v]) => `<tr><th>${h(k)}</th><td>${admCell(k, v, true)}</td></tr>`).join("");
  const body = `<div class="head"><h1>${h(t)} #${rowid}</h1></div>${admNav("/admin/t/" + t)}<p class="admbtns">${extra.join(" ")}</p><table class="adm admrow">${rows}</table>`;
  return C.page(`${t} #${rowid}, Admin`, body, { wide: true });
}

async function admSql(C) {
  const sql = C.q("q").trim().slice(0, 4000);
  let out = "";
  if (sql) {
    const body = sql.replace(/;\s*$/, "");
    if (!/^(select|with)\b/i.test(body) || body.includes(";") || /\b(insert|update|delete|drop|alter|replace|create|attach|detach|pragma|vacuum|reindex)\b/i.test(body)) {
      out = '<p class="flash">Only a single read-only SELECT is allowed here.</p>';
    } else {
      try {
        const t = Date.now();
        const res = await C.db.prepare(body).all();
        const rows = (res.results || []).slice(0, 1000);
        out = `<p class="mute small">${res.results.length} rows in ${Date.now() - t} ms${res.results.length > 1000 ? ", first 1000 shown" : ""}.</p>${admTable(rows, null)}`;
      } catch (e) {
        out = `<p class="flash">${h(String(e.message || e))}</p>`;
      }
    }
  }
  const examples = [
    "select name, count(*) n from replay_players group by name_key order by n desc limit 25",
    "select map, count(*) n, avg(duration)/60 mins from replays group by map order by n desc",
    "select faction, commander, count(*) n, avg(won) wr from replay_players group by faction, commander order by n desc",
  ].map((e) => `<li><a href="${h(u("/admin/sql?q=" + quote(e)))}"><code>${h(e)}</code></a></li>`).join("");
  const body = `<div class="head"><h1>SQL</h1><p class="lede">Read-only queries against the live database. Tables: ${ADM_TABLES.join(", ")}.</p></div>${admNav("/admin/sql")}
<form class="admsql" method="get" action="${h(u("/admin/sql"))}"><textarea name="q" rows="5" spellcheck="false" aria-label="SQL">${h(sql)}</textarea><button type="submit">Run</button></form>
${out}<h2>Examples</h2><ul class="small">${examples}</ul>`;
  return C.page("SQL, Admin", body, { wide: true });
}
