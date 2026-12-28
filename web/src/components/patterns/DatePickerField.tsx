"use client";

import { COMMON_TEXT } from "@/constants/common";
import { DATE_TEXT, THAI_WEEKDAYS_SHORT } from "@/constants/date";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/shadcn/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/shadcn/popover";
import { formatThaiDate, formatThaiMonthYear, shiftMonth, THAI_MONTHS_SHORT, todayBangkok, toBuddhistYear, toYearMonthKey } from "@/lib/date";
import { cn } from "@/lib/shadcn-utils";
import { FieldShell } from "./FormFields";

const isoDay = (year: number, month: number, day: number) => `${toYearMonthKey(year, month)}-${String(day).padStart(2, "0")}`;
const monthParts = (value: string) => ({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) });

interface PickerProps {
  id?: string;
  label: string;
  hideLabel?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  mode?: "date" | "month";
  min?: string;
  max?: string;
  required?: boolean;
  error?: string;
  "data-testid"?: string;
}

export function DatePickerField({ id, label, hideLabel, value, onValueChange, mode = "date", min, max, required, error, "data-testid": testId }: PickerProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const today = todayBangkok();
  const initial = value || (min && today < min ? min : max && today > max ? max : today);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => monthParts(initial));
  const [showMonths, setShowMonths] = useState(mode === "month");
  const [focusDay, setFocusDay] = useState(initial);
  const dayToFocus = useRef<string | null>(null);
  const calendar = useRef<HTMLDivElement>(null);
  const { year, month } = view;
  const viewKey = toYearMonthKey(year, month);
  const selectedMonth = value.slice(0, 7);
  const allowed = (date: string) => (!min || date >= min) && (!max || date <= max);

  useEffect(() => {
    if (!dayToFocus.current) return;
    calendar.current?.querySelector<HTMLButtonElement>(`[data-date="${dayToFocus.current}"]`)?.focus();
    dayToFocus.current = null;
  }, [focusDay, year, month, showMonths]);

  function changeOpen(next: boolean) {
    if (next) {
      setView(monthParts(initial));
      setFocusDay(initial);
      setShowMonths(mode === "month");
    }
    setOpen(next);
  }

  function select(next: string) {
    onValueChange(next);
    setOpen(false);
  }

  function moveMonth(delta: number) {
    const next = shiftMonth(year, month, delta);
    setView(next);
    setFocusDay(isoDay(next.year, next.month, 1));
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + offset);
    const candidate = next.toISOString().slice(0, 10);
    const target = min && candidate < min ? min : max && candidate > max ? max : candidate;
    if (target === date) return;
    dayToFocus.current = target;
    setFocusDay(target);
    setView(monthParts(target));
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const previous = shiftMonth(year, month, -1);
  const following = shiftMonth(year, month, 1);
  const firstAvailable = min?.startsWith(viewKey) ? min : isoDay(year, month, 1);
  const tabbableDate = focusDay.startsWith(viewKey) && allowed(focusDay) ? focusDay : firstAvailable;
  const selected = value ? monthParts(value) : null;

  return (
    <FieldShell id={fieldId} label={label} hideLabel={hideLabel} error={error}>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <Button
            id={fieldId}
            variant="outline"
            data-date-picker
            data-testid={testId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            className={cn("w-full justify-between border-input px-3 text-left font-normal text-ink hover:border-primary-300 hover:bg-primary-50 aria-invalid:border-destructive", !value && "text-muted")}
          >
            <span>{selected ? mode === "month" ? formatThaiMonthYear(selected.year, selected.month) : formatThaiDate(value) : mode === "month" ? DATE_TEXT.selectMonth : DATE_TEXT.selectDay}</span>
            <CalendarDays className="text-muted" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          aria-label={mode === "month" ? DATE_TEXT.selectMonthAndYear : DATE_TEXT.dayCalendar}
          data-date-picker
          className="w-80"
          onOpenAutoFocus={(event) => {
            const day = calendar.current?.querySelector<HTMLButtonElement>("button[data-date][tabindex='0']");
            if (day) {
              event.preventDefault();
              day.focus();
            }
          }}
        >
          <div ref={calendar} data-view-month={viewKey}>
            <div className="mb-2 flex items-center justify-between gap-1">
              <Button variant="ghost" size="icon" aria-label={showMonths ? DATE_TEXT.previousYear : COMMON_TEXT.previousMonth} disabled={!showMonths && !!min && toYearMonthKey(previous.year, previous.month) < min.slice(0, 7)} onClick={() => moveMonth(showMonths ? -12 : -1)}><ChevronLeft aria-hidden /></Button>
              {mode === "date" ? (
                <Button variant="ghost" size="sm" onClick={() => setShowMonths(!showMonths)} aria-label={showMonths ? DATE_TEXT.backToDays : DATE_TEXT.selectMonthAndYear}>
                  {showMonths ? toBuddhistYear(year) : formatThaiMonthYear(year, month)}
                </Button>
              ) : <span className="font-semibold text-primary">{DATE_TEXT.buddhistEraYear(toBuddhistYear(year))}</span>}
              <Button variant="ghost" size="icon" aria-label={showMonths ? DATE_TEXT.nextYear : COMMON_TEXT.nextMonth} disabled={!showMonths && !!max && toYearMonthKey(following.year, following.month) > max.slice(0, 7)} onClick={() => moveMonth(showMonths ? 12 : 1)}><ChevronRight aria-hidden /></Button>
            </div>
            {showMonths ? (
              <div className="grid grid-cols-3 gap-1">
                {THAI_MONTHS_SHORT.map((name, index) => {
                  const key = toYearMonthKey(year, index + 1);
                  return (
                    <Button key={key} variant={key === selectedMonth ? "default" : "ghost"} size="sm" aria-label={formatThaiMonthYear(year, index + 1)} data-month={key} disabled={(!!min && key < min.slice(0, 7)) || (!!max && key > max.slice(0, 7))} onClick={() => {
                      if (mode === "month") select(key);
                      else {
                        setView({ year, month: index + 1 });
                        const first = min?.startsWith(key) ? min : isoDay(year, index + 1, 1);
                        dayToFocus.current = first;
                        setFocusDay(first);
                        setShowMonths(false);
                      }
                    }}>{name}</Button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-7 justify-items-center gap-y-1">
                {THAI_WEEKDAYS_SHORT.map((weekday) => <span key={weekday} className="pb-1 text-xs font-semibold text-muted" aria-hidden>{weekday}</span>)}
                {Array.from({ length: firstWeekday }, (_, index) => <span key={index} aria-hidden />)}
                {Array.from({ length: daysInMonth }, (_, index) => {
                  const date = isoDay(year, month, index + 1);
                  return <Button key={date} size="icon" variant={date === value ? "default" : "ghost"} className={cn("size-9", date === today && date !== value && "border border-primary-300")} disabled={!allowed(date)} tabIndex={date === tabbableDate ? 0 : -1} aria-label={formatThaiDate(date)} aria-pressed={date === value} aria-current={date === today ? "date" : undefined} data-date={date} onKeyDown={(event) => handleDayKey(event, date)} onClick={() => select(date)}>{index + 1}</Button>;
                })}
              </div>
            )}
            {value && !required && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => select("")}>{DATE_TEXT.clearMonth}</Button>}
          </div>
        </PopoverContent>
      </Popover>
    </FieldShell>
  );
}
