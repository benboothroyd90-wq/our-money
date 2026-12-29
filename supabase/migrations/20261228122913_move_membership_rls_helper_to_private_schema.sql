create or replace function private.is_our_money_member(target_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = target_household
      and hm.user_id = (select auth.uid())
  );
$function$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.is_our_money_member(uuid) from public, anon;
grant execute on function private.is_our_money_member(uuid) to authenticated;

alter policy "Members can add categories" on public.budget_categories
  with check (private.is_our_money_member(household_id));
alter policy "Members can delete categories" on public.budget_categories
  using (private.is_our_money_member(household_id));
alter policy "Members can update categories" on public.budget_categories
  using (private.is_our_money_member(household_id))
  with check (private.is_our_money_member(household_id));
alter policy "Members can view categories" on public.budget_categories
  using (private.is_our_money_member(household_id));

alter policy "Members can add financial records" on public.financial_records
  with check (private.is_our_money_member(household_id));
alter policy "Members can delete financial records" on public.financial_records
  using (private.is_our_money_member(household_id));
alter policy "Members can update financial records" on public.financial_records
  using (private.is_our_money_member(household_id))
  with check (private.is_our_money_member(household_id));
alter policy "Members can view financial records" on public.financial_records
  using (private.is_our_money_member(household_id));

alter policy "Members can view household membership" on public.household_members
  using (private.is_our_money_member(household_id));
alter policy "Members can update household settings" on public.household_settings
  using (private.is_our_money_member(household_id))
  with check (private.is_our_money_member(household_id));
alter policy "Members can view household settings" on public.household_settings
  using (private.is_our_money_member(household_id));
alter policy "Members can view their households" on public.households
  using (private.is_our_money_member(id));

revoke execute on function public.is_our_money_member(uuid) from public, anon, authenticated;
