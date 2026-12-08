// #/top — Most-asked questions, sorted by times asked (one row per question cluster). Owner: F1.
import { ITEMS, BY_ID, DECKS } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, deckTag, statusBadge, flagBadge, wireFlagBadges, emptyState, plural, askedList } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Most-asked questions";
const F = { deck: "", hide: false, open: false };

export function render(el) {
  const clusters = new Map();
  for (const it of ITEMS) {
    if (!it.n) continue;
    const key = it.cl || it.id;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(it);
  }
  const deckIdx = Object.fromEntries(DECKS.map((d, i) => [d.id, i]));
  const rows = [...clusters.values()].sort((a, b) => (b[0].n - a[0].n) || (a[0].tier - b[0].tier) || (deckIdx[a[0].deck] - deckIdx[b[0].deck]));
  const s = store.stats();

  el.innerHTML = `
  <div class="page-head"><div><h1>Most-asked questions</h1>
    <p>Every question Dr. So has asked before, most-repeated first. ${plural(rows.length, "question")} · counts are out of 19 past exams. Most-asked: <b style="color:var(--text)">${s.top.mastered} of ${s.top.total}</b> mastered.</p></div>
    <a class="btn btn-primary" href="#/learn?focus=likely">${icon("learn", { size: "sm" })}Learn the likely ones</a></div>
  <div class="filters">
    <div class="seg" role="group" aria-label="Deck"><button type="button" data-deck="" aria-pressed="${!F.deck}">All</button>${DECKS.map(d => `<button type="button" data-deck="${d.id}" aria-pressed="${F.deck === d.id}">D${d.n}</button>`).join("")}</div>
    <button type="button" class="chip" id="thide" aria-pressed="${F.hide}">${icon("eye-off", { size: "sm" })}Hide answers</button>
    <button type="button" class="chip" id="topen" aria-pressed="${F.open}">Not mastered only</button>
  </div>
  <div id="tlist"></div>`;

  const list = el.querySelector("#tlist");
  const draw = () => {
    const vis = rows.filter(g => (!F.deck || g[0].deck === F.deck) && (!F.open || g.some(i => store.stageOf(i.id) < 4)));
    if (!vis.length) { list.innerHTML = emptyState({ icon: "star", title: rows.length ? "Nothing here" : "No exam history yet", text: rows.length ? "Every question in this filter is mastered." : "Exam counts appear when the question bank is linked to the frequency table." }); return; }
    list.innerHTML = `<div class="list">${vis.map(g => {
      const it = g[0];
      const ex = askedList(it);
      return `<div class="list-row">
        <span class="count-pill ${it.tier === 1 ? "t1" : ""}" title="Asked in ${it.n} past exams" aria-label="Asked in ${it.n} past exams">${it.n}</span>
        <div class="grow"><a class="q" href="#/item/${esc(it.id)}">${esc(it.q)}</a>
          <div class="a">${F.hide ? `<button type="button" class="linkbtn small" data-show="${esc(it.id)}">Show answer</button>` : `<b>${esc(it.a)}</b>`}</div>
          <div class="meta">${deckTag(it.deck)}${statusBadge(it.id)}${flagBadge(it)}
            ${g.length > 1 ? `<span class="faint small">+ ${g.slice(1).map(x => `<a href="#/item/${esc(x.id)}">${esc(x.id)}</a>`).join(", ")}</span>` : ""}</div>
          ${ex.length ? `<div class="faint small mt2">${esc(ex.slice(0, 4).join(" · "))}${ex.length > 4 ? ` +${ex.length - 4}` : ""}</div>` : ""}
        </div></div>`;
    }).join("")}</div>`;
  };
  draw();
  el.querySelector(".seg").addEventListener("click", e => {
    const b = e.target.closest("[data-deck]"); if (!b) return;
    F.deck = b.dataset.deck; el.querySelectorAll("[data-deck]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); draw();
  });
  el.querySelector("#thide").onclick = e => { F.hide = !F.hide; e.currentTarget.setAttribute("aria-pressed", F.hide); draw(); };
  el.querySelector("#topen").onclick = e => { F.open = !F.open; e.currentTarget.setAttribute("aria-pressed", F.open); draw(); };
  list.addEventListener("click", e => { const b = e.target.closest("[data-show]"); if (b) b.parentElement.innerHTML = `<b>${esc(BY_ID[b.dataset.show].a)}</b>`; });
  wireFlagBadges(list, id => BY_ID[id]);
}
