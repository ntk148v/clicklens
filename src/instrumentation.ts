export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.REDIS_URL) {
    return;
  }

  try {
    const { getRedisClient } = await import("@/lib/cache/redis-client");
    await getRedisClient();
  } catch (error) {
    console.error("[instrumentation] Redis connection failed:", error);
  }
}
