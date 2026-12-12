import { MobileSheet } from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useFormFactor } from "@/lib/form-factor";

interface CancelAllDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderCount: number;
  onConfirm: () => void;
  isPending?: boolean;
}

export function CancelAllDialog({
  open,
  onOpenChange,
  orderCount,
  onConfirm,
  isPending = false,
}: CancelAllDialogProps) {
  const formFactor = useFormFactor();
  const description = `Are you sure you want to cancel all ${orderCount} open order${
    orderCount === 1 ? "" : "s"
  }?`;

  if (formFactor !== "expanded") {
    return (
      <MobileSheet
        open={open}
        onOpenChange={onOpenChange}
        title="Cancel All Orders"
        description={description}
        detent="compact"
        dismissible={false}
        sheet="cancel-all"
      >
        <div className="flex flex-col gap-(--control-gap) pb-2">
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
            className="hit-area h-(--action-h)! w-full font-medium"
          >
            Cancel All
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
            }}
            className="hit-area h-(--action-h)! w-full font-medium"
          >
            Keep Orders
          </Button>
        </div>
      </MobileSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="dialog" className="gap-stack">
        <DialogHeader>
          <DialogTitle>Cancel All Orders</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="border-t-0">
          <DialogClose render={<Button variant="outline" className="font-medium" />}>
            Keep Orders
          </DialogClose>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
            className="font-medium"
          >
            Cancel All
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
