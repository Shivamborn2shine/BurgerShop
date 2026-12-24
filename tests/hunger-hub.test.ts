import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { domain as restaurant } from '../merchants/hunger-hub/server';
import { request, sentPayload, useMockProvider } from './helpers/handler';

describe('Hunger Hub review facts', () => {
  useMockProvider({ beforeEach, afterEach });
  it('uses only the restaurant menu for dish ids', async () => {
    await request(restaurant, { dishIds: ['b1', 'lighting'], mood: 'mixed' });
    const payload = sentPayload();
    expect(payload).toContain('dishes_tried');
    expect(payload).not.toContain('lighting');
    expect(restaurant.facts({ dishIds: ['b1', 'lighting'] }).dishes_tried).toHaveLength(1);
  });
});
