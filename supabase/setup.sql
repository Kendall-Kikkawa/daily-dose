-- Daily Dose: private storage for two people.
-- Paste this whole file into Supabase > SQL Editor and press Run. Safe to run again.
--
-- The rules it sets:
--   * Only the two linked accounts can read anything. Everyone else gets nothing.
--   * Each person can only check habits and answer as themselves.
--   * An answer can't be read by the other person until both have answered,
--     and it can't be changed after that.
--   * Nobody writes to the tables directly. Every change goes through a function below.

create schema if not exists private;

-- ---------- Tables ----------

create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  side text not null unique check (side in ('a', 'b')),
  city text check (char_length(city) between 1 and 80),
  zone text check (char_length(zone) between 1 and 80)
);

create table if not exists public.habits (
  id text primary key check (char_length(id) between 1 and 40),
  name text not null check (char_length(name) between 1 and 40),
  position int not null,
  archived boolean not null default false
);

create table if not exists public.checks (
  side text not null check (side in ('a', 'b')),
  day date not null,
  habit_id text not null references public.habits (id),
  primary key (side, day, habit_id)
);

create table if not exists public.answers (
  side text not null check (side in ('a', 'b')),
  day date not null,
  body text not null check (char_length(body) between 1 and 600),
  primary key (side, day)
);

-- Says that someone has answered, without saying what.
create table if not exists public.answered (
  side text not null check (side in ('a', 'b')),
  day date not null,
  primary key (side, day)
);

create table if not exists public.calls (
  id text primary key check (char_length(id) between 1 and 60),
  day date not null,
  minutes int not null check (minutes between 1 and 1440),
  note text not null default '' check (char_length(note) <= 120)
);

insert into public.habits (id, name, position) values
  ('h1', 'Move a little', 1),
  ('h2', 'Get outside', 2),
  ('h3', 'Drink enough water', 3),
  ('h4', 'Read a few pages', 4)
on conflict (id) do nothing;

-- ---------- Who is asking ----------

-- 'a', 'b', or nothing for anyone who isn't one of the two.
create or replace function private.my_side() returns text
language sql stable security definer set search_path = ''
as $$ select side from public.members where user_id = (select auth.uid()) $$;

create or replace function private.require_side() returns text
language plpgsql stable security definer set search_path = ''
as $$
declare me text := private.my_side();
begin
  if me is null then
    raise exception 'This account is not linked to Daily Dose' using errcode = '42501';
  end if;
  return me;
end $$;

-- ---------- Reading ----------

alter table public.members enable row level security;
alter table public.habits enable row level security;
alter table public.checks enable row level security;
alter table public.answers enable row level security;
alter table public.answered enable row level security;
alter table public.calls enable row level security;

drop policy if exists "the two of us" on public.members;
create policy "the two of us" on public.members for select to authenticated using ((select private.my_side()) is not null);
drop policy if exists "the two of us" on public.habits;
create policy "the two of us" on public.habits for select to authenticated using ((select private.my_side()) is not null);
drop policy if exists "the two of us" on public.checks;
create policy "the two of us" on public.checks for select to authenticated using ((select private.my_side()) is not null);
drop policy if exists "the two of us" on public.answered;
create policy "the two of us" on public.answered for select to authenticated using ((select private.my_side()) is not null);
drop policy if exists "the two of us" on public.calls;
create policy "the two of us" on public.calls for select to authenticated using ((select private.my_side()) is not null);

drop policy if exists "mine, or once we have both answered" on public.answers;
create policy "mine, or once we have both answered" on public.answers for select to authenticated using (
  side = (select private.my_side())
  or exists (
    select 1 from public.answered mine
    where mine.day = answers.day and mine.side = (select private.my_side())
  )
);

-- Everything a phone needs, in one go. The reading rules above apply to it.
create or replace function public.snapshot() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select case when private.my_side() is null then null else jsonb_build_object(
    'me', private.my_side(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('side', side, 'city', city, 'zone', zone)), '[]') from public.members),
    'habits', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by position), '[]') from public.habits where not archived),
    'recent_from', current_date - 14,
    'checks', (select coalesce(jsonb_agg(jsonb_build_object('side', side, 'day', day, 'habit', habit_id)), '[]') from public.checks where day >= current_date - 14),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('side', side, 'day', day, 'body', body)), '[]') from public.answers where day >= current_date - 14),
    'answered', (select coalesce(jsonb_agg(jsonb_build_object('side', side, 'day', day)), '[]') from public.answered where day >= current_date - 14),
    'showed_up', (
      select coalesce(jsonb_agg(jsonb_build_object('side', side, 'day', day)), '[]')
      from (select side, day from public.checks where day < current_date - 14
            union select side, day from public.answered where day < current_date - 14) earlier
    ),
    'calls', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', day, 'minutes', minutes, 'note', note)), '[]') from public.calls)
  ) end
$$;

-- ---------- Writing ----------

create or replace function public.set_check(p_day date, p_habit text, p_done boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare me text := private.require_side();
begin
  if p_done then
    insert into public.checks (side, day, habit_id) values (me, p_day, p_habit) on conflict do nothing;
  else
    delete from public.checks where side = me and day = p_day and habit_id = p_habit;
  end if;
end $$;

create or replace function public.save_answer(p_day date, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
declare me text := private.require_side();
begin
  -- One at a time, so two answers landing together can't slip past the lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('answer ' || p_day::text));
  if (select count(*) from public.answered where day = p_day) = 2 then
    raise exception 'Both answers are already open' using errcode = 'P0001';
  end if;
  insert into public.answers (side, day, body) values (me, p_day, btrim(p_body))
    on conflict (side, day) do update set body = excluded.body;
  insert into public.answered (side, day) values (me, p_day) on conflict do nothing;
end $$;

create or replace function public.save_call(p_id text, p_day date, p_minutes int, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_side();
  insert into public.calls (id, day, minutes, note) values (p_id, p_day, p_minutes, btrim(coalesce(p_note, '')))
    on conflict (id) do update set day = excluded.day, minutes = excluded.minutes, note = excluded.note;
end $$;

create or replace function public.delete_call(p_id text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_side();
  delete from public.calls where id = p_id;
end $$;

-- Takes the full list, in order. Habits left out are hidden, not erased, so old days still count.
create or replace function public.save_habits(p_habits jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_side();
  if jsonb_typeof(p_habits) <> 'array' or jsonb_array_length(p_habits) not between 3 and 5 then
    raise exception 'Pick 3 to 5 habits' using errcode = 'P0001';
  end if;
  update public.habits set archived = true where not archived;
  insert into public.habits (id, name, position, archived)
    select h.value ->> 'id', btrim(h.value ->> 'name'), h.ordinality, false
    from jsonb_array_elements(p_habits) with ordinality h
    on conflict (id) do update set name = excluded.name, position = excluded.position, archived = false;
end $$;

create or replace function public.set_city(p_side text, p_city text, p_zone text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_side();
  update public.members set city = p_city, zone = p_zone where side = p_side;
end $$;

-- ---------- Permissions ----------

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function private.my_side() to authenticated;

revoke all on public.members, public.habits, public.checks, public.answers, public.answered, public.calls from anon, authenticated;
grant select on public.members, public.habits, public.checks, public.answers, public.answered, public.calls to authenticated;

revoke all on function
  public.snapshot(), public.set_check(date, text, boolean), public.save_answer(date, text),
  public.save_call(text, date, int, text), public.delete_call(text), public.save_habits(jsonb),
  public.set_city(text, text, text)
from public, anon;
grant execute on function
  public.snapshot(), public.set_check(date, text, boolean), public.save_answer(date, text),
  public.save_call(text, date, int, text), public.delete_call(text), public.save_habits(jsonb),
  public.set_city(text, text, text)
to authenticated;

-- ---------- Live updates ----------

-- Tells an open phone that something changed. Answers are left out on purpose:
-- "answered" already says when to look again.
do $$
declare t text;
begin
  foreach t in array array['members', 'habits', 'checks', 'answered', 'calls'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
