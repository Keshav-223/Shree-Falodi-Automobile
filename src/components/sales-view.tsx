import { useMemo, useState } from "react";
import {
  Bike,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { ThemedSelect } from "@/components/ui/themed-select";
import { AnimatedNumber } from "./animated-number";
import { AccessDenied } from "./access-denied";
import { useInventory } from "./inventory-provider";
import { RecordSaleDialog } from "./record-sale-dialog";
import { SaleDetailsDialog } from "./sale-details-dialog";
import { money, type Item } from "@/lib/inventory";
import {
  formatLocalDateInput,
  resolveMovementTimestamp,
  type MovementMeta,
} from "@/lib/bike-movement";
import {
  extractSales,
  filterSales,
  getCashBalanceDue,
  isSaleInPeriod,
  summarizeSales,
  type BikeSaleRecord,
  type SalesPeriod,
} from "@/lib/sales";

export function SalesView({
  initialPeriod = "all",
  initialDate,
}: {
  initialPeriod?: SalesPeriod;
  initialDate?: string | undefined;
}) {
  const {
    items,
    movements,
    saleDetails,
    user,
    loading,
    error,
    refresh,
    adjustStock,
    updateSaleDetails,
    deleteSale,
    can,
  } = useInventory();
  const canView = can("sales", "view");
  const canCreateSale = can("sales", "create") && can("bikes", "edit");
  const canEditAll = can("sales", "edit");
  const canEditFinance = can("sales", "financial_write");
  const canDelete = can("sales", "delete");
  const [query, setQuery] = useState("");
  const [modelFilter, setModelFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState<SalesPeriod>(initialPeriod);
  const [selectedDate, setSelectedDate] = useState(() => initialDate || formatLocalDateInput());
  const [page, setPage] = useState(1);
  const [recordOpen, setRecordOpen] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const referenceDate = new Date();
  const todayLabel = referenceDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
  const monthLabel = referenceDate.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });

  const sales = useMemo(
    () => extractSales(movements, items, saleDetails),
    [movements, items, saleDetails],
  );
  const selectedSale = useMemo(
    () => sales.find((sale) => sale.id === selectedSaleId) ?? null,
    [sales, selectedSaleId],
  );
  const summary = summarizeSales(sales, referenceDate);
  const soldModels = useMemo(
    () => Array.from(new Set(sales.map((sale) => sale.bikeName.trim().toUpperCase()))),
    [sales],
  );
  const filtered = filterSales(
    sales,
    query,
    modelFilter,
    periodFilter,
    referenceDate,
    selectedDate,
  );

  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * 8, current * 8);
  const hasSellableBikes = items.some((item) => item.kind === "bike" && item.quantity > 0);

  function openSaleRecord(sale: BikeSaleRecord) {
    setSelectedSaleId(sale.id);
    const balanceDue = getCashBalanceDue(sale);
    if (balanceDue > 0) {
      toast.warning(`Balance Due : ${money(balanceDue)}`, {
        description: `${sale.customerName || sale.bikeName} · Paid ${money(sale.paidByCustomer)} of ${money(sale.salePrice * sale.units)}`,
      });
    }
  }

  async function handleRecordSale(item: Item, delta: number, meta: MovementMeta) {
    setBusy(true);
    try {
      await adjustStock(item, delta, { ...meta, isSale: true });
      const saleTimestamp = resolveMovementTimestamp(meta.date);
      const formattedDate = new Date(saleTimestamp).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const nextPeriod = isSaleInPeriod(saleTimestamp, periodFilter, referenceDate, selectedDate)
        ? periodFilter
        : "all";
      if (nextPeriod !== periodFilter) setPeriodFilter("all");
      const nextModelFilter =
        modelFilter !== "all" && modelFilter.toUpperCase() !== item.name.trim().toUpperCase()
          ? "all"
          : modelFilter;
      if (nextModelFilter !== modelFilter) setModelFilter("all");
      const visibleAfter = filterSales(
        sales,
        query,
        nextModelFilter,
        nextPeriod,
        referenceDate,
        selectedDate,
      );
      const newerCount = visibleAfter.filter((sale) => sale.createdAt > saleTimestamp).length;
      setPage(Math.floor(newerCount / 8) + 1);
      toast.success(meta.date ? `Bike sale recorded for ${formattedDate}` : "Bike sale recorded");
      setRecordOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to record bike sale");
    } finally {
      setBusy(false);
    }
  }

  if (user && !canView) {
    return <AccessDenied moduleName="Sales" />;
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SHOWROOM SALES</div>
          <h1>
            Sales<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">Motorcycles sold across your showroom.</p>
        </div>
        {canCreateSale && (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => setRecordOpen(true)}>
              <Plus size={16} />
              Record bike sale
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-3 text-primary">
          Sales data could not load.
          <Button variant="outline" onClick={refresh}>
            Retry
          </Button>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:mb-6 sm:gap-4 xl:grid-cols-4">
        {(
          [
            {
              key: "today",
              label: "Today's sales",
              value: summary.todayUnits,
              note: `${summary.todayTransactions} recorded ${summary.todayTransactions === 1 ? "sale" : "sales"} · ${todayLabel}`,
              icon: Clock,
              colour: "text-primary",
            },
            {
              key: "month",
              label: "This month",
              value: summary.monthUnits,
              note: `${summary.monthTransactions} bike ${summary.monthTransactions === 1 ? "sale" : "sales"} in ${monthLabel}`,
              icon: CalendarDays,
              colour: "text-info",
            },
            {
              key: "all",
              label: "Total bikes sold",
              value: summary.totalUnits,
              note: `Across ${summary.uniqueModels} bike ${summary.uniqueModels === 1 ? "model" : "models"}`,
              icon: Bike,
              colour: "text-success",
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
            <p className="stat-label mb-0 pr-0">Recorded bike sales</p>
            <span className="shrink-0 rounded-md bg-secondary p-1.5 text-warning sm:p-2">
              <ShoppingBag size={15} />
            </span>
          </div>
          <p className="stat-value mt-2 text-2xl sm:mt-3 sm:text-[31px]">
            {loading ? "—" : <AnimatedNumber value={summary.totalTransactions} />}
          </p>
          <p className="stat-note mt-2 truncate sm:mt-3">
            {sales[0] ? `Latest: ${sales[0].bikeName}` : "No bike sales recorded yet"}
          </p>
        </div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <h2>Bike Sales History</h2>
          <span className="text-xs text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "record" : "records"}
          </span>
        </div>

        <div className="filters">
          <input
            aria-label="Search bike sales"
            placeholder="Search bike, customer, chassis or sold by…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter bike sales by period"
            value={periodFilter}
            options={[
              { value: "all", label: "All time" },
              { value: "today", label: "Today" },
              { value: "month", label: "This month" },
              { value: "date", label: "Select date" },
            ]}
            onValueChange={(nextValue) => {
              setPeriodFilter(nextValue as SalesPeriod);
              setPage(1);
            }}
          />
          {periodFilter === "date" && (
            <DateInput
              aria-label="Filter bike sales by selected date"
              value={selectedDate}
              onChange={(nextDate) => {
                setSelectedDate(nextDate);
                setPage(1);
              }}
            />
          )}
          <ThemedSelect
            aria-label="Filter bike sales by model"
            value={modelFilter}
            options={[
              { value: "all", label: "All models" },
              ...soldModels.filter(Boolean).map((model) => ({ value: model, label: model })),
            ]}
            onValueChange={(nextValue) => {
              setModelFilter(nextValue);
              setPage(1);
            }}
          />
        </div>

        <div className="divide-y divide-border md:hidden">
          {rows.map((sale) => {
            const cashBalanceDue = getCashBalanceDue(sale);
            return (
              <button
                key={sale.id}
                type="button"
                onClick={() => openSaleRecord(sale)}
                className="group w-full cursor-pointer p-4 text-left transition-colors hover:bg-primary/10"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="item-icon mt-0.5">
                      <Bike size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="break-words text-base font-semibold uppercase transition-colors group-hover:text-primary">
                        {sale.bikeName}
                      </div>
                      {sale.detail && (
                        <div className="mt-0.5 break-words text-xs text-muted-foreground">
                          {sale.detail}
                        </div>
                      )}
                      {sale.customerName && (
                        <div className="mt-1 break-words text-xs text-muted-foreground">
                          Customer:{" "}
                          <span className="font-medium text-foreground">{sale.customerName}</span>
                          {sale.customerPhone ? ` · ${sale.customerPhone}` : ""}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold tabular-nums">
                    <AnimatedNumber
                      value={sale.units}
                      replayKey={`${periodFilter}-${modelFilter}-${current}`}
                    />{" "}
                    {sale.units === 1 ? "unit" : "units"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-border bg-background px-2 py-0.5 text-muted-foreground">
                      Sold by: <strong className="text-foreground">{sale.soldBy}</strong>
                    </span>
                    {cashBalanceDue > 0 && (
                      <span className="status out tabular-nums">
                        Due:{" "}
                        <AnimatedNumber
                          value={cashBalanceDue}
                          currency
                          replayKey={`${periodFilter}-${modelFilter}-${current}`}
                        />
                      </span>
                    )}
                  </div>
                  <span className="text-muted-foreground tabular-nums">
                    {new Date(sale.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="hidden table-scroll md:block">
          <table>
            <thead>
              <tr>
                <th>BIKE DETAILS</th>
                <th>UNITS SOLD</th>
                <th>SOLD BY</th>
                <th>DATE</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sale) => {
                const cashBalanceDue = getCashBalanceDue(sale);
                return (
                  <tr
                    key={sale.id}
                    className="group cursor-pointer"
                    onClick={() => openSaleRecord(sale)}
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
                              openSaleRecord(sale);
                            }}
                            className="cursor-pointer text-left text-base font-semibold uppercase break-words transition-colors group-hover:text-primary focus-visible:text-primary focus-visible:outline-none focus-visible:underline"
                          >
                            {sale.bikeName}
                          </button>
                          {sale.detail && (
                            <div className="text-sm text-muted-foreground">{sale.detail}</div>
                          )}
                          {sale.customerName && (
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              Customer:{" "}
                              <span className="font-medium text-foreground">
                                {sale.customerName}
                              </span>
                              {sale.customerPhone ? ` · ${sale.customerPhone}` : ""}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="text-base font-semibold tabular-nums">
                        <AnimatedNumber
                          value={sale.units}
                          replayKey={`${periodFilter}-${modelFilter}-${current}`}
                        />{" "}
                        {sale.units === 1 ? "unit" : "units"}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-muted-foreground">{sale.soldBy}</span>
                        {cashBalanceDue > 0 && (
                          <span className="status out tabular-nums">
                            Due:{" "}
                            <AnimatedNumber
                              value={cashBalanceDue}
                              currency
                              replayKey={`${periodFilter}-${modelFilter}-${current}`}
                            />
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {new Date(sale.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!rows.length && (
          <div className="empty">
            <div>
              {loading
                ? "Loading bike sales history…"
                : sales.length
                  ? "No bike sales match that filter."
                  : "No bike sales recorded yet."}
            </div>
            {!loading && !sales.length && hasSellableBikes && canCreateSale && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setRecordOpen(true)}
              >
                <Plus size={14} />
                Record first bike sale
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

      {canCreateSale && (
        <RecordSaleDialog
          open={recordOpen}
          items={items}
          busy={busy}
          onOpenChange={setRecordOpen}
          onRecord={handleRecordSale}
        />
      )}

      <SaleDetailsDialog
        sale={selectedSale}
        canEditAll={canEditAll}
        canEditFinance={canEditFinance}
        canDelete={canDelete}
        onOpenChange={(open) => {
          if (!open) setSelectedSaleId(null);
        }}
        onSaveDetails={updateSaleDetails}
        onDeleteSale={deleteSale}
      />
    </>
  );
}
