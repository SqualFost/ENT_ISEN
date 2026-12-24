"use client";

import React, { useEffect, useMemo, useRef } from "react";
import "./modal-dialog.css";

export interface ModalDialogProps {
  onClose: () => void;
  disableClose?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName?: string;
  panelClassName: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}

const DEFAULT_BACKDROP_CLASSNAME =
  "animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4 dark:bg-black/60";

const DIALOG_SIZE_CLASS_RE = /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|max-w-|max-h-)/;

export function isPointerOutsideRect(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "top" | "bottom" | "left" | "right">
): boolean {
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

export function buildDialogClassName(
  backdropClassName: string,
  panelClassName: string
): string {
  const classes = ["mwg-dialog"];
  const backdropTokens = backdropClassName.split(/\s+/).filter(Boolean);
  const panelTokens = panelClassName.split(/\s+/).filter(Boolean);

  if (backdropTokens.includes("items-start")) {
    classes.push("mwg-dialog--top");
  }
  if (backdropTokens.includes("md:pt-[10vh]")) {
    classes.push("mwg-dialog--top-offset-md");
  }
  if (backdropTokens.some((token) => token.startsWith("backdrop-blur"))) {
    classes.push("mwg-dialog--blur");
  }

  const hasFullHeight = panelTokens.includes("h-full");
  if (hasFullHeight && panelTokens.includes("md:h-auto")) {
    classes.push("mwg-dialog--mobile-full-md-fit");
  } else if (hasFullHeight && panelTokens.includes("sm:h-auto")) {
    classes.push("mwg-dialog--mobile-full-sm-fit");
  } else if (hasFullHeight) {
    classes.push("h-full");
  }

  for (const token of panelTokens) {
    if (DIALOG_SIZE_CLASS_RE.test(token)) {
      classes.push(token);
    }
  }

  return classes.join(" ");
}

/**
 * Accessible modal dialog primitive powered by the native HTML `<dialog>` Top
 * Layer (`showModal()`), `closedby` light-dismiss with Safari pointer fallback,
 * native focus trapping/restoration, and `::backdrop` scroll containment.
 */
export function ModalDialog({
  onClose,
  disableClose = false,
  ariaLabel,
  ariaLabelledBy,
  backdropClassName = DEFAULT_BACKDROP_CLASSNAME,
  panelClassName,
  initialFocusRef,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);
  const isUnmountingRef = useRef(false);
  const hasNotifiedCloseRef = useRef(false);

  useEffect(() => {
    onCloseRef.current = onClose;
    disableCloseRef.current = disableClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    isUnmountingRef.current = false;
    hasNotifiedCloseRef.current = false;

    if (typeof dialog.showModal === "function" && !dialog.open) {
      dialog.showModal();
    }

    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    }

    const supportsClosedBy =
      typeof HTMLDialogElement !== "undefined" &&
      "closedBy" in HTMLDialogElement.prototype;

    let pointerDownOutside = false;

    const isOutsideVisiblePanel = (e: PointerEvent): boolean => {
      const targetEl = panelRef.current ?? dialog;
      if (
        panelRef.current &&
        typeof Node !== "undefined" &&
        e.target instanceof Node &&
        panelRef.current.contains(e.target)
      ) {
        return false;
      }
      if (!targetEl || typeof targetEl.getBoundingClientRect !== "function") {
        return false;
      }
      const rect = targetEl.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return false;
      return isPointerOutsideRect(e.clientX, e.clientY, rect);
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (
        disableCloseRef.current ||
        (e.button !== undefined && e.button !== 0)
      ) {
        pointerDownOutside = false;
        return;
      }
      pointerDownOutside = isOutsideVisiblePanel(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasDownOutside = pointerDownOutside;
      pointerDownOutside = false;
      if (
        !wasDownOutside ||
        disableCloseRef.current ||
        (e.button !== undefined && e.button !== 0)
      ) {
        return;
      }
      if (isOutsideVisiblePanel(e)) {
        if (typeof dialog.close === "function" && dialog.open) {
          dialog.close();
        } else if (!isUnmountingRef.current && !hasNotifiedCloseRef.current) {
          hasNotifiedCloseRef.current = true;
          onCloseRef.current();
        }
      }
    };

    const handlePointerCancel = () => {
      pointerDownOutside = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
      dialog.addEventListener("pointercancel", handlePointerCancel);
    }

    return () => {
      isUnmountingRef.current = true;
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
        dialog.removeEventListener("pointercancel", handlePointerCancel);
      }
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      }
    };
  }, [initialFocusRef]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (disableClose) {
      e.preventDefault();
    }
  };

  const handleClose = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (e.currentTarget?.open) return;
    if (isUnmountingRef.current || hasNotifiedCloseRef.current) return;
    hasNotifiedCloseRef.current = true;
    onClose();
  };

  const dialogClassName = useMemo(
    () => buildDialogClassName(backdropClassName, panelClassName),
    [backdropClassName, panelClassName]
  );

  const closedByProps = {
    closedby: disableClose ? "none" : "any",
  } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      className={dialogClassName}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      {...closedByProps}
      onCancel={handleCancel}
      onClose={handleClose}
    >
      <div ref={panelRef} className={panelClassName}>
        {children}
      </div>
    </dialog>
  );
}
