import { createReviewApi } from '../../../src/core/reviewApi';
import { composeReview } from './composeReview';
export type { Draft } from '../../../src/core/reviewApi';
export const { generateReview, uniqueLocal } = createReviewApi(composeReview);
