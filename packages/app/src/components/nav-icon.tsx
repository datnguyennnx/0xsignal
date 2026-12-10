import { cn } from "cn";
import {
  Bell,
  CalendarDays,
  CandlestickChart,
  Circle,
  Fish,
  Wallet,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  bell: Bell,
  calendar: CalendarDays,
  candlestick: CandlestickChart,
  fish: Fish,
  wallet: Wallet,
};

interface NavIconProps {
  readonly name: string;
  readonly className?: string;
}

export function NavIcon({ name, className }: NavIconProps) {
  const Icon = ICONS[name] ?? Circle;
  return (
    <Icon aria-hidden="true" className={cn("size-icon shrink-0", className)} strokeWidth={1.75} />
  );
}
