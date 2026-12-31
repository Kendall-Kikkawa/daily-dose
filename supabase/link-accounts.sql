-- Links the two accounts to the app. Run this once, after creating both users
-- in Authentication > Users. Replace the two emails first, here in Supabase.
-- Please don't save the real emails in this file: the repo is public.

insert into public.members (user_id, side, city, zone)
select id, 'a', 'Los Angeles', 'America/Los_Angeles' from auth.users where email = lower('TEAL-PERSON@example.com')
union all
select id, 'b', 'San Jose', 'America/Los_Angeles' from auth.users where email = lower('BLUE-PERSON@example.com')
on conflict (user_id) do nothing;

-- Should list two rows, a and b. If it doesn't, an email above doesn't match a user.
select side, city from public.members order by side;
