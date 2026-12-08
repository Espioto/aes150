// #/browse, #/browse/<deck> — every item by deck and topic, search + filters, flashcard (hide answers) view. Owner: F1.
import { ITEMS, DECKS, TIERS } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, badgesFor, deckVar, topicName, wireFlagBadges, emptyState, plural } from "../ui/components.js?v=2.0.0-dev.2";
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.2";

export const title = "Browse";
const F = { q: "", tier: "", status: "", flagged: false, hide: false };
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’'`]/g, "");

function matches(it) {
  if (F.tier && String(it.tier) !== F.tier) return false;
  if (F.status && store.status(it.id) !== F.status) return false;
  if (F.flagged && (!it.conf || it.conf === "ok")) return false;
  if (F.q) {
    const hay = fold([it.q, it.a, it.label, it.why, ...(it.acc || []), ...((it.parts || []).flat()), ...((it.kp || []).map(k => k.t)), it.id].join(" "));
    return fold(F.q).split(/\s+/).filter(Boolean).every(w => hay.includes(w));
  }
  return true;
}

export function render(el, ctx) {
  const deck = DECKS.find(d => d.id.toLowerCase() === String(ctx.params[0] || "").toLowerCase());
  if (ctx.query.get("q") != null) F.q = ctx.query.get("q");
  if (ctx.query.get("flagged")) F.flagged = true;
  const pool = deck ? ITEMS.filter(i => i.deck === deck.id) : ITEMS;
  if (deck) ctx.setTitle(`Deck ${deck.n}`);

  el.innerHTML = `
  <div class="page-head"><div><h1>${deck ? `Deck ${deck.n} · ${esc(deck.name)}` : "Browse all questions"}</h1>
    <p>${deck ? `${pool.length} questions in lecture order.` : `${ITEMS.length} questions from the 8 decks, in lecture order.`} Tap a question for its sources and history.</p></div>
    <a class="btn btn-primary" href="#/learn${deck ? `?deck=${deck.id}` : ""}">${icon("learn", { size: "sm" })}Learn ${deck ? "this deck" : ""}</a></div>
  <nav class="tabs" aria-label="Decks">
    <a class="tab" href="#/browse" ${!deck ? 'aria-current="page"' : ""}>All</a>
    ${DECKS.map(d => `<a class="tab" href="#/browse/${d.id}" ${deck && deck.id === d.id ? 'aria-current="page"' : ""}>D${d.n}</a>`).join("")}
  </nav>
  <div class="filters" role="search">
    <div class="search">${icon("search")}<input class="input" type="search" id="bq" placeholder="Search names, terms, years…" aria-label="Search questions" value="${esc(F.q)}" autocomplete="off" spellcheck="false"></div>
    <select class="select" id="btier" aria-label="Filter by how often it was asked" style="width:auto">
      <option value="">All tiers</option>${[1, 2, 3, 4].map(t => `<option value="${t}" ${F.tier === String(t) ? "selected" : ""}>${esc(TIERS[t].label)}</option>`).join("")}</select>
    <select class="select" id="bst" aria-label="Filter by status" style="width:auto">
      <option value="">Any status</option>${Object.entries(store.STATUS_LABEL).map(([k, l]) => `<option value="${k}" ${F.status === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    <button type="button" class="chip" id="bflag" aria-pressed="${F.flagged}">${icon("alert", { size: "sm" })}Flagged only</button>
    <button type="button" class="chip" id="bhide" aria-pressed="${F.hide}">${icon("eye-off", { size: "sm" })}Hide answers</button>
  </div>
  <p class="muted small" id="bcount" aria-live="polite"></p>
  <div id="blist"></div>`;

  const list = el.querySelector("#blist"), count = el.querySelector("#bcount");
  function draw() {
    const rows = pool.filter(matches);
    count.textContent = rows.length === pool.length ? plural(rows.length, "question") : `Showing ${rows.length} of ${pool.length}`;
    if (!rows.length) { list.innerHTML = emptyState({ icon: "search", title: "Nothing matches", text: "Try fewer words or clear a filter." }); return; }
    const order = []; const seen = new Set();
    for (const d of DECKS) if (!deck || d.id === deck.id) for (const t of d.topics) { order.push(t); seen.add(t); }
    const byTopic = {};
    for (const it of rows) (byTopic[it.topic] = byTopic[it.topic] || []).push(it);
    for (const t of Object.keys(byTopic)) if (!seen.has(t)) order.push(t);
    list.innerHTML = order.filter(t => byTopic[t]).map(t => `
      <div class="topic-head"><h2>${esc(topicName(t))}</h2><span>${byTopic[t][0].deck}</span></div>
      <div class="list deck-edge" style="--deck:${deckVar(byTopic[t][0].deck)}">${byTopic[t].map(row).join("")}</div>`).join("");
  }
  function row(it) {
    const ans = F.hide
      ? `<button type="button" class="linkbtn small" data-show="${esc(it.id)}">Show answer</button>`
      : `<b>${esc(it.a)}</b>`;
    return `<div class="list-row"><div class="grow">
      <a class="q" href="#/item/${esc(it.id)}">${esc(it.q)}</a>
      <div class="a" data-ans="${esc(it.id)}">${ans}</div>
      <div class="meta">${badgesFor(it)}</div></div></div>`;
  }
  draw();
  let tm = null;
  el.querySelector("#bq").addEventListener("input", e => { F.q = e.target.value; clearTimeout(tm); tm = setTimeout(draw, 120); });
  el.querySelector("#btier").addEventListener("change", e => { F.tier = e.target.value; draw(); });
  el.querySelector("#bst").addEventListener("change", e => { F.status = e.target.value; draw(); });
  el.querySelector("#bflag").addEventListener("click", e => { F.flagged = !F.flagged; e.currentTarget.setAttribute("aria-pressed", F.flagged); draw(); });
  el.querySelector("#bhide").addEventListener("click", e => { F.hide = !F.hide; e.currentTarget.setAttribute("aria-pressed", F.hide); draw(); });
  list.addEventListener("click", e => {
    const b = e.target.closest("[data-show]"); if (!b) return;
    const it = BY_ID[b.dataset.show]; const box = b.parentElement;
    box.innerHTML = `<b>${esc(it.a)}</b>`;
  });
  wireFlagBadges(list, id => BY_ID[id]);
  return () => clearTimeout(tm);
}
