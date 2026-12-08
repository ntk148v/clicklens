/**
 * ClickHouse Client Factory
 * Creates or retrieves a cached ClickHouse client using @clickhouse/client (HTTP interface).
 * Clients are cached by (host, port, secure, verifySsl, username, password hash, database, settings)
 * to enable HTTP keep-alive reuse.
 */

import { createHash } from "crypto";
import { type ClickHouseConfig } from "./config";
import { type ClickHouseClient } from "./clients/types";
import { ClickHouseClientImpl } from "./clients/client";

// Re-export types
export * from "./clients/types";
export { ClickHouseClientImpl } from "./clients/client";

const CLIENT_CACHE_TTL_MS = parseInt(process.env.CLIENT_CACHE_TTL_MS || "300000", 10); // 5 minutes default
const MAX_CACHED_CLIENTS = parseInt(process.env.MAX_CACHED_CLIENTS || "50", 10);
const CLEANUP_INTERVAL_MS = 60 * 1000; // Cleanup every minute

interface CachedEntry {
  client: ClickHouseClient;
  lastUsed: number;
  createdAt: number;
}

const clientCache = new Map<string, CachedEntry>();

// Periodic cleanup interval
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

function startCleanupInterval(): void {
  if (cleanupInterval) return;

  cleanupInterval = setInterval(() => {
    evictStaleClients();
  }, CLEANUP_INTERVAL_MS);

  // Don't prevent process exit
  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }
}

function buildCacheKey(config: ClickHouseConfig): string {
  const settingsKey = config.settings
    ? JSON.stringify(config.settings)
    : "";
  const passwordHash = createHash("sha256")
    .update(config.password ?? "")
    .digest("hex");
  return `${config.host}:${config.port}:${config.secure}:${config.verifySsl}:${config.username}:${passwordHash}:${config.database || "default"}:${settingsKey}`;
}

/** Close a client in the background. Close errors must never escape. */
function closeQuietly(client: ClickHouseClient): void {
  try {
    const { close } = client as ClickHouseClientImpl & {
      close?: () => Promise<void> | void;
    };
    void Promise.resolve(close?.call(client)).catch(() => {});
  } catch {
    // Ignore synchronous close errors
  }
}

function evictStaleClients(): void {
  const now = Date.now();
  const keysToDelete: string[] = [];

  for (const [key, entry] of clientCache) {
    // Evict if stale or if entry is too old (even if recently used)
    if (
      now - entry.lastUsed > CLIENT_CACHE_TTL_MS ||
      now - entry.createdAt > CLIENT_CACHE_TTL_MS * 2
    ) {
      keysToDelete.push(key);
    }
  }

  // Delete stale entries
  for (const key of keysToDelete) {
    const entry = clientCache.get(key);
    if (entry) {
      // Close underlying connection if possible
      closeQuietly(entry.client);
      clientCache.delete(key);
    }
  }

  // If still over limit, evict oldest by lastUsed
  if (clientCache.size > MAX_CACHED_CLIENTS) {
    const sorted = [...clientCache.entries()].sort(
      (a, b) => a[1].lastUsed - b[1].lastUsed,
    );
    const toEvict = sorted.slice(0, sorted.length - MAX_CACHED_CLIENTS);

    for (const [key, entry] of toEvict) {
      closeQuietly(entry.client);
      clientCache.delete(key);
    }
  }
}

/**
 * Create or retrieve a cached ClickHouse client.
 * Clients with the same connection config (see buildCacheKey) reuse HTTP connections.
 */
export function createClient(config: ClickHouseConfig): ClickHouseClient {
  const resolvedConfig = config;

  const key = buildCacheKey(resolvedConfig);
  const cached = clientCache.get(key);

  if (cached) {
    cached.lastUsed = Date.now();
    return cached.client;
  }

  // Start periodic cleanup
  startCleanupInterval();

  // Evict before adding new client
  evictStaleClients();

  const client = new ClickHouseClientImpl(resolvedConfig);
  clientCache.set(key, {
    client,
    lastUsed: Date.now(),
    createdAt: Date.now(),
  });
  return client;
}

/**
 * Create a new, uncached ClickHouse client.
 * The caller must call close() when done.
 */
export function createUncachedClient(
  config: ClickHouseConfig,
  options?: { requestTimeoutMs?: number },
): ClickHouseClientImpl {
  return new ClickHouseClientImpl(config, options);
}

/** Clear all cached clients (useful for testing). */
export function clearClientCache(): void {
  // Close all connections before clearing
  for (const [, entry] of clientCache) {
    closeQuietly(entry.client);
  }
  clientCache.clear();

  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
}

/**
 * Get cache statistics for monitoring
 */
export function getClientCacheStats(): {
  size: number;
  maxSize: number;
  oldestEntryAge: number;
} {
  const now = Date.now();
  let oldestAge = 0;

  for (const entry of clientCache.values()) {
    const age = now - entry.lastUsed;
    if (age > oldestAge) oldestAge = age;
  }

  return {
    size: clientCache.size,
    maxSize: MAX_CACHED_CLIENTS,
    oldestEntryAge: oldestAge,
  };
}
