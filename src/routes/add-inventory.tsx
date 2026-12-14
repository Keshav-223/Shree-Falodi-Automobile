import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { AddInventory } from "@/components/inventory-form";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/add-inventory")({
  validateSearch: z.object({ type: z.enum(["part", "bike"]).optional() }),
  head: () =>
    pageHead("Add Inventory", "Add Hero genuine spare parts or new motorcycles to your showroom."),
  component: AddInventoryPage,
});

function AddInventoryPage() {
  const { type } = Route.useSearch();
  return <AddInventory key={type ?? "choose"} initialKind={type} />;
}
