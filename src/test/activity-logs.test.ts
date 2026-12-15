import { describe, expect, it } from "vitest";
import {
  buildActivityChangeDiffs,
  buildActivityLogsCsv,
  filterActivityLogs,
  sanitizeAuditValues,
  summarizeActivityLogs,
  type ActivityLogRecord,
} from "@/lib/activity-logs";

const sampleLogs: ActivityLogRecord[] = [
  {
    id: "log-1",
    actorUserId: "u-sales",
    actorName: "Rahul Sharma",
    actorEmail: "rahul@shreefalodi.in",
    actorRole: "sales_manager",
    actorRoleLabel: "Sales Manager",
    action: "Edit",
    module: "Bike Inventory",
    recordId: "bike-1",
    recordDescription: "Updated bike stock for SPLENDOR PLUS.",
    timestamp: "2026-12-15T06:00:00.000Z",
    previousValues: { quantity: 12 },
    newValues: { quantity: 10 },
    changes: [
      {
        field: "quantity",
        label: "Stock Quantity",
        previousValue: "12 units",
        newValue: "10 units",
      },
    ],
  },
  {
    id: "log-2",
    actorUserId: "u-parts",
    actorName: "Anil Kumar",
    actorEmail: "anil@shreefalodi.in",
    actorRole: "parts_manager",
    actorRoleLabel: "Parts Inventory Manager",
    action: "Create",
    module: "Parts Inventory",
    recordId: "part-9",
    recordDescription: "Added spare part Drive Chain Kit.",
    timestamp: "2026-12-14T10:30:00.000Z",
    previousValues: null,
    newValues: { quantity: 6 },
    changes: [
      {
        field: "quantity",
        label: "Stock Quantity",
        previousValue: "—",
        newValue: "6 units",
      },
    ],
  },
  {
    id: "log-3",
    actorUserId: "u-owner",
    actorName: "Keshav Joshi",
    actorEmail: "owner@shreefalodi.in",
    actorRole: "owner",
    actorRoleLabel: "Owner",
    action: "Delete",
    module: "Bookings",
    recordId: "booking-2",
    recordDescription: "Deleted cancelled booking B-202.",
    timestamp: "2026-12-10T09:15:00.000Z",
    previousValues: { customerName: "Mahesh" },
    newValues: null,
    changes: [],
  },
];

describe("Activity log helpers & audit formatting", () => {
  it("strips secret keys recursively before storing or exposing values", () => {
    const cleaned = sanitizeAuditValues({
      name: "Rahul Sharma",
      passwordHash: "secret-scrypt-hash",
      token: "Bearer abc",
      nested: {
        sessionSecret: "hidden",
        salePrice: 85000,
      },
    });

    expect(cleaned).toEqual({
      name: "Rahul Sharma",
      nested: {
        salePrice: 85000,
      },
    });
  });

  it("computes human-readable before-and-after change diffs with unit suffixes", () => {
    const diffs = buildActivityChangeDiffs(
      { quantity: 12, selling_price: 250, passwordHash: "old" },
      { quantity: 10, selling_price: 300, passwordHash: "new" },
      {
        quantity: { label: "Stock Quantity", unit: "units" },
        selling_price: { label: "Selling Price", unit: "INR" },
      },
    );

    expect(diffs).toEqual([
      {
        field: "quantity",
        label: "Stock Quantity",
        previousValue: "12 units",
        newValue: "10 units",
      },
      {
        field: "selling_price",
        label: "Selling Price",
        previousValue: "250 INR",
        newValue: "300 INR",
      },
    ]);
  });

  it("summarizes activity volume accurately for a reference date", () => {
    const ref = new Date("2026-12-15T12:00:00");
    const summary = summarizeActivityLogs(sampleLogs, ref);

    expect(summary).toEqual({
      totalLogs: 3,
      totalToday: 1,
      totalCreated: 1,
      totalEdited: 1,
      totalDeleted: 1,
      totalUnauthorized: 0,
    });
  });

  it("filters logs by employee, role, module, action, date range, and free-text query", () => {
    const ref = new Date("2026-12-15T12:00:00");

    expect(filterActivityLogs(sampleLogs, { employeeId: "u-sales" }, ref).map((l) => l.id)).toEqual(
      ["log-1"],
    );
    expect(filterActivityLogs(sampleLogs, { role: "parts_manager" }, ref).map((l) => l.id)).toEqual(
      ["log-2"],
    );
    expect(filterActivityLogs(sampleLogs, { action: "Delete" }, ref).map((l) => l.id)).toEqual([
      "log-3",
    ]);
    expect(filterActivityLogs(sampleLogs, { dateMode: "today" }, ref).map((l) => l.id)).toEqual([
      "log-1",
    ]);
    expect(
      filterActivityLogs(
        sampleLogs,
        { dateMode: "range", fromDate: "2026-12-12", toDate: "2026-12-14" },
        ref,
      ).map((l) => l.id),
    ).toEqual(["log-2"]);
    expect(
      filterActivityLogs(sampleLogs, { query: "SPLENDOR PLUS" }, ref).map((l) => l.id),
    ).toEqual(["log-1"]);
  });

  it("builds CSV export rows containing employee metadata and before -> after diffs", () => {
    const csv = buildActivityLogsCsv(sampleLogs);
    const lines = csv.split("\n");

    expect(lines[0]).toContain("Employee Name");
    expect(lines[0]).toContain("Changes Before -> After");
    expect(lines[1]).toContain("Rahul Sharma");
    expect(lines[1]).toContain("Stock Quantity: 12 units -> 10 units");
    expect(lines[2]).toContain("Drive Chain Kit");
  });
});
