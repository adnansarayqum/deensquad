import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader, Section } from "@/components/admin/bits";
import { countHealth, healthActions, healthInsights, loadHealth, type Tab } from "@/lib/admin/health";
import { coachLimit, requireStaff } from "@/lib/auth/session";
import { AGE_GROUPS } from "@/lib/domain";
import { asUser } from "@/lib/db";

export const metadata: Metadata = { title: "Club health" };

type Tone = "good" | "warn" | "gold" | "plain";
const TILE: Record<Tone, string> = {
  good: "bg-grass-tint text-grass-text",
  warn: "bg-orange-tint text-kit-orange",
  gold: "bg-gold-tint text-gold-text",
  plain: "border border-line bg-paper text-ink-muted",
};

/** One number, in words, that opens the names behind it. A zero is shown plainly and isn't a link. */
function Stat({ n, label, tab, f, tone, group }: { n: number; label: string; tab: Tab; f: string; tone: Tone; group: string | null }) {
  const inner = (
    <>
      <span className="font-display text-[40px] leading-none text-ink tabular-nums">{n}</span>
      <span className="pr-4 text-meta leading-[17px] font-bold">{label}</span>
    </>
  );
  const shape = "relative flex min-h-[84px] flex-col gap-1 rounded-web p-3";
  if (n === 0) return <div className={`${shape} ${TILE.plain}`}>{inner}</div>;
  return (
    <Link href={`/admin/health/parents?tab=${tab}&f=${f}${group ? `&group=${group}` : ""}`} aria-label={`${n} ${label}: see who`} className={`${shape} ${TILE[tone]}`}>
      {inner}
      <ChevronRight aria-hidden size={16} className="absolute top-3 right-2.5 text-ink-muted" />
    </Link>
  );
}

function Means({ children }: { children: string | null }) {
  return children ? <p className="rounded-web bg-cream px-3 py-2.5 text-small leading-[22px]">{children}</p> : null;
}

/**
 * Club health (29 Nov 2026): four questions the owner asks, each number a link to the families or children behind
 * it and a way to contact them (`/admin/health/parents`). A group coach sees their own groups.
 */
export default async function ClubHealthPage({ searchParams }: PageProps<"/admin/health">) {
  const user = await requireStaff();
  const { group: asked } = await searchParams;
  const allowed = coachLimit(user.staff!) ?? AGE_GROUPS;
  const group = allowed.find((g) => g === asked) ?? null;
  const facts = await asUser(user.id, (tx) => loadHealth(tx, group ? [group] : allowed));
  const counts = countHealth(facts);
  const actions = healthActions(facts, counts);
  const means = healthInsights(facts, counts);
  const when = facts.postDays === 7 ? "this week's posts" : "the last 30 days' posts";
  const m = counts.messages;

  return (
    <div className="flex flex-col gap-4 lg:max-w-4xl">
      <PageHeader
        back={{ href: "/admin", label: "Overview" }}
        title="Club health"
        subtitle={`${counts.families} ${counts.families === 1 ? "family" : "families"}, ${counts.children} ${counts.children === 1 ? "child" : "children"}. Tap any number to see who it is.`}
      >
        {allowed.length > 1 ? (
          <nav aria-label="Group" className="flex flex-wrap gap-2">
            {[null, ...allowed].map((g) => (
              <Link
                key={g ?? "all"}
                href={g ? `/admin/health?group=${g}` : "/admin/health"}
                aria-current={g === group ? "page" : undefined}
                className={`inline-flex min-h-12 items-center rounded-pill border px-4 text-small font-bold ${
                  g === group ? "border-grass bg-grass-tint text-grass-text" : "border-line bg-paper text-ink"
                }`}
              >
                {g ?? "All"}
              </Link>
            ))}
          </nav>
        ) : null}
      </PageHeader>

      {actions.length ? (
        <Section title={actions.length === 1 ? "One thing worth doing this week" : "Worth doing this week"}>
          <ol className="flex flex-col divide-y divide-line">
            {actions.map((a, i) => (
              <li key={a.href + a.text} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-kit-orange text-small font-bold text-on-orange">
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-col">
                  <span className="text-body font-bold">{a.text}</span>
                  <span className="text-small text-ink-muted">{a.detail}</span>
                  <Link href={`${a.href}${group ? `&group=${group}` : ""}`} aria-label={`${a.link}: ${a.text}`} className="inline-flex min-h-12 items-center self-start text-small font-bold text-grass-text underline">
                    {a.link}
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Are families reading?">
          {m.reached === 0 ? (
            <p className="text-small text-ink-muted">Nothing has been posted to these families in the last 30 days.</p>
          ) : (
            <>
              <p className="text-small text-ink-muted">
                Of {m.reached} {m.reached === 1 ? "family" : "families"} sent {when}:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Stat n={m.read} label="read everything" tab="messages" f="read" tone="good" group={group} />
                <Stat n={m.seen} label="saw, not all read" tab="messages" f="seen" tone="gold" group={group} />
                <Stat n={m.none} label="saw nothing" tab="messages" f="none" tone="warn" group={group} />
              </div>
            </>
          )}
          <Means>{means.messages}</Means>
        </Section>

        <Section title="Can a notification reach them?">
          <div className="grid grid-cols-3 gap-2">
            <Stat n={counts.notifications.on} label="notifications on" tab="notifications" f="on" tone="good" group={group} />
            <Stat n={counts.notifications.off} label="notifications off" tab="notifications" f="off" tone="warn" group={group} />
            <Stat n={counts.notifications.notin} label="not on the app" tab="notifications" f="notin" tone="warn" group={group} />
          </div>
          <Means>{means.notifications}</Means>
        </Section>

        <Section title="Who's stopped coming?">
          <p className="text-small text-ink-muted">Children who have missed their latest sessions in a row:</p>
          <div className="grid grid-cols-2 gap-2">
            <Stat n={counts.attendance.slip} label="early warning, missed 2" tab="attendance" f="slip" tone="plain" group={group} />
            <Stat n={counts.attendance.drift} label="drifting, missed 3 or 4" tab="attendance" f="drift" tone="gold" group={group} />
            <Stat n={counts.attendance.quiet} label="gone quiet, missed 5 or more" tab="attendance" f="quiet" tone="warn" group={group} />
            <Stat n={counts.attendance.never} label="not been this season" tab="attendance" f="never" tone="warn" group={group} />
          </div>
          <Means>{means.attendance}</Means>
        </Section>

        <Section title="How is everyone paying?">
          <div className="grid grid-cols-2 gap-2">
            <Stat n={counts.payments.overdue} label="overdue" tab="payments" f="overdue" tone="warn" group={group} />
            <Stat n={counts.payments.none} label="no plan chosen" tab="payments" f="none" tone="warn" group={group} />
            <Stat n={counts.payments.check} label="say set up, to check" tab="payments" f="check" tone="gold" group={group} />
            <Stat n={counts.payments.payg} label="pay as you go" tab="payments" f="payg" tone="plain" group={group} />
            <Stat n={counts.payments.monthly} label="monthly plan" tab="payments" f="monthly" tone="good" group={group} />
          </div>
          <Means>{means.payments}</Means>
        </Section>
      </div>
    </div>
  );
}
