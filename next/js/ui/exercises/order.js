// Order: rows with up/down buttons; Alt+↑/↓ moves the focused row; ↑/↓ moves focus. Years shown after Check.
import { el, svg, markEl } from "./_util.js?v=2.0.0-dev.3";
export function render({ root, ex, setReady }) {
  const d = ex.data;
  let rows = d.rows.slice();
  const ol = el("ol", { class: "ex-order", "aria-label": "Rows to put in order" });
  root.append(ol);
  let focusK = rows[0] && rows[0].k;
  function draw(keepFocus) {
    ol.innerHTML = "";
    rows.forEach((r, i) => {
      const up = el("button", { class: "btn btn-ghost btn-icon mv", type: "button", "aria-label": `Move “${r.t}” up`, disabled: i === 0 ? true : null, html: svg("arrow-up"), onclick: () => move(i, -1) });
      const dn = el("button", { class: "btn btn-ghost btn-icon mv", type: "button", "aria-label": `Move “${r.t}” down`, disabled: i === rows.length - 1 ? true : null, html: svg("arrow-down"), onclick: () => move(i, 1) });
      const li = el("li", { class: "orow", tabindex: "0", "data-k": r.k, "aria-label": `${i + 1}. ${r.t}. Alt plus arrow keys to move.` },
        el("span", { class: "onum", "aria-hidden": "true" }, String(i + 1)),
        el("span", { class: "otext" }, el("span", { class: "tile-t" }, r.t), r.sub ? el("span", { class: "osub" }, r.sub) : null),
        el("span", { class: "obtns" }, up, dn));
      li.addEventListener("focus", () => focusK = r.k);
      ol.append(li);
    });
    if (keepFocus) { const n = ol.querySelector(`[data-k="${CSS.escape(focusK)}"]`); n && n.focus(); }
  }
  function move(i, dir) {
    const j = i + dir; if (j < 0 || j >= rows.length) return;
    focusK = rows[i].k; [rows[i], rows[j]] = [rows[j], rows[i]]; draw(true);
    const live = document.getElementById("live"); if (live) live.textContent = `${rows[j].t} moved to position ${j + 1}`;
  }
  draw(false);
  setReady(true);
  return {
    focus() { const n = ol.querySelector(".orow"); n && n.focus(); },
    key(e) {
      const li = document.activeElement && document.activeElement.closest && document.activeElement.closest(".orow");
      if (!li || !ol.contains(li)) return false;
      const i = rows.findIndex(r => r.k === li.dataset.k);
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { move(i, e.key === "ArrowUp" ? -1 : 1); return true; }
      if (!e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { const n = ol.children[i + (e.key === "ArrowUp" ? -1 : 1)]; if (n) { n.focus(); return true; } }
      return false;
    },
    response: () => ({ order: rows.map(r => r.k) }),
    reveal() {
      [...ol.children].forEach((li, i) => {
        li.querySelectorAll("button").forEach(b => b.remove()); li.removeAttribute("tabindex");
        const r = rows[i]; const ok = d.answer[i] === r.k;
        if (r.y) li.querySelector(".otext").append(el("span", { class: "oyear" }, String(r.y)));
        markEl(li, ok, ok ? "Right place" : `Belongs at ${d.answer.indexOf(r.k) + 1}`);
      });
    },
  };
}
