// js/ui/modals.js — Modal base + Feedback, Disagree?, Onboarding, Recover (PLAN §2.4, §2.5). Owner: F1.
//   openModal({ title, body, actions, size, onClose, dismissible }) → { el, body, foot, close }
//   openFeedback()                                   top-bar Feedback button
//   openDisagree(itemOrId, { exercise, shownAnswer }) → Promise<boolean sent-or-queued>   (F2 feedback panel)
//   openOnboarding()                                 first visit + "Pick a username" chip
//   openRecover()                                    "Use my username on this device" (Settings)
//   flushOutbox() → Promise<number sent>             retry queued reports (main.js calls it on load)
import { BY_ID } from "../../data/index.js?v=2.0.0-dev.3";
import { EXAM_LABEL, FLAGS, SUPABASE_URL } from "../config.js?v=2.0.0-dev.3";
import * as store from "../store.js?v=2.0.0-dev.3";
import { esc, h, icon, $, $$, toast, announce, sourceLine, copyText, downloadText, flagInfo } from "./components.js?v=2.0.0-dev.3";

const OUTBOX = "aes150.m2.outbox";
const stack = [];

/* ================= base modal ================= */
export function openModal({ title, body = "", actions = [], size = "", onClose = null, dismissible = true, label = "" } = {}) {
  const root = document.getElementById("modal-root") || document.body;
  const id = "m" + Math.random().toString(36).slice(2, 8);
  const back = h("div", { class: "modal-backdrop" });
  const box = h("div", { class: `modal ${size === "lg" ? "modal-lg" : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": id + "-t" });
  const head = h("div", { class: "modal-head" }, h("h2", { id: id + "-t" }, title));
  if (dismissible) head.append(h("button", { class: "btn btn-ghost btn-icon modal-close", type: "button", "aria-label": "Close", html: icon("x"), onclick: () => close() }));
  const bodyEl = h("div", { class: "modal-body" });
  if (typeof body === "string") bodyEl.innerHTML = body; else if (body) bodyEl.append(body);
  const foot = h("div", { class: "modal-foot" });
  box.append(head, bodyEl, foot);
  back.append(box);
  const prevFocus = document.activeElement;
  const setActions = list => {
    foot.innerHTML = ""; foot.hidden = !list.length;
    for (const a of list) {
      const b = h("button", { class: `btn ${a.kind ? "btn-" + a.kind : "btn-secondary"}`, type: a.type || "button", id: a.id || null, disabled: a.disabled || null });
      b.innerHTML = (a.icon ? icon(a.icon) : "") + esc(a.label);
      b.addEventListener("click", e => a.onClick ? a.onClick(e, api) : close());
      foot.append(b);
    }
  };
  setActions(actions);
  root.append(back);
  for (const sel of ["#app", "#tabbar"]) { const el = document.querySelector(sel); if (el) el.inert = true; }
  document.body.style.overflow = "hidden";

  const focusables = () => $$('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])', box).filter(el => el.offsetParent !== null || el === document.activeElement);
  const onKey = e => {
    if (stack[stack.length - 1] !== api) return;
    if (e.key === "Escape" && dismissible) { e.preventDefault(); close(); return; }
    if (e.key === "Tab") {
      const f = focusables(); if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  };
  document.addEventListener("keydown", onKey, true);
  back.addEventListener("mousedown", e => { if (e.target === back && dismissible) close(); });
  let closed = false;
  function close(result) {
    if (closed) return; closed = true;
    document.removeEventListener("keydown", onKey, true);
    back.remove();
    const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
    if (!stack.length) {
      for (const sel of ["#app", "#tabbar"]) { const el = document.querySelector(sel); if (el) el.inert = false; }
      document.body.style.overflow = "";
    }
    try { onClose && onClose(result); } catch (e) { console.error(e); }
    if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") prevFocus.focus();
  }
  const api = { el: box, body: bodyEl, foot, close, setActions, setTitle: t => { head.querySelector("h2").textContent = t; } };
  stack.push(api);
  const focusFirst = () => {
    if (box.contains(document.activeElement)) return;
    const auto = box.querySelector("[autofocus]") || box.querySelector("input:not([type=radio]), textarea, select") || box.querySelector("input:checked") || focusables()[0] || box;
    if (auto === box) box.tabIndex = -1;
    auto.focus();
  };
  focusFirst(); setTimeout(focusFirst, 0);
  return api;
}

/* ================= delivery (net/feedback.js or local outbox) ================= */
function readOutbox() { try { const a = JSON.parse(localStorage.getItem(OUTBOX)); return Array.isArray(a) ? a : []; } catch { return []; } }
function writeOutbox(a) { try { if (a.length) localStorage.setItem(OUTBOX, JSON.stringify(a.slice(-50))); else localStorage.removeItem(OUTBOX); } catch {} }
function queue(payload) { const a = readOutbox(); a.push({ ...payload, ts: Date.now() }); writeOutbox(a); }
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "timeout" })), ms))]);
async function loadFeedback() {
  if (!FLAGS.social || !SUPABASE_URL) return null;
  try { const m = await import("../net/feedback.js?v=2.0.0-dev.3"); return typeof m.send === "function" ? m : null; } catch { return null; }
}
async function deliver(payload) {
  const fb = await loadFeedback();
  if (fb) { try { await withTimeout(fb.send(payload), 10000); return "sent"; } catch (e) { console.warn("feedback.send failed", e); } }
  queue(payload); return "queued";
}
export async function flushOutbox() {
  const a = readOutbox(); if (!a.length) return 0;
  const fb = await loadFeedback(); if (!fb) return 0;
  let sent = 0; const left = [];
  for (const p of a) {
    try { await withTimeout(fb.send(p), 10000); sent++; } catch (e) { left.push(p); if (e && (e.code === "rate_limited")) break; }
  }
  writeOutbox([...left, ...a.slice(sent + left.length)]);
  return sent;
}
export function outboxCount() { return readOutbox().length; }
/** { itemId: n } open "Disagree?" reports, from feedback.disagreeCounts(); cached 10 min; {} when offline. */
let dcCache = null, dcAt = 0;
export async function disagreeCounts() {
  if (dcCache && Date.now() - dcAt < 10 * 60e3) return dcCache;
  const fb = await loadFeedback();
  if (!fb || typeof fb.disagreeCounts !== "function") return {};
  try { dcCache = (await withTimeout(fb.disagreeCounts(), 6000)) || {}; dcAt = Date.now(); return dcCache; } catch { return {}; }
}
const pageRef = () => location.hash || "#/home";
const QUEUED_MSG = "We couldn't reach the server, so it's saved on this device. It will be sent automatically the next time you open the site.";

/* ================= Feedback ================= */
export function openFeedback() {
  const KINDS = [["wrong", "Something is wrong"], ["bug", "Bug"], ["idea", "Idea"], ["other", "Other"]];
  const form = h("form", { novalidate: true });
  form.innerHTML = `
    <fieldset class="field" style="border:0;padding:0;margin:0 0 16px"><legend class="label">What kind of feedback?</legend>
      <div class="radio-cards">${KINDS.map(([v, l], i) => `<label><input type="radio" name="kind" value="${v}" ${i === 0 ? "checked" : ""}>${esc(l)}</label>`).join("")}</div></fieldset>
    <label class="field"><span class="label">Message</span>
      <textarea class="textarea" name="message" maxlength="1500" required aria-describedby="fb-count fb-err" placeholder="What happened, or what should change?"></textarea>
      <div class="counter" id="fb-count">0 / 1500</div><div class="error" id="fb-err" hidden></div></label>
    <label class="field"><span class="label">How can we reach you? <span class="muted">(optional)</span></span>
      <input class="input" name="contact" maxlength="120" autocomplete="off" placeholder="Username, email, Discord…"></label>
    <p class="hint mb0">We also send the page you're on and your username.</p>`;
  const ta = form.querySelector("textarea"), err = form.querySelector("#fb-err"), cnt = form.querySelector("#fb-count");
  ta.addEventListener("input", () => { cnt.textContent = `${ta.value.length} / 1500`; if (ta.value.trim()) { err.hidden = true; ta.removeAttribute("aria-invalid"); } });
  const m = openModal({
    title: "Send feedback", body: form,
    actions: [{ label: "Cancel", kind: "ghost" }, { label: "Send", kind: "primary", id: "fb-send", onClick: () => form.requestSubmit() }],
  });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const message = ta.value.trim();
    if (!message) { err.innerHTML = `${icon("alert", { size: "sm" })}<span>Write a short message first.</span>`; err.hidden = false; ta.setAttribute("aria-invalid", "true"); ta.focus(); return; }
    const btn = m.foot.querySelector("#fb-send"); btn.disabled = true; btn.textContent = "Sending…";
    const kind = form.querySelector("input[name=kind]:checked").value;
    const res = await deliver({ kind, message, contact: form.contact.value.trim() || null, page: pageRef() });
    done(m, res === "sent" ? "Thanks — sent." : "Thanks — saved.", res === "sent" ? "" : QUEUED_MSG, res);
  });
  return m;
}
function done(m, title, text, res) {
  m.body.innerHTML = `<div class="notice ${res === "sent" ? "notice-ok" : "notice-warn"}">${icon(res === "sent" ? "check-circle" : "alert")}<div><p><b>${esc(title)}</b></p>${text ? `<p>${esc(text)}</p>` : ""}</div></div>`;
  m.setActions([{ label: "Close", kind: "primary" }]);
  announce(title);
  setTimeout(() => { const b = m.foot.querySelector("button"); b && b.focus(); }, 30);
}

/* ================= Disagree? ================= */
export function openDisagree(itemOrId, { exercise = null, shownAnswer = null } = {}) {
  const item = typeof itemOrId === "string" ? BY_ID[itemOrId] : itemOrId;
  if (!item) { toast("That question could not be found.", { kind: "bad" }); return Promise.resolve(false); }
  return new Promise(resolve => {
    let result = false;
    const ours = shownAnswer || item.a || "";
    const f = flagInfo(item);
    const form = h("form", { novalidate: true });
    form.innerHTML = `
      <p class="quote">${esc(item.q)}</p>
      <p class="mb2"><span class="muted">Our answer:</span> <b>${esc(ours)}</b></p>
      <p class="hint mt0 mb4">${esc(sourceLine(item))}${f ? ` · <span style="color:var(--warn)">${esc(f.label)}</span>` : ""}</p>
      ${store.questioned(item.id) ? `<div class="notice notice-info mb4">${icon("info")}<div>You already questioned this answer from this device. You can send another note.</div></div>` : ""}
      <label class="field"><span class="label">What do you think the answer is?</span>
        <input class="input" name="proposed" maxlength="400" required autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-describedby="dg-err">
        <div class="error" id="dg-err" hidden></div></label>
      <label class="field"><span class="label">Why? <span class="muted">A slide number, something from lecture, the reading…</span></span>
        <textarea class="textarea" name="why" maxlength="1000" style="min-height:84px"></textarea></label>
      <label class="check"><input type="checkbox" name="also"> <span>My answer should also count as correct</span></label>`;
    const inp = form.querySelector("input[name=proposed]"), err = form.querySelector("#dg-err");
    inp.addEventListener("input", () => { if (inp.value.trim()) { err.hidden = true; inp.removeAttribute("aria-invalid"); } });
    const m = openModal({
      title: "Disagree with this answer?", body: form, size: "lg", onClose: () => resolve(result),
      actions: [{ label: "Cancel", kind: "ghost" }, { label: "Send for review", kind: "primary", id: "dg-send", onClick: () => form.requestSubmit() }],
    });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const proposed = inp.value.trim();
      if (!proposed) { err.innerHTML = `${icon("alert", { size: "sm" })}<span>Tell us what you think the answer is.</span>`; err.hidden = false; inp.setAttribute("aria-invalid", "true"); inp.focus(); return; }
      const btn = m.foot.querySelector("#dg-send"); btn.disabled = true; btn.textContent = "Sending…";
      const res = await deliver({
        kind: "disagree", itemId: item.id, exercise: exercise ? (exercise.type || exercise) : null, shownAnswer: ours,
        proposed, message: form.why.value.trim() || null, alsoCorrect: form.also.checked, page: pageRef(),
      });
      store.markQuestioned(item.id);
      result = true;
      done(m, "Sent for review. If you're right we'll fix it for everyone.", res === "sent" ? "" : QUEUED_MSG, res);
    });
  });
}

/* ================= account helpers ================= */
async function loadAccount() {
  if (!FLAGS.social || !SUPABASE_URL) return null;
  try { const m = await import("../net/account.js?v=2.0.0-dev.3"); return typeof m.claim === "function" ? m : null; } catch { return null; }
}
export function accountErrorText(e) {
  const c = String((e && (e.code || e.message)) || "").toLowerCase();
  if (/taken|exists|duplicate/.test(c)) return "That name is taken";
  if (/blocked|reserved|not_allowed|forbidden_name/.test(c)) return "That name isn't allowed";
  if (/invalid|format|bad_name|chars/.test(c)) return "Letters, numbers and _ only";
  if (/rate|limit|too_many/.test(c)) return "Too many tries — wait a few minutes and try again";
  if (/bad_code|wrong_code|code/.test(c)) return "That username and code don't match";
  return "Can't reach the server — you can still study; try again later";
}
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
function nameError(v) {
  if (!v) return "Pick a name first";
  if (v.length < 3) return "At least 3 characters";
  if (v.length > 16) return "16 characters at most";
  if (!NAME_RE.test(v)) return "Letters, numbers and _ only";
  return "";
}

/* ================= Onboarding ================= */
export function openOnboarding() {
  const body = h("div");
  body.innerHTML = `
    <p class="mb3"><b>${esc(EXAM_LABEL.replace(" PT", ""))}.</b> Everything here comes from the 8 slide decks and 19 past exams.</p>
    <ul class="mb4" style="padding-left:0;list-style:none;display:grid;gap:8px">
      <li class="row nowrap">${icon("target", { cls: "accent" })}<span>Learn the questions she repeats</span></li>
      <li class="row nowrap">${icon("play")}<span>Play with friends</span></li>
      <li class="row nowrap">${icon("trophy")}<span>See where you rank</span></li>
    </ul>
    <form novalidate id="ob-form">
      <label class="field mb2"><span class="label">Pick a username</span>
        <input class="input" name="name" maxlength="16" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-describedby="ob-rules ob-err" autofocus>
        <div class="hint" id="ob-rules">3-16 letters, numbers or _ . Classmates will see it. No password, no email.</div>
        <div class="error" id="ob-err" hidden role="alert"></div></label>
      <div id="ob-soon"></div>
    </form>`;
  body.querySelectorAll(".ic").forEach(i => i.style.color = "var(--accent)");
  const form = body.querySelector("form"), inp = form.name, err = body.querySelector("#ob-err");
  let unavailable = false;
  const m = openModal({
    title: "AES 150 · Midterm 2 Lab", body,
    onClose: () => { store.settings.set("onboarded", true); },
    actions: [{ label: "Skip — just study", kind: "ghost", id: "ob-skip", onClick: () => m.close() },
              { label: "Continue", kind: "primary", id: "ob-go", onClick: () => form.requestSubmit() }],
  });
  const showErr = t => { err.innerHTML = `${icon("alert", { size: "sm" })}<span>${esc(t)}</span>`; err.hidden = false; inp.setAttribute("aria-invalid", "true"); };
  inp.addEventListener("input", () => { err.hidden = true; inp.removeAttribute("aria-invalid"); });
  const markUnavailable = () => {
    unavailable = true;
    body.querySelector("#ob-soon").innerHTML = `<div class="notice notice-info">${icon("info")}<div>Usernames are coming soon — you can study now.</div></div>`;
    m.setActions([{ label: "Start studying", kind: "primary", onClick: () => m.close() }]);
  };
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (unavailable) { m.close(); return; }
    const name = inp.value.trim(); const bad = nameError(name);
    if (bad) { showErr(bad); inp.focus(); return; }
    const btn = m.foot.querySelector("#ob-go"); btn.disabled = true; btn.textContent = "Checking…";
    const acc = await loadAccount();
    if (!acc) { markUnavailable(); return; }
    try {
      const res = await withTimeout(acc.claim(name), 15000);
      const code = typeof res === "string" ? res : (res && (res.code || res.recovery_code)) || "";
      store.settings.set("onboarded", true);
      showRecoveryCode(m, (res && res.username) || name, code);
    } catch (ex) {
      btn.disabled = false; btn.textContent = "Continue";
      showErr(accountErrorText(ex)); inp.focus();
    }
  });
  return m;
}

/** Shows the "Save your recovery code" step inside an open modal (also used by Settings → new code). */
export function showRecoveryCode(m, username, code) {
  m.setTitle("Save your recovery code");
  m.body.innerHTML = `
    <p>Signed in as <b>${esc(username)}</b>.</p>
    <div class="code-big" id="rc-code">${esc(code || "—")}</div>
    <p class="mt4">This is the only way to use your username on another phone or laptop, or to get it back if you clear your browser.</p>`;
  let ok = false;
  const enable = () => { if (ok) return; ok = true; const b = m.foot.querySelector("#rc-done"); if (b) b.disabled = false; };
  m.setActions([
    { label: "Copy", kind: "secondary", icon: "copy", onClick: async () => { if (await copyText(code)) toast("Recovery code copied"); enable(); } },
    { label: "Download .txt", kind: "secondary", icon: "download", onClick: () => { downloadText("aes150-recovery-code.txt", `AES 150 Midterm 2 Lab\nUsername: ${username}\nRecovery code: ${code}\n\nUse it under Settings → "Use my username on this device".\n`); enable(); } },
    { label: "I saved it", kind: "primary", id: "rc-done", disabled: true, onClick: () => m.close() },
  ]);
  setTimeout(enable, 5000);
  setTimeout(() => { const b = m.foot.querySelector("button"); b && b.focus(); }, 30);
}

/* ================= Recover (use on another device) ================= */
export function openRecover() {
  const form = h("form", { novalidate: true });
  form.innerHTML = `
    <p class="muted">Enter your username and the recovery code you saved when you picked it.</p>
    <label class="field"><span class="label">Username</span><input class="input" name="name" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <label class="field"><span class="label">Recovery code</span><input class="input mono" name="code" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX"></label>
    <div class="error" id="rv-err" hidden role="alert"></div>`;
  const err = form.querySelector("#rv-err");
  const m = openModal({ title: "Use my username on this device", body: form,
    actions: [{ label: "Cancel", kind: "ghost" }, { label: "Sign in", kind: "primary", id: "rv-go", onClick: () => form.requestSubmit() }] });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const name = form.name.value.trim(), code = form.code.value.trim().toUpperCase();
    const show = t => { err.innerHTML = `${icon("alert", { size: "sm" })}<span>${esc(t)}</span>`; err.hidden = false; };
    if (nameError(name)) { show(nameError(name)); return; }
    if (code.replace(/[^A-Z0-9]/g, "").length < 12) { show("The code has 12 letters and numbers"); return; }
    const acc = await loadAccount();
    if (!acc || typeof acc.recover !== "function") { show("Usernames are coming soon — you can study now."); return; }
    const btn = m.foot.querySelector("#rv-go"); btn.disabled = true;
    try { await withTimeout(acc.recover(name, code), 15000); m.close(); toast(`Signed in as ${name}`); }
    catch (ex) { btn.disabled = false; show(accountErrorText(ex)); }
  });
  return m;
}

export { loadAccount };
