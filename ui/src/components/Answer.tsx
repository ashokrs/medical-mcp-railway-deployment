import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, CircleX, ExternalLink, Quote, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { citedIds, sentences } from "../lib/claims";
import { cx, KIND_ICON, TIER, VERDICT } from "../lib/look";
import type { ClaimCheck, Source, Verification } from "../lib/types";

interface Inspect {
  sourceId: string;
  claim?: ClaimCheck;
  rect: DOMRect;
}

interface Ctx {
  sources: Record<string, Source>;
  byText: Map<string, ClaimCheck>;
  open: (i: Inspect) => void;
  activeClaim?: number;
}

/** The answer, rendered from its Markdown, with each cited sentence tied to its check. */
export function AnswerBody({ markdown, sources, verification, streaming, marks }: {
  markdown: string;
  sources: Record<string, Source>;
  verification?: Verification;
  streaming: boolean;
  marks: boolean;
}) {
  const [inspect, setInspect] = useState<Inspect | null>(null);
  const byText = useMemo(() => new Map((verification?.claims || []).map((c) => [c.text, c])), [verification]);
  const ctx: Ctx = { sources, byText, open: setInspect, ...(inspect?.claim ? { activeClaim: inspect.claim.n } : {}) };
  const blocks = useMemo(() => parseBlocks(markdown), [markdown]);

  return (
    <div className={cx("font-serif text-[1.13rem] leading-[1.72] text-ink", marks && verification && "marks")}>
      {blocks.map((b, i) => {
        const last = i === blocks.length - 1 && streaming;
        if (b.kind === "h")
          return (
            <h3 key={i} className="mt-7 mb-2 font-sans text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-accent first:mt-0">
              {b.text}
            </h3>
          );
        if (b.kind === "ul")
          return (
            <ul key={i} className="my-3 space-y-2.5">
              {b.items.map((item, j) => (
                <li key={j} className={cx("relative pl-5", last && j === b.items.length - 1 && "caret")}>
                  <span className="absolute left-0 top-[0.72em] h-1.5 w-1.5 rounded-full bg-ink-3/60" />
                  <Line text={item} ctx={ctx} />
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i} className={cx("my-3", last && "caret")}>
            <Line text={b.text} ctx={ctx} />
          </p>
        );
      })}
      {streaming && blocks.length === 0 && <p className="caret" />}
      <Inspector inspect={inspect} sources={sources} onClose={() => setInspect(null)} />
    </div>
  );
}

type Block = { kind: "h"; text: string } | { kind: "p"; text: string } | { kind: "ul"; items: string[] };

function parseBlocks(md: string): Block[] {
  const out: Block[] = [];
  for (const raw of md.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) {
      out.push({ kind: "h", text: h[1]! });
      continue;
    }
    const li = line.match(/^(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (li) {
      const prev = out[out.length - 1];
      if (prev?.kind === "ul") prev.items.push(li[1]!);
      else out.push({ kind: "ul", items: [li[1]!] });
      continue;
    }
    out.push({ kind: "p", text: line });
  }
  return out;
}

function Line({ text, ctx }: { text: string; ctx: Ctx }) {
  return (
    <>
      {sentences(text).map((s, i) => {
        const claim = ctx.byText.get(s);
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            <span className={cx("claim", claim && `claim-${claim.verdict}`, claim && ctx.activeClaim === claim.n && "claim-active")}>
              {inline(s, ctx, claim)}
            </span>
          </Fragment>
        );
      })}
    </>
  );
}

function inline(text: string, ctx: Ctx, claim?: ClaimCheck): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+?\*\*|\[S\d+(?:\s*[,;]\s*S\d+)*\])/g);
  return parts.map((part, i) => {
    // Bold text can hold citations too ("**Rates by group [S10]:**"), so render its inside the same way.
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i} className="font-semibold">{inline(part.slice(2, -2), ctx, claim)}</strong>;
    if (/^\[S\d/.test(part))
      return (
        <span key={i} className="whitespace-nowrap">
          {citedIds(part).map((id) => (
            <Chip key={id} id={id} ctx={ctx} {...(claim ? { claim } : {})} />
          ))}
        </span>
      );
    return <Fragment key={i}>{part.replace(/\*([^*]+)\*/g, "$1")}</Fragment>;
  });
}

function Chip({ id, ctx, claim }: { id: string; ctx: Ctx; claim?: ClaimCheck }) {
  const known = Boolean(ctx.sources[id]);
  const verdict = claim?.verdict;
  const tone = !known
    ? "bg-bad-soft text-bad ring-bad/40"
    : verdict && verdict !== "unchecked"
      ? `${VERDICT[verdict].soft} ${VERDICT[verdict].text} ring-current/30`
      : "bg-accent-soft text-accent ring-accent/25";
  return (
    <button
      type="button"
      onClick={(e) => ctx.open({ sourceId: id, ...(claim ? { claim } : {}), rect: (e.currentTarget as HTMLElement).getBoundingClientRect() })}
      className={cx(
        "mx-[1px] inline-flex -translate-y-[1px] items-center rounded-[5px] px-1.5 py-[1px] align-baseline font-mono text-[0.68rem] font-medium ring-1 transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-accent",
        tone,
      )}
      aria-label={`Source ${id}`}
    >
      {id.slice(1)}
    </button>
  );
}

function useIsPhone() {
  const [phone, setPhone] = useState(() => matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const m = matchMedia("(max-width: 767px)");
    const on = () => setPhone(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

function Inspector({ inspect, sources, onClose }: { inspect: Inspect | null; sources: Record<string, Source>; onClose: () => void }) {
  const phone = useIsPhone();
  useEffect(() => {
    if (!inspect) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const scroll = () => !phone && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scroll);
    };
  }, [inspect, onClose, phone]);

  const source = inspect ? sources[inspect.sourceId] : undefined;
  let style: React.CSSProperties = {};
  if (inspect && !phone) {
    const width = 420;
    const left = Math.min(Math.max(12, inspect.rect.left - 40), window.innerWidth - width - 12);
    const below = inspect.rect.bottom + 10;
    const flip = below + 360 > window.innerHeight;
    style = flip ? { left, bottom: window.innerHeight - inspect.rect.top + 10, width } : { left, top: below, width };
  }

  return (
    <AnimatePresence>
      {inspect && (
        <>
          <motion.div
            key="scrim"
            className={cx("fixed inset-0 z-40", phone ? "bg-black/35 backdrop-blur-[2px]" : "")}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            key="card"
            role="dialog"
            aria-label="Source"
            className={cx(
              "fixed z-50 overflow-hidden border border-line bg-surface font-sans text-ink shadow-2xl shadow-black/15",
              phone ? "inset-x-0 bottom-0 max-h-[78vh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]" : "max-h-[60vh] rounded-xl",
            )}
            style={style}
            initial={phone ? { y: "100%" } : { opacity: 0, y: 6, scale: 0.98 }}
            animate={phone ? { y: 0 } : { opacity: 1, y: 0, scale: 1 }}
            exit={phone ? { y: "100%" } : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
          >
            {phone && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />}
            <SourceDetail id={inspect.sourceId} source={source} {...(inspect.claim ? { claim: inspect.claim } : {})} onClose={onClose} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function SourceDetail({ id, source, claim, onClose }: { id: string; source?: Source; claim?: ClaimCheck; onClose?: () => void }) {
  if (!source) {
    return (
      <div className="p-5">
        <div className="flex items-center gap-2 font-semibold text-bad">
          <CircleX size={18} /> [{id}] was never retrieved
        </div>
        <p className="mt-2 text-sm text-ink-2">The answer cites an id that no tool returned. The check counts this as a made-up citation.</p>
      </div>
    );
  }
  const Icon = KIND_ICON[source.kind];
  const tier = TIER[source.evidence.tier];
  const quote = claim && claim.sourceId === source.id ? claim.quote : "";
  return (
    <div className="scrollbar-thin flex max-h-[inherit] flex-col overflow-y-auto">
      <div className="flex items-start gap-3 border-b border-line p-4 pb-3">
        <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
          <Icon size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[0.7rem] font-medium uppercase tracking-wider text-ink-3">
            <span className="font-mono text-ink-2">{source.id}</span>
            <span>·</span>
            <span>{source.origin}</span>
            <span className={cx("ml-1 rounded px-1.5 py-[1px] font-mono text-[0.62rem] normal-case tracking-normal", tier.cls)}>
              {tier.short === "·" ? "context" : `tier ${tier.short}`}
            </span>
          </div>
          <div className="mt-1 text-[0.95rem] font-semibold leading-snug">{source.title}</div>
          {source.byline && <div className="mt-0.5 text-xs text-ink-3">{source.byline}</div>}
          <div className="mt-1 text-xs text-ink-2">{source.evidence.label}</div>
        </div>
        {onClose && (
          <button onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-sunken hover:text-ink" aria-label="Close">
            <X size={16} />
          </button>
        )}
      </div>

      {claim && claim.verdict !== "unchecked" && (
        <div className={cx("mx-4 mt-3 rounded-lg p-3 text-sm", VERDICT[claim.verdict].soft)}>
          <div className={cx("flex items-center gap-1.5 font-semibold", VERDICT[claim.verdict].text)}>
            {claim.verdict === "supported" ? <CircleCheck size={15} /> : claim.verdict === "partial" ? <CircleAlert size={15} /> : <CircleX size={15} />}
            {VERDICT[claim.verdict].label}
            {claim.quoteFound && <span className="ml-auto text-[0.7rem] font-medium opacity-80">quote found word for word</span>}
          </div>
          {claim.note && <div className="mt-1 text-ink-2">{claim.note}</div>}
        </div>
      )}

      <div className="p-4 pt-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-wider text-ink-3">
          <Quote size={12} /> Passage the answer saw
        </div>
        <p className="font-serif text-[0.95rem] leading-relaxed text-ink-2">
          <Highlighted passage={source.passage} quote={quote} />
        </p>
        {source.url && (
          <a href={source.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
            Open the original <ExternalLink size={13} />
          </a>
        )}
      </div>
    </div>
  );
}

function Highlighted({ passage, quote }: { passage: string; quote: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, [quote]);
  if (!quote) return <>{passage}</>;
  const at = passage.toLowerCase().indexOf(quote.toLowerCase().replace(/\s+/g, " ").trim());
  if (at < 0) {
    return (
      <>
        <mark ref={ref} className="quote">“{quote}”</mark>
        <br />
        <span className="mt-2 block">{passage}</span>
      </>
    );
  }
  return (
    <>
      {passage.slice(0, at)}
      <mark ref={ref} className="quote">{passage.slice(at, at + quote.length)}</mark>
      {passage.slice(at + quote.length)}
    </>
  );
}
