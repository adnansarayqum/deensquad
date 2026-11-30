import type { ReactNode } from "react";
import { BackLink } from "@/components/BackLink";
import { ChevronLeft } from "lucide-react";
import { AppHeader, TITLE } from "@/components/ui";

/** Header for a step inside the checklist: back link, title, one line of context. */
export function BackHeader({ back, backLabel, title, children }: { back: string; backLabel: string; title: string; children?: ReactNode }) {
  return (
    <AppHeader>
      <BackLink href={back} label={backLabel} before={<ChevronLeft aria-hidden size={20} />} className="inline-flex min-h-12 items-center gap-1 self-start text-small font-bold text-grass-text" />
      <h1 className={`pr-36 max-[374px]:pr-28 ${TITLE}`}>{title}</h1>
      {children ? <p className="text-small leading-[22px] text-ink-muted">{children}</p> : null}
    </AppHeader>
  );
}
