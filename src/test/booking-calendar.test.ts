import { describe, expect, it } from "vitest";
import {
  extractBookedCalendarDates,
  parseBookingDateKey,
  resolveBookingCalendarDateKey,
  summarizeBookingsByDate,
  type BookingRecord,
} from "@/lib/bookings";

const bookingsFixture: BookingRecord[] = [
  {
    id: "b1",
    customerName: "Zoya Khan",
    bikeModel: "XPULSE 200 4V",
    colour: "Matte Nexus Blue",
    deliveryDate: "2026-12-20",
    soldBy: "IDFC",
    advancePayment: 15000,
    chassisNumber: "",
    delivered: false,
    inventoryId: null,
    stockDeducted: false,
    createdAt: "2026-12-12T06:00:00.000Z",
    deliveredAt: null,
  },
  {
    id: "b2",
    customerName: "Vikram Singh",
    bikeModel: "splendor plus",
    colour: "matte grey",
    deliveryDate: "2026-12-20",
    soldBy: "Cash",
    advancePayment: 5000,
    chassisNumber: "MBLHA11AA12345678",
    delivered: true,
    inventoryId: "bike-1",
    stockDeducted: true,
    createdAt: "2026-12-12T07:00:00.000Z",
    deliveredAt: "2026-12-20T09:00:00.000Z",
  },
  {
    id: "b3",
    customerName: "Amit Patel",
    bikeModel: "SPLENDOR PLUS",
    colour: "Black",
    deliveryDate: "2026-12-20",
    soldBy: "Hero",
    advancePayment: 7000,
    chassisNumber: "",
    delivered: false,
    inventoryId: "bike-2",
    stockDeducted: true,
    createdAt: "2026-12-11T08:00:00.000Z",
    deliveredAt: null,
  },
  {
    id: "b4",
    customerName: "Deepak Yadav",
    bikeModel: "SPLENDOR PLUS",
    colour: "black",
    deliveryDate: "2026-12-20",
    soldBy: "Shriram",
    advancePayment: 8000,
    chassisNumber: "",
    delivered: false,
    inventoryId: "bike-2",
    stockDeducted: true,
    createdAt: "2026-12-12T08:30:00.000Z",
    deliveredAt: null,
  },
  {
    id: "b5",
    customerName: "Neha Joshi",
    bikeModel: "DESTINI 125",
    colour: "Red",
    deliveryDate: "2026-12-22",
    soldBy: "Cash",
    advancePayment: 4000,
    chassisNumber: "",
    delivered: false,
    inventoryId: null,
    stockDeducted: false,
    createdAt: "2026-12-12T09:15:00.000Z",
    deliveredAt: null,
  },
];

describe("booking calendar date helpers", () => {
  it("groups a selected delivery date into buckets sorted alphabetically by Bike Model and Color", () => {
    const summary = summarizeBookingsByDate(bookingsFixture, "2026-12-20", "delivery");

    expect(summary.totalBookings).toBe(4);
    expect(summary.deliveredCount).toBe(1);
    expect(summary.pendingCount).toBe(3);
    expect(summary.totalAdvance).toBe(35000);
    expect(summary.buckets.map((bucket) => `${bucket.bikeModel} :: ${bucket.colour}`)).toEqual([
      "SPLENDOR PLUS :: Black",
      "SPLENDOR PLUS :: Matte Grey",
      "XPULSE 200 4V :: Matte Nexus Blue",
    ]);

    const blackSplendor = summary.buckets[0];
    expect(blackSplendor?.count).toBe(2);
    expect(blackSplendor?.advanceTotal).toBe(15000);
    expect(blackSplendor?.bookings.map((b) => b.customerName)).toEqual([
      "Amit Patel",
      "Deepak Yadav",
    ]);
  });

  it("switches to booked creation date mode cleanly and returns sorted buckets", () => {
    const summary = summarizeBookingsByDate(bookingsFixture, "2026-12-12", "booked");

    expect(summary.totalBookings).toBe(4);
    expect(summary.buckets.map((bucket) => `${bucket.bikeModel} :: ${bucket.colour}`)).toEqual([
      "DESTINI 125 :: Red",
      "SPLENDOR PLUS :: Black",
      "SPLENDOR PLUS :: Matte Grey",
      "XPULSE 200 4V :: Matte Nexus Blue",
    ]);
  });

  it("extracts unique valid booked dates sorted ascending", () => {
    expect(parseBookingDateKey("2026-02-30")).toBeUndefined();
    expect(resolveBookingCalendarDateKey(bookingsFixture[0]!, "delivery")).toBe("2026-12-20");

    const deliveryDates = extractBookedCalendarDates(bookingsFixture, "delivery");
    expect(deliveryDates).toEqual([new Date(2026, 11, 20), new Date(2026, 11, 22)]);

    const bookedDates = extractBookedCalendarDates(bookingsFixture, "booked");
    expect(bookedDates).toEqual([new Date(2026, 11, 11), new Date(2026, 11, 12)]);
  });
});
