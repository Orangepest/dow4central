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
  const P = D.players.map(p => ({ ...p, ev: p.events.slice().sort((a, b) => a[0] - b[0]), on: true }));
  const teams = [...new Set(P.map(p => p.team))];
  const used = new Map();
  for (const p of P) {
    const ti = Math.max(0, teams.indexOf(p.team));
    const k = used.get(ti) || 0;
    used.set(ti, k + 1);
    p.col = `pc${Math.min(ti, 2)}${Math.min(k, 2)}`;
  }
  const ST = { metric: "value", view: "players", rows: true, kinds: { unit: true, research: true, strat: true, lost: true, cap: true }, from: 0, to: dur };
  let K = window.__drKills || null;
  const METRICS = [["value", "Army value"], ["squads", "Squads alive"], ["killed", "Damage dealt"], ["lost", "Value lost"]];
  const KINDS = [["unit", "Squads"], ["research", "Research"], ["strat", "Stratagems"], ["lost", "Losses"], ["cap", "Points"]];
  const kfmt = v => v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(Math.round(v));
  const cfmt = v => Math.round(v).toLocaleString("en-US");
  const unitWord = () => ST.metric === "squads" ? "squads" : ST.metric === "value" ? "in the field" : ST.metric === "killed" ? "dealt" : "lost";

  const stepsOf = p => {
    const out = [[0, 0]];
    if (ST.metric === "value" || ST.metric === "squads") {
      let v = 0, n = 0;
      for (const [t, k, , val] of p.ev) {
        if (k === "unit") { v += val || 0; n++; }
        else if (k === "lost") { v = Math.max(0, v - (val || 0)); n = Math.max(0, n - 1); }
        else continue;
        out.push([t, ST.metric === "squads" ? n : v]);
      }
    } else if (K) {
      const src = (ST.metric === "killed" ? K.curve : K.lcurve)[p.slot] || [];
      let v = 0;
      for (const [t, val] of src.slice().sort((a, b) => a[0] - b[0])) { v += val; out.push([t, v]); }
    }
    return out;
  };
  const at = (steps, t) => { let v = 0; for (const s of steps) { if (s[0] > t) break; v = s[1]; } return v; };
  const series = () => {
    const vis = P.filter(p => p.on);
    if (ST.view === "players") return vis.map(p => ({ name: p.name, col: p.col, steps: stepsOf(p), who: [p] }));
    return teams.map((t, i) => {
      const ms = vis.filter(p => p.team === t);
      if (!ms.length) return null;
      const all = ms.map(stepsOf);
      const ts = [...new Set(all.flatMap(s => s.map(x => x[0])))].sort((a, b) => a - b);
      return { name: ms.map(p => p.name).join(" + "), col: `pc${Math.min(i, 2)}0`, steps: ts.map(t2 => [t2, all.reduce((s, st) => s + at(st, t2), 0)]), who: ms };
    }).filter(Boolean);
  };

  const needK = m => m === "killed" || m === "lost";
  const ctl = document.createElement("div");
  ctl.className = "tctl";
  fig.before(ctl);
  const renderCtl = () => {
    const seg = (key, opts, cur) => `<div class="seg" role="group">${opts.map(([k, l]) => `<button type="button" data-${key}="${k}" aria-pressed="${k === cur}"${needK(k) && !K ? ' disabled title="Needs a kill log in the replay"' : ""}>${l}</button>`).join("")}</div>`;
    ctl.innerHTML = `<div class="tctl-row">${seg("metric", METRICS, ST.metric)}${seg("view", [["players", "Players"], ["teams", "Teams"]], ST.view)}`
      + `<button type="button" class="zreset" data-zoom${ST.from > 0 || ST.to < dur ? "" : " hidden"}>Reset zoom ${mmss(ST.from)}–${mmss(ST.to)}</button></div>`
      + `<div class="tctl-row"><div class="plegend">${teams.map(t => P.filter(p => p.team === t).map(p => `<button type="button" class="${p.col}${p.on ? "" : " off"}" data-pl="${P.indexOf(p)}" aria-pressed="${p.on}" title="Show or hide ${esc(p.name)}"><i></i>${esc(p.name)}</button>`).join("")).join('<em class="vs">vs</em>')}</div>`
      + `<div class="seg kinds" role="group"><button type="button" data-rows aria-pressed="${ST.rows}">Event rows</button>${KINDS.map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${ST.kinds[k]}"${ST.rows ? "" : " disabled"}>${l}</button>`).join("")}</div></div>`
      + `<p class="tctl-hint">Click a name to hide it. Drag across the chart to zoom, double-click to reset.</p>`;
  };
  ctl.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.metric) ST.metric = b.dataset.metric;
    else if (b.dataset.view) ST.view = b.dataset.view;
    else if (b.dataset.pl !== undefined) { const p = P[+b.dataset.pl]; p.on = !p.on; if (!P.some(x => x.on)) p.on = true; }
    else if (b.hasAttribute("data-rows")) ST.rows = !ST.rows;
    else if (b.dataset.kind) ST.kinds[b.dataset.kind] = !ST.kinds[b.dataset.kind];
    else if (b.hasAttribute("data-zoom")) { ST.from = 0; ST.to = dur; }
    renderCtl();
    draw();
  });
  const onKills = k => { K = k; renderCtl(); };
  document.addEventListener("dr:kills", e => onKills(e.detail));

  let mark = null, cursor = null, G = null, drag = null, dragged = false;
  const kindOf = k => k === "req" || k === "power" ? "cap" : k;

  const draw = () => {
    const W = fig.clientWidth;
    const S = series();
    const rowsP = ST.rows ? P.filter(p => p.on) : [];
    const laneH = 22, gap = 6, xb = 22, mt = 8, mr = 8;
    const H = Math.max(260, (ST.rows ? 230 : 300) + rowsP.length * (laneH + gap));
    fig.style.height = H + "px";
    const longest = Math.max(...P.map(p => p.name.length), 3);
    const roomy = W >= 560;
    const ml = roomy ? Math.min(130, Math.max(46, longest * 7.6 + 18)) : 38;
    const lanesTop = H - xb - rowsP.length * (laneH + gap);
    const ch = lanesTop - mt - 14;
    const span = ST.to - ST.from;
    const inR = s => s.filter(x => x[0] <= ST.to);
    const ymax = Math.max(ST.metric === "squads" ? 4 : 200, ...S.map(s => Math.max(...inR(s.steps).filter(x => x[0] >= ST.from).map(x => x[1]), at(s.steps, ST.from))));
    const steps = ST.metric === "squads" ? [1, 2, 5, 10, 20] : [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000];
    const ystep = steps.find(s => ymax / s <= Math.max(2, Math.floor(ch / 34))) || steps[steps.length - 1];
    const top = Math.ceil(ymax / ystep) * ystep;
    const x = t => ml + (W - ml - mr) * (t - ST.from) / span;
    const y = v => mt + ch - ch * v / top;
    const xstep = [10, 15, 30, 60, 120, 300, 600, 900, 1800].find(s => (W - ml - mr) / (span / s) >= 64) || 1800;
    let s = `<defs><clipPath id="tclip"><rect x="${ml}" y="0" width="${W - ml - mr}" height="${H}"/></clipPath></defs>`;
    for (let v = 0; v <= top; v += ystep) s += `<line class="${v ? "ax" : "ax0"}" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${ST.metric === "squads" ? v : kfmt(v)}</text>`;
    for (let t = Math.ceil(ST.from / xstep) * xstep; t <= ST.to; t += xstep) s += `<line class="ax" x1="${x(t)}" x2="${x(t)}" y1="${mt + ch}" y2="${H - xb + 2}"/><text x="${x(t)}" y="${H - 5}" text-anchor="${t > ST.from ? "middle" : "start"}">${mmss(t)}</text>`;
    s += '<g clip-path="url(#tclip)">';
    for (const ser of S) {
      let d = `M${x(0)},${y(0)}`;
      for (let i = 1; i < ser.steps.length; i++) d += `H${x(ser.steps[i][0])}V${y(ser.steps[i][1])}`;
      d += `H${x(dur)}`;
      if (S.length <= 2) s += `<path class="ar ${ser.col}" d="${d}V${y(0)}Z"/>`;
      s += `<path class="ln ${ser.col}" d="${d}"/>`;
    }
    s += "</g>";
    const labels = S.map(ser => { const v = at(ser.steps, ST.to); return { ser, v, ly: y(v) - 6 }; }).sort((a, b) => a.ly - b.ly);
    for (let i = 1; i < labels.length; i++) labels[i].ly = Math.max(labels[i].ly, labels[i - 1].ly + 15);
    const over = labels.length ? labels[labels.length - 1].ly - (mt + ch - 4) : 0;
    if (over > 0) for (const l of labels) l.ly -= over;
    for (const l of labels) s += `<text class="end ${l.ser.col}" x="${W - mr}" y="${l.ly}" text-anchor="end">${esc(l.ser.name)} ${cfmt(l.v)}</text>`;
    if (!S.length || (needK(ST.metric) && !K)) s += `<text x="${(ml + W) / 2}" y="${mt + ch / 2}" text-anchor="middle">${K ? "Nothing to show" : "Loading the kill log…"}</text>`;
    rowsP.forEach((p, i) => {
      const ly = lanesTop + i * (laneH + gap), mid = ly + laneH / 2;
      s += `<rect class="lane" x="${ml}" y="${ly}" width="${W - ml - mr}" height="${laneH}"/><rect class="ar2 ${p.col}" x="${ml - 6}" y="${ly}" width="3" height="${laneH}"/>`;
      for (const [t, k, label] of p.ev) {
        if (t < ST.from || t > ST.to || !ST.kinds[kindOf(k)]) continue;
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
    fig.innerHTML = `<svg xmlns="${NS}" role="img" aria-label="${esc(METRICS.find(m => m[0] === ST.metric)[1])} over time for each player, with build events below">${s}</svg>`;
    G = { W, H, x, y, ml, mr, mt, ch, lanesTop, S };
    overlay();
  };

  const overlay = () => {
    const g = $("#over", fig);
    if (!g || !G) return;
    let s = "";
    if (drag && dragged) {
      const a = G.x(Math.min(drag.t0, drag.t1)), b = G.x(Math.max(drag.t0, drag.t1));
      s += `<rect class="zsel" x="${a}" y="${G.mt}" width="${b - a}" height="${G.H - 22 - G.mt}"/>`;
    }
    if (mark != null && mark >= ST.from && mark <= ST.to) s += `<line class="mark" x1="${G.x(mark)}" x2="${G.x(mark)}" y1="${G.mt}" y2="${G.H - 22}"/>`;
    if (cursor != null && !dragged) {
      const X = G.x(cursor);
      s += `<line class="cursor" x1="${X}" x2="${X}" y1="${G.mt}" y2="${G.H - 22}"/>`;
      const rows = [mmss(cursor)];
      for (const ser of G.S) {
        const near = ser.who.flatMap(p => p.ev.filter(e => Math.abs(e[0] - cursor) <= 6 && e[1] !== "lost" && e[1] !== "req" && e[1] !== "power").map(e => e[2])).slice(0, 2);
        const v = at(ser.steps, cursor);
        rows.push(`${ser.name}: ${cfmt(v)} ${unitWord()}${near.length ? ", " + near.join(", ") : ""}`);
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
    return Math.max(ST.from, Math.min(ST.to, ST.from + (e.clientX - r.left - G.ml) / (r.width - G.ml - G.mr) * (ST.to - ST.from)));
  };
  fig.addEventListener("pointerdown", e => { if (G && e.button === 0) { drag = { t0: tAt(e), t1: tAt(e), x0: e.clientX }; dragged = false; } });
  fig.addEventListener("pointermove", e => {
    if (!G) return;
    cursor = tAt(e);
    if (drag) { drag.t1 = cursor; if (Math.abs(e.clientX - drag.x0) > 8) dragged = true; }
    overlay();
  });
  window.addEventListener("pointerup", () => {
    if (drag && dragged) {
      const a = Math.min(drag.t0, drag.t1), b = Math.max(drag.t0, drag.t1);
      if (b - a >= 5) { ST.from = a; ST.to = b; renderCtl(); }
      drag = null;
      setTimeout(() => { dragged = false; draw(); }, 0);
      return;
    }
    drag = null;
  });
  fig.addEventListener("pointerleave", () => { cursor = null; overlay(); });
  fig.addEventListener("dblclick", () => { ST.from = 0; ST.to = dur; renderCtl(); draw(); });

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
    if (!G || dragged) return;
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

  renderCtl();
  const ro = new ResizeObserver(() => draw());
  ro.observe(ctl.parentElement);
  draw();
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
