/**
 * The handoff to the hub's feedback page. The page cannot see what the
 * instrument was set to when a note went wrong, so the report carries it: the
 * build that is running, the settings that shaped the sound, and the song scale
 * if one was learned from a recording.
 *
 * The page reads the key once on mount, shows the text, and lets the reader
 * drop it before sending. Nothing here runs on load — only on the click that
 * means "send a report".
 */
import { midiToNoteName } from './mapping/pitch';
import { SCALE_LABELS } from './mapping/scales';
import { SHORT_AXIS_LABELS } from './mapping/shortAxis';
import type { Settings } from './state/schema';
import type { SongScale } from './mapping/songScale';
import type { BuildInfo } from './version';

export const FEEDBACK_APP = 'digitofono';
export const FEEDBACK_URL = `https://barbuz.github.io/feedback/?app=${FEEDBACK_APP}`;
export const ATTACHMENT_KEY = 'barbuz_feedback_attachment';

/** The page's contract; `app` must match the `?app=` slug or the page drops it. */
export interface FeedbackAttachment {
  app: string;
  at: number;
  version: string;
  label: string;
  text: string;
}

export interface ReportMeta {
  build: BuildInfo;
  /** The song scale in force, or null when the instrument plays its own. */
  song?: SongScale | null;
}

const pct = (value: number): string => `${Math.round(value * 100)}%`;

/**
 * The instrument as it was: one line per thing a wrong note could come from.
 * Plain text, because the feedback page shows it in a monospace block and the
 * inbox gets the same string.
 */
export function buildInstrumentReport(settings: Settings, meta: ReportMeta): string {
  const song = meta.song
    ? `${meta.song.label}${meta.song.scale ? '' : ' (pitch classes only)'}`
    : 'none';
  return [
    'digitofono — instrument state',
    `Build: v${meta.build.version} · ${meta.build.sha} · ${meta.build.time}`,
    `Scale: ${SCALE_LABELS[settings.scale]} · base ${midiToNoteName(settings.baseMidi)} · ${settings.octaveSpan} octaves`,
    `Snap: ${pct(settings.snapStrength)} · fret guides ${pct(settings.scaleLines)}`,
    `Short axis: ${SHORT_AXIS_LABELS[settings.shortAxis]}`,
    `Harmony: ${pct(settings.harmony)} · ${settings.harmonyVoicing} voicing`,
    `Preset: ${settings.preset}`,
    `Envelope: attack ${settings.attack}s · decay ${settings.decay}s · sustain ${pct(settings.sustain)} · release ${settings.release}s`,
    `Level: ${pct(settings.voiceLevel)} · master ${pct(settings.volume)} · reverb ${pct(settings.reverbAmount)} · ensemble ${pct(settings.ensemble)} · vibrato ${pct(settings.vibrato)}`,
    `Microphone listening: ${settings.listen ? 'on' : 'off'}`,
    `Song scale: ${song}`,
  ].join('\n');
}

export function buildFeedbackAttachment(
  settings: Settings,
  meta: ReportMeta,
  at: number = Date.now(),
): FeedbackAttachment {
  return {
    app: FEEDBACK_APP,
    at,
    version: `v${meta.build.version} · ${meta.build.sha}`,
    label: 'instrument state',
    text: buildInstrumentReport(settings, meta),
  };
}

/**
 * Write the attachment for the page to pick up. Called from the click, never on
 * load: storage that refuses the write costs the report its details and nothing
 * else, so the link still goes where it was going.
 */
export function attachReport(settings: Settings, meta: ReportMeta): void {
  try {
    localStorage.setItem(ATTACHMENT_KEY, JSON.stringify(buildFeedbackAttachment(settings, meta)));
  } catch {
    /* private mode or a full quota: the report travels without the details */
  }
}
