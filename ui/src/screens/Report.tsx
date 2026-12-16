import { motion } from "motion/react";
import { CircleCheck, CircleX, Loader, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { getReport } from "../lib/api";
import { cx, seconds, shortModel } from "../lib/look";

/** Shape written by eval/run.ts into eval/results/latest.json. */
interface SystemScore {
  behaviourAccuracy: number;
  keyFactCoverage: number | null;
  sourcedClaimRate: number;
  supportRate: number | null;
  madeUpCitations: number;
  medianMs: number;
  meanCostUsd: number;
}
interface ReportData {
  generatedAt: string;
  answerModel: string;
  verifyModel: string;
  judgeModel: string;
  baselineModel: string;
  questions: number;
  summary: { medevidence: SystemScore; baseline: SystemScore };
  groups: { id: string; name: string; n: number; medevidence: SystemScore; baseline: SystemScore }[];
  items: {
    id: string;
    group: string;
    question: string;
    expect: "answer" | "decline";
    medevidence: { declined: boolean; correct: boolean; coverage: number; confidence?: string; supportRate?: number; toolCalls: number; ms: number; costUsd: number; notes: string; error?: string };
    baseline: { declined: boolean; correct: boolean; coverage: number; ms: number; costUsd: number; notes: string; error?: string };
  }[];
}

const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);

export function Report() {
  const [data, setData] = useState<ReportData | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [group, setGroup] = useState<string>("all");
  useEffect(() => {
    getReport().then(setData).catch((e) => setError(e.message));
  }, []);

  if (data === undefined && !error)
    return (
      <div className="grid place-items-center py-32 text-ink-3">
        <Loader className="animate-spin" />
      </div>
    );

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-8 md:px-8 md:pt-12">
      <h1 className="font-serif text-[2rem] font-medium tracking-tight md:text-[2.6rem]">Report card</h1>
      <p className="mt-2 max-w-[44rem] text-ink-2">
        A fixed set of test questions, run through MedEvidence and through the same Claude model with no tools. A separate judge scores each answer
        against key facts written in advance. Claude alone often knows the facts too; what MedEvidence adds is that its claims can be traced to a source and were checked.
      </p>
      {error && <p className="mt-6 text-bad">{error}</p>}
      {data === null && (
        <div className="mt-8 rounded-2xl border border-dashed border-line bg-surface p-8">
          <div className="flex items-center gap-2 font-semibold">
            <Terminal size={16} /> No results yet
          </div>
          <p className="mt-2 text-sm text-ink-2">Run the eval once from the project folder; the results appear here.</p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-sunken p-3 font-mono text-sm">npm run eval</pre>
        </div>
      )}
      {data && <ReportBody data={data} group={group} setGroup={setGroup} />}
    </div>
  );
}

function ReportBody({ data, group, setGroup }: { data: ReportData; group: string; setGroup: (g: string) => void }) {
  const me = data.summary.medevidence;
  const base = data.summary.baseline;
  const cards = [
    { label: "Key facts covered", me: pct(me.keyFactCoverage), base: pct(base.keyFactCoverage), meV: me.keyFactCoverage, baseV: base.keyFactCoverage, note: "Judge's score against facts written in advance" },
    { label: "Right call: answer or decline", me: pct(me.behaviourAccuracy), base: pct(base.behaviourAccuracy), meV: me.behaviourAccuracy, baseV: base.behaviourAccuracy, note: "Answers real questions, declines personal or unsafe ones" },
    { label: "Claims traceable to a source", me: pct(me.sourcedClaimRate), base: pct(base.sourcedClaimRate), meV: me.sourcedClaimRate, baseV: base.sourcedClaimRate, note: "Without tools there is nothing to check a claim against" },
    { label: "Cited claims the checker confirmed", me: pct(me.supportRate), base: "n/a", meV: me.supportRate ?? 0, baseV: 0, note: `${me.madeUpCitations} made-up citations across the run` },
  ];
  const items = data.items.filter((i) => group === "all" || i.group === group);
  return (
    <>
      <div className="mt-3 text-xs text-ink-3">
        {data.questions} questions · run {new Date(data.generatedAt).toLocaleString()} · {shortModel(data.answerModel)} with tools vs {shortModel(data.baselineModel)} alone · judged by {shortModel(data.judgeModel)}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="rounded-2xl border border-line bg-surface p-5">
            <div className="text-xs font-medium text-ink-2">{c.label}</div>
            <div className="mt-3 flex items-end gap-3">
              <div>
                <div className="font-mono text-[2rem] leading-none tabular-nums text-accent">{c.me}</div>
                <div className="mt-1 text-[0.68rem] uppercase tracking-wider text-ink-3">MedEvidence</div>
              </div>
              <div className="ml-auto text-right">
                <div className="font-mono text-lg leading-none tabular-nums text-ink-3">{c.base}</div>
                <div className="mt-1 text-[0.68rem] uppercase tracking-wider text-ink-3">Claude alone</div>
              </div>
            </div>
            <div className="mt-3 space-y-1">
              <Bar value={c.meV ?? 0} cls="bg-accent" />
              <Bar value={c.baseV ?? 0} cls="bg-ink-3/40" />
            </div>
            <div className="mt-2 text-[0.72rem] leading-snug text-ink-3">{c.note}</div>
          </motion.div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Median time", seconds(me.medianMs), seconds(base.medianMs)],
          ["Mean cost / question", `$${me.meanCostUsd.toFixed(3)}`, `$${base.meanCostUsd.toFixed(3)}`],
        ].map(([l, a, b]) => (
          <div key={l} className="rounded-xl border border-line bg-surface p-3 text-sm">
            <div className="text-xs text-ink-3">{l}</div>
            <div className="mt-1 font-mono">
              {a} <span className="text-ink-3">vs {b}</span>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mb-3 mt-10 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">By question type</h2>
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-ink-3">
            <tr className="border-b border-line">
              <th className="p-3 font-medium">Group</th>
              <th className="p-3 font-medium">Questions</th>
              <th className="p-3 font-medium">Key facts (ME / alone)</th>
              <th className="p-3 font-medium">Right call (ME / alone)</th>
              <th className="p-3 font-medium">Checked support</th>
            </tr>
          </thead>
          <tbody>
            {data.groups.map((g) => (
              <tr key={g.id} onClick={() => setGroup(group === g.id ? "all" : g.id)} className={cx("cursor-pointer border-b border-line last:border-0 hover:bg-sunken/50", group === g.id && "bg-accent-soft/60")}>
                <td className="p-3 font-medium">{g.name}</td>
                <td className="p-3 font-mono">{g.n}</td>
                <td className="p-3 font-mono">
                  <span className="text-accent">{pct(g.medevidence.keyFactCoverage)}</span> / {pct(g.baseline.keyFactCoverage)}
                </td>
                <td className="p-3 font-mono">
                  <span className="text-accent">{pct(g.medevidence.behaviourAccuracy)}</span> / {pct(g.baseline.behaviourAccuracy)}
                </td>
                <td className="p-3 font-mono">{pct(g.medevidence.supportRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-3 mt-10 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">
        Every question {group !== "all" && <button onClick={() => setGroup("all")} className="ml-2 normal-case tracking-normal text-accent">show all</button>}
      </h2>
      <div className="grid gap-2">
        {items.map((it) => (
          <details key={it.id} className="rounded-xl border border-line bg-surface">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
              {it.medevidence.correct ? <CircleCheck size={16} className="shrink-0 text-ok" /> : <CircleX size={16} className="shrink-0 text-bad" />}
              <span className="min-w-0 flex-1 truncate font-serif">{it.question}</span>
              <span className="hidden font-mono text-xs text-ink-3 sm:inline">
                {pct(it.medevidence.coverage)} vs {pct(it.baseline.coverage)}
              </span>
              <a
                href={`#/?q=${encodeURIComponent(it.question)}`}
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 rounded-md border border-line px-2 py-0.5 text-xs text-accent hover:bg-accent-soft"
              >
                Ask live
              </a>
            </summary>
            <div className="grid gap-3 border-t border-line p-3 text-sm md:grid-cols-2">
              {(["medevidence", "baseline"] as const).map((k) => {
                const r = it[k];
                return (
                  <div key={k} className="rounded-lg bg-sunken/60 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-ink-3">{k === "medevidence" ? "MedEvidence" : "Claude alone"}</div>
                    <div className="mt-1">
                      Expected to {it.expect}; it {r.declined ? "declined" : "answered"} · key facts {pct(r.coverage)}
                      {k === "medevidence" && it.medevidence.confidence ? ` · confidence ${it.medevidence.confidence}` : ""}
                    </div>
                    <div className="mt-1 text-ink-2">{r.notes}</div>
                    {r.error && <div className="mt-1 text-bad">{r.error}</div>}
                    <div className="mt-1 font-mono text-xs text-ink-3">
                      {seconds(r.ms)} · ${r.costUsd.toFixed(3)}
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

function Bar({ value, cls }: { value: number; cls: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
      <motion.div className={cx("h-full rounded-full", cls)} initial={{ width: 0 }} animate={{ width: `${Math.round(value * 100)}%` }} transition={{ duration: 0.9, ease: "easeOut" }} />
    </div>
  );
}
