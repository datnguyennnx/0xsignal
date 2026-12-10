import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";

interface FullAlertFooterProps {
  canArm: boolean;
  isPending: boolean;
  onArm: () => void;
}

export function FullAlertFooter({ canArm, isPending, onArm }: FullAlertFooterProps) {
  return (
    <DialogFooter>
      <div className="grid w-full grid-cols-2 gap-field">
        <DialogClose
          render={<Button variant="secondary" size="md" shape="capsule" className="w-full" />}
        >
          Cancel
        </DialogClose>
        <Button
          variant="cta"
          size="md"
          shape="capsule"
          className="w-full"
          disabled={!canArm || isPending}
          onClick={onArm}
        >
          {isPending ? "Arming…" : "Arm alert"}
        </Button>
      </div>
    </DialogFooter>
  );
}

Object.assign(FullAlertFooter, { __dialogSlot: "footer" as const });
