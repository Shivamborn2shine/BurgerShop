/**
 * Merchant configuration. Every empty string = "not verified yet" and the UI hides
 * or clearly marks that action. Fill these ONLY with owner-confirmed values.
 */
export const business = {
  name: 'The Hunger Hub',
  subtitle: 'Cafe & Restro',
  tagline: { en: 'Good Food. Great Mood.', hi: 'बढ़िया खाना। बढ़िया मूड।', hinglish: 'Good Food. Great Mood.' },
  /** Exact Google "write a review" link from the owner (g.page/r/... or search.google.com/local/writereview?placeid=...). */
  googleReviewUrl: '',
  phone: '', // e.g. '+91XXXXXXXXXX'
  whatsapp: '', // digits only, generic enquiries — never orders
  instagram: '',
  mapsUrl: '',
  address: '',
  hours: '',
  /** true while menu/prices are synthetic samples. Shows a DEMO ribbon everywhere prices appear. */
  demoMenu: false, // real prices from the printed menu (Dec 2026)
  /** Demo-only table QR tokens. Production resolves opaque tokens server-side. */
  demoTables: { 'tbl-7f3a9c': 'T-01', 'tbl-2b81de': 'T-02', 'tbl-c04e55': 'T-03', 'tbl-91aa20': 'T-04' } as Record<string, string>,
};
