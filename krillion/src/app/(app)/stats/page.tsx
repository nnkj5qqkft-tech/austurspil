"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Timer } from "lucide-react";
import { api, useMe } from "@/lib/client";
import { SignInPrompt, useGameDialogs } from "@/components/game-dialogs";
import { RecapCard, StatsDashboard, type Recap, type Stats } from "@/components/stats";
import { Button, ErrorState, PageHeader, Select, Skeleton, Tabs } from "@/components/ui";

export default function StatsPage() {
  const { me, loading } = useMe();
  const d = useGameDialogs();
  const [tab, setTab] = React.useState<"overview" | "recap">("overview");
  const thisYear = new Date().getFullYear();
  const [year, setYear] = React.useState(thisYear);
  const s = useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/me/stats"), enabled: Boolean(me) });
  const r = useQuery({ queryKey: ["stats", "recap", year], queryFn: () => api<Recap>(`/me/recap/${year}`), enabled: Boolean(me) && tab === "recap" });
  if (loading) return null;
  if (!me) return <SignInPrompt title="See your gaming statistics" />;
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader title="Statistics" description="Computed only from what you've recorded — library entries, ratings and play sessions." actions={<Button size="sm" onClick={() => d.logSession()}><Timer className="size-4" /> Log play session</Button>} />
      <Tabs className="mb-6" value={tab} onChange={setTab} tabs={[{ value: "overview", label: "Overview" }, { value: "recap", label: "Yearly recap" }]} />
      {tab === "overview" ? (
        s.error ? <ErrorState error={s.error} /> : s.isLoading ? <div className="grid gap-3 md:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-64 md:col-span-3" /></div> : <StatsDashboard s={s.data!} />
      ) : (
        <div className="space-y-4">
          <Select className="w-auto" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
            {Array.from({ length: 6 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
          {r.error ? <ErrorState error={r.error} /> : r.isLoading ? <Skeleton className="h-80" /> : <RecapCard r={r.data!} username={me.username} />}
        </div>
      )}
    </div>
  );
}
