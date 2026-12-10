import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { RotateCcw, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLayoutStore } from "@/stores/use-layout-store";

const ICON_CONTROL_CLASS =
  "bg-none text-muted-foreground shadow-none hover:bg-(--control-hover-bg) hover:text-foreground";

function resetPageLayout(): void {
  useLayoutStore.getState().resetLayout();
  toast.success("Page layout reset");
}

interface UtilityActionProps {
  label: string;
  tooltip: string;
  onClick: () => void;
  children: ReactNode;
}

function UtilityAction({ label, tooltip, onClick, children }: UtilityActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            className={ICON_CONTROL_CLASS}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function HeaderUtilityActions() {
  const navigate = useNavigate();

  const openSettings = (): void => {
    void navigate("/settings?tab=appearance");
  };

  return (
    <>
      <UtilityAction label="Reset layout" tooltip="Reset page layout" onClick={resetPageLayout}>
        <RotateCcw className="size-icon" strokeWidth={1.75} aria-hidden="true" />
      </UtilityAction>

      <UtilityAction label="Settings" tooltip="Settings" onClick={openSettings}>
        <Settings className="size-icon" strokeWidth={1.75} aria-hidden="true" />
      </UtilityAction>
    </>
  );
}
