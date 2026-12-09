import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../audio/presets';
import { DEFAULT_SETTINGS } from './schema';

/**
 * The store reads localStorage at module load, so each case installs a stub and
 * re-imports the module. It loads the current key or migrates the newest older
 * one, so a version change starts a new key and carries old values forward.
 */
function installStorage(seed: Record<string, string>) {
  const store = new Map(Object.entries(seed));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
  vi.stubGlobal('localStorage', localStorage);
  return store;
}

async function loadStore() {
  vi.resetModules();
  return import('./settings');
}

describe('settings persistence', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('falls back to defaults when nothing is stored', async () => {
    installStorage({});
    const { getSettings } = await loadStore();
    expect(getSettings().ensemble).toBe(0.75);
    expect(getSettings().snapStrength).toBe(1);
    expect(getSettings().preset).toBe('warm');
  });

  it('migrates settings from an older version and saves them as the current version', async () => {
    const storage = installStorage({
      'digitofono.settings.v3': JSON.stringify({
        version: 3,
        shortAxis: 'snapStrength',
        ensemble: 0.3,
        snapStrength: 0.6,
        scaleLines: 0,
      }),
    });

    const { getSettings } = await loadStore();
    const current = getSettings();
    expect(current.version).toBe(4);
    expect(current.ensemble).toBe(0.3);
    expect(current.snapStrength).toBe(0.6);
    expect(current.scaleLines).toBe(0);
    // The removed axis option falls back to a valid target.
    expect(current.shortAxis).toBe('harmony');
    // Fields absent from the old blob come from the defaults.
    expect(current.harmonyVoicing).toBe('diatonic');

    const saved = JSON.parse(storage.get('digitofono.settings.v4')!);
    expect(saved.version).toBe(4);
    expect(saved.ensemble).toBe(0.3);
    expect(saved.shortAxis).toBe('harmony');
    expect(storage.has('digitofono.settings.v3')).toBe(false);
  });

  it('migrates a mismatched version found under the current key', async () => {
    installStorage({
      'digitofono.settings.v4': JSON.stringify({ version: 3, ensemble: 0.2 }),
    });

    const { getSettings } = await loadStore();
    expect(getSettings().version).toBe(4);
    expect(getSettings().ensemble).toBe(0.2);
  });

  it('prefers the current version over older keys', async () => {
    installStorage({
      'digitofono.settings.v4': JSON.stringify({ ...DEFAULT_SETTINGS, ensemble: 0.1 }),
      'digitofono.settings.v3': JSON.stringify({ version: 3, ensemble: 0.9 }),
    });

    const { getSettings } = await loadStore();
    expect(getSettings().ensemble).toBe(0.1);
  });

  it('keeps settings saved by the current version', async () => {
    installStorage({
      'digitofono.settings.v4': JSON.stringify({
        ...DEFAULT_SETTINGS,
        ensemble: 0.1,
        volume: 0.42,
      }),
    });

    const { getSettings } = await loadStore();
    expect(getSettings()).toEqual({ ...DEFAULT_SETTINGS, ensemble: 0.1, volume: 0.42 });
  });

  it('fills missing fields from the defaults', async () => {
    installStorage({
      'digitofono.settings.v4': JSON.stringify({ version: 4, shortAxis: 'harmony' }),
    });

    const { getSettings } = await loadStore();
    expect(getSettings().shortAxis).toBe('harmony');
    expect(getSettings().harmonyVoicing).toBe('diatonic');
    expect(getSettings().listen).toBe(false);
  });

  it('falls back for any unknown axis id', async () => {
    installStorage({
      'digitofono.settings.v4': JSON.stringify({ version: 4, shortAxis: 'gone' }),
    });

    const { getSettings } = await loadStore();
    expect(getSettings().shortAxis).toBe('harmony');
  });
});

describe('preset selection', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('applies every tone value from a preset', async () => {
    installStorage({});
    const { applyPreset, getSettings } = await loadStore();

    applyPreset(PRESETS.pad);
    const current = getSettings();
    expect(current.preset).toBe('pad');
    expect(current.timbre).toBeCloseTo(PRESETS.pad.values.timbre, 9);
    expect(current.morph).toBeCloseTo(PRESETS.pad.values.morph, 9);
    expect(current.attack).toBeCloseTo(PRESETS.pad.values.attack, 9);
    expect(current.darkTilt).toBeCloseTo(PRESETS.pad.values.darkTilt, 9);
  });

  it('marks the preset custom when a tone value is edited', async () => {
    installStorage({});
    const { updateTone, getSettings } = await loadStore();

    updateTone({ morph: 0.91 });
    expect(getSettings().preset).toBe('custom');
    expect(getSettings().morph).toBeCloseTo(0.91, 9);
  });

  it('does not mark the preset custom for a non-tone setting', async () => {
    installStorage({});
    const { updateSettings, getSettings } = await loadStore();

    updateSettings({ reverbAmount: 0.5 });
    expect(getSettings().preset).toBe('warm');
    expect(getSettings().reverbAmount).toBe(0.5);
  });
});
