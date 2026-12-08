// js/engine/scorable.js — ONE rule for "can this item be scored?" (dependency-free; safe to import anywhere, incl. node).
// An item is display-only (shown in Browse / Item / Unclear with its note, never asked or scored) when it has
//   noscore:true (content spelling, CONTENT §8 — e.g. d10-055, no known answer) · noScore:true · displayOnly:true (e.g. p-029)
//   · or no answer text.
// Learn (select.js poolFor), exgen (capabilities/make), the store's totals, the mock exam, and the games/multiplayer pools
// must all filter with this. Re-exported as select.isScorable, exgen.scorable and store.scorable.
export function isScorable(it) {
  if (!it || it.noscore || it.noScore || it.displayOnly) return false;
  const a = it.a;
  return typeof a === "string" ? a.trim().length > 0 : !!a;
}
export default isScorable;
