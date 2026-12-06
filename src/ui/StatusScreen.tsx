import { useEffect, useState } from "react";

interface StatusScreenProps {
  message: string;
  detail?: string;
  onRetry?: () => void;
  // Disable the Retry button for this long, so spamming it can't make a
  // rate limit worse.
  retryCooldownSeconds?: number;
}

// Full-screen message: a spinner while loading, or an error with a Retry button.
export function StatusScreen({
  message,
  detail,
  onRetry,
  retryCooldownSeconds = 0,
}: StatusScreenProps) {
  const [cooling, setCooling] = useState(retryCooldownSeconds > 0);

  useEffect(() => {
    if (retryCooldownSeconds <= 0) return;
    const t = setTimeout(() => setCooling(false), retryCooldownSeconds * 1000);
    return () => clearTimeout(t);
  }, [retryCooldownSeconds]);

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#0b0d12] text-center">
      {onRetry ? null : (
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-white/20 border-t-white" />
      )}
      <div className="text-lg font-bold">{message}</div>
      {detail && <div className="max-w-md text-sm text-white/60">{detail}</div>}
      {onRetry && (
        <button
          onClick={onRetry}
          disabled={cooling}
          className="rounded bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20 disabled:opacity-40"
        >
          {cooling ? "Please wait..." : "Retry"}
        </button>
      )}
    </div>
  );
}
