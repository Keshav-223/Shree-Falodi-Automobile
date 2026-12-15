import { formatLocalDateInput } from "./bike-movement";
import { ROLE_META, type RoleId } from "./rbac";

export type ActivityAction = "Create" | "Edit" | "Delete" | "Login" | "Logout" | "Unauthorized";

export type ActivityModule =
  | "Auth"
  | "Sales"
  | "Bike Inventory"
  | "Parts Inventory"
  | "Bookings"
  | "User Management"
  | "Permissions"
  | "Activity Logs";

export interface ActivityChangeDiff {
  field: string;
  label: string;
  previousValue: string;
  newValue: string;
}

export interface ActivityLogRecord {
  id: string;
  actorUserId: string;
  actorName: string;
  actorEmail: string;
  actorRole: RoleId | "anonymous";
  actorRoleLabel: string;
  action: ActivityAction;
  module: ActivityModule;
  recordId: string;
  recordDescription: string;
  timestamp: string;
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  changes: ActivityChangeDiff[];
}

export interface ActivityLogsSummary {
  totalLogs: number;
  totalToday: number;
  totalCreated: number;
  totalEdited: number;
  totalDeleted: number;
  totalUnauthorized: number;
}

export type ActivityDateFilterMode = "all" | "today" | "date" | "range";

export interface ActivityLogFilters {
  query?: string;
  employeeId?: string;
  role?: string;
  module?: string;
  action?: string;
  dateMode?: ActivityDateFilterMode;
  selectedDate?: string;
  fromDate?: string;
  toDate?: string;
}

const SECRET_KEY_PATTERN = /password|secret|token|hash|cookie|session|credential/i;

/** Strip sensitive fields recursively before persisting or exposing audit values. */
export function sanitizeAuditValues(
  record: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!record || typeof record !== "object") return null;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (SECRET_KEY_PATTERN.test(key)) continue;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      cleaned[key] = sanitizeAuditValues(value as Record<string, unknown>);
    } else {
      cleaned[key] = value;
    }
  }
  return Object.keys(cleaned).length ? cleaned : null;
}

function formatDiffScalar(value: unknown, unitSuffix = ""): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    return unitSuffix ? `${value} ${unitSuffix}` : String(value);
  }
  return String(value);
}

/** Compute human-readable before-and-after field changes for UI audit timelines. */
export function buildActivityChangeDiffs(
  previousValues: Record<string, unknown> | null,
  newValues: Record<string, unknown> | null,
  fieldConfig: Record<string, { label: string; unit?: string }>,
): ActivityChangeDiff[] {
  const prev = previousValues ?? {};
  const next = newValues ?? {};
  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
  const diffs: ActivityChangeDiff[] = [];

  for (const key of keys) {
    if (SECRET_KEY_PATTERN.test(key)) continue;
    const before = prev[key];
    const after = next[key];
    if (JSON.stringify(before ?? null) === JSON.stringify(after ?? null)) continue;
    const cfg = fieldConfig[key] ?? { label: key };
    const unit = cfg.unit ?? "";
    diffs.push({
      field: key,
      label: cfg.label,
      previousValue: formatDiffScalar(before, unit),
      newValue: formatDiffScalar(after, unit),
    });
  }
  return diffs;
}

function toLocalDateKey(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) return "";
  return formatLocalDateInput(parsed);
}

/** Summarize today's activity volume and Create/Edit/Delete counts from immutable logs. */
export function summarizeActivityLogs(
  logs: readonly ActivityLogRecord[],
  referenceDate = new Date(),
): ActivityLogsSummary {
  const todayKey = formatLocalDateInput(referenceDate);
  let totalToday = 0;
  let totalCreated = 0;
  let totalEdited = 0;
  let totalDeleted = 0;
  let totalUnauthorized = 0;

  for (const log of logs) {
    if (toLocalDateKey(log.timestamp) === todayKey) totalToday += 1;
    if (log.action === "Create") totalCreated += 1;
    else if (log.action === "Edit") totalEdited += 1;
    else if (log.action === "Delete") totalDeleted += 1;
    else if (log.action === "Unauthorized") totalUnauthorized += 1;
  }

  return {
    totalLogs: logs.length,
    totalToday,
    totalCreated,
    totalEdited,
    totalDeleted,
    totalUnauthorized,
  };
}

/** Filter immutable audit records by employee, role, module, action, date, and free-text query. */
export function filterActivityLogs(
  logs: readonly ActivityLogRecord[],
  filters: ActivityLogFilters,
  referenceDate = new Date(),
): ActivityLogRecord[] {
  const needle = (filters.query ?? "").trim().toLowerCase();
  const todayKey = formatLocalDateInput(referenceDate);
  const mode = filters.dateMode ?? "all";

  return logs.filter((log) => {
    if (
      filters.employeeId &&
      filters.employeeId !== "all" &&
      log.actorUserId !== filters.employeeId
    ) {
      return false;
    }
    if (filters.role && filters.role !== "all" && log.actorRole !== filters.role) {
      return false;
    }
    if (filters.module && filters.module !== "all" && log.module !== filters.module) {
      return false;
    }
    if (filters.action && filters.action !== "all" && log.action !== filters.action) {
      return false;
    }
    const dayKey = toLocalDateKey(log.timestamp);
    if (mode === "today" && dayKey !== todayKey) return false;
    if (mode === "date" && filters.selectedDate && dayKey !== filters.selectedDate) return false;
    if (mode === "range") {
      if (filters.fromDate && dayKey < filters.fromDate) return false;
      if (filters.toDate && dayKey > filters.toDate) return false;
    }
    if (!needle) return true;
    const roleLabel =
      log.actorRole !== "anonymous"
        ? (ROLE_META[log.actorRole]?.label ?? log.actorRoleLabel)
        : "Anonymous";
    const diffText = log.changes
      .map((c) => `${c.label} ${c.previousValue} ${c.newValue}`)
      .join(" ");
    return `${log.actorName} ${log.actorEmail} ${roleLabel} ${log.action} ${log.module} ${log.recordId} ${log.recordDescription} ${diffText}`
      .toLowerCase()
      .includes(needle);
  });
}

function csvCell(value: unknown): string {
  return '"' + String(value ?? "").replaceAll('"', '""') + '"';
}

/** Build an Excel-ready CSV export of filtered or employee-wise activity logs. */
export function buildActivityLogsCsv(logs: readonly ActivityLogRecord[]): string {
  const header =
    "Date,Time,Employee Name,Employee Email,Employee ID,Role,Action,Module,Record ID,Description,Changes Before -> After";
  const rows = logs.map((log) => {
    const dt = new Date(log.timestamp);
    const dateStr = Number.isNaN(dt.getTime()) ? log.timestamp : formatLocalDateInput(dt);
    const timeStr = Number.isNaN(dt.getTime())
      ? ""
      : dt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const changesStr = log.changes
      .map((c) => `${c.label}: ${c.previousValue} -> ${c.newValue}`)
      .join(" | ");
    return [
      dateStr,
      timeStr,
      log.actorName,
      log.actorEmail,
      log.actorUserId,
      log.actorRoleLabel,
      log.action,
      log.module,
      log.recordId,
      log.recordDescription,
      changesStr,
    ]
      .map(csvCell)
      .join(",");
  });
  return [header, ...rows].join("\n");
}
