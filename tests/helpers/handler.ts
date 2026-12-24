import { expect, vi } from 'vitest';
import { createReviewHandler, type ReviewDomain } from '../../src/core/server/reviewHandler';

/** Mocked Groq provider: returns a review containing a star and a link, which the handler must strip. */
export const provider = vi.fn(async (_url: string, _init: RequestInit) =>
  Response.json({
    choices: [{ message: { content: JSON.stringify({ review: 'The wait was long. ★ https://example.invalid' }) } }],
  }),
);

export function useMockProvider(hooks: { beforeEach: (f: () => void) => void; afterEach: (f: () => void) => void }) {
  hooks.beforeEach(() => {
    vi.stubEnv('GROQ_API_KEY', 'test-only');
    vi.stubGlobal('fetch', provider);
  });
  hooks.afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    provider.mockClear();
  });
}

export const sentPayload = (call = 0) => String(provider.mock.calls[call][1].body);

export async function request(merchant: ReviewDomain, body: unknown, method = 'POST') {
  let status = 0,
    result: unknown;
  const res = {
    status(code: number) {
      status = code;
      return this;
    },
    json(value: unknown) {
      result = value;
    },
    setHeader: vi.fn(),
  };
  await createReviewHandler(merchant)({ method, headers: {}, body }, res);
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  return { status, result };
}
