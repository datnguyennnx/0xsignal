import { alertsShellContribution } from "./alerts/shell-contribution";
import { calendarShellContribution } from "./calendar/shell-contribution";
import {
  whaleAccountBanner,
  whaleCoinPanel,
  whaleWalletDestination,
} from "./whales/shell-contribution";

export const SHELL_CONTRIBUTIONS = [
  alertsShellContribution,
  calendarShellContribution,
  whaleAccountBanner,
  whaleCoinPanel,
  whaleWalletDestination,
] as const;

export function installShellContributions(): typeof SHELL_CONTRIBUTIONS {
  return SHELL_CONTRIBUTIONS;
}
