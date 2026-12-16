import type { CalendarApiResponse, CalendarImpact, CalendarQuery } from "@0xsignal/shared";
import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";

import { getDaysInMonth, isSameMonth, startOfMonth } from "date-fns";

import { useCalendarDayPanel } from "@/components/app-side-panel";
import { Button } from "@/components/ui/button";
import type { AsyncState } from "@/lib/async-state";

import {
  categoryLabel,
  type CalendarCategoryFilterValue,
} from "../components/calendar-filters-model";
import {
  formatMonthTitle,
  getMonthCalendarQuery,
  getMonthGridDays,
  shiftAnchor,
} from "../lib/date-utils";
import { useCalendarEvents } from "./use-calendar-data";
import { setCalendarDayCategory, setCalendarDayImpact } from "./use-calendar-day";

export interface CalendarEmptyCopy {
  title: string;
  description: string;
  action?: ReactNode;
}

type ImpactFilterValue = CalendarImpact | "all";

function emptyCopyFor(
  category: CalendarCategoryFilterValue,
  monthTitle: string,
  onShowAll: () => void,
): CalendarEmptyCopy {
  if (category === "all") {
    return {
      title: `No events in ${monthTitle}`,
      description: "Nothing is scheduled for this month.",
    };
  }

  const label = categoryLabel(category);
  return {
    title: `No ${label} events this month`,
    description: `The ${label} filter is hiding other events. Clear it to see everything scheduled in ${monthTitle}.`,
    action: (
      <Button variant="outline" onClick={onShowAll}>
        Show all
      </Button>
    ),
  };
}

/** Keep a picked day inside the month on screen, preserving its day-of-month. */
function clampDayToMonth(day: Date, month: Date): Date {
  const dayOfMonth = Math.min(day.getDate(), getDaysInMonth(month));
  return new Date(month.getFullYear(), month.getMonth(), dayOfMonth);
}

export interface CalendarBoardModel {
  readonly anchor: Date;
  readonly today: Date;
  readonly monthTitle: string;
  readonly gridDays: Date[];
  readonly category: CalendarCategoryFilterValue;
  readonly impact: ImpactFilterValue;
  readonly setImpact: (value: ImpactFilterValue) => void;
  readonly state: AsyncState<CalendarApiResponse>;
  readonly isRefreshing: boolean;
  readonly emptyCopy: CalendarEmptyCopy;
  /** The desktop day panel's selection; `null` until a day is opened. */
  readonly selectedDate: Date | null;
  readonly selectDay: (date: Date) => void;
  /** The compact view's own selection: a picked day, else the current month's anchor day. */
  readonly compactSelectedDate: Date;
  readonly pickDay: (date: Date) => void;
  readonly previousMonth: () => void;
  readonly nextMonth: () => void;
  readonly changeCategory: (next: CalendarCategoryFilterValue) => void;
  readonly goToToday: () => void;
  readonly refresh: () => void;
}

/**
 * The month data and paging both presentations share. It stays variant-free so the
 * desktop board and the mobile view can each render their own chrome around it.
 */
export function useCalendarBoard(): CalendarBoardModel {
  const [anchor, setAnchor] = useState<Date>(() => new Date());
  const [today] = useState(() => new Date());
  const [pickedDay, setPickedDay] = useState<Date | null>(null);
  const [category, setCategory] = useState<CalendarCategoryFilterValue>("all");
  const [impact, setImpact] = useState<ImpactFilterValue>("all");
  const [isPending, startTransition] = useTransition();
  const { selectedDate, selectDay } = useCalendarDayPanel();

  useEffect(() => {
    setCalendarDayCategory(category === "all" ? undefined : category);
  }, [category]);

  useEffect(() => {
    setCalendarDayImpact(impact === "all" ? undefined : impact);
  }, [impact]);

  useEffect(
    () => () => {
      setCalendarDayCategory(undefined);
      setCalendarDayImpact(undefined);
    },
    [],
  );

  const categoryFilter = category === "all" ? undefined : [category];
  const impactFilter = impact === "all" ? undefined : [impact];

  // The query object is cheap and its derived key is stable; memoizing the
  // wrapper bought nothing but a dependency check.
  const query: CalendarQuery = {
    ...getMonthCalendarQuery(anchor),
    category: categoryFilter,
    ...(impactFilter === undefined ? {} : { impact: impactFilter }),
  };

  const { data, state, isFetching, refetch } = useCalendarEvents(query, {
    keepPreviousData: true,
    meta: {
      anchor,
      ...(categoryFilter === undefined ? {} : { category: categoryFilter }),
      ...(impactFilter === undefined ? {} : { impact: impactFilter }),
    },
  });

  const gridDays = useMemo(() => getMonthGridDays(anchor), [anchor]);

  // Placeholder data paints the previous month; its labels must name that month,
  // not the anchor the in-flight request is heading for.
  const paintedCategory = data?.meta?.category?.[0] ?? category;
  const monthTitle = formatMonthTitle(data?.meta?.anchor ?? anchor);

  const monthFallbackDay = useMemo(
    () => (isSameMonth(anchor, today) ? today : startOfMonth(anchor)),
    [anchor, today],
  );

  const changeMonth = useCallback(
    (next: (current: Date) => Date) => {
      const target = next(anchor);
      startTransition(() => {
        setPickedDay((picked) => (picked === null ? null : clampDayToMonth(picked, target)));
        setAnchor(target);
      });
    },
    [anchor],
  );

  const changeCategory = useCallback((next: CalendarCategoryFilterValue) => {
    startTransition(() => {
      setCategory(next);
    });
  }, []);

  const previousMonth = useCallback(() => {
    changeMonth((current) => shiftAnchor(current, -1));
  }, [changeMonth]);

  const nextMonth = useCallback(() => {
    changeMonth((current) => shiftAnchor(current, 1));
  }, [changeMonth]);

  const goToToday = useCallback(() => {
    changeMonth(() => today);
    setPickedDay(today);
  }, [changeMonth, today]);

  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  const showAllCategories = useCallback(() => {
    changeCategory("all");
  }, [changeCategory]);

  const emptyCopy = useMemo(
    () => emptyCopyFor(paintedCategory, monthTitle, showAllCategories),
    [monthTitle, paintedCategory, showAllCategories],
  );

  return {
    anchor,
    today,
    monthTitle,
    gridDays,
    category,
    impact,
    setImpact,
    state,
    isRefreshing: isFetching || isPending,
    emptyCopy,
    selectedDate,
    selectDay,
    compactSelectedDate: pickedDay ?? monthFallbackDay,
    pickDay: setPickedDay,
    previousMonth,
    nextMonth,
    changeCategory,
    goToToday,
    refresh,
  };
}
