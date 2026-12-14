import { useId, useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Popover, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function ComboInput({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  required = false,
  disabled = false,
  className,
  optionClassName,
  "aria-label": ariaLabel,
}: {
  id?: string | undefined;
  name?: string | undefined;
  value: string;
  onChange: (nextValue: string) => void;
  options: readonly string[];
  placeholder?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  optionClassName?: string | undefined;
  "aria-label"?: string | undefined;
}) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;
  const [open, setOpen] = useState(false);
  const [filterEnabled, setFilterEnabled] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const visibleOptions = useMemo(() => {
    const unique = Array.from(new Set(options.map((opt) => opt.trim()).filter(Boolean)));
    const needle = value.trim().toLowerCase();
    if (!filterEnabled || !needle) return unique;
    const matches = unique.filter((opt) => opt.toLowerCase().includes(needle));
    return matches.length > 0 ? matches : unique;
  }, [options, value, filterEnabled]);

  function selectOption(option: string) {
    onChange(option);
    setOpen(false);
    setFilterEnabled(false);
    setActiveIndex(-1);
  }

  return (
    <Popover
      open={open && visibleOptions.length > 0}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setFilterEnabled(false);
          setActiveIndex(-1);
        }
      }}
    >
      <PopoverPrimitive.Anchor asChild>
        <div className="relative w-full">
          <input
            id={inputId}
            name={name}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open && visibleOptions.length > 0}
            aria-controls={listboxId}
            aria-label={ariaLabel}
            value={value}
            required={required}
            disabled={disabled}
            placeholder={placeholder}
            autoComplete="off"
            onFocus={() => {
              if (visibleOptions.length > 0) setOpen(true);
            }}
            onClick={() => {
              if (visibleOptions.length > 0) setOpen(true);
            }}
            onChange={(e) => {
              onChange(e.target.value);
              setFilterEnabled(true);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onKeyDown={(e) => {
              if (!visibleOptions.length) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActiveIndex((prev) => (prev + 1) % visibleOptions.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setOpen(true);
                setActiveIndex((prev) => (prev <= 0 ? visibleOptions.length - 1 : prev - 1));
              } else if (e.key === "Enter" && open && activeIndex >= 0) {
                const chosen = visibleOptions[activeIndex];
                if (chosen) {
                  e.preventDefault();
                  selectOption(chosen);
                }
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            className={cn("pr-9", className)}
          />
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled || !options.length}
            aria-label={`Toggle ${ariaLabel ?? "options"} dropdown`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              setFilterEnabled(false);
              setOpen((prev) => !prev);
            }}
            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-primary/15 hover:text-primary focus-visible:text-primary focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronDown
              size={14}
              className={cn("transition-transform duration-150", open && "rotate-180 text-primary")}
            />
          </button>
        </div>
      </PopoverPrimitive.Anchor>

      <PopoverContent
        align="start"
        sideOffset={5}
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onWheel={(e) => e.stopPropagation()}
        className="pointer-events-auto z-[70] max-h-56 w-[var(--radix-popover-trigger-width)] overflow-y-auto border-border bg-card p-1 shadow-xl"
      >
        <div id={listboxId} role="listbox" aria-label={ariaLabel} className="grid gap-0.5">
          {visibleOptions.map((option, index) => {
            const selected = value.trim().toLowerCase() === option.toLowerCase();
            const active = index === activeIndex;
            return (
              <button
                key={option}
                type="button"
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectOption(option)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors hover:bg-primary/15 hover:text-primary focus:bg-primary/15 focus:text-primary focus:outline-none",
                  active && "bg-primary/15 text-primary",
                  selected ? "font-medium text-foreground" : "text-foreground/90",
                  optionClassName,
                )}
              >
                <span className="truncate">{option}</span>
                {selected && <Check size={14} className="shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
