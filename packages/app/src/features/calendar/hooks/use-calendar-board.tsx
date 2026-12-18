import { useCallback, useMemo, useState, useTransition, type ReactNode } from "react";

import { useSearchParams } from "react-router";

import { useCalendarDayPanel } from "@/components/app-side-panel";
import { Button } from "@/components/ui/button";
import { PANEL_KINDS, withPanelParams, withoutPanelParams } from "@/lib/side-panel-params";

import {
  calendarMonthEmptyCopy,
  toQueryFilters,
  type CalendarCategoryFilterValue,
  type ImpactFilterValue,
} from "../components/calendar-filters-model";
import {
  clampDayToMonth,
  dayKey,
  fallbackDayForMonth,
  formatMonthTitle,
  getMonthCalendarQuery,
  getMonthGridDays,
  shiftAnchor,
} from "../lib/date-utils";
import { useCalendarEvents, type CalendarEventsState } from "./use-calendar-data";
import { readCalendarFilters, withCalendarFilters } from "./use-calendar-day";

export interface CalendarEmptyCopy {
  title: string;
  description: string;
  action?: ReactNode;
}

export interface CalendarBoardModel {
  readonly anchor: Date;
  readonly today: Date;
  readonly monthTitle: string;
  readonly gridDays: Date[];
  readonly category: CalendarCategoryFilterValue;
  readonly impact: ImpactFilterValue;
  readonly setImpact: (value: ImpactFilterValue) => void;
  readonly state: CalendarEventsState;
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [anchor, setAnchor] = useState<Date>(() => new Date());
  const [today] = useState(() => new Date());
  const [pickedDay, setPickedDay] = useState<Date | null>(null);
  const [category, setCategoryState] = useState<CalendarCategoryFilterValue>(
    () => readCalendarFilters(searchParams).category,
  );
  const [impact, setImpactState] = useState<ImpactFilterValue>(
    () => readCalendarFilters(searchParams).impact,
  );
  const [isPending, startTransition] = useTransition();
  const { selectedDate } = useCalendarDayPanel();

  const filters = toQueryFilters(category, impact);
  const query = getMonthCalendarQuery(anchor, filters);

  const { data, state, isFetching, refetch } = useCalendarEvents(query, {
    keepPreviousData: true,
    meta: {
      anchor,
      ...(query.category === undefined ? {} : { category: query.category }),
      ...(query.impact === undefined ? {} : { impact: query.impact }),
    },
  });

  const gridDays = useMemo(() => getMonthGridDays(anchor), [anchor]);

  // Placeholder data paints the previous month; its labels must name that month,
  // not the anchor the in-flight request is heading for.
  const paintedCategory = data?.meta?.category?.[0] ?? category;
  const monthTitle = formatMonthTitle(data?.meta?.anchor ?? anchor);

  const monthFallbackDay = useMemo(() => fallbackDayForMonth(anchor, today), [anchor, today]);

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

  const changeCategory = useCallback(
    (next: CalendarCategoryFilterValue) => {
      startTransition(() => {
        setCategoryState(next);
        setSearchParams((current) => withCalendarFilters(current, next, impact), {
          replace: true,
        });
      });
    },
    [impact, setSearchParams],
  );

  const setImpact = useCallback(
    (next: ImpactFilterValue) => {
      setImpactState(next);
      setSearchParams((current) => withCalendarFilters(current, category, next), {
        replace: true,
      });
    },
    [category, setSearchParams],
  );

  const selectDay = useCallback(
    (date: Date) => {
      const key = dayKey(date);
      const closesPanel = selectedDate !== null && key === dayKey(selectedDate);
      setSearchParams(
        (current) => {
          const withFilters = withCalendarFilters(current, category, impact);
          if (closesPanel) return withoutPanelParams(withFilters);
          return withPanelParams(withFilters, PANEL_KINDS.calendarDay.kind, key);
        },
        { replace: true },
      );
    },
    [category, impact, selectedDate, setSearchParams],
  );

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

  const emptyCopy = useMemo<CalendarEmptyCopy>(() => {
    const copy = calendarMonthEmptyCopy(paintedCategory, monthTitle);
    if (!copy.canClearCategory) {
      return { title: copy.title, description: copy.description };
    }
    return {
      title: copy.title,
      description: copy.description,
      action: (
        <Button variant="outline" onClick={showAllCategories}>
          Show all
        </Button>
      ),
    };
  }, [monthTitle, paintedCategory, showAllCategories]);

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
