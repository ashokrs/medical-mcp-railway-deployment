/**
 * The trust layer. A second model reads each cited claim next to the passages it cites and
 * says whether they support it. Code then checks that every quoted excerpt really appears in
 * the passage, rates the evidence behind the answer, and turns both into one confidence line.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { addUsage, config, emptyUsage, type TokenUsage } from "./config.js";
import { extractClaims, plain, type Claim } from "./claims.js";
import { VERIFY_SYSTEM_PROMPT } from "./prompts.js";
import type { EvidenceTier, SourceRecord, SourceRegistry } from "./registry.js";

export type Verdict = "supported" | "partial" | "unsupported" | "unchecked";

export interface ClaimCheck extends Claim {
  verdict: Verdict;
  sourceId: string;
  quote: string;
  /** The quote was found word for word in the cited passage. */
  quoteFound: boolean;
  note: string;
  /** Cited ids that were never retrieved: a made-up citation. */
  unknownIds: string[];
}

export type Confidence = "high" | "moderate" | "low";

export interface Verification {
  claims: ClaimCheck[];
  counts: Record<Verdict, number>;
  /** 0..1: supported counts 1, partial 0.5. */
  supportRate: number;
  /** Count of cited sources per evidence tier. */
  tiers: Record<EvidenceTier, number>;
  confidence: Confidence;
  reasons: string[];
  model: string;
  usage: TokenUsage;
  ms: number;
  error?: string;
}

const VerdictSchema = z.object({
  verdicts: z.array(
    z.object({
      claim: z.number().int(),
      verdict: z.enum(["supported", "partial", "unsupported"]),
      source_id: z.string(),
      quote: z.string(),
      note: z.string(),
    }),
  ),
});

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, "-")
    .replace(/…|\.\.\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function quoteIn(quote: string, passage: string): boolean {
  const q = normalize(quote);
  if (q.length < 8) return false;
  const p = normalize(passage);
  if (p.includes(q)) return true;
  // Allow an excerpt that skips words with "...": every piece must appear, in order.
  const pieces = normalize(quote.replace(/\.\.\.|…/g, "|")).split("|").map((x) => x.trim()).filter((x) => x.length > 3);
  let from = 0;
  for (const piece of pieces) {
    const at = p.indexOf(piece, from);
    if (at < 0) return false;
    from = at + piece.length;
  }
  return pieces.length > 1;
}

function buildPrompt(claims: Claim[], registry: SourceRegistry): string {
  const ids = [...new Set(claims.flatMap((c) => c.ids))];
  const sources = ids
    .map((id) => registry.get(id))
    .filter((s): s is SourceRecord => Boolean(s))
    .map((s) => `<source id="${s.id}" title="${s.title.replace(/"/g, "'")}">\n${s.passage}\n</source>`)
    .join("\n\n");
  const list = claims.map((c) => `${c.n}. ${plain(c.text)}  (cites: ${c.ids.join(", ")})`).join("\n");
  return `<sources>\n${sources}\n</sources>\n\n<claims>\n${list}\n</claims>\n\nReturn one verdict per claim, using the claim numbers.`;
}

function summarize(claims: ClaimCheck[], cited: SourceRecord[]): Pick<Verification, "counts" | "supportRate" | "tiers" | "confidence" | "reasons"> {
  const counts: Record<Verdict, number> = { supported: 0, partial: 0, unsupported: 0, unchecked: 0 };
  for (const c of claims) counts[c.verdict]++;
  const checked = counts.supported + counts.partial + counts.unsupported;
  const supportRate = checked ? (counts.supported + counts.partial * 0.5) / checked : 0;
  const tiers: Record<EvidenceTier, number> = { A: 0, B: 0, C: 0, D: 0, "-": 0 };
  for (const s of cited) tiers[s.evidence.tier]++;
  const strong = tiers.A + tiers.B;
  const made = claims.reduce((n, c) => n + c.unknownIds.length, 0);

  const reasons: string[] = [];
  reasons.push(`${counts.supported} of ${checked} cited claims fully supported${counts.partial ? `, ${counts.partial} partly` : ""}${counts.unsupported ? `, ${counts.unsupported} not supported` : ""}.`);
  reasons.push(strong ? `${strong} high-quality source${strong > 1 ? "s" : ""} (guideline, review, label or randomized trial).` : "No guideline, review, label or randomized trial among the cited sources.");
  if (made) reasons.push(`${made} citation${made > 1 ? "s" : ""} pointed at a source that was never retrieved.`);

  let confidence: Confidence = "low";
  if (checked && supportRate >= 0.9 && strong >= 1 && !made && counts.unsupported === 0) confidence = "high";
  else if (checked && supportRate >= 0.7 && !made) confidence = "moderate";
  return { counts, supportRate, tiers, confidence, reasons };
}

export async function verifyAnswer(
  client: Anthropic,
  answer: string,
  registry: SourceRegistry,
  signal?: AbortSignal,
): Promise<Verification> {
  const started = Date.now();
  const usage = emptyUsage();
  const claims = extractClaims(answer);
  const cited = [...new Set(claims.flatMap((c) => c.ids))]
    .map((id) => registry.get(id))
    .filter((s): s is SourceRecord => Boolean(s));

  const base: ClaimCheck[] = claims.map((c) => ({
    ...c,
    verdict: "unchecked",
    sourceId: "",
    quote: "",
    quoteFound: false,
    note: "",
    unknownIds: c.ids.filter((id) => !registry.get(id)),
  }));

  const finish = (checks: ClaimCheck[], error?: string): Verification => ({
    claims: checks,
    ...summarize(checks, cited),
    model: config.verifyModel,
    usage,
    ms: Date.now() - started,
    ...(error ? { error } : {}),
  });

  if (!claims.length) return finish(base, "The answer has no cited claims to check.");

  try {
    const response = await client.beta.messages.parse(
      {
        model: config.verifyModel,
        max_tokens: 16000,
        system: VERIFY_SYSTEM_PROMPT,
        output_config: { effort: config.verifyEffort, format: betaZodOutputFormat(VerdictSchema) },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        messages: [{ role: "user", content: buildPrompt(claims, registry) }],
      },
      { signal },
    );
    addUsage(usage, response.usage);
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return finish(base, response.stop_reason === "refusal" ? "The checker declined to review this answer." : "The checker returned no readable result.");
    }
    const byClaim = new Map(response.parsed_output.verdicts.map((v) => [v.claim, v]));
    const checks = base.map((c): ClaimCheck => {
      const v = byClaim.get(c.n);
      if (!v) return c;
      const source = registry.get(v.source_id) || registry.get(c.ids[0]!);
      const quoteFound = Boolean(v.quote && source && quoteIn(v.quote, source.passage));
      // A "supported" verdict whose quote cannot be found in the passage is downgraded: trust the text, not the checker.
      const verdict: Verdict = v.verdict === "supported" && v.quote && !quoteFound ? "partial" : v.verdict;
      return {
        ...c,
        verdict: c.unknownIds.length === c.ids.length ? "unsupported" : verdict,
        sourceId: source?.id || "",
        quote: v.quote,
        quoteFound,
        note: c.unknownIds.length === c.ids.length ? "Cites a source that was never retrieved." : v.note,
      };
    });
    return finish(checks);
  } catch (err: any) {
    if (signal?.aborted) throw err;
    return finish(base, `Check could not run: ${err?.message || err}`);
  }
}
