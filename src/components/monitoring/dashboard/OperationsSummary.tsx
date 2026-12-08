"use client";

import { ChevronDown } from "lucide-react";
import { formatUptime } from "@/lib/hooks/use-monitoring";
import type { HealthStatus } from "@/lib/clickhouse/monitoring";
import type { DashboardResponse } from "@/services/monitoring";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface OperationsSummaryProps {
  server: DashboardResponse["server"];
  cluster?: DashboardResponse["cluster"];
  health: { overallStatus: HealthStatus; checks: Array<{ name: string; status: HealthStatus }> } | null | undefined;
  healthLoading: boolean;
}

export function OperationsSummary({ server, cluster, health, healthLoading }: OperationsSummaryProps) {
  return (
    <details className="group rounded-lg border border-border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-8 gap-y-4 p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{cluster ? "Cluster" : "Server"}</p>
          <p className="truncate text-lg font-semibold">{cluster?.name || server.hostname}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Health</p>
          {healthLoading ? <span className="text-sm text-muted-foreground">Loading…</span> : <StatusBadge status={health?.overallStatus || "unknown"} size="sm" />}
        </div>
        {cluster && <div><p className="text-sm text-muted-foreground">Nodes active</p><p className="font-semibold tabular-nums">{cluster.activeNodes} / {cluster.totalNodes}</p></div>}
        {cluster && <div><p className="text-sm text-muted-foreground">Shards</p><p className="font-semibold tabular-nums">{cluster.totalShards}</p></div>}
        <div><p className="text-sm text-muted-foreground">Server version</p><p className="font-semibold">{server.version}</p></div>
        <div><p className="text-sm text-muted-foreground">Server uptime</p><p className="font-semibold">{formatUptime(server.uptime)}</p></div>
        <span className="flex items-center gap-2 text-sm text-muted-foreground"><span>View health checks</span><ChevronDown className="h-4 w-4 group-open:rotate-180" /></span>
      </summary>
      <div className="border-t border-border p-5">
        {healthLoading ? (
          <p className="text-sm text-muted-foreground" role="status">Loading health checks…</p>
        ) : health?.checks.length ? (
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {health.checks.map((check) => (
              <li key={check.name} className="flex items-center justify-between gap-3 text-sm">
                <span>{check.name}</span>
                <StatusBadge status={check.status} size="sm" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No health checks available.</p>
        )}
      </div>
    </details>
  );
}
