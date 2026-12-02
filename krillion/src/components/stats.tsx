"use client";

import * as React from "react";
import Link from "next/link";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, Link2 } from "lucide-react";
import { toast } from "sonner";
import { statusLabel } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { Button, Card, Progress, Tip } from "./ui";

export interface Stats {
  totals: Record<string, number | null>;
  genres: { name: string; games: number; hours: number }[];
  platforms: { name: string; games: number; hours: number }[];
  developers: { name: string; games: number; avgRating: number | null }[];
  publishers: { name: string; games: number; avgRating: number | null }[];
  statuses: { status: string; n: number }[];
  ratingDistribution: { score: number; count: number }[];
  releaseYears: { year: number; n: number }[];
  monthly: { month: string; completed: number; started: number; hours: number }[];
  heatmap: { date: string; minutes: number; events: number }[];
  timeline: { name: string; slug: string; status: string; startedAt: string | null; completedAt: string | null; image: string | null }[];
}

const tooltip = { contentStyle: { background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--fg)" }, cursor: { fill: "var(--card-hover)" } };
const axis = { tick: { fontSize: 11, fill: "var(--fg-3)" }, axisLine: false, tickLine: false } as const;
// Status palette: accent for active, neutrals and calm hues for the rest (distinguishable in both themes).
const STATUS_COLORS: Record<string, string> = { playing: "var(--accent)", replaying: "#a78bfa", completed: "#10b981", full_completed: "#f59e0b", want: "#64748b", owned: "#0ea5e9", on_hold: "#94a3b8", dropped: "#ef4444" };

function Kpi({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-subtle">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-subtle">{sub}</div>}
    </Card>
  );
}

function Panel({ title, children, className, empty }: { title: string; children: React.ReactNode; className?: string; empty?: boolean }) {
  return (
    <Card className={cn("p-4", className)}>
      <h3 className="mb-3 text-[13px] font-semibold">{title}</h3>
      {empty ? <div className="grid h-40 place-items-center text-xs text-subtle">Not enough data yet</div> : children}
    </Card>
  );
}

export function StatsDashboard({ s }: { s: Stats }) {
  const t = s.totals;
  const statusData = s.statuses.map((x) => ({ name: statusLabel(x.status), value: x.n, key: x.status }));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi label="Games played" value={t.played ?? 0} sub={`${t.tracked ?? 0} tracked in total`} />
        <Kpi label="Completed" value={t.completed ?? 0} sub={`${t.fullyCompleted ?? 0} at 100%`} />
        <Kpi label="Hours recorded" value={Math.round(t.hours ?? 0).toLocaleString()} sub="From library entries and sessions" />
        <Kpi label="Average rating" value={t.avgRating ?? "–"} sub={`${t.ratedCount ?? 0} games rated`} />
        <Kpi label="Completed this month" value={t.completedThisMonth ?? 0} sub={`${t.completedThisYear ?? 0} this year`} />
        <Kpi label="Completion rate" value={t.completionRate != null ? `${t.completionRate}%` : "–"} sub={<Progress value={t.completionRate ?? 0} className="mt-1.5" />} />
      </div>

      <Panel title="Activity — last 12 months" empty={!s.heatmap.some((d) => d.minutes || d.events)}>
        <Heatmap days={s.heatmap} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Monthly activity" empty={!s.monthly.some((m) => m.completed || m.started || m.hours)}>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={s.monthly.map((m) => ({ ...m, label: formatDate(m.month + "-01", { month: "short" }) }))} margin={{ left: -24, right: 4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} />
                <Bar dataKey="started" name="Started" fill="#64748b" radius={[3, 3, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="var(--accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Library by status" empty={!statusData.length}>
          <div className="flex h-56 items-center gap-6">
            <ResponsiveContainer width="50%">
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="90%" paddingAngle={2} stroke="none">
                  {statusData.map((d) => <Cell key={d.key} fill={STATUS_COLORS[d.key] ?? "#64748b"} />)}
                </Pie>
                <Tooltip {...tooltip} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="flex-1 space-y-1.5 text-xs">
              {statusData.map((d) => (
                <li key={d.key} className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: STATUS_COLORS[d.key] }} /><span className="flex-1 text-muted">{d.name}</span><span className="tabular-nums">{d.value}</span></li>
              ))}
            </ul>
          </div>
        </Panel>
        <Panel title="Most played genres" empty={!s.genres.length}>
          <HBar data={s.genres.map((g) => ({ name: g.name, value: g.games, sub: g.hours ? `${Math.round(g.hours)}h` : "" }))} />
        </Panel>
        <Panel title="Most played platforms" empty={!s.platforms.length}>
          <HBar data={s.platforms.map((g) => ({ name: g.name, value: g.games, sub: g.hours ? `${Math.round(g.hours)}h` : "" }))} />
          <p className="mt-2 text-[11px] text-subtle">Based on the platform you set on each library entry.</p>
        </Panel>
        <Panel title="Your rating distribution" empty={!s.ratingDistribution.some((r) => r.count)}>
          <div className="h-48">
            <ResponsiveContainer>
              <BarChart data={s.ratingDistribution} margin={{ left: -24, right: 4 }}>
                <XAxis dataKey="score" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} formatter={(v) => [v, "Games"]} labelFormatter={(l) => `Rated ${l}`} />
                <Bar dataKey="count" fill="var(--accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Release years of games you play" empty={!s.releaseYears.length}>
          <div className="h-48">
            <ResponsiveContainer>
              <AreaChart data={s.releaseYears} margin={{ left: -24, right: 4 }}>
                <defs><linearGradient id="ry" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--accent)" stopOpacity={0.4} /><stop offset="1" stopColor="var(--accent)" stopOpacity={0} /></linearGradient></defs>
                <XAxis dataKey="year" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} formatter={(v) => [v, "Games"]} />
                <Area type="monotone" dataKey="n" stroke="var(--accent)" fill="url(#ry)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Favorite developers" empty={!s.developers.length}>
          <RankList rows={s.developers} />
        </Panel>
        <Panel title="Favorite publishers" empty={!s.publishers.length}>
          <RankList rows={s.publishers} />
        </Panel>
      </div>

      <Panel title="Gaming timeline" empty={!s.timeline.length}>
        <ol className="relative space-y-4 border-l border-line pl-5">
          {s.timeline.map((x, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-bg-2" style={{ background: STATUS_COLORS[x.status] ?? "#64748b" }} />
              <div className="text-[11px] text-subtle">{formatDate(x.completedAt ?? x.startedAt)}</div>
              <div className="text-[13px]"><Link href={`/games/${x.slug}`} className="font-medium hover:text-accent">{x.name}</Link> <span className="text-muted">· {x.completedAt ? (x.status === "full_completed" ? "100% completed" : "completed") : "started"}</span></div>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

function HBar({ data }: { data: { name: string; value: number; sub?: string }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <ul className="space-y-2">
      {data.map((d) => (
        <li key={d.name} className="grid grid-cols-[120px_1fr_64px] items-center gap-3 text-xs">
          <span className="truncate text-muted">{d.name}</span>
          <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%` }} /></div>
          <span className="text-right tabular-nums">{d.value} <span className="text-subtle">{d.sub}</span></span>
        </li>
      ))}
    </ul>
  );
}

function RankList({ rows }: { rows: { name: string; games: number; avgRating: number | null }[] }) {
  return (
    <ol className="space-y-1.5 text-[13px]">
      {rows.map((r, i) => (
        <li key={r.name} className="flex items-center gap-3">
          <span className="w-4 text-right text-xs text-subtle">{i + 1}</span>
          <span className="flex-1 truncate">{r.name}</span>
          <span className="text-xs text-subtle">{r.games} games{r.avgRating != null && ` · avg ${r.avgRating}`}</span>
        </li>
      ))}
    </ol>
  );
}

export function Heatmap({ days }: { days: { date: string; minutes: number; events: number }[] }) {
  // Columns are weeks (Sun–Sat). Intensity combines logged play minutes and recorded library activity.
  const first = days.length ? new Date(days[0].date + "T00:00:00").getDay() : 0;
  const cells = [...Array(first).fill(null), ...days];
  const weeks: (typeof days[number] | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const level = (d: { minutes: number; events: number }) => {
    const score = d.minutes / 60 + d.events;
    return score === 0 ? 0 : score < 1 ? 1 : score < 2.5 ? 2 : score < 5 ? 3 : 4;
  };
  const shades = ["var(--border)", "color-mix(in oklab, var(--accent) 30%, var(--border))", "color-mix(in oklab, var(--accent) 55%, var(--border))", "color-mix(in oklab, var(--accent) 80%, var(--border))", "var(--accent)"];
  const total = days.reduce((s, d) => s + d.minutes, 0);
  return (
    <div>
      <div className="no-scrollbar overflow-x-auto">
        <div className="flex gap-[3px]" role="img" aria-label={`Activity heatmap: ${Math.round(total / 60)} hours of logged play in the last year`}>
          {weeks.map((w, i) => (
            <div key={i} className="flex flex-col gap-[3px]">
              {w.map((d, j) =>
                d ? (
                  <Tip key={j} content={`${formatDate(d.date)}: ${d.minutes ? `${Math.round((d.minutes / 60) * 10) / 10}h played` : "no sessions"}${d.events ? `, ${d.events} library update${d.events > 1 ? "s" : ""}` : ""}`}>
                    <span className="block size-[11px] rounded-[2px]" style={{ background: shades[level(d)] }} />
                  </Tip>
                ) : <span key={j} className="block size-[11px]" />,
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-[11px] text-subtle">
        <span>{Math.round(total / 60)}h of logged play sessions</span>
        <span className="flex items-center gap-1">Less {shades.map((s, i) => <span key={i} className="size-[10px] rounded-[2px]" style={{ background: s }} />)} More</span>
      </div>
    </div>
  );
}

export interface Recap {
  year: number;
  completed: number;
  started: number;
  added: number;
  sessionHours: number;
  reviews: number;
  topRated: { name: string; slug: string; image: string | null; score: number }[];
  topGenre: string | null;
  mostPlayed: { name: string; slug: string; image: string | null; hours: number } | null;
}

export function RecapCard({ r, username }: { r: Recap; username: string }) {
  const download = async () => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 675;
    const ctx = c.getContext("2d")!;
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#8B5CF6";
    const g = ctx.createLinearGradient(0, 0, 1200, 675);
    g.addColorStop(0, "#09090B");
    g.addColorStop(1, "#18181C");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 675);
    ctx.fillStyle = accent;
    ctx.fillRect(64, 64, 8, 80);
    ctx.fillStyle = "#FAFAFA";
    ctx.font = "600 56px Inter, system-ui, sans-serif";
    ctx.fillText(`${r.year} in games`, 96, 120);
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "400 26px Inter, system-ui, sans-serif";
    ctx.fillText(`@${username} on Krillion`, 96, 160);
    const stats: [string, string][] = [
      [String(r.completed), "games completed"],
      [String(r.started), "games started"],
      [`${r.sessionHours}h`, "of logged play"],
      [String(r.reviews), "reviews written"],
    ];
    stats.forEach(([v, l], i) => {
      const x = 96 + i * 260;
      ctx.fillStyle = "#FAFAFA";
      ctx.font = "600 64px Inter, system-ui, sans-serif";
      ctx.fillText(v, x, 320);
      ctx.fillStyle = "#A1A1AA";
      ctx.font = "400 22px Inter, system-ui, sans-serif";
      ctx.fillText(l, x, 356);
    });
    ctx.fillStyle = "#FAFAFA";
    ctx.font = "500 26px Inter, system-ui, sans-serif";
    if (r.mostPlayed) ctx.fillText(`Most played: ${r.mostPlayed.name} (${r.mostPlayed.hours}h)`, 96, 450);
    if (r.topGenre) ctx.fillText(`Top genre: ${r.topGenre}`, 96, 495);
    if (r.topRated[0]) ctx.fillText(`Highest rated: ${r.topRated[0].name} (${r.topRated[0].score}/10)`, 96, 540);
    ctx.fillStyle = accent;
    ctx.font = "600 24px Inter, system-ui, sans-serif";
    ctx.fillText("krillion", 1040, 620);
    const a = document.createElement("a");
    a.download = `krillion-${r.year}-recap.png`;
    a.href = c.toDataURL("image/png");
    a.click();
  };
  const share = () => {
    navigator.clipboard.writeText(`${location.origin}/u/${username}/recap/${r.year}`);
    toast.success("Recap link copied. It respects your statistics privacy setting.");
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-card to-bg-2">
      <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-accent">Year in review</div>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight">{r.year} in games</h2>
            <p className="text-sm text-subtle">@{username}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={download}><Download className="size-4" /> Save image</Button>
            <Button size="sm" onClick={share}><Link2 className="size-4" /> Copy link</Button>
          </div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
          {[[r.completed, "games completed"], [r.started, "games started"], [`${r.sessionHours}h`, "of logged play"], [r.reviews, "reviews written"]].map(([v, l]) => (
            <div key={String(l)}><div className="text-4xl font-semibold tabular-nums">{v}</div><div className="text-xs text-subtle">{l}</div></div>
          ))}
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-bg-2/60 p-4">
            <div className="text-xs text-subtle">Most played</div>
            <div className="mt-1 font-medium">{r.mostPlayed ? <Link href={`/games/${r.mostPlayed.slug}`} className="hover:text-accent">{r.mostPlayed.name}</Link> : "Log play sessions to see this"}</div>
            {r.mostPlayed && <div className="text-xs text-subtle">{r.mostPlayed.hours}h logged</div>}
            <div className="mt-3 text-xs text-subtle">Top genre</div>
            <div className="mt-1 font-medium">{r.topGenre ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-line bg-bg-2/60 p-4">
            <div className="text-xs text-subtle">Highest rated this year</div>
            {r.topRated.length ? (
              <ol className="mt-1 space-y-1 text-sm">{r.topRated.map((g, i) => <li key={g.slug} className="flex gap-2"><span className="w-4 text-subtle">{i + 1}</span><Link href={`/games/${g.slug}`} className="flex-1 truncate hover:text-accent">{g.name}</Link><span className="font-semibold text-accent">{g.score}</span></li>)}</ol>
            ) : <div className="mt-1 text-sm text-muted">No ratings this year yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
