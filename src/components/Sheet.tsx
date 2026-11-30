"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useBackCloses } from "@/lib/client/back-closes";
import { useTapShield } from "./TapShield";

/** Drag the handle further than this and letting go closes the sheet. */
const CLOSE_AFTER_PX = 90;

/**
 * A bottom sheet (29 Nov 2026): a small task that slides up over the screen it belongs to, instead of a box in the
 * page or a page of its own. A modal <dialog>, so the page behind can't be reached, Escape closes it and focus comes
 * back to where it was. Closes on a tap outside, the handle (a Close button; drag it down with a finger) or
 * whatever the content calls `onClose` for. What's inside stays mounted while it's shut, so a form there keeps
 * its state.
 */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  // The handle sits over the page's own controls: a double tap's second tap must not reach them.
  const { shield, raise } = useTapShield();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const shut = () => {
    raise();
    setDrag(0);
    start.current = null;
    onClose();
  };
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    start.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
  };
  // The phone's Back closes the sheet and stays on the screen.
  useBackCloses(open, shut);
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > CLOSE_AFTER_PX) shut();
    else setDrag(0);
  };

  return (
    <>
      <dialog
        ref={dialog}
        aria-label={label}
        className="sheet"
        style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
        // Escape, or the browser's own close: keep the caller's state in step.
        onClose={() => {
          if (open) shut();
        }}
        // A tap on the dimmed page (the dialog's own box is filled by its content).
        onClick={(e) => {
          if (e.target === e.currentTarget) shut();
        }}
      >
        <div className="flex flex-col px-4 pb-5">
          <button
            type="button"
            aria-label="Close"
            onClick={() => {
              // A drag ends in a click too: only a plain tap closes.
              if (drag === 0) shut();
            }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="mx-auto grid min-h-9 w-24 touch-none place-items-center"
          >
            <span aria-hidden className="h-[5px] w-10 rounded-pill bg-line" />
          </button>
          {children}
        </div>
      </dialog>
      {shield}
    </>
  );
}
