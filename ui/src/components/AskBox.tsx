import { motion } from "motion/react";
import { ArrowUp, BookOpen, ChartColumn, FlaskConical, Pill, ScrollText, ShieldCheck, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  { icon: BookOpen, name: "PubMed" },
  { icon: Pill, name: "FDA labels" },
  { icon: TriangleAlert, name: "Adverse events" },
  { icon: FlaskConical, name: "Trial registries" },
  { icon: ScrollText, name: "Guidelines" },
  { icon: ChartColumn, name: "WHO data" },
];

export function Hero({ onAsk, recent, models }: { onAsk: (q: string) => void; recent: string[]; models: string }) {
  return (
    <div className="relative">
      <div className="paper-grid pointer-events-none absolute inset-x-0 top-0 h-[520px]" aria-hidden />
      <div className="relative mx-auto max-w-[860px] px-4 pb-20 pt-12 md:px-8 md:pt-24">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1 text-xs text-ink-2 backdrop-blur">
            <Sparkles size={12} className="text-gold" /> {models}
          </div>
          <h1 className="font-serif text-[2.4rem] font-medium leading-[1.05] tracking-[-0.02em] text-ink md:text-[3.6rem]">
            Ask the medical literature.
            <br />
            <span className="italic text-accent">Check every word of the answer.</span>
          </h1>
          <p className="mt-5 max-w-[38rem] text-[1.02rem] leading-relaxed text-ink-2">
            MedEvidence searches live medical sources, writes an answer where every claim carries a citation, then has a second model check each citation
            against the passage it points to. When the evidence is thin, it says so.
          </p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.1 }} className="mt-9">
          <AskBox onAsk={onAsk} busy={false} />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-xs text-ink-3">
            <span className="font-medium text-ink-2">Searches</span>
            {SOURCES.map(({ icon: Icon, name }) => (
              <span key={name} className="inline-flex items-center gap-1">
                <Icon size={12} /> {name}
              </span>
            ))}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="mt-10">
          <div className="mb-3 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Try one</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {EXAMPLES.map((e, i) => (
              <motion.button
                key={e.q}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.05 }}
                onClick={() => onAsk(e.q)}
                className="group rounded-xl border border-line bg-surface/80 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-md"
              >
                <div className="text-[0.66rem] font-semibold uppercase tracking-wider text-accent">{e.tag}</div>
                <div className="mt-1 font-serif text-[1rem] leading-snug text-ink">{e.q}</div>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {recent.length > 0 && (
          <div className="mt-10">
            <div className="mb-2 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-ink-3">Your recent questions</div>
            <div className="flex flex-col">
              {recent.map((r) => (
                <button key={r} onClick={() => onAsk(r)} className="truncate border-b border-line py-2 text-left text-sm text-ink-2 hover:text-accent">
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-14 grid gap-3 sm:grid-cols-3">
          {[
            { t: "Every claim cited", d: "The answer may only cite sources it retrieved in this run. Made-up citations are caught." },
            { t: "Every citation checked", d: "A second model reads each cited passage. Code then finds the supporting quote word for word." },
            { t: "Declines when unsure", d: "Personal medical decisions, emergencies and thin evidence get an honest refusal." },
          ].map((p) => (
            <div key={p.t} className="rounded-xl border border-line bg-surface/60 p-4">
              <ShieldCheck size={16} className="text-accent" />
              <div className="mt-2 text-sm font-semibold">{p.t}</div>
              <div className="mt-1 text-[0.82rem] leading-relaxed text-ink-2">{p.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
