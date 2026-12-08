"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth";
import { Header } from "@/components/layout";
import { AnalyticsTab } from "@/components/queries";
import { Loader2 } from "lucide-react";

export default function QueryAnalyticsPage() {
  const { permissions, isLoading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && !permissions?.canViewProcesses) {
      router.push("/");
    }
  }, [authLoading, permissions, router]);

  if (authLoading || !permissions?.canViewProcesses) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 motion-safe:animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <Header title="Query Analytics" />
      <div className="flex-1 min-h-0 overflow-hidden px-4 py-6 md:px-8">
        <AnalyticsTab />
      </div>
    </div>
  );
}
