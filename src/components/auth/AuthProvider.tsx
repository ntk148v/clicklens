"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { fetchApi } from "@/lib/api/client";
import { useSqlBrowserStore } from "@/lib/store/sql-browser";
import { useTabsStore } from "@/lib/store/tabs";

interface User {
  host: string;
  username: string;
  database: string;
}

interface Permissions {
  canManageUsers: boolean;
  canViewProcesses: boolean;
  canKillQueries: boolean;
  canViewCluster: boolean;
  canBrowseTables: boolean;
  canExecuteQueries: boolean;
  canDiscover: boolean;
  canViewSettings: boolean;
  canViewSystemLogs: boolean;
  canViewServerLogs: boolean;
  canViewCrashLogs: boolean;
  canViewSessionLogs: boolean;
  accessibleDatabases: string[];
}

interface AuthContextType {
  user: User | null;
  permissions: Permissions | null;
  csrfToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (
    credentials: LoginCredentials
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

interface LoginCredentials {
  host: string;
  port: number;
  username: string;
  password: string;
  database?: string;
  protocol?: "http" | "https";
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const fetchPermissions = useCallback(async () => {
    try {
      const response = await fetchApi("/api/auth/permissions");
      const data = await response.json();

      if (data.success && data.permissions) {
        setPermissions({
          canManageUsers: data.permissions.canManageUsers,
          canViewProcesses: data.permissions.canViewProcesses,
          canKillQueries: data.permissions.canKillQueries,
          canViewCluster: data.permissions.canViewCluster,
          canBrowseTables: data.permissions.canBrowseTables,
          canExecuteQueries: data.permissions.canExecuteQueries,
          canDiscover: data.permissions.canDiscover,
          canViewSettings: data.permissions.canViewSettings,
          canViewSystemLogs: data.permissions.canViewSystemLogs,
          canViewServerLogs: data.permissions.canViewServerLogs,
          canViewCrashLogs: data.permissions.canViewCrashLogs,
          canViewSessionLogs: data.permissions.canViewSessionLogs,
          accessibleDatabases: data.permissions.accessibleDatabases || [],
        });
      }
    } catch (error) {
      console.error("Failed to fetch permissions:", error);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetchApi("/api/auth/session");
      const data = await response.json();

      if (data.isLoggedIn && data.user) {
        setUser(data.user);
        setCsrfToken(data.csrfToken || null);
        // Fetch permissions after session is confirmed
        await fetchPermissions();
      } else {
        setUser(null);
        setPermissions(null);
        setCsrfToken(null);
      }
    } catch (error) {
      console.error("Failed to fetch session:", error);
      setUser(null);
      setPermissions(null);
      setCsrfToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [fetchPermissions]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Redirect to login if not authenticated (except on login page)
  useEffect(() => {
    if (!isLoading && !user && pathname !== "/login") {
      router.push("/login");
    }
  }, [isLoading, user, pathname, router]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      try {
        const response = await fetchApi("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(credentials),
        });

        const data = await response.json();

        if (data.success) {
          await refresh();
          router.push("/");
          return { success: true };
        } else {
          return { success: false, error: data.error };
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : "Login failed",
        };
      }
    },
    [refresh, router]
  );

  const logout = useCallback(async () => {
    try {
      await fetchApi("/api/auth/logout", {
        method: "POST",
        headers: csrfToken ? { "x-csrf-token": csrfToken } : {},
      });
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      // Always reset local state and redirect, even when the server
      // rejects the logout (e.g. 403 on an expired CSRF token).
      setUser(null);
      setPermissions(null);
      setCsrfToken(null);

      // Clear client-side stores
      useSqlBrowserStore.getState().reset();
      useTabsStore.getState().reset();

      router.push("/login");
    }
  }, [csrfToken, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        csrfToken,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
