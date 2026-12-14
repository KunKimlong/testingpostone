"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { Button, Card, Notice, PageHeader, PlatformTile, Skeleton, buttonClass } from "@/components/ui";
import { api, connectUrl, platformName, type Account, type AppConfig, type Platform } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { usePolling } from "@/lib/usePolling";

const PLATFORMS: { platform: Platform; blurb: string; noun: string }[] = [
  { platform: "TIKTOK", blurb: "Post videos straight to your TikTok profile.", noun: "account" },
  { platform: "FACEBOOK", blurb: "Post videos to the Facebook Pages you manage.", noun: "Page" },
];

interface Flash {
  tone: "success" | "error";
  text: string;
}

/** Reads the ?connected= / ?error= result the backend redirects back with, then cleans the URL. */
function readFlash(): Flash | null {
  const params = new URLSearchParams(window.location.search);
  const connected = params.get("connected");
  const error = params.get("error");
  if (!connected && !error) return null;
  window.history.replaceState(null, "", window.location.pathname);
  if (connected) {
    return { tone: "success", text: `${connected === "tiktok" ? "TikTok" : "Facebook"} connected.` };
  }
  if (error?.endsWith("_not_configured")) {
    const name = error.startsWith("tiktok") ? "TikTok" : "Facebook";
    return { tone: "error", text: `${name} app credentials are missing. Add them to backend/.env and restart the backend.` };
  }
  return { tone: "error", text: params.get("message") ?? "Could not connect the account." };
}

function AccountRow({ account, onChanged }: { account: Account; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disconnect = async () => {
    setBusy(true);
    try {
      await api.disconnect(account.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not disconnect");
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      {account.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote avatar from the platform CDN
        <img src={account.avatarUrl} alt="" className="size-10 rounded-full object-cover ring-1 ring-line" />
      ) : (
        <span className="inline-flex size-10 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
          {account.displayName.charAt(0).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {account.displayName}
          {account.demo ? <span className="ml-2 text-xs font-normal text-muted">simulated</span> : null}
        </p>
        <p className="text-xs text-ink-2">Connected {formatDateTime(account.connectedAt)}</p>
        {error ? <p className="text-xs text-ink-2">{error}</p> : null}
      </div>
      {confirming ? (
        <>
          <Button variant="danger" size="sm" onClick={disconnect} disabled={busy}>
            Disconnect
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
            Cancel
          </Button>
        </>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Disconnect
        </Button>
      )}
    </li>
  );
}

export default function AccountsPage() {
  const [flash, setFlash] = useState<Flash | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const { data: accounts, error, refresh } = usePolling(api.accounts, () => 30000);

  useEffect(() => {
    // The URL is only readable after mount. Keep an earlier result: the query string is cleaned once read.
    const result = readFlash();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (result) setFlash(result);
    api.config().then(setConfig).catch(() => {});
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="Connections"
        title="Accounts"
        description="Connect the TikTok accounts and Facebook Pages you want to publish to."
      />
      <div className="mb-6 space-y-3">
        {flash ? <Notice tone={flash.tone}>{flash.text}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {config?.demoMode ? (
          <Notice tone="info">
            Demo mode is on: connecting creates a simulated account and uploads are not sent to TikTok or Facebook. Set{" "}
            <code className="font-mono text-xs">APP_DEMO_MODE=false</code> in backend/.env to go live.
          </Notice>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {PLATFORMS.map(({ platform, blurb, noun }) => {
          const connected = accounts?.filter((a) => a.platform === platform) ?? [];
          const configured = platform === "TIKTOK" ? config?.tiktokConfigured : config?.facebookConfigured;
          const redirectUri = platform === "TIKTOK" ? config?.tiktokRedirectUri : config?.facebookRedirectUri;
          const needsSetup = config !== null && !config.demoMode && !configured;
          return (
            <Card key={platform} className="p-6">
              <div className="flex flex-wrap items-center gap-4">
                <PlatformTile platform={platform} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold">{platformName(platform)}</h2>
                  <p className="mt-0.5 text-sm text-ink-2">{blurb}</p>
                </div>
                <a
                  href={needsSetup ? undefined : connectUrl(platform)}
                  aria-disabled={needsSetup}
                  className={buttonClass(
                    connected.length ? "secondary" : "primary",
                    needsSetup ? "pointer-events-none opacity-50" : undefined,
                  )}
                >
                  <Plus className="size-4" aria-hidden />
                  {connected.length ? `Add ${noun}` : "Connect"}
                </a>
              </div>

              {needsSetup ? (
                <div className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink-2">
                  <p className="font-medium text-ink">Setup needed</p>
                  <p className="mt-1">
                    Add your {platformName(platform)} app credentials to <code className="font-mono text-xs">backend/.env</code>,
                    register this redirect URI in the developer console, then restart the backend:
                  </p>
                  <code className="mt-2 block font-mono text-xs break-all text-ink">{redirectUri}</code>
                </div>
              ) : null}

              <div className="mt-5 border-t border-line">
                {!accounts ? (
                  <Skeleton className="mt-3 h-10 w-full" />
                ) : connected.length === 0 ? (
                  <p className="pt-4 text-sm text-muted">No {noun}s connected.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {connected.map((account) => (
                      <AccountRow key={account.id} account={account} onChanged={refresh} />
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
