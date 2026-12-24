/**
 * Provisional Meta WhatsApp Cloud API adapter.
 * Strictly server-only credentials, configurable endpoint/version,
 * and conservative outcome classification so ambiguous sends are NEVER retried blindly.
 */
import { sanitizeErrorSummary } from './whatsappCore.js';
import type {
  MetaTemplatePayload,
  ProviderSendResult,
  WhatsAppProviderAdapter,
} from './whatsappTypes.js';

export interface MetaCloudAdapterConfig {
  phoneNumberId: string;
  accessToken: string;
  apiVersion?: string;
  baseUrl?: string;
  timeoutMs?: number;
}

const META_RETRYABLE_ERROR_CODES = new Set(['130429', '131048', '131056', '80007']);
const PRE_SEND_NETWORK_CODES = new Set(['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN']);
const GRAPH_API_VERSION_RE = /^v\d+\.\d+$/;

export function isValidGraphApiVersion(version: string): boolean {
  return GRAPH_API_VERSION_RE.test(String(version ?? '').trim());
}

export function getMetaAdapterConfigFromEnv(
  env: Record<string, string | undefined> = process.env
): MetaCloudAdapterConfig {
  const timeoutParsed = Number(env.WHATSAPP_HTTP_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(timeoutParsed) && timeoutParsed >= 1000 && timeoutParsed <= 30_000
      ? Math.round(timeoutParsed)
      : 8000;

  return {
    phoneNumberId: (env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    accessToken: (env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    apiVersion: (env.WHATSAPP_META_API_VERSION || '').trim(),
    baseUrl: (env.WHATSAPP_META_BASE_URL || 'https://graph.facebook.com').trim().replace(/\/+$/, ''),
    timeoutMs,
  };
}

function extractErrorCodeFromThrown(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const direct = (err as { code?: unknown }).code;
  if (typeof direct === 'string') return direct;
  const cause = (err as { cause?: { code?: unknown } }).cause;
  if (cause && typeof cause.code === 'string') return cause.code;
  return '';
}

function classifyNetworkError(err: unknown): ProviderSendResult {
  const code = extractErrorCodeFromThrown(err);
  const name = err instanceof Error ? err.name : '';

  if (PRE_SEND_NETWORK_CODES.has(code)) {
    return {
      kind: 'retryable_failure',
      errorCode: code,
      errorSummary: sanitizeErrorSummary(`Pre-send network failure (${code}).`),
    };
  }

  if (name === 'AbortError' || code === 'ETIMEDOUT') {
    return {
      kind: 'ambiguous_outcome',
      errorCode: code || 'TIMEOUT',
      errorSummary:
        'Provider request timed out; message may already have been accepted. Manual review required.',
    };
  }

  return {
    kind: 'ambiguous_outcome',
    errorCode: code || 'NETWORK_AMBIGUOUS',
    errorSummary: sanitizeErrorSummary(
      `Connection interrupted after request start (${code || name || 'unknown'}); not retrying automatically.`
    ),
  };
}

export function createMetaCloudAdapter(
  config: MetaCloudAdapterConfig,
  fetchFn: typeof fetch = fetch
): WhatsAppProviderAdapter {
  const phoneNumberId = config.phoneNumberId.trim();
  const accessToken = config.accessToken.trim();
  const apiVersion = (config.apiVersion || '').trim();
  const baseUrl = (config.baseUrl || 'https://graph.facebook.com').trim().replace(/\/+$/, '');
  const timeoutMs = config.timeoutMs ?? 8000;

  async function postMetaMessage(
    toE164: string,
    bodyPayload: Record<string, unknown>
  ): Promise<ProviderSendResult> {
    if (!phoneNumberId || !accessToken || !isValidGraphApiVersion(apiVersion)) {
      return {
        kind: 'permanent_failure',
        errorCode: 'ADAPTER_NOT_CONFIGURED',
        errorSummary:
          'Meta Cloud API credentials or verified Graph API version are not configured.',
      };
    }

    if (!/^91[6-9]\d{9}$/.test(toE164)) {
      return {
        kind: 'permanent_failure',
        errorCode: 'INVALID_RECIPIENT',
        errorSummary: 'Recipient number is not a valid canonical Indian mobile.',
      };
    }

    const url = `${baseUrl}/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneNumberId)}/messages`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetchFn(url, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toE164,
          ...bodyPayload,
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      return classifyNetworkError(err);
    }

    let rawText = '';
    try {
      rawText = await res.text();
    } catch (err) {
      clearTimeout(timer);
      if (res.ok) {
        return {
          kind: 'ambiguous_outcome',
          errorCode: 'RESPONSE_READ_FAILED',
          errorSummary:
            'Provider returned 2xx but body could not be read; not retrying to avoid duplicate send.',
        };
      }
      return classifyNetworkError(err);
    } finally {
      clearTimeout(timer);
    }

    let parsed: Record<string, unknown> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (res.ok) {
      const messages = parsed?.messages;
      const firstId =
        Array.isArray(messages) && messages[0] && typeof messages[0] === 'object'
          ? (messages[0] as { id?: unknown }).id
          : undefined;
      if (typeof firstId === 'string' && firstId.trim().length > 0) {
        return {
          kind: 'sent',
          providerMessageId: firstId.trim(),
        };
      }
      return {
        kind: 'ambiguous_outcome',
        errorCode: 'MALFORMED_SUCCESS',
        errorSummary:
          'Provider returned 2xx without message id; not retrying to avoid duplicate send.',
      };
    }

    const apiErr =
      parsed?.error && typeof parsed.error === 'object'
        ? (parsed.error as { code?: unknown; message?: unknown })
        : undefined;
    const errCode =
      apiErr?.code !== undefined && apiErr?.code !== null
        ? String(apiErr.code).slice(0, 64)
        : `HTTP_${res.status}`;
    const errMsg = sanitizeErrorSummary(
      typeof apiErr?.message === 'string'
        ? apiErr.message
        : `Meta API returned HTTP ${res.status}.`
    );

    if (res.status === 429 || META_RETRYABLE_ERROR_CODES.has(errCode)) {
      return {
        kind: 'retryable_failure',
        errorCode: errCode,
        errorSummary: errMsg,
      };
    }

    if (
      res.status === 500 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504
    ) {
      return {
        kind: 'ambiguous_outcome',
        errorCode: errCode,
        errorSummary: sanitizeErrorSummary(
          `Provider returned HTTP ${res.status}; send outcome is uncertain and will not be retried automatically.`
        ),
      };
    }

    return {
      kind: 'permanent_failure',
      errorCode: errCode,
      errorSummary: errMsg,
    };
  }

  return {
    providerName: 'meta_cloud',

    async sendTemplate(
      toE164: string,
      template: MetaTemplatePayload
    ): Promise<ProviderSendResult> {
      return postMetaMessage(toE164, {
        type: 'template',
        template,
      });
    },

    async sendText(
      toE164: string,
      body: string,
      options: { previewUrl?: boolean } = {}
    ): Promise<ProviderSendResult> {
      const cleanBody = String(body ?? '').trim();
      if (!cleanBody || cleanBody.length > 4096) {
        return {
          kind: 'permanent_failure',
          errorCode: 'INVALID_TEXT_BODY',
          errorSummary: 'Text message body must be 1–4096 characters.',
        };
      }

      return postMetaMessage(toE164, {
        type: 'text',
        text: {
          preview_url: Boolean(options.previewUrl),
          body: cleanBody,
        },
      });
    },
  };
}
