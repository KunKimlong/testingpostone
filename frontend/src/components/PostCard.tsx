"use client";

import { ExternalLink, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";

import { api, isActive, platformName, videoUrl, type Post, type Target } from "@/lib/api";
import { formatBytes, formatDateTime, privacyLabel } from "@/lib/format";
import { VideoThumb } from "./VideoThumb";
import { Button, Card, PlatformTile, ProgressBar, StatusBadge } from "./ui";

function TargetRow({ post, target, onChanged }: { post: Post; target: Target; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const retry = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.retry(post.id, target.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Retry failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl bg-surface-2 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PlatformTile platform={target.platform} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{target.accountName}</p>
          <p className="text-xs text-ink-2">
            {platformName(target.platform)}
            {target.privacyLevel ? ` · ${privacyLabel(target.privacyLevel)}` : ""}
          </p>
        </div>
        {target.permalink ? (
          <a
            href={target.permalink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
          >
            View <ExternalLink className="size-3.5" aria-hidden />
          </a>
        ) : null}
        {target.status === "FAILED" && target.accountId !== null ? (
          <Button size="sm" onClick={retry} disabled={busy}>
            <RotateCcw className="size-3.5" aria-hidden /> Retry
          </Button>
        ) : null}
        <StatusBadge status={target.status} progress={target.progress} />
      </div>
      {target.status === "UPLOADING" ? (
        <div className="mt-2.5">
          <ProgressBar value={target.progress} />
        </div>
      ) : null}
      {target.status === "PROCESSING" ? (
        <div className="mt-2.5">
          <ProgressBar value={0} indeterminate />
        </div>
      ) : null}
      {target.status === "FAILED" && target.errorMessage ? (
        <p className="mt-2 text-xs break-words text-ink-2">{target.errorMessage}</p>
      ) : null}
      {error ? <p className="mt-2 text-xs text-ink-2">{error}</p> : null}
    </li>
  );
}

export function PostCard({ post, onChanged }: { post: Post; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publishing = post.targets.some((t) => isActive(t.status));
  const heading = post.caption || post.title || post.originalFilename;

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.deletePost(post.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <Card className="p-4 transition-shadow sm:p-5">
      <div className="flex gap-4">
        <VideoThumb src={videoUrl(post.id)} label={post.originalFilename} className="h-28 w-20 sm:h-32 sm:w-24" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[15px] leading-snug font-medium break-words">{heading}</p>
              <p className="mt-1 truncate text-xs text-ink-2">
                {post.originalFilename} · {formatBytes(post.fileSize)} · {formatDateTime(post.createdAt)}
              </p>
            </div>
            {confirming ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="danger" size="sm" onClick={remove} disabled={busy}>
                  Delete
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setConfirming(true)}
                disabled={publishing}
                title={publishing ? "Wait until publishing finishes" : "Remove from the dashboard"}
                aria-label="Remove post from the dashboard"
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            )}
          </div>
          {confirming ? (
            <p className="mt-2 text-xs text-ink-2">
              This removes the post and its video file from the dashboard. Anything already published stays on TikTok
              and Facebook.
            </p>
          ) : null}
          {error ? <p className="mt-2 text-xs text-ink-2">{error}</p> : null}
          <ul className="mt-3 space-y-2">
            {post.targets.map((target) => (
              <TargetRow key={target.id} post={post} target={target} onChanged={onChanged} />
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
