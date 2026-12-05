import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Instagram, MapPin, MessageCircle, Phone, Share2, Sparkles, Clock } from 'lucide-react';
import { useI18n } from '../i18n/I18n';
import { business } from '../data/business';
import { categories, dishById, dishes, tx } from '../data/menu';
import { ART_BG, FoodArt } from '../components/FoodArt';
import { DishCard } from '../components/DishCard';
import { Anatomy } from '../components/Anatomy';
import { DemoBadge, SectionHead } from '../components/bits';
import { getTable } from '../lib/table';
import { GOOD } from '../data/reviewChips';

const CAT_ART = { burgers: dishes[0].art, momos: dishes[4].art, sides: dishes[11].art, wraps: dishes[13].art, shakes: dishes[15].art } as const;

export default function Home() {
  const { t, lang } = useI18n();
  const table = getTable();
  const featured = dishes.filter((d) => d.featured);
  const share = async () => {
    const data = { title: business.name, url: window.location.origin };
    try { if (navigator.share) await navigator.share(data); else await navigator.clipboard.writeText(data.url); } catch { /* user cancelled */ }
  };
  const quick = [
    business.phone && { label: t('call'), Icon: Phone, href: `tel:${business.phone}` },
    business.whatsapp && { label: t('whatsapp'), Icon: MessageCircle, href: `https://wa.me/${business.whatsapp}` },
    business.instagram && { label: t('instagram'), Icon: Instagram, href: business.instagram },
    business.mapsUrl && { label: t('directions'), Icon: MapPin, href: business.mapsUrl },
  ].filter(Boolean) as { label: string; Icon: typeof Phone; href: string }[];

  return (
    <div className="mx-auto max-w-6xl px-4">
      {table && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-3 inline-flex items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-sm font-bold shadow-card">
          <span className="h-2 w-2 animate-pulse rounded-full bg-red" /> {t('table_at')} <span className="text-red">{table}</span>
        </motion.div>
      )}

      {/* HERO */}
      <section className="grain relative mt-1 overflow-hidden rounded-[24px] bg-red-deep px-4 pb-4 pt-5 sm:px-5 sm:pb-6 sm:pt-7 text-cream md:grid md:grid-cols-2 md:grid-rows-[auto_auto] md:items-center md:gap-x-8 md:px-12 md:py-14">
        <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-red opacity-80" />
        <div aria-hidden className="absolute -bottom-32 -left-16 h-64 w-64 rounded-full bg-[#A71E2A]" />
        <div className="relative z-10 md:col-start-1 md:row-start-1 md:self-end">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-cream/10 px-2.5 py-1 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[.2em] text-amber">
            <Sparkles className="h-3.5 w-3.5" /> Burgers · Momos · More
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="h-display text-[34px] leading-[.95] sm:text-[44px] md:text-7xl">
            {lang === 'hi' ? <>बढ़िया खाना।<br /><em className="text-amber">बढ़िया मूड।</em></> : <>Good Food.<br /><em className="text-amber">Great Mood.</em></>}
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-2 max-w-sm text-[13px] text-cream/85 sm:mt-3 sm:text-[15px]">{t('hero_sub')}</motion.p>
        </div>
        <motion.div className="relative z-10 -mb-1 mt-1 flex h-[150px] items-end sm:h-[210px] justify-center md:col-start-2 md:row-span-2 md:row-start-1 md:h-[400px]"
          initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1, type: 'spring', stiffness: 120 }}>
          <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} className="h-full">
            <FoodArt art={{ kind: 'burger', patty: 'veg' }} className="h-full drop-shadow-[0_24px_30px_rgba(0,0,0,.35)]" title="Burger illustration" />
          </motion.div>
          <motion.div animate={{ y: [0, 6, 0], rotate: [0, -3, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }} className="absolute -right-2 bottom-0 h-[44%] md:right-4">
            <FoodArt art={{ kind: 'momo', style: 'steamed' }} className="h-full drop-shadow-[0_16px_20px_rgba(0,0,0,.3)]" title="Momos illustration" />
          </motion.div>
        </motion.div>
        <div className="relative z-10 mt-3 grid grid-cols-2 gap-2 sm:mt-5 sm:gap-2.5 md:col-start-1 md:row-start-2 md:mt-8 md:max-w-md md:self-start">
          <Link to="/menu" className="btn whitespace-nowrap bg-cream text-[14px] text-red-deep shadow-lg hover:bg-paper sm:text-base">{t('cta_menu')}</Link>
          <Link to="/review" className="btn whitespace-nowrap border-2 border-cream/40 text-[14px] text-cream hover:bg-cream/10 sm:text-base">{t('cta_review')}</Link>
          <Link to="/craving" className="col-span-2 flex items-center justify-between rounded-2xl bg-cream/10 px-4 py-2.5 text-[14px] font-bold sm:py-3 sm:text-base text-cream tap hover:bg-cream/15">
            <span className="flex items-center gap-2"><span className="text-lg">🎯</span>{t('cta_craving')}</span><ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </section>

      {/* QUICK ACTIONS */}
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
        {quick.map(({ label, Icon, href }) => (
          <a key={label} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="chip shrink-0"><Icon className="h-4 w-4 text-red" />{label}</a>
        ))}
        <button onClick={share} className="chip shrink-0"><Share2 className="h-4 w-4 text-red" />{t('share')}</button>
        {!quick.length && <span className="self-center whitespace-nowrap text-xs text-brown">{t('info_pending')}</span>}
      </div>

      {/* CATEGORIES */}
      <section className="mt-7 sm:mt-9">
        <SectionHead eyebrow="Menu" title={t('menu_title')} action={<DemoBadge className="hidden sm:inline-flex" />} />
        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
          {categories.map((c, i) => (
            <motion.div key={c.id} initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="snap-start">
              <Link to={`/menu?cat=${c.id}`} className={`grain relative flex h-28 w-24 flex-col justify-end overflow-hidden rounded-2xl sm:h-36 sm:w-32 sm:rounded-3xl bg-gradient-to-br ${ART_BG[c.id]} p-3 tap`}>
                <FoodArt art={CAT_ART[c.id as keyof typeof CAT_ART]} className="absolute -right-2 -top-1 h-[72px] w-20 sm:h-24 sm:w-28" />
                <span className="relative text-[12px] font-extrabold leading-tight sm:text-sm">{tx(c.name, lang)}</span>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* FEATURED */}
      <section className="mt-7 sm:mt-9">
        <SectionHead eyebrow={t('featured_sub')} title={t('featured')} action={<Link to="/menu" className="flex items-center gap-1 text-sm font-bold text-red">{t('nav_menu')} <ArrowRight className="h-4 w-4" /></Link>} />
        <DemoBadge className="mb-3 sm:hidden" />
        <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4">
          {featured.map((d) => <DishCard key={d.id} dish={d} wide />)}
        </div>
      </section>

      {/* ANATOMY */}
      <section className="card mt-6 overflow-hidden p-4 sm:p-5 md:p-10">
        <SectionHead eyebrow="Interactive" title={t('anatomy_title')} sub={t('anatomy_sub')} />
        <Anatomy dish={dishById('b2')!} />
      </section>

      {/* REVIEW BAND */}
      <section className="relative mt-7 overflow-hidden rounded-[24px] bg-char p-5 sm:mt-9 sm:p-6 text-cream md:p-10">
        <div className="eyebrow !text-amber">OneScan360 · Review studio</div>
        <h2 className="h-display mt-2 max-w-md text-[26px] leading-tight sm:text-3xl md:text-4xl">{t('rv_title')}</h2>
        <p className="mt-2 max-w-md text-sm text-cream/75">{t('rv_sub')}</p>
        <div className="no-scrollbar -mx-6 mt-5 flex gap-2 overflow-hidden px-6 [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
          <motion.div className="flex shrink-0 gap-2" animate={{ x: ['0%', '-50%'] }} transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}>
            {[...GOOD, ...GOOD].map((c, i) => <span key={i} className="shrink-0 rounded-full border border-cream/15 bg-cream/5 px-3.5 py-2 text-sm font-semibold">{c.emoji} {c.label[lang]}</span>)}
          </motion.div>
        </div>
        <Link to="/review" className="btn-red mt-6 w-full md:w-auto">{t('cta_review')} <ArrowRight className="h-5 w-5" /></Link>
      </section>

      {/* GALLERY */}
      <section className="mt-7 sm:mt-9">
        <SectionHead eyebrow="Gallery" title={t('gallery')} sub="Illustrations · real kitchen photos coming soon" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[dishes[2], dishes[8], dishes[12], dishes[16]].map((d, i) => (
            <Link key={d.id} to={`/menu/${d.slug}`} className={`grain relative overflow-hidden rounded-3xl bg-gradient-to-br ${ART_BG[d.category]} ${i === 0 ? 'row-span-2 aspect-[3/4] md:aspect-auto' : 'aspect-square'} tap`}>
              <FoodArt art={d.art} className="absolute inset-0 m-auto h-4/5 w-4/5" title={tx(d.name, lang)} />
              <span className="absolute bottom-2 left-2 rounded-full bg-paper/90 px-2.5 py-1 text-xs font-bold">{tx(d.name, lang)}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* VISIT */}
      <section className="card mt-7 sm:mt-9 grid gap-4 p-5 md:grid-cols-3 md:p-8">
        <div className="md:col-span-3"><SectionHead eyebrow="Find us" title={t('about')} /></div>
        <div className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 text-red" /><p className="text-sm">{business.address || <span className="text-brown">{t('info_pending')}</span>}</p></div>
        <div className="flex gap-3"><Clock className="mt-0.5 h-5 w-5 text-red" /><p className="text-sm">{business.hours || <span className="text-brown">—</span>}</p></div>
        <div className="flex gap-3"><Phone className="mt-0.5 h-5 w-5 text-red" /><p className="text-sm">{business.phone ? <a href={`tel:${business.phone}`} className="font-bold">{business.phone}</a> : <span className="text-brown">—</span>}</p></div>
      </section>
    </div>
  );
}
