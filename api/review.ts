import { createReviewHandler } from '../src/core/server/reviewHandler.js';
import { domain } from '../merchants/active.js';

export default createReviewHandler(domain);
