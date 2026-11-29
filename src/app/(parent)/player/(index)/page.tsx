import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Flame, Lock, Star } from "lucide-react";
import { badgeIcon } from "@/components/badgeIcons";
import { Card, Pill, TITLE } from "@/components/ui";
import { BADGE_RULES, REWARD_POINTS, groupPlural, type PaymentState } from "@/lib/domain";
import { getPlayerPage } from "@/lib/parent/load";
import { RememberChild } from "@/components/RememberChild";
import { FoilCard } from "@/components/FoilCard";
import { SpotlightShare } from "@/components/SpotlightShare";
import { staffNameForParents } from "@/lib/greeting";
import { weekWords } from "@/lib/spotlight/data";
import { StaffSwitch } from "@/components/StaffSwitch";
import { ProgressSummaryView } from "@/components/progress/ProgressSummary";
import { monthLabel } from "@/lib/progress/ratings";

export const metadata: Metadata = { title: "Family" };

export default async function PlayerPage({ searchParams }: PageProps<"/player">) {
  const flags = await searchParams;
  const { family, child, stats, badges, note, awards, progress, records, spotlights } = await getPlayerPage(flags.child);
  // Back from Add a child: the child it opened on was just added (only said for the child that's showing).
  const justAdded = child && flags.added === "1" && flags.child === child.id;

  return (
    <>
      {child ? <RememberChild id={child.id} /> : null}
      {child && stats ? (
        <header className="flex flex-col gap-3 px-4 pt-[max(env(safe-area-inset-top),20px)] text-ink">
          <StaffSwitch className="pt-4" />
          {family.children.length > 1 ? (
            <nav aria-label="Choose a child" className="relative flex flex-wrap gap-2 pt-4 pr-36 max-[374px]:pr-28">
              {family.children.map((c) => (
                <Link
                  key={c.id}
                  href={`/player?child=${c.id}`}
                  aria-current={c.id === child.id ? "page" : undefined}
                  className={`inline-flex min-h-12 items-center rounded-pill px-4 text-small font-bold ${
                    c.id === child.id ? "bg-pitch text-on-pitch" : "bg-fill text-ink"
                  }`}
                >
                  {c.firstName}
                </Link>
              ))}
            </nav>
          ) : null}
          {/* The player card: the one dark, striped surface on the screen, like a squad card: who, then this season. */}
          <div className={`relative flex flex-col overflow-hidden rounded-[24px] bg-pitch-deep text-on-pitch shadow-card ${family.children.length > 1 ? "" : "mt-16 max-[374px]:mt-14"}`}>
            <div aria-hidden className="stripes-v absolute inset-0 opacity-60" />
            <div className="relative flex items-end gap-4 px-4 pt-5 pb-4">
              {child.shirtNumber !== null ? (
                <span aria-hidden className="font-display text-[110px] leading-[0.78] text-floodlight">
                  {child.shirtNumber}
                </span>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1">
                <h1 className="font-display text-[40px] leading-[0.9] tracking-[0.02em]" data-bar-title={family.children.length > 1 ? `Family · ${child.firstName}` : undefined}>
                  {child.firstName} {child.lastName[0]}.
                </h1>
                <p className="text-small text-on-pitch-muted">
                  {child.shirtNumber ? <span className="sr-only">Shirt number {child.shirtNumber}. </span> : null}
                  {[groupPlural(child.ageGroup), child.position, `since ${new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(new Date(child.joinedOn))}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {stats.streakWeeks >= 2 ? (
                  <span className="inline-flex items-center gap-1.5 self-start rounded-pill bg-floodlight px-3 py-1 text-meta font-bold text-on-gold">
                    <Flame aria-hidden size={16} fill="currentColor" strokeWidth={0} />
                    {stats.streakWeeks}-week streak
                  </span>
                ) : null}
              </div>
              {child.photoFileId ? (
                // The photo the parent added for the coaches; their own child, so it's theirs to see.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/${child.photoFileId}`} alt="" width={72} height={72} className="mb-1 h-[72px] w-[72px] shrink-0 self-start rounded-pill border-2 border-on-pitch/30 object-cover" />
              ) : null}
            </div>
            {/* This season at a glance, on the card itself. */}
            {stats.attendancePct === null ? (
              <p className="relative border-t border-on-pitch/15 px-4 py-3 text-small text-on-pitch-muted">{child.firstName}&apos;s season starts after their first session.</p>
            ) : (
              <dl className={`relative grid ${awards ? "grid-cols-4" : "grid-cols-2"} divide-x divide-on-pitch/15 border-t border-on-pitch/15 bg-pitch-deep/60`}>
                <SeasonStat label={stats.sessions === 1 ? "session" : "sessions"} value={String(stats.sessions)} />
                <SeasonStat label="attended" value={`${stats.attendancePct}%`} />
                {/* No points or stars for some groups (U15). */}
                {awards ? (
                  <>
                    <SeasonStat label={awards.totals.points === 1 ? "point" : "points"} value={String(awards.totals.points)} gold />
                    <SeasonStat label={awards.totals.stars === 1 ? "star" : "stars"} value={String(awards.totals.stars)} gold />
                  </>
                ) : null}
              </dl>
            )}
            {/* The club rewards a child on reaching 20 points (the owner's own reward), so say how close they are. */}
            {awards && awards.totals.points > 0 && awards.totals.points < REWARD_POINTS ? (
              <p className="relative border-t border-on-pitch/15 px-4 py-2.5 text-small text-on-pitch-muted">
                {REWARD_POINTS - awards.totals.points} more {REWARD_POINTS - awards.totals.points === 1 ? "point" : "points"} to a reward from the club
              </p>
            ) : null}
          </div>
        </header>
      ) : (
        <header className="px-4 pt-[max(env(safe-area-inset-top),20px)] text-ink">
          <StaffSwitch className="pt-4" />
          <h1 className={`pt-6 pr-36 max-[374px]:pr-28 ${TITLE}`}>Players</h1>
        </header>
      )}

      <main className="flex flex-col gap-3.5 px-4 pt-4 pb-4">
        {!child ? (
          <Card className="flex flex-col gap-2 p-4 text-small leading-[22px]">
            <p>No players are linked to your email yet. Add your child here, or ask the club to add them.</p>
            <Link href="/player/add-child" className="btn-chunky btn-grass">
              Add a child
            </Link>
          </Card>
        ) : null}

        {justAdded ? (
          <p role="status" className="rounded-app bg-grass-tint px-3.5 py-3 text-small font-bold text-grass-text">
            {child.firstName} is now on your account. The club will check the details and approve {child.firstName}, then you&apos;ll see their group&apos;s news and sessions.
          </p>
        ) : null}

        {/* The child's records first, before achievements (redesign brief, Oct 2026): each row says where it stands. */}
        {/* Player of the week: the card the coach made, for the family to keep and share. */}
        {child && spotlights.length ? (
          <section aria-labelledby="spotlight" className="flex flex-col gap-3 rounded-app bg-paper p-4 shadow-card">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 id="spotlight" className="text-subhead font-bold">
                Player of the week
              </h2>
              <span className="text-meta text-ink-muted">
                {groupPlural(spotlights[0].ageGroup)}, {weekWords(spotlights[0].week)}
              </span>
            </div>
            <FoilCard>
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the app for this family, not a static asset */}
            <img
              src={`/api/spotlight/${spotlights[0].id}/card`}
              alt={`Player of the week card: ${child.firstName}, ${groupPlural(spotlights[0].ageGroup)}, ${weekWords(spotlights[0].week)}. “${spotlights[0].comment}”${spotlights[0].coach ? ` ${staffNameForParents(spotlights[0].coach)}` : ""}`}
              width={1080}
              height={1350}
              loading="lazy"
              className="block h-auto w-full"
            />
            </FoilCard>
            <SpotlightShare id={spotlights[0].id} firstName={child.firstName} />
            {spotlights.length > 1 ? (
              <p className="text-small text-ink-muted">
                Also Player of the week: {spotlights.slice(1).map((sp) => weekWords(sp.week)).join(", ")}.
              </p>
            ) : null}
          </section>
        ) : null}

        {child && records ? (
          <section aria-labelledby="child-records" className="flex flex-col rounded-app bg-paper shadow-card p-1">
            <h2 id="child-records" className="px-3 pt-3 pb-1 text-subhead font-bold">
              {child.firstName}&apos;s details
            </h2>
            <DetailRow href={`/player/child/${child.id}`} title="Name, date of birth and photo" pill={child.photoFileId ? { tone: "done", text: "Photo added" } : { tone: "neutral", text: "Optional" }} />
            <DetailRow
              href={`/player/child/${child.id}/medical?from=/player`}
              title="Medical and additional needs"
              hint={records.medical ? undefined : "Please tell us about any allergies or medication."}
              pill={records.medical ? { tone: "done", text: "Added" } : { tone: "neutral", text: "Optional" }}
            />
            <DetailRow
              href={`/checklist/contacts?child=${child.id}&from=/player`}
              title="Emergency contacts"
              hint={records.contacts === 1 ? "Two is best." : undefined}
              pill={records.contacts ? { tone: "done", text: `${records.contacts} saved` } : { tone: "action", text: "Add one" }}
            />
            <DetailRow
              href={`/checklist/consent?child=${child.id}&from=/player`}
              title="Photo consent"
              pill={child.photoConsent === true ? { tone: "done", text: "Yes" } : child.photoConsent === false ? { tone: "neutral", text: "No" } : { tone: "action", text: "Not answered" }}
            />
            <DetailRow href="/checklist/payment?from=/player" title="Payment" pill={PAYMENT_PILL[records.payment]} />
          </section>
        ) : null}

        {child ? (
          <Link
            href={`/player/wellbeing?child=${child.id}`}
            className="flex min-h-12 items-center justify-between gap-3 rounded-app bg-paper shadow-card px-4 py-3 text-body font-bold"
          >
            <span className="flex flex-col">
              How&apos;s {child.firstName} finding football?
              <span className="text-small font-normal text-ink-muted">A private check-in with the club</span>
            </span>
            <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
          </Link>
        ) : null}

        {child && awards && awards.recent.length > 0 ? (
          <Card className="flex flex-col gap-2 p-3.5">
            <h2 className="text-body font-bold">From the coaches</h2>
            <ul className="flex flex-col divide-y divide-line">
              {awards.recent.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-pill bg-crest-gold text-on-gold">
                    {a.stars ? <Star aria-hidden size={20} fill="currentColor" strokeWidth={0} /> : <span className="font-display text-heading">+{a.points}</span>}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-small font-bold">
                      {[a.stars ? "Star player" : null, a.points ? `${a.points} ${a.points === 1 ? "point" : "points"}` : null].filter(Boolean).join(" and ")}
                    </span>
                    <span className="text-meta text-ink-muted">
                      {[a.reason, a.from, new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(a.givenAt))]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {child && badges.length > 0 ? (
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-subhead font-bold">Badges</h2>
            <ul className="grid grid-cols-4 gap-2">
              {badges.map((b) => {
                const Icon = b.earnedOn ? badgeIcon(b.icon) : Lock;
                return (
                  <li key={b.id} className="flex flex-col items-center gap-2 text-center">
                    <span
                      className={`grid h-[58px] w-[58px] place-items-center rounded-pill ${
                        b.earnedOn
                          ? "bg-crest-gold text-on-gold ring-4 ring-gold-tint shadow-card"
                          : "border-2 border-dashed border-line bg-fill text-ink-muted"
                      }`}
                    >
                      <Icon aria-hidden size={24} />
                    </span>
                    <span className={`text-meta font-bold ${b.earnedOn ? "" : "text-ink-muted"}`}>{b.name}</span>
                    <span className="text-meta leading-[17px] text-ink-muted">
                      {b.earnedOn ? "Earned" : (BADGE_RULES[b.id] ?? "Given by the coaches.")}
                    </span>
                    {/* How close, where the app knows (sessions come from the register). Coaches still award it. */}
                    {!b.earnedOn && b.id === "ten-sessions" && stats ? (
                      <span className="flex w-full flex-col items-center gap-1">
                        <span className="text-meta font-bold text-gold-text tabular-nums">{Math.min(stats.sessions, 10)} of 10 so far</span>
                        <span aria-hidden className="h-1.5 w-full overflow-hidden rounded-pill bg-line">
                          <span className="block h-full bg-crest-gold" style={{ width: `${Math.min(100, stats.sessions * 10)}%` }} />
                        </span>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}

        {child && progress ? (
          // Only while an admin has switched progress on for parents; this child's own ratings and reports, nothing else.
          <Card className="flex flex-col gap-3 p-3.5">
            <h2 className="text-subhead font-bold">Progress</h2>
            <ProgressSummaryView firstName={child.firstName} progress={progress.summary} />
            {progress.latest ? (
              <section aria-labelledby="latest-report" className="flex flex-col gap-1.5 border-t border-line pt-3">
                <h3 id="latest-report" className="text-small font-bold">
                  Progress report: {monthLabel(progress.latest.month)}
                </h3>
                {progress.latest.by ? <p className="text-meta text-ink-muted">From {progress.latest.by}</p> : null}
                <p className="text-small leading-[22px] whitespace-pre-line">{progress.latest.body}</p>
                {progress.earlier ? (
                  <Link href={`/player/progress?child=${child.id}`} className="inline-flex min-h-12 items-center self-start text-small font-bold text-grass-text underline">
                    Earlier reports
                  </Link>
                ) : null}
              </section>
            ) : null}
          </Card>
        ) : null}

        {note ? (
          <div className="flex items-start gap-3 rounded-app bg-grass-tint px-3.5 py-3">
            <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-pill bg-pitch text-meta font-bold text-on-pitch">
              {note.initials}
            </span>
            <p className="flex flex-col gap-0.5">
              <span className="text-small font-bold">Note from {note.from}</span>
              <span className="text-small leading-5">{note.text}</span>
            </p>
          </div>
        ) : null}

        {/* Account things live in Settings, so Family stays about the children. */}
        <Link href="/player/settings" className="flex min-h-[52px] items-center justify-between gap-3 rounded-app bg-paper shadow-card px-4 py-3 text-body font-bold">
          <span className="flex flex-col">
            Settings
            <span className="text-small font-normal text-ink-muted">Your details, parents and carers, notifications, your data, sign out</span>
          </span>
          <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
        </Link>
      </main>
    </>
  );
}

const PAYMENT_PILL: Record<PaymentState, { tone: "done" | "action" | "neutral" | "gold"; text: string }> = {
  active: { tone: "done", text: "Monthly plan" },
  self_reported: { tone: "gold", text: "Club checking" },
  pay_as_you_go: { tone: "neutral", text: "Pay as you go" },
  overdue: { tone: "action", text: "Overdue" },
  missing: { tone: "action", text: "Not set up" },
};

/** A row in the child's details: what it is, where it stands (a pill with a word), and a chevron. */
function DetailRow({ href, title, hint, pill }: { href: string; title: string; hint?: string; pill: { tone: "done" | "action" | "neutral" | "gold"; text: string } }) {
  return (
    <Link href={href} className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-3 py-2 last:border-b-0">
      <span className="flex min-w-0 flex-1 basis-40 flex-col">
        <span className="text-body font-bold">{title}</span>
        {hint ? <span className="text-small text-ink-muted">{hint}</span> : null}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-1">
        <Pill tone={pill.tone}>{pill.text}</Pill>
        <ChevronRight aria-hidden size={20} className="text-ink-muted" />
      </span>
    </Link>
  );
}

/**
 * One figure in the player card's season strip. Points and stars are gold once there's something. A whole number
 * counts up once as the card appears (`.count-up`): the drawn figure is decoration, the real one is read out.
 */
function SeasonStat({ label, value, gold = false }: { label: string; value: string; gold?: boolean }) {
  const [, whole, rest] = /^(\d+)(.*)$/.exec(value) ?? [];
  return (
    <div className="flex min-w-0 flex-col-reverse items-center px-1 py-2.5">
      <dt className="max-w-full truncate text-meta font-bold text-on-pitch-muted">{label}</dt>
      <dd className={`font-display text-title leading-none tabular-nums ${gold && value !== "0" ? "text-floodlight" : "text-on-pitch"}`}>
        {whole && Number(whole) > 0 ? (
          <>
            <span className="sr-only">{value}</span>
            <span aria-hidden className="count-up" style={{ "--to": Number(whole) } as CSSProperties} />
            <span aria-hidden>{rest}</span>
          </>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}
