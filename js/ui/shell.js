// js/ui/shell.js — sidebar, top bar (title · countdown · Feedback · account chip), mobile tab bar. Owner: F1.
import { FLAGS, SUPABASE_URL, EXAM_LABEL } from "../config.js?v=2.0.10";
import { ITEMS } from "../../data/index.js?v=2.0.10";
import * as store from "../store.js?v=2.0.10";
import { esc, icon, countdownText, countdown, $ } from "./components.js?v=2.0.10";
import { openFeedback, openOnboarding, loadAccount } from "./modals.js?v=2.0.10";

const FLAGGED = ITEMS.filter(i => i.conf && i.conf !== "ok").length;

export const NAV = [
  { id: "home", href: "#/home", label: "Home", icon: "home" },
  { id: "learn", href: "#/learn", label: "Learn", icon: "learn" },
  { id: "play", href: "#/play", label: "Play", icon: "play" },
  { sec: "Study guide" },
  { id: "browse", href: "#/browse", label: "Browse all", icon: "book" },
  { id: "top", href: "#/top", label: "Most-asked", icon: "star" },
  { id: "grid", href: "#/grid", label: "Group Grid", icon: "grid" },
  { id: "timeline", href: "#/timeline", label: "Timelines", icon: "timeline" },
  { id: "unclear", href: "#/unclear", label: "Unclear answers", icon: "help", count: FLAGGED },
  { sec: "Exam prep" },
  { id: "essay", href: "#/essay", label: "Essay prep", icon: "pen" },
  { id: "mock", href: "#/mock", label: "Mock exam", icon: "mock" },
  { id: "cheat", href: "#/cheat", label: "Cheat sheet", icon: "file" },
  { sec: "Classmates" },
  { id: "ranks", href: "#/ranks", label: "Leaderboard", icon: "trophy" },
  { id: "friends", href: "#/friends", label: "Friends", icon: "users" },
  { id: "admin", href: "#/admin", label: "Review queue", icon: "shield", admin: true },
  { sec: "" },
  { id: "settings", href: "#/settings", label: "Settings", icon: "settings" },
  { id: "about", href: "#/about", label: "About", icon: "info" },
];
const TABS = [
  { id: "home", href: "#/home", label: "Home", icon: "home" },
  { id: "learn", href: "#/learn", label: "Learn", icon: "learn" },
  { id: "play", href: "#/play", label: "Play", icon: "play" },
  { id: "ranks", href: "#/ranks", label: "Ranks", icon: "trophy" },
  { id: "more", href: "#/more", label: "More", icon: "menu" },
];
// which nav entry is "current" for a route
const NAV_OF = { item: "browse", u: "friends", room: "play", "learn": "learn" };

let me = null;          // account.me() result
let isAdmin = false;

export function renderNav(active = "") {
  const nav = document.getElementById("sidenav");
  if (nav) {
    nav.innerHTML = NAV.filter(n => !n.admin || isAdmin).map(n => n.sec !== undefined
      ? (n.sec ? `<div class="nav-sec">${esc(n.sec)}</div>` : `<div class="nav-sec" aria-hidden="true"></div>`)
      : `<a class="nav-link" href="${n.href}" data-nav="${n.id}">${icon(n.icon)}<span>${esc(n.label)}</span>${n.count ? `<span class="nav-count" aria-label="${n.count} answers">${n.count}</span>` : ""}</a>`).join("");
  }
  const tb = document.getElementById("tabbar");
  if (tb) tb.innerHTML = TABS.map(t => `<a href="${t.href}" data-tab="${t.id}">${icon(t.icon)}<span>${esc(t.label)}</span></a>`).join("");
  const foot = document.getElementById("sidefoot");
  if (foot) foot.innerHTML = `Exam: ${esc(EXAM_LABEL)}<br>Questions or mistakes? <a href="#" data-feedback>Send feedback</a>`;
  setActive(active);
}

export function setActive(route) {
  const id = NAV_OF[route] || route;
  document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  const tabIds = TABS.map(t => t.id);
  const tab = tabIds.includes(id) ? id : "more";
  document.querySelectorAll("[data-tab]").forEach(a => a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}

export function setTitle(t) {
  const el = document.getElementById("pagetitle"); if (el) el.textContent = t;
  document.title = t && t !== "Home" ? `${t} · AES 150 Midterm 2 Lab` : "AES 150 · Midterm 2 Lab";
}

/* ---------- countdown chip ---------- */
function paintCountdown() {
  const el = document.getElementById("countdown"); if (!el) return;
  const c = countdown(), t = countdownText();
  el.innerHTML = `${icon("clock", { size: "sm" })}<span class="cd-long">${esc(c.past ? t : `${t} to the midterm`)}</span><span class="cd-short">${esc(t)}</span>`;
  el.setAttribute("aria-label", c.past ? t : `${t} until the midterm, ${EXAM_LABEL}`);
  el.title = EXAM_LABEL;
}

/* ---------- account chip ---------- */
function paintAccount() {
  const el = document.getElementById("acct"); if (!el) return;
  const s = store.stats();
  if (me && me.username) {
    el.innerHTML = `<span class="avatar" aria-hidden="true">${esc(me.username.slice(0, 2).toUpperCase())}</span><span class="acct-name">${esc(me.username)}</span><span class="acct-pct" title="Exam readiness, same as the ring on Home">${s.ready}% ready</span>`;
    el.setAttribute("aria-label", `${me.username}, ${s.ready}% exam-ready — account settings`);
  } else {
    el.innerHTML = `<span class="avatar" aria-hidden="true">${icon("user", { size: "sm" })}</span><span class="acct-name">Pick a username</span>`;
    el.setAttribute("aria-label", "Pick a username");
  }
}
async function refreshAccount() {
  const acc = await loadAccount();
  if (!acc || typeof acc.me !== "function") { me = null; paintAccount(); return; }
  try { me = await acc.me(); } catch { me = null; }
  const adm = !!(me && (me.is_admin || me.isAdmin));
  if (adm !== isAdmin) { isAdmin = adm; renderNav(document.body.dataset.route || ""); }
  paintAccount();
}
export const account = () => me;

/* ---------- on-screen keyboard (visualViewport) ---------- */
function watchKeyboard() {
  const vv = window.visualViewport; if (!vv) return;
  const upd = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty("--kb", (kb > 80 ? kb : 0) + "px");
    document.body.classList.toggle("kb-open", kb > 80);
  };
  vv.addEventListener("resize", upd); vv.addEventListener("scroll", upd); upd();
}

export function applySettings(s = store.settings.get()) {
  const r = document.documentElement;
  r.classList.remove("ts-112", "ts-125");
  if (s.textSize === 112 || s.textSize === 125) r.classList.add("ts-" + s.textSize);
  r.classList.toggle("reduce-motion", !!s.reducedMotion);
}

export function initShell() {
  renderNav("");
  paintCountdown(); setInterval(paintCountdown, 20e3);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) paintCountdown(); });
  paintAccount();
  document.getElementById("feedbackBtn").addEventListener("click", () => openFeedback());
  document.addEventListener("click", e => { const a = e.target.closest("[data-feedback]"); if (a) { e.preventDefault(); openFeedback(); } });
  document.getElementById("acct").addEventListener("click", () => {
    if (me && me.username) location.hash = "#/settings"; else openOnboarding();
  });
  store.on("change", () => paintAccount());
  store.on("settings", s => applySettings(s));
  applySettings();
  watchKeyboard();
  if (FLAGS.social && SUPABASE_URL) {
    refreshAccount();
    loadAccount().then(acc => { if (acc && typeof acc.on === "function") acc.on("change", () => refreshAccount()); });
  }
}
export { refreshAccount };
