import { describe, expect, it } from "vitest";
import type { BookingRecord } from "@/lib/bookings";
import { buildExportCsv, buildInventoryCsv, reportOptions } from "@/lib/export-report";
import type { Item } from "@/lib/inventory";
import { filterSnapshotByPermissions, resolveRolePermissions } from "@/lib/rbac";
import type { BikeSaleRecord } from "@/lib/sales";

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

const sales: BikeSaleRecord[] = [
  {
    id: "sale-1",
    inventoryId: "2",
    bikeName: "SPLENDOR PLUS",
    variant: "XTEC",
    colour: "Matte Grey",
    category: "DRS · Dual Channel ABS",
    units: 1,
    quantityAfter: 2,
    detail: "XTEC · Matte Grey · DRS · Dual Channel ABS",
    soldBy: "Cash",
    createdAt: "2026-12-14T10:15:00.000Z",
    customerName: "Rohan Verma",
    customerPhone: "9829011223",
    customerAddress: "Phalodi",
    chassisNumber: "MBLHA11A126000411",
    engineNumber: "HA11E126000411",
    salePrice: 85000,
    paidByCustomer: 60000,
    invoiceNumber: "SFA-105",
    notes: "Remaining cash due",
  },
];

const bookings: BookingRecord[] = [
  {
    id: "booking-1",
    customerName: "Suresh Bishnoi",
    bikeModel: "XTREME 160R 4V",
    colour: "Stealth Black",
    deliveryDate: "2026-12-20",
    soldBy: "IDFC",
    advancePayment: 15000,
    chassisNumber: "MBLKC01A126000412",
    delivered: false,
    deliveredAt: null,
    createdAt: "2026-12-13T09:00:00.000Z",
  },
];

describe("Showroom CSV export options", () => {
  it("lists spare parts, bikes, sales, bookings, combined sales & bookings, and total options", () => {
    expect(reportOptions.map((o) => o.label)).toEqual([
      "Spare parts",
      "Bikes",
      "Sales",
      "Bookings",
      "Sales & Bookings",
      "Total report",
    ]);
  });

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

  it("builds a sales report with customer, billing, and cash balance due details", () => {
    const csv = buildExportCsv({ items, sales, bookings }, "sales");
    expect(csv).toContain(
      "Sale Date,Bike Model,Colour,Variant,Units,Sold By,Sale Price,Total Amount,Paid By Customer,Balance Due,Customer Name,Customer Phone,Customer Address,Chassis No,Engine No,Invoice No,Notes",
    );
    expect(csv).toContain(
      '"SPLENDOR PLUS","Matte Grey","XTEC","1","Cash","85000","85000","60000","25000","Rohan Verma","9829011223","Phalodi","MBLHA11A126000411","HA11E126000411","SFA-105","Remaining cash due"',
    );
    expect(csv).not.toContain("Suresh Bishnoi");
  });

  it("builds a bookings report with delivery status and advance payment details", () => {
    const csv = buildExportCsv({ items, sales, bookings }, "bookings");
    expect(csv).toContain(
      "Booked On,Delivery Date,Status,Customer Name,Bike Model,Colour,Sold By,Advance Payment,Chassis No,Delivered At",
    );
    expect(csv).toContain(
      '"2026-12-20","Pending","Suresh Bishnoi","XTREME 160R 4V","Stealth Black","IDFC","15000","MBLKC01A126000412",""',
    );
    expect(csv).not.toContain("Rohan Verma");
  });

  it("builds a combined sales & bookings report containing both records", () => {
    const csv = buildExportCsv({ items, sales, bookings }, "sales_bookings");
    expect(csv).toContain("Record Type,Date,Delivery Date,Status,Bike Model");
    expect(csv).toContain('"Sale",');
    expect(csv).toContain('"Rohan Verma"');
    expect(csv).toContain('"Booking",');
    expect(csv).toContain('"Suresh Bishnoi"');
  });

  it("strips unauthorized inventory and bookings when preparing role-filtered exports", () => {
    const financerPerms = resolveRolePermissions("financer");
    const filtered = filterSnapshotByPermissions(
      {
        items,
        movements: [],
        saleDetails: {},
        bookings,
      },
      financerPerms,
    );

    const bikeCsv = buildExportCsv(
      { items: filtered.items, sales, bookings: filtered.bookings },
      "bike",
    );
    expect(bikeCsv).toContain("SPLENDOR PLUS");
    expect(bikeCsv).not.toContain("Front Brake Pad");
    expect(filtered.bookings).toHaveLength(0);
  });
});
