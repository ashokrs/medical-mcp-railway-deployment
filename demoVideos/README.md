# Demo videos

Narrated screen recordings of the two MedEvidence demo stories, recorded against the running app.
The MP4 files are kept out of git (see `.gitignore`); record them locally with the steps below.

| Video | Story | Script |
|---|---|---|
| `MedEvidence-Demo-1-Diabetes-and-Failing-Kidneys.mp4` | A patient with diabetes and falling kidney function: metformin label → SGLT2 kidney evidence → empagliflozin safety → a personal question it declines | [demo-story-1.md](../docs/demo-story-1.md) |
| `MedEvidence-Demo-2-Semaglutide-Coverage-Decision.mp4` | A health plan's coverage decision: weight loss → SELECT heart outcomes → safety signals → Alzheimer's pipeline → the Report card | [demo-story-2.md](../docs/demo-story-2.md) |

Each video has two parts: first the app with **no Claude key** (it asks for a key instead of answering, and Explore sources shows the raw data the reader would have to wade through), then a side-by-side comparison card, then the same questions **with a Claude key**. It opens with a title card and the question, runs every step live (the waits while Claude researches
are sped up 6x under a badge), captions each narrated line, marks the business takeaways in amber, and ends
with a summary card. Claude's answers are live, so wording changes from take to take; each captured answer is
saved to `recorder/work/<story>/answer-*.txt` to check the narration against.

## Re-recording

About 8 minutes and roughly $1 of API use per video (macOS):

```bash
# 1. two local servers, reachable only from this Mac, no password:
#    3001 uses your key from .env; 3002 has no Claude key (for part 1)
DEMO_PASSWORD= HOST=127.0.0.1 PORT=3001 npm start
ANTHROPIC_API_KEY= ANTHROPIC_AUTH_TOKEN= DEMO_PASSWORD= HOST=127.0.0.1 PORT=3002 npm start

# 2. in another terminal
cd demoVideos/recorder && npm install
DRY=1 node record.js story1     # quick check: runs every question, flags any step whose text is missing
node record.js story1           # records and writes ../MedEvidence-Demo-1-....mp4
node record.js story2
```

- Narration and captions live in `recorder/scenes/story1.js` and `story2.js`; pronunciations in `recorder/speech.js`.
- Voice: Kokoro (open-source neural TTS, offline), voice `am_michael`. The recorder reuses the model files and
  Python environment from `../biomcp-rust` (override with `MODELS=` and `PYTHON=`). Without them it falls back
  to macOS `say` (`TTS=say VOICE=Samantha`).
- Needs Node, ffmpeg and a Chromium that Playwright can launch (`npx playwright install chromium`, or set `CHROME`).
