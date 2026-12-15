import type { ReactNode } from "react";
import { Bike, CalendarDays, CheckCircle2, Clock, Pencil, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatLocalDateInput } from "@/lib/bike-movement";
import type { BookingRecord } from "@/lib/bookings";
import { AnimatedNumber } from "./animated-number";

function BookingDetailItem({
  label,
  value,
  highlight = false,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  highlight?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-1 break-words text-sm ${
          highlight ? "font-semibold text-foreground" : "text-foreground/90"
        } ${mono ? "font-mono text-xs tracking-wide" : ""}`}
      >
        {value || "Not recorded"}
      </div>
    </div>
  );
}

function formatDeliveryDisplay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function BookingDetailsDialog({
  booking,
  busy,
  canEdit = true,
  canDelete = true,
  onOpenChange,
  onEdit,
  onDelete,
  onToggleDelivered,
}: {
  booking: BookingRecord | null;
  busy: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (booking: BookingRecord) => void;
  onDelete: (booking: BookingRecord) => Promise<void>;
  onToggleDelivered: (booking: BookingRecord, delivered: boolean) => Promise<void>;
}) {
  const todayKey = formatLocalDateInput();
  const statusLabel = !booking
    ? ""
    : booking.delivered
      ? "Delivered"
      : booking.deliveryDate === todayKey
        ? "Delivery Today"
        : booking.deliveryDate > todayKey
          ? "Upcoming Delivery"
          : "Past Delivery Date";

  return (
    <Dialog open={!!booking} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-[560px]">
        {booking && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Bike Booking
                  </span>
                  <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[10px] font-medium text-foreground">
                    {booking.soldBy}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] ${
                      booking.delivered
                        ? "border-success/40 bg-success/15 font-medium text-success"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {statusLabel}
                  </span>
                </div>
                <DialogTitle className="text-xl font-bold">{booking.customerName}</DialogTitle>
                <DialogDescription className="mt-1">
                  {booking.bikeModel} · {booking.colour}
                </DialogDescription>
              </div>
              {(canEdit || canDelete) && (
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEdit(booking)}
                      disabled={busy}
                    >
                      <Pencil size={13} />
                      Edit
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void onDelete(booking)}
                      disabled={busy}
                    >
                      <Trash2 size={13} />
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="grid gap-4">
              <section className="rounded-lg border border-border bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                      <CheckCircle2 size={14} />
                      Delivery Status
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {booking.delivered
                        ? "This motorcycle has been delivered to the customer."
                        : "Mark whether this booked bike is delivered or not."}
                    </p>
                  </div>
                  {canEdit ? (
                    <div
                      role="group"
                      aria-label="Update delivered status"
                      className="inline-flex rounded-md border border-border bg-card p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={!booking.delivered}
                        disabled={busy}
                        onClick={() => {
                          if (booking.delivered) void onToggleDelivered(booking, false);
                        }}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                          !booking.delivered
                            ? "bg-secondary text-foreground shadow-sm"
                            : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                        }`}
                      >
                        <Clock size={13} />
                        Not delivered
                      </button>
                      <button
                        type="button"
                        aria-pressed={booking.delivered}
                        disabled={busy}
                        onClick={() => {
                          if (!booking.delivered) void onToggleDelivered(booking, true);
                        }}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors ${
                          booking.delivered
                            ? "bg-success/20 text-success shadow-sm"
                            : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
                        }`}
                      >
                        <CheckCircle2 size={13} />
                        Delivered
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
                        booking.delivered
                          ? "border-success/35 bg-success/15 text-success"
                          : "border-border bg-card text-muted-foreground"
                      }`}
                    >
                      {booking.delivered ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                      {booking.delivered ? "Delivered" : "Not delivered"}
                    </span>
                  )}
                </div>
              </section>

              <section className="rounded-lg border border-border bg-background p-4">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                  <User size={14} />
                  Customer &amp; Delivery
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <BookingDetailItem
                    label="Name of Customer"
                    value={booking.customerName}
                    highlight
                  />
                  <BookingDetailItem
                    label="Delivery Date"
                    value={formatDeliveryDisplay(booking.deliveryDate)}
                    highlight
                  />
                  <BookingDetailItem
                    label="Booked on"
                    value={new Date(booking.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  />
                </div>
              </section>

              <section className="rounded-lg border border-border bg-background p-4">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                  <Bike size={14} />
                  Motorcycle &amp; Payment
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <BookingDetailItem label="Bike Model" value={booking.bikeModel} highlight />
                  <BookingDetailItem label="Color" value={booking.colour} />
                  <BookingDetailItem label="Sold by" value={booking.soldBy} highlight />
                  <BookingDetailItem
                    label="Advance Payment"
                    value={
                      <AnimatedNumber
                        value={booking.advancePayment}
                        currency
                        replayKey={booking.id}
                      />
                    }
                    highlight
                  />
                  <div className="sm:col-span-2">
                    <BookingDetailItem
                      label="Chassis No"
                      value={booking.chassisNumber || "Pending allocation"}
                      mono={Boolean(booking.chassisNumber)}
                    />
                  </div>
                </div>
              </section>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays size={13} />
              Scheduled delivery on {formatDeliveryDisplay(booking.deliveryDate)}.
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
