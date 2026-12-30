# Putting the site online: Supabase + Vercel

The site runs in two ways with the same code:

| Where | Data | Photos uploaded from the admin |
|---|---|---|
| Your computer (`npm start`) | `server/data/db.json` | `server/uploads/` |
| Online (Vercel) | Supabase database | Supabase storage bucket `uploads` |

The switch is automatic: when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set, the server uses Supabase. Otherwise it uses the local file.

## 1. Create the Supabase project (once)

1. Go to <https://supabase.com>, create a free account and a **New project** (any name, region close to Morocco, e.g. *West EU*).
2. Open **SQL Editor → New query**, paste the content of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. It creates the `rr_docs` table (locked: only the server can use it) and the public `uploads` bucket.
3. Open **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role** key (the secret one) → `SUPABASE_SERVICE_ROLE_KEY`

   Keep the service_role key secret: never put it in a web page or on GitHub.

## 2. Move your current data into Supabase (once)

Add the two values to your local `.env`:

```
SUPABASE_URL=https://xxxxxxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
```

Then run:

```
npm run migrate
```

It copies the reservations, closed days, catch board and best catches from `server/data/db.json`, and the photos from `server/uploads/`. It can be run again safely.

From now on `npm start` on your computer also uses Supabase. Remove the two lines from `.env` to go back to the local file.

## 3. Deploy on Vercel

1. Go to <https://vercel.com>, sign in with GitHub and **Add New → Project → Import** the `Rachid-Robalos-Spearfishing` repository. Leave the build settings as they are (they come from `vercel.json`).
2. In **Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `ADMIN_PASSWORD` | the password of the captain's area |
   | `ADMIN_SECRET` | a long random text (keeps the admin logged in) |
   | `SUPABASE_URL` | from step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | from step 1 |
   | `RESEND_API_KEY` | your Resend key (tickets by e-mail) |
   | `MAIL_FROM` | e.g. `Rachid Robalos <onboarding@resend.dev>` |
   | `ADMIN_EMAIL` | where Rachid receives his copy of each ticket |

3. Click **Deploy**. The site is then at `https://<project>.vercel.app`, the admin at `/admin.html`.

Every push to `main` on GitHub redeploys the site automatically.

## Good to know

- **Photos from the admin: 4 MB maximum** (Vercel refuses bigger uploads).
- **The captain's area can be installed on a phone.** Open `/admin.html` on the phone: on Android tap **Installer**, on iPhone (Safari) tap **Partager → Sur l'écran d'accueil**. It opens without network, but reservations need a connection (they are never stored on the phone).
- **Free Supabase projects pause after about a week without activity.** `vercel.json` calls `/api/ping` once a day to keep it awake.
- `GET /api/ping` answers `{"ok":true,"storage":"supabase"}` when the site is really on Supabase.
- E-mails: with `onboarding@resend.dev` as sender, Resend only delivers to the address of your Resend account. To e-mail real clients, verify a domain in Resend and set `MAIL_FROM` to an address on it.
