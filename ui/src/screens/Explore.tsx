import { motion } from "motion/react";
import { ArrowRight, BookOpen, ChartColumn, ExternalLink, Loader, Pill, Search, Tags } from "lucide-react";
import { useState } from "react";
import { postJson } from "../lib/api";
import { cx } from "../lib/look";

type Tool = "drugs" | "literature" | "stats" | "names";

const TOOLS: { id: Tool; name: string; icon: typeof Pill; hint: string; placeholder: string; example: string }[] = [
  { id: "drugs", name: "FDA drug labels", icon: Pill, hint: "openFDA", placeholder: "Drug name, e.g. metformin", example: "atorvastatin" },
  { id: "literature", name: "Medical literature", icon: BookOpen, hint: "PubMed", placeholder: "Topic, e.g. SGLT2 heart failure", example: "GLP-1 receptor agonist weight loss" },
  { id: "stats", name: "Health statistics", icon: ChartColumn, hint: "WHO GHO", placeholder: "Indicator, e.g. Life expectancy at birth", example: "Life expectancy at birth" },
  { id: "names", name: "Drug names", icon: Tags, hint: "RxNorm", placeholder: "Brand or generic, e.g. Lipitor", example: "Lipitor" },
];

/** Direct searches of each source, without Claude: fast, free, and handy for showing the raw data. */
export function Explore() {
  const [tool, setTool] = useState<Tool>("drugs");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<any>(null);
  const t = TOOLS.find((x) => x.id === tool)!;

  const run = async (q = query) => {
    if (!q.trim()) return;
    setQuery(q);
    setBusy(true);
    setError("");
    setData(null);
    try {
      const r =
        tool === "drugs"
          ? await postJson("/api/drugs/search", { query: q, limit: 8 })
          : tool === "literature"
            ? await postJson("/api/literature/search", { query: q, max_results: 10 })
            : tool === "stats"
              ? await postJson("/api/health/statistics", { indicator: q, country: country || undefined, limit: 20 })
              : await postJson("/api/drugs/nomenclature", { query: q });
      setData(r.data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-24 pt-8 md:px-8 md:pt-12">
      <h1 className="font-serif text-[2rem] font-medium tracking-tight md:text-[2.6rem]">Explore the sources</h1>
      <p className="mt-2 max-w-[40rem] text-ink-2">
        The same live sources the answer engine uses, searched directly. No AI in the loop: this is the raw data Claude reads.
      </p>

      <div className="mt-7 grid grid-cols-2 gap-2 md:grid-cols-4">
        {TOOLS.map(({ id, name, icon: Icon, hint }) => (
          <button
            key={id}
            onClick={() => {
              setTool(id);
              setData(null);
              setError("");
              setQuery("");
            }}
            className={cx(
              "flex items-center gap-3 rounded-xl border p-3 text-left transition",
              tool === id ? "border-accent/50 bg-accent-soft" : "border-line bg-surface hover:border-accent/30",
            )}
          >
            <Icon size={18} className="text-accent" />
            <span>
              <span className="block text-sm font-semibold">{name}</span>
              <span className="block text-xs text-ink-3">{hint}</span>
            </span>
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent/50">
          <Search size={16} className="text-ink-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.placeholder} className="h-12 flex-1 bg-transparent text-[16px] focus:outline-none" />
        </div>
        {tool === "stats" && (
          <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 3))} placeholder="Country (ISO3)" className="h-12 rounded-xl border border-line bg-surface px-3 text-[16px] sm:w-40" />
        )}
        <button className="flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 font-medium text-surface disabled:opacity-40" disabled={busy}>
          {busy ? <Loader size={16} className="animate-spin" /> : <ArrowRight size={16} />} Search
        </button>
      </form>
      {!data && !busy && (
        <button onClick={() => run(t.example)} className="mt-2 text-sm text-accent hover:underline">
          Try “{t.example}”
        </button>
      )}

      {error && <p className="mt-4 text-bad">{error}</p>}
      {busy && (
        <div className="mt-6 grid gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-sunken" />
          ))}
        </div>
      )}
      {data && <Results tool={tool} data={data} />}

      <p className="mt-12 text-sm text-ink-3">
        Looking for the earlier dashboard with the breast-cancer overview?{" "}
        <a href="/classic/" className="text-accent hover:underline">
          Open the classic dashboard
        </a>
        .
      </p>
    </div>
  );
}

function Results({ tool, data }: { tool: Tool; data: any }) {
  const list: any[] = data.drugs || data.articles || data.statistics || [];
  if (!list.length) return <p className="mt-6 text-ink-2">No results. Try a different spelling or a broader term.</p>;
  return (
    <div className="mt-6">
      <div className="mb-2 text-xs uppercase tracking-wider text-ink-3">{list.length} results</div>
      {tool === "stats" ? (
        <StatsTable rows={list} />
      ) : (
        <div className="grid gap-2">
          {list.map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="rounded-xl border border-line bg-surface p-4"
            >
              {tool === "drugs" && <DrugCard d={item} />}
              {tool === "literature" && <ArticleCard a={item} />}
              {tool === "names" && (
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium">{item.name}</span>
                  <span className="font-mono text-xs text-ink-3">
                    RXCUI {item.rxcui} · {item.tty}
                  </span>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function DrugCard({ d }: { d: any }) {
  const label = d.originalData || {};
  const sections: [string, string][] = [
    ["indications_and_usage", "Indications"],
    ["boxed_warning", "Boxed warning"],
    ["warnings_and_cautions", "Warnings"],
    ["adverse_reactions", "Adverse reactions"],
  ];
  return (
    <details>
      <summary className="flex cursor-pointer list-none flex-wrap items-baseline gap-2">
        <span className="font-semibold">{d.brandName}</span>
        <span className="text-sm text-ink-2">{d.genericName}</span>
        <span className="ml-auto text-xs text-ink-3">
          {d.manufacturer} · {d.route} · NDC {d.ndc}
        </span>
      </summary>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-2">
        {sections
          .filter(([k]) => label[k]?.[0])
          .map(([k, name]) => (
            <p key={k}>
              <span className={cx("font-semibold", k === "boxed_warning" ? "text-bad" : "text-ink")}>{name}: </span>
              {String(label[k][0]).slice(0, 600)}
              {String(label[k][0]).length > 600 ? "…" : ""}
            </p>
          ))}
      </div>
    </details>
  );
}

function ArticleCard({ a }: { a: any }) {
  return (
    <details>
      <summary className="cursor-pointer list-none">
        <div className="font-serif text-[1.05rem] font-medium leading-snug">{a.title}</div>
        <div className="mt-1 text-xs text-ink-3">
          {a.journal} · {a.publicationYear || a.publicationDate} · PMID {a.pmid}
        </div>
      </summary>
      <p className="mt-3 font-serif leading-relaxed text-ink-2">{a.abstract}</p>
      <a href={`https://pubmed.ncbi.nlm.nih.gov/${a.pmid}/`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-accent hover:underline">
        PubMed <ExternalLink size={12} />
      </a>
    </details>
  );
}

function StatsTable({ rows }: { rows: any[] }) {
  const max = Math.max(...rows.map((r) => Number(r.numericValue) || 0), 1);
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="border-b border-line px-4 py-3 text-sm font-semibold">{rows[0]?.indicator}</div>
      <div className="divide-y divide-line">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[4rem_4rem_1fr_5rem] items-center gap-3 px-4 py-2 text-sm">
            <span className="font-mono">{r.country}</span>
            <span className="font-mono text-ink-3">{r.year}</span>
            <span className="flex items-center gap-2">
              <span className="h-2 rounded-full bg-accent/70" style={{ width: `${((Number(r.numericValue) || 0) / max) * 100}%` }} />
              <span className="truncate text-xs text-ink-3">{r.comments}</span>
            </span>
            <span className="text-right font-mono tabular-nums">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
