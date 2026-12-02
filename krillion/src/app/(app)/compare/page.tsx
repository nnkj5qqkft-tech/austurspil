"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Plus, Scale, X } from "lucide-react";
import { api } from "@/lib/client";
import type { GameCard, Ref } from "@/lib/types";
import { fmtRating, formatDate } from "@/lib/utils";
import { GameSearchBox } from "@/components/game-dialogs";
import { usePrefs } from "@/components/providers";
import { Badge, Button, Dialog, EmptyState, ErrorState, PageHeader, Skeleton } from "@/components/ui";

interface G extends GameCard {
  cover: string | null;
  developers: Ref[];
  publishers: Ref[];
  tags: Ref[];
  community: { averageRating: number | null; ratingCount: number };
  platformDetails: (Ref & { requirements: { minimum?: string } | null })[];
  myRating: number | null;
  steam: { price: { final: string } | null; isFree: boolean; accessibility: string[]; languages: string[]; controllerSupport: string | null; requirements: { minimum: string | null }; fetchedAt: string } | null;
}

const MODES = new Set(["singleplayer", "multiplayer", "co-op", "online-co-op", "local-co-op", "split-screen", "pvp", "online-multiplayer", "massively-multiplayer"]);
const NA = <span className="text-subtle">Not available</span>;

function Inner() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const { ratingDisplay } = usePrefs();
  const [adding, setAdding] = React.useState(false);
  const slugs = (sp.get("games") ?? "").split(",").filter(Boolean).slice(0, 4);
  React.useEffect(() => {
    if (!slugs.length) {
      const saved: string[] = JSON.parse(localStorage.getItem("kr-compare") ?? "[]");
      if (saved.length) router.replace(`${path}?games=${saved.join(",")}`);
    } else localStorage.setItem("kr-compare", JSON.stringify(slugs));
  }, [slugs.join(","), path, router]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQuery({ queryKey: ["compare", slugs.join(",")], queryFn: () => api<{ games: G[] }>(`/compare?games=${slugs.join(",")}`), enabled: slugs.length > 0, staleTime: 600_000 });
  const set = (list: string[]) => router.replace(list.length ? `${path}?games=${list.join(",")}` : path);
  const games = q.data?.games ?? [];
  const rows: [string, (g: G) => React.ReactNode][] = [
    ["Krillion rating", (g) => (g.community.averageRating != null ? <span><b className="text-fg">{fmtRating(g.community.averageRating, ratingDisplay)}</b> <span className="text-xs text-subtle">({g.community.ratingCount})</span></span> : <span className="text-subtle">No ratings</span>)],
    ["Your rating", (g) => (g.myRating != null ? fmtRating(g.myRating, ratingDisplay) : <span className="text-subtle">Not rated</span>)],
    ["Critic score", (g) => g.metacritic ?? NA],
    ["RAWG rating", (g) => (g.rawgRating ? `${g.rawgRating.toFixed(2)} / 5` : NA)],
    ["Release date", (g) => (g.tba ? "TBA" : g.released ? formatDate(g.released) : NA)],
    ["Genres", (g) => (g.genres.length ? <div className="flex flex-wrap gap-1">{g.genres.map((x) => <Badge key={x.id}>{x.name}</Badge>)}</div> : NA)],
    ["Platforms", (g) => (g.platforms.length ? g.platforms.map((p) => p.name).join(", ") : NA)],
    ["Developers", (g) => (g.developers.length ? g.developers.map((d) => d.name).join(", ") : NA)],
    ["Publishers", (g) => (g.publishers.length ? g.publishers.map((d) => d.name).join(", ") : NA)],
    ["Game modes", (g) => { const m = g.tags.filter((t) => MODES.has(t.slug)); return m.length ? m.map((t) => t.name).join(", ") : NA; }],
    ["Average playtime", (g) => (g.playtime ? `${g.playtime} hours` : NA)],
    ["Price (Steam, US)", (g) => (g.steam ? (g.steam.isFree ? "Free" : g.steam.price?.final ?? NA) : NA)],
    ["Controller support", (g) => (g.steam?.controllerSupport ? (g.steam.controllerSupport === "full" ? "Full" : "Partial") : NA)],
    ["Accessibility (Steam)", (g) => (g.steam?.accessibility.length ? g.steam.accessibility.join(", ") : NA)],
    ["Languages (Steam)", (g) => (g.steam?.languages.length ? `${g.steam.languages.length} languages` : NA)],
    ["PC minimum requirements", (g) => { const r = g.steam?.requirements.minimum ?? g.platformDetails.find((p) => p.slug === "pc")?.requirements?.minimum; return r ? <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed">{r.replace(/^Minimum:\s*/i, "")}</pre> : NA; }],
  ];
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Compare games" description="Put up to four games side by side. Prices and accessibility come from Steam when the game is sold there." actions={slugs.length < 4 && <Button variant="primary" size="sm" onClick={() => setAdding(true)}><Plus className="size-4" /> Add game</Button>} />
      {!slugs.length ? (
        <EmptyState icon={Scale} title="Nothing to compare yet" action={<Button variant="primary" onClick={() => setAdding(true)}><Plus className="size-4" /> Add a game</Button>}>Add games here, or use “Add to comparison” on any game page.</EmptyState>
      ) : q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-[600px]" /> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[720px] table-fixed text-left text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th className="w-44 bg-bg-2 p-3" />
                {games.map((g) => (
                  <th key={g.id} className="p-3 align-top font-normal">
                    <div className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g.image ? <img src={g.image} alt="" className="aspect-video w-full rounded-lg object-cover" /> : <div className="aspect-video rounded-lg bg-card" />}
                      <button onClick={() => set(slugs.filter((s) => s !== g.slug))} aria-label={`Remove ${g.name}`} className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-md bg-black/60 text-white hover:bg-black/80"><X className="size-3.5" /></button>
                    </div>
                    <Link href={`/games/${g.slug}`} className="mt-2 block text-sm font-semibold hover:text-accent">{g.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(([label, render]) => (
                <tr key={label}>
                  <th scope="row" className="bg-bg-2 p-3 text-xs font-medium text-subtle">{label}</th>
                  {games.map((g) => <td key={g.id} className="p-3 align-top text-muted">{render(g)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialog open={adding} onOpenChange={setAdding} title="Add a game to compare">
        <GameSearchBox autoFocus onPick={(g) => { if (!slugs.includes(g.slug)) set([...slugs, g.slug].slice(0, 4)); setAdding(false); }} />
      </Dialog>
    </div>
  );
}

export default function ComparePage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
