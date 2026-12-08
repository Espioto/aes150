// #/unclear — every flagged answer, grouped by state, with notes, sources and report counts (PLAN §2.6). Owner: F1.
import { ITEMS, BY_ID } from "../../data/index.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { esc, icon, deckTag, flagInfo, sourceLine, emptyState, isScorable, noScoreBadge } from "../ui/components.js?v=2.0.0-dev.3";
import { openDisagree, disagreeCounts } from "../ui/modals.js?v=2.0.0-dev.3";

export const title = "Unclear answers";
const GROUPS = [
  ["unclear", "Unclear answer", "We could not settle these. Every listed alternative is accepted, and they are left out of Quiz Race."],
  ["conflict", "Slides disagree", "The slides say one thing and the historical record (or another slide) says another. We show the slide's version and accept both."],
  ["offslide", "Not in the slides", "The answer comes from past-exam wording or standard history, not from our slides."],
  ["verify", "Double-check this", "Answers that need a second look."],
];

export function render(el) {
  const flagged = ITEMS.filter(i => flagInfo(i));
  const by = {}; for (const it of flagged) (by[flagInfo(it).kind] = by[flagInfo(it).kind] || []).push(it);
  for (const k of Object.keys(by)) by[k].sort((a, b) => (b.n || 0) - (a.n || 0));
  el.classList.add("narrow");
  el.innerHTML = `
  <div class="page-head"><div><h1>Unclear answers</h1>
    <p>These are the answers we could not confirm from the slides. If you know, tell us.</p></div></div>
  ${flagged.length ? `<nav class="row mb4" aria-label="Jump to">${GROUPS.filter(g => by[g[0]]).map(([k, l]) => `<a class="chip" href="#/unclear" data-jump="${k}">${esc(l)} · ${by[k].length}</a>`).join("")}</nav>` : ""}
  ${flagged.length ? GROUPS.filter(g => by[g[0]]).map(([k, l, d]) => `
    <section class="mb5" id="g-${k}" aria-labelledby="h-${k}">
      <div class="section-title mt0"><h2 id="h-${k}">${icon("alert", { size: "sm", cls: "" })} ${esc(l)} <span class="faint">(${by[k].length})</span></h2></div>
      <p class="muted small">${esc(d)}</p>
      <div class="list">${by[k].map(it => `
        <div class="flag-item" data-id="${esc(it.id)}">
          <div class="q"><a href="#/item/${esc(it.id)}" style="color:var(--text)">${esc(it.q)}</a></div>
          <div>We show: <b>${esc(it.a || "—")}</b>${isScorable(it) && it.acc && it.acc.length ? ` <span class="muted small">· also accepted: ${esc(it.acc.join(", "))}</span>` : ""}</div>
          ${isScorable(it) ? "" : `<div class="row small mt2">${noScoreBadge()}<span class="muted">Never asked or scored until someone tells us the answer.</span></div>`}
          ${it.confNote ? `<p class="note">${esc(it.confNote)}</p>` : ""}
          <div class="row small">${deckTag(it.deck)}<span class="faint">${esc(sourceLine(it))}</span></div>
          <div class="row mt3"><button class="btn btn-secondary btn-sm" type="button" data-dis="${esc(it.id)}">Disagree?</button>
            <span class="small muted" data-dc="${esc(it.id)}">${store.questioned(it.id) ? "You questioned this answer" : ""}</span></div>
        </div>`).join("")}</div>
    </section>`).join("") : emptyState({ icon: "check-circle", title: "No flagged answers", text: "Every answer in the bank is confirmed by the slides." })}`;
  el.addEventListener("click", async e => {
    const j = e.target.closest("[data-jump]");
    if (j) { e.preventDefault(); const s = el.querySelector("#g-" + j.dataset.jump); s.scrollIntoView({ behavior: "smooth", block: "start" }); s.querySelector("h2").setAttribute("tabindex", "-1"); s.querySelector("h2").focus({ preventScroll: true }); return; }
    const b = e.target.closest("[data-dis]"); if (!b) return;
    const sent = await openDisagree(BY_ID[b.dataset.dis]);
    if (sent) { const s = el.querySelector(`[data-dc="${b.dataset.dis}"]`); if (s) s.textContent = "You questioned this answer"; }
  });
  disagreeCounts().then(c => {
    for (const [id, n] of Object.entries(c || {})) {
      const s = el.querySelector(`[data-dc="${CSS.escape(id)}"]`);
      if (s && n) s.textContent = `${n} ${n === 1 ? "person has" : "people have"} questioned this answer` + (store.questioned(id) ? " (including you)" : "");
    }
  });
}
