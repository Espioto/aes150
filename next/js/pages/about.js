// #/about — sources, privacy, disclaimer. Owner: F1.
import { VERSION, EXAM_LABEL } from "../config.js?v=2.0.0-dev.2";
import { ITEMS, DECKS } from "../../data/index.js?v=2.0.0-dev.2";
import { esc, icon } from "../ui/components.js?v=2.0.0-dev.2";

export const title = "About";

export function render(el) {
  el.classList.add("narrow");
  const flagged = ITEMS.filter(i => i.conf && i.conf !== "ok").length;
  el.innerHTML = `
  <div class="page-head"><div><h1>About this site</h1><p>A free study tool made by a classmate for AES 150's second midterm (${esc(EXAM_LABEL)}). Not affiliated with the University of Washington or the course staff.</p></div></div>
  <section class="card mb4"><h2 class="card-title">Where the answers come from</h2>
    <ol>
      <li><b>This year's lecture slides</b> — the 8 decks: ${DECKS.map(d => esc(`${d.n} ${d.name}`)).join(" · ")}.</li>
      <li>Text inside slide images (read by hand where the PDF text was missing).</li>
      <li>The wording and options of <b>19 past exams</b> (11 second exams, 8 first midterms that covered decks 7-10). They tell us how often each question was asked.</li>
      <li>Standard history, only when the slides are silent — those answers are flagged.</li>
    </ol>
    <p>When a slide disagrees with the historical record, the slide's version is shown (that's what the class was taught) and both are accepted. ${flagged} answers carry a flag; they're all listed on <a href="#/unclear">Unclear answers</a>.</p>
    <p class="mb0">Topics that past exams asked about but that are not in our 8 decks (for example Japanese American internment, Jewish immigration, the Great Migration) are left out on purpose.</p>
  </section>
  <section class="card mb4"><h2 class="card-title">How progress works</h2>
    <p>Each question moves through <b>New → Learning → Almost → Mastered</b>. Multiple choice, matching and games get a question to Learning; typing it from memory makes it Almost; typing it again at least 20 minutes later makes it Mastered — because the exam is fill-in and spelling counts.</p>
    <p class="mb0"><b>Exam readiness</b> weights each question by how often it was asked: tier 1 (asked 6+ times) counts 8×, tier 2 5×, tier 3 3×, slide-only 1×.</p>
  </section>
  <section class="card mb4"><h2 class="card-title">Privacy</h2>
    <ul class="mb0">
      <li>Your study progress is stored only in this browser (localStorage). Nothing is sent unless you pick a username.</li>
      <li>A username needs no email, no password and no real name. Classmates see your username, mastery count and XP.</li>
      <li>Feedback and “Disagree?” reports include the page you were on and your username (if any). They are read by the site's maintainer and never shown to other users.</li>
      <li>No ads, no trackers, no analytics.</li>
    </ul>
  </section>
  <section class="card mb4"><h2 class="card-title">Disclaimer</h2>
    <p class="mb0">This site can contain mistakes. When in doubt, the slides and your professor win. If you find a wrong answer, press <b>Disagree?</b> on the question or <a href="#" data-feedback>send feedback</a> — fixes go live for everyone.</p>
  </section>
  <p class="faint small">Version ${esc(VERSION)} · Icons: Lucide (ISC)</p>`;
}
