"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  DoorOpen,
  BookOpen,
  BookMarked,
  User,
  Clock,
  GraduationCap,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ModalDialog } from "@/components/ui/ModalDialog";
import {
  getCacheKey,
  getCachedEntry,
  readAllCachedAgendaEvents,
  useCacheVersion,
} from "@/lib/isen-api";
import {
  DEMO_ABSENCES,
  DEMO_NOTATIONS,
  getDemoAgenda,
} from "@/lib/demo-data";
import { parseScheduleEvents } from "@/lib/agenda-parser";
import { useSavedCursus } from "@/lib/cursus-storage";
import { autoDetectCursus } from "@/lib/grades-engine";
import {
  DEMO_ANNALES,
  DOC_TYPE_META,
  type AnnaleItem,
} from "@/lib/annales-types";
import { createCursusSubjectMatcher } from "@/lib/annales-curriculum";
import type { Absence, Notation, ScheduleEvent } from "@/types/isen";

interface SearchResultItem {
  id: string;
  group: "Salles" | "Cours" | "Enseignants" | "Notes" | "Annales" | "Absences";
  title: string;
  subtitle: string;
  href: string;
  searchText: string;
}

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { token, isDemo } = useAuth();
  const savedCursus = useSavedCursus();
  const cacheVersion = useCacheVersion();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [remoteAnnales, setRemoteAnnales] = useState<AnnaleItem[]>([]);
  const loadedAnnalesKeyRef = useRef<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeCursus = useMemo(() => {
    void cacheVersion;
    if (savedCursus) return savedCursus;
    if (isDemo) return autoDetectCursus(DEMO_NOTATIONS);
    const cachedNotations =
      getCachedEntry<Notation[]>(getCacheKey("notations"))?.data ?? [];
    return autoDetectCursus(cachedNotations);
  }, [savedCursus, isDemo, cacheVersion]);

  const studentYear = activeCursus?.year ?? "ISEN4";
  const studentMajor = activeCursus?.major ?? "DEV_LOGICIEL";

  useEffect(() => {
    if (!open || isDemo || !token) return;
    const key = `${token}:${studentYear}:${studentMajor}`;
    if (loadedAnnalesKeyRef.current === key) return;

    let cancelled = false;
    const fetchAnnales = async () => {
      try {
        const res = await fetch(
          `/api/annales?year=${encodeURIComponent(studentYear)}&major=${encodeURIComponent(studentMajor)}`,
          {
            headers: { Token: token },
            cache: "no-store",
          }
        );
        if (!res.ok) return;
        const data = (await res.json().catch(() => ({}))) as {
          items?: AnnaleItem[];
        };
        if (!cancelled && Array.isArray(data.items)) {
          loadedAnnalesKeyRef.current = key;
          setRemoteAnnales(data.items);
        }
      } catch {
        // Non-fatal: global search still works for agenda, notes & absences
      }
    };

    void fetchAnnales();
    return () => {
      cancelled = true;
    };
  }, [open, isDemo, token, studentYear, studentMajor]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    void cacheVersion;
    if (!open) return [];

    const rawAgenda: ScheduleEvent[] = isDemo
      ? getDemoAgenda()
      : readAllCachedAgendaEvents();
    const rawNotations: Notation[] = isDemo
      ? DEMO_NOTATIONS
      : (getCachedEntry<Notation[]>(getCacheKey("notations"))?.data ?? []);
    const rawAbsences: Absence[] = isDemo
      ? DEMO_ABSENCES
      : (getCachedEntry<Absence[]>(getCacheKey("absences"))?.data ?? []);

    const parsed = parseScheduleEvents(rawAgenda);
    const items: SearchResultItem[] = [];

    // Rooms
    const roomMap = new Map<string, string[]>();
    for (const ev of parsed) {
      if (!ev.room) continue;
      const list = roomMap.get(ev.room) ?? [];
      const info = `${ev.courseName} (${ev.startTime})`;
      if (!list.includes(info)) list.push(info);
      roomMap.set(ev.room, list);
    }
    for (const [room, courses] of roomMap.entries()) {
      items.push({
        id: `room-${room}`,
        group: "Salles",
        title: room,
        subtitle: courses.slice(0, 2).join(" · "),
        href: "/agenda",
        searchText: normalizeText(`salle ${room} ${courses.join(" ")}`),
      });
    }

    // Courses
    const courseSeen = new Set<string>();
    for (const ev of parsed) {
      const key = `${ev.courseName}-${ev.type}`;
      if (courseSeen.has(key)) continue;
      courseSeen.add(key);
      items.push({
        id: `course-${key}`,
        group: "Cours",
        title: ev.courseName,
        subtitle: [ev.type, ev.room, ev.teacher].filter(Boolean).join(" · "),
        href: "/agenda",
        searchText: normalizeText(
          `cours ${ev.courseName} ${ev.type} ${ev.room} ${ev.teacher}`
        ),
      });
    }

    // Teachers
    const teacherMap = new Map<string, Set<string>>();
    for (const ev of parsed) {
      if (!ev.teacher) continue;
      const set = teacherMap.get(ev.teacher) ?? new Set<string>();
      set.add(ev.courseName);
      teacherMap.set(ev.teacher, set);
    }
    for (const [teacher, subjects] of teacherMap.entries()) {
      const sub = Array.from(subjects).slice(0, 2).join(", ");
      items.push({
        id: `teacher-${teacher}`,
        group: "Enseignants",
        title: teacher,
        subtitle: sub,
        href: "/agenda",
        searchText: normalizeText(`prof enseignant ${teacher} ${sub}`),
      });
    }

    // Notes
    for (let i = 0; i < rawNotations.length; i++) {
      const n = rawNotations[i];
      const name = typeof n.name === "string" ? n.name : "";
      if (!name) continue;
      const noteText =
        typeof n.note === "string" && n.note.trim() ? `${n.note}/20` : "";
      items.push({
        id: `note-${n.code ?? i}-${i}`,
        group: "Notes",
        title: name,
        subtitle: [noteText, n.date, n.code].filter(Boolean).join(" · "),
        href: "/notes",
        searchText: normalizeText(
          `note ${name} ${n.code ?? ""} ${n.comments ?? ""} ${(n.teachers ?? []).join(" ")}`
        ),
      });
    }

    // Annales
    const annalesList: AnnaleItem[] = isDemo
      ? DEMO_ANNALES.filter((a) =>
          createCursusSubjectMatcher(studentYear, studentMajor).matches(a)
        )
      : remoteAnnales;

    for (const annale of annalesList) {
      const docMeta = DOC_TYPE_META[annale.doc_type];
      items.push({
        id: `annale-${annale.id}`,
        group: "Annales",
        title: annale.title,
        subtitle: [
          docMeta.shortLabel,
          annale.subject,
          annale.semester,
          annale.academic_year,
        ]
          .filter(Boolean)
          .join(" · "),
        href: `/annales?q=${encodeURIComponent(annale.title)}`,
        searchText: normalizeText(
          `annale partiel ${annale.title} ${annale.subject} ${docMeta.label} ${annale.semester} ${annale.academic_year} ${annale.author_display}`
        ),
      });
    }

    // Absences
    for (let i = 0; i < rawAbsences.length; i++) {
      const abs = rawAbsences[i];
      const title = abs.course || abs.subject || "";
      if (!title) continue;
      items.push({
        id: `abs-${i}`,
        group: "Absences",
        title,
        subtitle: [abs.date, abs.duration, abs.reason]
          .filter(Boolean)
          .join(" · "),
        href: "/absences",
        searchText: normalizeText(
          `absence ${title} ${abs.reason ?? ""} ${abs.date ?? ""} ${(abs.teachers ?? []).join(" ")}`
        ),
      });
    }

    return items;
  }, [open, isDemo, studentYear, studentMajor, remoteAnnales, cacheVersion]);

  const groupedResults = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const matched = allItems.filter((item) =>
      tokens.every((t) => item.searchText.includes(t))
    );

    const order: SearchResultItem["group"][] = [
      "Salles",
      "Cours",
      "Enseignants",
      "Notes",
      "Annales",
      "Absences",
    ];
    return order
      .map((group) => ({
        group,
        items: matched.filter((i) => i.group === group).slice(0, 5),
      }))
      .filter((g) => g.items.length > 0);
  }, [allItems, query]);

  const flatResults = useMemo(
    () => groupedResults.flatMap((section) => section.items),
    [groupedResults]
  );

  const clampedActiveIndex =
    activeIndex >= 0 && activeIndex < flatResults.length ? activeIndex : -1;

  useEffect(() => {
    if (clampedActiveIndex >= 0) {
      optionRefs.current[clampedActiveIndex]?.scrollIntoView?.({
        block: "nearest",
      });
    }
  }, [clampedActiveIndex]);

  if (!open) return null;

  const handleSelect = (href: string) => {
    onClose();
    setQuery("");
    setActiveIndex(-1);
    router.push(href);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || flatResults.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev < flatResults.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : flatResults.length - 1
      );
    } else if (e.key === "Enter" && clampedActiveIndex >= 0) {
      e.preventDefault();
      const target = flatResults[clampedActiveIndex];
      if (target) {
        handleSelect(target.href);
      }
    }
  };

  const renderGroupIcon = (group: SearchResultItem["group"]) => {
    switch (group) {
      case "Salles":
        return <DoorOpen className="h-[18px] w-[18px]" />;
      case "Cours":
        return <BookOpen className="h-[18px] w-[18px]" />;
      case "Enseignants":
        return <User className="h-[18px] w-[18px]" />;
      case "Notes":
        return <GraduationCap className="h-[18px] w-[18px]" />;
      case "Annales":
        return <BookMarked className="h-[18px] w-[18px]" />;
      case "Absences":
        return <Clock className="h-[18px] w-[18px]" />;
    }
  };

  const listboxId = "global-search-listbox";
  const hasResults = query.trim().length > 0 && flatResults.length > 0;

  return (
    <ModalDialog
      onClose={onClose}
      ariaLabel="Recherche globale"
      initialFocusRef={inputRef}
      backdropClassName="fixed inset-0 z-50 flex items-start justify-center bg-black/35 backdrop-blur-[2px] md:pt-[10vh] dark:bg-black/60"
      panelClassName="flex h-full w-full flex-col bg-[var(--bg-page)] md:h-auto md:max-h-[72vh] md:max-w-[560px] md:overflow-hidden md:rounded-[14px] md:border md:border-[var(--border-desktop)] md:bg-[var(--bg-surface)] md:shadow-2xl"
    >
        {/* Search Input Header */}
        <search className="flex items-center gap-2 px-4 pt-3.5 pb-3 md:border-b md:border-[var(--border-desktop)] md:py-3">
          <label
            htmlFor="global-search-input"
            className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-[12px] bg-[var(--bg-fill)] px-3 text-[var(--text-secondary)] md:min-h-9 md:bg-transparent md:px-1"
          >
            <Search className="h-[18px] w-[18px] shrink-0" />
            <input
              ref={inputRef}
              id="global-search-input"
              type="search"
              role="combobox"
              aria-expanded={hasResults}
              aria-controls={listboxId}
              aria-autocomplete="list"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(-1);
              }}
              onKeyDown={handleInputKeyDown}
              aria-activedescendant={
                clampedActiveIndex >= 0
                  ? `global-search-opt-${clampedActiveIndex}`
                  : undefined
              }
              placeholder="Prof, salle, cours, note, annale…"
              className="min-h-full min-w-0 flex-1 border-0 bg-transparent text-[1.0625rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none md:text-[0.9375rem]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveIndex(-1);
                }}
                aria-label="Effacer la recherche"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--border-strong)]/40 text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] shrink-0 items-center px-1 text-[1.0625rem] text-[var(--tint-text)] md:min-h-8 md:rounded-md md:border md:border-[var(--border-desktop)] md:px-2 md:text-[0.75rem] md:text-[var(--text-secondary)] cursor-pointer"
          >
            <span className="md:hidden">Annuler</span>
            <span className="hidden md:inline">Échap</span>
          </button>
        </search>

        <div role="status" aria-live="polite" className="sr-only">
          {query.trim().length === 0
            ? ""
            : flatResults.length === 0
              ? `Aucun résultat pour ${query.trim()}`
              : `${flatResults.length} résultat${flatResults.length > 1 ? "s" : ""} trouvé${flatResults.length > 1 ? "s" : ""}`}
        </div>

        {/* Results */}
        <div className="noscroll flex-1 space-y-4 overflow-y-auto px-4 pb-8 md:p-4">
          {query.trim().length === 0 ? (
            <p className="px-2 pt-1 text-[0.8125rem] text-[var(--text-secondary)]">
              Essaie un nom de prof, une salle, une matière, une note ou une
              annale.
            </p>
          ) : groupedResults.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 py-12 text-center">
              <Search className="h-7 w-7 text-[var(--text-secondary)]" />
              <p className="text-[1.0625rem] font-semibold text-[var(--text-primary)]">
                Aucun résultat pour « {query.trim()} »
              </p>
              <p className="text-[0.875rem] text-[var(--text-secondary)]">
                Cherche un nom de prof, une salle ou une matière.
              </p>
            </div>
          ) : null}

          <div
            id={listboxId}
            role="listbox"
            aria-label="Résultats de recherche"
            className={hasResults ? "space-y-4" : "sr-only"}
          >
            {hasResults &&
              (() => {
                let runningIdx = 0;
                return groupedResults.map((section) => {
                  const groupHeadingId = `global-search-group-${section.group}`;
                  return (
                    <div
                      key={section.group}
                      role="group"
                      aria-labelledby={groupHeadingId}
                      className="space-y-1.5"
                    >
                      <h2
                        id={groupHeadingId}
                        className="px-3 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:px-1"
                      >
                        {section.group}
                      </h2>
                      <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
                        {section.items.map((item, idx) => {
                          const flatIdx = runningIdx++;
                          const isActive = flatIdx === clampedActiveIndex;
                          return (
                            <button
                              key={item.id}
                              ref={(el) => {
                                optionRefs.current[flatIdx] = el;
                              }}
                              id={`global-search-opt-${flatIdx}`}
                              type="button"
                              role="option"
                              tabIndex={-1}
                              aria-selected={isActive}
                              onMouseEnter={() => setActiveIndex(flatIdx)}
                              onClick={() => handleSelect(item.href)}
                              className={`flex min-h-[54px] w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer ${
                                isActive
                                  ? "bg-[var(--bg-elevated)] ring-1 ring-inset ring-[var(--tint)]/40"
                                  : ""
                              } ${
                                idx > 0
                                  ? "border-t border-[var(--border-subtle)]/70"
                                  : ""
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-primary)]"
                              >
                                {renderGroupIcon(item.group)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[1rem] font-medium text-[var(--text-primary)] md:text-[0.875rem]">
                                  {item.title}
                                </span>
                                {item.subtitle && (
                                  <span className="mt-0.5 block truncate text-[0.8125rem] text-[var(--text-secondary)]">
                                    {item.subtitle}
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}
          </div>
        </div>
    </ModalDialog>
  );
}
