import { describe, it, expect } from "bun:test";
import { config } from "./proxy";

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
