"use client";

import React, { useRef } from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  size = "md",
  variant = "tabs",
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
  variant?: "tabs" | "group";
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIdx = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const count = Math.max(1, options.length);
  const heightCls = size === "sm" ? "min-h-8" : "min-h-9";
  const isTabs = variant === "tabs";

  const selectByIndex = (nextIdx: number) => {
    const wrapped = ((nextIdx % count) + count) % count;
    const target = options[wrapped];
    if (!target) return;
    onChange(target.value);
    buttonRefs.current[wrapped]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      selectByIndex(idx + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      selectByIndex(idx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectByIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      selectByIndex(count - 1);
    }
  };

  return (
    <div
      role={isTabs ? "tablist" : "group"}
      aria-label={ariaLabel}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`relative grid rounded-[9px] bg-[var(--bg-fill)] p-[2px] ${className}`}
    >
      <span
        aria-hidden="true"
        style={{
          width: `calc((100% - 4px) / ${count})`,
          transform: `translateX(${activeIdx * 100}%)`,
          transition: "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)",
        }}
        className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] rounded-[7px] bg-white shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[#636366] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45)] forced-colors:border forced-colors:border-[Highlight]"
      />
      {options.map((opt, idx) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role={isTabs ? "tab" : undefined}
            tabIndex={isTabs ? (selected ? 0 : -1) : undefined}
            aria-selected={isTabs ? selected : undefined}
            aria-pressed={!isTabs ? selected : undefined}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative z-10 flex ${heightCls} items-center justify-center rounded-[7px] px-2.5 text-[0.8125rem] transition-colors cursor-pointer ${
              selected
                ? "font-semibold text-[var(--text-primary)]"
                : "font-medium text-[var(--text-primary)]/85 hover:text-[var(--text-primary)]"
            }`}
          >
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
