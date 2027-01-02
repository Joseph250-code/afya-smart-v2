-- Separate from patient invoices. Only the trusted backend may access these records.
create table if not exists public.hospital_subscription_payments (
 id uuid primary key default gen_random_uuid(),
 hospital_id uuid not null references public.hospitals(id) on delete restrict,
 plan text not null check (plan in ('clinic','professional','hospital')),
 amount_kes integer not null check ((plan='clinic' and amount_kes=5000) or (plan='professional' and amount_kes=10000) or (plan='hospital' and amount_kes=20000)),
 payment_reference text not null unique check (length(payment_reference) between 5 and 100),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 submitted_by uuid not null,
 created_at timestamptz not null default now(),
 reviewed_by uuid,
 reviewed_at timestamptz,
 starts_at timestamptz,
 ends_at timestamptz,
 check (status <> 'approved' or (starts_at is not null and ends_at > starts_at and reviewed_by is not null))
);
create index if not exists hospital_subscription_payments_hospital_idx on public.hospital_subscription_payments(hospital_id,created_at desc);
create unique index if not exists hospital_subscription_one_pending on public.hospital_subscription_payments(hospital_id) where status='pending';
alter table public.hospital_subscription_payments enable row level security;
revoke all on public.hospital_subscription_payments from public, anon, authenticated;
grant select, insert, update on public.hospital_subscription_payments to service_role;
-- Serialize review per hospital, preventing overlapping extensions and duplicate review.
create or replace function public.review_hospital_subscription(p_id uuid,p_actor uuid,p_decision text)
returns public.hospital_subscription_payments language plpgsql security invoker set search_path = public as $$
declare r public.hospital_subscription_payments; start_date timestamptz;
begin
 if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
 select * into r from public.hospital_subscription_payments where id=p_id;
 if not found then raise exception 'Payment not found'; end if;
 perform pg_advisory_xact_lock(hashtextextended(r.hospital_id::text,0));
 select * into r from public.hospital_subscription_payments where id=p_id for update;
 if r.status <> 'pending' then raise exception 'Payment already reviewed'; end if;
 if p_decision='approved' then
   select greatest(now(),coalesce(max(ends_at),now())) into start_date from public.hospital_subscription_payments where hospital_id=r.hospital_id and status='approved';
 end if;
 update public.hospital_subscription_payments set status=p_decision, reviewed_by=p_actor, reviewed_at=now(), starts_at=start_date, ends_at=case when p_decision='approved' then start_date+interval '1 month' else null end where id=p_id returning * into r;
 return r;
end; $$;
revoke all on function public.review_hospital_subscription(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.review_hospital_subscription(uuid,uuid,text) to service_role;
