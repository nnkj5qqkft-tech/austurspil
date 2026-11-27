import { useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CATEGORIES, GAMES, gameById, gamePath, type Category } from '../games/registry';
import { GameArt } from '../components/GameArt';
import { GAME_GLYPHS, IconArrowRight, IconClock, IconSearch } from '../components/Icons';
import { LogoImage, Peaks, SpadeRule } from '../components/Brand';
import { EmptyState, relTime } from '../components/ui';
import { useActiveProfile } from '../store/store';
import type { GameId } from '../lib/types';

function Hero() {
  const profile = useActiveProfile();
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden border-b border-silver/10">
      {/* backdrop: charcoal → black, the logo's crimson arc, a restrained aurora ribbon (desktop only) */}
      <div className="absolute inset-0 bg-[radial-gradient(70%_80%_at_50%_110%,rgb(var(--crimson-deep)/.55),transparent_70%)]" />
      <svg className="absolute left-1/2 top-[14%] hidden h-[150%] w-[min(1200px,120%)] -translate-x-1/2 md:block" viewBox="0 0 1000 1000" fill="none" aria-hidden>
        <path d="M120 520 A390 390 0 0 1 880 520" stroke="rgb(var(--crimson))" strokeWidth="3" strokeLinecap="round" opacity=".7" />
      </svg>
      <div className="absolute inset-0 hidden bg-[radial-gradient(38%_45%_at_82%_8%,rgb(var(--aurora)/.10),transparent_100%)] lg:block" aria-hidden />
      <Peaks className="absolute inset-x-0 bottom-0 h-16 w-full sm:h-24" />

      <div className="relative mx-auto flex max-w-[1600px] flex-col items-center px-4 pb-20 pt-6 text-center sm:px-6 sm:pb-28 sm:pt-8">
        <h1 id="hero-title" className="sr-only">Austurspil</h1>
        <LogoImage eager className="w-[min(640px,100%)]" />
        <p className="-mt-2 max-w-md text-[15px] leading-relaxed text-fg-muted sm:-mt-4 sm:text-base">
          Five original games from the east. Free to play, nothing at stake — just your best run, {profile.name}.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to={gamePath('red-baron')} className="btn-primary h-12 px-6">Fly Red Baron <IconArrowRight size={18} /></Link>
          <button type="button" className="btn-ghost h-12 px-6" onClick={() => document.getElementById('library')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Browse library</button>
        </div>
      </div>
    </section>
  );
}

const FEATURE_COPY: Partial<Record<GameId, { kicker: string; line: string; cta: string }>> = {
  'red-baron': { kicker: 'Flagship · Arcade flight', line: 'Thread beacon gates between storm cells as the night closes in over the fjords.', cta: 'Take off' },
  blackjack: { kicker: 'Cards · Pure strategy', line: 'One shuffled deck, a dealer who stands on 17, and nothing riding on it but your record.', cta: 'Take a seat' },
};

function FeatureCard({ id }: { id: GameId }) {
  const profile = useActiveProfile();
  const g = gameById(id);
  const copy = FEATURE_COPY[id]!;
  const best = g.bestLabel(profile.records);
  return (
    <Link
      to={gamePath(id)}
      className="cut group relative block min-h-[260px] overflow-hidden bg-ink-900 sm:min-h-[320px]"
      style={{ ['--cut' as string]: '22px' }}
    >
      <GameArt game={id} className="absolute inset-0 h-full w-full transition-transform duration-slow ease-brand group-hover:scale-[1.03]" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/55 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink-950/70 to-transparent" />
      {/* fine metallic frame + crimson edge on hover */}
      <div className="pointer-events-none absolute inset-0 border border-silver/15 transition-colors duration-base group-hover:border-crimson/60" />
      <div className="absolute inset-x-0 bottom-0 h-[2px] origin-left scale-x-0 bg-crimson transition-transform duration-base ease-brand group-hover:scale-x-100" />
      <div className="relative flex h-full min-h-[inherit] flex-col justify-end p-5 sm:p-7">
        <div className="eyebrow text-silver/80">{copy.kicker}</div>
        <h2 className="title-brand text-metal mt-2 text-3xl sm:text-4xl">{g.name}</h2>
        <p className="mt-2 max-w-sm text-sm text-fg-muted">{copy.line}</p>
        <div className="mt-5 flex items-center gap-4">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-fg">
            {copy.cta}
            <IconArrowRight size={16} className="text-crimson transition-transform duration-base group-hover:translate-x-1" />
          </span>
          {best && <span className="num border-l border-silver/20 pl-4 text-xs text-fg-muted">Best · {best}</span>}
        </div>
      </div>
    </Link>
  );
}

function Recent() {
  const profile = useActiveProfile();
  const recent = profile.recent.slice(0, 5);
  return (
    <section aria-labelledby="recent-title">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="recent-title" className="title-brand text-sm text-silver">Jump back in</h2>
        {recent.length > 0 && <Link to="/records" className="text-xs font-semibold text-fg-muted hover:text-fg">All records</Link>}
      </div>
      {recent.length === 0 ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-line/10 px-4 py-4 text-sm text-fg-muted">
          <IconClock size={18} className="text-fg-faint" />
          Nothing played yet — games you open will appear here.
        </div>
      ) : (
        <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {recent.map((r) => {
            const g = gameById(r.game);
            const best = g.bestLabel(profile.records);
            return (
              <Link key={r.game} to={gamePath(g.id)} className="metal-edge group flex min-w-[230px] snap-start items-center gap-3 rounded-md p-2 pr-4 transition-colors duration-fast hover:bg-ink-850">
                <div className="cut cut-sm relative h-12 w-16 shrink-0 overflow-hidden"><GameArt game={g.id} className="h-full w-full" /></div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{g.name}</div>
                  <div className="truncate text-xs text-fg-faint">{best ?? 'No record yet'} · {relTime(r.at)}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Library() {
  const profile = useActiveProfile();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') ?? '';
  const cat = (params.get('cat') ?? 'all') as Category | 'all';

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v && v !== 'all') p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
  };

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return GAMES.filter((g) => (cat === 'all' || g.category === cat) && (!term || [g.name, g.tagline, g.category, ...g.keywords].some((s) => s.toLowerCase().includes(term))));
  }, [q, cat]);

  return (
    <section aria-labelledby="lib-title" id="library" className="scroll-mt-28">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="lib-title" className="title-brand text-sm text-silver">Library <span className="num ml-1 not-italic text-fg-faint">{String(results.length).padStart(2, '0')}</span></h2>
        <div className="scrollbar-none -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:px-0" role="group" aria-label="Filter by category">
          {CATEGORIES.map((c) => (
            <button key={c.id} className="chip shrink-0" aria-pressed={cat === c.id} onClick={() => setParam('cat', c.id)}>{c.label}</button>
          ))}
        </div>
      </div>
      <div className="relative mb-4 md:hidden">
        <IconSearch size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-faint" />
        <input type="search" value={q} onChange={(e) => setParam('q', e.target.value)} placeholder="Search games" aria-label="Search games" className="input pl-10" />
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={<IconSearch size={28} />}
          title={q ? `Nothing matches “${q}”` : 'No games in this category'}
          body="Try another word or clear the filters."
          action={<button className="btn-ghost" onClick={() => navigate('/', { replace: true })}>Clear filters</button>}
        />
      ) : (
        <ol className="metal-edge divide-y divide-line/[0.06] overflow-hidden rounded-2xl">
          {results.map((g) => {
            const best = g.bestLabel(profile.records);
            const idx = GAMES.indexOf(g) + 1;
            const G = GAME_GLYPHS[g.id];
            return (
              <motion.li key={g.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Link to={gamePath(g.id)} className="group relative grid grid-cols-[auto_1fr_auto] items-center gap-4 px-3 py-3 transition-colors duration-fast hover:bg-ink-850 focus-visible:bg-ink-850 sm:grid-cols-[2.5rem_auto_1fr_auto_auto] sm:px-5 sm:py-4">
                  <span className="absolute inset-y-0 left-0 w-[2px] scale-y-0 bg-crimson transition-transform duration-base group-hover:scale-y-100" aria-hidden />
                  <span className="num hidden text-xs text-fg-faint sm:block">{String(idx).padStart(2, '0')}</span>
                  <div className="cut cut-sm relative h-16 w-24 overflow-hidden sm:h-20 sm:w-36">
                    <GameArt game={g.id} className="h-full w-full transition-transform duration-slow ease-brand group-hover:scale-[1.06]" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink-950/60 to-transparent" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="title-brand truncate text-[15px] text-fg sm:text-base">{g.name}</span>
                      <span className="hidden items-center gap-1 text-xs text-fg-faint xs:inline-flex"><G size={12} />{CATEGORIES.find((c) => c.id === g.category)?.label}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-sm text-fg-muted sm:line-clamp-2 lg:max-w-xl">{g.description}</p>
                    <div className="mt-1 text-xs text-fg-faint sm:hidden">{best ?? g.session}</div>
                  </div>
                  <div className="hidden w-40 text-right md:block">
                    <div className="eyebrow">{best ? 'Your best' : 'Session'}</div>
                    <div className={`num mt-0.5 truncate text-sm font-semibold ${best ? 'text-fg' : 'text-fg-muted'}`}>{best ?? g.session}</div>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-md border border-silver/15 text-fg-muted transition-all duration-base group-hover:border-crimson group-hover:bg-crimson group-hover:text-white">
                    <IconArrowRight size={18} />
                  </span>
                </Link>
              </motion.li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 3xl:max-w-7xl">
        <section aria-label="Featured games" className="grid gap-4 md:grid-cols-[1.25fr_1fr]">
          <FeatureCard id="red-baron" />
          <FeatureCard id="blackjack" />
        </section>
        <SpadeRule className="mx-auto max-w-xl" />
        <Recent />
        <Library />
      </div>
    </>
  );
}
