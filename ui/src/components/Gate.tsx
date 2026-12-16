import { AnimatePresence, motion } from "motion/react";
import { KeyRound, Loader, Lock, X } from "lucide-react";
import { useState } from "react";
import { checkCredential, type Credential } from "../lib/api";

/** Asks once for the demo password, or a visitor's own Anthropic key, and checks it before saving. */
export function Gate({ open, onClose, onUnlocked, passwordRequired }: { open: boolean; onClose: () => void; onUnlocked: (c: Credential) => void; passwordRequired: boolean }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    const v = value.trim();
    if (!v) return;
    const cred: Credential = { kind: v.startsWith("sk-ant-") ? "key" : "password", value: v };
    setBusy(true);
    setError("");
    try {
      const r = await checkCredential(cred);
      if (r.ok === false) setError(r.reason || "That did not work.");
      else {
        setValue("");
        onUnlocked(cred);
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            initial={{ y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.98 }}
            className="relative w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <button type="button" onClick={onClose} className="absolute right-3 top-3 rounded-md p-1 text-ink-3 hover:bg-sunken" aria-label="Close">
              <X size={16} />
            </button>
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent">
              <Lock size={20} />
            </div>
            <h2 className="mt-4 font-serif text-2xl">Unlock the demo</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
              {passwordRequired
                ? "Enter the demo password to use this server's Claude key, or paste your own Anthropic key (sk-ant-…)."
                : "This server has no Claude key of its own. Paste your Anthropic key (sk-ant-…) to ask questions."}{" "}
              It is stored only in this browser.
            </p>
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-line bg-paper px-3 focus-within:border-accent/50">
              <KeyRound size={16} className="text-ink-3" />
              <input
                autoFocus
                type="password"
                autoComplete="current-password"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={passwordRequired ? "Demo password or sk-ant-…" : "sk-ant-…"}
                className="h-11 flex-1 bg-transparent text-[16px] focus:outline-none"
              />
            </div>
            {error && <p className="mt-2 text-sm text-bad">{error}</p>}
            <button disabled={busy || !value.trim()} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent font-medium text-surface disabled:opacity-40">
              {busy && <Loader size={15} className="animate-spin" />} Unlock
            </button>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
