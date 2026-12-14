import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/dashboard";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      ...pageHead(
        "Inventory Overview",
        "Hero showroom inventory dashboard with parts, bikes, stock alerts and recent movements.",
      ).meta,
    ],
  }),
  component: Dashboard,
});
