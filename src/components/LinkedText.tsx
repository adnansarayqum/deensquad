import { ExternalLink } from "lucide-react";
import { ICON } from "@/components/ui";
import { textWithLinks } from "@/lib/text/links";

/**
 * Text that may hold pasted web addresses: each becomes a tappable link with a short name ("Join the WhatsApp
 * group") instead of a long address that runs off the card. Anything left over still wraps inside the card.
 */
export function LinkedText({ text, className = "" }: { text: string; className?: string }) {
  const parts = textWithLinks(text);
  return (
    <p className={`whitespace-pre-line [overflow-wrap:anywhere] ${className}`}>
      {parts.map((part, i) =>
        part.kind === "text" ? (
          <span key={i}>{part.text}</span>
        ) : (
          <a
            key={i}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${part.label} (opens outside the app)`}
            className="inline-flex min-h-12 items-center gap-1.5 align-middle font-bold text-grass-text underline underline-offset-4"
          >
            {part.label}
            <ExternalLink aria-hidden size={ICON.sm} className="shrink-0" />
          </a>
        ),
      )}
    </p>
  );
}
