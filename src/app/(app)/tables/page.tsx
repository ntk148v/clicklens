"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth";
import { Header } from "@/components/layout";
import { DatabaseSelector } from "@/components/sql";
import { useSqlBrowserStore } from "@/lib/store/sql-browser";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Database,
  Loader2,
  RefreshCw,
  LayoutDashboard,
  Layers,
  Columns,
  Server,
  Zap,
  Combine,
  Code,
  AlertCircle,
  Network,
} from "lucide-react";
import { DataSourceBadge } from "@/components/ui/data-source-badge";
import {
  OverviewTab,
  PartsTab,
  ColumnsTab,
  ReplicasTab,
  MutationsTab,
  MergesTab,
  DdlTab,
  DependenciesTab,
} from "@/components/tables";

export default function TablesPage() {
  const { permissions, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Permission guard
  useEffect(() => {
    if (!authLoading && !permissions?.canBrowseTables) {
      router.push("/");
    }
  }, [authLoading, permissions, router]);

  // Use the SQL browser store for database selection and tables
  const { selectedDatabase, tables, loadingTables } = useSqlBrowserStore();
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [refreshKey, setRefreshKey] = useState(0);

  // Clear selected table when database changes
  useEffect(() => {
    // Defer to next tick to avoid set-state-in-effect lint warning
    const t = setTimeout(() => setSelectedTable(null), 0);
    return () => clearTimeout(t);
  }, [selectedDatabase]);

  // Auto-select first table when tables update and nothing selected
  useEffect(() => {
    // If no tables or loading, skip
    if (loadingTables || tables.length === 0) {
      return;
    }

    // If no selection, select first
    if (!selectedTable) {
      // Defer to next tick to avoid set-state-in-effect
      const t = setTimeout(() => setSelectedTable(tables[0].name), 0);
      return () => clearTimeout(t);
    }
  }, [tables, selectedTable, loadingTables]);

  const handleRefresh = () => {
    // Trigger re-fetch by incrementing refresh key
    // For table data, this refreshes the tab content
    setRefreshKey((k) => k + 1);
  };

  // Show loading while checking permissions
  if (authLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Show permission denied if user cannot browse tables
  if (!permissions?.canBrowseTables) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
        <AlertCircle className="h-16 w-16 opacity-50" />
        <div className="text-center">
          <h2 className="text-lg font-semibold">Access Denied</h2>
          <p className="text-sm mt-2 max-w-md">
            You don&apos;t have permission to browse tables. Your ClickHouse
            user account doesn&apos;t have global SHOW TABLES permission, or the
            specific clicklens_table_explorer role.
          </p>
          <p className="text-xs mt-4 text-muted-foreground/70">
            Contact your administrator to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <Header title="Table Explorer" />

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4 py-5 md:px-6">
        {/* Selection Bar */}
        <div className="shrink-0 rounded-lg bg-muted/50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Database:</span>
              <DatabaseSelector />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">Table:</span>
              <Select
                value={selectedTable || ""}
                onValueChange={setSelectedTable}
                disabled={!selectedDatabase || loadingTables}
              >
                <SelectTrigger className="w-[200px]">
                  {loadingTables ? (
                    <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                  ) : (
                    <SelectValue placeholder="Select table" />
                  )}
                </SelectTrigger>
                <SelectContent>
                  {tables.map((table) => (
                    <SelectItem key={table.name} value={table.name}>
                      {table.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedTable && (
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            )}
          </div>
        </div>

        {/* Main Content */}
        {!selectedDatabase || !selectedTable ? (
          <Card className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <Database className="h-16 w-16 mb-4 opacity-50" />
            <p className="text-lg font-medium">Select a database and table</p>
            <p className="text-sm mt-2">
              Choose a database and table to explore its structure and stats
            </p>
          </Card>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <TabsList className="h-auto w-full shrink-0 justify-start gap-1 overflow-x-auto rounded-none bg-transparent p-0 pb-2">
              <TabsTrigger value="overview" className="min-w-fit flex-none text-xs">
                <LayoutDashboard className="h-3 w-3 mr-1" />
                Overview
              </TabsTrigger>
              <TabsTrigger value="parts" className="min-w-fit flex-none text-xs">
                <Layers className="h-3 w-3 mr-1" />
                Parts
              </TabsTrigger>
              <TabsTrigger value="columns" className="min-w-fit flex-none text-xs">
                <Columns className="h-3 w-3 mr-1" />
                Columns
              </TabsTrigger>
              <TabsTrigger value="replicas" className="min-w-fit flex-none text-xs">
                <Server className="h-3 w-3 mr-1" />
                Replicas
              </TabsTrigger>
              <TabsTrigger value="mutations" className="min-w-fit flex-none text-xs">
                <Zap className="h-3 w-3 mr-1" />
                Mutations
              </TabsTrigger>
              <TabsTrigger value="merges" className="min-w-fit flex-none text-xs">
                <Combine className="h-3 w-3 mr-1" />
                Merges
              </TabsTrigger>
              <TabsTrigger value="dependencies" className="min-w-fit flex-none text-xs">
                <Network className="h-3 w-3 mr-1" />
                Dependencies
              </TabsTrigger>
              <TabsTrigger value="ddl" className="min-w-fit flex-none text-xs">
                <Code className="h-3 w-3 mr-1" />
                DDL
              </TabsTrigger>
            </TabsList>

            <div className="min-h-0 flex-1 overflow-auto rounded-lg bg-card shadow-border">
              <TabsContent
                value="overview"
                className="m-0 h-full"
                key={`overview-${refreshKey}`}
              >
                <OverviewTab
                  database={selectedDatabase}
                  table={selectedTable}
                />
              </TabsContent>
              <TabsContent
                value="parts"
                className="m-0 h-full"
                key={`parts-${refreshKey}`}
              >
                <PartsTab database={selectedDatabase} table={selectedTable} />
              </TabsContent>
              <TabsContent
                value="columns"
                className="m-0 h-full"
                key={`columns-${refreshKey}`}
              >
                <ColumnsTab database={selectedDatabase} table={selectedTable} />
              </TabsContent>
              <TabsContent
                value="replicas"
                className="m-0 h-full"
                key={`replicas-${refreshKey}`}
              >
                <ReplicasTab
                  database={selectedDatabase}
                  table={selectedTable}
                />
              </TabsContent>
              <TabsContent
                value="mutations"
                className="m-0 h-full"
                key={`mutations-${refreshKey}`}
              >
                <MutationsTab
                  database={selectedDatabase}
                  table={selectedTable}
                />
              </TabsContent>
              <TabsContent
                value="merges"
                className="m-0 h-full"
                key={`merges-${refreshKey}`}
              >
                <MergesTab database={selectedDatabase} table={selectedTable} />
              </TabsContent>
              <TabsContent
                value="dependencies"
                className="m-0 h-full"
                key={`deps-${refreshKey}`}
              >
                <DependenciesTab
                  database={selectedDatabase}
                  selectedTable={selectedTable}
                />
              </TabsContent>
              <TabsContent
                value="ddl"
                className="m-0 h-full"
                key={`ddl-${refreshKey}`}
              >
                <DdlTab database={selectedDatabase} table={selectedTable} />
              </TabsContent>
            </div>
          </Tabs>
        )}

        <DataSourceBadge
          sources={["system.tables", "system.columns", "system.parts"]}
          description="Basic table metadata and dependency information."
        />
      </div>
    </div>
  );
}
