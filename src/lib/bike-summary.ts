import type { Item } from "./inventory";

type StockItem = Pick<Item, "kind" | "model" | "name" | "quantity">;

export function summarizeBikes(items: StockItem[]) {
  const quantities = new Map<string, number>();
  for (const item of items) {
    if (item.kind !== "bike") continue;
    const model = (item.model.trim() || item.name.trim()).toUpperCase();
    quantities.set(model, (quantities.get(model) ?? 0) + item.quantity);
  }
  const models = Array.from(quantities, ([name, quantity]) => ({ name, quantity })).sort(
    (a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name),
  );
  return { models, total: models.reduce((sum, model) => sum + model.quantity, 0) };
}
