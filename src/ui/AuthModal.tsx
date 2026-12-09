import { useState } from "react";
import { createPortal } from "react-dom";
import { login, register } from "../api/auth";

export type AuthMode = "login" | "register";

const MIN_PASSWORD_LENGTH = 8; // from the auth contract

interface AuthModalProps {
  mode: AuthMode;
  onClose: () => void;
  // Called after a successful login/register; the app reconnects.
  onDone: () => void;
}

export function AuthModal({ mode, onClose, onDone }: AuthModalProps) {
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";

  const submit = async () => {
    setError(null);
    if (!userName.trim() || !password) {
      setError("Enter a username and password.");
      return;
    }
    if (isRegister && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (isRegister && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      if (isRegister) await register(userName.trim(), password, confirm);
      else await login(userName.trim(), password);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const input =
    "w-full rounded-lg border border-white/10 bg-white/10 px-3 py-2 text-sm outline-none transition placeholder:text-white/40 focus:border-white/30 focus:bg-white/15";

  // Rendered into <body> so no parent can clip it or stack above it.
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 1000, backgroundColor: "rgba(0,0,0,0.6)" }}
    >
      <div
        className="max-h-[85vh] w-full max-w-xs overflow-y-auto rounded-xl border border-white/10 p-5 shadow-xl"
        style={{ backgroundColor: "#171a21" }}
      >
        <div className="mb-3 text-lg font-bold">
          {isRegister ? "Create account" : "Log in"}
        </div>
        {isRegister ? (
          <div className="mb-3 rounded-lg border border-white/10 bg-white/5 p-2 text-xs text-white/70">
            <div className="mb-1 font-bold text-white/90">
              Registered players get:
            </div>
            <ul className="list-disc pl-4">
              <li>A higher energy cap</li>
              <li>Faster energy regeneration</li>
              <li>Your current seeds, kept</li>
            </ul>
          </div>
        ) : (
          <div className="mb-3 rounded-lg border border-orange-400/20 bg-orange-400/10 p-2 text-xs text-orange-200">
            Logging in leaves this guest account behind, and a guest account
            can't be recovered. To keep your seeds, register instead.
          </div>
        )}
        <div className="flex flex-col gap-2">
          <input
            className={input}
            placeholder="Username"
            autoFocus
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
          />
          <input
            className={input}
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) =>
              !isRegister && e.key === "Enter" && void submit()
            }
          />
          {isRegister && (
            <input
              className={input}
              type="password"
              placeholder="Confirm password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void submit()}
            />
          )}
        </div>
        {error && <div className="mt-3 text-sm text-red-400">{error}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={busy}
            className="rounded-lg px-3 py-2 text-sm text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
          <button
            onClick={() => void submit()}
            disabled={busy}
            className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-sm font-bold transition hover:border-white/30 hover:bg-white/20 disabled:opacity-50"
          >
            {busy ? "..." : isRegister ? "Register" : "Log in"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
