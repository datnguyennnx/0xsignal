import type { JSX } from "react";
import { useLocation } from "react-router";
import { CalendarBoard } from "@/features/calendar/components/calendar-board";
import { ErrorBoundary } from "@/components/error-boundary";

export function CalendarPage(): JSX.Element {
  const { pathname } = useLocation();

  return (
    <div className="container-fluid flex h-full min-h-0 w-full flex-col">
      <ErrorBoundary resetKey={pathname}>
        <CalendarBoard />
      </ErrorBoundary>
    </div>
  );
}
