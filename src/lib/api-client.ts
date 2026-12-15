import type { ActivityLogRecord } from "./activity-logs";
import type { AuthSessionResponse, EmployeeUser, ShowroomBootstrapSnapshot } from "./auth-types";
import type { BikeSaleDetails, MovementMeta } from "./bike-movement";
import type { BookingInput, BookingRecord } from "./bookings";
import type { Item, Movement } from "./inventory";
import type { InventoryInput } from "./local-inventory";
import type { PermissionMatrix, PermissionOverrides, PermissionSet, RoleId } from "./rbac";

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  let payload: unknown = null;
  try {
    payload = (await response.json()) as unknown;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const msg =
      payload &&
      typeof payload === "object" &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Request failed (${response.status})`;
    throw new Error(msg);
  }
  return payload as T;
}

export function fetchAuthSession(): Promise<AuthSessionResponse> {
  return apiRequest<AuthSessionResponse>("/api/auth/session");
}

export function setupInitialOwnerApi(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: EmployeeUser; permissions: PermissionSet }> {
  return apiRequest("/api/auth/setup-owner", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function loginEmployeeApi(input: {
  email: string;
  password: string;
}): Promise<{ user: EmployeeUser; permissions: PermissionSet }> {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logoutEmployeeApi(): Promise<{ ok: boolean }> {
  return apiRequest("/api/auth/logout", { method: "POST" });
}

export function fetchShowroomDataApi(): Promise<{
  snapshot: ShowroomBootstrapSnapshot;
  user: EmployeeUser;
  permissions: PermissionSet;
}> {
  return apiRequest("/api/showroom/data");
}

export function createInventoryItemApi(value: InventoryInput): Promise<{
  item: Item;
  snapshot: ShowroomBootstrapSnapshot;
}> {
  return apiRequest("/api/showroom/items", {
    method: "POST",
    body: JSON.stringify(value),
  });
}

export function updateInventoryItemApi(
  id: string,
  value: InventoryInput,
): Promise<{ item: Item; snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/items/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(value),
  });
}

export function deleteInventoryItemApi(
  id: string,
): Promise<{ snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/items/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function recordStockMovementApi(
  id: string,
  expectedQuantity: number,
  delta: number,
  meta?: MovementMeta & { isSale?: boolean },
): Promise<{ movement: Movement; snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/items/${encodeURIComponent(id)}/movement`, {
    method: "POST",
    body: JSON.stringify({ expectedQuantity, delta, meta }),
  });
}

export function updateSaleDetailsApi(
  movementId: string,
  details: Partial<BikeSaleDetails>,
  soldBy?: string,
): Promise<{ snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/sales/${encodeURIComponent(movementId)}/details`, {
    method: "PATCH",
    body: JSON.stringify({ details, ...(soldBy ? { soldBy } : {}) }),
  });
}

export function deleteSaleApi(
  movementId: string,
): Promise<{ snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/sales/${encodeURIComponent(movementId)}`, {
    method: "DELETE",
  });
}

export function createBookingApi(
  input: BookingInput,
): Promise<{ booking: BookingRecord; snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest("/api/showroom/bookings", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateBookingApi(
  id: string,
  input: BookingInput,
): Promise<{ booking: BookingRecord; snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/bookings/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function toggleBookingDeliveredApi(
  id: string,
  delivered: boolean,
): Promise<{ booking: BookingRecord; snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/bookings/${encodeURIComponent(id)}/delivered`, {
    method: "PATCH",
    body: JSON.stringify({ delivered }),
  });
}

export function deleteBookingApi(id: string): Promise<{ snapshot: ShowroomBootstrapSnapshot }> {
  return apiRequest(`/api/showroom/bookings/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function fetchUsersApi(): Promise<{
  users: EmployeeUser[];
  permissionMatrix: PermissionMatrix;
  permissionOverrides: PermissionOverrides;
}> {
  return apiRequest("/api/users");
}

export function createUserApi(input: {
  name: string;
  email: string;
  password: string;
  role: RoleId;
  active?: boolean;
}): Promise<{ user: EmployeeUser }> {
  return apiRequest("/api/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateUserApi(
  id: string,
  patch: { name?: string; email?: string; role?: RoleId; active?: boolean },
): Promise<{ user: EmployeeUser }> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function resetUserPasswordApi(
  id: string,
  password: string,
): Promise<{ user: EmployeeUser }> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export function deleteUserApi(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function updatePermissionOverridesApi(overrides: PermissionOverrides): Promise<{
  matrix: PermissionMatrix;
  overrides: PermissionOverrides;
}> {
  return apiRequest("/api/rbac/permissions", {
    method: "PUT",
    body: JSON.stringify({ overrides }),
  });
}

export function fetchActivityLogsApi(): Promise<{ logs: ActivityLogRecord[] }> {
  return apiRequest("/api/activity-logs");
}

export function archiveActivityLogsApi(olderThanDays: number): Promise<{
  archivedCount: number;
  logs: ActivityLogRecord[];
}> {
  return apiRequest("/api/activity-logs/archive", {
    method: "POST",
    body: JSON.stringify({ olderThanDays }),
  });
}
