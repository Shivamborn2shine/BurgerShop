/**
 * Merchant configuration. Every empty string = "not verified yet" and the UI hides
 * or clearly marks that action. Fill these ONLY with owner-confirmed values.
 *
 * Google listing (verified Business Profile, Dec 2026):
 *   Place ID ChIJrfSK7p7XCDkR_RwCaJsmfUM · CID 4863085621536759037 · KG /g/11_0wfmccg
 */
const PLACE_ID = 'ChIJrfSK7p7XCDkR_RwCaJsmfUM';

export const business = {
  name: 'The Hunger Hub',
  subtitle: 'Cafe & Restro',
  tagline: { en: 'Good Food. Great Mood.', hi: 'बढ़िया खाना। बढ़िया मूड।', hinglish: 'Good Food. Great Mood.' },
  logo: { src: '/brand/logo-128.webp', large: '/brand/logo-512.webp' },
  placeId: PLACE_ID,
  cid: '4863085621536759037',
  /** Full place URL (from the Place ID redirect) — the Maps apps open this straight on the listing. */
  mapsPlaceUrl: 'https://www.google.com/maps/place/The+Hunger+Hub/@30.3574078,78.0935481,17z/data=!4m6!3m5!1s0x3908d79eee8af4ad:0x437d269b68021cfd!8m2!3d30.3574078!4d78.0935481!16s%2Fg%2F11_0wfmccg',
  /** Opens Google's "write a review" dialog for this exact listing. */
  googleReviewUrl: `https://search.google.com/local/writereview?placeid=${PLACE_ID}`,
  /** Opens the listing in Google Maps (directions, photos, hours). */
  googleSearchUrl: 'https://www.google.com/search?q=The+Hunger+Hub+Sahastradhara+Road+Dehradun',
  mapsSearchUrl: 'https://www.google.com/maps/search/?api=1&query=The%20Hunger%20Hub%20Dehradun&query_place_id=' + PLACE_ID,
  mapsUrl: `https://www.google.com/maps/search/?api=1&query=The%20Hunger%20Hub%20Dehradun&query_place_id=${PLACE_ID}`,
  address: 'Sahastradhara Rd, near Siddhartha Hospital, near IT Park, Rajeshwar Nagar Phase 2, Danda Lakhond, Dehradun, Uttarakhand 248013',
  addressShort: 'Sahastradhara Rd, near IT Park, Dehradun',
  geo: { lat: 30.3574078, lng: 78.0935481 },
  phone: '', // not on the Google listing yet — e.g. '+91XXXXXXXXXX'
  whatsapp: '', // digits only, generic enquiries — never orders
  instagram: '',
  hours: '',
  /** true while menu/prices are synthetic samples. Shows a DEMO ribbon everywhere prices appear. */
  demoMenu: false, // real prices from the printed menu (Dec 2026)
  /** Demo-only table QR tokens. Production resolves opaque tokens server-side. */
  demoTables: { 'tbl-7f3a9c': 'T-01', 'tbl-2b81de': 'T-02', 'tbl-c04e55': 'T-03', 'tbl-91aa20': 'T-04' } as Record<string, string>,
};

export const googleReviewUrl = () => business.googleReviewUrl;
