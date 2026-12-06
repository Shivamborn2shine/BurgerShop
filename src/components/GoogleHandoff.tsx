import { useEffect, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ExternalLink, X } from 'lucide-react';
import { handoffStore, launchGoogleMaps, openReviewInBrowser } from '../lib/googleReview';
import { useI18n } from '../i18n/I18n';

const MapsPin = () => (
  <svg viewBox="0 0 48 48" className="h-12 w-12" aria-hidden>
    <path d="M24 4c-8 0-14 6-14 14 0 10 14 26 14 26s14-16 14-26c0-8-6-14-14-14z" fill="#EA4335" />
    <circle cx="24" cy="18" r="5.5" fill="#fff" />
  </svg>
);

/** Bottom sheet shown when we hand the guest to Google Maps: confirms the copy and shows the 3 taps to post. */
export function GoogleHandoff() {
  const { t } = useI18n();
  const st = useSyncExternalStore(handoffStore.subscribe, handoffStore.get);
  useEffect(() => {
    if (!st.open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && handoffStore.close();
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [st.open]);
  const steps = [t('gh_s1'), t('gh_s2'), t('gh_s3')];

  return (
    <AnimatePresence>
      {st.open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center bg-char/45 md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={handoffStore.close}>
          <motion.div role="dialog" aria-modal="true" aria-label={t('gh_opening')} onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            className="pb-safe w-full max-w-md rounded-t-[28px] bg-paper p-5 md:rounded-[28px]">
            <div className="flex items-start gap-3">
              <motion.div initial={{ y: -10, scale: 0.6 }} animate={{ y: [-10, 0, -4, 0], scale: 1 }} transition={{ duration: 0.6 }}><MapsPin /></motion.div>
              <div className="flex-1">
                <h2 className="h-display text-[22px] leading-tight">{st.copied === 'yes' ? t('gh_copied') : t('gh_opening')}</h2>
                {st.copied === 'yes' && <p className="mt-0.5 text-sm text-brown">{t('gh_opening')}</p>}
              </div>
              <button onClick={handoffStore.close} aria-label="Close" className="rounded-full bg-cream p-2"><X className="h-5 w-5" /></button>
            </div>

            <ol className="mt-5 space-y-2.5">
              {steps.map((s, i) => (
                <motion.li key={i} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.1 }} className="flex items-center gap-3 rounded-2xl bg-cream px-3.5 py-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-red text-[13px] font-extrabold text-cream">{i + 1}</span>
                  <span className="text-[14px] font-semibold">{s}</span>
                </motion.li>
              ))}
            </ol>

            {st.copied === 'no' && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-red">{t('gh_not_copied')}</p>
                <p className="mt-2 select-all rounded-2xl border border-line bg-cream/60 p-3 text-[15px] leading-relaxed">{st.text}</p>
              </div>
            )}

            <div className="mt-5 grid gap-2">
              <button onClick={() => launchGoogleMaps()} className="btn-red"><Check className="h-4 w-4" />{t('gh_again')}</button>
              <button onClick={openReviewInBrowser} className="btn-ghost text-sm"><ExternalLink className="h-4 w-4" />{t('gh_web')}</button>
            </div>
            <p className="mt-3 text-center text-xs text-brown">⭐ {t('stars_note')}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
