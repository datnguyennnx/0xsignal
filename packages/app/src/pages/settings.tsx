import { useSearchParams } from "react-router";
import { ApiConsole } from "@/features/settings/components/api-console";
import { AgentRegistrationsWarning } from "@/features/settings/components/agent-registrations-warning";
import { InterfaceSettings } from "@/features/settings/components/interface-settings";
import { ProfileSettings } from "@/features/settings/components/profile";
import {
  isSettingsTab,
  SETTINGS_NAV_ITEMS,
  type SettingsTab,
} from "@/features/settings/components/settings-nav-model";
import { SettingsNav } from "@/features/settings/components/settings-nav";
import { Tabs, TabsContent } from "@/components/ui/tabs";

export function SettingsContentFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-slot="settings-content-frame"
      className="flex w-full min-w-0 flex-col md:min-h-0 md:overflow-y-auto md:overscroll-contain md:pl-(--gap-inline)"
    >
      {children}
    </div>
  );
}

const SETTINGS_PANES: Record<SettingsTab, () => React.ReactNode> = {
  profile: () => <ProfileSettings />,
  "api-console": () => <ApiConsole />,
  interface: () => <InterfaceSettings />,
};

function resolveTab(value: string | null): SettingsTab {
  if (value === "appearance") return "interface";
  return isSettingsTab(value) ? value : "profile";
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get("tab"));

  const selectTab = (tab: SettingsTab) => {
    setSearchParams(tab === "profile" ? {} : { tab }, { replace: true });
  };

  return (
    <div className="mx-auto flex w-full max-w-(--measure-settings) flex-col gap-panel md:h-auto md:max-h-(--trading-region-height) md:min-h-0">
      <h1 className="type-heading font-semibold tracking-(--tracking-heading)">Settings</h1>

      <AgentRegistrationsWarning enabled={activeTab === "api-console"} />

      <section className="flex min-h-0 w-full flex-1 flex-col">
        <Tabs
          value={activeTab}
          onValueChange={(value: unknown) => {
            if (isSettingsTab(value)) selectTab(value);
          }}
          orientation="vertical"
          className="grid w-full min-h-0 flex-1 grid-cols-1 gap-0 md:h-full md:grid-cols-[var(--settings-nav-w)_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]"
        >
          <SettingsNav />
          <SettingsContentFrame>
            {SETTINGS_NAV_ITEMS.map((item) => (
              <TabsContent key={item.value} value={item.value} className="min-h-0">
                <h2 className="sr-only">{item.label}</h2>
                {SETTINGS_PANES[item.value]()}
              </TabsContent>
            ))}
          </SettingsContentFrame>
        </Tabs>
      </section>
    </div>
  );
}
