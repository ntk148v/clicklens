"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { withBasePath } from "@/lib/base-path";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth";
import { navigation, resourcesItems } from "./sidebar-navigation";


export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const narrowScreen = window.matchMedia("(max-width: 60rem)");
    const syncNavigation = () => setCollapsed(narrowScreen.matches);
    syncNavigation();
    narrowScreen.addEventListener("change", syncNavigation);
    return () => narrowScreen.removeEventListener("change", syncNavigation);
  }, []);
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    () => ({
      Monitoring: pathname.startsWith("/monitoring"),
      Queries: pathname.startsWith("/queries"),
      Access: pathname.startsWith("/access"),
      Settings: pathname.startsWith("/settings"),
      Logging: pathname.startsWith("/logging"),
    }),
  );
  const { user, permissions, logout, isLoading } = useAuth();

  const toggleExpanded = (name: string) => {
    setExpandedItems((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  // Filter navigation based on permissions
  const visibleNavigation = navigation.filter((item) => {
    if (!item.requiresPermission) return true;
    if (!permissions) return false;
    return permissions[item.requiresPermission];
  });

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        className={cn(
          "flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border",
          collapsed ? "w-16 shrink-0" : "w-60 shrink-0",
        )}
      >
        {/* Logo */}
        <div className="flex items-center h-16 px-4 border-b border-sidebar-border">
          <Link href="/" className="flex items-center gap-2 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBasePath("/logo.png")}
              alt="Logo"
              className="w-8 h-8 rounded-lg"
            />
            {!collapsed && (
              <span className="font-semibold text-sidebar-accent-foreground whitespace-nowrap">
                ClickLens
              </span>
            )}
          </Link>
        </div>

        {/* Navigation */}
        <nav aria-label="Main navigation" className="flex-1 p-2 space-y-1 overflow-y-auto">
          {!collapsed && <p className="px-3 pb-2 pt-4 text-xs text-sidebar-foreground/60">Workspace</p>}
          {visibleNavigation.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            // Filter sub-items based on permissions
            const visibleSubItems = item.subItems?.filter((subItem) => {
              if (!("requiresPermission" in subItem)) return true;
              if (!permissions) return false;
              const permission = subItem.requiresPermission as keyof typeof permissions;
              return permissions[permission];
            });

            const hasSubItems = visibleSubItems && visibleSubItems.length > 0;
            const isExpanded = expandedItems[item.name];

            // If it's a monitoring item with sub-items
            if (hasSubItems) {
              if (collapsed) {
                // When collapsed, show dropdown on hover
                return (
                  <DropdownMenu key={item.name}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <button
                            aria-label={item.name}
                            className={cn(
                              "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                              isActive
                                ? "bg-sidebar-accent text-sidebar-primary"
                                : "text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                            )}
                          >
                            <Icon className="w-5 h-5 flex-shrink-0" />
                          </button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        className="bg-popover border-border"
                      >
                        <p className="font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      </TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent
                      side="right"
                      align="start"
                      className="w-48"
                    >
                      <DropdownMenuLabel>{item.name}</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {visibleSubItems?.map((subItem) => (
                        <DropdownMenuItem key={subItem.name} asChild>
                          <Link
                            href={subItem.href}
                            className={cn(
                              "cursor-pointer",
                              pathname === subItem.href && "bg-accent",
                            )}
                          >
                            <subItem.icon className="w-4 h-4 mr-2" />
                            {subItem.name}
                          </Link>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                );
              }

              // When expanded, show collapsible section
              return (
                <div key={item.name} className="space-y-1">
                  <button
                    onClick={() => toggleExpanded(item.name)}
                    aria-expanded={isExpanded}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-primary"
                        : "text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                    )}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" />
                    <span className="flex-1 text-left">{item.name}</span>
                    <ChevronDown
                      className={cn(
                        "w-4 h-4 transition-transform",
                        isExpanded && "rotate-180",
                      )}
                    />
                  </button>

                  {isExpanded && (
                    <div className="ml-4 space-y-1 border-l border-sidebar-border pl-3">
                      {visibleSubItems?.map((subItem) => {
                        const SubIcon = subItem.icon;
                        const isSubActive = pathname === subItem.href;

                        return (
                          <Link
                            key={subItem.name}
                            href={subItem.href}
                            className={cn(
                              "flex items-center gap-2 px-2 py-1.5 rounded-md text-sm transition-colors",
                              isSubActive
                                ? "bg-sidebar-accent text-sidebar-primary"
                                : "text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                            )}
                          >
                            <SubIcon className="w-4 h-4 flex-shrink-0" />
                            <span>{subItem.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // Regular navigation item
            const linkContent = (
              <Link
                href={item.href}
                aria-label={collapsed ? item.name : undefined}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-primary"
                    : "text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {!collapsed && <span>{item.name}</span>}
              </Link>
            );

            if (collapsed) {
              return (
                <Tooltip key={item.name}>
                  <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                  <TooltipContent
                    side="right"
                    className="bg-popover border-border"
                  >
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  </TooltipContent>
                </Tooltip>
              );
            }

            return <div key={item.name}>{linkContent}</div>;
          })}
        </nav>

        {/* Resources */}
        <div className="p-2 border-t border-sidebar-border space-y-1">
          {!collapsed && <p className="px-3 pb-1 pt-2 text-xs text-sidebar-foreground/60">Resources</p>}
          {resourcesItems.map((item) => {
            const Icon = item.icon;
            const linkContent = (
              <a
                href={item.href}
                aria-label={collapsed ? item.name : undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {!collapsed && <span>{item.name}</span>}
              </a>
            );

            if (collapsed) {
              return (
                <Tooltip key={item.name}>
                  <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                  <TooltipContent
                    side="right"
                    className="bg-popover border-border"
                  >
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  </TooltipContent>
                </Tooltip>
              );
            }

            return <div key={item.name}>{linkContent}</div>;
          })}
        </div>

        {/* User dropdown and collapse toggle */}
        <div className="p-2 border-t border-sidebar-border space-y-2">
          {user && !isLoading && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  aria-label={collapsed ? user.username : undefined}
                  className={cn(
                    "w-full justify-start text-sidebar-foreground/75 hover:text-sidebar-accent-foreground hover:bg-sidebar-accent",
                    collapsed && "justify-center px-2",
                  )}
                >
                  <User className="w-4 h-4 flex-shrink-0" />
                  {!collapsed && (
                    <span className="ml-2 truncate text-sm">
                      {user.username}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align={collapsed ? "center" : "start"}
                side="top"
                className="w-56"
              >
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium">{user.username}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {user.host} / {user.database}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link
                    href="/profile"
                    className="flex items-center cursor-pointer"
                  >
                    <User className="w-4 h-4 mr-2" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="text-destructive focus:text-destructive cursor-pointer"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Collapse toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            className="w-full justify-center text-sidebar-foreground/75 hover:text-sidebar-accent-foreground"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4 mr-2" />
                <span>Collapse</span>
              </>
            )}
          </Button>
        </div>
      </aside>
    </TooltipProvider>
  );
}
