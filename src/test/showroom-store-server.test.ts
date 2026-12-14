import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_ENVELOPE,
  normalizeStoredEnvelope,
  parseShowroomPayload,
  SHOWROOM_BLOB_PATH,
} from "@/lib/showroom-envelope";

const { getMock, putMock, metricMock, MockBlobNotFoundError } = vi.hoisted(() => ({
  getMock: vi.fn(),
  putMock: vi.fn(),
  metricMock: vi.fn(),
  MockBlobNotFoundError: class extends Error {},
}));

vi.mock("@vercel/blob", () => ({
  BlobNotFoundError: MockBlobNotFoundError,
  get: getMock,
  put: putMock,
}));

vi.mock("@vercel/functions", () => ({
  metric: metricMock,
}));

import { handleShowroomStoreRequest } from "@/lib/vercel-showroom-store";

describe("showroom-envelope validation helpers", () => {
  it("normalizes valid payloads and falls back safely on invalid shapes", () => {
    expect(parseShowroomPayload(null)).toBeNull();
    expect(parseShowroomPayload({ items: "bad", movements: [] })).toBeNull();
    expect(
      parseShowroomPayload({ items: [], movements: [], saleDetails: [], bookings: null }),
    ).toEqual({
      items: [],
      movements: [],
      saleDetails: {},
      bookings: [],
    });

    expect(normalizeStoredEnvelope({ version: 123, data: null })).toEqual(EMPTY_ENVELOPE);
    expect(
      normalizeStoredEnvelope({
        version: 456,
        data: { items: [{ id: "1" }], movements: [], saleDetails: { a: {} }, bookings: [] },
      }),
    ).toEqual({
      version: 456,
      data: { items: [{ id: "1" }], movements: [], saleDetails: { a: {} }, bookings: [] },
    });
  });
});

describe("handleShowroomStoreRequest with Vercel Blob", () => {
  beforeEach(() => {
    getMock.mockReset();
    putMock.mockReset();
    metricMock.mockReset();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_test_token");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 503 when Blob storage credentials are absent", async () => {
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    vi.stubEnv("BLOB_STORE_ID", "");

    const res = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store"),
    );
    expect(res.status).toBe(503);
  });

  it("reads uncached private Blob snapshots and handles missing blobs as empty", async () => {
    getMock.mockResolvedValueOnce(null);
    const emptyRes = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store"),
    );
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.headers.get("cache-control")).toBe("no-store");
    expect(await emptyRes.json()).toEqual(EMPTY_ENVELOPE);
    expect(getMock).toHaveBeenCalledWith(SHOWROOM_BLOB_PATH, {
      access: "private",
      useCache: false,
    });

    getMock.mockRejectedValueOnce(new MockBlobNotFoundError("missing"));
    const notFoundRes = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store"),
    );
    expect(notFoundRes.status).toBe(200);
    expect(await notFoundRes.json()).toEqual(EMPTY_ENVELOPE);

    const saved = {
      version: 999,
      data: { items: [{ id: "bike-1" }], movements: [], saleDetails: {}, bookings: [] },
    };
    getMock.mockResolvedValueOnce({
      statusCode: 200,
      stream: new Response(JSON.stringify(saved)).body,
    });
    const hitRes = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store"),
    );
    expect(hitRes.status).toBe(200);
    expect(await hitRes.json()).toEqual(saved);
  });

  it("writes validated snapshots to private Blob with overwrite enabled and rejects invalid payloads", async () => {
    putMock.mockResolvedValueOnce({ url: "https://blob.vercel-storage.com/showroom-store.json" });

    const invalidRes = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: "invalid" }),
      }),
    );
    expect(invalidRes.status).toBe(400);

    const payload = {
      items: [{ id: "bike-1", quantity: 3 }],
      movements: [{ id: "mov-1" }],
      saleDetails: {},
      bookings: [],
    };
    const okRes = await handleShowroomStoreRequest(
      new Request("https://app.vercel.app/api/showroom-store", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    expect(okRes.status).toBe(200);
    const json = (await okRes.json()) as { version: number; data: typeof payload };
    expect(json.data).toEqual(payload);
    expect(putMock).toHaveBeenCalledWith(
      SHOWROOM_BLOB_PATH,
      expect.stringContaining('"bike-1"'),
      expect.objectContaining({
        access: "private",
        allowOverwrite: true,
        contentType: "application/json",
      }),
    );
  });
});
