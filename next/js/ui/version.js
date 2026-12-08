// js/ui/version.js — version strings (pure; node-testable). Owner: FX (shell).
//   cmpVersion(a, b) → -1 | 0 | 1     semver-ish: numeric core first ("2.0.10" > "2.0.9"), then a pre-release sorts
//                                     before its release ("2.0.0-dev.1" < "2.0.0"); junk compares as 0.0.0
//   isOutdated(current, min) → bool   true only when current's numeric core is strictly below min's core.
//        A pre-release of the minimum (current "2.0.0-dev.1", min "2.0.0") is NOT outdated — dev/preview builds must
//        never be nagged or blocked by the server's min_version. Empty/invalid min → false.
const parse = v => {
  const m = /^\s*v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?\s*$/.exec(String(v ?? ""));
  if (!m) return null;
  return { core: m[1].split(".").map(Number), pre: m[2] ? m[2].split(".") : null };
};
const cmpCore = (a, b) => {
  for (let i = 0; i < Math.max(a.length, b.length, 3); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x < y ? -1 : 1; }
  return 0;
};
export function cmpVersion(a, b) {
  const A = parse(a) || { core: [0], pre: null }, B = parse(b) || { core: [0], pre: null };
  const c = cmpCore(A.core, B.core); if (c) return c;
  if (!A.pre && !B.pre) return 0;
  if (!A.pre) return 1; if (!B.pre) return -1;
  for (let i = 0; i < Math.max(A.pre.length, B.pre.length); i++) {
    const x = A.pre[i], y = B.pre[i];
    if (x === undefined) return -1; if (y === undefined) return 1;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) { if (+x !== +y) return +x < +y ? -1 : 1; continue; }
    if (nx !== ny) return nx ? -1 : 1;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
export function isOutdated(current, min) {
  const C = parse(current), M = parse(min);
  if (!C || !M) return false;
  return cmpCore(C.core, M.core) < 0;
}
export default { cmpVersion, isOutdated };
