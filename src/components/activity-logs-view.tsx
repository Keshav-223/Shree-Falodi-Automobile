import { Fragment, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FilePlus2,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { ThemedSelect } from "@/components/ui/themed-select";
import {
  buildActivityLogsCsv,
  filterActivityLogs,
  summarizeActivityLogs,
  type ActivityDateFilterMode,
  type ActivityLogRecord,
} from "@/lib/activity-logs";
import { archiveActivityLogsApi, fetchActivityLogsApi } from "@/lib/api-client";
import { ROLE_IDS, ROLE_META } from "@/lib/rbac";
import { AccessDenied } from "./access-denied";
import { AnimatedNumber } from "./animated-number";
import { useInventory } from "./inventory-provider";

const ACTION_BADGE: Record<ActivityLogRecord["action"], string> = {
  Create: "border-success/35 bg-success/12 text-success",
  Edit: "border-warning/35 bg-warning/12 text-warning",
  Delete: "border-primary/40 bg-primary/15 text-primary",
  Login: "border-info/35 bg-info/12 text-info",
  Logout: "border-border bg-secondary text-muted-foreground",
  Unauthorized: "border-primary bg-primary/20 text-primary font-semibold",
};

function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ActivityLogsView() {
  const { user, can } = useInventory();
  const qc = useQueryClient();
  const allowed = can("activity_logs", "view");

  const logsQuery = useQuery({
    queryKey: ["activity-logs"],
    queryFn: fetchActivityLogsApi,
    enabled: Boolean(user) && allowed,
    refetchInterval: Boolean(user) && allowed ? 15_000 : false,
  });

  const [query, setQuery] = useState("");
  const [employeeId, setEmployeeId] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [dateMode, setDateMode] = useState<ActivityDateFilterMode>("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [archiving, setArchiving] = useState(false);

  const logs = useMemo(() => logsQuery.data?.logs ?? [], [logsQuery.data]);
  const summary = useMemo(() => summarizeActivityLogs(logs), [logs]);

  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of logs) {
      if (log.actorUserId && !map.has(log.actorUserId)) {
        map.set(log.actorUserId, `${log.actorName} (${log.actorRoleLabel})`);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [logs]);

  const filtered = useMemo(
    () =>
      filterActivityLogs(logs, {
        query,
        employeeId,
        role: roleFilter,
        module: moduleFilter,
        action: actionFilter,
        dateMode,
        selectedDate,
        fromDate,
        toDate,
      }),
    [
      logs,
      query,
      employeeId,
      roleFilter,
      moduleFilter,
      actionFilter,
      dateMode,
      selectedDate,
      fromDate,
      toDate,
    ],
  );

  if (!allowed || !user) {
    return (
      <AccessDenied
        moduleName="Activity Logs"
        message="Activity Logs and audit history are restricted strictly to the Owner and authorized Manager."
      />
    );
  }

  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * pageSize, current * pageSize);
  const canExport = can("activity_logs", "export");
  const isOwner = user.role === "owner";

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">IMMUTABLE AUDIT TRAIL</div>
          <h1>
            Activity Logs<span className="text-primary">.</span>
          </h1>
          <p className="subtitle">
            Server-generated history of logins, modifications, before-and-after diffs, and security
            events.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/35 bg-success/10 px-3 py-1 text-xs font-medium text-success">
            <ShieldCheck size={14} />
            Immutable Server Logs
          </span>
          {canExport && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={!filtered.length}
                onClick={() => {
                  downloadCsv("hero-activity-logs.csv", buildActivityLogsCsv(filtered));
                  toast.success("Filtered activity report exported");
                }}
              >
                <Download size={14} />
                Export Filtered CSV
              </Button>
              {employeeId !== "all" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!filtered.length}
                  onClick={() => {
                    downloadCsv(
                      `hero-employee-activity-${employeeId}.csv`,
                      buildActivityLogsCsv(filtered),
                    );
                    toast.success("Employee activity report exported");
                  }}
                >
                  <Download size={14} />
                  Employee Report CSV
                </Button>
              )}
            </>
          )}
          {isOwner && (
            <Button
              type="button"
              variant="outline"
              disabled={archiving}
              title="Owner-only retention archival for logs older than 90 days"
              onClick={async () => {
                setArchiving(true);
                try {
                  const res = await archiveActivityLogsApi(90);
                  await qc.invalidateQueries({ queryKey: ["activity-logs"] });
                  toast.success(
                    res.archivedCount > 0
                      ? `Archived ${res.archivedCount} historical logs older than 90 days`
                      : "No logs older than 90 days to archive",
                  );
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Archival failed");
                } finally {
                  setArchiving(false);
                }
              }}
            >
              <Archive size={14} />
              Archive &gt; 90d
            </Button>
          )}
        </div>
      </div>

      <section className="stat-grid">
        <div className="panel stat">
          <div className="stat-label">Activities Today</div>
          <div className="stat-icon text-info">
            <Activity size={17} />
          </div>
          <div className="stat-value">
            {logsQuery.isPending ? "—" : <AnimatedNumber value={summary.totalToday} />}
          </div>
          <div className="stat-note">{summary.totalLogs} total audit records stored</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Records Created</div>
          <div className="stat-icon text-success">
            <FilePlus2 size={17} />
          </div>
          <div className="stat-value">
            {logsQuery.isPending ? "—" : <AnimatedNumber value={summary.totalCreated} />}
          </div>
          <div className="stat-note">New inventory, sales, bookings &amp; staff</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Records Edited</div>
          <div className="stat-icon text-warning">
            <Pencil size={17} />
          </div>
          <div className="stat-value">
            {logsQuery.isPending ? "—" : <AnimatedNumber value={summary.totalEdited} />}
          </div>
          <div className="stat-note">With full before &amp; after values</div>
        </div>
        <div className="panel stat">
          <div className="stat-label">Deleted / Blocked</div>
          <div className="stat-icon text-primary">
            <Trash2 size={17} />
          </div>
          <div className="stat-value">
            {logsQuery.isPending ? (
              "—"
            ) : (
              <AnimatedNumber value={summary.totalDeleted + summary.totalUnauthorized} />
            )}
          </div>
          <div className="stat-note">
            {summary.totalDeleted} deleted · {summary.totalUnauthorized} unauthorized blocked
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="filters">
          <input
            aria-label="Search activity logs"
            placeholder="Search employee name, record ID, description, or changes…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter by employee"
            value={employeeId}
            options={[{ value: "all", label: "All employees" }, ...employeeOptions]}
            onValueChange={(v) => {
              setEmployeeId(v);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter by role"
            value={roleFilter}
            options={[
              { value: "all", label: "All roles" },
              ...ROLE_IDS.map((r) => ({ value: r, label: ROLE_META[r].label })),
              { value: "anonymous", label: "Anonymous" },
            ]}
            onValueChange={(v) => {
              setRoleFilter(v);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter by module"
            value={moduleFilter}
            options={[
              { value: "all", label: "All modules" },
              { value: "Sales", label: "Sales" },
              { value: "Bike Inventory", label: "Bike Inventory" },
              { value: "Parts Inventory", label: "Parts Inventory" },
              { value: "Bookings", label: "Bookings" },
              { value: "User Management", label: "User Management" },
              { value: "Permissions", label: "Permissions" },
              { value: "Activity Logs", label: "Activity Logs" },
              { value: "Auth", label: "Authentication" },
            ]}
            onValueChange={(v) => {
              setModuleFilter(v);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter by action"
            value={actionFilter}
            options={[
              { value: "all", label: "All actions" },
              { value: "Create", label: "Create" },
              { value: "Edit", label: "Edit" },
              { value: "Delete", label: "Delete" },
              { value: "Login", label: "Login" },
              { value: "Logout", label: "Logout" },
              { value: "Unauthorized", label: "Unauthorized Blocked" },
            ]}
            onValueChange={(v) => {
              setActionFilter(v);
              setPage(1);
            }}
          />
          <ThemedSelect
            aria-label="Filter by date"
            value={dateMode}
            options={[
              { value: "all", label: "All dates" },
              { value: "today", label: "Today" },
              { value: "date", label: "Specific date" },
              { value: "range", label: "Date range" },
            ]}
            onValueChange={(v) => {
              setDateMode(v as ActivityDateFilterMode);
              setPage(1);
            }}
          />
          {dateMode === "date" && (
            <DateInput
              aria-label="Specific activity date"
              value={selectedDate}
              onChange={(nextDate) => {
                setSelectedDate(nextDate);
                setPage(1);
              }}
            />
          )}
          {dateMode === "range" && (
            <>
              <DateInput
                aria-label="From date"
                value={fromDate}
                onChange={(nextDate) => {
                  setFromDate(nextDate);
                  setPage(1);
                }}
              />
              <DateInput
                aria-label="To date"
                value={toDate}
                onChange={(nextDate) => {
                  setToDate(nextDate);
                  setPage(1);
                }}
              />
            </>
          )}
        </div>

        <div className="grid gap-3 p-4 lg:hidden">
          {rows.map((log) => {
            const isExpanded = expandedId === log.id;
            return (
              <div key={log.id} className="rounded-lg border border-border bg-background p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground">{log.actorName}</div>
                    <div className="text-xs text-muted-foreground">{log.actorRoleLabel}</div>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] ${ACTION_BADGE[log.action]}`}
                  >
                    {log.action}
                  </span>
                </div>
                <div className="mt-2 text-sm text-foreground">{log.recordDescription}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {log.module} · {new Date(log.timestamp).toLocaleString("en-IN")}
                </div>
                {log.changes.length > 0 && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 px-0 text-xs text-primary"
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                    >
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      {isExpanded
                        ? "Hide before/after values"
                        : `View ${log.changes.length} changes`}
                    </Button>
                    {isExpanded && (
                      <div className="mt-2 grid gap-2 border-t border-border/60 pt-2">
                        {log.changes.map((c) => (
                          <div key={c.field} className="rounded bg-card p-2.5 text-xs">
                            <div className="font-medium text-foreground">{c.label}</div>
                            <div className="mt-1 text-muted-foreground">
                              Previous:{" "}
                              <span className="text-foreground/80">{c.previousValue}</span>
                            </div>
                            <div className="text-primary">
                              New: <span className="font-semibold">{c.newValue}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <div className="hidden table-scroll lg:block">
          <table className="w-full">
            <thead>
              <tr>
                <th>EMPLOYEE &amp; ROLE</th>
                <th>ACTION</th>
                <th>MODULE</th>
                <th>RECORD &amp; DESCRIPTION</th>
                <th>DATE &amp; TIME</th>
                <th>CHANGES</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((log) => {
                const isExpanded = expandedId === log.id;
                return (
                  <Fragment key={log.id}>
                    <tr>
                      <td className="whitespace-normal">
                        <div className="font-semibold text-foreground">{log.actorName}</div>
                        <div className="mt-0.5 text-[11px] text-primary">{log.actorRoleLabel}</div>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] ${ACTION_BADGE[log.action]}`}
                        >
                          {log.action === "Unauthorized" && <ShieldAlert size={11} />}
                          {log.action}
                        </span>
                      </td>
                      <td className="whitespace-normal text-xs font-medium text-foreground">
                        {log.module}
                      </td>
                      <td className="max-w-[320px] whitespace-normal break-words">
                        <div className="text-xs text-foreground">{log.recordDescription}</div>
                        <div className="mt-0.5 break-all font-mono text-[10px] text-muted-foreground">
                          ID: {log.recordId}
                        </div>
                      </td>
                      <td className="whitespace-normal text-xs text-muted-foreground tabular-nums">
                        {new Date(log.timestamp).toLocaleString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </td>
                      <td>
                        {log.changes.length > 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          >
                            {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            {log.changes.length} {log.changes.length === 1 ? "change" : "changes"}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">Event recorded</span>
                        )}
                      </td>
                    </tr>
                    {isExpanded && log.changes.length > 0 && (
                      <tr className="bg-background/80">
                        <td colSpan={6} className="whitespace-normal p-4">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {log.changes.map((c) => (
                              <div
                                key={c.field}
                                className="rounded-md border border-border bg-card p-3"
                              >
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                  {c.label}
                                </div>
                                <div className="mt-1.5 text-xs text-muted-foreground">
                                  Previous Value:{" "}
                                  <span className="font-medium text-foreground">
                                    {c.previousValue}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-primary">
                                  New Value: <span className="font-semibold">{c.newValue}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {!rows.length && (
          <div className="empty">
            {logsQuery.isPending
              ? "Loading audit trail…"
              : "No activity records match those filters."}
          </div>
        )}

        <div className="table-footer">
          <span>
            {filtered.length
              ? `${(current - 1) * pageSize + 1}–${Math.min(current * pageSize, filtered.length)} of ${filtered.length}`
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
    </>
  );
}
