import { Link } from "react-router";
import { Bell } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { useAlertDeliveries } from "../hooks/use-alert-deliveries";

export function AlertBell() {
  const { state } = useAlertDeliveries();
  const unread = state.status === "ready" ? state.data.unread : 0;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              nativeButton={false}
              className="relative bg-none text-muted-foreground shadow-none hover:bg-(--control-hover-bg) hover:text-foreground"
              render={<Link to="/alerts" />}
            />
          }
        >
          <Bell className="size-icon" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Alerts</span>
          {unread > 0 && (
            <Badge
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 right-0.5 h-4! min-w-4 rounded-full! px-1 tabular-nums select-none"
            >
              {unread > 99 ? "99+" : unread}
            </Badge>
          )}
        </TooltipTrigger>
        <TooltipContent>Alerts</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
