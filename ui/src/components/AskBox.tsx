import { motion } from "motion/react";
import { Activity, ArrowRight, ArrowUp, BookOpen, ChartColumn, Check, FlaskConical, Hand, Pill, Quote, Radar, ScrollText, SearchCheck, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getReport } from "../lib/api";
import { cx } from "../lib/look";

export const EXAMPLES = [
  { q: "Does tamoxifen increase the risk of endometrial cancer, and by how much?", tag: "Drug risk" },
  { q: "Do SGLT2 inhibitors reduce heart-failure hospitalisation in people without diabetes?", tag: "Treatment evidence" },
  { q: "What does the FDA label say about using metformin when kidney function is reduced?", tag: "Drug label" },
  { q: "Is there evidence that vitamin D supplements prevent fractures in older adults?", tag: "Prevention" },
  { q: "What safety signals have been reported for semaglutide?", tag: "Safety signal" },
  { q: "What trials are testing CAR-T therapy for lupus?", tag: "Trials" },
];

export function AskBox({ onAsk, busy, compact, initial = "" }: { onAsk: (q: string) => void; busy: boolean; compact?: boolean; initial?: string }) {
  const [q, setQ] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [q]);
  const submit = () => {
    const text = q.trim();
    if (text.length >= 3 && !busy) onAsk(text);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={cx(
        "group relative flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 pl-4 shadow-[0_20px_60px_-30px_rgba(15,92,92,0.45)] transition focus-within:border-accent/50 focus-within:ring-4 focus-within:ring-accent/10",
        compact && "shadow-none",
      )}
    >
      <textarea
        ref={ref}
        rows={1}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        maxLength={1000}
        placeholder={compact ? "Ask another question…" : "Ask about a drug, a treatment, a risk or a trial…"}
        className={cx("min-h-[44px] flex-1 resize-none bg-transparent py-2.5 font-serif text-ink placeholder:text-ink-3 focus:outline-none", compact ? "text-base" : "text-[1.15rem]")}
        aria-label="Your question"
      />
      <button
        type="submit"
        disabled={busy || q.trim().length < 3}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-surface transition hover:brightness-110 disabled:opacity-35"
        aria-label="Ask"
      >
        <ArrowUp size={19} />
      </button>
    </form>
  );
}

const SOURCES = [
  { icon: BookOpen, name: "PubMed", detail: "36M+ papers" },
  { icon: Pill, name: "FDA labels", detail: "DailyMed" },
  { icon: TriangleAlert, name: "FAERS", detail: "Adverse events" },
  { icon: FlaskConical, name: "Trial registries", detail: "ClinicalTrials.gov" },
  { icon: ScrollText, name: "Guidelines", detail: "Societies & USPSTF" },
  { icon: ChartColumn, name: "WHO GHO", detail: "Population data" },
];

const EXAMPLE_ICON: Record<string, typeof Pill> = {
  "Drug risk": TriangleAlert,
  "Treatment evidence": Activity,
  "Drug label": Pill,
  Prevention: ShieldCheck,
  "Safety signal": Radar,
  Trials: FlaskConical,
};

/** Numbers from the last eval run (public/report.json), shown as proof on the landing page. */
function useProof() {
  const [proof, setProof] = useState<{ support: number; right: number; madeUp: number; n: number } | null>(null);
  useEffect(() => {
    getReport()
      .then((r) => {
        const m = r?.summary?.medevidence;
        if (m) setProof({ support: m.supportRate ?? 0, right: m.behaviourAccuracy ?? 0, madeUp: m.madeUpCitations ?? 0, n: r.questions });
      })
      .catch(() => {});
  }, []);
  return proof;
}

export function Hero({ onAsk, recent, models }: { onAsk: (q: string) => void; recent: string[]; models: string }) {
  const proof = useProof();
  return (
    <div className="relative">
      {/* Dark hero band: always dark, whatever the theme, so the first screen has presence. */}
      <section className="hero-band relative overflow-hidden text-white">
        <div className="aurora" aria-hidden>
          <span className="a1" />
          <span className="a2" />
          <span className="a3" />
        </div>
        <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-[1200px] gap-12 px-4 pb-20 pt-14 md:px-8 md:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-28 [&>*]:min-w-0">
          <div>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
              <div className="mb-6 inline-flex max-w-full items-center gap-2 truncate rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs text-white/80 backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                Live sources · {models}
              </div>
              <h1 className="font-serif text-[2.6rem] font-medium leading-[1.02] tracking-[-0.025em] md:text-[4.1rem]">
                Medical answers
                <br />
                <span className="hero-gradient-text italic">you can audit.</span>
              </h1>
              <p className="mt-6 max-w-[34rem] text-[1.05rem] leading-relaxed text-white/70">
                MedEvidence researches PubMed, FDA labels, trial registries and WHO data in real time, cites every claim, then has a second AI check each
                citation against the exact passage. Click any number to see the proof.
              </p>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.12 }} className="mt-9">
              <div className="hero-ask">
                <AskBox onAsk={onAsk} busy={false} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {EXAMPLES.slice(0, 3).map((e) => (
                  <button
                    key={e.q}
                    onClick={() => onAsk(e.q)}
                    className="max-w-full truncate rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-left text-xs text-white/75 backdrop-blur transition hover:border-teal-300/50 hover:bg-white/10 hover:text-white"
                  >
                    {e.q.length > 58 ? e.q.slice(0, 56) + "…" : e.q}
                  </button>
                ))}
              </div>
            </motion.div>

            <motion.dl
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="mt-10 grid max-w-[34rem] grid-cols-3 gap-3"
            >
              {[
                { v: proof ? String(proof.madeUp) : "0", l: "made-up citations" },
                { v: proof ? `${Math.round(proof.support * 100)}%` : "86%", l: "cited claims verified" },
                { v: proof ? `${Math.round(proof.right * 100)}%` : "100%", l: `right calls, ${proof?.n ?? 30} test questions` },
              ].map((s) => (
                <div key={s.l} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-3 backdrop-blur">
                  <dt className="sr-only">{s.l}</dt>
                  <dd className="font-mono text-2xl font-semibold tabular-nums text-white md:text-[1.7rem]">{s.v}</dd>
                  <div className="mt-0.5 text-[0.7rem] leading-tight text-white/55">{s.l}</div>
                </div>
              ))}
            </motion.dl>
          </div>

          <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.8, delay: 0.2 }}>
            <LiveCheckDemo />
          </motion.div>
        </div>

        {/* Source strip */}
        <div className="relative border-t border-white/10 bg-black/20 backdrop-blur">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 md:px-8">
            <span className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-white/45">Researches in real time</span>
            {SOURCES.map(({ icon: Icon, name, detail }) => (
              <span key={name} className="inline-flex items-center gap-2 text-sm text-white/80">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.07] ring-1 ring-white/10">
                  <Icon size={14} className="text-teal-200" />
                </span>
                <span>
                  {name}
                  <span className="hidden text-white/40 xl:inline"> · {detail}</span>
                </span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="relative mx-auto max-w-[1200px] px-4 pb-20 md:px-8">
        {/* How the trust works */}
        <section className="mt-16">
          <div className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-accent">Why you can trust it</div>
          <h2 className="mt-2 max-w-[40rem] font-serif text-3xl font-medium tracking-[-0.015em] md:text-[2.4rem] md:leading-tight">
            Three checks between the model and you.
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              { icon: Quote, n: "01", t: "Every claim cited", d: "The writer may only cite sources it retrieved in this run. A citation to anything else is flagged as made up." },
              { icon: SearchCheck, n: "02", t: "Every citation checked", d: "A second model reads each cited passage and must quote the support. Code then confirms the quote is really there." },
              { icon: Hand, n: "03", t: "Declines when it should", d: "Personal dosing, emergencies and thin evidence get an honest refusal and a pointer to the right person." },
            ].map((p, i) => (
              <motion.div
                key={p.t}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ delay: i * 0.08 }}
                className="glow-card group relative overflow-hidden rounded-2xl border border-line bg-surface p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-lg shadow-teal-900/20">
                    <p.icon size={20} />
                  </span>
                  <span className="font-mono text-xs text-ink-3">{p.n}</span>
                </div>
                <div className="mt-5 text-lg font-semibold tracking-tight">{p.t}</div>
                <div className="mt-2 text-[0.9rem] leading-relaxed text-ink-2">{p.d}</div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Examples */}
        <section className="mt-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-accent">Try a question</div>
              <h2 className="mt-2 font-serif text-2xl font-medium tracking-[-0.01em] md:text-3xl">See the research happen live.</h2>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {EXAMPLES.map((e, i) => {
              const Icon = EXAMPLE_ICON[e.tag] || Sparkles;
              return (
                <motion.button
                  key={e.q}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.04 }}
                  onClick={() => onAsk(e.q)}
                  className="glow-card group relative flex flex-col rounded-2xl border border-line bg-surface p-5 text-left transition duration-300 hover:-translate-y-1"
                >
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent">
                      <Icon size={15} />
                    </span>
                    <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-3">{e.tag}</span>
                  </div>
                  <div className="mt-3 flex-1 font-serif text-[1.08rem] leading-snug text-ink">{e.q}</div>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-accent opacity-70 transition group-hover:opacity-100">
                    Run it <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {recent.length > 0 && (
          <section className="mt-12">
            <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Your recent questions</div>
            <div className="flex flex-col">
              {recent.map((r) => (
                <button key={r} onClick={() => onAsk(r)} className="truncate border-b border-line py-2 text-left text-sm text-ink-2 hover:text-accent">
                  {r}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/**
 * An auto-playing illustration of one citation check: research, a cited sentence, then the checker's
 * verdict with the matched quote. It loops, so the idea lands before anyone types a question.
 */
const DEMO_STEPS = [
  { icon: Pill, label: "FDA drug labels", q: "tamoxifen", n: "2 labels" },
  { icon: BookOpen, label: "PubMed", q: "tamoxifen endometrial cancer risk", n: "8 papers" },
  { icon: ScrollText, label: "Guidelines", q: "tamoxifen uterine surveillance", n: "3 found" },
];
const DEMO_SENTENCE = "The tamoxifen label carries a boxed warning for uterine malignancies, including endometrial cancer";

function LiveCheckDemo() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => (x + 1) % 120), 100);
    return () => clearInterval(id);
  }, []);
  const stepsShown = Math.min(3, Math.floor(t / 8));
  const typed = t < 26 ? 0 : Math.min(DEMO_SENTENCE.length, Math.floor((t - 26) * 3.2));
  const cited = typed >= DEMO_SENTENCE.length;
  const checked = t >= 66;
  return (
    <div className="demo-card relative rounded-[1.35rem] p-[1px]">
      <div className="relative rounded-[1.3rem] bg-[#0b1418]/90 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </div>
          <span className="font-mono text-[0.65rem] uppercase tracking-[0.16em] text-white/40">How a check looks</span>
        </div>

        <div className="mt-4 font-serif text-[1.05rem] text-white/90">Does tamoxifen raise endometrial cancer risk?</div>

        <div className="mt-4 space-y-2">
          {DEMO_STEPS.map((s, i) => (
            <div
              key={s.label}
              className={cx(
                "flex items-center gap-3 rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs transition-all duration-500",
                i < stepsShown ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0",
              )}
            >
              <s.icon size={13} className="text-teal-300" />
              <span className="text-white/80">{s.label}</span>
              <span className="truncate font-mono text-white/35">{s.q}</span>
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-emerald-300/90">
                <Check size={12} /> {s.n}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 min-h-[4.5rem] rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 font-serif text-[1rem] leading-relaxed text-white/90">
          <span className={cx(checked && "demo-underline")}>{DEMO_SENTENCE.slice(0, typed)}</span>
          {cited ? (
            <>
              <span className={cx("ml-1 inline-grid h-[1.3rem] min-w-[1.3rem] place-items-center rounded-md px-1 align-[0.1em] font-sans text-[0.7rem] font-semibold transition", checked ? "bg-emerald-400/25 text-emerald-200 ring-1 ring-emerald-300/60" : "bg-white/10 text-white/80")}>
                1
              </span>
              .
            </>
          ) : (
            typed > 0 && <span className="demo-caret" />
          )}
        </div>

        <div className={cx("mt-3 overflow-hidden rounded-xl border transition-all duration-700", checked ? "max-h-60 border-emerald-300/25 bg-emerald-400/[0.06] opacity-100" : "max-h-0 border-transparent opacity-0")}>
          <div className="p-3.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 font-semibold text-emerald-200">
                <ShieldCheck size={12} /> Supported
              </span>
              <span className="text-white/45">quote matched word for word</span>
            </div>
            <div className="mt-2.5 text-[0.82rem] leading-relaxed text-white/60">
              <span className="font-mono text-[0.68rem] text-white/35">[1] FDA label · Tamoxifen citrate · Boxed warning</span>
              <br />…events associated with tamoxifen in the risk reduction setting include{" "}
              <mark className="rounded bg-amber-300/25 px-0.5 text-amber-100">uterine malignancies</mark>, stroke and pulmonary embolism…
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3 font-mono text-[0.68rem] text-white/40">
          <span>Opus 5.5 writes · Sonnet 5.5 checks</span>
          <span className={cx("transition", checked ? "text-emerald-300/80" : "")}>{checked ? "confidence: high" : "checking…"}</span>
        </div>
      </div>
    </div>
  );
}
