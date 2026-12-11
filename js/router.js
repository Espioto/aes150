// js/router.js — hash router (PLAN §2.2 router rules). Owner: F1.
// Rules: hash routes · clicking a link to the current hash re-renders · unknown routes → Home ·
// focus moves to the page <h1> · scroll resets to top · pages are lazy-imported; a failed import shows "Coming soon".
import { FLAGS, SUPABASE_URL } from "./config.js?v=2.0.11";
import { setTitle, setActive, NAV } from "./ui/shell.js?v=2.0.11";
import { comingSoon, esc, icon, closePopover } from "./ui/components.js?v=2.0.11";

export const ROUTES = {
  home: { file: "home", title: "Home" },
  learn: { file: "learn", title: "Learn" },
  play: { file: "play", title: "Play" },
  room: { file: "room", title: "Game room", social: true },
  browse: { file: "browse", title: "Browse" },
  item: { file: "item", title: "Question" },
  top: { file: "top", title: "Most-asked questions" },
  grid: { file: "grid", title: "Group Grid" },
  timeline: { file: "timeline", title: "Timelines" },
  unclear: { file: "unclear", title: "Unclear answers" },
  essay: { file: "essay", title: "Essay prep" },
  mock: { file: "mock", title: "Mock exam" },
  cheat: { file: "cheat", title: "Cheat sheet" },
  ranks: { file: "ranks", title: "Leaderboard", social: true },
  friends: { file: "friends", title: "Friends", social: true },
  u: { file: "profile", title: "Profile", social: true },
  admin: { file: "admin", title: "Review queue", social: true },
  settings: { file: "settings", title: "Settings" },
  about: { file: "about", title: "About" },
  more: { builtin: renderMore, title: "More" },
};

const mods = new Map();
async function load(file) {
  if (mods.has(file)) return mods.get(file);
  const p = import(`./pages/${file}.js?v=2.0.11`);
  mods.set(file, p);
  p.catch(() => mods.delete(file));
  return p;
}

export function parse(hash = location.hash) {
  const raw = (hash || "").replace(/^#\/?/, "");
  const [path, qs = ""] = raw.split("?");
  const segs = path.split("/").filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  return { route: segs[0] || "", params: segs.slice(1), query: new URLSearchParams(qs), path };
}

let cleanup = null, token = 0;
const el = () => document.getElementById("page");

export async function render() {
  const my = ++token;
  const { route, params, query, path } = parse();
  const def = ROUTES[route];
  if (!def) { history.replaceState(null, "", "#/home"); return render(); }
  // retired: formats the exam never uses (ordering dates, matching, sorting)
  if ((route === "play" && ["timeline", "sort", "match"].includes(params[0])) || route === "timeline") { history.replaceState(null, "", "#/play"); return render(); }
  if (cleanup) { try { typeof cleanup === "function" ? cleanup() : cleanup.destroy && cleanup.destroy(); } catch (e) { console.error(e); } cleanup = null; }
  const page = el();
  closePopover();
  document.body.dataset.route = route;
  document.body.className = document.body.className.replace(/\broute-\S+/g, "").trim() + " route-" + route;
  page.className = "page";
  setActive(route); setTitle(def.title);
  window.scrollTo(0, 0);
  const ctx = { route, params, query, path, hash: location.hash, setTitle, rerender: render };

  let mod = null;
  if (def.builtin) mod = { render: def.builtin };
  else if (def.social && (!FLAGS.social || !SUPABASE_URL) && route !== "room") mod = null;
  else {
    const files = route === "play" && params[0] ? [`game-${params[0]}`, def.file] : [def.file];
    for (const f of files) { try { mod = await load(f); break; } catch (e) { if (files.length === 1 || f === def.file) console.warn(`page ${f} not available`, e); } }
  }
  if (my !== token) return;
  if (!mod) { page.innerHTML = comingSoon(def.title, def.social ? "Leaderboards, friends and games with classmates are being switched on. Studying works without them." : undefined); focusH1(page); return; }
  if (mod.title) setTitle(mod.title);
  else if (mod.default && mod.default.title) setTitle(mod.default.title);
  const fn = mod.render || mod.mount || (typeof mod.default === "function" ? mod.default : mod.default && (mod.default.render || mod.default.mount));
  if (typeof fn !== "function") { page.innerHTML = comingSoon(def.title); focusH1(page); return; }
  page.innerHTML = "";
  try {
    const r = await fn.call(mod.default && typeof mod.default === "object" ? mod.default : mod, page, ctx);
    if (my !== token) { if (r) { try { typeof r === "function" ? r() : r.destroy && r.destroy(); } catch {} } return; }
    cleanup = r || null;
  } catch (e) {
    console.error(e);
    if (my !== token) return;
    page.innerHTML = `<div class="page-head"><div><h1>${esc(def.title)}</h1></div></div>
      <div class="notice notice-bad">${icon("alert")}<div><p><b>Something went wrong on this page.</b></p><p>Reload, or go back to Home. If it keeps happening, use Feedback (top right) so we can fix it.</p>
      <div class="row"><button class="btn btn-secondary btn-sm" type="button" onclick="location.reload()">Reload</button><a class="btn btn-ghost btn-sm" href="#/home">Home</a></div></div></div>`;
  }
  focusH1(page);
}

// Page focus hook: a page that wants focus somewhere other than its <h1> (Learn's answer box, a game's first tile) either
// marks that element with [data-autofocus] or simply focuses one of its own controls during render(); the router then
// leaves focus there. Otherwise focus moves to the page <h1> (PLAN §2.2).
function focusH1(page) {
  if (document.querySelector(".modal-backdrop")) return;     // don't steal focus from an open modal
  const want = page.querySelector("[data-autofocus]");
  if (want) { try { want.focus({ preventScroll: true }); } catch { want.focus(); } if (document.activeElement === want) return; }
  const a = document.activeElement;
  if (a && a !== page && page.contains(a) && !/^H[1-6]$/.test(a.tagName)) return;     // a control the page focused itself
  const h1 = page.querySelector("h1");
  const target = h1 || page;
  if (h1 && !h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
  try { target.focus({ preventScroll: true }); } catch { target.focus(); }
}

function renderMore(page) {
  const items = NAV.filter(n => n.id && !["home", "learn", "play", "ranks", "admin"].includes(n.id));
  page.innerHTML = `<div class="page-head"><div><h1>More</h1><p>Everything else on the site.</p></div></div>
    <div class="more-grid">${items.map(n => `<a href="${n.href}">${icon(n.icon)}<span>${esc(n.label)}</span></a>`).join("")}
    <a href="#" data-feedback>${icon("message")}<span>Send feedback</span></a></div>`;
}

export function start() {
  window.addEventListener("hashchange", render);
  // a link to the page we're already on re-renders it instead of doing nothing (v1 "Done" bug)
  document.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a) return;
    if (a.getAttribute("href") === location.hash) { e.preventDefault(); render(); }
  });
  if (!location.hash || !location.hash.startsWith("#/")) history.replaceState(null, "", "#/home");
  render();
}
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
