"use client";

import * as React from "react";
import { Bold, EyeOff, Italic, List, Quote, ThumbsDown, ThumbsUp } from "lucide-react";
import { api, LIBRARY_KEYS, useAction } from "@/lib/client";
import { cn } from "@/lib/utils";
import { RichText } from "./social";
import { Button, Dialog, Field, Input, Segmented, Select, Switch, Textarea, useConfirm } from "./ui";

export interface MyReview {
  id: number;
  body: string;
  status: string;
  hasSpoilers: boolean;
  platformId: number | null;
  playtimeHours: number | null;
  recommended: boolean | null;
}

export function ReviewEditor({ game, existing, platforms, hoursPlayed, onClose }: { game: { id: number; name: string }; existing: MyReview | null; platforms: { id: number; name: string }[]; hoursPlayed?: number | null; onClose: () => void }) {
  const confirm = useConfirm();
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [f, setF] = React.useState({
    body: existing?.body ?? "",
    hasSpoilers: existing?.hasSpoilers ?? false,
    platformId: existing?.platformId ?? null,
    playtimeHours: existing?.playtimeHours ?? hoursPlayed ?? null,
    recommended: existing?.recommended ?? null,
  });
  const [preview, setPreview] = React.useState(false);
  const dirty = React.useRef(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    dirty.current = true;
    setF((x) => ({ ...x, [k]: v }));
  };
  React.useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const save = useAction((publish: boolean) => api(`/me/reviews/${game.id}`, { method: "PUT", body: { ...f, publish } }), {
    invalidate: [...LIBRARY_KEYS, ["reviews"], ["game-reviews"]],
    success: (p) => (p ? "Review published" : "Draft saved"),
    onDone: () => {
      dirty.current = false;
      onClose();
    },
  });
  const del = useAction(() => api(`/reviews/${existing!.id}`, { method: "DELETE" }), { invalidate: [["game"], ["reviews"], ["game-reviews"]], success: "Review deleted", onDone: onClose });
  const unpublish = useAction(() => api(`/reviews/${existing!.id}/unpublish`, { method: "POST" }), { invalidate: [["game"], ["reviews"], ["game-reviews"]], success: "Review moved back to drafts", onDone: onClose });

  const wrap = (before: string, after = before, linePrefix = false) => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const sel = value.slice(s, e) || "text";
    const inserted = linePrefix ? sel.split("\n").map((l) => before + l).join("\n") : before + sel + after;
    const next = value.slice(0, s) + inserted + value.slice(e);
    set("body", next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + (linePrefix ? before.length : before.length), s + inserted.length - (linePrefix ? 0 : after.length));
    });
  };
  const close = async () => {
    if (dirty.current && !(await confirm({ title: "Discard changes?", description: "Your unsaved changes to this review will be lost.", confirmLabel: "Discard", danger: true }))) return;
    onClose();
  };
  const published = existing?.status === "published";
  const tb = "grid size-8 place-items-center rounded-md text-muted hover:bg-card hover:text-fg";
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && close()}
      title={existing ? "Edit review" : "Write a review"}
      description={game.name}
      size="lg"
      footer={
        <>
          {existing && (
            <Button variant="ghost" className="mr-auto text-red-400" onClick={async () => (await confirm({ title: "Delete this review?", description: "This can't be undone.", confirmLabel: "Delete", danger: true })) && del.mutate(undefined)}>
              Delete
            </Button>
          )}
          {published ? (
            <Button variant="ghost" onClick={() => unpublish.mutate(undefined)} loading={unpublish.isPending}>Unpublish</Button>
          ) : (
            <Button variant="ghost" onClick={() => save.mutate(false)} loading={save.isPending && save.variables === false}>Save draft</Button>
          )}
          <Button variant="primary" onClick={() => save.mutate(true)} loading={save.isPending && save.variables === true} disabled={f.body.trim().length < 20}>
            {published ? "Update review" : "Publish"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-line">
          <div className="flex items-center gap-0.5 border-b border-line px-1.5 py-1">
            <button type="button" className={tb} onClick={() => wrap("**")} aria-label="Bold"><Bold className="size-4" /></button>
            <button type="button" className={tb} onClick={() => wrap("*")} aria-label="Italic"><Italic className="size-4" /></button>
            <button type="button" className={tb} onClick={() => wrap("||")} aria-label="Spoiler"><EyeOff className="size-4" /></button>
            <button type="button" className={tb} onClick={() => wrap("> ", "", true)} aria-label="Quote"><Quote className="size-4" /></button>
            <button type="button" className={tb} onClick={() => wrap("- ", "", true)} aria-label="Bulleted list"><List className="size-4" /></button>
            <div className="ml-auto">
              <Segmented size="sm" value={preview ? "p" : "w"} onChange={(v) => setPreview(v === "p")} options={[{ value: "w", label: "Write" }, { value: "p", label: "Preview" }]} />
            </div>
          </div>
          {preview ? (
            <div className="min-h-48 p-3">{f.body.trim() ? <RichText text={f.body} /> : <p className="text-sm text-subtle">Nothing to preview.</p>}</div>
          ) : (
            <Textarea ref={ref} rows={10} maxLength={20000} value={f.body} onChange={(e) => set("body", e.target.value)} placeholder="What did you think? Wrap spoilers like ||this||." className="rounded-none border-0 bg-transparent focus:ring-0" aria-label="Review text" />
          )}
        </div>
        <div className="flex justify-between text-[11px] text-subtle">
          <span>{f.body.trim().length < 20 ? `${20 - f.body.trim().length} more characters to publish` : "Ready to publish"}</span>
          <span>{f.body.length.toLocaleString()} / 20,000</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Platform played on">
            <Select value={f.platformId ?? ""} onChange={(e) => set("platformId", e.target.value ? Number(e.target.value) : null)}>
              <option value="">Not specified</option>
              {platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Playtime at review (hours)">
            <Input type="number" min={0} step={0.5} value={f.playtimeHours ?? ""} onChange={(e) => set("playtimeHours", e.target.value === "" ? null : Number(e.target.value))} />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-[13px] font-medium">Would you recommend it?</div>
          <div className="flex gap-2">
            {[
              { v: true, label: "Recommended", icon: ThumbsUp },
              { v: false, label: "Not recommended", icon: ThumbsDown },
            ].map((o) => (
              <button key={String(o.v)} type="button" aria-pressed={f.recommended === o.v} onClick={() => set("recommended", f.recommended === o.v ? null : o.v)} className={cn("inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium", f.recommended === o.v ? (o.v ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-400" : "border-red-500/50 bg-red-500/10 text-red-400") : "border-line text-muted hover:text-fg")}>
                <o.icon className="size-4" /> {o.label}
              </button>
            ))}
          </div>
        </div>
        <Switch checked={f.hasSpoilers} onCheckedChange={(v) => set("hasSpoilers", v)} label="This review contains spoilers" description="Hides the whole review behind a warning until readers choose to show it." />
        <p className="text-xs text-subtle">Your score comes from your rating of this game. Reviews must follow the community guidelines in Help.</p>
      </div>
    </Dialog>
  );
}
