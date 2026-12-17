import { describe, expect, it } from 'vitest';
import { formatDiagnosticLog, type DiagnosticSnapshot } from './feedback';
import { DEFAULT_SETTINGS, type Settings } from './state/schema';

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  scale: 'minorPentatonic',
  preset: 'warm',
};

const snapshot: DiagnosticSnapshot = {
  build: { version: '1.2.3', sha: 'abc1234', time: '2026-12-01T10:00:00Z' },
  theme: 'dark',
  settings,
  presetCount: 2,
  song: null,
};

describe('formatDiagnosticLog', () => {
  it('names the build, so a stale cached bundle is visible in the report', () => {
    const log = formatDiagnosticLog(snapshot);
    expect(log).toContain('v1.2.3');
    expect(log).toContain('abc1234');
  });

  it('summarises the settings without dumping them', () => {
    const log = formatDiagnosticLog(snapshot);
    expect(log).toContain('Scale: minorPentatonic');
    expect(log).toContain('Saved presets: 2');
    expect(log).not.toContain('{"');
  });

  it('reports a loaded song scale by its label', () => {
    const log = formatDiagnosticLog({
      ...snapshot,
      song: {
        pitchClasses: [0, 2, 4],
        tonic: 0,
        scale: 'major',
        label: 'C major',
        confidence: 0.72,
        candidates: [],
        tuningCents: 0,
        lowMidi: 48,
        highMidi: 72,
        baseMidi: 48,
        octaveSpan: 3,
      },
    });
    expect(log).toContain('Song scale: C major (confidence 0.72)');
  });

  it('says so when no song is loaded', () => {
    expect(formatDiagnosticLog(snapshot)).toContain('Song scale: none');
  });
});
