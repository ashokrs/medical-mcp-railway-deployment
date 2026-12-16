import { BookOpen, ChartColumn, FlaskConical, Pill, ScrollText, Tags, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EvidenceTier, SourceKind, Verdict } from "./types";

export const KIND_ICON: Record<SourceKind, LucideIcon> = {
  article: BookOpen,
  label: Pill,
  safety: TriangleAlert,
  trial: FlaskConical,
  guideline: ScrollText,
  statistic: ChartColumn,
  nomenclature: Tags,
};

export const TOOL_ICON: Record<string, LucideIcon> = {
  search_literature: BookOpen,
  get_article: BookOpen,
  search_drug_labels: Pill,
  search_adverse_events: TriangleAlert,
  search_clinical_trials: FlaskConical,
  search_guidelines: ScrollText,
  get_health_statistics: ChartColumn,
  lookup_drug_names: Tags,
};

export const TIER: Record<EvidenceTier, { name: string; short: string; cls: string; bar: string }> = {
  A: { name: "Strongest", short: "A", cls: "bg-accent text-surface", bar: "bg-accent" },
  B: { name: "Strong", short: "B", cls: "bg-accent/75 text-surface", bar: "bg-accent/75" },
  C: { name: "Moderate", short: "C", cls: "bg-gold/80 text-ink", bar: "bg-gold/80" },
  D: { name: "Weak / signal", short: "D", cls: "bg-bad/75 text-surface", bar: "bg-bad/70" },
  "-": { name: "Context", short: "·", cls: "bg-sunken text-ink-2 ring-1 ring-line", bar: "bg-ink-3/40" },
};

export const VERDICT: Record<Verdict, { label: string; chip: string; text: string; soft: string }> = {
  supported: { label: "Supported", chip: "bg-ok text-surface", text: "text-ok", soft: "bg-ok-soft" },
  partial: { label: "Partly supported", chip: "bg-warn text-surface", text: "text-warn", soft: "bg-warn-soft" },
  unsupported: { label: "Not supported", chip: "bg-bad text-surface", text: "text-bad", soft: "bg-bad-soft" },
  unchecked: { label: "Not checked", chip: "bg-ink-3 text-surface", text: "text-ink-3", soft: "bg-sunken" },
};

export function shortModel(id: string): string {
  const m = id.match(/claude-(\w+)-(\d+)(?:-(\d+))?/);
  if (!m) return id;
  return `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ""}`;
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function seconds(ms: number): string {
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms / 1000)} s`;
}
