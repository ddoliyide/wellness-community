# Wellness Community hub

The home base for Wellness Community at ONE Los Angeles:

- a public landing page
- sign-up with interests, then leader approval
- for approved members:
  - events with RSVP and add-to-calendar
  - a member directory
  - prayer requests
  - a community board
  - a photo gallery
- for leaders: approvals and a follow-up list

WhatsApp stays where people chat day to day.

- **Hosting:** Vercel (static Vite site plus `/api/ics` for Apple Calendar files)
- **Data, sign-in and photos:** Supabase (Postgres, Auth with emailed codes, Storage)

## Setup (version 2)

### 1. Database
In Supabase, open **SQL Editor → New query**, paste all of `supabase/schema.sql` and click **Run**.

This replaces the version 1 tables from the earlier name-only app. `supabase/schema-v1.sql` is kept for reference.

### 2. Sign-in emails
1. Go to **Authentication → Sign In / Providers → Email**. Make sure Email is enabled and "Confirm email" is on.
2. Go to **Authentication → Emails → Templates**.
   - In **Magic Link**, replace the body with something like:
     `<h2>Your Wellness Community code</h2><p>Enter this code in the app: <b>{{ .Token }}</b></p>`
   - Do the same in **Confirm signup**.
3. Go to **Authentication → URL Configuration** and set **Site URL** to the live site address.
4. Set up a sender. Supabase's built-in email only sends a few messages an hour, which is fine for testing but not for the whole community.
   1. Set up a free [Resend](https://resend.com) account (or another SMTP service) with a domain you own.
   2. Enter its SMTP details under **Authentication → Emails → SMTP Settings**.
   3. Raise the email rate limit under **Authentication → Rate Limits**.

### 3. First leader
Sign up in the app yourself, then run this in a new query in the SQL Editor, using your email. It should show 1 row:
```sql
update public.profiles set status = 'active', role = 'leader', approved_at = now() where lower(email) = 'you@example.com' returning first, email, status, role;
```
From then on, leaders approve people and make other leaders from inside the app.

### 4. Vercel
Set these environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (the publishable key)

`SUPABASE_SERVICE_ROLE_KEY` is no longer used and can be deleted.

## Who can see what
- **Visitors:** only the landing page, including a "week with us" list with titles and times but no links or addresses.
- **Signed in, waiting for approval:** only their own request.
- **Members:**
  - events, the directory, prayer, the board and photos
  - phone, email and birthday only where each person allows it
  - anonymous prayer requests show no name
- **Leaders:** everything members see, plus contact details, who wrote anonymous or leaders-only requests, approvals and follow-up.

All of this is enforced in the database (row level security), not only in the app.

## Local development
```
cp .env.example .env.local   # fill in your Supabase values
npm install
npm run dev
```
