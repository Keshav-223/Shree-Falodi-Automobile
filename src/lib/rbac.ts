import type { SaleDetailsMap } from "./bike-movement";
import type { BookingRecord } from "./bookings";
import type { Item, Movement } from "./inventory";

export const ROLE_IDS = [
  "owner",
  "manager",
  "sales_manager",
  "financer",
  "parts_manager",
  "mechanic",
  "computer_operator",
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export interface RoleMetadata {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
  restrictedAdmin?: boolean | undefined;
}

export const ROLE_META: Record<RoleId, RoleMetadata> = {
  owner: {
    id: "owner",
    label: "Owner",
    shortLabel: "Owner",
    description:
      "Unrestricted showroom administrator with full control over employees, permissions, inventory, sales, bookings, and audit logs.",
  },
  manager: {
    id: "manager",
    label: "Manager",
    shortLabel: "Manager",
    description:
      "Complete read and write access across operations, employee management below Owner, and Activity Log monitoring.",
    restrictedAdmin: true,
  },
  sales_manager: {
    id: "sales_manager",
    label: "Sales Manager",
    shortLabel: "Sales Mgr",
    description:
      "Full read and write access to Sales, Bike Inventory, Bookings, and sale financial fields; read-only access to Parts.",
  },
  financer: {
    id: "financer",
    label: "Financer",
    shortLabel: "Financer",
    description:
      "Views sales & bikes and updates financing fields (Sale Price, Paid by Customer, Sold By, Notes) on bike sales.",
  },
  parts_manager: {
    id: "parts_manager",
    label: "Parts Inventory Manager",
    shortLabel: "Parts Mgr",
    description:
      "Full control over Spare Parts inventory, stock movements, and pricing; read-only access to Bikes and Sales.",
  },
  mechanic: {
    id: "mechanic",
    label: "Mechanic",
    shortLabel: "Mechanic",
    description:
      "Read-only visibility into Bike Inventory, Spare Parts availability, and Sales records.",
  },
  computer_operator: {
    id: "computer_operator",
    label: "Computer Operator",
    shortLabel: "Operator",
    description:
      "Full daily operational access across modules and non-Owner employee management without altering Owner permissions or audit logs.",
    restrictedAdmin: true,
  },
};

export const MODULE_KEYS = [
  "dashboard",
  "sales",
  "bikes",
  "parts",
  "bookings",
  "reports",
  "user_management",
  "activity_logs",
] as const;

export type ModuleKey = (typeof MODULE_KEYS)[number];

export interface PermissionSet {
  dashboard: { view: boolean };
  sales: {
    view: boolean;
    create: boolean;
    edit: boolean;
    financial_write: boolean;
    delete: boolean;
  };
  bikes: { view: boolean; create: boolean; edit: boolean; delete: boolean };
  parts: { view: boolean; create: boolean; edit: boolean; delete: boolean };
  bookings: { view: boolean; create: boolean; edit: boolean; delete: boolean };
  reports: { view: boolean };
  user_management: {
    view: boolean;
    create: boolean;
    edit: boolean;
    delete: boolean;
    manage_permissions: boolean;
  };
  activity_logs: { view: boolean; export: boolean; archive: boolean };
}

export type PermissionMatrix = Record<RoleId, PermissionSet>;

export type ConfigurableRoleId = Exclude<RoleId, "owner">;

export type PermissionOverrides = Partial<
  Record<
    ConfigurableRoleId,
    | {
        [K in ModuleKey]?: Partial<PermissionSet[K]> | undefined;
      }
    | undefined
  >
>;

export const ALLOWED_FINANCER_SALE_KEYS = [
  "salePrice",
  "paidByCustomer",
  "soldBy",
  "notes",
] as const;

export const ALLOWED_REPORT_MODULE_MAP = {
  part: "parts",
  bike: "bikes",
  sales: "sales",
  bookings: "bookings",
} as const;

const FULL_OWNER_PERMISSIONS: PermissionSet = {
  dashboard: { view: true },
  sales: { view: true, create: true, edit: true, financial_write: true, delete: true },
  bikes: { view: true, create: true, edit: true, delete: true },
  parts: { view: true, create: true, edit: true, delete: true },
  bookings: { view: true, create: true, edit: true, delete: true },
  reports: { view: true },
  user_management: {
    view: true,
    create: true,
    edit: true,
    delete: true,
    manage_permissions: true,
  },
  activity_logs: { view: true, export: true, archive: true },
};

const DEFAULT_PERMISSION_MATRIX: PermissionMatrix = {
  owner: FULL_OWNER_PERMISSIONS,
  manager: {
    dashboard: { view: true },
    sales: { view: true, create: true, edit: true, financial_write: true, delete: true },
    bikes: { view: true, create: true, edit: true, delete: true },
    parts: { view: true, create: true, edit: true, delete: true },
    bookings: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    user_management: {
      view: true,
      create: true,
      edit: true,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: true, export: true, archive: false },
  },
  sales_manager: {
    dashboard: { view: true },
    sales: { view: true, create: true, edit: true, financial_write: true, delete: true },
    bikes: { view: true, create: true, edit: true, delete: true },
    parts: { view: true, create: false, edit: false, delete: false },
    bookings: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    user_management: {
      view: false,
      create: false,
      edit: false,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: false, export: false, archive: false },
  },
  financer: {
    dashboard: { view: true },
    sales: { view: true, create: false, edit: false, financial_write: true, delete: false },
    bikes: { view: true, create: false, edit: false, delete: false },
    parts: { view: false, create: false, edit: false, delete: false },
    bookings: { view: false, create: false, edit: false, delete: false },
    reports: { view: true },
    user_management: {
      view: false,
      create: false,
      edit: false,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: false, export: false, archive: false },
  },
  parts_manager: {
    dashboard: { view: true },
    sales: { view: true, create: false, edit: false, financial_write: false, delete: false },
    bikes: { view: true, create: false, edit: false, delete: false },
    parts: { view: true, create: true, edit: true, delete: true },
    bookings: { view: false, create: false, edit: false, delete: false },
    reports: { view: true },
    user_management: {
      view: false,
      create: false,
      edit: false,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: false, export: false, archive: false },
  },
  mechanic: {
    dashboard: { view: true },
    sales: { view: true, create: false, edit: false, financial_write: false, delete: false },
    bikes: { view: true, create: false, edit: false, delete: false },
    parts: { view: true, create: false, edit: false, delete: false },
    bookings: { view: false, create: false, edit: false, delete: false },
    reports: { view: true },
    user_management: {
      view: false,
      create: false,
      edit: false,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: false, export: false, archive: false },
  },
  computer_operator: {
    dashboard: { view: true },
    sales: { view: true, create: true, edit: true, financial_write: true, delete: true },
    bikes: { view: true, create: true, edit: true, delete: true },
    parts: { view: true, create: true, edit: true, delete: true },
    bookings: { view: true, create: true, edit: true, delete: true },
    reports: { view: true },
    user_management: {
      view: true,
      create: true,
      edit: true,
      delete: false,
      manage_permissions: false,
    },
    activity_logs: { view: false, export: false, archive: false },
  },
};

function clonePermissionSet(set: PermissionSet): PermissionSet {
  return {
    dashboard: { ...set.dashboard },
    sales: { ...set.sales },
    bikes: { ...set.bikes },
    parts: { ...set.parts },
    bookings: { ...set.bookings },
    reports: { ...set.reports },
    user_management: { ...set.user_management },
    activity_logs: { ...set.activity_logs },
  };
}

/** Validate whether a raw value matches one of the 7 predefined showroom RoleIds. */
export function isRoleId(value: unknown): value is RoleId {
  return typeof value === "string" && (ROLE_IDS as readonly string[]).includes(value);
}

/** Return a deep copy of the default showroom permission matrix across all 7 roles. */
export function getDefaultPermissionMatrix(): PermissionMatrix {
  return {
    owner: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.owner),
    manager: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.manager),
    sales_manager: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.sales_manager),
    financer: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.financer),
    parts_manager: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.parts_manager),
    mechanic: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.mechanic),
    computer_operator: clonePermissionSet(DEFAULT_PERMISSION_MATRIX.computer_operator),
  };
}

/** Merge configurable overrides with defaults while enforcing immutable Owner safeguards. */
export function resolveRolePermissions(
  role: RoleId,
  overrides?: PermissionOverrides,
): PermissionSet {
  if (role === "owner") {
    return clonePermissionSet(FULL_OWNER_PERMISSIONS);
  }
  const base = clonePermissionSet(DEFAULT_PERMISSION_MATRIX[role]);
  const roleOverride = overrides?.[role];
  if (!roleOverride) return base;

  const merged: PermissionSet = {
    dashboard: { ...base.dashboard, ...roleOverride.dashboard },
    sales: { ...base.sales, ...roleOverride.sales },
    bikes: { ...base.bikes, ...roleOverride.bikes },
    parts: { ...base.parts, ...roleOverride.parts },
    bookings: { ...base.bookings, ...roleOverride.bookings },
    reports: { ...base.reports, ...roleOverride.reports },
    user_management: {
      ...base.user_management,
      ...roleOverride.user_management,
      // Only Owner can hold permission-override authority unless Owner explicitly grants it.
      manage_permissions: Boolean(
        roleOverride.user_management?.manage_permissions ?? base.user_management.manage_permissions,
      ),
    },
    activity_logs: {
      ...base.activity_logs,
      ...roleOverride.activity_logs,
      // Audit archival / retention control belongs exclusively to the Owner.
      archive: false,
    },
  };
  return merged;
}

/** Resolve the full 7-role PermissionMatrix including stored role overrides. */
export function resolvePermissionMatrix(overrides?: PermissionOverrides): PermissionMatrix {
  return {
    owner: resolveRolePermissions("owner", overrides),
    manager: resolveRolePermissions("manager", overrides),
    sales_manager: resolveRolePermissions("sales_manager", overrides),
    financer: resolveRolePermissions("financer", overrides),
    parts_manager: resolveRolePermissions("parts_manager", overrides),
    mechanic: resolveRolePermissions("mechanic", overrides),
    computer_operator: resolveRolePermissions("computer_operator", overrides),
  };
}

/** Check whether a resolved PermissionSet allows a given module action. */
export function hasPermission(
  perms: PermissionSet | null | undefined,
  module: ModuleKey,
  action = "view",
): boolean {
  if (!perms) return false;
  const mod = perms[module] as Record<string, boolean> | undefined;
  return Boolean(mod?.[action]);
}

/** Authorize user-management operations while preventing Owner/self privilege escalations. */
export function canManageTargetUser(
  actor: { id: string; role: RoleId },
  actorPerms: PermissionSet | null | undefined,
  target: { id: string; role: RoleId },
  action: "create" | "edit" | "delete" | "reset_password",
  nextRole?: RoleId,
): { allowed: boolean; reason?: string } {
  if (!actorPerms) return { allowed: false, reason: "Authentication required." };
  const permAction = action === "reset_password" ? "edit" : action;
  if (!actorPerms.user_management[permAction]) {
    return { allowed: false, reason: "You do not have permission to manage employee accounts." };
  }
  if (actor.id === target.id && nextRole && nextRole !== target.role) {
    return { allowed: false, reason: "Employees cannot modify their own role." };
  }
  if (actor.id === target.id && action === "delete") {
    return { allowed: false, reason: "You cannot delete your own account." };
  }
  if ((target.role === "owner" || nextRole === "owner") && actor.role !== "owner") {
    return {
      allowed: false,
      reason: "Only the Owner can create, modify, or reset Owner-level accounts.",
    };
  }
  return { allowed: true };
}

/** Strip unauthorized modules from a showroom snapshot before returning it to a client. */
export function filterSnapshotByPermissions<
  T extends {
    items: Item[];
    movements: Movement[];
    saleDetails: SaleDetailsMap;
    bookings: BookingRecord[];
  },
>(snapshot: T, perms: PermissionSet): T {
  const canViewParts = perms.parts.view;
  const canViewBikes = perms.bikes.view;
  const canViewSales = perms.sales.view;
  const canViewBookings = perms.bookings.view;

  const items = snapshot.items.filter((item) =>
    item.kind === "part" ? canViewParts : canViewBikes,
  );

  const movements = snapshot.movements.filter((movement) => {
    if (movement.kind === "part") return canViewParts;
    const isSale =
      movement.kind === "bike" && movement.action === "Stock out" && movement.change < 0;
    if (isSale) return canViewSales;
    return canViewBikes;
  });

  const saleDetails: SaleDetailsMap = canViewSales ? { ...snapshot.saleDetails } : {};
  const bookings = canViewBookings ? [...snapshot.bookings] : [];

  return {
    ...snapshot,
    items,
    movements,
    saleDetails,
    bookings,
  };
}

/** Check if a Financer payload attempts to change non-financial sale fields. */
export function hasDisallowedFinancerSaleFields(
  incomingDetails: Record<string, unknown>,
  existingSale: {
    customerName?: string;
    customerPhone?: string;
    customerAddress?: string;
    chassisNumber?: string;
    engineNumber?: string;
    invoiceNumber?: string;
    soldBy?: string;
  },
): boolean {
  const nonFinancialMappings: ReadonlyArray<{
    key: string;
    current: string;
    normalize?: (v: string) => string;
  }> = [
    {
      key: "customerName",
      current: (existingSale.customerName ?? "").trim().toLowerCase(),
      normalize: (v) => v.trim().toLowerCase(),
    },
    {
      key: "customerPhone",
      current: (existingSale.customerPhone ?? "").trim(),
      normalize: (v) => v.trim(),
    },
    {
      key: "customerAddress",
      current: (existingSale.customerAddress ?? "").trim().toLowerCase(),
      normalize: (v) => v.trim().toLowerCase(),
    },
    {
      key: "chassisNumber",
      current: (existingSale.chassisNumber ?? "").trim().toUpperCase(),
      normalize: (v) => v.trim().toUpperCase(),
    },
    {
      key: "engineNumber",
      current: (existingSale.engineNumber ?? "").trim().toUpperCase(),
      normalize: (v) => v.trim().toUpperCase(),
    },
    {
      key: "invoiceNumber",
      current: (existingSale.invoiceNumber ?? "").trim().toUpperCase(),
      normalize: (v) => v.trim().toUpperCase(),
    },
  ];

  for (const field of nonFinancialMappings) {
    if (!(field.key in incomingDetails)) continue;
    const raw = String(incomingDetails[field.key] ?? "");
    const next = field.normalize ? field.normalize(raw) : raw.trim();
    if (next !== field.current) return true;
  }

  for (const extraKey of Object.keys(incomingDetails)) {
    if (
      !["salePrice", "paidByCustomer", "soldBy", "notes"].includes(extraKey) &&
      !nonFinancialMappings.some((m) => m.key === extraKey)
    ) {
      return true;
    }
  }
  return false;
}
