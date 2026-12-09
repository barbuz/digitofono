import { writable, get, type Readable } from 'svelte/store';
import { SHORT_AXIS_IDS } from '../mapping/shortAxis';
import {
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
  type PresetSelection,
  type Settings,
  type ToneState,
} from './schema';

const STORAGE_PREFIX = 'digitofono.settings.v';
const STORAGE_KEY = `${STORAGE_PREFIX}${SETTINGS_VERSION}`;

interface LoadedSettings {
  value: Settings;
  /** Old key to remove once the migrated value is saved under the current key. */
  migratedFrom?: string;
}

function readStored(key: string): Partial<Settings> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Partial<Settings>;
  } catch {
    return null;
  }
}

function normalize(parsed: Partial<Settings>): Settings {
  // The removed `snapStrength` axis is the one stale value that would hand
  // resolveAxes an unknown target; everything else is filled by the defaults.
  const shortAxis = (SHORT_AXIS_IDS as readonly string[]).includes(parsed.shortAxis ?? '')
    ? (parsed.shortAxis as Settings['shortAxis'])
    : DEFAULT_SETTINGS.shortAxis;
  return { ...DEFAULT_SETTINGS, ...parsed, version: SETTINGS_VERSION, shortAxis };
}

function load(): LoadedSettings {
  if (typeof localStorage === 'undefined') return { value: { ...DEFAULT_SETTINGS } };

  const current = readStored(STORAGE_KEY);
  if (current) return { value: normalize(current) };

  for (let version = SETTINGS_VERSION - 1; version >= 1; version -= 1) {
    const key = `${STORAGE_PREFIX}${version}`;
    const old = readStored(key);
    if (old) return { value: normalize(old), migratedFrom: key };
  }

  return { value: { ...DEFAULT_SETTINGS } };
}

function persist(value: Settings): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    // Storage may be unavailable (private mode); playing still works.
    return false;
  }
}

function createSettingsStore() {
  const loaded = load();
  const store = writable<Settings>(loaded.value);
  store.subscribe((value) => {
    if (!persist(value) || !loaded.migratedFrom) return;
    try {
      localStorage.removeItem(loaded.migratedFrom);
    } catch {
      // The current blob is saved; leaving the old key is harmless.
    }
    loaded.migratedFrom = undefined;
  });
  return store;
}

export const settings = createSettingsStore();

export function updateSettings(patch: Partial<Settings>): void {
  settings.update((current) => ({ ...current, ...patch }));
}

/** Edit a tone value; the preset selection becomes `custom`. */
export function updateTone(patch: Partial<ToneState>): void {
  settings.update((current) => ({ ...current, ...patch, preset: 'custom' }));
}

/** Apply a preset snapshot, preserving non-tone settings. */
export function applyPreset(preset: { id: PresetSelection; values: ToneState }): void {
  settings.update((current) => ({ ...current, ...preset.values, preset: preset.id }));
}

/** The current tone values, for saving a user preset. */
export function toneValues(value: Settings): ToneState {
  return {
    timbre: value.timbre,
    morph: value.morph,
    harmony: value.harmony,
    voiceLevel: value.voiceLevel,
    filterQ: value.filterQ,
    attack: value.attack,
    decay: value.decay,
    sustain: value.sustain,
    release: value.release,
    darkTilt: value.darkTilt,
    darkEven: value.darkEven,
    brightTilt: value.brightTilt,
    brightEven: value.brightEven,
  };
}

export function resetSettings(): void {
  settings.set({ ...DEFAULT_SETTINGS });
}

export function getSettings(): Settings {
  return get(settings);
}

export type SettingsStore = Readable<Settings>;
