import { BlobNotFoundError, get, put } from "@vercel/blob";
import { metric } from "@vercel/functions";
import {
  EMPTY_ENVELOPE,
  MAX_STORE_BODY_BYTES,
  normalizeStoredEnvelope,
  parseShowroomPayload,
  SHOWROOM_BLOB_PATH,
  type StoredShowroomEnvelope,
} from "@/lib/showroom-envelope";

function hasBlobCredentials(): boolean {
  if (typeof process === "undefined") return false;
  const rwToken = process.env["BLOB_READ_WRITE_TOKEN"]?.trim();
  if (rwToken) return true;
  const oidcToken = process.env["VERCEL_OIDC_TOKEN"]?.trim();
  const storeId = process.env["BLOB_STORE_ID"]?.trim();
  return Boolean(oidcToken && storeId);
}

function jsonNoStore(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function readCloudEnvelope(): Promise<StoredShowroomEnvelope> {
  const startedAt = performance.now();
  try {
    const result = await get(SHOWROOM_BLOB_PATH, {
      access: "private",
      useCache: false,
    });
    if (!result || result.statusCode !== 200) {
      metric("showroom_store.read", 1, { outcome: "empty" });
      return EMPTY_ENVELOPE;
    }
    const parsed = (await new Response(result.stream).json()) as unknown;
    const envelope = normalizeStoredEnvelope(parsed);
    metric("showroom_store.read", 1, { outcome: envelope.data ? "hit" : "empty" });
    return envelope;
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      metric("showroom_store.read", 1, { outcome: "empty" });
      return EMPTY_ENVELOPE;
    }
    metric("showroom_store.read", 1, { outcome: "error" });
    throw error;
  } finally {
    metric("showroom_store.read_duration_ms", performance.now() - startedAt);
  }
}

async function writeCloudEnvelope(
  payload: ReturnType<typeof parseShowroomPayload>,
): Promise<Response> {
  if (!payload) {
    metric("showroom_store.write", 1, { outcome: "invalid" });
    return jsonNoStore(400, { error: "Invalid showroom store payload" });
  }
  const startedAt = performance.now();
  try {
    const envelope: StoredShowroomEnvelope = {
      version: Date.now(),
      data: payload,
    };
    await put(SHOWROOM_BLOB_PATH, JSON.stringify(envelope), {
      access: "private",
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    });
    metric("showroom_store.write", 1, { outcome: "success" });
    return jsonNoStore(200, envelope);
  } catch (error) {
    metric("showroom_store.write", 1, { outcome: "error" });
    throw error;
  } finally {
    metric("showroom_store.write_duration_ms", performance.now() - startedAt);
  }
}

/** Handle GET/POST /api/showroom-store requests against private Vercel Blob storage. */
export async function handleShowroomStoreRequest(request: Request): Promise<Response> {
  if (!hasBlobCredentials()) {
    return jsonNoStore(503, { error: "Shared cloud storage is not configured" });
  }

  if (request.method === "GET") {
    try {
      const envelope = await readCloudEnvelope();
      return jsonNoStore(200, envelope);
    } catch (error) {
      console.error("[showroom-store] Failed to read cloud store:", error);
      return jsonNoStore(500, { error: "Failed to read shared showroom store" });
    }
  }

  if (request.method === "POST") {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_STORE_BODY_BYTES) {
        return jsonNoStore(413, { error: "Payload too large" });
      }
    }

    const rawText = await request.text();
    const byteLength = new TextEncoder().encode(rawText).byteLength;
    if (byteLength > MAX_STORE_BODY_BYTES) {
      return jsonNoStore(413, { error: "Payload too large" });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonNoStore(400, { error: "Invalid JSON payload" });
    }

    try {
      return await writeCloudEnvelope(parseShowroomPayload(parsed));
    } catch (error) {
      console.error("[showroom-store] Failed to write cloud store:", error);
      return jsonNoStore(500, { error: "Failed to save shared showroom store" });
    }
  }

  return jsonNoStore(405, { error: "Method not allowed" });
}
