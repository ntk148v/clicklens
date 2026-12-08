import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";

const realRedis = await import("@/lib/cache/redis-client");
const realExports = { ...realRedis };

let active = false;
const getRedisClient = mock();

mock.module("@/lib/cache/redis-client", () => ({
  ...realExports,
  getRedisClient: (...args: unknown[]) =>
    active ? getRedisClient(...args) : realExports.getRedisClient(),
}));

const { register } = await import("./instrumentation");

const savedRuntime = process.env.NEXT_RUNTIME;
const savedUrl = process.env.REDIS_URL;

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

describe("register", () => {
  beforeEach(() => {
    active = true;
    getRedisClient.mockReset();
    getRedisClient.mockResolvedValue({});
    process.env.NEXT_RUNTIME = "nodejs";
  });

  afterEach(() => {
    active = false;
    restore("NEXT_RUNTIME", savedRuntime);
    restore("REDIS_URL", savedUrl);
  });

  afterAll(() => {
    active = false;
  });

  it("connects to Redis when REDIS_URL is set", async () => {
    process.env.REDIS_URL = "redis://r:6379";
    await register();
    expect(getRedisClient).toHaveBeenCalledTimes(1);
  });

  it("does nothing without REDIS_URL", async () => {
    delete process.env.REDIS_URL;
    await register();
    expect(getRedisClient).not.toHaveBeenCalled();
  });

  it("does nothing outside the nodejs runtime", async () => {
    process.env.REDIS_URL = "redis://r:6379";
    process.env.NEXT_RUNTIME = "edge";
    await register();
    expect(getRedisClient).not.toHaveBeenCalled();
  });

  it("logs a connection error without throwing", async () => {
    process.env.REDIS_URL = "redis://r:6379";
    getRedisClient.mockRejectedValue(new Error("down"));
    const spy = mock(() => {});
    const orig = console.error;
    console.error = spy;
    try {
      await register();
    } finally {
      console.error = orig;
    }
    expect(spy).toHaveBeenCalled();
  });
});
