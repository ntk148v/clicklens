"use client";

import Link from "next/link";
import { Header } from "@/components/layout";
import { useAuth } from "@/components/auth";
import {
  Terminal,
  Database,
  Activity,
  Server,
  Users,
  ArrowRight,
  ScrollText,
  Search,
} from "lucide-react";

const features = [
  {
    title: "Discover",
    description:
      "Explore any ClickHouse table with Kibana-like filtering, histograms, and field selection.",
    href: "/discover",
    icon: Search,
  },
  {
    title: "SQL Console",
    description:
      "Execute queries with syntax highlighting, auto-completion, and result exploration.",
    href: "/sql",
    icon: Terminal,
  },
  {
    title: "Table Explorer",
    description:
      "Browse databases, tables, and parts. View compression ratios and column stats.",
    href: "/tables",
    icon: Database,
  },
  {
    title: "Query Monitoring",
    description:
      "Monitor running queries, view query history, and analyze top resource consumers.",
    href: "/queries/running",
    icon: Activity,
  },
  {
    title: "Cluster Health",
    description:
      "CPU, memory, merges, mutations, and Keeper status at a glance.",
    href: "/monitoring/cluster",
    icon: Server,
  },
  {
    title: "Access Control",
    description: "View users, roles, and grants. ClickHouse-native RBAC.",
    href: "/access/users",
    icon: Users,
  },
  {
    title: "Logging",
    description: "View system and query logs to debug issues.",
    href: "/logging",
    icon: ScrollText,
  },
];

export default function HomePage() {
  const { permissions } = useAuth();

  const displayedFeatures = features.filter((feature) => {
    if (feature.title === "Discover") {
      return permissions?.canDiscover;
    }
    if (feature.title === "Access Control") {
      return permissions?.canManageUsers;
    }
    if (feature.title === "Query Monitoring") {
      // Align with sidebar logic
      return permissions?.canViewProcesses;
    }
    if (feature.title === "Cluster Health") {
      return permissions?.canViewCluster;
    }
    if (feature.title === "Logging") {
      return permissions?.canViewCluster;
    }
    if (feature.title === "SQL Console") {
      return permissions?.canExecuteQueries;
    }
    if (feature.title === "Table Explorer") {
      return permissions?.canBrowseTables;
    }
    return true;
  });

  return (
    <div className="flex flex-col h-full">
      <Header title="Dashboard" />

      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-10 md:px-10">
        <div className="grid gap-6 border-b border-border pb-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-end md:gap-16">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Welcome to ClickLens
          </h2>
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            A modern, open-source observability and analytics UI for ClickHouse.
            SQL-native, minimal, and fast. No magic metrics: every chart links
            back to its underlying SQL.
          </p>
        </div>

        <div className="grid md:grid-cols-2">
          {displayedFeatures.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link
                key={feature.title}
                href={feature.href}
                className="group flex min-w-0 gap-4 border-b border-border py-6 pr-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:odd:pr-10 md:even:border-l md:even:pl-10"
              >
                <Icon className="mt-1 h-5 w-5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-foreground">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {feature.description}
                  </p>
                  <span className="mt-3 block text-sm text-foreground">Get started</span>
                </div>
                <ArrowRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
              </Link>
            );
          })}
        </div>

        <div className="grid gap-3 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10">
          <h3 className="text-sm font-medium">Getting Started</h3>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
            You&apos;re connected to ClickHouse using your login credentials.
            Your permissions in this UI are determined by your ClickHouse
            user&apos;s grants and roles. Use the sidebar to navigate between
            features, or choose a tool above to get started.
          </p>
        </div>
      </div>
    </div>
  );
}
