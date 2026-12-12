// Build the answer. mode "chips": toggle the right points (long / list items). mode "words": tap words in order.
import { el, markEl } from "./_util.js?v=2.0.16";
export function render(ctx) { return ctx.ex.data.mode === "chips" ? chips(ctx) : words(ctx); }
function chips({ root, ex, setReady }) {
  const d = ex.data; const picked = new Set();
  const box = el("div", { class: "ex-chips", role: "group", "aria-label": d.ask });
  const btns = d.chips.map((c, i) => el("button", { class: "opt chipopt", type: "button", "aria-pressed": "false", onclick: () => toggle(i) }, el("span", { class: "box", "aria-hidden": "true" }), el("span", { class: "opt-t" }, c.t)));
  btns.forEach(b => box.append(b));
  const count = el("p", { class: "hint" });
  root.append(box, count);
  function toggle(i) { picked.has(i) ? picked.delete(i) : picked.add(i); paint(); }
  function paint() { btns.forEach((b, i) => { b.classList.toggle("sel", picked.has(i)); b.setAttribute("aria-pressed", String(picked.has(i))); }); count.textContent = `${picked.size} of ${d.pick} picked`; setReady(picked.size > 0); }
  paint();
  return {
    focus() { btns[0] && btns[0].focus(); },
    key(e) { const i = btns.indexOf(document.activeElement); if (i < 0) return false; if (e.key === "ArrowDown" && btns[i + 1]) { btns[i + 1].focus(); return true; } if (e.key === "ArrowUp" && btns[i - 1]) { btns[i - 1].focus(); return true; } return false; },
    response: () => ({ picked: [...picked] }),
    reveal() {
      const got = [...picked].filter(i => d.chips[i].ok).length, enough = got >= Math.min(d.pick || Infinity, d.chips.filter(c => c.ok).length);
      btns.forEach((b, i) => { b.disabled = true; const c = d.chips[i];
        if (c.ok && picked.has(i)) markEl(b, true, "Right");
        else if (c.ok && enough) { markEl(b, true, "Also right"); b.classList.add("also"); }
        else if (c.ok) markEl(b, false, "Missed");
        else if (picked.has(i)) markEl(b, false, "Not one of them"); });
    },
  };
}
function words({ root, ex, setReady }) {
  const d = ex.data; const seq = [];
  const out = el("div", { class: "ex-built", "aria-live": "polite", "aria-label": "Your answer so far" });
  const pool = el("div", { class: "ex-bank", role: "group", "aria-label": "Words" });
  const btns = d.tokens.map((t, i) => el("button", { class: "chip bankw", type: "button", onclick: () => add(i) }, t));
  btns.forEach(b => pool.append(b));
  const undo = el("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => { seq.pop(); paint(); } }, "Undo last word");
  root.append(out, pool, el("div", { class: "ex-row" }, undo, el("span", { class: "hint" }, el("kbd", {}, "Backspace"), " removes the last word")));
  function add(i) { if (seq.includes(i)) return; seq.push(i); paint(); const n = btns.find((b, k) => !seq.includes(k)); if (n) n.focus(); }
  function paint() {
    out.innerHTML = ""; if (!seq.length) out.append(el("span", { class: "faint" }, "Tap the words in order"));
    seq.forEach((i, k) => out.append(el("button", { class: "chip built", type: "button", "aria-label": `${d.tokens[i]} — remove`, onclick: () => { seq.splice(k, 1); paint(); } }, d.tokens[i])));
    btns.forEach((b, i) => { b.disabled = seq.includes(i); });
    setReady(seq.length > 0);
  }
  paint();
  return {
    focus() { btns[0] && btns[0].focus(); },
    key(e) { if (e.key === "Backspace" && seq.length) { seq.pop(); paint(); return true; } return false; },
    response: () => ({ tokens: seq.slice() }),
    reveal(g) { btns.forEach(b => b.disabled = true); undo.remove(); out.querySelectorAll("button").forEach(b => b.disabled = true); markEl(out, g.ok, g.ok ? "Right" : "Not quite"); },
  };
}
