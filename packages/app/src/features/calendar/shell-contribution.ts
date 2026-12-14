import { CALENDAR_DAY_PANEL } from "@/lib/panel-kind";
import { registerPanel } from "@/lib/shell-slots";

export const calendarShellContribution = registerPanel({
  kind: CALENDAR_DAY_PANEL,
  title: "Day detail",
  priority: 10,
  mobilePresentation: "sheet",
  load: () =>
    import("./components/calendar-day-panel").then((module) => ({
      default: module.CalendarDayPanel,
    })),
});
