import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { getInventory } from "@/lib/inventory.functions";
import { validateDuplicates, type Item, type Movement } from "@/lib/inventory";
import {
  resolveMovementTimestamp,
  validateAddedBy,
  type BikeSaleDetails,
  type MovementMeta,
  type SaleDetailsMap,
} from "@/lib/bike-movement";
import {
  checkBookingBikeAvailability,
  deleteLocalBooking,
  formatBookingUnavailableMessage,
  loadLocalBookings,
  normalizeBookingInput,
  saveLocalBooking,
  seedDemoBookingsOnceIfNeeded,
  setLocalBookingDelivered,
  type BookingInput,
  type BookingRecord,
} from "@/lib/bookings";
import {
  adjustLocalStock,
  deleteLocalItem,
  loadDemoIntoLocalInventory,
  loadLocalInventory,
  loadSaleDetails,
  saveLocalItem,
  saveSaleDetails,
  seedDemoOnceIfNeeded,
  type InventoryInput,
} from "@/lib/local-inventory";
import {
  applySharedSnapshot,
  fetchSharedStore,
  pushSharedStore,
  type ShowroomSnapshot,
} from "@/lib/shared-store";

function readLocalSnapshot(): ShowroomSnapshot {
  const base = loadLocalInventory();
  return { ...base, saleDetails: loadSaleDetails(), bookings: loadLocalBookings() };
}

function loadUnauthenticatedStore(): ShowroomSnapshot {
  seedDemoOnceIfNeeded();
  seedDemoBookingsOnceIfNeeded();
  return readLocalSnapshot();
}

async function resolveUnauthenticatedStore(): Promise<ShowroomSnapshot> {
  const shared = await fetchSharedStore();
  if (shared.status === "ok") {
    return applySharedSnapshot(shared.data);
  }
  const local = loadUnauthenticatedStore();
  if (shared.status === "empty") {
    await pushSharedStore(local);
  }
  return local;
}

async function syncLocalSnapshotToServer(): Promise<ShowroomSnapshot> {
  const snapshot = readLocalSnapshot();
  await pushSharedStore(snapshot);
  return snapshot;
}

async function pullLatestSharedIntoLocal(): Promise<ShowroomSnapshot | null> {
  const shared = await fetchSharedStore();
  if (shared.status === "ok") {
    return applySharedSnapshot(shared.data);
  }
  return null;
}

export const inventoryQuery = queryOptions({
  queryKey: ["inventory"],
  queryFn: async () => {
    if (typeof window !== "undefined") {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return resolveUnauthenticatedStore();
      } catch {
        return resolveUnauthenticatedStore();
      }
    }
    const cloud = await getInventory();
    return { ...cloud, saleDetails: loadSaleDetails(), bookings: loadLocalBookings() };
  },
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: typeof window !== "undefined" ? 3000 : false,
});

const InventoryContext = createContext<{
  items: Item[];
  movements: Movement[];
  saleDetails: SaleDetailsMap;
  bookings: BookingRecord[];
  user: User | null;
  loading: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  loadDemoData: () => Promise<void>;
  saveItem: (value: InventoryInput, existingId?: string) => Promise<void>;
  adjustStock: (item: Item, delta: number, meta?: MovementMeta) => Promise<void>;
  updateSaleDetails: (movementId: string, details: Partial<BikeSaleDetails>) => Promise<void>;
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
  loading: true,
  error: false,
  refresh: async () => {},
  loadDemoData: async () => {},
  saveItem: async () => {},
  adjustStock: async () => {},
  updateSaleDetails: async () => {},
  saveBooking: async () => {},
  setBookingDelivered: async () => {},
  deleteBooking: async () => {},
  deleteItem: async () => {},
});

export function InventoryProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const qc = useQueryClient();
  const q = useQuery(inventoryQuery);
  useEffect(() => {
    void supabase.auth
      .getUser()
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(event)) {
        setUser(session?.user ?? null);
        void qc.invalidateQueries({ queryKey: ["inventory"] });
      }
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const items = q.data?.items ?? [];
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["inventory"] });
  };

  async function saveItem(value: InventoryInput, existingId?: string) {
    if (!user) {
      const latest = await pullLatestSharedIntoLocal();
      validateDuplicates(latest?.items ?? items, value, existingId);
      saveLocalItem(value, existingId);
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
      await refresh();
      return;
    }
    validateDuplicates(items, value, existingId);
    const r = existingId
      ? await supabase.from("inventory").update(value).eq("id", existingId)
      : await supabase.from("inventory").insert({ ...value, owner_id: user.id });
    if (r.error) {
      throw new Error(
        r.error.code === "23505"
          ? "This part, chassis or engine number already exists."
          : r.error.message,
      );
    }
    await refresh();
  }

  async function adjustStock(item: Item, delta: number, meta?: MovementMeta) {
    if (meta !== undefined) {
      validateAddedBy(meta.addedBy);
      resolveMovementTimestamp(meta.date);
    }
    if (!user) {
      const latest = await pullLatestSharedIntoLocal();
      const currentItem = latest?.items.find((entry) => entry.id === item.id) ?? item;
      adjustLocalStock(currentItem.id, currentItem.quantity, delta, undefined, meta);
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
      await refresh();
      return;
    }
    const r = await supabase
      .from("inventory")
      .update({ quantity: item.quantity + delta })
      .eq("id", item.id)
      .eq("quantity", item.quantity)
      .select("id");
    if (r.error) throw r.error;
    if (!r.data.length) throw new Error("Stock changed elsewhere. Please try again.");
    await refresh();
  }

  async function deleteItem(item: Item) {
    if (!user) {
      await pullLatestSharedIntoLocal();
      deleteLocalItem(item.id);
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
      await refresh();
      return;
    }
    const r = await supabase.from("inventory").delete().eq("id", item.id);
    if (r.error) throw new Error("Unable to delete inventory");
    await refresh();
  }

  async function loadDemoData() {
    if (!user) {
      await pullLatestSharedIntoLocal();
      loadDemoIntoLocalInventory();
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
      await refresh();
      return;
    }
    await refresh();
  }

  async function updateSaleDetails(movementId: string, details: Partial<BikeSaleDetails>) {
    if (!user) {
      await pullLatestSharedIntoLocal();
    }
    saveSaleDetails(movementId, details);
    if (!user) {
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
    }
    await refresh();
  }

  async function saveBooking(input: BookingInput, existingId?: string) {
    if (!user) {
      await pullLatestSharedIntoLocal();
    }
    if (existingId) {
      saveLocalBooking(input, existingId);
      if (!user) {
        const saved = await syncLocalSnapshotToServer();
        qc.setQueryData(["inventory"], saved);
      }
      await refresh();
      return;
    }

    const latestItems = !user ? readLocalSnapshot().items : items;
    const normalized = normalizeBookingInput(input);
    const availability = checkBookingBikeAvailability(latestItems, normalized);
    if (!availability.available && !input.allowOutOfStock) {
      throw new Error(
        formatBookingUnavailableMessage(normalized.bikeModel, normalized.colour, availability),
      );
    }

    const matchedBike = availability.matchedBike;
    if (matchedBike) {
      if (!user) {
        adjustLocalStock(matchedBike.id, matchedBike.quantity, -1, undefined, {
          addedBy: normalized.customerName,
          action: "Booked",
        });
      } else {
        const r = await supabase
          .from("inventory")
          .update({ quantity: matchedBike.quantity - 1 })
          .eq("id", matchedBike.id)
          .eq("quantity", matchedBike.quantity)
          .select("id");
        if (r.error) throw r.error;
        if (!r.data.length) throw new Error("Stock changed elsewhere. Please try again.");
      }
    }

    saveLocalBooking({
      ...input,
      inventoryId: matchedBike?.id ?? null,
      stockDeducted: Boolean(matchedBike),
    });
    if (!user) {
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
    }
    await refresh();
  }

  async function setBookingDelivered(bookingId: string, delivered: boolean) {
    if (!user) {
      await pullLatestSharedIntoLocal();
    }
    setLocalBookingDelivered(bookingId, delivered);
    if (!user) {
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
    }
    await refresh();
  }

  async function deleteBooking(bookingId: string) {
    if (!user) {
      await pullLatestSharedIntoLocal();
    }
    deleteLocalBooking(bookingId);
    if (!user) {
      const saved = await syncLocalSnapshotToServer();
      qc.setQueryData(["inventory"], saved);
    }
    await refresh();
  }

  return (
    <InventoryContext.Provider
      value={{
        items,
        movements: q.data?.movements ?? [],
        saleDetails: q.data?.saleDetails ?? {},
        bookings: q.data?.bookings ?? [],
        user,
        loading: q.isPending,
        error: q.isError,
        refresh,
        loadDemoData,
        saveItem,
        adjustStock,
        updateSaleDetails,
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
