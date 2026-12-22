# Wellness Community

The Wellness Community events app. Members can:

- see what's coming up
- RSVP
- join or get directions
- add events to Google, Outlook or Apple Calendar
- post events and announcements
- share photos
- send a weekly roundup to WhatsApp

Membership stays in WhatsApp. There are no accounts: people type their name once on each phone.

- **Hosting:** Vercel (static site plus two small API routes)
- **Data and photos:** Supabase (Postgres plus Storage)

## One-time setup

### 1. Supabase

1. Create a project at supabase.com. Pick a region close to the community.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql` and click **Run**.
3. Set the organizer passcode. Use at least 6 digits, run this in the SQL Editor, then share the passcode only with leaders:
   ```sql
   insert into settings(key, value) values ('organizer_passcode', extensions.crypt('YOUR-PASSCODE', extensions.gen_salt('bf')))
     on conflict (key) do update set value = excluded.value;
   ```
4. Under **Project Settings → API Keys**, copy:
   - the Project URL
   - the **publishable** key (or the legacy `anon` key)
   - the **secret** key (or the legacy `service_role` key)

### 2. Vercel

1. Click **Add New → Project** and import this GitHub repo. Vercel detects Vite on its own.
2. Before you deploy, add these **Environment Variables**:
   - `VITE_SUPABASE_URL`: the Project URL
   - `VITE_SUPABASE_ANON_KEY`: the publishable key
   - `SUPABASE_SERVICE_ROLE_KEY`: the secret key. This one is only used by `/api/photo-delete` and never reaches the browser.
3. Click Deploy, then share the link in the WhatsApp community.

## How permissions work

- **Reading:** anyone with the link can read events, RSVPs, announcements and photos.
- **Writing:** every write goes through database functions in `schema.sql`, and the tables themselves are read-only to the public.
- **Device token:** each phone keeps a random token. You can edit or delete your own posts from a phone that has your token. Picking "That's me" on a new phone adds a token for that name.
- **Organizers:** anyone with the organizer passcode can edit or remove anything. The passcode is stored as a bcrypt hash, and failed attempts are rate limited.
- **Removing a photo:** this goes through `/api/photo-delete`, which checks permission in the database and then deletes the file.

## Local development

```
cp .env.example .env.local   # fill in your Supabase values
npm install
npm run dev
```

The `/api` routes only run on Vercel, or locally with `vercel dev`.
