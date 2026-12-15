import { useMemo, useState } from "react";
import {
  Bike,
  BookmarkCheck,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { formatLocalDateInput } from "@/lib/bike-movement";
import {
  filterBookings,
  summarizeBookings,
  type BookingInput,
  type BookingPeriodFilter,
  type BookingRecord,
} from "@/lib/bookings";
import { AnimatedNumber } from "./animated-number";
import { AccessDenied } from "./access-denied";
import { useInventory } from "./inventory-provider";
import { BookingDialog } from "./booking-dialog";
import { BookingDetailsDialog } from "./booking-details-dialog";

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function BookingsView() {
  const { items, bookings, user, loading, saveBooking, setBookingDelivered, deleteBooking, can } =
    useInventory();
  const canView = can("bookings", "view");
  const canCreate = can("bookings", "create");
  const canEdit = can("bookings", "edit");
  const canDelete = can("bookings", "delete");
  const [query, setQuery] = useState("");
  const [modelFilter, setModelFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState<BookingPeriodFilter>("all");
  const [selectedDate, setSelectedDate] = useState(() => formatLocalDateInput());
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const referenceDate = new Date();
  const todayKey = formatLocalDateInput(referenceDate);
  const summary = summarizeBookings(bookings, referenceDate);

  const bookedModels = useMemo(
    () => Array.from(new Set(bookings.map((b) => b.bikeModel.trim().toUpperCase()))),
    [bookings],
  );
  const filtered = filterBookings(
    bookings,
    query,
    modelFilter,
    periodFilter,
    referenceDate,
    selectedDate,
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * 8, current * 8);
  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId],
  );

  async function handleSaveBooking(input: BookingInput, existingId?: string) {
    setBusy(true);
    try {
      await saveBooking(input, existingId);
      if (existingId) {
        toast.success("Booking updated");
      } else if (input.allowOutOfStock) {
        toast.warning("Booking added without deducting inventory (out of stock)");
      } else {
        toast.success("Booking added & 1 bike deducted from stock");
      }
      setFormOpen(false);
      setEditingBooking(null);
      if (!existingId) setPage(1);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBooking(booking: BookingRecord) {
    setBusy(true);
    try {
      await deleteBooking(booking.id);
      setSelectedBookingId(null);
      toast.success("Booking deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to delete booking");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleDelivered(booking: BookingRecord, delivered: boolean) {
    setBusy(true);
    try {
      await setBookingDelivered(booking.id, delivered);
      toast.success(
        delivered ? `${booking.bikeModel} marked as delivered` : "Booking marked as not delivered",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update delivery status");
    } finally {
      setBusy(false);
    }
  }

  const showingDelivered = periodFilter === "delivered";

  if (user && !canView) {
    return <AccessDenied moduleName="Bookings" />;
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SHOWROOM BOOKINGS</div>
          <h1>
            Bookings<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Manage customer motorcycle bookings, advances, and deliveries.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            aria-pressed={showingDelivered}
            className={showingDelivered ? "border-primary bg-primary/15 text-primary" : ""}
            onClick={() => {
              setPeriodFilter(showingDelivered ? "all" : "delivered");
              setPage(1);
            }}
          >
            <CheckCircle2 size={15} />
            Delivered
            <span className="ml-1 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-foreground tabular-nums">
              {loading ? "—" : <AnimatedNumber value={summary.deliveredBookings} />}
            </span>
          </Button>
          {canCreate && (
            <Button
              onClick={() => {
                setEditingBooking(null);
                setFormOpen(true);
              }}
            >
              <Plus size={16} />
              Add booking
            </Button>
          )}
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-4 xl:grid-cols-4">
        {(
          [
            {
              key: "all",
              label: "Total bookings",
              value: summary.totalBookings,
              note: `${summary.pendingBookings} pending · ${summary.deliveredBookings} delivered`,
              icon: BookmarkCheck,
              colour: "text-primary",
            },
            {
              key: "today",
              label: "Delivering today",
              value: summary.todayDeliveries,
              note: `Scheduled for ${formatShortDate(todayKey)}`,
              icon: CalendarDays,
              colour: "text-warning",
            },
            {
              key: "upcoming",
              label: "Upcoming deliveries",
              value: summary.upcomingDeliveries,
              note: "Future scheduled deliveries",
              icon: CalendarClock,
              colour: "text-info",
            },
          ] as const
        ).map((card) => {
          const active = card.key !== "all" && periodFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setPeriodFilter(active ? "all" : card.key);
                setPage(1);
              }}
              className={`panel cursor-pointer p-3.5 text-left transition-colors hover:border-primary/55 hover:bg-primary/10 sm:p-5 ${
                active ? "border-primary" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="stat-label mb-0 pr-0">{card.label}</p>
                <span className={`shrink-0 rounded-md bg-secondary p-1.5 sm:p-2 ${card.colour}`}>
                  <card.icon size={15} />
                </span>
              </div>
              <p className="stat-value mt-2 text-2xl sm:mt-3 sm:text-[31px]">
                {loading ? "—" : <AnimatedNumber value={card.value} />}
              </p>
              <p className="stat-note mt-2 sm:mt-3">{card.note}</p>
            </button>
          );
        })}

        <div className="panel p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <p className="stat-label mb-0 pr-0">Advance collected</p>
            <span className="shrink-0 rounded-md bg-secondary p-1.5 text-success sm:p-2">
              <IndianRupee size={15} />
            </span>
          </div>
          <p className="stat-value mt-2 text-xl sm:mt-3 sm:text-[31px] tabular-nums">
            {loading ? "—" : <AnimatedNumber value={summary.totalAdvance} currency />}
          </p>
          <p className="stat-note mt-2 truncate sm:mt-3">
            {bookings[0] ? `Latest: ${bookings[0].customerName}` : "No bookings recorded yet"}
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h2>{showingDelivered ? "Delivered Bikes" : "Customer Bookings"}</h2>
          <span className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "record" : "records"}
          </span>
        </div>

        <div className="filters">
          <input
            aria-label="Search bookings"
            placeholder="Search customer, bike model, color, chassis or sold by…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter bookings by delivery date"
            value={periodFilter}
            options={[
              { value: "all", label: "All bookings" },
              { value: "pending", label: "Pending delivery" },
              { value: "today", label: "Delivering today" },
              { value: "upcoming", label: "Upcoming deliveries" },
              { value: "delivered", label: "Delivered" },
              { value: "past", label: "Past delivery dates" },
              { value: "date", label: "Select delivery date" },
            ]}
            onValueChange={(nextValue) => {
              setPeriodFilter(nextValue as BookingPeriodFilter);
              setPage(1);
            }}
          />
          {periodFilter === "date" && (
            <DateInput
              aria-label="Choose booking delivery date"
              value={selectedDate}
              onChange={(nextDate) => {
                setSelectedDate(nextDate);
                setPage(1);
              }}
            />
          )}
          <ThemedSelect
            aria-label="Filter bookings by bike model"
            value={modelFilter}
            options={[
              { value: "all", label: "All models" },
              ...bookedModels.filter(Boolean).map((model) => ({ value: model, label: model })),
            ]}
            onValueChange={(nextValue) => {
              setModelFilter(nextValue);
              setPage(1);
            }}
          />
        </div>

        <div className="divide-y divide-border md:hidden">
          {rows.map((booking) => (
            <button
              key={booking.id}
              type="button"
              onClick={() => setSelectedBookingId(booking.id)}
              className="group w-full cursor-pointer p-4 text-left transition-colors hover:bg-primary/10"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="item-icon mt-0.5">
                    <Bike size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-base font-semibold transition-colors group-hover:text-primary">
                      {booking.customerName}
                    </div>
                    <div className="mt-0.5 break-words text-xs text-muted-foreground">
                      <span className="font-medium uppercase text-foreground/90">
                        {booking.bikeModel}
                      </span>{" "}
                      · {booking.colour}
                    </div>
                    {booking.chassisNumber && (
                      <div className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                        Chassis: {booking.chassisNumber}
                      </div>
                    )}
                  </div>
                </div>
                {booking.delivered ? (
                  <span className="status shrink-0 border border-success/40 bg-success/15 text-success">
                    Delivered
                  </span>
                ) : booking.deliveryDate === todayKey ? (
                  <span className="status low shrink-0">Today</span>
                ) : (
                  <span className="status neutral shrink-0">Pending</span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
                <div>
                  <span className="text-muted-foreground">Advance: </span>
                  <AnimatedNumber
                    value={booking.advancePayment}
                    currency
                    replayKey={`${periodFilter}-${modelFilter}-${current}`}
                    className="text-sm font-semibold text-foreground"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground tabular-nums">
                  <span>{booking.soldBy}</span>
                  <span>·</span>
                  <span>{formatShortDate(booking.deliveryDate)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="hidden table-scroll md:block">
          <table>
            <thead>
              <tr>
                <th>CUSTOMER &amp; BIKE</th>
                <th>ADVANCE PAYMENT</th>
                <th>SOLD BY</th>
                <th>DELIVERY DATE</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((booking) => (
                <tr
                  key={booking.id}
                  className="group cursor-pointer"
                  onClick={() => setSelectedBookingId(booking.id)}
                >
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="item-icon">
                        <Bike size={17} />
                      </span>
                      <div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedBookingId(booking.id);
                          }}
                          className="cursor-pointer text-left text-base font-semibold break-words transition-colors group-hover:text-primary focus-visible:text-primary focus-visible:outline-none focus-visible:underline"
                        >
                          {booking.customerName}
                        </button>
                        <div className="text-sm text-muted-foreground">
                          <span className="font-medium uppercase text-foreground/90">
                            {booking.bikeModel}
                          </span>{" "}
                          · {booking.colour}
                        </div>
                        {booking.chassisNumber && (
                          <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                            Chassis: {booking.chassisNumber}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <AnimatedNumber
                      value={booking.advancePayment}
                      currency
                      replayKey={`${periodFilter}-${modelFilter}-${current}`}
                      className="text-base font-semibold"
                    />
                  </td>
                  <td>
                    <span className="text-sm text-muted-foreground">{booking.soldBy}</span>
                  </td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {formatShortDate(booking.deliveryDate)}
                      </span>
                      {booking.delivered ? (
                        <span className="status border border-success/40 bg-success/15 text-success">
                          Delivered
                        </span>
                      ) : (
                        booking.deliveryDate === todayKey && (
                          <span className="status low">Today</span>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!rows.length && (
          <div className="empty">
            <div>
              {loading
                ? "Loading customer bookings…"
                : bookings.length
                  ? "No bookings match that filter."
                  : "No bike bookings added yet."}
            </div>
            {!loading && !bookings.length && canCreate && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setEditingBooking(null);
                  setFormOpen(true);
                }}
              >
                <Plus size={14} />
                Add first booking
              </Button>
            )}
          </div>
        )}

        <div className="table-footer">
          <span>
            {filtered.length
              ? `${(current - 1) * 8 + 1}–${Math.min(current * 8, filtered.length)} of ${filtered.length}`
              : "0 records"}
          </span>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous page"
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              Page {current} of {pages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next page"
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </section>

      <BookingDialog
        open={formOpen && (editingBooking ? canEdit : canCreate)}
        initialBooking={editingBooking}
        items={items}
        bookings={bookings}
        busy={busy}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingBooking(null);
        }}
        onSubmit={handleSaveBooking}
      />

      <BookingDetailsDialog
        booking={selectedBooking}
        busy={busy}
        canEdit={canEdit}
        canDelete={canDelete}
        onOpenChange={(open) => {
          if (!open) setSelectedBookingId(null);
        }}
        onEdit={(booking) => {
          setSelectedBookingId(null);
          setEditingBooking(booking);
          setFormOpen(true);
        }}
        onDelete={handleDeleteBooking}
        onToggleDelivered={handleToggleDelivered}
      />
    </>
  );
}
