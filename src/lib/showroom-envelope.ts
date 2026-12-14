export const SHARED_STORE_PATH = "/api/showroom-store";
export const SHOWROOM_BLOB_PATH = "showroom-store.json";
export const MAX_STORE_BODY_BYTES = 5 * 1024 * 1024;

export interface ShowroomDataPayload {
  items: unknown[];
  movements: unknown[];
  saleDetails: Record<string, unknown>;
  bookings: unknown[];
}

export interface StoredShowroomEnvelope {
  version: number;
  data: ShowroomDataPayload | null;
}

export const EMPTY_ENVELOPE: StoredShowroomEnvelope = { version: 0, data: null };

/** Validate and normalize an incoming showroom snapshot payload before storing it. */
export function parseShowroomPayload(raw: unknown): ShowroomDataPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj["items"]) || !Array.isArray(obj["movements"])) return null;
  const rawDetails = obj["saleDetails"];
  const saleDetails =
    rawDetails && typeof rawDetails === "object" && !Array.isArray(rawDetails)
      ? (rawDetails as Record<string, unknown>)
      : {};
  const bookings = Array.isArray(obj["bookings"]) ? obj["bookings"] : [];
  return {
    items: obj["items"],
    movements: obj["movements"],
    saleDetails,
    bookings,
  };
}

/** Normalize a stored envelope loaded from local disk or cloud storage. */
export function normalizeStoredEnvelope(raw: unknown): StoredShowroomEnvelope {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY_ENVELOPE;
  const obj = raw as Record<string, unknown>;
  const data = parseShowroomPayload(obj["data"]);
  if (!data) return EMPTY_ENVELOPE;
  const rawVersion = obj["version"];
  return {
    version:
      typeof rawVersion === "number" && Number.isFinite(rawVersion) ? rawVersion : Date.now(),
    data,
  };
}
