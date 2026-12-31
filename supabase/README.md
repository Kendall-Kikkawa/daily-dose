# Turning on syncing

About ten minutes, once. Whoever owns the Supabase account does this.

1. **Make the project.** Sign in at [supabase.com](https://supabase.com), create a new project on the Free plan, and pick a West US region. Save the database password somewhere safe. Nobody needs to send it to anyone.
2. **Set up the storage.** Open **SQL Editor**, paste in all of [`setup.sql`](setup.sql), and press **Run**.
3. **Close the door to new sign-ups.** In **Authentication > Sign In / Providers**, turn off **Allow new users to sign up**.
4. **Make the two accounts.** In **Authentication > Users**, choose **Add user > Create new user** twice, once for each person. Tick **Auto Confirm User**. Give each a starter password of at least 8 characters. Each person can change theirs in the app's settings.
5. **Link them.** Back in **SQL Editor**, paste [`link-accounts.sql`](link-accounts.sql), swap in the two real emails, and press **Run**. It should list two rows, `a` and `b`. `a` is the teal side and `b` is the blue side.
6. **Connect the app.** In **Project Settings > API Keys**, copy the **Publishable key** (it starts with `sb_publishable_`), plus the **Project URL**. Put both in `SUPABASE` at the top of `config.js`.

Menu names in Supabase move around now and then, so they may not match word for word.

## What's safe to share
- **Fine in public:** the Project URL and the publishable key. On their own they can't read anything.
- **Never share or commit:** the secret key (`sb_secret_...` or `service_role`), the database password, or your real emails in this repo.

## Good to know
- Free projects pause after about a week without use. You can restart a paused one from the Supabase dashboard.
- The project owner can see everything in the database from the dashboard, including sealed answers. The app never shows them early.
