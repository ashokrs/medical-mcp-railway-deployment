# Deploying MedEvidence to Vercel

MedEvidence runs on Vercel as one Express function (`src/server.ts`) plus the built page in `public/`, which Vercel serves from its CDN. The free Hobby plan is enough.

## One-time setup

1. Install the CLI (optional; the script falls back to `npx`):

   ```bash
   npm i -g vercel
   ```

2. Run the deploy script once. It opens a browser to sign you in and creates the project `medevidence`:

   ```bash
   ./deploy-2-vercel.sh --preview
   ```

3. Secrets: the script copies `ANTHROPIC_API_KEY` and `DEMO_PASSWORD` from your `.env` into Vercel (as sensitive variables) the first time, without printing them. To replace them later after editing `.env`, run `./deploy-2-vercel.sh --sync-env`. To add them by hand instead:

   ```bash
   vercel env add ANTHROPIC_API_KEY production --sensitive
   ```

   ```bash
   vercel env add DEMO_PASSWORD production --sensitive
   ```

   Optional settings, all with sensible defaults: `MEDEVIDENCE_ANSWER_MODEL` (claude-opus-5-5), `MEDEVIDENCE_VERIFY_MODEL` (claude-sonnet-5-5), `NCBI_API_KEY` (fewer PubMed rate limits).

## Deploying

```bash
./deploy-2-vercel.sh
```

The script builds locally first (to catch errors), deploys, and then checks the live site: health, page, that the server has its key, that the demo password is on, and one live FDA lookup.

## How it fits Vercel

- **Entry:** Vercel finds `src/server.ts`, which re-exports the app from `src/web/server.ts`. The app skips `app.listen` when `VERCEL` is set.
- **Static files:** `express.static()` is ignored on Vercel, so everything the browser loads lives in `public/` (the built page, `/classic/`, `report.json`).
- **Streaming:** answers stream as Server-Sent Events with `res.write`, which Vercel Functions support. Fluid compute allows up to 300 s; a question takes 20 to 90 s.
- **Secrets:** `.vercelignore` keeps `.env` out of the upload. The key stays on the server; visitors unlock with the demo password or paste their own key, which goes only to Anthropic.
- **Limits:** the wrong-password lockout and the 30-questions-an-hour cap are kept in memory per function instance. That is fine for a demo; a public launch would move them to a shared store.

## Updating the Report card

`npm run eval` runs the 30 test questions and writes `public/report.json`. Commit it and redeploy to update the Report card page.
