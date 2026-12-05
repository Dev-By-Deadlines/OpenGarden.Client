interface StatusScreenProps {
  message: string;
  detail?: string;
  onRetry?: () => void;
}

// Full-screen message: a spinner while loading, or an error with a Retry button.
export function StatusScreen({ message, detail, onRetry }: StatusScreenProps) {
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
          className="rounded bg-white/10 px-4 py-2 text-sm font-bold hover:bg-white/20"
        >
          Retry
        </button>
      )}
    </div>
  );
}
