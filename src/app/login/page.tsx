"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { fetchApi } from "@/lib/api/client";
import { withBasePath } from "@/lib/base-path";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { AlertCircle, Loader2, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [clusters, setClusters] = useState<{ id: string; label: string }[]>([]);
  const [selectedCluster, setSelectedCluster] = useState<string>("");

  // Check if already logged in
  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await fetchApi("/api/auth/session");
        const data = await response.json();
        if (data.isLoggedIn) {
          router.push("/");
        }
      } catch {
        // Ignore errors, just show login form
      } finally {
        setIsLoading(false);
      }
    };
    checkSession();

    // Fetch available clusters
    fetchApi("/api/auth/clusters")
      .then(async (r) => {
        if (!r.ok) {
          // Server returned an error — single-cluster or misconfigured, no dropdown
          return;
        }
        const data = await r.json();
        if (data.success && data.clusters) {
          setClusters(data.clusters);
          if (data.defaultClusterId) {
            setSelectedCluster(data.defaultClusterId);
          } else if (data.clusters.length > 0) {
            setSelectedCluster(data.clusters[0].id);
          }
        }
      })
      .catch(() => {
        // Network error — single-cluster setup, no dropdown
      });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetchApi("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.username,
          password: formData.password,
          clusterId: selectedCluster || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        router.push("/");
      } else {
        setError(data.error || "Login failed");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange =
    (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setFormData((prev) => ({ ...prev, [field]: e.target.value }));
      setError(null);
    };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md shadow-stack">
        <CardHeader className="px-8 pt-8 text-center">
          <div className="mx-auto w-12 h-12 flex items-center justify-center mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={withBasePath("/logo.png")}
              alt="ClickLens Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <CardTitle className="text-2xl">ClickLens</CardTitle>
          <CardDescription>
            Sign in with your ClickHouse credentials
          </CardDescription>
        </CardHeader>
        <CardContent className="px-8 pb-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-md border text-sm status-critical bg-status-critical border-status-critical">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <Label htmlFor="username" className="block mb-3">
                Username
              </Label>
              <Input
                id="username"
                placeholder="Enter username"
                value={formData.username}
                onChange={handleChange("username")}
                required
                autoComplete="username"
              />
            </div>

            <div>
              <Label htmlFor="password" className="block mb-3">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={formData.password}
                  onChange={handleChange("password")}
                  autoComplete="current-password"
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                  aria-label={showPassword ? "Hide characters" : "Show characters"}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>

            {clusters.length > 1 && (
              <div>
                <Label htmlFor="cluster" className="block mb-3">
                  Cluster
                </Label>
                <Select
                  value={selectedCluster}
                  onValueChange={setSelectedCluster}
                >
                  <SelectTrigger id="cluster">
                    <SelectValue placeholder="Select a cluster" />
                  </SelectTrigger>
                  <SelectContent>
                    {clusters.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Connecting...
                </>
              ) : (
                "Sign In"
              )}
            </Button>
          </form>

          <p className="mt-6 text-xs leading-5 text-muted-foreground">
            Your credentials are verified against the ClickHouse server and
            stored securely.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
