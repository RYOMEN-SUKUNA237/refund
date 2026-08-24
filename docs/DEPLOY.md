# Deploying to Vercel

## Environment variables

Set these in **Project → Settings → Environment Variables**, for Production,
Preview and Development:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://lmoxfmqfvijhtwbakcjy.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the `sb_publishable_…` key from Supabase → Settings → API |

That is the complete list. Both are public by design — the browser bundle
contains them, and row-level security is what restricts access.

**Never add** `SUPABASE_SECRET_KEY`, `DATABASE_URL` or `DIRECT_URL` here. Any
`VITE_`-prefixed variable is compiled into the client bundle, and those three
bypass RLS entirely. `src/lib/providers/index.ts` throws in development if it
finds a secret key, as a backstop.

If both variables are missing the app still builds and runs — it falls back to
the local browser-storage adapter with an empty database. That is the intended
behaviour, not a failure, so check these are set if a deployment shows no data.

## Build settings

`vercel.json` pins them, so the dashboard should need no changes:

- Framework: Vite
- Build: `npm run build`
- Output: `dist`
- Install: `npm install`

The rewrite sends every path to `index.html`. The app routes on the URL *hash*
(`#/account`, `#/ops-console-7f3a`), so deep links work without it, but the
rewrite means a stray path still lands on the app rather than a 404.

## After the first deploy

1. Add the deployment URL to Supabase → Authentication → URL Configuration:
   - **Site URL**: `https://<your-domain>`
   - **Redirect URLs**: add `https://<your-domain>/**`

   Without this, confirmation links in signup emails point at localhost and
   customers cannot finish signing up.

2. Check the three surfaces:
   - `/` — marketing site, floating support widget bottom-right
   - `/#/account` — customer portal
   - `/#/ops-console-7f3a` — operations console (merchant login)

3. Settings → Data source in the console should read "Supabase". If it says
   "This browser", the environment variables did not reach the build.

## Notes

- Preview deployments share the same Supabase project as production. They write
  to the same tables — worth remembering before testing destructive flows on a
  preview URL.
- The console chunk is code-split and only downloads when its hash is used, so
  a marketing visitor never fetches it.
