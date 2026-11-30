import { beforeEach, describe, expect, it } from "vitest";
import { testDatabase } from "../../../test/db";
import { DEV_EMAILS, DEV_IDS } from "../db/dev-seed";
import { AGE_GROUPS } from "../domain";
import { FILTERS, awayStage, countHealth, healthActions, healthRows, healthSheet, listHeading, loadHealth, messageState, notifyState, payState, readFilter, readTab, type HealthFacts, type HealthFamily } from "./health";

// Club health: families for reading and notifications, children for attendance and payments, read from what the app
// already records. The counts on the page are the lengths of the lists they open.

let t: Awaited<ReturnType<typeof testDatabase>>;
let admin: string;
let adnan: string;

beforeEach(async () => {
  t = await testDatabase({ seed: true });
  admin = await t.signIn(DEV_EMAILS.admin);
  adnan = await t.signIn(DEV_EMAILS.parent);
});

const load = (groups: readonly (typeof AGE_GROUPS)[number][] = AGE_GROUPS) => t.asUser(admin, (tx) => loadHealth(tx, groups));
const mine = (facts: HealthFacts) => facts.families.find((f) => f.children.some((c) => c.id === DEV_IDS.yusuf))!;

describe("club health", () => {
  it("counts a family once, whichever parent reads, and every number matches its list", async () => {
    await t.asSystem((tx) => tx.query(`insert into announcements (topic, title, body, posted_by) select 'General', 'Photo day', 'Friday.', id from staff limit 1`));
    let facts = await load();
    let family = mine(facts);
    // Yusuf and Musa share their parents: one family, both children, both parents.
    expect(family.children.map((c) => c.id).sort()).toEqual([DEV_IDS.musa, DEV_IDS.yusuf].sort());
    expect(family.parents.map((p) => p.id).sort()).toEqual([DEV_IDS.adnan, DEV_IDS.sara].sort());
    expect(family.posts).toBeGreaterThan(0);
    const before = messageState(family);

    // One parent sees a post on screen: the family has seen it. Then reads every post: the family has read them all.
    const posts = await t.asSystem((tx) => tx.query<{ id: string }>(`select id::text as id from announcements where posted_at >= now() - interval '7 days'`));
    await t.asSystem((tx) => tx.query(`insert into announcement_views (announcement_id, guardian_id) values ($1, $2) on conflict do nothing`, [posts[0].id, DEV_IDS.sara]));
    facts = await load();
    family = mine(facts);
    expect(family.seen).toBeGreaterThan(0);
    if (before === "none") expect(messageState(family)).toBe("seen");
    for (const p of posts) await t.asSystem((tx) => tx.query(`insert into announcement_reads (announcement_id, guardian_id) values ($1, $2) on conflict do nothing`, [p.id, DEV_IDS.adnan]));
    facts = await load();
    expect(messageState(mine(facts))).toBe("read");

    const counts = countHealth(facts);
    expect(counts.messages.none + counts.messages.seen + counts.messages.read).toBe(counts.messages.reached);
    for (const f of ["none", "seen", "read"] as const) expect(healthRows(facts, "messages", f)).toHaveLength(counts.messages[f]);
    for (const f of ["on", "off", "notin"] as const) expect(healthRows(facts, "notifications", f)).toHaveLength(counts.notifications[f]);
    for (const f of FILTERS.attendance) expect(healthRows(facts, "attendance", f)).toHaveLength(counts.attendance[f]);
    // "All drifting" is exactly the three stages past the early warning.
    expect(counts.attendance["3plus"]).toBe(counts.attendance.never + counts.attendance.quiet + counts.attendance.drift);
    for (const f of FILTERS.payments) expect(healthRows(facts, "payments", f)).toHaveLength(counts.payments[f]);
    expect(counts.notifications.on + counts.notifications.off + counts.notifications.notin).toBe(counts.families);
    expect(counts.payments.monthly + counts.payments.check + counts.payments.payg + counts.payments.overdue + counts.payments.none).toBe(counts.children);
  });

  it("says whether a notification can reach the family", async () => {
    // Signed in, no device: off. With a device: on.
    expect(notifyState(mine(await load()))).toBe("off");
    await t.asSystem((tx) => tx.query(`insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://fcm.googleapis.com/x', 'k', 'a')`, [adnan]));
    expect(notifyState(mine(await load()))).toBe("on");
  });

  it("counts sessions missed in a row, and stops at the last one they came to", async () => {
    // Four finished U10 sessions with the register taken (another child checked in). Yusuf came to the oldest only.
    const other = (await t.asSystem((tx) => tx.query<{ id: string }>(`select id::text as id from players where age_group = 'U10' and id <> $1 limit 1`, [DEV_IDS.yusuf])))[0].id;
    await t.asSystem((tx) => tx.query(`delete from attendance`));
    await t.asSystem((tx) => tx.query(`update players set joined_on = current_date - 90`));
    for (let i = 1; i <= 4; i++) {
      const [s] = await t.asSystem((tx) =>
        tx.query<{ id: string }>(
          `insert into sessions (title, kind, starts_at, ends_at, venue, age_groups) values ('Training', 'training', now() - make_interval(days => $1::int), now() - make_interval(days => $1::int) + interval '90 minutes', 'Hub', '{U10}') returning id::text as id`,
          [i * 7],
        ),
      );
      await t.asSystem((tx) => tx.query(`insert into attendance (session_id, player_id, method) values ($1, $2, 'manual')`, [s.id, other]));
      if (i === 4) await t.asSystem((tx) => tx.query(`insert into attendance (session_id, player_id, method) values ($1, $2, 'manual')`, [s.id, DEV_IDS.yusuf]));
    }
    const facts = await load(["U10"]);
    const yusuf = mine(facts).children.find((c) => c.id === DEV_IDS.yusuf)!;
    expect(yusuf.missed).toBe(3);
    expect(yusuf.lastHere).not.toBeNull();
    // He came once, then missed 3: drifting, and in "All drifting".
    expect(healthRows(facts, "attendance", "drift").map((r) => r.key)).toContain(DEV_IDS.yusuf);
    expect(healthRows(facts, "attendance", "3plus").map((r) => r.key)).toContain(DEV_IDS.yusuf);
    expect(facts.families.flatMap((f) => f.children).find((c) => c.id === other)!.missed).toBe(0);
  });

  it("gives a group coach only their groups, and a parent nothing", async () => {
    const u7 = await load(["U7"]);
    expect(u7.families.flatMap((f) => f.children).every((c) => c.group === "U7")).toBe(true);
    // player_families() answers staff only, so a parent's own call finds no one.
    const asParent = await t.asUser(adnan, (tx) => loadHealth(tx, AGE_GROUPS));
    expect(asParent.families).toHaveLength(0);
  });
});

describe("club health, the pure parts", () => {
  const parent = (over: Partial<HealthFamily["parents"][number]> = {}) => ({ id: "p1", name: "Sara Sample", phone: "07700 900001", email: "s@example.com", onApp: true, invitedAt: null, notificationsOn: false, lastOpened: "2026-11-20", ...over });
  const child = (over: Partial<HealthFamily["children"][number]> = {}) => ({ id: "c1", firstName: "Musa", lastName: "Sample", group: "U7" as const, payment: "active", missed: 0, lastHere: null, sessions: 0, ...over });
  const family = (over: Partial<HealthFamily> = {}): HealthFamily => ({ id: "f1", name: "Sara Sample", parents: [parent()], children: [child()], posts: 2, seen: 0, read: 0, ...over });
  const facts = (families: HealthFamily[]): HealthFacts => ({ families, postDays: 7, unpaid: { visits: 0, pence: 0 }, today: "2026-11-29" });

  it("sorts families and children into their buckets", () => {
    expect(messageState(family())).toBe("none");
    expect(messageState(family({ seen: 1 }))).toBe("seen");
    expect(messageState(family({ seen: 2, read: 2 }))).toBe("read");
    expect(messageState(family({ posts: 0 }))).toBeNull();
    expect(notifyState(family({ parents: [parent({ onApp: false })] }))).toBe("notin");
    expect(notifyState(family({ parents: [parent(), parent({ id: "p2", notificationsOn: true })] }))).toBe("on");
    const came = "2026-10-01";
    expect([0, 1, 2, 3, 4, 5, 9].map((missed) => awayStage({ missed, lastHere: came }))).toEqual([null, null, "slip", "drift", "drift", "quiet", "quiet"]);
    // Never come this season: an early warning at 2, "not been yet" from 3, however many.
    expect([2, 3, 9].map((missed) => awayStage({ missed, lastHere: null }))).toEqual(["slip", "never", "never"]);
    expect(["active", "self_reported", "pay_as_you_go", "overdue", "missing"].map(payState)).toEqual(["monthly", "check", "payg", "overdue", "none"]);
  });

  it("puts the family that's been quiet longest first, and words the heading by the count", () => {
    const f = facts([family({ id: "a", name: "A" }), family({ id: "b", name: "B", parents: [parent({ lastOpened: "2026-10-01" })] }), family({ id: "c", name: "C", parents: [parent({ lastOpened: null })] })]);
    expect(healthRows(f, "messages", "none").map((r) => r.title)).toEqual(["C", "B", "A"]);
    expect(listHeading(f, "messages", "none", 3)).toBe("3 families saw none of this week's posts");
    expect(listHeading(f, "attendance", "quiet", 1)).toBe("1 child has gone quiet: 5 or more sessions missed in a row");
    expect(listHeading(f, "attendance", "never", 2)).toBe("2 children haven't been to a session this season");
  });

  it("picks what's worth doing, and says nothing when all is well", () => {
    const well = facts([family({ seen: 2, read: 2, parents: [parent({ notificationsOn: true })] })]);
    expect(healthActions(well, countHealth(well))).toEqual([]);
    const f = facts([family(), family({ id: "f2", children: [child({ id: "c2", missed: 5 })], seen: 2, read: 2 })]);
    const actions = healthActions(f, countHealth(f));
    expect(actions.length).toBeLessThanOrEqual(3);
    expect(actions[0].text).toBe("1 child has gone quiet or not been this season");
    expect(actions[0].detail).toContain("still on a monthly plan");
    expect(actions.every((a) => a.href.startsWith("/admin/health/parents?tab="))).toBe(true);
  });

  it("reads the address safely and writes one spreadsheet line per parent", () => {
    expect(readTab("payments")).toBe("payments");
    expect(readTab("'; drop table")).toBe("messages");
    expect(readFilter("attendance", "drift")).toBe("drift");
    // An old link (the stages used to be numbers) opens the tab's first list rather than failing.
    expect(readFilter("attendance", "4")).toBe("3plus");
    // The attendance tab opens on "3 or more", the overview's drifting-away list.
    expect(readFilter("attendance", "none")).toBe("3plus");
    const f = facts([family({ parents: [parent(), parent({ id: "p2", name: "Adnan Sample", phone: null })] })]);
    const sheet = healthSheet(healthRows(f, "messages", "none"));
    expect(sheet).toHaveLength(3);
    expect(sheet[2][4]).toBe("Adnan Sample");
  });
});
