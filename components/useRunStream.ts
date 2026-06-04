"use client";

import { useEffect, useState } from "react";
import type { Run } from "@/lib/types";

export function useRunStream(runId: string) {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialRun() {
      const response = await fetch(`/api/runs/${runId}`, {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("Run not found");
      }

      const body = (await response.json()) as Run;
      if (!cancelled) {
        setRun(body);
      }
    }

    loadInitialRun().catch((loadError) => {
      if (!cancelled) {
        setError(loadError instanceof Error ? loadError.message : "Could not load run");
      }
    });

    const events = new EventSource(`/api/runs/${runId}/events`);

    events.addEventListener("snapshot", (event) => {
      const nextRun = JSON.parse((event as MessageEvent).data) as Run;
      setRun(nextRun);
    });

    events.addEventListener("error", () => {
      events.close();
    });

    return () => {
      cancelled = true;
      events.close();
    };
  }, [runId]);

  return {
    run,
    error
  };
}
