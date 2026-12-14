import { useId, useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  formatLocalDateInput,
  getCalendarMonthBounds,
  parseLocalDateValue,
} from "@/lib/bike-movement";
import { cn } from "@/lib/utils";

export interface DateInputProps {
  id?: string | undefined;
  name?: string | undefined;
  value: string;
  onChange: (nextValue: string) => void;
  min?: string | undefined;
  max?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  "aria-label"?: string | undefined;
}

export function DateInput({
  id,
  name,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  className,
  "aria-label": ariaLabel,
}: DateInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [open, setOpen] = useState(false);

  const selectedDate = parseLocalDateValue(value);
  const { minDate, maxDate, startMonth, endMonth } = getCalendarMonthBounds(min, max);
  const disabledMatchers = [
    ...(minDate ? [{ before: minDate }] : []),
    ...(maxDate ? [{ after: maxDate }] : []),
  ];

  return (
    <div className={cn("date-input-wrap relative w-full self-center", className)}>
      <input
        id={inputId}
        name={name}
        aria-label={ariaLabel}
        type="date"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="pr-9"
      />
      <Popover modal open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={
              ariaLabel ? `Open calendar for ${ariaLabel}` : "Open calendar to select date"
            }
            title="Select date from calendar"
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-primary/15 hover:text-primary focus-visible:text-primary focus-visible:outline-none disabled:pointer-events-none disabled:opacity-45"
          >
            <CalendarDays size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="pointer-events-auto z-[60] w-auto border-border bg-card p-1 shadow-xl"
        >
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
            selected={selectedDate}
            defaultMonth={selectedDate ?? minDate ?? new Date()}
            disabled={disabledMatchers}
            className="[--cell-size:1.75rem] p-2"
            onSelect={(date) => {
              if (!date) return;
              onChange(formatLocalDateInput(date));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
