// #/cheat — half-sheet cheat sheet (8.5 × 5.5 in, two sides) on screen + print (CONTENT §10, PLAN §4.7). Owner: F1.
// Data: data/cheat.js → { front:[section], back:[section] } (also accepts v1's { a, b }).
//   section = ["Title", ["line with **bold**", …]]  or  { h|title, lines|items }   line = string | { t, flag }
import { ITEMS, DECKS } from "../../data/index.js?v=2.0.14";
import * as store from "../store.js?v=2.0.14";
import { esc, icon, md, toast } from "../ui/components.js?v=2.0.14";

export const title = "Cheat sheet";
const PDF = "aes150-midterm2-cheatsheet.pdf";
const MIN_PT = 6.5, MAX_PT = 10;

function normSide(side) {
  return (side || []).map(s => Array.isArray(s) ? { h: s[0], lines: s[1] || [] } : { h: s.h || s.title || "", lines: s.lines || s.items || [] })
    .map(s => ({ h: s.h, lines: s.lines.map(l => typeof l === "string" ? { t: l } : { t: l.t || l.text || "", flag: !!l.flag }) }));
}
const lineHtml = l => {
  let html = md(l.t).replace(/\s\?(?=\s|$|[,;·)])/g, ' <span class="q-flag" title="Unclear — double-check">?</span>');
  if (l.flag) html += ' <span class="q-flag" title="Unclear — double-check">?</span>';
  return html;
};
function draft() {               // until data/cheat.js lands: tier 1-2 answers by deck
  const pick = it => it.tier <= 2 && it.a && it.a.length <= 70;
  const short = it => (it.label || it.q.replace(/\s+/g, " ")).replace(/[?.]$/, "");
  const side = ids => DECKS.filter(d => ids.includes(d.n)).map(d => ({
    h: `D${d.n} ${d.name}`,
    lines: ITEMS.filter(i => i.deck === d.id && pick(i)).sort((a, b) => a.tier - b.tier || (b.n || 0) - (a.n || 0))
      .map(i => ({ t: `${short(i)} → **${i.a}**`, flag: i.conf === "unclear" })),
  })).filter(s => s.lines.length);
  return { front: side([7, 8, 9, 10]), back: side([11, 12, 13, 14]), draft: true };
}

export async function render(el) {
  let data = null;
  try { const m = await import("../../data/cheat.js?v=2.0.14"); data = m.default || m.CHEAT || null; } catch {}
  let front = normSide(data && (data.front || data.a)), back = normSide(data && (data.back || data.b));
  let isDraft = false;
  if (!front.length && !back.length) { const d = draft(); front = d.front; back = d.back; isDraft = true; }
  const titleA = (data && data.frontTitle) || "FRONT · People of color & expansion (decks 7-10)";
  const titleB = (data && data.backTitle) || "BACK · Immigrants (decks 11-14)";
  const C = store.data("cheat") || { mine: false };
  const hasPdf = await fetch(PDF, { method: "HEAD", cache: "no-store" }).then(r => r.ok && !/text\/html/.test(r.headers.get("content-type") || "")).catch(() => false);

  el.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">One half sheet · 8.5 × 5.5 in · front and back</div><h1>Cheat sheet</h1>
    <p><b>One half sheet, front and back.</b> The two boxes below are the two sides of the same sheet. Print at 100% (“Actual size”) and <b>two-sided</b> (flip on long edge) on letter paper, then cut along the dashed line. <b>Bold</b> words are the answers, spelled the way to write them. A <span style="color:var(--warn);font-weight:700">?</span> marks an answer we're not sure about.</p></div>
    <div class="row">
      <button type="button" class="chip" id="mine" aria-pressed="${!!C.mine}">${icon("target", { size: "sm" })}Add my misses to the back</button>
      ${hasPdf ? `<a class="btn btn-secondary" href="${PDF}" download>${icon("download", { size: "sm" })}PDF</a>` : `<button class="btn btn-secondary" type="button" disabled title="The PDF is generated at build time">${icon("download", { size: "sm" })}PDF soon</button>`}
      <button class="btn btn-primary" type="button" id="pr">${icon("printer", { size: "sm" })}Print</button></div></div>
  ${isDraft ? `<div class="notice notice-info mb4">${icon("info")}<div>Draft sheet generated from the most-asked questions — the hand-fitted version is being written.</div></div>` : ""}
  <div class="sheets">
    <div class="sheet-side">Front of the sheet</div>
    ${sheet("shA", titleA, front)}
    <div class="sheet-side">Back of the same sheet (flip it over)</div>
    ${sheet("shB", titleB, back)}
  </div>
  <p class="muted small center">If the sheet has to be handwritten, copy the bold words first — those are the answers.</p>`;

  el.querySelector("#pr").onclick = () => window.print();
  el.querySelector("#mine").onclick = e => { C.mine = !C.mine; store.data("cheat", C); e.currentTarget.setAttribute("aria-pressed", C.mine); layout(); };

  const fits = sh => { const b = sh.querySelector(".sheet-b"); return b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1; };
  const fit = sh => { let fs = MAX_PT + .1; do { fs = Math.round((fs - .1) * 10) / 10; sh.style.setProperty("--fs", fs + "pt"); } while (!fits(sh) && fs > MIN_PT); return fs; };
  const trim = sh => { const ps = [...sh.querySelectorAll(".sheet-b p")]; while (!fits(sh) && ps.length) { const p = ps.pop(); const h5 = p.previousElementSibling; p.remove(); if (h5 && h5.tagName === "H5" && (!h5.nextElementSibling || h5.nextElementSibling.tagName === "H5")) h5.remove(); } };
  function layout() {
    const A = el.querySelector("#shA"), B = el.querySelector("#shB"); if (!A) return;
    B.querySelector(".sheet-b").innerHTML = body(back);
    fit(A); if (isDraft && !fits(A)) trim(A);
    const fb = fit(B); if (isDraft && !fits(B)) trim(B);
    if (C.mine) {
      const ids = store.mistakes(16).map(id => ITEMS.find(i => i.id === id)).filter(Boolean);
      const b = B.querySelector(".sheet-b");
      if (ids.length) {
        if (fb > 8.4) B.style.setProperty("--fs", "8.4pt");
        const h = document.createElement("h5"); h.textContent = "My misses"; b.append(h);
        if (!fits(B)) h.remove();
        else for (const it of ids) {
          const p = document.createElement("p"); p.className = "mine";
          const q = (it.label || it.q).replace(/\s+/g, " ");
          p.innerHTML = `${esc(q.length > 60 ? q.slice(0, 58) + "…" : q)} → <b>${esc(it.a)}</b>`;
          b.append(p); if (!fits(B)) { p.remove(); break; }
        }
      } else toast("No misses yet — answer some questions in Learn first.", { kind: "warn" });
    }
    scale();
  }
  function scale() {
    for (const w of el.querySelectorAll(".sheet-wrap")) {
      const s = w.querySelector(".sheet-scale"), sh = w.querySelector(".sheet");
      const z = Math.min(1, w.clientWidth / sh.offsetWidth);
      s.style.transform = z < 1 ? `scale(${z})` : "";
      w.style.height = z < 1 ? Math.ceil(sh.offsetHeight * z) + "px" : "";
    }
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(layout);
  const onResize = () => scale();
  window.addEventListener("resize", onResize);
  return () => window.removeEventListener("resize", onResize);
}
function body(side) { return side.map(s => `<h5>${esc(s.h)}</h5>` + s.lines.map(l => `<p>${lineHtml(l)}</p>`).join("")).join(""); }
function sheet(id, label, side) {
  return `<div class="sheet-wrap"><div class="sheet-scale"><div class="sheet" id="${id}" role="region" aria-label="${esc(label)}">
    <div class="sheet-h"><span>AES 150 · Midterm 2</span><span>${esc(label)}</span></div>
    <div class="sheet-b">${body(side)}</div></div></div></div>`;
}
