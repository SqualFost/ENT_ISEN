"use client";

import React, { useRef } from "react";
import { ChevronDown } from "lucide-react";

export function FaqDetails({
  question,
  answer,
  defaultOpen = false,
}: {
  question: string;
  answer: string;
  defaultOpen?: boolean;
}) {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const summaryRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const animationRef = useRef<Animation | null>(null);

  const handleSummaryClick = (e: React.MouseEvent<HTMLElement>) => {
    const details = detailsRef.current;
    const summary = summaryRef.current;
    const content = contentRef.current;
    if (!details || !summary || !content) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || typeof details.animate !== "function") {
      return;
    }

    e.preventDefault();
    details.style.overflow = "hidden";

    if (animationRef.current) {
      animationRef.current.cancel();
      animationRef.current = null;
    }

    const startHeight = details.offsetHeight;
    const isOpening = !details.open;

    if (isOpening) {
      details.open = true;
    }

    const endHeight = isOpening
      ? summary.offsetHeight + content.offsetHeight
      : summary.offsetHeight;

    if (startHeight === endHeight) {
      if (!isOpening) details.open = false;
      details.style.overflow = "";
      return;
    }

    const animation = details.animate(
      { height: [`${startHeight}px`, `${endHeight}px`] },
      {
        duration: 260,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );

    animationRef.current = animation;
    animation.onfinish = () => {
      if (!isOpening) {
        details.open = false;
      }
      details.style.overflow = "";
      animationRef.current = null;
    };
    animation.oncancel = () => {
      animationRef.current = null;
    };
  };

  return (
    <details
      ref={detailsRef}
      open={defaultOpen}
      className="group faq-item"
    >
      <summary
        ref={summaryRef}
        onClick={handleSummaryClick}
        className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] [&::-webkit-details-marker]:hidden"
      >
        <span>{question}</span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-250 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div
        ref={contentRef}
        className="px-5 pb-5 text-[14px] leading-[1.65] text-[var(--text-secondary)]"
      >
        <p>{answer}</p>
      </div>
    </details>
  );
}
