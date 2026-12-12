import type { JSX } from "react";
import { useLocation } from "react-router";
import { CalendarBoard } from "@/features/calendar/components/calendar-board";
import { MobileCalendar } from "@/features/calendar/mobile/mobile-calendar";
import { ErrorBoundary } from "@/components/error-boundary";
import { useFormFactor } from "@/lib/form-factor";

export function CalendarPage(): JSX.Element {
  const { pathname } = useLocation();
  const compact = useFormFactor() === "compact";

  return (
    <div className="container-fluid flex min-h-0 w-full flex-1 flex-col">
      <ErrorBoundary resetKey={pathname}>
        {compact ? <MobileCalendar /> : <CalendarBoard />}
      </ErrorBoundary>
    </div>
  );
}
