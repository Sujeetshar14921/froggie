import { describe, expect, it } from 'vitest';
import {
  downsampleFloat32,
  encodePcmChunksToWavBlob,
  TARGET_WHISPER_SAMPLE_RATE,
} from './voiceCaptureEngine';

describe('voiceCaptureEngine 16kHz PCM WAV encoding', () => {
  it('downsamples 48kHz PCM to 16kHz cleanly and writes a valid RIFF WAV header', async () => {
    const oneSecond48k = new Float32Array(48_000);
    for (let i = 0; i < oneSecond48k.length; i += 1) {
      oneSecond48k[i] = Math.sin((2 * Math.PI * 440 * i) / 48_000) * 0.4;
    }

    const downsampled = downsampleFloat32(oneSecond48k, 48_000, TARGET_WHISPER_SAMPLE_RATE);
    expect(downsampled.length).toBe(16_000);

    const wavBlob = encodePcmChunksToWavBlob(
      [oneSecond48k.slice(0, 24_000), oneSecond48k.slice(24_000)],
      48_000,
      TARGET_WHISPER_SAMPLE_RATE,
    );

    expect(wavBlob.type).toBe('audio/wav');
    // 44 byte WAV header + 16,000 samples * 2 bytes per sample = 32,044 bytes
    expect(wavBlob.size).toBe(32_044);

    const bytes = new Uint8Array(await wavBlob.arrayBuffer());
    const ascii = (start: number, len: number) =>
      String.fromCharCode(...bytes.slice(start, start + len));
    const view = new DataView(bytes.buffer);

    expect(ascii(0, 4)).toBe('RIFF');
    expect(ascii(8, 4)).toBe('WAVE');
    expect(ascii(12, 4)).toBe('fmt ');
    expect(ascii(36, 4)).toBe('data');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(16_000); // 16kHz
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
  });
});
