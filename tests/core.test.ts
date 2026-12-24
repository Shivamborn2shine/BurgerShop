// Merchant-independent core tests. They use the fictional demo-salon merchant as a fixture so they run
// unchanged in the template and in every merchant repository.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReviewApi } from '../src/core/reviewApi';
import { domain as salon } from '../merchants/demo-salon/server';
import { provider, request, sentPayload, useMockProvider } from './helpers/handler';

it('skips taken drafts and leaves the editor empty when every option is taken', () => {
  const api = createReviewApi((_: null, seed) => (seed % 2 ? 'another' : 'taken'));
  expect(api.uniqueLocal(null, 0, (t) => t === 'taken')).toEqual({ text: 'another', seed: 1 });
  expect(api.uniqueLocal(null, 0, () => true).text).toBe('');
});

describe('reviewHandler', () => {
  useMockProvider({ beforeEach, afterEach });
  it('rejects GET', async () => expect((await request(salon, {}, 'GET')).status).toBe(405));
  it('requires a server key', async () => {
    vi.stubEnv('GROQ_API_KEY', undefined);
    expect((await request(salon, {})).status).toBe(503);
  });
  it('reports bad JSON', async () =>
    expect(await request(salon, '{')).toEqual({ status: 400, result: { error: { code: 'bad_json' } } }));
  it('requires a real experience', async () => {
    for (const body of [{}, { good: ['fake'], services: ['invalid'] }])
      expect((await request(salon, body)).result).toEqual({ status: 'needs_detail', review: '' });
    expect(provider).not.toHaveBeenCalled();
  });
  it('filters selections, cleans and redacts notes, and strips stars and links', async () => {
    const result = await request(salon, {
      services: ['cut', 'unknown'],
      bad: ['wait', 'unknown'],
      good: ['unknown'],
      note: 'Call 9876543210 or test@example.org',
    });
    expect(result).toEqual({ status: 200, result: { status: 'ok', review: 'The wait was long.' } });
    const payload = sentPayload();
    expect(payload).toContain('Haircut');
    expect(payload).toContain('[number] or [email]');
    expect(payload).not.toMatch(/9876543210|test@example|unknown/);
  });
});
