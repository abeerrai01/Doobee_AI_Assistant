import { DialectCode } from '../types';

const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_API_KEY = (import.meta as any).env?.VITE_GROQ_API_KEY || '';
const CUSTOM_STT_URL = (import.meta as any).env?.VITE_STT_API_URL || '';

// Full whisper-large-v3 is much more accurate on Indian accents and regional languages than turbo
const WHISPER_MODELS = ['whisper-large-v3', 'whisper-large-v3-turbo'];

const AGRI_STT_PROMPTS: Partial<Record<DialectCode, string>> = {
  hi: 'पायल, किसान, फसल, गेहूँ, धान, सरसों, गन्ना, आलू, टमाटर, खाद, यूरिया, मंडी भाव, सिंचाई, सरकारी योजना।',
  hinglish: 'Payal, Kisan, fasal, gehu, dhan, sarson, ganna, aloo, tamatar, khad, urea, mandi bhav, spray, government scheme.',
  en: 'Payal, farmer, crop, wheat, paddy, rice, mustard, sugarcane, potato, tomato, fertilizer, mandi price, irrigation, scheme.',
  te: 'పాయల్, రైతు, పంట, వరి, గోధుమ, పత్తి, మిరప, ఎరువులు, మండి ధర, నీటిపారుదల, ప్రభుత్వ పథకం.',
  ta: 'பாயல், விவசாயி, பயிர், நெல், கோதுமை, பருத்தி, உரம், மண்டி விலை, நீர்ப்பாசனம்.',
  mr: 'पायल, शेतकरी, पीक, गहू, तांदूळ, कापूस, ऊस, खत, बाजारभाव, सिंचन.',
};

export function mapDialectToWhisperLang(dialect: DialectCode): string | undefined {
  switch (dialect) {
    case 'hi':
    case 'bho':
    case 'hinglish':
      // Passing 'hi' for Hindi/Bhojpuri/Hinglish prevents random Urdu/Welsh/English mis-detection
      return dialect === 'hinglish' ? undefined : 'hi';
    case 'en':
      return 'en';
    case 'mr':
      return 'mr';
    case 'pa':
      return 'pa';
    case 'ta':
      return 'ta';
    case 'te':
      return 'te';
    case 'bn':
      return 'bn';
    case 'gu':
      return 'gu';
    case 'kn':
      return 'kn';
    case 'ml':
      return 'ml';
    case 'or':
      return 'or';
    case 'auto':
    default:
      return undefined;
  }
}

export interface SttResult {
  text: string;
  detectedDialect?: DialectCode;
  detectedLanguageName?: string;
}

function mapWhisperLanguageNameToDialect(langName?: string): DialectCode | undefined {
  if (!langName) return undefined;
  const lower = langName.trim().toLowerCase();
  const map: Record<string, DialectCode> = {
    telugu: 'te',
    te: 'te',
    tamil: 'ta',
    ta: 'ta',
    kannada: 'kn',
    kn: 'kn',
    malayalam: 'ml',
    ml: 'ml',
    gujarati: 'gu',
    gu: 'gu',
    marathi: 'mr',
    mr: 'mr',
    punjabi: 'pa',
    panjabi: 'pa',
    pa: 'pa',
    bengali: 'bn',
    bangla: 'bn',
    bn: 'bn',
    odia: 'or',
    oriya: 'or',
    or: 'or',
    hindi: 'hi',
    hi: 'hi',
    urdu: 'hi',
    ur: 'hi',
    english: 'en',
    en: 'en',
  };
  return map[lower];
}

function isLikelySilenceHallucination(text: string): boolean {
  const cleaned = text.trim().toLowerCase().replace(/[.,!?।]/g, '').trim();
  if (!cleaned || cleaned.length < 2) return true;
  const hallucinations = [
    'thank you',
    'thanks for watching',
    'thank you for watching',
    'please subscribe',
    'subtitles by',
    'amaraorg',
    'you',
    'bye',
    'mbc',
    'धन्यवाद',
  ];
  return hallucinations.includes(cleaned);
}

/**
 * Downsamples Float32 PCM audio from sourceSampleRate to 16kHz and encodes a clean mono 16-bit WAV Blob.
 */
function encodeWav16k(samples: Float32Array, sourceSampleRate: number): Blob {
  const targetRate = 16000;
  let pcmSamples: Float32Array;

  if (sourceSampleRate === targetRate) {
    pcmSamples = samples;
  } else {
    const ratio = sourceSampleRate / targetRate;
    const newLength = Math.max(1, Math.round(samples.length / ratio));
    pcmSamples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += samples[j];
        count++;
      }
      pcmSamples[i] = count > 0 ? sum / count : 0;
    }
  }

  const buffer = new ArrayBuffer(44 + pcmSamples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmSamples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, pcmSamples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < pcmSamples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, pcmSamples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Transcribes a recorded 16kHz WAV audio Blob using open-source OpenAI Whisper Large v3 via Groq
 * (or optional VITE_STT_API_URL endpoint), returning both text and auto-detected language.
 */
export async function transcribeWithOpenSourceSTT(
  audioBlob: Blob,
  dialect: DialectCode
): Promise<SttResult | null> {
  if (!audioBlob || audioBlob.size < 4000) {
    return null;
  }

  const ext = audioBlob.type.includes('wav') ? 'wav' : 'webm';
  const file = new File([audioBlob], `farmer_audio.${ext}`, {
    type: audioBlob.type || 'audio/wav',
  });
  const isoLang = mapDialectToWhisperLang(dialect);

  // 1. Optional custom open-source STT server (e.g. AI4Bharat IndicConformer / Faster-Whisper)
  if (CUSTOM_STT_URL) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (isoLang) formData.append('language', isoLang);
      const res = await fetch(CUSTOM_STT_URL, { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        const text = (data?.text || data?.transcript || '').trim();
        if (text && !isLikelySilenceHallucination(text)) {
          return {
            text,
            detectedDialect: mapWhisperLanguageNameToDialect(data?.language),
            detectedLanguageName: data?.language,
          };
        }
      }
    } catch (err) {
      console.warn('Custom STT endpoint error, falling back to Groq Whisper:', err);
    }
  }

  // 2. Open-source Whisper Large v3 hosted on Groq
  if (!GROQ_API_KEY) {
    return null;
  }

  for (const model of WHISPER_MODELS) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('model', model);
      formData.append('response_format', 'verbose_json');
      formData.append('temperature', '0');

      const promptHint = AGRI_STT_PROMPTS[dialect];
      if (promptHint) {
        formData.append('prompt', promptHint);
      }
      if (isoLang) {
        formData.append('language', isoLang);
      }

      const response = await fetch(GROQ_STT_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: formData,
      });

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const transcript = (data?.text || '').trim();
      if (!transcript || isLikelySilenceHallucination(transcript)) {
        return null;
      }

      // If Whisper misclassified spoken Hindi as Urdu (Arabic script), retry forcing language='hi' for Devanagari
      if (/[\u0600-\u06FF]/.test(transcript) && !isoLang) {
        const retryForm = new FormData();
        retryForm.append('file', file);
        retryForm.append('model', model);
        retryForm.append('response_format', 'verbose_json');
        retryForm.append('temperature', '0');
        retryForm.append('language', 'hi');
        const retryRes = await fetch(GROQ_STT_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
          body: retryForm,
        });
        if (retryRes.ok) {
          const retryData = await retryRes.json();
          const retryText = (retryData?.text || '').trim();
          if (retryText && !isLikelySilenceHallucination(retryText)) {
            return {
              text: retryText,
              detectedDialect: 'hi',
              detectedLanguageName: 'hindi',
            };
          }
        }
      }

      return {
        text: transcript,
        detectedDialect: isoLang ? dialect : mapWhisperLanguageNameToDialect(data?.language),
        detectedLanguageName: data?.language,
      };
    } catch (err) {
      console.warn(`Groq Whisper (${model}) transcription error:`, err);
    }
  }

  return null;
}

export function hasCloudOpenSourceSTT(): boolean {
  return Boolean(GROQ_API_KEY || CUSTOM_STT_URL);
}

export interface VadRecorderCallbacks {
  onSpeechStart?: () => void;
  onVolumeChange?: (level: number) => void;
  onUtteranceCaptured: (blob: Blob) => void;
  onError?: (err: string) => void;
}

/**
 * Full-Duplex 16kHz PCM WAV Ring-Buffer + Web Audio VAD Listener.
 * Keeps a ~450ms pre-roll ring buffer so the first syllable of speech is NEVER cut off,
 * captures clean PCM audio for Whisper, and supports instant barge-in while Payal speaks.
 */
export class PayalMicVadListener {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;

  private preRollChunks: Float32Array[] = [];
  private preRollSamplesCount = 0;
  private recordedChunks: Float32Array[] = [];
  private recordedSamplesCount = 0;

  private isPaused = false;
  private isAgentSpeaking = false;
  private bargeInFrames = 0;
  private isSpeakingNow = false;
  private speechStartTs = 0;
  private lastLoudTs = 0;
  private destroyed = false;
  private sampleRate = 48000;
  private callbacks: VadRecorderCallbacks;

  private readonly PRE_ROLL_MS = 480;
  private readonly SPEECH_THRESHOLD = 0.018;
  private readonly BARGE_IN_THRESHOLD = 0.042;
  private readonly BARGE_IN_FRAMES_REQUIRED = 2; // ~170ms sustained voice to interrupt
  private readonly SILENCE_HOLD_MS = 1000;
  private readonly MIN_SPEECH_MS = 320;
  private readonly MAX_UTTERANCE_MS = 14000;

  constructor(callbacks: VadRecorderCallbacks) {
    this.callbacks = callbacks;
  }

  async start(): Promise<void> {
    if (this.destroyed) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }
      this.sampleRate = this.audioCtx.sampleRate || 48000;

      this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);
      // 4096 buffer (~85ms @ 48kHz) captures smooth continuous PCM frames
      this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);
      this.silentGain = this.audioCtx.createGain();
      this.silentGain.gain.value = 0;

      this.processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
        if (this.destroyed || this.isPaused) return;
        const input = event.inputBuffer.getChannelData(0);
        this.processAudioFrame(new Float32Array(input));
      };

      this.sourceNode.connect(this.processorNode);
      this.processorNode.connect(this.silentGain);
      this.silentGain.connect(this.audioCtx.destination);
    } catch (err: any) {
      this.callbacks.onError?.(err?.message || 'Microphone access denied or unavailable');
    }
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused && this.isSpeakingNow) {
      this.resetRecordingState();
    }
    if (paused) {
      this.bargeInFrames = 0;
      this.preRollChunks = [];
      this.preRollSamplesCount = 0;
      this.callbacks.onVolumeChange?.(0);
    }
  }

  setAgentSpeaking(speaking: boolean): void {
    this.isAgentSpeaking = speaking;
    if (!speaking) {
      this.bargeInFrames = 0;
    }
  }

  flushNow(): void {
    if (this.isSpeakingNow && this.recordedSamplesCount > 0) {
      this.emitCapturedUtterance();
    }
  }

  private processAudioFrame(frame: Float32Array): void {
    let sumSquares = 0;
    for (let i = 0; i < frame.length; i++) {
      sumSquares += frame[i] * frame[i];
    }
    const rms = Math.sqrt(sumSquares / frame.length);
    const uiLevel = Math.min(1, rms * 6.5);
    this.callbacks.onVolumeChange?.(uiLevel);

    const now = Date.now();
    const maxPreRollSamples = Math.round((this.PRE_ROLL_MS / 1000) * this.sampleRate);

    if (!this.isSpeakingNow) {
      // Maintain rolling pre-roll buffer
      this.preRollChunks.push(frame);
      this.preRollSamplesCount += frame.length;
      while (this.preRollSamplesCount > maxPreRollSamples && this.preRollChunks.length > 1) {
        const removed = this.preRollChunks.shift();
        if (removed) this.preRollSamplesCount -= removed.length;
      }

      if (this.isAgentSpeaking) {
        if (rms >= this.BARGE_IN_THRESHOLD) {
          this.bargeInFrames += 1;
          if (this.bargeInFrames >= this.BARGE_IN_FRAMES_REQUIRED) {
            this.bargeInFrames = 0;
            this.beginSpeakingFromPreRoll(now);
          }
        } else {
          this.bargeInFrames = 0;
        }
      } else if (rms >= this.SPEECH_THRESHOLD) {
        this.beginSpeakingFromPreRoll(now);
      }
      return;
    }

    // Currently recording utterance
    this.recordedChunks.push(frame);
    this.recordedSamplesCount += frame.length;

    if (rms >= this.SPEECH_THRESHOLD) {
      this.lastLoudTs = now;
    }

    const spokenFor = now - this.speechStartTs;
    const silentFor = now - this.lastLoudTs;

    if (
      (silentFor >= this.SILENCE_HOLD_MS && spokenFor >= this.MIN_SPEECH_MS) ||
      spokenFor >= this.MAX_UTTERANCE_MS
    ) {
      this.emitCapturedUtterance();
    }
  }

  private beginSpeakingFromPreRoll(now: number): void {
    this.isSpeakingNow = true;
    this.speechStartTs = now;
    this.lastLoudTs = now;
    this.recordedChunks = [...this.preRollChunks];
    this.recordedSamplesCount = this.preRollSamplesCount;
    this.preRollChunks = [];
    this.preRollSamplesCount = 0;
    this.callbacks.onSpeechStart?.();
  }

  private emitCapturedUtterance(): void {
    const duration = Date.now() - this.speechStartTs;
    const chunks = this.recordedChunks;
    const totalSamples = this.recordedSamplesCount;
    this.resetRecordingState();

    if (this.destroyed || duration < this.MIN_SPEECH_MS || totalSamples === 0) {
      return;
    }

    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const wavBlob = encodeWav16k(merged, this.sampleRate);
    if (wavBlob.size >= 4000) {
      this.callbacks.onUtteranceCaptured(wavBlob);
    }
  }

  private resetRecordingState(): void {
    this.isSpeakingNow = false;
    this.recordedChunks = [];
    this.recordedSamplesCount = 0;
  }

  destroy(): void {
    this.destroyed = true;
    this.resetRecordingState();
    this.preRollChunks = [];
    this.preRollSamplesCount = 0;

    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      this.processorNode.disconnect();
      this.processorNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.silentGain) {
      this.silentGain.disconnect();
      this.silentGain = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
