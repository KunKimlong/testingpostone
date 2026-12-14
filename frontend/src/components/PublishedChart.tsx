"use client";

import { useState } from "react";

import type { DayStat } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { Button, cx } from "./ui";

// Fixed order: colour follows the platform, so a day with only one platform keeps its colour.
const SERIES = [
  { key: "facebook", label: "Facebook", color: "bg-series-facebook" },
  { key: "tiktok", label: "TikTok", color: "bg-series-tiktok" },
] as const;

const PLOT_HEIGHT = 176;

function Swatch({ color }: { color: string }) {
  return <span className={cx("inline-block size-2.5 rounded-[3px]", color)} aria-hidden />;
}

/** Stacked columns: videos published per day, split by platform. */
export function PublishedChart({ daily }: { daily: DayStat[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  const peak = Math.max(0, ...daily.map((d) => d.facebook + d.tiktok));
  const yMax = Math.max(4, Math.ceil(peak / 4) * 4);
  const ticks = [4, 3, 2, 1, 0].map((i) => (yMax / 4) * i);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex items-center gap-4 text-xs text-ink-2">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <Swatch color={s.color} />
              {s.label}
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" className="text-xs" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
          {asTable ? "Show chart" : "Show table"}
        </Button>
      </div>

      {asTable ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs text-ink-2">
              <tr className="border-b border-line">
                <th className="py-2 font-medium">Day</th>
                <th className="py-2 text-right font-medium">Facebook</th>
                <th className="py-2 text-right font-medium">TikTok</th>
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((d) => (
                <tr key={d.date} className="border-b border-line last:border-0">
                  <td className="py-1.5">{formatDay(d.date)}</td>
                  <td className="py-1.5 text-right">{d.facebook}</td>
                  <td className="py-1.5 text-right">{d.tiktok}</td>
                  <td className="py-1.5 text-right">{d.facebook + d.tiktok}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-2">
          <div
            className="relative w-6 shrink-0 text-right text-[11px] leading-none text-muted tabular-nums"
            style={{ height: PLOT_HEIGHT }}
            aria-hidden
          >
            {ticks.map((t, i) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / 4) * 100}%` }}>
                {t}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: PLOT_HEIGHT }}>
              {ticks.map((t, i) => (
                <div
                  key={t}
                  className={cx("absolute inset-x-0 border-t", t === 0 ? "border-axis" : "border-grid")}
                  style={{ top: `${(i / 4) * 100}%` }}
                  aria-hidden
                />
              ))}
              <div className="absolute inset-0 flex" onMouseLeave={() => setHovered(null)}>
                {daily.map((d, i) => {
                  const total = d.facebook + d.tiktok;
                  const present = SERIES.filter((s) => d[s.key] > 0);
                  const label = `${formatDay(d.date)}: ${d.facebook} on Facebook, ${d.tiktok} on TikTok`;
                  return (
                    <div
                      key={d.date}
                      tabIndex={0}
                      role="img"
                      aria-label={label}
                      onMouseEnter={() => setHovered(i)}
                      onFocus={() => setHovered(i)}
                      onBlur={() => setHovered(null)}
                      className={cx(
                        "relative flex min-w-0 flex-1 flex-col-reverse items-center rounded-t-md outline-offset-0",
                        hovered === i && "bg-wash",
                      )}
                    >
                      {present.map((s, idx) => (
                        <div
                          key={s.key}
                          className={cx("w-3/5 max-w-6", s.color, idx === present.length - 1 && "rounded-t")}
                          style={{
                            height: `${(d[s.key] / yMax) * 100}%`,
                            // 2px surface gap between stacked segments
                            marginTop: idx === present.length - 1 ? 0 : 2,
                          }}
                        />
                      ))}
                      {hovered === i ? (
                        <div
                          className={cx(
                            "pointer-events-none absolute bottom-full z-10 mb-1 w-40 rounded-lg border border-line bg-surface p-2.5 text-xs shadow-lg",
                            i < 3 ? "left-0" : i > daily.length - 4 ? "right-0" : "left-1/2 -translate-x-1/2",
                          )}
                        >
                          <p className="mb-1.5 font-medium text-ink">{formatDay(d.date)}</p>
                          {SERIES.map((s) => (
                            <p key={s.key} className="flex items-center justify-between gap-2 py-0.5 text-ink-2">
                              <span className="flex items-center gap-1.5">
                                <Swatch color={s.color} />
                                {s.label}
                              </span>
                              <span className="font-medium text-ink tabular-nums">{d[s.key]}</span>
                            </p>
                          ))}
                          <p className="mt-1 flex justify-between border-t border-line pt-1.5 text-ink-2">
                            Total <span className="font-medium text-ink tabular-nums">{total}</span>
                          </p>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="mt-2 flex text-[11px] text-muted" aria-hidden>
              {daily.map((d, i) => (
                <span key={d.date} className="min-w-0 flex-1 text-center whitespace-nowrap">
                  {(daily.length - 1 - i) % 3 === 0 ? formatDay(d.date) : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
