import { beforeEach, describe, expect, it } from "vitest";
import { testDatabase } from "../../../test/db";
import { DEV_EMAILS, DEV_IDS } from "../db/dev-seed";
import { attendanceAim, parseAim, setAttendanceAim } from "../settings";
import { followUpWords, loadFollowUp } from "./follow-up";
import { insertNews } from "./news";
import { changeWords, lastSession } from "./overview";
import { loadToday } from "./today";
import type { Dashboard } from "./dashboard";

// The overview's "close the loop" line, its session-day card and the attendance aim.

let t: Awaited<ReturnType<typeof testDatabase>>;
let admin: string;
let staffId: string;

beforeEach(async () => {
  t = await testDatabase({ seed: true });
  admin = await t.signIn(DEV_EMAILS.admin);
  staffId = (await t.asSystem((tx) => tx.query<{ id: string }>(`select id::text as id from staff where auth_user_id = $1`, [admin])))[0].id;
});

const post = (fromList: string | null, children: string[] = [DEV_IDS.yusuf, DEV_IDS.musa]) =>
  t.asUser(admin, (tx) =>
    insertNews(tx, { topic: "General", title: "Checking in", body: "We've missed you.", audience: ["U10", "U7"], requiresAck: true, postedBy: staffId, squadSession: null, children, allowReplies: true, fromList }),
  );

describe("what happened after a list was messaged", () => {
  it("is nothing until a post is made from that list, and ignores posts from other lists", async () => {
    expect(await t.asUser(admin, (tx) => loadFollowUp(tx, "attendance:3plus", null))).toBeNull();
    await post(null);
    await post("payments:overdue");
    expect(await t.asUser(admin, (tx) => loadFollowUp(tx, "attendance:3plus", null))).toBeNull();
  });

  it("counts children whose parent read it, replied, or who came back since", async () => {
    const id = await post("attendance:3plus:U10");
    let f = (await t.asUser(admin, (tx) => loadFollowUp(tx, "attendance:3plus", null)))!;
    expect(f).toMatchObject({ id, children: 2, read: 0, replied: 0, back: 0 });
    expect(followUpWords(f)).toBe("0 of 2 read it");

    // Sara reads it (both children are hers), a parent replies about Yusuf, and Musa is checked in at a later session.
    await t.asSystem((tx) => tx.query(`insert into announcement_reads (announcement_id, guardian_id) values ($1, $2)`, [id, DEV_IDS.sara]));
    const adnan = await t.signIn(DEV_EMAILS.parent);
    const [c] = await t.asSystem((tx) =>
      tx.query<{ id: string }>(`insert into conversations (player_id, announcement_id, started_by_user, started_by_kind) values ($1, $2, $3, 'parent') returning id::text as id`, [DEV_IDS.yusuf, id, adnan]),
    );
    await t.asUser(adnan, (tx) => tx.query(`insert into conversation_messages (conversation_id, author_user, author_kind, author_name, body) values ($1, $2, 'parent', 'x', 'He has been ill.')`, [c.id, adnan]));
    const [s] = await t.asSystem((tx) =>
      tx.query<{ id: string }>(`insert into sessions (title, kind, starts_at, ends_at, venue, age_groups) values ('Training', 'training', now() + interval '1 minute', now() + interval '90 minutes', 'Hub', '{U7}') returning id::text as id`),
    );
    await t.asSystem((tx) => tx.query(`insert into attendance (session_id, player_id, method) values ($1, $2, 'manual')`, [s.id, DEV_IDS.musa]));

    f = (await t.asUser(admin, (tx) => loadFollowUp(tx, "attendance:3plus", null)))!;
    expect(f).toMatchObject({ read: 2, replied: 1, back: 1 });
    expect(followUpWords(f)).toBe("2 of 2 read it · 1 replied · 1 back at training");
    // A U7 coach's overview doesn't show a post that also went to U10 families.
    expect(await t.asUser(admin, (tx) => loadFollowUp(tx, "attendance:3plus", ["U7"]))).toBeNull();
  });

  it("refuses a list key that isn't one", async () => {
    await expect(post("Robert'); drop table")).rejects.toThrow();
  });
});

describe("a session day", () => {
  it("is null with no session today; else counts who's in, who's expected and the gate's takings", async () => {
    await t.asSystem((tx) => tx.query(`delete from sessions`));
    expect(await t.asUser(admin, (tx) => loadToday(tx, ["U10"]))).toBeNull();
    const [s] = await t.asSystem((tx) =>
      tx.query<{ id: string }>(`insert into sessions (title, kind, starts_at, ends_at, venue, age_groups) values ('Training', 'training', now(), now() + interval '1 minute', 'Hub', '{U10}') returning id::text as id`),
    );
    const others = await t.asSystem((tx) => tx.query<{ id: string }>(`select id::text as id from players where age_group = 'U10' and id <> $1 order by id limit 2`, [DEV_IDS.yusuf]));
    await t.asSystem((tx) => tx.query(`insert into availability (session_id, player_id, answer) values ($1, $2, 'coming'), ($1, $3, 'coming'), ($1, $4, 'away')`, [s.id, DEV_IDS.yusuf, others[0].id, others[1].id]));
    await t.asSystem((tx) => tx.query(`insert into attendance (session_id, player_id, method) values ($1, $2, 'manual')`, [s.id, DEV_IDS.yusuf]));
    await t.asSystem((tx) => tx.query(`insert into session_payments (session_id, player_id, amount_pence) values ($1, $2, 700)`, [s.id, DEV_IDS.yusuf]));
    const today = (await t.asUser(admin, (tx) => loadToday(tx, ["U10"])))!;
    expect(today.sessions).toHaveLength(1);
    expect(today).toMatchObject({ here: 1, expected: 1, gatePence: 700 });
    // Another group's coach has no session today.
    expect(await t.asUser(admin, (tx) => loadToday(tx, ["U7"]))).toBeNull();
  });
});

describe("the attendance aim and the last session's change", () => {
  it("defaults to 75 and keeps what an admin sets", async () => {
    expect(await t.asUser(admin, (tx) => attendanceAim(tx))).toBe(75);
    await t.asUser(admin, (tx) => setAttendanceAim(tx, 80, staffId));
    expect(await t.asUser(admin, (tx) => attendanceAim(tx))).toBe(80);
    expect(parseAim("80")).toBe(80);
    expect(parseAim("12")).toBeNull();
    expect(parseAim("101")).toBeNull();
    expect(parseAim("7.5")).toBeNull();
  });

  it("says how the last session compares with the one before", () => {
    const session = (pct: number) => ({ id: String(pct), title: "Training", startsAt: "2026-11-27T18:30:00Z", forGroups: [], groups: [], checkedIn: pct, expected: 100, pct });
    const d = (sessions: number[]) => ({ attendance: { sessions: sessions.map(session) } }) as unknown as Dashboard;
    expect(lastSession(d([]))).toBeNull();
    expect(lastSession(d([60]))!.change).toBeNull();
    expect(lastSession(d([66, 51]))).toMatchObject({ pct: 51, change: -15 });
    expect(changeWords(-15)).toBe("Down 15 points");
    expect(changeWords(1)).toBe("Up 1 point");
    expect(changeWords(0)).toBe("Same as last time");
    expect(changeWords(null)).toBeNull();
  });
});
