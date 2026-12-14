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

async function syncLocalSnapshotToServer(): Promise<void> {
  await pushSharedStore(readLocalSnapshot());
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
    validateDuplicates(items, value, existingId);
    if (!user) {
      saveLocalItem(value, existingId);
      await syncLocalSnapshotToServer();
      await refresh();
      return;
    }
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
      adjustLocalStock(item.id, item.quantity, delta, undefined, meta);
      await syncLocalSnapshotToServer();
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
      deleteLocalItem(item.id);
      await syncLocalSnapshotToServer();
      await refresh();
      return;
    }
    const r = await supabase.from("inventory").delete().eq("id", item.id);
    if (r.error) throw new Error("Unable to delete inventory");
    await refresh();
  }

  async function loadDemoData() {
    if (!user) {
      loadDemoIntoLocalInventory();
      await syncLocalSnapshotToServer();
      await refresh();
      return;
    }
    await refresh();
  }

  async function updateSaleDetails(movementId: string, details: Partial<BikeSaleDetails>) {
    saveSaleDetails(movementId, details);
    if (!user) {
      await syncLocalSnapshotToServer();
    }
    await refresh();
  }

  async function saveBooking(input: BookingInput, existingId?: string) {
    if (existingId) {
      saveLocalBooking(input, existingId);
      if (!user) {
        await syncLocalSnapshotToServer();
      }
      await refresh();
      return;
    }

    const normalized = normalizeBookingInput(input);
    const availability = checkBookingBikeAvailability(items, normalized);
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
      await syncLocalSnapshotToServer();
    }
    await refresh();
  }

  async function setBookingDelivered(bookingId: string, delivered: boolean) {
    setLocalBookingDelivered(bookingId, delivered);
    if (!user) {
      await syncLocalSnapshotToServer();
    }
    await refresh();
  }

  async function deleteBooking(bookingId: string) {
    deleteLocalBooking(bookingId);
    if (!user) {
      await syncLocalSnapshotToServer();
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
