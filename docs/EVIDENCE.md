# Evidence base

Rules that every learn module must follow, with the research behind them.
Citations were written from memory during planning; check a source before quoting it to anyone else.

## Is ST Math evidence-based?

Partly. It is better supported than most kids' "educational" apps, and weaker than its marketing suggests.

- The one large randomized trial (52 Southern California schools, about 13,000 students, published 2014 in the
  *Journal of Research on Educational Effectiveness*) found a negligible, non-significant effect on overall math scores.
- The large positive numbers (effect sizes around 0.35 to 0.47) come from WestEd quasi-experimental studies done with
  the developer, comparing schools that adopted it and used it heavily against schools that did not. That design
  cannot rule out that motivated schools differ in other ways. An independent SRI review rated the 2018 study
  "moderate evidence" (meets What Works Clearinghouse standards with reservations).
- Its design is sound for concepts: visual models before symbols, immediate informative feedback, mastery gating.
  It does little spaced retrieval of facts, so it does not build fact fluency.

Takeaway for this app: keep ST Math for conceptual puzzles if the kids enjoy it. Build here what it lacks:
short, daily, spaced retrieval practice for fact fluency.

## Principles

| # | Principle | Support | What we do | What we never do |
|---|---|---|---|---|
| 1 | **Retrieval practice**: recalling an answer strengthens memory more than re-seeing it (Roediger & Karpicke 2006; Dunlosky et al. 2013 rate it high utility) | Strong | The child produces the answer (keypad, speech, drag). | Recognition-only practice for kids who can produce. |
| 2 | **Spacing**: practice spread over days beats massed practice (Cepeda et al. 2006) | Strong | Expanding review intervals per item; sessions of about 5 minutes daily. | Long cram sessions; "finish the whole table today". |
| 3 | **Interleaving** mixed problem types once each is learned (Rohrer & Taylor 2007) | Moderate | Mixed review after items pass the accuracy stage. | Blocked drill of one table forever. |
| 4 | **Immediate corrective feedback** with the right answer shown | Strong | On an error: show the answer with a visual model, have the child enter it, re-ask after 2 to 3 other items. | Bare "wrong!" buzzers; hiding the answer. |
| 5 | **High success rate** (about 80 to 90%) and small doses of new material (Rosenshine 2012; incremental rehearsal, Burns 2005) | Moderate to strong | At most 2 or 3 new facts in play; roughly 1 unknown per 4 or more known. | Dumping a whole new table at once. |
| 6 | **Strategies before speed**: derived-fact strategies and visual models precede drill (IES practice guides on struggling math learners; Baroody 2006) | Moderate | Each fact is introduced with an array or number-line model and a strategy hint ("double, then double again"). | Speed drill on facts never taught. |
| 7 | **Timing after accuracy**: timed practice builds fluency once a fact is accurate; the claim that timing itself causes math anxiety has weak support | Moderate | Latency is measured silently. Optional "beat your own best" sprints only on mastered facts. | Visible countdowns on new facts; comparison between siblings. |
| 8 | **Practice the target skill**: "brain training" does not transfer to untrained skills (Simons et al. 2016) | Strong | Practice real facts, real words, real reading. | Generic memory or "IQ" games sold as learning. |
| 9 | **Seductive details hurt**: attractive but irrelevant material competes for attention (Harp & Mayer 1998) | Strong | Skin animations play after the answer, briefly, away from the prompt. | Characters, timers, or effects moving during a question. |
| 10 | **Rewards**: expected rewards tied to performance can undermine intrinsic motivation (Deci, Koestner & Ryan 1999) | Moderate | Pearls for finishing practice she would not choose unprompted (math facts, letter sounds). No pearls for things she already loves (reading, drawing, calm play). Cosmetic rewards; progress shown against the child's own past. | Pay per correct answer; pay for an activity she already enjoys (completion rewards undermine too, Deci et al. 1999 (m); the classic case is preschoolers and drawing, Lepper et al. 1973 (m)); loot boxes; streak-loss guilt. |
| 11 | **Systematic phonics** for beginning readers (National Reading Panel 2000; EEF) | Strong | Beginning readers get decodable texts matched to taught letter-sounds, with tap-to-hear words. | Guess-from-the-picture prompts. |
| 12 | **Reading volume, knowledge, and fluency** for developing readers; repeated and assisted reading builds fluency | Moderate to strong | Developing readers get a real library, a reading log, and optional read-along audio. | Quizzes after every page. |

## Early reading tutor

Reviewed November 2026; ✓ and (m) as in the next section. For a five-year-old who loves being read to and does
not decode yet.

**Is a tutor app effective?** Teaching letter-sounds and blending is; software that does it adds a little. Expect a
small gain from the app alone and a larger one when a parent sits in.

| # | Finding | Support | What we do | What we never do |
|---|---|---|---|---|
| T1 | **Phonics software gives small, mixed gains.** GraphoGame Rime: no benefit over normal teaching in 398 pupils (EEF ✓). Lexia: one to two months' extra progress, effect size 0.08 to 0.15 (EEF ✓). ABRACADABRA: gains in a Canadian trial of kindergarten and grade 1 ✓, but in the EEF trial the paper version taught by an adult did as well ✓. | Moderate | Treat the tutor as daily practice beside teaching by a person. Follow the school's letter order when there is one. Invite the parent in. | Claim it teaches reading on its own. |
| T2 | **Teach sounds with letters.** Phonemic awareness training was almost twice as effective with letters shown as with speech alone (National Reading Panel ✓); strongest in kindergarten and grade 1 ✓. Blending and segmenting are the skills that transfer. | Strong | Every sound activity shows the letter. Core tasks: blend sounds into a word, build a heard word from letter tiles. | Oral-only sound games; letter names before sounds. |
| T3 | **Letter-sounds are paired associates**, the kind of item spaced retrieval suits best (principles 1, 2, 5). | Strong by extension | Reuse `src/learning/`: two or three new sounds in play, expanding reviews, errors re-asked. | A new engine. |
| T4 | **Reading real words in real books is the point.** Decodable text matched to taught sounds lets her use the code at once (support for decodables themselves is moderate (m)). | Moderate | Each sound group unlocks decodable books in Reading Nook: "You can read this one now." That is the reward. | Guess-from-the-picture prompts (principle 11). |
| T5 | **Being read to still matters most at five.** Dialogic reading, where the adult asks and expands, raised expressive vocabulary by about d = 0.6 over plain reading aloud; less for kindergartners than preschoolers (Mol et al. 2008 ✓, second-hand). | Strong | Parent card with the prompts (ask what and why, expand her answer, let her tell it). Keep read-aloud and familiar picture books untouched. | Replace story time with drill. |
| T6 | **Games inside stories hurt comprehension.** Hotspots, mini-games, and dictionaries distract; additions that explain the story help (Takacs et al. 2015 ✓; Furenes et al. 2021 ✓, 39 studies). | Strong | Tutor practice lives in its own module. Picture books offer tap-to-hear only. | Sound quizzes or tappable extras on story pages. |

No speech recognition: it needs a network on most tablets, and the app has none. So she is never asked to read aloud
to the machine. Building a word from tiles is the produced answer (principle 1); a parent listening is better still.

Sources: educationendowmentfoundation.org.uk (GraphoGame Rime, Lexia, Abracadabra project pages);
nichd.nih.gov (National Reading Panel, ch. 2); Furenes, Kucirkova & Bus 2021: pmc.ncbi.nlm.nih.gov/articles/PMC8296384.

## Anxiety and coping

Reviewed November 2026. Sources marked ✓ were checked by web search at abstract or summary level (not full text).
Sources marked (m) are from memory. Check either kind before quoting.

Cognitive behavioral therapy (CBT) is the best-supported treatment for childhood anxiety. Its ingredients: learning
about feelings and body signals, relaxation, noticing and testing worried thoughts, and gradual exposure to feared
situations. Game formats have some trial support (MindLight, Schoneveld et al. 2018; Camp Cope-A-Lot, Khanna &
Kendall 2010) (m).

Three findings shape Calm Cove more than the rest:

1. **Facing fears in small steps is what helps.** Calming skills support that; they are not the cure (C1).
2. **For children under 12, the parent is the best delivery channel** (C2).
3. **An app a child uses alone is the weakest format, and well-meant programs can backfire** (C6). So Calm Cove stays
   small, is opened by the child's choice, and never teaches a child to watch herself for symptoms.

### Verdict: is Calm Cove worth building?

Not a terrible idea, but most of the original plan is weakly supported, and the honest expectation is small.

- **No trial shows that a self-directed coping app helps children aged 5 to 9.** The positive trials are of therapy,
  of parent-led programs with therapist support, or of games used inside a study. None of that transfers
  automatically to a home app.
- **For a child without an anxiety problem, the expected benefit is close to zero.** Universal programs for children
  who are doing fine show null or slightly negative results (C6). The realistic gain is a shared vocabulary and a
  one-minute breathing habit.
- **For a child with a real anxiety problem, the app is not the treatment.** What helps is a parent who stops
  accommodating and coaches small brave steps (C1, C2). The ladder screen is a notebook for that; a paper chart on
  the fridge would work as well. The parent guide is the part with the most evidence behind it, and it is text.
- **The risk is low if the rules below hold**, and real if they do not: calming used as avoidance (C1), or a child
  nudged to monitor her feelings (C6).

So the phase is worth building as a pleasant place that carries a few good ideas, not as a treatment.

**Standard of evidence for this module.** It is looser than for learn modules. Where trials exist, follow them
(C1 to C3). Where they are missing, a reasonable extrapolation from nearby evidence or long clinical custom is fine,
and the table says which is which. The "never" column is reserved for things the evidence points against, not for
things that are merely unproven.

**Engagement is part of the evidence.** A skill a child never opens helps nobody; low uptake is the usual reason
home and prevention programs fade (C6, Cool Little Kids). Every activity must be something the girls would choose
with no pearls at stake. See Engagement rules below.

### Coping rules

| # | Finding | Support | What we do | What we never do |
|---|---|---|---|---|
| C1 | **Exposure is the active part.** CBT brought remission to 49% of children against 18% on a waitlist (Cochrane, James et al. 2020 ✓). Across 75 studies, more in-session exposure went with larger effects, and protocols that included relaxation had smaller ones (Whiteside et al. 2020 ✓). Adding relaxation or delaying exposure did not help (Ale et al. 2015 ✓, second-hand). Not unanimous: some meta-analyses find no dose effect. | Strong for CBT as a package, moderate for exposure as its engine | The brave ladder is the core activity. Calm skills are framed as "help your body, then do the brave thing". | Present calming as how fear goes away. Require calm before a brave step. Offer a calm activity as a way out of a step. |
| C2 | **Parents carry the treatment.** A parent-only program (SPACE) matched child CBT in 124 children; it works by cutting family accommodation, the things parents do to spare a child the fear (Lebowitz et al. 2020 ✓). Online parent-led CBT with therapist support matched usual care in 444 families with children aged 5 to 12 (Creswell et al. 2024 ✓). | Strong | Parent guide. The ladder is built and run by a parent with the child. The model sentence is acknowledge plus confidence: "This is hard for you, and I know you can do it." | Depend on the child doing CBT alone. Advise repeated reassurance or removing the feared thing. |
| C3 | **A few slow breaths lower arousal.** A one-minute animated breathing video raised RSA and lowered heart rate in 342 children around age 7, against a control video (Obradović et al. 2021 ✓). The children were calm to begin with; the effect on an upset child is untested. The authors doubt young children will do more than a few slow breaths. | Moderate for short-term physiology, none for anxiety over time | 4 to 6 breaths, about a minute, paced by age, stop any time. | Long sessions, breath holds, any score for "doing it right". |
| C4 | **Practise calm, use when upset.** Skills are taught at rest so they are available later (standard CBT practice (m); C3 was taught at rest). | Convention | Calm Cove is always open from home. Activities are short enough to rehearse. The parent guide says to practise at calm times. | Pop up after a mistake in another module. Gate anything behind being upset. |
| C5 | **Naming feelings builds emotion knowledge.** Explicit labeling improves emotion knowledge at ages 3 to 6 (narrative review, low quality ✓). Emotion knowledge is linked to social and school outcomes (Trentacosta & Fine 2010 (m)). Whether naming a feeling lowers a child's distress in the moment is not established ✓. | Moderate for knowledge, weak for distress | A brief check-in: face, size, where it sits in the body. Good feelings are included. Pip says feelings come and go. | Clinical words (anxiety, disorder), scores, charts of bad days. |
| C6 | **Do no harm.** School mindfulness gave no benefit in 8,376 students aged 11 to 13 and slightly worse scores for those at risk (MYRIAD, Montero-Marin et al. 2022 ✓). Universal programs may raise distress by raising symptom awareness (Foulkes & Stringaris 2023 ✓). A prevention program for shy preschoolers had small effects that faded (Cool Little Kids, Bayer et al. ✓). High-quality evidence for ages 4 to 9 is thin ✓. | Moderate (mostly older children, school settings) | Child-initiated only. No symptom tracking. Modest claims on the parent screen. | Prompts such as "are you worried?". Reminders, streaks, a meditation course. |
| C7 | **Worries can wait for worry time.** Postponing worries to a fixed 30-minute evening window reduced worry and body complaints at ages 9 to 13 (Jellesma, Verkuil & Brosschot 2009 ✓, second-hand). An online version failed in adults (Versluis et al. 2016 ✓). Untested at age 5. | Weak to moderate from 9 up, none below | Jar plus worry time from age 8. Under 8: tell Pip, then tell a grown-up. Worry time is 10 minutes, with a parent, not at bedtime. A "can do something" worry gets one small next step. | Reopen the jar outside worry time. Let the pile only grow. Pearls per worry. |
| C8 | **Thinking skills depend on age.** Reappraisal improves with age and leans on executive function (Willner et al. 2022 ✓, 118 studies). Four- and six-year-olds persisted longer at a dull task when they took a character's point of view (White et al. 2017 ✓). Coping self-talk is a Coping Cat component (m). | Moderate | Under 8: a brave phrase from Pip ("What would Pip say?"). From 8: an optional thought check in worry time (what do I think will happen, what happened last time). | Ask a five-year-old to argue with her thoughts. Text worksheets. |
| C9 | **Drawing helps by distraction, not venting.** In 83 children aged 6 to 12, drawing something unrelated lifted mood more than drawing the upsetting event; the child's own picture beat copying; younger children gained more (Drake & Winner 2013 ✓). | Moderate (lab, short term) | A worry is drawn as a quick, silly critter (G5), not as the scary scene. Afterwards Pip offers "draw something you like". | Prompts to draw the scary thing in detail. |
| C10 | **Muscle relaxation and grounding are weakly supported.** Relaxation had a small to moderate effect on anxiety at ages 14 to 24, smaller online (Hamdani et al. 2022 ✓, 65 trials). No pooled evidence for muscle relaxation in younger children was found ✓. No trial of 5-4-3-2-1 grounding was found ✓; it is clinical custom. | Weak, harmless | Keep both as short, playful tools. Kids like them, and that is reason enough. | Claim they treat anxiety. Offer them in place of a ladder step. |
| C11 | **Reward bravery, not calm.** Coping Cat rewards effort (m). Exposure teaches by showing the feared outcome did not happen, not by fear dropping during the step (inhibitory learning, Craske et al. 2014 (m)). Fits principle 10. | Moderate | A star for trying a step, whatever the fear size. Pearls for the first try of each step only, so the paid reward fades and praise, stars, and the real-world gain take over (therapists fade exposure rewards the same way (m)). Ask for a guess before and "what happened?" after. Steps can be repeated. | Reward low fear. Take a star away. Make fear drop before the next step is allowed. |

Breathing pace: 4 s in and 6 s out (6 breaths a minute) raised heart rate variability in children aged 5 to 17 in one
study ✓. Preschoolers rest at 20 to 30 breaths a minute ✓, so under 8 we use 3 s in and 4 s out. That shorter pace is
our judgment, not a tested value.

Not included, on purpose: mindfulness meditation (C6), mood tracking over time (C6), thought challenging under 8 (C8).

### Engagement rules

Mostly extrapolation; that is allowed here (see Verdict). These say how to make calm activities worth choosing.
The limits are C1, C6, and the no-dark-patterns rule: fun never becomes a way out of a brave step, a prompt to
check feelings, or a reason to feel bad for staying away.

| # | Rule | Basis | What it looks like |
|---|---|---|---|
| G1 | **Her hands drive it.** Nothing is a video to sit through. | Biofeedback games held attention in trials (MindLight (m)); extrapolated | Press and hold to breathe in and grow a bubble; squeeze the dumpling with real fingers; swirl, pop, drag. |
| G2 | **Pip is a coping model.** Pip gets scared, says so, and does it anyway. | Models who show fear and then cope teach better than fearless ones (Meichenbaum 1971 (m)); character perspective helps at 4 to 6 (C8 ✓) | Pip's knees wobble on the ladder. Pip has worries in the jar too. Never a Pip who is simply brave. |
| G3 | **It leaves something behind.** Each finished activity adds a fixed, permanent light to the cove. | Progress against her own past (principle 10) | The cove glows more over the weeks. Nothing dims, expires, or depends on coming back. |
| G4 | **Making beats watching.** | Her own picture beat copying (C9 ✓); Coping Cat ends with the child making a "commercial" about what she learned (m) | She draws step pictures and worry critters, records brave phrases in her own voice, and gets a storybook of each finished ladder. |
| G5 | **Funny is welcome.** | Turning a worry into a named, silly creature is long clinical custom (m); no trials | Worry critters with goofy faces; the jar burps; the dumpling makes a rude squish. |
| G6 | **Bodies move.** | Exercise has a small to moderate effect on anxiety symptoms in young people (m; a 2025 network meta-analysis ranked it near CBT, tentatively ✓) | A one-minute wiggle-along with Pip. |
| G7 | **A toy with no goal is a fine thing to offer.** | Distraction lifts mood in the short term (C9 ✓, extrapolated) | Glitter swirl and bubble pool: no score, no end. |
| G8 | **Variety comes from data.** | Novelty keeps a short activity fresh; ours | Several breathing scenes, hunt cards, and wiggles, chosen by the child or rotated in a fixed order. Nothing random to win. |

### What the parent screen says

Calm Cove is a practice space, not treatment. Talk to a pediatrician when worries get in the way of school, sleep,
friends, or family life; last for weeks; lead to more and more avoiding; or come with frequent stomach aches or
headaches that have no medical cause. Any talk of self-harm: seek help the same day. The US Preventive Services Task
Force recommends anxiety screening from age 8 (2022 (m)). The treatment to ask about for a child under 12 is CBT, and
parent-led versions work (C2).

### Sources checked

- Cochrane CBT review: cochrane.org/evidence/CD013162
- Whiteside et al. 2020, *Clin Child Fam Psychol Rev* 23(1): pmc.ncbi.nlm.nih.gov/articles/PMC7187487
- Lebowitz et al. 2020, *JAACAP* 59(3): doi.org/10.1016/j.jaac.2019.02.014
- Creswell et al. 2024, *Lancet Psychiatry* 11:193: evidence.nihr.ac.uk (search "parent-led CBT OSI")
- Obradović, Sulik & Armstrong-Carter 2021, *Dev Psychobiol*: doi.org/10.1002/dev.22214
- Montero-Marin et al. 2022 (MYRIAD), *Evid Based Ment Health*: pubmed.ncbi.nlm.nih.gov/35820993
- Foulkes & Stringaris 2023, *BJPsych Bulletin* 47:267
- Willner et al. 2022, *Front Psychol*: pmc.ncbi.nlm.nih.gov/articles/PMC9258621
- White et al. 2017, *Child Development* ("The Batman effect")
- Drake & Winner 2013, *Cognition and Emotion*: pubmed.ncbi.nlm.nih.gov/22963448
- Hamdani et al. 2022, *Int J Ment Health Syst*: pmc.ncbi.nlm.nih.gov/articles/PMC9238062
- Cool Little Kids follow-ups: acamh.org (search "Cool Little Kids")

### Review checklist for any calm activity

- [ ] She would choose it with no pearls at stake: her hands drive it, and it is fun or funny within ten seconds (G1, G5).
- [ ] Finishing adds a permanent light to the cove; nothing is ever lost or dimmed (G3).
- [ ] Opened by the child; nothing in the app prompts or reminds her to use it (C4, C6).
- [ ] Finishes in under 3 minutes and can be left at any moment with no penalty (C3).
- [ ] Works from icons, color, and audio alone, and still works with speech unavailable.
- [ ] No clinical words, no scores, no history of bad days shown to the child (C5, C6).
- [ ] Does not promise that the feeling will go away, and is never offered in place of a brave step (C1).
- [ ] Pearls only for the first try of each brave step; none for any other calm activity, check-in, or worry (C7, C11, principle 10).
- [ ] Age split respected: no thought challenging and no worry time under 8 (C7, C8).

## Review checklist for any learn module

- [ ] The child produces answers (principle 1).
- [ ] Item scheduling comes from `src/learning/`, not ad-hoc code (2, 3, 5).
- [ ] Errors show the correct answer with a model and are re-asked soon (4).
- [ ] New material is introduced with a model or strategy before being quizzed (6).
- [ ] No visible timer on unmastered items; no sibling comparison (7).
- [ ] Nothing moves or sounds between prompt and answer except the input itself (9).
- [ ] Pearls are granted for finishing the session, independent of score (10).
- [ ] Every trial is written to the trial log.
