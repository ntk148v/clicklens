import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

const realRedis = await import("./redis-client");
const realRedisExports = { ...realRedis };
const realAuth = await import("@/lib/auth");
const realAuthExports = { ...realAuth };

let active = false;
const redisGet = mock();
const redisSetEx = mock();
const redisDel = mock();

mock.module("./redis-client", () => ({
  ...realRedisExports,
  isRedisAvailable: () => (active ? true : realRedisExports.isRedisAvailable()),
  getRedisClient: async () =>
    active
      ? { get: redisGet, setEx: redisSetEx, del: redisDel }
      : realRedisExports.getRedisClient(),
}));
mock.module("@/lib/auth", () => ({
  ...realAuthExports,
  getSession: async () =>
    active
      ? { isLoggedIn: true, user: { username: "alice", clusterId: "c" } }
      : realAuthExports.getSession(),
}));

const { getCachedPermissions, invalidatePermissionCache } = await import(
  "./auth-cache"
);

describe("getCachedPermissions with Redis", () => {
  beforeEach(() => {
    active = true;
    invalidatePermissionCache();
    redisGet.mockReset();
    redisSetEx.mockReset();
    redisDel.mockReset();
  });

  afterAll(() => {
    active = false;
  });

  it("returns a Set from a Redis hit", async () => {
    redisGet.mockResolvedValue(
      JSON.stringify({ permissions: ["canDiscover"], timestamp: Date.now() }),
    );
    const { permissions, backend } = await getCachedPermissions();
    expect(backend).toBe("redis");
    expect(permissions).toBeInstanceOf(Set);
    expect(permissions.has("canDiscover")).toBe(true);
  });

  it("ignores an expired Redis entry", async () => {
    redisGet.mockResolvedValue(
      JSON.stringify({
        permissions: ["canDiscover"],
        timestamp: Date.now() - 10 * 60 * 1000,
      }),
    );
    const { permissions, backend } = await getCachedPermissions();
    expect(backend).toBe("fresh");
    expect(permissions.size).toBe(0);
  });
});
