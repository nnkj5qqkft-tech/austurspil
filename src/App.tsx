import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Shell } from './components/Shell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useReducedMotion } from './lib/hooks';
import { useActiveProfile } from './store/store';
import Home from './pages/Home';
import NotFound from './pages/NotFound';

const Records = lazy(() => import('./pages/Records'));
const Themes = lazy(() => import('./pages/Themes'));
const Players = lazy(() => import('./pages/Players'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const RedBaron = lazy(() => import('./games/redbaron/RedBaron'));
const Blackjack = lazy(() => import('./games/blackjack/Blackjack'));
const Reaction = lazy(() => import('./games/reaction/Reaction'));
const ProbabilityLab = lazy(() => import('./games/probability/ProbabilityLab'));
const Memory = lazy(() => import('./games/memory/Memory'));
const Plinko = lazy(() => import('./games/plinko/Plinko'));
const RideTheBus = lazy(() => import('./games/ridethebus/RideTheBus'));
const Holdem = lazy(() => import('./games/holdem/Holdem'));

function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-6 h-8 w-48 rounded-lg" />
      <div className="skeleton h-[52vh] rounded-2xl" />
    </div>
  );
}

export default function App() {
  const profile = useActiveProfile();
  const reduced = useReducedMotion();
  const loc = useLocation();

  useEffect(() => { document.documentElement.dataset.theme = profile.theme; }, [profile.theme]);
  useEffect(() => { document.documentElement.dataset.reducedMotion = String(reduced); }, [reduced]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <Shell>
        <ErrorBoundary key={loc.pathname}>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/records" element={<Records />} />
              <Route path="/themes" element={<Themes />} />
              <Route path="/players" element={<Players />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/play/red-baron" element={<RedBaron />} />
              <Route path="/play/blackjack" element={<Blackjack />} />
              <Route path="/play/reaction" element={<Reaction />} />
              <Route path="/play/probability" element={<ProbabilityLab />} />
              <Route path="/play/memory" element={<Memory />} />
              <Route path="/play/plinko" element={<Plinko />} />
              <Route path="/play/ride-the-bus" element={<RideTheBus />} />
              <Route path="/play/holdem" element={<Holdem />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </Shell>
    </MotionConfig>
  );
}
