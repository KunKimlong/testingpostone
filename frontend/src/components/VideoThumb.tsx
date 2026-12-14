"use client";

import { Film, Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cx } from "./ui";

/**
 * Small poster for a video. The first frame is only requested once the tile scrolls into view,
 * so a long list of posts does not open a connection per row. Clicking opens a player.
 */
export function VideoThumb({ src, label, className }: { src: string; label: string; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Play ${label}`}
        className={cx(
          "group relative shrink-0 cursor-pointer overflow-hidden rounded-xl bg-surface-2 ring-1 ring-line",
          className,
        )}
      >
        <span className="absolute inset-0 flex items-center justify-center text-muted">
          <Film className="size-5" aria-hidden />
        </span>
        {visible ? (
          <video
            src={`${src}#t=0.1`}
            preload="metadata"
            muted
            playsInline
            tabIndex={-1}
            onLoadedData={() => setReady(true)}
            className={cx("absolute inset-0 size-full object-cover transition-opacity", ready ? "opacity-100" : "opacity-0")}
          />
        ) : null}
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
          <span className="inline-flex size-8 scale-90 items-center justify-center rounded-full bg-white/95 text-black opacity-0 shadow-lg transition group-hover:scale-100 group-hover:opacity-100 group-focus-visible:opacity-100">
            <Play className="ml-0.5 size-3.5 fill-current" aria-hidden />
          </span>
        </span>
      </button>
      {open ? <VideoLightbox src={src} label={label} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function VideoLightbox({ src, label, onClose }: { src: string; label: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
      className="fixed inset-0 z-50 flex animate-rise items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close player"
        className="absolute top-4 right-4 inline-flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X className="size-5" aria-hidden />
      </button>
      <video
        src={src}
        controls
        autoPlay
        playsInline
        onClick={(event) => event.stopPropagation()}
        className="max-h-[88vh] max-w-full rounded-2xl bg-black shadow-2xl"
      />
    </div>
  );
}
