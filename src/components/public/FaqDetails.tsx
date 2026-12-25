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
  return (
    <details open={defaultOpen} className="group faq-item">
      <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] [&::-webkit-details-marker]:hidden">
        <span>{question}</span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-250 group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="px-5 pb-5 text-[14px] leading-[1.65] text-[var(--text-secondary)]">
        <p>{answer}</p>
      </div>
    </details>
  );
}
