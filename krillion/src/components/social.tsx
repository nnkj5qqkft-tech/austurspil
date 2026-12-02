"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Eye, EyeOff, Flag, FolderHeart, Heart, MessageCircle, MoreHorizontal, Play, Star, ThumbsDown, ThumbsUp, Trash2, Trophy } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { statusLabel, type GameCard } from "@/lib/types";
import { cn, fmtRating, timeAgo } from "@/lib/utils";
import { usePrefs } from "./providers";
import { Avatar, Button, Dialog, Field, Menu, MenuContent, MenuItem, MenuTrigger, Select, Textarea, useConfirm } from "./ui";

/* ───────────── Safe rich text (bold, italic, spoilers, quotes, lists) ───────────── */
function Spoiler({ children, forceShow }: { children: React.ReactNode; forceShow?: boolean }) {
  const [shown, setShown] = React.useState(Boolean(forceShow));
  return (
    <span role="button" tabIndex={0} data-revealed={shown} className="spoiler px-0.5" onClick={() => setShown(true)} onKeyDown={(e) => e.key === "Enter" && setShown(true)} title={shown ? undefined : "Spoiler — click to reveal"}>
      {children}
    </span>
  );
}

function inline(text: string, showSpoilers: boolean, key = 0): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /\|\|(.+?)\|\||\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = key;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<Spoiler key={i++} forceShow={showSpoilers}>{inline(m[1], showSpoilers, i * 100)}</Spoiler>);
    else if (m[2] !== undefined) out.push(<strong key={i++}>{inline(m[2], showSpoilers, i * 100)}</strong>);
    else if (m[3] !== undefined) out.push(<em key={i++}>{m[3]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const { showSpoilers } = usePrefs();
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className={cn("prose-review text-sm leading-relaxed text-muted", className)}>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-*] /.test(l)))
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-*] /, ""), showSpoilers)}</li>
              ))}
            </ul>
          );
        if (lines.every((l) => l.startsWith(">"))) return <blockquote key={i}>{inline(lines.map((l) => l.replace(/^>\s?/, "")).join("\n"), showSpoilers)}</blockquote>;
        return (
          <p key={i} className="whitespace-pre-line">
            {inline(b, showSpoilers)}
          </p>
        );
      })}
    </div>
  );
}

/* ───────────── Reporting ───────────── */
export function ReportDialog({ target, onClose }: { target: { type: string; id: string | number; label: string }; onClose: () => void }) {
  const [reason, setReason] = React.useState("spam");
  const [details, setDetails] = React.useState("");
  const send = useAction(() => api("/reports", { body: { targetType: target.type, targetId: String(target.id), reason, details: details || undefined } }), {
    success: "Thanks — our moderators will review this.",
    onDone: onClose,
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Report ${target.label}`}
      description="Reports are confidential. The person you report won't see who reported them."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={send.isPending} onClick={() => send.mutate(undefined)}>Send report</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Reason">
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="spam">Spam or advertising</option>
            <option value="harassment">Harassment or bullying</option>
            <option value="hate">Hate speech</option>
            <option value="spoilers">Unmarked spoilers</option>
            <option value="sexual">Sexual content</option>
            <option value="violence">Violence or threats</option>
            <option value="misinformation">Misleading information</option>
            <option value="other">Something else</option>
          </Select>
        </Field>
        <Field label="Details (optional)">
          <Textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/* ───────────── Comments ───────────── */
interface CommentRow {
  id: number;
  body: string;
  createdAt: string;
  mine: boolean;
  user: { username: string; displayName: string; avatarUrl: string | null };
}

export function Comments({ type, id, onCount }: { type: "review" | "post" | "collection" | "discussion"; id: number; onCount?: () => void }) {
  const { me } = useMe();
  const confirm = useConfirm();
  const [body, setBody] = React.useState("");
  const [report, setReport] = React.useState<CommentRow | null>(null);
  const key = ["comments", type, id];
  const q = useQuery({ queryKey: key, queryFn: () => api<CommentRow[]>(`/comments?type=${type}&id=${id}`) });
  const post = useAction(() => api("/comments", { body: { type, id, body } }), {
    invalidate: [key],
    onDone: () => {
      setBody("");
      onCount?.();
    },
  });
  const del = useAction((cid: number) => api(`/comments/${cid}`, { method: "DELETE" }), { invalidate: [key], success: "Comment deleted", onDone: () => onCount?.() });
  return (
    <div className="space-y-4">
      {q.data?.map((c) => (
        <div key={c.id} className="group flex gap-3">
          <Link href={`/u/${c.user.username}`}><Avatar user={c.user} size={28} /></Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs">
              <Link href={`/u/${c.user.username}`} className="font-medium text-fg hover:text-accent">{c.user.displayName}</Link>
              <span className="text-subtle">{timeAgo(c.createdAt)}</span>
              {me && (
                <Menu>
                  <MenuTrigger asChild>
                    <button aria-label="Comment actions" className="ml-auto text-subtle opacity-0 transition-opacity hover:text-fg group-hover:opacity-100 focus:opacity-100"><MoreHorizontal className="size-4" /></button>
                  </MenuTrigger>
                  <MenuContent>
                    {(c.mine || me.role !== "user") && (
                      <MenuItem onSelect={async () => (await confirm({ title: "Delete this comment?", confirmLabel: "Delete", danger: true })) && del.mutate(c.id)}>
                        <Trash2 className="size-4 text-subtle" /> Delete
                      </MenuItem>
                    )}
                    {!c.mine && <MenuItem onSelect={() => setReport(c)}><Flag className="size-4 text-subtle" /> Report</MenuItem>}
                  </MenuContent>
                </Menu>
              )}
            </div>
            <RichText text={c.body} className="mt-0.5 text-[13px]" />
          </div>
        </div>
      ))}
      {q.data && !q.data.length && <p className="text-sm text-subtle">No comments yet.</p>}
      {me ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) post.mutate(undefined);
          }}
          className="flex items-start gap-3"
        >
          <Avatar user={me} size={28} />
          <div className="flex-1 space-y-2">
            <Textarea rows={2} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment…  (||spoiler||, **bold**)" aria-label="Write a comment" />
            {body.trim() && <Button type="submit" size="sm" variant="primary" loading={post.isPending}>Post comment</Button>}
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted"><Link href="/login" className="text-accent">Sign in</Link> to join the conversation.</p>
      )}
      {report && <ReportDialog target={{ type: "comment", id: report.id, label: "comment" }} onClose={() => setReport(null)} />}
    </div>
  );
}

/* ───────────── Review card ───────────── */
export interface ReviewRow {
  id: number;
  gameId: number;
  body: string;
  status: string;
  hasSpoilers: boolean;
  platformName: string | null;
  playtimeHours: number | null;
  recommended: boolean | null;
  helpfulCount: number;
  commentCount: number;
  publishedAt: string | null;
  updatedAt: string;
  rating: number | null;
  votedHelpful?: boolean;
  author: { id: string; username: string; displayName: string; avatarUrl: string | null };
  game?: { id?: number; slug: string; name: string; image: string | null } | GameCard | null;
}

export function ReviewCard({ review, showGame, compact, expanded: initiallyExpanded }: { review: ReviewRow; showGame?: boolean; compact?: boolean; expanded?: boolean }) {
  const { me } = useMe();
  const { showSpoilers, ratingDisplay } = usePrefs();
  const [revealed, setRevealed] = React.useState(showSpoilers || !review.hasSpoilers);
  const [expanded, setExpanded] = React.useState(Boolean(initiallyExpanded));
  const [comments, setComments] = React.useState(false);
  const [report, setReport] = React.useState(false);
  const [voted, setVoted] = React.useState(Boolean(review.votedHelpful));
  const [count, setCount] = React.useState(review.helpfulCount);
  const vote = useAction((on: boolean) => api(`/reviews/${review.id}/vote`, { method: on ? "PUT" : "DELETE" }), {
    onDone: (on) => {
      setVoted(on);
      setCount((c) => c + (on ? 1 : -1));
    },
  });
  const long = review.body.length > 600;
  const g = review.game as { slug: string; name: string; image: string | null } | null | undefined;
  return (
    <article className={cn("rounded-xl border border-line bg-card p-4", compact && "h-full")}>
      <header className="flex items-center gap-3">
        <Link href={`/u/${review.author.username}`}><Avatar user={review.author} size={compact ? 28 : 34} /></Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
            <Link href={`/u/${review.author.username}`} className="font-medium text-fg hover:text-accent">{review.author.displayName}</Link>
            {showGame && g && (
              <>
                <span className="text-subtle">on</span>
                <Link href={`/games/${g.slug}`} className="truncate font-medium text-fg hover:text-accent">{g.name}</Link>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-subtle">
            {review.publishedAt ? <Link href={`/reviews/${review.id}`} className="hover:text-fg">{timeAgo(review.publishedAt)}</Link> : <span>Draft</span>}
            {review.platformName && <span>· {review.platformName}</span>}
            {review.playtimeHours != null && <span>· {review.playtimeHours}h played</span>}
          </div>
        </div>
        {review.rating != null && (
          <div className="flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-sm font-semibold text-accent">
            <Star className="size-3.5 fill-current" /> {fmtRating(review.rating, ratingDisplay)}
          </div>
        )}
      </header>
      {review.recommended !== null && (
        <div className={cn("mt-3 inline-flex items-center gap-1.5 text-xs font-medium", review.recommended ? "text-emerald-400" : "text-red-400")}>
          {review.recommended ? <ThumbsUp className="size-3.5" /> : <ThumbsDown className="size-3.5" />}
          {review.recommended ? "Recommended" : "Not recommended"}
        </div>
      )}
      <div className="mt-2">
        {!revealed ? (
          <button onClick={() => setRevealed(true)} className="flex w-full items-center gap-2 rounded-lg border border-dashed border-line px-3 py-3 text-left text-[13px] text-muted hover:text-fg">
            <EyeOff className="size-4" /> This review contains spoilers. <span className="ml-auto font-medium text-accent">Show</span>
          </button>
        ) : (
          <div className={cn(!expanded && long && "relative max-h-48 overflow-hidden", compact && !expanded && "max-h-28 overflow-hidden")}>
            <RichText text={review.body} />
            {!expanded && (long || compact) && <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card to-transparent" />}
          </div>
        )}
        {revealed && !expanded && (long || (compact && review.body.length > 240)) && (
          <button onClick={() => setExpanded(true)} className="mt-1 text-xs font-medium text-accent">Read more</button>
        )}
      </div>
      {!compact && (
        <footer className="mt-4 flex items-center gap-1 text-xs">
          <button
            disabled={!me || me.id === review.author.id || vote.isPending}
            onClick={() => vote.mutate(!voted)}
            aria-pressed={voted}
            className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium transition-colors disabled:opacity-60", voted ? "bg-accent-soft text-accent" : "text-muted hover:bg-bg-2 hover:text-fg")}
            title={!me ? "Sign in to vote" : me.id === review.author.id ? "You can't vote on your own review" : "Mark as helpful"}
          >
            <ThumbsUp className="size-3.5" /> Helpful{count > 0 && ` · ${count}`}
          </button>
          <button onClick={() => setComments((c) => !c)} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 font-medium text-muted hover:bg-bg-2 hover:text-fg">
            <MessageCircle className="size-3.5" /> {review.commentCount > 0 ? review.commentCount : ""} Comments
          </button>
          {review.hasSpoilers && revealed && (
            <button onClick={() => setRevealed(false)} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-muted hover:text-fg"><Eye className="size-3.5" /> Hide spoilers</button>
          )}
          {me && me.id !== review.author.id && (
            <button onClick={() => setReport(true)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-subtle hover:text-fg"><Flag className="size-3.5" /> Report</button>
          )}
        </footer>
      )}
      {comments && <div className="mt-4 border-t border-line pt-4"><Comments type="review" id={review.id} /></div>}
      {report && <ReportDialog target={{ type: "review", id: review.id, label: "review" }} onClose={() => setReport(false)} />}
    </article>
  );
}

/* ───────────── Collection card ───────────── */
export interface CollectionRow {
  id: number;
  title: string;
  description: string;
  ranked: boolean;
  visibility: string;
  likeCount: number;
  itemCount: number;
  cover: string | null;
  previews: (string | null)[];
  owner: { username: string; displayName: string; avatarUrl: string | null };
  updatedAt: string;
}

const thumb = (u: string | null) => (u && u.includes("media.rawg.io/media/") && !u.includes("/resize/") ? u.replace("/media/", "/media/resize/420/-/") : u);

export function CollectionCard({ c }: { c: CollectionRow }) {
  const imgs = (c.previews?.length ? c.previews : [c.cover]).filter(Boolean).slice(0, 4) as string[];
  return (
    <Link href={`/collections/${c.id}`} className="group block">
      <div className="relative grid aspect-[16/9] grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-xl border border-line bg-card">
        {imgs.length === 0 && <div className="col-span-2 row-span-2 grid place-items-center text-subtle"><FolderHeart className="size-6" /></div>}
        {imgs.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={thumb(src)!} alt="" loading="lazy" className={cn("h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]", imgs.length === 1 && "col-span-2 row-span-2", imgs.length === 2 && "row-span-2", imgs.length === 3 && i === 0 && "row-span-2")} />
        ))}
        <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white">{c.itemCount} games</span>
      </div>
      <div className="mt-2.5 px-0.5">
        <h3 className="line-clamp-1 text-sm font-medium text-fg group-hover:text-accent">{c.title}</h3>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-subtle">
          <span className="truncate">by {c.owner.displayName}</span>
          {c.likeCount > 0 && <span className="inline-flex items-center gap-0.5"><Heart className="size-3" /> {c.likeCount}</span>}
          {c.visibility !== "public" && <span className="capitalize">· {c.visibility}</span>}
        </div>
      </div>
    </Link>
  );
}

/* ───────────── Activity item ───────────── */
export interface ActivityRow {
  id: number;
  kind: string;
  data: Record<string, unknown>;
  body: string | null;
  likeCount: number;
  commentCount: number;
  createdAt: string;
  liked: boolean;
  user: { id: string; username: string; displayName: string; avatarUrl: string | null };
  game: GameCard | null;
  review: { id: number; excerpt: string; hasSpoilers: boolean; recommended: boolean | null } | null;
  collection: { id: number; title: string } | null;
}

function activityText(a: ActivityRow) {
  const game = a.game ? <Link href={`/games/${a.game.slug}`} className="font-medium text-fg hover:text-accent">{a.game.name}</Link> : null;
  const d = a.data;
  switch (a.kind) {
    case "status": {
      const s = d.status as string;
      if (s === "playing") return { icon: Play, text: <>started playing {game}</> };
      if (s === "replaying") return { icon: Play, text: <>is replaying {game}</> };
      if (s === "completed") return { icon: CheckCircle2, text: <>completed {game}</> };
      if (s === "full_completed") return { icon: Trophy, text: <>100% completed {game}</> };
      if (s === "dropped") return { icon: CheckCircle2, text: <>dropped {game}</> };
      return { icon: CheckCircle2, text: <>added {game} as <span className="text-fg">{statusLabel(s)}</span></> };
    }
    case "rated":
      return { icon: Star, text: <>rated {game} <span className="font-semibold text-accent">{String(d.score)}/10</span></> };
    case "reviewed":
      return { icon: MessageCircle, text: <>reviewed {game}</> };
    case "wishlist":
      return { icon: Heart, text: <>wishlisted {game}</> };
    case "collection":
      return { icon: FolderHeart, text: <>created the collection <Link href={`/collections/${a.collection?.id}`} className="font-medium text-fg hover:text-accent">{a.collection?.title}</Link></> };
    case "milestone":
      return { icon: Trophy, text: <>reached a milestone: <span className="font-medium text-fg">{String(d.count)} games completed</span></> };
    default:
      return { icon: MessageCircle, text: <>posted{game ? <> about {game}</> : null}</> };
  }
}

export function ActivityItem({ a, compact }: { a: ActivityRow; compact?: boolean }) {
  const { me } = useMe();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [liked, setLiked] = React.useState(a.liked);
  const [likes, setLikes] = React.useState(a.likeCount);
  const [showComments, setShowComments] = React.useState(false);
  const [report, setReport] = React.useState(false);
  const like = useAction((on: boolean) => api(`/posts/${a.id}/like`, { method: on ? "PUT" : "DELETE" }), {
    onDone: (on) => {
      setLiked(on);
      setLikes((n) => n + (on ? 1 : -1));
    },
  });
  const del = useAction(() => api(`/posts/${a.id}`, { method: "DELETE" }), { success: "Post deleted", onDone: () => qc.invalidateQueries({ queryKey: ["feed"] }) });
  const { icon: Icon, text } = activityText(a);
  return (
    <div className={cn("flex gap-3", !compact && "rounded-xl border border-line bg-card p-4")}>
      <Link href={`/u/${a.user.username}`} className="shrink-0"><Avatar user={a.user} size={compact ? 28 : 36} /></Link>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] leading-snug text-muted">
          <Link href={`/u/${a.user.username}`} className="font-medium text-fg hover:text-accent">{a.user.displayName}</Link> {text}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-subtle"><Icon className="size-3" /> {timeAgo(a.createdAt)}</div>
        {a.body && <RichText text={a.body} className="mt-2 text-[13px] text-fg" />}
        {a.review && !compact && (
          <Link href={`/reviews/${a.review.id}`} className="mt-2 block rounded-lg border border-line bg-bg-2 p-3 text-[13px] text-muted hover:border-subtle/40">
            {a.review.hasSpoilers ? <span className="italic text-subtle">Contains spoilers — open to read.</span> : a.review.excerpt}
          </Link>
        )}
        {a.game && !compact && a.game.image && (
          <Link href={`/games/${a.game.slug}`} className="mt-3 flex items-center gap-3 rounded-lg border border-line bg-bg-2 p-2 hover:border-subtle/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.game.image} alt="" loading="lazy" className="h-12 w-20 rounded object-cover" />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-fg">{a.game.name}</div>
              <div className="text-xs text-subtle">{a.game.released?.slice(0, 4) ?? "TBA"} · {a.game.genres.slice(0, 2).map((g) => g.name).join(", ")}</div>
            </div>
          </Link>
        )}
        {!compact && (
          <div className="mt-2 flex items-center gap-1 text-xs">
            <button disabled={!me || like.isPending} aria-pressed={liked} onClick={() => like.mutate(!liked)} className={cn("inline-flex h-7 items-center gap-1 rounded-md px-2 disabled:opacity-60", liked ? "text-accent" : "text-muted hover:text-fg")}>
              <Heart className={cn("size-3.5", liked && "fill-current")} /> {likes > 0 && likes}
            </button>
            <button onClick={() => setShowComments((s) => !s)} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-muted hover:text-fg">
              <MessageCircle className="size-3.5" /> {a.commentCount > 0 && a.commentCount}
            </button>
            {me && (
              <Menu>
                <MenuTrigger asChild>
                  <button aria-label="Post actions" className="ml-auto inline-flex h-7 items-center rounded-md px-2 text-subtle hover:text-fg"><MoreHorizontal className="size-4" /></button>
                </MenuTrigger>
                <MenuContent>
                  {me.id === a.user.id ? (
                    <MenuItem onSelect={async () => (await confirm({ title: "Delete this activity?", description: "It will be removed from feeds.", confirmLabel: "Delete", danger: true })) && del.mutate(undefined)}>
                      <Trash2 className="size-4 text-subtle" /> Delete
                    </MenuItem>
                  ) : (
                    <MenuItem onSelect={() => setReport(true)}><Flag className="size-4 text-subtle" /> Report</MenuItem>
                  )}
                </MenuContent>
              </Menu>
            )}
          </div>
        )}
        {showComments && <div className="mt-3 border-t border-line pt-3"><Comments type="post" id={a.id} /></div>}
        {report && <ReportDialog target={{ type: "post", id: a.id, label: "activity" }} onClose={() => setReport(false)} />}
      </div>
    </div>
  );
}
