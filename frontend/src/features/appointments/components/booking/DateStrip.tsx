"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { bookingSize } from "./bookingSizes";
import {
  longWeekdayLabel,
  shortDateLabel,
  shortWeekdayLabel,
} from "../../schema/bookingTime";
import type { BookingVariant, OpenDay } from "../../types/booking";

const SCROLL_STEP_PX = 240;

export function DateStrip({
  days,
  selected,
  onSelect,
  variant,
  label,
}: {
  days: readonly OpenDay[];
  selected: string | null;
  onSelect: (date: string) => void;
  variant: BookingVariant;
  label: string;
}) {
  const sizes = bookingSize(variant);
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: -1 | 1) =>
    scrollRef.current?.scrollBy({
      left: direction * SCROLL_STEP_PX,
      behavior: "auto",
    });

  return (
    <div className="flex items-center gap-2">
      <div
        ref={scrollRef}
        className="min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto pb-1"
      >
        <ToggleGroup
          aria-label={label}
          value={selected ? [selected] : []}
          onValueChange={(values: string[]) => {
            const next = values.find((value) => value !== selected);
            if (next !== undefined) onSelect(next);
          }}
          className="w-max flex-nowrap gap-2"
        >
          {days.map((day) => (
            <ToggleGroupItem
              key={day.date}
              value={day.date}
              aria-label={`${longWeekdayLabel(day.date)} ${shortDateLabel(day.date)}`}
              className={`${sizes.cell} h-auto snap-start flex-col gap-0.5 rounded-lg border px-1 py-2 data-pressed:border-primary data-pressed:bg-secondary data-pressed:text-primary data-pressed:ring-1 data-pressed:ring-primary ${sizes.body}`}
            >
              <span className={sizes.detail}>
                {shortWeekdayLabel(day.date)}
              </span>
              <span className="font-medium tabular-nums">
                {shortDateLabel(day.date)}
              </span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Ngày trước"
        className="hidden md:inline-flex"
        onClick={() => scroll(-1)}
      >
        <ChevronLeft />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Ngày sau"
        className="hidden md:inline-flex"
        onClick={() => scroll(1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
