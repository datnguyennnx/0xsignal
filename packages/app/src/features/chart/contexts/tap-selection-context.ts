import { createContext } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";

/** Touch has no hover, so a tapped candle outranks the hovered one until the next tap. */
export const TapSelectionContext = createContext<ChartDataPoint | null>(null);
