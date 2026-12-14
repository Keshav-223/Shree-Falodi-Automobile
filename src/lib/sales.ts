import { formatBikeCategory } from "@/lib/bike-category";
import type { SaleDetailsMap } from "@/lib/bike-movement";
import type { Item, Movement } from "@/lib/inventory";

export interface BikeSaleRecord {
  id: string;
  inventoryId: string | null;
  bikeName: string;
  variant: string;
  colour: string;
  category: string;
  units: number;
  quantityAfter: number | null;
  detail: string;
  soldBy: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  chassisNumber: string;
  engineNumber: string;
  salePrice: number;
  paidByCustomer: number;
  invoiceNumber: string;
  notes: string;
}

export interface BikeSalesSummary {
  totalTransactions: number;
  totalUnits: number;
  uniqueModels: number;
  todayTransactions: number;
  todayUnits: number;
  monthTransactions: number;
  monthUnits: number;
}

export interface WeeklyDaySales {
  dayKey: string;
  label: string;
  fullDate: string;
  units: number;
  transactions: number;
  isToday: boolean;
}

export interface WeeklySalesComparison {
  days: WeeklyDaySales[];
  todayUnits: number;
  weekUnits: number;
  weekTransactions: number;
  averagePerElapsedDay: number;
}

export type SalesComparisonRange = "today" | "week" | "month" | "year";

export interface SalesComparisonPoint {
  key: string;
  label: string;
  detailLabel: string;
  units: number;
  transactions: number;
  isCurrent: boolean;
}

export interface SalesComparisonSummary {
  range: SalesComparisonRange;
  title: string;
  subtitle: string;
  currentLabel: string;
  currentUnits: number;
  periodLabel: string;
  periodUnits: number;
  points: SalesComparisonPoint[];
}

export type SalesPeriod = "all" | "today" | "month" | "date";

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Return whether a sale ISO timestamp falls inside the requested local calendar period. */
export function isSaleInPeriod(
  createdAt: string,
  period: SalesPeriod,
  referenceDate = new Date(),
  selectedDate?: string,
): boolean {
  if (period === "all") return true;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return false;
  if (period === "date") {
    const targetDay = selectedDate?.trim();
    if (!targetDay) return true;
    return toLocalDayKey(date) === targetDay;
  }
  const sameMonth =
    date.getFullYear() === referenceDate.getFullYear() &&
    date.getMonth() === referenceDate.getMonth();
  if (period === "month") return sameMonth;
  return sameMonth && date.getDate() === referenceDate.getDate();
}

function buildBikeDetail(item: Item | undefined): string {
  if (!item) return "";
  return [item.variant, item.colour, formatBikeCategory(item.category)].filter(Boolean).join(" · ");
}

/** Derive showroom motorcycle sales from outgoing bike stock movements and details map. */
export function extractSales(
  movements: readonly Movement[],
  items: readonly Item[],
  saleDetails: SaleDetailsMap = {},
): BikeSaleRecord[] {
  const bikes = items.filter((item) => item.kind === "bike");
  const byId = new Map<string, Item>();
  const byName = new Map<string, Item>();

  for (const bike of bikes) {
    byId.set(bike.id, bike);
    byName.set(bike.name.toLowerCase(), bike);
  }

  return movements
    .filter(
      (movement) =>
        movement.kind === "bike" && movement.action === "Stock out" && movement.change < 0,
    )
    .map((movement) => {
      const matched =
        (movement.inventory_id ? byId.get(movement.inventory_id) : undefined) ??
        byName.get(movement.item_name.toLowerCase());
      const extra = saleDetails[movement.id];
      const category = matched ? formatBikeCategory(matched.category) : "";
      return {
        id: movement.id,
        inventoryId: movement.inventory_id,
        bikeName: movement.item_name,
        variant: matched?.variant ?? "",
        colour: matched?.colour ?? "",
        category,
        units: Math.abs(movement.change),
        quantityAfter: movement.quantity_after ?? null,
        detail: buildBikeDetail(matched),
        soldBy: movement.modified_by_name ?? "Not recorded",
        createdAt: movement.created_at,
        customerName: extra?.customerName ?? "",
        customerPhone: extra?.customerPhone ?? "",
        customerAddress: extra?.customerAddress ?? "",
        chassisNumber: extra?.chassisNumber || matched?.vin || "",
        engineNumber: extra?.engineNumber || matched?.engine_number || "",
        salePrice: extra?.salePrice ?? matched?.selling_price ?? 0,
        paidByCustomer: extra?.paidByCustomer ?? 0,
        invoiceNumber: extra?.invoiceNumber ?? "",
        notes: extra?.notes ?? "",
      };
    });
}

/** Compute overall, today, and current-month motorcycle sales totals. */
export function summarizeSales(
  sales: readonly BikeSaleRecord[],
  referenceDate = new Date(),
): BikeSalesSummary {
  const models = new Set<string>();
  let totalUnits = 0;
  let todayTransactions = 0;
  let todayUnits = 0;
  let monthTransactions = 0;
  let monthUnits = 0;

  for (const sale of sales) {
    totalUnits += sale.units;
    models.add(sale.bikeName.trim().toUpperCase());
    if (isSaleInPeriod(sale.createdAt, "month", referenceDate)) {
      monthTransactions += 1;
      monthUnits += sale.units;
      if (isSaleInPeriod(sale.createdAt, "today", referenceDate)) {
        todayTransactions += 1;
        todayUnits += sale.units;
      }
    }
  }

  return {
    totalTransactions: sales.length,
    totalUnits,
    uniqueModels: models.size,
    todayTransactions,
    todayUnits,
    monthTransactions,
    monthUnits,
  };
}

/** Build Mon-Sun daily breakdown and totals comparing today's sales against this week. */
export function summarizeWeeklyComparison(
  sales: readonly BikeSaleRecord[],
  referenceDate = new Date(),
): WeeklySalesComparison {
  const offsetFromMonday = (referenceDate.getDay() + 6) % 7;
  const todayKey = toLocalDayKey(referenceDate);
  const days: WeeklyDaySales[] = [];
  const bucketByKey = new Map<string, WeeklyDaySales>();

  for (let i = 0; i < 7; i++) {
    const dayDate = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offsetFromMonday + i,
    );
    const dayKey = toLocalDayKey(dayDate);
    const entry: WeeklyDaySales = {
      dayKey,
      label: dayDate.toLocaleDateString("en-IN", { weekday: "short" }),
      fullDate: dayDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
      units: 0,
      transactions: 0,
      isToday: dayKey === todayKey,
    };
    days.push(entry);
    bucketByKey.set(dayKey, entry);
  }

  let weekUnits = 0;
  let weekTransactions = 0;
  for (const sale of sales) {
    const saleDate = new Date(sale.createdAt);
    if (Number.isNaN(saleDate.getTime())) continue;
    const bucket = bucketByKey.get(toLocalDayKey(saleDate));
    if (!bucket) continue;
    bucket.units += sale.units;
    bucket.transactions += 1;
    weekUnits += sale.units;
    weekTransactions += 1;
  }

  const todayUnits = bucketByKey.get(todayKey)?.units ?? 0;
  const elapsedDays = offsetFromMonday + 1;
  return {
    days,
    todayUnits,
    weekUnits,
    weekTransactions,
    averagePerElapsedDay: Number((weekUnits / elapsedDays).toFixed(1)),
  };
}

const TODAY_SLOTS: ReadonlyArray<{ label: string; detail: string }> = [
  { label: "12–4a", detail: "12:00 AM – 4:00 AM" },
  { label: "4–8a", detail: "4:00 AM – 8:00 AM" },
  { label: "8–12p", detail: "8:00 AM – 12:00 PM" },
  { label: "12–4p", detail: "12:00 PM – 4:00 PM" },
  { label: "4–8p", detail: "4:00 PM – 8:00 PM" },
  { label: "8–12a", detail: "8:00 PM – 12:00 AM" },
];

function summarizeTodayComparison(
  sales: readonly BikeSaleRecord[],
  referenceDate: Date,
): SalesComparisonSummary {
  const todayKey = toLocalDayKey(referenceDate);
  const yesterdayDate = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 1,
  );
  const yesterdayKey = toLocalDayKey(yesterdayDate);
  const currentSlot = Math.floor(referenceDate.getHours() / 4);
  const points: SalesComparisonPoint[] = TODAY_SLOTS.map((slot, index) => ({
    key: `${todayKey}-${index}`,
    label: slot.label,
    detailLabel: `Today · ${slot.detail}`,
    units: 0,
    transactions: 0,
    isCurrent: index === currentSlot,
  }));

  let todayUnits = 0;
  let todayTransactions = 0;
  let yesterdayUnits = 0;
  for (const sale of sales) {
    const saleDate = new Date(sale.createdAt);
    if (Number.isNaN(saleDate.getTime())) continue;
    const key = toLocalDayKey(saleDate);
    if (key === yesterdayKey) {
      yesterdayUnits += sale.units;
      continue;
    }
    if (key !== todayKey) continue;
    const slot = points[Math.floor(saleDate.getHours() / 4)];
    if (!slot) continue;
    slot.units += sale.units;
    slot.transactions += 1;
    todayUnits += sale.units;
    todayTransactions += 1;
  }

  const todayLabel = referenceDate.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  return {
    range: "today",
    title: "Today vs Yesterday",
    subtitle: `${todayLabel} · ${todayTransactions} ${todayTransactions === 1 ? "sale" : "sales"} today`,
    currentLabel: "Today",
    currentUnits: todayUnits,
    periodLabel: "Yesterday",
    periodUnits: yesterdayUnits,
    points,
  };
}

function summarizeMonthComparison(
  sales: readonly BikeSaleRecord[],
  referenceDate: Date,
): SalesComparisonSummary {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const monthShort = referenceDate.toLocaleDateString("en-IN", { month: "short" });
  const monthFull = referenceDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weekCount = Math.ceil(daysInMonth / 7);
  const currentWeekIdx = Math.floor((referenceDate.getDate() - 1) / 7);

  const points: SalesComparisonPoint[] = Array.from({ length: weekCount }, (_, index) => {
    const startDay = index * 7 + 1;
    const endDay = Math.min((index + 1) * 7, daysInMonth);
    return {
      key: `${year}-${month + 1}-w${index + 1}`,
      label: `Wk ${index + 1}`,
      detailLabel: `${startDay}–${endDay} ${monthShort}`,
      units: 0,
      transactions: 0,
      isCurrent: index === currentWeekIdx,
    };
  });

  const lastMonthDate = new Date(year, month - 1, 1);
  let monthUnits = 0;
  let lastMonthUnits = 0;
  for (const sale of sales) {
    const saleDate = new Date(sale.createdAt);
    if (Number.isNaN(saleDate.getTime())) continue;
    const saleYear = saleDate.getFullYear();
    const saleMonth = saleDate.getMonth();
    if (saleYear === lastMonthDate.getFullYear() && saleMonth === lastMonthDate.getMonth()) {
      lastMonthUnits += sale.units;
      continue;
    }
    if (saleYear !== year || saleMonth !== month) continue;
    const bucket = points[Math.floor((saleDate.getDate() - 1) / 7)];
    if (!bucket) continue;
    bucket.units += sale.units;
    bucket.transactions += 1;
    monthUnits += sale.units;
  }

  return {
    range: "month",
    title: "This Week vs This Month",
    subtitle: `${monthFull} · Last month: ${lastMonthUnits}`,
    currentLabel: "This week",
    currentUnits: points[currentWeekIdx]?.units ?? 0,
    periodLabel: "This month",
    periodUnits: monthUnits,
    points,
  };
}

function summarizeYearComparison(
  sales: readonly BikeSaleRecord[],
  referenceDate: Date,
): SalesComparisonSummary {
  const year = referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth();
  const points: SalesComparisonPoint[] = Array.from({ length: 12 }, (_, monthIndex) => {
    const monthDate = new Date(year, monthIndex, 1);
    return {
      key: `${year}-${monthIndex + 1}`,
      label: monthDate.toLocaleDateString("en-IN", { month: "short" }),
      detailLabel: monthDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
      units: 0,
      transactions: 0,
      isCurrent: monthIndex === currentMonth,
    };
  });

  let yearUnits = 0;
  for (const sale of sales) {
    const saleDate = new Date(sale.createdAt);
    if (Number.isNaN(saleDate.getTime()) || saleDate.getFullYear() !== year) continue;
    const bucket = points[saleDate.getMonth()];
    if (!bucket) continue;
    bucket.units += sale.units;
    bucket.transactions += 1;
    yearUnits += sale.units;
  }

  const avgPerMonth = Number((yearUnits / (currentMonth + 1)).toFixed(1));
  return {
    range: "year",
    title: "This Month vs This Year",
    subtitle: `Jan–Dec ${year} · Avg ${avgPerMonth} bikes/mo`,
    currentLabel: "This month",
    currentUnits: points[currentMonth]?.units ?? 0,
    periodLabel: "This year",
    periodUnits: yearUnits,
    points,
  };
}

/** Build timeframe breakdown comparing current period bike sales across Today, Week, Month, or Year. */
export function summarizeSalesComparison(
  sales: readonly BikeSaleRecord[],
  range: SalesComparisonRange = "week",
  referenceDate = new Date(),
): SalesComparisonSummary {
  if (range === "today") return summarizeTodayComparison(sales, referenceDate);
  if (range === "month") return summarizeMonthComparison(sales, referenceDate);
  if (range === "year") return summarizeYearComparison(sales, referenceDate);

  const weekly = summarizeWeeklyComparison(sales, referenceDate);
  return {
    range: "week",
    title: "Today vs This Week",
    subtitle: `Mon–Sun · Avg ${weekly.averagePerElapsedDay} bikes/day`,
    currentLabel: "Today",
    currentUnits: weekly.todayUnits,
    periodLabel: "This week",
    periodUnits: weekly.weekUnits,
    points: weekly.days.map((day) => ({
      key: day.dayKey,
      label: day.label,
      detailLabel: day.isToday ? `Today · ${day.fullDate}` : `${day.label} · ${day.fullDate}`,
      units: day.units,
      transactions: day.transactions,
      isCurrent: day.isToday,
    })),
  };
}

/** Filter bike sales by model, period, optional custom date, and free-text query. */
export function filterSales(
  sales: readonly BikeSaleRecord[],
  query: string,
  model = "all",
  period: SalesPeriod = "all",
  referenceDate = new Date(),
  selectedDate?: string,
): BikeSaleRecord[] {
  const needle = query.trim().toLowerCase();
  const normalizedModel = model.trim().toUpperCase();
  return sales.filter((sale) => {
    if (!isSaleInPeriod(sale.createdAt, period, referenceDate, selectedDate)) {
      return false;
    }
    if (normalizedModel !== "ALL" && sale.bikeName.trim().toUpperCase() !== normalizedModel) {
      return false;
    }
    if (!needle) return true;
    return `${sale.bikeName} ${sale.detail} ${sale.soldBy} ${sale.customerName} ${sale.customerPhone} ${sale.chassisNumber} ${sale.engineNumber} ${sale.invoiceNumber}`
      .toLowerCase()
      .includes(needle);
  });
}

/** Compute remaining cash balance due for a bike sale (0 for non-Cash sales or settled balances). */
export function getCashBalanceDue(
  sale: Pick<BikeSaleRecord, "soldBy" | "salePrice" | "units" | "paidByCustomer">,
): number {
  if (sale.soldBy.trim().toLowerCase() !== "cash" || sale.salePrice <= 0) return 0;
  const totalAmount = sale.salePrice * sale.units;
  return Math.max(0, totalAmount - sale.paidByCustomer);
}
