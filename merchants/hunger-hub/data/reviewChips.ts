import type { Lang } from './menu';

/** Each chip is a first-person STATEMENT the customer chooses. The composer only
 *  ever turns chosen statements into sentences — it never adds new claims. */
export interface Chip { id: string; emoji: string; label: Record<Lang, string>; say: Record<Lang, string[]> }

export const MOODS = ['loved', 'good', 'mixed', 'meh'] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_EMOJI: Record<Mood, string> = { loved: '😍', good: '🙂', mixed: '😐', meh: '😕' };

export const GOOD: Chip[] = [
  { id: 'taste', emoji: '😋', label: { en: 'Amazing taste', hi: 'लाजवाब स्वाद', hinglish: 'Mast taste' },
    say: { en: ['the food tasted amazing', 'everything was full of flavour', 'the taste was spot on'], hi: ['खाने का स्वाद लाजवाब था', 'हर चीज़ स्वाद से भरपूर थी'], hinglish: ['taste ekdum mast tha', 'khaana bahut tasty tha', 'flavour ekdum on point tha'] } },
  { id: 'fresh', emoji: '🌿', label: { en: 'Fresh & hot', hi: 'ताज़ा और गरम', hinglish: 'Fresh & garam' },
    say: { en: ['everything was served fresh and hot', 'you can tell the food is made fresh'], hi: ['सब कुछ ताज़ा और गरमागरम परोसा गया', 'खाना एकदम ताज़ा बना हुआ था'], hinglish: ['sab kuch fresh aur garma-garam serve hua', 'khaana ekdum fresh bana hua tha'] } },
  { id: 'quality', emoji: '⭐', label: { en: 'Top quality', hi: 'बढ़िया क्वालिटी', hinglish: 'Top quality' },
    say: { en: ['the quality was top-notch', 'the ingredients felt really good quality'], hi: ['क्वालिटी बहुत बढ़िया थी', 'इंग्रेडिएंट्स की क्वालिटी अच्छी लगी'], hinglish: ['quality top-notch thi', 'ingredients ki quality kaafi achhi lagi'] } },
  { id: 'portion', emoji: '🍽️', label: { en: 'Generous portions', hi: 'भरपूर मात्रा', hinglish: 'Badi portion' },
    say: { en: ['the portions were generous', 'portion sizes were really filling'], hi: ['मात्रा भरपूर थी', 'पोर्शन से पेट भर गया'], hinglish: ['portion kaafi badi thi', 'portion se pet bhar gaya'] } },
  { id: 'presentation', emoji: '📸', label: { en: 'Great presentation', hi: 'सुंदर प्रेज़ेंटेशन', hinglish: 'Badhiya presentation' },
    say: { en: ['the presentation was lovely', 'the food looked as good as it tasted'], hi: ['खाने की प्रेज़ेंटेशन बहुत सुंदर थी'], hinglish: ['presentation kaafi achhi thi', 'khaana dikhne mein bhi utna hi achha tha'] } },
  { id: 'service', emoji: '🤝', label: { en: 'Friendly staff', hi: 'अच्छा स्टाफ़', hinglish: 'Friendly staff' },
    say: { en: ['the staff were friendly and helpful', 'service was warm and polite'], hi: ['स्टाफ़ बहुत मिलनसार और मददगार था', 'सर्विस विनम्र और अच्छी थी'], hinglish: ['staff bahut friendly aur helpful tha', 'service kaafi polite thi'] } },
  { id: 'quick', emoji: '⚡', label: { en: 'Quick service', hi: 'जल्दी सर्विस', hinglish: 'Fast service' },
    say: { en: ['the food came out quickly', 'service was quick'], hi: ['खाना जल्दी आ गया', 'सर्विस तेज़ थी'], hinglish: ['khaana jaldi aa gaya', 'service fast thi'] } },
  { id: 'value', emoji: '💰', label: { en: 'Value for money', hi: 'पैसा वसूल', hinglish: 'Paisa vasool' },
    say: { en: ['it was great value for money', 'prices felt very fair for what you get'], hi: ['पैसा वसूल था', 'कीमत के हिसाब से बढ़िया'], hinglish: ['ekdum paisa vasool tha', 'price ke hisaab se kaafi worth it tha'] } },
  { id: 'clean', emoji: '✨', label: { en: 'Clean place', hi: 'साफ़-सुथरी जगह', hinglish: 'Saaf jagah' },
    say: { en: ['the place was clean', 'hygiene looked well taken care of'], hi: ['जगह साफ़-सुथरी थी'], hinglish: ['jagah saaf-suthri thi', 'hygiene ka dhyaan rakha gaya tha'] } },
  { id: 'vibe', emoji: '🎶', label: { en: 'Great vibe', hi: 'अच्छा माहौल', hinglish: 'Achhi vibe' },
    say: { en: ['the vibe was relaxed and fun', 'it’s a nice place to hang out'], hi: ['माहौल बहुत अच्छा था', 'दोस्तों के साथ बैठने की अच्छी जगह है'], hinglish: ['vibe kaafi chill thi', 'hangout ke liye achhi jagah hai'] } },
];

export const CLOSERS: Chip[] = [
  { id: 'comeback', emoji: '🔁', label: { en: 'I’d come back', hi: 'फिर आऊँगा/आऊँगी', hinglish: 'Phir aaunga/aaungi' },
    say: { en: ['I’d definitely come back', 'Will be back for more'], hi: ['मैं ज़रूर दोबारा आना चाहूँगा/चाहूँगी'], hinglish: ['Pakka dobara aayenge', 'Phir se zaroor aana hai'] } },
  { id: 'recommend', emoji: '👍', label: { en: 'I’d recommend it', hi: 'सबको सुझाऊँगा/सुझाऊँगी', hinglish: 'Recommend karunga' },
    say: { en: ['I’d recommend it to anyone nearby', 'Recommended if you’re around'], hi: ['आस-पास हों तो ज़रूर जाएँ'], hinglish: ['Aas-paas ho toh zaroor try karo', 'Highly recommended'] } },
];

export const BAD: Chip[] = [
  { id: 'slow', emoji: '⏳', label: { en: 'Long wait', hi: 'लंबा इंतज़ार', hinglish: 'Wait lamba tha' },
    say: { en: ['the wait was a bit long', 'the food took longer than expected'], hi: ['इंतज़ार थोड़ा लंबा था'], hinglish: ['wait thoda lamba tha', 'khaana aane mein time laga'] } },
  { id: 'temp', emoji: '🌡️', label: { en: 'Food could be hotter', hi: 'खाना और गरम होना चाहिए', hinglish: 'Khaana thanda tha' },
    say: { en: ['the food could have been hotter', 'my food arrived a little cold'], hi: ['खाना थोड़ा और गरम हो सकता था'], hinglish: ['khaana thoda aur garam ho sakta tha'] } },
  { id: 'spice', emoji: '🌶️', label: { en: 'Spice level off', hi: 'मसाला ठीक नहीं', hinglish: 'Spice level off' },
    say: { en: ['the spice level wasn’t quite to my taste', 'the seasoning could be better balanced'], hi: ['मसाले का स्तर मेरे स्वाद का नहीं था'], hinglish: ['spice level mere taste ka nahi tha'] } },
  { id: 'pricey', emoji: '💸', label: { en: 'A bit pricey', hi: 'थोड़ा महँगा', hinglish: 'Thoda mehenga' },
    say: { en: ['it felt a bit pricey', 'prices could be a little lower'], hi: ['थोड़ा महँगा लगा'], hinglish: ['thoda mehenga laga'] } },
  { id: 'small', emoji: '🤏', label: { en: 'Small portions', hi: 'कम मात्रा', hinglish: 'Portion chhoti' },
    say: { en: ['the portions could be bigger', 'portion size felt small'], hi: ['मात्रा थोड़ी कम लगी'], hinglish: ['portion thodi chhoti lagi'] } },
  { id: 'seating', emoji: '🪑', label: { en: 'Seating / crowd', hi: 'बैठने की जगह', hinglish: 'Seating kam' },
    say: { en: ['seating was limited when it got busy', 'it got quite crowded'], hi: ['भीड़ में बैठने की जगह कम पड़ी'], hinglish: ['rush mein seating kam pad gayi'] } },
  { id: 'attention', emoji: '🙋', label: { en: 'Service attention', hi: 'सर्विस पर ध्यान', hinglish: 'Service slow' },
    say: { en: ['the staff seemed too busy to check in', 'service could be more attentive'], hi: ['सर्विस थोड़ी और ध्यान देने वाली हो सकती थी'], hinglish: ['staff thoda busy laga, service aur attentive ho sakti thi'] } },
];

/** Positive dish-specific statements, shown only for categories the guest tried. */
export const HIGHLIGHTS: Record<string, Chip[]> = {
  burgers: [
    { id: 'h-patty', emoji: '🍔', label: { en: 'Juicy patty', hi: 'रसीली पैटी', hinglish: 'Juicy patty' }, say: { en: ['the patty was juicy and well-cooked'], hi: ['बर्गर की पैटी रसीली और अच्छी तरह पकी थी'], hinglish: ['burger ki patty juicy aur perfectly cooked thi'] } },
    { id: 'h-bun', emoji: '🥯', label: { en: 'Soft fresh bun', hi: 'नरम ताज़ा बन', hinglish: 'Soft bun' }, say: { en: ['the bun was soft and fresh'], hi: ['बन नरम और ताज़ा था'], hinglish: ['bun soft aur fresh tha'] } },
    { id: 'h-cheese', emoji: '🧀', label: { en: 'Loaded with cheese', hi: 'भरपूर चीज़', hinglish: 'Cheese loaded' }, say: { en: ['the burger was loaded with cheese'], hi: ['बर्गर में भरपूर चीज़ था'], hinglish: ['burger cheese se loaded tha'] } },
    { id: 'h-sauce', emoji: '🥫', label: { en: 'Great sauces', hi: 'बढ़िया सॉस', hinglish: 'Sauces mast' }, say: { en: ['the sauces really tied the burger together'], hi: ['सॉस ने बर्गर का मज़ा बढ़ा दिया'], hinglish: ['sauces ne burger ka maza double kar diya'] } },
  ],
  momos: [
    { id: 'h-wrap', emoji: '🥟', label: { en: 'Soft thin wrappers', hi: 'पतले नरम रैपर', hinglish: 'Soft wrappers' }, say: { en: ['the momo wrappers were thin and soft'], hi: ['मोमोज़ के रैपर पतले और नरम थे'], hinglish: ['momos ke wrappers patle aur soft the'] } },
    { id: 'h-gravy', emoji: '🥣', label: { en: 'Creamy white gravy', hi: 'क्रीमी व्हाइट ग्रेवी', hinglish: 'Creamy gravy' }, say: { en: ['the white gravy momos were creamy and rich'], hi: ['व्हाइट ग्रेवी मोमोज़ क्रीमी थे'], hinglish: ['white gravy momos ekdum creamy the'] } },
    { id: 'h-filling', emoji: '🥬', label: { en: 'Flavourful filling', hi: 'स्वादिष्ट भरावन', hinglish: 'Tasty filling' }, say: { en: ['the momo filling was full of flavour'], hi: ['मोमोज़ की भरावन स्वादिष्ट थी'], hinglish: ['momos ki filling bahut tasty thi'] } },
    { id: 'h-chutney', emoji: '🌶️', label: { en: 'Killer chutney', hi: 'कमाल की चटनी', hinglish: 'Chutney kamaal' }, say: { en: ['the red chutney was the star'], hi: ['लाल चटनी कमाल की थी'], hinglish: ['laal chutney toh kamaal thi'] } },
    { id: 'h-crunch', emoji: '✨', label: { en: 'Super crunchy', hi: 'बहुत कुरकुरे', hinglish: 'Super crunchy' }, say: { en: ['the fried momos were perfectly crunchy'], hi: ['फ्राइड मोमोज़ एकदम कुरकुरे थे'], hinglish: ['fried momos ekdum crunchy the'] } },
  ],
  fries: [
    { id: 'h-fries', emoji: '🍟', label: { en: 'Crispy fries', hi: 'कुरकुरी फ्राइज़', hinglish: 'Crispy fries' }, say: { en: ['the fries were crispy and golden'], hi: ['फ्राइज़ कुरकुरी और सुनहरी थीं'], hinglish: ['fries crispy aur golden thi'] } },
    { id: 'h-masala', emoji: '🔥', label: { en: 'Perfect seasoning', hi: 'परफ़ेक्ट मसाला', hinglish: 'Masala perfect' }, say: { en: ['the seasoning on the fries was perfect'], hi: ['फ्राइज़ पर मसाला एकदम सही था'], hinglish: ['fries pe masala ekdum perfect tha'] } },
  ],
  pasta: [
    { id: 'h-pasta', emoji: '🍝', label: { en: 'Creamy pasta', hi: 'क्रीमी पास्ता', hinglish: 'Creamy pasta' }, say: { en: ['the pasta was rich and saucy'], hi: ['पास्ता क्रीमी और सॉस से भरपूर था'], hinglish: ['pasta creamy aur saucy tha'] } },
    { id: 'h-maggi', emoji: '🍜', label: { en: 'Maggi like home', hi: 'घर जैसी मैगी', hinglish: 'Ghar jaisi Maggi' }, say: { en: ['the Maggi tasted just like home'], hi: ['मैगी बिल्कुल घर जैसी लगी'], hinglish: ['Maggi bilkul ghar jaisi thi'] } },
  ],
  chinese: [
    { id: 'h-wok', emoji: '🥢', label: { en: 'Great wok flavour', hi: 'बढ़िया चाइनीज़ स्वाद', hinglish: 'Mast Chinese taste' }, say: { en: ['the noodles had a great wok flavour'], hi: ['नूडल्स का चाइनीज़ स्वाद बढ़िया था'], hinglish: ['noodles ka Chinese taste ekdum mast tha'] } },
    { id: 'h-notoily', emoji: '🍜', label: { en: 'Not too oily', hi: 'ज़्यादा तेल नहीं', hinglish: 'Zyada oily nahi' }, say: { en: ['it wasn’t too oily'], hi: ['ज़्यादा तेल वाला नहीं था'], hinglish: ['zyada oily nahi tha'] } },
  ],
  bowls: [
    { id: 'h-homely', emoji: '🍛', label: { en: 'Homely taste', hi: 'घर जैसा स्वाद', hinglish: 'Ghar jaisa taste' }, say: { en: ['the bowl tasted homely'], hi: ['बाउल का स्वाद घर जैसा था'], hinglish: ['bowl ka taste ghar jaisa tha'] } },
    { id: 'h-fullmeal', emoji: '😌', label: { en: 'Proper full meal', hi: 'पूरा भरपेट खाना', hinglish: 'Pet bhar khaana' }, say: { en: ['it was a proper, filling meal'], hi: ['पूरा भरपेट खाना था'], hinglish: ['pet bhar ke khaana mila'] } },
  ],
  breakfast: [
    { id: 'h-chai', emoji: '☕', label: { en: 'Kadak chai', hi: 'कड़क चाय', hinglish: 'Kadak chai' }, say: { en: ['the chai was perfectly kadak'], hi: ['चाय एकदम कड़क थी'], hinglish: ['chai ekdum kadak thi'] } },
    { id: 'h-paratha', emoji: '🫓', label: { en: 'Hot fresh parathas', hi: 'गरम ताज़े पराठे', hinglish: 'Garam paratha' }, say: { en: ['the parathas came hot and fresh'], hi: ['पराठे गरम और ताज़े थे'], hinglish: ['parathe garma-garam aur fresh the'] } },
  ],
  soup: [
    { id: 'h-soup', emoji: '🥣', label: { en: 'Comforting soup', hi: 'सुकून भरा सूप', hinglish: 'Comfort soup' }, say: { en: ['the soup was hot and comforting'], hi: ['सूप गरम और सुकून भरा था'], hinglish: ['soup garam aur comforting tha'] } },
  ],
  wraps: [
    { id: 'h-wrapfill', emoji: '🌯', label: { en: 'Generous filling', hi: 'भरपूर भरावन', hinglish: 'Bharpoor filling' }, say: { en: ['the wrap was generously filled'], hi: ['रैप में भरपूर भरावन था'], hinglish: ['wrap mein bharpoor filling thi'] } },
  ],
  sandwiches: [
    { id: 'h-toasted', emoji: '🥪', label: { en: 'Nicely toasted', hi: 'अच्छे से सेका हुआ', hinglish: 'Badhiya toasted' }, say: { en: ['the sandwich was nicely toasted'], hi: ['सैंडविच अच्छे से सेका हुआ था'], hinglish: ['sandwich badhiya toasted tha'] } },
  ],
  specials: [
    { id: 'h-chaap', emoji: '🍢', label: { en: 'Soft creamy chaap', hi: 'नरम क्रीमी चाप', hinglish: 'Soft creamy chaap' }, say: { en: ['the malai chaap was soft and creamy'], hi: ['मलाई चाप नरम और क्रीमी थी'], hinglish: ['malai chaap soft aur creamy thi'] } },
    { id: 'h-roll', emoji: '✨', label: { en: 'Crispy rolls & kababs', hi: 'कुरकुरे रोल और कबाब', hinglish: 'Crispy rolls & kabab' }, say: { en: ['the spring rolls and kababs were crispy'], hi: ['स्प्रिंग रोल और कबाब कुरकुरे थे'], hinglish: ['spring rolls aur kabab crispy the'] } },
  ],
};
export const ALL_CHIPS: Chip[] = [...GOOD, ...CLOSERS, ...BAD, ...Object.values(HIGHLIGHTS).flat()];
export const chipById = (id: string) => ALL_CHIPS.find((c) => c.id === id);
