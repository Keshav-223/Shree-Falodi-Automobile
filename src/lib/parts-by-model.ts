import type { Item } from "@/lib/inventory";

export interface ModelPartsGroup {
  model: string;
  parts: Item[];
  availableCount: number;
  totalUnits: number;
}

/**
 * Group spare parts by normalized uppercase compatible bike model and sort
 * each group with available parts first.
 */
export function groupPartsByModel(items: readonly Item[], modelQuery = ""): ModelPartsGroup[] {
  const groups = new Map<string, Item[]>();
  const needle = modelQuery.trim().toUpperCase();

  for (const item of items) {
    if (item.kind !== "part") continue;
    const model = (item.model.trim() || "OTHER").toUpperCase();
    if (needle && !model.includes(needle)) continue;
    const existing = groups.get(model);
    if (existing) existing.push(item);
    else groups.set(model, [item]);
  }

  return Array.from(groups, ([model, parts]) => {
    const sortedParts = [...parts].sort(
      (a, b) => Number(b.quantity > 0) - Number(a.quantity > 0) || a.name.localeCompare(b.name),
    );
    return {
      model,
      parts: sortedParts,
      availableCount: sortedParts.filter((part) => part.quantity > 0).length,
      totalUnits: sortedParts.reduce((sum, part) => sum + part.quantity, 0),
    };
  }).sort((a, b) => a.model.localeCompare(b.model));
}
