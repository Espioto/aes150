// js/ui/components.js — shared UI helpers (PLAN §2.3). Owner: F1. Anyone may import these.
import { EXAM_AT } from "../config.js?v=2.0.0-dev.2";
import { DECKS, TOPICS, BY_ID, examName, askedLabel } from "../../data/index.js?v=2.0.0-dev.2";
import { isScorable } from "../engine/scorable.js?v=2.0.0-dev.2";
import * as store from "../store.js?v=2.0.0-dev.2";

export const ICONS = "img/icons.svg?v=2.0.0-dev.2";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** h("button", { class: "btn", onclick: fn }, "Text", childNode) → Element */
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

export function icon(name, { size = "", label = "", cls = "" } = {}) {
  const a = label ? `role="img" aria-label="${esc(label)}"` : `aria-hidden="true"`;
  return `<svg class="ic ${size ? "ic-" + size : ""} ${cls}" ${a} focusable="false"><use href="${ICONS}#i-${name}"/></svg>`;
}

/* ---------- live region + toasts ---------- */
export function announce(msg) {
  const el = document.getElementById("live"); if (!el) return;
  el.textContent = ""; setTimeout(() => { el.textContent = msg; }, 30);
}
export function toast(msg, { kind = "ok", ms = 6000, action = null } = {}) {
  const root = document.getElementById("toasts"); if (!root) return;
  const ic = kind === "bad" ? "x-circle" : kind === "warn" ? "alert" : "check-circle";
  const t = h("div", { class: `toast ${kind}` });
  t.innerHTML = `${icon(ic)}<div class="grow">${esc(msg)}</div>`;
  if (action) t.append(h("button", { class: "btn btn-ghost btn-sm", type: "button", onclick: () => { action.fn(); close(); } }, action.label));
  const x = h("button", { class: "btn btn-ghost btn-sm btn-icon", type: "button", "aria-label": "Dismiss", html: icon("x", { size: "sm" }) });
  x.onclick = () => close(); t.append(x);
  root.append(t);
  let left = Math.max(5000, ms), started = Date.now(), timer = null, paused = false;
  const run = () => { started = Date.now(); timer = setTimeout(close, left); };
  const pause = () => { if (paused) return; paused = true; clearTimeout(timer); left -= Date.now() - started; };
  const resume = () => { if (!paused) return; paused = false; run(); };
  t.addEventListener("mouseenter", pause); t.addEventListener("mouseleave", resume);
  t.addEventListener("focusin", pause); t.addEventListener("focusout", resume);
  function close() { clearTimeout(timer); t.remove(); }
  run();
  return { close };
}

/* ---------- decks, items ---------- */
export const DECK_BY_ID = Object.fromEntries(DECKS.map(d => [d.id, d]));
export const deckVar = d => `var(--${String(d).toLowerCase()})`;
export const deckName = d => DECK_BY_ID[d] ? DECK_BY_ID[d].name : d;
export const deckLabel = d => DECK_BY_ID[d] ? `Deck ${DECK_BY_ID[d].n} · ${DECK_BY_ID[d].name}` : d;
export const topicName = t => (TOPICS[t] && TOPICS[t].name) || t || "Other";
export function deckTag(d) { return `<span class="deck-tag" style="--deck:${deckVar(d)}">${esc(deckLabel(d))}</span>`; }

export function flagInfo(item) {
  if (!item || !item.conf || item.conf === "ok") return null;
  if (item.conf === "unclear") return { kind: "unclear", label: "Unclear answer" };
  if (item.confKind === "conflict") return { kind: "conflict", label: "Slides disagree" };
  if (item.confKind === "offslide") return { kind: "offslide", label: "Not in the slides" };
  return { kind: "verify", label: "Double-check this" };
}
export function flagBadge(item) {
  const f = flagInfo(item); if (!f) return "";
  return `<button type="button" class="badge badge-flag" data-flag="${esc(item.id)}" aria-label="${esc(f.label)} — what does this mean?">${icon("alert", { size: "sm" })}${esc(f.label)}</button>`;
}
export function tierChip(item) {
  const t = item.tier || 4;
  return `<span class="badge badge-t${t}">${t === 1 ? icon("star", { size: "sm" }) : ""}${esc(askedLabel(item))}</span>`;
}
export function statusBadge(id) {
  if (BY_ID[id] && !isScorable(BY_ID[id])) return noScoreBadge();
  const s = store.status(id);
  return `<span class="badge badge-${s}">${esc(store.STATUS_LABEL[s])}</span>`;
}
/** display-only items (noscore / displayOnly / no answer): shown everywhere, never asked or scored */
export function noScoreBadge() { return `<span class="badge badge-noscore" title="We don't know the expected answer, so this question is never asked or scored">${icon("info", { size: "sm" })}Display only · not scored</span>`; }
export { isScorable };
export function badgesFor(item, { status = true } = {}) {
  return [tierChip(item), status ? statusBadge(item.id) : "", flagBadge(item),
    store.questioned(item.id) ? `<span class="badge badge-info">${icon("flag", { size: "sm" })}You questioned this answer</span>` : ""].join("");
}
export function slideRefs(item) {
  const by = {};
  for (const s of (item.src && item.src.slides) || []) {
    const m = /^D(\d+):(\d+)/.exec(s); if (!m) continue;
    (by[m[1]] = by[m[1]] || []).push(+m[2]);
  }
  return Object.entries(by).map(([d, ns]) => `Deck ${d}, slide${ns.length > 1 ? "s" : ""} ${[...new Set(ns)].sort((a, b) => a - b).join(", ")}`);
}
export function sourceLine(item) {
  const refs = slideRefs(item);
  const parts = [];
  parts.push(refs.length ? `Slides: ${refs.join("; ")}` : (item.confKind === "offslide" ? "Not on the slides" : "Slides: —"));
  parts.push(askedLabel(item));
  return parts.join(" · ");
}
export function askedList(item) { return (item.asked || []).map(examName); }
export const stripTags = s => String(s ?? "").replace(/<[^>]*>/g, "");
export function answerText(item) { return item.a || ""; }

/* ---------- progress, ring ---------- */
export function progressBar(pct, { label = "", cls = "" } = {}) {
  const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
  return `<div class="progress ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p}" ${label ? `aria-label="${esc(label)}"` : ""}><span style="width:${p}%"></span></div>`;
}
export function ring(pct, big, small, { size = 132, label = "" } = {}) {
  const r = 52, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
  return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${esc(label || `${big} ${small}`)}">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ring-bg" cx="60" cy="60" r="${r}"/><circle class="ring-fg" cx="60" cy="60" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(1)}"/></svg>
    <div class="ring-label"><b>${esc(big)}</b><span>${esc(small)}</span></div></div>`;
}

/* ---------- empty / coming soon ---------- */
export function emptyState({ icon: ic = "info", title, text = "", action = "" }) {
  return `<div class="empty">${icon(ic)}<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ""}${action}</div>`;
}
export function comingSoon(title, text = "This part of the site is still being built. Everything for studying already works.") {
  return `<div class="page-head"><div><h1>${esc(title)}</h1></div></div>` +
    emptyState({ icon: "sparkles", title: "Coming soon", text, action: `<a class="btn btn-primary" href="#/home">Back to Home</a>` });
}

/* ---------- popover (used by flag badges) ---------- */
let openPop = null;
export function closePopover() { if (openPop) { openPop.remove(); openPop = null; } }
try { window.addEventListener("resize", closePopover); } catch {}
export function popover(anchor, content, { label = "Details" } = {}) {
  closePopover();
  const p = h("div", { class: "popover", role: "dialog", "aria-label": label });
  if (typeof content === "string") p.innerHTML = content; else p.append(content);
  document.body.append(p);
  const r = anchor.getBoundingClientRect();
  const w = p.offsetWidth, vw = document.documentElement.clientWidth;
  let left = r.left + window.scrollX; if (left + w > vw - 12) left = Math.max(12, vw - 12 - w);
  p.style.left = left + "px"; p.style.top = (r.bottom + window.scrollY + 8) + "px";
  openPop = p;
  const onDoc = e => { if (!p.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) done(); };
  const onKey = e => { if (e.key === "Escape") { done(); anchor.focus(); } };
  function done() { closePopover(); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); }
  setTimeout(() => { document.addEventListener("mousedown", onDoc, true); document.addEventListener("keydown", onKey, true); });
  const f = p.querySelector("button, a, [tabindex]"); if (f) f.focus();
  return { el: p, close: done };
}
const FLAG_HELP = {
  unclear: "We could not settle this answer from the slides or past exams. Every listed alternative is accepted.",
  conflict: "The slides and the historical record (or two slides) disagree. We show the slide's version and accept both.",
  offslide: "This answer is not on the slides we were given; it comes from past-exam wording or standard history.",
  verify: "This answer needs a second look.",
};
/** Delegated click handler: any [data-flag="<itemId>"] opens a note with "Disagree?". Call once per page root. */
export function wireFlagBadges(root, getItem) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-flag]"); if (!b || !root.contains(b)) return;
    e.preventDefault();
    const item = getItem(b.dataset.flag); if (!item) return;
    const f = flagInfo(item);
    const box = h("div");
    box.innerHTML = `<p><b>${esc(f.label)}.</b> ${esc(FLAG_HELP[f.kind])}</p>${item.confNote ? `<p class="muted">${esc(item.confNote)}</p>` : ""}`;
    const row = h("div", { class: "row" });
    row.append(h("button", { class: "btn btn-secondary btn-sm", type: "button", onclick: async () => { closePopover(); const m = await import("./modals.js?v=2.0.0-dev.2"); m.openDisagree(item); } }, "Disagree?"));
    row.append(h("a", { class: "btn btn-ghost btn-sm", href: "#/unclear", onclick: closePopover }, "All unclear answers"));
    box.append(row);
    popover(b, box, { label: f.label });
  });
}

/* ---------- misc ---------- */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  try {
    const ta = h("textarea", { style: { position: "fixed", top: "-1000px", opacity: "0" } }); ta.value = text;
    document.body.append(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}
export function downloadText(name, text, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const EXAM_MS = Date.parse(EXAM_AT);
/** Time left until the exam, from the absolute instant in config (time-zone independent). */
export function countdown(now = Date.now()) {
  const ms = EXAM_MS - now;
  const s = Math.max(0, Math.floor(ms / 1000));
  return { ms, past: ms <= 0, d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
}
export function countdownText(now = Date.now()) {
  const c = countdown(now);
  if (c.past) return c.ms > -3 * 3600e3 ? "Exam in progress" : "Exam done";
  if (c.d >= 1) return `${c.d}d ${c.h}h`;
  if (c.h >= 1) return `${c.h}h ${c.m}m`;
  return `${c.m}m`;
}
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function shuffle(arr, rnd = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const plural = (n, w, p = w + "s") => `${n} ${n === 1 ? w : p}`;
export function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
}
/** "**bold**" markup used in data files → safe HTML */
export const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
