import type { ReactNode } from "react";

import { MobileEmptyState } from "@/components/mobile/mobile-empty-state";

interface IndicatorEmptyProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode | undefined;
}

export function IndicatorEmpty({ icon, title, description, action }: IndicatorEmptyProps) {
  return (
    <div data-indicator-empty className="flex min-h-[8.5rem] flex-col">
      <MobileEmptyState
        compact
        icon={icon}
        title={title}
        description={description}
        action={action}
      />
    </div>
  );
}
