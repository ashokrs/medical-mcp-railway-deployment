# Demo story 2: should a health plan pay for semaglutide?

**Video:** `demoVideos/MedEvidence-Demo-2-Semaglutide-Coverage-Decision.mp4` (about 8 minutes)

## The purpose

A health plan is deciding whether to widen coverage of semaglutide for obesity, one of the most expensive
decisions on its table. The medical director needs four answers: **how well it works, whether it prevents
heart attacks, what the risks are, and what is coming next**, and then a fifth: **can we trust the tool that
answered?** Normally a week of reading; here, five steps with every claim traceable.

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
| 0a | *(no key)* How much weight does semaglutide take off, and does it prevent heart attacks? | The key prompt appears instead of an answer. Explore sources: the raw semaglutide label (boxed warning in red, but no efficacy figures) and ten PubMed papers with no summary. | This is the week of reading. |
| 0b | *(comparison card)* | Without a key vs with a key, side by side. | "Same sources. Different job." |
| 1 | How much weight loss does semaglutide 2.4 mg produce in adults with obesity who do not have diabetes? | Meta-analyses of the STEP trials: about 15% body-weight loss over 68 weeks, roughly 12 points more than placebo. The citation opens the abstract with the figure highlighted. | Efficacy, quantified and sourced. |
| 2 | Does semaglutide reduce heart attacks, strokes and cardiovascular death in people with obesity but no diabetes? | The SELECT trial (17,604 people with established heart disease): about 20% fewer major cardiovascular events; FDA-approved for this use. No outcome evidence yet for people without heart disease. | Moves it from a lifestyle drug to a cardiovascular one for the right patients: it changes who should be covered. |
| 3 | What safety signals and warnings have been reported for semaglutide? | FDA label: boxed warning on thyroid C-cell tumours (rodents), pancreatitis, gallbladder disease, GI reactions. Newer signals such as NAION flagged as observational. | Separates label warnings from spontaneous reports, so a signal is not mistaken for proof. |
| 4 | What clinical trials have tested semaglutide for Alzheimer's disease, and what did they find? | The phase 3 evoke and evoke+ trials (3,808 people): neither slowed clinical decline. | What is coming, and how solid it is, before it reaches the budget. |
| 5 | (the Report card) | 30 test questions written in advance; MedEvidence vs the same Claude model with no tools, scored by a judge. Cited claims checked, zero made-up citations; Claude alone has nothing traceable. | Quality is measured on every change, not assumed. |

## The summary (closing card)

- Efficacy: about 15% weight loss, roughly 12 points more than placebo.
- Hard outcomes: about 20% fewer major heart events (SELECT), in people with heart disease.
- Risks: thyroid boxed warning, pancreatitis, gallbladder, GI effects.
- Pipeline: the Alzheimer's trials did not slow decline, so no hype in the forecast.
- Every claim cited and checked, and the system itself is tested.

**A week of reading, in a few minutes, with receipts.**
