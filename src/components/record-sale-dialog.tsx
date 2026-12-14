import { useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ThemedSelect } from "@/components/ui/themed-select";
import type { Item } from "@/lib/inventory";
import { formatBikeCategory } from "@/lib/bike-category";
import {
  bikeSaleSoldByOptions,
  createSaleDetailsDraft,
  draftToSaleDetails,
  evaluateBikeMovement,
  formatLocalDateInput,
  resolveMovementTimestamp,
  validateAddedBy,
  validateRequiredSaleDetails,
  type MovementMeta,
} from "@/lib/bike-movement";
import { FieldLabel, SaleDetailsFields } from "./sale-details-fields";

function formatBikeOption(item: Item): string {
  const details = [item.variant, item.colour, formatBikeCategory(item.category)]
    .filter(Boolean)
    .join(" · ");
  return `${item.name}${details ? ` — ${details}` : ""} (${item.quantity} in stock)`;
}

function RecordBikeSaleForm({
  bikes,
  busy,
  onCancel,
  onSubmit,
}: {
  bikes: readonly Item[];
  busy: boolean;
  onCancel: () => void;
  onSubmit: (item: Item, delta: number, meta: MovementMeta) => Promise<void>;
}) {
  const todayValue = formatLocalDateInput();
  const todayDisplay = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const firstBike = bikes[0] ?? null;
  const [selectedId, setSelectedId] = useState<string>(() => firstBike?.id ?? "");
  const [quantityText, setQuantityText] = useState("1");
  const [soldBy, setSoldBy] = useState("");
  const [dateMode, setDateMode] = useState<"current" | "custom">("current");
  const [customDate, setCustomDate] = useState<string>(todayValue);
  const [detailsDraft, setDetailsDraft] = useState(() =>
    createSaleDetailsDraft({
      chassisNumber: firstBike?.vin ?? "",
      engineNumber: firstBike?.engine_number ?? "",
      salePrice: firstBike?.selling_price ?? 0,
    }),
  );
  const [formError, setFormError] = useState<string | null>(null);

  const selectedBike = bikes.find((item) => item.id === selectedId) ?? firstBike;
  const evaluation = selectedBike
    ? evaluateBikeMovement(selectedBike.quantity, "out", quantityText)
    : null;

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!selectedBike || !evaluation?.valid || busy) return;
        try {
          if (!soldBy) {
            setFormError("Please select a Sold by option.");
            return;
          }
          const actor = validateAddedBy(soldBy);
          const selectedDate = dateMode === "current" ? todayValue : customDate;
          resolveMovementTimestamp(selectedDate);
          validateRequiredSaleDetails(detailsDraft);
          setFormError(null);
          await onSubmit(selectedBike, evaluation.delta, {
            addedBy: actor,
            date: selectedDate,
            details: draftToSaleDetails(detailsDraft),
          });
        } catch (err) {
          setFormError(err instanceof Error ? err.message : "Please select a Sold by option.");
        }
      }}
    >
      <label>
        <FieldLabel label="Motorcycle" required />
        <ThemedSelect
          aria-label="Motorcycle to sell"
          value={selectedBike?.id ?? ""}
          disabled={!bikes.length}
          placeholder="No in-stock motorcycles available"
          options={bikes.map((bike) => ({ value: bike.id, label: formatBikeOption(bike) }))}
          onValueChange={(nextId) => {
            setSelectedId(nextId);
            const nextBike = bikes.find((b) => b.id === nextId);
            if (nextBike) {
              setDetailsDraft((prev) => ({
                ...prev,
                chassisNumber: nextBike.vin ?? "",
                engineNumber: nextBike.engine_number ?? "",
                salePrice:
                  nextBike.selling_price > 0 ? String(nextBike.selling_price) : prev.salePrice,
              }));
            }
          }}
        />
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label>
          <FieldLabel label="Quantity sold" required />
          <input
            name="quantity"
            type="number"
            min={1}
            max={selectedBike?.quantity ?? undefined}
            step={1}
            value={quantityText}
            onChange={(e) => setQuantityText(e.target.value)}
            required
          />
        </label>
        <label>
          <FieldLabel label="Sold by" required />
          <ThemedSelect
            name="sold_by"
            aria-label="Sold by"
            value={soldBy}
            placeholder="Select option"
            options={bikeSaleSoldByOptions}
            onValueChange={(nextValue) => {
              setSoldBy(nextValue);
              if (formError) setFormError(null);
            }}
          />
        </label>
      </div>

      <div className="grid gap-2">
        <span className="text-[13px] text-muted-foreground">
          <FieldLabel label="Sale date" required />
        </span>
        <div
          role="group"
          aria-label="Sale date option"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1"
        >
          <button
            type="button"
            aria-pressed={dateMode === "current"}
            onClick={() => {
              setDateMode("current");
              if (formError) setFormError(null);
            }}
            className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
              dateMode === "current"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
            }`}
          >
            <Clock size={14} />
            Current date
          </button>
          <button
            type="button"
            aria-pressed={dateMode === "custom"}
            onClick={() => {
              setDateMode("custom");
              if (formError) setFormError(null);
            }}
            className={`flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
              dateMode === "custom"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
            }`}
          >
            <CalendarDays size={14} />
            Choose date
          </button>
        </div>

        {dateMode === "current" ? (
          <div className="rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            Using today&apos;s date:{" "}
            <span className="font-medium text-foreground">{todayDisplay}</span>
          </div>
        ) : (
          <DateInput
            name="sale_date"
            aria-label="Choose sale date"
            value={customDate}
            onChange={(nextDate) => {
              setCustomDate(nextDate);
              if (formError) setFormError(null);
            }}
            required
          />
        )}
      </div>

      <SaleDetailsFields
        draft={detailsDraft}
        onChange={setDetailsDraft}
        onClearError={() => {
          if (formError) setFormError(null);
        }}
        requiredFields
      />

      {formError ? (
        <p className="text-sm text-primary">{formError}</p>
      ) : selectedBike && evaluation ? (
        <p className={`text-sm ${evaluation.valid ? "text-muted-foreground" : "text-primary"}`}>
          {evaluation.valid
            ? `Stock will change from ${selectedBike.quantity} to ${evaluation.nextStock}.`
            : evaluation.error}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Add bikes to Bikes Inventory before recording a sale.
        </p>
      )}

      <div className="mt-1 flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || !selectedBike || !evaluation?.valid}>
          {busy ? "Recording…" : "Record bike sale"}
        </Button>
      </div>
    </form>
  );
}

export function RecordSaleDialog({
  open,
  items,
  busy,
  onOpenChange,
  onRecord,
}: {
  open: boolean;
  items: readonly Item[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onRecord: (item: Item, delta: number, meta: MovementMeta) => Promise<void>;
}) {
  const availableBikes = items.filter((item) => item.kind === "bike" && item.quantity > 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-[580px]">
        <DialogTitle className="text-xl font-bold">Record bike sale</DialogTitle>
        <DialogDescription>
          Select an available motorcycle and enter customer details to record the sale.
        </DialogDescription>
        {open && (
          <RecordBikeSaleForm
            bikes={availableBikes}
            busy={busy}
            onCancel={() => onOpenChange(false)}
            onSubmit={onRecord}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
