// True / False — keys T / F answer immediately.
import { el, markEl, roving } from "./_util.js?v=2.0.0-dev.1";
export function render({ root, ex, setReady, submit }) {
  let val = null;
  const box = el("div", { class: "ex-tf", role: "group", "aria-label": "True or false" });
  const mk = (v, label, key) => el("button", { class: "opt opt-tf", type: "button", "aria-pressed": "false", onclick: () => choose(v) }, el("span", { class: "key", "aria-hidden": "true" }, key), el("span", { class: "opt-t" }, label));
  const bT = mk(true, "True", "T"), bF = mk(false, "False", "F");
  box.append(bT, bF); root.append(box);
  const nav = roving(() => [bT, bF], { cols: 2 });
  function choose(v) { val = v; bT.classList.toggle("sel", v); bF.classList.toggle("sel", !v); bT.setAttribute("aria-pressed", String(v)); bF.setAttribute("aria-pressed", String(!v)); setReady(true); submit(); }
  return {
    focus() { bT.focus(); },
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const k = e.key.toLowerCase();
      if (k === "t" || k === "1") { choose(true); return true; }
      if (k === "f" || k === "2") { choose(false); return true; }
      return nav(e);
    },
    response: () => ({ value: val }),
    reveal() {
      const d = ex.data; [bT, bF].forEach(b => b.disabled = true);
      const right = d.value ? bT : bF, wrong = d.value ? bF : bT;
      markEl(right, true, val === d.value ? "Your answer — right" : "Right answer");
      if (val !== null && val !== d.value) markEl(wrong, false, "Your answer");
    },
  };
}
