import { MobileSheet } from "@/components/ui/sheet";

import { MobileRiskSection } from "./risk-section";

interface MobileRiskSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function MobileRiskSheet({ open, onOpenChange }: MobileRiskSheetProps) {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Risk"
      description="Reduce only · Take profit / Stop loss"
      detent="medium"
      sheet="risk"
    >
      <MobileRiskSection />
    </MobileSheet>
  );
}
