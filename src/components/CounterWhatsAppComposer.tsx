import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  Send,
  User,
  Users,
} from 'lucide-react';
import {
  buildMarketingWhatsAppUrl,
  maskMobile,
  normalizeMobile,
  type CustomerProfile,
  type CustomWhatsAppSendResult,
  type WhatsAppActiveWindow,
  type WhatsAppOptOutSummary,
} from '../lib/orderTypes';
import { sendCustomWhatsAppViaApi } from '../lib/orderApi';

type AudienceMode = 'single' | 'group';
type GroupFilter =
  | 'opted_in'
  | 'repeat'
  | 'momos'
  | 'burgers_fries'
  | 'winback'
  | 'vip';

const GROUP_LABELS: Record<GroupFilter, string> = {
  opted_in: 'All Opted-In',
  repeat: 'Repeat Regulars',
  momos: 'Momo Lovers',
  burgers_fries: 'Burger & Fries',
  winback: 'Win-Back 14d+',
  vip: 'High Spenders',
};

const MESSAGE_PRESETS: { label: string; text: string }[] = [
  {
    label: 'Order Update',
    text: 'Hi {name}! Quick update from The Hunger Hub — please check in at the counter whenever you are ready. 🥟',
  },
  {
    label: 'Fresh Batch',
    text: 'Hey {name}! A fresh hot batch of {dish} just came off the pan at The Hunger Hub. Drop by! 🔥',
  },
  {
    label: 'We Miss You',
    text: 'Hey {name}, we miss you at The Hunger Hub! Come grab your favourite {dish} soon. 💛',
  },
  {
    label: 'Thank You',
    text: 'Thanks for visiting The Hunger Hub, {name}! Hope you loved your {dish} — see you again soon! 😊',
  },
  { label: 'Blank', text: '' },
];

function renderCustomMessage(
  template: string,
  guest: { name: string; favoriteDish: string; visits: number }
): string {
  return template
    .replace(/\{name\}/gi, guest.name.trim() || 'there')
    .replace(/\{dish\}/gi, guest.favoriteDish.trim() || 'favourite dish')
    .replace(/\{visits\}/gi, String(guest.visits || 1))
    .trim();
}

function matchesGroup(c: CustomerProfile, group: GroupFilter): boolean {
  if (!c.marketingConsent) return false;
  switch (group) {
    case 'opted_in':
      return true;
    case 'repeat':
      return c.visits >= 2;
    case 'momos':
      return c.segments.includes('momos');
    case 'burgers_fries':
      return c.segments.includes('burgers_fries');
    case 'winback':
      return c.segments.includes('winback');
    case 'vip':
      return c.segments.includes('vip');
  }
}

export function CounterWhatsAppComposer({
  customers,
  optOuts,
  activeWindows,
  isLiveBackend,
  onAfterApiSend,
}: {
  customers: CustomerProfile[];
  optOuts: WhatsAppOptOutSummary[];
  activeWindows: WhatsAppActiveWindow[];
  isLiveBackend: boolean;
  onAfterApiSend: () => void;
}) {
  const [mode, setMode] = useState<AudienceMode>('single');
  const [singleName, setSingleName] = useState('');
  const [singleMobile, setSingleMobile] = useState('');
  const [singleDish, setSingleDish] = useState('');

  const [group, setGroup] = useState<GroupFilter>('opted_in');
  const [deselected, setDeselected] = useState<Set<string>>(new Set());

  const [draft, setDraft] = useState(MESSAGE_PRESETS[0].text);
  const [waOpened, setWaOpened] = useState<Set<string>>(new Set());

  const [allowUnrecordedSingle, setAllowUnrecordedSingle] = useState(false);
  const [apiBusy, setApiBusy] = useState(false);
  const [apiFeedback, setApiFeedback] = useState('');
  const [apiError, setApiError] = useState('');
  const [apiResults, setApiResults] = useState<CustomWhatsAppSendResult[]>([]);

  const optOutLast4Set = useMemo(
    () => new Set(optOuts.map((o) => o.mobile_last4).filter(Boolean)),
    [optOuts]
  );

  const openWindowLast4Set = useMemo(
    () => new Set(activeWindows.map((w) => w.mobile_last4).filter(Boolean)),
    [activeWindows]
  );

  const groupCandidates = useMemo(
    () => customers.filter((c) => matchesGroup(c, group)),
    [customers, group]
  );

  const selectedGroupGuests = useMemo(
    () => groupCandidates.filter((c) => !deselected.has(c.mobile)),
    [groupCandidates, deselected]
  );

  const singleNormalized = normalizeMobile(singleMobile);

  const targetList = useMemo(() => {
    if (mode === 'single') {
      if (!singleNormalized) return [];
      const hit = customers.find((c) => c.mobile === singleNormalized);
      return [
        {
          mobile: singleNormalized,
          name: singleName.trim() || hit?.name || 'Guest',
          favoriteDish: singleDish.trim() || hit?.favoriteDish || 'favourite dish',
          visits: hit?.visits ?? 1,
        },
      ];
    }
    return selectedGroupGuests.slice(0, 25).map((c) => ({
      mobile: c.mobile,
      name: c.name,
      favoriteDish: c.favoriteDish,
      visits: c.visits,
    }));
  }, [mode, singleNormalized, singleName, singleDish, customers, selectedGroupGuests]);

  const previewText = useMemo(() => {
    const sample = targetList[0] ?? {
      name: 'Shivam',
      favoriteDish: 'Steamed Momos',
      visits: 3,
    };
    return renderCustomMessage(draft, sample) || 'Your message preview will appear here…';
  }, [draft, targetList]);

  const insertVar = (token: string) => {
    setDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`.slice(0, 1000));
  };

  const toggleGuest = (mobile: string) => {
    setDeselected((prev) => {
      const next = new Set(prev);
      if (next.has(mobile)) next.delete(mobile);
      else next.add(mobile);
      return next;
    });
  };

  const selectAllGroup = () => setDeselected(new Set());
  const selectNoneGroup = () => setDeselected(new Set(groupCandidates.map((c) => c.mobile)));

  const handlePickExisting = (mobile: string) => {
    const c = customers.find((x) => x.mobile === mobile);
    if (!c) return;
    setSingleName(c.name);
    setSingleMobile(c.mobile);
    setSingleDish(c.favoriteDish);
  };

  const handleSendViaApi = async () => {
    if (!targetList.length || !draft.trim() || apiBusy) return;
    setApiError('');
    setApiFeedback('');
    setApiResults([]);
    setApiBusy(true);
    try {
      const payload = targetList.map((t) => ({
        mobile: t.mobile,
        message: renderCustomMessage(draft, t),
      }));
      const res = await sendCustomWhatsAppViaApi(
        payload,
        mode === 'single' && allowUnrecordedSingle
      );
      if (!res.ok) {
        setApiError(res.message);
        return;
      }
      setApiResults(res.results);
      setApiFeedback(
        `Done: ${res.summary.sent} sent · ${res.summary.skipped} skipped · ${res.summary.failed} failed${
          res.summary.ambiguous ? ` · ${res.summary.ambiguous} unconfirmed` : ''
        }`
      );
      onAfterApiSend();
    } finally {
      setApiBusy(false);
    }
  };

  const markOpened = (mobile: string) => {
    setWaOpened((prev) => new Set(prev).add(mobile));
  };

  const activeWindowTargetCount = targetList.filter((t) =>
    openWindowLast4Set.has(t.mobile.slice(-4))
  ).length;

  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="h-display text-xl">Custom Message Composer</h2>
          <p className="text-xs text-brown">
            Send personalized messages to <strong>1 customer</strong> or a <strong>group</strong> — free via <strong>WA App Queue</strong> (everyone, ₹0) or via <strong>Meta API</strong> (₹0 inside open 24h windows).
          </p>
        </div>

        <div className="inline-flex rounded-full border border-line bg-cream p-1">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              mode === 'single' ? 'bg-char text-cream' : 'text-brown hover:text-char'
            }`}
          >
            <User className="h-3.5 w-3.5" /> Single
          </button>
          <button
            type="button"
            onClick={() => setMode('group')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              mode === 'group' ? 'bg-char text-cream' : 'text-brown hover:text-char'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Group
          </button>
        </div>
      </div>

      {/* Audience Selection */}
      {mode === 'single' ? (
        <div className="space-y-2 rounded-2xl bg-cream/60 p-3.5">
          {customers.length > 0 && (
            <div>
              <label className="mb-1 block text-[10px] font-extrabold uppercase tracking-wider text-brown">
                Quick-pick from Customers (optional)
              </label>
              <select
                value=""
                onChange={(e) => handlePickExisting(e.target.value)}
                className="h-9 w-full rounded-xl border border-line bg-paper px-3 text-xs font-bold outline-none focus:border-red"
              >
                <option value="">Choose a past guest…</option>
                {customers.slice(0, 60).map((c) => (
                  <option key={c.mobile} value={c.mobile}>
                    {c.name} · {maskMobile(c.mobile)} ({c.visits} visits{c.favoriteDish ? ` · ${c.favoriteDish}` : ''})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={singleName}
              onChange={(e) => setSingleName(e.target.value)}
              placeholder="Customer name"
              className="h-10 rounded-xl border border-line bg-paper px-3 text-sm font-semibold outline-none focus:border-red"
            />
            <input
              type="tel"
              inputMode="numeric"
              value={singleMobile}
              onChange={(e) => setSingleMobile(e.target.value)}
              placeholder="10-digit mobile"
              className="h-10 rounded-xl border border-line bg-paper px-3 text-sm tabular-nums outline-none focus:border-red"
            />
            <input
              type="text"
              value={singleDish}
              onChange={(e) => setSingleDish(e.target.value)}
              placeholder="Fav dish (for {dish})"
              className="h-10 rounded-xl border border-line bg-paper px-3 text-sm outline-none focus:border-red"
            />
          </div>
          {singleNormalized && (
            <div className="flex flex-wrap gap-1.5 text-[10px] font-extrabold">
              {openWindowLast4Set.has(singleNormalized.slice(-4)) ? (
                <span className="rounded-full bg-leaf/15 px-2.5 py-0.5 text-leaf">
                  ✓ 24h API window looks open
                </span>
              ) : (
                <span className="rounded-full bg-amber/20 px-2.5 py-0.5 text-[#6B3F06]">
                  24h window not recorded (API works only if they texted your Meta number in last 24h; WA App always works)
                </span>
              )}
              {optOutLast4Set.has(singleNormalized.slice(-4)) && (
                <span className="rounded-full bg-red/15 px-2.5 py-0.5 text-red">
                  STOP opt-out on file (API blocked)
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 rounded-2xl bg-cream/60 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(GROUP_LABELS) as GroupFilter[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => {
                  setGroup(g);
                  setDeselected(new Set());
                  setWaOpened(new Set());
                }}
                className={`rounded-full border px-3 py-1 text-xs font-extrabold tap ${
                  group === g
                    ? 'border-red bg-red text-cream'
                    : 'border-line bg-paper text-brown hover:text-char'
                }`}
              >
                {GROUP_LABELS[g]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-char">
              {selectedGroupGuests.length} selected (of {groupCandidates.length} opted-in)
              {selectedGroupGuests.length > 25 && (
                <span className="ml-1 text-amber-800">· API sends max 25 per batch</span>
              )}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={selectAllGroup} className="font-bold text-red underline">
                Select all
              </button>
              <button type="button" onClick={selectNoneGroup} className="font-bold text-brown underline">
                Clear
              </button>
            </div>
          </div>

          {!groupCandidates.length ? (
            <p className="text-xs text-brown">
              No marketing opted-in customers in this group yet. Switch to <strong>Single</strong> to message any number directly via WA App.
            </p>
          ) : (
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-line bg-paper p-2">
              {groupCandidates.map((c) => {
                const checked = !deselected.has(c.mobile);
                const last4 = c.mobile.slice(-4);
                return (
                  <label
                    key={c.mobile}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-cream/60"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleGuest(c.mobile)}
                        className="h-3.5 w-3.5 accent-red"
                      />
                      <span className="font-bold text-char">{c.name}</span>
                      <span className="tabular-nums text-brown">{maskMobile(c.mobile)}</span>
                      <span className="hidden text-[10px] text-brown sm:inline">
                        · {c.visits}v · {c.favoriteDish}
                      </span>
                    </span>
                    <span className="flex gap-1">
                      {openWindowLast4Set.has(last4) && (
                        <span className="rounded-full bg-leaf/15 px-2 py-0.5 text-[10px] font-bold text-leaf">
                          24h Open
                        </span>
                      )}
                      {optOutLast4Set.has(last4) && (
                        <span className="rounded-full bg-red/15 px-2 py-0.5 text-[10px] font-bold text-red">
                          STOP
                        </span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Composer & Preview */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-brown">
              Presets:
            </span>
            {MESSAGE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setDraft(p.text)}
                className="rounded-full border border-line bg-cream px-2.5 py-0.5 text-[11px] font-bold text-char hover:border-red"
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write your custom WhatsApp message…"
            className="w-full resize-none rounded-2xl border border-line bg-cream/60 p-3 text-sm outline-none focus:border-red"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-brown">Insert:</span>
              {['{name}', '{dish}', '{visits}'].map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => insertVar(tok)}
                  className="rounded-full bg-paper px-2 py-0.5 font-mono font-bold text-red ring-1 ring-line hover:bg-red/5"
                >
                  + {tok}
                </button>
              ))}
            </div>
            <span className="tabular-nums text-brown">{draft.length}/1000</span>
          </div>
        </div>

        {/* Live WhatsApp Bubble Preview */}
        <div className="flex flex-col justify-between rounded-2xl border border-line bg-[#efeae2] p-3.5">
          <div>
            <div className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-[#54656f]">
              Preview {targetList[0] ? `(${targetList[0].name})` : '(Sample)'}
            </div>
            <div className="whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm bg-white p-3 text-xs leading-relaxed text-[#111b21] shadow-sm">
              {previewText}
            </div>
          </div>
          <div className="mt-2 text-[10px] font-semibold text-[#54656f]">
            API sends never store message text in DB.
          </div>
        </div>
      </div>

      {/* Send Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {isLiveBackend && (
            <button
              type="button"
              disabled={!targetList.length || !draft.trim() || apiBusy}
              onClick={handleSendViaApi}
              className="btn !min-h-[40px] bg-leaf !px-4 !py-2 !text-xs text-cream disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {apiBusy
                ? 'Sending…'
                : mode === 'single'
                  ? 'Send via API (24h Window)'
                  : `Send via API (${activeWindowTargetCount} in 24h)`}
            </button>
          )}

          {mode === 'single' && singleNormalized && draft.trim() && (
            <a
              href={buildMarketingWhatsAppUrl(singleNormalized, renderCustomMessage(draft, targetList[0]))}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost !min-h-[40px] !px-4 !py-2 !text-xs !text-leaf"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Open in WhatsApp (₹0)
            </a>
          )}

          {mode === 'single' && isLiveBackend && (
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-brown">
              <input
                type="checkbox"
                checked={allowUnrecordedSingle}
                onChange={(e) => setAllowUnrecordedSingle(e.target.checked)}
                className="h-3.5 w-3.5 accent-red"
              />
              Try single API send even if 24h window isn’t logged yet
            </label>
          )}
        </div>

        {mode === 'group' && selectedGroupGuests.length > 0 && (
          <div className="flex items-center gap-2 text-xs font-bold text-brown">
            <span>
              WA App Queue: {selectedGroupGuests.filter((g) => waOpened.has(g.mobile)).length} / {selectedGroupGuests.length} opened
            </span>
            {waOpened.size > 0 && (
              <button
                type="button"
                onClick={() => setWaOpened(new Set())}
                className="inline-flex items-center gap-1 rounded-full bg-cream px-2 py-0.5 text-[11px] text-char"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* API Feedback */}
      {apiError && (
        <div role="alert" className="rounded-xl bg-red/10 px-3.5 py-2 text-xs font-bold text-red">
          {apiError}
        </div>
      )}
      {apiFeedback && (
        <div className="rounded-xl bg-leaf/15 px-3.5 py-2 text-xs font-bold text-leaf">
          ✓ {apiFeedback}
        </div>
      )}
      {apiResults.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {apiResults.map((r, idx) => (
            <span
              key={`${r.mobileLast4}-${idx}`}
              title={r.errorSummary || r.reason || ''}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                r.status === 'sent'
                  ? 'bg-leaf/15 text-leaf'
                  : r.status === 'failed'
                    ? 'bg-red/15 text-red'
                    : r.status === 'ambiguous'
                      ? 'bg-amber/25 text-[#6B3F06]'
                      : 'bg-char/10 text-brown'
              }`}
            >
              ••{r.mobileLast4}: {r.status}
              {r.reason ? ` (${r.reason})` : r.errorCode ? ` (${r.errorCode})` : ''}
            </span>
          ))}
        </div>
      )}

      {/* Group Free wa.me Queue */}
      {mode === 'group' && selectedGroupGuests.length > 0 && draft.trim() && (
        <div className="space-y-1.5 rounded-2xl border border-line bg-cream/40 p-3">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-brown">
            Free ₹0 WA App Send Queue (works for all guests, no template needed)
          </div>
          <div className="max-h-56 divide-y divide-line/70 overflow-y-auto">
            {selectedGroupGuests.map((guest) => {
              const done = waOpened.has(guest.mobile);
              const url = buildMarketingWhatsAppUrl(
                guest.mobile,
                renderCustomMessage(draft, guest)
              );
              return (
                <div
                  key={guest.mobile}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className={`font-bold ${done ? 'text-leaf line-through' : 'text-char'}`}>
                      {guest.name}
                    </span>{' '}
                    <span className="tabular-nums text-brown">{maskMobile(guest.mobile)}</span>
                  </div>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => markOpened(guest.mobile)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold tap ${
                      done
                        ? 'bg-leaf/15 text-leaf'
                        : 'bg-leaf text-cream'
                    }`}
                  >
                    {done ? (
                      <>
                        <Check className="h-3 w-3" /> Opened
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-3 w-3" /> Send in WA
                      </>
                    )}
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
