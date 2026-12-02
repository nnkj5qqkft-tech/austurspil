-- Krillion core schema. Plain PostgreSQL (runs on embedded PGlite, Supabase or any Postgres 14+).
-- Authorization is enforced in the server data layer (src/server/*): every query that touches
-- personal data is scoped by the authenticated user's id. See README "Security model".

create extension if not exists pg_trgm;

-- ───────────────────────── Accounts ─────────────────────────
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  username      text not null,
  password_hash text not null,
  role          text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  status        text not null default 'active' check (status in ('active', 'suspended', 'banned')),
  onboarded     boolean not null default false,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz,
  constraint username_format check (username ~ '^[a-zA-Z0-9_]{3,20}$')
);
create unique index users_email_key on users (lower(email));
create unique index users_username_key on users (lower(username));
create index users_username_trgm on users using gin (username gin_trgm_ops);

create table sessions (
  id          text primary key,              -- sha256 of the cookie token; raw token never stored
  user_id     uuid not null references users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  user_agent  text
);
create index sessions_user_idx on sessions (user_id);

create table user_profiles (
  user_id       uuid primary key references users (id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  bio           text not null default '' check (char_length(bio) <= 600),
  avatar_url    text,
  banner_url    text,
  accent_color  text not null default '#8B5CF6' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  profile_theme text not null default 'default',
  favorite_game_ids bigint[] not null default '{}',
  updated_at    timestamptz not null default now()
);
create index user_profiles_display_trgm on user_profiles using gin (display_name gin_trgm_ops);

create table user_preferences (
  user_id               uuid primary key references users (id) on delete cascade,
  theme                 text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  accent                text not null default '#8B5CF6' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  compact               boolean not null default false,
  reduced_motion        boolean not null default false,
  card_size             text not null default 'md' check (card_size in ('sm', 'md', 'lg')),
  profile_visibility    text not null default 'public' check (profile_visibility in ('public', 'friends', 'private')),
  library_visibility    text not null default 'public' check (library_visibility in ('public', 'friends', 'private')),
  activity_visibility   text not null default 'friends' check (activity_visibility in ('public', 'friends', 'private')),
  stats_visibility      text not null default 'public' check (stats_visibility in ('public', 'friends', 'private')),
  friend_requests_from  text not null default 'everyone' check (friend_requests_from in ('everyone', 'followers', 'nobody')),
  default_library_view  text not null default 'grid' check (default_library_view in ('grid', 'compact', 'list')),
  rating_display        text not null default '10' check (rating_display in ('10', '5', '100')),
  hide_mature           boolean not null default true,
  show_spoilers         boolean not null default false,
  preferred_platforms   int[] not null default '{}',
  favorite_genres       int[] not null default '{}',
  homepage_sections     jsonb,
  notification_settings jsonb not null default '{}'::jsonb,
  recommendation_prefs  jsonb not null default '{}'::jsonb,
  updated_at            timestamptz not null default now()
);

-- ───────────────────────── Game catalog (cached from RAWG) ─────────────────────────
create table platforms (
  id        int primary key,                 -- RAWG platform id
  slug      text not null unique,
  name      text not null,
  parent    text                             -- RAWG parent platform slug (pc, playstation, xbox, nintendo, ...)
);

create table genres (
  id    int primary key,
  slug  text not null unique,
  name  text not null
);

create table tags (
  id    int primary key,
  slug  text not null unique,
  name  text not null
);

create table developers (
  id    int primary key,
  slug  text not null unique,
  name  text not null
);
create index developers_name_trgm on developers using gin (name gin_trgm_ops);

create table publishers (
  id    int primary key,
  slug  text not null unique,
  name  text not null
);
create index publishers_name_trgm on publishers using gin (name gin_trgm_ops);

create table franchises (
  id    bigserial primary key,
  slug  text not null unique,
  name  text not null
);
create index franchises_name_trgm on franchises using gin (name gin_trgm_ops);

create table games (
  id                  bigserial primary key,
  rawg_id             int unique,
  slug                text not null unique,
  name                text not null,
  released            date,
  tba                 boolean not null default false,
  description         text,
  background_image    text,
  background_image_additional text,
  rawg_rating         numeric(3, 2),
  rawg_ratings_count  int,
  metacritic          int,
  playtime_hours      int,                 -- RAWG average playtime
  esrb                text,
  website             text,
  added_count         int,                 -- RAWG "added" popularity
  stores              jsonb not null default '[]'::jsonb,
  alternative_names   text[] not null default '{}',
  steam_app_id        int,
  steam_data          jsonb,               -- cached Steam appdetails subset
  steam_fetched_at    timestamptz,
  details_fetched_at  timestamptz,
  updated_at          timestamptz not null default now()
);
create index games_name_trgm on games using gin (name gin_trgm_ops);
create index games_released_idx on games (released);

create table game_platforms (
  game_id      bigint not null references games (id) on delete cascade,
  platform_id  int not null references platforms (id),
  released_at  date,
  requirements jsonb,
  primary key (game_id, platform_id)
);
create index game_platforms_platform_idx on game_platforms (platform_id);

create table game_genres (
  game_id  bigint not null references games (id) on delete cascade,
  genre_id int not null references genres (id),
  primary key (game_id, genre_id)
);
create index game_genres_genre_idx on game_genres (genre_id);

create table game_tags (
  game_id bigint not null references games (id) on delete cascade,
  tag_id  int not null references tags (id),
  primary key (game_id, tag_id)
);

create table game_developers (
  game_id      bigint not null references games (id) on delete cascade,
  developer_id int not null references developers (id),
  primary key (game_id, developer_id)
);
create index game_developers_dev_idx on game_developers (developer_id);

create table game_publishers (
  game_id      bigint not null references games (id) on delete cascade,
  publisher_id int not null references publishers (id),
  primary key (game_id, publisher_id)
);

create table game_franchises (
  game_id      bigint not null references games (id) on delete cascade,
  franchise_id bigint not null references franchises (id) on delete cascade,
  primary key (game_id, franchise_id)
);

create table game_media (
  id          bigserial primary key,
  game_id     bigint not null references games (id) on delete cascade,
  kind        text not null check (kind in ('screenshot', 'trailer', 'artwork')),
  url         text not null,
  preview_url text,
  name        text,
  position    int not null default 0,
  unique (game_id, kind, url)
);

create table game_releases (
  id           bigserial primary key,
  game_id      bigint not null references games (id) on delete cascade,
  platform_id  int references platforms (id),
  release_date date,
  precision    text not null default 'day' check (precision in ('day', 'tba')),
  source       text not null default 'rawg',
  unique (game_id, platform_id)
);
create index game_releases_date_idx on game_releases (release_date);

create table game_relations (
  game_id         bigint not null references games (id) on delete cascade,
  related_game_id bigint not null references games (id) on delete cascade,
  kind            text not null check (kind in ('dlc', 'series', 'parent')),
  primary key (game_id, related_game_id, kind)
);

create table metadata_overrides (
  game_id    bigint primary key references games (id) on delete cascade,
  data       jsonb not null,
  updated_by uuid references users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Personal library ─────────────────────────
create table user_library (
  id               bigserial primary key,
  user_id          uuid not null references users (id) on delete cascade,
  game_id          bigint not null references games (id) on delete cascade,
  status           text not null check (status in ('want', 'playing', 'completed', 'full_completed', 'on_hold', 'dropped', 'replaying', 'owned')),
  hours_played     numeric(7, 1) check (hours_played >= 0),
  started_at       date,
  completed_at     date,
  is_favorite      boolean not null default false,
  platform_id      int references platforms (id),
  notes            text check (char_length(notes) <= 4000),
  completion_pct   int check (completion_pct between 0 and 100),
  playthroughs     int not null default 0 check (playthroughs >= 0),
  priority         text check (priority in ('high', 'medium', 'low')),
  backlog_position int,
  backlog_category text check (char_length(backlog_category) <= 40),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, game_id)
);
create index user_library_user_status_idx on user_library (user_id, status);
create index user_library_game_idx on user_library (game_id);

create table play_sessions (
  id         bigserial primary key,
  user_id    uuid not null references users (id) on delete cascade,
  game_id    bigint not null references games (id) on delete cascade,
  played_on  date not null,
  minutes    int not null check (minutes > 0 and minutes <= 1440),
  note       text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index play_sessions_user_idx on play_sessions (user_id, played_on);

create table wishlists (
  user_id            uuid not null references users (id) on delete cascade,
  game_id            bigint not null references games (id) on delete cascade,
  notify_release     boolean not null default true,
  release_notified_at timestamptz,
  created_at         timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index wishlists_game_idx on wishlists (game_id);

create table ratings (
  user_id       uuid not null references users (id) on delete cascade,
  game_id       bigint not null references games (id) on delete cascade,
  score         numeric(3, 1) not null check (score between 1 and 10 and (score * 2) = trunc(score * 2)),
  gameplay      numeric(3, 1) check (gameplay between 1 and 10),
  story         numeric(3, 1) check (story between 1 and 10),
  graphics      numeric(3, 1) check (graphics between 1 and 10),
  soundtrack    numeric(3, 1) check (soundtrack between 1 and 10),
  performance   numeric(3, 1) check (performance between 1 and 10),
  replayability numeric(3, 1) check (replayability between 1 and 10),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (user_id, game_id)
);
create index ratings_game_idx on ratings (game_id);

create table backlog_goals (
  user_id uuid not null references users (id) on delete cascade,
  month   date not null,                     -- first day of month
  target  int not null check (target between 1 and 100),
  primary key (user_id, month)
);

create table recommendation_dismissals (
  user_id    uuid not null references users (id) on delete cascade,
  game_id    bigint not null references games (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

-- ───────────────────────── Reviews ─────────────────────────
create table reviews (
  id             bigserial primary key,
  user_id        uuid not null references users (id) on delete cascade,
  game_id        bigint not null references games (id) on delete cascade,
  body           text not null default '' check (char_length(body) <= 20000),
  status         text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  has_spoilers   boolean not null default false,
  platform_id    int references platforms (id),
  playtime_hours numeric(7, 1),
  recommended    boolean,
  helpful_count  int not null default 0,
  comment_count  int not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  published_at   timestamptz,
  unique (user_id, game_id)
);
create index reviews_game_idx on reviews (game_id, status);
create index reviews_published_idx on reviews (published_at desc) where status = 'published';
create index reviews_body_trgm on reviews using gin (body gin_trgm_ops);

create table review_votes (
  review_id  bigint not null references reviews (id) on delete cascade,
  user_id    uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

-- ───────────────────────── Collections ─────────────────────────
create table collections (
  id           bigserial primary key,
  user_id      uuid not null references users (id) on delete cascade,
  title        text not null check (char_length(title) between 1 and 80),
  description  text not null default '' check (char_length(description) <= 1000),
  cover_game_id bigint references games (id) on delete set null,
  ranked       boolean not null default false,
  visibility   text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  share_token  text not null unique,
  like_count   int not null default 0,
  status       text not null default 'active' check (status in ('active', 'hidden')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index collections_user_idx on collections (user_id);
create index collections_title_trgm on collections using gin (title gin_trgm_ops);

create table collection_items (
  collection_id bigint not null references collections (id) on delete cascade,
  game_id       bigint not null references games (id) on delete cascade,
  position      int not null,
  note          text check (char_length(note) <= 500),
  added_by      uuid references users (id) on delete set null,
  added_at      timestamptz not null default now(),
  primary key (collection_id, game_id)
);

create table collection_collaborators (
  collection_id bigint not null references collections (id) on delete cascade,
  user_id       uuid not null references users (id) on delete cascade,
  status        text not null default 'invited' check (status in ('invited', 'accepted')),
  created_at    timestamptz not null default now(),
  primary key (collection_id, user_id)
);

create table collection_bookmarks (
  user_id       uuid not null references users (id) on delete cascade,
  collection_id bigint not null references collections (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, collection_id)
);

-- ───────────────────────── Social graph ─────────────────────────
create table followers (
  follower_id uuid not null references users (id) on delete cascade,
  followee_id uuid not null references users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index followers_followee_idx on followers (followee_id);

create table friend_requests (
  id          bigserial primary key,
  from_user   uuid not null references users (id) on delete cascade,
  to_user     uuid not null references users (id) on delete cascade,
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at  timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
create unique index friend_requests_pending_key on friend_requests (from_user, to_user) where status = 'pending';

create table friendships (
  user_a     uuid not null references users (id) on delete cascade,
  user_b     uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index friendships_b_idx on friendships (user_b);

create table blocks (
  blocker_id uuid not null references users (id) on delete cascade,
  blocked_id uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

create table mutes (
  muter_id   uuid not null references users (id) on delete cascade,
  muted_id   uuid not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id)
);

-- Activity items ("posts"): generated by real user actions only.
create table posts (
  id            bigserial primary key,
  user_id       uuid not null references users (id) on delete cascade,
  kind          text not null check (kind in ('status', 'rated', 'reviewed', 'collection', 'milestone', 'wishlist', 'text')),
  game_id       bigint references games (id) on delete cascade,
  review_id     bigint references reviews (id) on delete cascade,
  collection_id bigint references collections (id) on delete cascade,
  data          jsonb not null default '{}'::jsonb,
  body          text check (char_length(body) <= 1000),
  like_count    int not null default 0,
  comment_count int not null default 0,
  status        text not null default 'active' check (status in ('active', 'hidden')),
  created_at    timestamptz not null default now()
);
create index posts_user_idx on posts (user_id, created_at desc);
create index posts_created_idx on posts (created_at desc);

create table discussions (
  id               bigserial primary key,
  game_id          bigint not null references games (id) on delete cascade,
  user_id          uuid not null references users (id) on delete cascade,
  title            text not null check (char_length(title) between 3 and 140),
  body             text not null check (char_length(body) between 1 and 10000),
  has_spoilers     boolean not null default false,
  reply_count      int not null default 0,
  status           text not null default 'active' check (status in ('active', 'hidden', 'locked')),
  created_at       timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);
create index discussions_game_idx on discussions (game_id, last_activity_at desc);
create index discussions_recent_idx on discussions (last_activity_at desc);

create table comments (
  id          bigserial primary key,
  user_id     uuid not null references users (id) on delete cascade,
  target_type text not null check (target_type in ('review', 'post', 'collection', 'discussion')),
  target_id   bigint not null,
  body        text not null check (char_length(body) between 1 and 4000),
  status      text not null default 'active' check (status in ('active', 'hidden')),
  created_at  timestamptz not null default now()
);
create index comments_target_idx on comments (target_type, target_id, created_at);

create table likes (
  user_id     uuid not null references users (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'collection', 'comment')),
  target_id   bigint not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

create table notifications (
  id         bigserial primary key,
  user_id    uuid not null references users (id) on delete cascade,
  kind       text not null,
  actor_id   uuid references users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table search_history (
  id         bigserial primary key,
  user_id    uuid references users (id) on delete cascade,
  query      text not null check (char_length(query) between 1 and 100),
  created_at timestamptz not null default now()
);
create index search_history_user_idx on search_history (user_id, created_at desc);
create index search_history_recent_idx on search_history (created_at desc);

-- ───────────────────────── Moderation & admin ─────────────────────────
create table reports (
  id          bigserial primary key,
  reporter_id uuid not null references users (id) on delete cascade,
  target_type text not null check (target_type in ('review', 'comment', 'post', 'collection', 'discussion', 'user')),
  target_id   text not null,
  reason      text not null check (reason in ('spam', 'harassment', 'hate', 'spoilers', 'sexual', 'violence', 'misinformation', 'other')),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at  timestamptz not null default now(),
  resolved_by uuid references users (id) on delete set null,
  resolved_at timestamptz
);
create index reports_status_idx on reports (status, created_at desc);

create table moderation_actions (
  id           bigserial primary key,
  moderator_id uuid references users (id) on delete set null,
  action       text not null,
  target_type  text not null,
  target_id    text not null,
  reason       text,
  created_at   timestamptz not null default now()
);
create index moderation_actions_created_idx on moderation_actions (created_at desc);

create table featured_games (
  game_id    bigint primary key references games (id) on delete cascade,
  position   int not null default 0,
  headline   text check (char_length(headline) <= 200),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table announcements (
  id         bigserial primary key,
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null check (char_length(body) <= 2000),
  level      text not null default 'info' check (level in ('info', 'warning')),
  active     boolean not null default true,
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table app_settings (
  key   text primary key,
  value jsonb not null
);

-- ───────────────────────── Infrastructure ─────────────────────────
create table api_cache (
  key        text primary key,
  value      jsonb not null,
  expires_at timestamptz not null
);

create table api_requests (
  id          bigserial primary key,
  provider    text not null,
  endpoint    text not null,
  status      int,
  duration_ms int,
  created_at  timestamptz not null default now()
);
create index api_requests_created_idx on api_requests (created_at desc);

create table rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  count        int not null
);

create table uploads (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  mime       text not null,
  size       int not null,
  data       bytea not null,
  created_at timestamptz not null default now()
);
