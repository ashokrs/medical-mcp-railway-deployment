import { AnimatePresence, motion } from "motion/react";
import { Brain, Check, ChevronDown, Loader, X } from "lucide-react";
import { useState } from "react";
import { cx, seconds, TOOL_ICON } from "../lib/look";
import type { Source } from "../lib/types";
import type { TraceItem } from "../lib/useAsk";

/** The live research log: Claude's short reasoning notes and every source call with what it returned. */
export function Trace({ items, sources, running }: { items: TraceItem[]; sources: Record<string, Source>; running: boolean }) {
  if (!items.length) {
    return (
      <div className="flex items-center gap-2 px-1 py-3 text-sm text-ink-3">
        <Loader size={14} className="animate-spin" /> <span className="shimmer-text">Planning which sources to search…</span>
      </div>
    );
  }
  return (
    <ol className="relative space-y-1">
      <span className="absolute bottom-3 left-[13px] top-3 w-px bg-line" aria-hidden />
      <AnimatePresence initial={false}>
        {items.map((item, i) => (
          <motion.li
            key={item.kind === "tool" ? item.id : `t${i}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="relative"
          >
            {item.kind === "thinking" ? (
              <Thought text={item.text} live={running && i === items.length - 1} />
            ) : (
              <ToolRow item={item} sources={sources} />
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}

function Thought({ text, live }: { text: string; live: boolean }) {
  const [open, setOpen] = useState(false);
  const clean = text.trim();
  const short = clean.length > 180 && !open;
  return (
    <div className="flex gap-3 py-1.5">
      <div className="z-10 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-3">
        <Brain size={13} className={live ? "animate-pulse text-accent" : ""} />
      </div>
      <button onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left text-[0.82rem] italic leading-relaxed text-ink-2">
        {short ? `${clean.slice(0, 180)}…` : clean}
        {clean.length > 180 && <ChevronDown size={12} className={cx("ml-1 inline transition", open && "rotate-180")} />}
      </button>
    </div>
  );
}

function ToolRow({ item, sources }: { item: Extract<TraceItem, { kind: "tool" }>; sources: Record<string, Source> }) {
  const Icon = TOOL_ICON[item.name] || Brain;
  const [where, ...rest] = item.label.split(": ");
  return (
    <div className="flex gap-3 py-1.5">
      <div
        className={cx(
          "z-10 grid h-[27px] w-[27px] shrink-0 place-items-center rounded-full border",
          item.state === "running" && "border-accent/50 bg-accent-soft text-accent",
          item.state === "ok" && "border-line bg-surface text-accent",
          item.state === "fail" && "border-bad/40 bg-bad-soft text-bad",
        )}
      >
        {item.state === "running" ? <Loader size={13} className="animate-spin" /> : <Icon size={13} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 text-[0.84rem]">
          <span className="font-semibold text-ink">{where}</span>
          {item.ms != null && <span className="ml-auto shrink-0 font-mono text-[0.68rem] text-ink-3">{seconds(item.ms)}</span>}
        </div>
        <div className="truncate font-mono text-[0.74rem] text-ink-2">{rest.join(": ")}</div>
        {item.state !== "running" && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {item.state === "fail" ? (
              <span className="inline-flex items-center gap-1 text-[0.72rem] text-bad">
                <X size={11} /> {item.error || "failed"}
              </span>
            ) : item.sourceIds.length === 0 ? (
              <span className="text-[0.72rem] text-ink-3">no matches</span>
            ) : (
              <>
                <Check size={11} className="text-ok" />
                {item.sourceIds.map((id) => (
                  <span key={id} title={sources[id]?.title} className="rounded bg-sunken px-1 font-mono text-[0.66rem] text-ink-2">
                    {id}
                  </span>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
