import { useState, type ReactNode } from "react";
import { Bike, FileText, Pencil, Save, Trash2, TriangleAlert, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ThemedSelect } from "@/components/ui/themed-select";
import { money } from "@/lib/inventory";
import {
  bikeSaleSoldByOptions,
  createSaleDetailsDraft,
  draftToSaleDetails,
  type BikeSaleDetails,
} from "@/lib/bike-movement";
import { getCashBalanceDue, type BikeSaleRecord } from "@/lib/sales";
import { AnimatedNumber } from "./animated-number";
import { SaleDetailsFields } from "./sale-details-fields";

function DetailItem({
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

function EditSaleDetailsForm({
  sale,
  financeOnly,
  onCancel,
  onSaved,
}: {
  sale: BikeSaleRecord;
  financeOnly: boolean;
  onCancel: () => void;
  onSaved: (details: Partial<BikeSaleDetails>, soldBy: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState(() => createSaleDetailsDraft(sale));
  const [soldBy, setSoldBy] = useState(
    bikeSaleSoldByOptions.includes(sale.soldBy as (typeof bikeSaleSoldByOptions)[number])
      ? sale.soldBy
      : bikeSaleSoldByOptions[0],
  );
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const parsed = draftToSaleDetails(draft);
          const payload: Partial<BikeSaleDetails> = financeOnly
            ? {
                ...(parsed.salePrice !== undefined ? { salePrice: parsed.salePrice } : {}),
                ...(parsed.paidByCustomer !== undefined
                  ? { paidByCustomer: parsed.paidByCustomer }
                  : {}),
                ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
              }
            : parsed;
          await onSaved(payload, soldBy);
          toast.success(financeOnly ? "Financial details updated" : "Sale details updated");
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Unable to save sale details");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="grid gap-1.5 text-sm font-medium">
        <span>Sold by / Financing</span>
        <ThemedSelect
          aria-label="Sold by / Financing"
          value={soldBy}
          options={bikeSaleSoldByOptions.map((option) => ({ value: option, label: option }))}
          onValueChange={setSoldBy}
        />
      </label>
      <SaleDetailsFields draft={draft} onChange={setDraft} financeOnly={financeOnly} />
      <div className="mt-1 flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          <Save size={15} />
          {busy ? "Saving…" : financeOnly ? "Save finance details" : "Save details"}
        </Button>
      </div>
    </form>
  );
}

export function SaleDetailsDialog({
  sale,
  canEditAll = true,
  canEditFinance = false,
  canDelete = false,
  onOpenChange,
  onSaveDetails,
  onDeleteSale,
}: {
  sale: BikeSaleRecord | null;
  canEditAll?: boolean;
  canEditFinance?: boolean;
  canDelete?: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveDetails: (
    movementId: string,
    details: Partial<BikeSaleDetails>,
    soldBy?: string,
  ) => Promise<void>;
  onDeleteSale?: (movementId: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canEditAny = canEditAll || canEditFinance;
  const financeOnly = !canEditAll && canEditFinance;

  const formattedDate = sale
    ? new Date(sale.createdAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";
  const cashBalanceDue = sale ? getCashBalanceDue(sale) : 0;
  const totalAmount = sale && sale.salePrice > 0 ? sale.salePrice * sale.units : 0;

  return (
    <Dialog
      open={!!sale}
      onOpenChange={(open) => {
        if (!open) {
          setEditing(false);
          setConfirmDelete(false);
          setDeleting(false);
        }
        onOpenChange(open);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto bg-card sm:max-w-[600px]">
        {sale && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Bike Sale Record
                  </span>
                  <span className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[10px] font-medium text-foreground">
                    {sale.soldBy}
                  </span>
                  {sale.invoiceNumber && (
                    <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      #{sale.invoiceNumber}
                    </span>
                  )}
                </div>
                <DialogTitle className="text-xl font-bold uppercase">{sale.bikeName}</DialogTitle>
                <DialogDescription className="mt-1">
                  Sold on {formattedDate} · {sale.units} {sale.units === 1 ? "unit" : "units"}
                </DialogDescription>
              </div>
              {!editing && (canEditAny || (canDelete && onDeleteSale)) && (
                <div className="flex flex-wrap items-center gap-2">
                  {canEditAny && (
                    <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                      <Pencil size={13} />
                      {financeOnly ? "Update finance" : "Edit details"}
                    </Button>
                  )}
                  {canDelete && onDeleteSale && !confirmDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-primary hover:bg-primary/10 hover:text-primary"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={13} />
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </div>

            {!editing && confirmDelete && canDelete && onDeleteSale && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 text-xs">
                <span className="font-medium text-foreground">
                  Delete this sale record permanently from Sales History?
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={deleting}
                    onClick={async () => {
                      setDeleting(true);
                      try {
                        await onDeleteSale(sale.id);
                        toast.success("Sale record deleted");
                        setConfirmDelete(false);
                        onOpenChange(false);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Unable to delete sale");
                      } finally {
                        setDeleting(false);
                      }
                    }}
                  >
                    {deleting ? "Deleting…" : "Confirm delete"}
                  </Button>
                </div>
              </div>
            )}

            {editing ? (
              <EditSaleDetailsForm
                key={sale.id}
                sale={sale}
                financeOnly={financeOnly}
                onCancel={() => setEditing(false)}
                onSaved={async (details, soldBy) => {
                  await onSaveDetails(sale.id, details, soldBy);
                  setEditing(false);
                }}
              />
            ) : (
              <div className="grid gap-4">
                {cashBalanceDue > 0 && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/55 bg-primary/15 px-4 py-3.5 shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 rounded-md bg-primary/20 p-2 text-primary">
                        <TriangleAlert size={18} />
                      </span>
                      <div>
                        <div className="text-base font-bold text-foreground tabular-nums">
                          Balance Due :{" "}
                          <AnimatedNumber
                            value={cashBalanceDue}
                            currency
                            replayKey={sale.id}
                            className="text-primary"
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          Cash sale · Paid {money(sale.paidByCustomer)} out of {money(totalAmount)}
                        </p>
                      </div>
                    </div>
                    {(canEditAll || canEditFinance) && (
                      <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                        Update payment
                      </Button>
                    )}
                  </div>
                )}
                <section className="rounded-lg border border-border bg-background p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    <User size={14} />
                    Customer Information
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <DetailItem label="Customer name" value={sale.customerName} highlight />
                    <DetailItem label="Mobile number" value={sale.customerPhone} />
                    <div className="sm:col-span-2">
                      <DetailItem label="Address" value={sale.customerAddress} />
                    </div>
                  </div>
                </section>

                <section className="rounded-lg border border-border bg-background p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    <Bike size={14} />
                    Motorcycle &amp; Identification
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <DetailItem label="Bike model" value={sale.bikeName} highlight />
                    <DetailItem label="Colour" value={sale.colour} />
                    <DetailItem label="Variant" value={sale.variant || "Standard"} />
                    <DetailItem label="Category" value={sale.category || "None"} />
                    <DetailItem label="Chassis / VIN no." value={sale.chassisNumber} mono />
                    <DetailItem label="Engine no." value={sale.engineNumber} mono />
                  </div>
                </section>

                <section className="rounded-lg border border-border bg-background p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
                    <FileText size={14} />
                    Payment &amp; Billing Summary
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <DetailItem label="Sold by / Finance" value={sale.soldBy} highlight />
                    <DetailItem
                      label="Units sold"
                      value={
                        <>
                          <AnimatedNumber value={sale.units} replayKey={sale.id} />{" "}
                          {sale.units === 1 ? "unit" : "units"}
                        </>
                      }
                    />
                    <DetailItem
                      label="Total amount"
                      value={
                        totalAmount > 0 ? (
                          <AnimatedNumber value={totalAmount} currency replayKey={sale.id} />
                        ) : (
                          ""
                        )
                      }
                      highlight={totalAmount > 0}
                    />
                    <DetailItem
                      label="Paid by customer"
                      value={
                        sale.paidByCustomer > 0 ? (
                          <AnimatedNumber
                            value={sale.paidByCustomer}
                            currency
                            replayKey={sale.id}
                          />
                        ) : (
                          ""
                        )
                      }
                      highlight={sale.paidByCustomer > 0}
                    />
                    <DetailItem
                      label={cashBalanceDue > 0 ? "Balance due" : "Balance / Financed"}
                      value={
                        cashBalanceDue > 0 ? (
                          <AnimatedNumber value={cashBalanceDue} currency replayKey={sale.id} />
                        ) : sale.salePrice > 0 && sale.paidByCustomer > 0 ? (
                          <AnimatedNumber
                            value={Math.max(0, totalAmount - sale.paidByCustomer)}
                            currency
                            replayKey={sale.id}
                          />
                        ) : (
                          ""
                        )
                      }
                      highlight={cashBalanceDue > 0}
                    />
                    <DetailItem label="Invoice / Ref no." value={sale.invoiceNumber} mono />
                    <DetailItem label="Sale date" value={formattedDate} />
                    <DetailItem
                      label="Stock remaining after sale"
                      value={sale.quantityAfter !== null ? `${sale.quantityAfter} in stock` : ""}
                    />
                    <div className="sm:col-span-2">
                      <DetailItem label="Notes" value={sale.notes || "No remarks added."} />
                    </div>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
