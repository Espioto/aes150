// Sort: drag each card into a box (mouse or touch). Also: tap a card, then tap a box — or press 1-4 with a card focused
// (0 / Backspace puts it back in the pile). Cards can be moved between boxes until Check. After Check, every card in
// the right box turns green and every card in the wrong box turns red, labelled with the box it belongs in.
import { el, markEl, roving } from "./_util.js?v=2.0.1";

export function render({ root, ex, setReady, focusCheck }) {
  const d = ex.data;
  const placed = d.cards.map(() => null);   // box index, or null while still in the pile
  let sel = null, locked = false;
  const wrap = el("div", { class: "ex-sort ex-sort-dnd" });

  const pile = el("div", { class: "sort-pile", "data-box": "pile", role: "group", "aria-label": "Cards to sort" });
  const pileEmpty = el("p", { class: "sort-pile-empty" }, "All sorted — press Check.");
  const boxes = d.buckets.map((b, i) => {
    const drop = el("div", { class: "sort-drop" });
    const box = el("div", { class: "sort-box", "data-box": String(i), role: "group", "aria-label": `Box ${i + 1}: ${b}` },
      el("div", { class: "sort-box-h" },
        el("span", { class: "key", "aria-hidden": "true" }, String(i + 1)),
        el("span", { class: "sort-box-t" }, b),
        el("span", { class: "sort-box-n" })),
      drop);
    box.addEventListener("click", e => { if (e.target.closest(".sort-card")) return; if (sel != null) place(sel, i); });
    return { box, drop };
  });
  const boxesEl = el("div", { class: "sort-boxes" + (d.buckets.length > 2 ? " sort-boxes-many" : "") }, ...boxes.map(b => b.box));

  const cards = d.cards.map((c, i) => {
    const n = el("button", { class: "tile sort-card", type: "button", "data-i": String(i) }, el("span", { class: "tile-t" }, c.t));
    n.addEventListener("click", () => { if (locked || n.dataset.dragged) return; sel = sel === i ? null : i; paint(); });
    n.addEventListener("pointerdown", e => startDrag(e, i));
    return n;
  });
  cards.forEach(c => pile.append(c));
  pile.append(pileEmpty);
  pile.addEventListener("click", e => { if (e.target.closest(".sort-card")) return; if (sel != null && placed[sel] != null) place(sel, null); });

  wrap.append(
    el("p", { class: "hint ex-sort-hint" }, "Or tap a card, then tap a box. Keys ", el("kbd", {}, "1"), "–", el("kbd", {}, String(d.buckets.length)), " work too."),
    pile, boxesEl);
  root.append(wrap);
  const nav = roving(() => cards.filter(c => !c.disabled), { cols: 1 });

  /* ---------- drag with pointer events (mouse, pen and touch) ---------- */
  let drag = null;
  function startDrag(e, i) {
    if (locked || (e.pointerType === "mouse" && e.button !== 0)) return;
    const n = cards[i];
    drag = { i, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, ghost: null, over: null, dx: 0, dy: 0 };
    try { n.setPointerCapture(e.pointerId); } catch {}
    n.addEventListener("pointermove", moveDrag);
    n.addEventListener("pointerup", endDrag);
    n.addEventListener("pointercancel", endDrag);
  }
  function moveDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const n = cards[drag.i];
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      drag.on = true;
      const r = n.getBoundingClientRect();
      drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top;
      drag.ghost = n.cloneNode(true);
      drag.ghost.classList.add("sort-ghost"); drag.ghost.setAttribute("aria-hidden", "true");
      drag.ghost.style.width = r.width + "px";
      document.body.append(drag.ghost);
      n.classList.add("is-dragging"); wrap.classList.add("is-dragging");
    }
    e.preventDefault();
    // auto-scroll near the top/bottom edge so boxes below the fold can be reached on phones
    const edge = 70; if (e.clientY > innerHeight - edge) scrollBy(0, 14); else if (e.clientY < edge) scrollBy(0, -14);
    drag.ghost.style.transform = `translate(${e.clientX - drag.dx}px, ${e.clientY - drag.dy}px) rotate(-2deg)`;
    const over = targetAt(e.clientX, e.clientY);
    if (over !== drag.over) { if (drag.over) drag.over.classList.remove("is-over"); drag.over = over; if (over) over.classList.add("is-over"); }
  }
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d0 = drag; drag = null;
    const n = cards[d0.i];
    n.removeEventListener("pointermove", moveDrag); n.removeEventListener("pointerup", endDrag); n.removeEventListener("pointercancel", endDrag);
    if (!d0.on) return;                              // a plain tap: the click handler selects the card
    n.dataset.dragged = "1"; setTimeout(() => { delete n.dataset.dragged; }, 50);
    d0.ghost.remove(); n.classList.remove("is-dragging"); wrap.classList.remove("is-dragging");
    if (d0.over) d0.over.classList.remove("is-over");
    const t = e && e.type === "pointerup" ? targetAt(e.clientX, e.clientY) : null;
    if (t) place(d0.i, t.dataset.box === "pile" ? null : +t.dataset.box, true);
  }
  function targetAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    const t = hit && hit.closest(".sort-box, .sort-pile");
    return t && wrap.contains(t) ? t : null;
  }

  /* ---------- placing ---------- */
  function place(i, b, byDrag) {
    if (locked) return;
    placed[i] = b;
    (b == null ? pile : boxes[b].drop).append(cards[i]);
    pile.append(pileEmpty);
    const left = placed.findIndex(p => p == null);
    sel = null;                                      // tap a card to pick it; keyboard users get focus on the next unsorted card
    paint();
    if (placed.every(p => p != null)) focusCheck();
    else if (!byDrag && left >= 0) cards[left].focus();
  }
  function paint() {
    cards.forEach((c, i) => {
      c.classList.toggle("sel", i === sel); c.setAttribute("aria-pressed", String(i === sel));
      c.setAttribute("aria-label", `${d.cards[i].t} — ${placed[i] != null ? "in " + d.buckets[placed[i]] : "not sorted yet"}`);
    });
    boxes.forEach((b, i) => {
      b.box.querySelector(".sort-box-n").textContent = String(placed.filter(p => p === i).length);
      b.box.classList.toggle("can-drop", sel != null && placed[sel] !== i);
    });
    const allIn = placed.every(p => p != null);
    pile.classList.toggle("is-empty", allIn);
    setReady(allIn);
  }
  paint();

  return {
    focus() { const f = cards.find((c, i) => placed[i] == null) || cards[0]; f && f.focus(); },
    key(e) {
      if (locked) return false;
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const b = +e.key - 1; if (b >= d.buckets.length) return false;
        const f = cards.indexOf(document.activeElement); const i = f >= 0 ? f : sel;
        if (i == null) return false;
        place(i, b); return true;
      }
      if (e.key === "0" || e.key === "Backspace") { const f = cards.indexOf(document.activeElement); if (f >= 0 && placed[f] != null) { place(f, null); return true; } }
      return nav(e);
    },
    response: () => ({ placed: placed.slice() }),
    reveal() {
      locked = true; sel = null;
      cards.forEach((c, i) => {
        c.disabled = true; c.classList.remove("sel");
        const right = d.cards[i].b; const ok = placed[i] === right;
        markEl(c, ok, ok ? "Right box" : `Belongs in: ${d.buckets[right]}`);
      });
      boxes.forEach(b => b.box.classList.remove("can-drop"));
      wrap.classList.add("is-revealed");
    },
  };
}
