import { describe, it, expect } from 'vitest';
import {
  midiToFrequency,
  frequencyToMidi,
  midiToNoteName,
  positionToMidi,
  midiToPosition,
  nearestInScale,
  positionToSnappedMidi,
  bendMidi,
  BEND_ELASTICITY_SEMITONES,
  type PitchRange,
} from './pitch';
import { SCALES, type ScaleId } from './scales';

const RANGE = { baseMidi: 48, octaveSpan: 3 };

describe('midiToFrequency', () => {
  it('maps A4 to 440 Hz and C4 to ~261.63 Hz', () => {
    expect(midiToFrequency(69)).toBeCloseTo(440, 6);
    expect(midiToFrequency(60)).toBeCloseTo(261.6255653, 4);
  });

  it('is the inverse of frequencyToMidi', () => {
    for (const midi of [21, 48, 60, 69, 84, 108]) {
      expect(frequencyToMidi(midiToFrequency(midi))).toBeCloseTo(midi, 9);
    }
  });

  it('doubles frequency per octave', () => {
    expect(midiToFrequency(72) / midiToFrequency(60)).toBeCloseTo(2, 9);
  });
});

describe('midiToNoteName', () => {
  it('uses scientific pitch notation', () => {
    expect(midiToNoteName(60)).toBe('C4');
    expect(midiToNoteName(69)).toBe('A4');
    expect(midiToNoteName(48)).toBe('C3');
    expect(midiToNoteName(61)).toBe('C#4');
  });
});

describe('positionToMidi', () => {
  it('spans the configured range logarithmically', () => {
    expect(positionToMidi(0, RANGE)).toBeCloseTo(48, 9);
    expect(positionToMidi(1, RANGE)).toBeCloseTo(48 + 36, 9);
    expect(positionToMidi(0.5, RANGE)).toBeCloseTo(66, 9);
  });

  it('clamps out-of-range positions', () => {
    expect(positionToMidi(-0.5, RANGE)).toBeCloseTo(48, 9);
    expect(positionToMidi(1.5, RANGE)).toBeCloseTo(84, 9);
  });

  it('is monotonic non-decreasing', () => {
    let previous = -Infinity;
    for (let i = 0; i <= 100; i += 1) {
      const value = positionToMidi(i / 100, RANGE);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('round-trips with midiToPosition', () => {
    for (const pos of [0, 0.25, 0.5, 0.75, 1]) {
      expect(midiToPosition(positionToMidi(pos, RANGE), RANGE)).toBeCloseTo(pos, 9);
    }
  });
});

describe('nearestInScale', () => {
  it('rounds to the nearest semitone for chromatic', () => {
    expect(nearestInScale(60.2, 'chromatic')).toBe(60);
    expect(nearestInScale(60.8, 'chromatic')).toBe(61);
  });

  it('finds a member of a pentatonic scale', () => {
    const result = nearestInScale(61, 'majorPentatonic');
    expect(SCALES.majorPentatonic).toContain(((result % 12) + 12) % 12);
  });

  it('breaks ties toward the lower note', () => {
    expect(nearestInScale(60.5, 'chromatic')).toBe(60);
  });
});

describe('positionToSnappedMidi', () => {
  it('is the identity when strength is 0', () => {
    for (let i = 0; i <= 20; i += 1) {
      const pos = i / 20;
      expect(positionToSnappedMidi(pos, RANGE, 'chromatic', 0)).toBeCloseTo(
        positionToMidi(pos, RANGE),
        9,
      );
    }
  });

  it('lands exactly on a scale degree when strength is 1', () => {
    for (let i = 0; i <= 40; i += 1) {
      const pos = i / 40;
      const midi = positionToSnappedMidi(pos, RANGE, 'major', 1);
      expect(Number.isInteger(midi)).toBe(true);
      expect(SCALES.major).toContain(((midi % 12) + 12) % 12);
    }
  });

  it('stays monotonic non-decreasing at every strength', () => {
    for (const strength of [0, 0.25, 0.6, 1]) {
      let previous = -Infinity;
      for (let i = 0; i <= 200; i += 1) {
        const value = positionToSnappedMidi(i / 200, RANGE, 'major', strength);
        expect(value).toBeGreaterThanOrEqual(previous - 1e-9);
        previous = value;
      }
    }
  });

  it('pulls toward the scale degree without overshooting it', () => {
    const raw = positionToMidi(0.37, RANGE);
    const nearest = nearestInScale(raw, 'major');
    const snapped = positionToSnappedMidi(0.37, RANGE, 'major', 0.5);
    expect(Math.abs(snapped - nearest)).toBeLessThan(Math.abs(raw - nearest));
    expect(Math.sign(snapped - raw)).toBe(Math.sign(nearest - raw));
  });
});

describe('bendMidi', () => {
  it('is the raw pitch when the onset was not corrected', () => {
    for (const raw of [59.5, 60, 60.25, 61.8]) {
      expect(bendMidi(raw, 60, 60)).toBeCloseTo(raw, 12);
    }
  });

  it('starts exactly on the note that sounded', () => {
    // A tap at 60.4 snapped down to 60, and one at 59.7 snapped up to 60.
    expect(bendMidi(60.4, 60.4, 60)).toBeCloseTo(60, 12);
    expect(bendMidi(59.7, 59.7, 60)).toBeCloseTo(60, 12);
  });

  it('does not jump to the raw finger pitch on the first movement', () => {
    for (const offset of [-0.4, -0.1, 0.1, 0.4]) {
      const value = bendMidi(60.4 + Math.sign(offset) * 0.001, 60.4, 60.4 + offset);
      expect(Math.abs(value - (60.4 + offset))).toBeLessThan(0.01);
    }
  });

  it('is continuous across the press position', () => {
    const anchorRaw = 60.4;
    const anchorMidi = 60;
    let previous = bendMidi(anchorRaw - 0.02, anchorRaw, anchorMidi);
    for (let i = 1; i <= 400; i += 1) {
      const raw = anchorRaw - 0.02 + i * 0.0001;
      const value = bendMidi(raw, anchorRaw, anchorMidi);
      expect(Math.abs(value - previous)).toBeLessThan(0.001);
      previous = value;
    }
  });

  it('releases to the raw pitch after the elasticity distance', () => {
    for (const offset of [-0.5, -0.1, 0.2, 0.5, 1.5]) {
      const anchorRaw = 60.4;
      const anchorMidi = anchorRaw + offset;
      const width = Math.max(1.5 * Math.abs(offset), BEND_ELASTICITY_SEMITONES);
      for (const direction of [-1, 1]) {
        const raw = anchorRaw + direction * width;
        expect(bendMidi(raw, anchorRaw, anchorMidi)).toBeCloseTo(raw, 12);
      }
    }
  });

  it('stays monotonic for every direction of the snap correction', () => {
    const anchorRaw = 60.4;
    for (const offset of [-1.5, -0.4, -0.1, 0, 0.1, 0.4, 1.5]) {
      let previous = -Infinity;
      for (let i = -2000; i <= 2000; i += 1) {
        const raw = anchorRaw + i * 0.001;
        const value = bendMidi(raw, anchorRaw, anchorRaw + offset);
        expect(value).toBeGreaterThanOrEqual(previous - 1e-12);
        previous = value;
      }
    }
  });

  it('reaches pitches between the snapped notes instead of stepping', () => {
    // Full snap on a chromatic scale: 60.4 sounds as 60. Moving the finger to
    // the midpoint used to jump onto 61; it must now sit between the two.
    const value = bendMidi(60.5, 60.4, 60);
    expect(value).toBeGreaterThan(60);
    expect(value).toBeLessThan(61);
  });
});

describe('soft snap shape', () => {
  // A one-octave range so a semitone is exactly 1/12 of the axis.
  const unit: PitchRange = { baseMidi: 60, octaveSpan: 1 };
  const at = (midi: number, scale: ScaleId, strength: number) =>
    positionToSnappedMidi((midi - 60) / 12, unit, scale, strength);

  it('locks a small error exactly onto the degree', () => {
    // strength 0.6 => locked within 0.3 semitones of a note.
    for (const off of [0.05, 0.1, 0.2, 0.29]) {
      expect(at(60 + off, 'chromatic', 0.6)).toBe(60);
      expect(at(60 - off, 'chromatic', 0.6)).toBe(60);
    }
  });

  it('releases the pull at the midpoint between two degrees', () => {
    // The old distance-proportional pull was strongest here; it must now be nil,
    // otherwise the player can never leave the scale on purpose.
    expect(at(60.5, 'chromatic', 0.6)).toBe(60.5);
    expect(at(60.5, 'chromatic', 0.8)).toBe(60.5);
  });

  it('pulls hardest near the degree and lets go with distance', () => {
    const pull = (off: number) => Math.abs(at(60 + off, 'chromatic', 0.6) - (60 + off));
    expect(pull(0.05)).toBeCloseTo(0.05, 9);
    expect(pull(0.3)).toBeCloseTo(0.3, 9);
    // Beyond the lock the pull shrinks monotonically to zero at the midpoint.
    expect(pull(0.35)).toBeGreaterThan(pull(0.4));
    expect(pull(0.4)).toBeGreaterThan(pull(0.45));
    expect(pull(0.45)).toBeGreaterThan(pull(0.5));
    expect(pull(0.5)).toBe(0);
  });

  it('keeps every pitch between two degrees reachable below full strength', () => {
    for (const strength of [0.3, 0.6, 0.8]) {
      for (let target = 60.05; target < 60.5; target += 0.05) {
        let best = Infinity;
        for (let k = 0; k <= 2000; k += 1) {
          best = Math.min(best, Math.abs(at(60 + (k / 2000) * 0.5, 'chromatic', strength) - target));
        }
        expect(best).toBeLessThan(0.001);
      }
    }
  });

  it('never overshoots the degree it is pulling toward', () => {
    for (const strength of [0.2, 0.5, 0.9]) {
      for (let raw = 60.01; raw < 61; raw += 0.01) {
        const snapped = at(raw, 'chromatic', strength);
        const nearest = Math.abs(raw - 60) <= Math.abs(raw - 61) ? 60 : 61;
        expect(snapped).toBeGreaterThanOrEqual(Math.min(raw, nearest) - 1e-9);
        expect(snapped).toBeLessThanOrEqual(Math.max(raw, nearest) + 1e-9);
      }
    }
  });
});
