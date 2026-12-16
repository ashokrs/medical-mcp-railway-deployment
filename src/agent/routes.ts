/**
 * HTTP routes for MedEvidence.
 *   GET  /api/ask/config   what the page needs to know: key or password needed, models, budgets
 *   POST /api/ask/check    check a demo password or a visitor's key without spending tokens
 *   POST /api/ask          ask a question; the reply is a Server-Sent Events stream of AskEvent
 *   GET  /api/report       the latest eval results, for the report card
 */
import Anthropic from "@anthropic-ai/sdk";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "./config.js";
import { ask, type AskEvent } from "./engine.js";
import { checkPassword, chooseKey, clientIp, GateError, hasServerKey, passwordRequired } from "./gate.js";

const here = dirname(fileURLToPath(import.meta.url));

export function medEvidenceRoutes(): Router {
  const router = Router();

  router.get("/api/ask/config", (_req, res) => {
    res.json({
      server_key: hasServerKey() && !passwordRequired(),
      password_required: passwordRequired(),
      has_server_key: hasServerKey(),
      answer_model: config.answerModel,
      verify_model: config.verifyModel,
      budget: { tool_calls: config.maxToolCalls, seconds: Math.round(config.deadlineMs / 1000) },
    });
  });

  router.post("/api/ask/check", async (req, res) => {
    const password = String(req.headers["x-demo-password"] || "");
    const key = String(req.headers["x-anthropic-key"] || "");
    if (password && !key) {
      if (!passwordRequired()) return res.json({ ok: false, reason: "This server has no demo password set. Enter an Anthropic key (sk-ant-...)." });
      try {
        const ok = checkPassword(password, clientIp(req));
        return res.json({ ok, kind: "password", reason: ok ? null : "Wrong demo password." });
      } catch (err) {
        return res.status(429).json({ ok: false, reason: (err as Error).message });
      }
    }
    if (!key) return res.json({ ok: false, reason: "Nothing entered." });
    try {
      await new Anthropic({ apiKey: key }).models.list({ limit: 1 });
      return res.json({ ok: true, kind: "key" });
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) return res.json({ ok: false, reason: "Anthropic rejected this key." });
      if (err instanceof Anthropic.PermissionDeniedError) return res.json({ ok: false, reason: "This key is not allowed to use the API." });
      return res.json({ ok: null, reason: "Could not reach Anthropic to check the key." });
    }
  });

  // Each question costs real money on the server key, so cap questions per address.
  const askLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: config.asksPerHour,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => Boolean(req.headers["x-anthropic-key"]),
    message: { error: `Limit of ${config.asksPerHour} questions an hour reached. Try again later.` },
  });

  router.post("/api/ask", askLimiter, async (req: Request, res: Response) => {
    const question = String(req.body?.question || "").trim();
    if (question.length < 3) return res.status(400).json({ error: "Type a question first." });
    if (question.length > config.maxQuestionChars)
      return res.status(400).json({ error: `Keep the question under ${config.maxQuestionChars} characters.` });

    let key;
    try {
      key = chooseKey(req);
    } catch (err) {
      if (err instanceof GateError) return res.status(err.status).json({ error: err.message, code: err.code });
      throw err;
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    const send = (event: AskEvent) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    // Comment lines keep proxies from closing a quiet connection while a source is slow.
    const heartbeat = setInterval(() => !res.writableEnded && res.write(": keep-alive\n\n"), 15_000);

    try {
      await ask(question, send, { ...(key.apiKey ? { apiKey: key.apiKey } : {}), signal: controller.signal });
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) res.end();
    }
  });

  router.get("/api/report", (_req, res) => {
    const file = [join(here, "../../eval/results/latest.json"), join(process.cwd(), "eval/results/latest.json")].find(existsSync);
    if (!file) return res.status(404).json({ error: "No eval results yet. Run: npm run eval" });
    res.type("application/json").send(readFileSync(file, "utf8"));
  });

  return router;
}
