/**
 * Durable outbox dispatcher for transactional order-status WhatsApp updates.
 * Rechecks every consent, opt-out, switch, status & cap gate right before dispatch.
 * Never retries ambiguous provider outcomes automatically.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildOrderStatusTemplate,
  buildOrderStatusText,
  computeRetryDelayMs,
  evaluatePreDispatchEligibility,
  hashCanonicalMobile,
  istDayStartIso,
} from './whatsappCore.js';
import type {
  CompleteNotificationInput,
  OrderNotificationSnapshot,
  OutboxNotificationRow,
  ProviderSendResult,
  StoreWhatsAppSettings,
  WhatsAppDispatchMode,
  WhatsAppDispatchStore,
  WhatsAppEventType,
  WhatsAppProviderAdapter,
} from './whatsappTypes.js';

export interface DispatchRunSummary {
  status: 'ok' | 'disabled';
  claimed: number;
  sent: number;
  skipped: number;
  retryScheduled: number;
  failed: number;
  ambiguous: number;
}

export async function runWhatsAppDispatch(options: {
  envAutoEnabled: boolean;
  store: WhatsAppDispatchStore;
  adapter: WhatsAppProviderAdapter;
  limit?: number;
  storeId?: number;
  languageCode?: string;
  templateNames?: Partial<Record<WhatsAppEventType, string>>;
  includeOrderUrlButton?: boolean;
  dispatchMode?: WhatsAppDispatchMode;
  now?: Date;
}): Promise<DispatchRunSummary> {
  const dispatchMode: WhatsAppDispatchMode =
    options.dispatchMode === 'text_24h' ? 'text_24h' : 'template';
  if (!options.envAutoEnabled) {
    return {
      status: 'disabled',
      claimed: 0,
      sent: 0,
      skipped: 0,
      retryScheduled: 0,
      failed: 0,
      ambiguous: 0,
    };
  }

  const now = options.now ?? new Date();
  const limit = Math.max(1, Math.min(25, Math.floor(options.limit ?? 10)));
  const batch = await options.store.claimBatch(limit, options.storeId);

  const summary: DispatchRunSummary = {
    status: 'ok',
    claimed: batch.length,
    sent: 0,
    skipped: 0,
    retryScheduled: 0,
    failed: 0,
    ambiguous: 0,
  };

  const batchAttemptedByStore = new Map<number, number>();

  for (const row of batch) {
    const settings = await options.store.getStoreSettings(row.store_id);
    const order = await options.store.getOrderSnapshot(row.order_id, row.store_id);
    const freshHash = order ? hashCanonicalMobile(order.mobile) : '';
    const optedOutByRowHash =
      row.mobile_hash.length === 64
        ? await options.store.isOptedOut(row.store_id, row.mobile_hash)
        : false;
    const optedOutByFreshHash =
      !optedOutByRowHash && freshHash.length === 64 && freshHash !== row.mobile_hash
        ? await options.store.isOptedOut(row.store_id, freshHash)
        : false;
    const isOptedOut = optedOutByRowHash || optedOutByFreshHash;
    const cap = Number(settings?.whatsapp_daily_cap) || 0;
    const sentTodayCount =
      cap > 0
        ? (await options.store.getSentTodayCount(row.store_id, now)) +
          (batchAttemptedByStore.get(row.store_id) ?? 0)
        : 0;

    const eligibility = evaluatePreDispatchEligibility({
      envAutoEnabled: options.envAutoEnabled,
      settings,
      order,
      eventType: row.event_type,
      isOptedOut,
      sentTodayCount,
    });

    if (!eligibility.eligible) {
      await options.store.complete(row.id, row.claim_token, {
        status: 'skipped',
        outcomeCertainty: 'definite',
        skipReason: eligibility.skipReason,
      });
      summary.skipped++;
      continue;
    }

    let templateLabel: string;
    let result: ProviderSendResult;

    if (dispatchMode === 'text_24h') {
      templateLabel = 'text_24h';
      const text = buildOrderStatusText(row.event_type, order!);
      result = options.adapter.sendText
        ? await options.adapter.sendText(eligibility.e164Mobile, text)
        : {
            kind: 'permanent_failure',
            errorCode: 'TEXT_NOT_SUPPORTED',
            errorSummary: 'Configured WhatsApp adapter does not support 24h free-form text.',
          };
    } else {
      const template = buildOrderStatusTemplate(row.event_type, order!, {
        languageCode: options.languageCode,
        templateNames: options.templateNames,
        includeOrderUrlButton: options.includeOrderUrlButton,
      });
      templateLabel = template.name;
      result = await options.adapter.sendTemplate(eligibility.e164Mobile, template);
    }

    if (result.kind === 'sent') {
      batchAttemptedByStore.set(
        row.store_id,
        (batchAttemptedByStore.get(row.store_id) ?? 0) + 1
      );
      await options.store.complete(row.id, row.claim_token, {
        status: 'sent',
        outcomeCertainty: 'definite',
        templateName: templateLabel,
        providerMessageId: result.providerMessageId,
      });
      summary.sent++;
      continue;
    }

    if (result.kind === 'retryable_failure') {
      const canRetry = row.attempts < row.max_attempts;
      const nextRetryAt = canRetry
        ? new Date(now.getTime() + computeRetryDelayMs(row.attempts)).toISOString()
        : null;
      await options.store.complete(row.id, row.claim_token, {
        status: 'failed',
        outcomeCertainty: 'definite',
        templateName: templateLabel,
        nextRetryAt,
        errorCode: result.errorCode,
        errorSummary: result.errorSummary,
      });
      if (canRetry) summary.retryScheduled++;
      else summary.failed++;
      continue;
    }

    if (result.kind === 'ambiguous_outcome') {
      batchAttemptedByStore.set(
        row.store_id,
        (batchAttemptedByStore.get(row.store_id) ?? 0) + 1
      );
      await options.store.complete(row.id, row.claim_token, {
        status: 'ambiguous',
        outcomeCertainty: 'ambiguous',
        templateName: templateLabel,
        nextRetryAt: null,
        errorCode: result.errorCode,
        errorSummary: result.errorSummary,
      });
      summary.ambiguous++;
      continue;
    }

    await options.store.complete(row.id, row.claim_token, {
      status: 'failed',
      outcomeCertainty: 'definite',
      templateName: templateLabel,
      nextRetryAt: null,
      errorCode: result.errorCode,
      errorSummary: result.errorSummary,
    });
    summary.failed++;
  }

  return summary;
}

export function createSupabaseDispatchStore(
  supabase: SupabaseClient
): WhatsAppDispatchStore {
  return {
    async claimBatch(limit: number, storeId?: number): Promise<OutboxNotificationRow[]> {
      const { data, error } = await supabase.rpc('claim_whatsapp_notifications', {
        p_limit: limit,
        p_store_id: storeId ?? null,
      });
      if (error || !Array.isArray(data)) return [];
      return data as OutboxNotificationRow[];
    },

    async getStoreSettings(storeId: number): Promise<StoreWhatsAppSettings | null> {
      const { data, error } = await supabase
        .from('store_settings')
        .select('id, whatsapp_auto_enabled, whatsapp_events, whatsapp_daily_cap')
        .eq('id', storeId)
        .maybeSingle();
      if (error || !data) return null;
      return data as StoreWhatsAppSettings;
    },

    async getOrderSnapshot(
      orderId: string,
      storeId: number
    ): Promise<OrderNotificationSnapshot | null> {
      const { data, error } = await supabase
        .from('orders')
        .select(
          'id, store_id, token_no, status, customer_name, mobile, order_type, table_no, total_paise, cancel_reason, whatsapp_updates_opt_in'
        )
        .eq('id', orderId)
        .eq('store_id', storeId)
        .maybeSingle();
      if (error || !data) return null;
      return data as OrderNotificationSnapshot;
    },

    async isOptedOut(storeId: number, mobileHash: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('whatsapp_opt_outs')
        .select('mobile_hash')
        .eq('store_id', storeId)
        .eq('mobile_hash', mobileHash)
        .maybeSingle();
      if (error) {
        // Fail closed on opt-out lookup error to avoid sending to someone who opted out.
        return true;
      }
      return Boolean(data);
    },

    async getSentTodayCount(storeId: number, now: Date): Promise<number> {
      const dayStart = istDayStartIso(now);
      const { count, error } = await supabase
        .from('whatsapp_notifications')
        .select('id', { count: 'exact', head: true })
        .eq('store_id', storeId)
        .in('status', ['sending', 'sent', 'delivered', 'read', 'ambiguous'])
        .gte('claimed_at', dayStart);
      if (error) {
        // Fail closed on cap query error.
        return Number.MAX_SAFE_INTEGER;
      }
      return count ?? 0;
    },

    async complete(
      id: string,
      claimToken: string,
      input: CompleteNotificationInput
    ): Promise<boolean> {
      const { data, error } = await supabase.rpc('complete_whatsapp_notification', {
        p_id: id,
        p_claim_token: claimToken,
        p_status: input.status,
        p_outcome_certainty: input.outcomeCertainty,
        p_template_name: input.templateName ?? '',
        p_provider_message_id: input.providerMessageId ?? null,
        p_next_retry_at: input.nextRetryAt ?? null,
        p_skip_reason: input.skipReason ?? '',
        p_error_code: input.errorCode ?? '',
        p_error_summary: input.errorSummary ?? '',
      });
      if (error) return false;
      return Boolean(data);
    },
  };
}
