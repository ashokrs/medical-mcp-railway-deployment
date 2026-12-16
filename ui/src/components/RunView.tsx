import { motion } from "motion/react";
import { Ban, Check, CircleAlert, Coins, Copy, Gauge, Layers, Loader, RotateCcw, ShieldCheck, Square, Timer, Wrench } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cx, KIND_ICON, seconds, shortModel, TIER, VERDICT } from "../lib/look";
import type { EvidenceTier, Source, Verification } from "../lib/types";
import type { Run } from "../lib/useAsk";
import { AnswerBody, SourceDetail } from "./Answer";
import { Trace } from "./Trace";

export function RunView({ run, onStop, onRetry, onUnlock }: { run: Run; onStop: () => void; onRetry: () => void; onUnlock: () => void }) {
  const [marks, setMarks] = useState(true);
  const running = run.status === "running";
  const text = run.answer ?? run.draft;
  const showAnswer = Boolean(text) && !run.declined && !text.trimStart().startsWith("DECLINE:");
  const cited = useMemo(() => {
    const ids = new Set((run.verification?.claims || []).flatMap((c) => c.ids));
    if (!ids.size && run.answer) for (const m of run.answer.matchAll(/S\d+/g)) ids.add(m[0]);
    return Object.values(run.sources).filter((s) => ids.has(s.id));
  }, [run.sources, run.verification, run.answer]);

  return (
    <div className="w-full pb-24">
      {/* The question sits in the same dark green band as the landing hero ("dark" scopes the palette). */}
      <section className="hero-band dark relative overflow-hidden text-ink">
        <div className={cx("aurora", running && "aurora-busy")} aria-hidden>
          <span className="a1" />
          <span className="a2" />
          <span className="a3" />
        </div>
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-[1200px] px-4 pb-8 pt-8 md:px-8 md:pb-10 md:pt-12">
          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-[48rem] font-serif text-[1.75rem] font-medium leading-[1.1] tracking-[-0.015em] text-white md:text-[2.5rem]"
          >
            {run.question}
          </motion.h1>
          <PhaseRail run={run} onStop={onStop} />
        </div>
      </section>

      <div className="mx-auto mt-8 grid max-w-[1200px] gap-8 px-4 md:px-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <main className="min-w-0">
          {run.status === "error" && <ErrorCard run={run} onRetry={onRetry} onUnlock={onUnlock} />}
          {(run.declined || text.trimStart().startsWith("DECLINE:")) && <Declined text={run.declineReason || text.replace(/^\s*DECLINE:\s*/, "")} />}

          {!showAnswer && running && !run.declined && <AnswerPlaceholder phase={run.phase} />}

          {showAnswer && (
            <article className="accent-top relative overflow-hidden rounded-2xl border border-line bg-surface px-5 py-6 shadow-[0_1px_0_rgba(0,0,0,0.02),0_24px_60px_-30px_color-mix(in_oklab,var(--accent)_35%,transparent)] md:px-9 md:py-8">
              <div className="mb-4 flex items-center gap-2 font-sans">
                <span className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Answer</span>
                {run.verification && (
                  <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-ink-2 select-none">
                    <input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} className="accent-[var(--accent)]" />
                    Show check marks
                  </label>
                )}
                {run.answer && (
                  <button
                    onClick={() => navigator.clipboard.writeText(`${run.question}\n\n${run.answer}`)}
                    className={cx("rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink", !run.verification && "ml-auto")}
                    title="Copy answer as Markdown"
                  >
                    <Copy size={14} />
                  </button>
                )}
              </div>
              <AnswerBody
                markdown={text}
                sources={run.sources}
                {...(run.verification ? { verification: run.verification } : {})}
                streaming={running && run.phase === "writing" && !run.answer}
                marks={marks}
              />
              {run.truncated && <p className="mt-4 text-sm text-warn">The answer hit its length limit and may be cut short.</p>}
              <p className="mt-6 border-t border-line pt-4 font-sans text-xs leading-relaxed text-ink-3">
                Research information from published sources, not medical advice. Check the original sources before acting on anything here.
              </p>
            </article>
          )}

          {(run.phase === "verifying" || run.verification) && !run.declined && (
            <Confidence verification={run.verification} />
          )}

          {cited.length > 0 && <CitedSources sources={cited} verification={run.verification} />}
        </main>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <Panel title="Research trace" icon={<Wrench size={13} />} defaultOpen>
            <div className="scrollbar-thin max-h-[52vh] overflow-y-auto pr-1">
              <Trace items={run.trace} sources={run.sources} running={running} />
            </div>
          </Panel>
          {Object.keys(run.sources).length > 0 && (
            <Panel title="Evidence found" icon={<Layers size={13} />} defaultOpen>
              <Pyramid sources={Object.values(run.sources)} cited={new Set(cited.map((s) => s.id))} />
            </Panel>
          )}
          {run.stats && <StatsCard run={run} />}
        </aside>
      </div>
    </div>
  );
}

function AnswerPlaceholder({ phase }: { phase: Run["phase"] }) {
  return (
    <div className="accent-top accent-top-busy relative overflow-hidden rounded-2xl border border-line bg-surface px-5 py-6 md:px-9 md:py-8">
      <div className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Answer</div>
      <p className="mt-3 text-sm text-ink-3">
        {phase === "researching" ? "The answer is written once the research is done. Watch the trace on the right." : "Writing…"}
      </p>
      <div className="mt-5 space-y-3">
        {[92, 100, 84, 96, 70].map((w, i) => (
          <div key={i} className="skeleton-line h-3 rounded-full" style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
    </div>
  );
}

function useClock(running: boolean, start: number, end?: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [running]);
  return (end || (running ? now : start)) - start;
}

function PhaseRail({ run, onStop }: { run: Run; onStop: () => void }) {
  const running = run.status === "running";
  const elapsed = useClock(running, run.startedAt, run.endedAt);
  const toolsUsed = run.trace.filter((t) => t.kind === "tool").length;
  const order = ["researching", "writing", "verifying", "done"] as const;
  const at = order.indexOf(run.phase);
  const steps = [
    { key: "researching", label: "Research", hint: `${toolsUsed} of ${run.budget.toolCalls} searches` },
    { key: "writing", label: "Write", hint: "cited answer" },
    { key: "verifying", label: "Check", hint: "every citation" },
  ] as const;

  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 font-sans">
      <div className="flex items-center gap-1">
        {steps.map((s, i) => {
          const state = (run.status === "error" && i >= at) || (run.declined && s.key === "verifying") ? "idle" : i < at ? "done" : i === at && running ? "live" : run.phase === "done" ? "done" : "idle";
          return (
            <div key={s.key} className="flex items-center">
              {i > 0 && <div className={cx("mx-1.5 h-px w-5 md:w-8", i <= at ? "bg-accent" : "bg-line")} />}
              <div
                className={cx(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[0.78rem] transition-colors",
                  state === "live" && "border-accent/40 bg-accent-soft text-accent",
                  state === "done" && "border-line bg-surface text-ink",
                  state === "idle" && "border-dashed border-line text-ink-3",
                )}
              >
                {state === "live" ? <Loader size={12} className="animate-spin" /> : state === "done" ? <Check size={12} className="text-ok" /> : <span className="h-1.5 w-1.5 rounded-full bg-ink-3/50" />}
                <span className="font-semibold">{s.label}</span>
                <span className="hidden text-ink-3 sm:inline">{s.hint}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3 text-[0.78rem] text-ink-3">
        <span className="inline-flex items-center gap-1 font-mono">
          <Timer size={12} /> {seconds(elapsed)}
        </span>
        {run.models.answer && (
          <span className="hidden md:inline">
            {shortModel(run.models.answer)} writes · {shortModel(run.models.verify)} checks
          </span>
        )}
        {running && (
          <button onClick={onStop} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-ink-2 hover:border-bad/40 hover:text-bad">
            <Square size={10} fill="currentColor" /> Stop
          </button>
        )}
      </div>
      {running && run.phaseMessage && <div className="w-full text-[0.8rem] text-ink-3 shimmer-text">{run.phaseMessage}…</div>}
    </div>
  );
}

function Panel({ title, icon, children, defaultOpen }: { title: string; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group mb-4 rounded-2xl border border-line bg-surface/70 backdrop-blur">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ink-3">
        {icon} {title}
        <span className="ml-auto text-ink-3 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

function Confidence({ verification }: { verification?: Verification }) {
  if (!verification) {
    return (
      <div className="mt-5 flex items-center gap-3 rounded-2xl border border-dashed border-accent/40 bg-accent-soft/50 p-5 text-sm text-accent">
        <Loader size={16} className="animate-spin" />
        <span>An independent model is reading every cited passage to check the claims…</span>
      </div>
    );
  }
  const v = verification;
  const level = { high: { label: "High confidence", tone: "text-ok", bar: "bg-ok" }, moderate: { label: "Moderate confidence", tone: "text-warn", bar: "bg-warn" }, low: { label: "Low confidence", tone: "text-bad", bar: "bg-bad" } }[v.confidence];
  const total = v.counts.supported + v.counts.partial + v.counts.unsupported || 1;
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5 rounded-2xl border border-line bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <ShieldCheck className={level.tone} size={22} />
        <div className={cx("text-lg font-semibold", level.tone)}>{level.label}</div>
        <div className="ml-auto text-xs text-ink-3">checked by {shortModel(v.model)} in {seconds(v.ms)}</div>
      </div>
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-sunken">
        {(["supported", "partial", "unsupported"] as const).map((k) => (
          <motion.div
            key={k}
            className={VERDICT[k].chip.split(" ")[0]}
            initial={{ width: 0 }}
            animate={{ width: `${(v.counts[k] / total) * 100}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {(["supported", "partial", "unsupported"] as const).map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className={cx("h-2 w-2 rounded-full", VERDICT[k].chip.split(" ")[0])} />
            <span className="font-semibold tabular-nums">{v.counts[k]}</span>
            <span className="text-ink-2">{VERDICT[k].label.toLowerCase()}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 text-ink-2">
          <span className="font-semibold tabular-nums text-ink">{v.claims.filter((c) => c.quoteFound).length}</span> quotes matched word for word
        </span>
      </div>
      <ul className="mt-4 space-y-1 text-sm text-ink-2">
        {v.reasons.map((r) => (
          <li key={r} className="flex gap-2">
            <Gauge size={14} className="mt-[3px] shrink-0 text-ink-3" /> {r}
          </li>
        ))}
        {v.error && (
          <li className="flex gap-2 text-warn">
            <CircleAlert size={14} className="mt-[3px] shrink-0" /> {v.error}
          </li>
        )}
      </ul>
      <p className="mt-3 text-xs text-ink-3">Click any numbered citation in the answer to see the exact passage and the check.</p>
    </motion.section>
  );
}

function Pyramid({ sources, cited }: { sources: Source[]; cited: Set<string> }) {
  const tiers: EvidenceTier[] = ["A", "B", "C", "D"];
  const count = (t: EvidenceTier) => sources.filter((s) => s.evidence.tier === t).length;
  const max = Math.max(1, ...tiers.map(count));
  const labels: Record<string, string> = { A: "Guidelines, reviews, labels", B: "Randomized trials", C: "Cohorts, registrations", D: "Case reports, signals" };
  return (
    <div className="space-y-2">
      {tiers.map((t, i) => {
        const n = count(t);
        const c = sources.filter((s) => s.evidence.tier === t && cited.has(s.id)).length;
        return (
          <div key={t} className="flex items-center gap-3">
            <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[0.7rem] font-semibold", TIER[t].cls)}>{t}</span>
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-[0.72rem] text-ink-2">
                <span className="truncate">{labels[t]}</span>
                <span className="font-mono tabular-nums text-ink-3">
                  {c > 0 ? `${c} cited / ` : ""}
                  {n}
                </span>
              </div>
              <div className="mt-1 flex justify-center">
                <motion.div
                  className={cx("h-1.5 rounded-full", TIER[t].bar)}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(n ? 8 : 0, (n / max) * (100 - i * 12))}%` }}
                  transition={{ duration: 0.6, delay: i * 0.08 }}
                />
              </div>
            </div>
          </div>
        );
      })}
      {sources.some((s) => s.evidence.tier === "-") && (
        <div className="pt-1 text-[0.72rem] text-ink-3">+ {sources.filter((s) => s.evidence.tier === "-").length} context sources (statistics, drug names)</div>
      )}
    </div>
  );
}

function CitedSources({ sources, verification }: { sources: Source[]; verification?: Verification }) {
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...sources].sort((a, b) => "ABCD-".indexOf(a.evidence.tier) - "ABCD-".indexOf(b.evidence.tier) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Cited sources · strongest first</h2>
      <div className="grid gap-2">
        {sorted.map((s) => {
          const Icon = KIND_ICON[s.kind];
          const claims = verification?.claims.filter((c) => c.ids.includes(s.id)) || [];
          const isOpen = open === s.id;
          return (
            <div key={s.id} className="overflow-hidden rounded-xl border border-line bg-surface">
              <button onClick={() => setOpen(isOpen ? null : s.id)} className="flex w-full items-start gap-3 p-3 text-left hover:bg-sunken/50">
                <span className="mt-0.5 font-mono text-[0.72rem] text-ink-3">{s.id}</span>
                <Icon size={15} className="mt-0.5 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9rem] font-medium leading-snug">{s.title}</span>
                  <span className="mt-0.5 block text-xs text-ink-3">
                    {s.origin} · {s.evidence.label}
                    {s.byline ? ` · ${s.byline}` : ""}
                  </span>
                </span>
                <span className={cx("shrink-0 rounded px-1.5 py-[1px] font-mono text-[0.62rem]", TIER[s.evidence.tier].cls)}>{TIER[s.evidence.tier].short}</span>
                {claims.length > 0 && (
                  <span className="hidden shrink-0 gap-0.5 sm:flex">
                    {claims.map((c) => (
                      <span key={c.n} className={cx("h-2 w-2 rounded-full", VERDICT[c.verdict].chip.split(" ")[0])} title={VERDICT[c.verdict].label} />
                    ))}
                  </span>
                )}
              </button>
              {isOpen && (
                <div className="border-t border-line">
                  <SourceDetail id={s.id} source={s} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function StatsCard({ run }: { run: Run }) {
  const s = run.stats!;
  const items = [
    { icon: <Timer size={13} />, label: "Time", value: seconds(s.ms) },
    { icon: <Wrench size={13} />, label: "Searches", value: String(s.toolCalls) },
    { icon: <Layers size={13} />, label: "Sources read", value: String(s.sources) },
    { icon: <Coins size={13} />, label: "Cost", value: `$${s.costUsd.toFixed(3)}` },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((i) => (
        <div key={i.label} className="rounded-xl border border-line bg-surface p-3">
          <div className="flex items-center gap-1.5 text-[0.68rem] uppercase tracking-wider text-ink-3">
            {i.icon} {i.label}
          </div>
          <div className="mt-1 font-mono text-lg tabular-nums">{i.value}</div>
        </div>
      ))}
      <div className="col-span-2 text-center text-[0.7rem] text-ink-3">
        {(s.tokens.input / 1000).toFixed(1)}k tokens in · {(s.tokens.output / 1000).toFixed(1)}k out
      </div>
    </div>
  );
}

function Declined({ text }: { text: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-line bg-surface p-6 md:p-8">
      <div className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-warn">
        <Ban size={14} /> MedEvidence declined to answer
      </div>
      <p className="mt-3 font-serif text-[1.15rem] leading-relaxed">{text}</p>
      <p className="mt-4 text-sm text-ink-3">
        Declining is deliberate: when a question needs a clinician or the evidence is too thin, an honest “I can’t answer that reliably” is safer than a confident guess.
      </p>
    </motion.div>
  );
}

function ErrorCard({ run, onRetry, onUnlock }: { run: Run; onRetry: () => void; onUnlock: () => void }) {
  const needsAuth = ["need_password", "wrong_password", "need_key", "auth", "bad_key", "locked"].includes(run.error?.code || "");
  return (
    <div className="mb-5 rounded-2xl border border-bad/30 bg-bad-soft p-5">
      <div className="flex items-center gap-2 font-semibold text-bad">
        <CircleAlert size={17} /> {run.error?.code === "aborted" ? "Stopped" : "Something went wrong"}
      </div>
      <p className="mt-1 text-sm text-ink-2">{run.error?.message}</p>
      <div className="mt-3 flex gap-2">
        {needsAuth ? (
          <button onClick={onUnlock} className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface">
            Enter password or key
          </button>
        ) : (
          <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-surface">
            <RotateCcw size={13} /> Ask again
          </button>
        )}
      </div>
    </div>
  );
}

