import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { summarizeBikes } from "@/lib/bike-summary";
import type { Item } from "@/lib/inventory";
import { useAnimatedNumber, useInView } from "@/hooks/use-animated-number";
import { AnimatedNumber } from "./animated-number";

const colours = [
  "var(--primary)",
  "var(--info)",
  "var(--success)",
  "var(--warning)",
  "var(--foreground)",
];

function ModelStock({
  name,
  quantity,
  maximum,
  colour,
}: {
  name: string;
  quantity: number;
  maximum: number;
  colour: string;
}) {
  const { ref, inView } = useInView<HTMLLIElement>();
  const animated = useAnimatedNumber(quantity, { active: inView, resetOnInactive: true });
  return (
    <li ref={ref}>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <span className="min-w-0 break-words text-sm font-medium">{name}</span>
        <span className="shrink-0 text-lg font-semibold tabular-nums">
          <span aria-hidden="true">{Math.round(animated).toLocaleString("en-IN")}</span>
          <span className="sr-only">{quantity.toLocaleString("en-IN")}</span>
        </span>
      </div>
      <svg width="100%" height="8" aria-hidden="true" className="block">
        <rect width="100%" height="8" rx="3" fill="var(--border)" />
        <rect width={`${(animated / maximum) * 100}%`} height="8" rx="3" fill={colour} />
      </svg>
    </li>
  );
}

export function BikeStockChart({
  items,
  loading,
  error,
}: {
  items: Item[];
  loading: boolean;
  error: boolean;
}) {
  const { ref, inView } = useInView<HTMLElement>();
  const { total, models } = summarizeBikes(items);
  const animatedTotal = useAnimatedNumber(loading || error ? 0 : total, {
    active: inView,
    resetOnInactive: true,
  });
  const maximum = Math.max(1, ...models.map((model) => model.quantity));
  const chartData = total > 0 ? models : [{ name: "Empty", quantity: 1 }];
  return (
    <section
      ref={ref}
      aria-label="Bike inventory summary"
      className="mb-6 border-y border-border py-6"
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Inventory by model</h2>
        <span className="text-sm text-muted-foreground">
          <AnimatedNumber value={models.length} /> models
        </span>
      </div>
      <div className="grid items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="relative mx-auto h-[220px] w-[220px]" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="quantity"
                nameKey="name"
                innerRadius={82}
                outerRadius={102}
                startAngle={90}
                endAngle={-270}
                stroke="var(--background)"
                strokeWidth={3}
                isAnimationActive={false}
              >
                {chartData.map((model, index) => (
                  <Cell
                    key={model.name}
                    fill={total > 0 ? colours[index % colours.length] : "var(--border)"}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-semibold tabular-nums">
              {loading || error ? "—" : Math.round(animatedTotal).toLocaleString("en-IN")}
            </span>
            <span className="mt-1 text-sm text-muted-foreground">Total inventory</span>
          </div>
        </div>
        <div className="min-w-0">
          <p className="sr-only">
            Total inventory: {loading || error ? "Unavailable" : total} bikes
          </p>
          {loading || error ? (
            <p className="text-sm text-muted-foreground">
              {error ? "Inventory unavailable" : "Loading inventory…"}
            </p>
          ) : !models.length ? (
            <p className="text-sm text-muted-foreground">No bike models in inventory.</p>
          ) : (
            <ul className="grid gap-4" aria-label="Available bikes by model">
              {models.map((model, index) => (
                <ModelStock
                  key={model.name}
                  name={model.name}
                  quantity={model.quantity}
                  maximum={maximum}
                  colour={colours[index % colours.length] ?? "var(--primary)"}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
