// Multiple choice (also used by picture MC). Keys 1-4 choose; choosing answers immediately.
import { el, esc, markEl, picture, roving } from "./_util.js?v=2.0.0-dev.3";
export function render({ root, ex, setReady, submit }) {
  const d = ex.data; let choice = null;
  if (d.img) root.append(picture(d.img, d.alt));
  const box = el("div", { class: "ex-opts", role: "group", "aria-label": "Choices" });
  const btns = d.options.map((t, i) => el("button", { class: "opt", type: "button", "aria-pressed": "false", onclick: () => choose(i) },
    el("span", { class: "key", "aria-hidden": "true" }, String(i + 1)), el("span", { class: "opt-t" }, t)));
  btns.forEach(b => box.append(b));
  root.append(box);
  const nav = roving(() => btns);
  function choose(i) {
    choice = i; btns.forEach((b, k) => { b.classList.toggle("sel", k === i); b.setAttribute("aria-pressed", String(k === i)); });
    setReady(true); submit();
  }
  return {
    focus() { btns[0] && btns[0].focus(); },
    key(e) {
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { const i = +e.key - 1; if (btns[i]) { choose(i); return true; } }
      return nav(e);
    },
    response: () => ({ choice }),
    reveal(g) {
      btns.forEach((b, i) => { b.disabled = true; if (i === d.answer) markEl(b, true, choice === i ? "Your answer — right" : "Right answer"); else if (i === choice) markEl(b, false, "Your answer"); });
    },
  };
}
