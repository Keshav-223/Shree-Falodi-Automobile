import { createFileRoute } from "@tanstack/react-router";
import { InventoryTable } from "@/components/inventory-table";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/bikes")({
  head: () =>
    pageHead(
      "Bikes Inventory",
      "Manage Hero motorcycle stock, chassis numbers, variants and inventory value.",
    ),
  component: () => <InventoryTable kind="bike" />,
});
