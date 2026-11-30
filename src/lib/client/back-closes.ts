"use client";

import { useEffect, useRef } from "react";

/**
 * A pop-up (a bottom sheet, the photo viewer, the More menu) gets its own history entry while it's open, so the
 * phone's Back closes it and stays on the screen, as it does in any app. Closing it another way steps back over
 * that entry, unless the person has moved to another screen meanwhile.
 */
export function useBackCloses(open: boolean, close: () => void) {
  const closer = useRef(close);
  useEffect(() => {
    closer.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const at = location.href;
    let mine = true;
    history.pushState({ layer: 1 }, "");
    const onPop = () => {
      mine = false;
      closer.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (mine && location.href === at) history.back();
    };
  }, [open]);
}
