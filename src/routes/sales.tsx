import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SalesView } from "@/components/sales-view";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/sales")({
  validateSearch: z.object({
    period: z.enum(["all", "today", "month", "date"]).optional(),
    date: z.string().optional(),
  }),
  head: () => pageHead("Sales", "Record Hero showroom bike sales and review motorcycles sold."),
  component: SalesPage,
});

function SalesPage() {
  const { period, date } = Route.useSearch();
  return (
    <SalesView
      key={`${period ?? "all"}-${date ?? ""}`}
      initialPeriod={period ?? "all"}
      initialDate={date}
    />
  );
}
