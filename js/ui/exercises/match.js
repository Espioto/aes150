// Match: select a clue, then its answer (or the other way round). Arrow keys move, Space selects (Enter = Check),
// selecting a paired tile un-pairs it. Ready when every clue is paired; then focus jumps to Check.
import { el, markEl, roving } from "./_util.js?v=2.0.11";
export function render({ root, ex, setReady, focusCheck }) {
  const d = ex.data;
  const pairs = {};                 // leftKey -> rightKey
  let selL = null, selR = null;
  const grid = el("div", { class: "ex-match", role: "group", "aria-label": "Match clues to answers" });
  const L = d.left.map(x => el("button", { class: "tile tile-l", type: "button", "data-k": x.k, onclick: () => pickL(x.k) }, el("span", { class: "pairno", "aria-hidden": "true" }), el("span", { class: "tile-t" }, x.t)));
  const Rt = d.right.map(x => el("button", { class: "tile tile-r", type: "button", "data-k": x.k, onclick: () => pickR(x.k) }, el("span", { class: "pairno", "aria-hidden": "true" }), el("span", { class: "tile-t" }, x.t)));
  grid.append(el("div", { class: "col-h" }, "Clue"), el("div", { class: "col-h" }, "Answer"));
  const n = Math.max(L.length, Rt.length);
  const order = [];
  for (let i = 0; i < n; i++) { if (L[i]) { grid.append(L[i]); order.push(L[i]); } else grid.append(el("span")); if (Rt[i]) { grid.append(Rt[i]); order.push(Rt[i]); } else grid.append(el("span")); }
  root.append(grid);
  const nav = roving(() => order, { cols: 2 });
  const rightOf = rk => Object.keys(pairs).find(l => pairs[l] === rk);
  function pickL(k) {
    if (pairs[k] !== undefined && selL !== k) { delete pairs[k]; selL = k; }
    else selL = selL === k ? null : k;
    if (selL && selR) link(selL, selR); paint();
  }
  function pickR(k) {
    const l = rightOf(k);
    if (l !== undefined && selR !== k) { delete pairs[l]; selR = k; }
    else selR = selR === k ? null : k;
    if (selL && selR) link(selL, selR); paint();
  }
  function link(l, r) { const old = rightOf(r); if (old !== undefined) delete pairs[old]; pairs[l] = r; selL = selR = null; }
  function paint() {
    const keys = d.left.map(x => x.k).filter(k => pairs[k] !== undefined);
    L.forEach(b => { const k = b.dataset.k, no = keys.indexOf(k); b.classList.toggle("sel", selL === k); b.classList.toggle("paired", no >= 0); b.querySelector(".pairno").textContent = no >= 0 ? String(no + 1) : ""; b.setAttribute("aria-pressed", String(selL === k)); b.setAttribute("aria-label", `${b.querySelector(".tile-t").textContent}${no >= 0 ? `, paired with ${d.right.find(r => r.k === pairs[k]).t}` : ""}`); });
    Rt.forEach(b => { const k = b.dataset.k, l = rightOf(k), no = l !== undefined ? keys.indexOf(l) : -1; b.classList.toggle("sel", selR === k); b.classList.toggle("paired", no >= 0); b.querySelector(".pairno").textContent = no >= 0 ? String(no + 1) : ""; b.setAttribute("aria-pressed", String(selR === k)); });
    const done = d.left.every(x => pairs[x.k] !== undefined);
    setReady(done);
    if (done && document.activeElement && grid.contains(document.activeElement)) focusCheck();
  }
  paint();
  return {
    focus() { L[0] && L[0].focus(); },
    key(e) { return nav(e); },
    response: () => ({ pairs: { ...pairs } }),
    reveal(g) {
      const wrong = new Set((g.detail && g.detail.wrong) || []);
      L.forEach(b => { b.disabled = true; markEl(b, !wrong.has(b.dataset.k), wrong.has(b.dataset.k) ? "Mismatched" : "Right"); });
      Rt.forEach(b => b.disabled = true);
      if (wrong.size) root.append(el("p", { class: "hint" }, "The right pairs are in the answer panel below."));
    },
  };
}
