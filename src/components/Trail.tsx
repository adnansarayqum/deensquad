"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { afterArrive, afterBack, readTrail, writeTrail } from "@/lib/client/trail";

const here = () => location.pathname + location.search + location.hash;

/**
 * Keeps the trail of screens (src/lib/client/trail.ts) in step with the browser's history, for `BackLink`.
 * Renders nothing. Signing out lands on /sign-in, which starts the trail again.
 */
export function Trail() {
  const path = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    // Back and Forward: cut the trail to the screen they land on. (A pop-up closing is a pop on the same
    // address, which changes nothing.)
    const onPop = () => writeTrail(afterBack(readTrail(), here(), history.length));
    const onHash = () => writeTrail(afterArrive(readTrail(), here(), history.length));
    window.addEventListener("popstate", onPop);
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  useEffect(() => {
    if (path.startsWith("/sign-in")) writeTrail([]);
    else writeTrail(afterArrive(readTrail(), here(), history.length));
  }, [path, search]);

  return null;
}
