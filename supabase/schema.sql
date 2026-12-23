-- ============================================================================
-- The Hunger Hub × OneScan360 — Ordering, Token, Perk, CRM & Counter Schema
-- Target: Supabase Postgres (Free Tier) — Safe to re-run (idempotent v2)
-- Paste into: Supabase Dashboard → SQL Editor → Run
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Non-exposed private schema for staff authorization helper
create schema if not exists private;
revoke all on schema private from public, anon;

-- 2. Tables in public (all with RLS + explicit GRANTs for 2026 Supabase defaults)

create table if not exists public.menu_items (
  id text primary key,
  dish_id text not null,
  name text not null,
  category text not null,
  variant_label text not null default 'Regular',
  price_paise integer not null check (price_paise > 0),
  available boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  ordering_enabled boolean not null default true,
  pause_message text not null default '',
  whatsapp_number text not null default '',
  perk_enabled boolean not null default true,
  perk_discount_paise integer not null default 1000,
  perk_min_order_paise integer not null default 8000,
  perk_headline text not null default 'Good food deserves loud love — claim ₹10 off & share your honest bite while we cook!',
  opening_hours text not null default '',
  updated_at timestamptz not null default now()
);

-- Upgrade existing store_settings tables idempotently
alter table public.store_settings
  add column if not exists perk_enabled boolean not null default true,
  add column if not exists perk_discount_paise integer not null default 1000,
  add column if not exists perk_min_order_paise integer not null default 8000,
  add column if not exists perk_headline text not null default 'Good food deserves loud love — claim ₹10 off & share your honest bite while we cook!',
  add column if not exists opening_hours text not null default '';

insert into public.store_settings (id, ordering_enabled, pause_message, whatsapp_number)
values (1, true, '', '')
on conflict (id) do nothing;

create table if not exists public.staff_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Counter Staff',
  role text not null default 'counter' check (role in ('counter', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  token_no integer not null check (token_no > 0),
  order_date date not null,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 80),
  mobile text not null default '',
  order_type text not null check (order_type in ('dine_in', 'takeaway')),
  table_no text not null default '',
  note text not null default '' check (char_length(note) <= 250),
  subtotal_paise integer not null default 0,
  discount_paise integer not null default 0,
  perk_label text not null default '',
  total_paise integer not null check (total_paise > 0),
  status text not null default 'received' check (status in ('received', 'preparing', 'ready', 'completed', 'cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  payment_method text not null default 'pending' check (payment_method in ('pending', 'cash', 'upi')),
  payment_reference text not null default '',
  order_source text not null default 'qr' check (order_source in ('qr', 'counter')),
  marketing_consent boolean not null default false,
  review_code text not null default '',
  review_submitted_at timestamptz,
  review_verified boolean not null default false,
  cancel_reason text not null default '',
  idempotency_key uuid not null unique,
  accepted_at timestamptz,
  ready_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_date, token_no)
);

-- Upgrade existing orders tables idempotently
alter table public.orders
  add column if not exists subtotal_paise integer not null default 0,
  add column if not exists discount_paise integer not null default 0,
  add column if not exists perk_label text not null default '',
  add column if not exists payment_method text not null default 'pending',
  add column if not exists payment_reference text not null default '',
  add column if not exists order_source text not null default 'qr',
  add column if not exists marketing_consent boolean not null default false,
  add column if not exists review_code text not null default '',
  add column if not exists review_submitted_at timestamptz,
  add column if not exists review_verified boolean not null default false;

-- Replace legacy mobile check so walk-in counter orders can leave mobile blank
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_mobile_check'
  ) then
    alter table public.orders drop constraint orders_mobile_check;
  end if;
  alter table public.orders
    add constraint orders_mobile_check
    check (order_source = 'counter' or mobile ~ '^[6-9][0-9]{9}$');
exception when duplicate_object then null;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_payment_method_check'
  ) then
    alter table public.orders
      add constraint orders_payment_method_check
      check (payment_method in ('pending', 'cash', 'upi'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.orders'::regclass
      and conname = 'orders_order_source_check'
  ) then
    alter table public.orders
      add constraint orders_order_source_check
      check (order_source in ('qr', 'counter'));
  end if;
end;
$$;

update public.orders set subtotal_paise = total_paise where subtotal_paise = 0;

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id text not null references public.menu_items (id),
  name_snapshot text not null,
  variant_snapshot text not null,
  unit_price_paise integer not null check (unit_price_paise > 0),
  qty integer not null check (qty between 1 and 20)
);

create table if not exists public.order_rate_limits (
  key text primary key,
  last_order_at timestamptz not null
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  categories text[] not null default '{}',
  score integer check (score is null or score between 1 and 5),
  message text not null default '' check (char_length(message) <= 1000),
  lang text not null default 'en',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- Indexes for fast lookups & RLS performance
create index if not exists orders_date_status_idx
  on public.orders (order_date desc, status, created_at desc);

create index if not exists orders_mobile_active_idx
  on public.orders (mobile)
  where status in ('received', 'preparing', 'ready') and mobile <> '';

create index if not exists orders_expires_idx
  on public.orders (expires_at)
  where status = 'received';

create index if not exists order_items_order_id_idx
  on public.order_items (order_id);

create index if not exists order_items_menu_item_id_idx
  on public.order_items (menu_item_id);

create index if not exists feedback_created_idx
  on public.feedback (resolved, created_at desc);

-- 3. Staff helper (defined after public.staff_users exists)
create or replace function private.is_staff()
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
  );
$$;

grant usage on schema private to authenticated;
revoke all on function private.is_staff() from public, anon;
grant execute on function private.is_staff() to authenticated, service_role;

-- 4. Enable Row Level Security on every table
alter table public.menu_items enable row level security;
alter table public.store_settings enable row level security;
alter table public.staff_users enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_rate_limits enable row level security;
alter table public.feedback enable row level security;

-- Explicit table grants (2026 Supabase safe defaults)
revoke all on public.menu_items from public, anon, authenticated;
revoke all on public.store_settings from public, anon, authenticated;
revoke all on public.staff_users from public, anon, authenticated;
revoke all on public.orders from public, anon, authenticated;
revoke all on public.order_items from public, anon, authenticated;
revoke all on public.order_rate_limits from public, anon, authenticated;
revoke all on public.feedback from public, anon, authenticated;

grant select on public.menu_items to anon, authenticated;
grant insert, update on public.menu_items to authenticated;

grant select on public.store_settings to anon, authenticated;
grant update on public.store_settings to authenticated;

grant select on public.staff_users to authenticated;

-- No anon table access on orders, order_items, or feedback
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select, update on public.feedback to authenticated;

-- 5. RLS policies (drop + recreate for idempotency)

drop policy if exists "menu_items_public_read" on public.menu_items;
create policy "menu_items_public_read"
  on public.menu_items for select
  to anon, authenticated
  using (true);

drop policy if exists "menu_items_staff_insert" on public.menu_items;
create policy "menu_items_staff_insert"
  on public.menu_items for insert
  to authenticated
  with check ((select private.is_staff()));

drop policy if exists "menu_items_staff_update" on public.menu_items;
create policy "menu_items_staff_update"
  on public.menu_items for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

drop policy if exists "store_settings_public_read" on public.store_settings;
create policy "store_settings_public_read"
  on public.store_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "store_settings_staff_update" on public.store_settings;
create policy "store_settings_staff_update"
  on public.store_settings for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

drop policy if exists "staff_users_self_read" on public.staff_users;
create policy "staff_users_self_read"
  on public.staff_users for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "orders_staff_select" on public.orders;
create policy "orders_staff_select"
  on public.orders for select
  to authenticated
  using ((select private.is_staff()));

drop policy if exists "orders_staff_update" on public.orders;
create policy "orders_staff_update"
  on public.orders for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

drop policy if exists "order_items_staff_select" on public.order_items;
create policy "order_items_staff_select"
  on public.order_items for select
  to authenticated
  using ((select private.is_staff()));

drop policy if exists "feedback_staff_select" on public.feedback;
create policy "feedback_staff_select"
  on public.feedback for select
  to authenticated
  using ((select private.is_staff()));

drop policy if exists "feedback_staff_update" on public.feedback;
create policy "feedback_staff_update"
  on public.feedback for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- 6. Internal JSON helper (no public access)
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

-- 7. Expire unaccepted orders older than 15 minutes
create or replace function public.expire_stale_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
begin
  if current_user not in ('postgres', 'service_role') and not (select private.is_staff()) then
    raise exception 'UNAUTHORIZED';
  end if;

  update public.orders
  set
    status = 'cancelled',
    cancel_reason = 'Auto-expired (not accepted within 15 min)',
    cancelled_at = now(),
    updated_at = now()
  where status = 'received'
    and expires_at <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_stale_orders() from public, anon;
grant execute on function public.expire_stale_orders() to authenticated, service_role;

-- 8. Place customer QR order RPC (server-side prices + perk + advisory lock token)
--    Callable ONLY by service_role (via /api/orders).
drop function if exists public.place_order(uuid, text, text, text, text, text, jsonb, text);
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
  p_marketing_consent boolean default false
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

  -- 30s rate limit by device/IP key AND by mobile number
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

  -- Server-side perk discount verification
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
    idempotency_key,
    expires_at
  )
  values (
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

revoke all on function public.place_order(uuid, text, text, text, text, text, jsonb, text, boolean, boolean) from public;
grant execute on function public.place_order(uuid, text, text, text, text, text, jsonb, text, boolean, boolean) to anon, authenticated, service_role;

-- 8b. Public private-feedback submit RPC (works directly even without /api/feedback)
create or replace function public.submit_feedback(
  p_categories text[] default '{}',
  p_score integer default null,
  p_message text default '',
  p_lang text default 'en'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cats text[];
  v_score integer;
  v_msg text;
  v_lang text;
begin
  v_cats := coalesce(p_categories[1:10], '{}'::text[]);
  v_score := case when p_score is not null and p_score between 1 and 5 then p_score else null end;
  v_msg := left(trim(coalesce(p_message, '')), 1000);
  v_lang := case when p_lang in ('hi', 'hinglish') then p_lang else 'en' end;

  if coalesce(array_length(v_cats, 1), 0) = 0 and v_score is null and char_length(v_msg) < 3 then
    raise exception 'EMPTY_FEEDBACK';
  end if;

  insert into public.feedback (categories, score, message, lang, resolved)
  values (v_cats, v_score, v_msg, v_lang, false);

  return true;
end;
$$;

revoke all on function public.submit_feedback(text[], integer, text, text) from public;
grant execute on function public.submit_feedback(text[], integer, text, text) to anon, authenticated, service_role;

-- 9. Place walk-in / phone order RPC (staff only, bypasses IP/mobile limits)
create or replace function public.place_counter_order(
  p_customer_name text,
  p_mobile text,
  p_order_type text,
  p_table_no text,
  p_note text,
  p_items jsonb,
  p_payment_method text default 'pending',
  p_payment_reference text default ''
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
begin
  if current_user not in ('postgres', 'service_role') and not (select private.is_staff()) then
    raise exception 'UNAUTHORIZED';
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
    token_no, order_date, customer_name, mobile, order_type, table_no, note,
    subtotal_paise, discount_paise, perk_label, total_paise,
    status, payment_status, payment_method, payment_reference,
    order_source, marketing_consent, idempotency_key,
    accepted_at, expires_at
  )
  values (
    v_next_token, v_today, v_clean_name, v_clean_mobile, p_order_type, v_clean_table, v_clean_note,
    v_subtotal_paise, 0, '', v_subtotal_paise,
    'preparing', v_pay_status, v_pay_method, left(trim(coalesce(p_payment_reference, '')), 60),
    'counter', false, gen_random_uuid(),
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

revoke all on function public.place_counter_order(text, text, text, text, text, jsonb, text, text) from public, anon;
grant execute on function public.place_counter_order(text, text, text, text, text, jsonb, text, text) to authenticated, service_role;

-- 10. Public read of a SINGLE order by its unguessable UUID (mobile masked)
create or replace function public.get_order_status(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_order_id is null then
    return null;
  end if;

  update public.orders
  set
    status = 'cancelled',
    cancel_reason = 'Auto-expired (not accepted within 15 min)',
    cancelled_at = now(),
    updated_at = now()
  where id = p_order_id
    and status = 'received'
    and expires_at <= now();

  return private.build_order_json(p_order_id, true);
end;
$$;

revoke all on function public.get_order_status(uuid) from public;
grant execute on function public.get_order_status(uuid) to anon, authenticated, service_role;

-- 10b. Mark review submitted for a specific order UUID & issue REV-XXXX counter verification code
create or replace function public.mark_order_review_submitted(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if p_order_id is null then
    return null;
  end if;

  select o.review_code into v_code
  from public.orders o
  where o.id = p_order_id;

  if not found then
    return null;
  end if;

  if coalesce(v_code, '') = '' then
    v_code := 'REV-' || upper(substr(md5(p_order_id::text || clock_timestamp()::text), 1, 4));
    update public.orders
    set
      review_code = v_code,
      review_submitted_at = now(),
      updated_at = now()
    where id = p_order_id;
  end if;

  return private.build_order_json(p_order_id, true);
end;
$$;

revoke all on function public.mark_order_review_submitted(uuid) from public;
grant execute on function public.mark_order_review_submitted(uuid) to anon, authenticated, service_role;

-- 11. Idempotently add tables to Supabase Realtime publication
do $$
declare
  v_table text;
begin
  foreach v_table in array array['orders', 'menu_items', 'store_settings', 'feedback'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
