"use client";

import { useSyncExternalStore } from "react";

/** Ticks every second; the server and the first paint have no clock (null), so they can't disagree. */
const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 1_000);
  return () => clearInterval(timer);
};
const secondNow = () => Math.floor(Date.now() / 1_000);

/**
 * The countdown on Home's session-day card: "Starts in 2 hr 14 min 05 sec" (seconds since 4 Dec 2026, the owner's
 * request), then "On now" and "Finished at". Before the page's script runs it says when it starts. Screen readers
 * get the minutes only, so the label doesn't change every second.
 */
export function StartsIn({ startsAt, endsAt, startClock, endClock }: { startsAt: string; endsAt: string; startClock: string; endClock: string }) {
  const tick = useSyncExternalStore(subscribe, secondNow, () => null);
  const figure = "font-display text-[44px] leading-none tabular-nums";
  const unit = "pr-2 text-small text-on-pitch-muted";
  if (tick === null) {
    return (
      <p className="flex flex-col">
        <span className="text-small text-on-pitch-muted">Starts at</span>
        <span className={figure}>{startClock}</span>
      </p>
    );
  }
  const now = tick * 1_000;
  const left = Math.ceil((new Date(startsAt).getTime() - now) / 1_000);
  if (left <= 0) {
    const over = now >= new Date(endsAt).getTime();
    return (
      <p className="flex flex-col">
        <span className="text-small text-on-pitch-muted">{over ? "Finished at" : "On now, until"}</span>
        <span className={figure}>{endClock}</span>
      </p>
    );
  }
  const hours = Math.floor(left / 3600);
  const minutes = Math.floor((left % 3600) / 60);
  const seconds = left % 60;
  const spokenMinutes = Math.ceil((left % 3600) / 60);
  return (
    <p className="flex flex-col" role="timer" aria-label={`Starts in ${hours ? `${hours} hr ` : ""}${spokenMinutes} min`}>
      <span className="text-small text-on-pitch-muted">Starts in</span>
      <span aria-hidden className="flex flex-wrap items-baseline gap-x-1">
        {hours ? (
          <>
            <span className={figure}>{hours}</span>
            <span className={unit}>hr</span>
          </>
        ) : null}
        <span className={figure}>{hours ? String(minutes).padStart(2, "0") : minutes}</span>
        <span className={unit}>min</span>
        <span className={figure}>{String(seconds).padStart(2, "0")}</span>
        <span className={unit}>sec</span>
      </span>
    </p>
  );
}
