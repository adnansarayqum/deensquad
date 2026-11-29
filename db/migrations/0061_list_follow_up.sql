-- A post made from a Club health list ("Message these families") remembers which list it came from, so the overview
-- can say what happened after: how many families read it, replied, and came back to training. The value is the
-- list's key as the app spells it ("attendance:3plus", "payments:overdue:U10"): a label, never anything about a person.
alter table announcements add column from_list text check (from_list is null or from_list ~ '^[a-z]{1,20}:[a-z0-9]{1,10}(:[A-Za-z0-9]{1,10})?$');
create index announcements_from_list_idx on announcements (from_list, posted_at desc) where from_list is not null;
