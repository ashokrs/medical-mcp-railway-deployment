// Same sentence rules as src/agent/claims.ts, so verdicts from the server land on the right sentence.

export function citedIds(text: string): string[] {
  const ids: string[] = [];
  for (const group of text.matchAll(/\[(S\d+(?:\s*[,;]\s*S\d+)*)\]/g)) {
    for (const id of group[1]!.split(/[,;]/).map((s) => s.trim())) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function sentences(line: string): string[] {
  return line
    .split(/(?<=[.!?](?:\s*\[S\d+(?:\s*[,;]\s*S\d+)*\])*)\s+(?=[A-Z(\[])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
