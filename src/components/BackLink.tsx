"use client";

import Link from "next/link";
import { useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { TRAIL_EVENT, TRAIL_KEY, readTrail, wayBack } from "@/lib/client/trail";

const subscribe = (f: () => void) => {
  window.addEventListener(TRAIL_EVENT, f);
  return () => window.removeEventListener(TRAIL_EVENT, f);
};
const snapshot = () => {
  try {
    return sessionStorage.getItem(TRAIL_KEY) ?? "";
  } catch {
    return "";
  }
};

/**
 * A screen's back link. Without JavaScript, or opened cold (a notification, a bookmark), it's a plain link to
 * `href` named `label`. Once the person has come here from another screen in the app, it takes them back to that
 * screen through the browser's history, so its filters and the place they'd scrolled to are as they left them,
 * and says where that is when it isn't the screen the link was written for ("Overview", not "Families", for a
 * family opened from the overview).
 */
export function BackLink({ href, label, className, before }: { href: string; label: string; className?: string; before?: ReactNode }) {
  // The trail itself, as text: the server and the first paint have none, so they render the plain link.
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  const way = raw ? wayBack(readTrail(), href) : null;

  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!way || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const want = way.url;
    history.go(-way.steps);
    // If history didn't hold what the trail said (it can drift), go there directly.
    window.setTimeout(() => {
      if (location.pathname + location.search + location.hash !== want) location.assign(want);
    }, 900);
  };

  return (
    <Link href={way?.url ?? href} onClick={click} className={className}>
      {before}
      {way?.label ?? label}
    </Link>
  );
}
