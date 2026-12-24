import type { Diet } from '../data/menu';
import { useI18n } from '../i18n/I18n';
import { business } from '../data/business';

export function DietMark({ diet, className = '' }: { diet: Diet; className?: string }) {
  const { t } = useI18n();
  if (diet === 'unknown') return null;
  const veg = diet === 'veg';
  return (
    <span title={veg ? t('veg') : t('nonveg')} aria-label={veg ? t('veg') : t('nonveg')}
      className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border-2 bg-white ${veg ? 'border-leaf' : 'border-[#8B3A1A]'} ${className}`}>
      {veg ? <span className="h-2 w-2 rounded-full bg-leaf" /> : <span className="h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-[#8B3A1A]" />}
    </span>
  );
}

export function DemoBadge({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  if (!business.demoMenu) return null;
  return <span className={`inline-flex items-center gap-1 rounded-full bg-amber/25 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#7A4B0B] ${className}`}>● {t('demo_badge')}</span>;
}

export function SectionHead({ eyebrow, title, sub, action }: { eyebrow?: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4 sm:mb-4">
      <div>
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h2 className="h-display text-[22px] leading-tight sm:text-[26px] md:text-3xl">{title}</h2>
        {sub && <p className="mt-1 text-sm text-brown">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
