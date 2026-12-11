// Cloze with a word bank: click a word to put it in the active blank; click a filled blank to empty it.
// Keyboard: Tab to the bank words, Space places (Enter = Check); number keys 1-9 also place bank word n.
import { el, markEl, picture } from "./_util.js?v=2.0.12";
export function render({ root, ex, setReady, focusCheck }) {
  const d = ex.data;
  const fills = d.blanks.map(() => null);       // bank index per blank
  let active = 0;
  if (d.img) root.append(picture(d.img, d.alt));
  const text = el("p", { class: "ex-cloze" });
  const blankEls = [];
  d.segs.forEach(s => {
    if (typeof s === "string") { s.split("\n").forEach((part, i) => { if (i) text.append(el("br")); text.append(part); }); return; }
    const b = el("button", { class: "blank", type: "button", "data-b": s.b, onclick: () => { if (fills[s.b] != null) { fills[s.b] = null; } active = s.b; paint(); } }, "\u00a0");
    blankEls[s.b] = b; text.append(b);
  });
  const bank = el("div", { class: "ex-bank", role: "group", "aria-label": "Word bank" });
  const words = d.bank.map((w, i) => el("button", { class: "chip bankw", type: "button", onclick: () => put(i) }, el("span", { class: "key", "aria-hidden": "true" }, String(i + 1)), w));
  words.forEach(w => bank.append(w));
  root.append(text, bank);
  function put(i) {
    if (fills.includes(i)) return;
    if (fills[active] != null) { const e = fills.findIndex(f => f == null); if (e < 0) return; active = e; }
    fills[active] = i;
    const next = fills.findIndex(f => f == null); if (next >= 0) active = next;
    paint();
    if (fills.every(f => f != null)) focusCheck(); else { const w = words.find((_, k) => !fills.includes(k)); w && w.focus(); }
  }
  function paint() {
    blankEls.forEach((b, i) => {
      b.textContent = fills[i] != null ? d.bank[fills[i]] : "\u00a0";
      b.classList.toggle("filled", fills[i] != null); b.classList.toggle("active", i === active && fills[i] == null);
      b.setAttribute("aria-label", fills[i] != null ? `Blank ${i + 1}: ${d.bank[fills[i]]} — press to empty` : `Blank ${i + 1}: empty`);
    });
    words.forEach((w, i) => { const used = fills.includes(i); w.disabled = used; w.classList.toggle("used", used); });
    setReady(fills.every(f => f != null));
  }
  paint();
  return {
    focus() { words[0] && words[0].focus(); },
    key(e) {
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = +e.key - 1; if (words[i]) { put(i); return true; } }
      if (e.key === "Backspace" && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { const last = fills.map((f, i) => f != null ? i : -1).filter(i => i >= 0).pop(); if (last != null) { fills[last] = null; active = last; paint(); return true; } }
      return false;
    },
    response: () => ({ fills: fills.map(f => f == null ? "" : d.bank[f]) }),
    reveal(g) {
      const wrong = new Set((g.detail && g.detail.wrong) || []);
      blankEls.forEach((b, i) => { b.disabled = true; if (wrong.has(i)) { markEl(b, false, ""); b.append(el("span", { class: "fix" }, d.blanks[i])); } else markEl(b, true, ""); });
      words.forEach(w => w.disabled = true);
    },
  };
}
