import { describe, expect, it } from "vitest";
import { summarizeBikes } from "@/lib/bike-summary";

describe("Bike inventory chart totals", () => {
  it("counts total bike units without including spare parts", () => {
    expect(
      summarizeBikes([
        { kind: "bike", model: "Splendor", name: "Splendor", quantity: 3 },
        { kind: "bike", model: "HF Deluxe", name: "HF Deluxe", quantity: 2 },
        { kind: "part", model: "Splendor", name: "Brake pad", quantity: 20 },
      ]).total,
    ).toBe(5);
  });
  it("combines entries for the same bike model", () => {
    expect(
      summarizeBikes([
        { kind: "bike", model: "Splendor", name: "Black Splendor", quantity: 3 },
        { kind: "bike", model: " splendor ", name: "Red Splendor", quantity: 2 },
      ]).models,
    ).toEqual([{ name: "SPLENDOR", quantity: 5 }]);
  });
  it("includes every model, including models with no available bikes", () => {
    expect(
      summarizeBikes([{ kind: "bike", model: "", name: "Xtreme", quantity: 0 }]).models,
    ).toEqual([{ name: "XTREME", quantity: 0 }]);
  });
});
