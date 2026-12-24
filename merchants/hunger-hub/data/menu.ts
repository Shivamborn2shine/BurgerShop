/**
 * MENU — transcribed from the restaurant's printed A4 street-food menu (2 pages, Dec 2026).
 * Every item on the card is served; nothing is "coming soon" right now.
 * Names/prices are the owner's; short descriptions only restate the name (thali/combos use the card's own lines).
 * Tags (spicy, crispy…) are inferred from the dish name for the Craving Engine — owner can adjust.
 */
export type Lang = 'en' | 'hi' | 'hinglish';
export type L10n = { en: string; hi?: string; hinglish?: string };
export type Diet = 'veg' | 'nonveg' | 'unknown';
export type BowlFill = 'manchurian' | 'chillipaneer' | 'noodles' | 'chilligarlic' | 'friedrice' | 'maggi' | 'cheesemaggi' | 'soup' | 'noodlesoup' | 'chole' | 'paneerrice' | 'pastawhite' | 'pastared' | 'dahi';
export type Art =
  | { kind: 'burger'; patty: 'veg' | 'paneer' | 'chicken' | 'double' | 'cheese'; spicy?: boolean }
  | { kind: 'momo'; style: 'steamed' | 'butter' | 'fried' | 'peri' | 'kurkure' | 'tandoori' | 'gravy' }
  | { kind: 'fries'; style: 'salted' | 'peri' | 'cheesy' | 'honey' }
  | { kind: 'wrap' } | { kind: 'sandwich' } | { kind: 'roll' } | { kind: 'kabab' } | { kind: 'chaap' }
  | { kind: 'bowl'; fill: BowlFill }
  | { kind: 'thali'; paneer?: boolean }
  | { kind: 'paratha'; style: 'aalu' | 'pyaaz' | 'paneer' | 'lachha' }
  | { kind: 'cup'; drink: 'chai' | 'masala' | 'coffee' | 'black' | 'chocolate' }
  | { kind: 'shake'; flavour: 'coffee' | 'oreo' | 'strawberry' | 'hazelnut' | 'vanillacoffee' | 'vanilla' | 'banana' | 'chocolate' | 'kitkat' };

export interface Variant { id: string; label: L10n; pricePaise: number; available: boolean }
export interface AnatomyLayer { key: string; label: L10n; note: L10n }
export interface Dish {
  id: string; slug: string; category: string; name: L10n; desc: L10n; diet: Diet;
  tags: string[]; aliases?: string[]; art: Art; variants: Variant[]; featured?: boolean;
  /** On the printed menu but not served yet — shown with a "Coming soon" badge, never addable. */
  comingSoon?: boolean;
  /** Illustration from the menu illustrations pack (public/menu-illustrations/<slug>.webp). */
  image?: string;
  anatomy?: AnatomyLayer[]; // illustrative only until verified
}
export interface Category { id: string; name: L10n; emoji: string; /** ribbon from the printed card */ badge?: L10n; /** printed-menu sticker for this section */ image?: string }

export const categories: Category[] = [
  { id: 'momos', image: '/menu-illustrations/categories/momos.webp', name: { en: 'Momos', hi: 'मोमोज़', hinglish: 'Momos' }, emoji: '🥟', badge: { en: 'Must try', hi: 'ज़रूर चखें', hinglish: 'Must try' } },
  { id: 'chinese', image: '/menu-illustrations/categories/chinese.webp', name: { en: 'Chinese', hi: 'चाइनीज़', hinglish: 'Chinese' }, emoji: '🥢' },
  { id: 'pasta', image: '/menu-illustrations/categories/pasta-maggi.webp', name: { en: 'Pasta & Maggi', hi: 'पास्ता और मैगी', hinglish: 'Pasta & Maggi' }, emoji: '🍝' },
  { id: 'burgers', image: '/menu-illustrations/categories/burgers.webp', name: { en: 'Burgers', hi: 'बर्गर', hinglish: 'Burgers' }, emoji: '🍔', badge: { en: 'Bestseller', hi: 'बेस्टसेलर', hinglish: 'Bestseller' } },
  { id: 'wraps', image: '/menu-illustrations/categories/wraps.webp', name: { en: 'Wraps', hi: 'रैप', hinglish: 'Wraps' }, emoji: '🌯' },
  { id: 'sandwiches', image: '/menu-illustrations/categories/sandwiches.webp', name: { en: 'Sandwiches', hi: 'सैंडविच', hinglish: 'Sandwiches' }, emoji: '🥪' },
  { id: 'specials', image: '/menu-illustrations/categories/specials.webp', name: { en: 'Specials', hi: 'स्पेशल', hinglish: 'Specials' }, emoji: '🍢' },
  { id: 'fries', image: '/menu-illustrations/categories/fries.webp', name: { en: 'Fries', hi: 'फ्राइज़', hinglish: 'Fries' }, emoji: '🍟' },
  { id: 'bowls', image: '/menu-illustrations/categories/rice-noodle-bowls.webp', name: { en: 'Rice & Noodle Bowls', hi: 'राइस और नूडल बाउल', hinglish: 'Rice & Noodle Bowls' }, emoji: '🍛' },
  { id: 'breakfast', image: '/menu-illustrations/categories/breakfast-hot-beverages.webp', name: { en: 'Breakfast & Hot Beverages', hi: 'नाश्ता और गरम पेय', hinglish: 'Breakfast & Chai' }, emoji: '☕' },
  { id: 'soup', image: '/menu-illustrations/categories/soups.webp', name: { en: 'Soups', hi: 'सूप', hinglish: 'Soups' }, emoji: '🥣', badge: { en: 'Must try', hi: 'ज़रूर चखें', hinglish: 'Must try' } },
];

const v = (id: string, en: string, hi: string, rupees: number, available = true): Variant =>
  ({ id, label: { en, hi, hinglish: en }, pricePaise: rupees * 100, available });
const single = (id: string, rupees: number, available = true) => [v(id, 'Regular', 'रेगुलर', rupees, available)];
const pcs = (id: string, h: number, f: number) => [v(`${id}-5`, '5 pcs', '5 पीस', h), v(`${id}-10`, '10 pcs', '10 पीस', f)];
const riceNoodles = (id: string, rupees: number) => [v(`${id}-rice`, 'Rice', 'राइस', rupees), v(`${id}-noodles`, 'Noodles', 'नूडल्स', rupees)];
const halfFull = (id: string, h: number, f: number) => [v(`${id}-h`, 'Half', 'हाफ़', h), v(`${id}-f`, 'Full', 'फ़ुल', f)];

const burgerAnatomy = (patty: L10n): AnatomyLayer[] => [
  { key: 'bunTop', label: { en: 'Toasted sesame bun', hi: 'सेके हुए तिल वाला बन', hinglish: 'Toasted sesame bun' }, note: { en: 'Lightly buttered and toasted on the griddle.', hi: 'तवे पर हल्का मक्खन लगाकर सेका हुआ।', hinglish: 'Tawe pe halka butter laga ke toast kiya hua.' } },
  { key: 'lettuce', label: { en: 'Crunchy lettuce', hi: 'कुरकुरा लेट्यूस', hinglish: 'Crunchy lettuce' }, note: { en: 'Fresh greens for crunch.', hi: 'ताज़गी और क्रंच के लिए।', hinglish: 'Freshness aur crunch ke liye.' } },
  { key: 'tomato', label: { en: 'Tomato & onion', hi: 'टमाटर और प्याज़', hinglish: 'Tomato & onion' }, note: { en: 'Sliced fresh.', hi: 'ताज़ा कटे हुए।', hinglish: 'Fresh kaate hue.' } },
  { key: 'cheese', label: { en: 'Melted cheese', hi: 'पिघला चीज़', hinglish: 'Melted cheese' }, note: { en: 'A slice of cheese, melted over the patty.', hi: 'पैटी पर पिघला चीज़ स्लाइस।', hinglish: 'Patty ke upar melted cheese slice.' } },
  { key: 'patty', label: patty, note: { en: 'Golden-fried, the heart of the burger.', hi: 'सुनहरी तली हुई — बर्गर की जान।', hinglish: 'Golden fry — burger ki jaan.' } },
  { key: 'sauce', label: { en: 'House sauce', hi: 'हाउस सॉस', hinglish: 'House sauce' }, note: { en: 'Creamy, tangy spread.', hi: 'क्रीमी और चटपटा।', hinglish: 'Creamy aur tangy.' } },
  { key: 'bunBottom', label: { en: 'Soft bottom bun', hi: 'नरम निचला बन', hinglish: 'Soft bottom bun' }, note: { en: 'Holds it all together.', hi: 'सब कुछ संभाले रखता है।', hinglish: 'Sab kuch sambhaal ke rakhta hai.' } },
];
const momoAnatomy = (filling: L10n): AnatomyLayer[] => [
  { key: 'wrapper', label: { en: 'Thin pleated wrapper', hi: 'पतला प्लीटेड रैपर', hinglish: 'Patla pleated wrapper' }, note: { en: 'Hand-folded dough wrapper.', hi: 'हाथ से मोड़ा गया आटे का रैपर।', hinglish: 'Haath se fold kiya hua dough wrapper.' } },
  { key: 'filling', label: filling, note: { en: 'Seasoned filling, steamed inside.', hi: 'मसालेदार भरावन, अंदर से स्टीम्ड।', hinglish: 'Masaledaar filling, andar se steamed.' } },
  { key: 'chutney', label: { en: 'Red chilli chutney', hi: 'लाल मिर्च चटनी', hinglish: 'Laal mirchi chutney' }, note: { en: 'Served on the side — spicy!', hi: 'साथ में परोसी जाती है — तीखी!', hinglish: 'Side mein milti hai — teekhi!' } },
];

const MENU: Dish[] = [
  // ── MOMOS (★ Must try) ──
  { id: 'm1', slug: 'steamed-momos', category: 'momos', diet: 'veg', featured: true, tags: ['steamed', 'mild', 'light', 'snack'], aliases: ['momo', 'steam momos', 'steam momo'],
    name: { en: 'Steamed Momos', hi: 'स्टीम्ड मोमोज़', hinglish: 'Steamed Momos' },
    desc: { en: 'Classic steamed veg momos.', hi: 'क्लासिक स्टीम्ड वेज मोमोज़।', hinglish: 'Classic steamed veg momos.' },
    art: { kind: 'momo', style: 'steamed' }, variants: pcs('m1', 40, 80), anatomy: momoAnatomy({ en: 'Veg filling', hi: 'वेज भरावन', hinglish: 'Veg filling' }) },
  { id: 'm2', slug: 'butter-steamed-momos', category: 'momos', diet: 'veg', tags: ['steamed', 'mild', 'snack'], aliases: ['butter momo', 'butter steam momos'],
    name: { en: 'Butter Steamed Momos', hi: 'बटर स्टीम्ड मोमोज़', hinglish: 'Butter Steamed Momos' },
    desc: { en: 'Steamed veg momos with butter.', hi: 'मक्खन के साथ स्टीम्ड वेज मोमोज़।', hinglish: 'Butter wale steamed veg momos.' },
    art: { kind: 'momo', style: 'butter' }, variants: pcs('m2', 50, 100) },
  { id: 'm3', slug: 'fried-momos', category: 'momos', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['fry momos', 'fry momo'],
    name: { en: 'Fried Momos', hi: 'फ्राइड मोमोज़', hinglish: 'Fried Momos' },
    desc: { en: 'Fried veg momos.', hi: 'तले हुए वेज मोमोज़।', hinglish: 'Fried veg momos.' },
    art: { kind: 'momo', style: 'fried' }, variants: pcs('m3', 50, 100) },
  { id: 'm4', slug: 'peri-peri-fried-momos', category: 'momos', diet: 'veg', tags: ['crispy', 'spicy', 'snack'], aliases: ['peri peri momos', 'piri piri momo', 'fry peri peri momos'],
    name: { en: 'Peri Peri Fried Momos', hi: 'पेरी पेरी फ्राइड मोमोज़', hinglish: 'Peri Peri Fried Momos' },
    desc: { en: 'Fried veg momos with peri peri.', hi: 'पेरी पेरी वाले फ्राइड वेज मोमोज़।', hinglish: 'Peri peri wale fried veg momos.' },
    art: { kind: 'momo', style: 'peri' }, variants: pcs('m4', 60, 110) },
  { id: 'm5', slug: 'kurkure-momos', category: 'momos', diet: 'veg', featured: true, tags: ['crispy', 'snack'], aliases: ['crunchy momos'],
    name: { en: 'Kurkure Momos', hi: 'कुरकुरे मोमोज़', hinglish: 'Kurkure Momos' },
    desc: { en: 'Kurkure-style crunchy veg momos.', hi: 'कुरकुरे स्टाइल वेज मोमोज़।', hinglish: 'Kurkure style crunchy veg momos.' },
    art: { kind: 'momo', style: 'kurkure' }, variants: pcs('m5', 60, 110) },
  { id: 'm6', slug: 'white-gravy-momos', category: 'momos', diet: 'veg', tags: ['saucy', 'mild', 'snack'], aliases: ['gravy momos'],
    name: { en: 'White Gravy Momos', hi: 'व्हाइट ग्रेवी मोमोज़', hinglish: 'White Gravy Momos' },
    desc: { en: 'Veg momos in white gravy.', hi: 'व्हाइट ग्रेवी में वेज मोमोज़।', hinglish: 'White gravy mein veg momos.' },
    art: { kind: 'momo', style: 'gravy' }, variants: pcs('m6', 60, 110) },

  // ── CHINESE ──
  { id: 'c1', slug: 'veg-fried-rice', category: 'chinese', diet: 'veg', tags: ['filling', 'meal'], aliases: ['fried rice', 'rice'],
    name: { en: 'Veg Fried Rice', hi: 'वेज फ्राइड राइस', hinglish: 'Veg Fried Rice' },
    desc: { en: 'Veg fried rice.', hi: 'वेज फ्राइड राइस।', hinglish: 'Veg fried rice.' },
    art: { kind: 'bowl', fill: 'friedrice' }, variants: single('c1-r', 70) },
  { id: 'c7', slug: 'paneer-fried-rice', category: 'chinese', diet: 'veg', tags: ['filling', 'meal'], aliases: ['fried rice', 'paneer rice'],
    name: { en: 'Paneer Fried Rice', hi: 'पनीर फ्राइड राइस', hinglish: 'Paneer Fried Rice' },
    desc: { en: 'Fried rice with paneer.', hi: 'पनीर वाला फ्राइड राइस।', hinglish: 'Paneer wala fried rice.' },
    art: { kind: 'bowl', fill: 'paneerrice' }, variants: single('c7-r', 100) },
  { id: 'c2', slug: 'veg-noodles', category: 'chinese', diet: 'veg', tags: ['filling', 'meal'], aliases: ['chowmein', 'chowmin', 'noodles'],
    name: { en: 'Veg Noodles', hi: 'वेज नूडल्स', hinglish: 'Veg Noodles' },
    desc: { en: 'Veg noodles, half or full.', hi: 'वेज नूडल्स, हाफ़ या फ़ुल।', hinglish: 'Veg noodles, half ya full.' },
    art: { kind: 'bowl', fill: 'noodles' }, variants: halfFull('c2', 40, 70) },
  { id: 'c3', slug: 'hakka-noodles', category: 'chinese', diet: 'veg', featured: true, tags: ['filling', 'meal'], aliases: ['hakka', 'chowmein'],
    name: { en: 'Hakka Noodles', hi: 'हक्का नूडल्स', hinglish: 'Hakka Noodles' },
    desc: { en: 'Hakka-style veg noodles.', hi: 'हक्का स्टाइल वेज नूडल्स।', hinglish: 'Hakka style veg noodles.' },
    art: { kind: 'bowl', fill: 'noodles' }, variants: single('c3-r', 80) },
  { id: 'c4', slug: 'chilli-garlic-noodles', category: 'chinese', diet: 'veg', tags: ['spicy', 'filling', 'meal'], aliases: ['chilli garlic', 'cili garlic noodles'],
    name: { en: 'Chilli Garlic Noodles', hi: 'चिली गार्लिक नूडल्स', hinglish: 'Chilli Garlic Noodles' },
    desc: { en: 'Noodles with chilli & garlic.', hi: 'मिर्च और लहसुन वाले नूडल्स।', hinglish: 'Chilli aur garlic wale noodles.' },
    art: { kind: 'bowl', fill: 'chilligarlic' }, variants: single('c4-r', 80) },
  { id: 'c8', slug: 'manchurian', category: 'chinese', diet: 'veg', tags: ['saucy', 'spicy', 'meal'], aliases: ['veg manchurian'],
    name: { en: 'Manchurian', hi: 'मंचूरियन', hinglish: 'Manchurian' },
    desc: { en: 'Veg manchurian.', hi: 'वेज मंचूरियन।', hinglish: 'Veg manchurian.' },
    art: { kind: 'bowl', fill: 'manchurian' }, variants: single('c8-r', 70) },
  { id: 'c9', slug: 'chilli-paneer', category: 'chinese', diet: 'veg', featured: true, tags: ['spicy', 'saucy', 'meal'], aliases: ['chilly paneer'],
    name: { en: 'Chilli Paneer', hi: 'चिली पनीर', hinglish: 'Chilli Paneer' },
    desc: { en: 'Chilli paneer.', hi: 'चिली पनीर।', hinglish: 'Chilli paneer.' },
    art: { kind: 'bowl', fill: 'chillipaneer' }, variants: single('c9-r', 120) },

  // ── PASTA & MAGGI ──
  { id: 's1', slug: 'veg-maggi', category: 'pasta', diet: 'veg', tags: ['mild', 'light', 'snack'], aliases: ['maggi', 'maggie'],
    name: { en: 'Veg Maggi', hi: 'वेज मैगी', hinglish: 'Veg Maggi' },
    desc: { en: 'Veg Maggi noodles.', hi: 'वेज मैगी।', hinglish: 'Veg Maggi.' },
    art: { kind: 'bowl', fill: 'maggi' }, variants: single('s1-r', 50) },
  { id: 's2', slug: 'cheese-maggi', category: 'pasta', diet: 'veg', tags: ['cheesy', 'snack'], aliases: ['maggi', 'maggie', 'cheese maggie'],
    name: { en: 'Cheese Maggi', hi: 'चीज़ मैगी', hinglish: 'Cheese Maggi' },
    desc: { en: 'Maggi with cheese.', hi: 'चीज़ वाली मैगी।', hinglish: 'Cheese wali Maggi.' },
    art: { kind: 'bowl', fill: 'cheesemaggi' }, variants: single('s2-r', 70) },
  { id: 'c5', slug: 'white-sauce-pasta', category: 'pasta', diet: 'veg', tags: ['saucy', 'mild', 'cheesy', 'meal'], aliases: ['pasta', 'white pasta'],
    name: { en: 'White Sauce Pasta', hi: 'व्हाइट सॉस पास्ता', hinglish: 'White Sauce Pasta' },
    desc: { en: 'Pasta in white sauce.', hi: 'व्हाइट सॉस में पास्ता।', hinglish: 'White sauce mein pasta.' },
    art: { kind: 'bowl', fill: 'pastawhite' }, variants: single('c5-r', 100) },
  { id: 'c6', slug: 'red-sauce-pasta', category: 'pasta', diet: 'veg', tags: ['saucy', 'meal'], aliases: ['pasta', 'red pasta'],
    name: { en: 'Red Sauce Pasta', hi: 'रेड सॉस पास्ता', hinglish: 'Red Sauce Pasta' },
    desc: { en: 'Pasta in red sauce.', hi: 'रेड सॉस में पास्ता।', hinglish: 'Red sauce mein pasta.' },
    art: { kind: 'bowl', fill: 'pastared' }, variants: single('c6-r', 100) },

  // ── BURGERS (★ Bestseller) ──
  { id: 'b1', slug: 'classic-veg-burger', category: 'burgers', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['burger', 'veg burger', 'aloo tikki burger'],
    name: { en: 'Classic Veg Burger', hi: 'क्लासिक वेज बर्गर', hinglish: 'Classic Veg Burger' },
    desc: { en: 'Classic veg burger.', hi: 'क्लासिक वेज बर्गर।', hinglish: 'Classic veg burger.' },
    art: { kind: 'burger', patty: 'veg' }, variants: single('b1-r', 40), anatomy: burgerAnatomy({ en: 'Veg patty', hi: 'वेज पैटी', hinglish: 'Veg patty' }) },
  { id: 'b2', slug: 'loaded-veg-cheese-burger', category: 'burgers', diet: 'veg', featured: true, tags: ['cheesy', 'filling', 'snack'], aliases: ['cheese burger', 'veg loaded cheese burger'],
    name: { en: 'Loaded Veg Cheese Burger', hi: 'लोडेड वेज चीज़ बर्गर', hinglish: 'Loaded Veg Cheese Burger' },
    desc: { en: 'Veg burger loaded with cheese.', hi: 'चीज़ से भरा वेज बर्गर।', hinglish: 'Cheese se loaded veg burger.' },
    art: { kind: 'burger', patty: 'cheese' }, variants: single('b2-r', 60), anatomy: burgerAnatomy({ en: 'Veg patty', hi: 'वेज पैटी', hinglish: 'Veg patty' }) },

  // ── WRAPS ──
  { id: 'w1', slug: 'potato-wrap', category: 'wraps', diet: 'veg', tags: ['filling', 'snack'], aliases: ['aloo wrap', 'wrap'],
    name: { en: 'Potato Wrap', hi: 'पोटैटो रैप', hinglish: 'Potato Wrap' },
    desc: { en: 'Potato wrap.', hi: 'आलू रैप।', hinglish: 'Aloo wrap.' },
    art: { kind: 'wrap' }, variants: single('w1-r', 60) },
  { id: 'w2', slug: 'pindi-chana-chole-wrap', category: 'wraps', diet: 'veg', tags: ['filling', 'snack'], aliases: ['chana wrap', 'chole wrap', 'wrap'],
    name: { en: 'Pindi Chana (Chole) Wrap', hi: 'पिंडी चना (छोले) रैप', hinglish: 'Pindi Chana (Chole) Wrap' },
    desc: { en: 'Wrap with pindi chana.', hi: 'पिंडी चने वाला रैप।', hinglish: 'Pindi chana wala wrap.' },
    art: { kind: 'wrap' }, variants: single('w2-r', 70) },
  { id: 'w3', slug: 'paneer-wrap', category: 'wraps', diet: 'veg', tags: ['filling', 'snack'], aliases: ['wrap'],
    name: { en: 'Paneer Wrap', hi: 'पनीर रैप', hinglish: 'Paneer Wrap' },
    desc: { en: 'Paneer wrap.', hi: 'पनीर रैप।', hinglish: 'Paneer wrap.' },
    art: { kind: 'wrap' }, variants: single('w3-r', 90) },

  // ── SANDWICHES ──
  { id: 'n1', slug: 'cheese-corn-sandwich', category: 'sandwiches', diet: 'veg', tags: ['cheesy', 'snack'], aliases: ['corn sandwich', 'sandwich'],
    name: { en: 'Cheese Corn Sandwich', hi: 'चीज़ कॉर्न सैंडविच', hinglish: 'Cheese Corn Sandwich' },
    desc: { en: 'Sandwich with cheese and corn.', hi: 'चीज़ और कॉर्न वाला सैंडविच।', hinglish: 'Cheese aur corn wala sandwich.' },
    art: { kind: 'sandwich' }, variants: single('n1-r', 70) },
  { id: 'b4', slug: 'potato-sandwich', category: 'sandwiches', diet: 'veg', tags: ['filling', 'mild', 'snack'], aliases: ['aloo sandwich', 'sandwich'],
    name: { en: 'Potato Sandwich', hi: 'पोटैटो सैंडविच', hinglish: 'Potato Sandwich' },
    desc: { en: 'Potato sandwich.', hi: 'आलू वाला सैंडविच।', hinglish: 'Aloo sandwich.' },
    art: { kind: 'sandwich' }, variants: single('b4-r', 70) },
  { id: 'b3', slug: 'vegetable-sandwich', category: 'sandwiches', diet: 'veg', tags: ['light', 'mild', 'snack'], aliases: ['sandwich', 'veg sandwich'],
    name: { en: 'Vegetable Sandwich', hi: 'वेजिटेबल सैंडविच', hinglish: 'Vegetable Sandwich' },
    desc: { en: 'Veg sandwich.', hi: 'सब्ज़ियों वाला सैंडविच।', hinglish: 'Veggies wala sandwich.' },
    art: { kind: 'sandwich' }, variants: single('b3-r', 70) },
  { id: 'n2', slug: 'pindi-chana-chole-sandwich', category: 'sandwiches', diet: 'veg', tags: ['filling', 'snack'], aliases: ['chole sandwich', 'chana sandwich', 'sandwich'],
    name: { en: 'Pindi Chana (Chole) Sandwich', hi: 'पिंडी चना (छोले) सैंडविच', hinglish: 'Pindi Chana (Chole) Sandwich' },
    desc: { en: 'Sandwich with pindi chana.', hi: 'पिंडी चने वाला सैंडविच।', hinglish: 'Pindi chana wala sandwich.' },
    art: { kind: 'sandwich' }, variants: single('n2-r', 50) },
  { id: 'n3', slug: 'paneer-sandwich', category: 'sandwiches', diet: 'veg', tags: ['filling', 'snack'], aliases: ['sandwich'],
    name: { en: 'Paneer Sandwich', hi: 'पनीर सैंडविच', hinglish: 'Paneer Sandwich' },
    desc: { en: 'Paneer sandwich.', hi: 'पनीर सैंडविच।', hinglish: 'Paneer sandwich.' },
    art: { kind: 'sandwich' }, variants: single('n3-r', 80) },

  // ── SPECIALS ── (two prices on the card: shown as Half / Full)
  { id: 'x1', slug: 'veg-spring-roll', category: 'specials', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['spring roll', 'roll'],
    name: { en: 'Veg Spring Roll', hi: 'वेज स्प्रिंग रोल', hinglish: 'Veg Spring Roll' },
    desc: { en: 'Crispy veg spring rolls.', hi: 'कुरकुरे वेज स्प्रिंग रोल।', hinglish: 'Crispy veg spring rolls.' },
    art: { kind: 'roll' }, variants: halfFull('x1', 40, 70) },
  { id: 'x2', slug: 'veg-kabab', category: 'specials', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['kabab', 'kebab', 'veg kebab'],
    name: { en: 'Veg Kabab', hi: 'वेज कबाब', hinglish: 'Veg Kabab' },
    desc: { en: 'Veg kababs.', hi: 'वेज कबाब।', hinglish: 'Veg kabab.' },
    art: { kind: 'kabab' }, variants: halfFull('x2', 30, 60) },
  { id: 'x3', slug: 'malai-chaap', category: 'specials', diet: 'veg', tags: ['saucy', 'mild', 'filling', 'meal'], aliases: ['chaap', 'soya chaap'],
    name: { en: 'Malai Chaap', hi: 'मलाई चाप', hinglish: 'Malai Chaap' },
    desc: { en: 'Creamy malai chaap.', hi: 'क्रीमी मलाई चाप।', hinglish: 'Creamy malai chaap.' },
    art: { kind: 'chaap' }, variants: single('x3-r', 100) },

  // ── FRIES ──
  { id: 's3', slug: 'classic-salted-fries', category: 'fries', diet: 'veg', tags: ['crispy', 'mild', 'light', 'snack'], aliases: ['salted fries', 'french fries', 'fries'],
    name: { en: 'Classic Salted Fries', hi: 'क्लासिक सॉल्टेड फ्राइज़', hinglish: 'Classic Salted Fries' },
    desc: { en: 'Classic salted fries.', hi: 'क्लासिक सॉल्टेड फ्राइज़।', hinglish: 'Classic salted fries.' },
    art: { kind: 'fries', style: 'salted' }, variants: single('s3-r', 50) },
  { id: 's4', slug: 'peri-peri-fries', category: 'fries', diet: 'veg', tags: ['crispy', 'spicy', 'snack'], aliases: ['piri piri fries', 'fries'],
    name: { en: 'Peri Peri Fries', hi: 'पेरी पेरी फ्राइज़', hinglish: 'Peri Peri Fries' },
    desc: { en: 'Fries with peri peri.', hi: 'पेरी पेरी वाली फ्राइज़।', hinglish: 'Peri peri wali fries.' },
    art: { kind: 'fries', style: 'peri' }, variants: single('s4-r', 70) },
  { id: 's5', slug: 'loaded-fries', category: 'fries', diet: 'veg', tags: ['cheesy', 'saucy', 'filling', 'snack'], aliases: ['cheese fries', 'fries'],
    name: { en: 'Loaded Fries', hi: 'लोडेड फ्राइज़', hinglish: 'Loaded Fries' },
    desc: { en: 'Loaded fries.', hi: 'लोडेड फ्राइज़।', hinglish: 'Loaded fries.' },
    art: { kind: 'fries', style: 'cheesy' }, variants: single('s5-r', 80) },
  { id: 's6', slug: 'honey-chilli-fries', category: 'fries', diet: 'veg', featured: true, tags: ['crispy', 'spicy', 'saucy', 'snack'], aliases: ['honey chilli potato', 'fries'],
    name: { en: 'Honey Chilli Fries', hi: 'हनी चिली फ्राइज़', hinglish: 'Honey Chilli Fries' },
    desc: { en: 'Fries tossed honey-chilli style.', hi: 'हनी चिली स्टाइल फ्राइज़।', hinglish: 'Honey chilli style fries.' },
    art: { kind: 'fries', style: 'honey' }, variants: single('s6-r', 80) },

  // ── RICE & NOODLE BOWLS ──
  { id: 't3', slug: 'pindi-chana-chole-rice-bowl', category: 'bowls', diet: 'veg', tags: ['filling', 'meal'], aliases: ['chole chawal', 'chole rice', 'chana rice'],
    name: { en: 'Pindi Chana (Chole) Rice Bowl', hi: 'पिंडी चना (छोले) राइस बाउल', hinglish: 'Pindi Chana (Chole) Rice Bowl' },
    desc: { en: 'Pindi chana with rice.', hi: 'चावल के साथ पिंडी चना।', hinglish: 'Rice ke saath pindi chana.' },
    art: { kind: 'bowl', fill: 'chole' }, variants: single('t3-r', 70) },
  { id: 't5', slug: 'chilli-paneer-bowl', category: 'bowls', diet: 'veg', tags: ['spicy', 'filling', 'meal'], aliases: ['bowl', 'chilli paneer rice', 'chilli paneer noodles'],
    name: { en: 'Chilli Paneer Bowl', hi: 'चिली पनीर बाउल', hinglish: 'Chilli Paneer Bowl' },
    desc: { en: 'Chilli paneer with rice or noodles.', hi: 'चावल या नूडल्स के साथ चिली पनीर।', hinglish: 'Chilli paneer, rice ya noodles ke saath.' },
    art: { kind: 'bowl', fill: 'chillipaneer' }, variants: riceNoodles('t5', 100) },
  { id: 't6', slug: 'manchurian-bowl', category: 'bowls', diet: 'veg', tags: ['saucy', 'filling', 'meal'], aliases: ['bowl', 'manchurian rice', 'manchurian noodles'],
    name: { en: 'Manchurian Bowl', hi: 'मंचूरियन बाउल', hinglish: 'Manchurian Bowl' },
    desc: { en: 'Manchurian with rice or noodles.', hi: 'चावल या नूडल्स के साथ मंचूरियन।', hinglish: 'Manchurian, rice ya noodles ke saath.' },
    art: { kind: 'bowl', fill: 'manchurian' }, variants: riceNoodles('t6', 100) },

  // ── BREAKFAST & HOT BEVERAGES ──
  { id: 'p1', slug: 'chai', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['tea', 'cutting'],
    name: { en: 'Chai', hi: 'चाय', hinglish: 'Chai' },
    desc: { en: 'Hot chai.', hi: 'गरम चाय।', hinglish: 'Garam chai.' },
    art: { kind: 'cup', drink: 'chai' }, variants: single('p1-r', 20) },
  { id: 'p2', slug: 'masala-chai', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['masala tea', 'tea'],
    name: { en: 'Masala Chai', hi: 'मसाला चाय', hinglish: 'Masala Chai' },
    desc: { en: 'Masala chai.', hi: 'मसाला चाय।', hinglish: 'Masala chai.' },
    art: { kind: 'cup', drink: 'masala' }, variants: single('p2-r', 30) },
  { id: 'p10', slug: 'black-coffee', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['black coffee', 'coffee'],
    name: { en: 'Black Coffee', hi: 'ब्लैक कॉफ़ी', hinglish: 'Black Coffee' },
    desc: { en: 'Hot black coffee.', hi: 'गरम ब्लैक कॉफ़ी।', hinglish: 'Garam black coffee.' },
    art: { kind: 'cup', drink: 'black' }, variants: single('p10-r', 30) },
  { id: 'p3', slug: 'coffee', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['hot coffee'],
    name: { en: 'Coffee', hi: 'कॉफ़ी', hinglish: 'Coffee' },
    desc: { en: 'Hot coffee.', hi: 'गरम कॉफ़ी।', hinglish: 'Garam coffee.' },
    art: { kind: 'cup', drink: 'coffee' }, variants: single('p3-r', 50) },
  { id: 'p4', slug: 'aloo-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['aalu paratha', 'paratha'],
    name: { en: 'Aloo Paratha', hi: 'आलू पराठा', hinglish: 'Aloo Paratha' },
    desc: { en: 'Potato-stuffed paratha.', hi: 'आलू भरा पराठा।', hinglish: 'Aloo bhara paratha.' },
    art: { kind: 'paratha', style: 'aalu' }, variants: single('p4-r', 60) },
  { id: 'p5', slug: 'pyaz-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['onion paratha', 'pyaaz paratha', 'paratha'],
    name: { en: 'Pyaz Paratha', hi: 'प्याज़ पराठा', hinglish: 'Pyaz Paratha' },
    desc: { en: 'Onion-stuffed paratha.', hi: 'प्याज़ भरा पराठा।', hinglish: 'Pyaz bhara paratha.' },
    art: { kind: 'paratha', style: 'pyaaz' }, variants: single('p5-r', 60) },
  { id: 'p6', slug: 'paneer-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['paratha'],
    name: { en: 'Paneer Paratha', hi: 'पनीर पराठा', hinglish: 'Paneer Paratha' },
    desc: { en: 'Paneer-stuffed paratha.', hi: 'पनीर भरा पराठा।', hinglish: 'Paneer bhara paratha.' },
    art: { kind: 'paratha', style: 'paneer' }, variants: single('p6-r', 60) },
  { id: 'p7', slug: 'laccha-paratha', category: 'breakfast', diet: 'veg', tags: ['meal'], aliases: ['lachha paratha', 'lacha paratha', 'paratha'],
    name: { en: 'Laccha Paratha', hi: 'लच्छा पराठा', hinglish: 'Laccha Paratha' },
    desc: { en: 'Layered laccha paratha.', hi: 'परतदार लच्छा पराठा।', hinglish: 'Layered laccha paratha.' },
    art: { kind: 'paratha', style: 'lachha' }, variants: single('p7-r', 50) },
  { id: 'p8', slug: 'dahi', category: 'breakfast', diet: 'veg', tags: ['mild', 'light', 'snack'], aliases: ['curd', 'yogurt'],
    name: { en: 'Dahi', hi: 'दही', hinglish: 'Dahi' },
    desc: { en: 'A bowl of dahi.', hi: 'एक कटोरी दही।', hinglish: 'Ek katori dahi.' },
    art: { kind: 'bowl', fill: 'dahi' }, variants: single('p8-r', 20) },

  // ── SOUPS (★ Must try) ──
  { id: 'u1', slug: 'vegetable-soup', category: 'soup', diet: 'veg', tags: ['light', 'mild', 'snack'], aliases: ['veg soup', 'soup'],
    name: { en: 'Vegetable Soup', hi: 'वेजिटेबल सूप', hinglish: 'Vegetable Soup' },
    desc: { en: 'Hot vegetable soup.', hi: 'गरम वेजिटेबल सूप।', hinglish: 'Garam vegetable soup.' },
    art: { kind: 'bowl', fill: 'soup' }, variants: single('u1-r', 40) },
  { id: 'u2', slug: 'noodle-soup', category: 'soup', diet: 'veg', tags: ['light', 'snack'], aliases: ['noodles soup', 'soup'],
    name: { en: 'Noodle Soup', hi: 'नूडल सूप', hinglish: 'Noodle Soup' },
    desc: { en: 'Soup with noodles.', hi: 'नूडल्स वाला सूप।', hinglish: 'Noodles wala soup.' },
    art: { kind: 'bowl', fill: 'noodlesoup' }, variants: single('u2-r', 50) },
];

/**
 * Owner: momos, noodles and pasta are ordered most often (cold coffee left the menu, Dec 2026).
 * This order drives the "Most ordered" section, the review picker and tie-breaks everywhere;
 * every other dish keeps its printed-menu order.
 */
export const POPULAR = ['m1', 'm5', 'm3', 'm4', 'm2', 'm6', 'c3', 'c2', 'c4', 'c5', 'c6'];
const rank = (id: string) => { const i = POPULAR.indexOf(id); return i < 0 ? Infinity : i; };
export const isPopular = (id: string) => POPULAR.includes(id);
/** Stable sort: popular dishes first (in POPULAR order), the rest exactly as printed. */
const withImage = (d: Dish): Dish => ({ ...d, image: `/menu-illustrations/${d.slug}.webp` });
export const dishes: Dish[] = MENU.map(withImage).sort((a, b) => rank(a.id) - rank(b.id));
export const popularDishes = () => POPULAR.map((id) => dishes.find((d) => d.id === id)!).filter((d) => d && !d.comingSoon);

export const dishById = (id: string) => dishes.find((d) => d.id === id);
export const dishBySlug = (slug: string) => dishes.find((d) => d.slug === slug);
export const findVariant = (variantId: string) => {
  for (const d of dishes) { const vv = d.variants.find((x) => x.id === variantId); if (vv) return { dish: d, variant: vv }; }
  return undefined;
};
export const tx = (l: L10n, lang: Lang) => l[lang] || l.en;
