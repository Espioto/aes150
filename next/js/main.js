// js/main.js — boot: shell, router, onboarding, version check, outbox retry. Owner: F1.
import { VERSION } from "./config.js";
import * as store from "./store.js";
import { initShell } from "./ui/shell.js";
import { start } from "./router.js";
import { flushOutbox } from "./ui/modals.js";
import { icon } from "./ui/components.js";
import { maybeShow } from "./pages/onboarding.js";

initShell();
start();

// first visit: onboarding (dismissible; "Skip — just study")
setTimeout(() => maybeShow(), 350);

// queued Feedback / Disagree reports from earlier visits
setTimeout(() => { flushOutbox().catch(() => {}); }, 2500);

/* ---------- new-version banner (§6.1): version.json on load, on focus, every 10 min ---------- */
let shown = false;
async function checkVersion() {
  if (shown) return;
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) return;
    const v = (await r.json()).version;
    if (v && v !== VERSION) {
      shown = true;
      const b = document.getElementById("banner");
      b.innerHTML = `${icon("refresh")}<span class="grow">A new version is available.</span><button class="btn btn-primary btn-sm" type="button" id="reloadBtn">Reload</button>`;
      b.hidden = false;
      document.getElementById("reloadBtn").onclick = () => location.reload();
    }
  } catch {}
}
checkVersion();
window.addEventListener("focus", checkVersion);
setInterval(checkVersion, 10 * 60e3);

// debugging handle for QA / other workers
window.__aes150 = { store, VERSION };
