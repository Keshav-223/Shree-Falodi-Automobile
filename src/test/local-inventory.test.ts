import { describe, expect, it } from "vitest";
import { readBikeCategory, writeBikeCategory } from "@/lib/bike-category";
import { extractSales, summarizeSales } from "@/lib/sales";
import { DEMO_SEED_FLAG_KEY } from "@/lib/demo-data";
import {
  adjustLocalStock,
  deleteLocalItem,
  loadDemoIntoLocalInventory,
  loadLocalInventory,
  loadSaleDetails,
  saveLocalItem,
  saveSaleDetails,
  seedDemoOnceIfNeeded,
} from "@/lib/local-inventory";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

const sampleBike = {
  kind: "bike" as const,
  name: "Splendor Plus",
  sku: null,
  category: writeBikeCategory("DRS", "Dual Channel ABS"),
  model: "Splendor Plus",
  variant: "",
  colour: "Black",
  engine_cc: 0,
  vin: null,
  engine_number: null,
  quantity: 4,
  purchase_price: 0,
  selling_price: 0,
  supplier: "",
  arrival_date: "2026-12-10",
};

describe("Local inventory persistence without login", () => {
  it("starts empty when no data is stored", () => {
    const storage = createMemoryStorage();
    expect(loadLocalInventory(storage)).toEqual({ items: [], movements: [] });
  });

  it("saves, edits, and restores motorcycle category selections", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem(sampleBike, undefined, storage);
    expect(added.items).toHaveLength(1);
    expect(added.items[0]?.category).toBe("DRS · Dual Channel ABS");
    expect(added.movements[0]?.action).toBe("Added");

    const id = added.items[0]!.id;
    expect(readBikeCategory(added.items[0]!.category)).toEqual({
      system: "DRS",
      abs: "Dual Channel ABS",
    });

    const edited = saveLocalItem(
      { ...sampleBike, category: writeBikeCategory("DSS", "None"), quantity: 6 },
      id,
      storage,
    );
    expect(edited.items[0]?.category).toBe("DSS");
    expect(edited.items[0]?.quantity).toBe(6);
    expect(edited.movements[0]?.action).toBe("Stock in");
    expect(edited.movements[0]?.change).toBe(2);
    expect(readBikeCategory(loadLocalInventory(storage).items[0]!.category)).toEqual({
      system: "DSS",
      abs: "None",
    });
  });

  it("adjusts stock, rejects stale updates, and retains history on delete", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem(
      { ...sampleBike, kind: "part", sku: "SKU-1", category: "Braking", quantity: 3 },
      undefined,
      storage,
    );
    const id = added.items[0]!.id;

    const issued = adjustLocalStock(id, 3, -1, storage);
    expect(issued.items[0]?.quantity).toBe(2);
    expect(issued.movements[0]?.action).toBe("Stock out");
    expect(() => adjustLocalStock(id, 3, -1, storage)).toThrow("Stock changed elsewhere");

    const removed = deleteLocalItem(id, storage);
    expect(removed.items).toHaveLength(0);
    expect(removed.movements[0]?.action).toBe("Deleted");
    expect(removed.movements[0]?.change).toBe(-2);
  });

  it("seeds showroom demo bikes, parts, and sales once without clobbering existing stock", () => {
    const storage = createMemoryStorage();
    const refDate = new Date(2026, 11, 10, 14, 0, 0);

    saveLocalItem(sampleBike, undefined, storage);
    const firstSeed = seedDemoOnceIfNeeded(storage, refDate);
    expect(firstSeed).not.toBeNull();
    expect(storage.getItem(DEMO_SEED_FLAG_KEY)).toBe("1");

    const loaded = loadLocalInventory(storage);
    expect(loaded.items.some((i) => i.kind === "bike" && i.name === "Splendor Plus")).toBe(true);
    expect(loaded.items.some((i) => i.kind === "part" && i.sku === "45105-KST-940")).toBe(true);
    expect(loaded.items.some((i) => i.name === "XTREME 160R 4V")).toBe(true);

    const sales = extractSales(loaded.movements, loaded.items);
    const summary = summarizeSales(sales, refDate);
    expect(summary.todayUnits).toBeGreaterThanOrEqual(2);
    expect(summary.monthUnits).toBeGreaterThan(summary.todayUnits);
    expect(new Set(sales.map((s) => s.soldBy))).toEqual(
      new Set(["Cash", "Hero", "IDFC", "Shriram"]),
    );

    // Repeating auto-seed does nothing once the seed flag is set.
    expect(seedDemoOnceIfNeeded(storage, refDate)).toBeNull();

    // Explicit Load Demo Data remains idempotent (no duplicate bikes/parts).
    const beforeCount = loaded.items.length;
    const merged = loadDemoIntoLocalInventory(storage, refDate);
    expect(merged.items).toHaveLength(beforeCount);
  });

  it("retains backdated bike sales even when more than 40 prior movements exist", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem({ ...sampleBike, quantity: 60 }, undefined, storage);
    const bikeId = added.items[0]!.id;

    // Create 45 newer non-sale movements (Stock in) on the current date.
    for (let i = 0; i < 45; i++) {
      adjustLocalStock(bikeId, 60 + i, 1, storage, { addedBy: "Keshav" });
    }

    const fiveDaysAgo = new Date();
    fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
    const yyyy = fiveDaysAgo.getFullYear();
    const mm = String(fiveDaysAgo.getMonth() + 1).padStart(2, "0");
    const dd = String(fiveDaysAgo.getDate()).padStart(2, "0");
    const customDate = `${yyyy}-${mm}-${dd}`;

    const afterSale = adjustLocalStock(bikeId, 105, -1, storage, {
      addedBy: "Cash",
      date: customDate,
    });
    const sales = extractSales(afterSale.movements, afterSale.items);
    expect(sales).toHaveLength(1);
    expect(sales[0]?.soldBy).toBe("Cash");
    const savedDate = new Date(sales[0]!.createdAt);
    expect(
      `${savedDate.getFullYear()}-${String(savedDate.getMonth() + 1).padStart(2, "0")}-${String(savedDate.getDate()).padStart(2, "0")}`,
    ).toBe(customDate);
  });

  it("stores, normalizes, and edits full customer and bike sale details", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem({ ...sampleBike, quantity: 5 }, undefined, storage);
    const bikeId = added.items[0]!.id;

    const afterSale = adjustLocalStock(bikeId, 5, -1, storage, {
      addedBy: "IDFC",
      details: {
        customerName: "  rAHUL sHARMA ",
        customerPhone: "9829011223",
        customerAddress: "station road, phalodi",
        chassisNumber: "mblkc01a126",
        engineNumber: "kc01e126",
        salePrice: 92500,
        paidByCustomer: 25000,
        invoiceNumber: "sfa-202",
        notes: "With helmet",
      },
    });
    const saleId = afterSale.movements[0]!.id;
    const details = loadSaleDetails(storage);
    expect(details[saleId]).toEqual({
      customerName: "Rahul Sharma",
      customerPhone: "9829011223",
      customerAddress: "Station Road, Phalodi",
      chassisNumber: "MBLKC01A126",
      engineNumber: "KC01E126",
      salePrice: 92500,
      paidByCustomer: 25000,
      invoiceNumber: "SFA-202",
      notes: "With helmet",
    });

    saveSaleDetails(
      saleId,
      { ...details[saleId], customerPhone: "9999900000", notes: "Updated" },
      storage,
    );
    expect(loadSaleDetails(storage)[saleId]?.customerPhone).toBe("9999900000");
    expect(loadSaleDetails(storage)[saleId]?.notes).toBe("Updated");
  });
});
