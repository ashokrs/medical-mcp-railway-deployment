// Mirrors src/agent (engine.ts, registry.ts, verify.ts). Keep the two in step.

export type EvidenceTier = "A" | "B" | "C" | "D" | "-";
export type SourceKind = "article" | "label" | "safety" | "trial" | "statistic" | "guideline" | "nomenclature";

export interface Source {
  id: string;
  kind: SourceKind;
  origin: string;
  title: string;
  url?: string;
  byline?: string;
  passage: string;
  evidence: { tier: EvidenceTier; label: string };
  toolCallId: string;
}

export type Verdict = "supported" | "partial" | "unsupported" | "unchecked";

export interface ClaimCheck {
  n: number;
  text: string;
  ids: string[];
  verdict: Verdict;
  sourceId: string;
  quote: string;
  quoteFound: boolean;
  note: string;
  unknownIds: string[];
}

export interface Verification {
  claims: ClaimCheck[];
  counts: Record<Verdict, number>;
  supportRate: number;
  tiers: Record<EvidenceTier, number>;
  confidence: "high" | "moderate" | "low";
  reasons: string[];
  model: string;
  ms: number;
  error?: string;
}

export interface Stats {
  ms: number;
  toolCalls: number;
  sources: number;
  answerModel: string;
  verifyModel: string;
  tokens: { input: number; output: number };
  costUsd: number;
}

export type AskEvent =
  | { type: "start"; question: string; model: string; verifyModel: string; budget: { toolCalls: number; seconds: number } }
  | { type: "status"; phase: "researching" | "writing" | "verifying"; message: string }
  | { type: "thinking"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown; label: string }
  | { type: "tool_result"; id: string; name: string; ok: boolean; ms: number; sources: Source[]; error?: string }
  | { type: "answer_delta"; text: string }
  | { type: "answer_reset" }
  | { type: "answer"; markdown: string; declined: boolean; declineReason?: string; truncated: boolean; citedIds: string[] }
  | { type: "verification"; result: Verification }
  | { type: "done"; stats: Stats }
  | { type: "error"; message: string; code?: string };

export interface ServerConfig {
  server_key: boolean;
  password_required: boolean;
  has_server_key: boolean;
  answer_model: string;
  verify_model: string;
  budget: { tool_calls: number; seconds: number };
}
