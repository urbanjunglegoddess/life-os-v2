# Life OS V2

One responsive Next.js app with Supabase Auth and Postgres. Implementation tracker [#53](https://github.com/urbanjunglegoddess/life-os-v2/issues/53).

## Staging

1. Use Node 24 and pnpm 11. Run `pnpm install --frozen-lockfile`. Copy .env.example to .env.local and supply the Supabase URL and publishable key for a dedicated staging project. Set Auth site and confirmation URLs for the staging origin.
2. Check the remote migration ledger and take a tested backup before an upgrade ([recovery runbook](docs/ops/recovery.md), `pnpm rehearse:recovery`). The original 20261212 reset drops starter objects. Never replay it against a populated project. On a V2 database already at that version apply only the later additive migrations (20261221120807, 20261222130000). For a disposable empty Supabase instance initialize the original baseline first. Latest audit: [docs/ops/supabase-audit.md](docs/ops/supabase-audit.md).
3. Run `pnpm test`, `pnpm lint`, `pnpm build` and `pnpm dev`. Tests use embedded PostgreSQL with simulated Auth identities. Also test two real staging users, expiration, cross-device edits and recovery before release.
4. Verify new and existing accounts, recurring actions, weekly score, journal locking and CSV import. Roll back the app build first if needed. Retain the additive tables for recovery.

## Data boundaries

Each authenticated account owns one personal workspace. Writes go through save_life with revision checks and an operation ID. Refresh to see changes made on another device. A connection is required. The browser uses its local calendar. Browser notifications and background sync are not included.

Journal text uses a separate passphrase with Web Crypto PBKDF2 and AES-GCM. Keep it safe. Loss of this passphrase prevents recovery. Switching tabs discards unsaved journal drafts. Ordinary notes, imported records and the JSON export may contain private information. Protect exported files.

## Imports

Settings previews non-sensitive Notion Markdown and CSV ZIPs or individual Markdown and CSV files. Limit 10 MB, 12 MB unpacked, 500 records per batch. Raw fields are retained. Basic English task and project headings and exact project names map automatically. Review warnings, dates and titles. Source path plus ID or title is used for repeat detection. Renames can produce duplicates. Do not import private, mixed or ambiguous collections. Files, full relation graphs, formulas, cycle history and rollback need additional migration work. Export JSON is an archive, not a restore operation.

The former dashboard is at /archive. OWNER_EMAIL and NOTION_TOKEN are optional, server-only and used only for legacy metadata sync. Sync leaves prior rows intact. No production migration, external import or automated deployment is part of this branch.
