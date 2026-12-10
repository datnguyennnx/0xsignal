import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

interface QuickAlertFooterProps {
  canArm: boolean;
  isPending: boolean;
  limitReached: boolean;
  onArm: () => void;
  onShowFull: () => void;
}

export function QuickAlertFooter({
  canArm,
  isPending,
  limitReached,
  onArm,
  onShowFull,
}: QuickAlertFooterProps) {
  return (
    <DialogFooter>
      <div className="grid w-full grid-cols-2 gap-field">
        <Button variant="ghost" size="md" shape="capsule" className="w-full" onClick={onShowFull}>
          More options
        </Button>
        <Button
          variant="cta"
          size="md"
          shape="capsule"
          className="w-full"
          disabled={!canArm || isPending || limitReached}
          onClick={onArm}
        >
          {isPending ? "Arming…" : limitReached ? "Limit reached" : "Arm alert"}
        </Button>
      </div>
    </DialogFooter>
  );
}

Object.assign(QuickAlertFooter, { __dialogSlot: "footer" as const });
