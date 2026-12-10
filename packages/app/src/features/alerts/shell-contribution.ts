import { createElement } from "react";

import { registerHeaderAction } from "@/lib/shell-slots";

import { AlertBell } from "./components/notification-center";

export const alertsShellContribution = registerHeaderAction({
  id: "alerts",
  priority: 10,
  render: () => createElement(AlertBell),
});
