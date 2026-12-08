import {
  Activity, AlertTriangle, BookOpen, Clock, Cog, Database, Gauge, GitBranch,
  Github, HardDrive, LayoutDashboard, ScrollText, Search, Server, Settings,
  Shield, Terminal, TrendingUp, User, Users, Zap,
} from "lucide-react";

// Monitoring sub-navigation items
const monitoringItems = [
  {
    name: "Overview",
    href: "/monitoring/overview",
    icon: LayoutDashboard,
    description: "Cluster overview and key metrics",
  },
  {
    name: "Metrics",
    href: "/monitoring/metrics",
    icon: Gauge,
    description: "System metrics explorer",
  },
  {
    name: "Replication",
    href: "/monitoring/replication",
    icon: GitBranch,
    description: "Replica status and lag",
  },
  {
    name: "Operations",
    href: "/monitoring/operations",
    icon: Cog,
    description: "Merges and mutations",
  },
  {
    name: "Disks",
    href: "/monitoring/disks",
    icon: HardDrive,
    description: "Disk space and usage",
  },
  {
    name: "Keeper",
    href: "/monitoring/keeper",
    icon: Database,
    description: "ZooKeeper/Keeper status",
  },
];

// Queries sub-navigation items
const queriesItems = [
  {
    name: "Running",
    href: "/queries/running",
    icon: Zap,
    description: "Live running queries",
  },
  {
    name: "History",
    href: "/queries/history",
    icon: Clock,
    description: "Historical query log",
  },
  {
    name: "Analytics",
    href: "/queries/analytics",
    icon: TrendingUp,
    description: "Query performance analytics",
  },
  {
    name: "Cache",
    href: "/queries/cache",
    icon: Database,
    description: "Query cache status",
  },
];

// Access sub-navigation items
const accessItems = [
  {
    name: "Users",
    href: "/access/users",
    icon: User,
    description: "Manage database users",
  },
  {
    name: "Roles",
    href: "/access/roles",
    icon: Shield,
    description: "Manage roles and permissions",
  },
];

// Settings sub-navigation items
const settingsItems = [
  {
    name: "Session",
    href: "/settings/session",
    icon: User,
    description: "User session settings",
  },
  {
    name: "Server",
    href: "/settings/server",
    icon: Server,
    description: "Server configuration",
  },
];

// Logging sub-navigation items
const loggingItems = [
  {
    name: "Server Logs",
    href: "/logging/server",
    icon: ScrollText,
    description: "General server logs",
    requiresPermission: "canViewServerLogs" as const,
  },
  {
    name: "Crash Logs",
    href: "/logging/crash",
    icon: AlertTriangle,
    description: "Server crash history",
    requiresPermission: "canViewCrashLogs" as const,
  },
  {
    name: "Session Log",
    href: "/logging/session",
    icon: User,
    description: "Login / logout history",
    requiresPermission: "canViewSessionLogs" as const,
  },
];

// Main navigation items with permission requirements
export const navigation = [
  {
    name: "Discover",
    href: "/discover",
    icon: Search,
    description: "Explore logs and events",
    requiresPermission: "canDiscover" as const,
  },
  {
    name: "SQL Console",
    href: "/sql",
    icon: Terminal,
    description: "Execute SQL queries",
    requiresPermission: "canExecuteQueries" as const,
  },
  {
    name: "Tables",
    href: "/tables",
    icon: Database,
    description: "Browse databases and tables",
    requiresPermission: "canBrowseTables" as const,
  },
  {
    name: "Queries",
    href: "/queries",
    icon: Activity,
    description: "Monitor running queries",
    requiresPermission: "canViewProcesses" as const,
    subItems: queriesItems,
  },
  {
    name: "Monitoring",
    href: "/monitoring",
    icon: Server,
    description: "Cluster health and metrics",
    requiresPermission: "canViewCluster" as const,
    subItems: monitoringItems,
  },
  {
    name: "Logging",
    href: "/logging",
    icon: ScrollText,
    description: "Search server logs",
    requiresPermission: "canViewSystemLogs" as const, // Updated permission
    subItems: loggingItems,
  },
  {
    name: "Access",
    href: "/access",
    icon: Users,
    description: "Users, roles, and grants",
    requiresPermission: "canManageUsers" as const,
    subItems: accessItems,
  },
  {
    name: "Settings",
    href: "/settings",
    icon: Settings,
    description: "System and server settings",
    requiresPermission: "canViewSettings" as const,
    subItems: settingsItems,
  },
];

// Resource navigation items
const appVersion = process.env.NEXT_PUBLIC_APP_VERSION || "";
const gitCommit = process.env.NEXT_PUBLIC_GIT_COMMIT;
const gitTag = process.env.NEXT_PUBLIC_GIT_TAG;
const isCommitVersion = /^[a-f0-9]{7}$/i.test(appVersion);
const versionLabel = isCommitVersion ? appVersion : gitTag || `v${appVersion}`;
const versionHref = gitCommit || isCommitVersion
  ? `https://github.com/ntk148v/clicklens/commit/${gitCommit || appVersion}`
  : `https://github.com/ntk148v/clicklens/releases/tag/${versionLabel}`;

export const resourcesItems = [
  {
    name: "Documentation",
    href: "https://github.com/ntk148v/clicklens#readme",
    icon: BookOpen,
    description: "Read the documentation",
    external: true,
  },
  {
    name: "GitHub",
    href: "https://github.com/ntk148v/clicklens",
    icon: Github,
    description: "View source code",
    external: true,
  },
  {
    name: gitCommit ? `${versionLabel} (${gitCommit})` : versionLabel,
    href: versionHref,
    icon: ScrollText,
    description: "View version",
    requiresPermission: "canViewVersion" as const,
  },
];

