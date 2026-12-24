const chip = (id: string, en: string, hi: string, hinglish: string) => ({
  id,
  say: { en: [en], hi: [hi], hinglish: [hinglish] },
});
export const chips = {
  GOOD: [chip('care', 'the stylist listened to me', 'स्टाइलिस्ट ने मेरी बात सुनी', 'stylist ne meri baat suni')],
  BAD: [chip('wait', 'the wait was long', 'इंतज़ार लंबा था', 'wait lamba tha')],
  MOODS: [],
  CLOSERS: [],
  HIGHLIGHTS: {},
};
