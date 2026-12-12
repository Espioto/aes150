// Shared helpers for exercise renderers (F2). No state.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}
export const svg = (name, label = "") => `<svg class="ic ic-sm" ${label ? `role="img" aria-label="${esc(label)}"` : `aria-hidden="true"`}><use href="img/icons.svg?v=2.0.15#i-${name}"/></svg>`;
/** mark element as right/wrong with an icon + word (never colour alone, §2.7) */
export function markEl(node, ok, word) {
  node.classList.remove("right", "wrong", "sel"); node.classList.add(ok ? "right" : "wrong");
  if (!node.querySelector(".mark")) node.append(el("span", { class: "mark", html: `${svg(ok ? "check" : "x")}<span>${esc(word || (ok ? "Right" : "Wrong"))}</span>` }));
}
export function picture(src, alt) {
  return el("figure", { class: "ex-pic" }, el("img", { src, alt: alt || "Picture from the slides", loading: "eager", decoding: "async" }));
}
/** roving focus over a list of buttons with arrow keys; returns a keydown handler */
export function roving(getNodes, { cols = 1 } = {}) {
  return e => {
    const nodes = getNodes(); const i = nodes.indexOf(document.activeElement); if (i < 0) return false;
    let j = -1;
    if (e.key === "ArrowDown") j = Math.min(nodes.length - 1, i + cols);
    else if (e.key === "ArrowUp") j = Math.max(0, i - cols);
    else if (e.key === "ArrowRight" && cols > 1) j = Math.min(nodes.length - 1, i + 1);
    else if (e.key === "ArrowLeft" && cols > 1) j = Math.max(0, i - 1);
    else if (e.key === "Home") j = 0; else if (e.key === "End") j = nodes.length - 1;
    if (j < 0 || j === i) return false;
    nodes[j].focus(); e.preventDefault(); return true;
  };
}
export const INPUT_ATTRS = { autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: "false" };

/** task text with NOT / only one highlighted so nobody misses the twist */
export function taskHtml(t) { return esc(t).replace(/\bNOT\b/g, '<mark class="ex-neg">NOT</mark>').replace(/\b(Only one)\b/g, '<strong class="ex-em">$1</strong>'); }
