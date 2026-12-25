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
  "fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4 dark:bg-black/60";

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

function isVerticallyScrollable(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) {
    return false;
  }
  if (el.tagName?.toUpperCase() === "TEXTAREA") {
    return true;
  }
  if (typeof getComputedStyle !== "function") {
    return false;
  }
  const overflowY = getComputedStyle(el).overflowY;
  return (
    overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay"
  );
}

function getScrollableAncestors(
  target: EventTarget | null,
  dialog: HTMLDialogElement
): HTMLElement[] {
  let current: Node | null = target as Node | null;
  if (current && current.nodeType !== undefined && current.nodeType !== 1) {
    current = current.parentElement ?? null;
  }

  const body = typeof document !== "undefined" ? document.body : null;
  const docEl =
    typeof document !== "undefined" ? document.documentElement : null;

  let el = current as HTMLElement | null;
  const scrollables: HTMLElement[] = [];
  let reachedDialog = false;

  while (el && el !== body && el !== docEl) {
    if (isVerticallyScrollable(el)) {
      scrollables.push(el);
    }
    if (el === dialog) {
      reachedDialog = true;
      break;
    }
    el = el.parentElement ?? null;
  }

  return reachedDialog ? scrollables : [];
}

function isInsideDragHandle(
  target: EventTarget | null,
  dialog: HTMLDialogElement
): boolean {
  let current: Node | null = target as Node | null;
  if (current && current.nodeType !== undefined && current.nodeType !== 1) {
    current = current.parentElement ?? null;
  }

  const body = typeof document !== "undefined" ? document.body : null;
  const docEl =
    typeof document !== "undefined" ? document.documentElement : null;

  let el = current as HTMLElement | null;
  while (el && el !== body && el !== docEl) {
    if (
      typeof el.hasAttribute === "function" &&
      el.hasAttribute("data-dialog-drag-handle")
    ) {
      return true;
    }
    if (el === dialog) {
      break;
    }
    el = el.parentElement ?? null;
  }

  return false;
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

    // Prevent iOS Safari / mobile browsers from chaining touch scrolls on
    // ::backdrop, non-scrollable areas, or scroll boundaries to the page behind,
    // and support 1:1 swipe-down-to-dismiss on mobile bottom sheets.
    let lastTouchY: number | null = null;
    let dismissTimerId: number | null = null;
    let resetTimerId: number | null = null;
    const isTopAligned = backdropClassName.split(/\s+/).includes("items-start");
    const dragState = {
      active: false,
      startedInHandle: false,
      startY: 0,
      startTime: 0,
      lastY: 0,
    };

    const setBackdropAlpha = (alpha: number) => {
      dialog.style.setProperty?.("--mwg-backdrop-alpha", alpha.toFixed(3));
    };

    const clearBackdropAlpha = () => {
      dialog.style.removeProperty?.("--mwg-backdrop-alpha");
    };

    const clearSheetInlineStyles = () => {
      dialog.style.transition = "";
      dialog.style.translate = "";
      clearBackdropAlpha();
    };

    const resetSheetPosition = () => {
      if (resetTimerId !== null) {
        window.clearTimeout(resetTimerId);
        resetTimerId = null;
      }
      dialog.style.transition = "translate 0.24s cubic-bezier(0.22, 1, 0.36, 1)";
      dialog.style.translate = "";
      clearBackdropAlpha();
      resetTimerId = window.setTimeout(() => {
        resetTimerId = null;
        dialog.style.transition = "";
      }, 250);
    };

    const closeFromSwipe = () => {
      clearSheetInlineStyles();
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else if (!isUnmountingRef.current && !hasNotifiedCloseRef.current) {
        hasNotifiedCloseRef.current = true;
        onCloseRef.current();
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        lastTouchY = null;
        dragState.active = false;
        dragState.startedInHandle = false;
        dragState.startTime = 0;
        return;
      }

      const touchY = e.touches[0].clientY;
      lastTouchY = touchY;

      // Enable swipe-down-to-dismiss on mobile bottom sheets (< 640px)
      const isMobile =
        typeof window !== "undefined" && window.innerWidth < 640;
      const targetInsidePanel =
        panelRef.current &&
        typeof Node !== "undefined" &&
        e.target instanceof Node &&
        panelRef.current.contains(e.target);

      if (
        !isMobile ||
        isTopAligned ||
        disableCloseRef.current ||
        !targetInsidePanel
      ) {
        dragState.active = false;
        dragState.startedInHandle = false;
        dragState.startTime = 0;
        return;
      }

      const startedInHandle = isInsideDragHandle(e.target, dialog);
      if (!startedInHandle) {
        const scrollables = getScrollableAncestors(e.target, dialog);
        if (scrollables.some((el) => el.scrollTop > 0)) {
          dragState.active = false;
          dragState.startedInHandle = false;
          dragState.startTime = 0;
          return;
        }
      }

      if (resetTimerId !== null) {
        window.clearTimeout(resetTimerId);
        resetTimerId = null;
      }
      dragState.active = false;
      dragState.startedInHandle = startedInHandle;
      dragState.startY = touchY;
      dragState.startTime = Date.now();
      dragState.lastY = touchY;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!dialog.open || e.touches.length !== 1) return;
      const currentY = e.touches[0].clientY;
      const deltaY = lastTouchY === null ? 0 : currentY - lastTouchY;
      lastTouchY = currentY;

      const scrollables = getScrollableAncestors(e.target, dialog);

      // Handle mobile swipe-down-to-dismiss gesture
      if (dragState.startTime > 0 && !disableCloseRef.current) {
        const dy = currentY - dragState.startY;
        dragState.lastY = currentY;

        if (!dragState.active) {
          if (dy > 6) {
            if (
              !dragState.startedInHandle &&
              scrollables.some((el) => el.scrollTop > 0)
            ) {
              dragState.startTime = 0;
            } else {
              dragState.active = true;
            }
          }
        }

        if (dragState.active) {
          const clampedDy = Math.max(0, dy);
          dialog.style.transition = "none";
          dialog.style.translate = `0 ${clampedDy}px`;
          const progress = Math.min(1, clampedDy / 320);
          const isDark =
            typeof document !== "undefined" &&
            document.documentElement?.classList?.contains?.("dark");
          const baseAlpha = isDark ? 0.6 : 0.35;
          setBackdropAlpha(baseAlpha * (1 - progress));
          if (e.cancelable !== false) {
            e.preventDefault();
          }
          return;
        }
      }

      const canScrollInDirection = scrollables.some((el) => {
        const pullingDownFromTop = el.scrollTop <= 0 && deltaY > 0;
        const pullingUpFromBottom =
          el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && deltaY < 0;
        return !pullingDownFromTop && !pullingUpFromBottom;
      });
      if (canScrollInDirection) {
        return;
      }

      if (e.cancelable !== false) {
        e.preventDefault();
      }
    };

    const handleTouchEnd = () => {
      lastTouchY = null;
      if (!dragState.active) {
        dragState.startedInHandle = false;
        dragState.startTime = 0;
        return;
      }

      const dy = Math.max(0, dragState.lastY - dragState.startY);
      const elapsed = Math.max(1, Date.now() - dragState.startTime);
      const velocity = dy / elapsed;
      dragState.active = false;
      dragState.startedInHandle = false;
      dragState.startTime = 0;

      if (!disableCloseRef.current && (dy > 90 || (dy > 45 && velocity > 0.45))) {
        const prefersReducedMotion =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (prefersReducedMotion) {
          closeFromSwipe();
          return;
        }
        dialog.style.transition =
          "translate 0.22s cubic-bezier(0.32, 0.72, 0, 1)";
        dialog.style.translate = "0 100%";
        setBackdropAlpha(0);
        dismissTimerId = window.setTimeout(() => {
          dismissTimerId = null;
          closeFromSwipe();
        }, 210);
        return;
      }

      resetSheetPosition();
    };

    const hasDocument = typeof document !== "undefined";
    if (hasDocument) {
      document.addEventListener("touchstart", handleTouchStart, {
        passive: true,
      });
      document.addEventListener("touchmove", handleTouchMove, {
        passive: false,
      });
      document.addEventListener("touchend", handleTouchEnd, {
        passive: true,
      });
      document.addEventListener("touchcancel", handleTouchEnd, {
        passive: true,
      });
    }

    return () => {
      isUnmountingRef.current = true;
      if (dismissTimerId !== null) {
        window.clearTimeout(dismissTimerId);
      }
      if (resetTimerId !== null) {
        window.clearTimeout(resetTimerId);
      }
      if (dialog.style) {
        clearSheetInlineStyles();
      }
      if (!supportsClosedBy) {
        dialog.removeEventListener("pointerdown", handlePointerDown);
        dialog.removeEventListener("pointerup", handlePointerUp);
        dialog.removeEventListener("pointercancel", handlePointerCancel);
      }
      if (hasDocument) {
        document.removeEventListener("touchstart", handleTouchStart);
        document.removeEventListener("touchmove", handleTouchMove);
        document.removeEventListener("touchend", handleTouchEnd);
        document.removeEventListener("touchcancel", handleTouchEnd);
      }
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      }
    };
  }, [initialFocusRef, backdropClassName]);

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (disableClose) {
      e.preventDefault();
    }
  };

  const handleClose = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (e.currentTarget?.open) return;
    if (isUnmountingRef.current || hasNotifiedCloseRef.current) return;
    hasNotifiedCloseRef.current = true;
    if (e.currentTarget) {
      e.currentTarget.returnValue = "";
    }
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
