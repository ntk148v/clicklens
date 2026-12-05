import { describe, expect, it, mock, beforeEach } from "bun:test";
import { POST } from "./route";

// Mock dependencies
const mockGetSessionClickHouseConfig = mock();
const mockCheckPermission = mock();
const mockCreateClient = mock();
const mockQueryStream = mock();
const mockRequireCsrf = mock();

// Mock module imports
mock.module("@/lib/auth", () => ({
  getSessionClickHouseConfig: mockGetSessionClickHouseConfig,
  checkPermission: mockCheckPermission,
}));

mock.module("@/lib/auth/csrf", () => ({
  requireCsrf: mockRequireCsrf,
}));

mock.module("@/lib/clickhouse", () => ({
  createClient: mockCreateClient,
}));

import { NextRequest } from "next/server";

// Mock Request
const createRequest = (body: unknown) =>
  new Request("http://localhost/api/clickhouse/query", {
    method: "POST",
    body: JSON.stringify(body),
  }) as unknown as NextRequest;

// Helper to consume stream and return chunks
async function consumeStreamChunks(res: Response) {
  if (!res.body) return [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(decoder.decode(value));
  }
  return chunks;
}

// Helper to simulate ClickHouse stream
async function* mockStreamGenerator(data: unknown[]) {
  // First chunk: columns (wrapped as a batch of 1 row)
  yield [["id", "name"]];
  // Second chunk: types
  yield [["UInt64", "String"]];
  // Data chunks
  for (const item of data) {
    yield [item];
  }
}

describe("Query API Route (Streaming)", () => {
  beforeEach(() => {
    mockGetSessionClickHouseConfig.mockReset();
    mockCheckPermission.mockReset();
    mockCreateClient.mockReset();
    mockQueryStream.mockReset();
    mockRequireCsrf.mockReset();

    // Default: permission check passes (returns null = authorized)
    mockCheckPermission.mockResolvedValue(null);
    mockRequireCsrf.mockResolvedValue(null);

    // Default valid session
    mockGetSessionClickHouseConfig.mockResolvedValue({
      host: "localhost",
      username: "testuser",
    });

    // Default client mock
    mockCreateClient.mockReturnValue({
      queryStream: mockQueryStream,
    });
  });

  it("should batch rows into chunks of 1000", async () => {
    // Generate 2500 rows
    const totalRows = 2500;
    const mockData = Array.from({ length: totalRows }, (_, i) => ({
      id: i,
      name: `Row ${i}`,
    }));

    mockQueryStream.mockResolvedValue({
      stream: () => mockStreamGenerator(mockData),
    });

    const req = createRequest({ sql: "SELECT * FROM test" });
    const res = await POST(req);

    expect(res.status).toBe(200);

    const rawChunks = await consumeStreamChunks(res);
    const fullOutput = rawChunks.join("");
    const lines = fullOutput.split("\n").filter(Boolean);

    // Verify output structure
    // Line 1: Meta
    const meta = JSON.parse(lines[0]);
    expect(meta.type).toBe("meta");

    // Subsequent lines: Data batches or progress
    const dataLines = lines.filter((l) => JSON.parse(l).type === "data");
    
    // Check batch sizes
    // We expect 2 batches of 1000 and 1 batch of 500
    // Note: progress events might be interleaved
    let totalReceived = 0;
    for (const line of dataLines) {
      const parsed = JSON.parse(line);
      const batchSize = parsed.data.length;
      totalReceived += batchSize;
      
      // Batch size should be <= 1000
      expect(batchSize).toBeLessThanOrEqual(1000);
    }

    expect(totalReceived).toBe(totalRows);
    
    // Expect at least 3 data batches (1000, 1000, 500)
    expect(dataLines.length).toBeGreaterThanOrEqual(3);
  });

  it("should handle small result sets (no batching needed)", async () => {
    const mockData = [{ id: 1, name: "Test" }];

    mockQueryStream.mockResolvedValue({
      stream: () => mockStreamGenerator(mockData),
    });

    const req = createRequest({ sql: "SELECT * FROM test LIMIT 1" });
    const res = await POST(req);

    expect(res.status).toBe(200);

    const rawChunks = await consumeStreamChunks(res);
    const fullOutput = rawChunks.join("");
    const lines = fullOutput.split("\n").filter(Boolean);

    const dataLines = lines.filter((l) => JSON.parse(l).type === "data");
    expect(dataLines.length).toBe(1);
    expect(JSON.parse(dataLines[0]).data.length).toBe(1);
  });

  it("passes an abort signal and the cancel setting to ClickHouse", async () => {
    mockQueryStream.mockResolvedValue({
      stream: () => mockStreamGenerator([{ id: 1 }]),
    });
    const res = await POST(createRequest({ sql: "SELECT 1" }));
    await consumeStreamChunks(res);
    const opts = mockQueryStream.mock.calls[0][1];
    expect(opts.abort_signal).toBeInstanceOf(AbortSignal);
    expect(
      opts.clickhouse_settings.cancel_http_readonly_queries_on_client_close,
    ).toBe(1);
  });

  it("aborts the ClickHouse request when the client cancels the stream", async () => {
    mockQueryStream.mockImplementation(
      async (_sql: string, opts: { abort_signal: AbortSignal }) => ({
        stream: async function* () {
          await new Promise<void>((resolve) => {
            opts.abort_signal.addEventListener("abort", () => resolve());
          });
          yield* [];
        },
      }),
    );
    const res = await POST(createRequest({ sql: "SELECT 1" }));
    await res.body!.getReader().cancel();
    expect(mockQueryStream.mock.calls[0][1].abort_signal.aborted).toBe(true);
  });

  it("keeps the done message when the row limit aborts the query", async () => {
    const MAX_ROWS = 500000;
    mockQueryStream.mockImplementation(
      async (_sql: string, opts: { abort_signal: AbortSignal }) => ({
        stream: () => {
          const chunks: unknown[] = [
            [["id"]],
            [["UInt64"]],
            Array.from({ length: MAX_ROWS + 1 }, (_, i) => [i]),
          ];
          let n = 0;
          return {
            [Symbol.asyncIterator]() {
              return this;
            },
            async next() {
              return n < chunks.length
                ? { value: chunks[n++], done: false }
                : { value: undefined, done: true };
            },
            async return() {
              if (opts.abort_signal.aborted) {
                throw new DOMException("aborted", "AbortError");
              }
              return { value: undefined, done: true };
            },
          };
        },
      }),
    );
    const res = await POST(createRequest({ sql: "SELECT 1" }));
    const lines = (await consumeStreamChunks(res))
      .join("")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));

    expect(mockQueryStream.mock.calls[0][1].abort_signal.aborted).toBe(true);
    expect(lines.some((l) => l.type === "error")).toBe(false);
    const last = lines.at(-1);
    expect(last.type).toBe("done");
    expect(last.limit_reached).toBe(true);
    const total = lines
      .filter((l) => l.type === "data")
      .reduce((n, l) => n + l.data.length, 0);
    expect(total).toBe(MAX_ROWS);
  });
});
