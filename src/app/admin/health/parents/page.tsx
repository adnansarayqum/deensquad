import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, MessageSquare, Phone } from "lucide-react";
import { PageHeader } from "@/components/admin/bits";
import { FILTERS, TABS, TAB_QUESTIONS, TAB_SHORT, chipLabel, countHealth, filterMeaning, healthRows, listDraft, listHeading, loadHealth, readFilter, readTab, type HealthCounts, type Tab } from "@/lib/admin/health";
import { coachLimit, requireStaff } from "@/lib/auth/session";
import { AGE_GROUPS } from "@/lib/domain";
import { asUser } from "@/lib/db";
import { dialable } from "@/lib/validate";

export const metadata: Metadata = { title: "Club health: who" };

const ROUND = "grid h-12 w-12 shrink-0 place-items-center rounded-pill border border-line bg-paper text-ink hover:bg-cream";

const SHOWN = 60;
const FACT: Record<string, string> = { warn: "bg-orange-tint text-kit-orange", ok: "bg-grass-tint text-grass-text", plain: "bg-fill text-ink" };

function countFor(counts: HealthCounts, tab: Tab, f: string): number {
  return (counts[tab] as Record<string, number>)[f] ?? 0;
}

/**
 * The names behind a Club health number: families (reading, notifications) or children (attendance, payments),
 * most worrying first, each with WhatsApp, Call and the family's chat, and one way to message the whole list.
 */
export default async function HealthParentsPage({ searchParams }: PageProps<"/admin/health/parents">) {
  const user = await requireStaff();
  const params = await searchParams;
  const tab = readTab(params.tab);
  const filter = readFilter(tab, params.f);
  const allowed = coachLimit(user.staff!) ?? AGE_GROUPS;
  const group = allowed.find((g) => g === params.group) ?? null;
  const all = params.all === "1";
  const facts = await asUser(user.id, (tx) => loadHealth(tx, group ? [group] : allowed));
  const counts = countHealth(facts);
  // "Only those the app can't reach": no parent on the app with notifications on. An app message won't land, so they
  // need a call, a WhatsApp or a word at the gate. Not on the Reach tab, which is about exactly that.
  const unreachable = (r: { parents: { onApp: boolean; notificationsOn: boolean }[] }) => !r.parents.some((p) => p.onApp && p.notificationsOn);
  const canNarrow = tab !== "notifications";
  const narrow = canNarrow && params.reach === "no";
  const listed = healthRows(facts, tab, filter);
  const cannotReach = listed.filter(unreachable).length;
  const rows = narrow ? listed.filter(unreachable) : listed;
  const shown = all ? rows : rows.slice(0, SHOWN);
  const isAdmin = user.staff!.role === "admin";
  const link = (o: { t?: Tab; f?: string; g?: string | null; reach?: boolean; extra?: string }) => {
    const g = o.g === undefined ? group : o.g;
    const r = o.reach === undefined ? narrow : o.reach;
    return `/admin/health/parents?tab=${o.t ?? tab}&f=${o.f ?? filter}${g ? `&group=${g}` : ""}${r ? "&reach=no" : ""}${o.extra ?? ""}`;
  };
  const q = (t: Tab, f: string, extra = "") => link({ t, f, extra, reach: t === "notifications" ? false : undefined });
  const families = new Set(rows.map((r) => r.parents.map((p) => p.id).sort().join("|") || r.key)).size;
  const draft = listDraft(tab, filter);
  const list = `${tab}:${filter}${group ? `:${group}` : ""}`;

  // The one way to reach the whole list: a post to just these families (replies come back as private chats), or the
  // tool already made for the job (invites for parents not on the app, the how-to email for notifications off).
  const bulk =
    rows.length === 0 || narrow
      ? null
      : tab === "notifications" && filter === "notin"
        ? { href: "/admin/parents", label: "Go to invites for parents not on the app" }
        : { href: `/admin/news?fromList=${encodeURIComponent(list)}#post-message`, label: families === 1 ? "Message this family" : `Message these ${families} families` };

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl">
      <PageHeader back={{ href: group ? `/admin/health?group=${group}` : "/admin/health", label: "Club health" }} title={TAB_QUESTIONS[tab]} subtitle={group ? `${group} only.` : undefined}>
        {/* One row: four one-word tabs fit a phone side by side. */}
        <nav aria-label="Show by" className="grid grid-cols-4 gap-1 rounded-web bg-fill p-1">
          {TABS.map((t) => (
            <Link
              key={t}
              href={q(t, FILTERS[t][0])}
              aria-current={t === tab ? "page" : undefined}
              className={`grid min-h-12 min-w-0 place-items-center rounded-dash px-1 text-center text-small font-bold break-words ${t === tab ? "bg-paper text-ink shadow-card" : "text-ink-muted"}`}
            >
              {TAB_SHORT[t]}
            </Link>
          ))}
        </nav>
        <nav aria-label="Which" className="flex flex-wrap gap-2">
          {FILTERS[tab].map((f, i) => {
            const on = f === filter;
            const n = countFor(counts, tab, f);
            // Attendance's first chip is the other three stages together: a line after it says so by layout.
            const whole = tab === "attendance" && i === 0;
            return (
              <Link
                key={f}
                href={q(tab, f)}
                aria-current={on ? "page" : undefined}
                aria-label={`${chipLabel(tab, f)}: ${n}`}
                className={`inline-flex min-h-12 items-center gap-2 rounded-pill border pr-1.5 pl-3.5 text-small font-bold ${on ? "border-pitch bg-pitch text-on-pitch" : n === 0 ? "border-line bg-paper text-ink-muted" : "border-line bg-paper text-ink"} ${whole ? "basis-full justify-between sm:basis-auto" : ""}`}
              >
                {chipLabel(tab, f)}
                {/* The count in its own bubble, so a word and a number never run together. */}
                <span aria-hidden className={`grid h-8 min-w-8 place-items-center rounded-pill px-2 text-meta tabular-nums ${on ? "bg-paper text-ink" : "bg-fill text-ink"}`}>
                  {n}
                </span>
              </Link>
            );
          })}
        </nav>
        {filterMeaning(tab, filter) ? <p className="text-small text-ink-muted">{filterMeaning(tab, filter)}</p> : null}
        {allowed.length > 1 || canNarrow ? (
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            {allowed.length > 1 ? (
              <nav aria-label="Group" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                {[null, ...allowed].map((g) => (
                  <Link
                    key={g ?? "all"}
                    href={link({ g })}
                    aria-current={g === group ? "page" : undefined}
                    className={`inline-flex min-h-12 shrink-0 items-center rounded-web px-3.5 text-small font-bold ${g === group ? "bg-ink text-paper" : "bg-fill text-ink"}`}
                  >
                    {g ?? "All groups"}
                  </Link>
                ))}
              </nav>
            ) : null}
            {canNarrow ? (
              <Link
                href={link({ reach: !narrow })}
                role="switch"
                aria-checked={narrow}
                className="flex min-h-12 items-center justify-between gap-3 rounded-web text-small font-bold text-ink"
              >
                <span>
                  Only those the app can&rsquo;t reach <span className="font-normal text-ink-muted">({cannotReach})</span>
                </span>
                <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-pill transition-colors ${narrow ? "bg-grass" : "bg-line"}`}>
                  <span className={`absolute top-1 h-5 w-5 rounded-pill bg-paper shadow-card transition-all ${narrow ? "left-6" : "left-1"}`} />
                </span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </PageHeader>

      <div className="flex flex-col gap-1">
        <h2 className="text-subhead font-bold">{rows.length ? listHeading(facts, tab, filter, rows.length) : narrow && listed.length ? "The app reaches everyone here." : "Nobody here."}</h2>
        {rows.length && (tab === "attendance" || tab === "payments") && families !== rows.length ? (
          <p className="text-small text-ink-muted">{families === 1 ? "All in 1 family." : `From ${families} families.`}</p>
        ) : null}
        {narrow && rows.length ? <p className="text-small text-ink-muted">No parent here gets app notifications, so a message in the app won&rsquo;t land. Call, WhatsApp or have a word at the gate.</p> : null}
      </div>

      {bulk ? (
        <div className="flex flex-col gap-1 rounded-app border border-line bg-paper p-3">
          <Link href={bulk.href} className="btn-chunky btn-grass w-full">
            {bulk.label}
          </Link>
          {draft && bulk.href.startsWith("/admin/news") ? <p className="text-meta text-ink-muted">Opens a message ready to check and send. Each family gets it privately and replies come to your Inbox.</p> : null}
          <div className="flex flex-wrap gap-x-5">
            {tab === "notifications" && filter === "off" ? (
              <Link href="/admin/notifications?show=off" className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
                Email them how to turn notifications on
              </Link>
            ) : null}
            {isAdmin ? (
              <a href={`/api/admin/health?tab=${tab}&f=${filter}${group ? `&group=${group}` : ""}`} className="inline-flex min-h-12 items-center text-small font-bold text-grass-text underline">
                Download this list as a spreadsheet
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      <ul className="flex flex-col gap-2.5">
        {shown.map((r) => (
          <li key={r.key} className="flex flex-col gap-2.5 rounded-app border border-line bg-paper p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/admin/families/${r.childId}`} className="text-body font-bold text-ink underline decoration-line underline-offset-4">
                  {r.title}
                </Link>
                <p className="text-small text-ink-muted">{r.sub}</p>
              </div>
              <span className={`shrink-0 rounded-pill px-2.5 py-1 text-meta font-bold ${FACT[r.tone]}`}>{r.fact}</span>
            </div>
            <p className="text-small text-ink-muted">{r.detail}</p>
            <div className="flex flex-col gap-2">
              {r.parents.map((p) => (
                <div key={p.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-small font-bold">{p.name}</span>
                  {p.phone ? (
                    <>
                      <a href={`https://wa.me/${dialable(p.phone)}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${p.name}`} className={ROUND}>
                        <MessageCircle aria-hidden size={20} />
                      </a>
                      <a href={`tel:${p.phone.replace(/\s/g, "")}`} aria-label={`Call ${p.name}`} className={ROUND}>
                        <Phone aria-hidden size={20} />
                      </a>
                    </>
                  ) : (
                    <span className="text-meta text-ink-muted">No mobile on file</span>
                  )}
                </div>
              ))}
              {r.parents.length === 0 ? <p className="text-meta text-ink-muted">No parent on record.</p> : null}
              <Link
                href={`/admin/messages/family/${r.childId}`}
                aria-label={`Open the chat with ${r.parents.length ? r.parents.map((p) => p.name).join(" and ") : r.title}`}
                className="inline-flex min-h-12 items-center gap-1.5 self-start rounded-web border border-line bg-paper px-3.5 text-small font-bold text-ink"
              >
                <MessageSquare aria-hidden size={16} />
                Chat in the app
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > shown.length ? (
        <Link href={q(tab, filter, "&all=1")} className="inline-flex min-h-12 items-center self-start text-small font-bold text-grass-text underline">
          Show all {rows.length}
        </Link>
      ) : null}
    </div>
  );
}
