import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Package,
  Bike,
  TriangleAlert,
  PackageX,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  Download,
  FileSpreadsheet,
  Layers,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInventory } from "./inventory-provider";
import { StockBadge } from "./inventory-table";
import { LOW_STOCK } from "@/lib/inventory";
import { buildExportCsv, reportOptions, type ReportScope } from "@/lib/export-report";
import { formatBikeCategory } from "@/lib/bike-category";
import { extractSales, summarizeSales } from "@/lib/sales";
import { AnimatedNumber } from "./animated-number";
import { BookingCalendarChart } from "./booking-calendar-chart";
import { HomeBrandLockup } from "./hero-logo";
import { SalesWeekChart } from "./sales-week-chart";
import { AccessDenied } from "./access-denied";
import { ROLE_META } from "@/lib/rbac";
const reportOptionIcons: Record<ReportScope, LucideIcon> = {
  part: Package,
  bike: Bike,
  sales: ShoppingBag,
  bookings: CalendarCheck,
  sales_bookings: Layers,
  all: FileSpreadsheet,
};

export function Dashboard() {
  const { items, movements, saleDetails, bookings, user, loading, error, refresh, can } =
    useInventory();
  const [tab, setTab] = useState("all");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const canViewDashboard = can("dashboard", "view");
  const canViewParts = can("parts", "view");
  const canViewBikes = can("bikes", "view");
  const canViewSales = can("sales", "view");
  const canViewBookings = can("bookings", "view");
  const canViewReports = can("reports", "view");
  const canCreateAnyInventory = can("parts", "create") || can("bikes", "create");
  useEffect(() => {
    if (!exportMenuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!exportMenuRef.current?.contains(event.target as Node)) setExportMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExportMenuOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);
  const parts = items.filter((i) => i.kind === "part");
  const bikes = items.filter((i) => i.kind === "bike");
  const sales = extractSales(movements, items, saleDetails);
  const salesSummary = summarizeSales(sales);
  const low = parts.filter((i) => i.quantity > 0 && i.quantity <= LOW_STOCK);
  const out = items.filter((i) => i.quantity === 0);
  const totals = [
    {
      title: "Total Spare Parts",
      value: parts.reduce((s, i) => s + i.quantity, 0),
      icon: Package,
      colour: "text-info",
      note: `Across ${parts.length} different parts`,
      visible: canViewParts,
    },
    {
      title: "Bikes in Stock",
      value: bikes.reduce((s, i) => s + i.quantity, 0),
      icon: Bike,
      colour: "text-success",
      note: `${bikes.length} models in your showroom`,
      visible: canViewBikes,
    },
    {
      title: "Low Stock Parts",
      value: low.length,
      icon: TriangleAlert,
      colour: "text-warning",
      note: `Reorder soon · ${LOW_STOCK} units or fewer`,
      visible: canViewParts,
    },
    {
      title: "Out of Stock",
      value: out.length,
      icon: PackageX,
      colour: "text-primary",
      note: "Items requiring immediate attention",
      visible: canViewParts || canViewBikes,
    },
  ].filter((card) => card.visible);

  const allowedReportOptions = canViewReports
    ? reportOptions.filter((option) => {
        if (option.scope === "part") return canViewParts;
        if (option.scope === "bike") return canViewBikes;
        if (option.scope === "sales") return canViewSales;
        if (option.scope === "bookings") return canViewBookings;
        if (option.scope === "sales_bookings") return canViewSales && canViewBookings;
        if (option.scope === "all") return canViewParts && canViewBikes;
        return false;
      })
    : [];

  const inventoryTabs: Array<[string, string]> = [];
  if (canViewParts && canViewBikes) inventoryTabs.push(["all", "All inventory"]);
  if (canViewParts) inventoryTabs.push(["part", "Spare parts"]);
  if (canViewBikes) inventoryTabs.push(["bike", "Motorcycles"]);

  const activeTab = inventoryTabs.some(([value]) => value === tab)
    ? tab
    : (inventoryTabs[0]?.[0] ?? "all");

  const recent = items.filter((i) => activeTab === "all" || i.kind === activeTab).slice(0, 5);
  function exportReport(scope: ReportScope, filename: string) {
    const csv = buildExportCsv({ items, sales, bookings }, scope);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
  if (user && !canViewDashboard) {
    return <AccessDenied moduleName="Dashboard" />;
  }
  return (
    <>
      <div className="page-heading home-page-heading">
        <HomeBrandLockup
          subtitle={
            <>
              Inventory Overview · Welcome back
              {user ? `, ${user.name} (${ROLE_META[user.role].label})` : ""}. Here’s what’s
              happening with your showroom.
            </>
          }
        />
        <div className="flex flex-wrap items-center gap-3">
          {allowedReportOptions.length > 0 && (
            <div ref={exportMenuRef} className="relative date-button">
              <Button
                type="button"
                variant="outline"
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((open) => !open)}
              >
                <Download size={14} />
                Export report
                <ChevronDown size={14} />
              </Button>
              {exportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Export report options"
                  className="absolute left-0 z-50 mt-2 min-w-[195px] rounded-md border border-border bg-card p-1 shadow-lg lg:left-auto lg:right-0"
                >
                  {allowedReportOptions.map((option) => {
                    const Icon = reportOptionIcons[option.scope];
                    return (
                      <button
                        key={option.scope}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          exportReport(option.scope, option.filename);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-3 py-2 text-left text-sm text-foreground transition-colors hover:bg-primary/15 hover:text-primary"
                      >
                        <Icon size={14} />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {canCreateAnyInventory && (
            <Button asChild>
              <Link to="/add-inventory">
                <Plus size={16} />
                Add Inventory
              </Link>
            </Button>
          )}
        </div>
      </div>
      {error && (
        <div className="mb-4 flex items-center gap-3 text-primary">
          Inventory could not load.
          <Button variant="outline" onClick={refresh}>
            Retry
          </Button>
        </div>
      )}
      <section className="stat-grid">
        {totals.map((t) => (
          <div className="panel stat" key={t.title}>
            <div className="flex-1">
              <div className="stat-label">{t.title}</div>
              <div className={`stat-icon ${t.colour}`}>
                <t.icon size={17} />
              </div>
              <div className="stat-value">{loading ? "—" : <AnimatedNumber value={t.value} />}</div>
              <div className="stat-note">
                <span className={t.colour}>
                  <CircleDot className="mr-1 inline" size={9} />
                </span>
                {t.note}
              </div>
            </div>
            {(t.title === "Total Spare Parts" || t.title === "Bikes in Stock") && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="mt-3 w-full px-2.5 text-xs sm:text-sm"
              >
                <Link
                  to={t.title === "Total Spare Parts" ? "/parts" : "/bikes"}
                  aria-label={
                    t.title === "Total Spare Parts"
                      ? "Open spare parts inventory"
                      : "Open bikes inventory"
                  }
                  title={
                    t.title === "Total Spare Parts"
                      ? "Open spare parts inventory"
                      : "Open bikes inventory"
                  }
                >
                  {t.title === "Total Spare Parts" ? "View parts" : "View bikes"}
                  <ArrowUpRight size={15} />
                </Link>
              </Button>
            )}
            {t.title === "Low Stock Parts" && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="mt-3 w-full px-2.5 text-xs sm:text-sm"
              >
                <Link to="/parts" search={{ availability: "low" }} title="View low-stock parts">
                  View low stock
                  <ArrowUpRight size={15} />
                </Link>
              </Button>
            )}
            {t.title === "Out of Stock" && (canViewParts || canViewBikes) && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="mt-3 w-full px-2.5 text-xs sm:text-sm"
              >
                {canViewParts ? (
                  <Link
                    to="/parts"
                    search={{ availability: "out" }}
                    title="View out-of-stock inventory"
                  >
                    View out of stock
                    <ArrowUpRight size={15} />
                  </Link>
                ) : (
                  <Link to="/bikes" title="View out-of-stock inventory">
                    View out of stock
                    <ArrowUpRight size={15} />
                  </Link>
                )}
              </Button>
            )}
          </div>
        ))}
      </section>
      {canViewParts && (
        <div className="mb-6">
          <section className="panel">
            <div className="panel-heading">
              <h2 className="flex items-center gap-2">
                <TriangleAlert size={15} className="text-warning" />
                Low Stock Alerts{" "}
                <span className="status low">
                  <AnimatedNumber value={low.length} />
                </span>
              </h2>
              <Button variant="link" size="sm" asChild>
                <Link to="/parts" search={{ availability: "attention" }}>
                  View all <ChevronRight size={12} />
                </Link>
              </Button>
            </div>
            {parts
              .filter((i) => i.quantity <= LOW_STOCK)
              .slice(0, 4)
              .map((i) => (
                <Link to="/parts" search={{ q: i.name }} className="alert-row" key={i.id}>
                  <span className="item-icon">
                    <Package size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="row-title">{i.name}</div>
                    <div className="row-sub">{i.sku}</div>
                  </div>
                  <span className={`status ${i.quantity === 0 ? "out" : "low"}`}>
                    {i.quantity === 0 ? (
                      "Out of stock"
                    ) : (
                      <>
                        <AnimatedNumber value={i.quantity} /> left
                      </>
                    )}
                  </span>
                </Link>
              ))}
            {!parts.some((i) => i.quantity <= LOW_STOCK) && (
              <div className="empty">All parts are well stocked.</div>
            )}
            <div className="border-t border-border px-5 py-3 text-[10px] text-muted-foreground">
              <span className="text-warning">●</span> Keep your best-selling parts ready.
            </div>
          </section>
        </div>
      )}
      {canViewSales && (
        <div className="mb-6">
          <section className="panel">
            <div className="panel-heading">
              <h2 className="flex items-center gap-2">
                <ShoppingBag size={15} className="text-primary" />
                Sales Summary
              </h2>
              <Button variant="link" size="sm" asChild>
                <Link to="/sales">
                  Open sales <ChevronRight size={12} />
                </Link>
              </Button>
            </div>
            <div className="grid items-stretch gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
              <div className="flex flex-col justify-between gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    to="/sales"
                    search={{ period: "today" }}
                    className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/55 hover:bg-primary/10"
                  >
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Today&apos;s Sales</span>
                      <Clock size={15} className="text-primary" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">
                      {loading ? "—" : <AnimatedNumber value={salesSummary.todayUnits} />}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      <AnimatedNumber value={salesSummary.todayTransactions} /> bike{" "}
                      {salesSummary.todayTransactions === 1 ? "sale" : "sales"} today
                    </div>
                  </Link>
                  <Link
                    to="/sales"
                    search={{ period: "month" }}
                    className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/55 hover:bg-primary/10"
                  >
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>This Month</span>
                      <CalendarDays size={15} className="text-info" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">
                      {loading ? "—" : <AnimatedNumber value={salesSummary.monthUnits} />}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      <AnimatedNumber value={salesSummary.monthTransactions} /> bike{" "}
                      {salesSummary.monthTransactions === 1 ? "sale" : "sales"}
                    </div>
                  </Link>
                  <Link
                    to="/sales"
                    className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/55 hover:bg-primary/10"
                  >
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Total Sold</span>
                      <Bike size={15} className="text-success" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">
                      {loading ? "—" : <AnimatedNumber value={salesSummary.totalUnits} />}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      <AnimatedNumber value={salesSummary.totalTransactions} /> recorded{" "}
                      {salesSummary.totalTransactions === 1 ? "sale" : "sales"}
                    </div>
                  </Link>
                  <Link
                    to="/sales"
                    className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/55 hover:bg-primary/10"
                  >
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Models Sold</span>
                      <ShoppingBag size={15} className="text-warning" />
                    </div>
                    <div className="mt-2 text-2xl font-semibold tabular-nums">
                      {loading ? "—" : <AnimatedNumber value={salesSummary.uniqueModels} />}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Distinct bike {salesSummary.uniqueModels === 1 ? "model" : "models"}
                    </div>
                  </Link>
                </div>
                {sales[0] ? (
                  <Link
                    to="/sales"
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 text-xs transition-colors hover:border-primary/50 hover:bg-primary/10"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium uppercase text-foreground">
                        Latest: {sales[0].bikeName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {sales[0].units} {sales[0].units === 1 ? "unit" : "units"} · Sold by{" "}
                        {sales[0].soldBy}
                      </div>
                    </div>
                    <ArrowUpRight size={15} className="shrink-0 text-primary" />
                  </Link>
                ) : (
                  <div className="rounded-lg border border-border bg-background px-4 py-3 text-center text-xs text-muted-foreground">
                    No bike sales recorded yet.
                  </div>
                )}
              </div>
              <SalesWeekChart sales={sales} loading={loading} height={210} className="h-full" />
            </div>
          </section>
        </div>
      )}
      {canViewBookings && <BookingCalendarChart bookings={bookings} loading={loading} />}
      {(canViewParts || canViewBikes) && (
        <div className="dashboard-columns">
          <section className="panel">
            <div className="panel-heading">
              <h2>Recently Added Inventory</h2>
              <Button variant="link" size="sm" asChild>
                <Link to={canViewParts ? "/parts" : "/bikes"}>
                  View inventory <ChevronRight size={12} />
                </Link>
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 px-4 pt-3 pb-3 sm:px-5">
              {inventoryTabs.map(([value, label]) => (
                <Button
                  key={value}
                  variant={activeTab === value ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setTab(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <div className="divide-y divide-border md:hidden">
              {recent.map((i) => (
                <div key={i.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="item-icon mt-0.5">
                      {i.kind === "part" ? <Package size={15} /> : <Bike size={16} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`break-words text-sm font-semibold${
                          i.kind === "bike" ? " uppercase" : ""
                        }`}
                      >
                        {i.name}
                      </div>
                      <div className="mt-0.5 break-words text-xs text-muted-foreground">
                        {i.kind === "bike"
                          ? [
                              i.variant,
                              i.colour,
                              i.category ? formatBikeCategory(i.category) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : [i.sku, i.model?.toUpperCase()].filter(Boolean).join(" · ")}
                      </div>
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        {i.kind === "part" ? "Spare part" : "Motorcycle"}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 text-right">
                    <span className="text-sm font-semibold tabular-nums">
                      <AnimatedNumber value={i.quantity} replayKey={tab} />{" "}
                      <span className="text-xs font-normal text-muted-foreground">qty</span>
                    </span>
                    <StockBadge quantity={i.quantity} />
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden table-scroll md:block">
              <table>
                <thead>
                  <tr>
                    <th>ITEM DETAILS</th>
                    <th>TYPE</th>
                    <th>QTY</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((i) => (
                    <tr key={i.id}>
                      <td>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="item-icon">
                            {i.kind === "part" ? <Package size={15} /> : <Bike size={16} />}
                          </span>
                          <div>
                            <div className={`row-title${i.kind === "bike" ? " uppercase" : ""}`}>
                              {i.name}
                            </div>
                            <div className="row-sub">
                              {i.kind === "bike"
                                ? [
                                    i.variant,
                                    i.colour,
                                    i.category ? formatBikeCategory(i.category) : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")
                                : [i.sku, i.model?.toUpperCase()].filter(Boolean).join(" · ")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="text-muted-foreground">
                          {i.kind === "part" ? "Spare part" : "Motorcycle"}
                        </span>
                      </td>
                      <td>
                        <AnimatedNumber
                          value={i.quantity}
                          replayKey={tab}
                          className="font-medium"
                        />
                      </td>
                      <td>
                        <StockBadge quantity={i.quantity} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!recent.length && (
              <div className="empty">
                {loading ? "Loading inventory…" : "Your new inventory will appear here."}
              </div>
            )}
            <div className="table-footer">
              <span>
                Showing {recent.length} of{" "}
                {items.filter((i) => activeTab === "all" || i.kind === activeTab).length} items
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays size={11} /> Latest additions
              </span>
            </div>
          </section>
          <div>
            <section className="panel">
              <div className="panel-heading">
                <h2>Recent Activity</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  LIVE
                </span>
              </div>
              {movements.slice(0, 3).map((m) => (
                <div className="activity-row" key={m.id}>
                  <span className={`item-icon ${m.change < 0 ? "text-warning" : "text-success"}`}>
                    {m.change < 0 ? <ArrowUpRight size={16} /> : <ArrowDownLeft size={16} />}
                  </span>
                  <div className="flex-1">
                    <div className="row-title">
                      {m.action === "Added" ? "New inventory added" : m.action}
                    </div>
                    <div className="row-sub">{m.item_name}</div>
                    <div className="mt-1 text-xs font-medium text-muted-foreground tabular-nums">
                      {m.change > 0 ? "+" : ""}
                      <AnimatedNumber value={m.change} /> units ·{" "}
                      {new Date(m.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      })}
                    </div>
                    <div className="mt-1 break-words text-xs text-muted-foreground/85">
                      Modified by: {m.modified_by_name ?? "Not recorded"}
                    </div>
                  </div>
                </div>
              ))}
              {!movements.length && <div className="empty">No stock movements yet.</div>}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
