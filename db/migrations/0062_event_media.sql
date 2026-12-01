-- Photos and videos on What's on events (1 Dec 2026, the owner's request), as on news and sessions (0038). A picture
-- on an event is seen by whoever can read the event (signed in, while it's on show), through community_events' own
-- policies; only admins attach them, as only admins manage events. Forward-only and additive.

create table community_event_media (
  event_id uuid not null references community_events (id) on delete cascade,
  media_id uuid not null unique references media (id) on delete cascade,
  position smallint not null,
  primary key (event_id, media_id)
);

alter table community_event_media enable row level security;

create policy "read event media links" on community_event_media for select using (
  is_staff() or exists (select 1 from community_events e where e.id = event_id)
);
create policy "admins link event media" on community_event_media for insert with check (is_admin());
create policy "admins unlink event media" on community_event_media for delete using (is_admin());

drop policy "read media where it's attached" on media;
create policy "read media where it's attached" on media for select using (
  is_staff()
  or exists (select 1 from announcement_media l where l.media_id = id)
  or exists (select 1 from session_media l where l.media_id = id)
  or exists (select 1 from message_media l where l.media_id = id)
  or exists (select 1 from community_event_media l where l.media_id = id)
);

grant select, insert, delete on community_event_media to authenticated;
