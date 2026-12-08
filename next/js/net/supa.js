// js/net/supa.js — the only module that talks to Supabase directly. Owner: B1.
//
// Contract (PLAN §6.2): every call resolves or throws NetError{ code }; nothing here may block or break a study page.
//   available() → boolean                 config present + FLAGS.social (sync, no network)
//   NetError(code, message?)               codes: offline | timeout | unavailable | disabled | not_signed_in | no_profile |
//                                          rate_limited | name_taken | name_blocked | name_reserved | name_format | forbidden | … (server message)
//   rpc(fn, args, { auth:"none"|"optional"|"session", timeout }) → result
//        "none"     : publishable key only (read-only functions; never creates an account)
//        "optional" : sends the session token if this browser already has one (leaderboard "me" row, profile_card friend state)
//        "session"  : creates an anonymous session first if needed (lazy sign-in, PLAN §5.2)
//   hasSession() → boolean (sync)          ensureSession() → session      signOutLocal()
//   appConfig({ fresh }) → { flags, motd, min_version, total_items }   (cached 5 min; never throws)
//   enabled(feature) → Promise<boolean>    feature ∈ leaderboard | friends | multiplayer | feedback  (remote off-switch)
//   client() → Promise<SupabaseClient>     (loads js/vendor/supabase.js on first use — Realtime/rooms only need this)
//
// The vendored library is @supabase/supabase-js 2.120.0 UMD (see NOTES-B1.md for the sha256), loaded with a <script> tag
// only when a session is needed. Plain read-only calls use fetch() directly and never load it.
import { SUPABASE_URL, SUPABASE_ANON_KEY, FLAGS, VERSION } from "../config.js?v=2.0.0-dev.1";

export const AUTH_KEY = "aes150.m2.auth";
const CFG_KEY = "aes150.m2.cfg";
export const TIMEOUT = 5000;

export class NetError extends Error {
  constructor(code, message, extra = {}) {
    super(message || code);
    this.name = "NetError"; this.code = code;
    Object.assign(this, extra);
  }
}

export function available() {
  return !!(FLAGS && FLAGS.social && SUPABASE_URL && SUPABASE_ANON_KEY);
}

const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
export { ls };

/* ---------------- low-level fetch with timeout ---------------- */
// circuit breaker: after a timeout/offline failure, fail fast for 20 s so pages show their offline state quickly
let downUntil = 0;
export function serverDown() { return Date.now() < downUntil; }
export async function fetchT(url, opts = {}, ms = TIMEOUT) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new NetError("offline", "You're offline");
  if (Date.now() < downUntil) throw new NetError("offline", "Can't reach the server");
  const ctl = new AbortController();
  const outer = opts.signal;
  if (outer) { if (outer.aborted) ctl.abort(); else outer.addEventListener("abort", () => ctl.abort(), { once: true }); }
  const t = setTimeout(() => ctl.abort(new NetError("timeout", "The server took too long")), ms);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal });
  } catch (e) {
    if (!(outer && outer.aborted)) downUntil = Date.now() + 20e3;
    if (e instanceof NetError) throw e;
    if (ctl.signal.aborted && !(outer && outer.aborted)) throw new NetError("timeout", "The server took too long");
    throw new NetError("offline", "Can't reach the server");
  } finally { clearTimeout(t); }
}

/* ---------------- the supabase-js client (lazy) ---------------- */
let libP = null, clientP = null;
function loadLib() {
  if (globalThis.supabase && globalThis.supabase.createClient) return Promise.resolve(globalThis.supabase);
  if (libP) return libP;
  libP = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = new URL("../vendor/supabase.js?v=2.0.0-dev.1", import.meta.url).href;
    s.async = true;
    const t = setTimeout(() => { libP = null; reject(new NetError("timeout", "Loading the account library took too long")); }, 15000);
    s.onload = () => { clearTimeout(t); globalThis.supabase && globalThis.supabase.createClient ? resolve(globalThis.supabase) : (libP = null, reject(new NetError("unavailable", "Account library missing"))); };
    s.onerror = () => { clearTimeout(t); libP = null; s.remove(); reject(new NetError("offline", "Can't load the account library")); };
    document.head.appendChild(s);
  });
  return libP;
}

export function client() {
  if (!available()) return Promise.reject(new NetError("unavailable", "Accounts are switched off"));
  if (clientP) return clientP;
  clientP = loadLib().then(lib => lib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH_KEY },
    global: { fetch: (u, o) => fetchT(u, o, 8000), headers: { "x-client-info": `aes150/${VERSION}` } },
    realtime: { params: { eventsPerSecond: 5 } },
  })).catch(e => { clientP = null; throw e; });
  return clientP;
}

/* ---------------- sessions ---------------- */
function storedSession() {
  const s = ls.get(AUTH_KEY);
  // supabase-js v2 stores the session object itself (older builds wrapped it in { currentSession })
  const sess = s && (s.access_token ? s : s.currentSession);
  return sess && sess.access_token ? sess : null;
}
export function hasSession() { return available() && !!storedSession(); }

/** A valid access token for this browser's session, or null. Never creates a session. */
async function currentToken() {
  const s = storedSession();
  if (!s) return null;
  if (s.expires_at && s.expires_at * 1000 > Date.now() + 60e3 && !clientP) return s.access_token;
  try {
    const c = await client();
    const { data } = await c.auth.getSession();            // refreshes an expired token
    return (data && data.session && data.session.access_token) || null;
  } catch (e) { if (e instanceof NetError) throw e; return null; }
}

let signingIn = null;
/** Returns a session, creating an anonymous one the first time (lazy sign-in). */
export async function ensureSession() {
  if (!available()) throw new NetError("unavailable", "Accounts are switched off");
  const c = await client();
  const { data } = await c.auth.getSession();
  if (data && data.session) return data.session;
  if (!signingIn) {
    signingIn = (async () => {
      const { data: d, error } = await c.auth.signInAnonymously();
      if (error) {
        const m = String(error.message || error.code || "");
        if (/anonymous.*disabled|signups? not allowed/i.test(m)) throw new NetError("unavailable", "Sign-ins are switched off right now");
        if (error.status === 429 || /rate/i.test(m)) throw new NetError("rate_limited", "Too many new sign-ins from this network — try again in a few minutes");
        if (/fetch|network|timeout/i.test(m) || error.name === "AuthRetryableFetchError") throw new NetError("offline", "Can't reach the server");
        throw new NetError("auth_failed", m);
      }
      return d.session;
    })().finally(() => { signingIn = null; });
  }
  return signingIn;
}

/** Forget this browser's session locally (after sign_out_device). */
export async function signOutLocal() {
  try { if (clientP) { const c = await clientP; await c.auth.signOut({ scope: "local" }); } } catch {}
  ls.set(AUTH_KEY, null);
}

/* ---------------- RPC ---------------- */
function mapError(status, body) {
  const msg = body && typeof body === "object" ? (body.message || body.msg || body.error_description || body.error || "") : String(body || "");
  const pgc = body && body.code;
  if (pgc === "42501") return new NetError("forbidden", "Not allowed", { status });
  if (pgc === "PGRST202") return new NetError("unavailable", "The server isn't set up yet", { status });
  if (pgc === "PGRST301" || pgc === "PGRST303" || /JWT/i.test(msg)) return new NetError("auth_expired", msg, { status });
  if (status === 400 && /^[a-z_]+$/.test(msg)) return new NetError(msg, msg, { status, detail: body.details || body.detail });
  if (status === 429) return new NetError("rate_limited", msg, { status });
  if (status >= 500) return new NetError("unavailable", msg || "Server error", { status });
  return new NetError(msg && /^[a-z_]+$/.test(msg) ? msg : `http_${status}`, msg, { status });
}

export async function rpc(fn, args = {}, { auth = "none", timeout = TIMEOUT } = {}) {
  if (!available()) throw new NetError("unavailable", "Accounts are switched off");
  let token = null;
  if (auth === "session") token = (await ensureSession()).access_token;
  else if (auth === "optional") token = await currentToken().catch(() => null);
  const call = async tok => {
    const r = await fetchT(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json", Accept: "application/json",
                 ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
      body: JSON.stringify(args || {}),
    }, timeout);
    const txt = await r.text();
    let body = null; try { body = txt ? JSON.parse(txt) : null; } catch { body = txt; }
    if (!r.ok) throw mapError(r.status, body);
    return body;
  };
  try { return await call(token); }
  catch (e) {
    if (e.code === "auth_expired" && token) {               // refresh once, then retry
      const c = await client(); const { data } = await c.auth.refreshSession();
      const t2 = data && data.session && data.session.access_token;
      if (t2) return call(t2);
    }
    throw e;
  }
}

/* ---------------- app_config: remote off-switch ---------------- */
const DEFAULT_CFG = { flags: { leaderboard: true, friends: true, multiplayer: true, feedback: true }, motd: "", min_version: "", total_items: 0 };
let cfgP = null;
export function appConfig({ fresh = false } = {}) {
  if (!available()) return Promise.resolve({ ...DEFAULT_CFG, flags: { leaderboard: false, friends: false, multiplayer: false, feedback: false } });
  const c = ls.get(CFG_KEY);
  if (!fresh && c && Date.now() - c.at < 5 * 60e3) return Promise.resolve(c.v);
  if (cfgP && !fresh) return cfgP;
  cfgP = rpc("app_config", {}, { auth: "none" })
    .then(v => { const val = { ...DEFAULT_CFG, ...(v || {}), flags: { ...DEFAULT_CFG.flags, ...((v && v.flags) || {}) } }; ls.set(CFG_KEY, { at: Date.now(), v: val }); return val; })
    .catch(() => (c && c.v) || DEFAULT_CFG)
    .finally(() => { setTimeout(() => { cfgP = null; }, 0); });
  return cfgP;
}
export async function enabled(feature) {
  if (!available()) return false;
  const c = await appConfig();
  return !c.flags || c.flags[feature] !== false;
}
/** Throws NetError("disabled") if the admin switched the feature off. */
export async function requireFeature(feature) {
  if (!available()) throw new NetError("unavailable", "Accounts are switched off");
  if (!(await enabled(feature))) throw new NetError("disabled", "This is switched off for now");
}

/** Plain-English message for any NetError (pages use it for their offline/error states). */
export function errorText(e) {
  const c = (e && e.code) || "";
  if (c === "offline" || c === "timeout" || c === "unavailable" || c === "auth_failed" || /^http_5/.test(c)) return "Can't reach the server right now. Studying works offline.";
  if (c === "disabled") return "This is switched off for now. Studying works as usual.";
  if (c === "rate_limited") return "Too many tries — wait a few minutes and try again.";
  if (c === "no_profile" || c === "not_signed_in") return "Pick a username first.";
  if (c === "banned") return "This username has been blocked.";
  if (c === "forbidden") return "You don't have access to this.";
  if (c === "no_such_user") return "No one has that username.";
  if (c === "self") return "That's you.";
  if (c === "too_many_pending") return "You have 25 requests waiting — wait for some answers first.";
  if (c === "too_many_friends") return "You've reached 150 friends.";
  if (c === "not_friends") return "You can only invite friends.";
  if (c === "no_room") return "No room with that code.";
  return "Something went wrong. Try again in a moment.";
}

export default { available, rpc, ensureSession, hasSession, client, appConfig, enabled, requireFeature, errorText, NetError, signOutLocal };
