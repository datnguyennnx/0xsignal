import type { ReactNode } from "react";

import { useFormFactor } from "./use-form-factor";

interface FormFactorBoundaryProps {
  readonly mobile: ReactNode;
  readonly tablet?: ReactNode;
  readonly desktop: ReactNode;
}

export function FormFactorBoundary({
  mobile,
  tablet,
  desktop,
}: FormFactorBoundaryProps): ReactNode {
  const formFactor = useFormFactor();

  if (formFactor === "compact") return mobile;
  if (formFactor === "medium") return tablet ?? mobile;
  return desktop;
}
