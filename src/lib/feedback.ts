import { get } from 'svelte/store';
import { BUILD_INFO, type BuildInfo } from './version';
import { settings } from './state/settings';
import { theme } from './state/theme';
import { userPresets } from './state/userPresets';
import type { Settings } from './state/schema';
import type { SongScale } from './mapping/songScale';

/** Must match the `?app=` slug on the hub's feedback page. */
export const FEEDBACK_APP = 'digitofono';
export const FEEDBACK_URL = `https://barbuz.github.io/feedback/?app=${FEEDBACK_APP}`;

const ATTACHMENT_KEY = 'barbuz_feedback_attachment';

export interface DiagnosticSnapshot {
  build: BuildInfo;
  theme: string;
  settings: Settings;
  presetCount: number;
  song: SongScale | null;
}

/**
 * The log a report carries. Only what the app knows: the page adds the browser
 * and the screen size itself, so repeating them here would be noise.
 */
export function formatDiagnosticLog(snapshot: DiagnosticSnapshot): string {
  const { build, theme: face, settings: s, presetCount, song } = snapshot;

  return [
    'digitofono — diagnostic log',
    `Build: v${build.version} (${build.sha}, built ${build.time})`,
    `Settings version: ${s.version}`,
    `Theme: ${face}`,
    `Scale: ${s.scale}`,
    `Preset: ${s.preset}`,
    `Tuning: base MIDI ${s.baseMidi}, ${s.octaveSpan} octaves, snap ${s.snapStrength.toFixed(2)}`,
    `Harmony: ${s.harmonyVoicing}`,
    `Mix: volume ${s.volume.toFixed(2)}, reverb ${s.reverbAmount.toFixed(2)}, ensemble ${s.ensemble.toFixed(2)}, vibrato ${s.vibrato.toFixed(2)}`,
    `Listening to the mic: ${s.listen ? 'on' : 'off'}`,
    `Saved presets: ${presetCount}`,
    `Song scale: ${song ? `${song.label} (confidence ${song.confidence.toFixed(2)})` : 'none'}`,
    '',
  ].join('\n');
}

export function diagnosticSnapshot(song: SongScale | null): DiagnosticSnapshot {
  return {
    build: BUILD_INFO,
    theme: get(theme),
    settings: get(settings),
    presetCount: get(userPresets).length,
    song,
  };
}

/**
 * Leave the log where `/feedback/` will find it. Called on the click that means
 * "send feedback", never on load: the page only reads a log somebody has just
 * asked it to carry. Storage being blocked is not an error — the page simply
 * shows nothing to attach.
 */
export function writeFeedbackAttachment(song: SongScale | null): void {
  const attachment = {
    app: FEEDBACK_APP,
    at: Date.now(),
    version: BUILD_INFO.version,
    label: 'diagnostic log',
    text: formatDiagnosticLog(diagnosticSnapshot(song)),
  };

  try {
    localStorage.setItem(ATTACHMENT_KEY, JSON.stringify(attachment));
  } catch {
    // Storage blocked: the report goes without a log.
  }
}
