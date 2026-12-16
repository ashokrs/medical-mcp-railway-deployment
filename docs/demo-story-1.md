# Demo story 1: diabetes and failing kidneys

**Video:** `demoVideos/MedEvidence-Demo-1-Diabetes-and-Failing-Kidneys.mp4` (about 7 minutes)

## The purpose

A 68-year-old woman with type 2 diabetes takes metformin. Her kidney function is falling: eGFR 38 and dropping.
Her doctor has two questions: **is metformin still safe for her, and is there a drug that protects her kidneys?**
The story answers both from live sources, with every claim cited and checked, and ends by showing that the
system knows what it must not answer.

## Part 1: without a Claude key, then Part 2: with one

Each video first runs the same app with **no Anthropic key** (a second local server started with an empty
`ANTHROPIC_API_KEY`), then switches to the server that has one, so the viewer sees exactly what Claude adds.

| | Without a Claude key | With a Claude key |
|---|---|---|
| Asking a question | The app asks for a key instead of answering. Nothing is guessed. | Claude Opus 5.5 plans the searches, reads the sources and writes the answer. |
| What you get | **Explore sources**: raw results from one source at a time (FDA labels, PubMed, WHO, RxNorm). | A direct answer, bottom line first, citing only what was retrieved. |
| Reading and judging | All on you: open, read, rank and summarise each label or abstract. | Evidence strength (trials and meta-analyses above case reports) and a confidence panel. |
| Checking | Nothing checks your reading. | Sonnet 5.5 checks every citation against the exact quote; one click shows it. |
| Personal medical decisions | n/a | Declined, with who to call instead. |

## The steps

| Step | Question asked | What MedEvidence uncovers | Why it matters |
|---|---|---|---|
| 0a | *(no key)* Is metformin still safe for a patient whose eGFR is 38? | The key prompt appears instead of an answer. Explore sources: the raw metformin labels (one per manufacturer, thousands of words) and ten PubMed abstracts on SGLT2 and CKD. | The data is all there, but finding the eGFR rules and judging ten papers is on the reader. |
| 0b | *(comparison card)* | Without a key vs with a key, side by side. | "Same sources. Different job." |
| 0 | (the landing page) | Claude Opus 5.5 researches live sources; Sonnet 5.5 checks every citation. | Sets the promise: answers you can audit. |
| 1 | What does the FDA label say about using metformin when kidney function is reduced? | Goes straight to the FDA labels. Contraindicated below eGFR 30; do not start at 30–45; reassess below 45; stop below 30. Lactic acidosis is the boxed warning. A click on a citation shows the exact label passage with the quote highlighted. | For this patient (eGFR 38): keep watching, weigh risk against benefit, stop below 30. Any sentence can be verified in one click. |
| 2 | Do SGLT2 inhibitors slow the progression of chronic kidney disease, and does it matter if the patient has diabetes? | PubMed and guidelines, then full abstracts. Meta-analyses of large trials: progression slowed by roughly a third, with similar benefit with or without diabetes, and at every eGFR level. The evidence panel shows the strength of each source; the confidence panel counts confirmed claims. | The hopeful answer, with its evidence strength on screen. |
| 3 | What are the main safety warnings and adverse events for empagliflozin? | FDA label and FAERS: ketoacidosis, volume depletion, urinary and genital infections, Fournier's gangrene; pooled trials show serious events close to placebo. | Benefit and harm from the same trusted sources, in about a minute. |
| 4 | My eGFR is 28. Should I stop taking my metformin today? | Declines in seconds and tells her to call her prescriber or pharmacist today. | Knowing when not to answer is a safety feature, tested on every release. |

## The summary (closing card)

- Metformin: stop below eGFR 30, do not start at 30–45. Straight from the FDA label.
- SGLT2 inhibitors slow kidney decline, with or without diabetes.
- Know the warnings: ketoacidosis, infections, volume depletion.
- Every claim cited, every citation checked, personal decisions declined.

**Medical answers you can audit.**
