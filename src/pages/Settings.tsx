import { useState } from 'react';
import { Dialog, PageHeader, Segmented, Toggle } from '../components/ui';
import { play } from '../lib/sound';
import { resetEverything, updateSettings, useSettings, useStore } from '../store/store';

export default function SettingsPage() {
  const s = useSettings();
  const saveError = useStore((st) => st.saveError);
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader eyebrow="Device preferences" title="Settings" />
      <div className="space-y-4">
        <section className="panel space-y-5 p-5">
          <h2 className="title-brand text-sm text-silver">Sound</h2>
          <Toggle id="snd" label="Sound effects" description="Short synthesised cues for deals, stars, timing and wins." checked={s.sound} onChange={(v) => { updateSettings({ sound: v }); if (v) setTimeout(() => play('toggle'), 10); }} />
          <div className={s.sound ? '' : 'pointer-events-none opacity-40'}>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="vol" className="text-sm font-semibold">Volume</label>
              <span className="num text-xs text-fg-muted">{Math.round(s.volume * 100)}%</span>
            </div>
            <input id="vol" type="range" min={0} max={1} step={0.05} value={s.volume} disabled={!s.sound}
              onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
              onPointerUp={() => play('tap')}
              className="w-full accent-[rgb(var(--crimson))]" />
          </div>
        </section>
        <section className="panel space-y-3 p-5">
          <h2 className="title-brand text-sm text-silver">Motion</h2>
          <p className="text-xs text-fg-muted">Reduce motion removes card flights, screen shake, parallax sparkle and pulsing. &ldquo;System&rdquo; follows your device setting.</p>
          <Segmented label="Reduced motion" value={s.reducedMotion} onChange={(v) => updateSettings({ reducedMotion: v })} options={[{ value: 'system', label: 'System' }, { value: 'on', label: 'Reduce' }, { value: 'off', label: 'Full motion' }]} />
        </section>
        <section className="panel space-y-3 p-5">
          <h2 className="title-brand text-sm text-silver">Data</h2>
          <p className="text-xs text-fg-muted">Everything is stored locally in this browser. Nothing is sent anywhere. {saveError && <span className="text-warn">Last save failed: {saveError}</span>}</p>
          <button className="btn-danger" onClick={() => setConfirm(true)}>Reset all players &amp; records</button>
        </section>
        <section className="panel p-5 text-xs leading-relaxed text-fg-muted">
          <h2 className="title-brand mb-2 text-sm text-silver">About Austurspil</h2>
          Austurspil is a free arcade. There are no deposits, withdrawals, purchases, wagers or prizes. Scores, streaks and themes are personal achievements with no monetary value.
        </section>
      </div>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Reset everything?">
        <p className="text-sm text-fg-muted">All players, records, history and unlocked themes on this device will be permanently deleted. Your sound and motion settings are kept. This can&apos;t be undone.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setConfirm(false)} data-autofocus>Cancel</button>
          <button className="btn-danger" onClick={() => { resetEverything(); setConfirm(false); }}>Reset everything</button>
        </div>
      </Dialog>
    </div>
  );
}
