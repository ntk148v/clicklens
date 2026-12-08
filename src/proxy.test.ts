import { describe, it, expect } from "bun:test";
import { NextRequest } from "next/server";
import { config, proxy } from "./proxy";

describe("proxy matcher", () => {
  it("runs the auth guard for api prefetch requests", () => {
    const api = config.matcher.find((m) => m.source === "/api/:path*");
    expect(api).toBeDefined();
    expect(api!.missing).toBeUndefined();
  });

  it("excludes api routes from the page matcher", () => {
    const page = config.matcher.find((m) => m.source.startsWith("/((?!"));
    expect(page).toBeDefined();
    expect(page!.source).toContain("(?!api/");
    expect(page!.missing).toBeDefined();
  });
});

describe("development security policy", () => {
  it("allows webpack's development bundles to execute", async () => {
    const original = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "development";
      const response = await proxy(new NextRequest("http://localhost/"));
      expect(response.headers.get("content-security-policy")).toContain("'unsafe-eval'");
    } finally {
      process.env.NODE_ENV = original;
    }
  });

  it("does not allow eval in production", async () => {
    const original = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      const response = await proxy(new NextRequest("http://localhost/"));
      expect(response.headers.get("content-security-policy")).not.toContain("'unsafe-eval'");
    } finally {
      process.env.NODE_ENV = original;
    }
  });
});
