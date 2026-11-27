import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { GAMES, gamePath } from '../games/registry';
import { play } from '../lib/sound';
import { dismissLoadError, dismissToast, switchProfile, updateSettings, useActiveProfile, useSettings, useStore } from '../store/store';
import { GAME_GLYPHS, IconClose, IconLobby, IconMute, IconPalette, IconSearch, IconSettings, IconSound, IconTrophy, IconUser } from './Icons';
import { BrandMark, Wordmark } from './Brand';
import { Avatar } from './ui';

const NAV = [
  { to: '/', label: 'Lobby', icon: IconLobby, end: true },
  { to: '/records', label: 'Records', icon: IconTrophy },
  { to: '/themes', label: 'Themes', icon: IconPalette },
  { to: '/players', label: 'Players', icon: IconUser },
  { to: '/settings', label: 'Settings', icon: IconSettings },
];

function SoundButton({ className = '' }: { className?: string }) {
  const { sound } = useSettings();
  return (
    <button
      onClick={() => { updateSettings({ sound: !sound }); if (!sound) setTimeout(() => play('toggle'), 10); }}
      className={`grid h-10 w-10 place-items-center rounded-md text-fg-muted transition-colors duration-fast hover:bg-ink-800 hover:text-fg ${className}`}
      aria-label={sound ? 'Mute sound' : 'Unmute sound'}
      aria-pressed={!sound}
      title={sound ? 'Sound on' : 'Sound off'}
    >
      {sound ? <IconSound /> : <IconMute />}
    </button>
  );
}

function ProfileMenu() {
  const profile = useActiveProfile();
  const profiles = useStore((s) => s.save.profiles);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) { if (e.key === 'Escape') setOpen(false); return; }
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', close); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Player: ${profile.name}`}
        className="flex h-10 items-center gap-2 rounded-md border border-silver/15 bg-ink-850 pl-1.5 pr-3 text-sm font-semibold transition-colors duration-fast hover:border-silver/35"
      >
        <Avatar name={profile.name} hue={profile.hue} size={28} />
        <span className="hidden max-w-[120px] truncate sm:inline">{profile.name}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.14 }}
            className="panel absolute right-0 top-12 z-50 w-60 p-1.5"
          >
            <div className="eyebrow px-2.5 pb-1.5 pt-2">Switch player</div>
            {profiles.map((p) => (
              <button
                key={p.id}
                role="menuitemradio"
                aria-checked={p.id === profile.id}
                onClick={() => { switchProfile(p.id); setOpen(false); play('tap'); }}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors hover:bg-ink-700 ${p.id === profile.id ? 'text-fg' : 'text-fg-muted'}`}
              >
                <Avatar name={p.name} hue={p.hue} size={24} />
                <span className="flex-1 truncate font-semibold">{p.name}</span>
                {p.id === profile.id && <span className="h-1.5 w-1.5 rotate-45 bg-crimson" />}
              </button>
            ))}
            <div className="my-1 h-px bg-line/[0.07]" />
            <Link role="menuitem" to="/players" onClick={() => setOpen(false)} className="block rounded-md px-2.5 py-2 text-sm font-semibold text-fg-muted hover:bg-ink-700 hover:text-fg">
              Manage players
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SearchField({ className = '', onDone, shortcut = true }: { className?: string; onDone?: () => void; shortcut?: boolean }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const q = loc.pathname === '/' ? params.get('q') ?? '' : '';
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof Element && e.target.closest('input, textarea'))) { e.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [shortcut]);
  return (
    <form className={`relative ${className}`} role="search" onSubmit={(e) => { e.preventDefault(); onDone?.(); }}>
      <IconSearch size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-faint" />
      <input
        ref={inputRef}
        type="search"
        value={q}
        onChange={(e) => navigate(e.target.value ? `/?q=${encodeURIComponent(e.target.value)}` : '/', { replace: loc.pathname === '/' })}
        placeholder="Search games"
        aria-label="Search games"
        className={`input h-10 pl-10 ${shortcut ? 'pr-10' : 'pr-3'}`}
      />
      {shortcut && <span className="kbd pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">/</span>}
    </form>
  );
}

function DesktopNav() {
  return (
    <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
      {NAV.map(({ to, label, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `relative px-3 py-2 text-sm font-semibold tracking-wide transition-colors duration-fast ${isActive ? 'text-fg' : 'text-fg-muted hover:text-fg'}`}
        >
          {({ isActive }) => (
            <>
              {label}
              {isActive && <motion.span layoutId="nav-ind" className="absolute inset-x-3 -bottom-[13px] h-[2px] bg-crimson" />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/** Second row on desktop: quick links to every game. */
function GameStrip() {
  return (
    <nav aria-label="Games" className="hidden border-t hairline lg:block">
      <div className="mx-auto flex h-10 max-w-[1600px] items-center gap-1 px-6">
        <span className="eyebrow mr-3">Games</span>
        {GAMES.map((g) => {
          const G = GAME_GLYPHS[g.id];
          return (
            <NavLink
              key={g.id}
              to={gamePath(g.id)}
              className={({ isActive }) => `flex h-8 items-center gap-2 rounded-md px-2.5 text-xs font-semibold transition-colors duration-fast ${isActive ? 'bg-ink-800 text-fg' : 'text-fg-faint hover:text-fg'}`}
            >
              {({ isActive }) => (<><G size={15} className={isActive ? 'text-crimson' : ''} />{g.name}</>)}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const loc = useLocation();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { onClose(); }, [loc.pathname, loc.search]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('a, button, input');
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('[aria-label="Close menu"]')?.focus(), 30);
    return () => { clearTimeout(t); window.removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-black/70" onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="safe-bottom absolute inset-y-0 right-0 flex w-[min(340px,88vw)] flex-col overflow-y-auto border-l border-silver/15 bg-ink-900"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 32, stiffness: 380 }}
          >
            <div className="flex h-14 items-center justify-between border-b hairline px-4">
              <Wordmark />
              <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-md text-fg-muted hover:bg-ink-800 hover:text-fg" aria-label="Close menu"><IconClose /></button>
            </div>
            <div className="p-4"><SearchField shortcut={false} onDone={onClose} /></div>
            <nav aria-label="Primary" className="px-2">
              {NAV.map(({ to, label, icon: I, end }) => (
                <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex h-12 items-center gap-3 rounded-md px-3 text-[15px] font-semibold ${isActive ? 'bg-ink-800 text-fg' : 'text-fg-muted'}`}>
                  {({ isActive }) => (<><I size={19} className={isActive ? 'text-crimson' : ''} />{label}</>)}
                </NavLink>
              ))}
            </nav>
            <div className="eyebrow mt-5 px-5 pb-2">Games</div>
            <nav aria-label="Games" className="px-2 pb-6">
              {GAMES.map((g) => {
                const G = GAME_GLYPHS[g.id];
                return (
                  <NavLink key={g.id} to={gamePath(g.id)} className={({ isActive }) => `flex h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold ${isActive ? 'bg-ink-800 text-fg' : 'text-fg-muted'}`}>
                    <G size={17} />{g.name}
                  </NavLink>
                );
              })}
            </nav>
            <div className="mt-auto flex items-center justify-between border-t hairline px-4 py-3 text-xs text-fg-faint">
              <span>Free to play · no wagering</span>
              <SoundButton />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Header() {
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const loc = useLocation();
  const game = GAMES.find((g) => loc.pathname === gamePath(g.id));
  return (
    <>
    <header className="sticky top-0 z-30 border-b border-silver/10 bg-ink-950/85 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 sm:h-[60px] sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-md" aria-label="Austurspil — lobby">
          <BrandMark size={30} />
          <Wordmark className="text-[15px] sm:text-[17px]" />
        </Link>
        {game && <span className="truncate border-l border-silver/15 pl-3 text-sm font-semibold text-fg-muted lg:hidden">{game.name}</span>}
        <div className="ml-4 hidden lg:block"><DesktopNav /></div>
        <div className="flex-1" />
        <SearchField className="hidden w-64 md:block xl:w-72" />
        <SoundButton className="hidden sm:grid" />
        <ProfileMenu />
        <button onClick={() => setMenu(true)} className="grid h-10 w-10 place-items-center rounded-md border border-silver/15 text-fg lg:hidden" aria-label="Open menu" aria-expanded={menu}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M10 17h10" /></svg>
        </button>
      </div>
      <GameStrip />
    </header>
    {/* Rendered outside <header>: its backdrop-filter would otherwise trap position:fixed children */}
    <MobileMenu open={menu} onClose={closeMenu} />
    </>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: 40 }}
            className="panel pointer-events-auto flex items-start gap-3 p-3.5"
          >
            <span className={`mt-1.5 h-2 w-2 shrink-0 rotate-45 ${t.tone === 'unlock' ? 'bg-silver' : t.tone === 'error' ? 'bg-crimson' : 'bg-steel'}`} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.body && <div className="text-xs text-fg-muted">{t.body}</div>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-fg-faint hover:text-fg" aria-label="Dismiss"><IconClose size={16} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function StorageBanner() {
  const loadError = useStore((s) => s.loadError);
  const saveError = useStore((s) => s.saveError);
  const msg = loadError ?? saveError;
  if (!msg) return null;
  return (
    <div role="alert" className="flex items-center gap-3 border-b border-warn/25 bg-warn/10 px-4 py-2.5 text-sm text-[rgb(255_210_150)] sm:px-6">
      <span className="h-2 w-2 shrink-0 rotate-45 bg-warn" />
      <span className="flex-1">
        {loadError ? <>Your saved progress couldn&apos;t be read ({loadError}). A backup was kept and you&apos;re starting fresh.</> : msg}
      </span>
      {loadError && <button onClick={dismissLoadError} className="font-semibold underline-offset-2 hover:underline">Dismiss</button>}
    </div>
  );
}

function Footer() {
  return (
    <footer className="mt-12 border-t hairline">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-fg-faint sm:px-6">
        <div className="flex items-center gap-2"><BrandMark size={20} /> <span>Austurspil — a free arcade. No deposits, wagers, purchases or prizes.</span></div>
        <span>Scores are personal and have no monetary value.</span>
      </div>
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const inGame = loc.pathname.startsWith('/play/');
  return (
    <div className="atmosphere flex min-h-full flex-col">
      <a href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById('main'); m?.focus(); m?.scrollIntoView(); }} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-crimson focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <Header />
      <StorageBanner />
      <main id="main" tabIndex={-1} className="flex-1 pb-8 outline-none">{children}</main>
      {!inGame && <Footer />}
      <Toasts />
    </div>
  );
}
