import { capitalizeText, createId, toTitleCase, type Item } from "@/lib/inventory";
import { formatLocalDateInput, resolveMovementTimestamp } from "@/lib/bike-movement";

export const bookingSoldByOptions = ["Cash", "IDFC", "Hero", "Shriram"] as const;

export type BookingSoldBy = (typeof bookingSoldByOptions)[number];

export type BookingPeriodFilter =
  "all" | "pending" | "today" | "upcoming" | "past" | "delivered" | "date";

export interface BookingRecord {
  id: string;
  customerName: string;
  bikeModel: string;
  colour: string;
  deliveryDate: string;
  soldBy: BookingSoldBy;
  advancePayment: number;
  chassisNumber: string;
  delivered: boolean;
  deliveredAt: string | null;
  inventoryId?: string | null;
  stockDeducted?: boolean;
  createdAt: string;
}

export interface BookingInput {
  customerName: string;
  bikeModel: string;
  colour: string;
  deliveryDate: string;
  soldBy: string;
  advancePayment: number | string;
  chassisNumber: string;
  delivered?: boolean | undefined;
  allowOutOfStock?: boolean | undefined;
  inventoryId?: string | null | undefined;
  stockDeducted?: boolean | undefined;
}

export interface BookingAvailability {
  available: boolean;
  matchedBike: Item | null;
  totalStockForColor: number;
  availableColours: string[];
}

export interface BookingsSummary {
  totalBookings: number;
  pendingBookings: number;
  deliveredBookings: number;
  todayDeliveries: number;
  upcomingDeliveries: number;
  totalAdvance: number;
  uniqueModels: number;
}

const HERO_BIKE_SUGGESTIONS = [
  "SPLENDOR PLUS",
  "HF DELUXE",
  "SUPER SPLENDOR XTEC",
  "GLAMOUR",
  "PASSION PRO",
  "XTREME 125R",
  "XTREME 160R 4V",
  "XPULSE 200 4V",
  "KARIZMA XMR",
  "DESTINI 125",
  "PLEASURE PLUS",
] as const;

const HERO_COLOUR_SUGGESTIONS = [
  "Black",
  "Matte Grey",
  "Candy Blazing Red",
  "Stealth Black",
  "Blue",
  "White",
  "Silver",
] as const;

const BOOKINGS_KEY = "hero-stock-compass:bookings";
const DEMO_BOOKINGS_SEED_FLAG_KEY = "hero-stock-compass:demo-bookings-seeded-v1";

function getStorage(
  storage?: Pick<Storage, "getItem" | "setItem">,
): Pick<Storage, "getItem" | "setItem"> | undefined {
  if (storage) return storage;
  if (typeof window === "undefined") return undefined;
  return window.localStorage;
}

/** Validate and normalize fields submitted from the Add/Edit Booking dialog. */
export function normalizeBookingInput(
  input: BookingInput,
  referenceDate = new Date(),
  allowedPastDate?: string,
): Omit<BookingRecord, "id" | "createdAt" | "delivered" | "deliveredAt"> {
  const customerName = toTitleCase(input.customerName);
  if (!customerName) throw new Error("Please enter Name of Customer.");

  const bikeModel = capitalizeText(input.bikeModel);
  if (!bikeModel) throw new Error("Please enter Bike Model.");

  const colour = toTitleCase(input.colour);
  if (!colour) throw new Error("Please enter Color.");

  const deliveryDate = input.deliveryDate.trim();
  if (!deliveryDate) throw new Error("Please select Delivery Date.");
  try {
    resolveMovementTimestamp(deliveryDate, referenceDate);
  } catch {
    throw new Error("Please select a valid Delivery Date.");
  }
  const todayKey = formatLocalDateInput(referenceDate);
  if (deliveryDate < todayKey && deliveryDate !== allowedPastDate) {
    throw new Error("Delivery Date cannot be in the past.");
  }

  const soldByRaw = input.soldBy.trim().toLowerCase();
  const soldBy = bookingSoldByOptions.find((option) => option.toLowerCase() === soldByRaw);
  if (!soldBy) throw new Error("Please select a Sold by option.");

  const advanceText = String(input.advancePayment ?? "").trim();
  const advanceNum = Number(advanceText);
  if (!advanceText || !Number.isFinite(advanceNum) || advanceNum < 0) {
    throw new Error("Please enter a valid Advance Payment (0 or more).");
  }

  return {
    customerName,
    bikeModel,
    colour,
    deliveryDate,
    soldBy,
    advancePayment: Math.round(advanceNum),
    chassisNumber: (input.chassisNumber ?? "").trim().toUpperCase(),
  };
}

function readStoredBookings(storage: Pick<Storage, "getItem"> | undefined): BookingRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((record) => ({
      ...(record as BookingRecord),
      delivered: Boolean((record as Partial<BookingRecord>).delivered),
      deliveredAt: (record as Partial<BookingRecord>).deliveredAt ?? null,
    }));
  } catch {
    return [];
  }
}

function sortBookings(bookings: readonly BookingRecord[]): BookingRecord[] {
  return [...bookings].sort((a, b) => {
    const byCreated = b.createdAt.localeCompare(a.createdAt);
    if (byCreated !== 0) return byCreated;
    return a.deliveryDate.localeCompare(b.deliveryDate);
  });
}

/** Load all saved customer bike bookings from local storage. */
export function loadLocalBookings(storage?: Pick<Storage, "getItem" | "setItem">): BookingRecord[] {
  return sortBookings(readStoredBookings(getStorage(storage)));
}

/** Replace the stored booking list directly in local storage. */
export function writeLocalBookings(
  bookings: readonly BookingRecord[],
  storage?: Pick<Storage, "getItem" | "setItem">,
): BookingRecord[] {
  const sorted = sortBookings(bookings);
  const target = getStorage(storage);
  if (target) {
    target.setItem(BOOKINGS_KEY, JSON.stringify(sorted));
  }
  return sorted;
}

/** Create or update a bike booking in local storage. */
export function saveLocalBooking(
  input: BookingInput,
  existingId?: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): BookingRecord[] {
  const target = getStorage(storage);
  const current = readStoredBookings(target);
  const existing = existingId ? current.find((booking) => booking.id === existingId) : undefined;
  const normalized = normalizeBookingInput(input, referenceDate, existing?.deliveryDate);

  if (existingId) {
    const next = current.map((booking) => {
      if (booking.id !== existingId) return booking;
      const delivered = input.delivered ?? booking.delivered;
      return {
        ...booking,
        ...normalized,
        delivered,
        deliveredAt: delivered ? (booking.deliveredAt ?? referenceDate.toISOString()) : null,
      };
    });
    return writeLocalBookings(next, target);
  }

  const delivered = Boolean(input.delivered);
  const created: BookingRecord = {
    id: createId(),
    ...normalized,
    delivered,
    deliveredAt: delivered ? referenceDate.toISOString() : null,
    inventoryId: input.inventoryId ?? null,
    stockDeducted: Boolean(input.stockDeducted),
    createdAt: referenceDate.toISOString(),
  };
  return writeLocalBookings([created, ...current], target);
}

/** Update whether a customer bike booking has been delivered or not. */
export function setLocalBookingDelivered(
  bookingId: string,
  delivered: boolean,
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): BookingRecord[] {
  const target = getStorage(storage);
  const current = readStoredBookings(target);
  const next = current.map((booking) =>
    booking.id === bookingId
      ? {
          ...booking,
          delivered,
          deliveredAt: delivered ? referenceDate.toISOString() : null,
        }
      : booking,
  );
  return writeLocalBookings(next, target);
}

/** Remove a booking by ID from local storage. */
export function deleteLocalBooking(
  bookingId: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): BookingRecord[] {
  const target = getStorage(storage);
  const current = readStoredBookings(target);
  return writeLocalBookings(
    current.filter((booking) => booking.id !== bookingId),
    target,
  );
}

/** Build default showcase bookings aligned with the current calendar date. */
export function buildDemoBookings(referenceDate = new Date()): BookingRecord[] {
  const today = formatLocalDateInput(referenceDate);
  const yesterday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 1,
  );
  const inTwoDays = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + 2,
  );
  const inFiveDays = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + 5,
  );

  return [
    {
      id: "demo-booking-1",
      customerName: "Suresh Bishnoi",
      bikeModel: "SPLENDOR PLUS",
      colour: "Black",
      deliveryDate: today,
      soldBy: "Cash",
      advancePayment: 15000,
      chassisNumber: "MBLHA11A126000411",
      delivered: false,
      deliveredAt: null,
      createdAt: new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate(),
        10,
        15,
      ).toISOString(),
    },
    {
      id: "demo-booking-2",
      customerName: "Mahendra Singh",
      bikeModel: "XTREME 160R 4V",
      colour: "Stealth Black",
      deliveryDate: formatLocalDateInput(inTwoDays),
      soldBy: "IDFC",
      advancePayment: 25000,
      chassisNumber: "MBLKC01A126000412",
      delivered: false,
      deliveredAt: null,
      createdAt: new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() - 1,
        16,
        30,
      ).toISOString(),
    },
    {
      id: "demo-booking-3",
      customerName: "Ramesh Parihar",
      bikeModel: "HF DELUXE",
      colour: "Candy Blazing Red",
      deliveryDate: formatLocalDateInput(inFiveDays),
      soldBy: "Hero",
      advancePayment: 10000,
      chassisNumber: "",
      delivered: false,
      deliveredAt: null,
      createdAt: new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() - 2,
        13,
        0,
      ).toISOString(),
    },
    {
      id: "demo-booking-4",
      customerName: "Deepak Solanki",
      bikeModel: "GLAMOUR",
      colour: "Candy Blazing Red",
      deliveryDate: formatLocalDateInput(inFiveDays),
      soldBy: "Shriram",
      advancePayment: 12000,
      chassisNumber: "MBLJA06A126000414",
      delivered: false,
      deliveredAt: null,
      createdAt: new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() - 3,
        11,
        45,
      ).toISOString(),
    },
    {
      id: "demo-booking-5",
      customerName: "Rajeshwari Devi",
      bikeModel: "PLEASURE PLUS",
      colour: "Silver",
      deliveryDate: formatLocalDateInput(yesterday),
      soldBy: "Cash",
      advancePayment: 10000,
      chassisNumber: "MBLJF16A126000415",
      delivered: true,
      deliveredAt: yesterday.toISOString(),
      createdAt: new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate() - 4,
        15,
        20,
      ).toISOString(),
    },
  ];
}

/** Seed demo bookings once if storage has not yet received default booking examples. */
export function seedDemoBookingsOnceIfNeeded(
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): BookingRecord[] {
  const target = getStorage(storage);
  const current = readStoredBookings(target);
  if (!target) return sortBookings(current);
  if (current.length > 0 || target.getItem(DEMO_BOOKINGS_SEED_FLAG_KEY)) {
    return sortBookings(current);
  }
  const seeded = writeLocalBookings(buildDemoBookings(referenceDate), target);
  target.setItem(DEMO_BOOKINGS_SEED_FLAG_KEY, "1");
  return seeded;
}

/** Merge default demo bookings without overwriting existing saved bookings. */
export function mergeDemoBookings(
  storage?: Pick<Storage, "getItem" | "setItem">,
  referenceDate = new Date(),
): BookingRecord[] {
  const target = getStorage(storage);
  const current = readStoredBookings(target);
  const existingIds = new Set(current.map((booking) => booking.id));
  const merged = [...current];
  for (const booking of buildDemoBookings(referenceDate)) {
    if (!existingIds.has(booking.id)) {
      merged.push(booking);
    }
  }
  target?.setItem(DEMO_BOOKINGS_SEED_FLAG_KEY, "1");
  return writeLocalBookings(merged, target);
}

/** Compute booking KPI metrics relative to a local reference date. */
export function summarizeBookings(
  bookings: readonly BookingRecord[],
  referenceDate = new Date(),
): BookingsSummary {
  const todayKey = formatLocalDateInput(referenceDate);
  const models = new Set<string>();
  let pendingBookings = 0;
  let deliveredBookings = 0;
  let todayDeliveries = 0;
  let upcomingDeliveries = 0;
  let totalAdvance = 0;

  for (const booking of bookings) {
    models.add(booking.bikeModel.trim().toUpperCase());
    totalAdvance += booking.advancePayment;
    if (booking.delivered) {
      deliveredBookings += 1;
      continue;
    }
    pendingBookings += 1;
    if (booking.deliveryDate === todayKey) {
      todayDeliveries += 1;
    } else if (booking.deliveryDate > todayKey) {
      upcomingDeliveries += 1;
    }
  }

  return {
    totalBookings: bookings.length,
    pendingBookings,
    deliveredBookings,
    todayDeliveries,
    upcomingDeliveries,
    totalAdvance,
    uniqueModels: models.size,
  };
}

/** Filter bookings by search text, model, delivery status/period, and optional custom date. */
export function filterBookings(
  bookings: readonly BookingRecord[],
  query: string,
  model = "all",
  period: BookingPeriodFilter = "all",
  referenceDate = new Date(),
  selectedDate?: string,
): BookingRecord[] {
  const todayKey = formatLocalDateInput(referenceDate);
  const needle = query.trim().toLowerCase();
  const normalizedModel = model.trim().toUpperCase();

  return bookings.filter((booking) => {
    if (period === "delivered" && !booking.delivered) return false;
    if (period === "pending" && booking.delivered) return false;
    if (period === "today" && (booking.delivered || booking.deliveryDate !== todayKey)) {
      return false;
    }
    if (period === "upcoming" && (booking.delivered || booking.deliveryDate <= todayKey)) {
      return false;
    }
    if (period === "past" && (booking.delivered || booking.deliveryDate >= todayKey)) {
      return false;
    }
    if (period === "date" && selectedDate?.trim() && booking.deliveryDate !== selectedDate.trim()) {
      return false;
    }
    if (normalizedModel !== "ALL" && booking.bikeModel.trim().toUpperCase() !== normalizedModel) {
      return false;
    }
    if (!needle) return true;
    const statusText = booking.delivered ? "delivered" : "pending";
    return `${booking.customerName} ${booking.bikeModel} ${booking.colour} ${booking.soldBy} ${booking.chassisNumber} ${booking.deliveryDate} ${statusText}`
      .toLowerCase()
      .includes(needle);
  });
}

/** Suggest unique bike models, colours, and chassis numbers from stock and existing bookings. */
export function extractBookingSuggestions(
  items: readonly Item[],
  bookings: readonly BookingRecord[],
) {
  const bikes = items.filter((item) => item.kind === "bike");
  const modelSet = new Set<string>([
    ...bikes.map((bike) => bike.name.trim().toUpperCase()).filter(Boolean),
    ...bookings.map((booking) => booking.bikeModel.trim().toUpperCase()).filter(Boolean),
    ...HERO_BIKE_SUGGESTIONS,
  ]);
  const colourSet = new Set<string>([
    ...bikes.map((bike) => toTitleCase(bike.colour)).filter(Boolean),
    ...bookings.map((booking) => toTitleCase(booking.colour)).filter(Boolean),
    ...HERO_COLOUR_SUGGESTIONS,
  ]);
  const chassisSet = new Set<string>(
    bikes.map((bike) => (bike.vin ?? "").trim().toUpperCase()).filter(Boolean),
  );

  return {
    models: Array.from(modelSet),
    colours: Array.from(colourSet),
    chassisNumbers: Array.from(chassisSet),
  };
}

function matchesBikeModel(bike: Item, targetModelUpper: string): boolean {
  return (
    bike.name.trim().toUpperCase() === targetModelUpper ||
    bike.model.trim().toUpperCase() === targetModelUpper
  );
}

/** Check whether a booked bike model + colour is available in Bikes Inventory stock. */
export function checkBookingBikeAvailability(
  items: readonly Item[],
  input: Pick<BookingInput, "bikeModel" | "colour" | "chassisNumber">,
): BookingAvailability {
  const targetModel = capitalizeText(input.bikeModel);
  const targetColour = input.colour.trim().toLowerCase();
  const targetChassis = (input.chassisNumber ?? "").trim().toUpperCase();
  if (!targetModel || !targetColour) {
    return { available: false, matchedBike: null, totalStockForColor: 0, availableColours: [] };
  }

  const inStockModelBikes = items.filter(
    (item) => item.kind === "bike" && item.quantity > 0 && matchesBikeModel(item, targetModel),
  );
  const availableColours = Array.from(
    new Set(inStockModelBikes.map((bike) => toTitleCase(bike.colour)).filter(Boolean)),
  );
  const colourMatches = inStockModelBikes.filter(
    (bike) => bike.colour.trim().toLowerCase() === targetColour,
  );
  const exactChassisMatch = targetChassis
    ? (colourMatches.find((bike) => (bike.vin ?? "").trim().toUpperCase() === targetChassis) ??
      inStockModelBikes.find((bike) => (bike.vin ?? "").trim().toUpperCase() === targetChassis))
    : undefined;
  const matchedBike = exactChassisMatch ?? colourMatches[0] ?? null;
  const totalStockForColor = colourMatches.reduce((sum, bike) => sum + bike.quantity, 0);

  return {
    available: matchedBike !== null,
    matchedBike,
    totalStockForColor,
    availableColours,
  };
}

/** Build a clear denial message explaining why an out-of-stock booking cannot reserve inventory. */
export function formatBookingUnavailableMessage(
  bikeModel: string,
  colour: string,
  availability: BookingAvailability,
): string {
  const modelUpper = capitalizeText(bikeModel);
  const colourTitle = toTitleCase(colour);
  const hint = availability.availableColours.length
    ? ` In stock for ${modelUpper}: ${availability.availableColours.join(", ")}.`
    : "";
  return `${modelUpper} (${colourTitle}) is not available in Bikes Inventory stock.${hint}`;
}

export type BookingCalendarDateField = "delivery" | "booked";

export interface BookingModelColorBucket {
  key: string;
  bikeModel: string;
  colour: string;
  label: string;
  shortLabel: string;
  count: number;
  deliveredCount: number;
  pendingCount: number;
  advanceTotal: number;
  bookings: BookingRecord[];
}

export interface BookingDaySummary {
  dateKey: string;
  dateField: BookingCalendarDateField;
  totalBookings: number;
  deliveredCount: number;
  pendingCount: number;
  totalAdvance: number;
  buckets: BookingModelColorBucket[];
  matchingBookings: BookingRecord[];
}

/** Parse a YYYY-MM-DD date string into a local Date, or return undefined when invalid. */
export function parseBookingDateKey(dateKey: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return undefined;
  }
  return parsed;
}

/** Resolve the YYYY-MM-DD calendar date key for a booking by delivery date or booked date. */
export function resolveBookingCalendarDateKey(
  booking: Pick<BookingRecord, "deliveryDate" | "createdAt">,
  dateField: BookingCalendarDateField = "delivery",
): string {
  if (dateField === "delivery") {
    return booking.deliveryDate.trim();
  }
  const created = new Date(booking.createdAt);
  if (Number.isNaN(created.getTime())) return "";
  return formatLocalDateInput(created);
}

/** Collect unique local Date instances that have at least one booking for the chosen date field. */
export function extractBookedCalendarDates(
  bookings: readonly BookingRecord[],
  dateField: BookingCalendarDateField = "delivery",
): Date[] {
  const uniqueKeys = new Set<string>();
  for (const booking of bookings) {
    const key = resolveBookingCalendarDateKey(booking, dateField);
    if (key) uniqueKeys.add(key);
  }
  return Array.from(uniqueKeys)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => parseBookingDateKey(key))
    .filter((date): date is Date => Boolean(date));
}

/** Filter bookings on a calendar date and sort model + colour buckets alphabetically. */
export function summarizeBookingsByDate(
  bookings: readonly BookingRecord[],
  dateKey: string,
  dateField: BookingCalendarDateField = "delivery",
): BookingDaySummary {
  const normalizedDateKey = dateKey.trim();
  const matching = bookings
    .filter((booking) => resolveBookingCalendarDateKey(booking, dateField) === normalizedDateKey)
    .slice()
    .sort((a, b) => {
      const modelCmp = capitalizeText(a.bikeModel).localeCompare(capitalizeText(b.bikeModel));
      if (modelCmp !== 0) return modelCmp;
      const colourCmp = toTitleCase(a.colour).localeCompare(toTitleCase(b.colour));
      if (colourCmp !== 0) return colourCmp;
      return a.customerName.localeCompare(b.customerName);
    });

  const bucketMap = new Map<string, BookingModelColorBucket>();
  let deliveredCount = 0;
  let totalAdvance = 0;

  for (const booking of matching) {
    const bikeModel = capitalizeText(booking.bikeModel) || "UNSPECIFIED";
    const colour = toTitleCase(booking.colour) || "Standard";
    const bucketKey = `${bikeModel}::${colour.toLowerCase()}`;
    const existing = bucketMap.get(bucketKey);

    if (booking.delivered) deliveredCount += 1;
    totalAdvance += booking.advancePayment;

    if (existing) {
      existing.count += 1;
      existing.deliveredCount += booking.delivered ? 1 : 0;
      existing.pendingCount += booking.delivered ? 0 : 1;
      existing.advanceTotal += booking.advancePayment;
      existing.bookings.push(booking);
    } else {
      bucketMap.set(bucketKey, {
        key: bucketKey,
        bikeModel,
        colour,
        label: `${bikeModel} · ${colour}`,
        shortLabel: `${bikeModel} (${colour})`,
        count: 1,
        deliveredCount: booking.delivered ? 1 : 0,
        pendingCount: booking.delivered ? 0 : 1,
        advanceTotal: booking.advancePayment,
        bookings: [booking],
      });
    }
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) => {
    const modelCmp = a.bikeModel.localeCompare(b.bikeModel);
    if (modelCmp !== 0) return modelCmp;
    return a.colour.localeCompare(b.colour);
  });

  return {
    dateKey: normalizedDateKey,
    dateField,
    totalBookings: matching.length,
    deliveredCount,
    pendingCount: matching.length - deliveredCount,
    totalAdvance,
    buckets,
    matchingBookings: matching,
  };
}
