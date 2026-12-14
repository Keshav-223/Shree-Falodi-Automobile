import { useState } from "react";
import { Bike, Package } from "lucide-react";
import { stockStatus, stockStatusTone, type Item } from "@/lib/inventory";
import { groupPartsByModel } from "@/lib/parts-by-model";
import { AnimatedNumber } from "./animated-number";

const rowColumns = "sm:grid sm:grid-cols-[minmax(0,1fr)_8rem_7rem_7.5rem] sm:items-center sm:gap-4";

export function PartsByModelPanel({ items, loading }: { items: Item[]; loading: boolean }) {
  const [modelQuery, setModelQuery] = useState("");
  const groups = groupPartsByModel(items, modelQuery);

  return (
    <section aria-label="Parts by compatible model" className="panel mt-6">
      <div className="panel-heading flex-wrap">
        <div className="flex items-center gap-2">
          <h2>Parts by Compatible Model</h2>
          <span className="status">
            <AnimatedNumber value={groups.length} /> models
          </span>
        </div>
        <div className="w-full sm:w-72">
          <input
            aria-label="Filter parts by compatible model"
            placeholder="Filter bike model (e.g. Splendor)…"
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
          />
        </div>
      </div>

      {!groups.length ? (
        <div className="empty">
          {loading
            ? "Loading parts by model…"
            : items.length
              ? "No parts match that compatible model."
              : "No spare parts added yet."}
        </div>
      ) : (
        <div className="divide-y divide-border border-t border-border">
          {groups.map((group) => (
            <div key={group.model} className="p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bike size={18} className="text-primary" />
                  <h3 className="text-lg font-semibold uppercase tracking-wide">{group.model}</h3>
                </div>
                <span className="text-sm text-muted-foreground">
                  <AnimatedNumber value={group.availableCount} replayKey={modelQuery} /> of{" "}
                  <AnimatedNumber value={group.parts.length} replayKey={modelQuery} /> available ·{" "}
                  <AnimatedNumber value={group.totalUnits} replayKey={modelQuery} /> units
                </span>
              </div>
              <div
                aria-hidden="true"
                className={`hidden px-4 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground ${rowColumns}`}
              >
                <span>Part</span>
                <span className="text-right">Price</span>
                <span className="text-right">Units</span>
                <span className="text-right">Stock</span>
              </div>
              <ul className="grid gap-2">
                {group.parts.map((part) => (
                  <li
                    key={part.id}
                    className={`grid grid-cols-1 gap-3 rounded-md border border-border bg-background px-4 py-3 transition-colors hover:border-primary/50 hover:bg-primary/8 ${rowColumns}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="item-icon">
                        <Package size={16} />
                      </span>
                      <span className="min-w-0 break-words text-base font-medium">{part.name}</span>
                    </div>
                    <div className="grid grid-cols-3 items-center gap-2 sm:contents">
                      <AnimatedNumber
                        value={part.selling_price}
                        currency
                        replayKey={modelQuery}
                        className="text-base font-semibold sm:text-right"
                      />
                      <span className="text-center text-base font-semibold tabular-nums sm:text-right">
                        <AnimatedNumber value={part.quantity} replayKey={modelQuery} />{" "}
                        {part.quantity === 1 ? "unit" : "units"}
                      </span>
                      <div className="flex justify-end">
                        <span
                          className={`status min-w-[88px] text-center ${stockStatusTone(part.quantity)}`}
                        >
                          {stockStatus(part.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
