// Typed answer (recall). Enter = Check. Phone keyboards must not auto-correct (§2.7).
import { el, INPUT_ATTRS } from "./_util.js?v=2.0.0-dev.3";
export function render({ root, ex, setReady, multiline = false, placeholder }) {
  const id = `ans-${ex.seed}`;
  const label = el("label", { class: "sr-only", for: id }, "Your answer");
  const inp = multiline
    ? el("textarea", { id, class: "textarea ex-input", rows: "3", placeholder: placeholder || "Type your answer", ...INPUT_ATTRS })
    : el("input", { id, class: "input ex-input", type: "text", placeholder: placeholder || "Type your answer", enterkeyhint: "done", ...INPUT_ATTRS });
  inp.addEventListener("input", () => setReady(inp.value.trim().length > 0));
  root.append(label, inp);
  const hint = multiline ? el("p", { class: "hint" }, "Commas or new lines between answers. ", el("kbd", {}, "Shift"), "+", el("kbd", {}, "Enter"), " for a new line.") : null;
  if (hint) root.append(hint);
  return {
    focus() { inp.focus({ preventScroll: true }); },
    response: () => ({ text: inp.value }),
    reveal(g) {
      inp.readOnly = true; inp.classList.add(g.ok ? (g.fixes && g.fixes.length ? "is-slip" : "is-right") : "is-wrong");
      const d = g.detail && g.detail.judge;
      if (d && !g.ok && d.missing && ex.type !== "typed" && ex.type !== "pictyped") root.append(el("p", { class: "hint" }, `${d.matched.length ? `Counted: ${d.matched.join(", ")}. ` : ""}${d.missing} more needed.`));
    },
    input: inp,
  };
}
