/**
 * Splits an answer into claims: the sentences that carry citations. The UI uses the same rules
 * (copied in ui/src/lib/claims.ts), so each verdict lands on the sentence it belongs to.
 */
import { citedIds } from "./registry.js";

export interface Claim {
  n: number;
  /** The sentence exactly as written in the answer, citations included. */
  text: string;
  ids: string[];
}

/** Sentences of one paragraph or bullet. A sentence ends at ". " (after any citation) before a capital. */
export function sentences(line: string): string[] {
  return line
    .split(/(?<=[.!?](?:\s*\[S\d+(?:\s*[,;]\s*S\d+)*\])*)\s+(?=[A-Z(\[])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Text lines of the answer with Markdown list markers and headings removed. */
export function contentLines(markdown: string): string[] {
  return markdown
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.replace(/^([-*+]|\d+[.)])\s+/, ""));
}

export function extractClaims(markdown: string, limit = 30): Claim[] {
  const claims: Claim[] = [];
  for (const line of contentLines(markdown)) {
    for (const s of sentences(line)) {
      const ids = citedIds(s);
      if (ids.length && claims.length < limit) claims.push({ n: claims.length + 1, text: s, ids });
    }
  }
  return claims;
}

/** Plain text of a claim for the checker: no Markdown emphasis. */
export function plain(text: string): string {
  return text.replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
}
