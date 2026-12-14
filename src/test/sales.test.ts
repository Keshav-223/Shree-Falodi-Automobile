import { describe, expect, it } from "vitest";
import {
  extractSales,
  filterSales,
  getCashBalanceDue,
  isSaleInPeriod,
  summarizeSales,
  summarizeSalesComparison,
  summarizeWeeklyComparison,
} from "@/lib/sales";
import type { Item, Movement } from "@/lib/inventory";

const refDate = new Date(2026, 11, 10, 15, 30, 0);
const todayIso = new Date(2026, 11, 10, 10, 0, 0).toISOString();
const sameMonthEarlierDayIso = new Date(2026, 11, 4, 14, 0, 0).toISOString();
const previousMonthIso = new Date(2026, 10, 28, 11, 0, 0).toISOString();

const items: Item[] = [
  {
    id: "bike-1",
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
    quantity: 4,
    purchase_price: 0,
    selling_price: 0,
    supplier: "",
    arrival_date: "2026-12-10",
    created_at: todayIso,
    updated_at: todayIso,
    updated_by: null,
    updated_by_name: "Keshav",
  },
  {
    id: "bike-2",
    owner_id: null,
    kind: "bike",
    name: "GLAMOUR",
    sku: null,
    category: "DRS",
    model: "GLAMOUR",
    variant: "",
    colour: "Green",
    engine_cc: 0,
    vin: null,
    engine_number: null,
    quantity: 2,
    purchase_price: 0,
    selling_price: 0,
    supplier: "",
    arrival_date: "2026-12-04",
    created_at: sameMonthEarlierDayIso,
    updated_at: sameMonthEarlierDayIso,
    updated_by: null,
    updated_by_name: "Amit",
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
    quantity: 6,
    purchase_price: 0,
    selling_price: 280,
    supplier: "",
    arrival_date: "2026-12-10",
    created_at: todayIso,
    updated_at: todayIso,
    updated_by: null,
    updated_by_name: null,
  },
];

const movements: Movement[] = [
  {
    id: "mov-sale-today",
    owner_id: null,
    inventory_id: "bike-1",
    item_name: "SPLENDOR PLUS",
    kind: "bike",
    action: "Stock out",
    change: -2,
    quantity_after: 4,
    created_at: todayIso,
    modified_by: null,
    modified_by_name: "Keshav",
  },
  {
    id: "mov-sale-month",
    owner_id: null,
    inventory_id: "bike-2",
    item_name: "GLAMOUR",
    kind: "bike",
    action: "Stock out",
    change: -1,
    quantity_after: 2,
    created_at: sameMonthEarlierDayIso,
    modified_by: null,
    modified_by_name: "Amit",
  },
  {
    id: "mov-sale-prev-month",
    owner_id: null,
    inventory_id: "bike-1",
    item_name: "SPLENDOR PLUS",
    kind: "bike",
    action: "Stock out",
    change: -3,
    quantity_after: 6,
    created_at: previousMonthIso,
    modified_by: null,
    modified_by_name: "Keshav",
  },
  {
    id: "mov-sale-part",
    owner_id: null,
    inventory_id: "part-1",
    item_name: "Front Brake Pad",
    kind: "part",
    action: "Stock out",
    change: -3,
    quantity_after: 6,
    created_at: todayIso,
    modified_by: null,
    modified_by_name: "Rahul",
  },
  {
    id: "mov-in-bike",
    owner_id: null,
    inventory_id: "bike-1",
    item_name: "SPLENDOR PLUS",
    kind: "bike",
    action: "Stock in",
    change: 2,
    quantity_after: 6,
    created_at: todayIso,
    modified_by: null,
    modified_by_name: "Keshav",
  },
  {
    id: "mov-deleted-bike",
    owner_id: null,
    inventory_id: "bike-deleted",
    item_name: "HF DELUXE",
    kind: "bike",
    action: "Deleted",
    change: -1,
    quantity_after: 0,
    created_at: todayIso,
    modified_by: null,
    modified_by_name: null,
  },
];

describe("Bike sales helpers", () => {
  it("extracts only motorcycle Stock out movements and enriches customer/billing details", () => {
    const sales = extractSales(movements, items, {
      "mov-sale-today": {
        customerName: "Vikram Rathore",
        customerPhone: "9829011223",
        customerAddress: "Phalodi",
        chassisNumber: "MBLHA10A126000001",
        engineNumber: "HA10E126000001",
        salePrice: 82000,
        paidByCustomer: 30000,
        invoiceNumber: "SFA-104",
        notes: "Cash delivery",
      },
    });
    expect(sales).toHaveLength(3);
    expect(sales[0]).toEqual({
      id: "mov-sale-today",
      inventoryId: "bike-1",
      bikeName: "SPLENDOR PLUS",
      variant: "",
      colour: "Matte Grey",
      category: "DRS · Dual Channel ABS",
      units: 2,
      quantityAfter: 4,
      detail: "Matte Grey · DRS · Dual Channel ABS",
      soldBy: "Keshav",
      createdAt: todayIso,
      customerName: "Vikram Rathore",
      customerPhone: "9829011223",
      customerAddress: "Phalodi",
      chassisNumber: "MBLHA10A126000001",
      engineNumber: "HA10E126000001",
      salePrice: 82000,
      paidByCustomer: 30000,
      invoiceNumber: "SFA-104",
      notes: "Cash delivery",
    });
  });

  it("matches sales dates accurately against today, current month, and selected date", () => {
    expect(isSaleInPeriod(todayIso, "today", refDate)).toBe(true);
    expect(isSaleInPeriod(sameMonthEarlierDayIso, "today", refDate)).toBe(false);
    expect(isSaleInPeriod(sameMonthEarlierDayIso, "month", refDate)).toBe(true);
    expect(isSaleInPeriod(previousMonthIso, "month", refDate)).toBe(false);
    expect(isSaleInPeriod(sameMonthEarlierDayIso, "date", refDate, "2026-12-04")).toBe(true);
    expect(isSaleInPeriod(todayIso, "date", refDate, "2026-12-04")).toBe(false);
    expect(isSaleInPeriod("invalid-date", "today", refDate)).toBe(false);
  });

  it("summarizes overall, today, and current-month bike sales", () => {
    const sales = extractSales(movements, items);
    expect(summarizeSales(sales, refDate)).toEqual({
      totalTransactions: 3,
      totalUnits: 6,
      uniqueModels: 2,
      todayTransactions: 1,
      todayUnits: 2,
      monthTransactions: 2,
      monthUnits: 3,
    });
  });

  it("filters bike sales by model, period, selected date, and search query", () => {
    const sales = extractSales(movements, items);
    expect(filterSales(sales, "", "SPLENDOR PLUS")).toHaveLength(2);
    expect(filterSales(sales, "", "all", "today", refDate)).toHaveLength(1);
    expect(filterSales(sales, "", "all", "month", refDate)).toHaveLength(2);
    expect(filterSales(sales, "", "all", "date", refDate, "2026-12-04")).toHaveLength(1);
    expect(filterSales(sales, "", "all", "date", refDate, "2026-12-04")[0]?.bikeName).toBe(
      "GLAMOUR",
    );
    expect(filterSales(sales, "amit", "all", "month", refDate)).toHaveLength(1);
    expect(filterSales(sales, "amit", "all", "today", refDate)).toHaveLength(0);
    expect(filterSales(sales, "rahul")).toHaveLength(0);

    const withDetails = extractSales(movements, items, {
      "mov-sale-today": {
        customerName: "Vikram Rathore",
        customerPhone: "9829011223",
        customerAddress: "Phalodi",
        chassisNumber: "MBL123",
        engineNumber: "ENG456",
        salePrice: 82000,
        paidByCustomer: 82000,
        invoiceNumber: "INV-99",
        notes: "",
      },
    });
    expect(filterSales(withDetails, "vikram")).toHaveLength(1);
    expect(filterSales(withDetails, "982901")).toHaveLength(1);
    expect(filterSales(withDetails, "mbl123")).toHaveLength(1);
    expect(filterSales(withDetails, "inv-99")).toHaveLength(1);
  });

  it("computes Mon-Sun weekly comparison with today's sales highlighted", () => {
    const tuesdaySameWeekIso = new Date(2026, 11, 8, 12, 0, 0).toISOString();
    const weeklySales = [
      ...extractSales(movements, items),
      {
        id: "mov-sale-tue",
        inventoryId: "bike-2",
        bikeName: "GLAMOUR",
        variant: "",
        colour: "Green",
        category: "DRS",
        units: 2,
        quantityAfter: 2,
        detail: "Green · DRS",
        soldBy: "Amit",
        createdAt: tuesdaySameWeekIso,
        customerName: "",
        customerPhone: "",
        customerAddress: "",
        chassisNumber: "",
        engineNumber: "",
        salePrice: 0,
        paidByCustomer: 0,
        invoiceNumber: "",
        notes: "",
      },
    ];
    const comparison = summarizeWeeklyComparison(weeklySales, refDate);
    expect(comparison.days).toHaveLength(7);
    expect(comparison.todayUnits).toBe(2);
    expect(comparison.weekUnits).toBe(4);
    expect(comparison.weekTransactions).toBe(2);
    expect(comparison.averagePerElapsedDay).toBe(1);
    expect(comparison.days.filter((day) => day.isToday)).toHaveLength(1);
    expect(comparison.days[1]?.units).toBe(2);
    expect(comparison.days[3]).toMatchObject({ units: 2, isToday: true });
  });

  it("computes Balance Due only for Cash sales with unpaid balance remaining", () => {
    expect(
      getCashBalanceDue({ soldBy: "Cash", salePrice: 85000, units: 1, paidByCustomer: 60000 }),
    ).toBe(25000);
    expect(
      getCashBalanceDue({ soldBy: "cash", salePrice: 85000, units: 2, paidByCustomer: 100000 }),
    ).toBe(70000);
    expect(
      getCashBalanceDue({ soldBy: "Cash", salePrice: 82000, units: 1, paidByCustomer: 82000 }),
    ).toBe(0);
    expect(getCashBalanceDue({ soldBy: "Cash", salePrice: 0, units: 1, paidByCustomer: 0 })).toBe(
      0,
    );
    expect(
      getCashBalanceDue({ soldBy: "IDFC", salePrice: 85000, units: 1, paidByCustomer: 25000 }),
    ).toBe(0);
  });

  it("summarizes sales comparisons across Today, Week, Month, and Year ranges", () => {
    const yesterdayIso = new Date(2026, 11, 9, 15, 0, 0).toISOString();
    const febSameYearIso = new Date(2026, 1, 14, 12, 0, 0).toISOString();
    const base = extractSales(movements, items);
    const sales = [
      ...base,
      {
        ...base[0]!,
        id: "mov-yesterday",
        units: 1,
        createdAt: yesterdayIso,
      },
      {
        ...base[0]!,
        id: "mov-feb",
        units: 4,
        createdAt: febSameYearIso,
      },
    ];

    const todayView = summarizeSalesComparison(sales, "today", refDate);
    expect(todayView.title).toBe("Today vs Yesterday");
    expect(todayView.points).toHaveLength(6);
    expect(todayView.currentUnits).toBe(2);
    expect(todayView.periodUnits).toBe(1);
    expect(todayView.points[2]).toMatchObject({ units: 2, isCurrent: false });
    expect(todayView.points[3]).toMatchObject({ isCurrent: true });

    const weekView = summarizeSalesComparison(sales, "week", refDate);
    expect(weekView.title).toBe("Today vs This Week");
    expect(weekView.points).toHaveLength(7);
    expect(weekView.currentUnits).toBe(2);
    expect(weekView.periodUnits).toBe(3);

    const monthView = summarizeSalesComparison(sales, "month", refDate);
    expect(monthView.title).toBe("This Week vs This Month");
    expect(monthView.points).toHaveLength(5);
    expect(monthView.currentUnits).toBe(3);
    expect(monthView.periodUnits).toBe(4);
    expect(monthView.subtitle).toContain("Last month: 3");

    const yearView = summarizeSalesComparison(sales, "year", refDate);
    expect(yearView.title).toBe("This Month vs This Year");
    expect(yearView.points).toHaveLength(12);
    expect(yearView.currentUnits).toBe(4);
    expect(yearView.periodUnits).toBe(11);
    expect(yearView.points[1]?.units).toBe(4);
    expect(yearView.points[11]).toMatchObject({ units: 4, isCurrent: true });
  });
});
