import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createBookingApi,
  createInventoryItemApi,
  deleteBookingApi,
  deleteInventoryItemApi,
  deleteSaleApi,
  fetchAuthSession,
  fetchShowroomDataApi,
  loginEmployeeApi,
  logoutEmployeeApi,
  recordStockMovementApi,
  setupInitialOwnerApi,
  toggleBookingDeliveredApi,
  updateBookingApi,
  updateInventoryItemApi,
  updateSaleDetailsApi,
} from "@/lib/api-client";
import type { EmployeeUser, ShowroomBootstrapSnapshot } from "@/lib/auth-types";
import type { BikeSaleDetails, MovementMeta, SaleDetailsMap } from "@/lib/bike-movement";
import type { BookingInput, BookingRecord } from "@/lib/bookings";
import type { Item, Movement } from "@/lib/inventory";
import type { InventoryInput } from "@/lib/local-inventory";
import { hasPermission, type ModuleKey, type PermissionSet } from "@/lib/rbac";

const SHOWROOM_POLL_MS = 15_000;

const authSessionQuery = queryOptions({
  queryKey: ["auth-session"],
  queryFn: fetchAuthSession,
  retry: false,
  staleTime: 10_000,
});

const showroomDataQuery = (enabled: boolean) =>
  queryOptions({
    queryKey: ["showroom-data"],
    queryFn: async () => {
      const res = await fetchShowroomDataApi();
      return res;
    },
    enabled,
    retry: false,
    refetchInterval: enabled ? SHOWROOM_POLL_MS : false,
    refetchOnWindowFocus: enabled,
  });

const EMPTY_SNAPSHOT: ShowroomBootstrapSnapshot = {
  items: [],
  movements: [],
  saleDetails: {},
  bookings: [],
};

const InventoryContext = createContext<{
  items: Item[];
  movements: Movement[];
  saleDetails: SaleDetailsMap;
  bookings: BookingRecord[];
  user: EmployeeUser | null;
  permissions: PermissionSet | null;
  needsOwnerSetup: boolean;
  authLoading: boolean;
  loading: boolean;
  error: boolean;
  can: (module: ModuleKey, action?: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  setupOwner: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  saveItem: (value: InventoryInput, existingId?: string) => Promise<void>;
  adjustStock: (
    item: Item,
    delta: number,
    meta?: MovementMeta & { isSale?: boolean },
  ) => Promise<void>;
  updateSaleDetails: (
    movementId: string,
    details: Partial<BikeSaleDetails>,
    soldBy?: string,
  ) => Promise<void>;
  deleteSale: (movementId: string) => Promise<void>;
  saveBooking: (input: BookingInput, existingId?: string) => Promise<void>;
  setBookingDelivered: (bookingId: string, delivered: boolean) => Promise<void>;
  deleteBooking: (bookingId: string) => Promise<void>;
  deleteItem: (item: Item) => Promise<void>;
}>({
  items: [],
  movements: [],
  saleDetails: {},
  bookings: [],
  user: null,
  permissions: null,
  needsOwnerSetup: false,
  authLoading: true,
  loading: true,
  error: false,
  can: () => false,
  login: async () => {},
  setupOwner: async () => {},
  logout: async () => {},
  refresh: async () => {},
  saveItem: async () => {},
  adjustStock: async () => {},
  updateSaleDetails: async () => {},
  deleteSale: async () => {},
  saveBooking: async () => {},
  setBookingDelivered: async () => {},
  deleteBooking: async () => {},
  deleteItem: async () => {},
});

export function InventoryProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const authQuery = useQuery({
    ...authSessionQuery,
    enabled: hydrated,
  });

  const sessionUser = authQuery.data?.user ?? null;
  const sessionPerms = authQuery.data?.permissions ?? null;
  const needsOwnerSetup = authQuery.data?.needsOwnerSetup ?? false;

  const dataQuery = useQuery(showroomDataQuery(Boolean(sessionUser)));

  const user = dataQuery.data?.user ?? sessionUser;
  const permissions = dataQuery.data?.permissions ?? sessionPerms;
  const snapshot = dataQuery.data?.snapshot ?? EMPTY_SNAPSHOT;

  const applySnapshot = (next: ShowroomBootstrapSnapshot) => {
    qc.setQueryData(["showroom-data"], (prev: unknown) => {
      const prevObj =
        prev && typeof prev === "object"
          ? (prev as { user?: EmployeeUser; permissions?: PermissionSet })
          : {};
      return {
        snapshot: next,
        user: prevObj.user ?? user,
        permissions: prevObj.permissions ?? permissions,
      };
    });
  };

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["auth-session"] });
    if (sessionUser) {
      await qc.invalidateQueries({ queryKey: ["showroom-data"] });
    }
  }

  async function login(email: string, password: string) {
    const res = await loginEmployeeApi({ email, password });
    qc.setQueryData(["auth-session"], {
      needsOwnerSetup: false,
      user: res.user,
      permissions: res.permissions,
    });
    await qc.invalidateQueries({ queryKey: ["showroom-data"] });
  }

  async function setupOwner(name: string, email: string, password: string) {
    const res = await setupInitialOwnerApi({ name, email, password });
    qc.setQueryData(["auth-session"], {
      needsOwnerSetup: false,
      user: res.user,
      permissions: res.permissions,
    });
    await qc.invalidateQueries({ queryKey: ["showroom-data"] });
  }

  async function logout() {
    await logoutEmployeeApi();
    qc.setQueryData(["auth-session"], {
      needsOwnerSetup: false,
      user: null,
      permissions: null,
    });
    qc.removeQueries({ queryKey: ["showroom-data"] });
    qc.removeQueries({ queryKey: ["users"] });
    qc.removeQueries({ queryKey: ["activity-logs"] });
  }

  async function saveItem(value: InventoryInput, existingId?: string) {
    const res = existingId
      ? await updateInventoryItemApi(existingId, value)
      : await createInventoryItemApi(value);
    applySnapshot(res.snapshot);
  }

  async function adjustStock(
    item: Item,
    delta: number,
    meta?: MovementMeta & { isSale?: boolean },
  ) {
    const res = await recordStockMovementApi(item.id, item.quantity, delta, meta);
    applySnapshot(res.snapshot);
  }

  async function deleteItem(item: Item) {
    const res = await deleteInventoryItemApi(item.id);
    applySnapshot(res.snapshot);
  }

  async function updateSaleDetails(
    movementId: string,
    details: Partial<BikeSaleDetails>,
    soldBy?: string,
  ) {
    const res = await updateSaleDetailsApi(movementId, details, soldBy);
    applySnapshot(res.snapshot);
  }

  async function deleteSale(movementId: string) {
    const res = await deleteSaleApi(movementId);
    applySnapshot(res.snapshot);
  }

  async function saveBooking(input: BookingInput, existingId?: string) {
    const res = existingId
      ? await updateBookingApi(existingId, input)
      : await createBookingApi(input);
    applySnapshot(res.snapshot);
  }

  async function setBookingDelivered(bookingId: string, delivered: boolean) {
    const res = await toggleBookingDeliveredApi(bookingId, delivered);
    applySnapshot(res.snapshot);
  }

  async function deleteBooking(bookingId: string) {
    const res = await deleteBookingApi(bookingId);
    applySnapshot(res.snapshot);
  }

  const can = (module: ModuleKey, action = "view") => hasPermission(permissions, module, action);

  return (
    <InventoryContext.Provider
      value={{
        items: snapshot.items,
        movements: snapshot.movements,
        saleDetails: snapshot.saleDetails,
        bookings: snapshot.bookings,
        user,
        permissions,
        needsOwnerSetup,
        authLoading: !hydrated || authQuery.isPending,
        loading: Boolean(sessionUser) && dataQuery.isPending,
        error: Boolean(sessionUser) && dataQuery.isError,
        can,
        login,
        setupOwner,
        logout,
        refresh,
        saveItem,
        adjustStock,
        updateSaleDetails,
        deleteSale,
        saveBooking,
        setBookingDelivered,
        deleteBooking,
        deleteItem,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export const useInventory = () => useContext(InventoryContext);
