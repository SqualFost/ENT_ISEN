"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseHorizontalSwipeOptions {
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  /** Minimum horizontal distance (px) to trigger navigation. */
  thresholdPx?: number;
  /** Fast-flick velocity threshold (px/ms) for short swipes. */
  velocityThreshold?: number;
  /** Maximum visual drag offset (px) while dragging. */
  maxDragPx?: number;
  /** Disable swipe (e.g., when container itself can scroll horizontally). */
  disabled?: boolean;
}

interface SwipeState {
  dragX: number;
  isDragging: boolean;
  /** Non-null right after a swipe triggers so the new view can slide in. */
  enterFrom: "left" | "right" | null;
}

/**
 * Native-feeling horizontal swipe hook (touch + pen) that never blocks
 * vertical scrolling (`touch-action: pan-y`) and suppresses accidental clicks
 * on child buttons after a horizontal drag.
 */
export function useHorizontalSwipe({
  onSwipeLeft,
  onSwipeRight,
  thresholdPx = 56,
  velocityThreshold = 0.45,
  maxDragPx = 110,
  disabled = false,
}: UseHorizontalSwipeOptions) {
  const [state, setState] = useState<SwipeState>({
    dragX: 0,
    isDragging: false,
    enterFrom: null,
  });

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lockedAxisRef = useRef<"x" | "y" | null>(null);
  const activeTouchIdRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const enterTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingDragXRef = useRef(0);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const triggerEnterAnimation = useCallback((direction: "left" | "right") => {
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current);
    }
    setState({ dragX: 0, isDragging: false, enterFrom: direction });
    enterTimerRef.current = window.setTimeout(() => {
      setState((prev) => ({ ...prev, enterFrom: null }));
      enterTimerRef.current = null;
    }, 240);
  }, []);

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (disabled || e.touches.length !== 1) return;
      const t = e.touches[0];
      activeTouchIdRef.current = t.identifier;
      startXRef.current = t.clientX;
      startYRef.current = t.clientY;
      startTimeRef.current = Date.now();
      lockedAxisRef.current = null;
      suppressClickRef.current = false;
    },
    [disabled]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (disabled || activeTouchIdRef.current === null) return;
      const t = Array.from(e.touches).find(
        (touch) => touch.identifier === activeTouchIdRef.current
      );
      if (!t) return;

      const dx = t.clientX - startXRef.current;
      const dy = t.clientY - startYRef.current;

      if (lockedAxisRef.current === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          lockedAxisRef.current = "x";
          suppressClickRef.current = true;
        } else {
          lockedAxisRef.current = "y";
          return;
        }
      }

      if (lockedAxisRef.current !== "x") return;

      // Rubber-band clamping throttled via requestAnimationFrame
      pendingDragXRef.current = Math.max(
        -maxDragPx,
        Math.min(maxDragPx, dx * 0.72)
      );
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          if (lockedAxisRef.current === "x") {
            setState({
              dragX: pendingDragXRef.current,
              isDragging: true,
              enterFrom: null,
            });
          }
        });
      }
    },
    [disabled, maxDragPx]
  );

  const finishTouch = useCallback(
    (endClientX?: number) => {
      if (activeTouchIdRef.current === null) return;
      const wasHorizontal = lockedAxisRef.current === "x";
      activeTouchIdRef.current = null;
      lockedAxisRef.current = null;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      if (!wasHorizontal || endClientX === undefined) {
        setState((prev) =>
          prev.isDragging || prev.dragX !== 0
            ? { ...prev, dragX: 0, isDragging: false }
            : prev
        );
        return;
      }

      const dx = endClientX - startXRef.current;
      const elapsed = Math.max(1, Date.now() - startTimeRef.current);
      const velocity = Math.abs(dx) / elapsed;

      const shouldTrigger =
        Math.abs(dx) >= thresholdPx ||
        (Math.abs(dx) >= 24 && velocity >= velocityThreshold);

      if (shouldTrigger) {
        if (dx < 0) {
          onSwipeLeft();
          triggerEnterAnimation("right");
        } else {
          onSwipeRight();
          triggerEnterAnimation("left");
        }
      } else {
        setState({ dragX: 0, isDragging: false, enterFrom: null });
      }

      // Reset click suppression on next tick so the synthetic click is ignored
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    },
    [
      onSwipeLeft,
      onSwipeRight,
      thresholdPx,
      velocityThreshold,
      triggerEnterAnimation,
    ]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      const t = Array.from(e.changedTouches).find(
        (touch) => touch.identifier === activeTouchIdRef.current
      );
      finishTouch(t?.clientX);
    },
    [finishTouch]
  );

  const onTouchCancel = useCallback(() => {
    finishTouch(undefined);
  }, [finishTouch]);

  const onClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  return {
    dragX: state.dragX,
    isDragging: state.isDragging,
    enterFrom: state.enterFrom,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
      onClickCapture,
    },
  };
}
