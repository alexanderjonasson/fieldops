import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const defaultTiming = {
  /** Longer than this, and the API is probably waking up (ADR-007, US-41). */
  slowAfterMs: 3000,
  /** Render's free service can take about a minute: keep trying a bit longer than that. */
  retries: 30,
  retryDelayMs: 3000,
};

const checkHealth = async ({ signal }: { signal: AbortSignal }) => {
  const response = await fetch("/api/health", { signal });
  // While Render wakes the service, the Vercel proxy can answer 502 or 504.
  if (!response.ok) throw new Error(`Health check answered ${response.status}`);
  return true;
};

/**
 * "Waking up the server…" when /api/health takes more than 3 s. The API sleeps on Render's
 * free plan after inactivity. Shown once per page load, on every page, public ones included.
 */
export function ServerWakingBanner({ timing = defaultTiming }: { timing?: typeof defaultTiming }) {
  const queryClient = useQueryClient();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: checkHealth,
    retry: timing.retries,
    retryDelay: timing.retryDelayMs,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!health.isPending) return;
    const timer = setTimeout(() => setSlow(true), timing.slowAfterMs);
    return () => clearTimeout(timer);
  }, [health.isPending, timing.slowAfterMs]);

  // Requests that failed while the server slept (a 504 from the proxy) are worth another go.
  const awake = slow && health.isSuccess;
  useEffect(() => {
    if (awake)
      void queryClient.refetchQueries({ predicate: (query) => query.state.status === "error" });
  }, [awake, queryClient]);

  const message = (() => {
    if (!slow || health.isSuccess) return null;
    // After "Try again", say it is waking again while the check runs.
    if (health.isError && !health.isFetching) {
      return (
        <>
          <span>The server is not responding.</span>
          <Button size="sm" variant="outline" onClick={() => void health.refetch()}>
            Try again
          </Button>
        </>
      );
    }
    return (
      <>
        <Loader2
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
        />
        <span>
          Waking up the server… It sleeps when nobody uses it, so this can take up to a minute.
        </span>
      </>
    );
  })();

  // The live region is always there, so screen readers announce the message when it appears.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      {message ? (
        <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg border bg-background px-4 py-3 text-sm shadow-lg">
          {message}
        </div>
      ) : null}
    </div>
  );
}
