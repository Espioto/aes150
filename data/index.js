// Owned by the orchestrator (PLAN §6.2). Merges deck files with generated/freq.js.
import { DECKS, TOPICS, TIERS } from "./meta.js?v=2.0.13";
import FREQ from "./generated/freq.js?v=2.0.13";
import d7 from "./items/d7.js?v=2.0.13"; import d8 from "./items/d8.js?v=2.0.13"; import d9 from "./items/d9.js?v=2.0.13"; import d10 from "./items/d10.js?v=2.0.13";
import d11 from "./items/d11.js?v=2.0.13"; import d12 from "./items/d12.js?v=2.0.13"; import d13 from "./items/d13.js?v=2.0.13"; import d14 from "./items/d14.js?v=2.0.13";
import SAMPLE from "./items/_sample.js?v=2.0.13";
import PARKED from "./items/parked.js?v=2.0.13";
import GISTS from "./gists.js?v=2.0.13";
import PICTEXT from "./pictext.js?v=2.0.13";
import RELEVANCE from "./relevance.js?v=2.0.13";
import { FLAGS } from "../js/config.js?v=2.0.13";

const real = [...d7, ...d8, ...d9, ...d10, ...d11, ...d12, ...d13, ...d14, ...(FLAGS.parked ? PARKED : [])];
export const PARKED_COUNT = PARKED.length;   // "Not lectured yet" pack: deck "P", off until the professor covers it
const raw = real.length ? real : SAMPLE;          // fixtures only until content lands
export const USING_SAMPLE = !real.length;
export const ITEMS = raw.map(it => {
  const f = (it.cl && FREQ[it.cl]) || null;
  const tier = it.tierOverride ?? (f ? f.tier : 4);
  // exam format only: picture items are asked as text (the exam has no pictures); a bare-year answer that no past exam
  // asked is date memorization, so it is shown in Browse but never asked or scored
  const rel = RELEVANCE[it.id] || null;
  // trivia questions reworked to ask what matters: a plain single-answer question with its own answer, variants, choices and gist
  const rw = rel && rel.rework ? { type: "short", q: rel.q, a: rel.a, acc: rel.acc || [], ch: rel.ch || [], gist: rel.gist, strict: !!rel.strict, oldQ: it.q, oldA: it.a, reworked: true,
    parts: undefined, need: undefined, kp: undefined, distract: undefined, tf: undefined, label: undefined, cloze: undefined, order: undefined, img: undefined, year: undefined } : null;
  const dateDrill = !rw && tier === 4 && /^\s*\d{4}s?\s*$/.test(String(it.a)) && it.type === "short";
  return { ...it, ...(it.type === "pic" && PICTEXT[it.id] ? { q: PICTEXT[it.id], picQ: it.q } : {}), ...(dateDrill ? { noScore: true, dateDrill: true } : {}),
    ...(rel && rel.q && !rw ? { q: rel.q, oldQ: it.q } : {}), ...(rel && rel.v === "cut" ? { noScore: true, cut: rel.why || true } : {}),
    tier, asked: f ? f.asked : [], n: f ? f.n : 0, rs: f ? f.rs : "", weight: TIERS[tier].weight,
    gist: GISTS[it.id] || it.gist || "", ...(rw || {}) };
});
export const BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export { DECKS, TOPICS, TIERS };

const examName = code => {            // "E2:F24#20" -> "Fall 2024 second midterm #20"
  const m = /^E([12]):([FS])(\d\d)(EC)?#?(\w*)/.exec(code); if (!m) return code;
  return `${m[2] === "F" ? "Fall" : "Summer"} 20${m[3]} ${m[1] === "2" ? "second" : "first"} midterm${m[4] ? " extra credit" : ""}${m[5] ? " #" + m[5] : ""}`;
};
export { examName };
export function askedLabel(item) {
  return item.n ? `Asked in ${item.n} past exam${item.n === 1 ? "" : "s"}` : "From the slides";
}
