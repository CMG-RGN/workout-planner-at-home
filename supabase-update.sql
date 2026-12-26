-- Lets each person move exercises in their own plan, on any weekday. Safe to run more than once.
drop policy if exists "change own plans" on public.plans;
create policy "change own plans" on public.plans for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter table public.session_logs drop constraint if exists session_logs_day_check;
alter table public.session_logs add constraint session_logs_day_check
  check (day in ('ust', 'alt', 'merkez', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'));
