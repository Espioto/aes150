// js/pages/onboarding.js — first-visit flow (PLAN §2.4). The modal lives in ui/modals.js (openOnboarding) so the
// account chip and Home can open it too; this module decides when to show it. Owner: F1.
import * as store from "../store.js?v=2.0.0-dev.3";
import { openOnboarding } from "../ui/modals.js?v=2.0.0-dev.3";

/** First visit = onboarding not yet seen on this device. Deep links to the cheat sheet / an item skip it. */
export function shouldShow(hash = location.hash) {
  if (store.settings.get("onboarded") || /^#\/(cheat|item)\b/.test(hash)) return false;
  try { const v = JSON.parse(localStorage.getItem("aes150.m2.me") || "null"); if (v && v.v && v.v.username) return false; } catch (e) {}
  return true;
}
export function maybeShow() { if (shouldShow()) { openOnboarding(); return true; } return false; }
export { openOnboarding as open };
