import { useState } from "react";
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
    "w-full rounded bg-white/10 px-3 py-2 text-sm outline-none focus:bg-white/20";

  return (
    <div className="pointer-events-auto fixed inset-0 z-10 flex items-center justify-center bg-black/60">
      <div className="w-80 rounded-lg bg-[#16181f] p-5 shadow-xl">
        <div className="mb-3 text-lg font-bold">
          {isRegister ? "Create account" : "Log in"}
        </div>
        {isRegister ? (
          <div className="mb-3 text-xs text-white/60">
            Your current seeds are kept and you get registered-player energy.
          </div>
        ) : (
          <div className="mb-3 rounded bg-yellow-500/20 p-2 text-xs text-yellow-200">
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
            className="rounded px-3 py-2 text-sm hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            onClick={() => void submit()}
            disabled={busy}
            className="rounded bg-white/20 px-3 py-2 text-sm font-bold hover:bg-white/30 disabled:opacity-50"
          >
            {busy ? "..." : isRegister ? "Register" : "Log in"}
          </button>
        </div>
      </div>
    </div>
  );
}
