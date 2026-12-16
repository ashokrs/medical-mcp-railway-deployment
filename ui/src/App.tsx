import { Lock, LockOpen, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AskBox, Hero } from "./components/AskBox";
import { Gate } from "./components/Gate";
import { RunView } from "./components/RunView";
import { getConfig, loadCredential, saveCredential, type Credential } from "./lib/api";
import { cx, shortModel } from "./lib/look";
import type { ServerConfig } from "./lib/types";
import { useAsk } from "./lib/useAsk";
import { Explore } from "./screens/Explore";
import { HowItWorks } from "./screens/HowItWorks";
import { Report } from "./screens/Report";

type Screen = "ask" | "explore" | "report" | "how";

function readHash(): { screen: Screen; q: string } {
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const screen = (["explore", "report", "how"].includes(path || "") ? path : "ask") as Screen;
  return { screen, q: new URLSearchParams(query || "").get("q") || "" };
}

const RECENT_KEY = "me-recent";

export default function App() {
  const [{ screen, q }, setRoute] = useState(readHash);
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [cred, setCred] = useState<Credential | null>(loadCredential);
  const [gate, setGate] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>(() => JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"));
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const { run, start, stop, reset } = useAsk();

  useEffect(() => {
    getConfig().then(setConfig).catch(() => setConfig(null));
    const on = () => setRoute(readHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const needsUnlock = (c: Credential | null) => Boolean(config && !config.server_key && !c);

  const ask = useCallback(
    (question: string, c: Credential | null = cred) => {
      if (needsUnlock(c)) {
        setPending(question);
        setGate(true);
        return;
      }
      setRecent((r) => {
        const next = [question, ...r.filter((x) => x !== question)].slice(0, 6);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        return next;
      });
      history.replaceState(null, "", `#/?q=${encodeURIComponent(question)}`);
      window.scrollTo({ top: 0 });
      start(question, c);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cred, config, start],
  );

  // A shared link (#/?q=...) runs its question once the server settings are known.
  useEffect(() => {
    if (config && screen === "ask" && q && q !== run.question && run.status !== "running") ask(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, q, screen]);

  useEffect(() => {
    if (run.status === "error" && ["wrong_password", "need_password", "auth", "locked"].includes(run.error?.code || "")) {
      saveCredential(null);
      setCred(null);
    }
  }, [run.status, run.error]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("me-theme", next ? "dark" : "light");
  };

  const go = (s: Screen) => {
    location.hash = s === "ask" ? "#/" : `#/${s}`;
    if (s === "ask" && run.status !== "running") reset();
  };

  const unlocked = config?.server_key || Boolean(cred);
  const models = config ? `${shortModel(config.answer_model)} writes · ${shortModel(config.verify_model)} checks every citation` : "Claude writes · a second model checks";

  return (
    <div className="min-h-screen">
      {/* The bar always uses the dark palette (class "dark" scopes it), so it reads as one piece with the hero. */}
      <header className="dark sticky top-0 z-30 border-b border-white/10 bg-[#061015]/85 text-ink backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 md:px-8">
          <button onClick={() => go("ask")} className="flex items-center gap-2" aria-label="MedEvidence home">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            <span className="font-serif text-[1.25rem] font-semibold tracking-tight">
              Med<span className="text-accent">Evidence</span>
            </span>
          </button>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            <NavLink active={screen === "ask"} onClick={() => go("ask")}>Ask</NavLink>
            <NavLink active={screen === "explore"} onClick={() => go("explore")}>Explore sources</NavLink>
            <NavLink active={screen === "report"} onClick={() => go("report")}>Report card</NavLink>
            <NavLink active={screen === "how"} onClick={() => go("how")}>How it works</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {config && !config.server_key && (
              <button
                onClick={() => (cred ? (saveCredential(null), setCred(null)) : setGate(true))}
                className={cx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs", unlocked ? "text-ok" : "border border-line text-ink-2")}
                title={cred ? "Unlocked in this browser. Click to forget." : "Unlock"}
              >
                {unlocked ? <LockOpen size={13} /> : <Lock size={13} />}
                <span className="hidden sm:inline">{unlocked ? "Unlocked" : "Unlock"}</span>
              </button>
            )}
            <button onClick={toggleTheme} className="rounded-full p-2 text-ink-2 hover:bg-sunken" aria-label="Switch theme">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
        <nav className="scrollbar-thin flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">
          <NavLink active={screen === "ask"} onClick={() => go("ask")}>Ask</NavLink>
          <NavLink active={screen === "explore"} onClick={() => go("explore")}>Explore</NavLink>
          <NavLink active={screen === "report"} onClick={() => go("report")}>Report card</NavLink>
          <NavLink active={screen === "how"} onClick={() => go("how")}>How it works</NavLink>
        </nav>
      </header>

      {screen === "ask" &&
        (run.status === "idle" ? (
          <Hero onAsk={ask} recent={recent} models={models} />
        ) : (
          <>
            <RunView run={run} onStop={stop} onRetry={() => ask(run.question)} onUnlock={() => { setPending(run.question); setGate(true); }} />
            {run.status !== "running" && (
              <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/70 bg-paper/85 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
                <div className="mx-auto max-w-[760px]">
                  <AskBox key={run.question} onAsk={ask} busy={false} compact />
                </div>
              </div>
            )}
          </>
        ))}
      {screen === "explore" && <Explore />}
      {screen === "report" && <Report />}
      {screen === "how" && <HowItWorks config={config} />}

      <Gate
        open={gate}
        passwordRequired={Boolean(config?.password_required)}
        onClose={() => {
          setGate(false);
          setPending(null);
        }}
        onUnlocked={(c) => {
          saveCredential(c);
          setCred(c);
          setGate(false);
          if (pending) {
            const p = pending;
            setPending(null);
            location.hash = "#/";
            ask(p, c);
          }
        }}
      />
    </div>
  );
}

function NavLink({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "shrink-0 rounded-full px-3 py-1.5 text-[0.84rem] transition",
        active ? "bg-ink text-paper" : "text-ink-2 hover:bg-sunken hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
