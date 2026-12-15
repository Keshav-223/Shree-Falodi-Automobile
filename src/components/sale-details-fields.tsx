import type { SaleDetailsDraft } from "@/lib/bike-movement";

/** Render a grid-safe field label with a Hero Red mandatory asterisk when required. */
export function FieldLabel({
  label,
  required = false,
}: {
  label: string;
  required?: boolean | undefined;
}) {
  return (
    <span>
      {label}
      {required && (
        <span className="ml-0.5 text-primary" aria-hidden="true">
          *
        </span>
      )}
    </span>
  );
}

export function SaleDetailsFields({
  draft,
  onChange,
  onClearError,
  requiredFields = false,
  financeOnly = false,
}: {
  draft: SaleDetailsDraft;
  onChange: (next: SaleDetailsDraft) => void;
  onClearError?: () => void;
  requiredFields?: boolean | undefined;
  financeOnly?: boolean | undefined;
}) {
  function setField<K extends keyof SaleDetailsDraft>(key: K, value: SaleDetailsDraft[K]) {
    onChange({ ...draft, [key]: value });
    onClearError?.();
  }

  return (
    <div className="grid gap-3 border-t border-border pt-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {financeOnly ? "Financial & Payment Details" : "Customer & Sale Details"}
      </div>
      {financeOnly && (
        <div className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          Financer access updates Sale Price, Paid by Customer, Sold By / Financing, and Notes.
          Customer identity, chassis, engine, and invoice fields remain read-only.
        </div>
      )}
      {!financeOnly && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <FieldLabel label="Customer name" required={requiredFields} />
              <input
                name="customer_name"
                type="text"
                className="capitalize"
                value={draft.customerName}
                onChange={(e) => setField("customerName", e.target.value)}
                placeholder="Enter customer name"
                required={requiredFields}
              />
            </label>
            <label>
              <FieldLabel label="Mobile number" required={requiredFields} />
              <input
                name="customer_phone"
                type="tel"
                value={draft.customerPhone}
                onChange={(e) => setField("customerPhone", e.target.value)}
                placeholder="e.g. 9829011223"
                required={requiredFields}
              />
            </label>
          </div>
          <label>
            <FieldLabel label="Customer address" required={requiredFields} />
            <input
              name="customer_address"
              type="text"
              className="capitalize"
              value={draft.customerAddress}
              onChange={(e) => setField("customerAddress", e.target.value)}
              placeholder="Street / Town / City"
              required={requiredFields}
            />
          </label>
        </>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label>
          <FieldLabel label="Sale price (₹ per bike)" required={requiredFields} />
          <input
            name="sale_price"
            type="number"
            min={requiredFields ? 1 : 0}
            step={1}
            value={draft.salePrice}
            onChange={(e) => setField("salePrice", e.target.value)}
            placeholder="e.g. 85000"
            required={requiredFields}
          />
        </label>
        <label>
          <FieldLabel label="Paid by customer (₹)" required={requiredFields} />
          <input
            name="paid_by_customer"
            type="number"
            min={0}
            step={1}
            value={draft.paidByCustomer}
            onChange={(e) => setField("paidByCustomer", e.target.value)}
            placeholder="e.g. 25000"
            required={requiredFields}
          />
        </label>
      </div>
      {!financeOnly && (
        <>
          <label>
            <FieldLabel label="Invoice / Ref no." required={requiredFields} />
            <input
              name="invoice_number"
              type="text"
              className="uppercase"
              value={draft.invoiceNumber}
              onChange={(e) => setField("invoiceNumber", e.target.value)}
              placeholder="e.g. SFA-2026-105"
              required={requiredFields}
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <FieldLabel label="Chassis / VIN no." required={requiredFields} />
              <input
                name="chassis_number"
                type="text"
                className="uppercase"
                value={draft.chassisNumber}
                onChange={(e) => setField("chassisNumber", e.target.value)}
                placeholder="Enter chassis number"
                required={requiredFields}
              />
            </label>
            <label>
              <FieldLabel label="Engine no." required={requiredFields} />
              <input
                name="engine_number"
                type="text"
                className="uppercase"
                value={draft.engineNumber}
                onChange={(e) => setField("engineNumber", e.target.value)}
                placeholder="Enter engine number"
                required={requiredFields}
              />
            </label>
          </div>
        </>
      )}
      <label>
        <FieldLabel label="Notes" />
        <input
          name="sale_notes"
          type="text"
          value={draft.notes}
          onChange={(e) => setField("notes", e.target.value)}
          placeholder="Optional: finance notes, accessories, insurance…"
        />
      </label>
    </div>
  );
}
