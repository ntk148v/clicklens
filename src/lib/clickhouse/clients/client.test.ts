import { afterEach, beforeEach, describe, it, expect, mock, spyOn } from "bun:test";
import https from "https";
import * as clickhouse from "@clickhouse/client";
import { ClickHouseClientImpl } from "./client";

interface RecordedOptions {
  http_agent?: unknown;
  request_timeout?: number;
}

const recordedOptions: RecordedOptions[] = [];
const officialQuery = mock(async (_params: unknown) => ({
  json: async () => ({ data: [], meta: [], rows: 0, statistics: {} }),
  query_id: "q",
}));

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
  beforeEach(() => {
    officialQuery.mockClear();
    spyOn(clickhouse, "createClient").mockImplementation((options) => {
      recordedOptions.push(options);
      return { close: async () => {}, query: officialQuery } as unknown as ReturnType<typeof clickhouse.createClient>;
    });
  });

  afterEach(() => {
    spyOn(clickhouse, "createClient").mockRestore();
    recordedOptions.length = 0;
  });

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

  it("converts a millisecond timeout to max_execution_time seconds", async () => {
    await new ClickHouseClientImpl(base).query("SELECT 1", { timeout: 30_000 });
    const arg = officialQuery.mock.calls[0][0] as {
      clickhouse_settings: { max_execution_time: number };
    };
    expect(arg.clickhouse_settings.max_execution_time).toBe(30);
  });
});
