import { FACTIONS, h, u, quote, nameKey, fac, mmss, ago } from "./lib.js";

export function h2hHtml(games, keys) {
  const mine = new Set(keys);
  const opp = new Map();
  for (const g of games) {
    const me = g.meta.players.find((p) => mine.has(nameKey(p.name)));
    if (!me) continue;
    for (const p of g.meta.players) {
      if (p.team === me.team) continue;
      const k = nameKey(p.name);
      if (!k || mine.has(k)) continue;
      if (!opp.has(k)) opp.set(k, { key: k, name: p.name, w: 0, l: 0, n: 0, last: 0, facs: new Map(), list: [] });
      const o = opp.get(k);
      o.n++;
      if (me.won === true) o.w++;
      else if (me.won === false) o.l++;
      o.facs.set(p.faction, (o.facs.get(p.faction) || 0) + 1);
      if (g.played >= o.last) {
        o.last = g.played;
        o.name = p.name;
      }
      o.list.push({ g, me, them: p });
    }
  }
  const rows = [...opp.values()].sort((a, b) => b.n - a.n || b.last - a.last || a.name.localeCompare(b.name));
  if (!rows.length) return "";
  const body = rows.map((o) => {
    const facs = [...o.facs].sort((a, b) => b[1] - a[1]).map(([f]) => fac(f) + h(FACTIONS[f] || f)).join(", ");
    const unknown = o.n - o.w - o.l;
    const rec = `<span class="w">${o.w}</span>–<span class="l">${o.l}</span>${unknown ? ` <span class="mute small">+${unknown} no result</span>` : ""}`;
    const items = o.list.sort((a, b) => b.g.played - a.g.played).map(({ g, me, them }) => {
      const res = me.won === true ? '<span class="w">Won</span>' : me.won === false ? '<span class="l">Lost</span>' : '<span class="mute">No result</span>';
      return `<li><a href="${h(u("/r/" + g.id))}">${h(g.map)}</a> · ${fac(me.faction)}${h(FACTIONS[me.faction] || "")} vs ${fac(them.faction)}${h(FACTIONS[them.faction] || "")} · ${mmss(g.duration)} · ${res} · <span class="mute">${h(ago(g.played))}</span></li>`;
    }).join("");
    return `<tr><td><a href="${h(u("/p/" + quote(o.key)))}">${h(o.name)}</a><details><summary>${o.n} game${o.n === 1 ? "" : "s"}</summary><ul>${items}</ul></details></td>`
      + `<td>${facs}</td><td class="num"><span class="rec">${rec}</span></td><td class="num">${o.n}</td><td class="when">${h(ago(o.last))}</td></tr>`;
  }).join("");
  return '<section class="h2h"><h2>Head to head</h2><p class="lede">Everyone you have played in replays on this site, most games first. Open a row for the games.</p>'
    + '<div class="scroll"><table class="ledger"><thead><tr><th>Opponent</th><th>They played</th><th class="num">Your record</th><th class="num">Games</th><th>Last game</th></tr></thead>'
    + `<tbody>${body}</tbody></table></div></section>`;
}

