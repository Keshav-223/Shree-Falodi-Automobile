import { describe, expect, it } from "vitest";
import { formatBikeCategory, readBikeCategory, writeBikeCategory } from "@/lib/bike-category";

describe("Motorcycle category choices", () => {
  it("saves DRS and DSS selections", () => {
    expect(writeBikeCategory("DRS", "None")).toBe("DRS");
    expect(writeBikeCategory("DSS", "None")).toBe("DSS");
  });
  it("saves either ABS selection alongside the system", () => {
    expect(writeBikeCategory("DRS", "Dual Channel ABS")).toBe("DRS · Dual Channel ABS");
    expect(writeBikeCategory("DSS", "Single Channel ABS")).toBe("DSS · Single Channel ABS");
  });
  it("allows None for either or both groups", () => {
    expect(writeBikeCategory("None", "None")).toBe("None");
    expect(writeBikeCategory("None", "Dual Channel ABS")).toBe("Dual Channel ABS");
  });
  it("restores both saved choices for editing, including legacy Chanel spelling", () => {
    expect(readBikeCategory("DSS · Single Channel ABS")).toEqual({
      system: "DSS",
      abs: "Single Channel ABS",
    });
    expect(readBikeCategory("DRS · Dual Chanel ABS")).toEqual({
      system: "DRS",
      abs: "Dual Channel ABS",
    });
    expect(readBikeCategory("None")).toEqual({ system: "None", abs: "None" });
  });
  it("formats stored categories for bike table rows", () => {
    expect(formatBikeCategory("")).toBe("");
    expect(formatBikeCategory("None")).toBe("");
    expect(formatBikeCategory("DRS · Dual Chanel ABS")).toBe("DRS · Dual Channel ABS");
    expect(formatBikeCategory("DSS")).toBe("DSS");
    expect(formatBikeCategory("Commuter")).toBe("Commuter");
  });
  it("rejects choices outside the requested groups", () => {
    expect(() => writeBikeCategory("Other", "None")).toThrow();
    expect(() => writeBikeCategory("DRS", "Other")).toThrow();
  });
});
