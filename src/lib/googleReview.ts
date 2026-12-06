import { business } from '../data/business';

/**
 * App-first Google review handoff.
 * Browsers (Brave, in-app QR scanners, private tabs) often aren't signed in to Google, so the web
 * "write review" page asks for a login. The Google Maps app almost always is — so we open the app
 * on the exact listing and fall back to the web page only if the app isn't there.
 */
export type Platform = 'android' | 'ios' | 'desktop';
export function platform(): Platform {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

const place = business.mapsPlaceUrl;
export const androidIntent = () =>
  `intent://${place.replace(/^https:\/\//, '')}#Intent;scheme=https;package=com.google.android.apps.maps;S.browser_fallback_url=${encodeURIComponent(business.googleReviewUrl)};end`;
export const iosAppUrl = () => place.replace(/^https:\/\//, 'comgooglemapsurl://');

/** Must be called inside the tap handler (user gesture) so the OS allows the app switch. */
export function launchGoogleMaps(): Platform {
  const p = platform();
  if (p === 'android') {
    window.location.href = androidIntent();
  } else if (p === 'ios') {
    // If the app opens, the page goes hidden and we cancel the fallback.
    const fallback = window.setTimeout(() => { if (!document.hidden) window.location.href = business.googleReviewUrl; }, 1800);
    const onHide = () => { if (document.hidden) window.clearTimeout(fallback); };
    document.addEventListener('visibilitychange', onHide, { once: true });
    window.location.href = iosAppUrl();
  } else {
    window.open(business.googleReviewUrl, '_blank', 'noopener,noreferrer');
  }
  return p;
}
export const openReviewInBrowser = () => window.open(business.googleReviewUrl, '_blank', 'noopener,noreferrer');

/* ---- tiny store so any button can open the guide sheet ---- */
export type Handoff = { open: boolean; copied: 'yes' | 'no' | 'none'; text: string };
let state: Handoff = { open: false, copied: 'none', text: '' };
const subs = new Set<() => void>();
const set = (s: Partial<Handoff>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
export const handoffStore = {
  get: () => state,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  close: () => set({ open: false }),
};

/** Copy the review (if any), show the paste guide, and jump to Google Maps — all from one tap. */
export function startGoogleReview(text?: string) {
  let copiedSync: 'yes' | 'no' | 'none' = 'none';
  if (text) {
    copiedSync = 'no';
    try {
      // execCommand copy is synchronous, so it finishes before the app switch.
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      if (document.execCommand('copy')) copiedSync = 'yes';
      document.body.removeChild(ta);
    } catch { /* fall through to async API */ }
    if (copiedSync !== 'yes') navigator.clipboard?.writeText(text).then(() => set({ copied: 'yes' }), () => {});
  }
  set({ open: true, copied: copiedSync, text: text ?? '' });
  launchGoogleMaps();
}
