export interface Ref {
  id: number;
  slug: string;
  name: string;
}

export interface GameCard {
  id: number;
  slug: string;
  name: string;
  released: string | null;
  tba: boolean;
  image: string | null;
  rawgRating: number | null;
  metacritic: number | null;
  playtime: number | null;
  esrb: string | null;
  genres: Ref[];
  platforms: Ref[];
  parents: string[];
}

export interface Paged<T> {
  results: T[];
  count: number;
  page: number;
  hasMore: boolean;
}

export const LIBRARY_STATUSES = [
  { value: "want", label: "Want to Play" },
  { value: "playing", label: "Playing" },
  { value: "completed", label: "Completed" },
  { value: "full_completed", label: "Fully Completed" },
  { value: "on_hold", label: "On Hold" },
  { value: "dropped", label: "Dropped" },
  { value: "replaying", label: "Replaying" },
  { value: "owned", label: "Owned" },
] as const;

export type LibraryStatus = (typeof LIBRARY_STATUSES)[number]["value"];

export const statusLabel = (s: string | null | undefined) => LIBRARY_STATUSES.find((x) => x.value === s)?.label ?? "";

export interface LibraryEntry {
  id: number;
  gameId: number;
  status: LibraryStatus;
  hoursPlayed: number | null;
  startedAt: string | null;
  completedAt: string | null;
  isFavorite: boolean;
  platformId: number | null;
  notes: string | null;
  completionPct: number | null;
  playthroughs: number;
  priority: "high" | "medium" | "low" | null;
  backlogPosition: number | null;
  backlogCategory: string | null;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  game: GameCard;
}

/** Light per-game state used by every card for the personal status badge and quick actions. */
export interface MyGameState {
  status: LibraryStatus | null;
  wishlisted: boolean;
  rating: number | null;
  favorite: boolean;
}

export const RATING_CATEGORIES = [
  { key: "gameplay", label: "Gameplay" },
  { key: "story", label: "Story" },
  { key: "graphics", label: "Graphics" },
  { key: "soundtrack", label: "Soundtrack" },
  { key: "performance", label: "Performance" },
  { key: "replayability", label: "Replayability" },
] as const;

export type Visibility = "public" | "friends" | "private";

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export const HOME_SECTIONS = [
  { key: "continue", label: "Continue Playing" },
  { key: "trending", label: "Trending Right Now" },
  { key: "popular_week", label: "Popular This Week" },
  { key: "recommended", label: "Recommended For You" },
  { key: "recent", label: "Recently Released" },
  { key: "coming", label: "Coming Soon" },
  { key: "anticipated", label: "Most Anticipated" },
  { key: "hidden_gems", label: "Hidden Gems" },
  { key: "top_rated", label: "Top Rated of All Time" },
  { key: "indie", label: "Popular Indie Games" },
  { key: "recent_reviews", label: "Recently Reviewed" },
  { key: "friend_activity", label: "Friend Activity" },
  { key: "community_collections", label: "Featured Community Collections" },
] as const;
export type HomeSectionKey = (typeof HOME_SECTIONS)[number]["key"];
