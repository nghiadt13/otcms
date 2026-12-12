"use client";

import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

function formatIsoDateDisplay(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : null;
}

const WIDTH_CLASS_PATTERN = /\b(?:[a-z0-9-]+:)?w-/;

function DateInput({
  className,
  value,
  defaultValue,
  onChange,
  onClick,
  ...props
}: React.ComponentProps<"input">) {
  const [uncontrolled, setUncontrolled] = React.useState(
    typeof defaultValue === "string" ? defaultValue : "",
  );
  const currentValue = value !== undefined ? value : uncontrolled;
  const formatted = formatIsoDateDisplay(currentValue);
  const hasWidthClass = Boolean(
    className && WIDTH_CLASS_PATTERN.test(className),
  );

  return (
    <div
      className={cn(
        "relative inline-flex items-center",
        !hasWidthClass && "w-full",
      )}
    >
      <InputPrimitive
        type="date"
        data-slot="input"
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={(event) => {
          if (value === undefined) setUncontrolled(event.target.value);
          onChange?.(event);
        }}
        onClick={(event) => {
          onClick?.(event);
          try {
            (event.currentTarget as HTMLInputElement).showPicker?.();
          } catch {
            // Ignored on browsers/environments where showPicker is restricted.
          }
        }}
        className={cn(
          "h-8 w-full min-w-0 cursor-pointer rounded-lg border border-input bg-transparent px-2.5 py-1 text-base text-transparent transition-colors outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-datetime-edit]:opacity-0 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          className,
        )}
        {...props}
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-base tabular-nums md:text-sm",
          formatted ? "text-foreground" : "text-muted-foreground",
          props.disabled && "opacity-50",
        )}
      >
        {formatted ?? "dd/mm/yyyy"}
      </span>
    </div>
  );
}

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  if (type === "date") {
    return <DateInput className={className} {...props} />;
  }
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
