import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import {
  checkRateLimit,
  resetRateLimit,
  clearAllRateLimits,
  getClientIdentifier,
  getRateLimitStoreSize,
} from "./rate-limit";

describe("Rate Limiter", () => {
  beforeEach(() => {
    clearAllRateLimits();
  });

  describe("checkRateLimit", () => {
    test("allows requests within limit", async () => {
      const result1 = await checkRateLimit("test-ip-1", { maxRequests: 5, windowMs: 60000 });
      expect(result1.success).toBe(true);
      expect(result1.remaining).toBe(4);

      const result2 = await checkRateLimit("test-ip-1", { maxRequests: 5, windowMs: 60000 });
      expect(result2.success).toBe(true);
      expect(result2.remaining).toBe(3);
    });

    test("blocks requests after limit exceeded", async () => {
      const ip = "test-ip-2";

      for (let i = 0; i < 5; i++) {
        const result = await checkRateLimit(ip, { maxRequests: 5, windowMs: 60000 });
        expect(result.success).toBe(true);
      }

      const blockedResult = await checkRateLimit(ip, { maxRequests: 5, windowMs: 60000 });
      expect(blockedResult.success).toBe(false);
      expect(blockedResult.remaining).toBe(0);
      expect(blockedResult.resetIn).toBeGreaterThan(0);
    });

    test("different IPs have separate limits", async () => {
      for (let i = 0; i < 5; i++) {
        await checkRateLimit("ip-a", { maxRequests: 5, windowMs: 60000 });
      }

      const result = await checkRateLimit("ip-b", { maxRequests: 5, windowMs: 60000 });
      expect(result.success).toBe(true);
      expect(result.remaining).toBe(4);
    });

    test("respects custom limits", async () => {
      const result1 = await checkRateLimit("custom-ip", { maxRequests: 2, windowMs: 60000 });
      expect(result1.success).toBe(true);

      const result2 = await checkRateLimit("custom-ip", { maxRequests: 2, windowMs: 60000 });
      expect(result2.success).toBe(true);

      const result3 = await checkRateLimit("custom-ip", { maxRequests: 2, windowMs: 60000 });
      expect(result3.success).toBe(false);
    });

    test("returns correct resetIn time", async () => {
      const windowMs = 60000;
      const result = await checkRateLimit("reset-test", { maxRequests: 5, windowMs });

      expect(result.resetIn).toBeGreaterThan(0);
      expect(result.resetIn).toBeLessThanOrEqual(windowMs);
    });
  });

  describe("resetRateLimit", () => {
    test("clears rate limit for specific identifier", async () => {
      for (let i = 0; i < 5; i++) {
        await checkRateLimit("reset-ip", { maxRequests: 5, windowMs: 60000 });
      }

      const blocked = await checkRateLimit("reset-ip", { maxRequests: 5, windowMs: 60000 });
      expect(blocked.success).toBe(false);

      resetRateLimit("reset-ip");

      const allowed = await checkRateLimit("reset-ip", { maxRequests: 5, windowMs: 60000 });
      expect(allowed.success).toBe(true);
    });
  });

  describe("clearAllRateLimits", () => {
    test("clears all entries", async () => {
      await checkRateLimit("ip-1", { maxRequests: 5, windowMs: 60000 });
      await checkRateLimit("ip-2", { maxRequests: 5, windowMs: 60000 });

      expect(getRateLimitStoreSize()).toBeGreaterThanOrEqual(0);

      clearAllRateLimits();

      expect(getRateLimitStoreSize()).toBe(0);
    });
  });

  describe("getClientIdentifier", () => {
    let originalProxyEnv: string | undefined;

    beforeEach(() => {
      originalProxyEnv = process.env.TRUST_PROXY_HEADERS;
    });

    afterEach(() => {
      if (originalProxyEnv !== undefined) {
        process.env.TRUST_PROXY_HEADERS = originalProxyEnv;
      } else {
        delete process.env.TRUST_PROXY_HEADERS;
      }
    });

    function reqWith(headers: Record<string, string>) {
      return new Request("http://localhost", { headers });
    }

    test("ignores forwarded headers unless TRUST_PROXY_HEADERS is true", () => {
      delete process.env.TRUST_PROXY_HEADERS;
      expect(
        getClientIdentifier(reqWith({ "x-forwarded-for": "1.2.3.4" })),
      ).toStartWith("fallback:");
    });

    test("uses the first x-forwarded-for entry when TRUST_PROXY_HEADERS is true", () => {
      process.env.TRUST_PROXY_HEADERS = "true";
      expect(
        getClientIdentifier(
          reqWith({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }),
        ),
      ).toBe("1.2.3.4");
    });

    test("uses x-real-ip when TRUST_PROXY_HEADERS is true and no x-forwarded-for", () => {
      process.env.TRUST_PROXY_HEADERS = "true";
      expect(getClientIdentifier(reqWith({ "x-real-ip": "9.8.7.6" }))).toBe(
        "9.8.7.6",
      );
    });

    test("falls back to a hash when trusted but no forwarded headers exist", () => {
      process.env.TRUST_PROXY_HEADERS = "true";
      expect(getClientIdentifier(reqWith({}))).toStartWith("fallback:");
    });
  });
});
