"use client";

import { useState } from "react";
import {
  Loader2,
  TrendingUp,
  Clock,
  HardDrive,
} from "lucide-react";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  useQueryAnalytics,
  type ExpensiveQuery,
} from "@/lib/hooks/use-query-analytics";
import {
  formatDuration,
  formatBytes,
  formatNumber,
} from "@/lib/hooks/use-monitoring";
import { TruncatedCell } from "@/components/shared/TruncatedCell";
import { PaginationControls } from "@/components/monitoring";

const DEFAULT_PAGE_SIZE = 50;

import { formatDateTime } from "@/lib/utils";
import { useRouter } from "next/navigation";

export function AnalyticsTab() {
  const router = useRouter();
  const [metric, setMetric] = useState<"duration" | "memory" | "read_bytes">(
    "duration"
  );

  // Sorting state
  const [sortColumn, setSortColumn] = useState<string | undefined>("count");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(
    "desc"
  );

  // Pagination state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const { data, isLoading, error } = useQueryAnalytics(metric);

  const sortedQueries = data?.queries
    ? [...data.queries].sort((a, b) => {
        if (!sortColumn || !sortDirection) return 0;

        const aValue = a[sortColumn as keyof ExpensiveQuery];
        const bValue = b[sortColumn as keyof ExpensiveQuery];

        if (aValue === bValue) return 0;
        if (aValue === null || aValue === undefined) return 1;
        if (bValue === null || bValue === undefined) return -1;

        const comparison = aValue < bValue ? -1 : 1;
        return sortDirection === "asc" ? comparison : -comparison;
      })
    : [];

  const paginatedQueries = sortedQueries.slice(
    (page - 1) * pageSize,
    page * pageSize
  );
  const totalPages = Math.ceil(sortedQueries.length / pageSize);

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
        <Clock className="h-12 w-12 mb-4 opacity-50" />
        <p>No analytics data available</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <dl className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-5 border-b border-border pb-6 md:grid-cols-5">
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">Total Queries</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(data.summary.total_queries)}</dd>
          <dd className="mt-1 text-xs text-muted-foreground">Last 7 days</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">Total Duration</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{formatDuration(data.summary.total_duration_ms)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">Data Read</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{formatBytes(data.summary.total_read_bytes)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">Peak Memory</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums">{formatBytes(data.summary.total_memory)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">Failed</dt>
          <dd className="mt-2 text-2xl font-semibold tabular-nums status-critical">{formatNumber(data.summary.failed_queries)}</dd>
        </div>
      </dl>

      {/* Metric Tabs */}
      <Tabs
        value={metric}
        onValueChange={(v) => setMetric(v as typeof metric)}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <TabsList>
          <TabsTrigger value="duration">
            <Clock className="h-3 w-3 mr-1" />
            Slowest
          </TabsTrigger>
          <TabsTrigger value="memory">
            <HardDrive className="h-3 w-3 mr-1" />
            Most Memory
          </TabsTrigger>
          <TabsTrigger value="read_bytes">
            <TrendingUp className="h-3 w-3 mr-1" />
            Most Data Read
          </TabsTrigger>
        </TabsList>

        <div className="mt-4 flex-1 flex flex-col overflow-hidden">
          <div className="pb-4">
            <h3 className="font-semibold leading-none tracking-tight text-sm">
              Top Query Patterns (Last 7 Days)
            </h3>
          </div>
          <TableWrapper className="mt-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    className="min-w-[400px]"
                    currentSort={sortColumn === "query" ? sortDirection : null}
                    onSort={(dir) => updateSort("query", dir)}
                  >
                    Query Pattern
                  </SortableTableHead>
                  <SortableTableHead
                    className="min-w-[100px]"
                    currentSort={sortColumn === "user" ? sortDirection : null}
                    onSort={(dir) => updateSort("user", dir)}
                  >
                    User
                  </SortableTableHead>
                  <SortableTableHead
                    className="text-right ml-auto"
                    currentSort={sortColumn === "count" ? sortDirection : null}
                    onSort={(dir) => updateSort("count", dir)}
                  >
                    Count
                  </SortableTableHead>
                  <SortableTableHead
                    className="text-right ml-auto"
                    currentSort={
                      sortColumn === "avg_duration_ms" ? sortDirection : null
                    }
                    onSort={(dir) => updateSort("avg_duration_ms", dir)}
                  >
                    Avg Duration
                  </SortableTableHead>
                  <SortableTableHead
                    className="text-right ml-auto"
                    currentSort={
                      sortColumn === "avg_read_bytes" ? sortDirection : null
                    }
                    onSort={(dir) => updateSort("avg_read_bytes", dir)}
                  >
                    Avg Read Bytes
                  </SortableTableHead>
                  <SortableTableHead
                    className="text-right ml-auto"
                    currentSort={
                      sortColumn === "avg_memory" ? sortDirection : null
                    }
                    onSort={(dir) => updateSort("avg_memory", dir)}
                  >
                    Avg Memory
                  </SortableTableHead>
                </TableRow>
              </TableHeader>
              <TableBody isLoading={isLoading}>
                {paginatedQueries.map((query, idx) => (
                  <TableRow key={query.normalized_query_hash || idx}>
                    <TableCell className="data-table-cell">
                      <button
                        className="text-left w-full hover:bg-muted/50 rounded p-1 transition-colors group"
                        onClick={() =>
                          router.push(
                            `/queries/history?fingerprint=${query.normalized_query_hash}`
                          )
                        }
                      >
                        <TruncatedCell
                          value={query.query}
                          maxWidth={400}
                          className="bg-muted px-2 py-1 rounded group-hover:bg-background transition-colors"
                        />
                        <span className="text-xs text-blue-500 mt-1 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          View details <TrendingUp className="w-3 h-3" />
                        </span>
                      </button>
                      <span className="text-xs text-muted-foreground mt-1 block px-1">
                        Last run: {formatDateTime(query.last_event_time)}
                      </span>
                    </TableCell>
                    <TableCell className="data-table-cell">
                      <Badge variant="secondary" className="text-xs">
                        {query.user}
                      </Badge>
                    </TableCell>
                    <TableCell className="data-table-cell text-right">
                      {formatNumber(query.count)}
                    </TableCell>
                    <TableCell className="data-table-cell text-right">
                      {formatDuration(query.avg_duration_ms)}
                    </TableCell>
                    <TableCell className="data-table-cell text-right">
                      {formatBytes(query.avg_read_bytes)}
                    </TableCell>
                    <TableCell className="data-table-cell text-right">
                      {formatBytes(query.avg_memory)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="p-2 border-t">
              <PaginationControls
                page={page}
                totalPages={totalPages}
                totalItems={sortedQueries.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          </TableWrapper>
        </div>
      </Tabs>
    </div>
  );
}
