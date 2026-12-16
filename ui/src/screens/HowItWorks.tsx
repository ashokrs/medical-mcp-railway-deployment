import { motion } from "motion/react";
import { shortModel } from "../lib/look";
import type { ServerConfig } from "../lib/types";

export function HowItWorks({ config }: { config: ServerConfig | null }) {
  const writer = config ? shortModel(config.answer_model) : "Opus 5.5";
  const checker = config ? shortModel(config.verify_model) : "Sonnet 5.5";
  const budget = config?.budget || { tool_calls: 8, seconds: 90 };
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-8 md:px-8 md:pt-12">
      <h1 className="font-serif text-[2rem] font-medium tracking-tight md:text-[2.6rem]">How it works</h1>
      <p className="mt-2 max-w-[44rem] text-ink-2">
        Not a chatbot over a vector store. An agent that searches live, authoritative sources, a separate checker that audits every citation, and an
        eval that proves the difference.
      </p>

      <div className="mt-8 overflow-x-auto rounded-2xl border border-line bg-surface p-4 md:p-6">
        <Diagram writer={writer} checker={checker} />
      </div>

      <div className="mt-10 grid gap-3 md:grid-cols-2">
        {[
          ["1 · Grounded answers", `Claude ${writer} plans the research and calls up to ${budget.tool_calls} source tools, several at once. Every record it gets back carries an id like [S4], and the answer may cite only those ids.`],
          ["2 · Trust layer", `Claude ${checker}, a second model, reads each cited sentence next to the passage it cites and rules supported, partly supported or not supported. Code then looks for the quoted excerpt word for word; a “supported” with no matching quote is downgraded.`],
          ["3 · Evidence quality", "Each source is tiered: A for guidelines, systematic reviews and official labels, B for randomized trials, C for observational studies and trial registrations, D for case reports and adverse-event signals."],
          ["4 · Knows when to stop", "Questions about one person's diagnosis or dose, emergencies, and questions the evidence cannot settle get a clear refusal instead of a confident guess."],
          ["5 · Measured, not claimed", "A fixed set of test questions runs through MedEvidence and through Claude with no tools; a judge scores both against key facts written in advance. See the Report card."],
          ["6 · Built to run in public", `Demo password in front of the server's key, ${budget.tool_calls} tool calls and ${budget.seconds} seconds per question, an hourly cap per address, and retrieved text always treated as data, never as instructions.`],
        ].map(([t, d], i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }} className="rounded-2xl border border-line bg-surface p-5">
            <div className="font-semibold">{t}</div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{d}</p>
          </motion.div>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-line bg-surface p-5 text-sm text-ink-2">
        <div className="font-semibold text-ink">Stack</div>
        <p className="mt-1.5 leading-relaxed">
          TypeScript end to end. Express API streaming Server-Sent Events; Anthropic SDK with adaptive thinking, strict tool schemas, structured output
          for the checker and server-side refusal fallback. Sources: PubMed E-utilities, openFDA, FAERS and other regulators, ClinicalTrials.gov and other
          registries, WHO Global Health Observatory, RxNorm, with caching, retries and circuit breakers. React, Tailwind and Motion for this page. Deployed
          on Vercel.
        </p>
      </div>
    </div>
  );
}

function Box({ x, y, w, h, title, sub, accent }: { x: number; y: number; w: number; h: number; title: string; sub?: string; accent?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={accent ? "var(--accent-soft)" : "var(--paper)"} stroke={accent ? "var(--accent)" : "var(--line)"} strokeWidth={1.2} />
      <text x={x + w / 2} y={y + (sub ? h / 2 - 3 : h / 2 + 5)} textAnchor="middle" fill="var(--ink)" fontSize={14} fontWeight={600} fontFamily="var(--font-sans)">
        {title}
      </text>
      {sub && (
        <text x={x + w / 2} y={y + h / 2 + 15} textAnchor="middle" fill="var(--ink-3)" fontSize={11.5} fontFamily="var(--font-sans)">
          {sub}
        </text>
      )}
    </g>
  );
}

function Arrow({ d, label, lx, ly }: { d: string; label?: string; lx?: number; ly?: number }) {
  return (
    <g>
      <path d={d} fill="none" stroke="var(--ink-3)" strokeWidth={1.3} markerEnd="url(#arrow)" />
      {label && (
        <text x={lx} y={ly} textAnchor="middle" fill="var(--ink-3)" fontSize={11} fontFamily="var(--font-sans)">
          {label}
        </text>
      )}
    </g>
  );
}

function Diagram({ writer, checker }: { writer: string; checker: string }) {
  const sources = ["PubMed", "FDA labels", "Adverse events", "Trial registries", "Guidelines", "WHO statistics", "RxNorm"];
  return (
    <svg viewBox="0 0 980 420" className="min-w-[760px]" role="img" aria-label="Architecture: browser, API, answer agent with source tools, checker, eval">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="var(--ink-3)" />
        </marker>
      </defs>
      <Box x={20} y={170} w={130} h={64} title="Browser" sub="React · phone-ready" />
      <Box x={200} y={170} w={160} h={64} title="Express API" sub="/api/ask · SSE stream" />
      <Box x={410} y={110} w={200} h={70} title={`Answer agent · ${writer}`} sub="plans, searches, cites" accent />
      <Box x={410} y={260} w={200} h={70} title={`Checker · ${checker}`} sub="audits every citation" accent />
      {sources.map((s, i) => (
        <Box key={s} x={690} y={18 + i * 46} w={150} h={36} title={s} />
      ))}
      <Box x={870} y={150} w={92} h={110} title="Cache" sub="retries" />
      <Box x={200} y={330} w={160} h={64} title="Eval runner" sub="same engine + baseline" />

      <Arrow d="M150,202 L196,202" />
      <Arrow d="M360,192 C385,180 390,150 406,148" label="question" lx={378} ly={150} />
      <Arrow d="M610,140 C650,140 650,120 686,110" label="tool calls" lx={650} ly={102} />
      <Arrow d="M510,180 L510,256" label="answer + sources" lx={565} ly={222} />
      <Arrow d="M410,295 C380,290 380,226 364,215" label="verified answer" lx={352} ly={268} />
      <Arrow d="M840,200 L866,200" />
      <Arrow d="M280,330 L280,238" />
      <rect x={180} y={20} width={210} height={110} rx={12} fill="none" stroke="var(--line)" strokeDasharray="4 4" />
      <text x={196} y={44} fill="var(--ink-2)" fontSize={12} fontWeight={600} fontFamily="var(--font-sans)">Guardrails</text>
      {["Demo password + lockout", "≤ 8 tool calls, ≤ 90 s", "Hourly cap per address", "Retrieved text = data"].map((t, i) => (
        <text key={t} x={196} y={66 + i * 18} fill="var(--ink-3)" fontSize={11.5} fontFamily="var(--font-sans)">
          • {t}
        </text>
      ))}
    </svg>
  );
}
