import { QUALITIES } from "../lib/format";
import { createJsonSetting } from "../lib/persistedSetting";
import { createSharedSetting } from "../lib/sharedSetting";
import type { MediaFormat } from "./types";

/** A format, quality and folder that are chosen together with one tap. */
export interface Preset {
  id: string;
  name: string;
  format: MediaFormat;
  quality: string;
  /** Native only: the folder inside the chosen one to save into, "" for none. */
  folder: string;
}

export interface Presets {
  list: Preset[];
  /** The one in use, until another format or quality is chosen by hand. */
  activeId: string | null;
}

const NO_PRESETS: Presets = { list: [], activeId: null };

function isPreset(value: unknown): value is Preset {
  if (typeof value !== "object" || value === null) return false;
  const { id, name, format, quality, folder } = value as Partial<Record<keyof Preset, unknown>>;
  if (typeof id !== "string" || typeof name !== "string" || typeof folder !== "string") return false;
  return (format === "audio" || format === "video") && typeof quality === "string" && QUALITIES[format].includes(quality);
}

function parsePresets(value: unknown): Presets {
  const { list, activeId } = value as Partial<Record<keyof Presets, unknown>>;
  const known = Array.isArray(list) ? list.filter(isPreset) : [];
  return { list: known, activeId: known.find(({ id }) => id === activeId)?.id ?? null };
}

const presetsSetting = createJsonSetting<Presets>("contentdownloader.presets", { fallback: NO_PRESETS, parse: parsePresets });

const sharedPresets = createSharedSetting(presetsSetting, NO_PRESETS);

/** Stores the presets and shows them wherever they are used. */
export const savePresets = sharedPresets.save;

export const usePresets = sharedPresets.useValue;

/** With this preset changed, or added if it is new. */
export function withPreset({ list, activeId }: Presets, preset: Preset): Presets {
  const isKnown = list.some(({ id }) => id === preset.id);
  // What is in use would no longer be what the preset says.
  return { list: isKnown ? list.map((known) => (known.id === preset.id ? preset : known)) : [...list, preset], activeId: activeId === preset.id ? null : activeId };
}

export function withoutPreset({ list, activeId }: Presets, removedId: string): Presets {
  return { list: list.filter(({ id }) => id !== removedId), activeId: activeId === removedId ? null : activeId };
}
