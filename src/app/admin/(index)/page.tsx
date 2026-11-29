import { lastHeartbeat, staleHeartbeat } from "@/lib/cron-heartbeat";
import type { CSSProperties, ReactNode } from "react";
import { ChartColumn, ChevronRight, Download, HeartPulse, MessageCircle, MessageCircleQuestion, MessageSquare, Phone, TrendingDown, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, PageHeader, Section } from "@/components/admin/bits";
import { Bar, NeedLink } from "@/components/admin/charts";
import { loadDashboard, type Dashboard } from "@/lib/admin/dashboard";
import { followUpWords, loadFollowUp, type FollowUp } from "@/lib/admin/follow-up";
import { countHealth, healthRows, loadHealth, type HealthCounts, type HealthRow } from "@/lib/admin/health";
import { loadToday, type Today } from "@/lib/admin/today";
import { closeDataRequest } from "@/lib/admin/actions";
import { TODO_NEEDS } from "@/lib/admin/needs";
import { ON_TILES, changeWords, lastSession, needsYou, nextSessionSummary, type NextSessionSummary } from "@/lib/admin/overview";
import { coachLimit, requireStaff } from "@/lib/auth/session";
import { asUser, isDemo } from "@/lib/db";
import { clock, shortDay } from "@/lib/dates";
import { AGE_GROUPS } from "@/lib/domain";
import { reminderWhen } from "@/lib/reminders/attendance";
import { attendanceAim, attendanceReminderSetting, poundsText } from "@/lib/settings";
import { dialable } from "@/lib/validate";
import { greetingName } from "@/lib/greeting";
import { aiConfigured } from "@/lib/ai/claude";
import { emailConfigured } from "@/lib/email/send";
import { EXPORTS } from "@/lib/exports/reports";
import { formatPence } from "@/lib/shop/data";

export const metadata: Metadata = { title: "Overview" };

const dayMonth = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" }).format(new Date(iso));

/** "Jobs to tidy up" shows this many needs-you rows (and every unfinished To-do step); the rest are a tap away on Families. */
const JOBS_SHOWN = 5;

const TODO_LABEL: Record<(typeof TODO_NEEDS)[number], string> = {
  contacts: "no emergency contact",
  payment: "no payment plan",
  contract: "contract not signed",
  consent: "no photo answer",
};

const cronWhen = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });

export default async function AdminHome() {
  const user = await requireStaff();
  const isAdmin = user.staff.role === "admin";
  const limit = coachLimit(user.staff);
  const now = new Date();
  const groups = limit ?? AGE_GROUPS;
  const { d, facts, followUp, today, aim, reminder } = await asUser(user.id, async (tx) => ({
    d: await loadDashboard(tx, { now, limit, withShop: isAdmin, withRequests: isAdmin }),
    facts: await loadHealth(tx, groups),
    followUp: await loadFollowUp(tx, "attendance:3plus", limit),
    today: await loadToday(tx, groups),
    aim: await attendanceAim(tx),
    reminder: await attendanceReminderSetting(tx),
  }));
  const counts = countHealth(facts);
  const drifting = healthRows(facts, "attendance", "3plus");
  const cronStale = isAdmin && process.env.CRON_SECRET ? staleHeartbeat(await asUser(user.id, (tx) => lastHeartbeat(tx)), now) : null;
  const empty = d.players === 0;
  const next = nextSessionSummary(d, now);

  return (
    <>
      <PageHeader title={`Assalamu alaikum, ${greetingName(user.staff.displayName)}`} />

      {isAdmin && !emailConfigured() && process.env.NODE_ENV === "production" && !isDemo() ? (
        <Notice tone="action">
          Email isn&apos;t set up yet, so parents can&apos;t get sign-in codes or invites. Add <b>RESEND_API_KEY</b> and <b>EMAIL_FROM</b> to the
          app&apos;s variables in Railway.
        </Notice>
      ) : null}

      {cronStale ? (
        <Notice tone="action">
          The hourly reminders last ran {cronWhen.format(cronStale)}, so reminders and notifications aren&apos;t going out. Check the
          <b> chase-ladder</b> cron in Railway.
        </Notice>
      ) : null}

      {d.deletionRequests?.length ? <DeletionRequests requests={d.deletionRequests} /> : null}

      {empty ? (
        isAdmin ? (
          <Section title="Get started">
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-small leading-[22px]">
              <li>
                <Link href="/admin/families/import" className="font-bold text-grass-text underline">
                  Import families
                </Link>{" "}
                from a spreadsheet: one row per child, with a parent&apos;s email.
              </li>
              <li>
                <Link href="/admin/sessions" className="font-bold text-grass-text underline">
                  Add this term&apos;s sessions
                </Link>{" "}
                so parents can say who&apos;s coming.
              </li>
              <li>
                <Link href="/admin/staff" className="font-bold text-grass-text underline">
                  Add your coaches
                </Link>{" "}
                so they can use the register and post news.
              </li>
              <li>Send the invites from the Families page.</li>
            </ol>
          </Section>
        ) : (
          <p className="text-small text-ink-muted">{limit ? "No children in your groups yet." : "No children yet."}</p>
        )
      ) : (
        <>
          {/* One screen answers four questions (coming, drifting, reachable, paying), names the families to call
              first and says where the next session stands; everything else is small, underneath (29 Nov 2026). */}
          {today ? <TodayCard today={today} /> : null}
          <Tiles d={d} counts={counts} aim={aim} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
            <CallFirst rows={drifting} followUp={followUp} />
            <div className="flex flex-col gap-4">
              {next && !today ? <NextLine next={next} asks={reminder.enabled ? reminderWhen(reminder) : null} /> : null}
              <ClubSize d={d} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
            <Jobs d={d} now={now} canInvite={isAdmin} />
            <NewsSection d={d} />
          </div>
          {d.shop && (d.shop.orders > 0 || d.shop.seasonPence > 0) ? <ShopSection shop={d.shop} /> : null}
        </>
      )}

      <nav aria-label="More to look at" className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 lg:flex lg:flex-wrap">
        <Link href="/admin/health" className="btn-chunky btn-paper">
          <HeartPulse aria-hidden size={20} />
          Club health
        </Link>
        <Link href="/admin/app-use" className="btn-chunky btn-paper">
          <ChartColumn aria-hidden size={20} />
          App use
        </Link>
        {isAdmin && aiConfigured() ? (
          <Link href="/admin/assistant" className="btn-chunky btn-paper">
            <MessageCircleQuestion aria-hidden size={20} />
            Ask the assistant
          </Link>
        ) : null}
      </nav>

      {isAdmin ? (
        <details className="rounded-app border border-line bg-paper px-4">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-subhead font-bold">
            <Download aria-hidden size={20} className="text-grass-text" />
            Download spreadsheets
          </summary>
          <ul className="grid gap-x-4 pb-3 sm:grid-cols-2">
            {Object.entries(EXPORTS).map(([kind, e]) => (
              <li key={kind}>
                <a href={`/api/admin/export/${kind}`} download className="flex min-h-12 flex-col justify-center border-t border-line py-1.5">
                  <span className="text-small font-bold text-grass-text underline underline-offset-4">{e.label}</span>
                  <span className="text-meta text-ink-muted">{e.detail}</span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

/** Parents who asked (Player → Your data) to have their account deleted. Nothing is deleted until an admin acts. */
function DeletionRequests({ requests }: { requests: NonNullable<Dashboard["deletionRequests"]> }) {
  return (
    <section aria-labelledby="deletion-requests" className="flex flex-col gap-3 rounded-app border-2 border-kit-orange bg-paper p-4">
      <h2 id="deletion-requests" className="text-subhead font-bold">
        {requests.length === 1 ? "1 family asked to be deleted" : `${requests.length} families asked to be deleted`}
      </h2>
      <p className="text-small leading-[22px] text-ink-muted">
        Check with the family first. Removing a child on Families deletes parents left with no children, and that closes the request. If another parent is staying, unlink this parent from each child instead, so the child stays. Tap Done if
        you&apos;ve dealt with it another way.
      </p>
      <ul className="flex flex-col divide-y divide-line">
        {requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <span className="flex min-w-0 flex-col">
              <span className="text-small font-bold">
                {r.parentName} <span className="font-normal text-ink-muted">· asked {dayMonth(r.askedAt)}</span>
              </span>
              {r.children.length ? (
                <span className="flex flex-wrap gap-x-3 text-small">
                  {r.children.map((c) => (
                    <Link key={c.id} href={`/admin/families/${c.id}`} className="inline-flex min-h-12 items-center font-bold text-grass-text underline">
                      {c.name}
                    </Link>
                  ))}
                </span>
              ) : (
                <span className="text-meta text-ink-muted">No children linked.</span>
              )}
            </span>
            <form action={closeDataRequest}>
              <input type="hidden" name="request" value={r.id} />
              <button type="submit" className="btn-chunky btn-paper min-h-12" aria-label={`Done: ${r.parentName}'s request`}>
                Done
              </button>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}

const CHIP = { bad: "bg-orange-tint text-kit-orange", ok: "bg-grass-tint text-grass-text", flat: "bg-fill text-ink" } as const;

function Chip({ tone, children }: { tone: keyof typeof CHIP; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 self-start rounded-pill px-2.5 py-0.5 text-meta font-bold ${CHIP[tone]}`}>{children}</span>;
}

/** A whole number that counts up as the tile appears (decoration: the link's name carries the real figure). */
function Figure({ n, suffix = "" }: { n: number; suffix?: string }) {
  return (
    <span aria-hidden className="font-display text-[44px] leading-none tabular-nums">
      <span className="count-up" style={{ "--to": n } as CSSProperties} />
      {suffix}
    </span>
  );
}

/** A slim bar with the club's aim marked on it. */
function AimBar({ pct, aim }: { pct: number; aim?: number }) {
  return (
    <span aria-hidden className="relative block h-2 w-full rounded-pill bg-line">
      <span className={`absolute inset-y-0 left-0 rounded-pill ${aim !== undefined && pct < aim ? "bg-kit-orange" : "bg-grass"}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      {aim !== undefined ? <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${aim}%` }} /> : null}
    </span>
  );
}

function Tile({ href, name, question, unit, figure, chip, children }: { href: string; name: string; question: string; unit: string; figure: ReactNode; chip?: ReactNode; children?: ReactNode }) {
  return (
    <Link href={href} aria-label={name} className="flex min-h-[156px] w-full min-w-0 flex-col gap-1.5 rounded-app border border-line bg-paper p-3 hover:bg-cream">
      <span className="text-meta font-bold text-ink-muted">{question}</span>
      {figure}
      <span className="text-meta text-ink-muted">{unit}</span>
      {chip}
      <span className="mt-auto block pt-1">{children}</span>
    </Link>
  );
}

/**
 * The four questions an owner asks, each one number with something to judge it by, and each opening the names:
 * are children coming (last session against the aim and the session before), is anyone drifting (missed 3 in a row),
 * can a notification reach parents, and does every child have a way to pay.
 */
function Tiles({ d, counts, aim }: { d: Dashboard; counts: HealthCounts; aim: number }) {
  const last = lastSession(d);
  const change = changeWords(last?.change ?? null);
  const away = counts.attendance["3plus"];
  const f = d.families;
  const off = Math.max(0, f.signedIn - f.notificationsOn);
  const notIn = f.parents - f.signedIn;
  const p = d.payments;
  const paying = p.active + p.self_reported + p.pay_as_you_go;
  const oneIn = away > 0 ? Math.round(counts.children / away) : 0;
  return (
    <ul aria-label="At a glance" className="grid grid-cols-1 gap-3 min-[300px]:grid-cols-2 lg:grid-cols-4">
      <li className="flex">
        <Tile
          href="/admin/health/attendance"
          question="Are children coming?"
          name={last ? `Are children coming? ${last.pct}% came ${shortDay(last.startsAt)}${change ? `, ${change.toLowerCase()} on the session before` : ""}. The aim is ${aim}%. See the trend` : "Are children coming? No register taken yet"}
          figure={last ? <Figure n={last.pct} suffix="%" /> : <span className="font-display text-[44px] leading-none">–</span>}
          unit={last ? `came ${shortDay(last.startsAt)}` : "no register yet"}
          chip={
            last && change ? (
              <Chip tone={last.change! < 0 ? "bad" : last.change! > 0 ? "ok" : "flat"}>
                {last.change! < 0 ? <TrendingDown aria-hidden size={16} /> : last.change! > 0 ? <TrendingUp aria-hidden size={16} /> : null}
                {change}
              </Chip>
            ) : undefined
          }
        >
          {last ? (
            <>
              <AimBar pct={last.pct} aim={aim} />
              <span className="mt-1 block text-meta text-ink-muted">Aim {aim}%</span>
            </>
          ) : null}
        </Tile>
      </li>
      <li className="flex">
        <Tile
          href="/admin/health/parents?tab=attendance&f=3plus"
          question="Is anyone drifting away?"
          name={`Is anyone drifting away? ${away} ${away === 1 ? "child has" : "children have"} missed 3 sessions in a row. See who`}
          figure={<Figure n={away} />}
          unit={away === 1 ? "child missed 3 in a row" : "children missed 3 in a row"}
          chip={away === 0 ? <Chip tone="ok">Nobody</Chip> : <Chip tone="bad">{oneIn >= 2 ? `1 in ${oneIn} children` : `of ${counts.children} children`}</Chip>}
        >
          <span className="text-meta font-bold text-grass-text">See who</span>
        </Tile>
      </li>
      <li className="flex">
        <Tile
          href={off > 0 || notIn === 0 ? "/admin/notifications?show=off" : "/admin/notifications?show=not-in"}
          question="Can we reach parents?"
          name={`Can we reach parents? ${f.notificationsOn} of ${f.parents} parents get notifications, ${off} have them off, ${notIn} not on the app. See who`}
          figure={<Figure n={f.notificationsOn} />}
          unit={`of ${f.parents} get notifications`}
          chip={off + notIn === 0 ? <Chip tone="ok">Everyone</Chip> : <Chip tone="flat">{off + notIn} not reached</Chip>}
        >
          <AimBar pct={f.parents ? (f.notificationsOn / f.parents) * 100 : 0} />
        </Tile>
      </li>
      <li className="flex">
        <Tile
          href={`/admin/health/parents?tab=payments&f=${p.overdue > 0 ? "overdue" : p.missing > 0 ? "none" : "monthly"}`}
          question="Is everyone paying?"
          name={`Is everyone paying? ${paying} of ${d.players} children have a way to pay, ${p.overdue} overdue, ${p.missing} with no plan. See who`}
          figure={<Figure n={paying} />}
          unit={`of ${d.players} have a way to pay`}
          chip={p.overdue > 0 ? <Chip tone="bad">{p.overdue} overdue</Chip> : p.missing > 0 ? <Chip tone="bad">{p.missing} no plan</Chip> : <Chip tone="ok">All set</Chip>}
        >
          <AimBar pct={d.players ? (paying / d.players) * 100 : 0} />
        </Tile>
      </li>
    </ul>
  );
}

const ROUND = "grid h-12 w-12 shrink-0 place-items-center rounded-pill border border-line bg-paper text-ink hover:bg-cream";

/**
 * The children most likely to be leaving (missed 3 or more in a row, longest first), three by name with a parent one
 * tap away, what happened after the last message to the list, and one button to message them all.
 */
function CallFirst({ rows, followUp }: { rows: HealthRow[]; followUp: FollowUp | null }) {
  const families = new Set(rows.map((r) => r.parents.map((p) => p.id).sort().join("|") || r.key)).size;
  return (
    <Section title="Call these families first" className="lg:col-span-2" aside={rows.length > 3 ? <Link href="/admin/health/parents?tab=attendance&f=3plus" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">See all {rows.length}</Link> : undefined}>
      {rows.length === 0 ? (
        <p className="flex min-h-12 items-center text-small font-bold text-grass-text">Nobody has missed 3 sessions in a row.</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line">
            {rows.slice(0, 3).map((r) => {
              const parent = r.parents.find((p) => p.phone);
              return (
                <li key={r.key} className="flex items-center gap-2 py-2 first:pt-0">
                  <Link href={`/admin/families/${r.childId}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center rounded-dash hover:bg-cream">
                    <span className="truncate text-small font-bold">
                      {r.title} <span className="font-normal text-ink-muted">· {r.sub.split(" · ")[0]}</span>
                    </span>
                    <span className="truncate text-meta text-ink-muted">
                      {r.detail.split(". ")[0].replace("Missed the last", "Missed")} · {r.fact.toLowerCase()}
                    </span>
                  </Link>
                  {parent?.phone ? (
                    <>
                      <a href={`https://wa.me/${dialable(parent.phone)}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${parent.name} about ${r.title}`} className={ROUND}>
                        <MessageCircle aria-hidden size={20} />
                      </a>
                      <a href={`tel:${parent.phone.replace(/\s/g, "")}`} aria-label={`Call ${parent.name} about ${r.title}`} className={ROUND}>
                        <Phone aria-hidden size={20} />
                      </a>
                    </>
                  ) : (
                    <Link href={`/admin/messages/family/${r.childId}`} aria-label={`Open the chat about ${r.title}`} className={ROUND}>
                      <MessageSquare aria-hidden size={20} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          {followUp ? (
            <Link href={`/admin/news/${followUp.id}`} className="flex min-h-12 items-center justify-between gap-2 rounded-web bg-cream px-3 py-2 text-small hover:bg-fill">
              <span>
                <b>Messaged {shortDay(followUp.postedAt)}:</b> {followUpWords(followUp)}
              </span>
              <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
            </Link>
          ) : null}
          <Link href="/admin/news?fromList=attendance%3A3plus#post-message" className={`btn-chunky w-full ${followUp ? "btn-paper" : "btn-grass"}`}>
            {followUp ? "Message them again" : families === 1 ? "Message this family" : `Message all ${families} families`}
          </Link>
        </>
      )}
    </Section>
  );
}

/** The next session in one line: nothing to do until the app has asked, so it only says where it stands. */
function NextLine({ next, asks }: { next: NextSessionSummary; asks: string | null }) {
  const when = next.day === "Tomorrow" ? "tomorrow" : `on ${next.day}`;
  const [weekday, dayOfMonth] = shortDay(next.startsAt).split(" ");
  return (
    <Link
      href={next.href}
      aria-label={`${next.coming} of ${next.squad} children coming ${when}, ${next.unanswered} still to answer. See who`}
      className="flex min-h-12 items-center gap-3 rounded-app border border-line bg-paper p-3 hover:bg-cream"
    >
      <span aria-hidden className="grid h-14 w-12 shrink-0 place-items-center rounded-web bg-pitch py-1 text-on-pitch">
        <span className="text-meta font-bold">{weekday}</span>
        <span className="font-display text-[24px] leading-none">{dayOfMonth}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-small font-bold">
          {next.coming} coming so far · {next.unanswered} to answer
        </span>
        <span className="text-meta text-ink-muted">{asks ? `The app asks families on ${asks}` : `${clock(next.startsAt)} · ${next.squad} children`}</span>
      </span>
      <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
    </Link>
  );
}

/** A session day: the overview leads with the gate, as it happens. */
function TodayCard({ today }: { today: Today }) {
  const first = today.sessions[0];
  return (
    <Link
      href="/coach"
      aria-label={`Today's session: ${today.here} checked in, ${today.expected} said coming and not here yet, ${poundsText(today.gatePence)} taken at the gate. Open the register`}
      className="stripes-v flex flex-col gap-3 rounded-app bg-pitch p-4 text-on-pitch"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="text-subhead font-bold">
          {today.sessions.length === 1 ? first.title : `${today.sessions.length} sessions`} today · {clock(first.startsAt)}
        </span>
        <ChevronRight aria-hidden size={20} className="shrink-0" />
      </span>
      <span className="grid grid-cols-3 gap-2">
        {(
          [
            [String(today.here), "checked in"],
            [String(today.expected), "said coming, not here yet"],
            [poundsText(today.gatePence), "at the gate"],
          ] as const
        ).map(([n, label]) => (
          <span key={label} className="flex flex-col">
            <span className="font-display text-[40px] leading-none tabular-nums">{n}</span>
            <span className="text-meta">{label}</span>
          </span>
        ))}
      </span>
    </Link>
  );
}

function ClubSize({ d }: { d: Dashboard }) {
  const joined = d.joinedThisMonth > 0 && d.joinedThisMonth < d.players ? d.joinedThisMonth : 0;
  return (
    <Link
      href={joined ? "/admin/families?need=joined" : "/admin/families"}
      aria-label={joined ? `${d.players} children in the club, ${joined} joined this month` : `${d.players} children in the club`}
      className="flex min-h-12 items-center justify-between gap-3 rounded-app border border-line bg-paper p-3 hover:bg-cream"
    >
      <span className="flex items-baseline gap-1.5">
        <span className="font-display text-[32px] leading-none tabular-nums">{d.players}</span>
        <span className="text-small text-ink-muted">{d.players === 1 ? "child in the club" : "children in the club"}</span>
      </span>
      {joined ? (
        <Chip tone="ok">
          <TrendingUp aria-hidden size={16} />
          {joined} joined this month
        </Chip>
      ) : (
        <ChevronRight aria-hidden size={20} className="shrink-0 text-ink-muted" />
      )}
    </Link>
  );
}

/**
 * Everything else waiting on staff, small: the first five needs-you rows the tiles don't already answer, then the
 * To-do steps families haven't finished. The rest are on Families.
 */
function Jobs({ d, now, canInvite }: { d: Dashboard; now: Date; canInvite: boolean }) {
  const onTiles: readonly string[] = ON_TILES;
  const waiting = needsYou(d, now, { canInvite }).filter((r) => !onTiles.includes(r.key));
  const hidden = waiting.length - JOBS_SHOWN;
  // The To-do steps are always listed (three at most), so a count seen here last week is still here this week.
  const rows = [
    ...waiting.slice(0, JOBS_SHOWN),
    ...TODO_NEEDS.filter((n) => n !== "payment" && d.families.todo[n] > 0).map((n) => ({ key: `todo-${n}`, count: d.families.todo[n], text: TODO_LABEL[n], href: `/admin/families?need=${n}` })),
  ];
  return (
    <section aria-labelledby="jobs" className="flex flex-col gap-1 rounded-app border border-line bg-paper p-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="jobs" className="text-subhead font-bold">
          Jobs to tidy up
        </h2>
        {rows.length ? (
          <Link href="/admin/families" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
            {hidden > 0 ? `See all (${hidden} more)` : "Families"}
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="flex min-h-12 items-center text-small font-bold text-grass-text">All up to date.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((r) => (
            <li key={r.key}>
              <NeedLink href={r.href} count={r.count} text={r.text} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NewsSection({ d }: { d: Dashboard }) {
  const n = d.news;
  return (
    <Section
      title="Are posts being read?"
      aside={
        <Link href="/admin/news" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
          Post news
        </Link>
      }
    >
      {n.recent.length === 0 ? (
        <p className="text-small text-ink-muted">Nothing posted that asks parents to tap &ldquo;I&apos;ve read this&rdquo; yet.</p>
      ) : (
        <ul className="flex flex-col">
          {n.recent.slice(0, 3).map((m) => {
            const unread = m.total - m.read;
            return (
              <li key={m.id}>
                <Link
                  href={`/admin/news/${m.id}`}
                  // Two messages can both be "20 not read": the name says which message's readers it opens.
                  aria-label={`${m.title}: ${m.read} of ${m.total} read. ${unread > 0 ? `${unread} not read: see who hasn't read it` : "Everyone has read it"}`}
                  className="-mx-2 flex min-h-12 flex-col gap-1.5 rounded-dash px-2 py-2 hover:bg-cream"
                >
                  <span className="text-small leading-5 font-bold underline decoration-line underline-offset-4">{m.title}</span>
                  <span className="flex items-center gap-2.5">
                    <Bar thin label="Read" segments={[{ label: "read", value: m.read, tone: "done" }, { label: "not read", value: unread, tone: "rest" }]} />
                    <span className="shrink-0 text-meta font-bold tabular-nums">
                      {m.read} of {m.total}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function ShopSection({ shop }: { shop: NonNullable<Dashboard["shop"]> }) {
  const states = (
    [
      [shop.awaitingPayment, "waiting for payment"],
      [shop.toOrder, "to order"],
      [shop.ordered, "with the supplier"],
      [shop.ready, "ready to collect"],
    ] as const
  ).filter(([n]) => n > 0);
  return (
    <section aria-labelledby="shop-figures" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-app border border-line bg-paper px-4 py-2">
      <h2 id="shop-figures" className="text-subhead font-bold">
        Shop
      </h2>
      <Link
        href="/admin/shop?view=past"
        aria-label={`Paid takings: ${formatPence(shop.monthPence)} this month, ${formatPence(shop.seasonPence)} this season`}
        className="-mx-2 flex min-h-12 flex-wrap items-baseline gap-x-4 rounded-dash px-2 py-1 hover:bg-cream"
      >
        <span className="text-small text-ink-muted">
          This month <b className="font-display text-[28px] leading-none text-ink">{formatPence(shop.monthPence)}</b>
        </span>
        <span className="text-small text-ink-muted">
          Season <b className="font-display text-[28px] leading-none text-ink">{formatPence(shop.seasonPence)}</b>
        </span>
      </Link>
      {states.length ? (
        <Link href="/admin/shop" className="-mx-2 flex min-h-12 items-center rounded-dash px-2 text-small hover:bg-cream">
          <span>
            {states.map(([n, label], i) => (
              <span key={label}>
                {i > 0 ? " · " : ""}
                <b className="tabular-nums">{n}</b> {label}
              </span>
            ))}
          </span>
        </Link>
      ) : (
        <p className="text-small text-ink-muted">No orders open.</p>
      )}
    </section>
  );
}
