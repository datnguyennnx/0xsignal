import { TabsList, TabsTrigger } from "@/components/ui/tabs";

import { SETTINGS_NAV_ITEMS } from "./settings-nav-model";

const TAB_BOX_CLASS =
  "group w-full max-w-full flex-none justify-start rounded-control border-b-0 px-(--control-px) text-left hover:bg-(--control-hover-bg) data-active:bg-(--option-card-active-bg) data-active:text-(--selected-ink)";

export function SettingsNav() {
  return (
    <div className="col-span-1 w-full min-w-0 py-2 md:sticky md:top-0 md:self-start md:pr-2">
      <TabsList aria-label="Settings sections" variant="rail" className="w-full flex-col gap-1">
        {SETTINGS_NAV_ITEMS.map((item) => (
          <TabsTrigger key={item.value} value={item.value} className={TAB_BOX_CLASS}>
            <span className="flex h-(--action-h) min-w-0 flex-1 items-center truncate type-control">
              {item.label}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}
