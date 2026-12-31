import type { ComponentType } from "react";

/** One selectable animated background, and the curated controls to customize it in Settings. */
export interface BackgroundDefinition<TParams extends object = Record<string, unknown>> {
  /** Stable id, persisted in AsyncStorage — never rename once shipped. */
  id: string;
  /** i18n key for its name in the gallery. */
  labelKey: string;
  /** Renders the full-screen animated background itself, driven live by `params`. */
  component: ComponentType<{ params: TParams }>;
  /** Still picture for the gallery; fills its parent. Never the live background: twenty of those would run at once. */
  Preview: ComponentType;
  /** Renders the curated controls shown in Settings; left out by backgrounds with nothing to adjust. */
  ParamsPanel?: ComponentType<{ params: TParams; onChange: (params: TParams) => void }>;
  /** Seed values applied when the user first selects this background. */
  defaultParams: TParams;
}
