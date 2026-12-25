"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Upload,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { IsenApiError } from "@/lib/isen-api";
import { mergeImagesToPdfFile } from "@/lib/images-to-pdf";
import {
  ACADEMIC_YEAR_OPTIONS,
  ALLOWED_ANNALE_MIMES,
  DOC_TYPE_META,
  MAX_ANNALE_FILE_BYTES,
  formatFileSize,
  getFileFormatLabel,
  type AnnaleDocType,
} from "@/lib/annales-types";
import {
  getSemesters,
  getStructure,
  type StructureSelection,
} from "@/data/structures_notes";

const CUSTOM_SUBJECT_VALUE = "__custom__";
const MAX_MULTI_PHOTOS = 15;
const MAX_RAW_PHOTO_BYTES = 15 * 1024 * 1024; // 15 Mo per photo before Canvas resize
const MAX_TOTAL_RAW_PHOTOS_BYTES = 45 * 1024 * 1024; // 45 Mo total across selected photos

const DOC_TYPE_OPTIONS: AnnaleDocType[] = [
  "sujet",
  "corrige",
  "sujet_corrige",
  "fiche",
];

export interface AnnaleUploadModalProps {
  open: boolean;
  isDemo: boolean;
  defaultCursus: StructureSelection | null;
  studentYear: string;
  studentMajor: string;
  studentName: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

export function AnnaleUploadModal({
  open,
  isDemo,
  defaultCursus,
  studentYear,
  studentMajor,
  studentName,
  onClose,
  onSubmitted,
}: AnnaleUploadModalProps) {
  if (!open) return null;

  const key = `${studentYear}-${defaultCursus?.semester ?? ""}-${studentMajor}`;
  return (
    <AnnaleUploadModalContent
      key={key}
      isDemo={isDemo}
      defaultCursus={defaultCursus}
      studentYear={studentYear}
      studentMajor={studentMajor}
      studentName={studentName}
      onClose={onClose}
      onSubmitted={onSubmitted}
    />
  );
}

function AnnaleUploadModalContent({
  isDemo,
  defaultCursus,
  studentYear,
  studentMajor,
  studentName,
  onClose,
  onSubmitted,
}: Omit<AnnaleUploadModalProps, "open">) {
  const { token, handleAuthError } = useAuth();
  const year = studentYear;
  const major = studentMajor;
  const semestersForYear = useMemo(() => getSemesters(year), [year]);

  const [semester, setSemester] = useState<string>(() => {
    if (
      defaultCursus?.semester &&
      getSemesters(year).includes(defaultCursus.semester)
    ) {
      return defaultCursus.semester;
    }
    return getSemesters(year)[0] ?? "S7";
  });

  const subjectsForCursus = useMemo(() => {
    const ues = getStructure(year, semester, major);
    const seen = new Set<string>();
    const list: string[] = [];
    for (const ue of ues) {
      for (const m of ue.matieres) {
        if (m.name && !seen.has(m.name)) {
          seen.add(m.name);
          list.push(m.name);
        }
      }
    }
    return list.sort((a, b) => a.localeCompare(b, "fr"));
  }, [year, semester, major]);

  const [subjectChoice, setSubjectChoice] = useState<string>(
    () => subjectsForCursus[0] ?? CUSTOM_SUBJECT_VALUE
  );
  const [customSubject, setCustomSubject] = useState("");
  const [academicYear, setAcademicYear] = useState<string>(
    ACADEMIC_YEAR_OPTIONS[0]
  );
  const [docType, setDocType] = useState<AnnaleDocType>("sujet");
  const [title, setTitle] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [website, setWebsite] = useState(""); // honeypot

  const [isUploading, setIsUploading] = useState(false);
  const [uploadStep, setUploadStep] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    file?: string;
    customSubject?: string;
    title?: string;
  }>({});
  const [submitted, setSubmitted] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileButtonRef = useRef<HTMLButtonElement | null>(null);
  const customSubjectRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const handleSemesterChange = (nextSem: string) => {
    setSemester(nextSem);
    const ues = getStructure(year, nextSem, major);
    const firstSubject = ues[0]?.matieres?.[0]?.name ?? CUSTOM_SUBJECT_VALUE;
    setSubjectChoice(firstSubject);
  };

  const isImageFile = (f: File) => f.type.startsWith("image/");
  const isPdfSelection = files.length === 1 && files[0].type === "application/pdf";

  const handleFilesPick = (pickedList: FileList | null) => {
    setError(null);
    setFieldErrors((prev) => ({ ...prev, file: undefined }));
    if (!pickedList || pickedList.length === 0) return;

    const picked = Array.from(pickedList);
    for (const f of picked) {
      if (!(ALLOWED_ANNALE_MIMES as readonly string[]).includes(f.type)) {
        setError(
          `Format non pris en charge pour « ${f.name} ». Utilise un PDF ou des images (JPG, PNG, WebP).`
        );
        return;
      }
    }

    const pickedPdfs = picked.filter((f) => f.type === "application/pdf");
    const pickedImages = picked.filter(isImageFile);

    if (pickedPdfs.length > 0 && pickedImages.length > 0) {
      setError(
        "Sélectionne soit un fichier PDF, soit une ou plusieurs photos (pas les deux à la fois)."
      );
      return;
    }

    if (pickedPdfs.length > 0) {
      if (pickedPdfs.length > 1) {
        setError("Sélectionne un seul fichier PDF par dépôt.");
        return;
      }
      const pdf = pickedPdfs[0];
      if (pdf.size > MAX_ANNALE_FILE_BYTES) {
        setError(
          `Le PDF fait ${formatFileSize(pdf.size)} (maximum 10 Mo).`
        );
        return;
      }
      setFiles([pdf]);
      return;
    }

    for (const img of pickedImages) {
      if (img.size > MAX_RAW_PHOTO_BYTES) {
        setError(
          `La photo « ${img.name} » fait ${formatFileSize(img.size)} (maximum 15 Mo par photo).`
        );
        return;
      }
    }

    // Multiple images mode (appends to existing images if any)
    setFiles((prev) => {
      const base = prev.every(isImageFile) ? prev : [];
      const merged = [...base, ...pickedImages];
      if (merged.length > MAX_MULTI_PHOTOS) {
        setError(
          `Maximum ${MAX_MULTI_PHOTOS} photos par annale.`
        );
        return merged.slice(0, MAX_MULTI_PHOTOS);
      }
      if (merged.length === 1 && merged[0].size > MAX_ANNALE_FILE_BYTES) {
        setError(
          `L'image fait ${formatFileSize(merged[0].size)} (maximum 10 Mo).`
        );
        return base;
      }
      const totalBytes = merged.reduce((sum, f) => sum + f.size, 0);
      if (totalBytes > MAX_TOTAL_RAW_PHOTOS_BYTES) {
        setError(
          `Le total des photos sélectionnées dépasse 45 Mo (${formatFileSize(totalBytes)}). Retire ou compresse quelques images.`
        );
        return base;
      }
      return merged;
    });
  };

  const moveFile = (index: number, delta: -1 | 1) => {
    setFiles((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const resolvedSubject =
    subjectChoice === CUSTOM_SUBJECT_VALUE
      ? customSubject.trim()
      : subjectChoice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo || !token) {
      setError(
        "Le dépôt d'annales nécessite une connexion WebAurion active."
      );
      return;
    }

    const nextFieldErrors: {
      file?: string;
      customSubject?: string;
      title?: string;
    } = {};

    if (files.length === 0) {
      nextFieldErrors.file =
        "Sélectionne un fichier PDF ou une ou plusieurs photos avant d'envoyer.";
    }
    if (!resolvedSubject) {
      nextFieldErrors.customSubject = "Indique le nom de la matière concernée.";
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      nextFieldErrors.title =
        "Ajoute un titre descriptif (au moins 3 caractères).";
    }

    if (
      nextFieldErrors.file ||
      nextFieldErrors.customSubject ||
      nextFieldErrors.title
    ) {
      setError(null);
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.file) {
        fileButtonRef.current?.focus();
      } else if (nextFieldErrors.customSubject) {
        customSubjectRef.current?.focus();
      } else if (nextFieldErrors.title) {
        titleInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setError(null);
    setIsUploading(true);
    try {
      // Step 0: If multiple photos, merge & compress them client-side into a single PDF
      let fileToUpload: File = files[0];
      if (files.length > 1) {
        setUploadStep(`Fusion des ${files.length} photos en PDF…`);
        fileToUpload = await mergeImagesToPdfFile(files, cleanTitle);
        if (fileToUpload.size > MAX_ANNALE_FILE_BYTES) {
          setError(
            `Le PDF généré fait ${formatFileSize(fileToUpload.size)} (maximum 10 Mo). Retire quelques photos ou compresse-les.`
          );
          return;
        }
      }

      // Step 1: Request signed upload URL
      setUploadStep("Préparation du téléversement…");
      const urlRes = await fetch("/api/annales/upload-url", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Token: token,
        },
        body: JSON.stringify({
          fileName: fileToUpload.name,
          fileMime: fileToUpload.type,
          fileSize: fileToUpload.size,
        }),
      });
      const urlData = (await urlRes.json().catch(() => ({}))) as {
        signedUrl?: string;
        filePath?: string;
        error?: string;
      };
      if (urlRes.status === 401) {
        handleAuthError(
          new IsenApiError(401, "UNAUTHORIZED", urlData.error || "Session expirée")
        );
        return;
      }
      if (!urlRes.ok || !urlData.signedUrl || !urlData.filePath) {
        setError(
          urlData.error || "Impossible de préparer le téléversement."
        );
        return;
      }

      // Step 2: Direct PUT to Supabase Storage (bypasses Vercel 4.5 MB limit)
      setUploadStep("Envoi du fichier…");
      const putRes = await fetch(urlData.signedUrl, {
        method: "PUT",
        headers: {
          "Content-Type": fileToUpload.type,
          "x-upsert": "false",
        },
        body: fileToUpload,
      });
      if (!putRes.ok) {
        setError(
          "L'envoi du fichier vers le stockage a échoué. Vérifie ta connexion et réessaie."
        );
        return;
      }

      // Step 3: Save metadata + trigger Discord moderation webhook
      setUploadStep("Envoi pour validation…");
      const authorDisplay = anonymous ? "Anonyme" : studentName || "Étudiant ISEN";
      const submitRes = await fetch("/api/annales", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Token: token,
        },
        body: JSON.stringify({
          title: cleanTitle,
          year,
          major,
          semester,
          subject: resolvedSubject,
          academic_year: academicYear,
          doc_type: docType,
          file_path: urlData.filePath,
          file_name: fileToUpload.name,
          file_mime: fileToUpload.type,
          file_size: fileToUpload.size,
          author_display: authorDisplay,
          submitted_by: studentName || "Étudiant ISEN",
          website,
        }),
      });
      const submitData = (await submitRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (submitRes.status === 401) {
        handleAuthError(
          new IsenApiError(
            401,
            "UNAUTHORIZED",
            submitData.error || "Session expirée"
          )
        );
        return;
      }
      if (!submitRes.ok || !submitData.ok) {
        setError(
          submitData.error || "Impossible d'enregistrer l'annale."
        );
        return;
      }

      setSubmitted(true);
      onSubmitted?.();
    } catch {
      setError("Erreur réseau. Vérifie ta connexion et réessaie.");
    } finally {
      setIsUploading(false);
      setUploadStep("");
    }
  };

  return (
    <ModalDialog
      onClose={onClose}
      disableClose={isUploading}
      ariaLabelledBy="annale-upload-title"
      panelClassName="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[16px] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-2xl sm:max-w-[520px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-surface)]"
    >
        {/* Mobile grab handle */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-[var(--text-tertiary)] sm:hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-2 pb-2 sm:border-b sm:border-[var(--border-desktop)] sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <Upload className="h-[18px] w-[18px] text-[#E70021]" />
            <h2
              id="annale-upload-title"
              className="text-[1.0625rem] font-semibold text-[var(--text-primary)] sm:text-[0.9375rem]"
            >
              Déposer une annale
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Fermer"
            className="flex min-h-[40px] items-center justify-center px-1 text-[1rem] font-semibold text-[var(--tint-text)] disabled:opacity-50 sm:min-h-[32px] sm:min-w-[32px] sm:rounded-lg sm:text-[var(--text-secondary)] sm:hover:bg-[var(--bg-fill)] sm:hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="sm:hidden">Fermer</span>
            <X className="hidden h-[18px] w-[18px] sm:block" />
          </button>
        </div>

        {/* Body */}
        <div className="noscroll flex-1 overflow-y-auto px-4 pt-2 pb-6 sm:p-5">
          {submitted ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-success-soft)] text-[var(--status-success)]">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <h3 className="text-[1.125rem] font-semibold text-[var(--text-primary)]">
                Annale envoyée pour validation !
              </h3>
              <p className="max-w-[340px] text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
                Merci pour ta contribution. Elle apparaîtra dans la liste dès
                qu&apos;elle aura été vérifiée.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 flex min-h-[42px] w-full items-center justify-center rounded-[10px] bg-[#E70021] text-[0.875rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
              >
                Fermer
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Hidden honeypot */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="hidden"
              />

              {isDemo && (
                <div className="rounded-[10px] bg-[var(--status-warning-soft)] px-3.5 py-2.5 text-[0.8125rem] text-[var(--status-warning)]">
                  En Mode Démo, le dépôt est en lecture seule. Connecte-toi avec
                  WebAurion pour partager une annale.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-[0.8125rem] text-[var(--status-danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* File Picker (1 PDF or 1..15 photos auto-merged into a single PDF) */}
              <div>
                <label
                  htmlFor="annale-file-input"
                  className="mb-1.5 block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                >
                  Fichier(s) — 1 PDF ou plusieurs photos (max 10 Mo)
                </label>
                <input
                  ref={fileInputRef}
                  id="annale-file-input"
                  type="file"
                  required
                  multiple
                  accept=".pdf,image/jpeg,image/png,image/webp"
                  aria-invalid={fieldErrors.file ? true : undefined}
                  aria-describedby={
                    fieldErrors.file ? "annale-file-error" : undefined
                  }
                  onChange={(e) => {
                    handleFilesPick(e.target.files);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  disabled={isUploading || isDemo}
                  className="hidden"
                />
                {files.length > 0 ? (
                  <div className="space-y-2">
                    {files.length > 1 && (
                      <div className="flex items-center justify-between gap-2 rounded-[9px] bg-[var(--status-success-soft)] px-3 py-1.5 text-[0.75rem] font-medium text-[var(--status-success)]">
                        <span>
                          {files.length} photos sélectionnées — fusionnées
                          automatiquement en un seul PDF
                        </span>
                      </div>
                    )}
                    <div className="divide-y divide-[var(--border-row)] overflow-hidden rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] sm:bg-[var(--bg-elevated)]">
                      {files.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="flex items-center gap-2.5 px-3 py-2"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--status-danger-soft)] text-[var(--tint-text)]">
                            {item.type === "application/pdf" ? (
                              <FileText className="h-4 w-4" />
                            ) : (
                              <ImageIcon className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[0.8125rem] font-medium text-[var(--text-primary)]">
                              {files.length > 1 ? `Page ${idx + 1} · ` : ""}
                              {item.name}
                            </p>
                            <p className="text-[0.6875rem] text-[var(--text-secondary)]">
                              {getFileFormatLabel(item.type)} ·{" "}
                              {formatFileSize(item.size)}
                            </p>
                          </div>
                          {files.length > 1 && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => moveFile(idx, -1)}
                                disabled={isUploading || idx === 0}
                                aria-label="Monter la page"
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-fill)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFile(idx, 1)}
                                disabled={
                                  isUploading || idx === files.length - 1
                                }
                                aria-label="Descendre la page"
                                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-fill)] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => removeFileAt(idx)}
                            disabled={isUploading}
                            aria-label="Retirer ce fichier"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-fill)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {!isPdfSelection && files.length < MAX_MULTI_PHOTOS && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading || isDemo}
                        className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[9px] border border-dashed border-[var(--border-strong)] text-[0.8125rem] font-medium text-[var(--text-primary)] hover:border-[#E70021] disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          Ajouter d&apos;autres photos ({files.length}/
                          {MAX_MULTI_PHOTOS})
                        </span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    ref={fileButtonRef}
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading || isDemo}
                    aria-describedby={
                      fieldErrors.file ? "annale-file-error" : undefined
                    }
                    className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-[12px] border border-dashed bg-[var(--bg-surface)] px-4 py-5 text-center transition-colors hover:border-[#E70021] disabled:opacity-50 sm:bg-[var(--bg-elevated)] cursor-pointer ${
                      fieldErrors.file
                        ? "border-[var(--status-danger)]"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    <Upload className="h-5 w-5 text-[var(--text-secondary)]" />
                    <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                      Choisir un PDF ou plusieurs photos
                    </span>
                    <span className="text-[0.75rem] text-[var(--text-secondary)]">
                      Jusqu&apos;à {MAX_MULTI_PHOTOS} photos fusionnées
                      automatiquement en un seul PDF
                    </span>
                  </button>
                )}
                {fieldErrors.file && (
                  <p
                    id="annale-file-error"
                    role="alert"
                    className="mt-1.5 flex items-center gap-1.5 text-[0.8125rem] text-[var(--status-danger)]"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.file}</span>
                  </p>
                )}
              </div>

              {/* Cursus Summary (locked to student's year + major) + Semester */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <span className="block text-[0.75rem] font-medium text-[var(--text-secondary)]">
                    Cursus
                  </span>
                  <div className="flex min-h-[38px] items-center truncate rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-fill)] px-3 text-[0.8125rem] font-semibold text-[var(--text-primary)]">
                    <span className="truncate">
                      {year} · {major}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="annale-semester"
                    className="block text-[0.75rem] font-medium text-[var(--text-secondary)]"
                  >
                    Semestre
                  </label>
                  <select
                    id="annale-semester"
                    value={semester}
                    onChange={(e) => handleSemesterChange(e.target.value)}
                    disabled={isUploading || isDemo}
                    className="min-h-[38px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-2.5 text-[0.8125rem] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    {semestersForYear.map((s) => (
                      <option key={s} value={s}>
                        Semestre {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <label
                  htmlFor="annale-subject"
                  className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                >
                  Matière
                </label>
                <select
                  id="annale-subject"
                  value={subjectChoice}
                  onChange={(e) => {
                    setSubjectChoice(e.target.value);
                    if (fieldErrors.customSubject) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        customSubject: undefined,
                      }));
                    }
                  }}
                  disabled={isUploading || isDemo}
                  className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  {subjectsForCursus.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                  <option value={CUSTOM_SUBJECT_VALUE}>
                    Autre matière (saisie libre)…
                  </option>
                </select>
                {subjectChoice === CUSTOM_SUBJECT_VALUE && (
                  <>
                    <label htmlFor="annale-custom-subject" className="sr-only">
                      Nom de la matière
                    </label>
                    <input
                      ref={customSubjectRef}
                      id="annale-custom-subject"
                      type="text"
                      required
                      maxLength={100}
                      value={customSubject}
                      onChange={(e) => {
                        setCustomSubject(e.target.value);
                        if (fieldErrors.customSubject) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            customSubject: undefined,
                          }));
                        }
                      }}
                      disabled={isUploading || isDemo}
                      aria-invalid={
                        fieldErrors.customSubject ? true : undefined
                      }
                      aria-describedby={
                        fieldErrors.customSubject
                          ? "annale-custom-subject-error"
                          : undefined
                      }
                      placeholder="Ex. Traitement du signal, Maths discrètes…"
                      className={`min-h-[40px] w-full rounded-[10px] border bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] ${
                        fieldErrors.customSubject
                          ? "border-[var(--status-danger)]"
                          : "border-[var(--border-desktop)]"
                      }`}
                    />
                    {fieldErrors.customSubject && (
                      <p
                        id="annale-custom-subject-error"
                        role="alert"
                        className="flex items-center gap-1.5 text-[0.8125rem] text-[var(--status-danger)]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{fieldErrors.customSubject}</span>
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* Type + Academic Year */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="annale-type"
                    className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                  >
                    Type de document
                  </label>
                  <select
                    id="annale-type"
                    value={docType}
                    onChange={(e) =>
                      setDocType(e.target.value as AnnaleDocType)
                    }
                    disabled={isUploading || isDemo}
                    className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    {DOC_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {DOC_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="annale-academic-year"
                    className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                  >
                    Année du partiel
                  </label>
                  <select
                    id="annale-academic-year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    disabled={isUploading || isDemo}
                    className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    {ACADEMIC_YEAR_OPTIONS.map((ay) => (
                      <option key={ay} value={ay}>
                        {ay}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label
                  htmlFor="annale-title"
                  className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                >
                  Titre descriptif
                </label>
                <input
                  ref={titleInputRef}
                  id="annale-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={140}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (fieldErrors.title) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        title: undefined,
                      }));
                    }
                  }}
                  disabled={isUploading || isDemo}
                  aria-invalid={fieldErrors.title ? true : undefined}
                  aria-describedby={
                    fieldErrors.title ? "annale-title-error" : undefined
                  }
                  placeholder="Ex. Partiel S7 — Sujet complet + barème"
                  className={`min-h-[40px] w-full rounded-[10px] border bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] ${
                    fieldErrors.title
                      ? "border-[var(--status-danger)]"
                      : "border-[var(--border-desktop)]"
                  }`}
                />
                {fieldErrors.title && (
                  <p
                    id="annale-title-error"
                    role="alert"
                    className="flex items-center gap-1.5 text-[0.8125rem] text-[var(--status-danger)]"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{fieldErrors.title}</span>
                  </p>
                )}
              </div>

              {/* Anonymity toggle */}
              <label className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-surface)] px-3.5 py-2.5 sm:bg-[var(--bg-elevated)] cursor-pointer">
                <div className="min-w-0">
                  <div className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                    Publier en anonyme
                  </div>
                  <div className="text-[0.75rem] text-[var(--text-secondary)]">
                    {anonymous
                      ? "Affiché comme « Anonyme » sur le site"
                      : `Affiché comme « ${studentName || "Étudiant ISEN"} »`}
                  </div>
                </div>
                <input
                  type="checkbox"
                  {...({ switch: "" } as Record<string, string>)}
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  disabled={isUploading || isDemo}
                  className="h-4 w-4 accent-[#E70021] cursor-pointer"
                />
              </label>

              <p className="text-[0.75rem] leading-relaxed text-[var(--text-secondary)]">
                Chaque annale est vérifiée avant publication afin de garantir
                la qualité des documents partagés.
              </p>

              <button
                type="submit"
                disabled={isUploading || isDemo}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-4 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] disabled:opacity-55 cursor-pointer"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{uploadStep || "Envoi en cours…"}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>Soumettre pour validation</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
    </ModalDialog>
  );
}
