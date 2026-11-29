"use client";

import { useSyncExternalStore } from "react";

/** Ticks every 20 seconds; the server and the first paint have no clock (null), so they can't disagree. */
const subscribe = (tick: () => void) => {
  const timer = setInterval(tick, 20_000);
  return () => clearInterval(timer);
};
const minuteNow = () => Math.floor(Date.now() / 20_000);

/**
 * The countdown on Home's session-day card: "Starts in 2 hr 14 min", then "Starting now" and "On now". Hours and
 * minutes only (seconds would make a calm card busy). Before the page's script runs it says when it starts.
 */
export function StartsIn({ startsAt, endsAt, startClock, endClock }: { startsAt: string; endsAt: string; startClock: string; endClock: string }) {
  const tick = useSyncExternalStore(subscribe, minuteNow, () => null);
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
  const now = tick * 20_000;
  const left = Math.ceil((new Date(startsAt).getTime() - now) / 60_000);
  if (left <= 0) {
    const over = now >= new Date(endsAt).getTime();
    return (
      <p className="flex flex-col">
        <span className="text-small text-on-pitch-muted">{over ? "Finished at" : "On now, until"}</span>
        <span className={figure}>{endClock}</span>
      </p>
    );
  }
  const hours = Math.floor(left / 60);
  const minutes = left % 60;
  return (
    <p className="flex flex-col" role="timer" aria-label={`Starts in ${hours ? `${hours} hr ` : ""}${minutes} min`}>
      <span className="text-small text-on-pitch-muted">Starts in</span>
      <span aria-hidden className="flex items-baseline gap-1">
        {hours ? (
          <>
            <span className={figure}>{hours}</span>
            <span className={unit}>hr</span>
          </>
        ) : null}
        <span className={figure}>{minutes}</span>
        <span className={unit}>min</span>
      </span>
    </p>
  );
}
