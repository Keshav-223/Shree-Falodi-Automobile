import {
  createId,
  itemSchema,
  validateDuplicates,
  type Item,
  type Movement,
} from "@/lib/inventory";
import { buildDemoInventory, DEMO_SEED_FLAG_KEY } from "@/lib/demo-data";
import { mergeDemoBookings } from "@/lib/bookings";
import {
  formatMovementAction,
  hasSaleDetails,
  normalizeSaleDetails,
  resolveMovementTimestamp,
  validateAddedBy,
  type BikeSaleDetails,
  type MovementMeta,
  type SaleDetailsMap,
} from "@/lib/bike-movement";
import type { z } from "zod";

const ITEMS_KEY = "hero-stock-compass:inventory";
const MOVEMENTS_KEY = "hero-stock-compass:stock_movements";
const SALE_DETAILS_KEY = "hero-stock-compass:sale_details";
const DEMO_DETAILS_SEED_FLAG_KEY = "hero-stock-compass:demo-details-seeded-v1";
const DEMO_PAID_SEED_FLAG_KEY = "hero-stock-compass:demo-paid-seeded-v1";
const MAX_NON_SALE_MOVEMENTS = 1000;

export type InventoryInput = z.infer<typeof itemSchema>;

export interface LocalInventoryStore {
  items: Item[];
  movements: Movement[];
}

function getStorage(
  storage?: Pick<Storage, "getItem" | "setItem">,
): Pick<Storage, "getItem" | "setItem"> | undefined {
  if (storage) return storage;
  if (typeof window === "undefined") return undefined;
  return window.localStorage;
}

function readJson<T>(storage: Pick<Storage, "getItem"> | undefined, key: string): T[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isBikeSaleMovement(movement: Movement): boolean {
  return movement.kind === "bike" && movement.action === "Stock out" && movement.change < 0;
}

function retainMovements(movements: readonly Movement[]): Movement[] {
  const sorted = [...movements].sort((a, b) => b.created_at.localeCompare(a.created_at));
  let nonSaleCount = 0;
  return sorted.filter((movement) => {
    if (isBikeSaleMovement(movement)) return true;
    nonSaleCount += 1;
    return nonSaleCount <= MAX_NON_SALE_MOVEMENTS;
  });
}

function writeStore(
  storage: Pick<Storage, "setItem"> | undefined,
  store: LocalInventoryStore,
): LocalInventoryStore {
  const movements = retainMovements(store.movements);
  if (storage) {
    storage.setItem(ITEMS_KEY, JSON.stringify(store.items));
    storage.setItem(MOVEMENTS_KEY, JSON.stringify(movements));
  }
  return { items: store.items, movements };
}

function readDetailsMap(storage: Pick<Storage, "getItem"> | undefined): SaleDetailsMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SALE_DETAILS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as SaleDetailsMap)
      : {};
  } catch {
    return {};
  }
}

/** Load extra customer, bike, and billing details saved for recorded bike sales. */
export function loadSaleDetails(storage?: Pick<Storage, "getItem" | "setItem">): SaleDetailsMap {
  return readDetailsMap(getStorage(storage));
}

/** Save or update customer, identification, and billing details for a specific sale movement. */
export function saveSaleDetails(
  movementId: string,
  details: Partial<BikeSaleDetails>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): SaleDetailsMap {
  const target = getStorage(storage);
  const current = readDetailsMap(target);
  const normalized = normalizeSaleDetails(details);
  const next: SaleDetailsMap = { ...current };
  if (hasSaleDetails(normalized)) {
    next[movementId] = normalized;
  } else {
    delete next[movementId];
  }
  if (target) {
    target.setItem(SALE_DETAILS_KEY, JSON.stringify(next));
  }
  return next;
}

function makeMovement(
  item: Pick<Item, "id" | "name" | "kind">,
  action: string,
  change: number,
  quantityAfter: number,
  timestamp: string,
  modifiedByName: string | null = null,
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
    modified_by: null,
    modified_by_name: modifiedByName,
  };
}

/** Load locally saved inventory and stock movements from browser storage. */
export function loadLocalInventory(
  storage?: Pick<Storage, "getItem" | "setItem">,
): LocalInventoryStore {
  const target = getStorage(storage);
  return {
    items: readJson<Item>(target, ITEMS_KEY),
    movements: readJson<Movement>(target, MOVEMENTS_KEY),
  };
}

function isDuplicateDemoItem(existing: readonly Item[], candidate: Item): boolean {
  return existing.some(
    (item) =>
      item.id === candidate.id ||
      (candidate.sku && item.sku?.toLowerCase() === candidate.sku.toLowerCase()) ||
      (item.kind === candidate.kind &&
        item.name.toLowerCase() === candidate.name.toLowerCase() &&
        (item.kind === "bike"
          ? item.colour.toLowerCase() === candidate.colour.toLowerCase()
          : item.model.toLowerCase() === candidate.model.toLowerCase())),
  );
}

/** Persist an entire showroom snapshot (items, movements, saleDetails) into local storage. */
export function writeLocalSnapshot(
  snapshot: {
    items: readonly Item[];
    movements: readonly Movement[];
    saleDetails: SaleDetailsMap;
  },
  storage?: Pick<Storage, "getItem" | "setItem">,
): LocalInventoryStore {
  const target = getStorage(storage);
  const store = writeStore(target, {
    items: [...snapshot.items],
    movements: [...snapshot.movements],
  });
  if (target) {
    target.setItem(SALE_DETAILS_KEY, JSON.stringify(snapshot.saleDetails ?? {}));
    target.setItem(DEMO_DETAILS_SEED_FLAG_KEY, "1");
    target.setItem(DEMO_PAID_SEED_FLAG_KEY, "1");
    target.setItem(DEMO_SEED_FLAG_KEY, "1");
  }
  return store;
}

/** Merge showroom demo items and bike sales into local browser storage without clobbering existing items. */
export function loadDemoIntoLocalInventory(
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): LocalInventoryStore {
  const target = getStorage(storage);
  const current = loadLocalInventory(target);
  const demo = buildDemoInventory(referenceDate);

  const items = [...current.items];
  for (const candidate of demo.items) {
    if (!isDuplicateDemoItem(items, candidate)) {
      items.push(candidate);
    }
  }
  items.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const movementIds = new Set(current.movements.map((m) => m.id));
  const movements = [...current.movements];
  for (const movement of demo.movements) {
    if (!movementIds.has(movement.id)) {
      movements.push(movement);
      movementIds.add(movement.id);
    }
  }
  movements.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const currentDetails = readDetailsMap(target);
  const nextDetails: SaleDetailsMap = { ...currentDetails };
  for (const [movementId, detail] of Object.entries(demo.saleDetails)) {
    if (!nextDetails[movementId]) {
      nextDetails[movementId] = detail;
    }
  }
  target?.setItem(SALE_DETAILS_KEY, JSON.stringify(nextDetails));
  target?.setItem(DEMO_DETAILS_SEED_FLAG_KEY, "1");
  target?.setItem(DEMO_PAID_SEED_FLAG_KEY, "1");
  target?.setItem(DEMO_SEED_FLAG_KEY, "1");
  mergeDemoBookings(target, referenceDate);
  return writeStore(target, { items, movements });
}

/** Seed showroom demo data once per browser when the initial seed flag has not been recorded. */
export function seedDemoOnceIfNeeded(
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): LocalInventoryStore | null {
  const target = getStorage(storage);
  if (!target) return null;
  if (!target.getItem(DEMO_SEED_FLAG_KEY)) {
    return loadDemoIntoLocalInventory(target, referenceDate);
  }
  if (!target.getItem(DEMO_DETAILS_SEED_FLAG_KEY) || !target.getItem(DEMO_PAID_SEED_FLAG_KEY)) {
    const current = loadLocalInventory(target);
    const demo = buildDemoInventory(referenceDate);
    const currentDetails = readDetailsMap(target);
    const nextDetails: SaleDetailsMap = { ...currentDetails };
    const existingIds = new Set(current.movements.map((m) => m.id));
    for (const [movementId, detail] of Object.entries(demo.saleDetails)) {
      if (!existingIds.has(movementId)) continue;
      if (!nextDetails[movementId]) {
        nextDetails[movementId] = detail;
      } else if (nextDetails[movementId].paidByCustomer === undefined) {
        nextDetails[movementId] = {
          ...nextDetails[movementId],
          paidByCustomer: detail.paidByCustomer,
        };
      }
    }
    target.setItem(SALE_DETAILS_KEY, JSON.stringify(nextDetails));
    target.setItem(DEMO_DETAILS_SEED_FLAG_KEY, "1");
    target.setItem(DEMO_PAID_SEED_FLAG_KEY, "1");
  }
  return null;
}

/** Create or update an inventory record in local browser storage and append a movement entry. */
export function saveLocalItem(
  value: InventoryInput,
  existingId?: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): LocalInventoryStore {
  const target = getStorage(storage);
  const store = loadLocalInventory(target);
  const parsed = itemSchema.parse(value);
  validateDuplicates(store.items, parsed, existingId);
  const now = new Date().toISOString();

  if (existingId) {
    const existing = store.items.find((item) => item.id === existingId);
    if (!existing) throw new Error("Inventory record not found.");
    const updated: Item = {
      ...existing,
      ...parsed,
      updated_at: now,
    };
    const delta = updated.quantity - existing.quantity;
    const action = delta > 0 ? "Stock in" : delta < 0 ? "Stock out" : "Updated";
    const movement = makeMovement(updated, action, delta, updated.quantity, now);
    return writeStore(target, {
      items: store.items.map((item) => (item.id === existingId ? updated : item)),
      movements: [movement, ...store.movements],
    });
  }

  const created: Item = {
    ...parsed,
    id: createId(),
    owner_id: null,
    created_at: now,
    updated_at: now,
    updated_by: null,
    updated_by_name: null,
  };
  const movement = makeMovement(created, "Added", created.quantity, created.quantity, now);
  return writeStore(target, {
    items: [created, ...store.items],
    movements: [movement, ...store.movements],
  });
}

/** Apply an optimistic quantity delta to an item in local browser storage. */
export function adjustLocalStock(
  id: string,
  expectedQuantity: number,
  delta: number,
  storage?: Pick<Storage, "getItem" | "setItem">,
  meta?: MovementMeta,
): LocalInventoryStore {
  const target = getStorage(storage);
  const store = loadLocalInventory(target);
  const existing = store.items.find((item) => item.id === id);
  if (!existing || existing.quantity !== expectedQuantity) {
    throw new Error("Stock changed elsewhere. Please try again.");
  }
  const nextQuantity = existing.quantity + delta;
  if (nextQuantity < 0) throw new Error("Quantity cannot be negative");
  const now = new Date().toISOString();
  const movementTime = resolveMovementTimestamp(meta?.date);
  const actor = meta !== undefined ? validateAddedBy(meta.addedBy) : null;
  const updated: Item = {
    ...existing,
    quantity: nextQuantity,
    updated_at: now,
    updated_by_name: actor ?? existing.updated_by_name,
  };
  const action = meta?.action?.trim() || formatMovementAction(delta);
  const movement = makeMovement(updated, action, delta, nextQuantity, movementTime, actor);
  if (meta?.details) {
    const normalized = normalizeSaleDetails(meta.details);
    if (hasSaleDetails(normalized)) {
      saveSaleDetails(movement.id, normalized, target);
    }
  }
  return writeStore(target, {
    items: store.items.map((item) => (item.id === id ? updated : item)),
    movements: [movement, ...store.movements],
  });
}

/** Delete an item from local browser storage while keeping its movement history. */
export function deleteLocalItem(
  id: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): LocalInventoryStore {
  const target = getStorage(storage);
  const store = loadLocalInventory(target);
  const existing = store.items.find((item) => item.id === id);
  if (!existing) return store;
  const now = new Date().toISOString();
  const movement = makeMovement(existing, "Deleted", -existing.quantity, 0, now);
  return writeStore(target, {
    items: store.items.filter((item) => item.id !== id),
    movements: [movement, ...store.movements],
  });
}
