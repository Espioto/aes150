// js/ui/inbox-banner.js — game-invite banner: "X invited you to Quiz Race — Join". Owner: M1.  PLAN §4.6, §5.4.
// Standalone: `import("./ui/inbox-banner.js?v=2.0.0-dev.3").then(m => m.start())` from main.js / shell (see NOTES-M1 REQUESTS).
// Pages owned by M1 (room, friends, profile) also call start(); it is idempotent.
//   start() → stop()     uses social.inbox.start(cb) (one shared 30 s poll, only while the tab is visible and signed in)
// Shows one invite at a time (newest first), fixed above the content; "Join" goes to #/room/<CODE>; "Not now" hides that
// invite for good on this device. Invites for the room you're already in are not shown, and none show during a match. Never blocks a page; any network
// or import failure is silent.
import { FLAGS, SUPABASE_URL } from "../config.js?v=2.0.0-dev.3";

const SEEN_KEY = "aes150.m2.invites.seen";
const MODE_NAME = { race: "Quiz Race", raid: "Boss Raid" };
let stopFn = null, el = null, current = null, lastInvites = [];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function seen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { return {}; } }
function markSeen(code) {
  const s = seen(); const now = Date.now();
  for (const k of Object.keys(s)) if (now - s[k] > 6 * 3600e3) delete s[k];
  s[code] = now; try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch {}
}
const inRoom = code => new RegExp(`^#/room/${code}(\\b|$)`, "i").test(location.hash || "");

function ensureStyle() {
  if (document.getElementById("mp-inbox-style")) return;
  const s = document.createElement("style"); s.id = "mp-inbox-style";
  s.textContent = `
.mp-invite { position: fixed; z-index: 60; right: 16px; top: 64px; max-width: min(420px, calc(100vw - 24px)); display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
  padding: 12px 14px; border-radius: var(--r, 10px); background: var(--surface-2, #1d2130); border: 1px solid var(--accent, #8f7cf7); color: var(--text, #e8eaf0);
  box-shadow: 0 8px 24px rgba(0,0,0,.45); font-size: var(--fs-sm, 14px); }
.mp-invite p { margin: 0; flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
.mp-invite .row { display: flex; gap: 8px; }
@media (max-width: 860px) { .mp-invite { left: 12px; right: 12px; top: auto; bottom: calc(72px + env(safe-area-inset-bottom, 0px)); max-width: none; } }
`;
  document.head.append(s);
}

function hide() { if (el) { el.remove(); el = null; } current = null; }
function show(inv) {
  ensureStyle();
  if (current && current.code === inv.code && el) return;
  hide();
  current = inv;
  el = document.createElement("div");
  el.className = "mp-invite"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  el.id = "mp-invite";
  el.innerHTML = `<p><b>${esc(inv.from)}</b> invited you to ${esc(MODE_NAME[inv.mode] || "a game")}</p>
    <div class="row"><button class="btn btn-primary btn-sm" type="button" data-join>Join</button><button class="btn btn-ghost btn-sm" type="button" data-later>Not now</button></div>`;
  el.querySelector("[data-join]").onclick = () => { markSeen(inv.code); hide(); location.hash = `#/room/${inv.code}`; };
  el.querySelector("[data-later]").onclick = () => { markSeen(inv.code); hide(); pick(); };
  document.body.append(el);
}
const busy = () => typeof document !== "undefined" && document.body && document.body.dataset.mpPlaying === "1";   // in a match
function pick() {
  if (busy()) { if (el) { el.remove(); el = null; } current = null; return; }
  const s = seen();
  const inv = (lastInvites || []).find(i => i && i.code && !s[i.code] && !inRoom(i.code));
  if (inv) show(inv); else hide();
}
function onInbox(ib) { lastInvites = (ib && ib.invites) || []; pick(); }
function onHash() { if (current && inRoom(current.code)) { markSeen(current.code); hide(); } }

export function start() {
  if (stopFn) return stopFn;
  if (!FLAGS || !FLAGS.social || !FLAGS.multiplayer || !SUPABASE_URL || typeof document === "undefined") return () => {};
  let stopInbox = null, dead = false;
  stopFn = () => { dead = true; if (stopInbox) stopInbox(); window.removeEventListener("hashchange", onHash); window.removeEventListener("mp:playing", pick); hide(); stopFn = null; };
  window.addEventListener("hashchange", onHash);
  window.addEventListener("mp:playing", pick);
  (async () => {
    try {
      const [social, supa] = await Promise.all([import("../net/social.js?v=2.0.0-dev.3"), import("../net/supa.js?v=2.0.0-dev.3")]);
      if (dead) return;
      if (!(await supa.enabled("multiplayer"))) return;
      if (dead) return;
      stopInbox = social.inbox.start(onInbox);
    } catch { /* offline / switched off: no banner */ }
  })();
  return stopFn;
}
export function stop() { if (stopFn) stopFn(); }
export default { start, stop };
