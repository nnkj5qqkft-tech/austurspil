"use client";

import * as React from "react";
import Link from "next/link";
import { ContextMenu as CM } from "radix-ui";
import { Bookmark, Check, ChevronLeft, ChevronRight, Eye, FolderPlus, Gamepad2, Heart, ImageOff, Library, MoreHorizontal, Play, Star, Trophy } from "lucide-react";
import { useGameActions, useLibraryIndex, useMe } from "@/lib/client";
import { LIBRARY_STATUSES, statusLabel, type GameCard as Game, type MyGameState } from "@/lib/types";
import { PARENT_LABELS } from "@/lib/platforms";
import { cn, year } from "@/lib/utils";
import { useGameDialogs } from "./game-dialogs";
import { usePrefs } from "./providers";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Skeleton, Tip, menuItemCls } from "./ui";

const PARENT_SHORT: Record<string, string> = { pc: "PC", playstation: "PS", xbox: "XB", nintendo: "NS", ios: "iOS", android: "AND", mac: "MAC", linux: "LNX", web: "WEB" };

export function PlatformChips({ parents, max = 4, className }: { parents: string[]; max?: number; className?: string }) {
  const shown = parents.filter((p) => p !== "other").slice(0, max);
  const extra = parents.filter((p) => p !== "other").length - shown.length;
  if (!shown.length) return null;
  return (
    <div className={cn("flex items-center gap-1", className)}>
      {shown.map((p) => (
        <span key={p} title={PARENT_LABELS[p]} className="rounded border border-white/10 bg-black/30 px-1 py-px text-[9px] font-semibold tracking-wide text-white/80 backdrop-blur-sm light:border-line light:bg-bg-2 light:text-muted">
          {PARENT_SHORT[p] ?? p}
        </span>
      ))}
      {extra > 0 && <span className="text-[9px] text-white/60">+{extra}</span>}
    </div>
  );
}

export function Score({ game, className }: { game: Pick<Game, "metacritic" | "rawgRating">; className?: string }) {
  if (game.metacritic)
    return (
      <Tip content="Metacritic critic score">
        <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums", game.metacritic >= 75 ? "bg-emerald-500/15 text-emerald-400" : game.metacritic >= 50 ? "bg-amber-500/15 text-amber-400" : "bg-red-500/15 text-red-400", className)}>
          {game.metacritic}
        </span>
      </Tip>
    );
  if (game.rawgRating)
    return (
      <Tip content="RAWG community rating (out of 5)">
        <span className={cn("inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums text-muted", className)}>
          <Star className="size-3 fill-current" />
          {game.rawgRating.toFixed(1)}
        </span>
      </Tip>
    );
  return null;
}

const STATUS_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  playing: Play,
  replaying: Play,
  completed: Check,
  full_completed: Trophy,
  want: Bookmark,
  owned: Library,
};

export function StatusPill({ state }: { state?: MyGameState }) {
  if (!state || (!state.status && !state.wishlisted)) return null;
  const Icon = state.status ? STATUS_ICON[state.status] ?? Gamepad2 : Heart;
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-accent/90 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm backdrop-blur">
      <Icon className="size-3" />
      {state.status ? statusLabel(state.status) : "Wishlist"}
    </span>
  );
}

function GameMenuItems({ game, state, Item }: { game: Game; state?: MyGameState; Item: React.ComponentType<{ onSelect?: () => void; children: React.ReactNode; className?: string }> }) {
  const a = useGameActions();
  const d = useGameDialogs();
  const { me } = useMe();
  const need = (fn: () => void) => () => (me ? fn() : (window.location.href = `/login?next=${encodeURIComponent(location.pathname)}`));
  return (
    <>
      <Item onSelect={need(() => d.editEntry(game))}>
        <Library className="size-4 text-subtle" /> {state?.status ? "Edit library entry…" : "Add to library…"}
      </Item>
      <Item onSelect={need(() => a.wishlist.mutate({ game, on: !state?.wishlisted }))}>
        <Heart className={cn("size-4 text-subtle", state?.wishlisted && "fill-accent text-accent")} /> {state?.wishlisted ? "Remove from wishlist" : "Add to wishlist"}
      </Item>
      <Item onSelect={need(() => a.setStatus.mutate({ game, status: "playing" }))}>
        <Play className="size-4 text-subtle" /> Mark as playing
      </Item>
      <Item onSelect={need(() => a.setStatus.mutate({ game, status: "completed" }))}>
        <Check className="size-4 text-subtle" /> Mark as completed
      </Item>
      <Item onSelect={need(() => d.rate(game))}>
        <Star className="size-4 text-subtle" /> {state?.rating ? `Your rating: ${state.rating}` : "Rate…"}
      </Item>
      <Item onSelect={need(() => d.addToCollection(game))}>
        <FolderPlus className="size-4 text-subtle" /> Add to collection…
      </Item>
      <Item onSelect={() => (window.location.href = `/games/${game.slug}`)}>
        <Eye className="size-4 text-subtle" /> View details
      </Item>
    </>
  );
}

const CMItem = ({ onSelect, children, className }: { onSelect?: () => void; children: React.ReactNode; className?: string }) => (
  <CM.Item onSelect={onSelect} className={cn(menuItemCls, className)}>
    {children}
  </CM.Item>
);
const DMItem = ({ onSelect, children, className }: { onSelect?: () => void; children: React.ReactNode; className?: string }) => (
  <MenuItem onSelect={onSelect} className={className}>
    {children}
  </MenuItem>
);

export function GameCard({ game, variant = "grid", priority, footer }: { game: Game; variant?: "grid" | "compact" | "list"; priority?: boolean; footer?: React.ReactNode }) {
  const idx = useLibraryIndex();
  const state = idx.data?.[game.id];
  const a = useGameActions();
  const d = useGameDialogs();
  const { me } = useMe();
  const { hideMature } = usePrefs();
  const need = (fn: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!me) window.location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    else fn();
  };

  const img = game.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={game.image}
      alt=""
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={cn("absolute inset-0 h-full w-full object-cover transition-[transform,opacity] duration-500 group-hover:scale-[1.03]", hideMature && game.esrb === "Adults Only" && "blur-lg")}
      onLoad={(e) => (e.currentTarget.style.opacity = "1")}
      style={{ opacity: 0 }}
    />
  ) : (
    <div className="absolute inset-0 grid place-items-center text-subtle">
      <ImageOff className="size-6" aria-label="No artwork available" />
    </div>
  );

  const quick = (
    <div className="absolute inset-x-2 bottom-2 flex translate-y-1 items-center gap-1 opacity-0 transition-all duration-200 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
      <QuickBtn label={state?.status ? "Edit library entry" : "Add to library"} onClick={need(() => d.editEntry(game))} active={Boolean(state?.status)}>
        <Library className="size-3.5" />
      </QuickBtn>
      <QuickBtn label={state?.wishlisted ? "Remove from wishlist" : "Add to wishlist"} onClick={need(() => a.wishlist.mutate({ game, on: !state?.wishlisted }))} active={state?.wishlisted}>
        <Heart className={cn("size-3.5", state?.wishlisted && "fill-current")} />
      </QuickBtn>
      <QuickBtn label="Mark as playing" onClick={need(() => a.setStatus.mutate({ game, status: "playing" }))} active={state?.status === "playing"}>
        <Play className="size-3.5" />
      </QuickBtn>
      <QuickBtn label="Mark as completed" onClick={need(() => a.setStatus.mutate({ game, status: "completed" }))} active={state?.status === "completed"}>
        <Check className="size-3.5" />
      </QuickBtn>
      <QuickBtn label="Add to collection" onClick={need(() => d.addToCollection(game))}>
        <FolderPlus className="size-3.5" />
      </QuickBtn>
      <Menu>
        <MenuTrigger asChild>
          <button aria-label="More actions" onClick={(e) => e.stopPropagation()} className="ml-auto grid size-7 place-items-center rounded-md bg-black/60 text-white backdrop-blur hover:bg-black/80">
            <MoreHorizontal className="size-3.5" />
          </button>
        </MenuTrigger>
        <MenuContent>
          <MenuLabel>{game.name}</MenuLabel>
          <GameMenuItems game={game} state={state} Item={DMItem} />
          <MenuSeparator />
          <MenuLabel>Set status</MenuLabel>
          {LIBRARY_STATUSES.map((s) => (
            <MenuItem key={s.value} onSelect={() => (me ? a.setStatus.mutate({ game, status: s.value }) : (window.location.href = "/login"))}>
              <span className={cn("size-1.5 rounded-full", state?.status === s.value ? "bg-accent" : "bg-transparent")} />
              {s.label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
    </div>
  );

  let body: React.ReactNode;
  if (variant === "list") {
    body = (
      <Link href={`/games/${game.slug}`} className="group flex items-center gap-4 rounded-xl border border-transparent p-2 transition-colors hover:border-line hover:bg-card">
        <div className="relative aspect-[16/9] w-28 shrink-0 overflow-hidden rounded-lg bg-card sm:w-36">{img}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-medium text-fg group-hover:text-accent">{game.name}</h3>
            <StatusPill state={state} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
            <span>{game.tba ? "TBA" : year(game.released) ?? "Unknown year"}</span>
            {game.genres.slice(0, 3).map((g) => (
              <span key={g.id}>{g.name}</span>
            ))}
          </div>
          {footer}
        </div>
        <PlatformChips parents={game.parents} className="hidden md:flex [&>span]:border-line [&>span]:bg-bg-2 [&>span]:text-muted" />
        <Score game={game} />
        <Menu>
          <MenuTrigger asChild>
            <button aria-label={`Actions for ${game.name}`} onClick={(e) => e.preventDefault()} className="grid size-8 place-items-center rounded-lg text-subtle hover:bg-bg-2 hover:text-fg">
              <MoreHorizontal className="size-4" />
            </button>
          </MenuTrigger>
          <MenuContent>
            <GameMenuItems game={game} state={state} Item={DMItem} />
          </MenuContent>
        </Menu>
      </Link>
    );
  } else {
    body = (
      <div className="group relative">
        <Link href={`/games/${game.slug}`} className="block rounded-xl focus-visible:outline-offset-4">
          <div className={cn("relative overflow-hidden rounded-xl border border-line bg-card shadow-card", variant === "compact" ? "aspect-[3/4]" : "aspect-[16/10]")}>
            {img}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-black/0 opacity-80 transition-opacity group-hover:opacity-100" />
            <div className="absolute left-2 top-2 flex items-center gap-1.5">
              <StatusPill state={state} />
            </div>
            {variant === "compact" && (
              <div className="absolute inset-x-2 bottom-2 transition-opacity group-hover:opacity-0">
                <div className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">{game.name}</div>
              </div>
            )}
            {variant === "grid" && (
              <div className="absolute bottom-2 left-2 transition-opacity group-hover:opacity-0">
                <PlatformChips parents={game.parents} />
              </div>
            )}
          </div>
          {variant === "grid" && (
            <div className="mt-2.5 px-0.5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="line-clamp-1 text-sm font-medium text-fg group-hover:text-accent">{game.name}</h3>
                <Score game={game} className="shrink-0" />
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-subtle">
                <span>{game.tba ? "TBA" : year(game.released) ?? "—"}</span>
                {game.genres[0] && (
                  <>
                    <span aria-hidden>·</span>
                    <span className="truncate">{game.genres.slice(0, 2).map((g) => g.name).join(", ")}</span>
                  </>
                )}
                {state?.rating ? (
                  <span className="ml-auto inline-flex items-center gap-0.5 text-accent">
                    <Star className="size-3 fill-current" />
                    {state.rating}
                  </span>
                ) : null}
              </div>
              {footer}
            </div>
          )}
        </Link>
        <div className={cn("pointer-events-none absolute inset-x-0 top-0", variant === "compact" ? "aspect-[3/4]" : "aspect-[16/10]")}>
          <div className="pointer-events-auto">{quick}</div>
        </div>
      </div>
    );
  }

  return (
    <CM.Root>
      <CM.Trigger asChild>
        <div>{body}</div>
      </CM.Trigger>
      <CM.Portal>
        <CM.Content className="z-50 min-w-52 rounded-xl border border-line bg-bg-2 p-1 shadow-xl">
          <CM.Label className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-subtle">{game.name}</CM.Label>
          <GameMenuItems game={game} state={state} Item={CMItem} />
        </CM.Content>
      </CM.Portal>
    </CM.Root>
  );
}

function QuickBtn({ children, label, onClick, active }: { children: React.ReactNode; label: string; onClick: (e: React.MouseEvent) => void; active?: boolean }) {
  return (
    <Tip content={label}>
      <button aria-label={label} onClick={onClick} className={cn("grid size-7 place-items-center rounded-md backdrop-blur transition-colors", active ? "bg-accent text-white" : "bg-black/60 text-white hover:bg-black/80")}>
        {children}
      </button>
    </Tip>
  );
}

export function GameCardSkeleton({ variant = "grid" }: { variant?: "grid" | "compact" | "list" }) {
  if (variant === "list")
    return (
      <div className="flex items-center gap-4 p-2">
        <Skeleton className="aspect-[16/9] w-36" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
    );
  return (
    <div>
      <Skeleton className={cn("rounded-xl", variant === "compact" ? "aspect-[3/4]" : "aspect-[16/10]")} />
      {variant === "grid" && (
        <div className="mt-2.5 space-y-1.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      )}
    </div>
  );
}

export function GameGrid({ games, variant = "grid", loading, skeletons = 12, renderFooter }: { games?: Game[]; variant?: "grid" | "compact" | "list"; loading?: boolean; skeletons?: number; renderFooter?: (g: Game) => React.ReactNode }) {
  const cls =
    variant === "list"
      ? "flex flex-col gap-1"
      : variant === "compact"
        ? "grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8"
        : "grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 [[data-card-size=lg]_&]:lg:grid-cols-3 [[data-card-size=sm]_&]:lg:grid-cols-5 [[data-card-size=sm]_&]:2xl:grid-cols-6";
  return (
    <div className={cls}>
      {games?.map((g, i) => <GameCard key={g.id} game={g} variant={variant} priority={i < 4} footer={renderFooter?.(g)} />)}
      {loading && Array.from({ length: skeletons }, (_, i) => <GameCardSkeleton key={`s${i}`} variant={variant} />)}
    </div>
  );
}

export function Carousel({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [edges, setEdges] = React.useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  React.useEffect(update, [children]);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="group/car relative" role="region" aria-label={label}>
      <div ref={ref} onScroll={update} className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-1 px-1 pb-1">
        {children}
      </div>
      {!edges.start && (
        <button onClick={() => scroll(-1)} aria-label="Scroll left" className="absolute -left-3 top-[30%] hidden size-9 place-items-center rounded-full border border-line bg-bg-2/95 text-fg shadow-lg opacity-0 transition-opacity group-hover/car:opacity-100 md:grid">
          <ChevronLeft className="size-4" />
        </button>
      )}
      {!edges.end && (
        <button onClick={() => scroll(1)} aria-label="Scroll right" className="absolute -right-3 top-[30%] hidden size-9 place-items-center rounded-full border border-line bg-bg-2/95 text-fg shadow-lg opacity-0 transition-opacity group-hover/car:opacity-100 md:grid">
          <ChevronRight className="size-4" />
        </button>
      )}
    </div>
  );
}

export function GameRow({ games, loading, label, renderFooter }: { games?: Game[]; loading?: boolean; label: string; renderFooter?: (g: Game) => React.ReactNode }) {
  return (
    <Carousel label={label}>
      {loading
        ? Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="w-[46vw] shrink-0 snap-start sm:w-56 lg:w-64">
              <GameCardSkeleton />
            </div>
          ))
        : games?.map((g) => (
            <div key={g.id} className="w-[46vw] shrink-0 snap-start sm:w-56 lg:w-64">
              <GameCard game={g} footer={renderFooter?.(g)} />
            </div>
          ))}
    </Carousel>
  );
}
