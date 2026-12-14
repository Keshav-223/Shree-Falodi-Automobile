import { describe, expect, it } from "vitest";
import {
  bookingSoldByOptions,
  checkBookingBikeAvailability,
  deleteLocalBooking,
  extractBookingSuggestions,
  filterBookings,
  formatBookingUnavailableMessage,
  loadLocalBookings,
  normalizeBookingInput,
  saveLocalBooking,
  setLocalBookingDelivered,
  summarizeBookings,
  type BookingRecord,
} from "@/lib/bookings";
import { formatLocalDateInput } from "@/lib/bike-movement";
import { adjustLocalStock, saveLocalItem } from "@/lib/local-inventory";
import { extractSales } from "@/lib/sales";
import type { Item } from "@/lib/inventory";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function createSampleBookings(referenceDate = new Date(2026, 11, 10, 12, 0, 0)): BookingRecord[] {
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
      id: "booking-1",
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
      id: "booking-2",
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
      id: "booking-3",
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
      id: "booking-4",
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
      id: "booking-5",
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

describe("Bookings helpers and persistence", () => {
  it("normalizes and validates customer booking inputs and rejects past delivery dates", () => {
    const refDate = new Date(2026, 11, 10, 12, 0, 0);
    expect(bookingSoldByOptions).toEqual(["Cash", "IDFC", "Hero", "Shriram"]);

    expect(
      normalizeBookingInput(
        {
          customerName: "  rohan verma ",
          bikeModel: " splendor plus ",
          colour: " matte grey ",
          deliveryDate: "2026-12-15",
          soldBy: "idfc",
          advancePayment: "15000",
          chassisNumber: " mblha11a126000411 ",
        },
        refDate,
      ),
    ).toEqual({
      customerName: "Rohan Verma",
      bikeModel: "SPLENDOR PLUS",
      colour: "Matte Grey",
      deliveryDate: "2026-12-15",
      soldBy: "IDFC",
      advancePayment: 15000,
      chassisNumber: "MBLHA11A126000411",
    });

    // Today's delivery date is allowed
    expect(
      normalizeBookingInput(
        {
          customerName: "Amit",
          bikeModel: "HF DELUXE",
          colour: "Black",
          deliveryDate: "2026-12-10",
          soldBy: "Cash",
          advancePayment: "0",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toMatchObject({
      deliveryDate: "2026-12-10",
      advancePayment: 0,
      chassisNumber: "",
    });

    // Past delivery dates are rejected
    expect(() =>
      normalizeBookingInput(
        {
          customerName: "Amit",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-12-09",
          soldBy: "Cash",
          advancePayment: "5000",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toThrow("Delivery Date cannot be in the past.");

    expect(() =>
      normalizeBookingInput(
        {
          customerName: "   ",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-12-15",
          soldBy: "Cash",
          advancePayment: "5000",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toThrow("Please enter Name of Customer.");

    expect(() =>
      normalizeBookingInput(
        {
          customerName: "Amit",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-02-30",
          soldBy: "Cash",
          advancePayment: "5000",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toThrow("Please select a valid Delivery Date.");

    expect(() =>
      normalizeBookingInput(
        {
          customerName: "Amit",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-12-15",
          soldBy: "Unknown",
          advancePayment: "5000",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toThrow("Please select a Sold by option.");

    expect(() =>
      normalizeBookingInput(
        {
          customerName: "Amit",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-12-15",
          soldBy: "Hero",
          advancePayment: "-100",
          chassisNumber: "",
        },
        refDate,
      ),
    ).toThrow("Please enter a valid Advance Payment (0 or more).");
  });

  it("saves, updates, and deletes bookings in local storage cleanly", () => {
    const storage = createMemoryStorage();
    const refDate = new Date(2026, 11, 10, 12, 0, 0);

    expect(loadLocalBookings(storage)).toEqual([]);

    expect(() =>
      saveLocalBooking(
        {
          customerName: "Past Customer",
          bikeModel: "SPLENDOR PLUS",
          colour: "Black",
          deliveryDate: "2026-12-08",
          soldBy: "Cash",
          advancePayment: "5000",
          chassisNumber: "",
        },
        undefined,
        storage,
        refDate,
      ),
    ).toThrow("Delivery Date cannot be in the past.");

    const createdList = saveLocalBooking(
      {
        customerName: "keshav sharma",
        bikeModel: "karizma xmr",
        colour: "yellow",
        deliveryDate: "2026-12-18",
        soldBy: "Shriram",
        advancePayment: "20000",
        chassisNumber: "mblkar123",
      },
      undefined,
      storage,
      refDate,
    );
    expect(createdList).toHaveLength(1);
    const created = createdList[0];
    expect(created?.customerName).toBe("Keshav Sharma");
    expect(created?.delivered).toBe(false);

    const markedDelivered = setLocalBookingDelivered(created!.id, true, storage, refDate);
    expect(markedDelivered.find((b) => b.id === created!.id)).toMatchObject({
      delivered: true,
      deliveredAt: refDate.toISOString(),
    });

    const markedPending = setLocalBookingDelivered(created!.id, false, storage, refDate);
    expect(markedPending.find((b) => b.id === created!.id)).toMatchObject({
      delivered: false,
      deliveredAt: null,
    });

    const updated = saveLocalBooking(
      {
        customerName: "keshav sharma",
        bikeModel: "karizma xmr",
        colour: "matte black",
        deliveryDate: "2026-12-19",
        soldBy: "IDFC",
        advancePayment: "25000",
        chassisNumber: "mblkar999",
        delivered: true,
      },
      created!.id,
      storage,
      refDate,
    );
    expect(updated.find((b) => b.id === created!.id)).toMatchObject({
      colour: "Matte Black",
      soldBy: "IDFC",
      advancePayment: 25000,
      chassisNumber: "MBLKAR999",
      delivered: true,
    });

    const afterDelete = deleteLocalBooking(created!.id, storage);
    expect(afterDelete).toHaveLength(0);
    expect(loadLocalBookings(storage)).toHaveLength(0);
  });

  it("summarizes and filters bookings by search, model, delivery period, and delivered status", () => {
    const refDate = new Date(2026, 11, 10, 12, 0, 0);
    const bookings = createSampleBookings(refDate);

    expect(summarizeBookings(bookings, refDate)).toEqual({
      totalBookings: 5,
      pendingBookings: 4,
      deliveredBookings: 1,
      todayDeliveries: 1,
      upcomingDeliveries: 3,
      totalAdvance: 72000,
      uniqueModels: 5,
    });

    expect(filterBookings(bookings, "", "all", "today", refDate)).toHaveLength(1);
    expect(filterBookings(bookings, "", "all", "upcoming", refDate)).toHaveLength(3);
    expect(filterBookings(bookings, "", "all", "pending", refDate)).toHaveLength(4);
    expect(filterBookings(bookings, "", "all", "delivered", refDate)).toHaveLength(1);
    expect(filterBookings(bookings, "", "all", "delivered", refDate)[0]?.customerName).toBe(
      "Rajeshwari Devi",
    );
    expect(filterBookings(bookings, "", "SPLENDOR PLUS")).toHaveLength(1);
    expect(filterBookings(bookings, "idfc")).toHaveLength(1);
    expect(filterBookings(bookings, "mblja06a126000414")).toHaveLength(1);
    expect(filterBookings(bookings, "", "all", "date", refDate, "2026-12-12")).toHaveLength(1);
  });

  it("extracts model, colour, and chassis suggestions from bike stock and bookings", () => {
    const items: Item[] = [
      {
        id: "b1",
        owner_id: null,
        kind: "bike",
        name: "MAVERICK 440",
        sku: null,
        category: "DRS",
        model: "MAVERICK 440",
        variant: "",
        colour: "Fearless Red",
        engine_cc: 440,
        vin: "MBLMV440123",
        engine_number: "MV123",
        quantity: 2,
        purchase_price: 0,
        selling_price: 199000,
        supplier: "",
        arrival_date: "2026-12-10",
        created_at: "2026-12-10T10:00:00Z",
        updated_at: "2026-12-10T10:00:00Z",
        updated_by: null,
        updated_by_name: null,
      },
    ];
    const suggestions = extractBookingSuggestions(items, createSampleBookings());
    expect(suggestions.models).toContain("MAVERICK 440");
    expect(suggestions.colours).toContain("Fearless Red");
    expect(suggestions.chassisNumbers).toContain("MBLMV440123");
  });

  it("checks bike stock availability by model and colour, deducts available stock as Booked, and never logs bookings as sales", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem(
      {
        kind: "bike",
        name: "SPLENDOR PLUS",
        sku: null,
        category: "DRS",
        model: "SPLENDOR PLUS",
        variant: "XTEC",
        colour: "Black",
        engine_cc: 97,
        vin: null,
        engine_number: null,
        quantity: 3,
        purchase_price: 0,
        selling_price: 0,
        supplier: "",
        arrival_date: "2026-12-10",
      },
      undefined,
      storage,
    );
    saveLocalItem(
      {
        kind: "bike",
        name: "XPULSE 200 4V",
        sku: null,
        category: "DRS",
        model: "XPULSE 200 4V",
        variant: "",
        colour: "White",
        engine_cc: 199,
        vin: null,
        engine_number: null,
        quantity: 0,
        purchase_price: 0,
        selling_price: 0,
        supplier: "",
        arrival_date: "2026-12-10",
      },
      undefined,
      storage,
    );

    const storeAfterSeed = saveLocalItem(
      {
        kind: "part",
        name: "SPLENDOR PLUS Part",
        sku: "PART-01",
        category: "",
        model: "SPLENDOR PLUS",
        variant: "",
        colour: "Blue",
        engine_cc: 0,
        vin: null,
        engine_number: null,
        quantity: 10,
        purchase_price: 0,
        selling_price: 200,
        supplier: "Hero",
        arrival_date: "2026-12-10",
      },
      undefined,
      storage,
    );
    const items = storeAfterSeed.items;

    const match = checkBookingBikeAvailability(items, {
      bikeModel: "splendor plus",
      colour: "black",
      chassisNumber: "",
    });
    expect(match.available).toBe(true);
    expect(match.totalStockForColor).toBe(3);
    expect(match.matchedBike?.id).toBe(added.items[0]?.id);

    const wrongColour = checkBookingBikeAvailability(items, {
      bikeModel: "SPLENDOR PLUS",
      colour: "Blue",
      chassisNumber: "",
    });
    expect(wrongColour.available).toBe(false);
    expect(wrongColour.matchedBike).toBeNull();
    expect(wrongColour.availableColours).toEqual(["Black"]);
    expect(formatBookingUnavailableMessage("SPLENDOR PLUS", "Blue", wrongColour)).toBe(
      "SPLENDOR PLUS (Blue) is not available in Bikes Inventory stock. In stock for SPLENDOR PLUS: Black.",
    );

    const zeroStock = checkBookingBikeAvailability(items, {
      bikeModel: "XPULSE 200 4V",
      colour: "White",
      chassisNumber: "",
    });
    expect(zeroStock.available).toBe(false);
    expect(zeroStock.availableColours).toEqual([]);

    const deductedStore = adjustLocalStock(
      match.matchedBike!.id,
      match.matchedBike!.quantity,
      -1,
      storage,
      {
        addedBy: "Rohit Verma",
        action: "Booked",
      },
    );
    expect(deductedStore.items.find((i) => i.id === match.matchedBike!.id)?.quantity).toBe(2);
    expect(deductedStore.movements[0]).toMatchObject({
      action: "Booked",
      change: -1,
      quantity_after: 2,
      modified_by_name: "Rohit Verma",
    });
    expect(extractSales(deductedStore.movements, deductedStore.items)).toHaveLength(0);
  });
});
