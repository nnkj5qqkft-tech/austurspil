"use client";

import * as React from "react";
import { Dialog as D, DropdownMenu as DM, Tooltip as T, Switch as S, Popover as P } from "radix-ui";
import { Loader2, X } from "lucide-react";
import Link from "next/link";
import { cn, initials } from "@/lib/utils";

/* ───────────── Button ───────────── */
type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type BtnSize = "sm" | "md" | "lg" | "icon" | "icon-sm";
const btnBase =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none rounded-lg";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-accent text-white hover:brightness-110 active:brightness-95 shadow-sm",
  secondary: "bg-card text-fg border border-line hover:bg-card-hover",
  outline: "border border-line text-fg hover:bg-card",
  ghost: "text-muted hover:text-fg hover:bg-card",
  danger: "bg-red-600 text-white hover:bg-red-500",
};
const btnSizes: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-4 text-sm",
  lg: "h-11 px-5 text-sm",
  icon: "h-9 w-9",
  "icon-sm": "h-8 w-8",
};
export function btn(variant: BtnVariant = "secondary", size: BtnSize = "md", className?: string) {
  return cn(btnBase, btnVariants[variant], btnSizes[size], className);
}

export const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize; loading?: boolean }>(
  ({ variant = "secondary", size = "md", loading, className, children, disabled, ...p }, ref) => (
    <button ref={ref} className={btn(variant, size, className)} disabled={disabled || loading} {...p}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

export function LinkButton({ href, variant = "secondary", size = "md", className, children, ...p }: React.ComponentProps<typeof Link> & { variant?: BtnVariant; size?: BtnSize }) {
  return (
    <Link href={href} className={btn(variant, size, className)} {...p}>
      {children}
    </Link>
  );
}

/* ───────────── Inputs ───────────── */
export const inputCls =
  "w-full rounded-lg border border-line bg-bg-2 px-3 text-sm text-fg placeholder:text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:opacity-60";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(inputCls, "h-9", className)} {...p} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(inputCls, "py-2 leading-relaxed", className)} {...p} />
));
Textarea.displayName = "Textarea";

export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(inputCls, "h-9 cursor-pointer appearance-none bg-[length:16px] bg-[right_8px_center] bg-no-repeat pr-8", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2371717a' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...p}>
      {children}
    </select>
  );
}

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: React.ReactNode; error?: string | null; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-fg">
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-red-400">{error}</p> : hint ? <p className="text-xs text-subtle">{hint}</p> : null}
    </div>
  );
}

export function Switch({ checked, onCheckedChange, label, description, disabled }: { checked: boolean; onCheckedChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = React.useId();
  return (
    <div className="flex items-center justify-between gap-6 py-2">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-sm text-fg">{label}</div>
        {description && <div className="text-xs text-subtle">{description}</div>}
      </label>
      <S.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="relative h-5 w-9 shrink-0 cursor-pointer rounded-full border border-line bg-bg-2 transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-50"
      >
        <S.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[17px]" />
      </S.Root>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "md", label }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode; title?: string }[]; size?: "sm" | "md"; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-bg-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md font-medium transition-colors",
            size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-[13px]",
            value === o.value ? "bg-card text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ───────────── Display ───────────── */
export function Badge({ children, className, tone = "default" }: { children: React.ReactNode; className?: string; tone?: "default" | "accent" | "success" | "warning" | "danger" }) {
  const tones = {
    default: "bg-bg-2 text-muted border-line",
    accent: "bg-accent-soft text-accent border-transparent",
    success: "bg-emerald-500/10 text-emerald-400 border-transparent",
    warning: "bg-amber-500/10 text-amber-400 border-transparent",
    danger: "bg-red-500/10 text-red-400 border-transparent",
  };
  return <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none", tones[tone], className)}>{children}</span>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-lg", className)} aria-hidden />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-subtle", className)} aria-label="Loading" />;
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-xl border border-line bg-card", className)} {...p}>
      {children}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon?: React.ComponentType<{ className?: string }>; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 grid size-11 place-items-center rounded-xl bg-card text-subtle">
          <Icon className="size-5" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  const code = (error as { code?: string })?.code;
  if (code === "RAWG_KEY_MISSING") return <MissingKeyNotice />;
  return (
    <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-sm text-red-300">
      <div className="flex items-center justify-between gap-3">
        <span>{msg}</span>
        {retry && (
          <Button size="sm" variant="ghost" onClick={retry}>
            Try again
          </Button>
        )}
      </div>
    </div>
  );
}

export function MissingKeyNotice() {
  return (
    <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm">
      <div className="font-medium text-amber-300">Game data isn&apos;t connected yet</div>
      <p className="mt-1 text-muted">
        Krillion gets games, artwork and release dates from RAWG. Get a free key at{" "}
        <a className="text-fg underline underline-offset-2" href="https://rawg.io/apidocs" target="_blank" rel="noreferrer">
          rawg.io/apidocs
        </a>
        , add <code className="rounded bg-bg-2 px-1 py-0.5 text-xs">RAWG_API_KEY=…</code> to <code className="rounded bg-bg-2 px-1 py-0.5 text-xs">.env.local</code>, and restart the server.
      </p>
    </div>
  );
}

export function Avatar({ user, size = 32, className }: { user: { displayName?: string; username: string; avatarUrl?: string | null }; size?: number; className?: string }) {
  const name = user.displayName || user.username;
  return user.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={user.avatarUrl} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent/70 to-accent/30 font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}

export function SectionHeader({ title, href, description, action }: { title: string; href?: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-fg">{href ? <Link href={href} className="hover:text-accent">{title}</Link> : title}</h2>
        {description && <p className="mt-0.5 truncate text-xs text-subtle">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {action}
        {href && (
          <Link href={href} className="text-xs font-medium text-muted hover:text-fg">
            See all
          </Link>
        )}
      </div>
    </div>
  );
}

export function PageHeader({ title, description, actions, children }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg md:text-2xl">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

/* ───────────── Overlays ───────────── */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const w = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" }[size];
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[var(--overlay)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in" />
        <D.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-line bg-bg-2 shadow-2xl focus:outline-none",
            w,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <D.Title className="text-[15px] font-semibold text-fg">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-[13px] text-muted">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
            </div>
            <D.Close className={btn("ghost", "icon-sm", "-mr-2 -mt-1")} aria-label="Close">
              <X className="size-4" />
            </D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Imperative confirm dialog: const confirm = useConfirm(); if (await confirm({...})) ... */
type ConfirmOpts = { title: string; description?: React.ReactNode; confirmLabel?: string; danger?: boolean };
const ConfirmCtx = React.createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = React.useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Dialog
        open={Boolean(state)}
        onOpenChange={(o) => !o && close(false)}
        title={state?.title ?? ""}
        description={state?.description}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button variant={state?.danger ? "danger" : "primary"} onClick={() => close(true)} autoFocus>
              {state?.confirmLabel ?? "Confirm"}
            </Button>
          </>
        }
      />
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => React.useContext(ConfirmCtx);

export const Menu = DM.Root;
export const MenuTrigger = DM.Trigger;
export function MenuContent({ children, align = "end", className, ...p }: React.ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content
        align={align}
        sideOffset={6}
        collisionPadding={8}
        className={cn("z-50 min-w-48 max-h-[70dvh] overflow-y-auto rounded-xl border border-line bg-bg-2 p-1 shadow-xl", className)}
        {...p}
      >
        {children}
      </DM.Content>
    </DM.Portal>
  );
}
export const menuItemCls =
  "flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-fg outline-none data-[highlighted]:bg-card data-[disabled]:pointer-events-none data-[disabled]:opacity-40";
export function MenuItem({ className, ...p }: React.ComponentProps<typeof DM.Item>) {
  return <DM.Item className={cn(menuItemCls, className)} {...p} />;
}
export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <DM.Label className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wider text-subtle">{children}</DM.Label>;
}
export const MenuSeparator = () => <DM.Separator className="my-1 h-px bg-line" />;
export const MenuSub = DM.Sub;
export function MenuSubTrigger({ className, ...p }: React.ComponentProps<typeof DM.SubTrigger>) {
  return <DM.SubTrigger className={cn(menuItemCls, className)} {...p} />;
}
export function MenuSubContent({ className, ...p }: React.ComponentProps<typeof DM.SubContent>) {
  return (
    <DM.Portal>
      <DM.SubContent sideOffset={4} className={cn("z-50 min-w-44 rounded-xl border border-line bg-bg-2 p-1 shadow-xl", className)} {...p} />
    </DM.Portal>
  );
}
export const MenuCheckbox = ({ className, ...p }: React.ComponentProps<typeof DM.CheckboxItem>) => <DM.CheckboxItem className={cn(menuItemCls, className)} {...p} />;
export const MenuItemIndicator = DM.ItemIndicator;

export function Tip({ content, children, side = "top" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  if (!content) return <>{children}</>;
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={6} className="z-[60] max-w-64 rounded-md border border-line bg-bg-2 px-2 py-1 text-xs text-fg shadow-lg">
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
export const TipProvider = T.Provider;

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export function PopoverContent({ className, align = "end", ...p }: React.ComponentProps<typeof P.Content>) {
  return (
    <P.Portal>
      <P.Content align={align} sideOffset={6} collisionPadding={8} className={cn("z-50 rounded-xl border border-line bg-bg-2 shadow-xl focus:outline-none", className)} {...p} />
    </P.Portal>
  );
}

/* ───────────── Tabs (URL-friendly, animated underline) ───────────── */
export function Tabs<T extends string>({ value, onChange, tabs, className }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: React.ReactNode; count?: number }[]; className?: string }) {
  return (
    <div role="tablist" className={cn("no-scrollbar flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "relative -mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors",
            value === t.value ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded bg-bg-2 px-1.5 text-[11px] text-subtle">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ───────────── Rating input (1–10, half steps) ───────────── */
export function RatingInput({ value, onChange, size = "md", label = "Rating" }: { value: number | null; onChange: (v: number | null) => void; size?: "sm" | "md"; label?: string }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  const h = size === "sm" ? "h-6" : "h-8";
  return (
    <div className="flex items-center gap-3">
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={10}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value ? `${value} out of 10` : "Not rated"}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(Math.min(10, (value ?? 0) + 0.5) || 1);
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(Math.max(1, (value ?? 1) - 0.5));
          if (e.key === "Backspace" || e.key === "Delete") onChange(null);
        }}
        className="flex rounded-md focus-visible:outline-2"
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: 10 }, (_, i) => {
          const n = i + 1;
          const fill = shown >= n ? 1 : shown >= n - 0.5 ? 0.5 : 0;
          return (
            <div key={n} className={cn("relative w-5 cursor-pointer sm:w-6", h)}>
              <div className="absolute inset-y-1 left-0.5 right-0.5 rounded-sm bg-line" />
              <div className="absolute inset-y-1 left-0.5 rounded-sm bg-accent transition-[width]" style={{ width: fill === 1 ? "calc(100% - 4px)" : fill === 0.5 ? "calc(50% - 2px)" : 0 }} />
              <button type="button" tabIndex={-1} aria-hidden className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(n - 0.5)} onClick={() => onChange(n - 0.5 < 1 ? 1 : n - 0.5)} />
              <button type="button" tabIndex={-1} aria-hidden className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} />
            </div>
          );
        })}
      </div>
      <span className="w-10 text-sm font-semibold tabular-nums text-fg">{shown ? shown.toFixed(1).replace(/\.0$/, "") : "–"}</span>
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-line", className)} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-700 ease-out" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line bg-bg-2 px-1.5 py-0.5 font-sans text-[10px] font-medium text-subtle">{children}</kbd>;
}
