import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  ATTACHMENT_KEY,
  FEEDBACK_APP,
  FEEDBACK_URL,
  attachReport,
  buildFeedbackAttachment,
  buildInstrumentReport,
} from './feedback';
import { DEFAULT_SETTINGS } from './state/schema';

const build = { version: '0.2.0', sha: '1a2b3c4', time: '2026-12-17T10:00:00.000Z' };

describe('buildInstrumentReport', () => {
  it('names the running build, because a stale cached bundle is invisible otherwise', () => {
    const text = buildInstrumentReport(DEFAULT_SETTINGS, { build });
    expect(text).toContain('Build: v0.2.0 · 1a2b3c4 · 2026-12-17T10:00:00.000Z');
  });

  it('carries the settings that shape a note', () => {
    const text = buildInstrumentReport(
      {
        ...DEFAULT_SETTINGS,
        scale: 'majorPentatonic',
        baseMidi: 48,
        octaveSpan: 2,
        shortAxis: 'harmony',
        harmony: 0.5,
        preset: 'bell',
        listen: true,
      },
      { build },
    );
    expect(text).toContain('Scale: Major pentatonic · base C3 · 2 octaves');
    expect(text).toContain('Harmony: 50% · diatonic voicing');
    expect(text).toContain('Preset: bell');
    expect(text).toContain('Microphone listening: on');
  });

  it('says when a learned song scale is in force, and when it is not', () => {
    expect(buildInstrumentReport(DEFAULT_SETTINGS, { build })).toContain('Song scale: none');
    expect(
      buildInstrumentReport(DEFAULT_SETTINGS, {
        build,
        song: { label: 'C major', scale: 'major' } as never,
      }),
    ).toContain('Song scale: C major');
    expect(
      buildInstrumentReport(DEFAULT_SETTINGS, {
        build,
        song: { label: 'C D E', scale: null } as never,
      }),
    ).toContain('Song scale: C D E (pitch classes only)');
  });
});

describe('buildFeedbackAttachment', () => {
  it('names the slug the page matches on, and the label it shows', () => {
    const attachment = buildFeedbackAttachment(DEFAULT_SETTINGS, { build }, 1_700_000_000_000);
    expect(attachment.app).toBe('digitofono');
    expect(FEEDBACK_APP).toBe('digitofono');
    expect(attachment.label).toBe('instrument state');
    expect(attachment.at).toBe(1_700_000_000_000);
    expect(attachment.version).toBe('v0.2.0 · 1a2b3c4');
    expect(attachment.text).toContain('instrument state');
  });

  it('points at the app’s own page', () => {
    expect(FEEDBACK_URL).toBe('https://barbuz.github.io/feedback/?app=digitofono');
  });
});

describe('attachReport', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('leaves the attachment under the shared key', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      setItem: (key: string, value: string) => store.set(key, value),
    });

    attachReport(DEFAULT_SETTINGS, { build });

    const written = JSON.parse(store.get(ATTACHMENT_KEY) as string);
    expect(written.app).toBe('digitofono');
    expect(written.text).toContain('digitofono — instrument state');
  });

  it('survives storage that refuses the write', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });

    expect(() => attachReport(DEFAULT_SETTINGS, { build })).not.toThrow();
  });
});
