import { useAnimatedNumber, useInView } from "@/hooks/use-animated-number";
import { money } from "@/lib/inventory";
import { cn } from "@/lib/utils";

/** Render a number that counts from 0 whenever it enters the user's viewport. */
export function AnimatedNumber({
  value,
  currency = false,
  decimals = 0,
  durationMs = 1000,
  replayKey,
  className,
}: {
  value: number;
  currency?: boolean | undefined;
  decimals?: number | undefined;
  durationMs?: number | undefined;
  replayKey?: string | number | undefined;
  className?: string | undefined;
}) {
  const { ref, inView } = useInView<HTMLSpanElement>();
  const animated = useAnimatedNumber(value, {
    active: inView,
    resetOnInactive: true,
    replayKey,
    durationMs,
  });

  const formatValue = (raw: number) => {
    if (currency) return money(Math.round(raw));
    if (decimals > 0) return Number(raw.toFixed(decimals)).toLocaleString("en-IN");
    return Math.round(raw).toLocaleString("en-IN");
  };

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      <span aria-hidden="true">{formatValue(animated)}</span>
      <span className="sr-only">{formatValue(value)}</span>
    </span>
  );
}
