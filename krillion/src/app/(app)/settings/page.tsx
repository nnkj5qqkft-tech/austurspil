"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { api, download, errMsg, useAction, useMe } from "@/lib/client";
import type { GameCard, Ref } from "@/lib/types";
import { cn, withBase } from "@/lib/utils";
import { RawgKeyForm } from "@/components/rawg-key";
import { GameSearchBox, SignInPrompt } from "@/components/game-dialogs";
import { DEFAULT_PREFS, type ClientPrefs } from "@/components/providers";
import { Avatar, Button, Card, Dialog, Field, Input, PageHeader, Segmented, Select, Skeleton, Switch, Tabs, Textarea, useConfirm } from "@/components/ui";

type Prefs = ClientPrefs & {
  profileVisibility: string; libraryVisibility: string; activityVisibility: string; statsVisibility: string; friendRequestsFrom: string;
  preferredPlatforms: number[]; favoriteGenres: number[]; notificationSettings: Record<string, boolean>;
  recommendationPrefs: { excludeGenres?: number[] };
};
type Tab = "data" | "profile" | "appearance" | "content" | "gaming" | "notifications";

const ACCENTS = ["#8B5CF6", "#6366F1", "#0EA5E9", "#14B8A6", "#22C55E", "#F59E0B", "#F97316", "#EF4444", "#EC4899"];

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function Inner() {
  const { me, loading } = useMe();
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const tab = (sp.get("tab") as Tab) || "data";
  const q = useQuery({ queryKey: ["prefs-full"], queryFn: () => api<{ prefs: Prefs; notificationKinds: { key: string; label: string }[] }>("/me/prefs"), enabled: Boolean(me) });
  const patch = useAction((p: Partial<Prefs>) => api("/me/prefs", { method: "PATCH", body: p }), {
    onDone: (p) => {
      qc.setQueryData(["prefs-full"], (old: { prefs: Prefs } | undefined) => old && { ...old, prefs: { ...old.prefs, ...p } });
      qc.setQueryData(["prefs"], (old: ClientPrefs | undefined) => ({ ...(old ?? DEFAULT_PREFS), ...p }));
      if ("homepageSections" in p || "favoriteGenres" in p || "preferredPlatforms" in p) qc.invalidateQueries({ queryKey: ["home"] });
      toast.success("Saved", { id: "prefs-saved" });
    },
  });
  if (loading) return null;
  if (!me) return <SignInPrompt />;
  const p = q.data?.prefs;
  const set = (k: keyof Prefs) => (v: unknown) => patch.mutate({ [k]: v } as Partial<Prefs>);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" />
      <Tabs
        className="mb-6"
        value={tab}
        onChange={(t) => router.replace(`/settings?tab=${t}`)}
        tabs={[
          { value: "data", label: "Game data" },
          { value: "profile", label: "Profile" },
          { value: "appearance", label: "Appearance" },
          { value: "content", label: "Content" },
          { value: "gaming", label: "Gaming" },
          { value: "notifications", label: "Notifications" },
        ]}
      />
      {!p ? <Skeleton className="h-80" /> : (
        <div className="space-y-4">
          {tab === "data" && <DataTab />}
          {tab === "profile" && <ProfileTab />}
          {tab === "appearance" && (
            <>
              <Section title="Theme">
                <Segmented value={p.theme} onChange={set("theme")} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }]} />
              </Section>
              <Section title="Accent color" description="Used for buttons, highlights and charts.">
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENTS.map((c) => (
                    <button key={c} onClick={() => set("accent")(c)} aria-label={`Accent ${c}`} aria-pressed={p.accent.toLowerCase() === c.toLowerCase()} className={cn("size-8 rounded-full border-2 transition-transform hover:scale-110", p.accent.toLowerCase() === c.toLowerCase() ? "border-fg" : "border-transparent")} style={{ background: c }} />
                  ))}
                  <label className="ml-2 flex items-center gap-2 text-xs text-muted">Custom <input type="color" value={p.accent} onChange={(e) => set("accent")(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent" /></label>
                </div>
              </Section>
              <Section title="Layout">
                <Switch label="Compact mode" description="Tighter spacing throughout the app." checked={p.compact} onCheckedChange={set("compact")} />
                <Switch label="Reduce motion" description="Turns off animations and transitions. Your system setting is also respected." checked={p.reducedMotion} onCheckedChange={set("reducedMotion")} />
                <div className="flex items-center justify-between py-2">
                  <div><div className="text-sm">Card size</div><div className="text-xs text-subtle">How large game cards appear in grids.</div></div>
                  <Segmented size="sm" value={p.cardSize} onChange={set("cardSize")} options={[{ value: "sm", label: "Small" }, { value: "md", label: "Medium" }, { value: "lg", label: "Large" }]} />
                </div>
              </Section>
            </>
          )}
          {tab === "content" && (
            <Section title="Content">
              <Switch label="Show spoilers automatically" description="Reveal spoiler-tagged text without clicking." checked={p.showSpoilers} onCheckedChange={set("showSpoilers")} />
              <Switch label="Blur adults-only artwork" description="Blurs cover art for games rated Adults Only." checked={p.hideMature} onCheckedChange={set("hideMature")} />
            </Section>
          )}
          {tab === "gaming" && <GamingTab p={p} set={set} />}
          {tab === "notifications" && (
            <Section title="Notify me about" description="Shown in the bell menu while you use Krillion.">
              {q.data!.notificationKinds.filter((k) => k.key === "release" || k.key === "milestone").map((k) => (
                <Switch key={k.key} label={k.label} checked={p.notificationSettings[k.key] !== false} onCheckedChange={(v) => set("notificationSettings")({ ...p.notificationSettings, [k.key]: v })} />
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function GamingTab({ p, set }: { p: Prefs; set: (k: keyof Prefs) => (v: unknown) => void }) {
  const filters = useQuery({ queryKey: ["filters"], queryFn: () => api<{ platforms: { key: string; label: string; ids: number[]; available: boolean }[]; genres: Ref[] }>("/catalog/filters"), staleTime: 3600_000 });
  const toggleNum = (k: "preferredPlatforms" | "favoriteGenres", ids: number[]) => {
    const cur = new Set(p[k]);
    const on = ids.every((i) => cur.has(i));
    ids.forEach((i) => (on ? cur.delete(i) : cur.add(i)));
    set(k)([...cur]);
  };
  const excluded = new Set(p.recommendationPrefs?.excludeGenres ?? []);
  return (
    <>
      <Section title="Preferred platforms" description="Recommendations favor games on these platforms.">
        <div className="flex flex-wrap gap-1.5">
          {filters.data?.platforms.filter((x) => x.available).map((x) => {
            const on = x.ids.every((i) => p.preferredPlatforms.includes(i));
            return <button key={x.key} aria-pressed={on} onClick={() => toggleNum("preferredPlatforms", x.ids)} className={cn("h-8 rounded-full border px-3 text-xs font-medium", on ? "border-accent bg-accent-soft" : "border-line text-muted hover:text-fg")}>{x.label}</button>;
          })}
        </div>
      </Section>
      <Section title="Favorite genres">
        <div className="flex flex-wrap gap-1.5">
          {filters.data?.genres.map((g) => {
            const on = p.favoriteGenres.includes(g.id);
            return <button key={g.id} aria-pressed={on} onClick={() => toggleNum("favoriteGenres", [g.id])} className={cn("h-8 rounded-full border px-3 text-xs font-medium", on ? "border-accent bg-accent-soft" : "border-line text-muted hover:text-fg")}>{g.name}</button>;
          })}
        </div>
      </Section>
      <Section title="Recommendations" description="Genres you never want recommended.">
        <div className="flex flex-wrap gap-1.5">
          {filters.data?.genres.map((g) => {
            const on = excluded.has(g.id);
            return <button key={g.id} aria-pressed={on} onClick={() => { const n = new Set(excluded); if (on) n.delete(g.id); else n.add(g.id); set("recommendationPrefs")({ ...p.recommendationPrefs, excludeGenres: [...n] }); }} className={cn("h-8 rounded-full border px-3 text-xs font-medium", on ? "border-red-500/50 bg-red-500/10 text-red-300" : "border-line text-muted hover:text-fg")}>{on && <X className="mr-1 inline size-3" />}{g.name}</button>;
          })}
        </div>
      </Section>
      <Section title="Defaults">
        <div className="flex items-center justify-between py-2">
          <div className="text-sm">Default library & discover view</div>
          <Segmented size="sm" value={p.defaultLibraryView} onChange={set("defaultLibraryView")} options={[{ value: "grid", label: "Grid" }, { value: "compact", label: "Compact" }, { value: "list", label: "List" }]} />
        </div>
        <div className="flex items-center justify-between py-2">
          <div><div className="text-sm">Rating display</div><div className="text-xs text-subtle">You always rate 1–10 in half points; this changes how scores are shown.</div></div>
          <Segmented size="sm" value={p.ratingDisplay} onChange={set("ratingDisplay")} options={[{ value: "10", label: "10" }, { value: "5", label: "5 stars" }, { value: "100", label: "100" }]} />
        </div>
      </Section>
    </>
  );
}

function ProfileTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-profile"], queryFn: () => api<{ displayName: string; bio: string; avatarUrl: string | null; bannerUrl: string | null; accentColor: string; profileTheme: string; favoriteGames: GameCard[] }>("/me/profile") });
  const [f, setF] = React.useState<{ displayName: string; bio: string; avatarUrl: string | null; bannerUrl: string | null; accentColor: string; profileTheme: string; favoriteGames: GameCard[] } | null>(null);
  const [picking, setPicking] = React.useState(false);
  const [uploading, setUploading] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (q.data && !f) setF(q.data);
  }, [q.data, f]);
  const save = useAction(
    () => api("/me/profile", { method: "PATCH", body: { displayName: f!.displayName, bio: f!.bio, avatarUrl: f!.avatarUrl, bannerUrl: f!.bannerUrl, accentColor: f!.accentColor, profileTheme: f!.profileTheme, favoriteGameIds: f!.favoriteGames.map((g) => g.id) } }),
    { invalidate: [["my-profile"], ["profile"], ["me"]], success: "Profile saved" },
  );
  const upload = async (kind: "avatarUrl" | "bannerUrl", file?: File) => {
    if (!file) return;
    setUploading(kind);
    try {
      const url = await resizeImage(file, kind === "avatarUrl" ? 256 : 1400);
      setF((x) => x && { ...x, [kind]: url });
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(null);
    }
  };
  if (!f) return <Skeleton className="h-80" />;
  return (
    <>
      <Section title="Images">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar user={{ username: f.displayName || "you", displayName: f.displayName, avatarUrl: f.avatarUrl }} size={64} />
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-4 text-sm font-medium hover:bg-card-hover"><Upload className="size-4" /> {uploading === "avatarUrl" ? "Uploading…" : "Upload avatar"}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => upload("avatarUrl", e.target.files?.[0])} /></label>
            {f.avatarUrl && <Button variant="ghost" size="sm" onClick={() => setF({ ...f, avatarUrl: null })}>Remove</Button>}
          </div>
          <div>
            <div className="relative h-28 overflow-hidden rounded-xl border border-line bg-gradient-to-br from-accent/30 to-bg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.bannerUrl && <img src={f.bannerUrl} alt="" className="h-full w-full object-cover" />}
            </div>
            <div className="mt-2 flex gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 text-[13px] font-medium hover:bg-card-hover"><Upload className="size-4" /> {uploading === "bannerUrl" ? "Uploading…" : "Upload banner"}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => upload("bannerUrl", e.target.files?.[0])} /></label>
              {f.bannerUrl && <Button variant="ghost" size="sm" onClick={() => setF({ ...f, bannerUrl: null })}>Remove</Button>}
            </div>
            <p className="mt-1 text-xs text-subtle">PNG, JPEG, WebP or GIF. Images are resized and stored in this browser.</p>
          </div>
        </div>
      </Section>
      <Section title="About you">
        <div className="space-y-4">
          <Field label="Display name"><Input maxLength={40} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
          <Field label="Bio" hint={`${f.bio.length}/600`}><Textarea rows={4} maxLength={600} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
        </div>
      </Section>
      <Section title="Profile theme">
        <div className="flex flex-wrap gap-2">
          {["default", "midnight", "ember", "forest", "ocean"].map((t) => <button key={t} aria-pressed={f.profileTheme === t} onClick={() => setF({ ...f, profileTheme: t })} className={cn("h-9 rounded-lg border px-3 text-[13px] capitalize", f.profileTheme === t ? "border-accent bg-accent-soft" : "border-line text-muted")}>{t}</button>)}
          <label className="flex items-center gap-2 text-xs text-muted">Profile accent <input type="color" value={f.accentColor} onChange={(e) => setF({ ...f, accentColor: e.target.value.toUpperCase() })} className="h-9 w-10 cursor-pointer rounded border border-line bg-transparent" /></label>
        </div>
      </Section>
      <Section title="Favorite games" description="Up to 10, shown at the top of your profile.">
        <ul className="mb-3 flex flex-wrap gap-2">
          {f.favoriteGames.map((g) => <li key={g.id} className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1.5 text-sm">{g.name}<button aria-label={`Remove ${g.name}`} onClick={() => setF({ ...f, favoriteGames: f.favoriteGames.filter((x) => x.id !== g.id) })} className="grid size-5 place-items-center rounded-full hover:bg-accent/30"><X className="size-3" /></button></li>)}
        </ul>
        {f.favoriteGames.length < 10 && <Button size="sm" onClick={() => setPicking(true)}>Add favorite</Button>}
      </Section>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => { setF(q.data!); qc.invalidateQueries({ queryKey: ["my-profile"] }); }}>Reset</Button>
        <Button variant="primary" onClick={() => save.mutate(undefined)} loading={save.isPending}>Save profile</Button>
      </div>
      <Dialog open={picking} onOpenChange={setPicking} title="Add a favorite game">
        <GameSearchBox autoFocus onPick={(g) => { if (!f.favoriteGames.some((x) => x.id === g.id)) setF({ ...f, favoriteGames: [...f.favoriteGames, g].slice(0, 10) }); setPicking(false); }} />
      </Dialog>
    </>
  );
}

async function resizeImage(file: File, max: number): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error("Choose a PNG, JPEG, WebP or GIF image.");
  if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large (15 MB max).");
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

function DataTab() {
  const { me } = useMe();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [username, setUsername] = React.useState(me!.username);
  const saveUsername = useAction(() => api("/me/account", { method: "PATCH", body: { username } }), { invalidate: [["me"]], success: "Username changed" });
  const reset = async () => {
    if (!(await confirm({ title: "Erase all Krillion data in this browser?", description: "Your profile, library, ratings, reviews, collections and settings will be deleted. Export first if you want a copy. This can't be undone.", confirmLabel: "Erase everything", danger: true }))) return;
    const { destroyDatabase } = await import("@/server/db");
    await destroyDatabase();
    localStorage.clear();
    window.location.href = withBase("/");
  };
  return (
    <>
      <Section title="RAWG API key" description="Krillion loads games, artwork and release dates from RAWG. Each player uses their own free key; it's stored only in this browser and sent only to RAWG.">
        <RawgKeyForm />
      </Section>
      <Section title="Username">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); saveUsername.mutate(undefined); }}>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} maxLength={20} aria-label="Username" />
          <Button type="submit" disabled={username === me!.username || !/^[a-zA-Z0-9_]{3,20}$/.test(username)} loading={saveUsername.isPending}>Save</Button>
        </form>
      </Section>
      <Section title="Your data" description="Everything lives in this browser's storage. Clearing site data or switching browsers starts fresh, so export a copy now and then.">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => download("/me/export", `krillion-data-${new Date().toISOString().slice(0, 10)}.json`)}><Download className="size-4" /> Export all data (JSON)</Button>
          <Button variant="ghost" onClick={() => download("/me/library/export?format=csv", `krillion-library-${new Date().toISOString().slice(0, 10)}.csv`)}>Library as CSV</Button>
        </div>
      </Section>
      <Section title="Erase data" description="Deletes your profile and everything you've tracked from this browser.">
        <Button variant="danger" onClick={reset}>Erase all data</Button>
      </Section>
    </>
  );
}

export default function SettingsPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
