"use client";

import { ConnectionStatus } from "./ConnectionStatus";
import { ClusterBadge } from "./ClusterBadge";
import { ThemeToggle } from "@/components/theme";

interface HeaderProps {
  title?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}

export function Header({ title, children, actions }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 h-auto min-h-16 px-6 md:px-10 py-3 border-b border-border bg-card">
      <div className="flex items-center gap-4">
        {title && (
          <h1 className="text-xl font-semibold text-foreground">{title}</h1>
        )}
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <ThemeToggle />
        <ClusterBadge />
        <ConnectionStatus />
      </div>
    </header>
  );
}
