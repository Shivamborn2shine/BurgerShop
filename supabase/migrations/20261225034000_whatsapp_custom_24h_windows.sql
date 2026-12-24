-- ============================================================================
-- The Hunger Hub × OneScan360 — Custom 24h-Window WhatsApp Messaging Foundation
-- Migration: 20261225034000_whatsapp_custom_24h_windows.sql
-- Status: LOCAL ONLY — Apply to staging first, then prod when approved.
-- Design: Minimal PII (SHA-256 mobile_hash + mobile_last4 ONLY; NO raw phone,
--         NO rendered message text), tenant-scoped via store_id + RLS.
-- ============================================================================

-- 1. Track open 24-hour Meta Customer Service Windows (opened when a guest messages first)
create table if not exists public.whatsapp_service_windows (
  store_id integer not null default 1 references public.store_settings (id) on delete cascade,
  mobile_hash text not null check (char_length(mobile_hash) = 64),
  mobile_last4 text not null default '' check (char_length(mobile_last4) <= 4),
  last_inbound_at timestamptz not null default now(),
  window_expires_at timestamptz not null,
  primary key (store_id, mobile_hash)
);

create index if not exists whatsapp_service_windows_store_exp_idx
  on public.whatsapp_service_windows (store_id, window_expires_at desc);

alter table public.whatsapp_service_windows enable row level security;
revoke all on public.whatsapp_service_windows from public, anon, authenticated;
grant select on public.whatsapp_service_windows to authenticated;

drop policy if exists "whatsapp_service_windows_staff_select" on public.whatsapp_service_windows;
create policy "whatsapp_service_windows_staff_select"
  on public.whatsapp_service_windows for select
  to authenticated
  using ((select private.is_staff_for_store(store_id)));

-- Service-role-only upsert called from /api/whatsapp/webhook on non-STOP inbound messages
create or replace function public.record_whatsapp_inbound_window(
  p_store_id integer,
  p_mobile_hash text,
  p_mobile_last4 text default '',
  p_inbound_at timestamptz default now()
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_at timestamptz := coalesce(p_inbound_at, now());
begin
  if p_store_id is null or char_length(coalesce(p_mobile_hash, '')) <> 64 then
    return false;
  end if;

  insert into public.whatsapp_service_windows (
    store_id,
    mobile_hash,
    mobile_last4,
    last_inbound_at,
    window_expires_at
  )
  values (
    p_store_id,
    lower(p_mobile_hash),
    left(coalesce(p_mobile_last4, ''), 4),
    v_at,
    v_at + interval '24 hours'
  )
  on conflict (store_id, mobile_hash) do update
  set
    mobile_last4 = case
      when excluded.mobile_last4 <> '' then excluded.mobile_last4
      else public.whatsapp_service_windows.mobile_last4
    end,
    last_inbound_at = greatest(public.whatsapp_service_windows.last_inbound_at, excluded.last_inbound_at),
    window_expires_at = greatest(public.whatsapp_service_windows.last_inbound_at, excluded.last_inbound_at) + interval '24 hours';

  return true;
end;
$$;

revoke all on function public.record_whatsapp_inbound_window(integer, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_whatsapp_inbound_window(integer, text, text, timestamptz) to service_role;

-- 2. Minimal-PII audit log for staff custom 24h-window API sends (NO raw phone, NO message text)
create table if not exists public.whatsapp_custom_sends (
  id uuid primary key default gen_random_uuid(),
  store_id integer not null default 1 references public.store_settings (id) on delete cascade,
  sent_by uuid references auth.users (id) on delete set null,
  mobile_hash text not null check (char_length(mobile_hash) = 64),
  mobile_last4 text not null default '' check (char_length(mobile_last4) <= 4),
  message_chars integer not null check (message_chars between 1 and 4096),
  status text not null check (status in ('sent', 'failed', 'ambiguous')),
  provider_message_id text,
  error_code text not null default '',
  error_summary text not null default '' check (char_length(error_summary) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_custom_sends_store_created_idx
  on public.whatsapp_custom_sends (store_id, created_at desc);

alter table public.whatsapp_custom_sends enable row level security;
revoke all on public.whatsapp_custom_sends from public, anon, authenticated;
grant select on public.whatsapp_custom_sends to authenticated;

drop policy if exists "whatsapp_custom_sends_staff_select" on public.whatsapp_custom_sends;
create policy "whatsapp_custom_sends_staff_select"
  on public.whatsapp_custom_sends for select
  to authenticated
  using ((select private.is_staff_for_store(store_id)));
