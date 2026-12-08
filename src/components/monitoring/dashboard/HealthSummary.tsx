"use client";

import { useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Activity,
  HeartPulse,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { HealthStatus } from "@/lib/clickhouse/monitoring";

interface HealthSummaryProps {
  data: {
    overallStatus: HealthStatus;
    checks: Array<{
      name: string;
      status: HealthStatus;
    }>;
  } | undefined | null;
  isLoading: boolean;
}

export function HealthSummary({ data, isLoading }: HealthSummaryProps) {
  const [expanded, setExpanded] = useState(false);

  const getHealthIcon = (status: HealthStatus) => {
    switch (status) {
      case "ok":
        return <CheckCircle2 className="w-4 h-4 status-ok" />;
      case "warning":
        return <AlertTriangle className="w-4 h-4 status-warning" />;
      case "critical":
        return <XCircle className="w-4 h-4 status-critical" />;
      default:
        return <Activity className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <Collapsible open={expanded} onOpenChange={setExpanded}>
      <Card>
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center justify-between gap-3 rounded-md px-6 py-1 text-left text-sm font-medium outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
              <span className="flex items-center gap-2">
                <HeartPulse className="w-4 h-4" />
                Health Status
              </span>
              <span className="flex items-center gap-2">
                {isLoading ? (
                  <span className="text-muted-foreground text-xs">
                    Loading...
                  </span>
                ) : (
                  <StatusBadge
                    status={data?.overallStatus || "unknown"}
                    size="lg"
                  />
                )}
                {expanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0">
            {data?.checks && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {data.checks.map((check) => (
                  <div
                    key={check.name}
                    className="flex items-center gap-2 text-sm p-2 rounded-md"
                  >
                    {getHealthIcon(check.status)}
                    <span className="truncate">{check.name}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
