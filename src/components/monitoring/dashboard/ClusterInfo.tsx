"use client";

import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Layers,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import type { DashboardResponse } from "@/services/monitoring";

interface ClusterInfoProps {
  cluster: NonNullable<DashboardResponse['cluster']>;
}

export function ClusterInfo({ cluster }: ClusterInfoProps) {
  return (
    <TooltipProvider>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[200px] sm:max-w-none">Cluster: {cluster.name}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline" className="whitespace-nowrap">
                {cluster.activeNodes}/{cluster.totalNodes} active
              </Badge>
              <Badge variant="outline" className="whitespace-nowrap">
                {cluster.totalShards} shard
                {cluster.totalShards > 1 ? "s" : ""}
              </Badge>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {cluster.nodes.map((node) => (
              <Tooltip key={`${node.hostName}-${node.port}`}>
                <TooltipTrigger asChild>
                  <div
                    tabIndex={0}
                    className="flex min-w-0 items-center gap-2 rounded-md bg-muted px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    {node.isActive ? (
                      node.errorsCount > 0 ? (
                        <AlertTriangle className="w-4 h-4 status-warning" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 status-ok" />
                      )
                    ) : (
                      <XCircle className="w-4 h-4 status-critical" />
                    )}
                    <span className="min-w-0 truncate text-sm font-mono">
                      {node.hostName}
                    </span>
                    {node.isLocal && (
                      <Badge variant="secondary" className="text-xs">
                        local
                      </Badge>
                    )}
                  </div>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <span className="text-muted-foreground">Address:</span>
                    <span className="font-mono">
                      {node.hostAddress}:{node.port}
                    </span>
                    <span className="text-muted-foreground">Shard:</span>
                    <span>{node.shardNum}</span>
                    <span className="text-muted-foreground">Replica:</span>
                    <span>{node.replicaNum}</span>
                    <span className="text-muted-foreground">Errors:</span>
                    <span
                      className={
                        node.errorsCount > 0 ? "text-yellow-500" : ""
                      }
                    >
                      {node.errorsCount}
                    </span>
                  </div>
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}
