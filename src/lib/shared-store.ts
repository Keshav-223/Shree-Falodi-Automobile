import type { SaleDetailsMap } from "@/lib/bike-movement";
import { writeLocalBookings, type BookingRecord } from "@/lib/bookings";
import type { Item, Movement } from "@/lib/inventory";
import { writeLocalSnapshot } from "@/lib/local-inventory";

export interface ShowroomSnapshot {
  items: Item[];
  movements: Movement[];
  saleDetails: SaleDetailsMap;
  bookings: BookingRecord[];
}

export type SharedStoreFetchResult =
  { status: "ok"; data: ShowroomSnapshot } | { status: "empty" } | { status: "unavailable" };

const SHARED_STORE_ENDPOINT = "/api/showroom-store";

/** Fetch the shared showroom snapshot served by the local host for multi-device sync. */
export async function fetchSharedStore(): Promise<SharedStoreFetchResult> {
  if (typeof window === "undefined" || typeof fetch === "undefined") {
    return { status: "unavailable" };
  }
  try {
    const response = await fetch(SHARED_STORE_ENDPOINT, { cache: "no-store" });
    if (!response.ok) return { status: "unavailable" };
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return { status: "unavailable" };
    const envelope = (await response.json()) as { data?: ShowroomSnapshot | null };
    if (!envelope.data) return { status: "empty" };
    return {
      status: "ok",
      data: {
        items: Array.isArray(envelope.data.items) ? envelope.data.items : [],
        movements: Array.isArray(envelope.data.movements) ? envelope.data.movements : [],
        saleDetails: envelope.data.saleDetails ?? {},
        bookings: Array.isArray(envelope.data.bookings) ? envelope.data.bookings : [],
      },
    };
  } catch {
    return { status: "unavailable" };
  }
}

/** Persist a showroom snapshot to the host server so all connected devices stay synchronized. */
export async function pushSharedStore(snapshot: ShowroomSnapshot): Promise<boolean> {
  if (typeof window === "undefined" || typeof fetch === "undefined") return false;
  try {
    const response = await fetch(SHARED_STORE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** Cache a synchronized showroom snapshot inside the browser's local storage. */
export function applySharedSnapshot(
  snapshot: ShowroomSnapshot,
  storage?: Pick<Storage, "getItem" | "setItem">,
): ShowroomSnapshot {
  const store = writeLocalSnapshot(snapshot, storage);
  const bookings = writeLocalBookings(snapshot.bookings, storage);
  return {
    items: store.items,
    movements: store.movements,
    saleDetails: snapshot.saleDetails ?? {},
    bookings,
  };
}
