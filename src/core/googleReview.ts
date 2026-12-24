/**
 * Google review handoff — Google Search first.
 * Most riders are already signed in to Google in their browser / Google app, so the primary path opens
 * Google's own "write a review" box for this listing (search.google.com, by Place ID) in a new tab.
 * The Google Maps app (Android intent / iOS comgooglemapsurl://) stays one tap away in the guide sheet
 * as the backup when the browser asks them to sign in.
 */
export type Platform = 'android' | 'ios' | 'desktop';
export function platform(): Platform {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

export type Handoff = { open: boolean; copied: 'yes' | 'no' | 'none'; text: string };
/** Synchronous copy (finishes before the app switch). Returns true on success. */
export function copyNow(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function createGoogleReview(
  business: { mapsPlaceUrl: string; mapsSearchUrl: string; googleSearchUrl: string },
  googleReviewUrl: () => string,
  target: 'search' | 'maps' = 'search',
) {
  const hasDirectReview = () => !!googleReviewUrl();
  const appTarget = () => business.mapsPlaceUrl || business.mapsSearchUrl;
  const webTarget = () => googleReviewUrl() || business.mapsSearchUrl;

  const androidIntent = () =>
    `intent://${appTarget().replace(/^https:\/\//, '')}#Intent;scheme=https;package=com.google.android.apps.maps;S.browser_fallback_url=${encodeURIComponent(webTarget())};end`;
  const iosAppUrl = () => appTarget().replace(/^https:\/\//, 'comgooglemapsurl://');

  /** Must be called inside the tap handler (user gesture) so the OS allows the app switch. */
  function launchGoogleMaps(): Platform {
    const p = platform();
    if (p === 'android') {
      window.location.href = androidIntent();
    } else if (p === 'ios') {
      const fallback = window.setTimeout(() => {
        if (!document.hidden) window.location.href = webTarget();
      }, 1800);
      const onHide = () => {
        if (document.hidden) window.clearTimeout(fallback);
      };
      document.addEventListener('visibilitychange', onHide, { once: true });
      window.location.href = iosAppUrl();
    } else {
      window.open(webTarget(), '_blank', 'noopener,noreferrer');
    }
    return p;
  }
  const openReviewInBrowser = () => window.open(webTarget(), '_blank', 'noopener,noreferrer');

  /** Browser target: Google's direct review box when we have a Place ID, else a plain Google search. */
  const searchTarget = () => googleReviewUrl() || business.googleSearchUrl;

  /**
   * Android: open the shop in the Google app (package com.google.android.googlequicksearchbox), where
   * people are almost always signed in; it shows the shop card with "Write a review". If the Google app
   * isn't installed, Chrome follows the fallback to Google's review box in the browser.
   * iOS has no documented way for a web page to open a link inside the Google app, so iPhones use the
   * browser review box, with the Maps app as the backup button.
   */
  const googleAppIntent = () =>
    `intent://${business.googleSearchUrl.replace(/^https:\/\//, '')}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;S.browser_fallback_url=${encodeURIComponent(searchTarget())};end`;

  /** Opens Google for the review: the Google app on Android, Google's review box in a new tab elsewhere. Call from a tap. */
  function openGoogleSearchReview() {
    if (platform() === 'android') {
      window.location.href = googleAppIntent();
      return;
    }
    const url = searchTarget();
    const w = window.open(url, '_blank');
    if (w) {
      try {
        w.opener = null;
      } catch {
        /* cross-origin */
      }
    } else window.location.href = url;
  }

  /* ---- tiny store so any button can open the guide sheet ---- */
  let state: Handoff = { open: false, copied: 'none', text: '' };
  const subs = new Set<() => void>();
  const set = (s: Partial<Handoff>) => {
    state = { ...state, ...s };
    subs.forEach((f) => f());
  };
  const handoffStore = {
    get: () => state,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    close: () => set({ open: false }),
  };

  /** Copy the review (if any), show the paste guide, and open Google Search's review box — all from one tap. */
  function startGoogleReview(text?: string) {
    let copied: 'yes' | 'no' | 'none' = 'none';
    if (text) {
      copied = copyNow(text) ? 'yes' : 'no';
      if (copied !== 'yes')
        navigator.clipboard?.writeText(text).then(
          () => set({ copied: 'yes' }),
          () => {},
        );
    }
    set({ open: true, copied, text: text ?? '' });
    if (target === 'maps') launchGoogleMaps();
    else openGoogleSearchReview();
  }

  return {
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
  };
}
