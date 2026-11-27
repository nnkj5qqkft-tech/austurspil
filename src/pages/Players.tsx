import { useState } from 'react';
import { Avatar, Dialog, PageHeader, relTime } from '../components/ui';
import { IconPlus, IconTrash } from '../components/Icons';
import { addProfile, deleteProfile, MAX_PROFILES, renameProfile, switchProfile, useActiveProfile, useStore } from '../store/store';
import { themeById } from '../lib/themes';
import { play } from '../lib/sound';
import type { Profile } from '../lib/types';

function NameForm({ initial = '', submitLabel, onSubmit, onCancel }: { initial?: string; submitLabel: string; onSubmit: (n: string) => string | null; onCancel: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); const err = onSubmit(name); setError(err); }} noValidate>
      <label htmlFor="pname" className="mb-1.5 block text-xs font-semibold text-fg-muted">Player name</label>
      <input id="pname" className={`input ${error ? 'border-crimson/60' : ''}`} value={name} maxLength={16} onChange={(e) => { setName(e.target.value); setError(null); }} autoComplete="off" data-autofocus aria-invalid={!!error} aria-describedby="pname-err" />
      <div id="pname-err" className="mt-1.5 flex h-4 justify-between text-xs">
        <span className="text-crimson-fg">{error}</span>
        <span className="num text-fg-faint">{name.trim().length}/16</span>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn-primary" disabled={!name.trim()}>{submitLabel}</button>
      </div>
    </form>
  );
}

export default function Players() {
  const profiles = useStore((s) => s.save.profiles);
  const active = useActiveProfile();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const full = profiles.length >= MAX_PROFILES;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader eyebrow="Local to this device" title="Players">
        <button className="btn-primary" onClick={() => setCreating(true)} disabled={full} title={full ? `Up to ${MAX_PROFILES} players` : undefined}><IconPlus size={16} /> New player</button>
      </PageHeader>
      <ul className="space-y-2">
        {profiles.map((p) => {
          const isActive = p.id === active.id;
          const played = p.history.length;
          return (
            <li key={p.id} className={`panel flex flex-wrap items-center gap-4 p-4 ${isActive ? '!border-silver/40' : ''}`}>
              <Avatar name={p.name} hue={p.hue} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="title-brand truncate text-sm text-fg">{p.name}</span>
                  {isActive && <span className="rounded-sm border border-crimson/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-crimson-fg">Playing</span>}
                </div>
                <div className="mt-0.5 text-xs text-fg-faint">
                  {played} plays logged · {p.unlockedThemes.length} themes · {themeById(p.theme).name} · joined {relTime(p.createdAt)}
                </div>
              </div>
              <div className="flex gap-1.5">
                {!isActive && <button className="btn-ghost h-9 px-3" onClick={() => { switchProfile(p.id); play('tap'); }}>Switch</button>}
                <button className="btn-ghost h-9 px-3" onClick={() => setRenaming(p)}>Rename</button>
                <button className="btn-ghost h-9 w-9 px-0 hover:text-crimson-fg" onClick={() => setDeleting(p)} aria-label={`Delete ${p.name}`}><IconTrash size={16} /></button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-fg-faint">Players live only in this browser&apos;s storage — there are no accounts, servers or online play. {full ? `You've reached the limit of ${MAX_PROFILES} players.` : ''}</p>

      <Dialog open={creating} onClose={() => setCreating(false)} title="New player">
        <NameForm submitLabel="Create & switch" onCancel={() => setCreating(false)} onSubmit={(n) => { const e = addProfile(n); if (!e) { setCreating(false); play('toggle'); } return e; }} />
      </Dialog>
      <Dialog open={!!renaming} onClose={() => setRenaming(null)} title="Rename player">
        {renaming && <NameForm initial={renaming.name} submitLabel="Save" onCancel={() => setRenaming(null)} onSubmit={(n) => { const e = renameProfile(renaming.id, n); if (!e) setRenaming(null); return e; }} />}
      </Dialog>
      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name ?? ''}?`}>
        <p className="text-sm text-fg-muted">All records, history and unlocked themes for this player will be permanently removed from this device.{profiles.length === 1 ? ' A fresh “Player One” will be created in its place.' : ''}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => setDeleting(null)} data-autofocus>Cancel</button>
          <button className="btn-danger" onClick={() => { if (deleting) deleteProfile(deleting.id); setDeleting(null); }}>Delete player</button>
        </div>
      </Dialog>
    </div>
  );
}
