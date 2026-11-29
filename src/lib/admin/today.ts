import type { AgeGroup } from "../domain";
import type { Queryable } from "../db/types";
import { iso } from "../db/types";

/**
 * A session day on the overview: today's sessions (London day, not cancelled) for the groups in view, how many
 * children are checked in, how many said Coming and aren't in yet, and what the gate has taken.
 */
export type Today = {
  sessions: { id: string; title: string; startsAt: string; endsAt: string }[];
  here: number;
  /** Said Coming and not checked in yet. */
  expected: number;
  gatePence: number;
};

export async function loadToday(tx: Queryable, groups: readonly AgeGroup[]): Promise<Today | null> {
  const sessions = await tx.query<{ id: string; title: string; starts_at: Date; ends_at: Date }>(
    `select id::text as id, title, starts_at, ends_at from sessions
     where cancelled_at is null and age_groups && $1::text[]::age_group[]
       and (starts_at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date
     order by starts_at`,
    [[...groups]],
  );
  if (sessions.length === 0) return null;
  const ids = sessions.map((s) => s.id);
  const [n] = await tx.query<{ here: number; expected: number; pence: number }>(
    `select
       (select count(distinct a.player_id)::int from attendance a join players p on p.id = a.player_id
         where a.session_id = any($1::uuid[]) and p.age_group = any($2::text[]::age_group[])) as here,
       (select count(distinct v.player_id)::int from availability v join players p on p.id = v.player_id
         where v.session_id = any($1::uuid[]) and v.answer = 'coming' and p.age_group = any($2::text[]::age_group[])
           and not exists (select 1 from attendance a where a.session_id = v.session_id and a.player_id = v.player_id)) as expected,
       (select coalesce(sum(sp.amount_pence), 0)::int from session_payments sp where sp.session_id = any($1::uuid[])) as pence`,
    [ids, [...groups]],
  );
  return {
    sessions: sessions.map((s) => ({ id: s.id, title: s.title, startsAt: iso(s.starts_at), endsAt: iso(s.ends_at) })),
    here: n.here,
    expected: n.expected,
    gatePence: n.pence,
  };
}
