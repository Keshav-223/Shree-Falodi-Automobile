import { describe, expect, it } from "vitest";
import {
  bikeSaleSoldByOptions,
  evaluateBikeMovement,
  formatLocalDateInput,
  formatMovementAction,
  resolveMovementTimestamp,
  validateAddedBy,
  validateRequiredSaleDetails,
} from "@/lib/bike-movement";
import { adjustLocalStock, saveLocalItem } from "@/lib/local-inventory";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("Bike movement calculations", () => {
  it("computes incoming and outgoing stock transitions", () => {
    expect(evaluateBikeMovement(1, "out", 1)).toEqual({
      valid: true,
      quantity: 1,
      delta: -1,
      nextStock: 0,
      error: null,
    });
    expect(evaluateBikeMovement(1, "in", 1)).toEqual({
      valid: true,
      quantity: 1,
      delta: 1,
      nextStock: 2,
      error: null,
    });
  });

  it("rejects invalid quantities and stock going below zero", () => {
    expect(evaluateBikeMovement(1, "out", 2).valid).toBe(false);
    expect(evaluateBikeMovement(1, "in", 0).valid).toBe(false);
    expect(evaluateBikeMovement(1, "in", 1.5).valid).toBe(false);
  });

  it("requires a non-empty Added by name and normalizes it while preserving Sold by presets", () => {
    expect(() => validateAddedBy("")).toThrow("Please enter who added this movement.");
    expect(() => validateAddedBy("   ")).toThrow("Please enter who added this movement.");
    expect(validateAddedBy("  kESHAV kumar ")).toBe("Keshav Kumar");
    expect(bikeSaleSoldByOptions).toEqual(["Cash", "Hero", "IDFC", "Shriram"]);
    expect(validateAddedBy("idfc")).toBe("IDFC");
    expect(validateAddedBy("Cash")).toBe("Cash");
    expect(validateAddedBy("hero")).toBe("Hero");
    expect(validateAddedBy("shriram")).toBe("Shriram");
  });

  it("formats movement actions from the stock delta", () => {
    expect(formatMovementAction(1)).toBe("Stock in");
    expect(formatMovementAction(-1)).toBe("Stock out");
    expect(formatMovementAction(0)).toBe("Updated");
  });

  it("requires Added by on bike movements and records per-event attribution", () => {
    const storage = createMemoryStorage();
    const added = saveLocalItem(
      {
        kind: "bike",
        name: "SPLENDOR PLUS",
        sku: null,
        category: "DRS",
        model: "SPLENDOR PLUS",
        variant: "",
        colour: "Matte Grey",
        engine_cc: 0,
        vin: null,
        engine_number: null,
        quantity: 1,
        purchase_price: 0,
        selling_price: 0,
        supplier: "",
        arrival_date: "2026-12-10",
      },
      undefined,
      storage,
    );
    const id = added.items[0]!.id;

    expect(() => adjustLocalStock(id, 1, -1, storage, { addedBy: "   " })).toThrow(
      "Please enter who added this movement.",
    );

    const first = adjustLocalStock(id, 1, 2, storage, { addedBy: "  kESHAV kumar " });
    expect(first.items[0]?.quantity).toBe(3);
    expect(first.items[0]?.updated_by_name).toBe("Keshav Kumar");
    expect(first.movements[0]?.action).toBe("Stock in");
    expect(first.movements[0]?.modified_by_name).toBe("Keshav Kumar");

    const second = adjustLocalStock(id, 3, -1, storage, { addedBy: "rahul" });
    expect(second.items[0]?.quantity).toBe(2);
    expect(second.items[0]?.updated_by_name).toBe("Rahul");
    expect(second.movements[0]?.action).toBe("Stock out");
    expect(second.movements[0]?.modified_by_name).toBe("Rahul");
    expect(second.movements[1]?.modified_by_name).toBe("Keshav Kumar");
  });

  it("resolves custom and current sale dates and orders backdated movements chronologically", () => {
    const refNow = new Date(2026, 11, 10, 11, 25, 0);
    expect(formatLocalDateInput(refNow)).toBe("2026-12-10");
    expect(resolveMovementTimestamp("2026-12-10", refNow)).toBe(refNow.toISOString());

    const backdatedIso = resolveMovementTimestamp("2026-12-08", refNow);
    const backdated = new Date(backdatedIso);
    expect(backdated.getFullYear()).toBe(2026);
    expect(backdated.getMonth()).toBe(11);
    expect(backdated.getDate()).toBe(8);

    expect(() => resolveMovementTimestamp("2026-02-30", refNow)).toThrow(
      "Please choose a valid sale date.",
    );

    const storage = createMemoryStorage();
    const added = saveLocalItem(
      {
        kind: "bike",
        name: "SPLENDOR PLUS",
        sku: null,
        category: "DRS",
        model: "SPLENDOR PLUS",
        variant: "",
        colour: "Black",
        engine_cc: 0,
        vin: null,
        engine_number: null,
        quantity: 5,
        purchase_price: 0,
        selling_price: 0,
        supplier: "",
        arrival_date: "2026-12-10",
      },
      undefined,
      storage,
    );
    const id = added.items[0]!.id;

    const twoDaysAgo = new Date();
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
    const twoDaysAgoInput = formatLocalDateInput(twoDaysAgo);

    const updated = adjustLocalStock(id, 5, -1, storage, {
      addedBy: "keshav",
      date: twoDaysAgoInput,
    });
    expect(updated.movements[0]?.action).toBe("Added");
    expect(updated.movements[1]?.action).toBe("Stock out");
    expect(updated.movements[1]?.modified_by_name).toBe("Keshav");
    expect(formatLocalDateInput(new Date(updated.movements[1]!.created_at))).toBe(twoDaysAgoInput);
  });

  it("requires every bike sale detail except notes when recording a bike sale", () => {
    const completeDraft = {
      customerName: "Rohan Verma",
      customerPhone: "9829011223",
      customerAddress: "Phalodi",
      chassisNumber: "MBLHA11A126000001",
      engineNumber: "HA11E126000001",
      salePrice: "85000",
      paidByCustomer: "0",
      invoiceNumber: "SFA-2026-200",
      notes: "",
    };

    expect(() => validateRequiredSaleDetails(completeDraft)).not.toThrow();

    expect(() => validateRequiredSaleDetails({ ...completeDraft, customerName: "   " })).toThrow(
      "Please enter Customer name.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, customerPhone: "" })).toThrow(
      "Please enter Mobile number.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, customerAddress: "" })).toThrow(
      "Please enter Customer address.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, invoiceNumber: "" })).toThrow(
      "Please enter Invoice / Ref no.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, chassisNumber: "" })).toThrow(
      "Please enter Chassis / VIN no.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, engineNumber: "" })).toThrow(
      "Please enter Engine no.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, salePrice: "0" })).toThrow(
      "Please enter a valid Sale price greater than 0.",
    );
    expect(() => validateRequiredSaleDetails({ ...completeDraft, paidByCustomer: "" })).toThrow(
      "Please enter Paid by customer (0 or more).",
    );
  });
});
