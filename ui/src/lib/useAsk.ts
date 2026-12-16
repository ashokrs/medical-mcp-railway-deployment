import { useCallback, useReducer, useRef } from "react";
import { askStream, AskError, type Credential } from "./api";
import type { AskEvent, Source, Stats, Verification } from "./types";

export type TraceItem =
  | { kind: "thinking"; text: string; at: number }
  | { kind: "tool"; id: string; name: string; label: string; state: "running" | "ok" | "fail"; ms?: number; sourceIds: string[]; error?: string; at: number };

export interface Run {
  question: string;
  status: "idle" | "running" | "done" | "error";
  phase: "researching" | "writing" | "verifying" | "done";
  phaseMessage: string;
  startedAt: number;
  endedAt?: number;
  models: { answer: string; verify: string };
  budget: { toolCalls: number; seconds: number };
  trace: TraceItem[];
  sources: Record<string, Source>;
  draft: string;
  answer?: string;
  declined: boolean;
  declineReason?: string;
  truncated: boolean;
  verification?: Verification;
  stats?: Stats;
  error?: { message: string; code?: string };
}

export const emptyRun: Run = {
  question: "",
  status: "idle",
  phase: "researching",
  phaseMessage: "",
  startedAt: 0,
  models: { answer: "", verify: "" },
  budget: { toolCalls: 8, seconds: 90 },
  trace: [],
  sources: {},
  draft: "",
  declined: false,
  truncated: false,
};

type Action = { type: "begin"; question: string } | { type: "event"; event: AskEvent } | { type: "fail"; message: string; code?: string } | { type: "reset" } | { type: "end" };

function reduce(run: Run, action: Action): Run {
  if (action.type === "reset") return emptyRun;
  if (action.type === "end")
    return run.status === "running" ? { ...run, status: "error", endedAt: Date.now(), error: { message: "The connection ended before the answer finished." } } : run;
  if (action.type === "begin") return { ...emptyRun, question: action.question, status: "running", startedAt: Date.now(), phaseMessage: "Connecting" };
  if (action.type === "fail") return { ...run, status: "error", endedAt: Date.now(), error: { message: action.message, ...(action.code ? { code: action.code } : {}) } };

  const e = action.event;
  switch (e.type) {
    case "start":
      return { ...run, models: { answer: e.model, verify: e.verifyModel }, budget: e.budget };
    case "status":
      return { ...run, phase: e.phase, phaseMessage: e.message };
    case "thinking": {
      const last = run.trace[run.trace.length - 1];
      if (last?.kind === "thinking") {
        const trace = run.trace.slice(0, -1);
        trace.push({ ...last, text: last.text + e.text });
        return { ...run, trace };
      }
      return { ...run, trace: [...run.trace, { kind: "thinking", text: e.text, at: Date.now() }] };
    }
    case "tool_call":
      return {
        ...run,
        phase: "researching",
        trace: [...run.trace, { kind: "tool", id: e.id, name: e.name, label: e.label, state: "running", sourceIds: [], at: Date.now() }],
      };
    case "tool_result": {
      const sources = { ...run.sources };
      for (const s of e.sources) sources[s.id] = s;
      const trace = run.trace.map((t) =>
        t.kind === "tool" && t.id === e.id
          ? { ...t, state: e.ok ? ("ok" as const) : ("fail" as const), ms: e.ms, sourceIds: e.sources.map((s) => s.id), ...(e.error ? { error: e.error } : {}) }
          : t,
      );
      return { ...run, sources, trace };
    }
    case "answer_delta":
      return { ...run, phase: run.phase === "verifying" ? run.phase : "writing", draft: run.draft + e.text };
    case "answer_reset":
      return { ...run, draft: "" };
    case "answer":
      return {
        ...run,
        answer: e.markdown,
        draft: e.markdown,
        declined: e.declined,
        truncated: e.truncated,
        ...(e.declineReason ? { declineReason: e.declineReason } : {}),
      };
    case "verification":
      return { ...run, verification: e.result };
    case "done":
      return { ...run, stats: e.stats, status: "done", phase: "done", endedAt: Date.now() };
    case "error":
      return { ...run, status: "error", endedAt: Date.now(), error: { message: e.message, ...(e.code ? { code: e.code } : {}) } };
    default:
      return run;
  }
}

export function useAsk() {
  const [run, dispatch] = useReducer(reduce, emptyRun);
  const controller = useRef<AbortController | null>(null);

  const start = useCallback(async (question: string, cred: Credential | null) => {
    controller.current?.abort();
    const c = new AbortController();
    controller.current = c;
    dispatch({ type: "begin", question });
    try {
      await askStream(question, cred, (event) => dispatch({ type: "event", event }), c.signal);
      dispatch({ type: "end" });
    } catch (err) {
      if (c.signal.aborted) return dispatch({ type: "fail", message: "Stopped.", code: "aborted" });
      if (err instanceof AskError) return dispatch({ type: "fail", message: err.message, ...(err.code ? { code: err.code } : {}) });
      dispatch({ type: "fail", message: (err as Error).message || "The connection dropped." });
    }
  }, []);

  const stop = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => {
    controller.current?.abort();
    dispatch({ type: "reset" });
  }, []);

  return { run, start, stop, reset };
}
