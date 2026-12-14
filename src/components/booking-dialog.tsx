import { useRef, useState } from "react";
import { CheckCircle2, Clock, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComboInput } from "@/components/ui/combo-input";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ThemedSelect } from "@/components/ui/themed-select";
import type { Item } from "@/lib/inventory";
import { formatLocalDateInput } from "@/lib/bike-movement";
import {
  bookingSoldByOptions,
  checkBookingBikeAvailability,
  extractBookingSuggestions,
  formatBookingUnavailableMessage,
  normalizeBookingInput,
  type BookingInput,
  type BookingRecord,
} from "@/lib/bookings";
import { FieldLabel } from "./sale-details-fields";

interface BookingFormProps {
  initialBooking?: BookingRecord | null | undefined;
  items: readonly Item[];
  bookings: readonly BookingRecord[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: BookingInput, existingId?: string) => Promise<void>;
}

function BookingForm({
  initialBooking,
  items,
  bookings,
  busy,
  onCancel,
  onSubmit,
}: BookingFormProps) {
  const [customerName, setCustomerName] = useState(() => initialBooking?.customerName ?? "");
  const [bikeModel, setBikeModel] = useState(() => initialBooking?.bikeModel ?? "");
  const [colour, setColour] = useState(() => initialBooking?.colour ?? "");
  const [deliveryDate, setDeliveryDate] = useState(() => initialBooking?.deliveryDate ?? "");
  const [soldBy, setSoldBy] = useState(() => initialBooking?.soldBy ?? "");
  const [advancePayment, setAdvancePayment] = useState(() =>
    initialBooking ? String(initialBooking.advancePayment) : "",
  );
  const [chassisNumber, setChassisNumber] = useState(() => initialBooking?.chassisNumber ?? "");
  const [delivered, setDelivered] = useState(() => initialBooking?.delivered ?? false);
  const [formError, setFormError] = useState<string | null>(null);
  const [unavailableDenial, setUnavailableDenial] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const todayKey = formatLocalDateInput();
  const minDeliveryDate =
    initialBooking && initialBooking.deliveryDate < todayKey
      ? initialBooking.deliveryDate
      : todayKey;
  const suggestions = extractBookingSuggestions(items, bookings);
  const liveAvailability =
    !initialBooking && bikeModel.trim() && colour.trim()
      ? checkBookingBikeAvailability(items, { bikeModel, colour, chassisNumber })
      : null;

  function buildInput(allowOutOfStock = false): BookingInput {
    return {
      customerName,
      bikeModel,
      colour,
      deliveryDate,
      soldBy,
      advancePayment,
      chassisNumber,
      delivered,
      allowOutOfStock,
    };
  }

  async function confirmAnyway() {
    if (busy) return;
    if (formRef.current && !formRef.current.reportValidity()) return;
    const input = buildInput(true);
    try {
      normalizeBookingInput(input, new Date(), initialBooking?.deliveryDate);
      setFormError(null);
      setUnavailableDenial(null);
      await onSubmit(input, initialBooking?.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to save booking.");
    }
  }

  return (
    <form
      ref={formRef}
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const input = buildInput(false);
        try {
          const normalized = normalizeBookingInput(input, new Date(), initialBooking?.deliveryDate);
          if (!initialBooking) {
            const availability = checkBookingBikeAvailability(items, normalized);
            if (!availability.available) {
              setFormError(null);
              setUnavailableDenial(
                formatBookingUnavailableMessage(
                  normalized.bikeModel,
                  normalized.colour,
                  availability,
                ),
              );
              return;
            }
          }
          setFormError(null);
          setUnavailableDenial(null);
          await onSubmit(input, initialBooking?.id);
        } catch (err) {
          setUnavailableDenial(null);
          setFormError(err instanceof Error ? err.message : "Unable to save booking.");
        }
      }}
    >
      <label>
        <FieldLabel label="Name of Customer" required />
        <input
          name="booking_customer_name"
          type="text"
          className="capitalize"
          value={customerName}
          onChange={(e) => {
            setCustomerName(e.target.value);
            if (formError) setFormError(null);
          }}
          placeholder="Enter customer name"
          required
        />
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <FieldLabel label="Bike Model" required />
          <ComboInput
            name="booking_bike_model"
            aria-label="Bike Model"
            value={bikeModel}
            options={suggestions.models}
            className="uppercase"
            optionClassName="uppercase"
            onChange={(nextValue) => {
              setBikeModel(nextValue);
              if (formError) setFormError(null);
              if (unavailableDenial) setUnavailableDenial(null);
            }}
            placeholder="e.g. SPLENDOR PLUS"
            required
          />
        </label>
        <label>
          <FieldLabel label="Color" required />
          <ComboInput
            name="booking_colour"
            aria-label="Color"
            value={colour}
            options={suggestions.colours}
            className="capitalize"
            optionClassName="capitalize"
            onChange={(nextValue) => {
              setColour(nextValue);
              if (formError) setFormError(null);
              if (unavailableDenial) setUnavailableDenial(null);
            }}
            placeholder="e.g. Black"
            required
          />
        </label>
      </div>

      {liveAvailability && (
        <div
          className={`rounded-md border px-3 py-2 text-xs ${
            liveAvailability.available
              ? "border-success/35 bg-success/10 text-success"
              : "border-warning/35 bg-warning/10 text-warning"
          }`}
        >
          {liveAvailability.available
            ? `In stock: ${liveAvailability.totalStockForColor} available — 1 will be deducted from Bikes Inventory.`
            : `${formatBookingUnavailableMessage(bikeModel, colour, liveAvailability)}`}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <FieldLabel label="Delivery Date" required />
          <DateInput
            name="booking_delivery_date"
            aria-label="Delivery Date"
            min={minDeliveryDate}
            value={deliveryDate}
            onChange={(nextValue) => {
              setDeliveryDate(nextValue);
              if (formError) setFormError(null);
            }}
            required
          />
        </label>
        <label>
          <FieldLabel label="Sold by" required />
          <ThemedSelect
            name="booking_sold_by"
            aria-label="Sold by"
            value={soldBy}
            placeholder="Select option"
            options={bookingSoldByOptions}
            onValueChange={(nextValue) => {
              setSoldBy(nextValue);
              if (formError) setFormError(null);
            }}
          />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <FieldLabel label="Advance Payment (₹)" required />
          <input
            name="booking_advance_payment"
            type="number"
            min={0}
            step={1}
            value={advancePayment}
            onChange={(e) => {
              setAdvancePayment(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="e.g. 15000"
            required
          />
        </label>
        <label>
          <FieldLabel label="Chassis No" />
          <ComboInput
            name="booking_chassis_number"
            aria-label="Chassis No"
            value={chassisNumber}
            options={suggestions.chassisNumbers}
            className="uppercase"
            optionClassName="font-mono uppercase"
            onChange={(nextValue) => {
              setChassisNumber(nextValue);
              if (formError) setFormError(null);
              if (unavailableDenial) setUnavailableDenial(null);
            }}
            placeholder="Enter chassis number"
          />
        </label>
      </div>

      {initialBooking && (
        <div className="grid gap-2">
          <span className="text-[13px] text-muted-foreground">Delivery Status</span>
          <div
            role="group"
            aria-label="Booking delivered status"
            className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1"
          >
            <button
              type="button"
              aria-pressed={!delivered}
              onClick={() => setDelivered(false)}
              className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
                !delivered
                  ? "bg-secondary text-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
              }`}
            >
              <Clock size={14} />
              Not delivered
            </button>
            <button
              type="button"
              aria-pressed={delivered}
              onClick={() => setDelivered(true)}
              className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
                delivered
                  ? "bg-success/20 text-success shadow-sm"
                  : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
              }`}
            >
              <CheckCircle2 size={14} />
              Delivered
            </button>
          </div>
        </div>
      )}

      {unavailableDenial && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/55 bg-primary/15 px-4 py-3"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <TriangleAlert size={17} className="mt-0.5 shrink-0 text-primary" />
            <div>
              <div className="text-sm font-semibold text-foreground">
                Booking denied — Not in stock
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{unavailableDenial}</p>
            </div>
          </div>
          <Button type="button" size="sm" disabled={busy} onClick={() => void confirmAnyway()}>
            Enter anyway
          </Button>
        </div>
      )}

      {formError && <p className="text-sm text-primary">{formError}</p>}

      <div className="mt-1 flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : initialBooking ? "Update booking" : "Add booking"}
        </Button>
      </div>
    </form>
  );
}

export function BookingDialog({
  open,
  initialBooking,
  items,
  bookings,
  busy,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  initialBooking?: BookingRecord | null | undefined;
  items: readonly Item[];
  bookings: readonly BookingRecord[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: BookingInput, existingId?: string) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-[560px]">
        <DialogTitle className="text-xl font-bold">
          {initialBooking ? "Edit booking" : "Add booking"}
        </DialogTitle>
        <DialogDescription>
          Enter customer, motorcycle, delivery date, payment mode, and advance payment details.
        </DialogDescription>
        {open && (
          <BookingForm
            key={initialBooking?.id ?? "new"}
            initialBooking={initialBooking}
            items={items}
            bookings={bookings}
            busy={busy}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
