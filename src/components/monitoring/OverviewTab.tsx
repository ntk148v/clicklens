"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Database,
  Cpu,
  Network,
} from "lucide-react";
import { fetchApi } from "@/lib/api/client";
import { useAuth } from "@/components/auth";
import { useHealthChecks } from "@/lib/hooks/use-monitoring";
import {
  getMinTimeFromRange,
  type FlexibleTimeRange,
  type TimeRange,
} from "@/lib/types/discover";
import type { DashboardResponse } from "@/services/monitoring";
import { mergeDashboardData } from "./merge-dashboard-data";
import { DataSourceBadge } from "@/components/ui/data-source-badge";
import { ErrorDisplay } from "@/components/ui/error-display";
import { MonitoringOverviewSkeleton } from "@/components/monitoring/MonitoringOverviewSkeleton";
import { MetricsGrid } from "@/components/monitoring/dashboard";
import { OperationsSummary } from "@/components/monitoring/dashboard/OperationsSummary";
import { LiveQueries } from "@/components/monitoring/dashboard/LiveQueries";

interface OverviewTabProps {
  refreshInterval?: number;
  timeRange: FlexibleTimeRange;
  initialData?: DashboardResponse | null;
}

export function OverviewTab({ timeRange, initialData, refreshInterval = 0 }: OverviewTabProps) {
  const { permissions } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(initialData || null);
  const [isLoading, setIsLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  
  const hasDataRef = useRef(!!initialData);
  // Track the latest timestamp we have successfully fetched/merged
  const lastFetchTimeRef = useRef<string | null>(null);

  // When initialData is provided, seed the lastFetchTime
  useEffect(() => {
    if (initialData?.server?.uptime) { 
        lastFetchTimeRef.current = new Date().toISOString();
    }
  }, [initialData]);

  // Health checks
  const { data: healthData, isLoading: healthLoading } = useHealthChecks({
    refreshInterval: 0,
  });

  // Build API URL params from FlexibleTimeRange
  const getApiParams = useCallback(() => {
    const params = new URLSearchParams();

    if (timeRange.type === "absolute") {
      params.set("from", timeRange.from);
      params.set("to", timeRange.to);
    } else {
      // Relative range: compute from/to from the range key
      const rangeKey = timeRange.from.replace("now-", "") as TimeRange;
      const minTime = getMinTimeFromRange(rangeKey);
      if (minTime) {
        params.set("from", minTime.toISOString());
        params.set("to", new Date().toISOString());
      } else {
        // Fallback to timeRange minutes
        params.set("timeRange", "60");
      }
    }

    return params;
  }, [timeRange]);

  const fetchData = useCallback(async () => {
    try {
      if (!hasDataRef.current) {
         setIsLoading(true);
      }
      setError(null);

      const params = getApiParams();
      
      // Use incremental fetch if available
      if (timeRange.type !== "absolute" && hasDataRef.current && lastFetchTimeRef.current) {
          params.set("minTime", lastFetchTimeRef.current);
      }

      const response = await fetchApi(
        `/api/clickhouse/monitoring/dashboard?${params.toString()}`,
      );
      const result = await response.json();

      if (result.success && result.data) {
        const newData = result.data as DashboardResponse;
        
        setData((prevData) => {
            if (timeRange.type === "absolute" || !prevData || !hasDataRef.current || !lastFetchTimeRef.current) return newData;
            const fromTime = Date.parse(params.get("from") || "");
            const windowMs = Number.isFinite(fromTime) ? Date.now() - fromTime : undefined;
            return mergeDashboardData(prevData, newData, windowMs);
        });

        hasDataRef.current = true;
        // Use the current time (minus a small buffer to be safe, or just now)
        // Ideally we'd use the max timestamp from the response, but "now" is decent for simple polling.
        lastFetchTimeRef.current = new Date().toISOString();
      } else if (result.error) {
        setError(result.error.userMessage || result.error.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch data");
    } finally {
      setIsLoading(false);
    }
  }, [getApiParams, timeRange.type]);

  useEffect(() => {
    // When apiParams changes (e.g. time range change), we want a full refresh, not incremental.
    // getApiParams dependency ensures this runs on change.
    lastFetchTimeRef.current = null;
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (refreshInterval <= 0) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchData();
    }, refreshInterval);
    return () => window.clearInterval(timer);
  }, [fetchData, refreshInterval]);

  if (error) {
    return (
      <ErrorDisplay
        severity="high"
        title="Failed to load overview data"
        message={error}
        onRetry={fetchData}
      />
    );
  }

  if (isLoading && !data) {
    return <MonitoringOverviewSkeleton />;
  }

  const nodes = data?.nodes || [];
  const isMultiNode = nodes.length > 1;

  const clickhouseCharts = data ? [
    { title: "Queries/sec", data: data.clickhouse.queriesPerSec, options: { unit: "/s" } },
    { title: "Queries Running", data: data.clickhouse.queriesRunning },
    { title: "Selected Rows/sec", data: data.clickhouse.selectedRowsPerSec, options: { unit: "/s" } },
    { title: "Inserted Rows/sec", data: data.clickhouse.insertedRowsPerSec, options: { unit: "/s" } },
    { title: "Selected Bytes/sec", data: data.clickhouse.selectedBytesPerSec, options: { isBytes: true } },
    { title: "Inserted Bytes/sec", data: data.clickhouse.insertedBytesPerSec, options: { isBytes: true } },
    { title: "Merges Running", data: data.clickhouse.mergesRunning },
    { title: "Max Parts/Partition", data: data.clickhouse.maxPartsPerPartition },
  ] : [];

  const systemCharts = data ? [
    { title: "Memory (tracked)", data: data.systemHealth.memoryTracked, options: { isBytes: true } },
    { title: "OS CPU Usage (Userspace)", data: data.systemHealth.cpuUsage },
    { title: "OS CPU Usage (Kernel)", data: data.systemHealth.cpuKernel },
    { title: "IO Wait", data: data.systemHealth.ioWait, options: { unit: "s" } },
    { title: "Filesystem Used", data: data.systemHealth.filesystemUsed, options: { isBytes: true } },
    { title: "Read from Disk", data: data.systemHealth.diskRead, options: { isBytes: true } },
    { title: "Written to Disk", data: data.systemHealth.diskWrite, options: { isBytes: true } },
  ] : [];

  const networkCharts = data ? [
    { title: "Network Received Bytes/sec", data: data.systemHealth.networkReceived, options: { isBytes: true } },
    { title: "Network Send Bytes/sec", data: data.systemHealth.networkSent, options: { isBytes: true } },
    { title: "Concurrent Network Connections", data: data.systemHealth.networkConnections },
  ] : [];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      {data && (
        <>
          <OperationsSummary
            server={data.server}
            cluster={data.cluster}
            health={healthData}
            healthLoading={healthLoading}
          />
          <MetricsGrid
            title="Key activity"
            icon={null}
            charts={[clickhouseCharts[0], clickhouseCharts[1], systemCharts[1], clickhouseCharts[3]]}
            nodes={nodes}
            isLoading={isLoading}
            hideHeading
            highlight
          />
        </>
      )}

      {permissions?.canViewProcesses && <LiveQueries refreshInterval={refreshInterval} />}

      {/* ClickHouse Specific Metrics */}
      <MetricsGrid 
        title="ClickHouse Metrics" 
        icon={<Database className="w-5 h-5" />} 
        charts={clickhouseCharts.filter((_, index) => index !== 0 && index !== 1 && index !== 3)}
        nodes={nodes} 
        isLoading={isLoading} 
      />

      {/* System Health Specific Metrics */}
      <MetricsGrid 
        title="System Health" 
        icon={<Cpu className="w-5 h-5" />} 
        charts={systemCharts.filter((_, index) => index !== 1)}
        nodes={nodes} 
        isLoading={isLoading} 
      />

      {/* Network Metrics */}
      <MetricsGrid 
        title="Network" 
        icon={<Network className="w-5 h-5" />} 
        charts={networkCharts} 
        nodes={nodes} 
        isLoading={isLoading} 
      />

      {/* Info footer */}
      <DataSourceBadge
        sources={[
          "system.metric_log",
          "system.asynchronous_metric_log",
          "system.query_log",
        ]}
        clusterAware={Boolean(isMultiNode)}
      />
    </div>
  );
}
