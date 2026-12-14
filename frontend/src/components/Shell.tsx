"use client";

import { LayoutDashboard, ListVideo, Plus, Share2, UploadCloud, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { api, platformName, type Platform } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";
import { ThemeToggle } from "./ThemeToggle";
import { PlatformTile, buttonClass, cx } from "./ui";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/upload", label: "Upload", icon: UploadCloud },
  { href: "/posts", label: "Posts", icon: ListVideo },
  { href: "/accounts", label: "Accounts", icon: Users },
];

const PLATFORMS: Platform[] = ["TIKTOK", "FACEBOOK"];

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, error } = usePolling(
    async () => {
      const [config, accounts] = await Promise.all([api.config(), api.accounts()]);
      return { config, accounts };
    },
    () => 20000,
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="z-20 flex flex-col border-line bg-surface/80 backdrop-blur-xl md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-r">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:border-b-0 md:px-5 md:pt-6 md:pb-5">
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brand text-white shadow-[0_6px_16px_-6px_rgba(109,74,255,0.7)]">
              <Share2 className="size-[18px]" aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-tight">Neak IT</span>
              <span className="block text-xs text-muted">Publishing hub</span>
            </span>
          </Link>
          <div className="flex items-center gap-1 md:hidden">
            <ThemeToggle />
          </div>
        </div>

        <div className="hidden px-4 pb-4 md:block">
          <Link href="/upload" className={buttonClass("primary", "w-full")}>
            <Plus className="size-4" aria-hidden /> New upload
          </Link>
        </div>

        <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:px-3 md:py-0">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active ? "bg-accent-soft text-ink" : "text-ink-2 hover:bg-wash hover:text-ink",
                )}
              >
                {active ? (
                  <span className="absolute top-2.5 bottom-2.5 left-0 hidden w-[3px] rounded-full bg-brand md:block" aria-hidden />
                ) : null}
                <Icon className={cx("size-[18px]", active && "text-accent")} aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto hidden p-4 md:block">
          <div className="rounded-2xl border border-line bg-surface-2 p-3.5">
            <p className="mb-2.5 text-xs font-medium text-muted">Connected</p>
            <ul className="space-y-2">
              {PLATFORMS.map((platform) => {
                const count = data?.accounts.filter((a) => a.platform === platform).length;
                return (
                  <li key={platform} className="flex items-center gap-2.5 text-sm">
                    <PlatformTile platform={platform} size="sm" />
                    <span className="flex-1">{platformName(platform)}</span>
                    <span className="text-xs text-ink-2 tabular-nums">
                      {count === undefined ? "–" : count === 0 ? "None" : count}
                    </span>
                  </li>
                );
              })}
            </ul>
            {data?.config.demoMode ? (
              <p className="mt-3 rounded-lg bg-accent-soft px-2.5 py-1.5 text-xs text-ink">Demo mode: nothing is posted</p>
            ) : null}
          </div>
          <div className="mt-3 flex items-center justify-between pl-1">
            <span className="flex items-center gap-2 text-xs text-ink-2">
              <span
                className={cx("size-2 rounded-full", error ? "bg-critical" : data ? "bg-good" : "bg-muted")}
                aria-hidden
              />
              {error ? "Backend offline" : data ? "Backend online" : "Connecting…"}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10">
        <div className="mx-auto max-w-6xl animate-rise">{children}</div>
      </main>
    </div>
  );
}
