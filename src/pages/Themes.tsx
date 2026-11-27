import { motion } from 'framer-motion';
import { THEMES } from '../lib/themes';
import { play } from '../lib/sound';
import { IconCheck, IconLock } from '../components/Icons';
import { PageHeader } from '../components/ui';
import { setTheme, useActiveProfile } from '../store/store';

export default function Themes() {
  const p = useActiveProfile();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader eyebrow="Cosmetics · earned through play" title="Themes">
        <div className="text-sm text-fg-muted"><span className="num font-bold text-fg">{p.unlockedThemes.length}</span> / {THEMES.length} unlocked</div>
      </PageHeader>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {THEMES.map((t) => {
          const unlocked = p.unlockedThemes.includes(t.id);
          const active = p.theme === t.id;
          const prog = t.progress(p.records);
          return (
            <li key={t.id} className={`panel relative overflow-hidden p-0 ${active ? '!border-silver/50' : ''}`}>
              {/* preview */}
              <div className="relative h-28 overflow-hidden border-b hairline" style={{ background: `radial-gradient(120% 120% at 100% 0%, ${t.swatch[0]}40, transparent 60%), radial-gradient(100% 100% at 0% 100%, rgb(227 16 28 / .18), transparent 60%), #0b0b0d` }}>
                <div className="absolute left-4 top-4 flex gap-1.5">
                  {t.swatch.map((c) => <span key={c} className="h-4 w-4 rounded-full ring-1 ring-white/10" style={{ background: c }} />)}
                </div>
                <div className="absolute bottom-4 left-4 flex items-center gap-2">
                  <span className="h-7 rounded-sm px-3 text-[11px] font-bold leading-7" style={{ background: '#e3101c', color: '#fff' }}>Play</span>
                  <span className="h-7 rounded-lg border border-white/15 px-3 text-[11px] font-semibold leading-7 text-white/80">Ghost</span>
                </div>
                <svg className="absolute -right-4 -top-2 h-32 w-32 opacity-80" viewBox="0 0 40 40" aria-hidden>
                  <path d="M20 4 L36 20 20 36 4 20Z" fill="none" stroke={t.swatch[0]} strokeWidth="1.5" />
                  <circle cx="20" cy="20" r="5" fill={t.swatch[2]} />
                </svg>
                {!unlocked && <div className="absolute inset-0 grid place-items-center bg-ink-950/60 backdrop-blur-[2px]"><IconLock size={22} className="text-fg-muted" /></div>}
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="title-brand text-base text-fg">{t.name}</h2>
                    <p className="mt-0.5 text-xs text-fg-muted">{t.tagline}</p>
                  </div>
                  {active && <span className="flex items-center gap-1 rounded-sm border border-silver/40 px-2 py-0.5 text-[11px] font-bold text-silver"><IconCheck size={12} /> Active</span>}
                </div>
                {!unlocked && (
                  <div className="mt-4">
                    <div className="text-xs font-semibold text-fg">{t.requirement}</div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-700">
                      <motion.div className="h-full rounded-full" style={{ background: t.swatch[0] }} initial={{ width: 0 }} animate={{ width: `${prog * 100}%` }} />
                    </div>
                    <div className="num mt-1.5 text-[11px] text-fg-faint">{t.progressLabel(p.records)}</div>
                  </div>
                )}
                <button
                  className={`${active || !unlocked ? 'btn-ghost' : 'btn-primary'} mt-4 w-full`}
                  disabled={!unlocked || active}
                  onClick={() => { setTheme(t.id); play('toggle'); }}
                >
                  {!unlocked ? 'Locked' : active ? 'Applied' : 'Apply theme'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-xs text-fg-faint">Themes are purely cosmetic and per player: they tint highlights, progress bars and in-game accents, while Austurspil crimson stays on every action. They can&apos;t be bought — only earned by reaching the goals above.</p>
    </div>
  );
}
