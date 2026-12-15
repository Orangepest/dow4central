{
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const NS = "http://www.w3.org/2000/svg";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

for (const t of $$("time[datetime]")) {
  const d = new Date(t.getAttribute("datetime"));
  if (isNaN(d)) continue;
  const full = d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  t.title = full;
  if (t.closest(".facts")) t.textContent = full;
}

const root = document.documentElement;
const spoilBtn = $("[data-spoil]");
const spoilLabel = () => { if (spoilBtn) spoilBtn.textContent = root.classList.contains("nospoil") ? "Show results" : "Hide results"; };
if (spoilBtn) {
  spoilBtn.hidden = false;
  spoilLabel();
  spoilBtn.addEventListener("click", () => {
    const hide = !root.classList.contains("nospoil");
    root.classList.toggle("nospoil", hide);
    root.classList.toggle("revealed", false);
    try { localStorage.setItem("dr_spoil", hide ? "1" : "0"); } catch (e) {}
    spoilLabel();
  });
}
document.addEventListener("click", e => {
  if (root.classList.contains("nospoil") && !root.classList.contains("revealed") && e.target.closest(".spoil")) {
    e.preventDefault();
    root.classList.add("revealed");
  }
});

for (const f of $$("form[data-confirm]")) f.addEventListener("submit", e => { if (!confirm(f.dataset.confirm)) e.preventDefault(); });

const tpl = $("#replyform");
for (const a of $$("a[data-reply]")) a.addEventListener("click", e => {
  if (!tpl) return;
  e.preventDefault();
  const id = a.dataset.reply, c = document.getElementById("c" + id);
  let box = $(":scope > .replies", c);
  if (box && $(":scope > form", box)) { $("textarea", box).focus(); return; }
  if (!box) { box = document.createElement("div"); box.className = "replies"; c.append(box); }
  const node = tpl.content.cloneNode(true), form = $("form", node);
  const hid = document.createElement("input");
  hid.type = "hidden"; hid.name = "parent"; hid.value = id;
  form.prepend(hid);
  const ta = $("textarea", form), lb = $("label", form);
  ta.id = "reply" + id; ta.rows = 2; ta.placeholder = "Reply"; lb.htmlFor = ta.id;
  $("button[type=submit]", form).textContent = "Reply";
  box.append(node);
  ta.focus();
});

const fig = $("#tapefig"), dataEl = $("#tapedata");
if (fig && dataEl) {
  const D = JSON.parse(dataEl.textContent);
  const dur = Math.max(D.duration, 30);
  const P = D.players.map(p => {
    let v = 0, n = 0;
    const steps = [[0, 0, 0]];
    const ev = p.events.slice().sort((a, b) => a[0] - b[0]);
    for (const [t, k, , val] of ev) {
      if (k === "unit") { v += val || 0; n++; }
      else if (k === "lost") { v = Math.max(0, v - (val || 0)); n = Math.max(0, n - 1); }
      else continue;
      steps.push([t, v, n]);
    }
    steps.push([dur, v, n]);
    return { ...p, ev, steps, peak: Math.max(...steps.map(s => s[1])) };
  });
  const teams = [...new Set(P.map(p => p.team))];
  const used = new Map();
  for (const p of P) {
    const ti = Math.max(0, teams.indexOf(p.team));
    const k = used.get(ti) || 0;
    used.set(ti, k + 1);
    p.col = `pc${Math.min(ti, 2)}${Math.min(k, 2)}`;
  }
  if (fig.previousElementSibling && !fig.previousElementSibling.classList.contains("plegend")) {
    fig.insertAdjacentHTML("beforebegin", `<div class="plegend">${teams.map(t => P.filter(p => p.team === t).map(p => `<span class="${p.col}"><i></i>${esc(p.name)}</span>`).join("")).join('<em class="vs">vs</em>')}</div>`);
  }
  const at = (p, t) => { let v = [0, 0]; for (const s of p.steps) { if (s[0] > t) break; v = [s[1], s[2]]; } return v; };
  const kfmt = v => v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace(/\.0$/, "") + "k" : String(Math.round(v));
  const cfmt = v => Math.round(v).toLocaleString("en-US");
  let mark = null, cursor = null, G = null;

  const draw = () => {
    const W = fig.clientWidth, H = fig.clientHeight;
    const longest = Math.max(...P.map(p => p.name.length), 3);
    const roomy = W >= 560;
    const laneH = 22, gap = 6, ml = roomy ? Math.min(130, Math.max(40, longest * 7.6 + 18)) : 30, mr = 8, mt = 8, xb = 22;
    const lanesTop = H - xb - P.length * (laneH + gap);
    const ch = lanesTop - mt - 14;
    const ymax = Math.max(200, ...P.map(p => p.peak));
    const ystep = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000].find(s => ymax / s <= Math.max(2, Math.floor(ch / 34))) || 10000;
    const top = Math.ceil(ymax / ystep) * ystep;
    const x = t => ml + (W - ml - mr) * t / dur;
    const y = v => mt + ch - ch * v / top;
    const xstep = [60, 120, 300, 600, 900, 1800].find(s => (W - ml - mr) / (dur / s) >= 64) || 1800;
    let s = "";
    for (let v = 0; v <= top; v += ystep) s += `<line class="${v ? "ax" : "ax0"}" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${kfmt(v)}</text>`;
    for (let t = 0; t <= dur; t += xstep) s += `<line class="ax" x1="${x(t)}" x2="${x(t)}" y1="${mt + ch}" y2="${H - xb + 2}"/><text x="${x(t)}" y="${H - 5}" text-anchor="${t ? "middle" : "start"}">${mmss(t)}</text>`;
    for (const p of P) {
      let d = `M${x(0)},${y(0)}`;
      for (let i = 1; i < p.steps.length; i++) d += `H${x(p.steps[i][0])}V${y(p.steps[i][1])}`;
      if (P.length <= 2) s += `<path class="ar ${p.col}" d="${d}V${y(0)}Z"/>`;
      s += `<path class="ln ${p.col}" d="${d}"/>`;
    }
    const labels = P.map(p => ({ p, v: p.steps[p.steps.length - 1][1], ly: y(p.steps[p.steps.length - 1][1]) - 6 })).sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < labels.length; i++) labels[i].ly = Math.max(labels[i].ly, labels[i - 1].ly + 15);
    const over = labels.length ? labels[labels.length - 1].ly - (mt + ch - 4) : 0;
    if (over > 0) for (const l of labels) l.ly -= over;
    for (const l of labels) s += `<text class="end ${l.p.col}" x="${W - mr}" y="${l.ly}" text-anchor="end">${esc(l.p.name)} ${cfmt(l.v)}</text>`;
    P.forEach((p, i) => {
      const ly = lanesTop + i * (laneH + gap), mid = ly + laneH / 2, f = esc(p.faction || "none");
      s += `<rect class="lane" x="${ml}" y="${ly}" width="${W - ml - mr}" height="${laneH}"/><rect class="ar2 ${p.col}" x="${ml - 6}" y="${ly}" width="3" height="${laneH}"/>`;
      for (const [t, k, label] of p.ev) {
        const X = x(t);
        const tip = `<title>${mmss(t)} ${esc(label || k)}</title>`;
        if (k === "unit") s += `<line class="tk rdy" x1="${X}" x2="${X}" y1="${ly + 3}" y2="${mid + 2}">${tip}</line>`;
        else if (k === "lost") s += `<line class="tk lostm" x1="${X}" x2="${X}" y1="${mid + 2}" y2="${ly + laneH - 2}">${tip}</line>`;
        else if (k === "research") s += `<rect class="dm" x="${X - 3.5}" y="${mid - 3.5}" width="7" height="7" transform="rotate(45 ${X} ${mid})">${tip}</rect>`;
        else if (k === "strat") s += `<path class="dm" d="M${X - 5},${ly + laneH - 3}L${X},${ly + 3}L${X + 5},${ly + laneH - 3}Z">${tip}</path>`;
        else if (k === "req" || k === "power") s += `<rect class="cp" x="${X - 3}" y="${ly + 2}" width="6" height="6">${tip}</rect>`;
      }
      s += roomy ? `<text class="lname out" x="${ml - 10}" y="${mid + 4}" text-anchor="end">${esc(p.name)}</text>` : `<text class="lname" x="${ml + 6}" y="${mid + 4}">${esc(p.name)}</text>`;
    });
    s += `<g id="over"></g>`;
    fig.innerHTML = `<svg xmlns="${NS}" role="img" aria-label="Army value on the field over time for each player, with build events below">${s}</svg>`;
    G = { W, H, x, y, ml, mr, mt, ch, lanesTop };
    overlay();
  };

  const overlay = () => {
    const g = $("#over", fig);
    if (!g || !G) return;
    let s = "";
    if (mark != null) s += `<line class="mark" x1="${G.x(mark)}" x2="${G.x(mark)}" y1="${G.mt}" y2="${G.H - 22}"/>`;
    if (cursor != null) {
      const X = G.x(cursor);
      s += `<line class="cursor" x1="${X}" x2="${X}" y1="${G.mt}" y2="${G.H - 22}"/>`;
      const rows = [mmss(cursor)];
      for (const p of P) {
        const near = p.ev.filter(e => Math.abs(e[0] - cursor) <= 6 && e[1] !== "lost" && e[1] !== "req" && e[1] !== "power").map(e => e[2]).slice(0, 2);
        const [av, an] = at(p, cursor);
        rows.push(`${p.name}: ${cfmt(av)} in ${an} squad${an === 1 ? "" : "s"}${near.length ? ", " + near.join(", ") : ""}`);
      }
      const w = Math.min(G.W - 20, Math.max(...rows.map(r => r.length)) * 7.2 + 20), hh = rows.length * 18 + 10;
      const bx = X + 12 + w > G.W ? X - 12 - w : X + 12;
      s += `<g class="readout"><rect x="${bx}" y="${G.mt + 4}" width="${w}" height="${hh}" rx="2"/>`;
      rows.forEach((r, i) => s += `<text x="${bx + 10}" y="${G.mt + 22 + i * 18}"${i ? "" : ' font-weight="600"'}>${esc(r)}</text>`);
      s += `</g>`;
    }
    g.innerHTML = s;
  };

  const tAt = e => {
    const r = fig.getBoundingClientRect();
    return Math.max(0, Math.min(dur, (e.clientX - r.left - G.ml) / (r.width - G.ml - G.mr) * dur));
  };
  fig.addEventListener("pointermove", e => { if (G) { cursor = tAt(e); overlay(); } });
  fig.addEventListener("pointerleave", () => { cursor = null; overlay(); });

  const focusTime = (t, scroll) => {
    mark = t; overlay();
    for (const ol of $$(".bo ol")) {
      let first = null;
      for (const li of $$("li", ol)) {
        const on = Math.abs(+li.dataset.t - t) <= 15;
        li.classList.toggle("on", on);
        if (on && !first) first = li;
      }
      if (first) ol.scrollTop = first.offsetTop - ol.offsetTop - 40;
    }
    if (scroll) $("#tape").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  fig.addEventListener("click", e => {
    if (!G) return;
    const t = tAt(e);
    focusTime(t, false);
    const ta = $("#say");
    if (ta) {
      const add = mmss(t) + " ";
      const p = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, p) + (p && !/\s$/.test(ta.value.slice(0, p)) ? " " : "") + add + ta.value.slice(p);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = p + add.length + 1;
    }
  });

  for (const li of $$(".bo li")) li.addEventListener("click", () => focusTime(+li.dataset.t, false));

  document.addEventListener("click", e => {
    const a = e.target.closest("a.ts");
    if (!a) return;
    e.preventDefault();
    history.replaceState(null, "", "#t=" + a.dataset.t);
    focusTime(+a.dataset.t, true);
  });

  const ro = new ResizeObserver(draw);
  ro.observe(fig);
  const m = location.hash.match(/^#t=(\d+)/);
  if (m) setTimeout(() => focusTime(+m[1], true), 50);
}


const tf = $("#timingfig"), td = $("#timingdata");
if (tf && td) {
  const D = JSON.parse(td.textContent);
  const drawT = () => {
    const W = tf.clientWidth, H = tf.clientHeight, rows = D.metrics;
    const lab = W < 480 ? 104 : 132, mr = 14, xb = 24, rowH = (H - xb) / rows.length;
    const vals = rows.flatMap(m => [...m.you.map(p => p[0]), ...(m.bench ? [m.bench.p75] : [])]);
    const maxT = Math.max(300, Math.ceil(Math.max(0, ...vals) * 1.08 / 60) * 60);
    const x = t => lab + (W - lab - mr) * t / maxT;
    const step = [60, 120, 180, 300, 600].find(st => (W - lab - mr) / (maxT / st) >= 56) || 600;
    let s = "";
    for (let t = 0; t <= maxT; t += step) s += `<line class="ax" x1="${x(t)}" x2="${x(t)}" y1="0" y2="${H - xb + 4}"/><text x="${x(t)}" y="${H - 6}" text-anchor="middle">${mmss(t)}</text>`;
    rows.forEach((m, i) => {
      const cy = i * rowH + rowH / 2;
      s += `<text class="rl" x="0" y="${cy + 4}">${esc(m.label)}</text><line class="ax" x1="${lab}" x2="${W - mr}" y1="${cy}" y2="${cy}"/>`;
      if (m.bench) {
        const b = m.bench;
        s += `<rect class="band" x="${x(b.p25)}" y="${cy - 8}" width="${Math.max(2, x(b.p75) - x(b.p25))}" height="16"><title>Other players: ${mmss(b.p25)} to ${mmss(b.p75)}, median ${mmss(b.p50)} (${b.n} games)</title></rect>`;
        s += `<line class="med" x1="${x(b.p50)}" x2="${x(b.p50)}" y1="${cy - 11}" y2="${cy + 11}"/>`;
      }
      m.you.forEach(([t, rid, map], j) => {
        const dy = ((j % 3) - 1) * 5;
        s += `<a href="${esc(D.base + rid + "#t=" + Math.round(t))}"><circle class="dot ${esc(D.faction || "none")}" cx="${x(t)}" cy="${cy + dy}" r="5.5"><title>${esc(map)}: ${mmss(t)}</title></circle></a>`;
      });
      if (!m.you.length) s += `<text x="${lab + 6}" y="${cy - 6}">not in any game</text>`;
    });
    tf.innerHTML = `<svg xmlns="${NS}" role="img" aria-label="Opening timings: each of your games compared with the usual range of other players">${s}</svg>`;
  };
  const tro = new ResizeObserver(drawT);
  tro.observe(tf);
}
}
