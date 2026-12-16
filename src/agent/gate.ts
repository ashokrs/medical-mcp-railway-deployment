/**
 * Who may spend the server's own Anthropic key. Same rules as the BioMCP demo:
 * - Locally, with no DEMO_PASSWORD set, the key in .env is open to the page.
 * - Once DEMO_PASSWORD is set (always, on a public deployment), the server key is used only for
 *   requests that carry the right password in the X-Demo-Password header. Anyone else must bring
 *   their own key in X-Anthropic-Key.
 * - Wrong passwords are limited per client address.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { Request } from "express";

const FAILS = new Map<string, number[]>();
const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;

export class GateError extends Error {
  constructor(public status: number, message: string, public code: string) {
    super(message);
  }
}

export function hasServerKey(): boolean {
  return Boolean(process.env["ANTHROPIC_API_KEY"] || process.env["ANTHROPIC_AUTH_TOKEN"]);
}

function demoPassword(): string | undefined {
  return process.env["DEMO_PASSWORD"] || undefined;
}

export function passwordRequired(): boolean {
  return hasServerKey() && Boolean(demoPassword());
}

export function clientIp(req: Request): string {
  const fwd = String(req.headers["x-forwarded-for"] || "");
  return fwd.split(",")[0]!.trim() || req.socket.remoteAddress || "?";
}

function sameSecret(a: string, b: string): boolean {
  // Hash both so the comparison takes the same time whatever the lengths.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/** True when the password is right. Throws 429 after too many wrong tries from one address. */
export function checkPassword(given: string | undefined, ip: string): boolean {
  const now = Date.now();
  const fails = (FAILS.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (fails.length >= MAX_FAILS) {
    FAILS.set(ip, fails);
    throw new GateError(429, "Too many wrong demo passwords. Try again in a few minutes.", "locked");
  }
  const want = demoPassword() || "";
  const ok = Boolean(given) && Boolean(want) && sameSecret(given!, want);
  if (!ok && given) fails.push(now);
  FAILS.set(ip, fails);
  return ok;
}

export interface KeyChoice {
  /** The visitor's own key, or undefined to use the server's. */
  apiKey?: string;
  usesServerKey: boolean;
}

/** Decide which key a request may use, or throw a GateError the page can explain. */
export function chooseKey(req: Request): KeyChoice {
  const ownKey = String(req.headers["x-anthropic-key"] || "").trim();
  if (ownKey) {
    if (!ownKey.startsWith("sk-ant-")) throw new GateError(400, "That does not look like an Anthropic key (sk-ant-...).", "bad_key");
    return { apiKey: ownKey, usesServerKey: false };
  }
  if (!hasServerKey()) {
    throw new GateError(401, "This server has no Anthropic key. Enter your own key to ask questions.", "need_key");
  }
  if (!demoPassword()) return { usesServerKey: true };
  const given = String(req.headers["x-demo-password"] || "") || undefined;
  if (checkPassword(given, clientIp(req))) return { usesServerKey: true };
  throw new GateError(401, given ? "Wrong demo password." : "Enter the demo password or your own Anthropic key.", given ? "wrong_password" : "need_password");
}
