import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Ctx, ReferenceList, SPEED_FACTOR, StatsPanel, type HoldemCtx } from './parts';
import { Academy, Challenge, Practice, Showdown } from './modes';
import { strings } from './i18n';
import { useReducedMotion } from '../../lib/hooks';
import { play } from '../../lib/sound';
import { touchRecent, updateSettings, useSettings } from '../../store/store';
import { Dialog, Segmented } from '../../components/ui';
import { IconInfo, IconMute, IconSound } from '../../components/Icons';
import type { Settings } from '../../lib/types';

type Mode = 'practice' | 'challenge' | 'academy' | 'showdown';
const MODES: Mode[] = ['practice', 'challenge', 'academy', 'showdown'];

export default function Holdem() {
  const settings = useSettings();
  const reduced = useReducedMotion();
  const lang = settings.holdemLang;
  const t = strings(lang);
  const [mode, setMode] = useState<Mode>('practice');
  const [side, setSide] = useState<'ref' | 'stats'>('ref');
  const [refOpen, setRefOpen] = useState(false);
  useEffect(() => { touchRecent('holdem'); }, []);
  useEffect(() => { document.documentElement.lang = lang; return () => { document.documentElement.lang = 'en'; }; }, [lang]);

  const ctx = useMemo<HoldemCtx>(() => ({ lang, t, speed: SPEED_FACTOR[settings.holdemSpeed], reduced }), [lang, t, settings.holdemSpeed, reduced]);

  return (
    <Ctx.Provider value={ctx}>
      <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6 3xl:max-w-[1600px]">
        {/* Title + settings */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow">{lang === 'is' ? 'Spilastefna · nám' : 'Card strategy · learning'}</div>
            <h1 className="title-brand text-metal mt-1 text-3xl sm:text-4xl">{t.title}</h1>
            <p className="mt-1 text-sm text-fg-muted">{t.subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<Settings['holdemLang']> size="sm" label={t.language} value={lang}
              onChange={(v) => { updateSettings({ holdemLang: v }); play('toggle'); }}
              options={[{ value: 'is', label: 'Íslenska' }, { value: 'en', label: 'English' }]} />
            <label className="flex items-center gap-1.5 text-xs text-fg-muted">
              <span className="hidden sm:inline">{t.speed}</span>
              <select
                value={settings.holdemSpeed}
                onChange={(e) => updateSettings({ holdemSpeed: e.target.value as Settings['holdemSpeed'] })}
                aria-label={t.speed}
                className="h-9 rounded-md border border-silver/15 bg-ink-850 px-2 text-xs text-fg focus:border-silver/50 focus:outline-none"
              >
                {(['slow', 'normal', 'fast', 'instant'] as const).map((s) => <option key={s} value={s}>{t.speeds[s]}</option>)}
              </select>
            </label>
            <button className="grid h-9 w-9 place-items-center rounded-md border border-silver/15 text-fg-muted hover:text-fg"
              onClick={() => { updateSettings({ sound: !settings.sound }); if (!settings.sound) setTimeout(() => play('toggle'), 10); }}
              aria-label={`${t.sound}: ${settings.sound ? t.on : t.off}`} aria-pressed={!settings.sound}>
              {settings.sound ? <IconSound size={17} /> : <IconMute size={17} />}
            </button>
            <button className="flex h-9 items-center gap-1.5 rounded-md border border-silver/15 px-2.5 text-xs font-semibold text-fg-muted hover:text-fg lg:hidden" onClick={() => setRefOpen(true)}>
              <IconInfo size={15} /> {t.reference}
            </button>
          </div>
        </div>
        {reduced && settings.holdemSpeed !== 'instant' && (
          <p className="text-[11px] text-fg-faint">{lang === 'is' ? 'Minnkuð hreyfing er virk — spil birtast strax.' : 'Reduced motion is on — cards appear instantly.'}</p>
        )}

        {/* Mode tabs */}
        <div className="scrollbar-none -mx-3 flex gap-1 overflow-x-auto px-3 sm:mx-0 sm:px-0" role="tablist" aria-label="Modes">
          {MODES.map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); play('tap'); }}
              className={`relative shrink-0 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${mode === m ? 'bg-ink-800 text-white' : 'text-fg-muted hover:text-fg'}`}>
              {t.modes[m]}
              {mode === m && <motion.span layoutId="holdem-tab" className="absolute inset-x-3 -bottom-px h-[2px] bg-crimson" />}
            </button>
          ))}
        </div>
        <p className="-mt-2 text-xs text-fg-faint">{t.modeBlurb[mode]}</p>

        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section aria-label={t.modes[mode]} className="min-w-0">
            <AnimatePresence mode="wait">
              <motion.div key={mode} initial={{ opacity: 0, y: reduced ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : 0.18 }}>
                {mode === 'practice' && <Practice />}
                {mode === 'challenge' && <Challenge />}
                {mode === 'academy' && <Academy />}
                {mode === 'showdown' && <Showdown />}
              </motion.div>
            </AnimatePresence>
          </section>

          <aside className="panel h-fit p-4">
            <div className="mb-3 grid grid-cols-2 gap-1 rounded-md border border-line/10 bg-ink-850 p-1" role="tablist">
              {(['ref', 'stats'] as const).map((s) => (
                <button key={s} role="tab" aria-selected={side === s} onClick={() => setSide(s)}
                  className={`h-8 rounded-sm text-xs font-semibold ${side === s ? 'bg-ink-600 text-fg ring-1 ring-silver/25' : 'text-fg-muted hover:text-fg'}`}>
                  {s === 'ref' ? t.reference : t.stats}
                </button>
              ))}
            </div>
            {side === 'ref' ? (
              <>
                <div className="mb-2 flex justify-between text-[10px] uppercase tracking-[0.18em] text-fg-faint"><span>{t.strongest}</span><span>↓ {t.weakest}</span></div>
                <ReferenceList />
              </>
            ) : <StatsPanel />}
            <p className="mt-4 border-t hairline pt-3 text-[11px] leading-relaxed text-fg-faint">{t.free}</p>
          </aside>
        </div>
      </div>

      <Dialog open={refOpen} onClose={() => setRefOpen(false)} title={t.reference}>
        <ReferenceList />
      </Dialog>
    </Ctx.Provider>
  );
}
