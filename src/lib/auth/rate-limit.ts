/**
 * Rate Limiter - Re-exports from hybrid implementation
 *
 * @deprecated Use @/lib/cache/rate-limit directly for new code
 */

export {
  checkRateLimit,
  resetRateLimit,
  clearAllRateLimits,
  getRateLimitStoreSize,
  type RateLimitResult,
} from "@/lib/cache/rate-limit";

/**
 * Get client identifier from request.
 *
 * X-Forwarded-For / X-Real-IP are client-controlled unless a trusted reverse
 * proxy overwrites them. They are read only when TRUST_PROXY_HEADERS=true.
 * Otherwise the identifier is a hash of request signals.
 */
export function getClientIdentifier(request: Request): string {
  if (process.env.TRUST_PROXY_HEADERS === "true") {
    const forwardedFor = request.headers.get("x-forwarded-for");
    if (forwardedFor) {
      // First IP in the chain is the original client
      const first = forwardedFor.split(",")[0].trim();
      if (first) return first;
    }

    const realIp = request.headers.get("x-real-ip");
    if (realIp) {
      return realIp;
    }
  }

  // Fallback: combine multiple request signals to make bucket rotation harder.
  const ua = request.headers.get("user-agent") || "";
  const lang = request.headers.get("accept-language") || "";
  const encoding = request.headers.get("accept-encoding") || "";
  const connection = request.headers.get("connection") || "";
  return `fallback:${simpleHash(ua + lang + encoding + connection)}`;
}

/**
 * Simple non-cryptographic hash for generating deterministic identifiers.
 * Not used for security — only for rate-limit bucket assignment.
 */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return hash.toString(36);
}
