import { createGoogleReview } from '../../../src/core/googleReview';
import { business, googleReviewUrl } from '../data/business';
export { platform, copyNow } from '../../../src/core/googleReview';
export const {
  hasDirectReview,
  androidIntent,
  iosAppUrl,
  launchGoogleMaps,
  openReviewInBrowser,
  searchTarget,
  googleAppIntent,
  openGoogleSearchReview,
  handoffStore,
  startGoogleReview,
} = createGoogleReview(business, googleReviewUrl, 'maps');
