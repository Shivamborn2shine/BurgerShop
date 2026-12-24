/**
 * Server-only WhatsApp transactional notification types.
 * Do NOT import from browser bundle code.
 */

export type WhatsAppEventType = 'received' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export type WhatsAppNotificationStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'ambiguous'
  | 'skipped';

export type OutcomeCertainty = 'definite' | 'ambiguous';

export type WhatsAppDispatchMode = 'template' | 'text_24h';

export type WhatsAppEventToggles = Record<WhatsAppEventType, boolean>;

export interface OutboxNotificationRow {
  id: string;
  store_id: number;
  order_id: string;
  event_type: WhatsAppEventType;
  mobile_hash: string;
  mobile_last4: string;
  status: WhatsAppNotificationStatus;
  outcome_certainty: OutcomeCertainty;
  provider: string;
  template_name: string;
  provider_message_id: string | null;
  claim_token: string;
  claimed_at: string | null;
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  skip_reason: string;
  error_code: string;
  error_summary: string;
  created_at: string;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  updated_at: string;
}

export interface OrderNotificationSnapshot {
  id: string;
  store_id: number;
  token_no: number;
  status: WhatsAppEventType;
  customer_name: string;
  mobile: string;
  order_type: 'dine_in' | 'takeaway';
  table_no: string;
  total_paise: number;
  cancel_reason: string;
  whatsapp_updates_opt_in: boolean;
}

export interface StoreWhatsAppSettings {
  id: number;
  whatsapp_auto_enabled: boolean;
  whatsapp_events: Partial<WhatsAppEventToggles> | null;
  whatsapp_daily_cap: number;
}

export interface MetaTemplateComponentParam {
  type: 'text';
  text: string;
}

export interface MetaTemplateComponent {
  type: 'body' | 'button';
  sub_type?: 'url';
  index?: string;
  parameters: MetaTemplateComponentParam[];
}

export interface MetaTemplatePayload {
  name: string;
  language: { code: string };
  components?: MetaTemplateComponent[];
}

export type ProviderSendResult =
  | {
      kind: 'sent';
      providerMessageId: string;
    }
  | {
      kind: 'retryable_failure';
      errorCode: string;
      errorSummary: string;
    }
  | {
      kind: 'permanent_failure';
      errorCode: string;
      errorSummary: string;
    }
  | {
      kind: 'ambiguous_outcome';
      errorCode: string;
      errorSummary: string;
    };

export interface WhatsAppProviderAdapter {
  readonly providerName: string;
  sendTemplate(toE164: string, template: MetaTemplatePayload): Promise<ProviderSendResult>;
  sendText?(
    toE164: string,
    body: string,
    options?: { previewUrl?: boolean }
  ): Promise<ProviderSendResult>;
}

export interface CompleteNotificationInput {
  status: 'sent' | 'failed' | 'ambiguous' | 'skipped';
  outcomeCertainty: OutcomeCertainty;
  templateName?: string;
  providerMessageId?: string | null;
  nextRetryAt?: string | null;
  skipReason?: string;
  errorCode?: string;
  errorSummary?: string;
}

export interface WhatsAppDispatchStore {
  claimBatch(limit: number, storeId?: number): Promise<OutboxNotificationRow[]>;
  getStoreSettings(storeId: number): Promise<StoreWhatsAppSettings | null>;
  getOrderSnapshot(orderId: string, storeId: number): Promise<OrderNotificationSnapshot | null>;
  isOptedOut(storeId: number, mobileHash: string): Promise<boolean>;
  getSentTodayCount(storeId: number, now: Date): Promise<number>;
  complete(id: string, claimToken: string, input: CompleteNotificationInput): Promise<boolean>;
}

export type EligibilitySkipReason =
  | 'env_disabled'
  | 'store_disabled'
  | 'event_disabled'
  | 'order_not_found'
  | 'no_transactional_consent'
  | 'invalid_mobile'
  | 'opted_out'
  | 'stale_status'
  | 'daily_cap_reached';

export type PreDispatchEligibility =
  | {
      eligible: true;
      e164Mobile: string;
      mobileHash: string;
    }
  | {
      eligible: false;
      skipReason: EligibilitySkipReason;
    };

export interface ParsedWebhookStatus {
  phoneNumberId: string;
  providerMessageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  errorCode: string;
  errorSummary: string;
}

export interface ParsedWebhookOptOut {
  phoneNumberId: string;
  mobileHash: string;
  mobileLast4: string;
  source: 'whatsapp_stop';
}

export interface ParsedWebhookInboundWindow {
  phoneNumberId: string;
  mobileHash: string;
  mobileLast4: string;
}

export interface ParsedMetaWebhook {
  statuses: ParsedWebhookStatus[];
  optOuts: ParsedWebhookOptOut[];
  inboundWindows?: ParsedWebhookInboundWindow[];
}
