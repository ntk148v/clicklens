"use client";

import Link from "next/link";
import { useRunningQueries } from "@/lib/hooks/use-query-analytics";
import { Button } from "@/components/ui/button";

interface LiveQueriesProps {
  refreshInterval: number;
}

export function LiveQueries({ refreshInterval }: LiveQueriesProps) {
  const { data, isLoading, error, refetch } = useRunningQueries(refreshInterval, true);

  return (
    <section aria-labelledby="running-queries-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h2 id="running-queries-heading" className="text-lg font-semibold">Running queries</h2>
        <Link href="/queries/running" className="rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          View all running queries
        </Link>
      </div>
      {error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button>
        </div>
      ) : isLoading && !data ? (
        <p className="text-sm text-muted-foreground" role="status">Loading running queries…</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">No running queries.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr><th scope="col" className="px-4 py-3 font-medium">Query</th><th scope="col" className="px-4 py-3 font-medium">User</th><th scope="col" className="px-4 py-3 text-right font-medium">Elapsed</th></tr>
            </thead>
            <tbody>
              {data.slice(0, 5).map((query) => (
                <tr key={query.query_id} className="border-b border-border last:border-0">
                  <td className="max-w-md px-4 py-3"><span className="block truncate font-mono text-xs" title={query.query}>{query.query}</span></td>
                  <td className="whitespace-nowrap px-4 py-3">{query.user}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{query.elapsed.toFixed(1)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
