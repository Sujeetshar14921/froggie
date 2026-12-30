/**
 * Shared 16kHz Mono PCM WAV + Pre-Roll Ring Buffer + Web Audio VAD Capture Engine.
 * Captures 600ms BEFORE speech onset so first syllables ("Hello", "Hey", "Open")
 * are never clipped, and encodes directly to Whisper's native 16kHz Mono WAV format.
 */

export const TARGET_WHISPER_SAMPLE_RATE = 16_000;

export function downsampleFloat32(
  samples: Float32Array,
  inputRate: number,
  targetRate = TARGET_WHISPER_SAMPLE_RATE,
): Float32Array {
  if (inputRate === targetRate || samples.length === 0) return samples;
  if (inputRate < targetRate) return samples;

  const ratio = inputRate / targetRate;
  const newLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(newLength);

  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.min(
      samples.length,
      Math.round((offsetResult + 1) * ratio),
    );
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += samples[i];
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export function concatFloat32Chunks(chunks: Float32Array[]): Float32Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const out = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/** Encodes raw Float32 PCM samples into a clean 16-bit Mono 16kHz RIFF WAV Blob. */
export function encodePcmChunksToWavBlob(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = TARGET_WHISPER_SAMPLE_RATE,
): Blob {
  const merged = concatFloat32Chunks(chunks);
  const resampled = downsampleFloat32(merged, inputSampleRate, targetSampleRate);
  const dataByteLength = resampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAsciiString(view, 8, 'WAVE');
  writeAsciiString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // Mono = 1 channel
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true); // ByteRate = SampleRate * 1 * 2
  view.setUint16(32, 2, true); // BlockAlign
  view.setUint16(34, 16, true); // BitsPerSample
  writeAsciiString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < resampled.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export interface VoiceCaptureEngineOptions {
  preRollMs?: number;
  silenceHangoverMs?: number;
  maxTurnMs?: number;
  minSpeechMs?: number;
  onLevel?: (level0to100: number) => void;
  onSpeechStateChange?: (isUserSpeaking: boolean) => void;
  onUtteranceCaptured: (wavBlob: Blob) => void;
  onError?: (errMessage: string) => void;
}

export class VoiceCaptureEngine {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private muteGainNode: GainNode | null = null;

  private preRollFrames: Float32Array[] = [];
  private preRollSamples = 0;
  private activeFrames: Float32Array[] = [];
  private activeSamples = 0;
  private voicedFramesCount = 0;

  private inSpeech = false;
  private speechStartMs = 0;
  private lastVoiceMs = 0;
  private noiseFloor = 0.004;
  private paused = false;
  private disposed = false;

  private readonly preRollMs: number;
  private readonly silenceHangoverMs: number;
  private readonly maxTurnMs: number;
  private readonly minSpeechMs: number;
  private readonly options: VoiceCaptureEngineOptions;

  constructor(options: VoiceCaptureEngineOptions) {
    this.options = options;
    this.preRollMs = options.preRollMs ?? 450;
    this.silenceHangoverMs = options.silenceHangoverMs ?? 650;
    this.maxTurnMs = options.maxTurnMs ?? 20_000;
    this.minSpeechMs = options.minSpeechMs ?? 110;
  }

  /** Drops any currently active utterance buffer without sending it to transcription. */
  discardCurrentUtterance(): void {
    this.inSpeech = false;
    this.activeFrames = [];
    this.activeSamples = 0;
    this.voicedFramesCount = 0;
    this.preRollFrames = [];
    this.preRollSamples = 0;
    this.options.onSpeechStateChange?.(false);
  }

  isRunning(): boolean {
    return Boolean(this.stream && this.audioCtx && !this.disposed);
  }

  setPaused(nextPaused: boolean): void {
    if (this.paused === nextPaused) return;
    this.paused = nextPaused;
    if (nextPaused && this.inSpeech) {
      this.inSpeech = false;
      this.activeFrames = [];
      this.activeSamples = 0;
      this.voicedFramesCount = 0;
      this.options.onSpeechStateChange?.(false);
    }
    if (nextPaused) {
      this.options.onLevel?.(0);
    }
  }

  /** Manually finishes and dispatches whatever utterance is currently buffered. */
  flushUtterance(): boolean {
    if (!this.inSpeech || this.activeFrames.length === 0) return false;
    this.finalizeTurn(true);
    return true;
  }

  async start(): Promise<void> {
    if (this.isRunning()) return;
    this.disposed = false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error('Microphone capture API is not available in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    if (this.disposed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      for (const track of stream.getTracks()) track.stop();
      throw new Error('Web Audio API is unavailable in this browser.');
    }

    const audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }

    this.stream = stream;
    this.audioCtx = audioCtx;
    this.sourceNode = audioCtx.createMediaStreamSource(stream);

    // 2048 frames (~42ms @ 48kHz) balances low CPU overhead with instant syllable onset
    const processor = audioCtx.createScriptProcessor(2048, 1, 1);
    const muteGain = audioCtx.createGain();
    muteGain.gain.value = 0;

    const maxPreRollSamples = Math.round((audioCtx.sampleRate * this.preRollMs) / 1000);

    processor.onaudioprocess = (ev) => {
      if (this.disposed || this.paused) return;

      const input = ev.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);

      let sumSq = 0;
      for (let i = 0; i < copy.length; i += 1) {
        sumSq += copy[i] * copy[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, copy.length));

      if (!this.inSpeech) {
        this.noiseFloor = this.noiseFloor * 0.96 + Math.min(rms, 0.025) * 0.04;
      }

      // Sensitive adaptive threshold catches soft laptop mics cleanly while rejecting fan hum
      const onsetThreshold = Math.max(0.0075, this.noiseFloor * 2.2);
      const continueThreshold = onsetThreshold * 0.72;
      const level = Math.min(100, Math.round((rms / Math.max(0.04, onsetThreshold * 3.5)) * 100));
      this.options.onLevel?.(level);

      const now = Date.now();

      if (!this.inSpeech) {
        this.preRollFrames.push(copy);
        this.preRollSamples += copy.length;
        while (this.preRollSamples > maxPreRollSamples && this.preRollFrames.length > 1) {
          const removed = this.preRollFrames.shift()!;
          this.preRollSamples -= removed.length;
        }

        if (rms >= onsetThreshold) {
          this.inSpeech = true;
          this.speechStartMs = now;
          this.lastVoiceMs = now;
          this.voicedFramesCount = 1;
          // Prepend full 600ms pre-roll BEFORE speech onset so first consonants are preserved
          this.activeFrames = [...this.preRollFrames];
          this.activeSamples = this.preRollSamples;
          this.preRollFrames = [];
          this.preRollSamples = 0;
          this.options.onSpeechStateChange?.(true);
        }
        return;
      }

      this.activeFrames.push(copy);
      this.activeSamples += copy.length;

      if (rms >= continueThreshold) {
        this.lastVoiceMs = now;
        this.voicedFramesCount += 1;
      }

      const silenceElapsed = now - this.lastVoiceMs;
      const totalElapsed = now - this.speechStartMs;

      if (silenceElapsed >= this.silenceHangoverMs || totalElapsed >= this.maxTurnMs) {
        this.finalizeTurn(false);
      }
    };

    this.sourceNode.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(audioCtx.destination);
    this.processorNode = processor;
    this.muteGainNode = muteGain;
  }

  private finalizeTurn(forced: boolean): void {
    const sampleRate = this.audioCtx?.sampleRate ?? 48_000;
    const frames = this.activeFrames;
    const totalMs = (this.activeSamples / Math.max(1, sampleRate)) * 1000;
    const hadEnoughVoice =
      forced
        ? this.voicedFramesCount >= 1
        : this.voicedFramesCount >= 2 && totalMs >= this.minSpeechMs + this.preRollMs * 0.25;

    this.inSpeech = false;
    this.activeFrames = [];
    this.activeSamples = 0;
    this.voicedFramesCount = 0;
    this.options.onSpeechStateChange?.(false);

    if (!hadEnoughVoice || frames.length === 0) {
      return;
    }

    const wavBlob = encodePcmChunksToWavBlob(frames, sampleRate, TARGET_WHISPER_SAMPLE_RATE);
    if (wavBlob.size > 1600) {
      this.options.onUtteranceCaptured(wavBlob);
    }
  }

  stop(): void {
    this.disposed = true;
    this.inSpeech = false;
    this.activeFrames = [];
    this.preRollFrames = [];
    this.activeSamples = 0;
    this.preRollSamples = 0;
    this.options.onSpeechStateChange?.(false);
    this.options.onLevel?.(0);

    try {
      this.processorNode?.disconnect();
      this.sourceNode?.disconnect();
      this.muteGainNode?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.processorNode = null;
    this.sourceNode = null;
    this.muteGainNode = null;

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }
}
