import React from "react";
import { AlertCircle } from "lucide-react";

export function ApiErrorBanner({
  message,
  onRetry,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[var(--status-danger-soft)] px-4 py-3 text-[14px] text-[var(--status-danger)] ${className}`}
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-[#E70021] px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
        >
          Réessayer
        </button>
      )}
    </div>
  );
}
