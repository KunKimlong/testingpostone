"use client";

import { Check, CheckCircle2, Film, Loader2, Plus, UploadCloud, X, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";

import { PostCard } from "@/components/PostCard";
import { Button, Card, Notice, PageHeader, PlatformTile, ProgressBar, Skeleton, buttonClass, cx } from "@/components/ui";
import {
  api,
  createPost,
  isActive,
  platformName,
  type Account,
  type CreatorInfo,
  type Post,
  type TargetRequest,
} from "@/lib/api";
import { formatBytes, privacyLabel } from "@/lib/format";
import { usePolling } from "@/lib/usePolling";

const CAPTION_LIMIT = 2200;
const TITLE_LIMIT = 255;

interface TikTokOptions {
  privacyLevel: string;
  disableComment: boolean;
  disableDuet: boolean;
  disableStitch: boolean;
}

const DEFAULT_OPTIONS: TikTokOptions = { privacyLevel: "", disableComment: false, disableDuet: false, disableStitch: false };

/** One selected video. `caption` overrides the shared caption when filled in. */
interface Item {
  id: string;
  file: File;
  caption: string;
}

type Progress =
  | { state: "waiting" }
  | { state: "uploading"; fraction: number }
  | { state: "done"; post: Post }
  | { state: "error"; message: string };

const inputClass =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-60";

const itemId = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

function Step({ number, title, hint, children }: { number: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white">
          {number}
        </span>
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {hint ? <p className="text-xs text-ink-2">{hint}</p> : null}
        </div>
      </div>
      {children}
    </Card>
  );
}

function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URL must be created and revoked with the file
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className="relative h-24 w-[4.5rem] shrink-0 overflow-hidden rounded-xl bg-surface-2 ring-1 ring-line">
      <span className="absolute inset-0 flex items-center justify-center text-muted">
        <Film className="size-5" aria-hidden />
      </span>
      {url ? (
        <video src={`${url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} className="absolute inset-0 size-full object-cover" />
      ) : null}
    </div>
  );
}

function Dropzone({ onFiles, compact, disabled }: { onFiles: (files: File[]) => void; compact: boolean; disabled: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState(0);

  const accept = (list: FileList | null) => {
    if (!list) return;
    const all = Array.from(list);
    const videos = all.filter((f) => f.type.startsWith("video/"));
    setRejected(all.length - videos.length);
    if (videos.length) onFiles(videos);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) accept(event.dataTransfer.files);
  };

  return (
    <div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cx(
          "flex w-full cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60",
          compact ? "gap-3 px-4 py-4" : "flex-col px-6 py-14",
          dragging ? "border-accent bg-accent-soft" : "border-axis hover:border-accent hover:bg-accent-soft",
        )}
      >
        {compact ? (
          <>
            <Plus className="size-4 text-accent" aria-hidden />
            <span className="text-sm font-medium">Add more videos</span>
          </>
        ) : (
          <>
            <span className="mb-4 inline-flex size-16 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_12px_24px_-10px_rgba(109,74,255,0.7)]">
              <UploadCloud className="size-7" aria-hidden />
            </span>
            <span className="text-base font-semibold">Drop your videos here</span>
            <span className="mt-1 text-sm text-ink-2">
              or <span className="font-medium text-accent">browse files</span> · select as many as you like
            </span>
            <span className="mt-3 text-xs text-muted">MP4, MOV or WebM · up to 4 GB each</span>
          </>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="video/mp4,video/quicktime,video/webm,video/*"
        className="hidden"
        onChange={(e) => {
          accept(e.target.files);
          e.target.value = "";
        }}
      />
      {rejected > 0 ? (
        <p className="mt-2 text-sm text-ink-2">
          {rejected === 1 ? "1 file was skipped because it is" : `${rejected} files were skipped because they are`} not a
          video.
        </p>
      ) : null}
    </div>
  );
}

function ItemRow({
  item,
  progress,
  editable,
  onCaption,
  onRemove,
}: {
  item: Item;
  progress: Progress | undefined;
  editable: boolean;
  onCaption: (caption: string) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex gap-3 rounded-2xl bg-surface-2 p-3">
      <FilePreview file={item.file} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{item.file.name}</p>
            <p className="text-xs text-ink-2">{formatBytes(item.file.size)}</p>
          </div>
          {editable ? (
            <Button variant="ghost" size="icon" onClick={onRemove} aria-label={`Remove ${item.file.name}`}>
              <X className="size-4" aria-hidden />
            </Button>
          ) : null}
        </div>
        {editable ? (
          <input
            className={cx(inputClass, "mt-2 py-2")}
            placeholder="Own caption for this video (optional)"
            maxLength={CAPTION_LIMIT}
            value={item.caption}
            onChange={(e) => onCaption(e.target.value)}
            aria-label={`Caption for ${item.file.name}`}
          />
        ) : (
          <div className="mt-3">
            {progress?.state === "uploading" ? (
              <>
                <div className="mb-1.5 flex justify-between text-xs text-ink-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin text-accent" aria-hidden /> Uploading
                  </span>
                  <span className="tabular-nums">{Math.round(progress.fraction * 100)}%</span>
                </div>
                <ProgressBar value={progress.fraction * 100} />
              </>
            ) : progress?.state === "done" ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                <CheckCircle2 className="size-3.5 text-good" aria-hidden /> Uploaded
              </p>
            ) : progress?.state === "error" ? (
              <p className="inline-flex items-start gap-1.5 text-xs text-ink-2">
                <XCircle className="mt-px size-3.5 shrink-0 text-critical" aria-hidden /> {progress.message}
              </p>
            ) : (
              <p className="text-xs text-muted">Waiting…</p>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cx("flex items-center gap-2 text-sm", disabled ? "text-muted" : "text-ink-2")}>
      <input
        type="checkbox"
        className="size-4 accent-(--accent)"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function TikTokSettings({
  info,
  error,
  options,
  onChange,
}: {
  info: CreatorInfo | undefined;
  error: string | undefined;
  options: TikTokOptions;
  onChange: (options: TikTokOptions) => void;
}) {
  if (error) return <p className="mt-3 text-sm text-ink-2">Could not load TikTok posting options: {error}</p>;
  if (!info) return <Skeleton className="mt-3 h-16 w-full" />;
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <label className="block text-sm">
        <span className="mb-1 block text-ink-2">Who can view these videos</span>
        <select
          className={inputClass}
          value={options.privacyLevel}
          onChange={(e) => onChange({ ...options, privacyLevel: e.target.value })}
        >
          <option value="" disabled>
            Choose…
          </option>
          {info.privacyLevelOptions.map((level) => (
            <option key={level} value={level}>
              {privacyLabel(level)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Toggle
          label="Allow comments"
          checked={!info.commentDisabled && !options.disableComment}
          disabled={info.commentDisabled}
          onChange={(v) => onChange({ ...options, disableComment: !v })}
        />
        <Toggle
          label="Allow Duet"
          checked={!info.duetDisabled && !options.disableDuet}
          disabled={info.duetDisabled}
          onChange={(v) => onChange({ ...options, disableDuet: !v })}
        />
        <Toggle
          label="Allow Stitch"
          checked={!info.stitchDisabled && !options.disableStitch}
          disabled={info.stitchDisabled}
          onChange={(v) => onChange({ ...options, disableStitch: !v })}
        />
      </div>
    </div>
  );
}

/** After the files are on the server: live status of every post that was created. */
function ResultsView({
  created,
  failed,
  onReset,
  onRetryFailed,
}: {
  created: Post[];
  failed: { item: Item; message: string }[];
  onReset: () => void;
  onRetryFailed: () => void;
}) {
  const { data } = usePolling(
    () => Promise.all(created.map((post) => api.post(post.id))),
    (posts) => (!posts || posts.some((p) => p.targets.some((t) => isActive(t.status))) ? 1500 : 15000),
  );
  const posts = data ?? created;
  const targets = posts.flatMap((p) => p.targets);
  const active = targets.some((t) => isActive(t.status));
  const failedDeliveries = targets.filter((t) => t.status === "FAILED").length;

  return (
    <div className="space-y-4">
      {posts.length > 0 ? (
        <Notice tone={active ? "info" : failedDeliveries ? "warning" : "success"}>
          {active
            ? `${posts.length === 1 ? "Your video is" : `${posts.length} videos are`} on the server and being sent to each platform. You can leave this page; publishing continues in the background.`
            : failedDeliveries
              ? `Finished, but ${failedDeliveries} of ${targets.length} deliveries failed. You can retry them below.`
              : `Published everywhere you selected${posts.length > 1 ? ` (${posts.length} videos)` : ""}.`}
        </Notice>
      ) : null}
      {failed.length > 0 ? (
        <Notice tone="error">
          <p className="font-medium">
            {failed.length === 1 ? "1 video could not be uploaded" : `${failed.length} videos could not be uploaded`}
          </p>
          <ul className="mt-1 space-y-0.5 text-ink-2">
            {failed.map(({ item, message }) => (
              <li key={item.id} className="break-words">
                {item.file.name}: {message}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {posts.map((post) => (
        <PostCard key={post.id} post={post} onChanged={() => {}} />
      ))}
      <div className="flex flex-wrap gap-3">
        {failed.length > 0 ? (
          <Button variant="primary" onClick={onRetryFailed}>
            Try the failed {failed.length === 1 ? "video" : "videos"} again
          </Button>
        ) : null}
        <Button variant={failed.length > 0 ? "secondary" : "primary"} onClick={onReset}>
          Upload more
        </Button>
        <Link href="/posts" className={buttonClass("secondary")}>
          View all posts
        </Link>
      </div>
    </div>
  );
}

export default function UploadPage() {
  const { data: accounts, error: accountsError } = usePolling(api.accounts, () => 60000);
  const [items, setItems] = useState<Item[]>([]);
  const [caption, setCaption] = useState("");
  const [title, setTitle] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [options, setOptions] = useState<Record<number, TikTokOptions>>({});
  const [creatorInfo, setCreatorInfo] = useState<Record<number, CreatorInfo>>({});
  const [creatorErrors, setCreatorErrors] = useState<Record<number, string>>({});
  const [phase, setPhase] = useState<"edit" | "uploading" | "done">("edit");
  const [progress, setProgress] = useState<Record<string, Progress>>({});

  const uploading = phase === "uploading";
  const selectedAccounts = (accounts ?? []).filter((a) => selected.includes(a.id));
  const hasFacebook = selectedAccounts.some((a) => a.platform === "FACEBOOK");
  const missingPrivacy = selectedAccounts.some((a) => a.platform === "TIKTOK" && !options[a.id]?.privacyLevel);
  const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);

  const addFiles = (files: File[]) =>
    setItems((current) => {
      const known = new Set(current.map((item) => item.id));
      const fresh = files
        .map((file) => ({ id: itemId(file), file, caption: "" }))
        .filter((item) => !known.has(item.id) && known.add(item.id));
      return [...current, ...fresh];
    });

  const toggleAccount = (account: Account) => {
    const adding = !selected.includes(account.id);
    setSelected((ids) => (adding ? [...ids, account.id] : ids.filter((id) => id !== account.id)));
    // TikTok requires asking, per post, which privacy levels and interactions this creator allows.
    if (adding && account.platform === "TIKTOK" && !creatorInfo[account.id]) {
      setCreatorErrors((all) => Object.fromEntries(Object.entries(all).filter(([id]) => Number(id) !== account.id)));
      api
        .creatorInfo(account.id)
        .then((info) => setCreatorInfo((all) => ({ ...all, [account.id]: info })))
        .catch((e: Error) => setCreatorErrors((all) => ({ ...all, [account.id]: e.message })));
    }
  };

  const problem =
    items.length === 0
      ? "Add at least one video."
      : selectedAccounts.length === 0
        ? "Select at least one destination."
        : missingPrivacy
          ? "Choose who can view the videos on TikTok."
          : null;

  /** Files go up one after another so a slow connection is not split across them. */
  const publish = async () => {
    if (problem) return;
    const targets: TargetRequest[] = selectedAccounts.map((a) =>
      a.platform === "TIKTOK" ? { accountId: a.id, ...(options[a.id] ?? DEFAULT_OPTIONS) } : { accountId: a.id },
    );
    setPhase("uploading");
    setProgress(Object.fromEntries(items.map((item) => [item.id, { state: "waiting" } as Progress])));
    for (const item of items) {
      const set = (value: Progress) => setProgress((all) => ({ ...all, [item.id]: value }));
      set({ state: "uploading", fraction: 0 });
      try {
        const post = await createPost(
          { file: item.file, title, caption: item.caption.trim() || caption, targets },
          (fraction) => set({ state: "uploading", fraction }),
        );
        set({ state: "done", post });
      } catch (e) {
        set({ state: "error", message: e instanceof Error ? e.message : "Upload failed" });
      }
    }
    setPhase("done");
  };

  const reset = () => {
    setItems([]);
    setCaption("");
    setTitle("");
    setProgress({});
    setPhase("edit");
  };

  const retryFailed = () => {
    setItems((current) => current.filter((item) => progress[item.id]?.state === "error"));
    setProgress({});
    setPhase("edit");
  };

  const header = (
    <PageHeader
      eyebrow="New upload"
      title="Upload videos"
      description="Add one video or a whole batch. Each one is published to every destination you pick."
    />
  );

  if (phase === "done") {
    const created: Post[] = [];
    const failed: { item: Item; message: string }[] = [];
    for (const item of items) {
      const p = progress[item.id];
      if (p?.state === "done") created.push(p.post);
      else if (p?.state === "error") failed.push({ item, message: p.message });
    }
    return (
      <>
        {header}
        <ResultsView created={created} failed={failed} onReset={reset} onRetryFailed={retryFailed} />
      </>
    );
  }

  const finished = items.filter((item) => {
    const state = progress[item.id]?.state;
    return state === "done" || state === "error";
  }).length;

  return (
    <>
      {header}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-6">
          <Step
            number={1}
            title="Videos"
            hint={
              items.length
                ? `${items.length} ${items.length === 1 ? "video" : "videos"} · ${formatBytes(totalBytes)}`
                : "Choose what to publish"
            }
          >
            {items.length > 0 ? (
              <ul className="mb-3 space-y-2.5">
                {items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    progress={progress[item.id]}
                    editable={!uploading}
                    onCaption={(value) =>
                      setItems((all) => all.map((i) => (i.id === item.id ? { ...i, caption: value } : i)))
                    }
                    onRemove={() => setItems((all) => all.filter((i) => i.id !== item.id))}
                  />
                ))}
              </ul>
            ) : null}
            {uploading ? null : <Dropzone onFiles={addFiles} compact={items.length > 0} disabled={uploading} />}
          </Step>

          <Step number={2} title="Details" hint={items.length > 1 ? "Applied to every video in this batch" : undefined}>
            <div className="space-y-5">
              <label className="block">
                <span className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium">Caption</span>
                  <span className="text-xs text-muted tabular-nums">
                    {caption.length.toLocaleString()} / {CAPTION_LIMIT.toLocaleString()}
                  </span>
                </span>
                <textarea
                  className={cx(inputClass, "min-h-28 resize-y")}
                  placeholder="Write a caption. Hashtags and mentions work on both platforms."
                  maxLength={CAPTION_LIMIT}
                  value={caption}
                  disabled={uploading}
                  onChange={(e) => setCaption(e.target.value)}
                />
                <span className="mt-1.5 block text-xs text-ink-2">
                  Used as the TikTok caption and the Facebook description
                  {items.length > 1 ? ", unless a video has its own caption above." : "."}
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm">
                  <span className="font-medium">Title</span> <span className="text-ink-2">· optional, Facebook only</span>
                </span>
                <input
                  className={inputClass}
                  placeholder="Video title shown on Facebook"
                  maxLength={TITLE_LIMIT}
                  value={title}
                  disabled={uploading || (selectedAccounts.length > 0 && !hasFacebook)}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            </div>
          </Step>
        </div>

        <div className="space-y-4 lg:sticky lg:top-10">
          <Step number={3} title="Publish to" hint="Pick one or more destinations">
            {accountsError ? <p className="text-sm text-ink-2">{accountsError}</p> : null}
            {!accounts && !accountsError ? <Skeleton className="h-24 w-full" /> : null}
            {accounts && accounts.length === 0 ? (
              <div className="text-sm text-ink-2">
                <p>No accounts are connected yet.</p>
                <Link href="/accounts" className={buttonClass("secondary", "mt-3")}>
                  Connect accounts
                </Link>
              </div>
            ) : null}
            <ul className="space-y-2.5">
              {accounts?.map((account) => {
                const on = selected.includes(account.id);
                return (
                  <li
                    key={account.id}
                    className={cx(
                      "rounded-2xl border p-3 transition-colors",
                      on ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2",
                    )}
                  >
                    <label className="flex cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        disabled={uploading}
                        onChange={() => toggleAccount(account)}
                      />
                      <PlatformTile platform={account.platform} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{account.displayName}</span>
                        <span className="block text-xs text-ink-2">{platformName(account.platform)}</span>
                      </span>
                      <span
                        aria-hidden
                        className={cx(
                          "inline-flex size-5 items-center justify-center rounded-md border peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent",
                          on ? "border-transparent bg-brand text-white" : "border-axis",
                        )}
                      >
                        {on ? <Check className="size-3.5" /> : null}
                      </span>
                    </label>
                    {on && account.platform === "TIKTOK" ? (
                      <TikTokSettings
                        info={creatorInfo[account.id]}
                        error={creatorErrors[account.id]}
                        options={options[account.id] ?? DEFAULT_OPTIONS}
                        onChange={(next) => setOptions((all) => ({ ...all, [account.id]: next }))}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Step>

          {uploading ? (
            <Card className="p-5">
              <div className="mb-2 flex justify-between text-sm">
                <span className="font-medium">
                  Uploading {Math.min(finished + 1, items.length)} of {items.length}
                </span>
                <span className="text-ink-2 tabular-nums">{Math.round((finished / items.length) * 100)}%</span>
              </div>
              <ProgressBar value={(finished / items.length) * 100} />
              <p className="mt-2 text-xs text-ink-2">Keep this tab open until every video has been uploaded.</p>
            </Card>
          ) : (
            <div>
              <Button variant="primary" size="lg" className="w-full" disabled={problem !== null} onClick={publish}>
                <UploadCloud className="size-[18px]" aria-hidden />
                {items.length > 1 ? `Publish ${items.length} videos` : "Publish"}
              </Button>
              <p className="mt-2 text-center text-xs text-ink-2">
                {problem ??
                  `${items.length} ${items.length === 1 ? "video" : "videos"} to ${selectedAccounts.length} ${
                    selectedAccounts.length === 1 ? "destination" : "destinations"
                  }`}
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
