import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Calendar } from "@/components/ui/calendar";
import { DateInput } from "@/components/ui/date-input";
import { getCalendarMonthBounds, parseLocalDateValue } from "@/lib/bike-movement";

describe("Calendar month and year selection", () => {
  it("computes bounded start/end months for both min-constrained and open date pickers", () => {
    const bookingBounds = getCalendarMonthBounds("2026-12-10", undefined, 2026);
    expect(bookingBounds.minDate).toEqual(new Date(2026, 11, 10));
    expect(bookingBounds.startMonth).toEqual(new Date(2026, 11, 1));
    expect(bookingBounds.endMonth).toEqual(new Date(2031, 11, 1));

    const filterBounds = getCalendarMonthBounds(undefined, undefined, 2026);
    expect(filterBounds.startMonth).toEqual(new Date(2016, 0, 1));
    expect(filterBounds.endMonth).toEqual(new Date(2031, 11, 1));
    expect(parseLocalDateValue("2026-02-30")).toBeUndefined();
  });

  it("renders Month and Year dropdown selects inside the Calendar caption", () => {
    const { startMonth, endMonth } = getCalendarMonthBounds("2026-12-10", undefined, 2026);
    const html = renderToStaticMarkup(
      <Calendar
        mode="single"
        captionLayout="dropdown"
        startMonth={startMonth}
        endMonth={endMonth}
        defaultMonth={new Date(2026, 11, 10)}
      />,
    );

    expect(html).toContain('aria-label="Choose the Month"');
    expect(html).toContain('aria-label="Choose the Year"');
    expect(html).toContain(">Sep<");
    expect(html).toContain(">2026<");
    expect(html).toContain(">2027<");
    expect(html).toContain(">2031<");
  });

  it("renders DateInput with a compact calendar trigger button", () => {
    const html = renderToStaticMarkup(
      <DateInput aria-label="Delivery Date" value="2026-12-18" onChange={() => {}} />,
    );

    expect(html).toContain('type="date"');
    expect(html).toContain('aria-label="Open calendar for Delivery Date"');
  });
});
