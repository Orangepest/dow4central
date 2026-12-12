import { FACTIONS, h, u, nameKey, fac, mmss, ago, median, commanderName, unitInfo } from "./lib.js";
import * as A from "./analysis.js";
import * as S from "./stats.js";

const TRAITS = [
  ["eopm", "Hands", "Calm", "Fast", "Fast hands", "Methodical", "Gives more distinct orders per minute than {p}% of games on the site.", "Gives fewer orders per minute than {q}% of games on the site."],
  ["units_pm", "Army control", "A few squads", "Whole army", "Moves the whole army", "Focused on a few squads", "Orders more different squads each minute than {p}% of games.", "Orders fewer different squads each minute than {q}% of games."],
  ["areas_pm", "Map spread", "Compact", "Everywhere", "All over the map", "Tight and compact", "Sends squads to more places each minute than {p}% of games.", "Keeps squads in fewer places each minute than {q}% of games."],
  ["captures_5", "Opening", "Patient", "Point grab", "Early point grabber", "Patient opener", "Gives more capture orders in the first 5 minutes than {p}% of games.", "Gives fewer capture orders in the first 5 minutes than {q}% of games."],
  ["squads_10", "Army size", "Elite", "Mass", "Mass army", "Small elite army", "Builds more squads by 10:00 than {p}% of games with the same faction.", "Builds fewer squads by 10:00 than {q}% of games with the same faction."],
  ["research_10", "Tech", "Units first", "Tech first", "Tech first", "Units over upgrades", "Researches more by 10:00 than {p}% of games with the same faction.", "Researches less by 10:00 than {q}% of games with the same faction."],
  ["vehicles", "Army type", "Infantry", "Vehicles", "Vehicle heavy", "Infantry heavy", "Spends more on vehicles than {p}% of games with the same faction.", "Spends more on infantry than {q}% of games with the same faction."],
  ["abilities_10", "Abilities", "Few", "Many", "Ability heavy", "Few abilities", "Uses more abilities than {p}% of games.", "Uses fewer abilities than {q}% of games."],
  ["loss_rate", "Risk", "Keeps squads", "Trades freely", "Trades squads freely", "Keeps squads alive", "Loses a bigger share of what it builds than {p}% of games.", "Keeps a bigger share of what it builds alive than {q}% of games."],
];
const FACTION_POOL = new Set(["squads_10", "research_10", "vehicles"]);
const MIN_POOL = 8;

function traitValues(st, pf) {
  const val = st.built_value || 0;
  return {
    eopm: pf ? pf.eopm : null, units_pm: pf ? pf.units_pm : null, areas_pm: pf ? pf.areas_pm : null,
    captures_5: pf ? pf.captures_5 : null, abilities_10: pf ? pf.abilities_10 : null,
    squads_10: st.squads_10, research_10: st.research_10,
    vehicles: val >= 600 ? (st.kinds.vehicle || 0) / val : null,
    loss_rate: st.squads >= 6 ? st.lost / st.squads : null,
  };
}

function pct(values, x) {
  if (x === null || x === undefined || values.length < MIN_POOL) return null;
  let below = 0, same = 0;
  for (const v of values) {
    if (v < x) below++;
    else if (v === x) same++;
  }
  return (100 * (below + same / 2)) / values.length;
}

function wl(w, l) {
  return w + l ? `<span class="w">${w}</span>–<span class="l">${l}</span>` : '<span class="mute" title="No recorded results">–</span>';
}

function rate(w, l) {
  return w + l >= 3 ? `${Math.round((100 * w) / (w + l))}%` : "";
}

function spark(vals) {
  if (vals.length < 2) return "";
  const W = 220, H = 44, max = Math.max(...vals) * 1.1 || 1;
  const x = (i) => (i * W) / (vals.length - 1), y = (v) => H - (v / max) * H;
  const med = median(vals);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="-3 -3 ${W + 6} ${H + 6}" preserveAspectRatio="none" aria-hidden="true"><line class="med" x1="0" x2="${W}" y1="${y(med).toFixed(1)}" y2="${y(med).toFixed(1)}"/>`
    + `<polyline points="${pts}"/>${vals.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="2.6"/>`).join("")}</svg>`;
}

function tally(map, key, won) {
  const t = map.get(key) || { n: 0, w: 0, l: 0 };
  t.n++;
  if (won === true) t.w++;
  else if (won === false) t.l++;
  map.set(key, t);
  return t;
}

export function playerCardHtml(games, keys) {
  const mine = new Set(keys);
  const rows = [];
  for (const g of games) {
    const me = g.meta.players.find((p) => mine.has(nameKey(p.name)));
    if (me) rows.push({ g, me, them: g.meta.players.filter((p) => p.team !== me.team) });
  }
  if (!rows.length) return "";
  rows.sort((a, b) => b.g.played - a.g.played);
  const n = rows.length;
  const w = rows.filter((r) => r.me.won === true).length, l = rows.filter((r) => r.me.won === false).length;

  const others = { all: {}, fac: {} };
  const mineVals = [];
  const pfOf = new Map();
  for (const g of games) for (const p of g.meta.players) if (p.perf && (p.orders || 0) >= 30 && g.duration >= 300) pfOf.set(g.id + "|" + p.slot, p.perf);
  for (const st of A.allStats(games)) {
    if (!st.active) continue;
    const tv = traitValues(st, pfOf.get(st.rid + "|" + st.slot));
    const isMine = mine.has(nameKey(st.name));
    if (isMine) {
      mineVals.push({ faction: st.faction, tv });
      continue;
    }
    for (const k in tv) {
      if (tv[k] === null || tv[k] === undefined) continue;
      (others.all[k] = others.all[k] || []).push(tv[k]);
      const fk = st.faction + "|" + k;
      (others.fac[fk] = others.fac[fk] || []).push(tv[k]);
    }
  }
  const traits = TRAITS.map(([k, label, lo, hi, tagHi, tagLo, sHi, sLo]) => {
    const ps = [];
    for (const m of mineVals) {
      const pool = FACTION_POOL.has(k) ? others.fac[m.faction + "|" + k] || [] : others.all[k] || [];
      const p = pct(pool, m.tv[k]);
      if (p !== null) ps.push(p);
    }
    const p = ps.length ? median(ps) : null;
    return { k, label, lo, hi, tagHi, tagLo, sHi, sLo, p, n: ps.length };
  });
  const known = traits.filter((t) => t.p !== null);
  const tags = known.filter((t) => t.n >= 2 && Math.abs(t.p - 50) >= 18).sort((a, b) => Math.abs(b.p - 50) - Math.abs(a.p - 50)).slice(0, 4).map((t) => {
    const hiSide = t.p >= 50;
    const p = Math.round(hiSide ? t.p : 100 - t.p);
    return `<li><b>${h(hiSide ? t.tagHi : t.tagLo)}</b><span>${h((hiSide ? t.sHi : t.sLo).replace("{p}", p).replace("{q}", p))}</span></li>`;
  }).join("");
  const sliders = traits.map((t) => `<li${t.p === null ? ' class="na"' : ""}><span class="tl">${h(t.label)}</span><span class="lo">${h(t.lo)}</span>`
    + `<span class="track" title="${t.p === null ? "Needs more games on the site to compare" : `${Math.round(t.p)} of 100, from ${t.n} game${t.n === 1 ? "" : "s"}`}"><svg aria-hidden="true"><rect class="trk" x="0" y="3" width="100%" height="8" rx="4"/><line x1="50%" x2="50%" y1="0" y2="14"/>${t.p === null ? "" : `<circle cx="${Math.min(98, Math.max(2, t.p)).toFixed(1)}%" cy="7" r="6.5"/>`}</svg></span><span class="hi">${h(t.hi)}</span></li>`).join("");
  const styleSec = `<section class="style"><h2>Playstyle</h2>${tags ? `<ul class="tags">${tags}</ul>` : `<p class="mute">${
    known.length ? "No strong leanings yet: you sit close to the middle on everything below, or there are fewer than 2 games behind each." : `Appears once the site has ${MIN_POOL} games by other players to compare with.`}</p>`}`
    + `<ul class="sliders">${sliders}</ul><p class="mute small">Each dot is your median against other players' games on the site; the middle line is typical. Army size, tech and army type compare with the same faction only.</p></section>`;

  const opm = rows.slice().reverse().map((r) => r.me.opm).filter((x) => x >= 5);
  const eopm = rows.map((r) => r.me.perf && r.me.perf.eopm).filter((x) => x > 0);
  const apmMed = median(opm), eMed = median(eopm), best = opm.length ? Math.max(...opm) : null;
  const avgLen = rows.reduce((t, r) => t + (r.g.duration || 0), 0) / n;
  const tile = (k, v, sub, title = "") => `<div class="otile"${title ? ` title="${h(title)}"` : ""}><span class="k">${h(k)}</span><b>${v}</b>${sub ? `<span class="s">${sub}</span>` : ""}</div>`;
  const tiles = tile("Games", n, `last ${h(ago(rows[0].g.played))}`)
    + tile("Record", wl(w, l), n - w - l ? `${n - w - l} without a result` : "")
    + tile("Win rate", w + l >= 5 ? `${Math.round((100 * w) / (w + l))}%` : "–", w + l >= 5 ? `from ${w + l} results` : "after 5 results")
    + tile("APM", apmMed !== null ? apmMed.toFixed(0) : "–", best !== null ? `best ${best.toFixed(0)}${eMed !== null ? ` · effective ${eMed.toFixed(0)}` : ""}` : "", "Orders per minute, median of your games. Effective leaves out the same order repeated within a second.")
    + tile("Average length", mmss(avgLen), "");
  const apmSec = opm.length >= 2 ? `<div class="apm"><span class="k">APM, game by game</span>${spark(opm)}<span class="s">oldest to newest, line is your median</span></div>` : "";

  const cmd = new Map();
  for (const r of rows) {
    const key = r.me.faction + "|" + (r.me.commander || "");
    const t = tally(cmd, key, r.me.won);
    t.len = (t.len || 0) + r.g.duration;
  }
  const cmdRows = [...cmd].sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([key, t]) => {
    const [f, c] = key.split("|");
    const name = c ? commanderName(c) : "Unknown commander";
    return `<li>${fac(f)}<span class="nm"><b>${h(name)}</b><span class="mute">${h(FACTIONS[f] || f)}</span></span><svg class="cbar" aria-hidden="true"><rect class="trk" width="100%" height="6"/><rect class="fil" width="${Math.max(3, Math.round((100 * t.n) / n))}%" height="6"/></svg>`
      + `<span class="num">${t.n}</span><span class="rec">${wl(t.w, t.l)}</span><span class="rt mute">${rate(t.w, t.l)}</span></li>`;
  }).join("");
  const cmdSec = `<section><h2>Favourite commanders</h2><ul class="clist">${cmdRows}</ul></section>`;

  const opens = new Map();
  for (const r of rows) {
    const op = S.opening(r.me, 3);
    if (!op) continue;
    tally(opens, r.me.faction + "|" + op.join(" → "), r.me.won);
  }
  const openRows = [...opens].sort((a, b) => b[1].n - a[1].n).slice(0, 5).map(([key, t]) => {
    const i = key.indexOf("|");
    return `<li>${fac(key.slice(0, i))}<span class="op">${h(key.slice(i + 1))}</span><span class="num">${t.n}×</span><span class="rec">${wl(t.w, t.l)}</span></li>`;
  }).join("");
  const openSec = `<section><h2>Go-to openings</h2>${openRows ? `<ul class="olist">${openRows}</ul><p class="mute small">Your first three squads.</p>` : '<p class="mute">Needs games with 3 squads built.</p>'}</section>`;

  const vs = new Map(), maps = new Map();
  for (const r of rows) {
    for (const f of new Set(r.them.map((p) => p.faction))) tally(vs, f, r.me.won);
    tally(maps, r.g.map, r.me.won);
  }
  const recList = (m, label) => [...m].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, 8).map(([k, t]) =>
    `<li>${label(k)}<span class="mute"> ${t.n}</span><span class="rec">${wl(t.w, t.l)}</span></li>`).join("");
  const vsSec = `<section><h2>Against each faction</h2><ul class="ofac">${recList(vs, (f) => `${fac(f)}${h(FACTIONS[f] || f)}`)}</ul></section>`;
  const mapSec = `<section><h2>Maps</h2><ul class="ofac">${recList(maps, (m) => h(m))}</ul></section>`;

  const recent = rows.slice(0, 5).map(({ g, me, them }) => {
    const res = me.won === true ? '<span class="w">Won</span>' : me.won === false ? '<span class="l">Lost</span>' : '<span class="mute">–</span>';
    const opp = them.map((p) => `${fac(p.faction)}${h(p.name)}`).join(", ") || "AI";
    return `<li><a class="om" href="${h(u("/r/" + g.id))}">${h(g.map)}</a><span class="ov">${fac(me.faction)}vs ${opp}</span><span class="ot mute" title="${h(ago(g.played))}">${mmss(g.duration)}${me.opm >= 5 ? " · " + me.opm.toFixed(0) + " APM" : ""}</span><span class="or">${res}</span></li>`;
  }).join("");

  return `<section class="ovr"><div class="otiles">${tiles}</div>${apmSec}</section>`
    + `<div class="cardgrid">${styleSec}<div class="cside">${cmdSec}${openSec}</div></div>`
    + `<div class="cgrid3">${vsSec}${mapSec}<section><h2>Recent games</h2><ul class="orecent">${recent}</ul></section></div>`;
}
