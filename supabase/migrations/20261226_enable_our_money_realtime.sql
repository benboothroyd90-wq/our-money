-- Our Money: enable Realtime for shared household data
-- DRAFT ONLY: do not apply until explicitly approved.
-- This adds only the three existing data tables to Supabase Realtime.
-- Existing table definitions, records, grants and RLS policies are not changed.

alter publication supabase_realtime add table
  public.financial_records,
  public.budget_categories,
  public.household_settings;
