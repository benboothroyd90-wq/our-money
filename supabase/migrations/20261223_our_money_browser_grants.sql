-- Our Money: minimum browser Data API grants
-- DRAFT ONLY: not applied to Supabase.
-- Existing RLS policies remain the row-level security boundary.

grant usage on schema public to authenticated;

-- No unauthenticated browser access to household data.
revoke all on table
  public.households,
  public.household_members,
  public.financial_records,
  public.household_settings,
  public.budget_categories
from anon;

-- Signed-in users can read household identity and membership.
grant select on table public.households, public.household_members to authenticated;

-- Household-scoped financial data; existing RLS policies restrict rows.
grant select, insert, update, delete
on table public.financial_records, public.budget_categories
to authenticated;

-- Settings are readable and editable by authenticated household members.
grant select, update on table public.household_settings to authenticated;

-- Helper used by RLS policies: allow signed-in users, not anon/PUBLIC.
revoke all on function public.is_our_money_member(uuid) from public;
revoke all on function public.is_our_money_member(uuid) from anon;
grant execute on function public.is_our_money_member(uuid) to authenticated;
