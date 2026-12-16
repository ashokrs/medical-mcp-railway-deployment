import type { AskEvent, ServerConfig } from "./types";

/** What unlocks Claude for this browser: the demo password or the visitor's own key. */
export interface Credential {
  kind: "password" | "key";
  value: string;
}

const CRED_KEY = "me-cred";

export function loadCredential(): Credential | null {
  try {
    return JSON.parse(localStorage.getItem(CRED_KEY) || "null");
  } catch {
    return null;
  }
}

export function saveCredential(c: Credential | null) {
  if (c) localStorage.setItem(CRED_KEY, JSON.stringify(c));
  else localStorage.removeItem(CRED_KEY);
}

function authHeaders(c: Credential | null): Record<string, string> {
  if (!c) return {};
  return c.kind === "key" ? { "X-Anthropic-Key": c.value } : { "X-Demo-Password": c.value };
}

export async function getConfig(): Promise<ServerConfig> {
  const r = await fetch("/api/ask/config");
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  return r.json();
}

export async function checkCredential(c: Credential): Promise<{ ok: boolean | null; reason?: string | null }> {
  const r = await fetch("/api/ask/check", { method: "POST", headers: authHeaders(c) });
  return r.json();
}

export class AskError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
  }
}

/** Ask a question and call onEvent for every event of the stream. Resolves when the stream ends. */
export async function askStream(question: string, cred: Credential | null, onEvent: (e: AskEvent) => void, signal: AbortSignal) {
  const r = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(cred) },
    body: JSON.stringify({ question }),
    signal,
  });
  if (!r.ok || !r.body) {
    const body = await r.json().catch(() => ({}));
    throw new AskError(body.error || `Server answered ${r.status}`, body.code, r.status);
  }
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      for (const line of chunk.split("\n")) {
        if (line.startsWith("data: ")) {
          try {
            onEvent(JSON.parse(line.slice(6)));
          } catch {
            /* a malformed line is skipped */
          }
        }
      }
    }
  }
}

/** The direct source tools of the classic app, for the Explore screen. */
export async function postJson<T = any>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Server answered ${r.status}`);
  return data;
}

export async function getReport(): Promise<any | null> {
  const r = await fetch("/report.json", { cache: "no-store" });
  if (r.status === 404 || !(r.headers.get("content-type") || "").includes("json")) return null;
  if (!r.ok) throw new Error(`Server answered ${r.status}`);
  return r.json();
}
