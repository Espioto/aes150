// js/main.js — boot: shell, router, onboarding, version check, outbox retry. Owner: F1 (fixes: FX).
import { VERSION, FLAGS, SUPABASE_URL } from "./config.js?v=2.0.0-dev.3";
import * as store from "./store.js?v=2.0.0-dev.3";
import { initShell } from "./ui/shell.js?v=2.0.0-dev.3";
import { start } from "./router.js?v=2.0.0-dev.3";
import { flushOutbox } from "./ui/modals.js?v=2.0.0-dev.3";
import { icon } from "./ui/components.js?v=2.0.0-dev.3";
import { maybeShow } from "./pages/onboarding.js?v=2.0.0-dev.3";
import { isOutdated } from "./ui/version.js?v=2.0.0-dev.3";

initShell();
start();
import("./ui/inbox-banner.js?v=2.0.0-dev.3").then(m => m.start()).catch(() => {});   // game-invite banner (M1)

// first visit: onboarding (dismissible; "Skip — just study")
setTimeout(() => maybeShow(), 350);

// queued Feedback / Disagree reports from earlier visits
setTimeout(() => { flushOutbox().catch(() => {}); }, 2500);

/* ---------- new-version banner (§6.1): version.json on load, on focus, every 10 min ---------- */
// build/deploy.mjs puts ?v=<VERSION> on every module, CSS and icon URL, so a reload fetches only new files.
// The reload adds ?v=<new> to the page URL as well: that skips the CDN's 10-minute copy of index.html.
let shown = false;
function reloadTo(v) {
  try { location.replace(`${location.pathname}?v=${encodeURIComponent(v || Date.now())}${location.hash}`); }
  catch { location.reload(); }
}
function showBanner(text, v) {
  if (shown) return; shown = true;
  const b = document.getElementById("banner"); if (!b) return;
  b.innerHTML = `${icon("refresh")}<span class="grow">${text}</span><button class="btn btn-primary btn-sm" type="button" id="reloadBtn">Reload</button>`;
  b.hidden = false;
  document.getElementById("reloadBtn").onclick = () => reloadTo(v);
}
async function checkVersion() {
  if (shown) return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return;
    const v = (await r.json()).version;
    if (v && v !== VERSION) showBanner("A new version is available.", v);
  } catch {}
}
checkVersion();
window.addEventListener("focus", checkVersion);
setInterval(checkVersion, 10 * 60e3);

/* ---------- server min_version (app_config): a soft nudge, never a block ---------- */
// isOutdated compares numeric cores only, so a pre-release of the minimum (2.0.0-dev.1 vs 2.0.0) is fine.
setTimeout(async () => {
  if (!(FLAGS && FLAGS.social && SUPABASE_URL)) return;
  try {
    const supa = await import("./net/supa.js?v=2.0.0-dev.3");
    const cfg = await supa.appConfig();
    if (cfg && cfg.min_version && isOutdated(VERSION, cfg.min_version)) showBanner("A newer version is out — reload to keep games and leaderboards working.", cfg.min_version);
  } catch {}
}, 4000);

// debugging handle for QA / other workers
window.__aes150 = { store, VERSION };
