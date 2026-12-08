import React from "react";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link
        rel="preload"
        as="image"
        href="/images/campus-toulon-mobile.webp"
        media="(max-width: 1023px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/images/campus-toulon-desktop.webp"
        media="(min-width: 1024px)"
        fetchPriority="high"
      />
      {children}
    </>
  );
}
