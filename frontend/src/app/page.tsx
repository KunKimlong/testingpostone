"use client";

import { ArrowRight, CheckCircle2, Film, ListVideo, Loader2, UploadCloud, XCircle, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { PostCard } from "@/components/PostCard";
import { PublishedChart } from "@/components/PublishedChart";
import { Card, EmptyState, Notice, PlatformTile, Skeleton, buttonClass, cx } from "@/components/ui";
import { api, isActive, platformName, type Account, type Platform } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { usePolling } from "@/lib/usePolling";

function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  iconClass,
}: {
  label: string;
  value: number | undefined;
  hint: string;
  icon: LucideIcon;
  iconClass: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-2">{label}</p>
        <span className={cx("inline-flex size-9 items-center justify-center rounded-xl", iconClass)}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
      </div>
      {value === undefined ? (
        <Skeleton className="mt-2 h-9 w-14" />
      ) : (
        <p className="mt-1 text-[34px] leading-tight font-semibold tracking-tight">{formatCount(value)}</p>
      )}
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </Card>
  );
}

function Destinations({ accounts }: { accounts: Account[] | undefined }) {
  const platforms: Platform[] = ["TIKTOK", "FACEBOOK"];
  return (
    <Card className="flex flex-col p-5">
      <h2 className="text-sm font-semibold">Destinations</h2>
      <p className="mt-0.5 mb-4 text-xs text-ink-2">Where your uploads are published</p>
      <ul className="flex-1 space-y-2.5">
        {platforms.map((platform) => {
          const connected = accounts?.filter((a) => a.platform === platform) ?? [];
          return (
            <li key={platform} className="flex items-center gap-3 rounded-xl bg-surface-2 p-3">
              <PlatformTile platform={platform} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{platformName(platform)}</p>
                <p className="truncate text-xs text-ink-2">
                  {!accounts
                    ? "Loading…"
                    : connected.length === 0
                      ? "Not connected"
                      : connected.map((a) => a.displayName).join(", ")}
                </p>
              </div>
              {accounts && connected.length === 0 ? (
                <Link href="/accounts" className="text-sm font-medium text-accent hover:underline">
                  Connect
                </Link>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Link href="/accounts" className={buttonClass("secondary", "mt-4 w-full")}>
        Manage accounts
      </Link>
    </Card>
  );
}

export default function OverviewPage() {
  const { data, error, refresh } = usePolling(
    async () => {
      const [stats, posts, accounts] = await Promise.all([api.stats(), api.posts(5), api.accounts()]);
      return { stats, posts, accounts };
    },
    (d) => (d?.posts.some((p) => p.targets.some((t) => isActive(t.status))) ? 2000 : 15000),
  );
  const stats = data?.stats;

  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-hero px-6 py-8 text-white shadow-[0_24px_48px_-24px_rgba(109,74,255,0.7)] sm:px-9 sm:py-10">
        <div className="relative z-10 max-w-xl">
          <p className="text-xs font-semibold tracking-wider text-white/80 uppercase">Publishing hub</p>
          <h1 className="mt-2 text-3xl leading-tight font-semibold tracking-tight sm:text-[40px]">
            Upload once. Publish everywhere.
          </h1>
          <p className="mt-3 text-[15px] text-white/85">
            Drop your videos here and they go out to TikTok and Facebook together, with live status for each.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/upload" className={buttonClass("onHero", undefined, "lg")}>
              <UploadCloud className="size-[18px]" aria-hidden /> Upload videos
            </Link>
            <Link
              href="/posts"
              className="inline-flex h-12 items-center gap-2 rounded-xl px-5 text-[15px] font-medium text-white ring-1 ring-white/40 transition-colors hover:bg-white/10"
            >
              View posts <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="pointer-events-none absolute -top-10 right-8 hidden gap-4 opacity-95 xl:flex" aria-hidden>
          <div className="mt-24 flex h-44 w-28 rotate-[-8deg] items-center justify-center rounded-3xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <PlatformTile platform="TIKTOK" size="lg" />
          </div>
          <div className="mt-10 flex h-52 w-32 rotate-[6deg] items-center justify-center rounded-3xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
            <Film className="size-9 text-white" />
          </div>
          <div className="mt-28 flex h-44 w-28 rotate-[10deg] items-center justify-center rounded-3xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <PlatformTile platform="FACEBOOK" size="lg" />
          </div>
        </div>
      </section>

      {error ? (
        <div className="mb-6">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Videos uploaded" value={stats?.posts} hint="All time" icon={Film} iconClass="bg-accent-soft text-accent" />
        <StatTile
          label="Published"
          value={stats?.published}
          hint="Deliveries that went live"
          icon={CheckCircle2}
          iconClass="bg-good-soft text-good"
        />
        <StatTile
          label="In progress"
          value={stats?.inProgress}
          hint="Uploading or processing"
          icon={Loader2}
          iconClass="bg-accent-soft text-accent"
        />
        <StatTile
          label="Failed"
          value={stats?.failed}
          hint="Can be retried from Posts"
          icon={XCircle}
          iconClass="bg-critical-soft text-critical"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Published per day</h2>
          <p className="mt-0.5 mb-4 text-xs text-ink-2">Last 14 days, by platform</p>
          {stats ? <PublishedChart daily={stats.daily} /> : <Skeleton className="h-52 w-full" />}
        </Card>
        <Destinations accounts={data?.accounts} />
      </div>

      <div className="mt-9 mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Recent posts</h2>
        <Link href="/posts" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
          View all <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {!data ? (
        <Skeleton className="h-40 w-full" />
      ) : data.posts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListVideo className="size-6" />}
            title="Nothing uploaded yet"
            description="Your uploads and their status on each platform will show up here."
            action={
              <Link href="/upload" className={buttonClass("primary")}>
                <UploadCloud className="size-4" aria-hidden /> Upload videos
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {data.posts.map((post) => (
            <PostCard key={post.id} post={post} onChanged={refresh} />
          ))}
        </div>
      )}
    </>
  );
}
