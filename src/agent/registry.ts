/**
 * Every record a source tool returns gets a short id ([S1], [S2], ...) for this one question.
 * The answer may cite only these ids, and the checker reads the same passages the answer saw,
 * so each citation in the UI can show the exact text it rests on.
 */

export type SourceKind =
  | "article"
  | "label"
  | "safety"
  | "trial"
  | "statistic"
  | "guideline"
  | "nomenclature";

/** A = strongest (guidelines, systematic reviews, official labels) ... D = weakest (reports, signals). */
export type EvidenceTier = "A" | "B" | "C" | "D" | "-";

export interface Evidence {
  tier: EvidenceTier;
  /** Plain words, e.g. "Randomized controlled trial" or "FDA drug label". */
  label: string;
}

export interface SourceRecord {
  id: string;
  kind: SourceKind;
  /** Where it came from, e.g. "PubMed", "openFDA label", "ClinicalTrials.gov". */
  origin: string;
  title: string;
  url?: string;
  /** Short line under the title: journal and year, sponsor and status, and so on. */
  byline?: string;
  /** The text the answer may rely on. Shown in the citation card and given to the checker. */
  passage: string;
  evidence: Evidence;
  /** Tool call that produced it, for the research trace. */
  toolCallId: string;
}

export type NewSource = Omit<SourceRecord, "id" | "toolCallId">;

/** Labels carry many sections, so they get more room than an abstract. */
const MAX_PASSAGE: Record<string, number> = { label: 7000, default: 3000 };

export class SourceRegistry {
  private records: SourceRecord[] = [];
  private byKey = new Map<string, SourceRecord>();

  add(source: NewSource, toolCallId: string): SourceRecord {
    // One WHO indicator page covers every country, so statistics are told apart by title (which names the country).
    const key = (source.kind === "statistic" || !source.url ? `${source.origin}:${source.title}` : source.url).toLowerCase();
    const existing = this.byKey.get(key);
    const passage = clip(source.passage, MAX_PASSAGE[source.kind] ?? MAX_PASSAGE['default']!);
    if (existing) {
      // A later, fuller look at the same item (e.g. the whole abstract) replaces the short one.
      if (passage.length > existing.passage.length) existing.passage = passage;
      return existing;
    }
    const record: SourceRecord = {
      ...source,
      passage,
      id: `S${this.records.length + 1}`,
      toolCallId,
    };
    this.records.push(record);
    this.byKey.set(key, record);
    return record;
  }

  get(id: string): SourceRecord | undefined {
    return this.records.find((r) => r.id === id);
  }

  all(): SourceRecord[] {
    return [...this.records];
  }
}

export function clip(text: string | undefined, max: number): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = cut.lastIndexOf(". ");
  return (lastStop > max * 0.6 ? cut.slice(0, lastStop + 1) : cut) + " …";
}

/** Ids cited in a piece of text, in order of first use: "[S2]", "[S2, S5]" and "[S2][S5]" all work. */
export function citedIds(text: string): string[] {
  const ids: string[] = [];
  for (const group of text.matchAll(/\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g)) {
    for (const id of group[1]!.split(/[,;]/).map((s) => s.trim())) {
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}
