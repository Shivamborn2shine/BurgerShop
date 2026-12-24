import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createComposer, hasSubstance, join, pick, type ReviewInput } from '../../src/core/composeReview';
import { createReviewApi } from '../../src/core/reviewApi';
import { fingerprint } from '../../src/core/reviewMemory';
import { config, services } from './config';
import { chips } from './vocabulary';
import './style.css';

type Visit = ReviewInput & { services: string[] };
const blank = { en: [''], hi: [''], hinglish: [''] };
const { business } = config;
const compose = createComposer<Visit>({
  ...chips,
  FIRST_GOOD: blank,
  ALSO: blank,
  BUT: blank,
  opening(i, r) {
    const list = join(
      services.filter((s) => i.services.includes(s.id)).map((s) => s.name.toLowerCase()),
      'en',
    );
    const purpose = list ? ' for ' + list : '';
    return [pick(r, ['I visited', 'I went to', 'I stopped by']) + ' ' + business.name + purpose + '.'];
  },
});
const { generateReview } = createReviewApi(compose);
const shown = new Set<string>();
function Salon() {
  const [input, set] = useState<Visit>({
    services: [],
    good: [],
    bad: [],
    highlights: [],
    note: '',
    mood: null,
    lang: 'en',
    length: 'short',
  });
  const [text, edit] = useState<string | null>(null);
  const [busy, wait] = useState(false);
  function option(field: 'services' | 'good' | 'bad', id: string, label: string) {
    const values = input[field];
    return (
      <label key={id} className="flex gap-3 py-2">
        <input
          type="checkbox"
          checked={values.includes(id)}
          onChange={(e) => {
            edit(null);
            set({ ...input, [field]: e.target.checked ? [...values, id] : values.filter((v) => v !== id) });
          }}
        />
        {label}
      </label>
    );
  }
  async function write() {
    wait(true);
    const draft = await generateReview(input, shown.size, (t) => shown.has(fingerprint(t)));
    shown.add(fingerprint(draft.text));
    edit(draft.text);
    wait(false);
  }
  return (
    <main className="mx-auto max-w-lg space-y-6 px-6 py-12">
      <p className="text-sm uppercase tracking-widest text-plum">Fictional business · Sample catalogue</p>
      <h1 className="font-display text-5xl">{business.name}</h1>
      <fieldset disabled={busy} className="space-y-4">
        <legend className="font-display text-2xl">Services</legend>
        <div>{services.map((s) => option('services', s.id, s.name))}</div>
        <h2 className="font-display text-2xl">Your visit (optional)</h2>
        <div>
          {(['good', 'bad'] as const).map((k) =>
            chips[k === 'good' ? 'GOOD' : 'BAD'].map((c) => option(k, c.id, c.say.en[0])),
          )}
        </div>
        <textarea
          aria-label="Personal note"
          placeholder="Your own words (three or more words)"
          maxLength={300}
          value={input.note}
          onChange={(e) => {
            edit(null);
            set({ ...input, note: e.target.value });
          }}
        />
        <button disabled={!hasSubstance(input)} onClick={write}>
          {busy ? 'Writing…' : text === null ? 'Draft a review' : 'Try another version'}
        </button>
      </fieldset>
      {text !== null && (
        <label className="block">
          Your editable draft · Nothing is posted
          <textarea rows={5} value={text} onChange={(e) => edit(e.target.value)} />
        </label>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Salon />);
