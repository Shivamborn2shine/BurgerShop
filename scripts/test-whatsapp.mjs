#!/usr/bin/env node
/**
 * Local Meta WhatsApp Cloud API smoke test (Option A).
 * Zero dependencies. Never prints secrets or raw recipient numbers.
 *
 * Usage:
 *   npm run wa:test -- --to 9876543210 --mode hello_world
 *   npm run wa:test -- --to 9876543210 --mode text --msg "Hunger Hub test ping!"
 *   npm run wa:test -- --to 9876543210 --mode hello_world --dry-run
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const USAGE = `
Hunger Hub — Local Meta WhatsApp Cloud API Smoke Test

Usage:
  npm run wa:test -- --to <10-digit mobile> [options]

Options:
  --mode <hello_world|text>   Message type to send (default: hello_world)
  --to <mobile>               Indian 10-digit mobile or 91XXXXXXXXXX (required)
  --msg "<text>"              Custom text for --mode text (default: "Hunger Hub WhatsApp test ping!")
  --lang <code>               Template language for hello_world (default: en_US)
  --dry-run                   Validate config and print sanitized request without calling Meta
  --help                      Show this help and exit

Required env vars (set in shell or .env.local):
  WHATSAPP_PHONE_NUMBER_ID
  WHATSAPP_ACCESS_TOKEN
  WHATSAPP_META_API_VERSION   (e.g. vXX.0 — check Meta Developer Docs for currently supported version)

Optional env vars:
  WHATSAPP_META_BASE_URL      (default: https://graph.facebook.com)
  WHATSAPP_HTTP_TIMEOUT_MS    (default: 8000)

Notes:
  - hello_world works immediately on Meta Cloud API test setups (0 parameters).
  - text mode requires an open 24-hour customer service window: send "Hi" from your
    phone to your Meta WhatsApp number first, then run --mode text.
`.trim();

function loadEnvLocalIfPresent() {
  const envPath = resolve(process.cwd(), '.env.local');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!key || key in process.env) continue;
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function parseArgs(argv) {
  const args = {
    mode: 'hello_world',
    to: '',
    msg: 'Hunger Hub WhatsApp test ping!',
    lang: 'en_US',
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--mode') args.mode = String(argv[++i] ?? '').trim();
    else if (a === '--to') args.to = String(argv[++i] ?? '').trim();
    else if (a === '--msg') args.msg = String(argv[++i] ?? '');
    else if (a === '--lang') args.lang = String(argv[++i] ?? '').trim() || 'en_US';
    else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return args;
}

function toE164IndianMobile(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `91${digits}` : '';
}

function maskE164(e164) {
  return e164.length >= 6 ? `${e164.slice(0, 2)}******${e164.slice(-4)}` : '***';
}

function hintForMetaError(code) {
  const s = String(code ?? '');
  if (s === '190') {
    return 'Access token is invalid or expired. Generate a fresh token (or permanent System User token) in Meta Business Suite.';
  }
  if (s === '131030') {
    return 'Recipient phone is not in Meta\'s allowed Test Recipients list. Add your phone under WhatsApp -> API Setup -> "To" field.';
  }
  if (s === '131047') {
    return '24-hour customer service window is closed. Send "Hi" from your phone to your Meta WhatsApp number first, then re-run --mode text.';
  }
  if (s === '132001') {
    return 'Template name/language does not exist or is not approved yet. Try --mode hello_world --lang en_US.';
  }
  if (s === '100') {
    return 'Check WHATSAPP_PHONE_NUMBER_ID (use Phone Number ID, NOT WABA ID) and verify WHATSAPP_META_API_VERSION.';
  }
  return 'Check Meta App Dashboard -> WhatsApp -> API Setup for details.';
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}\n`);
    console.error(USAGE);
    process.exit(1);
  }

  if (args.help) {
    console.log(USAGE);
    process.exit(0);
  }

  loadEnvLocalIfPresent();

  if (args.mode !== 'hello_world' && args.mode !== 'text') {
    console.error(`Error: --mode must be "hello_world" or "text" (got "${args.mode}").`);
    process.exit(1);
  }

  const toE164 = toE164IndianMobile(args.to);
  if (!toE164) {
    console.error('Error: Provide a valid Indian mobile via --to (e.g. --to 9876543210).');
    process.exit(1);
  }

  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const apiVersion = (process.env.WHATSAPP_META_API_VERSION || '').trim();
  const baseUrl = (process.env.WHATSAPP_META_BASE_URL || 'https://graph.facebook.com')
    .trim()
    .replace(/\/+$/, '');
  const timeoutRaw = Number(process.env.WHATSAPP_HTTP_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 && timeoutRaw <= 30_000
      ? Math.round(timeoutRaw)
      : 8000;

  const missing = [];
  if (!phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (!accessToken) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!/^v\d+\.\d+$/.test(apiVersion)) {
    missing.push('WHATSAPP_META_API_VERSION (must match vXX.Y)');
  }
  if (missing.length > 0) {
    console.error(`Missing or invalid required env vars:\n  - ${missing.join('\n  - ')}`);
    console.error('\nAdd them to .env.local (never commit secrets) and re-run.');
    process.exit(1);
  }

  const cleanMsg = String(args.msg ?? '').trim();
  if (args.mode === 'text' && (!cleanMsg || cleanMsg.length > 4096)) {
    console.error('Error: --msg must be 1–4096 characters for --mode text.');
    process.exit(1);
  }

  const payload =
    args.mode === 'hello_world'
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toE164,
          type: 'template',
          template: {
            name: 'hello_world',
            language: { code: args.lang },
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toE164,
          type: 'text',
          text: {
            preview_url: false,
            body: cleanMsg,
          },
        };

  const url = `${baseUrl}/${encodeURIComponent(apiVersion)}/${encodeURIComponent(phoneNumberId)}/messages`;

  console.log('Meta WhatsApp Smoke Test');
  console.log(`  Mode:       ${args.mode}`);
  console.log(`  To:         ${maskE164(toE164)}`);
  console.log(`  API Ver:    ${apiVersion}`);
  console.log(`  Endpoint:   ${baseUrl}/${apiVersion}/<phone_number_id>/messages`);
  if (args.mode === 'text') {
    console.log(`  Text len:   ${cleanMsg.length} chars`);
  } else {
    console.log(`  Template:   hello_world (${args.lang})`);
  }

  if (args.dryRun) {
    console.log('\nDry run OK — no request was sent to Meta.');
    process.exit(0);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  let bodyText = '';
  try {
    res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    bodyText = await res.text();
  } catch (err) {
    const label = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error(`\nRequest failed before a confirmed response: ${label}`);
    process.exit(1);
  } finally {
    clearTimeout(timer);
  }

  let json = null;
  try {
    json = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    json = null;
  }

  if (res.ok && json?.messages?.[0]?.id) {
    console.log('\nSUCCESS — Meta accepted the message!');
    console.log(`  Message ID: ${json.messages[0].id}`);
    console.log('  Check your WhatsApp phone in a few seconds.');
    process.exit(0);
  }

  const errCode = json?.error?.code ?? `HTTP_${res.status}`;
  const errMsg = json?.error?.message || bodyText || `HTTP ${res.status}`;
  console.error(`\nFAILED (HTTP ${res.status}, code ${errCode})`);
  console.error(`  Message: ${String(errMsg).slice(0, 240)}`);
  console.error(`  Hint:    ${hintForMetaError(errCode)}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`Unexpected error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
