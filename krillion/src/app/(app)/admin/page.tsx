"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Shield, Trash2 } from "lucide-react";
import { api, useAction, useMe } from "@/lib/client";
import { HOME_SECTIONS, type GameCard } from "@/lib/types";
import { timeAgo } from "@/lib/utils";
import { GameSearchBox } from "@/components/game-dialogs";
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, MissingKeyNotice, PageHeader, Select, Skeleton, Switch, Tabs, Textarea, useConfirm } from "@/components/ui";

type Tab = "overview" | "reports" | "users" | "content" | "featured" | "homepage" | "announcements" | "api" | "log";

function Inner() {
  const { me, loading } = useMe();
  const sp = useSearchParams();
  const router = useRouter();
  const tab = (sp.get("tab") as Tab) || "overview";
  if (loading) return null;
  if (!me || me.role === "user") return <EmptyState icon={Shield} title="Administrators only">You don&apos;t have access to this area.</EmptyState>;
  const isAdmin = me.role === "admin";
  const tabs: { value: Tab; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "reports", label: "Reports" },
    { value: "content", label: "Hidden content" },
    { value: "log", label: "Moderation log" },
    ...(isAdmin
      ? ([
          { value: "users", label: "Users" },
          { value: "featured", label: "Featured games" },
          { value: "homepage", label: "Homepage" },
          { value: "announcements", label: "Announcements" },
          { value: "api", label: "API usage" },
        ] as { value: Tab; label: string }[])
      : []),
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Administration" description={isAdmin ? "Manage users, moderation, featured content and integrations." : "Moderator tools."} />
      <Tabs className="mb-6" value={tab} onChange={(t) => router.replace(`/admin?tab=${t}`)} tabs={tabs} />
      {tab === "overview" && <Overview />}
      {tab === "reports" && <Reports />}
      {tab === "content" && <Hidden />}
      {tab === "log" && <Log />}
      {isAdmin && tab === "users" && <Users />}
      {isAdmin && tab === "featured" && <Featured />}
      {isAdmin && tab === "homepage" && <Homepage />}
      {isAdmin && tab === "announcements" && <Announcements />}
      {isAdmin && tab === "api" && <ApiUsage />}
    </div>
  );
}

function Overview() {
  const q = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api<{ app: Record<string, number>; rawgConfigured: boolean }>("/admin/stats") });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  const a = q.data!.app;
  const items: [string, number][] = [["Users", a.users], ["New users (7d)", a.newUsers7d], ["Active (24h)", a.activeUsers24h], ["Open reports", a.openReports], ["Library entries", a.libraryEntries], ["Published reviews", a.reviews], ["Collections", a.collections], ["Comments", a.comments], ["Discussions", a.discussions], ["Cached games", a.cachedGames]];
  return (
    <div className="space-y-4">
      {!q.data!.rawgConfigured && <MissingKeyNotice />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{items.map(([l, v]) => <Card key={l} className="p-4"><div className="text-xs text-subtle">{l}</div><div className="mt-1 text-2xl font-semibold tabular-nums">{v.toLocaleString()}</div></Card>)}</div>
    </div>
  );
}

interface Report { id: number; targetType: string; targetId: string; reason: string; details: string | null; createdAt: string; reporter: string; reportCount: number; target: { text: string; status: string; author: string; context: string; href: string | null } | null }

function Reports() {
  const { me } = useMe();
  const [status, setStatus] = React.useState("open");
  const q = useQuery({ queryKey: ["admin", "reports", status], queryFn: () => api<Report[]>(`/admin/reports?status=${status}`) });
  const act = useAction((v: { r: Report; action: string }) => api("/admin/moderate", { body: { targetType: v.r.targetType, targetId: v.r.targetId, action: v.action, reason: v.r.reason } }), { invalidate: [["admin"]], success: "Action taken" });
  const dismiss = useAction((id: number) => api(`/admin/reports/${id}/dismiss`, { method: "POST" }), { invalidate: [["admin"]], success: "Report dismissed" });
  return (
    <div>
      <Select className="mb-4 w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Report status"><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></Select>
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-40" /> : !q.data!.length ? <EmptyState title="No reports">Nothing to review.</EmptyState> : (
        <ul className="space-y-3">
          {q.data!.map((r) => (
            <li key={r.id}>
              <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="danger" className="capitalize">{r.reason}</Badge>
                  <Badge className="capitalize">{r.targetType}</Badge>
                  {r.reportCount > 1 && <Badge tone="warning">{r.reportCount} reports</Badge>}
                  <span className="text-subtle">by {r.reporter} · {timeAgo(r.createdAt)}</span>
                  {r.target?.href && <Link href={r.target.href} className="ml-auto text-accent">Open</Link>}
                </div>
                {r.target ? (
                  <div className="mt-3 rounded-lg border border-line bg-bg-2 p-3 text-[13px]">
                    <div className="mb-1 text-xs text-subtle">{r.target.author} · {r.target.context} · status: {r.target.status}</div>
                    <p className="line-clamp-4 whitespace-pre-line text-muted">{r.target.text || "(empty)"}</p>
                  </div>
                ) : <p className="mt-3 text-xs text-subtle">The reported content no longer exists.</p>}
                {r.details && <p className="mt-2 text-xs text-muted">Reporter: “{r.details}”</p>}
                {status === "open" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.targetType !== "user" && r.target && <Button size="sm" variant="primary" onClick={() => act.mutate({ r, action: "hide" })}>Hide content</Button>}
                    {r.target && <Button size="sm" onClick={() => act.mutate({ r, action: "suspend_user" })}>Suspend author</Button>}
                    {r.target && me?.role === "admin" && <Button size="sm" variant="danger" onClick={() => act.mutate({ r, action: "ban_user" })}>Ban author</Button>}
                    <Button size="sm" variant="ghost" onClick={() => dismiss.mutate(r.id)}>Dismiss</Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Hidden() {
  const q = useQuery({ queryKey: ["admin", "hidden"], queryFn: () => api<{ type: string; id: string; text: string; author: string }[]>("/admin/hidden") });
  const restore = useAction((v: { type: string; id: string }) => api("/admin/moderate", { body: { targetType: v.type, targetId: v.id, action: "restore" } }), { invalidate: [["admin"]], success: "Restored" });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="Nothing is hidden" />;
  return <ul className="divide-y divide-line rounded-xl border border-line bg-card">{q.data!.map((h) => <li key={h.type + h.id} className="flex items-center gap-3 px-4 py-3 text-[13px]"><Badge className="capitalize">{h.type}</Badge><span className="flex-1 truncate text-muted">{h.text}</span><span className="text-xs text-subtle">{h.author}</span><Button size="sm" onClick={() => restore.mutate(h)}>Restore</Button></li>)}</ul>;
}

function Log() {
  const q = useQuery({ queryKey: ["admin", "log"], queryFn: () => api<{ id: number; action: string; targetType: string; targetId: string; reason: string | null; createdAt: string; moderator: string | null }[]>("/admin/log") });
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-40" />;
  if (!q.data!.length) return <EmptyState title="No moderation actions yet" />;
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-[13px]">
        <thead className="bg-bg-2 text-[11px] uppercase tracking-wider text-subtle"><tr><th className="p-3">When</th><th className="p-3">Moderator</th><th className="p-3">Action</th><th className="p-3">Target</th><th className="p-3">Reason</th></tr></thead>
        <tbody className="divide-y divide-line">{q.data!.map((l) => <tr key={l.id}><td className="p-3 text-subtle">{timeAgo(l.createdAt)}</td><td className="p-3">{l.moderator ?? "—"}</td><td className="p-3"><code className="text-xs">{l.action}</code></td><td className="p-3 text-muted">{l.targetType} #{l.targetId.slice(0, 12)}</td><td className="p-3 text-muted">{l.reason ?? ""}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Users() {
  const { me } = useMe();
  const confirm = useConfirm();
  const [term, setTerm] = React.useState("");
  const q = useQuery({ queryKey: ["admin", "users", term], queryFn: () => api<{ id: string; username: string; email: string; role: string; status: string; createdAt: string; lastSeenAt: string | null; reports: number; libraryCount: number }[]>(`/admin/users?q=${encodeURIComponent(term)}`) });
  const update = useAction((v: { id: string; role?: string; status?: string }) => api(`/admin/users/${v.id}`, { method: "PATCH", body: { role: v.role, status: v.status } }), { invalidate: [["admin", "users"]], success: "User updated" });
  return (
    <div>
      <Input className="mb-4 max-w-sm" placeholder="Search username or email" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search users" />
      {q.error ? <ErrorState error={q.error} /> : q.isLoading ? <Skeleton className="h-40" /> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead className="bg-bg-2 text-[11px] uppercase tracking-wider text-subtle"><tr><th className="p-3">User</th><th className="p-3">Joined</th><th className="p-3">Last seen</th><th className="p-3">Games</th><th className="p-3">Reports</th><th className="p-3">Role</th><th className="p-3">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {q.data!.map((u) => (
                <tr key={u.id}>
                  <td className="p-3"><Link href={`/u/${u.username}`} className="font-medium hover:text-accent">{u.username}</Link><div className="text-xs text-subtle">{u.email}</div></td>
                  <td className="p-3 text-subtle">{timeAgo(u.createdAt)}</td>
                  <td className="p-3 text-subtle">{u.lastSeenAt ? timeAgo(u.lastSeenAt) : "—"}</td>
                  <td className="p-3">{u.libraryCount}</td>
                  <td className="p-3">{u.reports || ""}</td>
                  <td className="p-3"><Select className="h-8 w-32" value={u.role} disabled={u.id === me?.id} onChange={async (e) => { const role = e.target.value; if (await confirm({ title: `Make ${u.username} ${role === "user" ? "a regular user" : `a ${role}`}?`, confirmLabel: "Change role" })) update.mutate({ id: u.id, role }); }}><option value="user">User</option><option value="moderator">Moderator</option><option value="admin">Admin</option></Select></td>
                  <td className="p-3"><Select className="h-8 w-32" value={u.status} disabled={u.id === me?.id} onChange={async (e) => { const status = e.target.value; if (await confirm({ title: `Set ${u.username} to ${status}?`, description: status !== "active" ? "They'll be signed out everywhere and unable to sign in." : undefined, confirmLabel: "Confirm", danger: status !== "active" })) update.mutate({ id: u.id, status }); }}><option value="active">Active</option><option value="suspended">Suspended</option><option value="banned">Banned</option></Select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Featured() {
  const q = useQuery({ queryKey: ["admin", "featured"], queryFn: () => api<{ game_id: number; position: number; headline: string | null; active: boolean; game: GameCard | null }[]>("/admin/featured") });
  const [adding, setAdding] = React.useState(false);
  const add = useAction((g: GameCard) => api(`/admin/featured/${g.id}`, { method: "PUT", body: { active: true } }), { invalidate: [["admin", "featured"], ["home"]], success: (g) => `Featured ${g.name}` });
  const update = useAction((v: { id: number; body: object }) => api(`/admin/featured/${v.id}`, { method: "PUT", body: v.body }), { invalidate: [["admin", "featured"], ["home"]] });
  const remove = useAction((id: number) => api(`/admin/featured/${id}`, { method: "DELETE" }), { invalidate: [["admin", "featured"], ["home"]], success: "Removed" });
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><p className="text-sm text-muted">Featured games rotate in the homepage hero. With none set, the hero shows trending games.</p><Button variant="primary" size="sm" onClick={() => setAdding(true)}>Add game</Button></div>
      {q.isLoading ? <Skeleton className="h-40" /> : !q.data?.length ? <EmptyState title="No featured games" /> : (
        <ul className="space-y-2">
          {q.data.map((f, i) => (
            <li key={f.game_id} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3">
              <div className="flex flex-col">
                <button aria-label="Move up" disabled={i === 0} onClick={() => update.mutate({ id: f.game_id, body: { position: q.data![i - 1].position - 1 } })} className="text-subtle disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                <button aria-label="Move down" disabled={i === q.data!.length - 1} onClick={() => update.mutate({ id: f.game_id, body: { position: q.data![i + 1].position + 1 } })} className="text-subtle disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
              </div>
              <span className="w-48 truncate text-sm font-medium">{f.game?.name ?? `Game #${f.game_id}`}</span>
              <Input className="flex-1" placeholder="Headline (optional)" defaultValue={f.headline ?? ""} onBlur={(e) => e.target.value !== (f.headline ?? "") && update.mutate({ id: f.game_id, body: { headline: e.target.value || null } })} />
              <Switch label="Active" checked={f.active} onCheckedChange={(v) => update.mutate({ id: f.game_id, body: { active: v } })} />
              <Button size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => remove.mutate(f.game_id)}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={adding} onOpenChange={setAdding} title="Feature a game"><GameSearchBox autoFocus onPick={(g) => { add.mutate(g); setAdding(false); }} /></Dialog>
    </div>
  );
}

function Homepage() {
  const q = useQuery({ queryKey: ["admin", "homepage"], queryFn: () => api<{ sections: { key: string; visible: boolean }[] }>("/admin/homepage") });
  const [list, setList] = React.useState<{ key: string; visible: boolean }[] | null>(null);
  React.useEffect(() => {
    if (q.data && !list) setList([...q.data.sections, ...HOME_SECTIONS.filter((h) => !q.data.sections.some((s) => s.key === h.key)).map((h) => ({ key: h.key, visible: true }))]);
  }, [q.data, list]);
  const save = useAction(() => api("/admin/homepage", { method: "PUT", body: { sections: list } }), { invalidate: [["home"]], success: "Default homepage saved" });
  if (!list) return <Skeleton className="h-40" />;
  const move = (i: number, d: number) => { const n = [...list]; [n[i], n[i + d]] = [n[i + d], n[i]]; setList(n); };
  return (
    <Card className="p-5">
      <p className="mb-4 text-sm text-muted">Default section order and visibility for signed-out visitors and new accounts. Members can customize their own homepage.</p>
      <ul className="divide-y divide-line">
        {list.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <div className="flex flex-col"><button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="text-subtle disabled:opacity-30"><ArrowUp className="size-3.5" /></button><button aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)} className="text-subtle disabled:opacity-30"><ArrowDown className="size-3.5" /></button></div>
            <div className="flex-1"><Switch label={HOME_SECTIONS.find((h) => h.key === s.key)?.label ?? s.key} checked={s.visible} onCheckedChange={(v) => setList(list.map((x) => (x.key === s.key ? { ...x, visible: v } : x)))} /></div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end"><Button variant="primary" onClick={() => save.mutate(undefined)} loading={save.isPending}>Save defaults</Button></div>
    </Card>
  );
}

function Announcements() {
  const q = useQuery({ queryKey: ["admin", "announcements"], queryFn: () => api<{ id: number; title: string; body: string; level: string; active: boolean; createdAt: string }[]>("/admin/announcements") });
  const [f, setF] = React.useState({ title: "", body: "", level: "info" });
  const create = useAction(() => api("/admin/announcements", { body: { ...f, active: true } }), { invalidate: [["admin", "announcements"], ["home"]], success: "Announcement published", onDone: () => setF({ title: "", body: "", level: "info" }) });
  const toggle = useAction((v: { id: number; active: boolean }) => api(`/admin/announcements/${v.id}`, { method: "PATCH", body: { active: v.active } }), { invalidate: [["admin", "announcements"], ["home"]] });
  const del = useAction((id: number) => api(`/admin/announcements/${id}`, { method: "DELETE" }), { invalidate: [["admin", "announcements"], ["home"]], success: "Deleted" });
  return (
    <div className="space-y-6">
      <Card className="space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">New announcement</h2>
        <Field label="Title"><Input maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Message"><Textarea rows={3} maxLength={2000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <div className="flex items-end justify-between gap-3">
          <Field label="Style"><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="info">Info</option><option value="warning">Warning</option></Select></Field>
          <Button variant="primary" disabled={!f.title.trim()} loading={create.isPending} onClick={() => create.mutate(undefined)}>Publish to homepage</Button>
        </div>
      </Card>
      {q.data?.length ? <ul className="space-y-2">{q.data.map((a) => <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-card p-3"><Badge tone={a.level === "warning" ? "warning" : "accent"}>{a.level}</Badge><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{a.title}</div><div className="truncate text-xs text-subtle">{a.body}</div></div><Switch label="Active" checked={a.active} onCheckedChange={(v) => toggle.mutate({ id: a.id, active: v })} /><Button size="icon-sm" variant="ghost" aria-label="Delete" onClick={() => del.mutate(a.id)}><Trash2 className="size-4" /></Button></li>)}</ul> : <p className="text-sm text-subtle">No announcements yet.</p>}
    </div>
  );
}

function ApiUsage() {
  const q = useQuery({ queryKey: ["admin", "usage"], queryFn: () => api<{ byDay: { day: string; rawg: number; steam: number; news: number }[]; byEndpoint: { provider: string; endpoint: string; calls: number; avgMs: number; errors: number }[]; rawgThisMonth: number; cache: { entries: number; fresh: number } }>("/admin/usage") });
  const clear = useAction(() => api("/admin/cache", { method: "DELETE" }), { invalidate: [["admin", "usage"]], success: "API cache cleared" });
  const confirm = useConfirm();
  if (q.error) return <ErrorState error={q.error} />;
  if (q.isLoading) return <Skeleton className="h-60" />;
  const d = q.data!;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><div className="text-xs text-subtle">RAWG calls this month</div><div className="mt-1 text-2xl font-semibold">{d.rawgThisMonth.toLocaleString()}</div><div className="text-xs text-subtle">Free tier allows 20,000 / month</div></Card>
        <Card className="p-4"><div className="text-xs text-subtle">Cache entries</div><div className="mt-1 text-2xl font-semibold">{d.cache.entries.toLocaleString()}</div><div className="text-xs text-subtle">{d.cache.fresh} fresh</div></Card>
        <Card className="flex items-center justify-center p-4"><Button variant="danger" onClick={async () => (await confirm({ title: "Clear the API cache?", description: "The next page views will call RAWG, Steam and news feeds again.", confirmLabel: "Clear cache", danger: true })) && clear.mutate(undefined)}>Clear API cache</Button></Card>
      </div>
      <Card className="p-4">
        <h3 className="mb-3 text-[13px] font-semibold">Upstream calls — last 14 days</h3>
        <div className="h-56">
          <ResponsiveContainer>
            <BarChart data={d.byDay} margin={{ left: -20 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11, fill: "var(--fg-3)" }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--fg-3)" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} cursor={{ fill: "var(--card-hover)" }} />
              <Bar dataKey="rawg" name="RAWG" stackId="a" fill="var(--accent)" />
              <Bar dataKey="steam" name="Steam" stackId="a" fill="#0ea5e9" />
              <Bar dataKey="news" name="News feeds" stackId="a" fill="#64748b" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-bg-2 text-[11px] uppercase tracking-wider text-subtle"><tr><th className="p-3">Provider</th><th className="p-3">Endpoint</th><th className="p-3">Calls (30d)</th><th className="p-3">Avg ms</th><th className="p-3">Errors</th></tr></thead>
          <tbody className="divide-y divide-line">{d.byEndpoint.map((e, i) => <tr key={i}><td className="p-3">{e.provider}</td><td className="p-3"><code className="text-xs">{e.endpoint}</code></td><td className="p-3">{e.calls}</td><td className="p-3">{e.avgMs}</td><td className="p-3">{e.errors || ""}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
