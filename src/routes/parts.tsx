import { createFileRoute } from "@tanstack/react-router";
import { InventoryTable } from "@/components/inventory-table";
import { pageHead } from "@/lib/page-head";
import { z } from "zod";
export const Route = createFileRoute("/parts")({
  validateSearch: z.object({ q: z.string().optional(), availability: z.string().optional() }),
  head: () =>
    pageHead(
      "Parts Inventory",
      "Manage Hero genuine spare parts, quantities, suppliers and stock value.",
    ),
  component: Parts,
});
function Parts() {
  const search = Route.useSearch();
  return (
    <InventoryTable
      key={`${search.q ?? ""}-${search.availability ?? ""}`}
      kind="part"
      initialQuery={search.q ?? ""}
      initialAvailability={search.availability ?? "all"}
    />
  );
}
