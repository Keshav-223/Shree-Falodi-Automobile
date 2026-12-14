import { toTitleCase } from "@/lib/inventory";

export type MovementDirection = "in" | "out";

export const bikeSaleSoldByOptions = ["Cash", "Hero", "IDFC", "Shriram"] as const;

export interface BikeSaleDetails {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  chassisNumber: string;
  engineNumber: string;
  salePrice: number;
  paidByCustomer: number;
  invoiceNumber: string;
  notes: string;
}

export type SaleDetailsMap = Record<string, BikeSaleDetails>;

export interface MovementMeta {
  addedBy?: string;
  action?: string;
  date?: string;
  details?: Partial<BikeSaleDetails>;
}

/** Normalize customer, bike identification, and billing fields stored on a bike sale. */
export function normalizeSaleDetails(input?: Partial<BikeSaleDetails>): BikeSaleDetails {
  const rawPrice = Number(input?.salePrice ?? 0);
  const rawPaid = Number(input?.paidByCustomer ?? 0);
  return {
    customerName: toTitleCase(input?.customerName ?? ""),
    customerPhone: (input?.customerPhone ?? "").trim(),
    customerAddress: toTitleCase(input?.customerAddress ?? ""),
    chassisNumber: (input?.chassisNumber ?? "").trim().toUpperCase(),
    engineNumber: (input?.engineNumber ?? "").trim().toUpperCase(),
    salePrice: Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice) : 0,
    paidByCustomer: Number.isFinite(rawPaid) && rawPaid >= 0 ? Math.round(rawPaid) : 0,
    invoiceNumber: (input?.invoiceNumber ?? "").trim().toUpperCase(),
    notes: (input?.notes ?? "").trim(),
  };
}

/** Return whether any customer, invoice, price, or identification detail is present. */
export function hasSaleDetails(details: BikeSaleDetails): boolean {
  return Boolean(
    details.customerName ||
    details.customerPhone ||
    details.customerAddress ||
    details.chassisNumber ||
    details.engineNumber ||
    details.salePrice > 0 ||
    details.paidByCustomer > 0 ||
    details.invoiceNumber ||
    details.notes,
  );
}

export interface SaleDetailsDraft {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  chassisNumber: string;
  engineNumber: string;
  salePrice: string;
  paidByCustomer: string;
  invoiceNumber: string;
  notes: string;
}

/** Build form draft state from partial bike sale details. */
export function createSaleDetailsDraft(initial?: Partial<BikeSaleDetails>): SaleDetailsDraft {
  return {
    customerName: initial?.customerName ?? "",
    customerPhone: initial?.customerPhone ?? "",
    customerAddress: initial?.customerAddress ?? "",
    chassisNumber: initial?.chassisNumber ?? "",
    engineNumber: initial?.engineNumber ?? "",
    salePrice: initial?.salePrice && initial.salePrice > 0 ? String(initial.salePrice) : "",
    paidByCustomer:
      initial?.paidByCustomer && initial.paidByCustomer > 0 ? String(initial.paidByCustomer) : "",
    invoiceNumber: initial?.invoiceNumber ?? "",
    notes: initial?.notes ?? "",
  };
}

const requiredSaleDetailTextFields: ReadonlyArray<{
  key: keyof Omit<SaleDetailsDraft, "notes" | "salePrice" | "paidByCustomer">;
  label: string;
}> = [
  { key: "customerName", label: "Customer name" },
  { key: "customerPhone", label: "Mobile number" },
  { key: "customerAddress", label: "Customer address" },
  { key: "invoiceNumber", label: "Invoice / Ref no." },
  { key: "chassisNumber", label: "Chassis / VIN no." },
  { key: "engineNumber", label: "Engine no." },
];

/** Validate that every Record bike sale detail field other than Notes is filled in. */
export function validateRequiredSaleDetails(draft: SaleDetailsDraft): void {
  for (const field of requiredSaleDetailTextFields) {
    if (!draft[field.key].trim()) {
      throw new Error(`Please enter ${field.label.replace(/\.$/, "")}.`);
    }
  }
  const salePriceText = draft.salePrice.trim();
  const salePrice = Number(salePriceText);
  if (!salePriceText || !Number.isFinite(salePrice) || salePrice <= 0) {
    throw new Error("Please enter a valid Sale price greater than 0.");
  }
  const paidText = draft.paidByCustomer.trim();
  const paid = Number(paidText);
  if (!paidText || !Number.isFinite(paid) || paid < 0) {
    throw new Error("Please enter Paid by customer (0 or more).");
  }
}

/** Convert form draft state back into partial BikeSaleDetails fields. */
export function draftToSaleDetails(draft: SaleDetailsDraft): Partial<BikeSaleDetails> {
  return {
    customerName: draft.customerName,
    customerPhone: draft.customerPhone,
    customerAddress: draft.customerAddress,
    chassisNumber: draft.chassisNumber,
    engineNumber: draft.engineNumber,
    salePrice: draft.salePrice.trim() ? Number(draft.salePrice) : 0,
    paidByCustomer: draft.paidByCustomer.trim() ? Number(draft.paidByCustomer) : 0,
    invoiceNumber: draft.invoiceNumber,
    notes: draft.notes,
  };
}

/** Parse a YYYY-MM-DD local calendar string into a local Date, or undefined when invalid. */
export function parseLocalDateValue(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return date;
}

/** Compute inclusive start and end months for Calendar month/year dropdowns. */
export function getCalendarMonthBounds(
  min?: string,
  max?: string,
  referenceYear = new Date().getFullYear(),
) {
  const minDate = min ? parseLocalDateValue(min) : undefined;
  const maxDate = max ? parseLocalDateValue(max) : undefined;
  return {
    minDate,
    maxDate,
    startMonth: minDate
      ? new Date(minDate.getFullYear(), minDate.getMonth(), 1)
      : new Date(referenceYear - 10, 0, 1),
    endMonth: maxDate
      ? new Date(maxDate.getFullYear(), maxDate.getMonth(), 1)
      : new Date(referenceYear + 5, 11, 1),
  };
}

/** Format a local Date into a YYYY-MM-DD HTML date input value. */
export function formatLocalDateInput(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Resolve an optional YYYY-MM-DD sale date to an ISO timestamp matching local calendar dates. */
export function resolveMovementTimestamp(dateInput?: string, now = new Date()): string {
  const trimmed = dateInput?.trim();
  if (!trimmed) return now.toISOString();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) throw new Error("Please choose a valid sale date.");

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const localNoon = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    localNoon.getFullYear() !== year ||
    localNoon.getMonth() !== month - 1 ||
    localNoon.getDate() !== day
  ) {
    throw new Error("Please choose a valid sale date.");
  }

  return formatLocalDateInput(now) === trimmed ? now.toISOString() : localNoon.toISOString();
}

/** Validate a bike movement quantity and compute delta and resulting stock. */
export function evaluateBikeMovement(
  currentStock: number,
  direction: MovementDirection,
  quantityInput: string | number,
) {
  const quantity = typeof quantityInput === "number" ? quantityInput : Number(quantityInput);
  if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1) {
    return {
      valid: false as const,
      quantity: 0,
      delta: 0,
      nextStock: currentStock,
      error: "Enter a whole quantity of at least 1.",
    };
  }
  const delta = direction === "in" ? quantity : -quantity;
  const nextStock = currentStock + delta;
  if (nextStock < 0) {
    return {
      valid: false as const,
      quantity,
      delta,
      nextStock,
      error: `Cannot move out ${quantity} units — only ${currentStock} in stock now.`,
    };
  }
  return {
    valid: true as const,
    quantity,
    delta,
    nextStock,
    error: null,
  };
}

/** Validate and normalize the required "Added by" or "Sold by" field on a bike movement. */
export function validateAddedBy(addedBy?: string) {
  const trimmed = (addedBy ?? "").trim();
  const preset = bikeSaleSoldByOptions.find(
    (option) => option.toLowerCase() === trimmed.toLowerCase(),
  );
  if (preset) return preset;
  const actor = toTitleCase(trimmed);
  if (!actor) throw new Error("Please enter who added this movement.");
  return actor;
}

/** Format a movement action label from the signed stock delta. */
export function formatMovementAction(delta: number) {
  return delta > 0 ? "Stock in" : delta < 0 ? "Stock out" : "Updated";
}
