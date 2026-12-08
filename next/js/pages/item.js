// #/item/<id> — one question with answer, sources, exam history, flags, Disagree?. Owner: F1.
import { ITEMS, BY_ID, TIERS } from "../../data/index.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";
import { esc, icon, isScorable, badgesFor, deckTag, topicName, slideRefs, askedList, flagInfo, wireFlagBadges, emptyState, plural } from "../ui/components.js?v=2.0.0-dev.2";
import { openDisagree, disagreeCounts } from "../ui/modals.js?v=2.0.0-dev.2";

export const title = "Question";

const ago = t => {
  if (!t) return "never";
  const m = Math.round((Date.now() - t) / 60e3);
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const hh = Math.round(m / 60); if (hh < 24) return `${hh} h ago`;
  return `${Math.round(hh / 24)} d ago`;
};

export async function render(el, ctx) {
  const id = ctx.params[0];
  const it = BY_ID[id];
  if (!it) {
    el.innerHTML = `<div class="page-head"><div><h1>Question not found</h1></div></div>` +
      emptyState({ icon: "search", title: "We couldn't find that question", text: "It may have been renumbered. Search for it in Browse.", action: `<a class="btn btn-primary" href="#/browse">Browse all</a>` });
    return;
  }
  const deckItems = ITEMS.filter(i => i.deck === it.deck);
  const idx = deckItems.indexOf(it), prev = deckItems[idx - 1], next = deckItems[idx + 1];
  const rec = store.get(it.id), f = flagInfo(it);
  const asked = askedList(it);
  const refs = slideRefs(it);

  let answer = "";
  if (it.type === "list" && Array.isArray(it.parts)) {
    answer = `<div class="ans long">${esc(it.a)}</div>
      <p class="muted small mt2 mb0">${it.need && it.need < it.parts.length ? `Name ${it.need} of ${it.parts.length}.` : `Name all ${it.parts.length}.`}</p>`;
  } else if (it.type === "long" && Array.isArray(it.kp)) {
    answer = `<div class="ans long">${esc(it.a)}</div>
      <p class="muted small mt3 mb0">Key points${it.need ? ` — give at least ${it.need}` : ""}:</p>
      <ul class="kp-list">${it.kp.map(k => `<li>${esc(k.t)}${k.k && k.k.length ? `<div class="faint small mt2">Keywords: ${esc(k.k.join(", "))}</div>` : ""}</li>`).join("")}</ul>`;
  } else answer = `<div class="ans">${esc(it.a || "No answer yet — see the note below")}</div>`;

  const alts = [...(it.acc || [])];
  if (it.type === "list" && it.parts) it.parts.forEach(p => p.slice(1).forEach(a => alts.push(a)));

  el.classList.add("narrow");
  el.innerHTML = `
  <a class="back-link" href="#/browse/${esc(it.deck)}">${icon("chevron-left", { size: "sm" })}Deck ${esc(it.deck.slice(1))}</a>
  <div class="row mb3">${deckTag(it.deck)}<span class="faint small">· ${esc(topicName(it.topic))}</span></div>
  <div class="row mb3" id="badges">${badgesFor(it)}</div>
  ${it.img ? `<img class="item-pic" src="${esc(it.img)}" alt="${esc(it.alt || "Picture from the slides")}">` : ""}
  <h1 class="item-q">${esc(it.q)}</h1>
  <div class="answer-box"><div class="lbl">Answer</div>${answer}
    ${alts.length ? `<p class="muted small mt3 mb0"><span class="faint">Also accepted:</span> ${esc(alts.join(" · "))}</p>` : ""}</div>
  ${f ? `<div class="notice notice-warn flag-note">${icon("alert")}<div><p><b>${esc(f.label)}.</b> ${esc(it.confNote || "")}</p></div></div>` : ""}
  ${isScorable(it) ? "" : `<div class="notice notice-info mt4" id="noscore-note">${icon("info")}<div><p><b>Display only — not scored.</b> We don't know the answer the professor expects, so this question is never asked in Learn, games or the mock exam. If you know it, press “Disagree?” and tell us.</p></div></div>`}
  ${it.why ? `<div class="notice mt4">${icon("bulb")}<div><p>${esc(it.why)}</p></div></div>` : ""}
  <p class="muted small mt3" id="dc"></p>
  <div class="row mt4">
    ${isScorable(it) ? `<a class="btn btn-primary" href="#/learn?ids=${encodeURIComponent(it.id)}">${icon("learn", { size: "sm" })}Practice this</a>` : ""}
    <button class="btn btn-secondary" type="button" id="dis">${icon("help", { size: "sm" })}Disagree?</button>
  </div>
  <section class="card mt5" aria-labelledby="src-h"><h2 class="card-title" id="src-h">Sources</h2>
    <dl class="kv">
      <dt>Slides</dt><dd>${refs.length ? esc(refs.join("; ")) : (it.confKind === "offslide" ? "Not on the slides" : "—")}</dd>
      <dt>Likelihood</dt><dd>${esc(TIERS[it.tier] ? TIERS[it.tier].label : "")}${it.n ? ` · asked in ${plural(it.n, "past exam")}` : ""}</dd>
      ${asked.length ? `<dt>Asked in</dt><dd>${asked.map(esc).join(" · ")}</dd>` : ""}
      ${it.year ? `<dt>Year</dt><dd>${esc(it.year)}</dd>` : ""}
    </dl></section>
  <section class="card mt4" aria-labelledby="pr-h"><h2 class="card-title" id="pr-h">Your progress</h2>
    <dl class="kv"><dt>Status</dt><dd>${esc(store.STATUS_LABEL[store.status(it.id)])}</dd>
      <dt>Right / wrong</dt><dd class="tnum">${rec.ok} / ${rec.bad}</dd>
      <dt>Last seen</dt><dd>${esc(ago(rec.last))}</dd></dl></section>
  <nav class="pager" aria-label="Neighbouring questions">
    ${prev ? `<a class="btn btn-ghost" href="#/item/${esc(prev.id)}">${icon("chevron-left", { size: "sm" })}Previous</a>` : "<span></span>"}
    ${next ? `<a class="btn btn-ghost" href="#/item/${esc(next.id)}">Next${icon("chevron-right", { size: "sm" })}</a>` : "<span></span>"}
  </nav>`;
  el.querySelector("#dis").onclick = async () => { const sent = await openDisagree(it); if (sent) el.querySelector("#badges").innerHTML = badgesFor(it); };
  wireFlagBadges(el, x => BY_ID[x]);
  disagreeCounts().then(c => {
    const n = c && c[it.id]; const box = el.querySelector("#dc");
    if (n && box) box.textContent = `${n} ${n === 1 ? "person has" : "people have"} questioned this answer.`;
  });
}
