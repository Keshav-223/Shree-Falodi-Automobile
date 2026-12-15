import {
  buildActivityChangeDiffs,
  sanitizeAuditValues,
  type ActivityAction,
  type ActivityLogRecord,
  type ActivityModule,
} from "./activity-logs";
import type { EmployeeUser } from "./auth-types";
import {
  normalizeSaleDetails,
  resolveMovementTimestamp,
  validateAddedBy,
  validateRequiredSaleDetails,
  type BikeSaleDetails,
  type SaleDetailsDraft,
  type SaleDetailsMap,
} from "./bike-movement";
import {
  checkBookingBikeAvailability,
  formatBookingUnavailableMessage,
  normalizeBookingInput,
  type BookingInput,
  type BookingRecord,
} from "./bookings";
import { createId, itemSchema, validateDuplicates, type Item, type Movement } from "./inventory";
import { extractSales } from "./sales";
import {
  canManageTargetUser,
  filterSnapshotByPermissions,
  hasDisallowedFinancerSaleFields,
  isRoleId,
  MODULE_KEYS,
  resolvePermissionMatrix,
  resolveRolePermissions,
  ROLE_IDS,
  ROLE_META,
  type PermissionOverrides,
  type PermissionSet,
  type RoleId,
} from "./rbac";
import {
  buildSessionCookieHeader,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  readCookieValue,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "./server-crypto";
import type {
  ServerStorageAdapter,
  StoredRbacEnvelope,
  StoredSessionRecord,
  StoredUserRecord,
} from "./server-storage";

const MAX_ACTIVE_AUDIT_LOGS = 5000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

interface ShowroomState {
  items: Item[];
  movements: Movement[];
  saleDetails: SaleDetailsMap;
  bookings: BookingRecord[];
}

interface AuthContext {
  user: StoredUserRecord;
  session: StoredSessionRecord;
  permissions: PermissionSet;
}

const ITEM_FIELD_CONFIG: Record<string, { label: string; unit?: string }> = {
  name: { label: "Name" },
  model: { label: "Compatible Model" },
  colour: { label: "Colour" },
  category: { label: "Category" },
  quantity: { label: "Quantity", unit: "units" },
  selling_price: { label: "Selling Price" },
  variant: { label: "Variant" },
  supplier: { label: "Supplier" },
};

const SALE_FIELD_CONFIG: Record<string, { label: string }> = {
  soldBy: { label: "Sold By" },
  salePrice: { label: "Sale Price" },
  paidByCustomer: { label: "Paid By Customer" },
  customerName: { label: "Customer Name" },
  customerPhone: { label: "Mobile Number" },
  customerAddress: { label: "Customer Address" },
  chassisNumber: { label: "Chassis / VIN No." },
  engineNumber: { label: "Engine No." },
  invoiceNumber: { label: "Invoice / Ref No." },
  notes: { label: "Notes" },
};

const BOOKING_FIELD_CONFIG: Record<string, { label: string }> = {
  customerName: { label: "Customer Name" },
  bikeModel: { label: "Bike Model" },
  colour: { label: "Color" },
  deliveryDate: { label: "Delivery Date" },
  soldBy: { label: "Sold By" },
  advancePayment: { label: "Advance Payment" },
  chassisNumber: { label: "Chassis No." },
  delivered: { label: "Delivered Status" },
};

const USER_FIELD_CONFIG: Record<string, { label: string }> = {
  name: { label: "Name" },
  email: { label: "Email" },
  roleLabel: { label: "Role" },
  active: { label: "Account Active" },
  passwordStatus: { label: "Credentials" },
};

function jsonResponse(status: number, body: unknown, setCookie?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function toSafeUser(user: StoredUserRecord): EmployeeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
  };
}

async function readShowroomState(adapter: ServerStorageAdapter): Promise<{
  version: number;
  state: ShowroomState;
}> {
  const env = await adapter.readShowroom();
  if (!env.data) {
    return {
      version: env.version,
      state: { items: [], movements: [], saleDetails: {}, bookings: [] },
    };
  }
  return {
    version: env.version,
    state: {
      items: env.data.items as Item[],
      movements: env.data.movements as Movement[],
      saleDetails: (env.data.saleDetails ?? {}) as SaleDetailsMap,
      bookings: (env.data.bookings ?? []) as BookingRecord[],
    },
  };
}

async function writeShowroomState(
  adapter: ServerStorageAdapter,
  state: ShowroomState,
): Promise<ShowroomState> {
  await adapter.writeShowroom({
    version: Date.now(),
    data: {
      items: state.items,
      movements: state.movements,
      saleDetails: state.saleDetails,
      bookings: state.bookings,
    },
  });
  return state;
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const lenHeader = request.headers.get("content-length");
  if (lenHeader && Number(lenHeader) > MAX_BODY_BYTES) return null;
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return null;
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function authenticateRequest(request: Request, rbac: StoredRbacEnvelope): AuthContext | null {
  const token = readCookieValue(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (!token) return null;
  const sessionId = verifySessionToken(token, rbac.signingSecret);
  if (!sessionId) return null;
  const now = Date.now();
  const session = rbac.sessions.find(
    (s) => s.id === sessionId && new Date(s.expiresAt).getTime() > now,
  );
  if (!session) return null;
  const user = rbac.users.find((u) => u.id === session.userId && u.active);
  if (!user) return null;
  return {
    user,
    session,
    permissions: resolveRolePermissions(user.role, rbac.permissionOverrides),
  };
}

function pruneExpiredSessions(sessions: readonly StoredSessionRecord[]): StoredSessionRecord[] {
  const now = Date.now();
  return sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
}

function createSessionForUser(
  user: StoredUserRecord,
  rbac: StoredRbacEnvelope,
  requestUrl: string,
): { session: StoredSessionRecord; cookieHeader: string } {
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_SECONDS * 1000);
  const session: StoredSessionRecord = {
    id: createId(),
    userId: user.id,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
  rbac.sessions = [...pruneExpiredSessions(rbac.sessions), session];
  const signedToken = signSessionToken(session.id, rbac.signingSecret);
  return {
    session,
    cookieHeader: buildSessionCookieHeader(signedToken, requestUrl, SESSION_TTL_SECONDS),
  };
}

async function appendAuditLog(
  adapter: ServerStorageAdapter,
  entry: {
    actor:
      | Pick<StoredUserRecord, "id" | "name" | "email" | "role">
      | { id: string; name: string; email: string; role: "anonymous" };
    action: ActivityAction;
    module: ActivityModule;
    recordId: string;
    recordDescription: string;
    previousValues?: Record<string, unknown> | null;
    newValues?: Record<string, unknown> | null;
    fieldConfig?: Record<string, { label: string; unit?: string }>;
  },
): Promise<void> {
  try {
    const audit = await adapter.readAudit();
    const prev = sanitizeAuditValues(entry.previousValues ?? null);
    const next = sanitizeAuditValues(entry.newValues ?? null);
    const changes = entry.fieldConfig
      ? buildActivityChangeDiffs(prev, next, entry.fieldConfig)
      : [];
    const roleLabel =
      entry.actor.role === "anonymous"
        ? "Anonymous"
        : (ROLE_META[entry.actor.role]?.label ?? entry.actor.role);
    const record: ActivityLogRecord = {
      id: createId(),
      actorUserId: entry.actor.id,
      actorName: entry.actor.name,
      actorEmail: entry.actor.email,
      actorRole: entry.actor.role,
      actorRoleLabel: roleLabel,
      action: entry.action,
      module: entry.module,
      recordId: entry.recordId,
      recordDescription: entry.recordDescription,
      timestamp: new Date().toISOString(),
      previousValues: prev,
      newValues: next,
      changes,
    };
    const logs = [record, ...audit.logs].slice(0, MAX_ACTIVE_AUDIT_LOGS);
    await adapter.writeAudit({ version: Date.now(), logs });
  } catch (err) {
    console.error("[audit] Failed to record activity log:", err);
  }
}

function makeMovement(
  item: Pick<Item, "id" | "name" | "kind">,
  action: string,
  change: number,
  quantityAfter: number,
  timestamp: string,
  modifiedById: string,
  modifiedByName: string,
): Movement {
  return {
    id: createId(),
    owner_id: null,
    inventory_id: item.id,
    item_name: item.name,
    kind: item.kind,
    action,
    change,
    quantity_after: quantityAfter,
    created_at: timestamp,
    modified_by: modifiedById,
    modified_by_name: modifiedByName,
  };
}

function countActiveOwners(users: readonly StoredUserRecord[]): number {
  return users.filter((u) => u.role === "owner" && u.active).length;
}

function sanitizePermissionOverrides(raw: unknown): PermissionOverrides | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  if ("owner" in input) return null;

  const cleaned: PermissionOverrides = {};
  for (const role of ROLE_IDS) {
    if (role === "owner") continue;
    const roleVal = input[role];
    if (!roleVal || typeof roleVal !== "object" || Array.isArray(roleVal)) continue;
    const roleObj = roleVal as Record<string, unknown>;
    const roleModules: Record<string, Record<string, boolean>> = {};
    for (const mod of MODULE_KEYS) {
      const modVal = roleObj[mod];
      if (!modVal || typeof modVal !== "object" || Array.isArray(modVal)) continue;
      const flags: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(modVal as Record<string, unknown>)) {
        if (typeof v !== "boolean") continue;
        // Audit archival strictly remains Owner-only.
        if (mod === "activity_logs" && k === "archive") continue;
        flags[k] = v;
      }
      if (Object.keys(flags).length) roleModules[mod] = flags;
    }
    if (Object.keys(roleModules).length) {
      cleaned[role] = roleModules as NonNullable<PermissionOverrides[typeof role]>;
    }
  }
  return cleaned;
}

/** Handle all authenticated API routes with strict RBAC and immutable server audit logging. */
export async function handleServerApiRequest(
  request: Request,
  adapter: ServerStorageAdapter,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();
  const rbac = await adapter.readRbac();
  const auth = authenticateRequest(request, rbac);

  // ---------------------------------------------------------------------------
  // 1. Authentication & First-Time Owner Setup Routes
  // ---------------------------------------------------------------------------
  if (path === "/api/auth/session" && method === "GET") {
    return jsonResponse(200, {
      needsOwnerSetup: rbac.users.length === 0,
      user: auth ? toSafeUser(auth.user) : null,
      permissions: auth ? auth.permissions : null,
      permissionMatrix:
        auth && auth.permissions.user_management.view
          ? resolvePermissionMatrix(rbac.permissionOverrides)
          : undefined,
      permissionOverrides:
        auth && auth.permissions.user_management.view ? rbac.permissionOverrides : undefined,
    });
  }

  if (path === "/api/auth/setup-owner" && method === "POST") {
    if (rbac.users.length > 0) {
      await appendAuditLog(adapter, {
        actor: auth?.user ?? { id: "anon", name: "Anonymous", email: "unknown", role: "anonymous" },
        action: "Unauthorized",
        module: "Auth",
        recordId: "owner-setup",
        recordDescription: "Blocked duplicate Owner setup attempt.",
      });
      return jsonResponse(409, { error: "Owner account has already been configured." });
    }
    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const name = String(body["name"] ?? "").trim();
    const email = normalizeEmail(String(body["email"] ?? ""));
    const password = String(body["password"] ?? "");
    if (!name) return jsonResponse(400, { error: "Owner name is required." });
    if (!isValidEmail(email)) return jsonResponse(400, { error: "Valid email is required." });
    if (password.length < 8) {
      return jsonResponse(400, { error: "Password must be at least 8 characters long." });
    }

    const now = new Date().toISOString();
    const ownerUser: StoredUserRecord = {
      id: createId(),
      name,
      email,
      role: "owner",
      active: true,
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
    };
    rbac.users.push(ownerUser);
    const { cookieHeader } = createSessionForUser(ownerUser, rbac, request.url);
    await adapter.writeRbac({ ...rbac, version: Date.now() });

    await appendAuditLog(adapter, {
      actor: ownerUser,
      action: "Create",
      module: "User Management",
      recordId: ownerUser.id,
      recordDescription: `Initialized primary Owner account (${ownerUser.email}).`,
      newValues: { name: ownerUser.name, email: ownerUser.email, roleLabel: "Owner", active: true },
      fieldConfig: USER_FIELD_CONFIG,
    });
    await appendAuditLog(adapter, {
      actor: ownerUser,
      action: "Login",
      module: "Auth",
      recordId: ownerUser.id,
      recordDescription: `Owner ${ownerUser.name} signed in after setup.`,
    });

    return jsonResponse(
      201,
      {
        user: toSafeUser(ownerUser),
        permissions: resolveRolePermissions(ownerUser.role, rbac.permissionOverrides),
      },
      cookieHeader,
    );
  }

  if (path === "/api/auth/login" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const email = normalizeEmail(String(body["email"] ?? ""));
    const password = String(body["password"] ?? "");
    if (!email || !password) {
      return jsonResponse(400, { error: "Email and password are required." });
    }

    const found = rbac.users.find((u) => normalizeEmail(u.email) === email);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      await appendAuditLog(adapter, {
        actor: found ?? {
          id: "unknown",
          name: email || "Unknown",
          email: email || "unknown",
          role: "anonymous",
        },
        action: "Unauthorized",
        module: "Auth",
        recordId: found?.id ?? email,
        recordDescription: `Failed login attempt for ${email}.`,
      });
      return jsonResponse(401, { error: "Invalid email or password." });
    }

    if (!found.active) {
      await appendAuditLog(adapter, {
        actor: found,
        action: "Unauthorized",
        module: "Auth",
        recordId: found.id,
        recordDescription: `Blocked sign-in for deactivated employee ${found.email}.`,
      });
      return jsonResponse(403, {
        error: "Your account is deactivated. Please contact the Owner or Manager.",
      });
    }

    found.lastLoginAt = new Date().toISOString();
    const { cookieHeader } = createSessionForUser(found, rbac, request.url);
    await adapter.writeRbac({ ...rbac, version: Date.now() });
    await appendAuditLog(adapter, {
      actor: found,
      action: "Login",
      module: "Auth",
      recordId: found.id,
      recordDescription: `${found.name} (${ROLE_META[found.role].label}) signed in.`,
    });

    return jsonResponse(
      200,
      {
        user: toSafeUser(found),
        permissions: resolveRolePermissions(found.role, rbac.permissionOverrides),
      },
      cookieHeader,
    );
  }

  if (path === "/api/auth/logout" && method === "POST") {
    if (auth) {
      rbac.sessions = pruneExpiredSessions(rbac.sessions.filter((s) => s.id !== auth.session.id));
      await adapter.writeRbac({ ...rbac, version: Date.now() });
      await appendAuditLog(adapter, {
        actor: auth.user,
        action: "Logout",
        module: "Auth",
        recordId: auth.user.id,
        recordDescription: `${auth.user.name} signed out.`,
      });
    }
    return jsonResponse(200, { ok: true }, buildSessionCookieHeader(null, request.url, 0));
  }

  // Every endpoint below strictly requires a valid active session.
  if (!auth) {
    return jsonResponse(401, { error: "Authentication required." });
  }
  const { user: actor, permissions: perms } = auth;

  // ---------------------------------------------------------------------------
  // 2. Legacy Endpoint Protection (/api/showroom-store)
  // ---------------------------------------------------------------------------
  if (path === "/api/showroom-store") {
    if (method === "GET") {
      const { version, state } = await readShowroomState(adapter);
      return jsonResponse(200, {
        version,
        data: filterSnapshotByPermissions(state, perms),
      });
    }
    await appendAuditLog(adapter, {
      actor,
      action: "Unauthorized",
      module: "Auth",
      recordId: "showroom-store",
      recordDescription: `Blocked raw snapshot ${method} request from ${actor.email}.`,
    });
    return jsonResponse(403, {
      error: "Direct snapshot writes are disabled. Use authorized showroom endpoints.",
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Protected Showroom Data Reads
  // ---------------------------------------------------------------------------
  if (path === "/api/showroom/data" && method === "GET") {
    if (!perms.dashboard.view) {
      return jsonResponse(403, { error: "Access denied." });
    }
    const { state } = await readShowroomState(adapter);
    return jsonResponse(200, {
      snapshot: filterSnapshotByPermissions(state, perms),
      user: toSafeUser(actor),
      permissions: perms,
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Inventory CRUD & Stock Movements (/api/showroom/items*)
  // ---------------------------------------------------------------------------
  if (path === "/api/showroom/items" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const preKind = body["kind"] === "part" || body["kind"] === "bike" ? body["kind"] : null;
    if (preKind === "part" && !perms.parts.create) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Parts Inventory",
        recordId: "new",
        recordDescription: `Blocked unauthorized create part attempt by ${actor.email}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to add parts." });
    }
    if (preKind === "bike" && !perms.bikes.create) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Bike Inventory",
        recordId: "new",
        recordDescription: `Blocked unauthorized create bike attempt by ${actor.email}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to add bikes." });
    }
    if (!preKind && !perms.parts.create && !perms.bikes.create) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Parts Inventory",
        recordId: "new",
        recordDescription: `Blocked unauthorized create inventory attempt by ${actor.email}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to add inventory." });
    }

    let value: ReturnType<typeof itemSchema.parse>;
    try {
      value = itemSchema.parse(body);
    } catch (err) {
      return jsonResponse(400, {
        error: err instanceof Error ? err.message : "Invalid inventory payload.",
      });
    }

    const auditModule: ActivityModule =
      value.kind === "part" ? "Parts Inventory" : "Bike Inventory";

    const { state } = await readShowroomState(adapter);
    try {
      validateDuplicates(state.items, value);
    } catch (err) {
      return jsonResponse(409, {
        error: err instanceof Error ? err.message : "Duplicate inventory item.",
      });
    }

    const now = new Date().toISOString();
    const created: Item = {
      ...value,
      id: createId(),
      owner_id: null,
      created_at: now,
      updated_at: now,
      updated_by: actor.id,
      updated_by_name: actor.name,
    };
    const movement = makeMovement(
      created,
      "Added",
      created.quantity,
      created.quantity,
      now,
      actor.id,
      actor.name,
    );
    const saved = await writeShowroomState(adapter, {
      ...state,
      items: [created, ...state.items],
      movements: [movement, ...state.movements],
    });

    await appendAuditLog(adapter, {
      actor,
      action: "Create",
      module: auditModule,
      recordId: created.id,
      recordDescription: `Created ${created.kind === "part" ? "part" : "bike"} ${created.name}${created.colour ? ` (${created.colour})` : ""}.`,
      newValues: {
        name: created.name,
        model: created.model,
        colour: created.colour,
        category: created.category,
        quantity: created.quantity,
        selling_price: created.selling_price,
      },
      fieldConfig: ITEM_FIELD_CONFIG,
    });

    return jsonResponse(201, {
      item: created,
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  const itemMatch = /^\/api\/showroom\/items\/([^/]+)$/.exec(path);
  if (itemMatch) {
    const itemId = decodeURIComponent(itemMatch[1] ?? "");
    const { state } = await readShowroomState(adapter);
    const existing = state.items.find((i) => i.id === itemId);
    if (!existing) return jsonResponse(404, { error: "Inventory record not found." });
    const moduleKey = existing.kind === "part" ? "parts" : "bikes";
    const auditModule: ActivityModule =
      existing.kind === "part" ? "Parts Inventory" : "Bike Inventory";

    if (method === "PUT") {
      if (!perms[moduleKey].edit) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: auditModule,
          recordId: existing.id,
          recordDescription: `Blocked unauthorized edit attempt on ${existing.name}.`,
        });
        return jsonResponse(403, { error: `You do not have permission to edit ${moduleKey}.` });
      }
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(400, { error: "Invalid request payload." });
      let value: ReturnType<typeof itemSchema.parse>;
      try {
        value = itemSchema.parse(body);
      } catch (err) {
        return jsonResponse(400, {
          error: err instanceof Error ? err.message : "Invalid inventory payload.",
        });
      }
      if (value.kind !== existing.kind) {
        return jsonResponse(400, { error: "Cannot change item type between part and bike." });
      }
      try {
        validateDuplicates(state.items, value, existing.id);
      } catch (err) {
        return jsonResponse(409, {
          error: err instanceof Error ? err.message : "Duplicate inventory item.",
        });
      }

      const now = new Date().toISOString();
      const updated: Item = {
        ...existing,
        ...value,
        updated_at: now,
        updated_by: actor.id,
        updated_by_name: actor.name,
      };
      const diff = updated.quantity - existing.quantity;
      const actionLabel = diff > 0 ? "Stock in" : diff < 0 ? "Stock out" : "Updated";
      const movement = makeMovement(
        updated,
        actionLabel,
        diff,
        updated.quantity,
        now,
        actor.id,
        actor.name,
      );
      const saved = await writeShowroomState(adapter, {
        ...state,
        items: state.items.map((i) => (i.id === existing.id ? updated : i)),
        movements: [movement, ...state.movements],
      });

      await appendAuditLog(adapter, {
        actor,
        action: "Edit",
        module: auditModule,
        recordId: updated.id,
        recordDescription: `Updated ${updated.kind === "part" ? "part" : "bike"} ${updated.name}.`,
        previousValues: {
          name: existing.name,
          model: existing.model,
          colour: existing.colour,
          category: existing.category,
          quantity: existing.quantity,
          selling_price: existing.selling_price,
        },
        newValues: {
          name: updated.name,
          model: updated.model,
          colour: updated.colour,
          category: updated.category,
          quantity: updated.quantity,
          selling_price: updated.selling_price,
        },
        fieldConfig: ITEM_FIELD_CONFIG,
      });

      return jsonResponse(200, {
        item: updated,
        snapshot: filterSnapshotByPermissions(saved, perms),
      });
    }

    if (method === "DELETE") {
      if (!perms[moduleKey].delete) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: auditModule,
          recordId: existing.id,
          recordDescription: `Blocked unauthorized delete attempt on ${existing.name}.`,
        });
        return jsonResponse(403, { error: `You do not have permission to delete ${moduleKey}.` });
      }
      const now = new Date().toISOString();
      const movement = makeMovement(
        existing,
        "Deleted",
        -existing.quantity,
        0,
        now,
        actor.id,
        actor.name,
      );
      const saved = await writeShowroomState(adapter, {
        ...state,
        items: state.items.filter((i) => i.id !== existing.id),
        movements: [movement, ...state.movements],
      });

      await appendAuditLog(adapter, {
        actor,
        action: "Delete",
        module: auditModule,
        recordId: existing.id,
        recordDescription: `Deleted ${existing.kind === "part" ? "part" : "bike"} ${existing.name}.`,
        previousValues: {
          name: existing.name,
          model: existing.model,
          colour: existing.colour,
          quantity: existing.quantity,
          selling_price: existing.selling_price,
        },
        fieldConfig: ITEM_FIELD_CONFIG,
      });

      return jsonResponse(200, {
        snapshot: filterSnapshotByPermissions(saved, perms),
      });
    }
  }

  const movementMatch = /^\/api\/showroom\/items\/([^/]+)\/movement$/.exec(path);
  if (movementMatch && method === "POST") {
    const itemId = decodeURIComponent(movementMatch[1] ?? "");
    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const delta = Number(body["delta"]);
    const expectedQuantity =
      body["expectedQuantity"] !== undefined ? Number(body["expectedQuantity"]) : undefined;
    const metaRaw = (body["meta"] ?? {}) as Record<string, unknown>;
    const isSaleRequest = Boolean(metaRaw["isSale"]);

    const { state } = await readShowroomState(adapter);
    const existing = state.items.find((i) => i.id === itemId);
    if (!existing) return jsonResponse(404, { error: "Inventory record not found." });

    const isBikeSale = existing.kind === "bike" && delta < 0;
    const auditModule: ActivityModule =
      isSaleRequest || isBikeSale
        ? "Sales"
        : existing.kind === "part"
          ? "Parts Inventory"
          : "Bike Inventory";

    const hasPerm =
      existing.kind === "part"
        ? perms.parts.edit
        : isSaleRequest
          ? perms.sales.create && perms.bikes.edit
          : isBikeSale
            ? perms.bikes.edit && perms.sales.create
            : perms.bikes.edit;

    if (!hasPerm) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: auditModule,
        recordId: existing.id,
        recordDescription: `Blocked unauthorized stock movement (${delta}) on ${existing.name}.`,
      });
      return jsonResponse(403, {
        error: "You do not have permission to perform this stock action.",
      });
    }

    if (!Number.isInteger(delta) || delta === 0) {
      return jsonResponse(400, { error: "Movement quantity delta must be a non-zero integer." });
    }
    if (expectedQuantity !== undefined && existing.quantity !== expectedQuantity) {
      return jsonResponse(409, { error: "Stock changed elsewhere. Please try again." });
    }
    const nextQty = existing.quantity + delta;
    if (nextQty < 0) return jsonResponse(400, { error: "Quantity cannot go below zero." });

    let actorDisplayName = actor.name;
    let timestamp: string;
    try {
      if (typeof metaRaw["addedBy"] === "string" && metaRaw["addedBy"].trim()) {
        actorDisplayName = validateAddedBy(metaRaw["addedBy"]);
      }
      timestamp = resolveMovementTimestamp(
        typeof metaRaw["date"] === "string" ? metaRaw["date"] : undefined,
      );
    } catch (err) {
      return jsonResponse(400, {
        error: err instanceof Error ? err.message : "Invalid movement metadata.",
      });
    }

    const detailsInput = metaRaw["details"] as Partial<BikeSaleDetails> | undefined;
    if (isSaleRequest && detailsInput) {
      try {
        const draftCheck: SaleDetailsDraft = {
          customerName: String(detailsInput.customerName ?? ""),
          customerPhone: String(detailsInput.customerPhone ?? ""),
          customerAddress: String(detailsInput.customerAddress ?? ""),
          chassisNumber: String(detailsInput.chassisNumber ?? ""),
          engineNumber: String(detailsInput.engineNumber ?? ""),
          salePrice: detailsInput.salePrice !== undefined ? String(detailsInput.salePrice) : "",
          paidByCustomer:
            detailsInput.paidByCustomer !== undefined ? String(detailsInput.paidByCustomer) : "",
          invoiceNumber: String(detailsInput.invoiceNumber ?? ""),
          notes: String(detailsInput.notes ?? ""),
        };
        validateRequiredSaleDetails(draftCheck);
      } catch (err) {
        return jsonResponse(400, {
          error: err instanceof Error ? err.message : "Missing required sale details.",
        });
      }
    }

    const action =
      typeof metaRaw["action"] === "string" && metaRaw["action"].trim()
        ? metaRaw["action"].trim()
        : delta > 0
          ? "Stock in"
          : "Stock out";

    const updatedItem: Item = {
      ...existing,
      quantity: nextQty,
      updated_at: new Date().toISOString(),
      updated_by: actor.id,
      updated_by_name: actor.name,
    };
    const movement = makeMovement(
      updatedItem,
      action,
      delta,
      nextQty,
      timestamp,
      actor.id,
      actorDisplayName,
    );
    const nextDetails = { ...state.saleDetails };
    if (detailsInput) {
      nextDetails[movement.id] = normalizeSaleDetails(detailsInput);
    }

    const saved = await writeShowroomState(adapter, {
      ...state,
      items: state.items.map((i) => (i.id === existing.id ? updatedItem : i)),
      movements: [movement, ...state.movements],
      saleDetails: nextDetails,
    });

    await appendAuditLog(adapter, {
      actor,
      action: isSaleRequest ? "Create" : "Edit",
      module: auditModule,
      recordId: isSaleRequest ? movement.id : existing.id,
      recordDescription: isSaleRequest
        ? `Recorded sale of ${Math.abs(delta)}x ${existing.name} (${actorDisplayName}).`
        : `Updated ${existing.kind === "part" ? "part" : "bike"} stock for ${existing.name}.`,
      previousValues: {
        quantity: existing.quantity,
      },
      newValues: {
        quantity: nextQty,
        ...(detailsInput
          ? { soldBy: actorDisplayName, ...normalizeSaleDetails(detailsInput) }
          : {}),
      },
      fieldConfig: {
        ...ITEM_FIELD_CONFIG,
        ...SALE_FIELD_CONFIG,
      },
    });

    return jsonResponse(200, {
      movement,
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Sales Details & Financer Financial Updates (/api/showroom/sales/*)
  // ---------------------------------------------------------------------------
  const saleDetailsMatch = /^\/api\/showroom\/sales\/([^/]+)\/details$/.exec(path);
  if (saleDetailsMatch && method === "PATCH") {
    const movementId = decodeURIComponent(saleDetailsMatch[1] ?? "");
    const { state } = await readShowroomState(adapter);
    const movement = state.movements.find(
      (m) => m.id === movementId && m.kind === "bike" && m.action === "Stock out" && m.change < 0,
    );
    if (!movement) return jsonResponse(404, { error: "Bike sale record not found." });

    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const rawDetails = (
      body["details"] && typeof body["details"] === "object" && !Array.isArray(body["details"])
        ? body["details"]
        : body
    ) as Record<string, unknown>;
    const rawSoldBy =
      typeof body["soldBy"] === "string"
        ? body["soldBy"]
        : typeof rawDetails["soldBy"] === "string"
          ? rawDetails["soldBy"]
          : undefined;

    const currentSale = extractSales([movement], state.items, state.saleDetails)[0]!;
    const existingDetail = state.saleDetails[movementId];

    if (!perms.sales.edit && !perms.sales.financial_write) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Sales",
        recordId: movementId,
        recordDescription: `Blocked unauthorized sale edit attempt on ${movement.item_name}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to modify sales records." });
    }

    if (!perms.sales.edit && perms.sales.financial_write) {
      // Financer strict server validation: disallow modifying customer/bike identification fields.
      if (hasDisallowedFinancerSaleFields(rawDetails, currentSale)) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "Sales",
          recordId: movementId,
          recordDescription: `Financer ${actor.email} attempted to modify restricted non-financial sale fields.`,
        });
        return jsonResponse(403, {
          error: "Financer role can only update Sale Price, Paid by Customer, Sold By, and Notes.",
        });
      }
    }

    let nextSoldBy = movement.modified_by_name ?? "Not recorded";
    if (rawSoldBy !== undefined && rawSoldBy.trim()) {
      try {
        nextSoldBy = validateAddedBy(rawSoldBy);
      } catch (err) {
        return jsonResponse(400, {
          error: err instanceof Error ? err.message : "Invalid Sold by option.",
        });
      }
    }

    const basePrevDetail: BikeSaleDetails = normalizeSaleDetails(existingDetail ?? currentSale);
    const mergedDetails: BikeSaleDetails = perms.sales.edit
      ? normalizeSaleDetails({
          ...basePrevDetail,
          ...(rawDetails as Partial<BikeSaleDetails>),
        })
      : normalizeSaleDetails({
          ...basePrevDetail,
          ...(rawDetails["salePrice"] !== undefined
            ? { salePrice: Number(rawDetails["salePrice"]) }
            : {}),
          ...(rawDetails["paidByCustomer"] !== undefined
            ? { paidByCustomer: Number(rawDetails["paidByCustomer"]) }
            : {}),
          ...(rawDetails["notes"] !== undefined ? { notes: String(rawDetails["notes"]) } : {}),
        });

    const nextMovements = state.movements.map((m) =>
      m.id === movementId ? { ...m, modified_by: actor.id, modified_by_name: nextSoldBy } : m,
    );
    const nextSaleDetails = { ...state.saleDetails, [movementId]: mergedDetails };
    const saved = await writeShowroomState(adapter, {
      ...state,
      movements: nextMovements,
      saleDetails: nextSaleDetails,
    });

    await appendAuditLog(adapter, {
      actor,
      action: "Edit",
      module: "Sales",
      recordId: movementId,
      recordDescription: `Updated ${perms.sales.edit ? "sale details" : "financing details"} for ${movement.item_name}.`,
      previousValues: {
        soldBy: movement.modified_by_name ?? "Not recorded",
        ...basePrevDetail,
      },
      newValues: {
        soldBy: nextSoldBy,
        ...mergedDetails,
      },
      fieldConfig: SALE_FIELD_CONFIG,
    });

    return jsonResponse(200, {
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  const saleMatch = /^\/api\/showroom\/sales\/([^/]+)$/.exec(path);
  if (saleMatch && method === "DELETE") {
    const movementId = decodeURIComponent(saleMatch[1] ?? "");
    const { state } = await readShowroomState(adapter);
    const movement = state.movements.find(
      (m) => m.id === movementId && m.kind === "bike" && m.action === "Stock out" && m.change < 0,
    );
    if (!movement) return jsonResponse(404, { error: "Bike sale record not found." });

    if (!perms.sales.delete) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Sales",
        recordId: movementId,
        recordDescription: `Blocked unauthorized sale delete attempt on ${movement.item_name}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to delete sales records." });
    }

    const prevDetail = state.saleDetails[movementId];
    const nextSaleDetails = { ...state.saleDetails };
    delete nextSaleDetails[movementId];
    const saved = await writeShowroomState(adapter, {
      ...state,
      movements: state.movements.filter((m) => m.id !== movementId),
      saleDetails: nextSaleDetails,
    });

    await appendAuditLog(adapter, {
      actor,
      action: "Delete",
      module: "Sales",
      recordId: movementId,
      recordDescription: `Deleted bike sale record for ${movement.item_name}.`,
      previousValues: {
        soldBy: movement.modified_by_name ?? "Not recorded",
        ...(prevDetail ?? {}),
      },
      fieldConfig: SALE_FIELD_CONFIG,
    });

    return jsonResponse(200, {
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Bookings CRUD (/api/showroom/bookings*)
  // ---------------------------------------------------------------------------
  if (path === "/api/showroom/bookings" && method === "POST") {
    if (!perms.bookings.create) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Bookings",
        recordId: "new",
        recordDescription: `Blocked unauthorized booking creation attempt by ${actor.email}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to create bookings." });
    }

    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const input = body as unknown as BookingInput;
    let normalized: ReturnType<typeof normalizeBookingInput>;
    try {
      normalized = normalizeBookingInput(input);
    } catch (err) {
      return jsonResponse(400, {
        error: err instanceof Error ? err.message : "Invalid booking details.",
      });
    }

    const { state } = await readShowroomState(adapter);
    const availability = checkBookingBikeAvailability(state.items, normalized);
    if (!availability.available && !input.allowOutOfStock) {
      return jsonResponse(409, {
        error: formatBookingUnavailableMessage(
          normalized.bikeModel,
          normalized.colour,
          availability,
        ),
      });
    }

    const now = new Date().toISOString();
    let nextItems = state.items;
    let nextMovements = state.movements;
    const matchedBike = availability.matchedBike;
    if (matchedBike) {
      const updatedBike: Item = {
        ...matchedBike,
        quantity: matchedBike.quantity - 1,
        updated_at: now,
        updated_by: actor.id,
        updated_by_name: actor.name,
      };
      nextItems = state.items.map((i) => (i.id === matchedBike.id ? updatedBike : i));
      nextMovements = [
        makeMovement(
          updatedBike,
          "Booked",
          -1,
          updatedBike.quantity,
          now,
          actor.id,
          normalized.customerName,
        ),
        ...state.movements,
      ];
    }

    const delivered = Boolean(input.delivered);
    const record: BookingRecord = {
      id: createId(),
      ...normalized,
      delivered,
      deliveredAt: delivered ? now : null,
      inventoryId: matchedBike?.id ?? null,
      stockDeducted: Boolean(matchedBike),
      createdAt: now,
    };

    const saved = await writeShowroomState(adapter, {
      ...state,
      items: nextItems,
      movements: nextMovements,
      bookings: [record, ...state.bookings],
    });

    await appendAuditLog(adapter, {
      actor,
      action: "Create",
      module: "Bookings",
      recordId: record.id,
      recordDescription: `Created booking for ${record.customerName} (${record.bikeModel} · ${record.colour}).`,
      newValues: {
        customerName: record.customerName,
        bikeModel: record.bikeModel,
        colour: record.colour,
        deliveryDate: record.deliveryDate,
        soldBy: record.soldBy,
        advancePayment: record.advancePayment,
        chassisNumber: record.chassisNumber,
        delivered: record.delivered,
      },
      fieldConfig: BOOKING_FIELD_CONFIG,
    });

    return jsonResponse(201, {
      booking: record,
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  const bookingDeliveredMatch = /^\/api\/showroom\/bookings\/([^/]+)\/delivered$/.exec(path);
  if (bookingDeliveredMatch && method === "PATCH") {
    const bookingId = decodeURIComponent(bookingDeliveredMatch[1] ?? "");
    const { state } = await readShowroomState(adapter);
    const existing = state.bookings.find((b) => b.id === bookingId);
    if (!existing) return jsonResponse(404, { error: "Booking not found." });

    if (!perms.bookings.edit) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Bookings",
        recordId: bookingId,
        recordDescription: `Blocked unauthorized delivery status change on booking for ${existing.customerName}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to update bookings." });
    }

    const body = await readJsonBody(request);
    if (!body || typeof body["delivered"] !== "boolean") {
      return jsonResponse(400, { error: "Invalid delivered status payload." });
    }
    const delivered = body["delivered"];
    const now = new Date().toISOString();
    const updated: BookingRecord = {
      ...existing,
      delivered,
      deliveredAt: delivered ? (existing.deliveredAt ?? now) : null,
    };

    const saved = await writeShowroomState(adapter, {
      ...state,
      bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
    });

    await appendAuditLog(adapter, {
      actor,
      action: "Edit",
      module: "Bookings",
      recordId: bookingId,
      recordDescription: `Marked booking for ${existing.customerName} as ${delivered ? "Delivered" : "Pending"}.`,
      previousValues: { delivered: existing.delivered },
      newValues: { delivered: updated.delivered },
      fieldConfig: BOOKING_FIELD_CONFIG,
    });

    return jsonResponse(200, {
      booking: updated,
      snapshot: filterSnapshotByPermissions(saved, perms),
    });
  }

  const bookingMatch = /^\/api\/showroom\/bookings\/([^/]+)$/.exec(path);
  if (bookingMatch) {
    const bookingId = decodeURIComponent(bookingMatch[1] ?? "");
    const { state } = await readShowroomState(adapter);
    const existing = state.bookings.find((b) => b.id === bookingId);
    if (!existing) return jsonResponse(404, { error: "Booking not found." });

    if (method === "PUT") {
      if (!perms.bookings.edit) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "Bookings",
          recordId: bookingId,
          recordDescription: `Blocked unauthorized booking edit on ${existing.customerName}.`,
        });
        return jsonResponse(403, { error: "You do not have permission to edit bookings." });
      }
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(400, { error: "Invalid request payload." });
      const input = body as unknown as BookingInput;
      let normalized: ReturnType<typeof normalizeBookingInput>;
      try {
        normalized = normalizeBookingInput(input, new Date(), existing.deliveryDate);
      } catch (err) {
        return jsonResponse(400, {
          error: err instanceof Error ? err.message : "Invalid booking details.",
        });
      }
      const now = new Date().toISOString();
      const delivered = input.delivered ?? existing.delivered;
      const updated: BookingRecord = {
        ...existing,
        ...normalized,
        delivered,
        deliveredAt: delivered ? (existing.deliveredAt ?? now) : null,
      };
      const saved = await writeShowroomState(adapter, {
        ...state,
        bookings: state.bookings.map((b) => (b.id === bookingId ? updated : b)),
      });

      await appendAuditLog(adapter, {
        actor,
        action: "Edit",
        module: "Bookings",
        recordId: bookingId,
        recordDescription: `Updated booking for ${updated.customerName}.`,
        previousValues: {
          customerName: existing.customerName,
          bikeModel: existing.bikeModel,
          colour: existing.colour,
          deliveryDate: existing.deliveryDate,
          soldBy: existing.soldBy,
          advancePayment: existing.advancePayment,
          chassisNumber: existing.chassisNumber,
          delivered: existing.delivered,
        },
        newValues: {
          customerName: updated.customerName,
          bikeModel: updated.bikeModel,
          colour: updated.colour,
          deliveryDate: updated.deliveryDate,
          soldBy: updated.soldBy,
          advancePayment: updated.advancePayment,
          chassisNumber: updated.chassisNumber,
          delivered: updated.delivered,
        },
        fieldConfig: BOOKING_FIELD_CONFIG,
      });

      return jsonResponse(200, {
        booking: updated,
        snapshot: filterSnapshotByPermissions(saved, perms),
      });
    }

    if (method === "DELETE") {
      if (!perms.bookings.delete) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "Bookings",
          recordId: bookingId,
          recordDescription: `Blocked unauthorized booking delete on ${existing.customerName}.`,
        });
        return jsonResponse(403, { error: "You do not have permission to delete bookings." });
      }
      const saved = await writeShowroomState(adapter, {
        ...state,
        bookings: state.bookings.filter((b) => b.id !== bookingId),
      });

      await appendAuditLog(adapter, {
        actor,
        action: "Delete",
        module: "Bookings",
        recordId: bookingId,
        recordDescription: `Deleted booking for ${existing.customerName} (${existing.bikeModel}).`,
        previousValues: {
          customerName: existing.customerName,
          bikeModel: existing.bikeModel,
          colour: existing.colour,
          deliveryDate: existing.deliveryDate,
          advancePayment: existing.advancePayment,
        },
        fieldConfig: BOOKING_FIELD_CONFIG,
      });

      return jsonResponse(200, {
        snapshot: filterSnapshotByPermissions(saved, perms),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. User Management & Role Permissions (/api/users*, /api/rbac/permissions)
  // ---------------------------------------------------------------------------
  if (path === "/api/users" && method === "GET") {
    if (!perms.user_management.view) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "User Management",
        recordId: "list",
        recordDescription: `Blocked unauthorized employee list request by ${actor.email}.`,
      });
      return jsonResponse(403, { error: "You do not have permission to view employees." });
    }
    return jsonResponse(200, {
      users: rbac.users.map(toSafeUser),
      permissionMatrix: resolvePermissionMatrix(rbac.permissionOverrides),
      permissionOverrides: rbac.permissionOverrides,
    });
  }

  if (path === "/api/users" && method === "POST") {
    const body = await readJsonBody(request);
    if (!body) return jsonResponse(400, { error: "Invalid request payload." });
    const name = String(body["name"] ?? "").trim();
    const email = normalizeEmail(String(body["email"] ?? ""));
    const password = String(body["password"] ?? "");
    const rawRole = body["role"];
    if (!name) return jsonResponse(400, { error: "Employee name is required." });
    if (!isValidEmail(email)) return jsonResponse(400, { error: "Valid email is required." });
    if (password.length < 8) {
      return jsonResponse(400, { error: "Initial password must be at least 8 characters." });
    }
    if (!isRoleId(rawRole)) return jsonResponse(400, { error: "Invalid employee role." });

    const authz = canManageTargetUser(
      actor,
      perms,
      { id: "new", role: rawRole },
      "create",
      rawRole,
    );
    if (!authz.allowed) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "User Management",
        recordId: email,
        recordDescription: `Blocked unauthorized user creation (${rawRole}) by ${actor.email}.`,
      });
      return jsonResponse(403, { error: authz.reason ?? "Forbidden." });
    }

    if (rbac.users.some((u) => normalizeEmail(u.email) === email)) {
      return jsonResponse(409, { error: "An employee with this email already exists." });
    }

    const now = new Date().toISOString();
    const created: StoredUserRecord = {
      id: createId(),
      name,
      email,
      role: rawRole,
      active: body["active"] === undefined ? true : Boolean(body["active"]),
      passwordHash: hashPassword(password),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    rbac.users.push(created);
    await adapter.writeRbac({ ...rbac, version: Date.now() });

    await appendAuditLog(adapter, {
      actor,
      action: "Create",
      module: "User Management",
      recordId: created.id,
      recordDescription: `Created employee account ${created.name} (${ROLE_META[created.role].label}).`,
      newValues: {
        name: created.name,
        email: created.email,
        roleLabel: ROLE_META[created.role].label,
        active: created.active,
      },
      fieldConfig: USER_FIELD_CONFIG,
    });

    return jsonResponse(201, { user: toSafeUser(created) });
  }

  const resetPwdMatch = /^\/api\/users\/([^/]+)\/reset-password$/.exec(path);
  if (resetPwdMatch && method === "POST") {
    const targetId = decodeURIComponent(resetPwdMatch[1] ?? "");
    const target = rbac.users.find((u) => u.id === targetId);
    if (!target) return jsonResponse(404, { error: "Employee account not found." });

    const authz = canManageTargetUser(actor, perms, target, "reset_password");
    if (!authz.allowed) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "User Management",
        recordId: target.id,
        recordDescription: `Blocked unauthorized password reset for ${target.email} by ${actor.email}.`,
      });
      return jsonResponse(403, { error: authz.reason ?? "Forbidden." });
    }

    const body = await readJsonBody(request);
    const password = String(body?.["password"] ?? "");
    if (password.length < 8) {
      return jsonResponse(400, { error: "New password must be at least 8 characters." });
    }

    target.passwordHash = hashPassword(password);
    target.updatedAt = new Date().toISOString();
    if (target.id !== actor.id) {
      rbac.sessions = rbac.sessions.filter((s) => s.userId !== target.id);
    }
    await adapter.writeRbac({ ...rbac, version: Date.now() });

    await appendAuditLog(adapter, {
      actor,
      action: "Edit",
      module: "User Management",
      recordId: target.id,
      recordDescription: `Reset password for ${target.name} (${target.email}).`,
      previousValues: { passwordStatus: "Previous credentials" },
      newValues: { passwordStatus: "Password reset" },
      fieldConfig: USER_FIELD_CONFIG,
    });

    return jsonResponse(200, { user: toSafeUser(target) });
  }

  const userMatch = /^\/api\/users\/([^/]+)$/.exec(path);
  if (userMatch) {
    const targetId = decodeURIComponent(userMatch[1] ?? "");
    const target = rbac.users.find((u) => u.id === targetId);
    if (!target) return jsonResponse(404, { error: "Employee account not found." });

    if (method === "PATCH") {
      const body = await readJsonBody(request);
      if (!body) return jsonResponse(400, { error: "Invalid request payload." });
      const nextRoleRaw = body["role"];
      const nextRole: RoleId =
        nextRoleRaw !== undefined && isRoleId(nextRoleRaw) ? nextRoleRaw : target.role;
      if (nextRoleRaw !== undefined && !isRoleId(nextRoleRaw)) {
        return jsonResponse(400, { error: "Invalid employee role." });
      }

      const authz = canManageTargetUser(actor, perms, target, "edit", nextRole);
      if (!authz.allowed) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "User Management",
          recordId: target.id,
          recordDescription: `Blocked unauthorized employee update on ${target.email} by ${actor.email}.`,
        });
        return jsonResponse(403, { error: authz.reason ?? "Forbidden." });
      }

      const nextName = body["name"] !== undefined ? String(body["name"]).trim() : target.name;
      const nextEmail =
        body["email"] !== undefined ? normalizeEmail(String(body["email"])) : target.email;
      const nextActive = body["active"] !== undefined ? Boolean(body["active"]) : target.active;
      if (!nextName) return jsonResponse(400, { error: "Employee name is required." });
      if (!isValidEmail(nextEmail)) return jsonResponse(400, { error: "Valid email is required." });

      if (rbac.users.some((u) => u.id !== target.id && normalizeEmail(u.email) === nextEmail)) {
        return jsonResponse(409, { error: "Another employee already uses this email." });
      }

      const willRemainActiveOwner = nextRole === "owner" && nextActive;
      if (target.role === "owner" && target.active && !willRemainActiveOwner) {
        if (countActiveOwners(rbac.users) <= 1) {
          return jsonResponse(400, {
            error: "Cannot deactivate or demote the last active Owner account.",
          });
        }
      }

      const prevSnapshot = {
        name: target.name,
        email: target.email,
        roleLabel: ROLE_META[target.role].label,
        active: target.active,
      };

      const roleChanged = nextRole !== target.role;
      target.name = nextName;
      target.email = nextEmail;
      target.role = nextRole;
      target.active = nextActive;
      target.updatedAt = new Date().toISOString();

      if (!nextActive || roleChanged) {
        rbac.sessions = rbac.sessions.filter((s) => s.userId !== target.id);
      }
      await adapter.writeRbac({ ...rbac, version: Date.now() });

      await appendAuditLog(adapter, {
        actor,
        action: "Edit",
        module: "User Management",
        recordId: target.id,
        recordDescription: `Updated employee ${target.name} (${target.email}).`,
        previousValues: prevSnapshot,
        newValues: {
          name: target.name,
          email: target.email,
          roleLabel: ROLE_META[target.role].label,
          active: target.active,
        },
        fieldConfig: USER_FIELD_CONFIG,
      });

      return jsonResponse(200, { user: toSafeUser(target) });
    }

    if (method === "DELETE") {
      const authz = canManageTargetUser(actor, perms, target, "delete");
      if (!authz.allowed) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "User Management",
          recordId: target.id,
          recordDescription: `Blocked unauthorized account deletion on ${target.email} by ${actor.email}.`,
        });
        return jsonResponse(403, { error: authz.reason ?? "Forbidden." });
      }
      if (target.role === "owner" && target.active && countActiveOwners(rbac.users) <= 1) {
        return jsonResponse(400, { error: "Cannot delete the last active Owner account." });
      }

      rbac.users = rbac.users.filter((u) => u.id !== target.id);
      rbac.sessions = rbac.sessions.filter((s) => s.userId !== target.id);
      await adapter.writeRbac({ ...rbac, version: Date.now() });

      await appendAuditLog(adapter, {
        actor,
        action: "Delete",
        module: "User Management",
        recordId: target.id,
        recordDescription: `Deleted employee account ${target.name} (${target.email}).`,
        previousValues: {
          name: target.name,
          email: target.email,
          roleLabel: ROLE_META[target.role].label,
          active: target.active,
        },
        fieldConfig: USER_FIELD_CONFIG,
      });

      return jsonResponse(200, { ok: true });
    }
  }

  if (path === "/api/rbac/permissions") {
    if (method === "GET") {
      return jsonResponse(200, {
        matrix: resolvePermissionMatrix(rbac.permissionOverrides),
        overrides: rbac.permissionOverrides,
      });
    }
    if (method === "PUT") {
      if (actor.role !== "owner" && !perms.user_management.manage_permissions) {
        await appendAuditLog(adapter, {
          actor,
          action: "Unauthorized",
          module: "Permissions",
          recordId: "matrix",
          recordDescription: `Blocked unauthorized permission matrix change by ${actor.email}.`,
        });
        return jsonResponse(403, {
          error: "Only the Owner can modify role permission configurations.",
        });
      }
      const body = await readJsonBody(request);
      const nextOverrides = sanitizePermissionOverrides(body?.["overrides"] ?? body);
      if (!nextOverrides) {
        return jsonResponse(400, {
          error: "Invalid permission matrix payload (Owner permissions cannot be modified).",
        });
      }

      const prevOverrides = rbac.permissionOverrides;
      rbac.permissionOverrides = nextOverrides;
      await adapter.writeRbac({ ...rbac, version: Date.now() });

      await appendAuditLog(adapter, {
        actor,
        action: "Edit",
        module: "Permissions",
        recordId: "permission-matrix",
        recordDescription: `Updated role permission overrides.`,
        previousValues: { overrides: JSON.stringify(prevOverrides) },
        newValues: { overrides: JSON.stringify(nextOverrides) },
        fieldConfig: { overrides: { label: "Role Permissions Config" } },
      });

      return jsonResponse(200, {
        matrix: resolvePermissionMatrix(rbac.permissionOverrides),
        overrides: rbac.permissionOverrides,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Immutable Activity Logs & Audit Trail (/api/activity-logs*)
  // ---------------------------------------------------------------------------
  if (path === "/api/activity-logs" && method === "GET") {
    if (!perms.activity_logs.view) {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Activity Logs",
        recordId: "logs",
        recordDescription: `Blocked unauthorized Activity Logs access by ${actor.email}.`,
      });
      return jsonResponse(403, {
        error: "Activity Logs are accessible only to the Owner and authorized Manager.",
      });
    }
    const audit = await adapter.readAudit();
    return jsonResponse(200, { logs: audit.logs });
  }

  if (path === "/api/activity-logs/archive" && method === "POST") {
    if (actor.role !== "owner") {
      await appendAuditLog(adapter, {
        actor,
        action: "Unauthorized",
        module: "Activity Logs",
        recordId: "archive",
        recordDescription: `Blocked non-Owner archive attempt by ${actor.email}.`,
      });
      return jsonResponse(403, {
        error: "Only the Owner can run Activity Log archival retention.",
      });
    }
    const body = await readJsonBody(request);
    const days = Math.max(1, Math.min(3650, Math.round(Number(body?.["olderThanDays"] ?? 90))));
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const audit = await adapter.readAudit();
    const keep: ActivityLogRecord[] = [];
    const moved: ActivityLogRecord[] = [];
    for (const log of audit.logs) {
      const ts = new Date(log.timestamp).getTime();
      if (Number.isFinite(ts) && ts < cutoffMs) moved.push(log);
      else keep.push(log);
    }

    if (moved.length > 0) {
      const existingArchive = await adapter.readAuditArchive();
      await adapter.writeAuditArchive({
        version: Date.now(),
        logs: [...moved, ...existingArchive.logs],
      });
      await adapter.writeAudit({ version: Date.now(), logs: keep });
    }
    await appendAuditLog(adapter, {
      actor,
      action: "Edit",
      module: "Activity Logs",
      recordId: "retention-archive",
      recordDescription: `Archived ${moved.length} logs older than ${days} days.`,
      previousValues: { activeCount: audit.logs.length },
      newValues: { activeCount: keep.length },
      fieldConfig: { activeCount: { label: "Active Audit Records" } },
    });

    const refreshed = await adapter.readAudit();
    return jsonResponse(200, { archivedCount: moved.length, logs: refreshed.logs });
  }

  if (path.startsWith("/api/activity-logs") && ["PUT", "PATCH", "DELETE"].includes(method)) {
    await appendAuditLog(adapter, {
      actor,
      action: "Unauthorized",
      module: "Activity Logs",
      recordId: "immutable",
      recordDescription: `Blocked ${method} tamper attempt on immutable Activity Logs by ${actor.email}.`,
    });
    return jsonResponse(403, {
      error: "Activity logs are immutable and cannot be edited or deleted.",
    });
  }

  return jsonResponse(404, { error: "API route not found." });
}
