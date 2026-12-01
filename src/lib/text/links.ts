// Admins paste links into an event's details or "how to join" (1 Dec 2026, the owner's screenshot: a WhatsApp
// group link ran off the card and couldn't be tapped). Text is split into plain runs and links; each link gets a
// short name a parent can read, and only http(s) addresses ever become links. Pure, so it's tested alone.

export type TextPart = { kind: "text"; text: string } | { kind: "link"; href: string; label: string };

// A web address: starts with http(s):// and runs to the next space. Trailing punctuation that ends a sentence
// ("…join here: https://x.com/y." or "(https://x.com)") is not part of it.
const URL_RE = /https?:\/\/[^\s<>"]+/gi;
const TRAILING = /[.,;:!?)\]'"]+$/;

/** Splits text into plain runs and links, in order. Text with no link comes back as one text part. */
export function textWithLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    let raw = match[0];
    const trail = raw.match(TRAILING)?.[0] ?? "";
    // Keep a closing bracket that belongs to the address, e.g. a Wikipedia page "…_(club)".
    const keepParen = trail.startsWith(")") && raw.slice(0, -trail.length).includes("(") ? 1 : 0;
    raw = raw.slice(0, raw.length - trail.length + keepParen);
    const start = match.index ?? 0;
    const url = safeUrl(raw);
    if (!url) continue;
    if (start > last) parts.push({ kind: "text", text: text.slice(last, start) });
    parts.push({ kind: "link", href: url.href, label: linkLabel(url) });
    last = start + raw.length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts.length ? parts : [{ kind: "text", text }];
}

function safeUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** A short name for a link: what it does for the well-known ones, else the site's name. */
export function linkLabel(url: URL): string {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "chat.whatsapp.com") return "Join the WhatsApp group";
  if (host === "whatsapp.com" && url.pathname.startsWith("/channel")) return "Follow the WhatsApp channel";
  if (host === "wa.me" || host === "api.whatsapp.com") return "Message on WhatsApp";
  if (host === "instagram.com") return "See it on Instagram";
  if (host === "facebook.com" || host === "fb.me" || host === "m.facebook.com") return "See it on Facebook";
  if (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com") return "Watch on YouTube";
  if (host === "maps.app.goo.gl" || (host.startsWith("google.") && url.pathname.startsWith("/maps"))) return "Open the map";
  if (host === "forms.gle" || (host === "docs.google.com" && url.pathname.startsWith("/forms"))) return "Fill in the form";
  if (host === "eventbrite.co.uk" || host === "eventbrite.com") return "Book on Eventbrite";
  return `Open ${host}`;
}
