import type { ComponentType } from "react";

export interface PanelComponentProps {
  id: string;
}

export type SidePanelPresentation = "panel" | "sheet";

interface SidePanelRegistryEntry {
  component: ComponentType<PanelComponentProps>;
  title?: string;
  mobilePresentation?: SidePanelPresentation;
}

export type SidePanelRegistry = Record<string, SidePanelRegistryEntry>;

export interface SidePanelDescriptor {
  kind: string;
  id: string;
}

export interface PanelHeader {
  title: string;
  meta?: string;
}
