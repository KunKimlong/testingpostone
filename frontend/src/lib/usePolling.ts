"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface Polled<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

/**
 * Loads data on mount and re-loads it on an interval. `interval` may depend on the latest data,
 * so a page can poll quickly while uploads are running and slowly when idle.
 */
export function usePolling<T>(load: () => Promise<T>, interval: (data: T | undefined) => number): Polled<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loadRef = useRef(load);
  const intervalRef = useRef(interval);

  useEffect(() => {
    loadRef.current = load;
    intervalRef.current = interval;
  });

  const refresh = useCallback(async () => {
    try {
      const next = await loadRef.current();
      setData(next);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let latest: T | undefined;

    const tick = async () => {
      try {
        latest = await loadRef.current();
        if (cancelled) return;
        setData(latest);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        if (!cancelled) {
          setLoading(false);
          timer = setTimeout(tick, intervalRef.current(latest));
        }
      }
    };
    tick();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return { data, error, loading, refresh };
}
