import { describe, expect, it } from "vitest";
import { buildInventoryCsv } from "@/lib/export-report";
import type { Item } from "@/lib/inventory";

const items: Item[] = [
  {
    id: "1",
    owner_id: null,
    kind: "part",
    name: "Front Brake Pad",
    sku: null,
    category: "Braking",
    model: "Splendor Plus",
    variant: "",
    colour: "",
    engine_cc: 0,
    vin: null,
    engine_number: null,
    quantity: 2,
    purchase_price: 0,
    selling_price: 280,
    supplier: "",
    arrival_date: "2026-12-10",
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    updated_by: null,
    updated_by_name: null,
  },
  {
    id: "2",
    owner_id: null,
    kind: "bike",
    name: "SPLENDOR PLUS",
    sku: null,
    category: "DRS · Dual Channel ABS",
    model: "SPLENDOR PLUS",
    variant: "",
    colour: "Matte Grey",
    engine_cc: 0,
    vin: null,
    engine_number: null,
    quantity: 3,
    purchase_price: 0,
    selling_price: 0,
    supplier: "",
    arrival_date: "2026-12-10",
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    updated_by: null,
    updated_by_name: "Keshav",
  },
];

describe("Inventory CSV export options", () => {
  it("builds a spare parts report", () => {
    const csv = buildInventoryCsv(items, "part");
    expect(csv).toContain("Part Name,Compatible Model,Quantity,Status,Selling Price");
    expect(csv).toContain('"Front Brake Pad","Splendor Plus","2","Low stock","280"');
    expect(csv).not.toContain("SPLENDOR PLUS");
  });

  it("builds a bikes report", () => {
    const csv = buildInventoryCsv(items, "bike");
    expect(csv).toContain("Bike Model,Colour,Category,Quantity,Status,Updated By");
    expect(csv).toContain(
      '"SPLENDOR PLUS","Matte Grey","DRS · Dual Channel ABS","3","In stock","Keshav"',
    );
    expect(csv).not.toContain("Front Brake Pad");
  });

  it("builds a total report containing both spare parts and bikes", () => {
    const csv = buildInventoryCsv(items, "all");
    expect(csv).toContain(
      "Type,Name,Category,Model / Colour,Quantity,Status,Selling Price,Updated By",
    );
    expect(csv).toContain(
      '"Spare part","Front Brake Pad","","Splendor Plus","2","Low stock","280",""',
    );
    expect(csv).toContain(
      '"Motorcycle","SPLENDOR PLUS","DRS · Dual Channel ABS","Matte Grey","3","In stock","","Keshav"',
    );
  });
});
