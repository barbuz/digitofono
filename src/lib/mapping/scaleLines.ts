import { isInScale, type ScaleSpec } from './scales';
import { clamp01, midiToPosition, type PitchRange } from './pitch';

/** A single scale step, placed along the long axis of the playing surface. */
export interface ScaleLine {
  /** The MIDI note of this scale step. */
  midi: number;
  /** Normalized position along the long axis, 0 (low) .. 1 (high). */
  pos: number;
  /** True for the tonic of each octave, so it can be drawn a little stronger. */
  isTonic: boolean;
}

/**
 * Every step of `scale` reachable within `range`, in ascending pitch order.
 *
 * This is what the on-screen guide lines are drawn from, so it deliberately
 * uses the same position mapping as playback: a line sits exactly where the
 * snapped pitch for that note would be played.
 *
 * `tonicPc` overrides which pitch class is drawn as the tonic. A learned song
 * scale has a key that is independent of where its range happens to start, so
 * without it the strongest marks would sit on the lowest note on the board
 * rather than on the key's home note.
 */
export function scaleLines(
  range: PitchRange,
  scale: ScaleSpec,
  tonicPc?: number | null,
): ScaleLine[] {
  const lowest = Math.ceil(range.baseMidi);
  const highest = Math.floor(range.baseMidi + 12 * range.octaveSpan);
  const tonic =
    tonicPc === null || tonicPc === undefined
      ? ((Math.round(range.baseMidi) % 12) + 12) % 12
      : ((Math.round(tonicPc) % 12) + 12) % 12;

  const lines: ScaleLine[] = [];
  for (let midi = lowest; midi <= highest; midi += 1) {
    if (!isInScale(midi, scale)) continue;
    lines.push({
      midi,
      pos: midiToPosition(midi, range),
      isTonic: ((midi % 12) + 12) % 12 === tonic,
    });
  }
  return lines;
}

/** A scale line's share of the long axis that snaps to that note. */
export interface SnapBand {
  midi: number;
  pos: number;
  /** Fraction of the long axis covered below this note, 0..1. */
  lower: number;
  /** Fraction of the long axis covered above this note, 0..1. */
  upper: number;
  /** True for the tonic of each octave, so its band can be drawn stronger. */
  isTonic: boolean;
}

/**
 * The region around each scale line where the finger is locked to that note,
 * as a fraction of the long axis.
 *
 * `positionToSnappedMidi` locks within `snapStrength * half` semitones of a
 * degree, where `half` is half the distance to the neighbouring degree. The
 * width therefore grows with the snap strength and reaches the midpoint between
 * two notes at full strength, which is what the surface draws as a fading band.
 */
export function snapBands(
  lines: readonly ScaleLine[],
  range: PitchRange,
  snapStrength: number,
): SnapBand[] {
  const strength = clamp01(snapStrength);
  const semitoneSpan = 12 * range.octaveSpan;
  if (strength <= 0 || lines.length < 2 || !(semitoneSpan > 0)) return [];

  return lines.map((line, index) => {
    const gapBelow =
      index > 0 ? line.midi - lines[index - 1].midi : lines[index + 1].midi - line.midi;
    const gapAbove =
      index < lines.length - 1 ? lines[index + 1].midi - line.midi : gapBelow;
    return {
      midi: line.midi,
      pos: line.pos,
      lower: (strength * gapBelow) / 2 / semitoneSpan,
      upper: (strength * gapAbove) / 2 / semitoneSpan,
      isTonic: line.isTonic,
    };
  });
}

/**
 * The snap band containing `pos`, or null when the position falls between
 * bands. At full snap adjacent bands meet, so an exact midpoint matches both;
 * the nearest centre wins to keep the choice stable.
 */
export function snapBandAt(bands: readonly SnapBand[], pos: number): SnapBand | null {
  let nearest: SnapBand | null = null;
  let nearestDistance = Infinity;
  for (const band of bands) {
    if (pos < band.pos - band.lower || pos > band.pos + band.upper) continue;
    const distance = Math.abs(pos - band.pos);
    if (distance < nearestDistance) {
      nearest = band;
      nearestDistance = distance;
    }
  }
  return nearest;
}
