"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:3100";

export type MatchJobStatus =
  | "QUEUED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED";

export type MatchJob = {
  id: string;
  status: MatchJobStatus;
  trackId: string;
  artistId: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  result: any | null;
  createdAt: string;
  updatedAt: string;
};

export function useMatchJob(
  jobId: string | null,
  opts?: {
    intervalMs?: number;
    timeoutMs?: number;
  }
) {
  const { getToken, isLoaded, isSignedIn } = useAuth();

  const intervalMs = opts?.intervalMs ?? 1200;
  const timeoutMs = opts?.timeoutMs ?? 60_000;

  const [job, setJob] = useState<MatchJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setJob(null);
    setLoading(false);
    setError(null);

    if (!jobId || !isLoaded) return;

    if (!isSignedIn) {
      setError("Please sign in to view your matching results.");
      return;
    }

    const startedAt = Date.now();

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const controller = new AbortController();

    async function tick() {
      if (cancelled) return;

      if (Date.now() - startedAt > timeoutMs) {
        setError(
          "Matching is taking longer than expected. Please refresh to check your results."
        );
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const token = await getToken();

        if (cancelled) return;

        if (!token) {
          throw new Error(
            "Your session has expired. Please sign in again."
          );
        }

        const res = await fetch(
          `${API}/match-jobs/${encodeURIComponent(jobId!)}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await res.json().catch(() => null);

        if (cancelled) return;

        if (!res.ok) {
          throw new Error(
            data?.message ||
            data?.error ||
            `Unable to retrieve matching results (HTTP ${res.status}).`
          );
        }

        const nextJob = (data?.job ?? null) as MatchJob | null;

        if (!nextJob) {
          throw new Error("No matching job was returned.");
        }

        setJob(nextJob);

        if (
          nextJob.status === "SUCCEEDED" ||
          nextJob.status === "FAILED"
        ) {
          setLoading(false);
          return;
        }

        timer = setTimeout(tick, intervalMs);
      } catch (e: any) {
        if (cancelled) return;

        setError(e?.message ?? "Failed to fetch matching results.");
        setLoading(false);
      }
    }

    void tick();

    return () => {
      cancelled = true;
      controller.abort();

      if (timer) clearTimeout(timer);
    };
  }, [
    jobId,
    intervalMs,
    timeoutMs,
    getToken,
    isLoaded,
    isSignedIn,
  ]);

  return { job, loading, error };
}
