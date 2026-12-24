import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Header, BottomNav, Footer } from '../components/Shell';
import Intro from '../features/Intro';
import Home from '../features/Home';
import { GoogleHandoff } from '../components/GoogleHandoff';
import { session } from '../lib/storage';
import { business } from '../data/business';
import { setTable } from '../lib/table';
import { useI18n } from '../i18n/I18n';

const Menu = lazy(() => import('../features/Menu'));
const Dish = lazy(() => import('../features/Dish'));
const Craving = lazy(() => import('../features/Craving'));
const Tray = lazy(() => import('../features/Tray'));
const Review = lazy(() => import('../features/Review'));
const Privacy = lazy(() => import('../features/Privacy'));

function QrResolve() {
  const { token = '' } = useParams();
  const table = /^[a-z0-9-]{6,64}$/i.test(token) ? business.demoTables[token] : undefined;
  setTable(table ?? null); // invalid / revoked token → generic site, context cleared
  return <Navigate to="/" replace />;
}

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <div className="text-6xl">🍔</div>
      <h1 className="h-display mt-4 text-3xl">{t('not_found')}</h1>
      <a href="/" className="btn-red mt-6">{t('go_home')}</a>
    </div>
  );
}

export default function App() {
  const loc = useLocation();
  const [intro, setIntro] = useState(() => loc.pathname === '/' && !session.get('intro'));
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const focus = loc.pathname === '/review' || loc.pathname === '/craving';
  const done = () => { session.set('intro', '1'); setIntro(false); };

  return (
    <div className="min-h-dvh">
      <AnimatePresence>{intro && <Intro onDone={done} />}</AnimatePresence>
      <Header />
      <main id="main" className={focus ? '' : 'pb-24 md:pb-10'}>
        <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-10"><div className="h-40 animate-pulse rounded-3xl bg-line/50" /></div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/q/:token" element={<QrResolve />} />
            <Route path="/menu" element={<Menu />} />
            <Route path="/menu/:slug" element={<Dish />} />
            <Route path="/craving" element={<Craving />} />
            <Route path="/tray" element={<Tray />} />
            <Route path="/review" element={<Review />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      {!focus && <Footer />}
      {!focus && <BottomNav />}
      <GoogleHandoff />
    </div>
  );
}
