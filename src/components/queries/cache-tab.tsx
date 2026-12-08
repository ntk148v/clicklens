"use client";

import { useState } from "react";
import { Loader2, Database, AlertCircle } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  SortableTableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useQueryCache } from "@/lib/hooks/use-query-analytics";
import { formatBytes } from "@/lib/hooks/use-monitoring";
import { TruncatedCell } from "@/components/shared/TruncatedCell";
import { formatDateTime } from "@/lib/utils";
import type { QueryCacheEntry } from "@/lib/hooks/use-query-analytics";

export function CacheTab() {
  const { data, isLoading, error } = useQueryCache();

  // Sorting state
  const [sortColumn, setSortColumn] = useState<string | undefined>(undefined);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(
    null
  );

  const sortedEntries = data?.entries
    ? [...data.entries].sort((a, b) => {
        if (!sortColumn || !sortDirection) return 0;

        const aValue = a[sortColumn as keyof QueryCacheEntry];
        const bValue = b[sortColumn as keyof QueryCacheEntry];

        if (aValue === bValue) return 0;
        if (aValue === null || aValue === undefined) return 1;
        if (bValue === null || bValue === undefined) return -1;

        const comparison = aValue < bValue ? -1 : 1;
        return sortDirection === "asc" ? comparison : -comparison;
      })
    : [];

  const updateSort = (column: string, direction: "asc" | "desc" | null) => {
    setSortColumn(column);
    setSortDirection(direction);
  };

  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64 text-destructive">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
        <Database className="h-12 w-12 mb-4 opacity-50" />
        <p>No cache data available</p>
      </div>
    );
  }

  if (!data.available) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
        <AlertCircle className="h-12 w-12 mb-4 opacity-50" />
        <p>Query Cache Not Available</p>
        <p className="text-sm mt-2 max-w-md text-center">
          Query cache is available in ClickHouse 23.4+. Make sure it&apos;s
          enabled in your server configuration.
        </p>
        <code className="text-xs bg-muted px-3 py-2 rounded font-mono mt-4">
          SET use_query_cache = 1
        </code>
      </div>
    );
  }

  if (data.entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
        <Database className="h-12 w-12 mb-4 opacity-50" />
        <p>Query cache is empty</p>
        <p className="text-sm mt-2">
          Run queries with{" "}
          <code className="text-primary">SETTINGS use_query_cache = 1</code> to
          populate
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-5 border-b border-border pb-6 md:grid-cols-3">
        <div>
          <dt className="text-sm text-muted-foreground">Cached Entries</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{data.summary.total_entries}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Total Size</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{formatBytes(data.summary.total_size)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Stale Entries</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums status-warning">{data.summary.stale_count}</dd>
        </div>
      </dl>

      {/* Cache Entries Table */}
      <TableWrapper>
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                className="min-w-[300px]"
                currentSort={sortColumn === "query" ? sortDirection : null}
                onSort={(dir) => updateSort("query", dir)}
              >
                Query
              </SortableTableHead>
              <SortableTableHead
                className="text-right ml-auto"
                currentSort={
                  sortColumn === "result_size" ? sortDirection : null
                }
                onSort={(dir) => updateSort("result_size", dir)}
              >
                Size
              </SortableTableHead>
              <SortableTableHead
                currentSort={sortColumn === "stale" ? sortDirection : null}
                onSort={(dir) => updateSort("stale", dir)}
              >
                Status
              </SortableTableHead>
              <SortableTableHead
                currentSort={sortColumn === "expires_at" ? sortDirection : null}
                onSort={(dir) => updateSort("expires_at", dir)}
              >
                Expires
              </SortableTableHead>
            </TableRow>
          </TableHeader>
          <TableBody isLoading={isLoading}>
            {sortedEntries.map((entry, idx) => (
              <TableRow key={entry.key_hash || idx}>
                <TableCell className="data-table-cell">
                  <TruncatedCell
                    value={entry.query}
                    maxWidth={400}
                    className="bg-muted px-2 py-1 rounded"
                  />
                </TableCell>
                <TableCell className="data-table-cell text-right">
                  {formatBytes(entry.result_size)}
                </TableCell>
                <TableCell className="data-table-cell">
                  <div className="flex gap-1">
                    {entry.stale === 1 && (
                      <Badge variant="secondary" className="text-xs">
                        Stale
                      </Badge>
                    )}
                    {entry.compressed === 1 && (
                      <Badge variant="outline" className="text-xs">
                        Compressed
                      </Badge>
                    )}
                    {entry.shared === 1 && (
                      <Badge variant="outline" className="text-xs">
                        Shared
                      </Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell className="data-table-cell text-muted-foreground">
                  {formatDateTime(entry.expires_at)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrapper>
    </div>
  );
}
