import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLocalBookings } from "@/lib/bookings";
import { buildDemoInventory } from "@/lib/demo-data";
import { loadLocalInventory, loadSaleDetails } from "@/lib/local-inventory";
import {
  applySharedSnapshot,
  fetchSharedStore,
  pushSharedStore,
  type ShowroomSnapshot,
} from "@/lib/shared-store";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const demo = buildDemoInventory(new Date(2026, 11, 12));

const sampleSnapshot: ShowroomSnapshot = {
  items: demo.items.slice(0, 2),
  movements: demo.movements.slice(0, 2),
  saleDetails: demo.saleDetails,
  bookings: [
    {
      id: "book-1",
      customerName: "Ankit Sharma",
      bikeModel: "SPLENDOR PLUS",
      colour: "Black",
      deliveryDate: "2026-12-15",
      soldBy: "Cash",
      advancePayment: 5000,
      chassisNumber: "",
      delivered: false,
      inventoryId: demo.items[0]?.id ?? null,
      stockDeducted: true,
      createdAt: "2026-12-12T09:00:00.000Z",
      deliveredAt: null,
    },
  ],
};

describe("shared-store multi-device sync helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists synchronized snapshots into browser storage for items, sales, and bookings", () => {
    const storage = createMemoryStorage();
    const applied = applySharedSnapshot(sampleSnapshot, storage);

    expect(applied.items).toHaveLength(2);
    expect(applied.movements).toHaveLength(2);
    expect(applied.bookings).toHaveLength(1);
    expect(loadLocalInventory(storage).items[0]?.name).toBe(sampleSnapshot.items[0]?.name);
    expect(Object.keys(loadSaleDetails(storage)).length).toBeGreaterThan(0);
    expect(loadLocalBookings(storage)[0]?.customerName).toBe("Ankit Sharma");
  });

  it("fetches empty, populated, and unavailable states cleanly", async () => {
    expect(await fetchSharedStore()).toEqual({ status: "unavailable" });

    vi.stubGlobal("window", {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: null }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    expect(await fetchSharedStore()).toEqual({ status: "empty" });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: sampleSnapshot }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const loaded = await fetchSharedStore();
    expect(loaded.status).toBe("ok");
    if (loaded.status === "ok") {
      expect(loaded.data.items).toHaveLength(2);
      expect(loaded.data.bookings).toHaveLength(1);
    }

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<!doctype html><html></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
      ),
    );
    expect(await fetchSharedStore()).toEqual({ status: "unavailable" });
  });

  it("posts snapshot updates and degrades cleanly on network failure", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("window", {});
    vi.stubGlobal("fetch", fetchMock);

    expect(await pushSharedStore(sampleSnapshot)).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/showroom-store",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
    );

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await pushSharedStore(sampleSnapshot)).toBe(false);
  });
});
