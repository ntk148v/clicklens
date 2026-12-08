"use client";

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth";
import { Header } from "@/components/layout";
import { ReplicationTab, RefreshControl } from "@/components/monitoring";
import { Loader2 } from "lucide-react";

export default function MonitoringReplicationPage() {
  const { permissions, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [refreshKey, setRefreshKey] = useState(0);
  const [interval, setInterval] = useState(0);

  useEffect(() => {
    if (!authLoading && !permissions?.canViewCluster) {
      router.push("/");
    }
  }, [authLoading, permissions, router]);

  const handleRefresh = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  if (authLoading || !permissions?.canViewCluster) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <Header
        title="Replication Status"
        actions={
          <RefreshControl
            onRefresh={handleRefresh}
            intervals={[10, 30, 60, 120]}
            interval={interval}
            onIntervalChange={setInterval}
          />
        }
      />

      <div className="mx-auto w-full max-w-[1200px] flex-1 overflow-auto p-4 md:p-6">
        <ReplicationTab
          key={`replication-${refreshKey}`}
          refreshInterval={interval * 1000}
        />
      </div>
    </div>
  );
}
