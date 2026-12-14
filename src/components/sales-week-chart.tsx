import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { useInView } from "@/hooks/use-animated-number";
import {
  summarizeSalesComparison,
  type BikeSaleRecord,
  type SalesComparisonPoint,
  type SalesComparisonRange,
} from "@/lib/sales";
import { AnimatedNumber } from "./animated-number";

const COMPARISON_RANGES: ReadonlyArray<{ value: SalesComparisonRange; label: string }> = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

function ComparisonTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload: SalesComparisonPoint }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs shadow-lg">
      <div className="font-semibold text-foreground">{point.detailLabel}</div>
      <div className="mt-1 text-muted-foreground tabular-nums">
        <span
          className={point.isCurrent ? "font-semibold text-primary" : "font-semibold text-info"}
        >
          {point.units}
        </span>{" "}
        {point.units === 1 ? "bike" : "bikes"} sold · {point.transactions}{" "}
        {point.transactions === 1 ? "sale" : "sales"}
      </div>
    </div>
  );
}

export function SalesWeekChart({
  sales,
  loading,
  referenceDate,
  height = 195,
  className,
}: {
  sales: readonly BikeSaleRecord[];
  loading: boolean;
  referenceDate?: Date;
  height?: number;
  className?: string;
}) {
  const [range, setRange] = useState<SalesComparisonRange>("week");
  const { ref, inView } = useInView<HTMLDivElement>();
  const comparison = summarizeSalesComparison(sales, range, referenceDate);

  return (
    <div
      ref={ref}
      aria-label={`${comparison.title} bike sales chart`}
      className={cn(
        "flex flex-col justify-between rounded-lg border border-border bg-background p-4",
        className,
      )}
    >
      <div className="mb-3 grid gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="text-sm font-medium text-foreground">{comparison.title}</div>
            <div className="text-xs text-muted-foreground tabular-nums">{comparison.subtitle}</div>
          </div>
          <div
            role="group"
            aria-label="Sales comparison period"
            className="inline-flex rounded-md border border-border bg-card p-0.5"
          >
            {COMPARISON_RANGES.map((option) => {
              const active = range === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRange(option.value)}
                  className={cn(
                    "cursor-pointer rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-primary/10 hover:text-primary",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground tabular-nums">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            {comparison.currentLabel}:{" "}
            {loading ? "—" : <AnimatedNumber value={comparison.currentUnits} replayKey={range} />}
          </span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground tabular-nums">
            <span className="h-2.5 w-2.5 rounded-full bg-info" />
            {comparison.periodLabel}:{" "}
            {loading ? "—" : <AnimatedNumber value={comparison.periodUnits} replayKey={range} />}
          </span>
        </div>
      </div>

      <p className="sr-only">
        {loading
          ? "Loading sales comparison chart"
          : `${comparison.currentLabel}: ${comparison.currentUnits} bikes sold. ${comparison.periodLabel}: ${comparison.periodUnits} bikes sold.`}
      </p>

      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height={height}>
          <BarChart
            key={`${range}-${inView ? "visible" : "hidden"}`}
            data={comparison.points}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 3"
              opacity={0.45}
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              domain={[0, (max: number) => Math.max(max, 2)]}
            />
            <Tooltip
              cursor={{ fill: "color-mix(in oklch, var(--primary) 8%, transparent)" }}
              content={<ComparisonTooltip />}
            />
            <Bar
              dataKey="units"
              radius={[5, 5, 0, 0]}
              maxBarSize={34}
              isAnimationActive={inView}
              animationDuration={650}
            >
              {comparison.points.map((point) => (
                <Cell key={point.key} fill={point.isCurrent ? "var(--primary)" : "var(--info)"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
