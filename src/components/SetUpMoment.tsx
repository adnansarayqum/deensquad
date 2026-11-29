"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Star } from "lucide-react";
import { buzz } from "@/lib/feedback/feedback";

/** Kept on the phone: "1" once this phone has shown the celebration for the To-do list as it now stands. */
const KEY = "ds-todo-celebrated";

/**
 * The To-do list's finish line (29 Nov 2026): a gold card, with a short burst and shimmer the first time this phone
 * sees every step done (CSS, `.celebrate` in globals.css). Later visits get the same card, still. A step that
 * opens again (a new season's contract) clears the mark, so finishing again is celebrated again.
 */
export function SetUpMoment({ done, children }: { done: boolean; children?: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      if (!done) return localStorage.removeItem(KEY);
      if (localStorage.getItem(KEY) === "1") return;
      localStorage.setItem(KEY, "1");
    } catch {
      return;
    }
    if (card.current) card.current.dataset.celebrate = "1";
    buzz();
  }, [done]);
  if (!done) return null;
  return (
    <div ref={card} className="celebrate relative flex items-center gap-3 overflow-hidden rounded-app bg-gold-tint px-3.5 py-3">
      <span aria-hidden className="celebrate-burst">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ transform: `rotate(${i * 30 + (i % 2 ? 11 : 0)}deg)` }}>
            <i className={["bg-crest-gold", "bg-floodlight", "bg-grass"][i % 3]} style={{ animationDelay: `${(i % 4) * 30}ms` }} />
          </span>
        ))}
      </span>
      <span aria-hidden className="relative grid h-10 w-10 shrink-0 place-items-center rounded-pill bg-crest-gold text-on-gold">
        <Star size={20} fill="currentColor" />
      </span>
      <div className="relative min-w-0">{children}</div>
    </div>
  );
}
