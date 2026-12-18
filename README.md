# NextCheck

Helps Indian mothers who had gestational diabetes (high blood sugar in pregnancy) get their follow-up sugar test (OGTT) 6 weeks after the birth and then every year, with their clinic's care team able to see who is due or overdue.

Live: https://nextcheck-xi.vercel.app

## How it is built
- Plain HTML, CSS and JavaScript, no build step. English and Hindi (`js/i18n.js`).
- Supabase (Mumbai) for sign-in (Google or email) and data: `js/db.js`, schema in `supabase/schema.sql` with row-level security on every table.
- Deploys to Vercel automatically on every push to `main`.

## Tests
- `supabase/rls.test.mjs`: database access rules on an in-memory Postgres.
- `supabase/app.test.js`: every screen flow clicked through in jsdom.
- `supabase/qrscan.test.js`: discharge QR codes decode back to their sign-up links.

Not medical advice: NextCheck records what the doctor said and never interprets results.
