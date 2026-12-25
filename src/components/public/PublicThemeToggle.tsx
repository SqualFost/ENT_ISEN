"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

export function PublicThemeToggle() {
  const { toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title="Changer de thème"
      className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer sm:h-9 sm:w-9 sm:rounded-[8px]"
    >
      <Sun
        className="hidden h-[18px] w-[18px] dark:inline sm:h-4 sm:w-4"
        aria-hidden="true"
      />
      <Moon
        className="inline h-[18px] w-[18px] dark:hidden sm:h-4 sm:w-4"
        aria-hidden="true"
      />
      <span className="visually-hidden hidden dark:inline">
        Passer en thème clair
      </span>
      <span className="visually-hidden inline dark:hidden">
        Passer en thème sombre
      </span>
    </button>
  );
}
