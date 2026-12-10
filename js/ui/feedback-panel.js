// Feedback panel (contract §6.2, PLAN §4.4): stays until Next. Result icon + word · the answer in large type with exact
// spelling · one-line why · source line · flag note · Next (Enter) · I was right · Disagree?
// Spelling slip: amber panel "Right — but spelling counts on the exam. Type it exactly:" — Next unlocks when it matches.
//   showResult(el, { exercise, result, onNext, onOverride(ids) → void|Promise, bank, autoAdvanceMs }) → { el, destroy(), next() }
import * as X from "../engine/exgen.js?v=2.0.8";
import * as J from "../engine/judge.js?v=2.0.8";
import { BY_ID, examName, askedLabel } from "../../data/index.js?v=2.0.8";
import { el, esc, svg, INPUT_ATTRS } from "./exercises/_util.js?v=2.0.8";

const FLAG = it => !it || !it.conf || it.conf === "ok" ? null
  : it.conf === "unclear" ? "Unclear answer" : it.confKind === "conflict" ? "Slides disagree" : it.confKind === "offslide" ? "Not in the slides" : "Double-check this";

export function sourceText(it) {
  if (!it) return "";
  const by = {};
  for (const s of (it.src && it.src.slides) || []) { const m = /^D(\d+):(\d+)/.exec(s); if (m) (by[m[1]] = by[m[1]] || []).push(+m[2]); }
  const slides = Object.entries(by).map(([d, ns]) => `Deck ${d}, slide${ns.length > 1 ? "s" : ""} ${[...new Set(ns)].sort((a, b) => a - b).join(", ")}`).join("; ");
  const asked = (it.asked || []).map(c => examName(c).replace(/ #\w+$/, "").replace(/ (second|first) midterm/, m => m === " second midterm" ? "" : " (1st midterm)"));
  const uniq = [...new Set(asked)];
  const askedTxt = uniq.length ? `Asked: ${uniq.slice(0, 3).join(", ")}${uniq.length > 3 ? ` +${uniq.length - 3}` : ""}` : askedLabel(it);
  return [slides || (it.confKind === "offslide" ? "Not on the slides" : ""), askedTxt].filter(Boolean).join(" · ");
}

// For a wrong multiple-choice pick, find the item that option is the answer to (same deck first) so we can say what it is.
let ANS = null;
function pickedItem(ex, result, primary, bank) {
  if (!["mc", "picmc"].includes(ex.type) || ex.data.form !== "one" || !result.response) return null;
  const c = result.response.choice; if (c == null || c === ex.data.answer) return null;
  const opt = ex.data.options[c]; if (!opt) return null;
  if (!ANS) { ANS = new Map(); for (const it of Object.values(BY_ID)) { if (it.type === "long" || it.type === "list" || !it.gist) continue; for (const a of [J.shortAns(it), ...(it.acc || [])]) { const k = J.norm(a); if (!k) continue; (ANS.get(k) || ANS.set(k, []).get(k)).push(it); } } }
  const hits = (ANS.get(J.norm(opt)) || []).filter(it => !primary || it.id !== primary.id); if (!hits.length) return null;
  const it = (primary && hits.find(h => h.deck === primary.deck)) || hits[0];
  return { opt, it };
}

export function showResult(host, { exercise: ex, result, onNext, onOverride, bank, autoAdvanceMs = 0 }) {
  const items = ex.itemIds.map(id => BY_ID[id] || (bank && bank.find(b => b.id === id))).filter(Boolean);
  const primary = items[0];
  const resItems = result.items || [];
  const wrongIds = resItems.filter(r => !r.ok).map(r => r.id);
  const slipFixes = [...new Set(resItems.filter(r => r.ok && r.slip).flatMap(r => r.fixes || []))];
  const allOk = !wrongIds.length;
  const bundle = ex.itemIds.length > 1;
  let state = result.gaveUp ? "gaveup" : allOk ? (slipFixes.length ? "slip" : "right") : "wrong";
  let overridden = false;

  const panel = el("section", { class: `fb fb-${state}`, "aria-label": "Result", tabindex: "-1" });
  const head = el("div", { class: "fb-head" });
  const body = el("div", { class: "fb-body" });
  const actions = el("div", { class: "action-bar fb-actions" });
  panel.append(head, body, actions);

  const WORD = { right: ["check-circle", "Correct"], slip: ["alert", "Right — but spelling counts"], wrong: ["x-circle", bundle && resItems.length > 1 ? `${resItems.length - wrongIds.length} of ${resItems.length} right` : "Not quite"], gaveup: ["info", "Here's the answer"], override: ["check-circle", "Counted as correct"] };
  function paintHead() { const [ic, w] = WORD[state]; head.innerHTML = `<span class="fb-icon">${svg(ic)}</span><span class="fb-word">${esc(w)}</span>${result.ms ? `<span class="fb-time faint">${(result.ms / 1000).toFixed(0)} s</span>` : ""}`; }
  paintHead();

  // answer
  const rv = X.reveal(ex, { bank });
  let main = rv.main;
  if (["typed", "pictyped"].includes(ex.type) && primary) main = primary.a;
  if (main) body.append(el("div", { class: "fb-answer", lang: "en" }, main));
  if (rv.lines && rv.lines.length) body.append(el("ul", { class: "fb-lines" }, rv.lines.map(l => el("li", {}, l))));
  if (result.response && result.response.text != null && !allOk && !result.gaveUp) body.append(el("p", { class: "fb-you" }, el("span", { class: "faint" }, "You wrote: "), `“${result.response.text}”`));
  // "In short": one-sentence summary of what was missed (wrong / gave up only)
  if (state === "wrong" || state === "gaveup") {
    const g = [];
    if (!bundle) { if (primary && primary.gist) g.push([null, primary.gist]); }
    else for (const it of items.filter(i => wrongIds.includes(i.id) && i.gist).slice(0, 3)) g.push([it.label || J.shortAns(it), it.gist]);
    const picked = pickedItem(ex, result, primary, bank);
    if (picked) g.push([`You picked ${picked.opt}`, picked.it.gist]);
    if (g.length) body.append(el("div", { class: "fb-gist" }, el("span", { class: "fb-gist-label" }, "In short"),
      ...g.map(([lab, t]) => el("p", {}, lab ? el("b", {}, lab + ": ") : "", t))));
  }
  const showWhy = !bundle || ex.type === "sort";
  if (showWhy && primary && primary.why && ex.type !== "outline") body.append(el("p", { class: "fb-why" }, primary.why));
  if (primary && (!bundle)) body.append(el("p", { class: "fb-src faint" }, sourceText(primary)));
  for (const it of items) {
    const f = FLAG(it); if (!f) continue;
    body.append(el("div", { class: "notice notice-warn fb-flag", html: `${svg("alert")}<div><b>${esc(f)}${bundle ? ` — ${esc(it.label || it.a)}` : ""}.</b> ${esc(it.confNote || "")}</div>` }));
  }

  // spelling retype
  let retypeOk = true, retypeInp = null;
  if (state === "slip") {
    retypeOk = false;
    const id = `retype-${ex.seed}`;
    retypeInp = el("input", { id, class: "input fb-retype-input", type: "text", ...INPUT_ATTRS, "aria-describedby": `${id}-h` });
    const box = el("div", { class: "fb-retype" },
      el("label", { for: id, id: `${id}-h` }, "Right — but spelling counts on the exam. Type it exactly:"),
      el("div", { class: "fb-retype-target" }, slipFixes.join(" · ")),
      retypeInp,
      el("p", { class: "hint", "aria-live": "polite" }));
    body.prepend(box);
    retypeInp.addEventListener("input", () => {
      retypeOk = J.spelledRight(retypeInp.value, slipFixes) && retypeInp.value.trim().length > 0;
      retypeInp.classList.toggle("is-right", retypeOk);
      box.querySelector(".hint").textContent = retypeOk ? "That's it." : "";
      nextBtn.toggleAttribute("aria-disabled", !retypeOk);
    });
  }

  // buttons
  const nextBtn = el("button", { class: "btn btn-primary fb-next", type: "button", onclick: () => next() }, "Next ", el("kbd", {}, "Enter"));
  const rightBtn = (!allOk && !result.gaveUp && onOverride) ? el("button", { class: "btn btn-ghost", type: "button", onclick: () => override() }, "I was right") : null;
  const disBtn = el("button", { class: "btn btn-ghost", type: "button", onclick: () => disagree() }, "Disagree?");
  actions.append(disBtn); if (rightBtn) actions.append(rightBtn); actions.append(nextBtn);
  if (!retypeOk) nextBtn.setAttribute("aria-disabled", "true");
  host.append(panel);

  const live = document.getElementById("live");
  if (live) live.textContent = state === "right" ? "Correct." : state === "slip" ? `Right, but check the spelling: ${slipFixes.join(", ")}. Type it exactly to continue.` : `${state === "gaveup" ? "" : "Not quite. "}The answer is ${main || (rv.lines || []).join("; ")}.`;

  let done = false, timer = null;
  function next() {
    if (done) return;
    if (!retypeOk) { retypeInp && retypeInp.focus(); const h = panel.querySelector(".fb-retype .hint"); if (h) h.textContent = "Type it exactly as shown to continue."; return; }
    done = true; cleanup(); onNext && onNext({ overridden });
  }
  async function override() {
    if (overridden) return;
    overridden = true;
    try { await (onOverride && onOverride(wrongIds)); } catch (e) { console.error(e); }
    state = "override"; panel.className = "fb fb-override"; paintHead();
    rightBtn && rightBtn.remove();
    nextBtn.focus();
  }
  async function disagree() {
    const it = (wrongIds.length && BY_ID[wrongIds[0]]) || primary;
    try {
      const m = await import("./modals.js?v=2.0.8");
      if (m && typeof m.openDisagree === "function") {
        await m.openDisagree(it, { exercise: ex.type, shownAnswer: main || (rv.lines || []).join("; ") || (it && it.a) });
        // the modal hands focus back to "Disagree?"; move it to Next (or the retype box) so Enter continues the round
        if (!done) { const t = !retypeOk && retypeInp ? retypeInp : nextBtn; if (t.isConnected) t.focus({ preventScroll: true }); }
        return;
      }
    } catch (e) { console.warn("Disagree modal not available", e); }
    const live = document.getElementById("live"); if (live) live.textContent = "Reporting isn't available yet.";
    disBtn.textContent = "Disagree? (not available yet)";
  }
  function onKey(e) {
    if (done || e.defaultPrevented) return;
    if (document.querySelector(".modal-backdrop")) return;
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    const t = e.target;
    if (t && t !== nextBtn && t !== document.body && /^(BUTTON|A|SELECT)$/.test(t.tagName)) return;   // other buttons keep their own Enter
    if (t && t.tagName === "TEXTAREA") return;
    e.preventDefault(); next();
  }
  // attach the key handler after the Enter that submitted the answer has finished
  setTimeout(() => { if (!done) document.addEventListener("keydown", onKey, true); }, 0);
  function cleanup() { document.removeEventListener("keydown", onKey, true); if (timer) clearTimeout(timer); }
  if (autoAdvanceMs && state === "right") {
    timer = setTimeout(() => next(), autoAdvanceMs);
    panel.addEventListener("pointerdown", () => clearTimeout(timer), { once: true });
  }
  setTimeout(() => {
    if (done) return;
    if (retypeInp) retypeInp.focus(); else nextBtn.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  return { el: panel, next, destroy() { done = true; cleanup(); panel.remove(); } };
}
export default { showResult, sourceText };
