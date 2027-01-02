-- Artest AI usage ledger and private daily allowance.
-- Applied to the KiKi/Hrmnx Supabase project.

create table if not exists public.indesign_ai_usage (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null unique,
  usage_date date not null default (timezone('utc', now())::date),
  reserved_neurons integer not null default 0 check (reserved_neurons >= 0),
  actual_neurons numeric(12,4),
  status text not null default 'reserved' check (status in ('reserved','completed','failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists indesign_ai_usage_owner_date_idx on public.indesign_ai_usage(owner_id, usage_date);
alter table public.indesign_ai_usage enable row level security;
revoke all on public.indesign_ai_usage from anon, authenticated;
grant select on public.indesign_ai_usage to authenticated;
drop policy if exists "Artest owner can read own AI usage" on public.indesign_ai_usage;
create policy "Artest owner can read own AI usage" on public.indesign_ai_usage
for select to authenticated using (
  owner_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
      and lower(p.username) = 'cinnasugar' and p.is_staff = true
  )
);

create or replace function public.artest_ai_usage_status()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_used numeric(12,4); v_limit constant integer := 3000;
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id=v_uid and lower(p.username)='cinnasugar' and p.is_staff=true) then raise exception 'Not authorized'; end if;
  select coalesce(sum(case when status='reserved' then reserved_neurons when status='completed' then coalesce(actual_neurons,reserved_neurons) else 0 end),0)
  into v_used from public.indesign_ai_usage where owner_id=v_uid and usage_date=(timezone('utc',now())::date);
  return jsonb_build_object('daily_limit',v_limit,'used',round(v_used,4),'remaining',greatest(0,round(v_limit-v_used,4)),'date_utc',(timezone('utc',now())::date));
end; $$;

create or replace function public.artest_ai_usage_reserve(p_request_id uuid,p_estimated_neurons integer)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_used numeric(12,4); v_limit constant integer := 3000;
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id=v_uid and lower(p.username)='cinnasugar' and p.is_staff=true) then raise exception 'Not authorized'; end if;
  if p_estimated_neurons<1 or p_estimated_neurons>500 then raise exception 'Invalid estimate'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  select coalesce(sum(case when status='reserved' then reserved_neurons when status='completed' then coalesce(actual_neurons,reserved_neurons) else 0 end),0)
  into v_used from public.indesign_ai_usage where owner_id=v_uid and usage_date=(timezone('utc',now())::date);
  if v_used+p_estimated_neurons>v_limit then
    return jsonb_build_object('allowed',false,'daily_limit',v_limit,'used',round(v_used,4),'remaining',greatest(0,round(v_limit-v_used,4)));
  end if;
  insert into public.indesign_ai_usage(owner_id,request_id,usage_date,reserved_neurons,status)
  values(v_uid,p_request_id,timezone('utc',now())::date,p_estimated_neurons,'reserved') on conflict(request_id) do nothing;
  return jsonb_build_object('allowed',true,'daily_limit',v_limit,'used',round(v_used,4),'reserved',p_estimated_neurons,'remaining',greatest(0,round(v_limit-v_used-p_estimated_neurons,4)));
end; $$;

create or replace function public.artest_ai_usage_record(p_request_id uuid,p_actual_neurons numeric)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id=v_uid and lower(p.username)='cinnasugar' and p.is_staff=true) then raise exception 'Not authorized'; end if;
  if p_actual_neurons<0 or p_actual_neurons>10000 then raise exception 'Invalid usage'; end if;
  update public.indesign_ai_usage set actual_neurons=p_actual_neurons,status='completed',completed_at=now()
  where request_id=p_request_id and owner_id=v_uid and status='reserved';
  return found;
end; $$;

create or replace function public.artest_ai_usage_release(p_request_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id=v_uid and lower(p.username)='cinnasugar' and p.is_staff=true) then raise exception 'Not authorized'; end if;
  update public.indesign_ai_usage set status='failed',reserved_neurons=0,completed_at=now()
  where request_id=p_request_id and owner_id=v_uid and status='reserved';
  return found;
end; $$;

revoke all on function public.artest_ai_usage_status() from public,anon;
revoke all on function public.artest_ai_usage_reserve(uuid,integer) from public,anon;
revoke all on function public.artest_ai_usage_record(uuid,numeric) from public,anon;
revoke all on function public.artest_ai_usage_release(uuid) from public,anon;
grant execute on function public.artest_ai_usage_status() to authenticated;
grant execute on function public.artest_ai_usage_reserve(uuid,integer) to authenticated;
grant execute on function public.artest_ai_usage_record(uuid,numeric) to authenticated;
grant execute on function public.artest_ai_usage_release(uuid) to authenticated;
