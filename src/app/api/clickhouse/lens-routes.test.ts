import { beforeEach, describe, expect, it, mock } from "bun:test";
import { NextResponse } from "next/server";
import type { Permission } from "@/lib/auth";

const checkPermission = mock();
const createClient = mock();

const realAuth = await import("@/lib/auth");

mock.module("@/lib/auth", () => ({
  ...realAuth,
  getSession: async () => ({
    isLoggedIn: true,
    user: { username: "u" },
  }),
  getSessionLensConfig: async () => ({
    host: "h",
    username: "u",
    password: "p",
  }),
  checkPermission,
}));

mock.module("@/lib/clickhouse", () => ({
  createClient,
  isLensUserConfigured: () => true,
  isClickHouseError: () => false,
}));

export const ROUTES: Array<[string, Permission, string]> = [
  ["./queries/history/route", "canViewProcesses", "?limit=10"],
  ["./queries/running/route", "canViewProcesses", ""],
  ["./queries/analytics/route", "canViewProcesses", ""],
  ["./queries/cache/route", "canViewProcesses", ""],
  ["./tables/explorer/route", "canBrowseTables", "?database=d&table=t"],
  ["./tables/explorer/columns/route", "canBrowseTables", "?database=d&table=t"],
  ["./tables/explorer/dependencies/route", "canBrowseTables", "?database=d"],
  ["./tables/explorer/merges/route", "canBrowseTables", "?database=d&table=t"],
  [
    "./tables/explorer/mutations/route",
    "canBrowseTables",
    "?database=d&table=t",
  ],
  ["./tables/explorer/parts/route", "canBrowseTables", "?database=d&table=t"],
  ["./tables/explorer/replicas/route", "canBrowseTables", "?database=d&table=t"],
  ["./schema/table-columns/route", "canDiscover", "?database=d&table=t"],
];

describe("lens-backed routes", () => {
  beforeEach(() => {
    checkPermission.mockReset();
    createClient.mockReset();
    checkPermission.mockResolvedValue(
      NextResponse.json({ success: false, error: "denied" }, { status: 403 }),
    );
  });

  it.each(ROUTES)("%s requires %s", async (path, permission, qs) => {
    const { GET } = await import(path);
    const res = await GET(new Request(`http://localhost/x${qs}`));
    expect(res.status).toBe(403);
    expect(checkPermission).toHaveBeenCalledWith(permission);
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each(ROUTES)(
    "%s returns 500 with the standard error format",
    async (path, _permission, qs) => {
      checkPermission.mockResolvedValue(null);
      createClient.mockReturnValue({
        query: mock().mockRejectedValue(new Error("boom")),
      });
      const { GET } = await import(path);
      const res = await GET(new Request(`http://localhost/x${qs}`));
      expect(res.status).toBe(500);
      expect((await res.json()).error).toMatchObject({
        code: expect.any(Number),
        type: expect.any(String),
        userMessage: expect.any(String),
      });
    },
  );
});
