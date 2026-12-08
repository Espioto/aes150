// js/net/sync.js — reports this browser's stats to the leaderboard. Owner: B1.  (PLAN §5.4 report(), §6.2 sync.start())
//
//   start() → stop()        idempotent. Started automatically by account.js once this browser has a username.
//   flushNow() → Promise    send now if anything changed (respects the 25 s spacing)
// Sends { mastered, seen, xp_delta, streak, decks } at most once per 25 s, only when something changed, only with a username.
// XP is sent as a delta: localStorage["aes150.m2.sync"] = { pid, sentXp } remembers what this device already reported for
// that profile; at most 600 per call (server cap), the rest goes out on the next calls. Server also caps 8,000/day.
import * as store from "../store.js?v=2.0.0-dev.1";
import { rpc, available, hasSession, ls } from "./supa.js?v=2.0.0-dev.1";
import { cached } from "./account.js?v=2.0.0-dev.1";

const KEY = "aes150.m2.sync";
const GAP = 25e3;
let started = false, timer = null, debounce = null, lastSent = 0, lastSig = "", backoffUntil = 0, sending = null;
const unsubs = [];

function payload() {
  const st = store.stats();
  const decks = {};
  for (const [d, v] of Object.entries(st.byDeck || {})) decks[d] = (v && v.mastered) || 0;
  return { mastered: st.mastered || 0, seen: st.seen || 0, streak: store.streak() || 0, decks };
}

async function send(force = false) {
  if (!available() || !hasSession()) return;
  const me = cached(); if (!me || !me.id) return;
  const now = Date.now();
  if (now < backoffUntil) return schedule(backoffUntil - now + 100);
  if (!force && now - lastSent < GAP) return schedule(GAP - (now - lastSent) + 100);
  let s = ls.get(KEY);
  if (!s || s.pid !== me.id) s = { pid: me.id, sentXp: 0 };
  const total = store.xp() || 0;
  let reset = false;
  if (total < s.sentXp) { s.sentXp = total; reset = true; }           // local progress was reset
  const delta = Math.min(600, Math.max(0, total - s.sentXp));
  const p = { ...payload(), xp_delta: delta, ...(reset ? { reset: true } : {}) };
  const sig = JSON.stringify({ ...p, xp_delta: undefined, reset: undefined });
  if (!delta && !reset && sig === lastSig) return;
  lastSent = now;
  try {
    await rpc("report", { p }, { auth: "optional" });
    s.sentXp += delta; ls.set(KEY, s); lastSig = sig;
    if (total - s.sentXp > 0) schedule(GAP + 100);                    // more XP still to send
  } catch (e) {
    if (e.code === "rate_limited") backoffUntil = Date.now() + 60e3;
    else backoffUntil = Date.now() + 2 * 60e3;                        // offline etc.: retry later, never bother the user
    schedule(backoffUntil - Date.now() + 100);
  }
}
function schedule(ms) {
  if (timer) return;
  timer = setTimeout(() => { timer = null; flushNow(); }, Math.max(1000, ms));
}
export function flushNow(force = false) {
  if (sending) return sending;
  sending = send(force).catch(() => {}).finally(() => { sending = null; });
  return sending;
}
function onChange() { clearTimeout(debounce); debounce = setTimeout(() => flushNow(), 3000); }
function onVis() { if (document.hidden) flushNow(); }

export function start() {
  if (started) return stop;
  started = true;
  unsubs.push(store.on("change", onChange), store.on("xp", onChange));
  document.addEventListener("visibilitychange", onVis);
  setTimeout(() => flushNow(), 4000);
  return stop;
}
export function stop() {
  started = false;
  unsubs.splice(0).forEach(u => { try { u(); } catch {} });
  document.removeEventListener("visibilitychange", onVis);
  clearTimeout(timer); timer = null; clearTimeout(debounce);
}

export default { start, stop, flushNow };
