// #/timeline — curated timelines (data/timelines.js, CONTENT §7); falls back to dated items per deck. Owner: F1.
import { ITEMS, BY_ID, DECKS } from "../../data/index.js?v=2.0.0-dev.1";
import { esc, icon, emptyState } from "../ui/components.js?v=2.0.0-dev.1";

export const title = "Timelines";
const V = { id: "", hide: false };

function normEvents(evs) {
  return (evs || []).map(e => Array.isArray(e) ? { y: e[0], t: e[1], item: e[2] } : {
    y: e.y ?? e.year ?? e.date ?? "", t: e.t ?? e.text ?? e.label ?? e.event ?? "", note: e.note || e.d || "",
    item: e.item || (Array.isArray(e.items) ? e.items[0] : null) || e.id || null,
  }).filter(e => e.t);
}
const yNum = y => { const m = /-?\d{3,4}/.exec(String(y)); return m ? +m[0] : 0; };

export async function render(el, ctx) {
  let lines = [];
  try { const m = await import("../../data/timelines.js?v=2.0.0-dev.1"); lines = m.TIMELINES || m.default || []; } catch {}
  lines = (Array.isArray(lines) ? lines : []).map((l, i) => ({ id: l.id || "t" + (i + 1), title: l.title || l.name || `Timeline ${i + 1}`, note: l.note || l.sub || "", events: normEvents(l.events || l.ev || l.items) }))
    .filter(l => l.events.length);
  let fallback = false;
  if (!lines.length) {
    fallback = true;
    lines = DECKS.map(d => ({ id: d.id, title: `Deck ${d.n} · ${d.name}`, note: "Every dated question in this deck.",
      events: ITEMS.filter(i => i.deck === d.id && i.year).map(i => ({ y: i.year, t: i.label || i.a, note: i.label ? i.a : "", item: i.id })) }))
      .filter(l => l.events.length);
  }
  for (const l of lines) l.events.sort((a, b) => yNum(a.y) - yNum(b.y));
  if (ctx.params[0]) V.id = ctx.params[0];
  if (!lines.find(l => l.id === V.id)) V.id = lines[0] ? lines[0].id : "";

  el.innerHTML = `
  <div class="page-head"><div><h1>Timelines</h1><p>Dates in order. Hide the years to test yourself, or play the Timeline game.</p></div>
    <a class="btn btn-secondary" href="#/play/timeline">${icon("play", { size: "sm" })}Timeline game</a></div>
  ${fallback && lines.length ? `<div class="notice notice-info mb4">${icon("info")}<div>Draft timelines built from dated questions — the curated timelines are being written.</div></div>` : ""}
  ${lines.length ? `<div class="filters"><label class="sr-only" for="tlsel">Timeline</label>
      <select class="select" id="tlsel" style="width:auto;max-width:100%">${lines.map(l => `<option value="${esc(l.id)}" ${l.id === V.id ? "selected" : ""}>${esc(l.title)} (${l.events.length})</option>`).join("")}</select>
      <button type="button" class="chip" id="tlhide" aria-pressed="${V.hide}">${icon("eye-off", { size: "sm" })}Hide years</button></div>
    <section class="card" id="tlbody" aria-live="polite"></section>`
  : emptyState({ icon: "timeline", title: "No timelines yet", text: "They appear as soon as dated questions are in the bank." })}`;
  if (!lines.length) return;
  const body = el.querySelector("#tlbody");
  const draw = () => {
    const l = lines.find(x => x.id === V.id);
    body.innerHTML = `<h2 class="card-title">${esc(l.title)}</h2>${l.note ? `<p class="muted small">${esc(l.note)}</p>` : ""}
      <ol class="tl">${l.events.map((e, i) => `<li>
        ${V.hide ? `<button type="button" class="yr hide linkbtn" data-yr="${i}" aria-label="Show year">${esc(e.y)}</button>` : `<span class="yr">${esc(e.y)}</span>`}
        <span class="ev">${e.item && BY_ID[e.item] ? `<a href="#/item/${esc(e.item)}">${esc(e.t)}</a>` : esc(e.t)}${e.note ? `<small>${esc(e.note)}</small>` : ""}</span></li>`).join("")}</ol>`;
  };
  draw();
  el.querySelector("#tlsel").addEventListener("change", e => { V.id = e.target.value; draw(); });
  el.querySelector("#tlhide").addEventListener("click", e => { V.hide = !V.hide; e.currentTarget.setAttribute("aria-pressed", V.hide); draw(); });
  body.addEventListener("click", e => { const b = e.target.closest("[data-yr]"); if (b) { b.classList.remove("hide"); b.removeAttribute("aria-label"); b.disabled = true; b.style.cursor = "default"; } });
}
