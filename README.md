# Life OS

One dashboard for the apps that run my life. Next.js (App Router) with Supabase
for sign-in and storage. Each source is synced into Supabase and the dashboard
reads from there.

## Sources

| Source | Status |
| ------ | ------ |
| Notion | Pages and databases shared with the integration, synced on demand |

## Setup

1. Copy `.env.example` to `.env.local` and fill it in.
2. Apply `supabase/migrations/` to the Supabase project.
3. `pnpm install`, then `pnpm dev`.

### Notion

1. Create an internal integration at notion.so/profile/integrations and put its
   secret in `NOTION_TOKEN`.
2. In Notion, share the pages and databases you want with the integration
   (page menu → Connections).
3. Sign in and press **Sync now**.

Only the account in `OWNER_EMAIL` can run a sync.

## Accounts

Anyone can sign up at `/auth/sign-up`. Each account only ever sees its own
rows (row-level security), and only the `OWNER_EMAIL` account can run syncs, so
other accounts get an empty dashboard.

For confirmation emails to land on the deployed site, set Supabase
Authentication → URL Configuration: **Site URL** to the production URL, and add
`https://<production-domain>/**` (and `http://localhost:3000/**` for local
development) to **Redirect URLs**.
