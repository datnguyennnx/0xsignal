import { createContext, useContext } from "react";

import type { useOrderFormState } from "./order-form-state";

export type OrderFormControllerValue = ReturnType<typeof useOrderFormState>;

export const OrderFormControllerContext = createContext<OrderFormControllerValue | null>(null);

export function useOrderFormController(): OrderFormControllerValue {
  const controller = useContext(OrderFormControllerContext);
  if (controller === null) {
    throw new Error("useOrderFormController must be used inside OrderFormControllerProvider");
  }
  return controller;
}

/** A page that already owns the controller lets the desktop card reuse it instead of nesting a second one. */
export function useOptionalOrderFormController(): OrderFormControllerValue | null {
  return useContext(OrderFormControllerContext);
}
