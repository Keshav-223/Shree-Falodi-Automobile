import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface ThemedSelectOption {
  value: string;
  label: string;
}

export function ThemedSelect({
  value,
  defaultValue,
  name,
  onValueChange,
  options,
  placeholder = "Select option",
  disabled = false,
  className,
  triggerClassName,
  "aria-label": ariaLabel,
}: {
  value?: string | undefined;
  defaultValue?: string | undefined;
  name?: string | undefined;
  onValueChange?: ((nextValue: string) => void) | undefined;
  options: ReadonlyArray<string | ThemedSelectOption>;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  triggerClassName?: string | undefined;
  "aria-label"?: string | undefined;
}) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const normalized = options
    .map((option) => (typeof option === "string" ? { value: option, label: option } : option))
    .filter((option) => option.value.length > 0);

  return (
    <div className={cn("themed-select-wrap w-full self-center", className)}>
      {name && <input type="hidden" name={name} value={currentValue} />}
      <Select
        value={currentValue || undefined}
        disabled={disabled}
        onValueChange={(nextValue) => {
          if (!isControlled) setInternalValue(nextValue);
          onValueChange?.(nextValue);
        }}
      >
        <SelectTrigger aria-label={ariaLabel} className={triggerClassName}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {normalized.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
