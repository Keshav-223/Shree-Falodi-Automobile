import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bike, CalendarDays } from "lucide-react";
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
import { Calendar } from "@/components/ui/calendar";
import { useInView } from "@/hooks/use-animated-number";
import {
  formatLocalDateInput,
  getCalendarMonthBounds,
  parseLocalDateValue,
} from "@/lib/bike-movement";
import {
  extractBookedCalendarDates,
  summarizeBookingsByDate,
  type BookingCalendarDateField,
  type BookingModelColorBucket,
  type BookingRecord,
} from "@/lib/bookings";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./animated-number";

const DATE_FIELD_OPTIONS: ReadonlyArray<{ value: BookingCalendarDateField; label: string }> = [
  { value: "delivery", label: "Delivery Date" },
  { value: "booked", label: "Booked On" },
];

function formatLongDate(dateKey: string): string {
  const parsed = parseLocalDateValue(dateKey);
  if (!parsed) return dateKey;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatShortChipDate(dateKey: string): string {
  const parsed = parseLocalDateValue(dateKey);
  if (!parsed) return dateKey;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function BookingBucketTooltip({
  active,
  payload,
}: {
  active?: boolean | undefined;
  payload?: ReadonlyArray<{ payload: BookingModelColorBucket }> | undefined;
}) {
  const bucket = payload?.[0]?.payload;
  if (!active || !bucket) return null;
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs shadow-lg">
      <div className="font-semibold text-foreground">{bucket.bikeModel}</div>
      <div className="text-muted-foreground">Color: {bucket.colour}</div>
      <div className="mt-1 text-muted-foreground tabular-nums">
        <span className="font-semibold text-primary">{bucket.count}</span>{" "}
        {bucket.count === 1 ? "booking" : "bookings"} · ₹
        {bucket.advanceTotal.toLocaleString("en-IN")} advance
      </div>
      <div className="mt-0.5 text-[11px] text-muted-foreground">
        {bucket.deliveredCount} delivered · {bucket.pendingCount} pending
      </div>
    </div>
  );
}

export function BookingCalendarChart({
  bookings,
  loading,
}: {
  bookings: readonly BookingRecord[];
  loading: boolean;
}) {
  const todayKey = formatLocalDateInput();
  const [dateField, setDateField] = useState<BookingCalendarDateField>("delivery");
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [displayMonth, setDisplayMonth] = useState<Date>(
    () => parseLocalDateValue(todayKey) ?? new Date(),
  );
  const { ref, inView } = useInView<HTMLElement>();

  const selectedDate = parseLocalDateValue(selectedDateKey);
  const { startMonth, endMonth } = getCalendarMonthBounds();

  const bookedDates = useMemo(
    () => extractBookedCalendarDates(bookings, dateField),
    [bookings, dateField],
  );
  const bookedDateKeys = useMemo(
    () => bookedDates.map((date) => formatLocalDateInput(date)),
    [bookedDates],
  );

  const summary = useMemo(
    () => summarizeBookingsByDate(bookings, selectedDateKey, dateField),
    [bookings, selectedDateKey, dateField],
  );

  const quickDateKeys = useMemo(() => {
    const upcomingOrToday = bookedDateKeys.filter((key) => key >= todayKey);
    const ordered = upcomingOrToday.length ? upcomingOrToday : bookedDateKeys.slice(-4).reverse();
    return Array.from(new Set([todayKey, ...ordered])).slice(0, 5);
  }, [bookedDateKeys, todayKey]);

  const nearestBookedKey = useMemo(() => {
    if (!bookedDateKeys.length) return null;
    const upcoming = bookedDateKeys.find((key) => key >= selectedDateKey);
    return upcoming ?? bookedDateKeys[bookedDateKeys.length - 1] ?? null;
  }, [bookedDateKeys, selectedDateKey]);

  function selectDateKey(nextKey: string) {
    setSelectedDateKey(nextKey);
    const parsed = parseLocalDateValue(nextKey);
    if (parsed) {
      setDisplayMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  }

  const replayKey = `${selectedDateKey}-${dateField}-${summary.totalBookings}`;

  return (
    <section ref={ref} aria-label="Bookings calendar chart" className="panel mb-5">
      <div className="panel-heading flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2>Bookings Calendar</h2>
            <span className="rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              {dateField === "delivery" ? "Delivery Date" : "Booked On"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Select a date to view that day&apos;s bike bookings sorted by Bike Model and Color.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Booking calendar date type"
            className="inline-flex rounded-md border border-border bg-background p-0.5"
          >
            {DATE_FIELD_OPTIONS.map((option) => {
              const active = dateField === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDateField(option.value)}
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
          <Link to="/bookings" className="text-xs font-medium text-primary hover:underline">
            View all bookings →
          </Link>
        </div>
      </div>

      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[auto_1fr]">
        <div className="flex min-w-0 flex-col items-center rounded-lg border border-border bg-background p-3 sm:items-start">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
            selected={selectedDate}
            month={displayMonth}
            onMonthChange={setDisplayMonth}
            modifiers={{ booked: bookedDates }}
            modifiersClassNames={{
              booked:
                "[&>button]:relative [&>button]:font-semibold [&>button:not([data-selected-single=true])]:bg-primary/10 [&>button:not([data-selected-single=true])]:text-primary [&>button]:after:pointer-events-none [&>button]:after:content-[''] [&>button]:after:absolute [&>button]:after:bottom-0.5 [&>button]:after:left-1/2 [&>button]:after:-translate-x-1/2 [&>button]:after:h-1 [&>button]:after:w-1 [&>button]:after:rounded-full [&>button]:after:bg-primary [&>button[data-selected-single=true]]:after:bg-primary-foreground",
            }}
            className="[--cell-size:2.1rem] p-1"
            onSelect={(date) => {
              if (!date) return;
              selectDateKey(formatLocalDateInput(date));
            }}
          />

          <div className="mt-2 flex w-full flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" />
              Dates with bookings
            </span>
            <span className="tabular-nums">
              {bookedDates.length} {bookedDates.length === 1 ? "day" : "days"}
            </span>
          </div>

          {quickDateKeys.length > 0 && (
            <div className="mt-2.5 flex w-full flex-wrap gap-1.5">
              {quickDateKeys.map((key) => {
                const active = key === selectedDateKey;
                const label = key === todayKey ? "Today" : formatShortChipDate(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectDateKey(key)}
                    className={cn(
                      "cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:bg-primary/10 hover:text-primary",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4">
          <div className="rounded-lg border border-border bg-background p-4">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarDays size={15} className="text-primary" />
                  <span>{formatLongDate(selectedDateKey)}</span>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {dateField === "delivery"
                    ? "Scheduled bike deliveries grouped by Bike Model & Color"
                    : "Bikes booked on this date grouped by Bike Model & Color"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                <span className="rounded-md border border-border bg-card px-2.5 py-1 text-foreground">
                  Bookings:{" "}
                  <strong className="text-primary">
                    {loading ? (
                      "—"
                    ) : (
                      <AnimatedNumber value={summary.totalBookings} replayKey={replayKey} />
                    )}
                  </strong>
                </span>
                <span className="rounded-md border border-border bg-card px-2.5 py-1 text-muted-foreground">
                  Advance:{" "}
                  <strong className="text-foreground">
                    {loading ? (
                      "—"
                    ) : (
                      <AnimatedNumber value={summary.totalAdvance} currency replayKey={replayKey} />
                    )}
                  </strong>
                </span>
              </div>
            </div>

            {loading ? (
              <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                Loading booking schedule…
              </div>
            ) : summary.buckets.length === 0 ? (
              <div className="flex h-[200px] flex-col items-center justify-center rounded-md border border-dashed border-border/80 bg-card/40 px-4 text-center">
                <p className="text-sm font-medium text-foreground">
                  No bike bookings for {formatLongDate(selectedDateKey)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {dateField === "delivery"
                    ? "Pick any highlighted date on the calendar or switch to Booked On."
                    : "Pick a date when a booking was entered or switch to Delivery Date."}
                </p>
                {nearestBookedKey && nearestBookedKey !== selectedDateKey && (
                  <button
                    type="button"
                    onClick={() => selectDateKey(nearestBookedKey)}
                    className="mt-3 cursor-pointer rounded-md border border-primary/40 bg-primary/12 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    Jump to {formatShortChipDate(nearestBookedKey)}
                  </button>
                )}
              </div>
            ) : (
              <div className="w-full" style={{ height: 210 }}>
                <ResponsiveContainer width="100%" height={210}>
                  <BarChart
                    key={`${replayKey}-${inView ? "visible" : "hidden"}`}
                    data={summary.buckets}
                    margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid
                      vertical={false}
                      stroke="var(--border)"
                      strokeDasharray="3 3"
                      opacity={0.45}
                    />
                    <XAxis
                      dataKey="shortLabel"
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                      tickFormatter={(value: string) =>
                        value.length > 16 ? `${value.slice(0, 14)}…` : value
                      }
                      tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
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
                      content={<BookingBucketTooltip />}
                    />
                    <Bar
                      dataKey="count"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={38}
                      isAnimationActive={inView}
                      animationDuration={650}
                    >
                      {summary.buckets.map((bucket) => (
                        <Cell
                          key={bucket.key}
                          fill={bucket.pendingCount === 0 ? "var(--success)" : "var(--primary)"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {summary.buckets.length > 0 && (
            <div className="rounded-lg border border-border bg-background p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Day Breakdown · Sorted by Bike Model &amp; Color
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {summary.deliveredCount} delivered · {summary.pendingCount} pending
                </span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {summary.buckets.map((bucket) => (
                  <div
                    key={bucket.key}
                    className="group rounded-md border border-border bg-card p-3 transition-colors hover:border-primary/50 hover:bg-primary/5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground transition-colors group-hover:bg-primary/15 group-hover:text-primary">
                          <Bike size={14} />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold uppercase text-foreground transition-colors group-hover:text-primary">
                            {bucket.bikeModel}
                          </div>
                          <div className="text-xs text-muted-foreground">{bucket.colour}</div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">
                        <AnimatedNumber value={bucket.count} replayKey={replayKey} />{" "}
                        {bucket.count === 1 ? "bike" : "bikes"}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 border-t border-border/60 pt-2">
                      {bucket.bookings.map((booking) => (
                        <div
                          key={booking.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-foreground/95">
                            {booking.customerName}
                            <span className="ml-1.5 text-muted-foreground">({booking.soldBy})</span>
                          </span>
                          <span className="inline-flex items-center gap-2 tabular-nums">
                            <span className="text-muted-foreground">
                              <AnimatedNumber
                                value={booking.advancePayment}
                                currency
                                replayKey={replayKey}
                              />
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                booking.delivered
                                  ? "bg-success/15 text-success"
                                  : "bg-secondary text-muted-foreground",
                              )}
                            >
                              {booking.delivered ? "Delivered" : "Pending"}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
