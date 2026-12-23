# Our Money Supabase integration plan

## Safety boundary
- Source snapshot: `main` at `0625e0d729eae5df17bb035f0423efe3e5cf9c70`.
- This branch is isolated: `supabase-integration-prep`.
- Do not merge to main or alter `index.html` until the user explicitly approves after preview testing.
- Existing browser IndexedDB database remains `our-money-db`; never clear it during migration.

## Data mapping proposal
Use one `financial_records` row per app item, not one whole-household JSON overwrite. This avoids one user silently overwriting another user's simultaneous edits.

| App collection | `record_type` | Main fields |
|---|---|---|
| transactions | transaction | title=description; amount; owner; category; effective_date; details holds vendor/account/type |
| bills | bill | title=name; amount; owner; frequency; due_date; details holds endDate and original date |
| incomes | income | title=name; amount; owner; frequency; effective_date; details holds firstDate |
| oneoffs | oneoff | title=name; amount; owner; effective_date; details holds paid |
| debts | debt | title=name; amount=balance; owner; details holds APR/minimum/planned/promo fields |
| goals | goal | title=name; amount=target; details holds current/date/monthly |

Categories map to `budget_categories`. Personal allowances map to `household_settings`. `household_settings.app_state` is not the preferred write path for live collaboration because replacing a whole JSON document can cause lost updates.

## Sync approach
- Authenticate each user with Supabase Auth.
- Resolve household membership using the signed-in user's auth UID.
- Fetch the household's financial records and categories.
- Upsert/delete individual rows by stable UUID.
- Subscribe to Realtime changes for the household and refresh affected data.
- Keep local IndexedDB as a cache/offline backup, not as an independent competing source of truth once cloud mode is enabled.
- Handle offline edits explicitly; do not silently overwrite newer server data.
- Show clear saving/saved/offline/conflict status.

## Security requirements
- RLS stays enabled on all exposed tables.
- Grant only the required SQL privileges to `authenticated`; revoke browser table access from `anon`.
- Existing `is_our_money_member(uuid)` is SECURITY DEFINER with empty search_path and checks `auth.uid()` against household_members. Keep its policy behavior; restrict EXECUTE to authenticated.
- Verify every policy and test that a non-member cannot read or write household rows.
- Realtime publication currently does not list these public tables; add only the required tables after reviewing RLS and testing.

## Outstanding verification
- Confirm the new grants with real authenticated sessions.
- Confirm Ben and Poppy can both read/write only the Our Money household.
- Confirm concurrent edits do not get lost.
- Confirm Realtime updates on two devices.
- Confirm recovery/reset link works and Poppy's email is confirmed.
- Confirm import/export and local backup still work.
- Do not import any personal backup data until the user approves and a backup is preserved.
