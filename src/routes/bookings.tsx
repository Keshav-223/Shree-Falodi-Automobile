import { createFileRoute } from "@tanstack/react-router";
import { BookingsView } from "@/components/bookings-view";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/bookings")({
  head: () => pageHead("Bookings", "Track Hero showroom bike bookings, advances, and deliveries."),
  component: BookingsPage,
});

function BookingsPage() {
  return <BookingsView />;
}
