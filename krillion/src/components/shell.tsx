"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowUp, BarChart3, Bell, CalendarDays, CheckCircle2, ChevronsLeft, Compass, Dices, Flame, FolderHeart, Gamepad2,
  Heart, HelpCircle, Home, Library, LogOut, MessagesSquare, Newspaper, PanelLeft, Play, Plus, Rocket, Scale, Search, Settings, Shield,
  Sparkles, Star, Trophy, User, Users, WifiOff, PenSquare, Clock,
} from "lucide-react";
import { api, useMe } from "@/lib/client";
import { cn, timeAgo } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { useGameDialogs } from "./game-dialogs";
import { Avatar, Button, Kbd, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Popover, PopoverContent, PopoverTrigger, Tip, btn } from "./ui";

type NavItem = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; auth?: boolean };
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Explore",
    items: [
      { href: "/", label: "Home", icon: Home },
      { href: "/discover", label: "Discover", icon: Compass },
      { href: "/trending", label: "Trending", icon: Flame },
      { href: "/new-releases", label: "New Releases", icon: Sparkles },
      { href: "/upcoming", label: "Upcoming", icon: Rocket },
      { href: "/top-rated", label: "Top Rated", icon: Trophy },
      { href: "/calendar", label: "Release Calendar", icon: CalendarDays },
      { href: "/news", label: "News", icon: Newspaper },
      { href: "/random", label: "Random Game", icon: Dices },
    ],
  },
  {
    title: "Personal",
    items: [
      { href: "/library", label: "My Library", icon: Library },
      { href: "/library/playing", label: "Currently Playing", icon: Play },
      { href: "/backlog", label: "Backlog", icon: Clock },
      { href: "/library/completed", label: "Completed", icon: CheckCircle2 },
      { href: "/wishlist", label: "Wishlist", icon: Heart },
      { href: "/collections", label: "Collections", icon: FolderHeart },
      { href: "/recommendations", label: "For You", icon: Star },
      { href: "/stats", label: "Statistics", icon: BarChart3 },
    ],
  },
  {
    title: "Community",
    items: [
      { href: "/activity", label: "Activity Feed", icon: Activity },
      { href: "/friends", label: "Friends", icon: Users },
      { href: "/reviews", label: "Reviews", icon: PenSquare },
      { href: "/discussions", label: "Discussions", icon: MessagesSquare },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/profile", label: "Profile", icon: User },
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/help", label: "Help & Support", icon: HelpCircle },
    ],
  },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/library") return path === "/library";
  return path === href || path.startsWith(href + "/");
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const path = usePathname();
  const { me } = useMe();
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg-2/60 transition-[width] duration-200 lg:flex",
        collapsed ? "w-[68px]" : "w-60",
      )}
      aria-label="Main navigation"
    >
      <div className={cn("flex h-14 items-center gap-2 px-4", collapsed && "justify-center px-0")}>
        <Link href="/" className="flex items-center gap-2" aria-label="Krillion home">
          <Logo />
          {!collapsed && <span className="text-[15px] font-semibold tracking-tight">Krillion</span>}
        </Link>
      </div>
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {NAV.map((sec) => (
          <div key={sec.title} className="mt-4 first:mt-1">
            {!collapsed ? <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle">{sec.title}</div> : <div className="mx-auto mb-2 h-px w-6 bg-line" />}
            <ul className="space-y-0.5">
              {sec.items.map((it) => {
                const active = isActive(path, it.href === "/profile" && me ? `/u/${me.username}` : it.href) || (it.href === "/profile" && path.startsWith("/u/" + me?.username));
                const link = (
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium transition-colors",
                      active ? "bg-card text-fg" : "text-muted hover:bg-card/60 hover:text-fg",
                      collapsed && "justify-center px-0",
                    )}
                  >
                    <it.icon className={cn("size-4 shrink-0", active && "text-accent")} />
                    {!collapsed && <span className="truncate">{it.label}</span>}
                  </Link>
                );
                return <li key={it.href}>{collapsed ? <Tip content={it.label} side="right">{link}</Tip> : link}</li>;
              })}
            </ul>
          </div>
        ))}
        {me && me.role !== "user" && (
          <div className="mt-4">
            {!collapsed && <div className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle">Admin</div>}
            <Link href="/admin" className={cn("flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium", path.startsWith("/admin") ? "bg-card text-fg" : "text-muted hover:text-fg", collapsed && "justify-center px-0")}>
              <Shield className="size-4" />
              {!collapsed && "Administration"}
            </Link>
          </div>
        )}
      </nav>
      <div className="border-t border-line p-3">
        <button onClick={onToggle} className={btn("ghost", "sm", "w-full justify-start")} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeft className="mx-auto size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <defs>
        <linearGradient id="kg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="color-mix(in oklab, var(--accent) 55%, #0ea5e9)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#kg)" />
      <path d="M11 8v16M11 16l9-8M14.5 13l6.5 11" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

function NotificationsButton() {
  const { me } = useMe();
  const qc = useQueryClient();
  const count = useQuery({ queryKey: ["notif-count"], queryFn: () => api<{ unread: number }>("/notifications/count"), enabled: Boolean(me), refetchInterval: 60_000 });
  const [open, setOpen] = React.useState(false);
  const list = useQuery({ queryKey: ["notifications"], queryFn: () => api<{ items: Notif[]; unread: number }>("/notifications"), enabled: open });
  const markAll = async () => {
    await api("/notifications/read", { body: { ids: "all" } });
    qc.invalidateQueries({ queryKey: ["notifications"] });
    qc.invalidateQueries({ queryKey: ["notif-count"] });
  };
  const unread = count.data?.unread ?? 0;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={btn("ghost", "icon", "relative")} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-white">{unread > 9 ? "9+" : unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(380px,calc(100vw-1rem))]">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          <div className="flex gap-1">
            {unread > 0 && <Button size="sm" variant="ghost" onClick={markAll}>Mark all read</Button>}
            <Link href="/notifications" onClick={() => setOpen(false)} className={btn("ghost", "sm")}>View all</Link>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {list.isLoading ? (
            <div className="p-6 text-center text-sm text-subtle">Loading…</div>
          ) : !list.data?.items.length ? (
            <div className="p-8 text-center text-sm text-muted">You&apos;re all caught up.</div>
          ) : (
            list.data.items.slice(0, 12).map((n) => <NotificationRow key={n.id} n={n} onNavigate={() => setOpen(false)} />)
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export interface Notif {
  id: number;
  kind: string;
  data: Record<string, string | number | boolean>;
  readAt: string | null;
  createdAt: string;
  actor: { username: string; displayName: string; avatarUrl: string | null } | null;
}

export function notificationText(n: Notif): { text: React.ReactNode; href: string } {
  const who = n.actor ? <b className="font-medium text-fg">{n.actor.displayName}</b> : null;
  const d = n.data;
  switch (n.kind) {
    case "friend_request":
      return d.accepted ? { text: <>{who} accepted your friend request</>, href: `/u/${n.actor?.username}` } : { text: <>{who} sent you a friend request</>, href: "/friends?tab=requests" };
    case "follow":
      return { text: <>{who} started following you</>, href: `/u/${n.actor?.username}` };
    case "review_interaction":
      return d.type === "helpful"
        ? { text: <>{who} found your review of <b className="font-medium text-fg">{String(d.gameName)}</b> helpful</>, href: `/reviews/${d.reviewId}` }
        : { text: <>{who} commented on your {String(d.target ?? "post")}</>, href: d.reviewId ? `/reviews/${d.reviewId}` : "/activity" };
    case "collection_interaction":
      return d.type === "invite"
        ? { text: <>{who} invited you to collaborate on <b className="font-medium text-fg">{String(d.title)}</b></>, href: `/collections/${d.collectionId}` }
        : { text: <>{who} {d.type === "like" ? "liked" : "commented on"} your collection <b className="font-medium text-fg">{String(d.title)}</b></>, href: `/collections/${d.collectionId}` };
    case "discussion_reply":
      return { text: <>{who} replied in <b className="font-medium text-fg">{String(d.title)}</b></>, href: `/discussions/${d.discussionId}` };
    case "release":
      return { text: <><b className="font-medium text-fg">{String(d.name)}</b> from your wishlist is out now</>, href: `/games/${d.slug}` };
    case "milestone":
      return { text: <>Milestone: you&apos;ve completed <b className="font-medium text-fg">{String(d.count)}</b> game{d.count === 1 ? "" : "s"}</>, href: "/stats" };
    default:
      return { text: "New activity", href: "/notifications" };
  }
}

export function NotificationRow({ n, onNavigate }: { n: Notif; onNavigate?: () => void }) {
  const { text, href } = notificationText(n);
  const qc = useQueryClient();
  return (
    <Link
      href={href}
      onClick={() => {
        if (!n.readAt) api("/notifications/read", { body: { ids: [n.id] } }).then(() => qc.invalidateQueries({ queryKey: ["notif-count"] }));
        onNavigate?.();
      }}
      className="flex gap-3 rounded-lg px-3 py-2.5 hover:bg-card"
    >
      {n.actor ? <Avatar user={n.actor} size={32} /> : <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><Bell className="size-4" /></span>}
      <div className="min-w-0 flex-1 text-[13px] leading-snug text-muted">
        {text}
        <div className="mt-0.5 text-[11px] text-subtle">{timeAgo(n.createdAt)}</div>
      </div>
      {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
    </Link>
  );
}

function FriendActivityButton() {
  const [open, setOpen] = React.useState(false);
  const q = useQuery({ queryKey: ["friends"], queryFn: () => api<{ friends: { user: { username: string; displayName: string; avatarUrl: string | null }; playing: { slug: string; name: string } | null }[] }>("/friends"), enabled: open });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={btn("ghost", "icon", "hidden sm:inline-flex")} aria-label="Friend activity">
          <Users className="size-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-sm font-semibold">Friends playing now</span>
          <Link href="/activity" onClick={() => setOpen(false)} className="text-xs text-muted hover:text-fg">Feed</Link>
        </div>
        <div className="max-h-80 overflow-y-auto p-1">
          {q.isLoading ? (
            <div className="p-4 text-center text-sm text-subtle">Loading…</div>
          ) : !q.data?.friends.length ? (
            <div className="p-6 text-center text-sm text-muted">
              No friends yet. <Link href="/friends?tab=find" onClick={() => setOpen(false)} className="text-accent">Find people</Link>
            </div>
          ) : (
            q.data.friends.map((f) => (
              <Link key={f.user.username} href={`/u/${f.user.username}`} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-card">
                <Avatar user={f.user} size={28} />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium">{f.user.displayName}</div>
                  <div className="truncate text-xs text-subtle">{f.playing ? `Playing ${f.playing.name}` : "Not playing anything right now"}</div>
                </div>
              </Link>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function AccountMenu() {
  const { me } = useMe();
  const router = useRouter();
  const qc = useQueryClient();
  if (!me)
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={btn("ghost", "sm")}>Sign in</Link>
        <Link href="/register" className={btn("primary", "sm")}>Join</Link>
      </div>
    );
  const logout = async () => {
    await api("/auth/logout", { method: "POST" });
    qc.clear();
    router.push("/");
    router.refresh();
  };
  return (
    <Menu>
      <MenuTrigger asChild>
        <button className="rounded-full focus-visible:outline-2" aria-label="Account menu">
          <Avatar user={me} size={32} />
        </button>
      </MenuTrigger>
      <MenuContent className="w-56">
        <div className="px-2.5 py-2">
          <div className="truncate text-sm font-medium">{me.displayName}</div>
          <div className="truncate text-xs text-subtle">@{me.username}</div>
        </div>
        <MenuSeparator />
        <MenuItem onSelect={() => router.push(`/u/${me.username}`)}><User className="size-4 text-subtle" /> Profile</MenuItem>
        <MenuItem onSelect={() => router.push("/library")}><Library className="size-4 text-subtle" /> My library</MenuItem>
        <MenuItem onSelect={() => router.push("/stats")}><BarChart3 className="size-4 text-subtle" /> Statistics</MenuItem>
        <MenuItem onSelect={() => router.push("/compare")}><Scale className="size-4 text-subtle" /> Compare games</MenuItem>
        <MenuItem onSelect={() => router.push("/settings")}><Settings className="size-4 text-subtle" /> Settings</MenuItem>
        {me.role !== "user" && <MenuItem onSelect={() => router.push("/admin")}><Shield className="size-4 text-subtle" /> Administration</MenuItem>}
        <MenuSeparator />
        <MenuLabel>Signed in as {me.email}</MenuLabel>
        <MenuItem onSelect={logout}><LogOut className="size-4 text-subtle" /> Sign out</MenuItem>
      </MenuContent>
    </Menu>
  );
}

function Topbar({ onSearch }: { onSearch: () => void }) {
  const d = useGameDialogs();
  const { me } = useMe();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-xl md:px-6">
      <Link href="/" className="lg:hidden" aria-label="Krillion home">
        <Logo />
      </Link>
      <button onClick={onSearch} className="flex h-9 min-w-0 max-w-md flex-1 items-center gap-2 rounded-lg border border-line bg-bg-2 px-3 text-left text-sm text-subtle transition-colors hover:border-subtle/50" aria-label="Search (Ctrl+K)">
        <Search className="size-4" />
        <span className="min-w-0 flex-1 truncate"><span className="sm:hidden">Search</span><span className="hidden sm:inline">Search games, people, collections…</span></span>
        <span className="hidden gap-0.5 sm:flex"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {me && (
          <>
            <Tip content="Quick add a game">
              <button onClick={d.quickAdd} className={btn("primary", "sm", "hidden sm:inline-flex")}>
                <Plus className="size-4" /> Add game
              </button>
            </Tip>
            <button onClick={d.quickAdd} className={btn("ghost", "icon", "sm:hidden")} aria-label="Quick add a game"><Plus className="size-[18px]" /></button>
            <FriendActivityButton />
            <NotificationsButton />
          </>
        )}
        <div className="ml-1"><AccountMenu /></div>
      </div>
    </header>
  );
}

function MobileNav() {
  const path = usePathname();
  const { me } = useMe();
  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/discover", label: "Discover", icon: Compass },
    { href: "/library", label: "Library", icon: Gamepad2 },
    { href: "/activity", label: "Community", icon: Users },
    { href: me ? `/u/${me.username}` : "/login", label: "Profile", icon: User },
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
      {items.map((it) => {
        const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
        return (
          <Link key={it.label} href={it.href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium", active ? "text-fg" : "text-subtle")}>
            <it.icon className={cn("size-5", active && "text-accent")} />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}

function OfflineBanner() {
  const [offline, setOffline] = React.useState(false);
  React.useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-500/10 px-4 py-2 text-xs text-amber-300">
      <WifiOff className="size-3.5" /> You&apos;re offline. Changes will fail until your connection returns.
    </div>
  );
}

function BackToTop() {
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    const f = () => setShow(window.scrollY > 900);
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-20 right-4 z-30 grid size-10 place-items-center rounded-full border border-line bg-bg-2 text-fg shadow-lg hover:bg-card lg:bottom-6"
          aria-label="Back to top"
        >
          <ArrowUp className="size-4" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [search, setSearch] = React.useState(false);
  const path = usePathname();
  const router = useRouter();
  React.useEffect(() => setCollapsed(localStorage.getItem("kr-sidebar") === "1"), []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("kr-sidebar", c ? "0" : "1");
      return !c;
    });
  };
  React.useEffect(() => {
    let g = false;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || t.tagName === "SELECT";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((s) => !s);
      } else if (!typing && e.key === "/") {
        e.preventDefault();
        setSearch(true);
      } else if (!typing && e.key === "[" && !e.metaKey) {
        toggle();
      } else if (!typing && e.key === "g") {
        g = true;
        setTimeout(() => (g = false), 800);
        return;
      } else if (!typing && g) {
        const dest = { h: "/", d: "/discover", l: "/library", b: "/backlog", w: "/wishlist", s: "/stats", a: "/activity", c: "/collections", n: "/news" }[e.key];
        if (dest) router.push(dest);
      }
      g = false;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onSearch={() => setSearch(true)} />
        <OfflineBanner />
        <motion.main
          id="main"
          key={path}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="min-w-0 flex-1 px-4 pb-28 pt-6 md:px-6 lg:px-8 lg:pb-16"
        >
          {children}
        </motion.main>
      </div>
      <MobileNav />
      <BackToTop />
      <CommandPalette open={search} onOpenChange={setSearch} />
    </div>
  );
}

