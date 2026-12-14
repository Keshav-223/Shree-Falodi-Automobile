import { afterEach, describe, expect, it, vi } from "vitest";
import { loadLocalBookings } from "@/lib/bookings";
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

const sampleSnapshot: ShowroomSnapshot = {
  items: [
    {
      id: "bike-1",
      owner_id: null,
      kind: "bike",
      name: "SPLENDOR PLUS",
      sku: null,
      category: "DRS · Dual Channel ABS",
      model: "SPLENDOR PLUS",
      variant: "XTEC",
      colour: "Black",
      engine_cc: 97,
      vin: null,
      engine_number: null,
      quantity: 6,
      purchase_price: 0,
      selling_price: 82000,
      supplier: "",
      arrival_date: "2026-12-10",
      created_at: "2026-12-10T03:45:00.000Z",
      updated_at: "2026-12-10T03:45:00.000Z",
      updated_by: null,
      updated_by_name: "Cash",
    },
    {
      id: "part-1",
      owner_id: null,
      kind: "part",
      name: "Front Brake Pad",
      sku: "45105-KST-940",
      category: "",
      model: "SPLENDOR PLUS",
      variant: "",
      colour: "",
      engine_cc: 0,
      vin: null,
      engine_number: null,
      quantity: 2,
      purchase_price: 0,
      selling_price: 280,
      supplier: "Hero Genuine Parts",
      arrival_date: "2026-12-10",
      created_at: "2026-12-10T04:00:00.000Z",
      updated_at: "2026-12-10T04:00:00.000Z",
      updated_by: null,
      updated_by_name: null,
    },
  ],
  movements: [
    {
      id: "mov-sale-1",
      owner_id: null,
      inventory_id: "bike-1",
      item_name: "SPLENDOR PLUS",
      kind: "bike",
      action: "Stock out",
      change: -1,
      quantity_after: 6,
      created_at: "2026-12-12T08:00:00.000Z",
      modified_by: null,
      modified_by_name: "Cash",
    },
    {
      id: "mov-in-1",
      owner_id: null,
      inventory_id: "part-1",
      item_name: "Front Brake Pad",
      kind: "part",
      action: "Added",
      change: 2,
      quantity_after: 2,
      created_at: "2026-12-10T04:00:00.000Z",
      modified_by: null,
      modified_by_name: "Keshav",
    },
  ],
  saleDetails: {
    "mov-sale-1": {
      customerName: "Mahendra Bishnoi",
      customerPhone: "9784522110",
      customerAddress: "Nagaur Road, Phalodi",
      chassisNumber: "MBLHA10A126000001",
      engineNumber: "HA10E126000001",
      salePrice: 82000,
      paidByCustomer: 82000,
      invoiceNumber: "SFA-2026-103",
      notes: "Full cash payment settled.",
    },
  },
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
      inventoryId: "bike-1",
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
