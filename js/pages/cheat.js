// #/cheat — half-sheet cheat sheet (8.5 × 5.5 in, ONE side — confirmed by the class) on screen + print (CONTENT §10, PLAN §4.7). Owner: F1.
// Data: data/cheat.js → { front:[section], back:[section] } (also accepts v1's { a, b }).
//   section = ["Title", ["line with **bold**", …]]  or  { h|title, lines|items }   line = string | { t, flag }
import { ITEMS, DECKS } from "../../data/index.js?v=2.0.16";
import * as store from "../store.js?v=2.0.16";
import { esc, icon, md, toast } from "../ui/components.js?v=2.0.16";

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
  return { front: side([7, 8, 9, 10, 11, 12, 13, 14]), back: [], draft: true };
}

export async function render(el) {
  let data = null;
  try { const m = await import("../../data/cheat.js?v=2.0.16"); data = m.default || m.CHEAT || null; } catch {}
  let front = normSide(data && (data.front || data.a)), back = normSide(data && (data.back || data.b));
  let isDraft = false;
  if (!front.length && !back.length) { const d = draft(); front = d.front; back = d.back; isDraft = true; }
  const titleA = (data && (data.title || data.frontTitle)) || "Decks 7-14";
  const hasPdf = await fetch(PDF, { method: "HEAD", cache: "no-store" }).then(r => r.ok && !/text\/html/.test(r.headers.get("content-type") || "")).catch(() => false);

  el.innerHTML = `
  <div class="page-head"><div><div class="eyebrow">Half sheet · 8.5 × 5.5 in · one side</div><h1>Cheat sheet</h1>
    <p>One side of a half sheet. Print at 100% (“Actual size”) on letter paper and cut along the dashed line. <b>Bold</b> words are the answers, spelled the way to write them. A <span style="color:var(--warn);font-weight:700">?</span> marks an answer we're not sure about.</p></div>
    <div class="row">
      ${hasPdf ? `<a class="btn btn-secondary" href="${PDF}" download>${icon("download", { size: "sm" })}PDF</a>` : ""}
      <button class="btn btn-primary" type="button" id="pr">${icon("printer", { size: "sm" })}Print</button></div></div>
  ${isDraft ? `<div class="notice notice-info mb4">${icon("info")}<div>Draft sheet generated from the most-asked questions — the hand-fitted version is being written.</div></div>` : ""}
  <div class="sheets">
    ${sheet("shA", titleA, front.length ? front : back)}
  </div>`;

  el.querySelector("#pr").onclick = () => window.print();

  const fits = sh => { const b = sh.querySelector(".sheet-b"); return b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1; };
  const fit = sh => { let fs = MAX_PT + .1; do { fs = Math.round((fs - .1) * 10) / 10; sh.style.setProperty("--fs", fs + "pt"); } while (!fits(sh) && fs > MIN_PT); return fs; };
  const trim = sh => { const ps = [...sh.querySelectorAll(".sheet-b p")]; while (!fits(sh) && ps.length) { const p = ps.pop(); const h5 = p.previousElementSibling; p.remove(); if (h5 && h5.tagName === "H5" && (!h5.nextElementSibling || h5.nextElementSibling.tagName === "H5")) h5.remove(); } };
  function layout() {
    const A = el.querySelector("#shA"); if (!A) return;
    fit(A); if (isDraft && !fits(A)) trim(A);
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
    <div class="sheet-b cols4">${body(side)}</div></div></div></div>`;
}
