/**
 * The answer engine: one question in, a stream of events out.
 *
 *   plan + search (Claude calls the source tools, several at once)
 *   -> write the cited answer (streamed word by word)
 *   -> check every citation (trust layer)
 *   -> done (time, tool calls, tokens, cost)
 *
 * Hard limits on tool calls, turns and time keep every question inside a known budget.
 */
import Anthropic from "@anthropic-ai/sdk";
import { addUsage, config, costUsd, emptyUsage } from "./config.js";
import { answerSystemPrompt, DECLINE_MARKER } from "./prompts.js";
import { citedIds, type SourceRecord, SourceRegistry } from "./registry.js";
import { describeCall, runTool, TOOL_DEFS } from "./tools.js";
import { verifyAnswer, type Verification } from "./verify.js";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export type PublicSource = Omit<SourceRecord, "toolCallId"> & { toolCallId: string };

export type AskEvent =
  | { type: "start"; question: string; model: string; verifyModel: string; budget: { toolCalls: number; seconds: number } }
  | { type: "status"; phase: "researching" | "writing" | "verifying"; message: string }
  | { type: "thinking"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown; label: string }
  | { type: "tool_result"; id: string; name: string; ok: boolean; ms: number; sources: PublicSource[]; error?: string }
  | { type: "answer_delta"; text: string }
  /** The text streamed so far was a note between tool calls, not the answer: clear it. */
  | { type: "answer_reset" }
  | { type: "answer"; markdown: string; declined: boolean; declineReason?: string; truncated: boolean; citedIds: string[] }
  | { type: "verification"; result: Verification }
  | {
      type: "done";
      stats: {
        ms: number;
        toolCalls: number;
        sources: number;
        answerModel: string;
        verifyModel: string;
        tokens: { input: number; output: number };
        costUsd: number;
      };
    }
  | { type: "error"; message: string; code?: string };

export interface AskOptions {
  /** A visitor's own Anthropic key. When absent the server's key from the environment is used. */
  apiKey?: string;
  signal?: AbortSignal;
  /** Skip the trust layer (used by the eval baseline). */
  verify?: boolean;
}

export interface AskResult {
  answer: string;
  declined: boolean;
  sources: SourceRecord[];
  verification?: Verification;
  toolCalls: number;
  ms: number;
  costUsd: number;
}

function friendlyError(err: any): { message: string; code?: string } {
  if (err instanceof Anthropic.AuthenticationError) return { message: "Anthropic rejected the API key.", code: "auth" };
  if (err instanceof Anthropic.PermissionDeniedError) return { message: "This API key is not allowed to use that model.", code: "permission" };
  if (err instanceof Anthropic.RateLimitError) return { message: "Anthropic rate limit reached. Wait a moment and try again.", code: "rate_limit" };
  if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message))
    return { message: "The Anthropic account has no credits left.", code: "credits" };
  if (err instanceof Anthropic.APIError) return { message: `Anthropic API error ${err.status ?? ""}: ${err.message}`.trim(), code: "api" };
  if (err?.name === "AbortError" || err instanceof Anthropic.APIUserAbortError) return { message: "Stopped.", code: "aborted" };
  return { message: err?.message || String(err) };
}

export async function ask(question: string, emit: (e: AskEvent) => void, opts: AskOptions = {}): Promise<AskResult | undefined> {
  const started = Date.now();
  const deadline = started + config.deadlineMs;
  // Busy-account 429s and overloads are retried with backoff by the SDK.
  const client = new Anthropic({ maxRetries: 4, ...(opts.apiKey ? { apiKey: opts.apiKey } : {}) });
  const registry = new SourceRegistry();
  const answerUsage = emptyUsage();
  const messages: BetaMessageParam[] = [{ role: "user", content: question }];
  let toolCalls = 0;
  let answer = "";
  let truncated = false;

  emit({
    type: "start",
    question,
    model: config.answerModel,
    verifyModel: config.verifyModel,
    budget: { toolCalls: config.maxToolCalls, seconds: Math.round(config.deadlineMs / 1000) },
  });
  emit({ type: "status", phase: "researching", message: "Planning the research" });

  try {
    for (let turn = 0; turn < config.maxTurns; turn++) {
      const stream = client.beta.messages.stream(
        {
          model: config.answerModel,
          max_tokens: 32000,
          system: answerSystemPrompt(),
          tools: TOOL_DEFS,
          messages,
          thinking: { type: "adaptive", display: "summarized" },
          output_config: { effort: config.answerEffort },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
        },
        { signal: opts.signal },
      );

      let turnText = "";
      for await (const event of stream) {
        if (event.type !== "content_block_delta") continue;
        if (event.delta.type === "thinking_delta" && event.delta.thinking) {
          emit({ type: "thinking", text: event.delta.thinking });
        } else if (event.delta.type === "text_delta") {
          turnText += event.delta.text;
          emit({ type: "answer_delta", text: event.delta.text });
        }
      }
      const message = await stream.finalMessage();
      addUsage(answerUsage, message.usage);
      // Keep the whole assistant turn, thinking blocks included, exactly as returned.
      messages.push({ role: "assistant", content: message.content as any });

      if (message.stop_reason === "refusal") {
        answer = `${DECLINE_MARKER}\nThis question was declined by the model's safety checks. Try asking about published evidence rather than a specific case.`;
        break;
      }
      if (message.stop_reason === "pause_turn") continue;

      const calls = message.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
      if (calls.length === 0) {
        answer = message.content
          .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim();
        truncated = message.stop_reason === "max_tokens";
        break;
      }
      if (message.stop_reason === "max_tokens") throw new Error("The model ran out of room while calling a tool.");

      if (turnText) emit({ type: "answer_reset" });
      const outOfTime = Date.now() > deadline;
      const results: BetaToolResult[] = await Promise.all(
        calls.map(async (call): Promise<BetaToolResult> => {
          const label = describeCall(call.name, call.input);
          if (outOfTime || toolCalls >= config.maxToolCalls) {
            const why = outOfTime ? "The time budget is used up." : `The budget of ${config.maxToolCalls} tool calls is used up.`;
            return { type: "tool_result", tool_use_id: call.id, is_error: true, content: `${why} Write the answer now with the sources you already have, or decline if they are not enough.` };
          }
          toolCalls++;
          emit({ type: "tool_call", id: call.id, name: call.name, input: call.input, label });
          const t0 = Date.now();
          const remaining = Math.max(5_000, Math.min(config.toolTimeoutMs, deadline - Date.now()));
          const outcome = await runTool(call.name, call.input, call.id, registry, remaining);
          emit({
            type: "tool_result",
            id: call.id,
            name: call.name,
            ok: outcome.ok,
            ms: Date.now() - t0,
            sources: outcome.sources,
            ...(outcome.error ? { error: outcome.error } : {}),
          });
          return { type: "tool_result", tool_use_id: call.id, content: outcome.text, ...(outcome.ok ? {} : { is_error: true }) };
        }),
      );
      const done = toolCalls >= config.maxToolCalls || Date.now() > deadline;
      if (done) emit({ type: "status", phase: "writing", message: "Research budget reached; writing the answer" });
      else emit({ type: "status", phase: "researching", message: `Read ${registry.all().length} sources so far` });
      messages.push({ role: "user", content: results });
    }

    if (!answer) answer = `${DECLINE_MARKER}\nThe research did not finish within its budget, so there is no reliable answer.`;

    const declined = answer.trimStart().startsWith(DECLINE_MARKER);
    const declineReason = declined ? answer.trimStart().slice(DECLINE_MARKER.length).trim() : undefined;
    const ids = declined ? [] : citedIds(answer);
    emit({ type: "answer", markdown: answer, declined, truncated, citedIds: ids, ...(declineReason ? { declineReason } : {}) });

    let verification: Verification | undefined;
    if (!declined && opts.verify !== false) {
      emit({ type: "status", phase: "verifying", message: `Checking ${ids.length} cited sources against the answer` });
      verification = await verifyAnswer(client, answer, registry, opts.signal);
      emit({ type: "verification", result: verification });
    }

    const verifyCost = verification ? costUsd(verification.model, verification.usage) : 0;
    const total = costUsd(config.answerModel, answerUsage) + verifyCost;
    const ms = Date.now() - started;
    emit({
      type: "done",
      stats: {
        ms,
        toolCalls,
        sources: registry.all().length,
        answerModel: config.answerModel,
        verifyModel: config.verifyModel,
        tokens: {
          input: answerUsage.input + answerUsage.cacheRead + answerUsage.cacheWrite + (verification?.usage.input || 0),
          output: answerUsage.output + (verification?.usage.output || 0),
        },
        costUsd: Math.round(total * 10_000) / 10_000,
      },
    });
    return { answer, declined, sources: registry.all(), verification, toolCalls, ms, costUsd: total };
  } catch (err) {
    emit({ type: "error", ...friendlyError(err) });
    return undefined;
  }
}
