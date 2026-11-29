import { ExternalLink } from "lucide-react";
import { directionsUrl } from "@/lib/parent/views";

/** "Directions" to a session's venue: a Google Maps search, opened outside the app. Nothing while the venue isn't known. */
/** `onPitch`: drawn on a dark pitch card (Home's session-day card). */
export function Directions({ venue, onPitch = false }: { venue: string; onPitch?: boolean }) {
  const url = directionsUrl(venue);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener"
      aria-label={`Directions to ${venue}`}
      className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 text-small font-bold underline ${onPitch ? "text-on-pitch" : "text-grass-text"}`}
    >
      Directions
      <ExternalLink aria-hidden size={16} />
    </a>
  );
}
