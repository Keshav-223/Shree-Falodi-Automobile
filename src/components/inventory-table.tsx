import { useState, useMemo } from "react";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  Package,
  Bike,
  Pencil,
  Trash2,
  ArrowUpDown,
  Minus,
  ChevronLeft,
  ChevronRight,
  TriangleAlert,
  PackageX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ThemedSelect } from "@/components/ui/themed-select";
import { useInventory } from "./inventory-provider";
import { InventoryForm } from "./inventory-form";
import { BikeMovementDialog } from "./bike-movement-dialog";
import {
  LOW_STOCK,
  stockStatus,
  stockStatusTone,
  summarizeParts,
  type Item,
} from "@/lib/inventory";
import { formatBikeCategory } from "@/lib/bike-category";
import type { MovementDirection, MovementMeta } from "@/lib/bike-movement";
import { toast } from "sonner";
import { AnimatedNumber } from "./animated-number";
import { AccessDenied } from "./access-denied";
import { BikeStockChart } from "./bike-stock-chart";
import { PartsByModelPanel } from "./parts-by-model-panel";
export function StockBadge({ quantity }: { quantity: number }) {
  return <span className={`status ${stockStatusTone(quantity)}`}>{stockStatus(quantity)}</span>;
}
export function InventoryTable({
  kind,
  initialQuery = "",
  initialAvailability = "all",
}: {
  kind: "part" | "bike";
  initialQuery?: string;
  initialAvailability?: string;
}) {
  const { items, user, loading, error, refresh, adjustStock, deleteItem, can } = useInventory();
  const mod = kind === "part" ? "parts" : "bikes";
  const canView = can(mod, "view");
  const canCreate = can(mod, "create");
  const canEdit = can(mod, "edit");
  const canDelete = can(mod, "delete");
  const hasRowActions = canEdit || canDelete;
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("all");
  const [colour, setColour] = useState("all");
  const [availability, setAvailability] = useState(initialAvailability);
  const [sort, setSort] = useState<"name" | "quantity" | "date">("date");
  const [reverse, setReverse] = useState(false);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Item | null>(null);
  const [remove, setRemove] = useState<Item | null>(null);
  const [movement, setMovement] = useState<{ item: Item; direction: MovementDirection } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const own = items.filter((i) => i.kind === kind);
  const partSummary = summarizeParts(own);
  const filtered = useMemo(
    () =>
      own
        .filter(
          (i) =>
            `${i.name} ${i.sku ?? ""} ${kind === "bike" ? formatBikeCategory(i.category) : ""} ${i.variant} ${i.vin ?? ""} ${i.engine_number ?? ""}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (category === "all" || (kind === "bike" && i.model === category)) &&
            (colour === "all" || i.colour === colour) &&
            (availability === "all" ||
              (availability === "attention" && i.quantity <= LOW_STOCK) ||
              (availability === "in" && i.quantity > LOW_STOCK) ||
              (availability === "low" && i.quantity > 0 && i.quantity <= LOW_STOCK) ||
              (availability === "out" && i.quantity === 0)),
        )
        .sort(
          (a, b) =>
            (sort === "quantity"
              ? a.quantity - b.quantity
              : sort === "name"
                ? a.name.localeCompare(b.name)
                : b.created_at.localeCompare(a.created_at)) * (reverse ? -1 : 1),
        ),
    [own, query, category, colour, availability, sort, reverse, kind],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * 8, current * 8);
  async function stock(item: Item, delta: number, meta?: MovementMeta) {
    setBusy(true);
    try {
      await adjustStock(item, delta, meta);
      let statusMessage = delta > 0 ? "Stock received" : "Stock issued";
      if (meta !== undefined) statusMessage = "Bike movement recorded";
      toast.success(statusMessage);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update stock");
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (user && !canView) {
    return <AccessDenied moduleName={kind === "part" ? "Parts Inventory" : "Bikes Inventory"} />;
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SHOWROOM STOCK</div>
          <h1>
            {kind === "part" ? "Parts Inventory" : "Bikes Inventory"}
            <span className="text-primary">.</span>
          </h1>
          <p className="subtitle">
            {kind === "part"
              ? "Every genuine part, accounted for."
              : "Your motorcycles, ready for the road."}
          </p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link to="/add-inventory" search={{ type: kind }}>
              <Plus />
              Add {kind === "part" ? "spare part" : "new bike"}
            </Link>
          </Button>
        )}
      </div>
      {kind === "bike" ? (
        <BikeStockChart items={own} loading={loading} error={error} />
      ) : (
        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:grid-cols-3 sm:gap-4">
          {(
            [
              {
                key: "all",
                label: "Total spare parts available",
                value: partSummary.totalUnits,
                note: `Across ${partSummary.totalParts} different parts`,
                icon: Package,
                colour: "text-info",
              },
              {
                key: "low",
                label: "Low stock",
                value: partSummary.lowStockCount,
                note: `Reorder soon · ${LOW_STOCK} units or fewer`,
                icon: TriangleAlert,
                colour: "text-warning",
              },
              {
                key: "out",
                label: "Out of stock",
                value: partSummary.outOfStockCount,
                note: "Parts requiring immediate attention",
                icon: PackageX,
                colour: "text-primary",
              },
            ] as const
          ).map((card) => {
            const active = availability === card.key && card.key !== "all";
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => {
                  setAvailability(active ? "all" : card.key);
                  setPage(1);
                }}
                className={`panel cursor-pointer p-3.5 text-left transition-colors hover:border-primary/55 hover:bg-primary/10 sm:p-5 ${
                  card.key === "all" ? "col-span-2 sm:col-span-1" : ""
                } ${active ? "border-primary" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="stat-label mb-0 pr-0">{card.label}</p>
                  <span className={`shrink-0 rounded-md bg-secondary p-1.5 sm:p-2 ${card.colour}`}>
                    <card.icon size={15} />
                  </span>
                </div>
                <p className="stat-value mt-2 text-2xl sm:mt-3 sm:text-[31px]">
                  <AnimatedNumber value={card.value} />
                </p>
                <p className="stat-note mt-2 sm:mt-3">{card.note}</p>
              </button>
            );
          })}
        </div>
      )}
      <section className="panel">
        <div className="filters">
          <input
            aria-label="Search inventory"
            placeholder={
              kind === "part"
                ? "Search part name or part number…"
                : "Search model, variant, chassis or engine…"
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          {kind === "bike" && (
            <ThemedSelect
              aria-label="Model"
              value={category}
              options={[
                { value: "all", label: "All models" },
                ...Array.from(new Set(own.map((i) => i.model.trim()).filter(Boolean))).map(
                  (model) => ({ value: model, label: model }),
                ),
              ]}
              onValueChange={(nextValue) => {
                setCategory(nextValue);
                setPage(1);
              }}
            />
          )}
          {kind === "bike" && (
            <ThemedSelect
              aria-label="Colour"
              value={colour}
              options={[
                { value: "all", label: "All colours" },
                ...Array.from(new Set(own.map((i) => i.colour.trim()).filter(Boolean))).map(
                  (c) => ({ value: c, label: c }),
                ),
              ]}
              onValueChange={(nextValue) => {
                setColour(nextValue);
                setPage(1);
              }}
            />
          )}
          <ThemedSelect
            aria-label="Stock availability"
            value={availability}
            options={[
              { value: "all", label: "All stock" },
              { value: "in", label: "In stock" },
              { value: "low", label: "Low stock" },
              { value: "out", label: "Out of stock" },
              { value: "attention", label: "Needs attention" },
            ]}
            onValueChange={(nextValue) => {
              setAvailability(nextValue);
              setPage(1);
            }}
          />
        </div>
        <div className="divide-y divide-border md:hidden">
          {rows.map((i) => (
            <div key={i.id} className="p-4 transition-colors hover:bg-primary/5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="item-icon mt-0.5">
                    {kind === "part" ? <Package size={16} /> : <Bike size={17} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className={
                        kind === "bike"
                          ? "break-words text-base font-semibold uppercase"
                          : "break-words text-base font-semibold"
                      }
                    >
                      {i.name}
                    </div>
                    {kind === "bike" ? (
                      <>
                        <div className="mt-1 break-words text-xs text-muted-foreground">
                          {[i.variant, i.colour, formatBikeCategory(i.category)]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Updated by: {i.updated_by_name ?? "Not recorded"}
                        </div>
                      </>
                    ) : (
                      <>
                        {i.sku && (
                          <div className="mt-0.5 break-all text-xs text-muted-foreground">
                            {i.sku}
                          </div>
                        )}
                        {i.supplier && (
                          <div className="mt-0.5 break-words text-xs text-muted-foreground">
                            {i.supplier}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <StockBadge quantity={i.quantity} />
              </div>

              {kind === "part" && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-background/70 px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Compatible Model
                    </div>
                    <div className="break-words text-sm font-semibold uppercase text-foreground">
                      {i.model}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Selling Price
                    </div>
                    <AnimatedNumber
                      value={i.selling_price}
                      currency
                      replayKey={`${kind}-${current}`}
                      className="text-lg font-bold text-foreground"
                    />
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background p-1">
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={
                        kind === "bike"
                          ? `Record outgoing ${i.name} movement`
                          : `Decrease ${i.name} stock`
                      }
                      title={kind === "bike" ? "Record outgoing movement" : "Stock out"}
                      disabled={i.quantity === 0 || busy}
                      onClick={() =>
                        kind === "bike" ? setMovement({ item: i, direction: "out" }) : stock(i, -1)
                      }
                    >
                      <Minus size={14} />
                    </Button>
                  )}
                  <span className="min-w-8 px-1.5 text-center text-lg font-semibold tabular-nums">
                    <AnimatedNumber value={i.quantity} replayKey={`${kind}-${current}`} />
                    {!canEdit && (
                      <span className="ml-1 text-xs font-normal text-muted-foreground">units</span>
                    )}
                  </span>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      aria-label={
                        kind === "bike"
                          ? `Record incoming ${i.name} movement`
                          : `Increase ${i.name} stock`
                      }
                      title={kind === "bike" ? "Record incoming movement" : "Stock in"}
                      disabled={busy}
                      onClick={() =>
                        kind === "bike" ? setMovement({ item: i, direction: "in" }) : stock(i, 1)
                      }
                    >
                      <Plus size={14} />
                    </Button>
                  )}
                </div>

                {hasRowActions && (
                  <div className="flex items-center gap-2">
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        aria-label={`Edit ${i.name}`}
                        title="Edit details"
                        onClick={() => setEdit(i)}
                      >
                        <Pencil size={14} />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-9 w-9"
                        aria-label={`Delete ${i.name}`}
                        title="Delete record"
                        onClick={() => setRemove(i)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="hidden table-scroll md:block">
          <table>
            <thead>
              <tr>
                <th>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSort("name");
                      setReverse(!reverse);
                    }}
                  >
                    {" "}
                    {kind === "part" ? "PART DETAILS" : "BIKE DETAILS"}
                    <ArrowUpDown size={11} />
                  </Button>
                </th>
                {kind === "part" && (
                  <th>
                    <span className="text-xs">COMPATIBLE MODEL</span>
                  </th>
                )}
                <th className={kind === "bike" ? "text-center" : ""}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSort("quantity");
                      setReverse(!reverse);
                    }}
                  >
                    QUANTITY
                    <ArrowUpDown size={11} />
                  </Button>
                </th>
                {kind === "part" && (
                  <th>
                    <span className="text-xs">SELLING PRICE</span>
                  </th>
                )}
                <th>STATUS</th>
                {hasRowActions && <th>ACTIONS</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="item-icon">
                        {kind === "part" ? <Package size={16} /> : <Bike size={17} />}
                      </span>
                      <div>
                        <div
                          className={
                            kind === "bike"
                              ? "text-lg font-semibold uppercase break-words"
                              : "text-base font-semibold break-words"
                          }
                        >
                          {i.name}
                        </div>
                        {kind === "bike" ? (
                          <>
                            <div className="text-sm text-muted-foreground">
                              {[i.variant, i.colour, formatBikeCategory(i.category)]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                            <div className="text-sm text-muted-foreground">
                              Updated by: {i.updated_by_name ?? "Not recorded"}
                            </div>
                          </>
                        ) : (
                          <>
                            {i.sku && (
                              <div className="mt-1 text-sm text-muted-foreground">{i.sku}</div>
                            )}
                            {i.supplier && (
                              <div className="mt-1 text-sm text-muted-foreground">{i.supplier}</div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </td>
                  {kind === "part" && (
                    <td>
                      <span className="text-base font-medium uppercase">{i.model}</span>
                    </td>
                  )}
                  <td>
                    <div
                      className={`flex items-center gap-2 ${kind === "bike" ? "justify-center" : ""}`}
                    >
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={
                            kind === "bike"
                              ? `Record outgoing ${i.name} movement`
                              : `Decrease ${i.name} stock`
                          }
                          title={kind === "bike" ? "Record outgoing movement" : "Stock out"}
                          disabled={i.quantity === 0 || busy}
                          onClick={() =>
                            kind === "bike"
                              ? setMovement({ item: i, direction: "out" })
                              : stock(i, -1)
                          }
                        >
                          <Minus size={13} />
                        </Button>
                      )}
                      <span
                        className={
                          kind === "bike"
                            ? "min-w-7 text-center text-2xl font-semibold tabular-nums"
                            : "min-w-8 text-center text-xl font-semibold tabular-nums"
                        }
                      >
                        <AnimatedNumber value={i.quantity} replayKey={`${kind}-${current}`} />
                      </span>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={
                            kind === "bike"
                              ? `Record incoming ${i.name} movement`
                              : `Increase ${i.name} stock`
                          }
                          title={kind === "bike" ? "Record incoming movement" : "Stock in"}
                          disabled={busy}
                          onClick={() =>
                            kind === "bike"
                              ? setMovement({ item: i, direction: "in" })
                              : stock(i, 1)
                          }
                        >
                          <Plus size={13} />
                        </Button>
                      )}
                    </div>
                  </td>
                  {kind === "part" && (
                    <td>
                      <AnimatedNumber
                        value={i.selling_price}
                        currency
                        replayKey={`${kind}-${current}`}
                        className="text-xl font-semibold"
                      />
                    </td>
                  )}
                  <td>
                    <StockBadge quantity={i.quantity} />
                  </td>
                  {hasRowActions && (
                    <td>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${i.name}`}
                          title="Edit details"
                          onClick={() => setEdit(i)}
                        >
                          <Pencil size={14} />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${i.name}`}
                          title="Delete record"
                          onClick={() => setRemove(i)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <div className="empty">
            {loading
              ? "Loading inventory…"
              : error
                ? "Could not load inventory. Please try again."
                : "No inventory found."}
            {error && (
              <Button variant="link" onClick={refresh}>
                Retry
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
      {kind === "part" && <PartsByModelPanel items={own} loading={loading} />}
      <Dialog
        open={!!edit}
        onOpenChange={(v) => {
          if (!v) setEdit(null);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogTitle>Edit inventory</DialogTitle>
          <DialogDescription>Update stock and item details.</DialogDescription>
          {edit && <InventoryForm kind={kind} item={edit} onSaved={() => setEdit(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!remove}
        onOpenChange={(v) => {
          if (!v) setRemove(null);
        }}
      >
        <DialogContent>
          <DialogTitle>Delete {remove?.name}?</DialogTitle>
          <DialogDescription>
            This removes the inventory record. Its stock history will be kept.
          </DialogDescription>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setRemove(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              variant="destructive"
              onClick={async () => {
                if (!remove) return;
                setBusy(true);
                try {
                  await deleteItem(remove);
                  setRemove(null);
                  toast.success("Inventory deleted");
                } catch {
                  toast.error("Unable to delete inventory");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete inventory
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <BikeMovementDialog
        target={movement}
        busy={busy}
        onOpenChange={(open) => {
          if (!open) setMovement(null);
        }}
        onRecord={async (item, delta, meta) => {
          if (await stock(item, delta, meta)) setMovement(null);
        }}
      />
    </>
  );
}
