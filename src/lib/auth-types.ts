import type { SaleDetailsMap } from "./bike-movement";
import type { BookingRecord } from "./bookings";
import type { Item, Movement } from "./inventory";
import type { PermissionMatrix, PermissionOverrides, PermissionSet, RoleId } from "./rbac";

export interface EmployeeUser {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface ShowroomBootstrapSnapshot {
  items: Item[];
  movements: Movement[];
  saleDetails: SaleDetailsMap;
  bookings: BookingRecord[];
}

export interface AuthSessionResponse {
  needsOwnerSetup: boolean;
  user: EmployeeUser | null;
  permissions: PermissionSet | null;
  permissionMatrix?: PermissionMatrix | undefined;
  permissionOverrides?: PermissionOverrides | undefined;
}
