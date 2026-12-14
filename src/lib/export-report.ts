import { formatBikeCategory } from "@/lib/bike-category";
import { stockStatus, type Item } from "@/lib/inventory";

export type ReportScope = "part" | "bike" | "all";

export const reportOptions: readonly { scope: ReportScope; label: string; filename: string }[] = [
  { scope: "part", label: "Spare parts", filename: "hero-spare-parts-report.csv" },
  { scope: "bike", label: "Bikes", filename: "hero-bikes-report.csv" },
  { scope: "all", label: "Total report", filename: "hero-total-report.csv" },
];

function csvRow(values: ReadonlyArray<string | number>) {
  return values.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(",");
}

/** Build a CSV report for spare parts, bikes, or the full showroom inventory. */
export function buildInventoryCsv(items: readonly Item[], scope: ReportScope) {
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
