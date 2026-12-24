import { createMemory } from '../../../src/core/reviewMemory';
import { store } from './storage';
export { fingerprint } from '../../../src/core/reviewMemory';
export const { isUsed, markUsed } = createMemory(store);
