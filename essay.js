/* The midterm essay: "Why did slavery occur?" — pick ONE point of view. Content comes from the
   "Slavery in the American Colonies" lecture deck (+ the Takaki / Different Mirror deck). */
const POVS = [
{
  key: "degler", who: "Carl Degler", school: "Stanford", theory: "Ethnocentrism", color: "#a78bfa", icon: "🧬",
  label: "Degler's Ethnocentrism",
  claim: "Discrimination came FIRST. Slavery laws only formalized how the English already treated Africans.",
  define: "Ethnocentrism = the “belief that one's own group is unique and right”; people who are different are seen as “unnatural” and become targets of prejudice.",
  thesis: "Carl Degler argues that slavery in the United States grew out of ethnocentrism: the English treated Africans as inferior from the moment they arrived, and slavery laws only made that treatment official.",
  evidence: [
    ["No slavery at first, but discrimination anyway (1630–1660)", "Records called Africans “negroes,” not servants, to show they were not English; they were sold to poor white men and seemed to serve for life."],
    ["Bermuda: Blacks could not carry weapons", "Other servants could — unequal treatment before any slave law."],
    ["Black & Indian women were “tithables”", "White servant women never were, so Black women were treated differently from the start."],
    ["John Punch, 1640", "Three servants ran away; the two white men got one extra year, Punch (Black) got life. Race alone decided the punishment."],
    ["Slavery formalized late", "Inheritable as early as 1643, first written into law in Maryland in 1660 — 40 years after the first Africans came in 1619. Law followed attitude."],
    ["Latin America comparison", "Roman law (slavery an “accident”), the Catholic Church (slaves could marry), and longer contact with darker-skinned people meant free Blacks were treated more equally — so English Protestant culture made the difference. In Virginia, white Christians were “real people” and people of color were “heathens.”"],
    ["Discrimination before economic need", "Blacks became a major work force (20% of Virginia) only ~25 years after these laws — they already had a discriminatory status."]
  ],
  counter: "Handlin: early Africans were indentured servants who could be freed — Anthony Johnson was freed and owned 500 acres.",
  rebut: "Even Johnson was not treated as an equal: after he died (1670) a court let a white planter seize his land because “as a black man, Anthony Johnson was not a citizen of the colony.”",
  weak: "Slavery laws didn't exist yet in 1619, so you must show that unequal TREATMENT came before the laws.",
  model: `<p><b>Carl Degler</b>, a Stanford historian, argues that chattel slavery in the United States grew out of <b>ethnocentrism</b>, the belief that one's own group is unique and right. In his view, discrimination against Africans came first, and slavery laws only formalized how the English already treated them.</p>
<p>First, there was no slavery in North America at the start, yet Blacks were treated worse than whites. From 1630 to 1660, records called Africans “negroes” instead of servants to show they were not English. In Bermuda they could not carry weapons while other servants could, and Black and Indian women were counted as “tithables” while white servant women never were.</p>
<p>Second, the case of <b>John Punch</b> in 1640 shows race deciding punishment. Three servants ran away, but the two white men had their service extended by one year while Punch, who was Black, was made a servant for life. Slave status became inheritable as early as 1643, and slavery was first written into law in Maryland in 1660, forty years after the first Africans arrived in 1619. The law followed the attitude.</p>
<p>Third, comparing North and South America points to English culture. In Latin America, Roman law treated slavery as an accident that could happen to anyone, the Catholic Church insisted that slaves could marry, and the Spanish and Portuguese had a longer history with darker-skinned people, so free Blacks were treated more equally. In Protestant Virginia, race and religion were inseparable: white Christians were “real people,” and people of color were “heathens.”</p>
<p>Oscar and Mary Handlin argue that slavery was an economic necessity, and they point to free Africans like Anthony Johnson. But after Johnson died, a court seized his land because “as a black man” he “was not a citizen of the colony.” Blacks also became a major work force in Virginia only about twenty-five years after the first slave laws, so the discrimination came before the economic need.</p>
<p>Therefore, slavery in the United States grew from English ethnocentrism; economics only built on an attitude that was already there.</p>`,
  keys: ["Names Carl Degler + ethnocentrism (defined)", "Discrimination came before slavery laws", "1630–60 evidence (negroes, weapons, tithables)", "John Punch 1640", "Law came later (1643 / 1660 Maryland)", "Latin America comparison", "Counterargument (Handlin / Anthony Johnson) + rebuttal", "Clear conclusion"]
},
{
  key: "handlin", who: "Oscar & Mary Handlin", school: "Harvard", theory: "Exploitation", color: "#34d399", icon: "💰",
  label: "Handlin's Exploitation",
  claim: "Profit came FIRST. Slavery was created for cheap labor, and racism grew to justify it.",
  define: "Exploitation (Marxian) = prejudice is a tool of economic exploitation: one group is labeled inferior so it can be used for profit (Oliver Cox).",
  thesis: "Oscar and Mary Handlin argue that slavery in the United States grew out of exploitation: Africans were not slaves at first, but planters turned them into permanent, unpaid labor once plantations made it profitable, and racism followed to justify it.",
  evidence: [
    ["Slavery was not always there", "It emerged from European institutions; the first Africans were indentured servants on a contract."],
    ["1619, Jamestown", "The first group of Africans came from Angola to Jamestown in August 1619 — a year before the Pilgrims reached Plymouth Rock — as indentured servants."],
    ["Anthony (Antonio) Johnson", "One of the early Africans: freed after ~14 years, given land, later owned 500 acres and servants. Status was not yet fixed by race."],
    ["1660s: competing for white servants", "To attract white indentured servants, colonies made their conditions more favorable than Blacks'. In the process, Blacks' status sank into slavery."],
    ["1690s plantations", "Large plantations and the importation of many Africans created an economic necessity for slavery."],
    ["Skin color became the “badge”", "Other poor immigrants climbed into higher classes, but Africans' skin color stayed visible, so it became the symbol of slave status."],
    ["Chattel slavery = maximum profit", "The system was designed to extract the most profit from unwilling, dependent workers — people treated as property to be bought and sold."]
  ],
  counter: "Degler: discrimination existed before slavery (John Punch, 1640), slavery already existed in the West Indies, and white servants' status didn't change after 1660.",
  rebut: "Punch's case came while planters were deciding whose labor could be held forever — it shows the labor system using race. Slavery spread only when plantations made it profitable (1690s).",
  weak: "You must explain the early discrimination cases (John Punch) instead of ignoring them.",
  model: `<p><b>Oscar and Mary Handlin</b>, Harvard historians, argue that slavery grew out of <b>exploitation</b>: it was created to get the most profit from cheap labor, and racial prejudice followed to justify it. This is the Marxian explanation of prejudice, in which a group is labeled inferior so that it can be used for profit.</p>
<p>First, slavery was not always there. The first Africans, brought from Angola to Jamestown in August 1619, a year before the Pilgrims landed at Plymouth Rock, were treated as indentured servants who worked for a set term and could then be freed. <b>Anthony Johnson</b>, one of those early Africans, was freed after about fourteen years and came to own 500 acres and servants of his own, which shows that status was not yet fixed by race.</p>
<p>Second, competition for labor changed that. By the 1660s, colonies had to attract white indentured servants, so planters made white servants' conditions more favorable than those of Blacks. In the process, the status of Blacks sank into slavery.</p>
<p>Third, when large plantations developed in the 1690s and planters imported large numbers of Africans, slavery became an economic necessity. Chattel slavery was designed to extract the maximum profit from unwilling, dependent workers, treating human beings as property. Other poor immigrants could climb into a higher class, but Africans' skin color stayed visible, so it became the “badge” of slave status.</p>
<p>Carl Degler argues that discrimination came first and points to John Punch, who was made a servant for life in 1640. However, that case came at the same time planters were deciding whose labor could be held forever, and slavery only spread widely once plantations made it profitable.</p>
<p>Therefore, slavery in the United States was driven by exploitation; racism developed to justify a profitable labor system.</p>`,
  keys: ["Names Oscar & Mary Handlin + exploitation (defined)", "Africans first indentured servants (1619, Angola, Jamestown)", "Anthony Johnson freed / owned land", "1660s better terms for white servants", "1690s plantations → economic necessity", "Skin color = badge of slavery", "Counterargument (Degler / Punch) + rebuttal", "Clear conclusion"]
},
{
  key: "takaki", who: "Ronald Takaki", school: "A Different Mirror", theory: "Bacon's Rebellion & the “giddy multitude”", color: "#f472b6", icon: "🔥",
  label: "Takaki's Guided View",
  claim: "Ethnocentrism AND exploitation are both credible — but Bacon's Rebellion (1676) changed the rules: slavery was hardened to stop poor whites and Blacks from uniting.",
  define: "Takaki combines the two: English ethnocentrism made Africans the target, the need for labor made slavery profitable, and the elite's fear of class rebellion made it a hardened racial caste.",
  thesis: "Ronald Takaki argues that slavery in the United States was institutionalized to solve class conflict among whites: after poor whites and Blacks rebelled together in Bacon's Rebellion (1676), Virginia's elite hardened slavery into a racial caste.",
  evidence: [
    ["Ethnocentrism was already there", "The English called the Irish savages to justify conquering them; in The Tempest, Prospero enslaves the “savage” Caliban. They arrived ready to see others as inferior."],
    ["A growing poor class", "Over half of white immigrants were indentured servants; by 1650 the best land was held by wealthy planter families, so freed servants were unlikely to prosper."],
    ["The “giddy multitude”", "The elite feared too many poor people — landless servants, freedmen, slaves — and especially Blacks and whites joining hands (feared since 1673)."],
    ["Bacon's Rebellion, 1676", "Nathaniel Bacon, a 29-year-old planter, led about a thousand Virginians — former indentured servants, poor whites and poor Blacks — against the Virginia governor."],
    ["The elite's response", "The alliance of poor whites and Africans disturbed the ruling class, which hardened the racial caste of slavery."],
    ["Divide the poor (Edna Bonacich)", "No matter how poor whites were, they were still better off than Blacks — and Blacks were used as a threat to poor whites."],
    ["Why Africans", "The gentry feared poor whites and could not force Native Americans to serve them, so they institutionalized slavery and brought in Africans; then slavery's economic incentive took over."]
  ],
  counter: "Slave laws (John Punch 1640, Maryland 1660, Virginia 1662) came BEFORE Bacon's Rebellion.",
  rebut: "Takaki doesn't say slavery started in 1676. Ethnocentrism started the discrimination; the rebellion turned it into a hardened racial caste and the main labor system — that's why chattel slavery replaced indentured servitude.",
  weak: "Don't call it a compromise: argue that Takaki explains the TIMING that Degler and Handlin can't.",
  model: `<p><b>Ronald Takaki</b> agrees that both ethnocentrism and exploitation are credible, but argues that <b>Bacon's Rebellion</b> in 1676 changed the rules: slavery was institutionalized to solve class conflict among whites.</p>
<p>First, the ethnocentrism was already in place. Before Virginia, the English had labeled the Irish as savages to justify conquering them, and Shakespeare's <i>The Tempest</i> shows the same attitude in Caliban, the “savage” native whom Prospero enslaves. The English arrived ready to see Africans and Native Americans as inferior.</p>
<p>Second, Virginia had a growing class problem. Over half of white immigrants came as indentured servants, but by 1650 the best land was already held by wealthy planter families, so freed servants were unlikely to prosper. The landed elite feared this <b>“giddy multitude”</b> of landless servants, freedmen and slaves, and especially feared Blacks and whites joining hands.</p>
<p>Third, Bacon's Rebellion made that fear real. <b>Nathaniel Bacon</b>, a 29-year-old planter, led about a thousand Virginians, including former indentured servants, poor whites and poor Blacks, against the Virginia governor. The ruling class responded by hardening the racial caste of slavery. Switching to chattel slavery meant fewer poor white servants who would one day be freed, and, as <b>Edna Bonacich</b> explains, no matter how poor whites were, they were still better off than Blacks, so race divided the poor. Once slavery was in place, its economic incentive took over.</p>
<p>Critics point out that slave laws, like the John Punch case of 1640, came before 1676. But Takaki does not say slavery began with the rebellion; he shows when and why it hardened into the main labor system. Handlin explains the demand for labor and Degler explains why Africans were targeted, but only Takaki explains the timing.</p>
<p>Therefore, slavery in the United States occurred because the elite used existing racism to control class conflict.</p>`,
  keys: ["Names Ronald Takaki + his view (both credible, rebellion changed the rules)", "Ethnocentrism already there (Irish / The Tempest)", "Poor class: indentured servants, no good land by 1650", "“Giddy multitude” — fear of Blacks & whites joining hands", "Bacon's Rebellion 1676 (Nathaniel Bacon, poor whites + Blacks)", "Elite hardened racial caste; Bonacich", "Counterargument (laws before 1676) + rebuttal", "Clear conclusion"]
}
];
const POV_PICK = "takaki";   // recommended
const POV_WHY = "It lets you use evidence from BOTH other sides, it explains the timing (slavery hardened right after poor Blacks and whites rebelled together), and the obvious objection has a clean rebuttal.";

/* ---- quiz items for the essay ---- */
(() => {
  const D = "Degler — ethnocentrism", H = "Handlin — exploitation", T = "Takaki — Bacon's Rebellion / giddy multitude";
  const CH = [D, H, T], ACC = { d: ["degler", "ethnocentrism"], h: ["handlin", "exploitation"], t: ["takaki", "bacon", "giddy multitude"] };
  const ANS = { d: D, h: H, t: T };
  const ev = [
    ["v1", "d", "In 1630–1660 records, Africans were called “negroes” instead of servants, to show they were not English."],
    ["v2", "d", "In the colony of Bermuda, Blacks were not allowed to carry weapons while other servants could."],
    ["v3", "d", "Black and Indian women were counted as “tithables”; white servant women never were."],
    ["v4", "d", "1640: two white runaway servants got one extra year; John Punch, who was Black, got servitude for life."],
    ["v5", "d", "In Latin America, Roman law, the Catholic Church and longer contact with darker-skinned people meant free Blacks were treated more equally."],
    ["v6", "d", "Discrimination against Blacks predated the legal status of slavery."],
    ["v7", "d", "Slavery already existed in the West Indies before American slavery — and white servants' status didn't improve or worsen after 1660."],
    ["v8", "h", "The first Africans brought to Jamestown in 1619 were treated as indentured servants who could be freed."],
    ["v9", "h", "By the 1660s, colonies made white indentured servants' conditions more favorable to attract them, and Blacks' status sank into slavery."],
    ["v10", "h", "Large plantations in the 1690s and the mass importation of Africans created an economic necessity for slavery."],
    ["v11", "h", "Other poor immigrants climbed into higher classes, but Africans' skin color remained the “badge” of slave status."],
    ["v12", "h", "Anthony Johnson, one of the early Africans, was freed and came to own 500 acres — status was not yet fixed by race.", "m"],
    ["v13", "t", "About a thousand Virginians — former indentured servants, poor whites and poor Blacks — rose up against the Virginia governor in 1676."],
    ["v14", "t", "The landed elite feared a “giddy multitude” of landless servants, freedmen and slaves, especially Blacks and whites joining hands."],
    ["v15", "t", "Edna Bonacich: no matter how poor whites were, they were still better off than Blacks."],
    ["v16", "t", "By 1650 the best land was held by wealthy planter families, so freed indentured servants were unlikely to prosper."],
    ["v17", "t", "Both exploitation and ethnocentrism are credible, but one event “changed the rules.”"]
  ];
  for (const [id, k, txt, c] of ev) ITEMS.push({ id: "pov" + id.slice(1), t: "S", cat: "pov", focus: true, ch: CH, acc: ACC[k], a: ANS[k], q: `Which point of view does this evidence best support? — ${txt}`, src: ["SL"], ...(c ? { c } : {}),
    why: k === "d" ? "Degler: unequal treatment came before slavery laws → ethnocentrism." : k === "h" ? "Handlin: slavery grew from the need for profitable labor → exploitation." : "Takaki: slavery hardened to stop poor whites and Blacks from uniting after Bacon's Rebellion." });
  ITEMS.push(
    { id: "pov18", t: "S", cat: "person", focus: true, q: "Sociologist Takaki cites: no matter how poor whites were, they were still better off than Blacks, and Blacks were used as a threat to poor whites.", a: "Edna Bonacich", acc: ["edna bonacich", "bonacich"], src: ["SL"] },
    { id: "pov19", t: "S", cat: "event", focus: true, q: "According to Takaki, what event “changed the rules” and led to slavery being institutionalized?", a: "Bacon's Rebellion (1676)", acc: ["bacons rebellion", "bacon's rebellion", "bacon rebellion"], src: ["SL"] },
    { id: "pov20", t: "S", cat: "person", focus: true, q: "Age and occupation of Nathaniel Bacon when he led his rebellion (1676).", a: "29-year-old planter", ch: ["29-year-old planter", "45-year-old governor", "19-year-old indentured servant", "Freed African farmer"], parts: [["29", "twenty nine", "twenty-nine"], ["planter", "plantation owner", "landowner"]], need: 2, src: ["SL"] },
    { id: "pov21", t: "S", cat: "list", focus: true, q: "Takaki: the first section of A Different Mirror (Irish, Native Americans, English) is largely a ___ treatise; the second part is ___.", a: "Ethnocentrism, then exploitation", parts: [["ethnocentrism"], ["exploitation"]], need: 2, src: ["SL"] },
    { id: "pov22", t: "S", cat: "list", focus: true, q: "Degler's two proofs that slavery came from ethnocentrism.", a: "No slavery initially in North America; discrimination against Blacks predated the legal status of slavery", parts: [["no slavery initially", "no slavery at first", "no slavery", "not slavery initially"], ["discrimination predated", "discrimination came first", "discrimination before", "discrimination"]], need: 2, src: ["SL"] },
    { id: "pov23", t: "S", cat: "year", focus: true, q: "When did large plantations create an “economic necessity” for slavery (Handlin)?", a: "The 1690s", acc: ["1690s", "1690"], src: ["SL"] },
    { id: "pov24", t: "S", cat: "place", focus: true, q: "Where was slavery first formalized (1660)?", a: "Maryland", acc: ["maryland"], src: ["SL"] }
  );
  const prompt = "Why did slavery occur in the United States? Choose ONE point of view — Degler's ethnocentrism, Handlin's exploitation, or Takaki's view — and defend it with specific evidence.";
  ITEMS.push({ id: "pov0", t: "S", kind: "short", focus: true, q: prompt, src: ["SL"],
    a: `<b>Pick one POV and say so in your first sentence.</b> Thesis options:<ul>${POVS.map(p => `<li><b>${p.label}:</b> ${p.thesis}</li>`).join("")}</ul><b>Recommended: Takaki</b> — ${POV_WHY}<br><br><b>Structure:</b> thesis + define the theory → 3 evidence paragraphs (names, dates) → counterargument + rebuttal → conclusion. Full model essays are on the Slavery Essay page.`,
    keys: ["Names ONE POV + historian in the thesis", "Defines the theory", "Evidence 1 (specific name/date)", "Evidence 2 (specific name/date)", "Evidence 3 (specific name/date)", "Counterargument + rebuttal", "Conclusion restates the thesis", "Names spelled correctly"] });
  for (const p of POVS) ITEMS.push({ id: "pov_" + p.key, t: "S", kind: "short", focus: true, q: `Write the slavery essay from ${p.label}: ${p.claim}`, a: p.model, keys: p.keys, src: ["SL"] });
})();
