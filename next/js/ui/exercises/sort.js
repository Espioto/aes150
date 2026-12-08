// Sort: pick a card, then its bucket (click the bucket, or press 1-4). Cards can be moved again until Check.
import { el, markEl, roving } from "./_util.js?v=2.0.0-dev.1";
export function render({ root, ex, setReady, focusCheck }) {
  const d = ex.data;
  const placed = d.cards.map(() => null);
  let sel = 0;
  const wrap = el("div", { class: "ex-sort" });
  const bucketsEl = el("div", { class: "ex-buckets", role: "group", "aria-label": "Buckets" });
  const bBtns = d.buckets.map((b, i) => el("button", { class: "bucket", type: "button", onclick: () => place(i) }, el("span", { class: "key", "aria-hidden": "true" }, String(i + 1)), el("span", { class: "bucket-t" }, b), el("span", { class: "bucket-n" })));
  bBtns.forEach(b => bucketsEl.append(b));
  const cardsEl = el("div", { class: "ex-cards", role: "group", "aria-label": "Cards — pick one, then press 1 to " + d.buckets.length });
  const cards = d.cards.map((c, i) => el("button", { class: "tile card-s", type: "button", onclick: () => { sel = i; paint(); } }, el("span", { class: "tile-t" }, c.t), el("span", { class: "where" })));
  cards.forEach(c => cardsEl.append(c));
  wrap.append(cardsEl, el("p", { class: "hint ex-sort-hint" }, "Pick a card, then a bucket — or press ", el("kbd", {}, "1"), "–", el("kbd", {}, String(d.buckets.length)), "."), bucketsEl);
  root.append(wrap);
  const nav = roving(() => cards, { cols: 1 });
  function place(b) {
    if (sel == null) return;
    placed[sel] = b;
    const next = placed.findIndex((p, i) => p == null && i > sel); const any = placed.findIndex(p => p == null);
    sel = next >= 0 ? next : any >= 0 ? any : sel;
    paint();
    if (placed.every(p => p != null)) focusCheck(); else cards[sel] && cards[sel].focus();
  }
  function paint() {
    cards.forEach((c, i) => {
      c.classList.toggle("sel", i === sel); c.setAttribute("aria-pressed", String(i === sel));
      c.querySelector(".where").textContent = placed[i] != null ? d.buckets[placed[i]] : "";
      c.classList.toggle("placed", placed[i] != null);
      c.setAttribute("aria-label", `${d.cards[i].t}${placed[i] != null ? ` — in ${d.buckets[placed[i]]}` : " — not sorted yet"}`);
    });
    bBtns.forEach((b, i) => { b.querySelector(".bucket-n").textContent = String(placed.filter(p => p === i).length); });
    setReady(placed.every(p => p != null));
  }
  paint();
  return {
    focus() { cards[0] && cards[0].focus(); },
    key(e) {
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { const b = +e.key - 1; if (b < d.buckets.length) { const f = cards.indexOf(document.activeElement); if (f >= 0) sel = f; place(b); return true; } }
      const moved = nav(e); if (moved) { sel = cards.indexOf(document.activeElement); paint(); }
      return moved;
    },
    response: () => ({ placed: placed.slice() }),
    reveal(g) {
      cards.forEach((c, i) => { c.disabled = true; const ok = placed[i] === d.cards[i].b; markEl(c, ok, ok ? "Right" : `→ ${d.buckets[d.cards[i].b]}`); });
      bBtns.forEach(b => b.disabled = true);
    },
  };
}
