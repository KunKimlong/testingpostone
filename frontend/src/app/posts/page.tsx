"use client";

import { ListVideo, Search, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PostCard } from "@/components/PostCard";
import { Card, EmptyState, Notice, PageHeader, Skeleton, buttonClass, cx } from "@/components/ui";
import { api, isActive, type Post } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";

type Filter = "all" | "active" | "published" | "failed";

const FILTERS: { key: Filter; label: string; match: (post: Post) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "active", label: "In progress", match: (p) => p.targets.some((t) => isActive(t.status)) },
  { key: "published", label: "Published", match: (p) => p.targets.every((t) => t.status === "PUBLISHED") },
  { key: "failed", label: "Failed", match: (p) => p.targets.some((t) => t.status === "FAILED") },
];

export default function PostsPage() {
  const { data: posts, error, refresh } = usePolling(
    () => api.posts(200),
    (list) => (list?.some((p) => p.targets.some((t) => isActive(t.status))) ? 2000 : 15000),
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const needle = query.trim().toLowerCase();
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];
  const shown = posts?.filter(
    (p) =>
      active.match(p) &&
      (!needle || `${p.caption ?? ""} ${p.title ?? ""} ${p.originalFilename}`.toLowerCase().includes(needle)),
  );

  return (
    <>
      <PageHeader
        eyebrow="Library"
        title="Posts"
        description="Every upload and where it stands on each platform."
        action={
          <Link href="/upload" className={buttonClass("primary")}>
            <UploadCloud className="size-4" aria-hidden /> New upload
          </Link>
        }
      />
      {error ? (
        <div className="mb-6">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {posts && posts.length > 0 ? (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Filter posts" className="flex gap-1 rounded-xl border border-line bg-surface p-1 shadow-card">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cx(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
                  filter === f.key ? "bg-accent-soft text-ink" : "text-ink-2 hover:bg-wash hover:text-ink",
                )}
              >
                {f.label}
                <span className="text-xs font-normal text-muted tabular-nums">{posts.filter(f.match).length}</span>
              </button>
            ))}
          </div>
          <label className="relative min-w-48 flex-1 sm:max-w-xs">
            <span className="sr-only">Search posts</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search captions and file names"
              className="h-10 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-sm shadow-card placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </label>
        </div>
      ) : null}

      {!shown ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : posts?.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ListVideo className="size-6" />}
            title="No posts yet"
            description="Upload a video and it will appear here with its status on TikTok and Facebook."
            action={
              <Link href="/upload" className={buttonClass("primary")}>
                <UploadCloud className="size-4" aria-hidden /> Upload videos
              </Link>
            }
          />
        </Card>
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Search className="size-6" />}
            title="No posts match"
            description="Try a different filter or search term."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {shown.map((post) => (
            <PostCard key={post.id} post={post} onChanged={refresh} />
          ))}
        </div>
      )}
    </>
  );
}
