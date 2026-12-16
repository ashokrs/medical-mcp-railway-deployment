/**
 * MedEvidence settings. Every value can be changed in .env (locally) or in the host's
 * environment settings (Vercel), so the models and budgets are never hard-wired.
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

function effort(name: string, fallback: Effort): Effort {
  const raw = (process.env[name] || "").toLowerCase();
  return (["low", "medium", "high", "xhigh", "max"] as const).includes(raw as Effort)
    ? (raw as Effort)
    : fallback;
}

export const config = {
  /** Writes the answer: plans the research, calls the source tools, cites every claim. */
  answerModel: process.env["MEDEVIDENCE_ANSWER_MODEL"] || "claude-opus-5-5",
  answerEffort: effort("MEDEVIDENCE_ANSWER_EFFORT", "high"),
  /** Checks each cited claim against the passage it cites. A second, independent model. */
  verifyModel: process.env["MEDEVIDENCE_VERIFY_MODEL"] || "claude-sonnet-5-5",
  verifyEffort: effort("MEDEVIDENCE_VERIFY_EFFORT", "medium"),
  /** Hard limits for one question, so a demo can never run away with time or money. */
  maxToolCalls: num("MEDEVIDENCE_MAX_TOOL_CALLS", 8),
  deadlineMs: num("MEDEVIDENCE_DEADLINE_SECONDS", 90) * 1000,
  maxTurns: 10,
  toolTimeoutMs: 25_000,
  maxQuestionChars: 1000,
  /** Questions per client address per hour on the server's own key. */
  asksPerHour: num("MEDEVIDENCE_ASKS_PER_HOUR", 30),
};

/** US dollars per million tokens: [input, output, cache read]. Used for the cost line in the UI. */
const PRICES: Record<string, [number, number, number]> = {
  "claude-fable-5-2": [8, 40, 0.2],
  "claude-opus-5-5": [4, 20, 0.2],
  "claude-opus-5": [5, 25, 0.5],
  "claude-opus-4-8": [5, 25, 0.5],
  "claude-sonnet-5-5": [2, 10, 0.1],
  "claude-sonnet-5": [2, 10, 0.2],
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
};

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export function emptyUsage(): TokenUsage {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
}

export function addUsage(total: TokenUsage, usage: any): void {
  if (!usage) return;
  total.input += usage.input_tokens || 0;
  total.output += usage.output_tokens || 0;
  total.cacheRead += usage.cache_read_input_tokens || 0;
  total.cacheWrite += usage.cache_creation_input_tokens || 0;
}

export function costUsd(model: string, usage: TokenUsage): number {
  const [inp, out, read] = PRICES[model] || PRICES["claude-opus-5-5"]!;
  const dollars =
    ((usage.input + usage.cacheWrite * 1.25) * inp + usage.output * out + usage.cacheRead * read) /
    1_000_000;
  return Math.round(dollars * 10_000) / 10_000;
}
