import type { AgeGroup } from "../domain";
import type { Queryable } from "../db/types";
import { shortDay } from "../dates";
import { familyName } from "../messages/family-name";
import { sessionFeePence } from "../settings";
import { newsReaches } from "../squads/sql";
import { tidyName } from "../validate";
import { DB_NOW, RECENT_SESSIONS_CTE } from "./needs";

/**
 * Club health (29 Nov 2026, the owner's brief): are families reading, can a notification reach them, who has
 * stopped coming and how everyone pays, with every number opening the names behind it and a way to contact them.
 * Nothing new is stored: it reads what the app already records (reads, posts seen, app opens, devices, the
 * register, payment states). Families, not parents, are counted for reading and notifications: one parent who reads
 * everything means the family is reached. Attendance and payments are per child.
 *
 * `loadHealth` reads the facts (one staff transaction, the staff member's groups); everything else here is pure.
 */

export type HealthParent = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  onApp: boolean;
  invitedAt: string | null;
  notificationsOn: boolean;
  /** The London day they last opened the app (recorded since 23 Nov 2026), yyyy-mm-dd. */
  lastOpened: string | null;
};

export type HealthChild = {
  id: string;
  firstName: string;
  lastName: string;
  group: AgeGroup;
  payment: string;
  /** Sessions missed in a row up to now (0 when they came to their last one, or have had none). */
  missed: number;
  lastHere: string | null;
  /** Sessions that counted for them this season. */
  sessions: number;
};

export type HealthFamily = {
  id: string;
  name: string;
  parents: HealthParent[];
  children: HealthChild[];
  /** Posts in the window that reach one of the children, and how many a parent has seen or read. */
  posts: number;
  seen: number;
  read: number;
};

export type HealthFacts = {
  families: HealthFamily[];
  /** How far back "posts" looks: 7 days, or 30 when nothing was posted this week. */
  postDays: 7 | 30;
  /** Visits in the last 28 days by children who pay at the gate with no payment recorded, and what that comes to. */
  unpaid: { visits: number; pence: number };
  today: string;
};

export const TABS = ["messages", "notifications", "attendance", "payments"] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABELS: Record<Tab, string> = { messages: "Messages", notifications: "Notifications", attendance: "Attendance", payments: "Payments" };

export const FILTERS = {
  messages: ["none", "seen", "read"],
  notifications: ["off", "on", "notin"],
  // "3 or more" first: it's the overview's "drifting away" list, and the one this tab opens on.
  attendance: ["3plus", "2", "3", "4"],
  payments: ["monthly", "payg", "overdue", "none"],
} as const satisfies Record<Tab, readonly string[]>;

const FILTER_LABELS: Record<string, string> = {
  "messages:none": "Saw nothing",
  "messages:seen": "Saw, not all read",
  "messages:read": "Read everything",
  "notifications:off": "Off",
  "notifications:on": "On",
  "notifications:notin": "Not on the app",
  "attendance:2": "Missed 2",
  "attendance:3": "Missed 3",
  "attendance:4": "Missed 4 or more",
  "attendance:3plus": "Missed 3 or more",
  "payments:monthly": "Monthly plan",
  "payments:payg": "Pay as you go",
  "payments:overdue": "Overdue",
  "payments:none": "No plan",
};
export const filterLabel = (tab: Tab, filter: string) => FILTER_LABELS[`${tab}:${filter}`] ?? filter;

/** The list page's filter chips, short because the heading says the rest ("…in a row"). */
const CHIP_LABELS: Record<string, string> = {
  "attendance:3plus": "3 or more",
  "attendance:2": "Only 2",
  "attendance:3": "Only 3",
  "attendance:4": "4 or more",
};
export const chipLabel = (tab: Tab, filter: string) => CHIP_LABELS[`${tab}:${filter}`] ?? filterLabel(tab, filter);

/** The list page's tabs: one word each, so all four sit side by side on a phone. */
export const TAB_SHORT: Record<Tab, string> = { messages: "Reading", notifications: "Reach", attendance: "Coming", payments: "Paying" };

/** The list page's title for each tab: the overview's question for it, so the two read as one. */
export const TAB_QUESTIONS: Record<Tab, string> = {
  messages: "Are families reading?",
  notifications: "Can we reach parents?",
  attendance: "Is anyone drifting away?",
  payments: "Is everyone paying?",
};

export function readTab(value: unknown): Tab {
  return TABS.find((t) => t === value) ?? "messages";
}
export function readFilter(tab: Tab, value: unknown): string {
  const all: readonly string[] = FILTERS[tab];
  return all.find((f) => f === value) ?? all[0];
}

export type Tone = "warn" | "ok" | "plain";
export type HealthRow = {
  key: string;
  title: string;
  sub: string;
  fact: string;
  tone: Tone;
  detail: string;
  parents: HealthParent[];
  /** A child of the family: opens the family's page and its chat. */
  childId: string;
  childIds: string[];
};

const join = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const kids = (f: HealthFamily) => join(f.children.map((c) => `${c.firstName} (${c.group})`));

/** Days between two yyyy-mm-dd days. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "today", "yesterday", "12 days ago"; "not since records began" when the app has no open on record. */
export function openedWords(family: HealthFamily, today: string): string {
  const days = family.parents.flatMap((p) => (p.lastOpened ? [daysBetween(p.lastOpened, today)] : []));
  if (!family.parents.some((p) => p.onApp)) return "Never signed in";
  if (!days.length) return "No app open on record";
  const d = Math.min(...days);
  return d <= 0 ? "Opened the app today" : d === 1 ? "Opened the app yesterday" : `Last opened the app ${d} days ago`;
}

export type MessageState = "none" | "seen" | "read";
/** Where a family stands on the window's posts; null when none reached them. */
export function messageState(f: HealthFamily): MessageState | null {
  if (f.posts === 0) return null;
  if (f.read >= f.posts) return "read";
  return f.seen > 0 ? "seen" : "none";
}

export type NotifyState = "on" | "off" | "notin";
export function notifyState(f: HealthFamily): NotifyState {
  if (!f.parents.some((p) => p.onApp)) return "notin";
  return f.parents.some((p) => p.notificationsOn) ? "on" : "off";
}

export type PayState = "monthly" | "payg" | "overdue" | "none";
export function payState(payment: string): PayState {
  if (payment === "active" || payment === "self_reported") return "monthly";
  if (payment === "pay_as_you_go") return "payg";
  return payment === "overdue" ? "overdue" : "none";
}

/** 2, 3 or 4 (four or more) sessions missed in a row; null below two. */
export function awayBucket(missed: number): "2" | "3" | "4" | null {
  return missed >= 4 ? "4" : missed === 3 ? "3" : missed === 2 ? "2" : null;
}

export type HealthCounts = {
  families: number;
  children: number;
  messages: Record<MessageState, number> & { reached: number };
  notifications: Record<NotifyState, number>;
  /** "3plus" is 3 and 4 together: the children the overview calls drifting. */
  attendance: Record<"2" | "3" | "4" | "3plus", number>;
  payments: Record<PayState, number> & { toCheck: number };
};

export function countHealth(facts: HealthFacts): HealthCounts {
  const counts: HealthCounts = {
    families: facts.families.length,
    children: 0,
    messages: { none: 0, seen: 0, read: 0, reached: 0 },
    notifications: { on: 0, off: 0, notin: 0 },
    attendance: { "2": 0, "3": 0, "4": 0, "3plus": 0 },
    payments: { monthly: 0, payg: 0, overdue: 0, none: 0, toCheck: 0 },
  };
  for (const f of facts.families) {
    const m = messageState(f);
    if (m) {
      counts.messages[m] += 1;
      counts.messages.reached += 1;
    }
    counts.notifications[notifyState(f)] += 1;
    for (const c of f.children) {
      counts.children += 1;
      const away = awayBucket(c.missed);
      if (away) counts.attendance[away] += 1;
      if (c.missed >= 3) counts.attendance["3plus"] += 1;
      counts.payments[payState(c.payment)] += 1;
      if (c.payment === "self_reported") counts.payments.toCheck += 1;
    }
  }
  return counts;
}

const PAY_WORDS: Record<string, string> = {
  active: "Monthly plan",
  self_reported: "Says set up",
  pay_as_you_go: "Pay as you go",
  overdue: "Overdue",
  missing: "No plan",
  cancelled: "No plan",
};

/** The rows behind one number, most worrying first. */
export function healthRows(facts: HealthFacts, tab: Tab, filter: string): HealthRow[] {
  const rows: (HealthRow & { rank: number })[] = [];
  const base = (f: HealthFamily) => ({ parents: f.parents, childId: f.children[0].id, childIds: f.children.map((c) => c.id) });
  for (const f of facts.families) {
    if (tab === "messages") {
      const state = messageState(f);
      if (state !== filter) continue;
      const opened = Math.min(9999, ...f.parents.flatMap((p) => (p.lastOpened ? [daysBetween(p.lastOpened, facts.today)] : [])));
      rows.push({
        ...base(f),
        key: f.id,
        title: f.name,
        sub: kids(f),
        fact: state === "read" ? `Read ${f.read === 1 ? "it" : `all ${f.read}`}` : state === "seen" ? `Saw ${f.seen} of ${f.posts}` : `Saw 0 of ${f.posts}`,
        tone: state === "read" ? "ok" : state === "seen" ? "plain" : "warn",
        detail: `${openedWords(f, facts.today)}. Notifications ${notifyState(f) === "on" ? "on" : notifyState(f) === "off" ? "off" : "not set up"}.`,
        rank: opened,
      });
    } else if (tab === "notifications") {
      const state = notifyState(f);
      if (state !== filter) continue;
      const invited = f.parents.map((p) => p.invitedAt).filter((d): d is string => Boolean(d)).sort().at(-1);
      rows.push({
        ...base(f),
        key: f.id,
        title: f.name,
        sub: kids(f),
        fact: state === "on" ? "On" : state === "off" ? "Off" : "Never signed in",
        tone: state === "on" ? "ok" : "warn",
        detail: state === "notin" ? (invited ? `Last invited ${shortDay(invited)}.` : "No invite sent yet.") : `${openedWords(f, facts.today)}.`,
        rank: state === "notin" ? (invited ? 0 : 1) : 0,
      });
    } else {
      for (const c of f.children) {
        const pay = payState(c.payment);
        if (tab === "attendance" ? (filter === "3plus" ? c.missed < 3 : awayBucket(c.missed) !== filter) : pay !== filter) continue;
        const where = c.lastHere ? `Last here ${shortDay(c.lastHere)}` : "Not here yet this season";
        rows.push({
          ...base(f),
          childId: c.id,
          key: c.id,
          title: `${c.firstName} ${c.lastName}`,
          sub: `${c.group} · ${f.name}`,
          fact: tab === "attendance" ? where : (PAY_WORDS[c.payment] ?? "No plan"),
          tone: tab === "attendance" ? (c.missed >= 3 ? "warn" : "plain") : pay === "monthly" && c.payment === "active" ? "ok" : pay === "overdue" || pay === "none" ? "warn" : "plain",
          detail:
            tab === "attendance"
              ? `Missed the last ${c.missed} sessions. ${PAY_WORDS[c.payment] ?? "No plan"}. ${openedWords(f, facts.today)}.`
              : `${c.missed >= 2 ? `Missed the last ${c.missed} sessions` : where}. ${openedWords(f, facts.today)}.`,
          rank: c.missed,
        });
      }
    }
  }
  rows.sort((a, b) => b.rank - a.rank || a.title.localeCompare(b.title));
  return rows.map((row) => ({ key: row.key, title: row.title, sub: row.sub, fact: row.fact, tone: row.tone, detail: row.detail, parents: row.parents, childId: row.childId, childIds: row.childIds }));
}

/** The heading over a list: "29 families saw nothing this week". */
export function listHeading(facts: HealthFacts, tab: Tab, filter: string, n: number): string {
  const when = facts.postDays === 7 ? "this week's posts" : "the last 30 days' posts";
  const fam = plural(n, "family", "families");
  const child = plural(n, "child", "children");
  const verb = n === 1 ? "has" : "have";
  switch (`${tab}:${filter}`) {
    case "messages:none":
      return `${fam} saw none of ${when}`;
    case "messages:seen":
      return `${fam} saw ${when} but ${n === 1 ? "hasn't" : "haven't"} read them all`;
    case "messages:read":
      return `${fam} read all of ${when}`;
    case "notifications:off":
      return `${fam} on the app ${verb} notifications off`;
    case "notifications:on":
      return `${fam} ${verb} notifications on`;
    case "notifications:notin":
      return `${fam} ${verb} never signed in`;
    case "attendance:2":
      return `${child} ${verb} missed 2 sessions in a row`;
    case "attendance:3":
      return `${child} ${verb} missed 3 sessions in a row`;
    case "attendance:4":
      return `${child} ${verb} missed 4 or more sessions in a row`;
    case "attendance:3plus":
      return `${child} ${verb} missed 3 or more sessions in a row`;
    case "payments:monthly":
      return `${child} on the monthly plan`;
    case "payments:payg":
      return `${child} paying at the gate`;
    case "payments:overdue":
      return `${child} with a plan overdue`;
    default:
      return `${child} with no plan chosen`;
  }
}

/** A message ready to check and send for a list ("Message these families"); null where the list needs no draft. */
export function listDraft(tab: Tab, filter: string): { title: string; body: string } | null {
  switch (`${tab}:${filter}`) {
    case "messages:none":
      return { title: "Please check the club app", body: "Assalamu alaikum. There are posts from the club in the app that you may have missed. Please open the app and have a look." };
    case "attendance:2":
      return { title: "We've missed you at training", body: "Assalamu alaikum. We've missed you at training the last two sessions. Is everything all right? Reply here if we can help with anything." };
    case "attendance:3":
    case "attendance:3plus":
      return { title: "Checking in", body: "Assalamu alaikum. We haven't seen you at the last three sessions and wanted to check in. Reply here if there's anything we can do to help." };
    case "attendance:4":
      return { title: "We'd love to have you back", body: "Assalamu alaikum. It's been a while since we saw you at training, and we'd love to have you back. Reply here and let us know how things are." };
    case "payments:overdue":
      return { title: "Your monthly plan", body: "Assalamu alaikum. Your monthly plan with the club shows as overdue. Could you check it, or reply here if something has changed?" };
    case "payments:none":
      return { title: "Choosing how to pay", body: "Assalamu alaikum. Please choose how you'd like to pay: the monthly plan, or pay as you go at the gate. It takes a minute in the app under To-do." };
    default:
      return null;
  }
}

export type HealthAction = { text: string; detail: string; href: string; link: string };

/** Up to three things worth doing this week, biggest first; nothing when all is well. */
export function healthActions(facts: HealthFacts, counts: HealthCounts): HealthAction[] {
  const actions: (HealthAction & { weight: number })[] = [];
  const list = (tab: Tab, f: string) => `/admin/health/parents?tab=${tab}&f=${f}`;
  const unreached = facts.families.filter((f) => messageState(f) === "none");
  const cannot = unreached.filter((f) => notifyState(f) !== "on").length;
  if (unreached.length) {
    actions.push({
      weight: unreached.length * 3,
      text: `${plural(unreached.length, "family", "families")} saw none of the club's posts`,
      detail: cannot ? `${cannot} of them ${cannot === 1 ? "isn't" : "aren't"} on the app or ${cannot === 1 ? "has" : "have"} notifications off, so a reminder in the app won't land. WhatsApp or a word at the gate will.` : "They have notifications on, so a reminder should reach them.",
      href: list("messages", "none"),
      link: "See who",
    });
  }
  const gone = facts.families.flatMap((f) => f.children).filter((c) => c.missed >= 4);
  const paying = gone.filter((c) => c.payment === "active").length;
  if (gone.length) {
    actions.push({
      weight: gone.length * 4,
      text: `${plural(gone.length, "child", "children")} ${gone.length === 1 ? "has" : "have"} missed 4 sessions or more`,
      detail: paying ? `${paying} ${paying === 1 ? "is" : "are"} still on a monthly plan: a family that pays and doesn't come often leaves next. A call now is easier than winning them back.` : "A call now is easier than winning them back.",
      href: list("attendance", "4"),
      link: "See who",
    });
  }
  if (counts.payments.overdue + counts.payments.none > 0) {
    const n = counts.payments.overdue + counts.payments.none;
    actions.push({
      weight: n * 2,
      text: `${plural(n, "child", "children")} ${n === 1 ? "has" : "have"} a plan overdue or none chosen`,
      detail: `${counts.payments.overdue} overdue, ${counts.payments.none} with no plan yet.`,
      href: list("payments", counts.payments.overdue ? "overdue" : "none"),
      link: "See who",
    });
  }
  if (counts.notifications.off > 0) {
    actions.push({
      weight: counts.notifications.off,
      text: `${plural(counts.notifications.off, "family", "families")} ${counts.notifications.off === 1 ? "has" : "have"} notifications off`,
      detail: "They hear about a cancelled session only when they next open the app.",
      href: list("notifications", "off"),
      link: "See who",
    });
  }
  if (facts.unpaid.visits > 0) {
    actions.push({
      weight: facts.unpaid.visits,
      text: `${plural(facts.unpaid.visits, "visit")} at the gate with no payment recorded`,
      detail: `In the last 4 weeks, by children who pay each session: about £${(facts.unpaid.pence / 100).toFixed(facts.unpaid.pence % 100 ? 2 : 0)}.`,
      href: list("payments", "payg"),
      link: "See pay as you go",
    });
  }
  return actions
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((a) => ({ text: a.text, detail: a.detail, href: a.href, link: a.link }));
}

/** One line under each card saying what the numbers mean; null when there's nothing worth saying. */
export function healthInsights(facts: HealthFacts, counts: HealthCounts): Record<Tab, string | null> {
  const m = counts.messages;
  const sawSome = m.seen + m.read;
  const gone = facts.families.flatMap((f) => f.children).filter((c) => c.missed >= 4);
  const paying = gone.filter((c) => c.payment === "active").length;
  const quiet = facts.families.filter((f) => notifyState(f) === "off" && messageState(f) === "none").length;
  return {
    messages:
      m.reached === 0
        ? null
        : m.seen > 0
          ? `Reading is better than the taps suggest: ${sawSome} of ${plural(m.reached, "family", "families")} had the posts on screen, though ${m.read ? `only ${m.read}` : "none"} read them all.${m.none ? ` The gap to close is the ${m.none} who saw nothing.` : ""}`
          : m.none
            ? `${plural(m.none, "family", "families")} saw nothing. Everyone else read every post.`
            : "Every family read every post.",
    notifications: counts.notifications.off ? (quiet ? `${quiet} of the ${counts.notifications.off} with notifications off also saw none of the posts.` : "Families with notifications off see posts only when they next open the app.") : null,
    attendance: gone.length ? (paying ? `${paying} of the ${gone.length} who've missed 4 or more ${paying === 1 ? "is" : "are"} still paying monthly. They may be about to leave.` : `${plural(gone.length, "child", "children")} ${gone.length === 1 ? "has" : "have"} been away for 4 sessions or more.`) : null,
    payments:
      facts.unpaid.visits > 0
        ? `${plural(facts.unpaid.visits, "visit")} in the last 4 weeks by pay-as-you-go children ${facts.unpaid.visits === 1 ? "has" : "have"} no payment recorded.`
        : counts.payments.toCheck
          ? `${plural(counts.payments.toCheck, "family says", "families say")} a plan is set up and ${counts.payments.toCheck === 1 ? "is" : "are"} waiting for the club to check.`
          : null,
  };
}

/** The list as spreadsheet rows (one line per parent, so every number can be called). */
export function healthSheet(rows: HealthRow[]): string[][] {
  const out = [["Who", "Children or family", "Status", "Detail", "Parent", "Mobile", "Email"]];
  for (const r of rows) {
    const parents = r.parents.length ? r.parents : [null];
    for (const p of parents) out.push([r.title, r.sub, r.fact, r.detail, p?.name ?? "", p?.phone ?? "", p?.email ?? ""]);
  }
  return out;
}

/** Everything Club health shows, for the children in `groups` (a group coach's own; every group for admins). */
export async function loadHealth(tx: Queryable, groups: readonly AgeGroup[]): Promise<HealthFacts> {
  const children = await tx.query<{ id: string; first_name: string; last_name: string; age_group: AgeGroup; family_id: string; payment: string }>(
    `select p.id::text as id, p.first_name, p.last_name, p.age_group::text as age_group, pf.family_id::text as family_id,
       coalesce((select ps.state::text from payment_status ps where ps.player_id = p.id), 'missing') as payment
     from players p join player_families() pf on pf.player_id = p.id
     where p.approved_at is not null and p.age_group::text = any ($1::text[])
     order by p.first_name, p.last_name`,
    [[...groups]],
  );
  const ids = children.map((c) => c.id);
  const today = (await tx.query<{ day: string }>(`select (${DB_NOW} at time zone 'Europe/London')::date::text as day`))[0].day;
  if (!ids.length) return { families: [], postDays: 7, unpaid: { visits: 0, pence: 0 }, today };

  const parents = await tx.query<{
    id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    email: string | null;
    on_app: boolean;
    invited_at: string | null;
    notif: boolean;
    last_opened: string | null;
    children: string[];
  }>(
    `select g.id::text as id, g.first_name, g.last_name, g.phone, g.email, (g.auth_user_id is not null) as on_app,
       to_char(g.invited_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as invited_at, guardian_notifications_on(g.id) as notif,
       (select max(ao.day)::text from app_opens ao where ao.guardian_id = g.id) as last_opened,
       array_agg(pg.player_id::text) as children
     from guardians g join player_guardians pg on pg.guardian_id = g.id
     where pg.player_id::text = any ($1::text[])
     group by g.id order by g.first_name, g.last_name`,
    [ids],
  );

  // Posts of the last week that reach these children (the last 30 days when the week was quiet).
  const reaches = (days: number) =>
    tx.query<{ post: string; child: string }>(
      `select a.id::text as post, p.id::text as child
       from announcements a join players p on p.id::text = any ($1::text[]) and ${newsReaches("a", "p")}
       where a.posted_at >= ${DB_NOW} - make_interval(days => $2::int)`,
      [ids, days],
    );
  let postDays: 7 | 30 = 7;
  let reach = await reaches(7);
  if (!reach.length) {
    postDays = 30;
    reach = await reaches(30);
  }
  const posts = [...new Set(reach.map((r) => r.post))];
  const marks = posts.length
    ? await tx.query<{ post: string; guardian: string; read: boolean }>(
        `select announcement_id::text as post, guardian_id::text as guardian, true as read from announcement_reads where announcement_id::text = any ($1::text[])
         union all
         select announcement_id::text, guardian_id::text, false from announcement_views where announcement_id::text = any ($1::text[])`,
        [posts],
      )
    : [];

  const streaks = await tx.query<{ player_id: string; missed: number; last_here: string | null; total: number }>(
    `with ${RECENT_SESSIONS_CTE},
     firsts as (
       select player_id, min(recent) filter (where here) as first_here, max(starts_at) filter (where here) as last_here, count(*) as total
       from counted group by player_id
     )
     select player_id::text as player_id, (coalesce(first_here, total + 1) - 1)::int as missed, to_char(last_here at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as last_here, total::int as total
     from firsts where player_id::text = any ($1::text[])`,
    [ids],
  );

  const unpaidVisits = (
    await tx.query<{ n: number }>(
      `select count(*)::int as n
       from attendance a join sessions s on s.id = a.session_id
       where a.player_id::text = any ($1::text[]) and s.cancelled_at is null
         and s.starts_at >= ${DB_NOW} - interval '28 days' and s.ends_at <= ${DB_NOW}
         and coalesce((select ps.state::text from payment_status ps where ps.player_id = a.player_id), 'missing') in ('pay_as_you_go', 'missing')
         and not exists (select 1 from session_payments sp where sp.session_id = a.session_id and sp.player_id = a.player_id)`,
      [ids],
    )
  )[0].n;
  const fee = unpaidVisits ? await sessionFeePence(tx) : 0;

  const streakOf = new Map(streaks.map((s) => [s.player_id, s]));
  const familyOfChild = new Map(children.map((c) => [c.id, c.family_id]));
  const byFamily = new Map<string, HealthFamily>();
  for (const c of children) {
    const family = byFamily.get(c.family_id) ?? { id: c.family_id, name: "", parents: [], children: [], posts: 0, seen: 0, read: 0 };
    const streak = streakOf.get(c.id);
    family.children.push({
      id: c.id,
      firstName: tidyName(c.first_name),
      lastName: tidyName(c.last_name),
      group: c.age_group,
      payment: c.payment,
      missed: streak?.missed ?? 0,
      lastHere: streak?.last_here ?? null,
      sessions: streak?.total ?? 0,
    });
    byFamily.set(c.family_id, family);
  }
  const familyOfParent = new Map<string, string>();
  for (const p of parents) {
    const familyId = p.children.map((id) => familyOfChild.get(id)).find(Boolean);
    const family = familyId ? byFamily.get(familyId) : undefined;
    if (!family || !familyId) continue;
    familyOfParent.set(p.id, familyId);
    family.parents.push({
      id: p.id,
      name: tidyName(`${p.first_name} ${p.last_name}`.trim()),
      phone: p.phone,
      email: p.email,
      onApp: p.on_app,
      invitedAt: p.invited_at,
      notificationsOn: p.notif,
      lastOpened: p.last_opened,
    });
  }
  // Per family: which of the posts reach it, and which a parent has seen (a read counts as seen) or read.
  const reachOf = new Map<string, Set<string>>();
  for (const r of reach) {
    const familyId = familyOfChild.get(r.child);
    if (familyId) reachOf.set(familyId, (reachOf.get(familyId) ?? new Set()).add(r.post));
  }
  const seenOf = new Map<string, Set<string>>();
  const readOf = new Map<string, Set<string>>();
  for (const m of marks) {
    const familyId = familyOfParent.get(m.guardian);
    if (!familyId || !reachOf.get(familyId)?.has(m.post)) continue;
    seenOf.set(familyId, (seenOf.get(familyId) ?? new Set()).add(m.post));
    if (m.read) readOf.set(familyId, (readOf.get(familyId) ?? new Set()).add(m.post));
  }
  const families = [...byFamily.values()].map((f) => ({
    ...f,
    name: familyName(
      f.parents.map((p) => p.name),
      f.children[0],
    ),
    posts: reachOf.get(f.id)?.size ?? 0,
    seen: seenOf.get(f.id)?.size ?? 0,
    read: readOf.get(f.id)?.size ?? 0,
  }));
  families.sort((a, b) => a.name.localeCompare(b.name));
  return { families, postDays, unpaid: { visits: unpaidVisits, pence: unpaidVisits * fee }, today };
}
