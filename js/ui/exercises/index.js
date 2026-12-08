// Exercise mount point (contract §6.2) — used by Learn (F2), games (F3), multiplayer (M1).
//   mount(el, exercise, { mode:"learn"|"game"|"mp", onDone(result), allowDontKnow, timerSecs, showActions, bank }) → { destroy(), check(), giveUp(), el }
//   result = { items:[{ id, ok, slip, grade, fixes }], ms, gaveUp, response, graded, exercise }
// Keyboard (§2.7): Enter = Check (when focus is not on an answer tile) · MC 1-4 · True/False T/F · match/sort/order/cloze per renderer.
// The renderer marks right/wrong on its own elements after Check; the caller shows the feedback panel.
import * as X from "../../engine/exgen.js?v=2.0.2";
import { el, esc, taskHtml } from "./_util.js?v=2.0.2";
export { taskHtml };
import * as mc from "./mc.js?v=2.0.2"; import * as tf from "./tf.js?v=2.0.2"; import * as match from "./match.js?v=2.0.2"; import * as sort from "./sort.js?v=2.0.2";
import * as order from "./order.js?v=2.0.2"; import * as cloze from "./cloze.js?v=2.0.2"; import * as build from "./build.js?v=2.0.2"; import * as typed from "./typed.js?v=2.0.2";
import * as list from "./list.js?v=2.0.2"; import * as outline from "./outline.js?v=2.0.2"; import * as pic from "./pic.js?v=2.0.2";

const R = { mc, picmc: pic, tf, match, sort, order, cloze, build, typed, pictyped: pic, list, outline };
export const NAMES = X.NAMES;

export function mount(host, exercise, opts = {}) {
  const ex = exercise; const r = R[ex.type];
  if (!r) throw new Error(`no renderer for ${ex.type}`);
  const mode = opts.mode || "learn";
  const t0 = performance.now();
  let locked = false, ready = false, timer = null;
  const wrap = el("section", { class: `ex ex-t-${ex.type}`, "data-type": ex.type, "aria-label": X.NAMES[ex.type] || "Exercise" });
  const head = el("div", { class: "ex-head" },
    el("span", { class: "ex-kind" }, X.NAMES[ex.type] || ex.type));
  wrap.append(head);
  const lead = !!(ex.data.lead && ex.data.ask && ex.prompt);
  const ctx = lead ? ex.prompt : ex.data.context;
  if (ctx) wrap.append(el("div", { class: "ex-q" }, el("span", { class: "ex-q-label" }, "Exam question"), el("p", { class: "ex-q-text" }, ctx)));
  const promptEl = el("h2", { class: "ex-prompt" + (ex.type === "tf" ? " ex-statement" : "") + (lead ? " ex-lead" : ""), id: `exq-${ex.seed}` });
  if (lead) promptEl.innerHTML = taskHtml(ex.data.ask); else promptEl.textContent = ex.prompt;
  wrap.append(promptEl);
  if (!lead && ex.data.ask) wrap.append(el("p", { class: "ex-task" }, el("span", { class: "ex-task-arrow", "aria-hidden": "true" }, "→"), el("span", { html: taskHtml(ex.data.ask) })));
  const body = el("div", { class: "ex-body" });
  wrap.append(body);
  let timerBar = null;
  if (opts.timerSecs) { timerBar = el("div", { class: "ex-timer", role: "timer", "aria-label": `${opts.timerSecs} seconds` }, el("span")); wrap.insertBefore(timerBar, body); }
  const bar = el("div", { class: "action-bar ex-actions" });
  const idk = opts.allowDontKnow === false ? null : el("button", { class: "btn btn-ghost", type: "button", onclick: () => giveUp() }, "I don't know");
  const checkBtn = el("button", { class: "btn btn-primary", type: "button", onclick: () => check() }, "Check ", el("kbd", {}, "Enter"));
  if (idk) bar.append(idk);
  bar.append(checkBtn);
  if (opts.showActions !== false) wrap.append(bar);
  host.append(wrap);

  const api = r.render({
    root: body, ex, prompt: promptEl, mode, bank: opts.bank,
    setReady(v) { ready = !!v; checkBtn.toggleAttribute("aria-disabled", !ready); if (ready && r.autoFocusCheck) checkBtn.focus(); },
    submit() { check(); },
    focusCheck() { checkBtn.focus(); },
  });
  checkBtn.toggleAttribute("aria-disabled", true);

  function finish(graded, gaveUp, response) {
    locked = true; if (timer) clearInterval(timer);
    wrap.classList.add("is-done", graded.ok ? "is-right" : "is-wrong");
    try { api.reveal && api.reveal(graded, { gaveUp }); } catch (e) { console.error(e); }
    bar.remove();
    document.removeEventListener("keydown", onKey, true);
    const result = { items: graded.items.map(x => ({ ...x, ok: gaveUp ? false : x.ok, slip: gaveUp ? false : x.slip })), ms: Math.round(performance.now() - t0), gaveUp, response, graded, exercise: ex };
    opts.onDone && opts.onDone(result);
  }
  function check() {
    if (locked) return;
    if (!ready) { nudge(); return; }
    const response = api.response();
    const graded = X.grade(ex, response, { bank: opts.bank });
    finish(graded, false, response);
  }
  function giveUp() {
    if (locked) return;
    const graded = { ok: false, items: ex.itemIds.map(id => ({ id, ok: false, slip: false, grade: ex.grade, fixes: [] })), fixes: [], detail: {} };
    finish(graded, true, null);
  }
  function nudge() {
    wrap.classList.remove("nudge"); void wrap.offsetWidth; wrap.classList.add("nudge");
    const live = document.getElementById("live"); if (live) live.textContent = "Answer first, or press I don't know.";
    api.focus && api.focus();
  }
  function onKey(e) {
    if (locked || e.defaultPrevented) return;
    if (!document.body.contains(wrap)) return;
    if (document.querySelector(".modal-backdrop")) return;          // a modal is open
    if (e.isComposing) return;
    if (api.key && api.key(e) === true) { e.preventDefault(); return; }
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      const t = e.target;
      const onTile = t && t.closest && t.closest(".ex-body") && (t.tagName === "BUTTON" || t.getAttribute("role") === "button");
      if (onTile && !e.ctrlKey && !e.metaKey) return;                  // let the tile handle Enter (select)
      if (t && t.tagName === "BUTTON" && !t.closest(".ex-body") && t !== checkBtn) return;   // I don't know etc.
      e.preventDefault(); check();
    }
  }
  document.addEventListener("keydown", onKey, true);
  if (opts.timerSecs) {
    const end = Date.now() + opts.timerSecs * 1000;
    timer = setInterval(() => {
      const left = Math.max(0, end - Date.now());
      timerBar.firstChild.style.width = `${(left / (opts.timerSecs * 1000)) * 100}%`;
      if (!left) { clearInterval(timer); ready ? check() : giveUp(); }
    }, 100);
  }
  const focusEx = () => { if (!locked) api.focus ? api.focus() : wrap.focus(); };
  // focus the answer area now (the router leaves focus alone when the page already focused one of its own controls —
  // see router.js focusPage), and once more after the current task in case we were mounted before being attached
  if (wrap.isConnected) focusEx();
  setTimeout(() => { if (!wrap.contains(document.activeElement)) { const a = document.activeElement; if (!a || a === document.body || a.tagName === "H1" || !a.isConnected) focusEx(); } }, 0);
  return {
    el: wrap, check, giveUp,
    destroy() { locked = true; if (timer) clearInterval(timer); document.removeEventListener("keydown", onKey, true); try { api.destroy && api.destroy(); } catch {} wrap.remove(); },
  };
}
export default { mount, NAMES };
