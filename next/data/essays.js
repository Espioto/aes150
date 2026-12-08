// Essay prep (CONTENT §5, PLAN §4.7). Owner: C3. Read by js/pages/essay.js (F1) and the mock exam.
// One object per likely prompt, in CONTENT §5 order (E1-E11):
//   { id, num, title, likelihood: "announced"|"very likely"|"likely"|"possible", asked:[exam codes], prompt (real past wording),
//     source (where the wording comes from), parts:[{label, itemId}] (each part = a Learn item), outline:[{t, k:[keywords]}],
//     model: "<p>…</p>" (slide facts only; anything else is marked [not in slides]), verify (true if the model leans on a flagged fact),
//     spell:[names exactly as the item answers spell them] }
// Outline `t` strings start with the key-point head of the linked long item where one exists, so the self-grade screen can
// match its keywords. `k` = the keywords build/audit.mjs requires the model answer to contain (all of them).
// When the professor announces the essay, set its likelihood to "announced" (pins it on Home).
const NS = '<span class="offslide">[not in slides]</span>';

export default [
  /* ---------------------------------------------------------------- E1 */
  {
    id: "chan", num: "E1", title: "Sucheng Chan's 7 types of hostility (with examples)", likelihood: "very likely",
    asked: ["E2:F17#4", "E2:F18#12", "E2:F19#16", "E2:S20#29", "E2:S21#31", "E2:F21#55", "E2:S22#31", "E2:F22#31", "E2:S23#53", "E2:F23#51", "E2:F24#16"],
    source: "Fall 2022 #31a (all 7); Fall 2023 #51 asks for 5, Fall 2019/2024 #16d for 2; Fall 2017 #4 asks for 4 hostilities × 2 racial groups.",
    prompt: "Name Sucheng Chan's 7 types of hostilities and provide an example of each from the Asian American experience.\n(Fall 2017 version: identify 4 of the hostilities and choose at least 2 racial groups — e.g. Asians and Latinos — to give one specific example from each group.)",
    parts: [
      { label: "a", itemId: "d13-033" }, { label: "b", itemId: "d13-013" },
      { label: "", itemId: "d13-035" }, { label: "", itemId: "d13-048" }, { label: "", itemId: "d13-049" }, { label: "", itemId: "d13-047" },
      { label: "", itemId: "d13-034" }, { label: "", itemId: "d13-054" }, { label: "", itemId: "d13-065" },
    ],
    outline: [
      { t: "Prejudice — “Heathen Chinese” (missionaries); scientific racism (Sumner; Ross's “race suicide”); the Chinese Yellow Peril = population threat", k: ["Prejudice", "Heathen Chinese", "race suicide", "Yellow Peril"] },
      { t: "Economic discrimination — Foreign Miner's Tax (the Chinese paid 50%, then 98%); Laundry Tax; $4 tax on Chinese fishermen", k: ["Economic discrimination", "Foreign Miner's Tax", "98"] },
      { t: "Social segregation — 1860: Chinese, Indians & Blacks excluded from California public schools; Cubic Air, Sidewalk, Queue ordinances", k: ["Social segregation", "public schools", "1860"] },
      { t: "Incarceration — People v. Hall (1854): no testimony against whites (“Chinaman's chance”); 21% of Chinese youths had an arrest record", k: ["Incarceration", "People v. Hall", "21"] },
      { t: "Physical violence — 1871 Los Angeles massacre (19 killed); the “Tacoma Method” in Seattle (1886)", k: ["Physical violence", "Los Angeles", "Tacoma Method"] },
      { t: "Political disenfranchisement — 1790 Naturalization Law: citizenship only for free whites, so no vote (Asians not eligible until 1952)", k: ["Political disenfranchisement", "1790 Naturalization Law", "vote"] },
      { t: "Naturalization ban/Exclusion — 1882 Chinese Exclusion Act; then the Gentlemen's Agreement, Barred Zone Act, Johnson-Reed Act, Tydings-McDuffie Act", k: ["Naturalization ban", "Chinese Exclusion Act", "Johnson-Reed Act"] },
      { t: "“2 racial groups” version — Mexican Americans: Foreign Miner's Tax, Sleepy Lagoon, Zoot Suit Riots, Repatriation", k: ["Mexican Americans", "Sleepy Lagoon", "Zoot Suit Riots", "Repatriation"] },
    ],
    model: `<p>Sucheng Chan named seven types of hostility that Asians and Pacific Islanders faced in the United States; the same types fit other groups of color.</p>
<p><b>1. Prejudice.</b> Missionaries called the Chinese the “Heathen Chinese.” Scientific racism followed: <b>William Graham Sumner</b> taught Social Darwinism, and <b>Edward Alsworth Ross</b> warned of “race suicide.” The Chinese <b>Yellow Peril</b> was a population threat.</p>
<p><b>2. Economic discrimination.</b> The Chinese paid 50% of all <b>Foreign Miner's Tax</b> revenue, and 98% in its last 16 years. There was also a Laundry Tax and a $4 tax on Chinese fishermen (1880).</p>
<p><b>3. Social segregation.</b> In 1860 Chinese, Indians and Blacks were excluded from California public schools; the Cubic Air, Sidewalk and Queue Ordinances also targeted Chinese daily life.</p>
<p><b>4. Incarceration.</b> <b>People v. Hall</b> (1854) ruled that a Chinese person could not testify against a white American — a “Chinaman's chance” meant no chance at all. Chinese youths aged 15-19 were 3% of California's Chinese population, yet 21% had an arrest record.</p>
<p><b>5. Physical violence.</b> In October 1871, 19 Chinese were massacred in <b>Los Angeles</b>; in 1886 the “<b>Tacoma Method</b>” was used to drive the Chinese out of Seattle.</p>
<p><b>6. Political disenfranchisement.</b> The <b>1790 Naturalization Law</b> made citizenship available only to free whites, so the Chinese could not become citizens or vote; Asians were not eligible for citizenship until 1952.</p>
<p><b>7. Naturalization ban/Exclusion.</b> The <b>Chinese Exclusion Act</b> (1882) excluded all Chinese laborers and forbade their naturalization. Later laws shut out the other groups: the <b>Gentlemen's Agreement</b> (1907-1908), the <b>Barred Zone Act</b> (1917), the <b>Johnson-Reed Act</b> (1924) and the <b>Tydings-McDuffie Act</b> (1934).</p>
<p><i>For the “2 racial groups” version</i>, Mexican Americans fit the same types: economic discrimination (the <b>Foreign Miner's Tax</b> cost Mexican miners their claims), incarceration (<b>Sleepy Lagoon</b>, 1942 — 12 convicted with no evidence), physical violence (the <b>Zoot Suit Riots</b>, 1943) and exclusion (<b>Repatriation</b>, 1933 and 1935).</p>`,
    spell: ["William Graham Sumner", "Edward Alsworth Ross", "Foreign Miner's Tax", "People v. Hall", "Tacoma Method", "1790 Naturalization Law", "Chinese Exclusion Act", "Gentlemen's Agreement", "Barred Zone Act", "Johnson-Reed Act", "Tydings-McDuffie Act", "Sleepy Lagoon", "Zoot Suit Riots", "Repatriation"],
  },

  /* ---------------------------------------------------------------- E2 */
  {
    id: "mex", num: "E2", title: "The Mexican American experience (Juan Gonzalez)", likelihood: "very likely",
    asked: ["E2:F17#6", "E2:F18#19", "E2:F19#19", "E2:S21#34", "E2:F21#27", "E2:F22#32", "E2:S23#26", "E2:F23#53", "E2:F24#19"],
    source: "Fall 2024 #19 (a-d); part (e) from Fall 2017 #6c / Fall 2019 #19c. Spring 2011 also asked who Maximilian and Juarez were.",
    prompt: "Juan Gonzalez remarked that Mexicans have the distinction of being an Indigenous group in the US and the largest immigrant group to this country. Using the history of Mexicans and Mexican Americans, answer the following:\n(a) After the U.S.-Mexico War, a good portion of Mexico was ceded to the United States. Name the Treaty ceding a significant portion of Mexico AND provide one reason why the U.S. did not take all of Mexico.\n(b) After 1848, identify and explain 2 methods used by non-Mexicans to fleece (steal/takeover) Mexican land.\n(c) Between 1860-1930, what is a major push for Mexicans to leave Mexico, and to what 2 states did most Mexican immigrants go?\n(d) The US contributed to the immigration of Mexicans to this country through the creation of what program in 1942? Explain the program's purpose.\n(e) Although many Mexican Americans served in the military during WWII, they were targeted in two famous and related incidents in 1940s California. Name the 2 incidents and briefly describe what happened in each one, then describe how they are related.",
    parts: [
      { label: "a", itemId: "d8-043" }, { label: "b", itemId: "d8-062" }, { label: "c", itemId: "d14-026" }, { label: "c", itemId: "d14-027" },
      { label: "c", itemId: "d14-041" }, { label: "d", itemId: "d14-045" }, { label: "d", itemId: "d14-046" }, { label: "e", itemId: "d14-051" },
      { label: "SP11", itemId: "d14-009" }, { label: "SP11", itemId: "d14-007" }, { label: "SP11", itemId: "d14-003" },
    ],
    outline: [
      { t: "(a) The Treaty of Guadalupe Hidalgo (1848) — the US took half of Mexico's territory", k: ["Treaty of Guadalupe Hidalgo", "1848", "half"] },
      { t: "(a) Racism: Mexicans were viewed as inferior; too many mixed-race people would threaten white purity", k: ["racism", "inferior", "mixed-race", "white purity"] },
      { t: "(b) California Land Act of 1851 (Gwin): legal and court fees; taxes on the size of the land", k: ["California Land Act of 1851", "court fees", "size"] },
      { t: "(b) Fraud: squatters, lawyers posing as friends, Henry Miller's loans, Pile burned land grants, the Santa Fe Ring", k: ["squatters", "Henry Miller", "Pile", "Santa Fe Ring"] },
      { t: "(c) Revolutions and upheaval — each revolution a different wave: War of Reform, French intervention, Diaz dictatorship & peonage, 1910 Revolution", k: ["revolution", "War of Reform", "Porfirio Diaz", "peonage"] },
      { t: "(c) California and Texas; pulls: world-war labor shortages, Asians excluded, the 1924 Act did not apply to the Western hemisphere", k: ["California", "Texas", "Western hemisphere"] },
      { t: "(d) Bracero Program (August 4, 1942): WWII lack of men → temporary contract laborers; 50,000 → 75,000, mostly railroad; squalor, wages withheld", k: ["Bracero Program", "1942", "temporary", "railroad", "75,000"] },
      { t: "(e) Sleepy Lagoon (August 1942): Jose Diaz found dead; 24 arrested, 12 convicted, freed 2 years later for lack of evidence", k: ["Sleepy Lagoon", "Jose Diaz", "24", "lack of evidence"] },
      { t: "(e) Zoot Suit Riots (June 1943): US Navy sailors and the Vengeance Squad beat young Chicanos; no sailor arrested", k: ["Zoot Suit Riots", "sailors", "Vengeance Squad"] },
      { t: "(e) Related: press hysteria after Sleepy Lagoon (“Zoot Suit Hoodlums”) set up the riots; both used stereotypes against innocent people", k: ["hysteria", "stereotypes", "innocent"] },
    ],
    model: `<p><b>(a)</b> The war ended with the <b>Treaty of Guadalupe Hidalgo</b> (1848), which gave the United States half of Mexico's territory: California, New Mexico, Nevada and parts of Arizona, Utah and Texas. The U.S. did not take all of Mexico because of racism: Mexicans were viewed as inferior, and taking too much land would bring in too many mixed-race people and threaten “white purity.”</p>
<p><b>(b)</b> One method was the law. The <b>California Land Act of 1851</b>, drawn up by <b>William Gwin</b>, assumed Mexican claims were fraudulent, so owners lost their land paying legal and court fees; Americans also taxed the size of the land instead of what it produced, so owners had to sell. A second method was fraud: squatters, lawyers posing as friends, loans that could never be repaid (<b>Henry Miller</b> took fifteen ranches), <b>William A. Pile</b> burning land grants in New Mexico, and the corrupt <b>Santa Fe Ring</b>.</p>
<p><b>(c)</b> The major push was revolution and upheaval — “each revolution was part of a different wave”: the <b>War of Reform</b> (1858-61), the French intervention under <b>Maximilian</b>, the dictatorship of <b>Porfirio Diaz</b> (1876-1910), when Indians sank into peonage, and the 1910 Mexican Revolution. Most went to <b>California</b> and <b>Texas</b>. Pulls: worker shortages in both world wars, Asians excluded by 1934, and the 1924 Act did not apply to the Western hemisphere.</p>
<p><b>(d)</b> The <b>Bracero Program</b> began on August 4, 1942. World War II left a lack of men, so the U.S. brought temporary contract laborers from Mexico — first 50,000, then 75,000, mostly for the railroad. They were promised fair conditions but lived in squalor, and part of their wages was withheld.</p>
<p><b>(e)</b> In the <b>Sleepy Lagoon</b> case (August 1942), <b>Jose Diaz</b> was found dead near a gravel pit; 24 Mexican American boys were arrested and 12 were convicted of 2nd-degree murder, then freed 2 years later for lack of evidence. In the <b>Zoot Suit Riots</b> (June 1943), U.S. Navy sailors and the <b>Vengeance Squad</b> beat young Chicanos in zoot suits; no sailor was arrested. They are related: the press hysteria after Sleepy Lagoon (“Zoot Suit Hoodlums,” “Pachuco Gangsters”) set up the riots, and both used stereotypes to oppress innocent people.</p>`,
    spell: ["Treaty of Guadalupe Hidalgo", "California Land Act of 1851", "William Gwin", "Henry Miller", "William A. Pile", "Santa Fe Ring", "War of Reform", "Maximilian", "Porfirio Diaz", "Bracero Program", "Sleepy Lagoon", "Jose Diaz", "Zoot Suit Riots", "Vengeance Squad"],
  },

  /* ---------------------------------------------------------------- E3 */
  {
    id: "chinese", num: "E3", title: "The Chinese experience", likelihood: "likely", verify: true,
    asked: ["E2:F17#1", "E2:F18#16", "E2:F19#16", "E2:F24#16"],
    source: "Fall 2024 / Fall 2019 #16 (a-e); Fall 2017 #1 adds women, the 1882 Act and 1906; Fall 2018 #16e asks for mutual-aid associations.",
    prompt: "Among the Asian Pacific groups, the Chinese were the first to establish a fairly large settlement in the United States. Answer the following questions about the Chinese experience:\n(a) From which region of China did the earliest Chinese originate from? Be specific.\n(b) Explain 2 reasons why the Chinese left China in the late 19th century.\n(c) Explain 2 reasons why the Chinese were attracted to the United States.\n(d) Identify 2 of Sucheng Chan's 7 hostilities and, using the Chinese American experience, provide a specific example of each.\n(e) Identify/explain 2 specific examples of Chinese resistance to 19th century-early 20th century hostilities/oppression.\nOther past parts: 2 reasons there were so few Chinese women (1848-1948); 2 mutual aid associations; 2 reasons (aside from prejudice) the 1882 Exclusion Act passed; how the Chinese kept coming after 1906 (hint: Angel Island).",
    parts: [
      { label: "a", itemId: "d13-014" }, { label: "b", itemId: "d13-017" }, { label: "c", itemId: "d13-018" }, { label: "d", itemId: "d13-033" },
      { label: "e", itemId: "d13-078" }, { label: "women", itemId: "d13-028" }, { label: "women", itemId: "d13-242" }, { label: "aid", itemId: "d13-077" }, { label: "aid", itemId: "d13-022" },
      { label: "1882", itemId: "d13-070" }, { label: "1906", itemId: "d13-073" }, { label: "1906", itemId: "d13-076" }, { label: "", itemId: "d13-007" },
    ],
    outline: [
      { t: "(a) Region: Guangdong (Canton) — the rural district of Toisan", k: ["Guangdong", "Toisan"] },
      { t: "(b) Pushes: Opium War and other wars; drought; famine; political turmoil (Qing)", k: ["Opium War", "drought", "famine", "political turmoil"] },
      { t: "(c) Pulls: gold in California (1849); sugar plantations in Hawaii; cheap labor / alternative to slavery", k: ["gold", "sugar plantations", "cheap labor"] },
      { t: "Few women: the Page Law; wives kept in China as “insurance”; hostility. Many who came were shanghaied, tricked or sold into prostitution", k: ["Page Law", "insurance", "hostility", "shanghaied"] },
      { t: "Mutual aid: family, village and speech associations; Chinese Six Companies (CCBA); rotating credit (huiguan)", k: ["village", "Chinese Six Companies", "rotating credit"] },
      { t: "Why the 1882 Act passed: Transcontinental Railroad integrated markets; machines → job scarcity; monopolies; Labor Movement needed a scapegoat", k: ["Transcontinental Railroad", "machines", "monopolies", "scapegoat"] },
      { t: "After 1906: San Francisco Earthquake → lost records → paper sons → Angel Island", k: ["San Francisco Earthquake", "paper sons", "Angel Island"] },
      { t: "(d) Two of Chan's hostilities with Chinese examples — e.g. economic discrimination (Foreign Miner's Tax), physical violence (1871 Los Angeles, Tacoma Method)", k: ["economic discrimination", "physical violence", "Foreign Miner's Tax"] },
      { t: "(e) Resistance: Yick Wo v. Hopkins (1886); Wong Kim Ark v. US (1898); poems carved on Angel Island's walls", k: ["Yick Wo v. Hopkins", "Wong Kim Ark", "poems"] },
    ],
    model: `<p><b>(a)</b> Most early Chinese came from <b>Guangdong (Canton)</b> province, especially the rural district of <b>Toisan</b>; they were laborers and peasant farmers.</p>
<p><b>(b) Pushes.</b> The <b>First Opium War</b> and the wars that followed weakened China; there was drought and famine; and there was political turmoil with the Manchurians (Qing) in power.</p>
<p><b>(c) Pulls.</b> Gold in California (1849), sugar plantations in Hawaii, and the demand for cheap labor as an alternative to slavery.</p>
<p><b>Few women.</b> The <b>Page Law</b> kept women out (the slide dates it 1852; the real Page Act is from 1875 ${NS}); many men left their wives in China as “insurance” that they would send money and come home ${NS}; and hostility discouraged families. Many of the few women who did come were <b>shanghaied</b> (kidnapped), tricked or sold into prostitution.</p>
<p><b>Mutual aid.</b> The Chinese formed family, village and speech (dialect) associations; the <b>Chinese Six Companies</b> (CCBA) acted as self-government; and the rotating credit system (<b>Huiguan</b>) pooled money so members could start their own businesses.</p>
<p><b>Why the 1882 Act passed (aside from prejudice).</b> The Transcontinental Railroad (1869) integrated markets, so the Northeast could partner with the West Coast; machines replaced labor, so jobs became scarce in CA, OR and WA; new financial institutions created monopolies and two labor classes; and the Labor Movement needed a scapegoat — unions of different ethnic groups united against the Chinese (Mike Kazin).</p>
<p><b>After 1906.</b> The <b>San Francisco Earthquake</b> destroyed the records, so all Chinese could claim to be citizens and bring over “paper sons”; the U.S. answered with the <b>Angel Island</b> detention center.</p>
<p><b>(d)</b> Economic discrimination: the Chinese paid 98% of the <b>Foreign Miner's Tax</b> in its last 16 years. Physical violence: 19 Chinese were massacred in Los Angeles in 1871, and the “<b>Tacoma Method</b>” drove them out of Seattle in 1886.</p>
<p><b>(e) Resistance.</b> <b>Yick Wo v. Hopkins</b> (1886) won Chinese businesses equal protection under the 14th Amendment; <b>Wong Kim Ark v. US</b> (1898) upheld birthright citizenship; and detainees on Angel Island resisted by carving poems on the walls.</p>`,
    spell: ["Guangdong (Canton)", "Toisan", "First Opium War", "Page Law", "Chinese Six Companies", "Huiguan", "San Francisco Earthquake", "Angel Island", "Foreign Miner's Tax", "Tacoma Method", "Yick Wo v. Hopkins", "Wong Kim Ark v. US"],
  },

  /* ---------------------------------------------------------------- E4 */
  {
    id: "colonial", num: "E4", title: "Colonization as a “push” (Philippines, India, Korea, Hawaii)", likelihood: "likely", verify: true,
    asked: ["E2:F17#3", "E2:F18#17"],
    source: "Fall 2017 #3 (a-d); Fall 2018 #17 swaps in Hawaii statehood and the Punjab. The review sheet (Spring 2011 #3f) asks for the act and year that excluded each group.",
    prompt: "Colonization would prove to be a major “push” factor for many groups. Using the stories of immigrants from 1800-1940, answer the following:\n(a) Name the country/ies who colonized: i) the Philippines; ii) India; iii) Korea; and iv) Hawaii.\n(b) Of those that came to the US from the Philippines, what specific ethnic/dialect group dominated and why? With what act were they excluded from immigrating to the US?\n(c) Of those that came to the US from India, what specific religious group dominated and why? With what act were they excluded from immigrating to the US?\n(d) Of those that came to the US from Korea, what specific religious group dominated and why? With what act were they excluded from immigrating to the US? [Hint: same as Japanese].\n(Fall 2018: When did Hawaii become a state? What industry pushed for statehood?)",
    parts: [
      { label: "a", itemId: "d13-166" }, { label: "a", itemId: "d13-153" }, { label: "a", itemId: "d13-123" }, { label: "a", itemId: "d13-220" },
      { label: "b", itemId: "d13-185" }, { label: "b", itemId: "d13-186" }, { label: "b", itemId: "d13-197" },
      { label: "c", itemId: "d13-143" }, { label: "c", itemId: "d13-144" }, { label: "c", itemId: "d13-157" },
      { label: "d", itemId: "d13-119" }, { label: "d", itemId: "d13-116" }, { label: "d", itemId: "d13-107" },
      { label: "HI", itemId: "d13-215" }, { label: "HI", itemId: "d13-218" },
    ],
    outline: [
      { t: "(a) Philippines — Spain, then the United States; India — Great Britain; Korea — Japan; Hawaii — the United States", k: ["Spain", "Great Britain", "Japan", "United States"] },
      { t: "(b) Ilocanos (Ilocos Norte and Ilocos Sur) — drought and famine; hired as replacements for excluded Asians; US nationals", k: ["Ilocano", "drought", "replacements", "nationals"] },
      { t: "(b) Filipinos excluded by the Tydings-McDuffie Act (1934)", k: ["Tydings-McDuffie Act"] },
      { t: "(c) Sikhs from Punjab — British Imperial soldiers; Hong Kong; Canadian Pacific Railroad; Canadian hostility sent them south", k: ["Sikhs", "Punjab", "soldiers", "Canadian Pacific Railroad"] },
      { t: "(c) Asian Indians excluded by the Barred Zone Act (1917)", k: ["Barred Zone Act"] },
      { t: "(d) Christians — missionary Horace Allen recruited his congregation for the HSPA; after 1910 only Pai Chai students could leave", k: ["Christians", "Horace Allen", "Pai Chai"] },
      { t: "(d) Koreans excluded by the 1924 Johnson-Reed Act (“same as Japanese”) — some past answers expect the Gentlemen's Agreement (1907-1908) — unclear, both accepted", k: ["Johnson-Reed Act", "Gentlemen's Agreement"] },
      { t: "Hawaii: sugar pushed colonization; Bayonet Constitution (1887); troops landed Jan 16, 1893; Liliuokalani yielded, trusting the US to undo it; statehood 1959 pushed by tourism", k: ["sugar", "Bayonet Constitution", "Liliuokalani", "tourism"] },
    ],
    model: `<p><b>(a)</b> The Philippines were colonized by Spain and then by the United States, which purchased them in the Treaty of Paris (1898); India by <b>Great Britain</b>; Korea by <b>Japan</b> (annexed in 1910); and Hawaii by the United States.</p>
<p><b>(b) Filipinos.</b> The <b>Ilocano</b> dominated — people from <b>Ilocos Norte and Ilocos Sur</b>. Drought and famine sent them to Manila looking for jobs, where U.S. companies hired them as replacements for the excluded Chinese, Japanese and Asian Indians; as U.S. “nationals” they could still enter. They were excluded by the <b>Tydings-McDuffie Act (1934)</b>, which promised Philippine independence in 10 years.</p>
<p><b>(c) Asian Indians.</b> <b>Sikhs</b> dominated (last names <b>Singh</b> and <b>Kaur</b>). They came from the <b>Punjab</b> and had been soldiers in the British Imperial Army. Stationed in Hong Kong, they heard of gold in the Americas, went to British Columbia and worked on the <b>Canadian Pacific Railroad</b>; hostility in Canada (a head tax) sent them on to the United States. They were excluded by the <b>Barred Zone Act (1917)</b>.</p>
<p><b>(d) Koreans.</b> <b>Christians</b> dominated. Missionary <b>Horace Allen</b> recruited his congregation for the <b>Hawaiian Sugar Planters' Association</b>, which wanted an alternative to Japanese laborers, and they sailed on <b>David Deshler</b>'s ship. After 1910 only students of the <b>Pai Chai Mission School</b> were allowed to leave. The slides say Koreans were excluded by the <b>1924 Johnson-Reed Act</b>, “same as Japanese”; because past answer keys differ, also name the <b>Gentlemen's Agreement</b> (1907-1908).</p>
<p><b>Hawaii.</b> Sugar pushed colonization. King <b>Kalakaua</b> was forced to sign the <b>Bayonet Constitution</b> (1887). On January 16, 1893, 162 sailors and Marines landed; <b>Queen Liliuokalani</b> yielded to “superior force” to avoid the loss of life, trusting the U.S. government to undo it. Hawaii became a state in 1959, pushed by tourism.</p>`,
    spell: ["Great Britain", "Japan", "Ilocano", "Ilocos Norte and Ilocos Sur", "Tydings-McDuffie Act (1934)", "Sikhs", "Singh", "Kaur", "Punjab", "Canadian Pacific Railroad", "Barred Zone Act (1917)", "Christians", "Horace Allen", "Hawaiian Sugar Planters' Association", "David Deshler", "Pai Chai Mission School", "1924 Johnson-Reed Act", "Gentlemen's Agreement", "Kalakaua", "Bayonet Constitution", "Queen Liliuokalani"],
  },

  /* ---------------------------------------------------------------- E5 */
  {
    id: "south", num: "E5", title: "Defending slavery: Southern justifications and Northern rebuttals", likelihood: "likely",
    asked: ["E1:F24#58", "E1:F19#30", "E1:S20#31", "E1:S21#27", "E1:F21#44", "E1:S22#47", "E1:F22#47", "E1:S23#30", "E1:S23#31"],
    source: "Fall 2024 first midterm #58 (asked on all 8 first midterms we have). Variants: Fall 2022 #47a (2 religious rationalizations) and #47b (2 stereotypes of Black women).",
    prompt: "Slavery has been called one of the most tragic events in American history. With this in mind, perform the following:\n(a) Provide at least two justifications the South used to defend slavery, their “peculiar institution.”\n(b) Provide at least two rebuttals from the North to the Southern defense of slavery.\n(Variant: According to lecture and/or the film Ethnic Notions, what are 2 stereotypes of Black women that emerged out of slavery? Describe them and give a reason for the emergence of each.)",
    parts: [
      { label: "a", itemId: "d7-005" }, { label: "b", itemId: "d7-017" }, { label: "", itemId: "d7-004" },
      { label: "", itemId: "d7-006" }, { label: "", itemId: "d7-007" }, { label: "variant", itemId: "d7-042" },
    ],
    outline: [
      { t: "Religious — Blacks were the cursed tribe of Ham; slavery in the Bible; Jesus never spoke against it; slavery converted Africans to Christianity", k: ["Religious", "Ham", "Bible", "Christianity"] },
      { t: "Racial inferiority — Morton's craniometry; Cartwright's “diseases” Drapetomania and Dysaethesia Aethiopica", k: ["Racial inferiority", "craniometry", "Drapetomania", "Dysaethesia Aethiopica"] },
      { t: "Patriarchy — Southern “families” in good order; slaves cared for by a caring master; Blacks as helpless children", k: ["Patriarchy", "caring master", "children"] },
      { t: "Against the patriarchy defense: what type of family sold its own kids?", k: ["family sold its own kids"] },
      { t: "What type of values were being promoted?", k: ["values"] },
      { t: "Violence held this system together", k: ["violence"] },
      { t: "Abolitionists' religious argument: free will to determine salvation — it is a sin to hold slaves", k: ["free will", "sin"] },
      { t: "Variant — stereotypes of Black women: Mammy (surrogate man, nurse to the master's children) and Jezebel (sexual “evil” that excused rape), created in defense of slavery", k: ["Mammy", "Jezebel", "surrogate", "rape"] },
    ],
    model: `<p><b>(a)</b> After the 1830s the South stopped being defensive and called slavery, its “peculiar institution,” a positive good. It gave three defenses.</p>
<p><b>Religious.</b> Blacks were said to be the cursed tribe of <b>Ham</b>; there was slavery in the Bible, and Jesus never spoke against it. Most important, slavery was a way to convert Africans to Christianity.</p>
<p><b>Racial inferiority.</b> “Science” claimed Blacks were inferior. <b>Samuel Merton</b> (the slide's spelling; usually Morton) ranked intelligence by skull capacity — craniometry — and <b>Dr. Samuel Cartwright</b> (1851) invented two “diseases” of African Americans: <b>Drapetomania</b>, which made slaves run away, and <b>Dysaethesia Aethiopica</b> (usually spelled <b>Dysaesthesia Aethiopica</b>), which caused “rascality.”</p>
<p><b>Patriarchy.</b> Southern “families” were said to be in good “order”: slaves were cared for by a caring master, and without him Blacks would be foolish, helpless children.</p>
<p><b>(b)</b> The North answered. Against the patriarchy defense: what type of family sold its own kids? Slaves were sold as punishment, and a mother's love for her children was used to tie her to the master. What type of values were being promoted? And violence — beatings, floggings, the paddle — held this system together. Finally, the <b>Abolitionists</b> argued that people have free will to determine their own salvation, so it is a sin to hold slaves or to support slavery.</p>
<p><i>Variant.</i> Two stereotypes of Black women came out of slavery. The <b>Mammy</b> nursed her oppressors' children while neglecting her own; she was treated as a “surrogate man,” not a real woman, which justified using Black women as domestic labor. The <b>Jezebel</b> was the seductive “embodiment of female evil,” which blamed Black women for their own rape. Both were created in defense of slavery.</p>`,
    spell: ["Ham", "Samuel Merton", "Dr. Samuel Cartwright", "Drapetomania", "Dysaethesia Aethiopica", "Abolitionists", "Mammy", "Jezebel"],   // only the slide spelling is listed, so the essay spell-check nudges toward the spelling the slides (and the grader) use
  },

  /* ---------------------------------------------------------------- E6 */
  {
    id: "slaveryenv", num: "E6", title: "Life under slavery: control and resistance", likelihood: "possible",
    asked: ["E1:F19#31"],
    source: "Fall 2019 first midterm #31 (wording reconstructed from the exam's answer key: tools of punishment, 2 individual and 3 community acts of resistance).",
    prompt: "Enslaved African Americans were subordinated by force, but they also resisted.\n(a) Name and explain 3 of the “tools of punishment” used to subordinate enslaved African Americans.\n(b) Name two individual acts of resistance.\n(c) Name three community acts of resistance.",
    parts: [{ label: "a", itemId: "d7-022" }, { label: "b", itemId: "d7-047" }, { label: "c", itemId: "d7-052" }, { label: "", itemId: "d7-024" }],
    outline: [
      { t: "(a) Tools of punishment: sales of slaves, beatings (the paddle, floggings), cultivating ignorance (denying education), espionage, altering names, rapes", k: ["Sales of slaves", "paddle", "ignorance", "espionage", "altering names", "rape"] },
      { t: "(b) Mammies/household servants poisoned the master's food, stole food, delivered messages for the Underground", k: ["poisoned", "stole food"] },
      { t: "(b) Instilled pride despite negative treatment; arson (Gabriel Prosser), feigned illness, trickster figures, abortion/killing children, witchcraft (Tituba)", k: ["arson", "feigned illness", "trickster", "witchcraft"] },
      { t: "(c) Escaping/running away — the Underground Railroad (Harriet Tubman)", k: ["Underground Railroad", "Harriet Tubman"] },
      { t: "(c) Organized slave revolts — Hope 1765, German Coast 1811, Vesey 1822, Turner 1831", k: ["German Coast Uprising", "Denmark Vesey", "Nat Turner"] },
      { t: "(c) Kept their own culture as a community — Blassingame, The Slave Community", k: ["John Blassingame", "culture"] },
    ],
    model: `<p><b>(a) Tools of punishment.</b> The slides list six. <b>Sales of slaves</b>: a mother's affection for her children was used to tie her to the master. Beatings with the paddle, which did not scar the back and so kept a slave's sale value, and floggings, even public floggings of nude Black women. Cultivating ignorance: enslaved people were denied even rudimentary learning, and those caught trying to read risked their eyes or hands. <b>Espionage</b>: slaves were watched constantly and could not speak their native African tongue. Altering names. And rape, used to enforce the social order.</p>
<p><b>(b) Individual resistance.</b> Mammies and household servants poisoned the master's food, stole food for others and delivered messages for the Underground. Some held on to their pride despite negative treatment by whites. Others turned to arson — <b>Gabriel Prosser</b>'s 1800 revolt in Virginia shows how arson could become a movement — feigned illness or pregnancy, played trickster figures who seemed “slow-witted” so tasks went unfinished, induced abortion or killed their children to keep them out of slavery, or practiced witchcraft (<b>Tituba</b>).</p>
<p><b>(c) Community resistance.</b> First, escaping: the Underground Railroad, run mostly by freed Blacks and Quakers, led from the South to Pennsylvania, New York and <b>Canada</b>; <b>Harriet Tubman</b>, the “Moses of her people,” was its famous conductor. Second, organized revolts: the slave ship <i>Hope</i> (1765), the <b>German Coast Uprising</b> (1811) led by <b>Charles Deslandes</b>, <b>Denmark Vesey</b>'s Charleston plot (1822) and <b>Nat Turner</b>'s rebellion (1831). Third, the community kept its own culture — <b>John Blassingame</b>, in <i>The Slave Community</i>, argues that whites even adapted to Black culture.</p>`,
    spell: ["Sales of slaves", "Espionage", "Gabriel Prosser", "Tituba", "Canada", "Harriet Tubman", "German Coast Uprising", "Charles Deslandes", "Denmark Vesey", "Nat Turner", "John Blassingame"],
  },

  /* ---------------------------------------------------------------- E7 */
  {
    id: "irish", num: "E7", title: "The Irish and push-pull", likelihood: "possible", verify: true,
    asked: [],
    source: "Spring 2011 #4, printed on the review sheet (not in the 11 second midterms we have).",
    prompt: "Until 1911, the Irish had the largest European migration to the United States. Using push-pull theory, answer the following:\n(a) Provide two reasons for why the Irish left Ireland.\n(b) Provide two reasons to explain why the Irish, particularly the women, were attracted to the United States.\n(c) What is the significance of the following to the Irish American experience: i) Lowell's Pemberton Mill, 1860; ii) Tammany Hall; and iii) the Know-Nothing Party.\n(d) What major American city had the largest Irish settlement?\n(e) Compared to other immigrants of color, especially the Asian Pacific American groups, explain what factor (aside from race) contributed to the Irish mobility in the US? [Hint: what right did the Irish have that was precluded from the Asian groups?] Be sure to explain how it contributed to Irish mobility.",
    parts: [
      { label: "a", itemId: "d11-022" }, { label: "b", itemId: "d11-012" }, { label: "c", itemId: "d11-045" }, { label: "c", itemId: "d11-047" },
      { label: "c", itemId: "d12-018" }, { label: "d", itemId: "d11-029" }, { label: "e", itemId: "d11-048" },
    ],
    outline: [
      { t: "(a) Potato famine (1845-1852); English domination — 1% owned 80% of the land; exorbitant rents; no industrialization; population growth", k: ["Potato Famine", "English", "80"] },
      { t: "(b) Job opportunities; domestic service (“Bridget”); factory work in woolen mills; American Letters", k: ["Bridget", "domestic", "woolen mills", "American Letters"] },
      { t: "(c) Pemberton Mill (1860) collapsed, killing Irish women workers [not in slides]", k: ["Pemberton Mill", "collapsed"] },
      { t: "(c) Tammany Hall — the New York City political machine the Irish controlled", k: ["Tammany Hall", "machine"] },
      { t: "(c) Know-Nothing Party — nativist party against Catholic immigrants", k: ["Know-Nothing Party", "nativist", "Catholic"] },
      { t: "(d) New York City — the largest Irish city in the world", k: ["New York City"] },
      { t: "(e) Naturalized citizenship → the vote → political machines → police, fire and civil-service jobs", k: ["citizenship", "vote", "police"] },
    ],
    model: `<p><b>(a) Pushes.</b> The <b>Irish Potato Famine</b> (1845-1852): the potato crop almost totally failed in 1846-47, and about one fourth of the population was swept away by disease and hunger. Behind it lay English domination — 1% of the people owned 80% of the arable land — plus exorbitant rents, no industrialization to absorb the workers, and population growth (4.2 million in 1800 to 6.5 million in 1845).</p>
<p><b>(b) Pulls.</b> Jobs that other whites did not want: canals and railroads (“pick and shovel”) for the men. For the women, domestic service — Irish maids, all called “<b>Bridget</b>,” replaced Black servants in New York — and factory work in the woolen mills. <b>American Letters</b> home described a land of plenty with “three meals a day.”</p>
<p><b>(c)</b> Pemberton Mill (1860) collapsed, killing many Irish immigrant women workers ${NS}. <b>Tammany Hall</b> was the New York City political machine the Irish came to control (machine politics; <b>George Washington Plunkitt</b>'s “honest graft”; it survived the arrest of <b>Boss Tweed</b>). The <b>Know-Nothing Party</b> was a nativist party, grown from the Order of the Star-Spangled Banner, that pushed for rigid limits on the immigration and naturalization of the mostly Catholic Irish and Germans.</p>
<p><b>(d)</b> <b>New York City</b> — it became the largest Irish city in the world; by 1890 the Irish were 25 percent of its population.</p>
<p><b>(e)</b> The right was naturalized <b>U.S. citizenship</b>. Other whites discriminated against the Irish, but they were white and so could become citizens, while Asians could not. As citizens they could vote; as their numbers grew they took control of city machines like Tammany Hall, which gave them police, fire and civil-service jobs.</p>`,
    spell: ["Irish Potato Famine", "Bridget", "American Letters", "Tammany Hall", "George Washington Plunkitt", "Boss Tweed", "Know-Nothing Party", "New York City", "U.S. citizenship"],
  },

  /* ---------------------------------------------------------------- E8 */
  {
    id: "presidents", num: "E8", title: "Presidents and people of color / Land laws and people of color", likelihood: "possible",
    asked: ["E1:F22#50", "E1:F22#49"],
    source: "Fall 2022 first midterm, Part IV (answer #49 OR #50). The Northwest Ordinance part of #49 is first-midterm material and is left out.",
    prompt: "Answer ONE of the following.\n50. The Presidents of the United States have made many decisions that have directly impacted people of color. Discuss at least 1 major political act undertaken by the following presidents that illustrates the relationship between him and the specific group of color identified: (a) Andrew Jackson & Native Americans; (b) James Polk & Mexicans/Mexican Americans; (c) Andrew Johnson & African Americans; (d) Rutherford Hayes & African Americans.\n49. Land laws have had great impact on Mexicans, African Americans and Native Americans. Discuss the significant provisions of the following as it affects/ed people of color in the United States: (b) Filibuster; (c) Treaty of Guadalupe Hidalgo; (d) Homestead Act.",
    parts: [
      { label: "50a", itemId: "d8-071" }, { label: "50b", itemId: "d8-072" }, { label: "50c", itemId: "d9-065" }, { label: "50d", itemId: "d9-066" },
      { label: "49b", itemId: "d8-069" }, { label: "49c", itemId: "d8-070" }, { label: "49d", itemId: "d10-008" },
    ],
    outline: [
      { t: "Jackson — Battle of Horseshoe Bend (1814): about 800 Creeks killed", k: ["Horseshoe Bend", "Creeks"] },
      { t: "Jackson — Indian Removal Act (1830); Treaty of New Echota → Trail of Tears to Oklahoma (over 4,000 of 16,000 died)", k: ["Indian Removal Act", "Treaty of New Echota", "Trail of Tears"] },
      { t: "Polk — expansionist; provoked the war with Mexico (1846-48); half of Mexico; corrupt land commissions", k: ["expansionist", "provoked", "land commissions"] },
      { t: "Andrew Johnson — revoked “40 acres and a mule”; allowed the Black Codes; vetoed the Civil Rights Bill of 1866", k: ["40 acres and a mule", "Black Codes", "Civil Rights Bill"] },
      { t: "Hayes — Compromise of 1877: troops withdrawn, Blacks stripped of the vote, end of Reconstruction", k: ["Compromise of 1877", "troops", "Reconstruction"] },
      { t: "Filibuster — Anglos seized towns and declared republics (West Florida, 1810) → Florida taken (Adams-Onis, 1819)", k: ["Filibuster", "West Florida", "Adams-Onis Treaty"] },
      { t: "Guadalupe Hidalgo — half of Mexico; Mexicans could become citizens but lost their land", k: ["citizens", "lost their land"] },
      { t: "Homestead Act (1862) — 160 acres after 5 years; 270 million acres, taken from Native Americans", k: ["Homestead Act", "160 acres", "270 million"] },
    ],
    model: `<p><b>#50 (a) Andrew Jackson.</b> At the Battle of <b>Horseshoe Bend</b> (1814) his forces killed about 800 <b>Creeks</b>. As president he called for forced removal — the <b>Indian Removal Act</b> (1830) — and the <b>Treaty of New Echota</b> became the legal basis for the Trail of Tears: the <b>Cherokees</b> were marched to <b>Oklahoma</b>, and over 4,000 of 16,000 died.</p>
<p><b>(b) James K. Polk.</b> An expansionist who wanted Texas, California and Oregon, he provoked the war with Mexico (1846-48), which took half of Mexico; his administration created land commissions run by corrupt leaders, and Mexicans lost their land.</p>
<p><b>(c) Andrew Johnson.</b> A Southerner, he revoked Sherman's “<b>40 acres and a mule</b>,” let old rebel leaders return to Congress, allowed the <b>Black Codes</b>, and vetoed the Civil Rights Bill of 1866, which passed over his veto by one vote.</p>
<p><b>(d) Rutherford Hayes.</b> He lost the popular vote to <b>Samuel Tilden</b> in 1876 but became president through the <b>Compromise of 1877</b>: federal troops were withdrawn from the South, Blacks were stripped of the vote, and Reconstruction ended.</p>
<p><b>#49 (b) Filibuster.</b> Groups of Anglo men entered Spanish towns and proclaimed their own republics (the <b>Republic of West Florida</b>, 1810); Spain then gave up Florida in the <b>Adams-Onis Treaty</b> (1819).</p>
<p><b>(c) Treaty of Guadalupe Hidalgo</b> (1848). Mexico lost half its territory. Mexicans north of the new border could become citizens, but even as citizens they lost their land through the Land Act of 1851, taxes and fraud.</p>
<p><b>(d) Homestead Act</b> (1862). Signed by Lincoln, it gave settlers 160 acres if they lived on the land for 5 years; 270 million acres — 10% of the US — were settled, at the expense of Native Americans whose land was given away.</p>`,
    spell: ["Creeks", "Indian Removal Act", "Treaty of New Echota", "Cherokees", "Oklahoma", "40 acres and a mule", "Black Codes", "Samuel Tilden", "Compromise of 1877", "Republic of West Florida", "Adams-Onis Treaty", "Homestead Act"],
  },

  /* ---------------------------------------------------------------- E9 */
  {
    id: "plains", num: "E9", title: "Native resistance on the Plains", likelihood: "possible",
    asked: ["E1:F22#48"],
    source: "Fall 2022 first midterm #48b (part a, the 1700s chiefs, is first-midterm material).",
    prompt: "Various strategies have been employed by Native American Chiefs to white encroachment of their land. Examine the strategies chosen by at least 2 Native American Chiefs in the Central Plains during the late 19th century.",
    parts: [
      { label: "", itemId: "d10-066" }, { label: "", itemId: "d10-016" }, { label: "", itemId: "d10-023" }, { label: "", itemId: "d10-035" },
      { label: "", itemId: "d10-040" }, { label: "", itemId: "d10-045" }, { label: "", itemId: "d10-018" },
    ],
    outline: [
      { t: "Background: Second Treaty of Fort Laramie (1868) — the Great Sioux Reservation incl. the Black Hills; gold found there", k: ["Second Treaty of Fort Laramie", "Black Hills", "gold"] },
      { t: "Crazy Horse (Oglala): armed resistance — Little Bighorn (1876); killed at Fort Robinson", k: ["Crazy Horse", "Battle of Little Bighorn", "Fort Robinson"] },
      { t: "Sitting Bull (Hunkpapa): fought, then took his people to Canada (1877); refused to sell land; killed December 15, 1890", k: ["Sitting Bull", "Canada", "December 15, 1890"] },
      { t: "Ghost Dance: John Slocum's Shakers → Wovoka's peaceful message → Kicking Bear's ghost shirts", k: ["John Slocum", "Wovoka", "Kicking Bear", "Ghost Dance Shirts"] },
      { t: "Spotted Elk / Big Foot (Miniconjou): peace and negotiation — killed at Wounded Knee", k: ["Spotted Elk", "Wounded Knee", "Black Coyote"] },
    ],
    model: `<p>The <b>Second Treaty of Fort Laramie</b> (1868) guaranteed the Sioux the Great Sioux Reservation, including the sacred <b>Black Hills</b>. When gold was found there, the U.S. wanted the land back, and the chiefs answered in different ways.</p>
<p><b>Crazy Horse</b> (Oglala) chose armed resistance. With Sitting Bull he helped defeat Custer's 7th Cavalry at the <b>Battle of Little Bighorn</b> (1876). In 1877 he was betrayed, held by his former lieutenant <b>Little Big Man</b> and bayoneted at <b>Fort Robinson</b>.</p>
<p><b>Sitting Bull</b> (Hunkpapa) fought, then in 1877 took his people to <b>Canada</b>. After he returned he refused to sell Sioux land and used his fame in Buffalo Bill's Wild West Show; when the Sioux signed away the Great Reservation he said, “There are no Indians left but me!” Ghost Dancing became the excuse to arrest him, and he was killed on <b>December 15, 1890</b>.</p>
<p>Others turned to religion. The Ghost Dance grew from <b>John Slocum</b>'s <b>Shaker movement</b> in the Pacific Northwest; <b>Wovoka</b>, the Paiute “Messiah,” taught peace with the whites, but <b>Kicking Bear</b> claimed <b>Ghost Dance Shirts</b> would stop bullets.</p>
<p><b>Spotted Elk (Big Foot)</b> (Miniconjou) was a man of peace and negotiation. His band was taken to Wounded Knee Creek on December 28, 1890; when a soldier grabbed the rifle of <b>Black Coyote</b>, a deaf man, it went off, and about 300 of 350 men, women and children died at Wounded Knee.</p>`,
    spell: ["Second Treaty of Fort Laramie", "Black Hills", "Crazy Horse", "Battle of Little Bighorn", "Little Big Man", "Fort Robinson", "Sitting Bull", "Canada", "December 15, 1890", "John Slocum", "Shaker movement", "Wovoka", "Kicking Bear", "Ghost Dance Shirts", "Spotted Elk (Big Foot)", "Black Coyote"],
  },

  /* ---------------------------------------------------------------- E10 */
  {
    id: "recon", num: "E10", title: "Reconstruction and its failure", likelihood: "possible",
    asked: [],
    source: "No past exam wording — Deck 9 is new to this exam. Prompt written in Dr. So's style.",
    prompt: "After the Civil War, the federal government tried to rebuild the South and protect the rights of African Americans.\n(a) Explain 2 laws or institutions of Reconstruction and what they did for African Americans.\n(b) Describe 2 forms of Southern backlash against Reconstruction.\n(c) How did Reconstruction end, and what were its 3 ultimate failures?",
    parts: [
      { label: "a", itemId: "d9-039" }, { label: "a", itemId: "d9-049" }, { label: "a", itemId: "d9-050" }, { label: "a", itemId: "d9-052" },
      { label: "a", itemId: "d9-046" }, { label: "b", itemId: "d9-045" }, { label: "b", itemId: "d9-054" }, { label: "b", itemId: "d9-060" },
      { label: "c", itemId: "d9-062" }, { label: "c", itemId: "d9-064" },
    ],
    outline: [
      { t: "13th Amendment abolished slavery; Sherman's “40 acres and a mule” — revoked by Andrew Johnson", k: ["13th Amendment", "40 acres and a mule", "Andrew Johnson"] },
      { t: "Black Codes → Northern outrage → Radical Reconstruction; Civil Rights Bill of 1866; 5 military districts", k: ["Black Codes", "Radical Reconstruction", "military districts"] },
      { t: "14th Amendment (1868) citizenship and equal protection; 15th Amendment (1870) the vote for Black men", k: ["14th Amendment", "15th Amendment"] },
      { t: "Freedmen's Bureau protected Blacks from contract abuse", k: ["Freedmen's Bureau"] },
      { t: "Backlash: KKK (Pulaski, Tennessee, 1865; Nathan Bedford Forrest); Force Acts; Colfax Massacre (1873)", k: ["Pulaski, Tennessee", "Nathan Bedford Forrest", "Colfax Massacre"] },
      { t: "End: Hayes-Tilden (1876) → Compromise of 1877 — troops withdrawn, power to the Democratic “Redeemers”", k: ["Compromise of 1877", "Redeemers"] },
      { t: "3 failures: white supremacists stripped Black rights; landowners ignored lower-class whites; the “New South” exploited by Northern business", k: ["white supremacists", "lower-class whites", "New South"] },
    ],
    model: `<p><b>(a)</b> The <b>13th Amendment</b> abolished slavery, but freedom came without land: President <b>Andrew Johnson</b> revoked Sherman's promise of “<b>40 acres and a mule</b>” and allowed the South to pass the <b>Black Codes</b>, which defined Blacks as agricultural laborers and let jobless Blacks be arrested and hired out. Northern outrage led to <b>Radical Reconstruction</b>: the <b>Civil Rights Bill of 1866</b> passed over Johnson's veto, the South was split into 5 military districts, the <b>14th Amendment</b> (1868) made African Americans citizens with equal protection, and the <b>15th Amendment</b> (1870) gave Black men the vote. The <b>Freedmen's Bureau</b> tried to protect Blacks from abusive labor contracts.</p>
<p><b>(b)</b> The backlash was violent. Six Confederate veterans founded the first Ku Klux Klan in <b>Pulaski, Tennessee</b> (1865), with <b>Nathan Bedford Forrest</b> as Grand Wizard; Congress answered with the <b>Force Acts</b> (1870-71). In the <b>Colfax Massacre</b> (1873), 150-250 Black men were killed as they tried to vote.</p>
<p><b>(c)</b> <b>Samuel Tilden</b> won the popular vote in 1876, but the <b>Compromise of 1877</b> gave Hayes the presidency in return for withdrawing federal troops, ceding the South to the Democratic “Redeemers.” Its three failures: white supremacists stripped away the civil and political rights of African Americans; Southern capitalists and large landowners ignored lower-class whites; and the “New South” stayed open to exploitation by Northern business.</p>`,
    spell: ["13th Amendment", "Andrew Johnson", "40 acres and a mule", "Black Codes", "Radical Reconstruction", "Civil Rights Bill of 1866", "14th Amendment", "15th Amendment", "Freedmen's Bureau", "Pulaski, Tennessee", "Nathan Bedford Forrest", "Force Acts", "Colfax Massacre", "Samuel Tilden", "Compromise of 1877"],
  },

  /* ---------------------------------------------------------------- E11 */
  {
    id: "japan", num: "E11", title: "Japanese immigration before 1924", likelihood: "possible", verify: true,
    asked: ["E2:F19#17", "E2:F24#17"],
    source: "Fall 2024 #17 a-c and Fall 2019 #17 a-b (the internment parts are not in our decks); the exclusion part is the Gentlemen's Agreement question (7 exams).",
    prompt: "The internment of Japanese Americans is considered one of the most critical events in Asian and Pacific Islander American history. Using information from class material, answer the following questions about the Japanese American experience:\n(a) Identify and explain 2 consequences of Commodore Matthew Perry's arrival to Japan on the Japanese country and/or people.\n(b) From what region of Japan were most early Japanese Americans from?\n(c) Name 2 industries that early Japanese to America were particularly successful in and explain why.\n(Related: What agreement/act excluded Japanese and Korean laborers — include the year(s)? What was the Japanese “Yellow Peril”?)",
    parts: [
      { label: "a", itemId: "d13-085" }, { label: "a", itemId: "d13-084" }, { label: "b", itemId: "d13-092" }, { label: "c", itemId: "d13-101" },
      { label: "", itemId: "d13-044" }, { label: "", itemId: "d13-102" },
    ],
    outline: [
      { t: "(a) Ended isolation — Treaty of Kanagawa (1854) opened Japan's ports", k: ["Commodore Matthew Perry", "Treaty of Kanagawa"] },
      { t: "(a) The Tokugawa Shogunate collapsed → Meiji Restoration: modernization paid for by taxes on farmers; military service", k: ["Meiji Restoration", "tax", "military service"] },
      { t: "(b) Southwest Japan — Wakayama, Yamaguchi, Hiroshima, Nagasaki, Fukuoka, Kumamoto", k: ["Southwest Japan", "Hiroshima"] },
      { t: "(c) Farming and fishing — rotating credit (tanomoshi) let them start their own; so competitive (Pike Place Market) that states passed Alien Land Laws", k: ["farming", "fishing", "Tanomoshi", "Alien Land Laws"] },
      { t: "Japanese Yellow Peril: an economic and/or military threat", k: ["Yellow Peril", "military threat"] },
      { t: "Exclusion: Gentlemen's Agreement (1907-1908) → picture brides → Ladies' Agreement (1920) → Johnson-Reed Act (1924)", k: ["Gentlemen's Agreement", "Picture brides", "Ladies' Agreement", "Johnson-Reed Act"] },
    ],
    model: `<p><b>(a)</b> <b>Commodore Matthew Perry</b>'s arrival in 1853 ended Japan's isolation: in the <b>Treaty of Kanagawa</b> (1854) Japan opened its ports. Second, the <b>Tokugawa</b> shogunate collapsed and the <b>Meiji Restoration</b> (1868-1912) modernized and industrialized Japan. To pay for it the government put a heavy tax on middle-class farmers of Southwest Japan and made military service mandatory — a push to emigrate.</p>
<p><b>(b)</b> Most came from <b>Southwest Japan</b>: Wakayama, Yamaguchi, <b>Hiroshima</b>, Nagasaki, Fukuoka and Kumamoto.</p>
<p><b>(c)</b> They succeeded in farming and fishing. They came as farm laborers in California, on Hawaiian sugar plantations and in Alaska canneries, replacing the Chinese; then, through the rotating credit system (<b>Tanomoshi</b>) and prefecture associations (<b>Kenjinkais</b>), they started their own farms and became so competitive with whites (Terminal Island, Vacaville, <b>Pike Place Market</b>) that California, Washington and Oregon passed <b>Alien Land Laws</b>.</p>
<p>That success, together with Japan's military strength, created the Japanese <b>Yellow Peril</b>: fear of a takeover by economic and/or military threat. Because Japan was an ally and more powerful, there were fewer harassing laws than against the Chinese; instead the <b>Gentlemen's Agreement</b> (1907-1908) stopped laborers, picture brides came through its loophole until the <b>Ladies' Agreement</b> (1920), and the <b>Johnson-Reed Act</b> (1924) excluded all Asians.</p>`,
    spell: ["Commodore Matthew Perry", "Treaty of Kanagawa", "Tokugawa", "Meiji Restoration", "Southwest Japan", "Hiroshima", "Tanomoshi", "Kenjinkais", "Pike Place Market", "Alien Land Laws", "Gentlemen's Agreement", "Ladies' Agreement", "Johnson-Reed Act"],
  },
];
