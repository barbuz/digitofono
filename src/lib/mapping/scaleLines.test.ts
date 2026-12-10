import { describe, expect, it } from 'vitest';
import { scaleLines, snapBandAt, snapBands } from './scaleLines';
import { positionToMidi, type PitchRange } from './pitch';
import { isInScale } from './scales';

const range: PitchRange = { baseMidi: 48, octaveSpan: 3 };

describe('scaleLines', () => {
  it('places a line on every step of the scale, and nothing else', () => {
    const lines = scaleLines(range, 'major');
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(isInScale(line.midi, 'major')).toBe(true);
    }
  });

  it('includes exactly the in-scale notes across the whole range', () => {
    const lines = scaleLines(range, 'majorPentatonic');
    const expected: number[] = [];
    for (let midi = 48; midi <= 48 + 36; midi += 1) {
      if (isInScale(midi, 'majorPentatonic')) expected.push(midi);
    }
    expect(lines.map((l) => l.midi)).toEqual(expected);
  });

  it('is ascending and strictly increasing in position', () => {
    const lines = scaleLines(range, 'major');
    for (let i = 1; i < lines.length; i += 1) {
      expect(lines[i].midi).toBeGreaterThan(lines[i - 1].midi);
      expect(lines[i].pos).toBeGreaterThan(lines[i - 1].pos);
    }
  });

  it('places each line exactly where that note would be played', () => {
    // The guide lines must agree with the pitch mapping, otherwise they lie
    // about where the notes are.
    for (const line of scaleLines(range, 'dorian')) {
      expect(line.pos).toBeCloseTo(
        (line.midi - range.baseMidi) / (12 * range.octaveSpan),
        10,
      );
      expect(positionToMidi(line.pos, range)).toBeCloseTo(line.midi, 10);
    }
  });

  it('keeps every position within the 0..1 surface', () => {
    for (const line of scaleLines(range, 'chromatic')) {
      expect(line.pos).toBeGreaterThanOrEqual(0);
      expect(line.pos).toBeLessThanOrEqual(1);
    }
  });

  it('flags the tonic of each octave', () => {
    const lines = scaleLines(range, 'major');
    const tonics = lines.filter((l) => l.isTonic).map((l) => l.midi);
    expect(tonics).toEqual([48, 60, 72, 84]);
  });

  it('handles a tonic that is not C', () => {
    const lines = scaleLines({ baseMidi: 50, octaveSpan: 2 }, 'major');
    const tonics = lines.filter((l) => l.isTonic).map((l) => l.midi);
    expect(tonics).toEqual([50, 62, 74]);
  });

  it('gives a chromatic scale a line per semitone', () => {
    const lines = scaleLines({ baseMidi: 60, octaveSpan: 1 }, 'chromatic');
    expect(lines.map((l) => l.midi)).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
  });

  it('returns just the base note when the range has zero span', () => {
    // A zero-width range maps every position to the base note, so there is a
    // single, unambiguous line.
    const lines = scaleLines({ baseMidi: 60, octaveSpan: 0 }, 'chromatic');
    expect(lines.map((l) => l.midi)).toEqual([60]);
    expect(lines[0].pos).toBe(0);
  });
});

describe('scaleLines with a learned song scale', () => {
  it('draws a line on every song note and no other', () => {
    const songRange: PitchRange = { baseMidi: 54, octaveSpan: 2.5 };
    const pitchClasses = [0, 4, 7, 9, 11];
    const lines = scaleLines(songRange, pitchClasses);

    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(pitchClasses).toContain(((line.midi % 12) + 12) % 12);
    }
    // A pitch class the song never uses must not get a guide line.
    expect(lines.some((line) => ((line.midi % 12) + 12) % 12 === 1)).toBe(false);
  });

  it('puts the lines where the notes would actually sound', () => {
    const songRange: PitchRange = { baseMidi: 54, octaveSpan: 2.5 };
    const lines = scaleLines(songRange, [0, 4, 7]);
    for (const line of lines) {
      expect(line.pos).toBeCloseTo(
        (line.midi - songRange.baseMidi) / (12 * songRange.octaveSpan),
        10,
      );
    }
  });

  it('marks the song tonic instead of the range base note', () => {
    // A major learned in a range that starts on F#: the strong marks must sit
    // on A, not on the lowest note of the board.
    const songRange: PitchRange = { baseMidi: 54, octaveSpan: 2.5 };
    const lines = scaleLines(songRange, [9, 11, 1, 2, 4, 6, 8], 9);
    const tonics = lines.filter((line) => line.isTonic).map((line) => line.midi);
    expect(tonics).toEqual([57, 69, 81]);
  });

  it('falls back to the range base note when no tonic is known', () => {
    const lines = scaleLines(range, 'major', null);
    expect(lines.filter((line) => line.isTonic).map((line) => line.midi)).toEqual([
      48, 60, 72, 84,
    ]);
  });
});

describe('snapBands', () => {
  const lines = scaleLines({ baseMidi: 60, octaveSpan: 1 }, 'major');

  it('has no bands when snapping is off', () => {
    expect(snapBands(lines, { baseMidi: 60, octaveSpan: 1 }, 0)).toEqual([]);
  });

  it('grows the locked region with snap strength', () => {
    const half = snapBands(lines, { baseMidi: 60, octaveSpan: 1 }, 0.5);
    const full = snapBands(lines, { baseMidi: 60, octaveSpan: 1 }, 1);
    for (let i = 0; i < half.length; i += 1) {
      expect(full[i].lower).toBeCloseTo(half[i].lower * 2, 9);
      expect(full[i].upper).toBeCloseTo(half[i].upper * 2, 9);
    }
  });

  it('meets at the midpoint between notes at full strength', () => {
    const full = snapBands(lines, { baseMidi: 60, octaveSpan: 1 }, 1);
    // C4 to D4 is two semitones; each side covers one semitone at full snap.
    expect(full[0].upper).toBeCloseTo(1 / 12, 9);
    expect(full[1].lower).toBeCloseTo(1 / 12, 9);
  });

  it('keeps the tonic flag so tonic bands can be drawn stronger', () => {
    const full = snapBands(lines, { baseMidi: 60, octaveSpan: 1 }, 1);
    expect(full.map((band) => band.isTonic)).toEqual(lines.map((line) => line.isTonic));
  });
});

describe('snapBandAt', () => {
  const range: PitchRange = { baseMidi: 60, octaveSpan: 1 };
  const lines = scaleLines(range, 'major');

  it('returns the band containing the position', () => {
    const bands = snapBands(lines, range, 0.5);
    expect(snapBandAt(bands, bands[0].pos)?.midi).toBe(bands[0].midi);
  });

  it('returns null between bands at partial snap', () => {
    const bands = snapBands(lines, range, 0.5);
    const midpoint = (bands[0].pos + bands[1].pos) / 2;
    expect(snapBandAt(bands, midpoint)).toBeNull();
  });

  it('returns null when there are no bands', () => {
    expect(snapBandAt([], 0.5)).toBeNull();
  });

  it('picks a band at the meeting point of full-snap neighbours', () => {
    const bands = snapBands(lines, range, 1);
    const midpoint = (bands[0].pos + bands[1].pos) / 2;
    const band = snapBandAt(bands, midpoint);
    expect([bands[0].midi, bands[1].midi]).toContain(band?.midi);
  });
});
