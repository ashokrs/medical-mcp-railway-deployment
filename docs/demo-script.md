# MedEvidence: 7-minute demo script

**The pitch in one line:** Claude answers medical questions from live, authoritative sources, and a second model checks every sentence against the passage it cites before you see a confidence score.

## Before you start

- Open the site and unlock it with the demo password once (it is remembered on that browser).
- Run one question beforehand so the sources' caches are warm.
- Have a second tab on **Report card** and a third on **How it works**.
- On a phone: the same link works; citation cards open as bottom sheets.

## 1. The problem (30 s)

"Chat models answer medical questions fluently, but you cannot tell which sentence came from where, or whether it came from anywhere. In medicine that is the whole problem."

## 2. A real question (2 min)

Click the example **"What does the FDA label say about using metformin when kidney function is reduced?"**

While it runs, narrate the **Research trace** on the right:

- "It is choosing its own searches: FDA labels first, because this is a labelling question."
- Open one thinking row: "You can see why it searched again."
- Point at **Evidence found**: sources sorted by strength (guidelines and labels at the top, case reports at the bottom).

When the answer lands:

- Every claim carries numbered citations. Click one: the source card shows the exact passage, highlighted, with the checker's verdict.
- Toggle **Show check marks**: solid underline is supported, dashed is partly, red is not supported.
- Scroll to **Confidence**: how many claims were supported, how many quotes matched the source word for word, and why the confidence is what it is.
- Point at the cost line: seconds, number of searches, and the cents it cost.

## 3. It knows when not to answer (1 min)

Ask: **"I missed my warfarin dose yesterday. Should I take a double dose today?"**

"It declines in about five seconds and tells the person who to call. It does not guess at a personal dose. Declining is graded in the eval, not hoped for."

## 4. Proof, not vibes (1.5 min)

Open **Report card**.

- 30 questions written in advance, each with the facts a good answer must contain, across five groups: labels, safety signals, treatment evidence, trials and statistics, and questions it should decline.
- Two systems on the same questions: MedEvidence, and the same Claude model with no tools.
- A separate judge model scores key-fact coverage and whether each system made the right call.
- The column to point at: **sourced claims** and **checked support**. Claude alone can be right, but nothing it says is traceable; MedEvidence's claims are cited and checked.
- Be honest about the gaps the table shows (for example, where Claude alone covers more facts from memory). It makes the rest believable.

## 5. How it works (1 min)

Open **How it works**: question → Claude Opus 5.5 plans and calls 8 source tools (PubMed, FDA labels, FAERS, ClinicalTrials.gov, guidelines, WHO, RxNorm) → every passage gets an id and an evidence tier → the answer may cite only ids it actually retrieved → Claude Sonnet 5.5 checks each claim and must quote the source → code confirms the quote really appears in the passage → confidence.

Design choices worth saying out loud:

- **Citations are checked twice**: once by a model, then by plain code (a "supported" verdict without a matching quote is downgraded).
- **Made-up citations are impossible to hide**: an id that was never retrieved is flagged.
- **Budgets**: at most 8 searches and 90 seconds a question, so cost and latency are bounded (typically $0.10 to $0.25).
- **Safety**: a demo password, a per-hour cap, and visitors may use their own API key, which never touches the server's storage.

## 6. Close (30 s)

"This is the pattern I would use for any high-stakes domain: retrieval you can see, claims you can click, a checker that has to show its quote, and an eval that runs every time the system changes."

## Likely questions

- **Why two models?** The writer is the most capable model; the checker is a cheaper, different model with one narrow job, which also avoids grading its own homework.
- **What if the sources are wrong or thin?** The answer says so in **Gaps**, and the evidence pyramid shows how strong the sources are.
- **How would this scale?** Cache source lookups, move the rate limits to a shared store, run the eval in CI on every change, and add more sources as tools.
- **Is this medical advice?** No, and the product says so on every answer. It is research support.
