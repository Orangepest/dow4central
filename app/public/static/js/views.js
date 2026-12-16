import {
  FACTIONS, TPS, DOMINION_RATE, pyRound, h, u, quote, mmss, fmtG, fmtComma, display, median, fac, pctHtml, verShort,
  icon, resVal,
} from "./lib.js";
import * as A from "./analysis.js";
import * as K from "./kills.js";
import * as S from "./stats.js";

export function pyFloat(v) {
  if (v === null || v === undefined) return "None";
  return Number.isInteger(v) ? v + ".0" : String(v);
}

function fmtVal(v, short = false) {
  const keys = K.RES.filter((r) => (v[r] || 0) >= 0.5);
  if (!keys.length) return '<span class="mute">0</span>';
  let out = `<span class="rvs">${(short ? keys.slice(0, 2) : keys).map((r) => resVal(v[r], r)).join("")}</span>`;
  if ((v.dominion || 0) >= 0.5 && !short) {
    out += ` <span class="mute small" title="Dominion counted at ${DOMINION_RATE} requisition each so it compares with other factions">≈ ${fmtComma(K.total(v))}</span>`;
  }
  return out;
}

function fmtKd(k, l) {
  if (!l) return k ? "∞" : "–";
  return (k / l).toFixed(2);
}

function fmtRatio(x) {
  if (x === null || x === undefined) return '<span class="mute">–</span>';
  if (x === Infinity) return '<span class="up" title="Killed something and lost nothing">no losses</span>';
  const cls = x >= 1.25 ? "up" : x <= 0.8 ? "down" : "";
  return `<span class="${cls}">${x.toFixed(2)}</span>`;
}

function unitLabel(ident, n = null, pic = false) {
  const name = ident && ident !== "?" ? display(ident) : "Unknown";
  return (pic ? icon(ident, "ic sm") : "") + h(name) + (n ? ` <span class="mute">#${n}</span>` : "");
}

export function tradesParts(meta) {
  const players = meta.players;
  if (!players.length) return null;
  const summ = K.summarize(meta);
  if (!summ) {
    const led = K.ledger(meta);
    const cols = players.map((p) => {
      const rows = led.get(p.slot) || [];
      const body = rows.map(([i, e]) => `<tr><td class="unit">${unitLabel(i, null, true)}</td><td class="num">${e.built}</td><td class="num">${e.lost}</td><td class="num">${fmtComma(e.vb)}</td><td class="num">${fmtComma(e.vl)}</td><td class="num">${
        e.built ? pyRound((100 * Math.max(0, e.built - e.lost)) / e.built) + "%" : '<span class="mute">–</span>'}</td></tr>`).join("");
      return `<div class="tcol ${h(p.faction)}"><h3>${fac(p.faction)}${h(p.name)}</h3>${rows.length
        ? '<div class="scroll"><table class="ledger compact"><thead><tr><th>Unit</th><th class="num">Built</th><th class="num">Lost</th>'
          + '<th class="num" title="Resources spent on squads of this unit">Value built</th><th class="num">Value lost</th><th class="num">Survived</th></tr></thead>'
          + `<tbody>${body}</tbody></table></div>`
        : '<p class="mute">No build events. AI players and spectators send none.</p>'}</div>`;
    });
    return {
      summ: null,
      trades: `<div class="tcols n${cols.length}">${cols.join("")}</div>`
        + '<p class="tip"><b>No kill log in this replay.</b> Replays recorded with Dow4Replays or Dow4Observer 0.5 or newer carry one, with kills, trades and '
        + "squad-by-squad numbers. Watching an older replay through the mod's F10 browser adds the log for the part you watched; upload the file again and this page updates.</p>",
    };
  }
  const cards = [];
  for (const p of players) {
    const sd = summ.sides.get(p.slot);
    if (!sd) continue;
    cards.push(`<div class="tcard ${h(p.faction)}"><h3>${fac(p.faction)}${h(p.name)}</h3>`
      + `<div class="tbig"><div><span class="lbl" title="Models killed ÷ models lost">K/D</span><b class="kd">${fmtKd(sd.k, sd.l)}</b></div></div>`
      + `<dl><div><dt>Killed</dt><dd>${fmtVal(sd.kv)}</dd></div><div><dt>Lost</dt><dd>${fmtVal(sd.lv)}</dd></div>`
      + `<div><dt>Models killed / lost</dt><dd>${sd.k} / ${sd.l}</dd></div>`
      + `<div><dt>Squads wiped / lost</dt><dd>${sd.w} / ${sd.wiped}</dd></div>`
      + `<div><dt>Reinforced</dt><dd>${sd.r} models <span class="sub">${fmtVal(sd.rv, true)}</span></dd></div>`
      + `<div><dt>Buildings destroyed</dt><dd>${sd.st}</dd></div>${sd.ff ? `<div><dt>Friendly kills</dt><dd>${sd.ff}</dd></div>` : ""}</dl></div>`);
  }
  const tables = [];
  for (const p of players) {
    const mine = summ.squads.filter((q) => q.slot === p.slot);
    if (!mine.length) continue;
    const rows = mine.map((q) => {
      const vic = q.victims.slice(0, 8).map(([i, n, v]) => `<span class="chip">${icon(i, "ic xs")}${h(display(i) || "Unknown")} ×${n} ${fmtVal(v, true)}</span>`).join("") || '<span class="mute">nothing</span>';
      const kil = q.killers.slice(0, 6).map(([i, n]) => `<span class="chip">${i.startsWith("unit_") || i.startsWith("bdg_") ? icon(i, "ic xs") + h(display(i)) : h(display(i))} ×${n}</span>`).join("") || '<span class="mute">nothing</span>';
      return `<tr><td class="unit"><details><summary>${unitLabel(q.ident, q.n, true)}</summary><div class="tdet"><p><b>Killed</b>${vic}</p><p><b>Lost models to</b>${kil}</p>${
        q.ff ? `<p class="mute">Also killed ${q.ff} of its own side's models.</p>` : ""}</div></details></td>`
        + `<td class="num">${q.tick >= 0 ? mmss(q.tick / TPS) : '<span class="mute">start</span>'}</td><td class="num">${q.k}${
          (q.w ? ` <span class="mute">+${q.w} wiped</span>` : "") + (q.st ? ` <span class="mute">+${q.st} bldg</span>` : "")}</td>`
        + `<td class="num">${fmtVal(q.kv, true)}</td><td class="num">${q.l}${q.wiped ? ' <span class="down">wiped</span>' : ""}</td>`
        + `<td class="num">${q.r ? `${q.r} <span class="sub">${fmtVal(q.rv, true)}</span>` : '<span class="mute">0</span>'}</td>`
        + `<td class="num">${fmtVal(q.lv, true)}</td><td class="num kd">${fmtKd(q.k, q.l)}</td>`
        + `<td class="num">${q.payback !== null ? `<span class="${q.payback >= 1 ? "up" : ""}">${q.payback.toFixed(1)}×</span>` : '<span class="mute">–</span>'}</td></tr>`;
    });
    tables.push(`<div class="tsq"><h3>${fac(p.faction)}${h(p.name)}</h3><div class="scroll"><table class="ledger compact squads"><thead><tr><th>Squad <span class="mute">(click for details)</span></th>`
      + '<th class="num">Out at</th><th class="num">Models killed</th><th class="num">Value killed</th><th class="num">Models lost</th>'
      + '<th class="num" title="Models this squad brought back by reinforcing, and what that cost">Reinforced</th><th class="num">Value lost</th><th class="num" title="Models killed ÷ models lost">K/D</th>'
      + `<th class="num" title="Value killed ÷ what the squad cost">Paid back</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></div>`);
  }
  const mats = [];
  for (const p of players) {
    const cells = summ.matrix.filter((m) => m[0] === p.slot);
    if (!cells.length) continue;
    const sumBy = (idx, i) => cells.filter((m) => m[idx] === i).reduce((s, m) => s + K.total(m[4]), 0);
    const mineUnits = [...new Set(cells.map((m) => m[1]))].map((i, j) => [i, j]).sort((a, b) => sumBy(1, b[0]) - sumBy(1, a[0]) || a[1] - b[1]).map((x) => x[0]).slice(0, 10);
    const theirs = [...new Set(cells.map((m) => m[2]))].map((i, j) => [i, j]).sort((a, b) => sumBy(2, b[0]) - sumBy(2, a[0]) || a[1] - b[1]).map((x) => x[0]).slice(0, 8);
    const look = new Map(cells.map((m) => [m[1] + "\u0000" + m[2], m]));
    const head = theirs.map((t) => `<th class="num mh" title="${h(display(t))}">${icon(t, "ic md")}<span>${h(display(t))}</span></th>`).join("");
    let body = "";
    for (const i of mineUnits) {
      let tds = "";
      for (const t of theirs) {
        const m = look.get(i + "\u0000" + t);
        tds += `<td class="num">${m ? `${m[3]} <span class="mute">${fmtComma(K.total(m[4]))}</span>` : '<span class="mute">·</span>'}</td>`;
      }
      body += `<tr><td class="unit">${unitLabel(i, null, true)}</td>${tds}</tr>`;
    }
    mats.push(`<div class="tsq"><h3>${fac(p.faction)}${h(p.name)}</h3><div class="scroll"><table class="ledger compact matrix"><thead><tr><th></th>${head}</tr></thead>`
      + `<tbody>${body}</tbody></table></div></div>`);
  }
  const dur = meta.duration || 0;
  let cover = "";
  if (summ.to < dur - 20 || summ.from > 20) {
    cover = `<p class="tip">The kill log covers ${mmss(summ.from)} to ${mmss(summ.to)} of this ${mmss(dur)} match (the part someone watched or played with the mod).</p>`;
  }
  const how = '<details class="how"><summary>How the values are counted</summary><p>A model killed counts as what it costs to reinforce: its share of the squad price × '
    + `${pyRound(K.REINFORCE_PCT.spm * 100)}% for Space Marines, ${pyRound(K.REINFORCE_PCT.ork * 100)}% for Orks and Adeptus Mechanicus; Necrons reanimate for free. `
    + "Wiping a squad adds the rest of its price, because it has to be bought again. K/D = models killed ÷ models lost. Paid back = value killed ÷ the squad's own price.</p></details>";
  return {
    summ,
    trades: `${cover}<div class="tcards n${cards.length}">${cards.join("")}</div>${how}`,
    squads: tables.join(""),
    matrix: mats.length ? `<p class="lede">Rows are each player's units, columns the units they killed. Each cell: models killed, then their value.</p>${mats.join("")}` : "",
  };
}

export function boFill(root, summ) {
  if (!root) return;
  for (const el of root.querySelectorAll(".bss[data-slot]")) {
    const sd = summ ? summ.sides.get(Number(el.dataset.slot)) : null;
    if (!sd) {
      el.innerHTML = '<p class="mute">No kill log in this replay, so no combat numbers.</p>';
      continue;
    }
    const kd = sd.l ? (sd.k / sd.l).toFixed(2) : sd.k ? "no losses" : "–";
    const bled = (r) => `<b class="${r}">${fmtComma(sd.lv[r] || 0)}</b>`;
    const rows = [
      ["Models killed", `<b>${sd.k}</b>`],
      ["Squads wiped", `<b>${sd.w}</b>`],
      ["K/D", `<b class="kd" title="Models killed ÷ models lost (${sd.k} / ${sd.l})">${kd}</b>`],
      ["Models lost", `<b>${sd.l}</b>`],
    ];
    const res = ["req", "power", "dominion"].filter((r) => r !== "dominion" || (sd.lv.dominion || 0) >= 0.5);
    for (const r of res) rows.push([`${r === "req" ? "Requisition" : r === "power" ? "Power" : "Dominion"} bled`, bled(r)]);
    el.innerHTML = `<dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
  }
}

export function rosterFill(root, summ) {
  if (!root || !summ) return;
  const agg = new Map();
  for (const q of summ.squads) {
    const key = q.slot + "|" + (display(q.ident) || q.ident);
    if (!agg.has(key)) agg.set(key, { sq: [], k: 0, l: 0, w: 0, wiped: 0, r: 0, st: 0, kv: K.zero(), lv: K.zero(), rv: K.zero(), cost: 0, vic: new Map(), kil: new Map() });
    const a = agg.get(key);
    a.sq.push(q);
    a.k += q.k; a.l += q.l; a.w += q.w; a.wiped += q.wiped; a.r += q.r; a.st += q.st;
    for (const r of K.RES) { a.kv[r] += q.kv[r]; a.lv[r] += q.lv[r]; a.rv[r] += q.rv[r]; }
    a.cost += K.total(q.cost);
    for (const [i, n, v] of q.victims) { const x = a.vic.get(i) || [0, 0]; x[0] += n; x[1] += K.total(v); a.vic.set(i, x); }
    for (const [i, n] of q.killers) a.kil.set(i, (a.kil.get(i) || 0) + n);
  }
  for (const el of root.querySelectorAll("[data-rk]")) {
    const a = agg.get(el.dataset.rk);
    const out = el.querySelector(".rk"), det = el.querySelector(".rdet");
    if (out) out.innerHTML = a && a.k ? `Killed ${a.k} model${a.k === 1 ? "" : "s"}, worth ${fmtComma(K.total(a.kv))}` : "No kills";
    if (!det) continue;
    if (!a) {
      det.innerHTML = '<p class="mute">No combat recorded for this unit in the kill log.</p>';
      continue;
    }
    const kv = K.total(a.kv), lv = K.total(a.lv);
    const pay = a.cost ? kv / a.cost : null;
    const vic = [...a.vic.entries()].sort((x, y) => y[1][1] - x[1][1]).slice(0, 4);
    const kil = [...a.kil.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
    const notes = [];
    if (pay !== null && pay >= 1) notes.push(`Paid for itself (${pay.toFixed(1)}×)`);
    if (vic.length && vic[0][1][0] >= 3) notes.push(`Most effective against ${display(vic[0][0]) || "unknown"} (${vic[0][1][0]} models)`);
    if (a.w) notes.push(`Wiped ${a.w} squad${a.w === 1 ? "" : "s"}`);
    if (a.l && a.k / a.l >= 2) notes.push(`Strong K/D of ${(a.k / a.l).toFixed(1)}`);
    if (a.wiped) notes.push(`${a.wiped} squad${a.wiped === 1 ? " was" : "s were"} wiped`);
    if (!a.k && a.l) notes.push("Took losses without killing anything");
    const name = (i) => (i.startsWith("unit_") || i.startsWith("bdg_") ? icon(i, "ic xs") : "") + h(display(i) || "Unknown");
    const stat = (l, v, cls = "") => `<div><dt>${l}</dt><dd${cls ? ` class="${cls}"` : ""}>${v}</dd></div>`;
    det.innerHTML = (notes.length ? `<p class="rnotes">${notes.map((n) => `<span>${h(n)}</span>`).join("")}</p>` : "")
      + `<dl class="rstats">${stat("Models killed", a.k)}${stat("Models lost", a.l)}${stat("K/D", fmtKd(a.k, a.l), "kd")}${stat("Squads wiped", a.w)}`
      + `${stat("Value killed", fmtVal(a.kv))}${stat("Value bled", fmtVal(a.lv))}${stat("Reinforced", `${a.r} <span class="sub">${fmtVal(a.rv, true)}</span>`)}`
      + `${stat("Paid back", pay !== null ? `<span class="${pay >= 1 ? "up" : ""}">${pay.toFixed(1)}×</span>` : "–")}</dl>`
      + `<div class="rcols2"><div><h4>Best against</h4>${vic.length ? `<ul>${vic.map(([i, [n, v]]) => `<li>${name(i)}<span>${n} model${n === 1 ? "" : "s"} · ${fmtComma(v)}</span></li>`).join("")}</ul>` : '<p class="mute">Nothing</p>'}</div>`
      + `<div><h4>Lost models to</h4>${kil.length ? `<ul>${kil.map(([i, n]) => `<li>${name(i)}<span>${n} model${n === 1 ? "" : "s"}</span></li>`).join("")}</ul>` : '<p class="mute">Nothing</p>'}</div></div>`
      + (a.sq.length > 1 ? `<h4>Each squad</h4><table class="ledger compact rsq"><thead><tr><th>Squad</th><th class="num">Out at</th><th class="num">Killed</th><th class="num">Lost</th><th class="num">K/D</th><th class="num">Value killed</th></tr></thead><tbody>${
        a.sq.slice().sort((x, y) => x.n - y.n).map((q) => `<tr><td>#${q.n}${q.wiped ? ' <span class="down">wiped</span>' : ""}</td><td class="num">${q.tick >= 0 ? mmss(q.tick / TPS) : "start"}</td><td class="num">${q.k}</td><td class="num">${q.l}</td><td class="num kd">${fmtKd(q.k, q.l)}</td><td class="num">${fmtVal(q.kv, true)}</td></tr>`).join("")}</tbody></table>` : "");
  }
}

export function perfVal(key, v) {
  if (v === null || v === undefined) return '<span class="mute">–</span>';
  if (key === "idle") return mmss(v);
  if (key === "captures_5") return String(Math.trunc(v));
  return fmtG(pyRound(v, 1));
}

function spark(series, top, faction) {
  if (!series || series.length < 2) return '<span class="mute">–</span>';
  top = Math.max(top, 1);
  const n = series.length - 1;
  const pts = series.map((v, i) => `${((120 * i) / n).toFixed(1)},${(26 - (24 * v) / top).toFixed(1)}`).join(" ");
  const peak = Math.max(...series);
  return `<svg class="spark ${h(faction || "none")}" viewBox="0 0 120 28" preserveAspectRatio="none" role="img" aria-label="Orders per minute, peak ${peak}">`
    + `<title>Orders per minute, minute by minute. Peak ${peak}.</title><polyline points="${pts}"/></svg>`;
}

export function perfHtml(meta, rid, rows) {
  const players = meta.players.filter((p) => p.perf);
  if (!players.length || (meta.duration || 0) < 60) return "";
  const base = S.pool(rows, new Set(players.map((p) => rid + "|" + p.slot)));
  const first = Object.values(base)[0];
  const n = first ? first.length : 0;
  const head = players.map((p) => `<th class="num">${fac(p.faction)}${h(p.name)}</th>`).join("");
  const body = [];
  for (const [key, label, direction, help] of S.PERF) {
    const tds = players.map((p) => `<td class="num">${perfVal(key, p.perf[key])}${pctHtml(S.percentile(base[key], p.perf[key], direction))}</td>`).join("");
    const med = median(base[key] || []);
    body.push(`<tr><td><span title="${h(help)}">${h(label)}</span>${med !== null && n >= 3 ? `<span class="sub">site median ${perfVal(key, med)}</span>` : ""}</td>${tds}</tr>`);
  }
  body.push('<tr><td><span title="Attack-move orders as a share of all move and attack-move orders.">Attack-move share</span></td>' + players.map((p) =>
    `<td class="num">${p.perf.amove_pct !== null && p.perf.amove_pct !== undefined ? p.perf.amove_pct + "%" : '<span class="mute">–</span>'}</td>`).join("") + "</tr>");
  body.push("<tr><td>Different abilities used</td>" + players.map((p) => `<td class="num">${p.perf.ability_kinds || 0}</td>`).join("") + "</tr>");
  const top = Math.max(...players.map((p) => Math.max(...(p.perf.series && p.perf.series.length ? p.perf.series : [0]))));
  body.push("<tr><td>Orders per minute over time</td>" + players.map((p) => `<td class="num">${spark(p.perf.series, top, p.faction)}</td>`).join("") + "</tr>");
  const note = n >= 10
    ? `The bar and number after a value is a percentile against ${n} other player-games on the site: 50 is typical, higher is better.`
    : `Percentiles appear once the site has 10 other games of 5 minutes or more to compare with (${n} so far).`;
  return `<p class="lede">Read from the orders each player gave. Hover a metric for what it measures. ${h(note)}</p>`
    + `<div class="scroll"><table class="ledger compact perftab"><thead><tr><th></th>${head}</tr></thead><tbody>${body.join("")}</tbody></table></div>`;
}

function sel(name, cur, options, anyLabel) {
  const o = [`<option value="">${h(anyLabel)}</option>`];
  for (const [val, label] of options) o.push(`<option value="${h(val)}"${val === cur ? " selected" : ""}>${h(label)}</option>`);
  return `<select name="${name}" aria-label="${h(anyLabel)}">${o.join("")}</select>`;
}

function wr(w, l) {
  const n = w + l;
  if (!n) return '<span class="mute">–</span>';
  if (n < S.MIN_SAMPLE) return `<span class="wr mute">${w}–${l}</span>`;
  const pct = (100 * w) / n;
  const cls = pct >= 55 ? "hi" : pct <= 45 ? "lo" : "";
  return `<span class="wr ${cls}">${pyRound(pct)}%<small>${w}–${l}</small></span>`;
}

export function statsBody(games, patch, mode, newest) {
  if (!["", "1v1", "team"].includes(mode)) mode = "";
  const St = S.build(games, patch, mode);
  const facs = Object.keys(FACTIONS);
  const filters = `<form class="filters" method="get" action="${h(u("/stats"))}"><label>Patch${sel("patch", patch, St.versions.map((v) => [v, verShort(v) + (v === newest ? " newest" : "")]), "All patches")}</label>`
    + `<label>Mode${sel("mode", mode, [["1v1", "1v1"], ["team", "Team games"]], "All games")}</label><button type="submit">Filter</button></form>`;
  const head = `<div class="head band a-stats"><span class="artbox"><img class="art" src="/static/img/ladder-hero.webp" alt="" width="1100" height="541"></span><h1>Dawn of War 4 stats</h1><p class="lede">From ${St.games} game${St.games === 1 ? "" : "s"}, ${St.known} with a recorded result${
    St.avg_len ? ", median length " + mmss(St.avg_len) : ""}. Win rates need ${S.MIN_SAMPLE} or more results `
    + `before they show as a percentage; below that you see wins–losses.</p><a class="btn" href="${h(u("/upload"))}">Upload replays</a></div>`;
  if (!St.games) return `<div class="stats">${head}${filters}<p class="empty">No games match.</p></div>`;
  let picks = 0;
  for (const f of St.factions.values()) picks += f.picks;
  picks = picks || 1;
  const cards = [];
  for (const code of facs) {
    const f = St.factions.get(code);
    if (!f) continue;
    const n = f.w + f.l;
    const big = n >= S.MIN_SAMPLE ? pyRound((100 * f.w) / n) + "%" : n ? `${f.w}–${f.l}` : "–";
    cards.push(`<div class="fstat"><div class="fname">${fac(code, true)}</div><div class="big">${h(big)}</div><div class="wl">${
      n >= S.MIN_SAMPLE ? `win rate, ${f.w}–${f.l}` : n ? "wins–losses" : "no results yet"} · picked ${pyRound((100 * f.picks) / picks)}% · ${
      f.opm.length ? fmtG(pyRound(median(f.opm), 1)) : "–"} orders/min</div></div>`);
  }
  const fsec = `<section><h2>Factions</h2><div class="fstats">${cards.join("")}</div></section>`;
  const present = facs.filter((c) => St.factions.has(c));
  const mrows = present.map((a) => {
    const tds = present.map((b) => {
      const cell = St.matchups.get(a + "|" + b);
      if (a === b) return `<td class="num self">${cell ? "mirror, " + Math.floor((cell[0] + cell[1]) / 2) : "–"}</td>`;
      return `<td class="num">${cell ? wr(cell[0], cell[1]) : '<span class="mute">–</span>'}</td>`;
    });
    return `<tr><th>${fac(a, true)}</th>${tds.join("")}</tr>`;
  });
  const msec = "<section><h2>Matchups</h2><p class=\"lede\">1v1 games with a result. Read across: the row faction's win rate against the column faction.</p>"
    + `<div class="scroll"><table class="ledger compact mgrid"><thead><tr><th></th>${present.map((b) => `<th class="num">${fac(b, true)}</th>`).join("")}</tr></thead><tbody>${mrows.join("")}</tbody></table></div></section>`;
  const maprows = [...St.maps.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1].games - a[0][1].games || a[1] - b[1]).map(([[name, m]]) =>
    `<tr><td class="map"><a href="${h(u("/?map=" + quote(name)))}">${h(name)}</a></td><td class="num">${m.games}</td><td class="num">${mmss(median(m.lens))}</td>${
      present.map((c) => `<td class="num">${wr(...(m.fac.get(c) || [0, 0]))}</td>`).join("")}</tr>`);
  const mapsec = `<section><h2>Maps</h2><div class="scroll"><table class="ledger compact"><thead><tr><th>Map</th><th class="num">Games</th>`
    + `<th class="num">Median length</th>${present.map((c) => `<th class="num">${fac(c, true)}</th>`).join("")}</tr></thead><tbody>${maprows.join("")}</tbody></table></div></section>`;
  const ocols = [];
  for (const code of present) {
    const om = St.openings.get(code);
    const ops = om ? [...om.values()].map((o, i) => [o, i]).sort((a, b) => b[0].games - a[0].games || (b[0].w - b[0].l) - (a[0].w - a[0].l) || a[1] - b[1]).map((x) => x[0]).slice(0, 8) : [];
    if (!ops.length) continue;
    const rows = ops.map((o) => `<tr><td class="opening"><a href="${h(u("/r/" + o.rid))}">${o.op.map((x) => h(x)).join("<i>→</i>")}</a></td><td class="num">${o.games}</td><td class="num">${wr(o.w, o.l)}</td></tr>`).join("");
    ocols.push(`<div class="scol ${h(code)}"><h3>${fac(code)}${h(FACTIONS[code])}</h3><div class="scroll"><table class="ledger compact"><thead><tr><th>First three squads</th>`
      + `<th class="num">Games</th><th class="num">Won</th></tr></thead><tbody>${rows}</tbody></table></div></div>`);
  }
  const osec = ocols.length ? `<section><h2>Openings</h2><p class="lede">Grouped by the first three squads each player built. The link opens one game that used it.</p><div class="scols">${ocols.join("")}</div></section>` : "";
  const ucols = [];
  for (const code of present) {
    const us = St.units.get(code) || new Map();
    let built = 0;
    for (const x of us.values()) built += x.built;
    built = built || 1;
    const top = [...us.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1].built - a[0][1].built || a[1] - b[1]).map((x) => x[0]).slice(0, 12);
    if (!top.length) continue;
    const rows = top.map(([name, x]) => `<tr><td>${h(name)}</td><td class="num">${pyRound((100 * x.built) / built)}%</td><td class="num">${x.games}</td><td class="num">${
      x.built ? pyRound((100 * (x.built - x.lost)) / x.built) + "%" : "–"}</td><td class="num">${wr(x.w, x.l)}</td></tr>`).join("");
    ucols.push(`<div class="scol ${h(code)}"><h3>${fac(code)}${h(FACTIONS[code])}</h3><div class="scroll"><table class="ledger compact"><thead><tr><th>Unit</th>`
      + '<th class="num" title="Share of all squads this faction built">Share</th><th class="num" title="Games it was built in">Games</th>'
      + '<th class="num" title="Squads that were not wiped out">Survived</th><th class="num" title="Win rate of games where it was built">Won</th></tr></thead>'
      + `<tbody>${rows}</tbody></table></div></div>`);
  }
  const usec = ucols.length ? `<section><h2>Units</h2><p class="lede">Squads built in games of 5 minutes or more.</p><div class="scols">${ucols.join("")}</div></section>` : "";
  const fmtT = (v, t) => (v === null || v === undefined ? '<span class="mute">–</span>' : t ? A.mmss(v) : fmtG(pyRound(v, 1)));
  const trow = [];
  const labels = [...A.TIMINGS.map(([k, l]) => [k, l, true]), ["squads_10", "Squads by 10:00", false], ["research_10", "Research by 10:00", false]];
  for (const [k, l, t] of labels) {
    trow.push(`<tr><td>${h(l)}</td>${present.map((c) => `<td class="num">${fmtT(median(((St.timing.get(c) || {})[k]) || []), t)}</td>`).join("")}</tr>`);
  }
  for (const [k, l, , help] of S.PERF) {
    trow.push(`<tr><td><span title="${h(help)}">${h(l)}</span></td>${present.map((c) => `<td class="num">${perfVal(k, median(((St.perf.get(c) || {})[k]) || []))}</td>`).join("")}</tr>`);
  }
  const tsec = '<section><h2>Timings and play by faction</h2><p class="lede">Medians per player-game, games of 5 minutes or more.</p>'
    + `<div class="scroll"><table class="ledger compact perftab"><thead><tr><th></th>${present.map((c) => `<th class="num">${fac(c, true)}</th>`).join("")}</tr></thead><tbody>${trow.join("")}</tbody></table></div></section>`;
  return `<div class="stats">${head}${filters}${fsec}${msec}${osec}${usec}${tsec}${mapsec}</div>`;
}

export function profileBody(games, cfg, f) {
  const keys = new Set(cfg.keys);
  const allst = A.allStats(games);
  const nk = (s) => (s || "").trim().toLowerCase().replace(/\s+/g, " ");
  const mineAll = allst.filter((g) => keys.has(nk(g.name))).map((g, i) => [g, i]).sort((a, b) => -(a[0].played || 0) + (b[0].played || 0) || a[1] - b[1]).map((x) => x[0]);
  const bench = A.benchmarks(allst, new Set(mineAll.map((g) => g.rid + "|" + g.slot)));
  const facs = new Map();
  for (const g of mineAll) facs.set(g.faction, (facs.get(g.faction) || 0) + 1);
  const mine = mineAll.filter((g) => !f || g.faction === f);
  const active = mine.filter((g) => g.active);
  const won = mine.filter((g) => g.won === true).length;
  const lost = mine.filter((g) => g.won === false).length;
  let mainFac = f;
  if (!mainFac) {
    let best = -1;
    for (const [k, v] of facs) if (v > best) { best = v; mainFac = k; }
    mainFac = mainFac || "";
  }
  const tabs = [`<a href="?"${!f ? ' aria-current="page"' : ""}>All factions <span>${mineAll.length}</span></a>`];
  for (const [code, n] of [...facs.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1]).map((x) => x[0])) {
    tabs.push(`<a href="?f=${h(code)}"${f === code ? ' aria-current="page"' : ""}>${fac(code)}${h(FACTIONS[code] || code)} <span>${n}</span></a>`);
  }
  const av = cfg.avatar ? `<img class="av" src="${h(cfg.avatar)}" alt="" width="64" height="64">` : "";
  const unknown = mine.length - won - lost;
  const lede = `${mine.length} game${mine.length === 1 ? "" : "s"}, ${won} won, ${lost} lost${unknown ? `, ${unknown} without a recorded result` : ""}.`;
  const head = (cfg.nohead ? "" : `<div class="phead">${av || cfg.icon || ""}<div><h1>${h(cfg.title)}</h1><p class="lede">${h(lede)}</p>${cfg.extra}</div></div>`)
    + (cfg.after || "") + (cfg.card || "") + `<h2 class="dive">Coaching${f ? `, ${h(FACTIONS[f] || f)}` : ""}</h2><nav class="tabs">${tabs.join("")}</nav>`;
  if (!active.length) {
    return head + '<p class="empty">No full games to analyse yet. A game counts once it lasts 5 minutes and has build events for this player.</p>';
  }
  const fs = A.findings(mine, bench);
  const work = fs.filter((x) => x.kind === "issue" || x.kind === "note");
  const good = fs.filter((x) => x.kind === "strength");
  const flist = (items, empty) => {
    if (!items.length) return `<p class="mute">${h(empty)}</p>`;
    return `<ol class="findings">${items.map((x) => {
      const ev = x.evidence.map((e) => `<li><a href="${h(u(`/r/${e.rid}#t=${e.t || 0}`))}">${h(e.map)}, ${h(e.label)}</a></li>`).join("");
      return `<li class="finding ${h(x.kind)}"><h3>${h(x.title)}</h3><p>${h(x.detail)}</p>${ev ? `<ul class="ev">${ev}</ul>` : ""}</li>`;
    }).join("")}</ol>`;
  };
  const few = active.length < 5;
  const caveat = "";
  const wait = `<p class="caveat">Tips appear after 5 full games${f ? " with this faction" : ""}. ${active.length} so far, so ${5 - active.length} more to go. The numbers below already count every game.</p>`;
  const plot = A.plotData(mine, bench, mainFac);
  plot.base = u("/r/");
  const hasBench = plot.metrics.some((m) => m.bench);
  const plotfig = `<figure class="timings"><figcaption><span>Opening timings, ${h(FACTIONS[mainFac] || mainFac)}</span><span class="hint">${
    hasBench ? "Each dot is one of your games; click it to open the replay." : "Other players' ranges appear once there are 3 of their games with this faction."}</span></figcaption>`
    + '<div class="fig short" id="timingfig"></div><div class="legend"><span><i class="k band"></i>middle half of other players\' games</span>'
    + `<span><i class="k med"></i>their median</span><span><i class="k dot ${h(mainFac)}"></i>your games</span></div>`
    + `<script type="application/json" id="timingdata">${JSON.stringify(plot).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026")}</script></figure>`;
  const rows = A.summary(mine, bench);
  const fmt = (v, t) => (v === null || v === undefined ? '<span class="mute">n/a</span>' : t ? A.mmss(v) : fmtG(pyRound(v, 2)));
  const trows = rows.map((r) => `<tr><td>${h(r.label)}</td><td class="num">${fmt(r.you, r.time)}</td><td class="num">${fmt(r.typical, r.time)}</td><td class="num mute">${r.n || ""}</td></tr>`).join("");
  const table = '<div class="scroll"><table class="ledger compact"><thead><tr><th>Median per game</th><th class="num">You</th>'
    + '<th class="num">Typical</th><th class="num" title="Other players\' games behind the typical value">Games</th></tr></thead>'
    + `<tbody>${trows}</tbody></table></div><p class="mute small">Typical is the median of other players' games with the same faction.</p>`;
  const comp = new Map(), kinds = new Map();
  for (const g of active) {
    for (const [name, c] of g.comp) comp.set(name, (comp.get(name) || 0) + c);
    for (const k in g.kinds) kinds.set(k, (kinds.get(k) || 0) + g.kinds[k]);
  }
  let total = 0;
  for (const v of comp.values()) total += v;
  total = total || 1;
  const maxComp = Math.max(...comp.values());
  const bars = [...comp.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1]).map((x) => x[0]).slice(0, 8).map(([name, c]) =>
    `<li><span class="lbl">${h(name)}</span><svg class="meter" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">`
    + `<rect class="trk" width="100" height="10"/><rect class="fil ${h(f ? mainFac : "all")}" width="${Math.max(1, pyRound((100 * c) / maxComp))}" height="10"/></svg><span class="num">${pyRound((100 * c) / total)}%</span></li>`).join("");
  let kvTotal = 0;
  for (const v of kinds.values()) kvTotal += v;
  kvTotal = kvTotal || 1;
  const mix = [...kinds.entries()].map((e, i) => [e, i]).sort((a, b) => b[0][1] - a[0][1] || a[1] - b[1]).map((x) => x[0]).map(([k, v]) => `${k} ${pyRound((100 * v) / kvTotal)}%`).join(", ");
  const army = `<section><h2>What you build</h2><ul class="bars">${bars}</ul><p class="mute small">Share of squads built${f ? "" : " across all factions"}. By resources: ${h(mix)}.</p></section>`;
  const hist = mine.map((g) => {
    const res = g.won === true ? "Won" : g.won === false ? "Lost" : '<span class="mute">?</span>';
    const opp = g.opponents.map((o) => `${fac(o.faction)}${h(o.name)}`).join(" &amp; ") || '<span class="mute">?</span>';
    return `<tr><td class="map"><a href="${h(u("/r/" + g.rid))}">${h(g.map)}</a></td><td>${fac(g.faction)}${h(g.name)}</td><td class="players">${opp}</td><td>${res}</td><td class="num">${mmss(g.duration)}</td>`
      + `<td class="num">${fmt(g.third_squad, true)}</td><td class="num">${pyFloat(g.opm)}</td><td class="num">${g.squads} / ${g.lost}</td><td class="num">${
        g.trade !== null ? g.trade.toFixed(2) : '<span class="mute">n/a</span>'}</td><td class="num">${g.active ? g.stalls.length : '<span class="mute">n/a</span>'}</td></tr>`;
  }).join("");
  const history = '<section><h2>Game by game</h2><div class="scroll"><table class="ledger"><thead><tr><th>Map</th><th>As</th><th>Against</th>'
    + '<th>Result</th><th class="num">Length</th><th class="num">3rd squad</th><th class="num">Orders/min</th>'
    + `<th class="num">Built / lost</th><th class="num">Trade</th><th class="num">Gaps</th></tr></thead><tbody>${hist}</tbody></table></div>`
    + "<p class=\"mute small\">Trade is enemy army value lost per 1 of yours, shown only when both sides' events are complete. "
    + "A squad counts as lost when it is wiped out.</p></section>";
  const prow = S.perfRows(games);
  const keyset = new Set(mineAll.map((g) => g.rid + "|" + g.slot));
  const mperf = prow.filter((x) => keyset.has(x.rid + "|" + x.slot) && (!f || x.faction === f));
  let perfsec = "";
  if (mperf.length) {
    const base = S.pool(prow, keyset);
    const nb = (base.eopm || []).length;
    const look = Object.fromEntries(S.PERF.map(([k, l, d, hp]) => [k, [l, d, hp]]));
    const cards = S.AREAS.map(([area, ks]) => {
      const items = ks.map((k) => {
        const [l, d, hp] = look[k];
        const you = median(mperf.map((x) => (x.perf[k] === undefined ? null : x.perf[k])));
        const med = median(base[k] || []);
        return `<div><dt title="${h(hp)}">${h(l)}</dt><dd>${perfVal(k, you)}${pctHtml(S.percentile(base[k], you, d))}</dd>${
          med !== null && nb >= 3 ? `<span class="sub">site median ${perfVal(k, med)}</span>` : ""}</div>`;
      }).join("");
      return `<div class="area"><h3>${h(area)}</h3><dl>${items}</dl></div>`;
    }).join("");
    perfsec = `<section class="perf"><h2>Performance</h2><p class="lede">Your median over ${mperf.length} game${mperf.length === 1 ? "" : "s"}, read from the orders you gave. ${h(
      nb >= 10 ? `The bar and number are a percentile against ${nb} games by other players: 50 is typical, higher is better.`
        : `Percentiles appear once there are 10 games by other players to compare with (${nb} so far).`)}</p><div class="areas">${cards}</div></section>`;
  }
  return `${head}<div class="pgrid"><section class="work"><h2>What to work on</h2>${few ? wait : caveat + flist(work, "Nothing stands out yet.")}</section>`
    + `<div class="pside">${plotfig}<section><h2>What's working</h2>${few ? '<p class="mute">Also after 5 games.</p>' : flist(good, "Nothing stands out yet.")}</section></div></div>${perfsec}`
    + `<div class="pgrid2"><section><h2>You against typical</h2>${table}</section>${army}</div>${history}`;
}
