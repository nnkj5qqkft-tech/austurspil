"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { api, errMsg, useMe } from "@/lib/client";
import { LIBRARY_STATUSES, type GameCard, type Ref } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GameSearchBox, SignInPrompt } from "@/components/game-dialogs";
import { Button, ErrorState, Field, Input, Progress, Select, Spinner, Textarea } from "@/components/ui";
import { toast } from "sonner";

type PlatformOpt = { key: string; label: string; ids: number[]; available: boolean; note?: string };

const STEPS = ["Platforms", "Genres", "Favorite games", "Your library", "Profile & privacy"];

export default function Onboarding() {
  const { me } = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = React.useState(0);
  const [platforms, setPlatforms] = React.useState<string[]>([]);
  const [genres, setGenres] = React.useState<number[]>([]);
  const [favorites, setFavorites] = React.useState<GameCard[]>([]);
  const [library, setLibrary] = React.useState<{ game: GameCard; status: string }[]>([]);
  const [profile, setProfile] = React.useState({ displayName: "", bio: "", profileVisibility: "public", libraryVisibility: "public", activityVisibility: "friends" });
  const [busy, setBusy] = React.useState(false);
  const filters = useQuery({ queryKey: ["filters"], queryFn: () => api<{ platforms: PlatformOpt[]; genres: Ref[] }>("/catalog/filters"), staleTime: 3600_000, enabled: Boolean(me) });

  React.useEffect(() => {
    if (me) setProfile((p) => ({ ...p, displayName: p.displayName || me.displayName }));
  }, [me]);

  if (!me) return <SignInPrompt title="Sign in to set up your account" />;

  const saveStep = async () => {
    setBusy(true);
    try {
      if (step === 0 && platforms.length) {
        const ids = (filters.data?.platforms ?? []).filter((p) => platforms.includes(p.key)).flatMap((p) => p.ids);
        await api("/me/prefs", { method: "PATCH", body: { preferredPlatforms: ids.slice(0, 30) } });
      }
      if (step === 1 && genres.length) await api("/me/prefs", { method: "PATCH", body: { favoriteGenres: genres } });
      if (step === 2 && favorites.length) {
        await api("/me/profile", { method: "PATCH", body: { favoriteGameIds: favorites.map((g) => g.id) } });
        for (const g of favorites) await api(`/me/library/${g.id}`, { method: "PUT", body: { status: "completed", isFavorite: true } }).catch(() => {});
      }
      if (step === 3) for (const l of library) await api(`/me/library/${l.game.id}`, { method: "PUT", body: { status: l.status } });
      if (step === 4) {
        await api("/me/profile", { method: "PATCH", body: { displayName: profile.displayName, bio: profile.bio } });
        await api("/me/prefs", { method: "PATCH", body: { profileVisibility: profile.profileVisibility, libraryVisibility: profile.libraryVisibility, activityVisibility: profile.activityVisibility } });
      }
      next();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const next = async () => {
    if (step < STEPS.length - 1) return setStep(step + 1);
    await api("/me/onboarding", { method: "POST" });
    qc.invalidateQueries();
    toast.success("You're all set. Welcome to Krillion!");
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="mx-auto mt-6 max-w-2xl">
      <div className="mb-2 flex items-center justify-between text-xs text-subtle">
        <span className="font-medium uppercase tracking-wider text-accent">Step {step + 2} of 6 · {STEPS[step]}</span>
        <button onClick={next} className="hover:text-fg">{step === STEPS.length - 1 ? "Skip and finish" : "Skip this step"}</button>
      </div>
      <Progress value={((step + 2) / 6) * 100} />
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="mt-8">
          {step === 0 && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Where do you play?</h1>
              <p className="mt-1 text-sm text-muted">We&apos;ll prioritize games on these platforms.</p>
              <div className="mt-6">
                {filters.isLoading ? <Spinner /> : filters.error ? <ErrorState error={filters.error} /> : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {filters.data!.platforms.filter((p) => p.available).map((p) => (
                      <Choice key={p.key} on={platforms.includes(p.key)} onClick={() => setPlatforms((x) => (x.includes(p.key) ? x.filter((k) => k !== p.key) : [...x, p.key]))}>{p.label}</Choice>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">What do you like to play?</h1>
              <p className="mt-1 text-sm text-muted">Pick as many genres as you like.</p>
              <div className="mt-6">
                {filters.isLoading ? <Spinner /> : filters.error ? <ErrorState error={filters.error} /> : (
                  <div className="flex flex-wrap gap-2">
                    {filters.data!.genres.map((g) => (
                      <Choice key={g.id} pill on={genres.includes(g.id)} onClick={() => setGenres((x) => (x.includes(g.id) ? x.filter((k) => k !== g.id) : [...x, g.id]))}>{g.name}</Choice>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Your all-time favorites</h1>
              <p className="mt-1 text-sm text-muted">Choose up to 10. They&apos;ll appear on your profile and be marked completed in your library.</p>
              <Chosen items={favorites.map((g) => ({ key: g.id, label: g.name }))} onRemove={(id) => setFavorites((x) => x.filter((g) => g.id !== id))} />
              <div className="mt-4">
                <GameSearchBox autoFocus onPick={(g) => setFavorites((x) => (x.some((y) => y.id === g.id) || x.length >= 10 ? x : [...x, g]))} />
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Add games to your library</h1>
              <p className="mt-1 text-sm text-muted">What are you playing, what have you finished, what&apos;s next?</p>
              <ul className="mt-4 space-y-2">
                {library.map((l) => (
                  <li key={l.game.id} className="flex items-center gap-3 rounded-lg border border-line px-3 py-2">
                    <span className="flex-1 truncate text-sm">{l.game.name}</span>
                    <Select className="h-8 w-40" value={l.status} onChange={(e) => setLibrary((x) => x.map((y) => (y.game.id === l.game.id ? { ...y, status: e.target.value } : y)))}>
                      {LIBRARY_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </Select>
                    <button aria-label={`Remove ${l.game.name}`} onClick={() => setLibrary((x) => x.filter((y) => y.game.id !== l.game.id))} className="text-subtle hover:text-fg"><X className="size-4" /></button>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <GameSearchBox onPick={(g) => setLibrary((x) => (x.some((y) => y.game.id === g.id) ? x : [...x, { game: g, status: "playing" }]))} />
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <h1 className="text-2xl font-semibold tracking-tight">Make it yours</h1>
              <p className="mt-1 text-sm text-muted">You can change any of this later in Settings.</p>
              <div className="mt-6 space-y-4">
                <Field label="Display name">
                  <Input maxLength={40} value={profile.displayName} onChange={(e) => setProfile({ ...profile, displayName: e.target.value })} />
                </Field>
                <Field label="Bio">
                  <Textarea rows={3} maxLength={600} value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} placeholder="What kind of player are you?" />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  {(["profileVisibility", "libraryVisibility", "activityVisibility"] as const).map((k) => (
                    <Field key={k} label={{ profileVisibility: "Profile", libraryVisibility: "Library", activityVisibility: "Activity" }[k]}>
                      <Select value={profile[k]} onChange={(e) => setProfile({ ...profile, [k]: e.target.value })}>
                        <option value="public">Public</option>
                        <option value="friends">Friends only</option>
                        <option value="private">Only me</option>
                      </Select>
                    </Field>
                  ))}
                </div>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="mt-10 flex items-center justify-between">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
        <Button variant="primary" size="lg" loading={busy} onClick={saveStep}>{step === STEPS.length - 1 ? "Finish" : "Continue"}</Button>
      </div>
    </div>
  );
}

function Choice({ on, onClick, children, pill }: { on: boolean; onClick: () => void; children: React.ReactNode; pill?: boolean }) {
  return (
    <button aria-pressed={on} onClick={onClick} className={cn("flex items-center justify-between gap-2 border text-sm font-medium transition-colors", pill ? "h-9 rounded-full px-4" : "h-12 rounded-xl px-4", on ? "border-accent bg-accent-soft text-fg" : "border-line text-muted hover:border-subtle/60 hover:text-fg")}>
      {children}
      {on && <Check className="size-4 text-accent" />}
    </button>
  );
}

function Chosen({ items, onRemove }: { items: { key: number; label: string }[]; onRemove: (k: number) => void }) {
  if (!items.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {items.map((i) => (
        <span key={i.key} className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-sm text-fg">
          {i.label}
          <button aria-label={`Remove ${i.label}`} onClick={() => onRemove(i.key)} className="grid size-5 place-items-center rounded-full hover:bg-accent/30"><X className="size-3" /></button>
        </span>
      ))}
    </div>
  );
}
