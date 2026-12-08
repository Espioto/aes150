// #/grid — Group Grid: for every group, know who / from / push / pull / settled / jobs / stereotype / hostility / exclusion (CONTENT §6). Owner: F1.
import { ITEMS, BY_ID } from "../../data/index.js?v=2.0.0-dev.2";
import { esc, icon, emptyState, deckTag } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "Group Grid";
const DEFAULT_FACETS = ["who", "from", "push", "pull", "settled", "jobs", "stereotype", "hostility", "exclusion"];
const LABEL = { who: "Who came", from: "From", push: "Push", pull: "Pull", settled: "Settled", jobs: "Jobs", stereotype: "Stereotype / “peril”", hostility: "Hostility", exclusion: "Exclusion",
  contact: "Contact", monarchy: "Monarchy", overthrow: "Overthrow", annexation: "Annexation", statehood: "Statehood", religion: "Religion" };
let LABELS = LABEL;                       // data/groups.js FACET_LABELS wins when present
const label = f => LABELS[f] || (f.charAt(0).toUpperCase() + f.slice(1));
const V = { view: "table", group: "", quiz: false };

function normCell(v) {
  if (v == null) return [];
  if (typeof v === "string") return [{ t: v, items: [] }];
  if (Array.isArray(v)) return v.flatMap(normCell);
  if (typeof v === "object") return [{ t: v.t || v.text || "", items: v.items || (v.item ? [v.item] : []) }];
  return [];
}
function fromItems() {            // fallback until data/groups.js lands: items that carry group + facet
  const g = {};
  for (const it of ITEMS) {
    if (!it.group || !it.facet) continue;
    const x = g[it.group] || (g[it.group] = { id: it.group.toLowerCase().replace(/\W+/g, "-"), name: it.group, deck: it.deck, cells: {} });
    (x.cells[it.facet] = x.cells[it.facet] || []).push({ t: it.a, items: [it.id] });
  }
  return Object.values(g);
}

export async function render(el) {
  let groups = [], facets = DEFAULT_FACETS, fallback = false;
  try {
    const m = await import("../../data/groups.js?v=2.0.0-dev.2");
    groups = m.GROUPS || (Array.isArray(m.default) ? m.default : (m.default && m.default.GROUPS)) || [];
    facets = m.FACETS || (m.default && m.default.FACETS) || DEFAULT_FACETS;
    const fl = m.FACET_LABELS || (m.default && m.default.FACET_LABELS); if (fl) LABELS = { ...LABEL, ...fl };
  } catch {}
  if (!groups.length) { groups = fromItems(); fallback = true; }
  groups = groups.map(g => ({ ...g, cells: Object.fromEntries(Object.entries(g.cells || {}).map(([k, v]) => [k, normCell(v)])) }));
  // each group's own column list: its `facets` (e.g. Hawaiians: contact … statehood) or the shared FACETS, plus any extra cell keys
  const facetsOf = g => { const base = Array.isArray(g.facets) && g.facets.length ? g.facets : facets; return [...base, ...Object.keys(g.cells).filter(f => !base.includes(f))]; };
  if (!V.group || !groups.find(g => g.id === V.group)) V.group = groups[0] ? groups[0].id : "";

  el.innerHTML = `
  <div class="page-head"><div><h1>Group Grid</h1>
    <p>The review sheet says: for every group, know who came, from where, why they left, why they came, where they settled, their jobs, the stereotype and the hostility they met.</p></div></div>
  ${fallback && groups.length ? `<div class="notice notice-info mb4">${icon("info")}<div>Draft grid built from the question bank — the full grid is being written.</div></div>` : ""}
  ${groups.length ? `<div class="filters">
    <div class="seg" role="group" aria-label="View"><button type="button" data-view="table" aria-pressed="${V.view === "table"}">Table</button><button type="button" data-view="group" aria-pressed="${V.view === "group"}">One group</button></div>
    <button type="button" class="chip" id="gquiz" aria-pressed="${V.quiz}">${icon("eye-off", { size: "sm" })}Quiz me (hide cells)</button>
  </div><div id="gbody"></div>` : emptyState({ icon: "grid", title: "The Group Grid is on its way", text: "It is being filled in from the slides. Browse the decks meanwhile.", action: `<a class="btn btn-primary" href="#/browse">Browse</a>` })}`;
  if (!groups.length) return;
  const body = el.querySelector("#gbody");

  const cellHtml = (cell, key) => {
    if (!cell || !cell.length) return `<span class="faint">—</span>`;
    if (V.quiz) return `<button type="button" class="linkbtn cell-hidden" data-reveal="${esc(key)}">Show</button>`;
    return cellInner(cell);
  };
  const cellInner = cell => cell.length === 1 ? linkify(cell[0]) : `<ul>${cell.map(c => `<li>${linkify(c)}</li>`).join("")}</ul>`;
  const linkify = c => {
    const ids = (c.items || []).filter(id => BY_ID[id]);
    return ids.length ? `<a href="#/item/${esc(ids[0])}">${esc(c.t)}</a>` : esc(c.t);
  };
  const keyOf = (g, f) => `${g.id}|${f}`;
  const cellByKey = k => { const [gid, f] = k.split("|"); const g = groups.find(x => x.id === gid); return g && g.cells[f]; };

  function draw() {
    if (V.view === "table") {
      // one table per column set: the immigrant groups share FACETS; groups with their own facets (Hawaiians) get their own table
      const sets = [];
      for (const g of groups) { const fs = facetsOf(g), k = fs.join("|"); let s = sets.find(x => x.k === k); if (!s) sets.push(s = { k, fs, gs: [] }); s.gs.push(g); }
      const table = (s, n) => {
        const cols = s.fs.filter(f => s.gs.some(g => g.cells[f] && g.cells[f].length));
        const own = s.k !== facets.join("|") && sets.length > 1;
        const name = own ? s.gs.map(g => g.name).join(", ") : "Group Grid";
        const note = own ? s.gs.map(g => g.note).filter(Boolean).join(" ") : "";
        return `${own ? `<h2 class="mt5 mb2" id="gt${n}">${esc(name)}</h2>${note ? `<p class="muted small">${esc(note)}</p>` : ""}` : ""}
        <div class="matrix-wrap" tabindex="0" role="region" aria-label="${esc(name)} table (scrolls sideways)">
        <table class="matrix"><thead><tr><th scope="col">Group</th>${cols.map(f => `<th scope="col">${esc(label(f))}</th>`).join("")}</tr></thead>
        <tbody>${s.gs.map(g => `<tr><th scope="row">${esc(g.name)}</th>${cols.map(f => `<td>${cellHtml(g.cells[f], keyOf(g, f))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      };
      body.innerHTML = sets.map(table).join("") + `<p class="faint small mt2">Scroll sideways for more columns. Tap an underlined fact to open its question.</p>`;
    } else {
      const g = groups.find(x => x.id === V.group) || groups[0];
      const fs = facetsOf(g).filter(f => g.cells[f] && g.cells[f].length);
      body.innerHTML = `<div class="row mb4" role="group" aria-label="Group">${groups.map(x => `<button type="button" class="chip" data-group="${esc(x.id)}" aria-pressed="${x.id === g.id}">${esc(x.name)}</button>`).join("")}</div>
        <section class="card group-card" aria-labelledby="gh"><div class="spread mb2"><h2 id="gh" class="mb0">${esc(g.name)}</h2>${g.deck ? deckTag(g.deck) : ""}</div>${g.note ? `<p class="muted small">${esc(g.note)}</p>` : ""}
        ${fs.map(f => `<div class="facet"><b>${esc(label(f))}</b><div>${cellHtml(g.cells[f], keyOf(g, f))}</div></div>`).join("")}</section>`;
    }
  }
  draw();
  el.addEventListener("click", e => {
    const v = e.target.closest("[data-view]");
    if (v) { V.view = v.dataset.view; el.querySelectorAll("[data-view]").forEach(x => x.setAttribute("aria-pressed", String(x === v))); draw(); return; }
    const gb = e.target.closest("[data-group]"); if (gb) { V.group = gb.dataset.group; draw(); return; }
    const r = e.target.closest("[data-reveal]");
    if (r) { const span = document.createElement("span"); span.innerHTML = cellInner(cellByKey(r.dataset.reveal)); r.replaceWith(span); return; }
    if (e.target.closest("#gquiz")) { V.quiz = !V.quiz; e.target.closest("#gquiz").setAttribute("aria-pressed", V.quiz); draw(); }
  });
}
