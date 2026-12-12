import type { ReactNode } from "react";

import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "@/components/ui/dialog";

interface AlertDialogSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly fields: ReactNode;
  readonly footer: ReactNode;
}

export function AlertDialogSheet({
  open,
  onOpenChange,
  title,
  fields,
  footer,
}: AlertDialogSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        layout="form"
        className="gap-(--panel-pad)"
        showCloseButton={false}
        data-presentation="dialog"
      >
        <DialogHeader>
          <DialogTitleRow>
            <DialogTitle className="tabular-nums">{title}</DialogTitle>
            <DialogCloseButton />
          </DialogTitleRow>
        </DialogHeader>

        <DialogBody>{fields}</DialogBody>

        {footer}
      </DialogContent>
    </Dialog>
  );
}
