import { lastHeartbeat, staleHeartbeat } from "@/lib/cron-heartbeat";
import { ChartColumn, Download, MessageCircleQuestion } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice, PageHeader, Section, SubLabel } from "@/components/admin/bits";
import { AttendanceChart, Bar, BarLink, HBarList, NeedLink, Sparkline, StackedBar, StatTile } from "@/components/admin/charts";
import { CHANNELS, loadDashboard, type Channel, type Dashboard } from "@/lib/admin/dashboard";
import { closeDataRequest } from "@/lib/admin/actions";
import { TODO_NEEDS } from "@/lib/admin/needs";
import { attendanceChart, needsYou, nextSessionSummary, sharedStart, type NextSessionSummary } from "@/lib/admin/overview";
import { coachLimit, requireStaff } from "@/lib/auth/session";
import { asUser, isDemo } from "@/lib/db";
import { clock, shortDay } from "@/lib/dates";
import { greetingName } from "@/lib/greeting";
import { aiConfigured } from "@/lib/ai/claude";
import { emailConfigured } from "@/lib/email/send";
import { EXPORTS } from "@/lib/exports/reports";
import { formatPence } from "@/lib/shop/data";

export const metadata: Metadata = { title: "Overview" };

const dayMonth = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" }).format(new Date(iso));

/** "Needs you" shows this many rows; the rest are a tap away on Families. */
const NEEDS_SHOWN = 5;

const TODO_LABEL: Record<(typeof TODO_NEEDS)[number], string> = {
  contacts: "no emergency contact",
  payment: "no payment plan",
  contract: "contract not signed",
  consent: "no photo answer",
};

const CHANNEL_LABEL: Record<Channel, [string, string]> = {
  app: ["app notification", "app notifications"],
  email: ["email", "emails"],
  sms: ["text", "texts"],
  whatsapp: ["WhatsApp", "WhatsApps"],
  gate: ["flag at the gate", "flags at the gate"],
};

const cronWhen = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });

export default async function AdminHome() {
  const user = await requireStaff();
  const isAdmin = user.staff.role === "admin";
  const limit = coachLimit(user.staff);
  const now = new Date();
  const d = await asUser(user.id, (tx) => loadDashboard(tx, { now, limit, withShop: isAdmin, withRequests: isAdmin }));
  const cronStale = isAdmin && process.env.CRON_SECRET ? staleHeartbeat(await asUser(user.id, (tx) => lastHeartbeat(tx)), now) : null;
  const empty = d.players === 0;
  const next = nextSessionSummary(d, now);

  return (
    <>
      <PageHeader title={`Assalamu alaikum, ${greetingName(user.staff.displayName)}`} subtitle={next ? `${next.day}: ${next.coming} of ${next.squad} ${next.squad === 1 ? "child" : "children"} coming` : undefined}
        actions={
          <>
            <Link href="/admin/health" className="btn-chunky btn-paper">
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
          </>
        }
      />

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
          {/* Row 1: the four headline tiles. Row 2: Needs you beside the attendance chart (equal heights while the
              chart has data; with none, the chart card stays short). Row 3: three equal cards. Row 4: the shop. */}
          <Tiles d={d} next={next} />
          <div className={`grid grid-cols-1 gap-4 lg:grid-cols-3 ${d.attendance.sessions.length ? "lg:items-stretch" : "lg:items-start"}`}>
            <NeedsYou d={d} now={now} canInvite={isAdmin} />
            <AttendanceSection d={d} />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
            <NextSessionSection d={d} />
            <FamiliesSection d={d} />
            <NewsSection d={d} />
          </div>
          {d.shop && (d.shop.orders > 0 || d.shop.seasonPence > 0) ? <ShopSection shop={d.shop} /> : null}
        </>
      )}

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

function NeedsYou({ d, now, canInvite }: { d: Dashboard; now: Date; canInvite: boolean }) {
  const rows = needsYou(d, now, { canInvite });
  const hidden = rows.length - NEEDS_SHOWN;
  return (
    <section aria-labelledby="needs-you" className="flex flex-col gap-1 rounded-app border border-line bg-paper p-4 pt-2 lg:col-span-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="needs-you" className="text-subhead font-bold">
          Needs you
        </h2>
        {rows.length ? (
          <Link href="/admin/families" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
            {hidden > 0 ? `See all to-dos (${hidden} more)` : "See all to-dos"}
          </Link>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <p className="flex min-h-12 items-center text-small font-bold text-grass-text">All up to date.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.slice(0, NEEDS_SHOWN).map((r) => (
            <li key={r.key}>
              <NeedLink href={r.href} count={r.count} text={r.text} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Tiles({ d, next }: { d: Dashboard; next: NextSessionSummary | null }) {
  const f = d.families;
  const spark = d.attendance.sessions.slice(-10).map((s) => s.pct);
  const signInHref = f.signedIn === f.parents ? "/admin/families" : "/admin/parents";
  const notYet = f.parents - f.signedIn;
  const when = next ? (next.day === "Today" || next.day === "Tomorrow" ? next.day.toLowerCase() : next.day) : "";
  return (
    <ul aria-label="At a glance" className="grid grid-cols-1 gap-4 min-[300px]:grid-cols-2 lg:grid-cols-4">
      <li className="flex">
        <StatTile
          href="/admin/families"
          name={d.joinedThisMonth > 0 && d.joinedThisMonth < d.players ? `${d.players} children in the club, ${d.joinedThisMonth} joined this month` : `${d.players} children in the club`}
          label="Children in the club"
          value={String(d.players)}
          // Not when every child joined this month (the first import): "+118 this month" says nothing.
          of={d.joinedThisMonth > 0 && d.joinedThisMonth < d.players ? `+${d.joinedThisMonth} this month` : undefined}
        />
      </li>
      <li className="flex">
        <StatTile
          href={signInHref}
          name={`${f.signedIn} parents on the app, ${notYet} not yet`}
          label="Parents on the app"
          value={String(f.signedIn)}
          of={notYet === 0 ? "every parent" : `${notYet} not yet`}
        >
          <Bar thin label="Parents" segments={[{ label: "on the app", value: f.signedIn, tone: "done" }, { label: "not yet", value: notYet, tone: "rest" }]} />
          {f.signedIn > 0 ? <span className="mt-1.5 block text-meta text-ink-muted">{f.notificationsOn} with notifications on</span> : null}
        </StatTile>
      </li>
      <li className="flex">
        <StatTile
          href={next?.href ?? "/admin/sessions"}
          name={next ? `${next.coming} of ${next.squad} children coming ${when === "today" || when === "tomorrow" ? when : `on ${when}`}` : "No session coming up"}
          label={next ? `Coming ${when}` : "Next session"}
          value={next ? String(next.coming) : "–"}
          of={next ? `of ${next.squad} children` : "none coming up"}
        >
          {next ? <Bar thin label="Coming" segments={[{ label: "coming", value: next.coming, tone: "done" }, { label: "not yet", value: next.squad - next.coming, tone: "rest" }]} /> : null}
        </StatTile>
      </li>
      <li className="flex">
        <StatTile
          href="/admin/sessions"
          name={d.attendance.seasonPct === null ? "Attendance this season: no register taken yet" : `Attendance this season: ${d.attendance.seasonPct}%`}
          label="Season attendance"
          value={d.attendance.seasonPct === null ? "–" : `${d.attendance.seasonPct}%`}
          of={d.attendance.seasonPct === null ? "no register yet" : undefined}
        >
          {/* A trend line needs a few points: under 4 sessions it says how many instead (admin UX review, Oct 2026). */}
          {spark.length >= 4 ? (
            <Sparkline values={spark} />
          ) : d.attendance.seasonPct !== null ? (
            <span className="text-meta text-ink-muted">
              From {spark.length} {spark.length === 1 ? "session" : "sessions"} so far
            </span>
          ) : null}
        </StatTile>
      </li>
    </ul>
  );
}

function AttendanceSection({ d }: { d: Dashboard }) {
  const title = "Attendance at each session this season (from 1 August)";
  return (
    <Section
      title="Attendance this season"
      className="lg:col-span-2"
      aside={
        <Link href="/admin/sessions" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
          Sessions
        </Link>
      }
    >
      {d.attendance.sessions.length === 0 ? (
        <p className="text-small text-ink-muted">No registers taken yet this season. It fills in as coaches take the register.</p>
      ) : d.attendance.sessions.length < 4 ? (
        // Two or three points make a misleading line: the figure on its own until there are four sessions.
        <p className="text-small">
          <span className="font-display text-[40px] leading-none tabular-nums">{d.attendance.seasonPct ?? 0}%</span>{" "}
          <span className="text-ink-muted">
            over {d.attendance.sessions.length} {d.attendance.sessions.length === 1 ? "session" : "sessions"} so far. The chart starts after 4.
          </span>
        </p>
      ) : (
        <>
          {/* The tile's figure is the season's; each line's end label is its last session. Said, so 64% beside 66% isn't
              read as a mismatch (admin review, 23 Nov 2026). */}
          <p className="text-small text-ink-muted">
            {d.attendance.seasonPct ?? 0}% across the season. The figure at the end of each line is its last session.
          </p>
          <AttendanceChart data={attendanceChart(d)} title={title} />
        </>
      )}
    </Section>
  );
}

function NextSessionSection({ d }: { d: Dashboard }) {
  const groups = d.attendance.next.filter((g) => g.squad > 0);
  // When every group with a session coming up starts at the same time, the time is said once, in the heading.
  const sameTime = sharedStart(groups);
  return (
    <Section title="Next session" aside={sameTime ? <span className="text-small text-ink-muted">{`${shortDay(sameTime)}, ${clock(sameTime)}`}</span> : undefined}>
      <ul className="flex flex-col">
        {groups.map((g) => (
          <li key={g.group}>
            {g.session ? (
              <BarLink
                href={`/admin/coming?group=${g.group}`}
                name={`${g.group}, ${shortDay(g.session.startsAt)}: ${g.coming} coming, ${g.away} not coming, ${g.unanswered} not answered. See who`}
                heading={g.group}
                aside={sameTime ? undefined : `${shortDay(g.session.startsAt)}, ${clock(g.session.startsAt)}`}
                label={`${g.group}, ${shortDay(g.session.startsAt)}`}
                segments={[
                  { label: "coming", value: g.coming, tone: "done" },
                  { label: "not coming", value: g.away, tone: "neutral" },
                  { label: "not answered", value: g.unanswered, tone: "rest" },
                ]}
              />
            ) : (
              <p className="flex min-h-12 items-center justify-between gap-3 text-small">
                <b>{g.group}</b> <span className="text-ink-muted">No session coming up</span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function FamiliesSection({ d }: { d: Dashboard }) {
  const p = d.payments;
  return (
    <Section
      title="Families and payments"
      aside={
        <Link href="/admin/families" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
          Families
        </Link>
      }
    >
      <SubLabel>To-dos left (of {d.players === 1 ? "1 child" : `${d.players} children`})</SubLabel>
      <HBarList
        title="Children with to-dos left"
        max={d.players}
        rows={TODO_NEEDS.map((n) => ({ key: n, label: TODO_LABEL[n], value: d.families.todo[n], href: `/admin/families?need=${n}` }))}
      />
      <SubLabel>Payments (TeamFeePay or pay as you go)</SubLabel>
      <StackedBar
        label="Payments"
        hideZero
        segments={[
          { label: "monthly plan", value: p.active, tone: "done", href: "/admin/families" },
          { label: "pay as you go", value: p.pay_as_you_go, tone: "other", href: "/admin/families?need=payg" },
          { label: "to check", value: p.self_reported, tone: "neutral", href: "/admin/families?need=check" },
          { label: "overdue", value: p.overdue, tone: "strong", href: "/admin/families?need=overdue" },
          { label: "no plan yet", value: p.missing, tone: "rest", href: "/admin/families?need=missing" },
        ]}
      />
      {/* Who app reminders reach (the owner's request): each part opens the parents behind it. */}
      <SubLabel>App notifications (parents)</SubLabel>
      <StackedBar
        label="App notifications"
        hideZero
        segments={[
          { label: "on", value: d.families.notificationsOn, tone: "done", href: "/admin/notifications?show=on" },
          { label: "off", value: Math.max(0, d.families.signedIn - d.families.notificationsOn), tone: "strong", href: "/admin/notifications?show=off" },
          { label: "not on the app yet", value: d.families.parents - d.families.signedIn, tone: "rest", href: "/admin/notifications?show=not-in" },
        ]}
      />
    </Section>
  );
}

function NewsSection({ d }: { d: Dashboard }) {
  const n = d.news;
  const sent = CHANNELS.filter((c) => n.reminders[c] > 0);
  return (
    <Section
      title="Announcements"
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
      <p className="text-small text-ink-muted">
        {sent.length === 0 ? (
          "No reminders sent this week."
        ) : (
          <>
            Reminders this week:{" "}
            {sent.map((c, i) => (
              <span key={c}>
                {i > 0 ? ", " : ""}
                <b className="text-ink">{n.reminders[c]}</b> {CHANNEL_LABEL[c][n.reminders[c] === 1 ? 0 : 1]}
              </span>
            ))}
            .
          </>
        )}
      </p>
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
