-- ============================================================================
-- The Hunger Hub × OneScan360 — Automatic Order-Status WhatsApp Foundation
-- Migration: 20261224094500_whatsapp_order_notifications.sql
-- Status: LOCAL ONLY — DO NOT apply to remote/live databases until approved.
-- Design: Disabled by default, transactional order-status only, minimal PII,
--         explicit unchecked opt-in separate from marketing_consent,
--         tenant-scoped via store_id, durable outbox with atomic claims.
-- ============================================================================

-- 1. Outlet switches on public.store_settings (ALL disabled by default)
alter table public.store_settings
  add column if not exists whatsapp_auto_enabled boolean not null default false,
  add column if not exists whatsapp_events jsonb not null default '{"received":false,"preparing":false,"ready":false,"completed":false,"cancelled":false}'::jsonb,
  add column if not exists whatsapp_daily_cap integer not null default 0,
  add column if not exists whatsapp_phone_number_id text not null default '';

create unique index if not exists store_settings_whatsapp_phone_number_id_uidx
  on public.store_settings (whatsapp_phone_number_id)
  where whatsapp_phone_number_id <> '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.store_settings'::regclass
      and conname = 'store_settings_whatsapp_daily_cap_check'
  ) then
    alter table public.store_settings
      add constraint store_settings_whatsapp_daily_cap_check
      check (whatsapp_daily_cap >= 0);
  end if;
end;
$$;

-- 2. Tenant anchor (store_id) on staff_users & orders + separate transactional consent
alter table public.staff_users
  add column if not exists store_id integer not null default 1 references public.store_settings (id);

alter table public.orders
  add column if not exists store_id integer not null default 1 references public.store_settings (id),
  add column if not exists whatsapp_updates_opt_in boolean not null default false,
  add column if not exists whatsapp_consent_at timestamptz,
  add column if not exists whatsapp_consent_source text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_whatsapp_consent_source_check'
  ) then
    alter table public.orders
      add constraint orders_whatsapp_consent_source_check
      check (whatsapp_consent_source in ('', 'qr_checkout', 'counter_pos'));
  end if;
end;
$$;

-- 3. Private helpers: tenant-scoped staff check & canonical mobile hash (minimal PII)
create or replace function private.is_staff_for_store(p_store_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_users su
    where su.user_id = (select auth.uid())
      and su.store_id = p_store_id
  );
$$;

revoke all on function private.is_staff_for_store(integer) from public, anon;
grant execute on function private.is_staff_for_store(integer) to authenticated, service_role;

create or replace function private.canonical_mobile_hash(p_mobile text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g');
  if char_length(v_digits) = 12 and left(v_digits, 2) = '91' then
    v_digits := substr(v_digits, 3);
  elsif char_length(v_digits) = 11 and left(v_digits, 1) = '0' then
    v_digits := substr(v_digits, 2);
  end if;

  if v_digits !~ '^[6-9][0-9]{9}$' then
    return '';
  end if;

  return encode(sha256(convert_to('91' || v_digits, 'UTF8')), 'hex');
end;
$$;

revoke all on function private.canonical_mobile_hash(text) from public, anon, authenticated;
grant execute on function private.canonical_mobile_hash(text) to service_role;

-- 4. Opt-out suppression table (hashed mobile only — no raw phone numbers)
create table if not exists public.whatsapp_opt_outs (
  store_id integer not null default 1 references public.store_settings (id) on delete cascade,
  mobile_hash text not null check (char_length(mobile_hash) = 64),
  mobile_last4 text not null default '' check (char_length(mobile_last4) <= 4),
  source text not null check (source in ('whatsapp_stop', 'staff', 'provider_opt_out')),
  opted_out_at timestamptz not null default now(),
  primary key (store_id, mobile_hash)
);

alter table public.whatsapp_opt_outs enable row level security;
revoke all on public.whatsapp_opt_outs from public, anon, authenticated;
grant select, insert, delete on public.whatsapp_opt_outs to authenticated;

drop policy if exists "whatsapp_opt_outs_staff_select" on public.whatsapp_opt_outs;
create policy "whatsapp_opt_outs_staff_select"
  on public.whatsapp_opt_outs for select
  to authenticated
  using ((select private.is_staff_for_store(store_id)));

drop policy if exists "whatsapp_opt_outs_staff_insert" on public.whatsapp_opt_outs;
create policy "whatsapp_opt_outs_staff_insert"
  on public.whatsapp_opt_outs for insert
  to authenticated
  with check ((select private.is_staff_for_store(store_id)));

drop policy if exists "whatsapp_opt_outs_staff_delete" on public.whatsapp_opt_outs;
create policy "whatsapp_opt_outs_staff_delete"
  on public.whatsapp_opt_outs for delete
  to authenticated
  using (
    exists (
      select 1
      from public.staff_users su
      where su.user_id = (select auth.uid())
        and su.store_id = whatsapp_opt_outs.store_id
        and su.role = 'admin'
    )
  );

-- 5. Durable outbox & delivery ledger (minimal PII — hashed mobile + last4 only)
create table if not exists public.whatsapp_notifications (
  id uuid primary key default gen_random_uuid(),
  store_id integer not null default 1 references public.store_settings (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  event_type text not null check (event_type in ('received', 'preparing', 'ready', 'completed', 'cancelled')),
  mobile_hash text not null default '',
  mobile_last4 text not null default '' check (char_length(mobile_last4) <= 4),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'delivered', 'read', 'failed', 'ambiguous', 'skipped')),
  outcome_certainty text not null default 'definite' check (outcome_certainty in ('definite', 'ambiguous')),
  provider text not null default 'meta_cloud',
  template_name text not null default '',
  provider_message_id text,
  claim_token uuid,
  claimed_at timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  next_retry_at timestamptz,
  skip_reason text not null default '',
  error_code text not null default '',
  error_summary text not null default '' check (char_length(error_summary) <= 240),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (order_id, event_type)
);

create index if not exists whatsapp_notifications_claim_idx
  on public.whatsapp_notifications (status, next_retry_at, created_at)
  where status in ('pending', 'failed');

create index if not exists whatsapp_notifications_store_order_idx
  on public.whatsapp_notifications (store_id, order_id, created_at desc);

create unique index if not exists whatsapp_notifications_provider_msg_uidx
  on public.whatsapp_notifications (provider_message_id)
  where provider_message_id is not null;

create index if not exists whatsapp_notifications_store_claimed_idx
  on public.whatsapp_notifications (store_id, claimed_at)
  where claimed_at is not null;

create index if not exists whatsapp_notifications_store_sent_idx
  on public.whatsapp_notifications (store_id, sent_at)
  where sent_at is not null;

alter table public.whatsapp_notifications enable row level security;
revoke all on public.whatsapp_notifications from public, anon, authenticated;
grant select on public.whatsapp_notifications to authenticated;

drop policy if exists "whatsapp_notifications_staff_select" on public.whatsapp_notifications;
create policy "whatsapp_notifications_staff_select"
  on public.whatsapp_notifications for select
  to authenticated
  using ((select private.is_staff_for_store(store_id)));

-- 6. Trigger covering ALL persisted order-status paths on public.orders:
--    place_order, place_counter_order, staff updateCounterOrder,
--    expire_stale_orders, inline place_order expiry, lazy get_order_status expiry.
--    NOTE: NEVER reads public.orders.marketing_consent!
create or replace function public.enqueue_order_whatsapp_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_auto_enabled boolean := false;
  v_events jsonb := '{}'::jsonb;
  v_event_enabled boolean := false;
  v_mobile_hash text := '';
  v_last4 text := '';
begin
  if TG_OP = 'UPDATE' and NEW.status is not distinct from OLD.status then
    return NEW;
  end if;

  if NEW.status not in ('received', 'preparing', 'ready', 'completed', 'cancelled') then
    return NEW;
  end if;

  -- Gate 1 & 2: Outlet master switch and per-event switch must BOTH be explicitly true
  select
    coalesce(s.whatsapp_auto_enabled, false),
    coalesce(s.whatsapp_events, '{}'::jsonb)
  into v_auto_enabled, v_events
  from public.store_settings s
  where s.id = NEW.store_id;

  if not v_auto_enabled then
    return NEW;
  end if;

  v_event_enabled := coalesce((v_events ->> NEW.status)::boolean, false);
  if not v_event_enabled then
    return NEW;
  end if;

  -- Gate 3: Separate transactional opt-in required (never use marketing_consent)
  if coalesce(NEW.whatsapp_updates_opt_in, false) is not true then
    return NEW;
  end if;

  -- Gate 4: Canonical valid Indian mobile required
  v_mobile_hash := private.canonical_mobile_hash(NEW.mobile);
  if v_mobile_hash = '' then
    return NEW;
  end if;

  v_last4 := right(regexp_replace(coalesce(NEW.mobile, ''), '\D', '', 'g'), 4);

  -- Gate 5: Respect opt-out suppression list
  if exists (
    select 1
    from public.whatsapp_opt_outs oo
    where oo.store_id = NEW.store_id
      and oo.mobile_hash = v_mobile_hash
  ) then
    return NEW;
  end if;

  insert into public.whatsapp_notifications (
    store_id,
    order_id,
    event_type,
    mobile_hash,
    mobile_last4,
    status,
    outcome_certainty,
    provider
  )
  values (
    NEW.store_id,
    NEW.id,
    NEW.status,
    v_mobile_hash,
    v_last4,
    'pending',
    'definite',
    'meta_cloud'
  )
  on conflict (order_id, event_type) do nothing;

  return NEW;
end;
$$;

revoke all on function public.enqueue_order_whatsapp_notification() from public, anon, authenticated;

drop trigger if exists trg_orders_enqueue_whatsapp on public.orders;
create trigger trg_orders_enqueue_whatsapp
  after insert or update of status on public.orders
  for each row
  execute function public.enqueue_order_whatsapp_notification();

-- 7. Service-role-only outbox claim, finalize, webhook status & opt-out RPCs
create or replace function public.claim_whatsapp_notifications(
  p_limit integer default 10,
  p_store_id integer default null
)
returns setof public.whatsapp_notifications
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 25));
begin
  return query
  with candidates as (
    select n.id
    from public.whatsapp_notifications n
    where (p_store_id is null or n.store_id = p_store_id)
      and (
        n.status = 'pending'
        or (
          n.status = 'failed'
          and n.outcome_certainty = 'definite'
          and n.attempts < n.max_attempts
          and n.next_retry_at is not null
          and n.next_retry_at <= now()
        )
      )
    order by n.created_at asc
    limit v_limit
    for update skip locked
  )
  update public.whatsapp_notifications n
  set
    status = 'sending',
    claim_token = gen_random_uuid(),
    claimed_at = now(),
    attempts = n.attempts + 1,
    updated_at = now()
  from candidates c
  where n.id = c.id
  returning n.*;
end;
$$;

revoke all on function public.claim_whatsapp_notifications(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_whatsapp_notifications(integer, integer) to service_role;

create or replace function public.complete_whatsapp_notification(
  p_id uuid,
  p_claim_token uuid,
  p_status text,
  p_outcome_certainty text default 'definite',
  p_template_name text default '',
  p_provider_message_id text default null,
  p_next_retry_at timestamptz default null,
  p_skip_reason text default '',
  p_error_code text default '',
  p_error_summary text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer := 0;
  v_certainty text := case when p_outcome_certainty = 'ambiguous' then 'ambiguous' else 'definite' end;
  v_next_retry timestamptz := case
    when p_status = 'failed' and v_certainty = 'definite' then p_next_retry_at
    else null
  end;
begin
  if p_status not in ('sent', 'failed', 'ambiguous', 'skipped') then
    raise exception 'INVALID_NOTIFICATION_STATUS';
  end if;

  update public.whatsapp_notifications
  set
    status = p_status,
    outcome_certainty = v_certainty,
    template_name = case when coalesce(p_template_name, '') <> '' then left(p_template_name, 120) else template_name end,
    provider_message_id = coalesce(nullif(trim(coalesce(p_provider_message_id, '')), ''), provider_message_id),
    next_retry_at = v_next_retry,
    skip_reason = left(coalesce(p_skip_reason, ''), 80),
    error_code = left(coalesce(p_error_code, ''), 64),
    error_summary = left(coalesce(p_error_summary, ''), 240),
    sent_at = case when p_status = 'sent' then coalesce(sent_at, now()) else sent_at end,
    updated_at = now()
  where id = p_id
    and claim_token = p_claim_token
    and status = 'sending';

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.complete_whatsapp_notification(uuid, uuid, text, text, text, text, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function public.complete_whatsapp_notification(uuid, uuid, text, text, text, text, timestamptz, text, text, text) to service_role;

drop function if exists public.record_whatsapp_webhook_status(text, text, text, text);
create or replace function public.record_whatsapp_webhook_status(
  p_provider_message_id text,
  p_status text,
  p_error_code text default '',
  p_error_summary text default '',
  p_store_id integer default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer := 0;
begin
  if coalesce(trim(p_provider_message_id), '') = '' then
    return false;
  end if;
  if p_status not in ('sent', 'delivered', 'read', 'failed') then
    return false;
  end if;

  update public.whatsapp_notifications n
  set
    status = case
      when p_status = 'read' then 'read'
      when p_status = 'delivered' and n.status <> 'read' then 'delivered'
      when p_status = 'sent' and n.status in ('pending', 'sending', 'ambiguous', 'failed') then 'sent'
      when p_status = 'failed' and n.status not in ('delivered', 'read') then 'failed'
      else n.status
    end,
    outcome_certainty = case
      when p_status in ('sent', 'delivered', 'read', 'failed') then 'definite'
      else n.outcome_certainty
    end,
    next_retry_at = null,
    sent_at = case
      when p_status in ('sent', 'delivered', 'read') then coalesce(n.sent_at, now())
      else n.sent_at
    end,
    delivered_at = case
      when p_status in ('delivered', 'read') then coalesce(n.delivered_at, now())
      else n.delivered_at
    end,
    read_at = case
      when p_status = 'read' then coalesce(n.read_at, now())
      else n.read_at
    end,
    error_code = case
      when p_status = 'failed' then left(coalesce(p_error_code, ''), 64)
      else n.error_code
    end,
    error_summary = case
      when p_status = 'failed' then left(coalesce(p_error_summary, ''), 240)
      else n.error_summary
    end,
    updated_at = now()
  where n.provider_message_id = trim(p_provider_message_id)
    and (p_store_id is null or n.store_id = p_store_id);

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.record_whatsapp_webhook_status(text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.record_whatsapp_webhook_status(text, text, text, text, integer) to service_role;

create or replace function public.resolve_store_by_whatsapp_phone_number_id(
  p_phone_number_id text
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.store_settings s
  where coalesce(trim(p_phone_number_id), '') <> ''
    and s.whatsapp_phone_number_id = trim(p_phone_number_id)
  limit 1;
$$;

revoke all on function public.resolve_store_by_whatsapp_phone_number_id(text) from public, anon, authenticated;
grant execute on function public.resolve_store_by_whatsapp_phone_number_id(text) to service_role;

create or replace function public.mark_stale_sending_ambiguous(
  p_older_than_minutes integer default 5
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_minutes integer := greatest(1, coalesce(p_older_than_minutes, 5));
begin
  update public.whatsapp_notifications
  set
    status = 'ambiguous',
    outcome_certainty = 'ambiguous',
    next_retry_at = null,
    error_code = 'WORKER_CRASHED_IN_FLIGHT',
    error_summary = 'Claimed send did not complete; marked ambiguous to prevent duplicate send.',
    updated_at = now()
  where status = 'sending'
    and claimed_at is not null
    and claimed_at <= now() - make_interval(mins => v_minutes);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_stale_sending_ambiguous(integer) from public, anon, authenticated;
grant execute on function public.mark_stale_sending_ambiguous(integer) to service_role;

create or replace function public.record_whatsapp_opt_out(
  p_store_id integer,
  p_mobile_hash text,
  p_mobile_last4 text default '',
  p_source text default 'whatsapp_stop'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source text := case
    when p_source in ('whatsapp_stop', 'staff', 'provider_opt_out') then p_source
    else 'whatsapp_stop'
  end;
begin
  if p_store_id is null or char_length(coalesce(p_mobile_hash, '')) <> 64 then
    return false;
  end if;

  insert into public.whatsapp_opt_outs (store_id, mobile_hash, mobile_last4, source, opted_out_at)
  values (p_store_id, lower(p_mobile_hash), left(coalesce(p_mobile_last4, ''), 4), v_source, now())
  on conflict (store_id, mobile_hash) do update
  set
    source = excluded.source,
    mobile_last4 = case when excluded.mobile_last4 <> '' then excluded.mobile_last4 else public.whatsapp_opt_outs.mobile_last4 end,
    opted_out_at = now();

  return true;
end;
$$;

revoke all on function public.record_whatsapp_opt_out(integer, text, text, text) from public, anon, authenticated;
grant execute on function public.record_whatsapp_opt_out(integer, text, text, text) to service_role;

-- 8. Expose whatsapp_updates_opt_in in private.build_order_json
create or replace function private.build_order_json(p_order_id uuid, p_mask_mobile boolean)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'token_no', o.token_no,
    'order_date', o.order_date,
    'customer_name', o.customer_name,
    'mobile', case when p_mask_mobile then null else o.mobile end,
    'mobile_masked', case when length(o.mobile) >= 4 then '••••••' || right(o.mobile, 4) else 'Walk-in' end,
    'order_type', o.order_type,
    'table_no', o.table_no,
    'note', o.note,
    'subtotal_paise', case when o.subtotal_paise > 0 then o.subtotal_paise else o.total_paise end,
    'discount_paise', o.discount_paise,
    'perk_label', o.perk_label,
    'total_paise', o.total_paise,
    'status', o.status,
    'payment_status', o.payment_status,
    'payment_method', o.payment_method,
    'payment_reference', o.payment_reference,
    'order_source', o.order_source,
    'marketing_consent', o.marketing_consent,
    'whatsapp_updates_opt_in', o.whatsapp_updates_opt_in,
    'review_code', o.review_code,
    'review_submitted_at', o.review_submitted_at,
    'review_verified', o.review_verified,
    'cancel_reason', o.cancel_reason,
    'accepted_at', o.accepted_at,
    'ready_at', o.ready_at,
    'completed_at', o.completed_at,
    'cancelled_at', o.cancelled_at,
    'expires_at', o.expires_at,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', oi.id,
          'menu_item_id', oi.menu_item_id,
          'name_snapshot', oi.name_snapshot,
          'variant_snapshot', oi.variant_snapshot,
          'unit_price_paise', oi.unit_price_paise,
          'qty', oi.qty
        )
        order by oi.name_snapshot, oi.variant_snapshot
      )
      from public.order_items oi
      where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  where o.id = p_order_id;
$$;

revoke all on function private.build_order_json(uuid, boolean) from public, anon, authenticated;

-- 9. Upgrade place_order RPC with explicit p_whatsapp_updates_opt_in (default false)
drop function if exists public.place_order(uuid, text, text, text, text, text, jsonb, text);
drop function if exists public.place_order(uuid, text, text, text, text, text, jsonb, text, boolean, boolean);
create or replace function public.place_order(
  p_idempotency_key uuid,
  p_customer_name text,
  p_mobile text,
  p_order_type text,
  p_table_no text,
  p_note text,
  p_items jsonb,
  p_ip_hash text default '',
  p_claim_perk boolean default false,
  p_marketing_consent boolean default false,
  p_whatsapp_updates_opt_in boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings public.store_settings%rowtype;
  v_existing_id uuid;
  v_today date;
  v_next_token integer;
  v_order_id uuid;
  v_subtotal_paise integer := 0;
  v_discount_paise integer := 0;
  v_perk_label text := '';
  v_total_paise integer := 0;
  v_active_count integer := 0;
  v_clean_name text;
  v_clean_mobile text;
  v_clean_table text;
  v_clean_note text;
  v_mob_key text;
  v_last_hit timestamptz;
  v_line jsonb;
  v_item_id text;
  v_qty integer;
  v_menu public.menu_items%rowtype;
  v_line_count integer := 0;
  v_wa_opt_in boolean := coalesce(p_whatsapp_updates_opt_in, false);
begin
  if p_idempotency_key is null then
    raise exception 'INVALID_INPUT: missing idempotency key';
  end if;

  select o.id into v_existing_id
  from public.orders o
  where o.idempotency_key = p_idempotency_key;

  if v_existing_id is not null then
    return private.build_order_json(v_existing_id, true);
  end if;

  select * into v_settings
  from public.store_settings s
  where s.id = 1;

  if coalesce(v_settings.ordering_enabled, true) = false then
    raise exception 'ORDERING_PAUSED';
  end if;

  v_clean_name := trim(coalesce(p_customer_name, ''));
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    raise exception 'INVALID_INPUT: invalid customer name';
  end if;

  v_clean_mobile := trim(coalesce(p_mobile, ''));
  if v_clean_mobile !~ '^[6-9][0-9]{9}$' then
    raise exception 'INVALID_INPUT: invalid mobile number';
  end if;

  if p_order_type not in ('dine_in', 'takeaway') then
    raise exception 'INVALID_INPUT: invalid order type';
  end if;

  v_clean_table := case
    when p_order_type = 'dine_in' then left(trim(coalesce(p_table_no, '')), 16)
    else ''
  end;
  v_clean_note := left(trim(coalesce(p_note, '')), 250);

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'INVALID_ITEMS: items must be an array';
  end if;

  v_line_count := jsonb_array_length(p_items);
  if v_line_count < 1 or v_line_count > 30 then
    raise exception 'INVALID_ITEMS: must have 1 to 30 items';
  end if;

  update public.orders
  set
    status = 'cancelled',
    cancel_reason = 'Auto-expired (not accepted within 15 min)',
    cancelled_at = now(),
    updated_at = now()
  where status = 'received'
    and expires_at <= now();

  if coalesce(trim(p_ip_hash), '') <> '' then
    select r.last_order_at into v_last_hit
    from public.order_rate_limits r
    where r.key = left(trim(p_ip_hash), 64);

    if v_last_hit is not null and v_last_hit > now() - interval '30 seconds' then
      raise exception 'RATE_LIMITED';
    end if;
  end if;

  v_mob_key := 'mob:' || v_clean_mobile;
  select r.last_order_at into v_last_hit
  from public.order_rate_limits r
  where r.key = v_mob_key;

  if v_last_hit is not null and v_last_hit > now() - interval '30 seconds' then
    raise exception 'RATE_LIMITED';
  end if;

  select count(*) into v_active_count
  from public.orders o
  where o.mobile = v_clean_mobile
    and o.status in ('received', 'preparing', 'ready');

  if v_active_count >= 3 then
    raise exception 'MAX_ACTIVE_ORDERS';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_item_id := trim(coalesce(v_line ->> 'menu_item_id', ''));
    begin
      v_qty := (v_line ->> 'qty')::integer;
    exception when others then
      raise exception 'INVALID_ITEMS: invalid quantity';
    end;

    if v_item_id = '' or v_qty is null or v_qty < 1 or v_qty > 20 then
      raise exception 'INVALID_ITEMS: invalid item or quantity';
    end if;

    select * into v_menu
    from public.menu_items m
    where m.id = v_item_id;

    if not found then
      raise exception 'INVALID_ITEMS: unknown menu item %', v_item_id;
    end if;

    if not v_menu.available then
      raise exception 'ITEM_UNAVAILABLE: %', v_menu.name;
    end if;

    v_subtotal_paise := v_subtotal_paise + (v_menu.price_paise * v_qty);
  end loop;

  if v_subtotal_paise <= 0 then
    raise exception 'INVALID_ITEMS: zero total';
  end if;

  if coalesce(p_claim_perk, false)
     and coalesce(v_settings.perk_enabled, false)
     and coalesce(v_settings.perk_discount_paise, 0) > 0
     and v_subtotal_paise >= coalesce(v_settings.perk_min_order_paise, 0) then
    v_discount_paise := least(v_settings.perk_discount_paise, v_subtotal_paise - 100);
    v_perk_label := 'Regulars Perk';
  end if;

  v_total_paise := v_subtotal_paise - v_discount_paise;

  v_today := (now() at time zone 'Asia/Kolkata')::date;
  perform pg_advisory_xact_lock(hashtext('hh_daily_token_' || v_today::text));

  select coalesce(max(o.token_no), 0) + 1 into v_next_token
  from public.orders o
  where o.order_date = v_today;

  insert into public.orders (
    store_id,
    token_no,
    order_date,
    customer_name,
    mobile,
    order_type,
    table_no,
    note,
    subtotal_paise,
    discount_paise,
    perk_label,
    total_paise,
    status,
    payment_status,
    payment_method,
    order_source,
    marketing_consent,
    whatsapp_updates_opt_in,
    whatsapp_consent_at,
    whatsapp_consent_source,
    idempotency_key,
    expires_at
  )
  values (
    1,
    v_next_token,
    v_today,
    v_clean_name,
    v_clean_mobile,
    p_order_type,
    v_clean_table,
    v_clean_note,
    v_subtotal_paise,
    v_discount_paise,
    v_perk_label,
    v_total_paise,
    'received',
    'unpaid',
    'pending',
    'qr',
    coalesce(p_marketing_consent, false),
    v_wa_opt_in,
    case when v_wa_opt_in then now() else null end,
    case when v_wa_opt_in then 'qr_checkout' else '' end,
    p_idempotency_key,
    now() + interval '15 minutes'
  )
  returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_item_id := trim(v_line ->> 'menu_item_id');
    v_qty := (v_line ->> 'qty')::integer;

    select * into v_menu
    from public.menu_items m
    where m.id = v_item_id;

    insert into public.order_items (
      order_id, menu_item_id, name_snapshot, variant_snapshot, unit_price_paise, qty
    )
    values (
      v_order_id, v_menu.id, v_menu.name, v_menu.variant_label, v_menu.price_paise, v_qty
    );
  end loop;

  if coalesce(trim(p_ip_hash), '') <> '' then
    insert into public.order_rate_limits (key, last_order_at)
    values (left(trim(p_ip_hash), 64), now())
    on conflict (key) do update set last_order_at = excluded.last_order_at;
  end if;

  insert into public.order_rate_limits (key, last_order_at)
  values (v_mob_key, now())
  on conflict (key) do update set last_order_at = excluded.last_order_at;

  return private.build_order_json(v_order_id, true);
end;
$$;

revoke all on function public.place_order(uuid, text, text, text, text, text, jsonb, text, boolean, boolean, boolean) from public;
grant execute on function public.place_order(uuid, text, text, text, text, text, jsonb, text, boolean, boolean, boolean) to anon, authenticated, service_role;

-- 10. Upgrade place_counter_order RPC with explicit p_whatsapp_updates_opt_in (default false)
drop function if exists public.place_counter_order(text, text, text, text, text, jsonb, text, text);
create or replace function public.place_counter_order(
  p_customer_name text,
  p_mobile text,
  p_order_type text,
  p_table_no text,
  p_note text,
  p_items jsonb,
  p_payment_method text default 'pending',
  p_payment_reference text default '',
  p_whatsapp_updates_opt_in boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date;
  v_next_token integer;
  v_order_id uuid;
  v_subtotal_paise integer := 0;
  v_clean_name text;
  v_clean_mobile text;
  v_clean_table text;
  v_clean_note text;
  v_pay_method text;
  v_pay_status text;
  v_line jsonb;
  v_item_id text;
  v_qty integer;
  v_menu public.menu_items%rowtype;
  v_wa_opt_in boolean;
  v_store_id integer := 1;
begin
  if current_user not in ('postgres', 'service_role') and not (select private.is_staff()) then
    raise exception 'UNAUTHORIZED';
  end if;

  if current_user not in ('postgres', 'service_role') then
    select coalesce(su.store_id, 1) into v_store_id
    from public.staff_users su
    where su.user_id = (select auth.uid())
    limit 1;
    v_store_id := coalesce(v_store_id, 1);
  end if;

  v_clean_name := coalesce(nullif(trim(p_customer_name), ''), 'Walk-in');
  v_clean_mobile := trim(coalesce(p_mobile, ''));
  if v_clean_mobile <> '' and v_clean_mobile !~ '^[6-9][0-9]{9}$' then
    raise exception 'INVALID_INPUT: invalid mobile number';
  end if;

  if p_order_type not in ('dine_in', 'takeaway') then
    raise exception 'INVALID_INPUT: invalid order type';
  end if;

  v_clean_table := case
    when p_order_type = 'dine_in' then left(trim(coalesce(p_table_no, '')), 16)
    else ''
  end;
  v_clean_note := left(trim(coalesce(p_note, '')), 250);

  v_pay_method := case when p_payment_method in ('cash', 'upi') then p_payment_method else 'pending' end;
  v_pay_status := case when v_pay_method in ('cash', 'upi') then 'paid' else 'unpaid' end;

  v_wa_opt_in := coalesce(p_whatsapp_updates_opt_in, false) and (v_clean_mobile ~ '^[6-9][0-9]{9}$');

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 then
    raise exception 'INVALID_ITEMS: items required';
  end if;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_item_id := trim(coalesce(v_line ->> 'menu_item_id', ''));
    v_qty := (v_line ->> 'qty')::integer;
    select * into v_menu from public.menu_items m where m.id = v_item_id;
    if not found or v_qty is null or v_qty < 1 or v_qty > 20 then
      raise exception 'INVALID_ITEMS: invalid item';
    end if;
    v_subtotal_paise := v_subtotal_paise + (v_menu.price_paise * v_qty);
  end loop;

  v_today := (now() at time zone 'Asia/Kolkata')::date;
  perform pg_advisory_xact_lock(hashtext('hh_daily_token_' || v_today::text));

  select coalesce(max(o.token_no), 0) + 1 into v_next_token
  from public.orders o
  where o.order_date = v_today;

  insert into public.orders (
    store_id,
    token_no, order_date, customer_name, mobile, order_type, table_no, note,
    subtotal_paise, discount_paise, perk_label, total_paise,
    status, payment_status, payment_method, payment_reference,
    order_source, marketing_consent,
    whatsapp_updates_opt_in, whatsapp_consent_at, whatsapp_consent_source,
    idempotency_key,
    accepted_at, expires_at
  )
  values (
    v_store_id,
    v_next_token, v_today, v_clean_name, v_clean_mobile, p_order_type, v_clean_table, v_clean_note,
    v_subtotal_paise, 0, '', v_subtotal_paise,
    'preparing', v_pay_status, v_pay_method, left(trim(coalesce(p_payment_reference, '')), 60),
    'counter', false,
    v_wa_opt_in,
    case when v_wa_opt_in then now() else null end,
    case when v_wa_opt_in then 'counter_pos' else '' end,
    gen_random_uuid(),
    now(), now() + interval '15 minutes'
  )
  returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_item_id := trim(v_line ->> 'menu_item_id');
    v_qty := (v_line ->> 'qty')::integer;
    select * into v_menu from public.menu_items m where m.id = v_item_id;
    insert into public.order_items (
      order_id, menu_item_id, name_snapshot, variant_snapshot, unit_price_paise, qty
    )
    values (
      v_order_id, v_menu.id, v_menu.name, v_menu.variant_label, v_menu.price_paise, v_qty
    );
  end loop;

  return private.build_order_json(v_order_id, false);
end;
$$;

revoke all on function public.place_counter_order(text, text, text, text, text, jsonb, text, text, boolean) from public, anon;
grant execute on function public.place_counter_order(text, text, text, text, text, jsonb, text, text, boolean) to authenticated, service_role;
