import { formatBikeCategory } from "@/lib/bike-category";
import type { BookingRecord } from "@/lib/bookings";
import { stockStatus, type Item } from "@/lib/inventory";
import { getCashBalanceDue, type BikeSaleRecord } from "@/lib/sales";

export type InventoryReportScope = "part" | "bike" | "all";
export type ReportScope = InventoryReportScope | "sales" | "bookings" | "sales_bookings";

export const reportOptions: readonly { scope: ReportScope; label: string; filename: string }[] = [
  { scope: "part", label: "Spare parts", filename: "hero-spare-parts-report.csv" },
  { scope: "bike", label: "Bikes", filename: "hero-bikes-report.csv" },
  { scope: "sales", label: "Sales", filename: "hero-sales-report.csv" },
  { scope: "bookings", label: "Bookings", filename: "hero-bookings-report.csv" },
  {
    scope: "sales_bookings",
    label: "Sales & Bookings",
    filename: "hero-sales-bookings-report.csv",
  },
  { scope: "all", label: "Total report", filename: "hero-total-report.csv" },
];

function csvRow(values: ReadonlyArray<string | number>) {
  return values.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",");
}

function formatExportDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** Build a CSV report for spare parts, bikes, or the full showroom inventory. */
export function buildInventoryCsv(items: readonly Item[], scope: InventoryReportScope) {
  const filtered = scope === "all" ? items : items.filter((item) => item.kind === scope);

  if (scope === "part") {
    return [
      "Part Name,Compatible Model,Quantity,Status,Selling Price",
      ...filtered.map((item) =>
        csvRow([
          item.name,
          item.model,
          item.quantity,
          stockStatus(item.quantity),
          item.selling_price,
        ]),
      ),
    ].join("\n");
  }

  if (scope === "bike") {
    return [
      "Bike Model,Colour,Category,Quantity,Status,Updated By",
      ...filtered.map((item) =>
        csvRow([
          item.name,
          item.colour,
          formatBikeCategory(item.category) || "None",
          item.quantity,
          stockStatus(item.quantity),
          item.updated_by_name ?? "Not recorded",
        ]),
      ),
    ].join("\n");
  }

  return [
    "Type,Name,Category,Model / Colour,Quantity,Status,Selling Price,Updated By",
    ...filtered.map((item) =>
      csvRow([
        item.kind === "part" ? "Spare part" : "Motorcycle",
        item.name,
        item.kind === "bike" ? formatBikeCategory(item.category) || "None" : "",
        item.kind === "bike" ? item.colour : item.model,
        item.quantity,
        stockStatus(item.quantity),
        item.kind === "part" ? item.selling_price : "",
        item.kind === "bike" ? (item.updated_by_name ?? "Not recorded") : "",
      ]),
    ),
  ].join("\n");
}

/** Build a CSV report of recorded motorcycle sales and cash balances. */
export function buildSalesCsv(sales: readonly BikeSaleRecord[]): string {
  return [
    "Sale Date,Bike Model,Colour,Variant,Units,Sold By,Sale Price,Total Amount,Paid By Customer,Balance Due,Customer Name,Customer Phone,Customer Address,Chassis No,Engine No,Invoice No,Notes",
    ...sales.map((sale) =>
      csvRow([
        formatExportDate(sale.createdAt),
        sale.bikeName,
        sale.colour,
        sale.variant,
        sale.units,
        sale.soldBy,
        sale.salePrice,
        sale.salePrice * sale.units,
        sale.paidByCustomer,
        getCashBalanceDue(sale),
        sale.customerName,
        sale.customerPhone,
        sale.customerAddress,
        sale.chassisNumber,
        sale.engineNumber,
        sale.invoiceNumber,
        sale.notes,
      ]),
    ),
  ].join("\n");
}

/** Build a CSV report of motorcycle customer bookings and delivery statuses. */
export function buildBookingsCsv(bookings: readonly BookingRecord[]): string {
  return [
    "Booked On,Delivery Date,Status,Customer Name,Bike Model,Colour,Sold By,Advance Payment,Chassis No,Delivered At",
    ...bookings.map((booking) =>
      csvRow([
        formatExportDate(booking.createdAt),
        booking.deliveryDate,
        booking.delivered ? "Delivered" : "Pending",
        booking.customerName,
        booking.bikeModel,
        booking.colour,
        booking.soldBy,
        booking.advancePayment,
        booking.chassisNumber,
        booking.deliveredAt ? formatExportDate(booking.deliveredAt) : "",
      ]),
    ),
  ].join("\n");
}

/** Build a combined CSV report containing both motorcycle sales and customer bookings. */
export function buildSalesAndBookingsCsv(
  sales: readonly BikeSaleRecord[],
  bookings: readonly BookingRecord[],
): string {
  return [
    "Record Type,Date,Delivery Date,Status,Bike Model,Colour,Sold By,Units,Total / Sale Amount,Paid / Advance Amount,Balance Due,Customer Name,Customer Phone,Customer Address,Chassis No,Engine No,Invoice No,Notes",
    ...sales.map((sale) =>
      csvRow([
        "Sale",
        formatExportDate(sale.createdAt),
        "",
        "Sold",
        sale.bikeName,
        sale.colour,
        sale.soldBy,
        sale.units,
        sale.salePrice * sale.units,
        sale.paidByCustomer,
        getCashBalanceDue(sale),
        sale.customerName,
        sale.customerPhone,
        sale.customerAddress,
        sale.chassisNumber,
        sale.engineNumber,
        sale.invoiceNumber,
        sale.notes,
      ]),
    ),
    ...bookings.map((booking) =>
      csvRow([
        "Booking",
        formatExportDate(booking.createdAt),
        booking.deliveryDate,
        booking.delivered ? "Delivered" : "Pending",
        booking.bikeModel,
        booking.colour,
        booking.soldBy,
        1,
        "",
        booking.advancePayment,
        "",
        booking.customerName,
        "",
        "",
        booking.chassisNumber,
        "",
        "",
        "",
      ]),
    ),
  ].join("\n");
}

/** Build the CSV payload for any selected showroom report scope. */
export function buildExportCsv(
  data: {
    items: readonly Item[];
    sales?: readonly BikeSaleRecord[];
    bookings?: readonly BookingRecord[];
  },
  scope: ReportScope,
): string {
  if (scope === "sales") return buildSalesCsv(data.sales ?? []);
  if (scope === "bookings") return buildBookingsCsv(data.bookings ?? []);
  if (scope === "sales_bookings") {
    return buildSalesAndBookingsCsv(data.sales ?? [], data.bookings ?? []);
  }
  return buildInventoryCsv(data.items, scope);
}
