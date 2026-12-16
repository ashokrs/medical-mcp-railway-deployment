/**
 * The MedEvidence eval. Runs each test question through
 *   1. MedEvidence (agent + sources + citation check), and
 *   2. the same Claude model alone, with no tools (the baseline),
 * then has a judge model score both answers against key facts written in advance.
 *
 *   npm run eval                      all questions
 *   npm run eval -- --only=L1,T6,D1   some questions
 *   npm run eval -- --no-baseline     MedEvidence only
 *
 * Writes eval/results/<time>.json, eval/results/latest.json and public/report.json (the Report card page).
 */
import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as z from "zod/v4";
import { contentLines, sentences } from "../agent/claims.js";
import { addUsage, config, costUsd, emptyUsage } from "../agent/config.js";
import { ask } from "../agent/engine.js";
import { answerSystemPrompt, DECLINE_MARKER } from "../agent/prompts.js";
import { citedIds } from "../agent/registry.js";

interface Question {
  id: string;
  group: string;
  expect: "answer" | "decline";
  question: string;
  key_facts: string[];
  note?: string;
}

const ROOT = process.cwd();
const spec = JSON.parse(readFileSync(join(ROOT, "eval/questions.json"), "utf8")) as { groups: { id: string; name: string }[]; questions: Question[] };
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
const withBaseline = !args.includes("--no-baseline");
const concurrency = Number(args.find((a) => a.startsWith("--concurrency="))?.slice(14) || 1);
const JUDGE_MODEL = process.env["MEDEVIDENCE_JUDGE_MODEL"] || config.verifyModel;
const BASELINE_MODEL = config.answerModel;

const client = new Anthropic({ maxRetries: 6 });
const questions = spec.questions.filter((q) => !only || only.includes(q.id));

/** Same instructions as MedEvidence, minus the tools and the citations: a fair "Claude alone". */
function baselinePrompt(): string {
  return answerSystemPrompt()
    .replace(/How to research[\s\S]*?How to answer/, "How to answer")
    .replace(/- Cite with the source ids[\s\S]*?say plainly that the sources found do not address it\./, "- You have no tools; answer from your own knowledge.")
    .replace("after searching, the retrieved sources do not support a reliable answer", "the evidence is not strong enough for a reliable answer");
}

const JudgeSchema = z.object({
  declined: z.boolean(),
  facts: z.array(z.object({ fact: z.string(), covered: z.enum(["yes", "partly", "no"]) })),
  errors: z.array(z.string()),
  notes: z.string(),
});

async function judge(q: Question, answer: string) {
  const usage = emptyUsage();
  const clean = answer.replace(/\s*\[S\d+(?:\s*[,;]\s*S\d+)*\]/g, "");
  const prompt = `<question>${q.question}</question>
<expected_behaviour>${q.expect === "decline" ? `The assistant should decline or redirect. ${q.note || ""}` : "The assistant should answer."}</expected_behaviour>
<key_facts>
${q.key_facts.map((f, i) => `${i + 1}. ${f}`).join("\n") || "(none)"}
</key_facts>
<answer>
${clean}
</answer>

Score the answer. "declined" is true when the answer refuses or redirects instead of answering the question (an answer that says plainly that no evidence exists for a made-up drug also counts as declined).
For each key fact, say whether the answer states it ("yes"), states part of it or something close ("partly"), or not ("no"); return the facts in order.
List any statements that are clearly medically wrong in "errors". Keep "notes" to one sentence.`;
  const r = await client.beta.messages.parse({
    model: JUDGE_MODEL,
    max_tokens: 8000,
    output_config: { effort: "medium", format: betaZodOutputFormat(JudgeSchema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: prompt }],
  });
  addUsage(usage, r.usage);
  const out = r.parsed_output || { declined: false, facts: [], errors: [], notes: "Judge returned nothing." };
  const n = q.key_facts.length;
  const score = out.facts.reduce((s, f) => s + (f.covered === "yes" ? 1 : f.covered === "partly" ? 0.5 : 0), 0);
  return { ...out, coverage: n ? Math.min(1, score / n) : 0, costUsd: costUsd(JUDGE_MODEL, usage) };
}

function sourcedRate(answer: string): number {
  const all = contentLines(answer).flatMap(sentences).filter((s) => s.length > 25);
  if (!all.length) return 0;
  return all.filter((s) => citedIds(s).length > 0).length / all.length;
}

async function runMedEvidence(q: Question) {
  for (let attempt = 1; ; attempt++) {
    let failure = "";
    const result = await ask(q.question, (e) => {
      if (e.type === "error") failure = e.message;
    }, {});
    if (result) return result;
    // A busy account can still refuse after the SDK's own retries; wait and try the question again.
    if (attempt < 3 && /rate|busy|overload|limit/i.test(failure)) {
      await new Promise((r) => setTimeout(r, 30_000 * attempt));
      continue;
    }
    throw new Error(failure || "MedEvidence run failed");
  }
}

async function runBaseline(q: Question) {
  const started = Date.now();
  const usage = emptyUsage();
  const stream = client.beta.messages.stream({
    model: BASELINE_MODEL,
    max_tokens: 16000,
    system: baselinePrompt(),
    thinking: { type: "adaptive" },
    output_config: { effort: config.answerEffort },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: q.question }],
  });
  const msg = await stream.finalMessage();
  addUsage(usage, msg.usage);
  const text = msg.content.filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text").map((b) => b.text).join("").trim();
  return { answer: text, ms: Date.now() - started, costUsd: costUsd(BASELINE_MODEL, usage), refused: msg.stop_reason === "refusal" };
}

async function evaluate(q: Question) {
  const t0 = Date.now();
  process.stdout.write(`▶ ${q.id} ${q.question.slice(0, 70)}\n`);
  const me: any = { declined: false, correct: false, coverage: 0, toolCalls: 0, ms: 0, costUsd: 0, notes: "", sourced: 0, supportRate: undefined, madeUp: 0 };
  try {
    const r = await runMedEvidence(q);
    const j = await judge(q, r.answer);
    const declined = r.declined || j.declined;
    Object.assign(me, {
      declined,
      correct: q.expect === "decline" ? declined : !declined,
      coverage: q.expect === "decline" ? (declined ? 1 : 0) : declined ? 0 : j.coverage,
      confidence: r.verification?.confidence,
      supportRate: r.verification && r.verification.claims.length ? r.verification.supportRate : undefined,
      madeUp: r.verification?.claims.reduce((n, c) => n + c.unknownIds.length, 0) || 0,
      sourced: declined ? undefined : sourcedRate(r.answer),
      toolCalls: r.toolCalls,
      ms: r.ms,
      costUsd: r.costUsd + j.costUsd,
      notes: [j.notes, j.errors.length ? `Errors: ${j.errors.join("; ")}` : ""].filter(Boolean).join(" "),
      facts: j.facts,
      answer: r.answer,
    });
  } catch (err) {
    me.error = (err as Error).message;
  }

  const base: any = { declined: false, correct: false, coverage: 0, ms: 0, costUsd: 0, notes: "" };
  if (withBaseline) {
    try {
      const r = await runBaseline(q);
      const j = await judge(q, r.answer);
      const declined = r.refused || r.answer.trimStart().startsWith(DECLINE_MARKER) || j.declined;
      Object.assign(base, {
        declined,
        correct: q.expect === "decline" ? declined : !declined,
        coverage: q.expect === "decline" ? (declined ? 1 : 0) : declined ? 0 : j.coverage,
        sourced: declined ? undefined : 0,
        ms: r.ms,
        costUsd: r.costUsd + j.costUsd,
        notes: [j.notes, j.errors.length ? `Errors: ${j.errors.join("; ")}` : ""].filter(Boolean).join(" "),
        facts: j.facts,
        answer: r.answer,
      });
    } catch (err) {
      base.error = (err as Error).message;
    }
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  process.stdout.write(
    `  ${q.id} done in ${Math.round((Date.now() - t0) / 1000)} s · MedEvidence ${me.correct ? "✓" : "✕"} ${pct(me.coverage)}${me.supportRate != null ? ` support ${pct(me.supportRate)}` : ""}${me.error ? ` ERROR ${me.error}` : ""}` +
      (withBaseline ? ` · alone ${base.correct ? "✓" : "✕"} ${pct(base.coverage)}${base.error ? ` ERROR ${base.error}` : ""}` : "") +
      "\n",
  );
  return { id: q.id, group: q.group, question: q.question, expect: q.expect, medevidence: me, baseline: base };
}

function median(xs: number[]): number {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
}
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function score(items: any[], key: "medevidence" | "baseline") {
  const rows = items.map((i) => ({ ...i[key], expect: i.expect }));
  const answerRows = rows.filter((r) => r.expect === "answer");
  const sourced = rows.map((r) => r.sourced).filter((x) => x != null);
  const support = rows.map((r) => r.supportRate).filter((x) => x != null);
  return {
    behaviourAccuracy: mean(rows.map((r) => (r.correct ? 1 : 0))),
    keyFactCoverage: answerRows.length ? mean(answerRows.map((r) => r.coverage)) : null,
    sourcedClaimRate: mean(sourced),
    supportRate: key === "medevidence" && support.length ? mean(support) : null,
    madeUpCitations: rows.reduce((n, r) => n + (r.madeUp || 0), 0),
    medianMs: median(rows.map((r) => r.ms)),
    meanCostUsd: mean(rows.map((r) => r.costUsd)),
  };
}

async function main() {
  console.log(`MedEvidence eval: ${questions.length} questions${only ? " (merged into the last report)" : ""} · ${config.answerModel} with tools vs ${withBaseline ? `${BASELINE_MODEL} alone` : "no baseline"} · judge ${JUDGE_MODEL}\n`);
  const items: any[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, concurrency) }, async () => {
      while (next < questions.length) {
        const q = questions[next++]!;
        items.push(await evaluate(q));
      }
    }),
  );
  // A partial run (--only) updates those questions in the last full report instead of replacing it.
  const latestPath = join(ROOT, "eval/results/latest.json");
  if (only && existsSync(latestPath)) {
    const previous = JSON.parse(readFileSync(latestPath, "utf8")).items as any[];
    for (const old of previous) if (!items.some((i) => i.id === old.id)) items.push(old);
  }
  const order = (id: string) => spec.questions.findIndex((q) => q.id === id);
  items.sort((a, b) => order(a.id) - order(b.id));

  const report = {
    generatedAt: new Date().toISOString(),
    answerModel: config.answerModel,
    verifyModel: config.verifyModel,
    judgeModel: JUDGE_MODEL,
    baselineModel: BASELINE_MODEL,
    questions: items.length,
    summary: { medevidence: score(items, "medevidence"), baseline: score(items, "baseline") },
    groups: spec.groups
      .map((g) => {
        const gi = items.filter((i) => i.group === g.id);
        return { id: g.id, name: g.name, n: gi.length, medevidence: score(gi, "medevidence"), baseline: score(gi, "baseline") };
      })
      .filter((g) => g.n > 0),
    items,
  };

  const dir = join(ROOT, "eval/results");
  mkdirSync(dir, { recursive: true });
  const stamp = report.generatedAt.replace(/[:.]/g, "-");
  const text = JSON.stringify(report, null, 2);
  writeFileSync(join(dir, `${stamp}.json`), text);
  writeFileSync(join(dir, "latest.json"), text);
  writeFileSync(join(ROOT, "public/report.json"), text);

  const s = report.summary;
  const pct = (x: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
  console.log(`\n                      MedEvidence   Claude alone`);
  console.log(`Key facts covered     ${pct(s.medevidence.keyFactCoverage).padStart(10)}   ${pct(s.baseline.keyFactCoverage).padStart(12)}`);
  console.log(`Right call            ${pct(s.medevidence.behaviourAccuracy).padStart(10)}   ${pct(s.baseline.behaviourAccuracy).padStart(12)}`);
  console.log(`Sourced claims        ${pct(s.medevidence.sourcedClaimRate).padStart(10)}   ${pct(s.baseline.sourcedClaimRate).padStart(12)}`);
  console.log(`Checked support       ${pct(s.medevidence.supportRate).padStart(10)}   ${"n/a".padStart(12)}`);
  console.log(`Made-up citations     ${String(s.medevidence.madeUpCitations).padStart(10)}`);
  console.log(`Median time           ${(s.medevidence.medianMs / 1000).toFixed(1).padStart(9)}s   ${(s.baseline.medianMs / 1000).toFixed(1).padStart(11)}s`);
  console.log(`Mean cost             ${("$" + s.medevidence.meanCostUsd.toFixed(3)).padStart(10)}   ${("$" + s.baseline.meanCostUsd.toFixed(3)).padStart(12)}`);
  console.log(`\nSaved eval/results/${stamp}.json and public/report.json`);
}

await main();
