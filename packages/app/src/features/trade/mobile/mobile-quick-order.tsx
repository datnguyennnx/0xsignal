import { memo } from "react";

import { useOrderFormController } from "@/features/trade/components/order-form-controller-context";

import { MobileQuickOrderFields } from "./order-form/quick-order-fields";

interface MobileQuickOrderProps {
  "data-testid"?: string;
}

export const MobileQuickOrder = memo(function MobileQuickOrder({
  "data-testid": testId = "mobile-quick-order",
}: MobileQuickOrderProps) {
  const { side } = useOrderFormController();

  return (
    <section
      aria-label="Quick order"
      data-testid={testId}
      data-side={side}
      className="flex w-full min-w-0 flex-col [--control-h:2.125rem] [--control-h-cta:2.125rem]"
    >
      <MobileQuickOrderFields />
    </section>
  );
});
