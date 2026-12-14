import { AlertTriangle, CheckCircle2, CircleDashed, Info, Loader2, XCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import type { Platform, TargetStatus } from "@/lib/api";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("rounded-2xl border border-line bg-surface shadow-card", className)} {...props} />;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="mb-1 text-xs font-semibold tracking-wider text-accent uppercase">{eyebrow}</p> : null}
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight">{title}</h1>
        <p className="mt-1.5 text-sm text-ink-2">{description}</p>
      </div>
      {action}
    </header>
  );
}

const BUTTON_STYLES = {
  primary:
    "bg-brand text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,0.6)] hover:brightness-110 active:brightness-95",
  secondary: "border border-line bg-surface text-ink shadow-card hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-wash hover:text-ink",
  danger: "text-critical hover:bg-critical-soft",
  onHero: "bg-white text-[#3a1fb8] hover:bg-white/90",
};

const BUTTON_SIZES = {
  md: "h-10 gap-2 px-4 text-sm",
  sm: "h-8 gap-1.5 px-2.5 text-sm",
  lg: "h-12 gap-2 px-5 text-[15px]",
  icon: "size-8",
};

export function buttonClass(
  variant: keyof typeof BUTTON_STYLES = "secondary",
  className?: string,
  size: keyof typeof BUTTON_SIZES = "md",
) {
  return cx(
    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl font-medium transition-[background-color,filter,box-shadow,color] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none",
    BUTTON_SIZES[size],
    BUTTON_STYLES[variant],
    className,
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof BUTTON_STYLES; size?: keyof typeof BUTTON_SIZES }) {
  return <button type="button" className={buttonClass(variant, className, size)} {...props} />;
}

const NOTICE = {
  error: { icon: XCircle, color: "text-critical", bg: "bg-critical-soft" },
  success: { icon: CheckCircle2, color: "text-good", bg: "bg-good-soft" },
  warning: { icon: AlertTriangle, color: "text-warning", bg: "bg-wash" },
  info: { icon: Info, color: "text-accent", bg: "bg-accent-soft" },
};

export function Notice({ tone, children }: { tone: keyof typeof NOTICE; children: ReactNode }) {
  const { icon: Icon, color, bg } = NOTICE[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("flex items-start gap-2.5 rounded-2xl border border-line px-4 py-3 text-sm text-ink", bg)}
    >
      <Icon className={cx("mt-0.5 size-4 shrink-0", color)} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function PlatformIcon({ platform, className }: { platform: Platform; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cx("size-4", className)}>
      {platform === "FACEBOOK" ? (
        <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z" />
      ) : (
        <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
      )}
    </svg>
  );
}

const TILE_SIZES = { sm: "size-7 rounded-lg", md: "size-9 rounded-xl", lg: "size-12 rounded-2xl" };
const TILE_ICON = { sm: "size-3.5", md: "size-4", lg: "size-5" };

/** Platform mark on its brand colour; used wherever an account or destination is named. */
export function PlatformTile({ platform, size = "md" }: { platform: Platform; size?: keyof typeof TILE_SIZES }) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center justify-center text-white",
        TILE_SIZES[size],
        platform === "FACEBOOK" ? "bg-[#1877f2]" : "bg-black ring-1 ring-white/20",
      )}
    >
      <PlatformIcon platform={platform} className={TILE_ICON[size]} />
    </span>
  );
}

const STATUS: Record<TargetStatus, { label: string; icon: typeof Loader2; color: string; bg: string; spin?: boolean }> = {
  PENDING: { label: "Queued", icon: CircleDashed, color: "text-muted", bg: "bg-wash" },
  UPLOADING: { label: "Uploading", icon: Loader2, color: "text-accent", bg: "bg-accent-soft", spin: true },
  PROCESSING: { label: "Processing", icon: Loader2, color: "text-accent", bg: "bg-accent-soft", spin: true },
  PUBLISHED: { label: "Published", icon: CheckCircle2, color: "text-good", bg: "bg-good-soft" },
  FAILED: { label: "Failed", icon: XCircle, color: "text-critical", bg: "bg-critical-soft" },
};

/** Status is never colour alone: the icon carries the colour, the label stays in ink. */
export function StatusBadge({ status, progress }: { status: TargetStatus; progress?: number }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <span className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-ink", s.bg)}>
      <Icon className={cx("size-3.5", s.color, s.spin && "animate-spin")} aria-hidden />
      {s.label}
      {status === "UPLOADING" && progress !== undefined ? (
        <span className="font-normal text-ink-2 tabular-nums">{progress}%</span>
      ) : null}
    </span>
  );
}

export function ProgressBar({ value, indeterminate }: { value: number; indeterminate?: boolean }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(value)}
      className="h-1.5 w-full overflow-hidden rounded-full bg-accent-soft"
    >
      {indeterminate ? (
        <div className="h-full w-2/5 rounded-full bg-brand [animation:indeterminate_1.4s_ease-in-out_infinite]" />
      ) : (
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${value}%` }} />
      )}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 inline-flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">{icon}</span>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-ink-2">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-wash", className)} />;
}
