import { describe, it, expect, vi } from "vitest";
import {
  LOW_STOCK,
  capitalizeText,
  createId,
  itemSchema,
  stockStatus,
  summarizeParts,
  toTitleCase,
  validateDuplicates,
} from "@/lib/inventory";
import type { Item } from "@/lib/inventory";

const valid = {
  kind: "part" as const,
  name: "Brake Pad",
  sku: "HERO-001",
  category: "Braking",
  model: "Splendor Plus",
  variant: "",
  colour: "",
  engine_cc: 0,
  vin: null,
  engine_number: null,
  quantity: 4,
  purchase_price: 180,
  selling_price: 280,
  supplier: "Hero",
  arrival_date: "2026-12-09",
};

describe("Inventory accuracy", () => {
  it("does not allow negative stock", () =>
    expect(itemSchema.safeParse({ ...valid, quantity: -1 }).success).toBe(false));
  it("does not allow fractional stock", () =>
    expect(itemSchema.safeParse({ ...valid, quantity: 1.5 }).success).toBe(false));
  it("allows adding a spare part without the removed fields", () =>
    expect(
      itemSchema.safeParse({ ...valid, sku: null, category: "", supplier: "", purchase_price: 0 })
        .success,
    ).toBe(true));
  it("allows adding a motorcycle without the removed chassis field", () =>
    expect(
      itemSchema.safeParse({ ...valid, kind: "bike", vin: null, engine_number: "ENG001" }).success,
    ).toBe(true));
  it("allows adding a motorcycle without the removed engine number field", () =>
    expect(
      itemSchema.safeParse({ ...valid, kind: "bike", vin: "VIN001", engine_number: null }).success,
    ).toBe(true));
  for (const key of ["sku", "vin", "engine_number"] as const)
    it(`rejects duplicate ${key}`, () => {
      const item = {
        ...valid,
        id: "1",
        owner_id: null,
        created_at: "",
        updated_at: "",
        updated_by: null,
        updated_by_name: null,
        [key]: "HERO-001",
      } satisfies Item;
      expect(() => validateDuplicates([item], { ...valid, [key]: "hero-001" })).toThrow(
        "already exists",
      );
    });
  it("normalizes bike names to uppercase and other fields to title case", () => {
    expect(capitalizeText("  splendor plus  ")).toBe("SPLENDOR PLUS");
    expect(toTitleCase("  MATTE   GREY  ")).toBe("Matte Grey");
    expect(toTitleCase("front BRAKE pad")).toBe("Front Brake Pad");
  });
  it("marks quantities up to 2 as low stock and above 2 as in stock", () => {
    expect(LOW_STOCK).toBe(2);
    expect(stockStatus(0)).toBe("Out of stock");
    expect(stockStatus(1)).toBe("Low stock");
    expect(stockStatus(2)).toBe("Low stock");
    expect(stockStatus(3)).toBe("In stock");
  });
  it("summarizes spare parts totals, low stock, and out of stock counts", () => {
    expect(
      summarizeParts([
        { kind: "part", quantity: 0 },
        { kind: "part", quantity: 2 },
        { kind: "part", quantity: 3 },
        { kind: "bike", quantity: 1 },
      ]),
    ).toEqual({
      totalParts: 3,
      totalUnits: 5,
      lowStockCount: 1,
      outOfStockCount: 1,
    });
  });
  it("generates IDs even when crypto.randomUUID is absent on non-HTTPS LAN URLs", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (arr: Uint8Array) => {
        arr.forEach((_, idx) => {
          arr[idx] = (idx * 17 + 3) & 0xff;
        });
        return arr;
      },
    });
    try {
      const id = createId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
