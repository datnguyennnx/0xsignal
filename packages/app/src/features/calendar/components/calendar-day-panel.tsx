import type { JSX } from "react";

import { isValid, parseISO } from "date-fns";
import { useSearchParams } from "react-router";

import { ErrorState } from "@/components/error-state";
import type { PanelComponentProps } from "@/components/side-panel";

import { readCalendarFilters, useCalendarDay } from "../hooks/use-calendar-day";
import type { CalendarQueryFilters } from "../lib/date-utils";

import { toQueryFilters } from "./calendar-filters-model";
import { DayDetailPanel } from "./day-detail-panel";

function CalendarDayEvents({
  id,
  day,
  filters,
}: {
  id: string;
  day: Date;
  filters: CalendarQueryFilters;
}): JSX.Element {
  const { state, onRetry } = useCalendarDay(id, day, filters);

  return <DayDetailPanel date={day} state={state} onRetry={onRetry} />;
}

export function CalendarDayPanel({ id }: PanelComponentProps): JSX.Element {
  const day = parseISO(id);
  const [searchParams] = useSearchParams();

  if (!isValid(day)) {
    return <ErrorState title="Unable to load events" />;
  }

  const { category, impact } = readCalendarFilters(searchParams);

  return <CalendarDayEvents id={id} day={day} filters={toQueryFilters(category, impact)} />;
}
