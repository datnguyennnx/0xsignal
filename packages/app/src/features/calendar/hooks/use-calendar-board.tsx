import type { CalendarApiResponse } from "@0xsignal/shared";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";

import { isSameMonth, startOfMonth } from "date-fns";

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
import { setCalendarDayCategory } from "./use-calendar-day";

export interface CalendarEmptyCopy {
  title: string;
  description: string;
  action?: ReactNode;
}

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

export interface CalendarBoardModel {
  readonly anchor: Date;
  readonly today: Date;
  readonly monthTitle: string;
  readonly gridDays: Date[];
  readonly category: CalendarCategoryFilterValue;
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
  const [isPending, startTransition] = useTransition();
  const { selectedDate, selectDay } = useCalendarDayPanel();

  useEffect(() => {
    setCalendarDayCategory(category === "all" ? undefined : category);
  }, [category]);

  useEffect(
    () => () => {
      setCalendarDayCategory(undefined);
    },
    [],
  );

  // The query object is cheap and its derived key is stable; memoizing the
  // wrapper bought nothing but a dependency check.
  const query = {
    ...getMonthCalendarQuery(anchor),
    category: category === "all" ? undefined : [category],
  };

  const { state, isFetching, refetch } = useCalendarEvents(query, {
    keepPreviousData: true,
  });

  const gridDays = useMemo(() => getMonthGridDays(anchor), [anchor]);

  const monthTitle = formatMonthTitle(anchor);

  const monthFallbackDay = useMemo(
    () => (isSameMonth(anchor, today) ? today : startOfMonth(anchor)),
    [anchor, today],
  );

  const changeMonth = (next: (current: Date) => Date) => {
    setPickedDay(null);
    startTransition(() => {
      setAnchor(next);
    });
  };

  const changeCategory = (next: CalendarCategoryFilterValue) => {
    startTransition(() => {
      setCategory(next);
    });
  };

  return {
    anchor,
    today,
    monthTitle,
    gridDays,
    category,
    state,
    isRefreshing: isFetching || isPending,
    emptyCopy: emptyCopyFor(category, monthTitle, () => {
      changeCategory("all");
    }),
    selectedDate,
    selectDay,
    compactSelectedDate: pickedDay ?? monthFallbackDay,
    pickDay: setPickedDay,
    previousMonth: () => {
      changeMonth((current) => shiftAnchor(current, -1));
    },
    nextMonth: () => {
      changeMonth((current) => shiftAnchor(current, 1));
    },
    changeCategory,
    goToToday: () => {
      changeMonth(() => today);
      setPickedDay(today);
    },
    refresh: () => {
      void refetch();
    },
  };
}
