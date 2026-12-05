import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { NextRequest } from "next/server";

const command = mock();

mock.module("@/lib/auth", () => ({
  getSessionClickHouseConfig: async () => ({
    host: "h",
    username: "u",
    password: "p",
  }),
}));
mock.module("@/lib/auth/csrf", () => ({ requireCsrf: async () => null }));
mock.module("@/lib/clickhouse", () => ({
  createClient: () => ({ command, query: mock() }),
  isClickHouseError: () => false,
}));
mock.module("@/lib/clickhouse/cluster", () => ({
  getClusterName: async () => null,
}));

const { POST } = await import("./route");
const req = () => ({}) as unknown as NextRequest;

describe("feature-roles POST", () => {
  beforeEach(() => command.mockReset());

  it("reports a role as failed when one of its grants fails", async () => {
    command.mockImplementation(async (sql: string) => {
      if (sql.startsWith("GRANT")) throw new Error("x");
    });
    const res = await POST(req());
    const body = await res.json();
    expect(res.status).toBe(207);
    expect(body.created).toEqual([]);
    expect(body.failed.length).toBeGreaterThan(0);
  });

  it("returns 200 when every role succeeds", async () => {
    command.mockResolvedValue(undefined);
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect((await res.json()).failed).toEqual([]);
  });
});
