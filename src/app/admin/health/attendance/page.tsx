import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { Notice, PageHeader, Section } from "@/components/admin/bits";
import { AttendanceChart } from "@/components/admin/charts";
import { saveAttendanceAim } from "@/lib/admin/actions";
import { loadDashboard } from "@/lib/admin/dashboard";
import { countHealth, loadHealth } from "@/lib/admin/health";
import { attendanceChart, changeWords, lastSession } from "@/lib/admin/overview";
import { coachLimit, requireStaff } from "@/lib/auth/session";
import { asUser } from "@/lib/db";
import { shortDay } from "@/lib/dates";
import { AGE_GROUPS } from "@/lib/domain";
import { attendanceAim } from "@/lib/settings";

export const metadata: Metadata = { title: "Are children coming?" };

/** Past sessions listed under the chart; older ones are in the attendance spreadsheet. */
const SESSIONS_SHOWN = 12;

/**
 * Behind the overview's "Are children coming?": the latest session against the aim and the one before, every session
 * this season as a chart, the latest by group (each opening that group's children who've stopped coming), each
 * session's own totals, and the children who make up most of the gap.
 */
export default async function AttendancePage({ searchParams }: PageProps<"/admin/health/attendance">) {
  const user = await requireStaff();
  const params = await searchParams;
  const isAdmin = user.staff.role === "admin";
  const limit = coachLimit(user.staff);
  const now = new Date();
  const { d, counts, aim } = await asUser(user.id, async (tx) => ({
    d: await loadDashboard(tx, { now, limit, withShop: false, withRequests: false }),
    counts: countHealth(await loadHealth(tx, limit ?? AGE_GROUPS)),
    aim: await attendanceAim(tx),
  }));
  const last = lastSession(d);
  const change = changeWords(last?.change ?? null);
  const sessions = d.attendance.sessions;
  const latest = sessions.at(-1);
  const away = counts.attendance["3plus"];

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl">
      <PageHeader back={{ href: "/admin", label: "Overview" }} title="Are children coming?" />
      {params.aim === "saved" ? <Notice>Saved. The aim is {aim}%.</Notice> : null}
      {params.aim === "invalid" ? <Notice tone="action">Choose an aim between 30 and 100.</Notice> : null}

      {!last ? (
        <p className="text-small text-ink-muted">No registers taken yet this season. This fills in as coaches take the register.</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-[64px] leading-none tabular-nums">{last.pct}%</span>
              <span className="text-small text-ink-muted">
                came {shortDay(last.startsAt)}: {last.checkedIn} of {last.expected}
              </span>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-small">
              {change ? (
                <span className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-meta font-bold ${last.change! < 0 ? "bg-orange-tint text-kit-orange" : last.change! > 0 ? "bg-grass-tint text-grass-text" : "bg-fill text-ink"}`}>
                  {last.change! < 0 ? <TrendingDown aria-hidden size={16} /> : last.change! > 0 ? <TrendingUp aria-hidden size={16} /> : null}
                  {last.change === 0 ? "Same as the session before" : `${change} on the session before`}
                </span>
              ) : null}
              <span className="text-ink-muted">
                Season {d.attendance.seasonPct ?? 0}% · aim {aim}%
              </span>
            </p>
          </div>

          <Section title="Every session this season">
            {sessions.length < 4 ? (
              <p className="text-small text-ink-muted">The chart starts after 4 sessions. So far: {sessions.length}.</p>
            ) : (
              <AttendanceChart data={attendanceChart(d)} title="Attendance at each session this season (from 1 August)" />
            )}
          </Section>

          {latest && latest.groups.length > 1 ? (
            <Section title={`${shortDay(latest.startsAt)} by group`}>
              <ul className="flex flex-col divide-y divide-line">
                {[...latest.groups]
                  .sort((a, b) => a.pct - b.pct)
                  .map((g) => (
                    <li key={g.group}>
                      <Link
                        href={`/admin/health/parents?tab=attendance&f=3plus&group=${g.group}`}
                        aria-label={`${g.group}: ${g.pct}%, ${g.checkedIn} of ${g.expected} came. See who's stopped coming in ${g.group}`}
                        className="-mx-2 grid min-h-12 grid-cols-[3rem_1fr_auto_auto] items-center gap-2.5 rounded-dash px-2 hover:bg-cream"
                      >
                        <b className="text-small">{g.group}</b>
                        <span aria-hidden className="relative block h-2.5 rounded-pill bg-line">
                          <span className={`absolute inset-y-0 left-0 rounded-pill ${g.pct < aim ? "bg-kit-orange" : "bg-grass"}`} style={{ width: `${g.pct}%` }} />
                          <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${aim}%` }} />
                        </span>
                        <span className="text-small font-bold tabular-nums">{g.pct}%</span>
                        <ChevronRight aria-hidden size={20} className="text-ink-muted" />
                      </Link>
                    </li>
                  ))}
              </ul>
              <p className="text-meta text-ink-muted">Lowest first. The line on each bar is the aim. Tap a group for its children who&rsquo;ve stopped coming.</p>
            </Section>
          ) : null}

          <Section title={away === 1 ? "1 child has missed 3 in a row" : `${away} children have missed 3 in a row`}>
            {away === 0 ? (
              <p className="text-small font-bold text-grass-text">Nobody is drifting away.</p>
            ) : (
              <Link href="/admin/health/parents?tab=attendance&f=3plus" className="btn-chunky btn-grass w-full">
                See who and message them
              </Link>
            )}
          </Section>

          <Section title="Each session">
            <ul className="flex flex-col divide-y divide-line">
              {[...sessions]
                .reverse()
                .slice(0, SESSIONS_SHOWN)
                .map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/admin/sessions/${s.id}/totals`}
                      aria-label={`${s.title}, ${shortDay(s.startsAt)}: ${s.pct}%, ${s.checkedIn} of ${s.expected} came. See its totals`}
                      className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-dash px-2 hover:bg-cream"
                    >
                      <span className="min-w-0 truncate text-small">
                        <b>{shortDay(s.startsAt)}</b> <span className="text-ink-muted">· {s.title}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-small tabular-nums">
                        <b>{s.pct}%</b>
                        <span className="text-ink-muted">
                          {s.checkedIn} of {s.expected}
                        </span>
                        <ChevronRight aria-hidden size={20} className="text-ink-muted" />
                      </span>
                    </Link>
                  </li>
                ))}
            </ul>
          </Section>
        </>
      )}

      {isAdmin ? (
        <Section title="The club's aim" id="aim">
          <form action={saveAttendanceAim} className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="aim-input" className="field-label">
                Children at each session (%)
              </label>
              <input id="aim-input" name="aim" inputMode="numeric" defaultValue={aim} maxLength={3} className="field w-28" />
            </div>
            <button type="submit" className="btn-chunky btn-paper min-h-12">
              Save aim
            </button>
          </form>
          <p className="text-meta text-ink-muted">The bars on the overview and here are measured against it.</p>
        </Section>
      ) : null}
    </div>
  );
}
