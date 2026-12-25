"use client";

import React, { useState } from "react";

export function EntMark({
  size = 30,
  className = "",
  muted = false,
  decorative = false,
}: {
  size?: number;
  className?: string;
  muted?: boolean;
  decorative?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "ENT ISEN"}
      aria-hidden={decorative ? "true" : undefined}
      className={`block shrink-0 ${className}`}
    >
      <path
        d="M34.5 24A13.5 13.5 0 1 0 31.64 32.31"
        fill="none"
        stroke={muted ? "var(--text-secondary)" : "var(--text-primary)"}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M7.5 24H44.5"
        fill="none"
        stroke="#E70021"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandLogo({
  size = "sm",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const cfg = {
    sm: { icon: 30, title: "text-[20px]", by: "text-[12px]", imgH: "h-[10px]", imgW: 25, imgPxH: 10, gap: "gap-2.5" },
    md: { icon: 36, title: "text-[24px]", by: "text-[12px]", imgH: "h-[11px]", imgW: 27, imgPxH: 11, gap: "gap-2.5" },
    lg: { icon: 52, title: "text-[34px]", by: "text-[13px]", imgH: "h-[14px]", imgW: 34, imgPxH: 14, gap: "gap-3" },
  }[size];

  return (
    <div className={`inline-flex items-center ${cfg.gap} ${className}`}>
      <EntMark size={cfg.icon} decorative />
      <div className="flex flex-col gap-[2px] leading-none">
        <span
          className={`${cfg.title} font-bold tracking-[-0.03em] text-[var(--text-primary)]`}
        >
          ent
        </span>
        <span
          className={`inline-flex items-center gap-[5px] ${cfg.by} font-medium whitespace-nowrap text-[var(--text-secondary)]`}
        >
          <span>by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/isen-logo.webp"
            alt="ISEN"
            width={cfg.imgW}
            height={cfg.imgPxH}
            className={`block ${cfg.imgH} w-auto`}
          />
        </span>
      </div>
    </div>
  );
}

export function UserAvatar({
  size = 44,
  src,
  alt = "Photo de profil",
  className = "",
}: {
  size?: number;
  src?: string | null;
  alt?: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmedSrc = typeof src === "string" ? src.trim() : "";
  const showImage = Boolean(trimmedSrc) && failedSrc !== trimmedSrc;

  return (
    <span
      aria-hidden={!showImage}
      style={{ width: size, height: size }}
      className={`block shrink-0 overflow-hidden rounded-full bg-[#B8B8BE] dark:bg-[#5A5A5F] ${className}`}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={trimmedSrc}
          alt={alt}
          width={size}
          height={size}
          onError={() => setFailedSrc(trimmedSrc)}
          className="block h-full w-full object-cover object-top"
        />
      ) : (
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 24 24"
          className="block fill-white"
        >
          <circle cx="12" cy="9.4" r="4.3" />
          <ellipse cx="12" cy="22.6" rx="8.4" ry="7.2" />
        </svg>
      )}
    </span>
  );
}
