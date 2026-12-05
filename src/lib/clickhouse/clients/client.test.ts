import { describe, it, expect, mock } from "bun:test";
import https from "https";

interface RecordedOptions {
  http_agent?: unknown;
  request_timeout?: number;
}

const recordedOptions: RecordedOptions[] = [];

mock.module("@clickhouse/client", () => ({
  createClient: (options: RecordedOptions) => {
    recordedOptions.push(options);
    return { close: async () => {} };
  },
}));

const { ClickHouseClientImpl } = await import("./client");

const base = {
  host: "h",
  port: 8123,
  secure: false,
  verifySsl: true,
  username: "u",
  password: "a",
  database: "default",
};

describe("ClickHouseClientImpl", () => {
  it("disables certificate checks when secure and verifySsl is false", () => {
    new ClickHouseClientImpl({ ...base, secure: true, verifySsl: false });
    const agent = recordedOptions.at(-1)!.http_agent as https.Agent;
    expect(agent).toBeInstanceOf(https.Agent);
    expect(agent.options.rejectUnauthorized).toBe(false);
  });

  it("uses the default agent when verifySsl is true", () => {
    new ClickHouseClientImpl({ ...base, secure: true, verifySsl: true });
    expect(recordedOptions.at(-1)!.http_agent).toBeUndefined();
  });

  it("applies requestTimeoutMs", () => {
    new ClickHouseClientImpl(base, { requestTimeoutMs: 10_000 });
    expect(recordedOptions.at(-1)!.request_timeout).toBe(10_000);
  });

  it("defaults the request timeout to 300s", () => {
    new ClickHouseClientImpl(base);
    expect(recordedOptions.at(-1)!.request_timeout).toBe(300_000);
  });

  it("close() closes the official client", async () => {
    await expect(new ClickHouseClientImpl(base).close()).resolves.toBeUndefined();
  });
});
