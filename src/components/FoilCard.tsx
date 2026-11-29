"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/**
 * A collectible-card shine over the Player of the week picture (29 Nov 2026): the card tilts and a foil sheen
 * follows a finger or the mouse; left alone, the sheen drifts slowly (CSS, `.foil` in globals.css). Decoration
 * only: the picture inside keeps its own alt text, and nothing moves under reduced motion. It follows a finger,
 * not the phone's tilt, because iPhones only give tilt after a permission prompt.
 */
export function FoilCard({ children }: { children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = card.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height));
    el.dataset.live = "1";
    el.style.setProperty("--fx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--fy", `${(y * 100).toFixed(1)}%`);
    el.style.setProperty("--rx", `${((0.5 - y) * 12).toFixed(1)}deg`);
    el.style.setProperty("--ry", `${((x - 0.5) * 16).toFixed(1)}deg`);
  };
  const rest = () => {
    const el = card.current;
    if (!el) return;
    delete el.dataset.live;
    for (const name of ["--fx", "--fy", "--rx", "--ry"]) el.style.removeProperty(name);
  };
  return (
    <div className="foil-stage">
      <div ref={card} className="foil" onPointerMove={move} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest}>
        {children}
        <span aria-hidden className="foil-sheen" />
        <span aria-hidden className="foil-glare" />
      </div>
    </div>
  );
}
