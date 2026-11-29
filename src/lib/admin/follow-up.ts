import type { AgeGroup } from "../domain";
import type { Queryable } from "../db/types";
import { iso } from "../db/types";

/**
 * What happened after staff messaged a Club health list ("Message these families"): the latest post made from that
 * list in the last three weeks, and of the children it was sent about, how many have a parent who read it, a parent
 * who replied, and a check-in at a session since. Counted in children, as the list is.
 */
export type FollowUp = { id: string; postedAt: string; children: number; read: number; replied: number; back: number };

export const FOLLOW_UP_DAYS = 21;

/** `list` is the list's key without a group ("attendance:3plus"); a post made from one group's list counts too. */
export async function loadFollowUp(tx: Queryable, list: string, groups: readonly AgeGroup[] | null): Promise<FollowUp | null> {
  const [row] = await tx.query<{ id: string; posted_at: Date; children: number; read: number; replied: number; back: number }>(
    `select a.id::text as id, a.posted_at,
       (select count(*)::int from announcement_players ap where ap.announcement_id = a.id) as children,
       (select count(distinct ap.player_id)::int from announcement_players ap
          join player_guardians pg on pg.player_id = ap.player_id
          join announcement_reads r on r.guardian_id = pg.guardian_id and r.announcement_id = a.id
         where ap.announcement_id = a.id) as read,
       (select count(distinct c.player_id)::int from conversations c
         where c.announcement_id = a.id
           and exists (select 1 from conversation_messages m where m.conversation_id = c.id and m.author_kind = 'parent')) as replied,
       (select count(distinct ap.player_id)::int from announcement_players ap
          join attendance t on t.player_id = ap.player_id
          join sessions s on s.id = t.session_id
         where ap.announcement_id = a.id and s.starts_at > a.posted_at) as back
     from announcements a
     where (a.from_list = $1 or a.from_list like $1 || ':%')
       and a.posted_at > now() - make_interval(days => $2)
       and ($3::text[] is null or a.audience <@ $3::text[]::age_group[])
     order by a.posted_at desc limit 1`,
    [list, FOLLOW_UP_DAYS, groups ? [...groups] : null],
  );
  return row ? { id: row.id, postedAt: iso(row.posted_at), children: row.children, read: row.read, replied: row.replied, back: row.back } : null;
}

/** "12 of 29 read it · 3 replied · 2 back at training", leaving out what hasn't happened yet. */
export function followUpWords(f: FollowUp): string {
  const parts = [`${f.read} of ${f.children} read it`];
  if (f.replied > 0) parts.push(`${f.replied} replied`);
  if (f.back > 0) parts.push(`${f.back} back at training`);
  return parts.join(" · ");
}
