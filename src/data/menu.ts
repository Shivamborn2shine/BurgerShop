/**
 * MENU — transcribed from the restaurant's printed veg menu (photo, Dec 2026).
 * Items that were blacked out with marker on the card are NOT listed.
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
  | { kind: 'wrap' } | { kind: 'sandwich' }
  | { kind: 'bowl'; fill: BowlFill }
  | { kind: 'thali'; paneer?: boolean }
  | { kind: 'paratha'; style: 'aalu' | 'pyaaz' | 'paneer' | 'lachha' }
  | { kind: 'cup'; drink: 'chai' | 'masala' | 'coffee' | 'chocolate' }
  | { kind: 'shake'; flavour: 'coffee' | 'oreo' | 'strawberry' | 'hazelnut' | 'vanillacoffee' | 'vanilla' | 'banana' | 'chocolate' | 'kitkat' };

export interface Variant { id: string; label: L10n; pricePaise: number; available: boolean }
export interface AnatomyLayer { key: string; label: L10n; note: L10n }
export interface Dish {
  id: string; slug: string; category: string; name: L10n; desc: L10n; diet: Diet;
  tags: string[]; aliases?: string[]; art: Art; variants: Variant[]; featured?: boolean;
  /** On the printed menu but not served yet — shown with a "Coming soon" badge, never addable. */
  comingSoon?: boolean;
  anatomy?: AnatomyLayer[]; // illustrative only until verified
}
export interface Category { id: string; name: L10n; emoji: string }

export const categories: Category[] = [
  { id: 'momos', name: { en: 'Momos', hi: 'मोमोज़', hinglish: 'Momos' }, emoji: '🥟' },
  { id: 'chinese', name: { en: 'Chinese & Pasta', hi: 'चाइनीज़ और पास्ता', hinglish: 'Chinese & Pasta' }, emoji: '🍜' },
  { id: 'shakes', name: { en: 'Cold Coffee & Shakes', hi: 'कोल्ड कॉफ़ी और शेक', hinglish: 'Cold Coffee & Shakes' }, emoji: '🥤' },
  { id: 'burgers', name: { en: 'Burgers, Wraps & Sandwiches', hi: 'बर्गर, रैप और सैंडविच', hinglish: 'Burgers, Wraps & Sandwiches' }, emoji: '🍔' },
  { id: 'snacks', name: { en: 'Fries & Maggi', hi: 'फ्राइज़ और मैगी', hinglish: 'Fries & Maggi' }, emoji: '🍟' },
  { id: 'meals', name: { en: 'Thali & Bowls', hi: 'थाली और बाउल', hinglish: 'Thali & Bowls' }, emoji: '🍛' },
  { id: 'breakfast', name: { en: 'Breakfast & Chai', hi: 'नाश्ता और चाय', hinglish: 'Breakfast & Chai' }, emoji: '🫓' },
  { id: 'soup', name: { en: 'Soups', hi: 'सूप', hinglish: 'Soups' }, emoji: '🥣' },
];

const v = (id: string, en: string, hi: string, rupees: number, available = true): Variant =>
  ({ id, label: { en, hi, hinglish: en }, pricePaise: rupees * 100, available });
const single = (id: string, rupees: number, available = true) => [v(id, 'Regular', 'रेगुलर', rupees, available)];
const soon = (id: string, rupees: number) => single(id, rupees, false);
const pcs = (id: string, h: number, f: number) => [v(`${id}-5`, '5 pcs', '5 पीस', h), v(`${id}-10`, '10 pcs', '10 पीस', f)];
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
  { id: 'm1', slug: 'steam-momos', category: 'momos', diet: 'veg', featured: true, tags: ['steamed', 'mild', 'light', 'snack'], aliases: ['momo', 'steam momo', 'steamed momos'],
    name: { en: 'Steam Momos', hi: 'स्टीम मोमोज़', hinglish: 'Steam Momos' },
    desc: { en: 'Classic steamed veg momos.', hi: 'क्लासिक स्टीम्ड वेज मोमोज़।', hinglish: 'Classic steamed veg momos.' },
    art: { kind: 'momo', style: 'steamed' }, variants: pcs('m1', 40, 80), anatomy: momoAnatomy({ en: 'Veg filling', hi: 'वेज भरावन', hinglish: 'Veg filling' }) },
  { id: 'm2', slug: 'butter-steam-momos', category: 'momos', diet: 'veg', tags: ['steamed', 'mild', 'snack'], aliases: ['butter momo'],
    name: { en: 'Butter Steam Momos', hi: 'बटर स्टीम मोमोज़', hinglish: 'Butter Steam Momos' },
    desc: { en: 'Steamed veg momos with butter.', hi: 'मक्खन के साथ स्टीम्ड वेज मोमोज़।', hinglish: 'Butter wale steamed veg momos.' },
    art: { kind: 'momo', style: 'butter' }, variants: pcs('m2', 50, 100) },
  { id: 'm3', slug: 'fry-momos', category: 'momos', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['fried momos', 'fry momo'],
    name: { en: 'Fry Momos', hi: 'फ्राई मोमोज़', hinglish: 'Fry Momos' },
    desc: { en: 'Fried veg momos.', hi: 'तले हुए वेज मोमोज़।', hinglish: 'Fried veg momos.' },
    art: { kind: 'momo', style: 'fried' }, variants: pcs('m3', 50, 100) },
  { id: 'm4', slug: 'fry-peri-peri-momos', category: 'momos', diet: 'veg', tags: ['crispy', 'spicy', 'snack'], aliases: ['peri peri momos', 'piri piri momo'],
    name: { en: 'Fry Peri Peri Momos', hi: 'फ्राई पेरी पेरी मोमोज़', hinglish: 'Fry Peri Peri Momos' },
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
  { id: 'b1', slug: 'veg-burger', category: 'burgers', diet: 'veg', tags: ['crispy', 'snack'], aliases: ['burger', 'aloo tikki burger'],
    name: { en: 'Veg Burger', hi: 'वेज बर्गर', hinglish: 'Veg Burger' },
    desc: { en: 'Classic veg burger.', hi: 'क्लासिक वेज बर्गर।', hinglish: 'Classic veg burger.' },
    art: { kind: 'burger', patty: 'veg' }, variants: single('b1-r', 50), anatomy: burgerAnatomy({ en: 'Veg patty', hi: 'वेज पैटी', hinglish: 'Veg patty' }) },
  { id: 'b2', slug: 'veg-loaded-cheese-burger', category: 'burgers', diet: 'veg', featured: true, tags: ['cheesy', 'filling', 'snack'], aliases: ['cheese burger'],
    name: { en: 'Veg Loaded Cheese Burger', hi: 'वेज लोडेड चीज़ बर्गर', hinglish: 'Veg Loaded Cheese Burger' },
    desc: { en: 'Veg burger loaded with cheese.', hi: 'चीज़ से भरा वेज बर्गर।', hinglish: 'Cheese se loaded veg burger.' },
    art: { kind: 'burger', patty: 'cheese' }, variants: single('b2-r', 70), anatomy: burgerAnatomy({ en: 'Veg patty', hi: 'वेज पैटी', hinglish: 'Veg patty' }) },
  { id: 'b3', slug: 'vegetable-sandwich', category: 'burgers', diet: 'veg', tags: ['light', 'mild', 'snack'], aliases: ['sandwich', 'veg sandwich'],
    name: { en: 'Vegetable Sandwich', hi: 'वेजिटेबल सैंडविच', hinglish: 'Vegetable Sandwich' },
    desc: { en: 'Veg sandwich.', hi: 'सब्ज़ियों वाला सैंडविच।', hinglish: 'Veggies wala sandwich.' },
    art: { kind: 'sandwich' }, variants: single('b3-r', 70) },
  { id: 'b4', slug: 'potato-sandwich', category: 'burgers', diet: 'veg', tags: ['filling', 'mild', 'snack'], aliases: ['aloo sandwich', 'sandwich'],
    name: { en: 'Potato Sandwich', hi: 'पोटैटो सैंडविच', hinglish: 'Potato Sandwich' },
    desc: { en: 'Potato sandwich.', hi: 'आलू वाला सैंडविच।', hinglish: 'Potato sandwich.' },
    art: { kind: 'sandwich' }, variants: single('b4-r', 70) },
  { id: 'w1', slug: 'potato-wrap', category: 'burgers', diet: 'veg', comingSoon: true, tags: ['filling', 'snack'], aliases: ['aloo wrap', 'wrap'],
    name: { en: 'Potato Wrap', hi: 'पोटैटो रैप', hinglish: 'Potato Wrap' },
    desc: { en: 'Potato wrap.', hi: 'आलू रैप।', hinglish: 'Potato wrap.' },
    art: { kind: 'wrap' }, variants: soon('w1-r', 60) },
  { id: 'w2', slug: 'chana-wrap', category: 'burgers', diet: 'veg', comingSoon: true, tags: ['filling', 'snack'], aliases: ['wrap'],
    name: { en: 'Chana Wrap', hi: 'चना रैप', hinglish: 'Chana Wrap' },
    desc: { en: 'Chana wrap.', hi: 'चना रैप।', hinglish: 'Chana wrap.' },
    art: { kind: 'wrap' }, variants: soon('w2-r', 60) },
  { id: 'w3', slug: 'paneer-wrap', category: 'burgers', diet: 'veg', comingSoon: true, tags: ['filling', 'snack'], aliases: ['wrap'],
    name: { en: 'Paneer Wrap', hi: 'पनीर रैप', hinglish: 'Paneer Wrap' },
    desc: { en: 'Paneer wrap.', hi: 'पनीर रैप।', hinglish: 'Paneer wrap.' },
    art: { kind: 'wrap' }, variants: soon('w3-r', 80) },
  { id: 'c1', slug: 'veg-fried-rice', category: 'chinese', diet: 'veg', tags: ['filling', 'meal'], aliases: ['fried rice', 'rice'],
    name: { en: 'Veg Fried Rice', hi: 'वेज फ्राइड राइस', hinglish: 'Veg Fried Rice' },
    desc: { en: 'Veg fried rice.', hi: 'वेज फ्राइड राइस।', hinglish: 'Veg fried rice.' },
    art: { kind: 'bowl', fill: 'friedrice' }, variants: single('c1-r', 70) },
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
  { id: 'c5', slug: 'white-sauce-pasta', category: 'chinese', diet: 'veg', tags: ['saucy', 'mild', 'cheesy', 'meal'], aliases: ['pasta', 'white pasta'],
    name: { en: 'White Sauce Pasta', hi: 'व्हाइट सॉस पास्ता', hinglish: 'White Sauce Pasta' },
    desc: { en: 'Pasta in white sauce.', hi: 'व्हाइट सॉस में पास्ता।', hinglish: 'White sauce mein pasta.' },
    art: { kind: 'bowl', fill: 'pastawhite' }, variants: single('c5-r', 100) },
  { id: 'c6', slug: 'red-sauce-pasta', category: 'chinese', diet: 'veg', tags: ['saucy', 'meal'], aliases: ['pasta', 'red pasta'],
    name: { en: 'Red Sauce Pasta', hi: 'रेड सॉस पास्ता', hinglish: 'Red Sauce Pasta' },
    desc: { en: 'Pasta in red sauce.', hi: 'रेड सॉस में पास्ता।', hinglish: 'Red sauce mein pasta.' },
    art: { kind: 'bowl', fill: 'pastared' }, variants: single('c6-r', 100) },
  { id: 'c7', slug: 'paneer-fried-rice', category: 'chinese', diet: 'veg', comingSoon: true, tags: ['filling', 'meal'], aliases: ['fried rice'],
    name: { en: 'Paneer Fried Rice', hi: 'पनीर फ्राइड राइस', hinglish: 'Paneer Fried Rice' },
    desc: { en: 'Fried rice with paneer.', hi: 'पनीर फ्राइड राइस।', hinglish: 'Fried rice with paneer.' },
    art: { kind: 'bowl', fill: 'friedrice' }, variants: soon('c7-r', 100) },
  { id: 'c8', slug: 'veg-manchurian', category: 'chinese', diet: 'veg', comingSoon: true, tags: ['saucy', 'spicy', 'meal'], aliases: ['manchurian'],
    name: { en: 'Veg Manchurian', hi: 'वेज मंचूरियन', hinglish: 'Veg Manchurian' },
    desc: { en: 'Veg manchurian.', hi: 'वेज मंचूरियन।', hinglish: 'Veg manchurian.' },
    art: { kind: 'bowl', fill: 'manchurian' }, variants: soon('c8-r', 70) },
  { id: 'c9', slug: 'chilli-paneer', category: 'chinese', diet: 'veg', comingSoon: true, tags: ['spicy', 'saucy', 'meal'], aliases: ['chilly paneer'],
    name: { en: 'Chilli Paneer', hi: 'चिली पनीर', hinglish: 'Chilli Paneer' },
    desc: { en: 'Chilli paneer.', hi: 'चिली पनीर।', hinglish: 'Chilli paneer.' },
    art: { kind: 'bowl', fill: 'chillipaneer' }, variants: soon('c9-r', 100) },
  { id: 's1', slug: 'veg-maggi', category: 'snacks', diet: 'veg', tags: ['mild', 'light', 'snack'], aliases: ['maggi', 'maggie'],
    name: { en: 'Veg Maggi', hi: 'वेज मैगी', hinglish: 'Veg Maggi' },
    desc: { en: 'Veg Maggi noodles.', hi: 'वेज मैगी।', hinglish: 'Veg Maggi.' },
    art: { kind: 'bowl', fill: 'maggi' }, variants: single('s1-r', 50) },
  { id: 's2', slug: 'cheese-maggi', category: 'snacks', diet: 'veg', tags: ['cheesy', 'snack'], aliases: ['maggi', 'maggie', 'cheese maggie'],
    name: { en: 'Cheese Maggi', hi: 'चीज़ मैगी', hinglish: 'Cheese Maggi' },
    desc: { en: 'Maggi with cheese.', hi: 'चीज़ वाली मैगी।', hinglish: 'Cheese wali Maggi.' },
    art: { kind: 'bowl', fill: 'cheesemaggi' }, variants: single('s2-r', 70) },
  { id: 's3', slug: 'salted-fries', category: 'snacks', diet: 'veg', tags: ['crispy', 'mild', 'light', 'snack'], aliases: ['french fries', 'fries'],
    name: { en: 'Salted Fries', hi: 'सॉल्टेड फ्राइज़', hinglish: 'Salted Fries' },
    desc: { en: 'Classic salted fries.', hi: 'क्लासिक सॉल्टेड फ्राइज़।', hinglish: 'Classic salted fries.' },
    art: { kind: 'fries', style: 'salted' }, variants: single('s3-r', 60) },
  { id: 's4', slug: 'peri-peri-fries', category: 'snacks', diet: 'veg', tags: ['crispy', 'spicy', 'snack'], aliases: ['piri piri fries', 'fries'],
    name: { en: 'Peri Peri Fries', hi: 'पेरी पेरी फ्राइज़', hinglish: 'Peri Peri Fries' },
    desc: { en: 'Fries with peri peri.', hi: 'पेरी पेरी वाली फ्राइज़।', hinglish: 'Peri peri wali fries.' },
    art: { kind: 'fries', style: 'peri' }, variants: single('s4-r', 70) },
  { id: 's5', slug: 'loaded-fries', category: 'snacks', diet: 'veg', tags: ['cheesy', 'saucy', 'filling', 'snack'], aliases: ['cheese fries', 'fries'],
    name: { en: 'Loaded Fries', hi: 'लोडेड फ्राइज़', hinglish: 'Loaded Fries' },
    desc: { en: 'Loaded fries.', hi: 'लोडेड फ्राइज़।', hinglish: 'Loaded fries.' },
    art: { kind: 'fries', style: 'cheesy' }, variants: single('s5-r', 80) },
  { id: 's6', slug: 'honey-chilli-fries', category: 'snacks', diet: 'veg', featured: true, tags: ['crispy', 'spicy', 'saucy', 'snack'], aliases: ['honey chilli potato', 'fries'],
    name: { en: 'Honey Chilli Fries', hi: 'हनी चिली फ्राइज़', hinglish: 'Honey Chilli Fries' },
    desc: { en: 'Fries tossed honey-chilli style.', hi: 'हनी चिली स्टाइल फ्राइज़।', hinglish: 'Honey chilli style fries.' },
    art: { kind: 'fries', style: 'honey' }, variants: single('s6-r', 80) },
  { id: 't1', slug: 'veg-thali', category: 'meals', diet: 'veg', tags: ['filling', 'mild', 'meal'], aliases: ['thali', 'lunch', 'dinner'],
    name: { en: 'Veg Thali', hi: 'वेज थाली', hinglish: 'Veg Thali' },
    desc: { en: 'Dal, sabji, 2 roti, rice & salad.', hi: 'दाल, सब्ज़ी, 2 रोटी, चावल और सलाद।', hinglish: 'Dal, sabji, 2 roti, rice aur salad.' },
    art: { kind: 'thali' }, variants: single('t1-r', 70) },
  { id: 't2', slug: 'paneer-thali', category: 'meals', diet: 'veg', featured: true, tags: ['filling', 'meal'], aliases: ['thali', 'paneer', 'lunch', 'dinner'],
    name: { en: 'Paneer Thali', hi: 'पनीर थाली', hinglish: 'Paneer Thali' },
    desc: { en: 'Paneer sabji, rice, roti, salad & raita.', hi: 'पनीर सब्ज़ी, चावल, रोटी, सलाद और रायता।', hinglish: 'Paneer sabji, rice, roti, salad aur raita.' },
    art: { kind: 'thali', paneer: true }, variants: single('t2-r', 100) },
  { id: 't3', slug: 'chole-chawal', category: 'meals', diet: 'veg', tags: ['filling', 'meal'], aliases: ['choli chawal', 'chole rice', 'rajma'],
    name: { en: 'Chole Chawal', hi: 'छोले चावल', hinglish: 'Chole Chawal' },
    desc: { en: 'Chole with steam rice.', hi: 'स्टीम राइस के साथ छोले।', hinglish: 'Steam rice ke saath chole.' },
    art: { kind: 'bowl', fill: 'chole' }, variants: single('t3-r', 60) },
  { id: 't4', slug: 'paneer-with-steam-rice', category: 'meals', diet: 'veg', tags: ['filling', 'meal'], aliases: ['paneer rice'],
    name: { en: 'Paneer with Steam Rice', hi: 'पनीर विद स्टीम राइस', hinglish: 'Paneer with Steam Rice' },
    desc: { en: 'Paneer with steam rice.', hi: 'स्टीम राइस के साथ पनीर।', hinglish: 'Steam rice ke saath paneer.' },
    art: { kind: 'bowl', fill: 'paneerrice' }, variants: single('t4-r', 100) },
  { id: 't5', slug: 'chilli-paneer-bowl', category: 'meals', diet: 'veg', comingSoon: true, tags: ['spicy', 'filling', 'meal'], aliases: ['bowl'],
    name: { en: 'Chilli Paneer Bowl', hi: 'चिली पनीर बाउल', hinglish: 'Chilli Paneer Bowl' },
    desc: { en: 'Chilli paneer bowl.', hi: 'चिली पनीर बाउल।', hinglish: 'Chilli paneer bowl.' },
    art: { kind: 'bowl', fill: 'chillipaneer' }, variants: soon('t5-r', 100) },
  { id: 't6', slug: 'manchurian-bowl', category: 'meals', diet: 'veg', comingSoon: true, tags: ['saucy', 'filling', 'meal'], aliases: ['bowl'],
    name: { en: 'Manchurian Bowl', hi: 'मंचूरियन बाउल', hinglish: 'Manchurian Bowl' },
    desc: { en: 'Manchurian bowl.', hi: 'मंचूरियन बाउल।', hinglish: 'Manchurian bowl.' },
    art: { kind: 'bowl', fill: 'manchurian' }, variants: soon('t6-r', 100) },
  { id: 'p1', slug: 'chai', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['tea', 'cutting'],
    name: { en: 'Chai', hi: 'चाय', hinglish: 'Chai' },
    desc: { en: 'Hot chai.', hi: 'गरम चाय।', hinglish: 'Garam chai.' },
    art: { kind: 'cup', drink: 'chai' }, variants: single('p1-r', 20) },
  { id: 'p2', slug: 'masala-chai', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['masala tea', 'tea'],
    name: { en: 'Masala Chai', hi: 'मसाला चाय', hinglish: 'Masala Chai' },
    desc: { en: 'Masala chai.', hi: 'मसाला चाय।', hinglish: 'Masala chai.' },
    art: { kind: 'cup', drink: 'masala' }, variants: single('p2-r', 30) },
  { id: 'p3', slug: 'coffee', category: 'breakfast', diet: 'veg', tags: ['light', 'drink'], aliases: ['hot coffee'],
    name: { en: 'Coffee', hi: 'कॉफ़ी', hinglish: 'Coffee' },
    desc: { en: 'Hot coffee.', hi: 'गरम कॉफ़ी।', hinglish: 'Garam coffee.' },
    art: { kind: 'cup', drink: 'coffee' }, variants: single('p3-r', 50) },
  { id: 'p4', slug: 'aalu-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['aloo paratha', 'paratha'],
    name: { en: 'Aalu Paratha', hi: 'आलू पराठा', hinglish: 'Aalu Paratha' },
    desc: { en: 'Potato-stuffed paratha.', hi: 'आलू भरा पराठा।', hinglish: 'Aloo bhara paratha.' },
    art: { kind: 'paratha', style: 'aalu' }, variants: single('p4-r', 60) },
  { id: 'p5', slug: 'pyaaz-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['onion paratha', 'pyazz paratha', 'paratha'],
    name: { en: 'Pyaaz Paratha', hi: 'प्याज़ पराठा', hinglish: 'Pyaaz Paratha' },
    desc: { en: 'Onion-stuffed paratha.', hi: 'प्याज़ भरा पराठा।', hinglish: 'Pyaaz bhara paratha.' },
    art: { kind: 'paratha', style: 'pyaaz' }, variants: single('p5-r', 60) },
  { id: 'p6', slug: 'paneer-paratha', category: 'breakfast', diet: 'veg', tags: ['filling', 'meal'], aliases: ['paratha'],
    name: { en: 'Paneer Paratha', hi: 'पनीर पराठा', hinglish: 'Paneer Paratha' },
    desc: { en: 'Paneer-stuffed paratha.', hi: 'पनीर भरा पराठा।', hinglish: 'Paneer bhara paratha.' },
    art: { kind: 'paratha', style: 'paneer' }, variants: single('p6-r', 60) },
  { id: 'p7', slug: 'lachha-paratha', category: 'breakfast', diet: 'veg', tags: ['meal'], aliases: ['lacha paratha', 'paratha'],
    name: { en: 'Lachha Paratha', hi: 'लच्छा पराठा', hinglish: 'Lachha Paratha' },
    desc: { en: 'Layered lachha paratha.', hi: 'परतदार लच्छा पराठा।', hinglish: 'Layered lachha paratha.' },
    art: { kind: 'paratha', style: 'lachha' }, variants: single('p7-r', 50) },
  { id: 'p8', slug: 'dahi', category: 'breakfast', diet: 'veg', tags: ['mild', 'light', 'snack'], aliases: ['curd', 'yogurt'],
    name: { en: 'Dahi', hi: 'दही', hinglish: 'Dahi' },
    desc: { en: 'A bowl of dahi.', hi: 'एक कटोरी दही।', hinglish: 'Ek katori dahi.' },
    art: { kind: 'bowl', fill: 'dahi' }, variants: single('p8-r', 20) },
  { id: 'p9', slug: 'hot-chocolate', category: 'breakfast', diet: 'veg', comingSoon: true, tags: ['drink'], aliases: ['chocolate'],
    name: { en: 'Hot Chocolate', hi: 'हॉट चॉकलेट', hinglish: 'Hot Chocolate' },
    desc: { en: 'Hot chocolate.', hi: 'हॉट चॉकलेट।', hinglish: 'Hot chocolate.' },
    art: { kind: 'cup', drink: 'chocolate' }, variants: soon('p9-r', 60) },
  { id: 'u1', slug: 'vegetable-soup', category: 'soup', diet: 'veg', tags: ['light', 'mild', 'snack'], aliases: ['veg soup', 'soup'],
    name: { en: 'Vegetable Soup', hi: 'वेजिटेबल सूप', hinglish: 'Vegetable Soup' },
    desc: { en: 'Hot vegetable soup.', hi: 'गरम वेजिटेबल सूप।', hinglish: 'Garam vegetable soup.' },
    art: { kind: 'bowl', fill: 'soup' }, variants: single('u1-r', 60) },
  { id: 'u2', slug: 'noodles-soup', category: 'soup', diet: 'veg', tags: ['light', 'snack'], aliases: ['noodle soup', 'soup'],
    name: { en: 'Noodles Soup', hi: 'नूडल्स सूप', hinglish: 'Noodles Soup' },
    desc: { en: 'Soup with noodles.', hi: 'नूडल्स वाला सूप।', hinglish: 'Noodles wala soup.' },
    art: { kind: 'bowl', fill: 'noodlesoup' }, variants: single('u2-r', 60) },
  { id: 'd1', slug: 'classic-cold-coffee', category: 'shakes', diet: 'veg', tags: ['light', 'drink'], aliases: ['cold coffee', 'class cold coffee'],
    name: { en: 'Classic Cold Coffee', hi: 'क्लासिक कोल्ड कॉफ़ी', hinglish: 'Classic Cold Coffee' },
    desc: { en: 'Classic cold coffee.', hi: 'क्लासिक कोल्ड कॉफ़ी।', hinglish: 'Classic cold coffee.' },
    art: { kind: 'shake', flavour: 'coffee' }, variants: single('d1-r', 60) },
  { id: 'd2', slug: 'hazelnut-cold-coffee', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['drink'], aliases: ['cold coffee'],
    name: { en: 'Hazelnut Cold Coffee', hi: 'हेज़लनट कोल्ड कॉफ़ी', hinglish: 'Hazelnut Cold Coffee' },
    desc: { en: 'Cold coffee with hazelnut.', hi: 'हेज़लनट वाली कोल्ड कॉफ़ी।', hinglish: 'Hazelnut wali cold coffee.' },
    art: { kind: 'shake', flavour: 'hazelnut' }, variants: soon('d2-r', 80) },
  { id: 'd3', slug: 'vanilla-cold-coffee', category: 'shakes', diet: 'veg', tags: ['drink'], aliases: ['cold coffee', 'vanila'],
    name: { en: 'Vanilla Cold Coffee', hi: 'वनीला कोल्ड कॉफ़ी', hinglish: 'Vanilla Cold Coffee' },
    desc: { en: 'Cold coffee with vanilla.', hi: 'वनीला वाली कोल्ड कॉफ़ी।', hinglish: 'Vanilla wali cold coffee.' },
    art: { kind: 'shake', flavour: 'vanillacoffee' }, variants: single('d3-r', 80) },
  { id: 'd4', slug: 'vanilla-shake', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['mild', 'drink'], aliases: ['shake', 'vanila shake'],
    name: { en: 'Vanilla Shake', hi: 'वनीला शेक', hinglish: 'Vanilla Shake' },
    desc: { en: 'Vanilla shake.', hi: 'वनीला शेक।', hinglish: 'Vanilla shake.' },
    art: { kind: 'shake', flavour: 'vanilla' }, variants: soon('d4-r', 100) },
  { id: 'd5', slug: 'banana-shake', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['mild', 'drink'], aliases: ['shake'],
    name: { en: 'Banana Shake', hi: 'बनाना शेक', hinglish: 'Banana Shake' },
    desc: { en: 'Banana shake.', hi: 'बनाना शेक।', hinglish: 'Banana shake.' },
    art: { kind: 'shake', flavour: 'banana' }, variants: soon('d5-r', 60) },
  { id: 'd6', slug: 'chocolate-shake', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['drink'], aliases: ['shake'],
    name: { en: 'Chocolate Shake', hi: 'चॉकलेट शेक', hinglish: 'Chocolate Shake' },
    desc: { en: 'Chocolate shake.', hi: 'चॉकलेट शेक।', hinglish: 'Chocolate shake.' },
    art: { kind: 'shake', flavour: 'chocolate' }, variants: soon('d6-r', 100) },
  { id: 'd7', slug: 'oreo-shake', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['drink'], aliases: ['shake'],
    name: { en: 'Oreo Shake', hi: 'ओरियो शेक', hinglish: 'Oreo Shake' },
    desc: { en: 'Oreo shake.', hi: 'ओरियो शेक।', hinglish: 'Oreo shake.' },
    art: { kind: 'shake', flavour: 'oreo' }, variants: soon('d7-r', 100) },
  { id: 'd8', slug: 'kitkat-shake', category: 'shakes', diet: 'veg', comingSoon: true, tags: ['drink'], aliases: ['shake', 'kit kat'],
    name: { en: 'KitKat Shake', hi: 'किटकैट शेक', hinglish: 'KitKat Shake' },
    desc: { en: 'KitKat shake.', hi: 'किटकैट शेक।', hinglish: 'KitKat shake.' },
    art: { kind: 'shake', flavour: 'kitkat' }, variants: soon('d8-r', 100) },
];

/**
 * Owner: momos, cold coffee, noodles and pasta are ordered most often.
 * This order drives the "Most ordered" section, the home featured row, the review picker and
 * tie-breaks everywhere; every other dish keeps its printed-menu order.
 */
export const POPULAR = ['m1', 'm5', 'm3', 'm4', 'm2', 'm6', 'd1', 'd3', 'c3', 'c2', 'c4', 'c5', 'c6'];
const rank = (id: string) => { const i = POPULAR.indexOf(id); return i < 0 ? Infinity : i; };
export const isPopular = (id: string) => POPULAR.includes(id);
/** Stable sort: popular dishes first (in POPULAR order), the rest exactly as printed. */
export const dishes: Dish[] = [...MENU].sort((a, b) => rank(a.id) - rank(b.id));
export const popularDishes = () => POPULAR.map((id) => dishes.find((d) => d.id === id)!).filter((d) => d && !d.comingSoon);

export const dishById = (id: string) => dishes.find((d) => d.id === id);
export const dishBySlug = (slug: string) => dishes.find((d) => d.slug === slug);
export const findVariant = (variantId: string) => {
  for (const d of dishes) { const vv = d.variants.find((x) => x.id === variantId); if (vv) return { dish: d, variant: vv }; }
  return undefined;
};
export const tx = (l: L10n, lang: Lang) => l[lang] || l.en;
