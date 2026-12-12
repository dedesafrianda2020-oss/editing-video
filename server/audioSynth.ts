import type { MusicStyleId } from '../src/types/editor';

const SAMPLE_RATE = 48000;

function writeWavHeader(
  numSamplesPerChannel: number,
  numChannels: number,
  sampleRate: number
): Buffer {
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamplesPerChannel * blockAlign;
  const buffer = Buffer.alloc(44);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

function encodeStereoWav(left: Float32Array, right: Float32Array): Buffer {
  const n = left.length;
  const header = writeWavHeader(n, 2, SAMPLE_RATE);
  const pcm = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const l = Math.max(-0.98, Math.min(0.98, left[i]));
    const r = Math.max(-0.98, Math.min(0.98, right[i]));
    pcm.writeInt16LE(Math.round(l * 32767), i * 4);
    pcm.writeInt16LE(Math.round(r * 32767), i * 4 + 2);
  }
  return Buffer.concat([header, pcm]);
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Adds a warm nylon/acoustic plucked string note using additive damped harmonics.
 */
function addAcousticPluck(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  freq: number,
  durationSec: number,
  amp: number,
  pan: number // -1 left to +1 right
) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);
  const leftGain = Math.cos(((pan + 1) * Math.PI) / 4) * amp;
  const rightGain = Math.sin(((pan + 1) * Math.PI) / 4) * amp;

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= left.length) continue;
    const t = i / SAMPLE_RATE;

    // Smooth finger-pluck attack (6ms) + warm acoustic body decay
    const attack = Math.min(1, t / 0.008);
    const bodyDecay = Math.exp(-t * 2.1);
    const brightDecay = Math.exp(-t * 5.8);
    const thirdDecay = Math.exp(-t * 9.5);

    const fundamental = Math.sin(2 * Math.PI * freq * t) * bodyDecay;
    const h2 = Math.sin(2 * Math.PI * freq * 2 * t + 0.2) * 0.36 * brightDecay;
    const h3 = Math.sin(2 * Math.PI * freq * 3 * t + 0.5) * 0.14 * thirdDecay;
    const h4 = Math.sin(2 * Math.PI * freq * 4 * t) * 0.05 * Math.exp(-t * 14);
    const subWarmth = Math.sin(2 * Math.PI * (freq * 0.5) * t) * 0.12 * bodyDecay;

    const sample = attack * (fundamental + h2 + h3 + h4 + subWarmth);
    left[idx] += sample * leftGain;
    right[idx] += sample * rightGain;
  }
}

/**
 * Adds a soft, lush pad chord with slow swell and warm stereo detuning.
 */
function addWarmPad(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  durationSec: number,
  freqs: number[],
  amp: number
) {
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durationSec * SAMPLE_RATE);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= left.length) continue;
    const t = i / SAMPLE_RATE;
    const u = i / len;

    // Smooth Hann-like swell
    const fadeIn = Math.min(1, t / 0.85);
    const fadeOut = Math.min(1, (durationSec - t) / 0.9);
    const env = Math.sin((fadeIn * Math.PI) / 2) * Math.sin((fadeOut * Math.PI) / 2);
    const breath = 0.92 + 0.08 * Math.sin(2 * Math.PI * 0.35 * t + u * 2);

    let sl = 0;
    let sr = 0;
    for (let f = 0; f < freqs.length; f++) {
      const base = freqs[f];
      // Subtle stereo chorus detune (+0.35Hz / -0.35Hz)
      sl +=
        Math.sin(2 * Math.PI * (base - 0.32) * t) +
        0.18 * Math.sin(2 * Math.PI * (base * 2 - 0.5) * t);
      sr +=
        Math.sin(2 * Math.PI * (base + 0.32) * t) +
        0.18 * Math.sin(2 * Math.PI * (base * 2 + 0.5) * t);
    }

    const scale = (amp * env * breath) / freqs.length;
    left[idx] += sl * scale;
    right[idx] += sr * scale;
  }
}

/**
 * Simple warm stereo reverb tail using multi-tap feedback delay.
 */
function applyGentleReverb(left: Float32Array, right: Float32Array, wet = 0.28) {
  const tapsL = [
    { delay: Math.floor(0.037 * SAMPLE_RATE), gain: 0.42 },
    { delay: Math.floor(0.067 * SAMPLE_RATE), gain: 0.3 },
    { delay: Math.floor(0.113 * SAMPLE_RATE), gain: 0.21 },
    { delay: Math.floor(0.173 * SAMPLE_RATE), gain: 0.14 },
  ];
  const tapsR = [
    { delay: Math.floor(0.043 * SAMPLE_RATE), gain: 0.42 },
    { delay: Math.floor(0.079 * SAMPLE_RATE), gain: 0.3 },
    { delay: Math.floor(0.127 * SAMPLE_RATE), gain: 0.21 },
    { delay: Math.floor(0.191 * SAMPLE_RATE), gain: 0.14 },
  ];

  const outL = new Float32Array(left.length);
  const outR = new Float32Array(right.length);

  for (let i = 0; i < left.length; i++) {
    let revL = 0;
    let revR = 0;
    for (const tap of tapsL) {
      if (i >= tap.delay) revL += left[i - tap.delay] * tap.gain;
    }
    for (const tap of tapsR) {
      if (i >= tap.delay) revR += right[i - tap.delay] * tap.gain;
    }
    // Cross-feed slightly for warm stereo width
    outL[i] = left[i] * (1 - wet) + (revL * 0.78 + revR * 0.22) * wet;
    outR[i] = right[i] * (1 - wet) + (revR * 0.78 + revL * 0.22) * wet;
  }

  left.set(outL);
  right.set(outR);
}

/**
 * Generates studio-quality stereo WAV background music tailored to the selected mood.
 */
export function generateBgmWav(style: MusicStyleId, durationSec: number): Buffer {
  const safeDur = Math.max(2, Math.min(180, durationSec));
  const totalSamples = Math.ceil(safeDur * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  if (style === 'none') {
    return encodeStereoWav(left, right);
  }

  // Serene D Major / B Minor reflective chord progression
  const chords = [
    { pad: [50, 57, 61, 66], arp: [50, 57, 62, 66, 69, 66, 62, 57] }, // Dmaj7
    { pad: [47, 54, 57, 62], arp: [47, 54, 59, 62, 66, 62, 59, 54] }, // Bm7
    { pad: [43, 50, 54, 59], arp: [43, 50, 55, 59, 62, 66, 62, 59] }, // Gmaj7
    { pad: [45, 52, 57, 62], arp: [45, 52, 57, 61, 64, 61, 57, 52] }, // Asus4 -> A
  ];

  const barDuration = style === 'cinematic_ambient' ? 3.2 : style === 'lofi_calm' ? 2.8 : 2.6;
  const numBars = Math.ceil(safeDur / barDuration) + 1;

  for (let bar = 0; bar < numBars; bar++) {
    const chord = chords[bar % chords.length];
    const barStart = bar * barDuration;

    if (style === 'acoustic_reflective') {
      // Soft background acoustic warmth pad
      addWarmPad(
        left,
        right,
        barStart,
        barDuration + 0.7,
        chord.pad.map(midiToFreq),
        0.14
      );

      // Gentle fingerpicked nylon acoustic arpeggio
      const step = barDuration / 8;
      for (let s = 0; s < 8; s++) {
        const noteTime = barStart + s * step;
        if (noteTime >= safeDur) break;
        const midi = chord.arp[s % chord.arp.length];
        const accent = s === 0 ? 0.34 : s === 4 ? 0.28 : 0.21;
        const pan = ((s % 4) - 1.5) * 0.22;
        addAcousticPluck(left, right, noteTime, midiToFreq(midi), 2.1, accent, pan);
      }
      // Subtle high bell-like melody grace note on beat 2 & 6
      if (barStart + step * 2 < safeDur) {
        addAcousticPluck(
          left,
          right,
          barStart + step * 2,
          midiToFreq(chord.arp[4] + 12),
          2.6,
          0.11,
          0.35
        );
      }
    } else if (style === 'cinematic_ambient') {
      // Deep warm string/pad bed
      addWarmPad(
        left,
        right,
        barStart,
        barDuration + 1.2,
        chord.pad.map(midiToFreq),
        0.26
      );
      addWarmPad(
        left,
        right,
        barStart + 0.4,
        barDuration + 0.9,
        chord.pad.slice(1).map((m) => midiToFreq(m + 12)),
        0.1
      );
      // Sparse emotional piano-harp drop on bar start
      addAcousticPluck(
        left,
        right,
        barStart + 0.05,
        midiToFreq(chord.arp[3] + 12),
        3.4,
        0.18,
        bar % 2 === 0 ? -0.25 : 0.25
      );
    } else if (style === 'lofi_calm') {
      // Warm Rhodes chord stabs + gentle low bass warmth
      addWarmPad(
        left,
        right,
        barStart,
        barDuration + 0.3,
        chord.pad.map(midiToFreq),
        0.2
      );
      const beat = barDuration / 4;
      for (let b = 0; b < 4; b++) {
        const t = barStart + b * beat;
        if (t >= safeDur) break;
        if (b === 0 || b === 2) {
          addAcousticPluck(left, right, t, midiToFreq(chord.pad[0]), 1.4, 0.26, -0.1);
        }
        if (b === 1 || b === 3) {
          addAcousticPluck(left, right, t + 0.04, midiToFreq(chord.arp[4]), 1.2, 0.16, 0.2);
        }
      }
    }
  }

  applyGentleReverb(left, right, style === 'cinematic_ambient' ? 0.36 : 0.26);

  // Clean fade-in (0.45s) and fade-out (0.9s)
  const fadeInSamples = Math.min(totalSamples, Math.floor(0.45 * SAMPLE_RATE));
  const fadeOutSamples = Math.min(totalSamples, Math.floor(0.9 * SAMPLE_RATE));
  for (let i = 0; i < fadeInSamples; i++) {
    const g = i / fadeInSamples;
    left[i] *= g;
    right[i] *= g;
  }
  for (let i = 0; i < fadeOutSamples; i++) {
    const idx = totalSamples - 1 - i;
    const g = i / fadeOutSamples;
    left[idx] *= g;
    right[idx] *= g;
  }

  return encodeStereoWav(left, right);
}

/**
 * Generates tasteful studio SFX accents aligned to Hook/Transition, Climax, and Closing CTA.
 */
export function generateSfxWav(
  durationSec: number,
  markers?: { transition?: number; climax?: number; cta?: number }
): Buffer {
  const safeDur = Math.max(2, Math.min(180, durationSec));
  const totalSamples = Math.ceil(safeDur * SAMPLE_RATE);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const transitionAt = markers?.transition ?? Math.min(2.35, safeDur * 0.24);
  const climaxAt = markers?.climax ?? Math.min(5.2, safeDur * 0.52);
  const ctaAt = markers?.cta ?? Math.max(0.5, safeDur - 1.35);

  // 1. Soft crystalline chime shimmer at transition (prayer mat reveal)
  const chimeNotes = [74, 78, 81, 86]; // D5, F#5, A5, D6
  chimeNotes.forEach((midi, i) => {
    addAcousticPluck(
      left,
      right,
      transitionAt + i * 0.085,
      midiToFreq(midi),
      1.3,
      0.16,
      (i - 1.5) * 0.25
    );
  });

  // 2. Gentle warm emotional air-swell leading into climax
  addWarmPad(
    left,
    right,
    Math.max(0, climaxAt - 0.6),
    1.6,
    [midiToFreq(62), midiToFreq(69), midiToFreq(74)],
    0.13
  );

  // 3. Soft warm bell accent when CTA appears
  addAcousticPluck(left, right, ctaAt, midiToFreq(74), 1.4, 0.2, -0.15);
  addAcousticPluck(left, right, ctaAt + 0.12, midiToFreq(81), 1.5, 0.17, 0.15);

  applyGentleReverb(left, right, 0.34);

  return encodeStereoWav(left, right);
}
