"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Check, Grid3x3, LayoutGrid, List, Link2, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/client";
import type { GameCard, Paged, Ref } from "@/lib/types";
import { TAG_FILTERS } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { GameGrid } from "./games";
import { usePrefs } from "./providers";
import { Badge, Button, EmptyState, ErrorState, Input, PageHeader, Segmented, Select, Tip } from "./ui";

interface Filters {
  platforms: { key: string; label: string; ids: number[]; available: boolean; note?: string }[];
  genres: Ref[];
  sorts: { key: string; label: string }[];
}

const LIST_KEYS = ["genres", "platforms", "modes", "features"];

export function Discover({ title, description, preset = {} }: { title: string; description?: string; preset?: Record<string, string> }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const prefs = usePrefs();
  const [panel, setPanel] = React.useState(false);
  const view = (sp.get("view") as "grid" | "compact" | "list") || prefs.defaultLibraryView || "grid";

  const params = React.useMemo(() => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(preset)) if (!p.has(k)) p.set(k, v);
    p.delete("view");
    return p;
  }, [sp, preset]);

  const filters = useQuery({ queryKey: ["filters"], queryFn: () => api<Filters>("/catalog/filters"), staleTime: 3600_000 });
  const results = useInfiniteQuery({
    queryKey: ["discover", params.toString()],
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams(params);
      p.set("page", String(pageParam));
      return api<Paged<GameCard>>(`/games?${p}`);
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    staleTime: 300_000,
  });

  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(sp.toString());
    if (v === null || v === "") p.delete(k);
    else p.set(k, v);
    router.replace(`${path}?${p}`, { scroll: false });
  };
  const toggleList = (k: string, v: string) => {
    const cur = (params.get(k) ?? "").split(",").filter(Boolean);
    setParam(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(","));
  };
  const has = (k: string, v: string) => (params.get(k) ?? "").split(",").includes(v);
  const activeCount = [...LIST_KEYS.map((k) => (params.get(k) ?? "").split(",").filter(Boolean).length), params.get("from") ? 1 : 0, params.get("to") ? 1 : 0, params.get("metacritic") ? 1 : 0, params.get("developer") ? 1 : 0, params.get("publisher") ? 1 : 0, params.get("indie") ? 1 : 0].reduce((a, b) => a + b, 0);

  // Infinite scroll sentinel
  const sentinel = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => {
      if (e[0].isIntersecting && results.hasNextPage && !results.isFetchingNextPage) results.fetchNextPage();
    }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [results]);

  const games = results.data?.pages.flatMap((p) => p.results) ?? [];
  const uniq = games.filter((g, i) => games.findIndex((x) => x.id === g.id) === i);
  const count = results.data?.pages[0]?.count;
  const sort = params.get("sort") ?? "popular";
  const localSort = sort === "most_reviewed" || sort === "most_wishlisted";

  const filterPanel = (
    <div className="space-y-6">
      <FilterGroup title="Platform">
        <div className="flex flex-wrap gap-1.5">
          {filters.data?.platforms.map((p) =>
            p.available ? (
              <Chip key={p.key} on={has("platforms", p.key)} onClick={() => toggleList("platforms", p.key)}>{p.label}</Chip>
            ) : (
              <Tip key={p.key} content={p.note}>
                <span><Chip on={false} disabled>{p.label}</Chip></span>
              </Tip>
            ),
          )}
        </div>
      </FilterGroup>
      <FilterGroup title="Genre">
        <div className="flex flex-wrap gap-1.5">
          {filters.data?.genres.map((g) => <Chip key={g.id} on={has("genres", g.slug)} onClick={() => toggleList("genres", g.slug)}>{g.name}</Chip>)}
        </div>
      </FilterGroup>
      <FilterGroup title="Game modes">
        <div className="flex flex-wrap gap-1.5">
          {TAG_FILTERS.filter((t) => t.group === "modes").map((t) => <Chip key={t.slug} on={has("modes", t.slug)} onClick={() => toggleList("modes", t.slug)}>{t.label}</Chip>)}
        </div>
      </FilterGroup>
      <FilterGroup title="Features">
        <div className="flex flex-wrap gap-1.5">
          {TAG_FILTERS.filter((t) => t.group === "features").map((t) => <Chip key={t.slug} on={has("features", t.slug)} onClick={() => toggleList("features", t.slug)}>{t.label}</Chip>)}
          <Chip on={params.get("indie") === "1"} onClick={() => setParam("indie", params.get("indie") === "1" ? null : "1")}>Indie</Chip>
          <Tip content="RAWG doesn't classify games as AAA, so this filter isn't available.">
            <span><Chip on={false} disabled>AAA</Chip></span>
          </Tip>
        </div>
      </FilterGroup>
      <FilterGroup title="Release year">
        <div className="flex items-center gap-2">
          <Input type="number" placeholder="From" min={1970} max={2035} defaultValue={params.get("from") ?? ""} onBlur={(e) => setParam("from", e.target.value)} aria-label="From year" />
          <span className="text-subtle">–</span>
          <Input type="number" placeholder="To" min={1970} max={2035} defaultValue={params.get("to") ?? ""} onBlur={(e) => setParam("to", e.target.value)} aria-label="To year" />
        </div>
      </FilterGroup>
      <FilterGroup title="Minimum critic score">
        <Select value={params.get("metacritic") ?? ""} onChange={(e) => setParam("metacritic", e.target.value)} aria-label="Minimum Metacritic score">
          <option value="">Any</option>
          <option value="60">60+</option>
          <option value="70">70+</option>
          <option value="80">80+</option>
          <option value="90">90+</option>
        </Select>
        <p className="mt-1.5 text-[11px] text-subtle">Metacritic score via RAWG. Krillion community ratings are shown on game pages.</p>
      </FilterGroup>
      <FilterGroup title="Developer / publisher">
        <div className="space-y-2">
          <Input placeholder="Developer slug, e.g. fromsoftware" defaultValue={params.get("developer") ?? ""} onBlur={(e) => setParam("developer", e.target.value.trim().toLowerCase())} aria-label="Developer" />
          <Input placeholder="Publisher slug, e.g. nintendo" defaultValue={params.get("publisher") ?? ""} onBlur={(e) => setParam("publisher", e.target.value.trim().toLowerCase())} aria-label="Publisher" />
        </div>
        <p className="mt-1.5 text-[11px] text-subtle">Tip: search a studio with ⌘K and pick it to filter by it.</p>
      </FilterGroup>
      <FilterGroup title="Not available from our data source">
        <p className="text-[11px] leading-relaxed text-subtle">Accessibility features, supported languages and controller details aren&apos;t filterable in RAWG. When a game is on Steam, its game page shows Steam&apos;s accessibility, language and controller information.</p>
      </FilterGroup>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(location.href); toast.success("Link copied — filters are included"); }}>
              <Link2 className="size-4" /> Share
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <form
          className="min-w-48 flex-1 sm:max-w-xs"
          onSubmit={(e) => {
            e.preventDefault();
            setParam("q", new FormData(e.currentTarget).get("q") as string);
          }}
        >
          <Input name="q" placeholder="Filter by title…" defaultValue={params.get("q") ?? ""} aria-label="Search titles" key={params.get("q") ?? ""} />
        </form>
        <Button size="md" onClick={() => setPanel((p) => !p)} aria-expanded={panel} className="lg:hidden">
          <SlidersHorizontal className="size-4" /> Filters {activeCount > 0 && <Badge tone="accent">{activeCount}</Badge>}
        </Button>
        <Select className="w-auto min-w-44" value={sort} onChange={(e) => setParam("sort", e.target.value)} aria-label="Sort by">
          {(filters.data?.sorts ?? [{ key: "popular", label: "Most Popular" }]).map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </Select>
        <div className="ml-auto flex items-center gap-2">
          {count !== undefined && <span className="hidden text-xs text-subtle sm:inline">{count.toLocaleString()} games</span>}
          <Segmented
            label="View"
            size="sm"
            value={view}
            onChange={(v) => setParam("view", v)}
            options={[
              { value: "grid", label: <LayoutGrid className="size-3.5" />, title: "Grid" },
              { value: "compact", label: <Grid3x3 className="size-3.5" />, title: "Compact grid" },
              { value: "list", label: <List className="size-3.5" />, title: "List" },
            ]}
          />
        </div>
      </div>
      {activeCount > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-1.5">
          {LIST_KEYS.flatMap((k) =>
            (params.get(k) ?? "").split(",").filter(Boolean).filter((v) => !(k in preset && preset[k].split(",").includes(v))).map((v) => (
              <button key={k + v} onClick={() => toggleList(k, v)} className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-card px-2.5 text-xs text-fg hover:border-subtle/50">
                {labelFor(k, v, filters.data)} <X className="size-3 text-subtle" />
              </button>
            )),
          )}
          {["from", "to", "metacritic", "developer", "publisher", "indie"].filter((k) => params.get(k) && !(k in preset)).map((k) => (
            <button key={k} onClick={() => setParam(k, null)} className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-card px-2.5 text-xs text-fg hover:border-subtle/50">
              {{ from: "From ", to: "To ", metacritic: "Metacritic ", developer: "Dev: ", publisher: "Pub: ", indie: "Indie" }[k]}{k === "indie" ? "" : params.get(k)}{k === "metacritic" ? "+" : ""} <X className="size-3 text-subtle" />
            </button>
          ))}
          <button onClick={() => router.replace(path)} className="ml-1 text-xs font-medium text-muted hover:text-fg">Clear all</button>
        </div>
      )}
      <div className="flex gap-8">
        <aside className={cn("w-64 shrink-0", panel ? "fixed inset-0 z-40 block w-full overflow-y-auto bg-bg p-5 lg:static lg:w-64 lg:bg-transparent lg:p-0" : "hidden lg:block")} aria-label="Filters">
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <span className="font-semibold">Filters</span>
            <Button size="sm" variant="primary" onClick={() => setPanel(false)}>Show results</Button>
          </div>
          <div className="lg:sticky lg:top-20">{filters.error ? <ErrorState error={filters.error} /> : filterPanel}</div>
        </aside>
        <div className="min-w-0 flex-1">
          {localSort && <p className="mb-4 text-xs text-subtle">Sorted by real Krillion activity. Only games that members have reviewed or wishlisted appear.</p>}
          {results.error ? (
            <ErrorState error={results.error} retry={() => results.refetch()} />
          ) : !results.isLoading && !uniq.length ? (
            <EmptyState title="No games match these filters" action={<Button onClick={() => router.replace(path)}>Clear filters</Button>}>Try removing a filter or widening the year range.</EmptyState>
          ) : (
            <GameGrid games={uniq} variant={view} loading={results.isLoading || results.isFetchingNextPage} skeletons={results.isLoading ? 12 : 4} />
          )}
          <div ref={sentinel} className="h-10" />
          {!results.hasNextPage && uniq.length > 0 && <p className="py-6 text-center text-xs text-subtle">You&apos;ve reached the end. Game data from <a href="https://rawg.io" target="_blank" rel="noreferrer" className="underline">RAWG</a>.</p>}
        </div>
      </div>
    </div>
  );
}

function labelFor(k: string, v: string, f?: Filters) {
  if (k === "platforms") return f?.platforms.find((p) => p.key === v)?.label ?? v;
  if (k === "genres") return f?.genres.find((g) => g.slug === v)?.name ?? v;
  return TAG_FILTERS.find((t) => t.slug === v)?.label ?? v;
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-subtle">{title}</div>
      {children}
    </div>
  );
}

function Chip({ on, onClick, children, disabled }: { on: boolean; onClick?: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button aria-pressed={on} disabled={disabled} onClick={onClick} className={cn("inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40", on ? "border-accent bg-accent-soft text-fg" : "border-line text-muted hover:border-subtle/50 hover:text-fg")}>
      {on && <Check className="size-3 text-accent" />}
      {children}
    </button>
  );
}
