import { z } from "zod";
import type { Tables } from "@/integrations/supabase/types";
export type Item = Tables<"inventory">;
export type Movement = Tables<"stock_movements">;
export const LOW_STOCK = 2;

/** Generate a unique ID safe across both HTTPS and non-HTTPS LAN URLs. */
export function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
export const capitalizeText = (value: string) => value.trim().toUpperCase();
export const toTitleCase = (value: string) =>
  value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
export const stockStatus = (quantity: number) =>
  quantity === 0 ? "Out of stock" : quantity <= LOW_STOCK ? "Low stock" : "In stock";
export const stockStatusTone = (quantity: number) =>
  quantity === 0 ? "out" : quantity <= LOW_STOCK ? "low" : "";
export function summarizeParts(items: readonly Pick<Item, "kind" | "quantity">[]) {
  const parts = items.filter((item) => item.kind === "part");
  return {
    totalParts: parts.length,
    totalUnits: parts.reduce((sum, item) => sum + item.quantity, 0),
    lowStockCount: parts.filter((item) => item.quantity > 0 && item.quantity <= LOW_STOCK).length,
    outOfStockCount: parts.filter((item) => item.quantity === 0).length,
  };
}
export const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
export const itemSchema = z.object({
  kind: z.enum(["part", "bike"]),
  name: z.string().trim().min(1, "Name is required"),
  sku: z.string().nullable(),
  category: z.string(),
  model: z.string(),
  variant: z.string(),
  colour: z.string(),
  engine_cc: z.number().int().nonnegative(),
  vin: z.string().nullable(),
  engine_number: z.string().nullable(),
  quantity: z.number().int().nonnegative("Quantity cannot be negative"),
  purchase_price: z.number().nonnegative(),
  selling_price: z.number().nonnegative(),
  supplier: z.string(),
  arrival_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export function validateDuplicates(items: Item[], value: z.infer<typeof itemSchema>, id?: string) {
  for (const key of ["sku", "vin", "engine_number"] as const)
    if (
      value[key] &&
      items.some((i) => i.id !== id && i[key]?.toLowerCase() === value[key]?.toLowerCase())
    )
      throw new Error(
        `This ${key === "sku" ? "part number" : key === "vin" ? "chassis number" : "engine number"} already exists.`,
      );
}
