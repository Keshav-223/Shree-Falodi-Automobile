import { describe, expect, it } from "vitest";
import { groupPartsByModel } from "@/lib/parts-by-model";
import type { Item } from "@/lib/inventory";

function makeItem(overrides: Partial<Item> & Pick<Item, "id" | "kind" | "name">): Item {
  return {
    owner_id: null,
    sku: null,
    category: "",
    model: "",
    variant: "",
    colour: "",
    engine_cc: 0,
    vin: null,
    engine_number: null,
    quantity: 0,
    purchase_price: 0,
    selling_price: 0,
    supplier: "",
    arrival_date: "2026-12-10",
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    updated_by: null,
    updated_by_name: null,
    ...overrides,
  };
}

describe("Parts grouped by compatible model", () => {
  const sample: Item[] = [
    makeItem({ id: "1", kind: "part", name: "Chain Sprocket Kit", model: "splendor", quantity: 0 }),
    makeItem({ id: "2", kind: "part", name: "Front Brake Pad", model: "SPLENDOR", quantity: 4 }),
    makeItem({ id: "3", kind: "part", name: "Air Filter", model: "HF DELUXE", quantity: 3 }),
    makeItem({ id: "4", kind: "bike", name: "SPLENDOR PLUS", model: "SPLENDOR PLUS", quantity: 5 }),
  ];

  it("groups spare parts by uppercase model and ignores bikes", () => {
    const groups = groupPartsByModel(sample);
    expect(groups.map((g) => g.model)).toEqual(["HF DELUXE", "SPLENDOR"]);
    expect(groups[1]?.parts.map((p) => p.name)).toEqual(["Front Brake Pad", "Chain Sprocket Kit"]);
    expect(groups[1]?.availableCount).toBe(1);
    expect(groups[1]?.totalUnits).toBe(4);
  });

  it("filters groups by compatible model search text", () => {
    const groups = groupPartsByModel(sample, "splendor");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.model).toBe("SPLENDOR");
    expect(groups[0]?.parts).toHaveLength(2);
  });
});
