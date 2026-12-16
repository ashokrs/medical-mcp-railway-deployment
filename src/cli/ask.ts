/**
 * Ask MedEvidence from the terminal, using the key in .env:
 *   npm run ask -- "Does metformin lower cardiovascular events in type 2 diabetes?"
 * Add --json to print every event as one JSON line.
 */
import "dotenv/config";
import { ask, type AskEvent } from "../agent/engine.js";

const args = process.argv.slice(2);
const json = args.includes("--json");
const question = args.filter((a) => a !== "--json").join(" ").trim();
if (!question) {
  console.error('Usage: npm run ask -- "your question" [--json]');
  process.exit(1);
}

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
let inThinking = false;

function show(e: AskEvent) {
  if (json) return console.log(JSON.stringify(e));
  switch (e.type) {
    case "thinking":
      if (!inThinking) process.stdout.write(dim("\n[thinking] "));
      inThinking = true;
      process.stdout.write(dim(e.text));
      return;
    case "tool_call":
      inThinking = false;
      return console.log(`\n→ ${e.label}`);
    case "tool_result":
      return console.log(`  ${e.ok ? "✓" : "✕"} ${e.sources.length} sources in ${e.ms} ms${e.error ? ` (${e.error})` : ""} ${e.sources.map((s) => s.id).join(" ")}`);
    case "status":
      inThinking = false;
      return console.log(dim(`\n… ${e.message}`));
    case "answer":
      return console.log(`\n\n${"=".repeat(70)}\n${e.markdown}\n${"=".repeat(70)}`);
    case "verification": {
      const v = e.result;
      console.log(`\nCheck by ${v.model}: confidence ${v.confidence.toUpperCase()} · ${v.reasons.join(" ")}${v.error ? ` (${v.error})` : ""}`);
      for (const c of v.claims) console.log(`  [${c.verdict}${c.quoteFound ? ", quote found" : ""}] ${c.text.slice(0, 110)}`);
      return;
    }
    case "done":
      return console.log(dim(`\n${(e.stats.ms / 1000).toFixed(1)} s · ${e.stats.toolCalls} tool calls · ${e.stats.sources} sources · ${e.stats.tokens.input}+${e.stats.tokens.output} tokens · $${e.stats.costUsd.toFixed(3)}`));
    case "error":
      return console.error(`\nError: ${e.message}`);
    default:
      return;
  }
}

await ask(question, show);
