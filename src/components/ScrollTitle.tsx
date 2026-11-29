"use client";

import { useEffect, useRef } from "react";

/**
 * A slim frosted bar at the top of parent screens (29 Nov 2026) that fades in with the screen's title once the big
 * title has scrolled away, the pair of the floating tab bar. It only repeats the page's own h1, so it's hidden from
 * screen readers and takes no taps. Written straight to the DOM on scroll: no render per frame.
 */
export function ScrollTitle() {
  const bar = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = bar.current;
      if (!el) return;
      const h1 = document.querySelector("h1");
      const gone = h1 ? h1.getBoundingClientRect().bottom < el.getBoundingClientRect().bottom - 8 : false;
      if (gone && text.current && h1) text.current.textContent = h1.textContent;
      el.dataset.on = gone ? "1" : "";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div
      ref={bar}
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-10 border-b border-line/70 bg-cream/80 pt-[env(safe-area-inset-top)] opacity-0 backdrop-blur-lg transition-opacity duration-200 data-[on='1']:opacity-100 motion-reduce:transition-none"
    >
      <div className="mx-auto app-column grid h-11 place-items-center px-24">
        <span ref={text} className="max-w-full truncate text-body font-bold text-ink" />
      </div>
    </div>
  );
}
