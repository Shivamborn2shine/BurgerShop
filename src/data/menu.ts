/**
 * DEMO MENU — synthetic sample items and prices for design preview only.
 * Replace with the owner-approved menu before going live (business.demoMenu = false).
 */
export type Lang = 'en' | 'hi' | 'hinglish';
export type L10n = { en: string; hi?: string; hinglish?: string };
export type Diet = 'veg' | 'nonveg' | 'unknown';
export type Art =
  | { kind: 'burger'; patty: 'veg' | 'paneer' | 'chicken' | 'double'; spicy?: boolean }
  | { kind: 'momo'; style: 'steamed' | 'fried' | 'kurkure' | 'tandoori' }
  | { kind: 'fries'; style: 'salted' | 'peri' | 'cheesy' }
  | { kind: 'wrap' } | { kind: 'sandwich' }
  | { kind: 'shake'; flavour: 'coffee' | 'oreo' | 'strawberry' };

export interface Variant { id: string; label: L10n; pricePaise: number; available: boolean }
export interface AnatomyLayer { key: string; label: L10n; note: L10n }
export interface Dish {
  id: string; slug: string; category: string; name: L10n; desc: L10n; diet: Diet;
  tags: string[]; aliases?: string[]; art: Art; variants: Variant[]; featured?: boolean;
  anatomy?: AnatomyLayer[]; // illustrative only until verified
}
export interface Category { id: string; name: L10n; emoji: string }

export const categories: Category[] = [
  { id: 'burgers', name: { en: 'Burgers', hi: 'बर्गर', hinglish: 'Burgers' }, emoji: '🍔' },
  { id: 'momos', name: { en: 'Momos', hi: 'मोमोज़', hinglish: 'Momos' }, emoji: '🥟' },
  { id: 'sides', name: { en: 'Fries & Sides', hi: 'फ्राइज़ और साइड्स', hinglish: 'Fries & Sides' }, emoji: '🍟' },
  { id: 'wraps', name: { en: 'Wraps & Sandwiches', hi: 'रैप और सैंडविच', hinglish: 'Wraps & Sandwiches' }, emoji: '🌯' },
  { id: 'shakes', name: { en: 'Shakes & Coffee', hi: 'शेक और कॉफ़ी', hinglish: 'Shakes & Coffee' }, emoji: '🥤' },
];

const v = (id: string, en: string, hi: string, rupees: number, available = true): Variant =>
  ({ id, label: { en, hi, hinglish: en }, pricePaise: rupees * 100, available });
const single = (id: string, rupees: number, available = true) => [v(id, 'Regular', 'रेगुलर', rupees, available)];
const half = (id: string, h: number, f: number) => [v(`${id}-h`, 'Half (5 pcs)', 'हाफ़ (5 पीस)', h), v(`${id}-f`, 'Full (10 pcs)', 'फ़ुल (10 पीस)', f)];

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

export const dishes: Dish[] = [
  { id: 'b1', slug: 'classic-veg-burger', category: 'burgers', diet: 'veg', featured: true, tags: ['mild', 'filling', 'crispy'], aliases: ['aloo tikki burger', 'veg burger'],
    name: { en: 'Classic Veg Burger', hi: 'क्लासिक वेज बर्गर', hinglish: 'Classic Veg Burger' },
    desc: { en: 'Crispy veg patty, lettuce, tomato and house sauce in a toasted bun.', hi: 'कुरकुरी वेज पैटी, लेट्यूस, टमाटर और हाउस सॉस।', hinglish: 'Crispy veg patty, lettuce, tomato aur house sauce.' },
    art: { kind: 'burger', patty: 'veg' }, variants: single('b1-r', 79), anatomy: burgerAnatomy({ en: 'Crispy veg patty', hi: 'कुरकुरी वेज पैटी', hinglish: 'Crispy veg patty' }) },
  { id: 'b2', slug: 'crispy-paneer-burger', category: 'burgers', diet: 'veg', featured: true, tags: ['cheesy', 'filling', 'crispy'], aliases: ['paneer burger'],
    name: { en: 'Crispy Paneer Burger', hi: 'क्रिस्पी पनीर बर्गर', hinglish: 'Crispy Paneer Burger' },
    desc: { en: 'Thick paneer slab, crumb-fried, with cheese and tangy mayo.', hi: 'मोटा पनीर स्लैब, चीज़ और चटपटी मेयो के साथ।', hinglish: 'Mota paneer slab, cheese aur tangy mayo ke saath.' },
    art: { kind: 'burger', patty: 'paneer' }, variants: [v('b2-r', 'Regular', 'रेगुलर', 119), v('b2-c', 'Extra cheese', 'एक्स्ट्रा चीज़', 139)], anatomy: burgerAnatomy({ en: 'Crumb-fried paneer', hi: 'क्रम्ब-फ्राइड पनीर', hinglish: 'Crumb-fried paneer' }) },
  { id: 'b3', slug: 'spicy-chicken-burger', category: 'burgers', diet: 'nonveg', featured: true, tags: ['spicy', 'filling', 'crispy'], aliases: ['chicken burger'],
    name: { en: 'Spicy Chicken Burger', hi: 'स्पाइसी चिकन बर्गर', hinglish: 'Spicy Chicken Burger' },
    desc: { en: 'Fiery fried chicken fillet, slaw and chilli mayo.', hi: 'तीखा फ्राइड चिकन, स्लॉ और चिली मेयो।', hinglish: 'Teekha fried chicken, slaw aur chilli mayo.' },
    art: { kind: 'burger', patty: 'chicken', spicy: true }, variants: single('b3-r', 139), anatomy: burgerAnatomy({ en: 'Spicy chicken fillet', hi: 'स्पाइसी चिकन फ़िले', hinglish: 'Spicy chicken fillet' }) },
  { id: 'b4', slug: 'hunger-hub-double-decker', category: 'burgers', diet: 'veg', tags: ['cheesy', 'filling'], aliases: ['double burger', 'special burger'],
    name: { en: 'Hunger Hub Double Decker', hi: 'हंगर हब डबल डेकर', hinglish: 'Hunger Hub Double Decker' },
    desc: { en: 'Two patties, double cheese, for the seriously hungry.', hi: 'दो पैटी, डबल चीज़ — असली भूख के लिए।', hinglish: 'Do patty, double cheese — asli bhook ke liye.' },
    art: { kind: 'burger', patty: 'double' }, variants: single('b4-r', 169, false) },

  { id: 'm1', slug: 'veg-steamed-momos', category: 'momos', diet: 'veg', featured: true, tags: ['mild', 'light', 'steamed'], aliases: ['veg momo', 'momos'],
    name: { en: 'Veg Steamed Momos', hi: 'वेज स्टीम्ड मोमोज़', hinglish: 'Veg Steamed Momos' },
    desc: { en: 'Soft steamed dumplings with veggie filling and red chutney.', hi: 'सब्ज़ी भरे नरम स्टीम्ड मोमोज़, लाल चटनी के साथ।', hinglish: 'Veggie filling wale soft steamed momos, laal chutney ke saath.' },
    art: { kind: 'momo', style: 'steamed' }, variants: half('m1', 50, 90), anatomy: momoAnatomy({ en: 'Cabbage & veggie filling', hi: 'पत्तागोभी और सब्ज़ी भरावन', hinglish: 'Cabbage & veggie filling' }) },
  { id: 'm2', slug: 'paneer-momos', category: 'momos', diet: 'veg', tags: ['mild', 'steamed', 'cheesy'], aliases: ['paneer momo'],
    name: { en: 'Paneer Momos', hi: 'पनीर मोमोज़', hinglish: 'Paneer Momos' },
    desc: { en: 'Steamed momos packed with spiced paneer.', hi: 'मसालेदार पनीर से भरे स्टीम्ड मोमोज़।', hinglish: 'Masala paneer se bhare steamed momos.' },
    art: { kind: 'momo', style: 'steamed' }, variants: half('m2', 70, 120), anatomy: momoAnatomy({ en: 'Spiced paneer filling', hi: 'मसालेदार पनीर भरावन', hinglish: 'Masala paneer filling' }) },
  { id: 'm3', slug: 'chicken-momos', category: 'momos', diet: 'nonveg', featured: true, tags: ['steamed', 'filling'], aliases: ['chicken momo'],
    name: { en: 'Chicken Steamed Momos', hi: 'चिकन स्टीम्ड मोमोज़', hinglish: 'Chicken Steamed Momos' },
    desc: { en: 'Juicy minced chicken, ginger and garlic in a thin wrapper.', hi: 'रसीला चिकन कीमा, अदरक और लहसुन के साथ।', hinglish: 'Juicy chicken keema, adrak aur lehsun ke saath.' },
    art: { kind: 'momo', style: 'steamed' }, variants: half('m3', 70, 130), anatomy: momoAnatomy({ en: 'Minced chicken filling', hi: 'चिकन कीमा भरावन', hinglish: 'Chicken keema filling' }) },
  { id: 'm4', slug: 'fried-momos', category: 'momos', diet: 'veg', tags: ['crispy', 'filling'], aliases: ['fry momo'],
    name: { en: 'Fried Momos', hi: 'फ्राइड मोमोज़', hinglish: 'Fried Momos' },
    desc: { en: 'Golden deep-fried momos, crunchy outside.', hi: 'सुनहरे तले हुए मोमोज़, बाहर से क्रंची।', hinglish: 'Golden fried momos, bahar se crunchy.' },
    art: { kind: 'momo', style: 'fried' }, variants: half('m4', 60, 110) },
  { id: 'm5', slug: 'kurkure-momos', category: 'momos', diet: 'veg', featured: true, tags: ['crispy', 'spicy'], aliases: ['crunchy momos'],
    name: { en: 'Kurkure Momos', hi: 'कुरकुरे मोमोज़', hinglish: 'Kurkure Momos' },
    desc: { en: 'Crumb-coated and fried for an extra-crunchy bite.', hi: 'क्रम्ब कोटिंग के साथ एक्स्ट्रा क्रंची।', hinglish: 'Crumb coating ke saath extra crunchy.' },
    art: { kind: 'momo', style: 'kurkure' }, variants: half('m5', 80, 140) },
  { id: 'm6', slug: 'tandoori-momos', category: 'momos', diet: 'veg', tags: ['spicy', 'saucy'], aliases: ['tandoori momo'],
    name: { en: 'Tandoori Momos', hi: 'तंदूरी मोमोज़', hinglish: 'Tandoori Momos' },
    desc: { en: 'Tossed in smoky tandoori masala and charred.', hi: 'धुएँदार तंदूरी मसाले में लिपटे।', hinglish: 'Smoky tandoori masale mein lipte.' },
    art: { kind: 'momo', style: 'tandoori' }, variants: half('m6', 90, 160) },

  { id: 's1', slug: 'salted-fries', category: 'sides', diet: 'veg', tags: ['crispy', 'mild', 'light'], aliases: ['french fries'],
    name: { en: 'Classic Salted Fries', hi: 'क्लासिक सॉल्टेड फ्राइज़', hinglish: 'Classic Salted Fries' },
    desc: { en: 'Golden, crispy, lightly salted.', hi: 'सुनहरी, कुरकुरी, हल्का नमक।', hinglish: 'Golden, crispy, halka namak.' },
    art: { kind: 'fries', style: 'salted' }, variants: [v('s1-r', 'Regular', 'रेगुलर', 69), v('s1-l', 'Large', 'लार्ज', 99)] },
  { id: 's2', slug: 'peri-peri-fries', category: 'sides', diet: 'veg', tags: ['crispy', 'spicy'], aliases: ['piri piri fries'],
    name: { en: 'Peri Peri Fries', hi: 'पेरी पेरी फ्राइज़', hinglish: 'Peri Peri Fries' },
    desc: { en: 'Fries dusted with tangy peri peri masala.', hi: 'चटपटे पेरी पेरी मसाले वाली फ्राइज़।', hinglish: 'Tangy peri peri masala wali fries.' },
    art: { kind: 'fries', style: 'peri' }, variants: single('s2-r', 89) },
  { id: 's3', slug: 'cheesy-loaded-fries', category: 'sides', diet: 'veg', tags: ['cheesy', 'filling', 'saucy'], aliases: ['loaded fries', 'cheese fries'],
    name: { en: 'Cheesy Loaded Fries', hi: 'चीज़ी लोडेड फ्राइज़', hinglish: 'Cheesy Loaded Fries' },
    desc: { en: 'Fries smothered in cheese sauce and herbs.', hi: 'चीज़ सॉस और हर्ब्स से लदी फ्राइज़।', hinglish: 'Cheese sauce aur herbs se ladi fries.' },
    art: { kind: 'fries', style: 'cheesy' }, variants: single('s3-r', 119) },

  { id: 'w1', slug: 'paneer-tikka-wrap', category: 'wraps', diet: 'veg', tags: ['spicy', 'filling', 'saucy'], aliases: ['paneer roll'],
    name: { en: 'Paneer Tikka Wrap', hi: 'पनीर टिक्का रैप', hinglish: 'Paneer Tikka Wrap' },
    desc: { en: 'Tikka paneer, onions and mint mayo, rolled tight.', hi: 'टिक्का पनीर, प्याज़ और पुदीना मेयो।', hinglish: 'Tikka paneer, pyaaz aur pudina mayo.' },
    art: { kind: 'wrap' }, variants: single('w1-r', 109) },
  { id: 'w2', slug: 'grilled-veg-sandwich', category: 'wraps', diet: 'veg', tags: ['mild', 'light', 'cheesy'], aliases: ['sandwich'],
    name: { en: 'Grilled Veg Sandwich', hi: 'ग्रिल्ड वेज सैंडविच', hinglish: 'Grilled Veg Sandwich' },
    desc: { en: 'Toasty grilled sandwich with veggies and cheese.', hi: 'सब्ज़ियों और चीज़ के साथ ग्रिल्ड सैंडविच।', hinglish: 'Veggies aur cheese ke saath grilled sandwich.' },
    art: { kind: 'sandwich' }, variants: single('w2-r', 79) },

  { id: 'd1', slug: 'cold-coffee', category: 'shakes', diet: 'veg', tags: ['light', 'mild'], aliases: ['coffee'],
    name: { en: 'Cold Coffee', hi: 'कोल्ड कॉफ़ी', hinglish: 'Cold Coffee' },
    desc: { en: 'Chilled, frothy and creamy.', hi: 'ठंडी, झागदार और क्रीमी।', hinglish: 'Thandi, frothy aur creamy.' },
    art: { kind: 'shake', flavour: 'coffee' }, variants: single('d1-r', 79) },
  { id: 'd2', slug: 'oreo-shake', category: 'shakes', diet: 'veg', tags: ['filling', 'mild'], aliases: ['oreo'],
    name: { en: 'Oreo Thick Shake', hi: 'ओरियो थिक शेक', hinglish: 'Oreo Thick Shake' },
    desc: { en: 'Thick shake blended with cookies.', hi: 'कुकीज़ के साथ गाढ़ा शेक।', hinglish: 'Cookies ke saath thick shake.' },
    art: { kind: 'shake', flavour: 'oreo' }, variants: single('d2-r', 99) },
  { id: 'd3', slug: 'strawberry-shake', category: 'shakes', diet: 'veg', tags: ['light', 'mild'], aliases: ['strawberry'],
    name: { en: 'Strawberry Shake', hi: 'स्ट्रॉबेरी शेक', hinglish: 'Strawberry Shake' },
    desc: { en: 'Sweet, pink and refreshing.', hi: 'मीठा, गुलाबी और ताज़गी भरा।', hinglish: 'Meetha, pink aur refreshing.' },
    art: { kind: 'shake', flavour: 'strawberry' }, variants: single('d3-r', 89) },
];

export const dishById = (id: string) => dishes.find((d) => d.id === id);
export const dishBySlug = (slug: string) => dishes.find((d) => d.slug === slug);
export const findVariant = (variantId: string) => {
  for (const d of dishes) { const vv = d.variants.find((x) => x.id === variantId); if (vv) return { dish: d, variant: vv }; }
  return undefined;
};
export const tx = (l: L10n, lang: Lang) => l[lang] || l.en;
