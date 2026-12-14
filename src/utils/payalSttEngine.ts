import { DialectCode } from '../types';

const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const GROQ_API_KEY = (import.meta as any).env?.VITE_GROQ_API_KEY || '';
const CUSTOM_STT_URL = (import.meta as any).env?.VITE_STT_API_URL || '';

const WHISPER_MODELS = ['whisper-large-v3-turbo', 'whisper-large-v3'];

const AGRI_STT_PROMPT =
  'Payal, HAL, Krishi Sakhi, Kisan, fasal, gehu, dhan, sarson, tamatar, kapas, yellow rust, blight, blast, mitti, Soil Health Card, NPK, urea, DAP, potash, pH, NDVI, mandi, bhav, quintal, sinchai, spray.';

/**
 * Maps HAL dialect code to ISO-639-1 for Whisper.
 * Returns undefined for Hinglish so Whisper auto-handles code-switched Hindi + English.
 */
export function mapDialectToWhisperLang(dialect: DialectCode): string | undefined {
  switch (dialect) {
    case 'hi':
    case 'bho':
      return 'hi';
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
    case 'hinglish':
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
    english: 'en',
    en: 'en',
  };
  return map[lower];
}

export function getSupportedRecordingMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return 'audio/webm';
}

function getExtensionFromMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('ogg')) return 'ogg';
  return 'webm';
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
    'you',
    'bye',
    'mbc',
  ];
  return hallucinations.includes(cleaned);
}

/**
 * Transcribes a recorded audio Blob using open-source OpenAI Whisper Large v3 Turbo via Groq
 * (or optional VITE_STT_API_URL endpoint), returning both text and auto-detected language.
 */
export async function transcribeWithOpenSourceSTT(
  audioBlob: Blob,
  dialect: DialectCode
): Promise<SttResult | null> {
  if (!audioBlob || audioBlob.size < 1200) {
    return null;
  }

  const ext = getExtensionFromMime(audioBlob.type || 'audio/webm');
  const file = new File([audioBlob], `farmer_audio.${ext}`, {
    type: audioBlob.type || 'audio/webm',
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

  // 2. Open-source Whisper Large v3 Turbo hosted on Groq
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
      // Only add Hinglish agricultural prompt when dialect is explicitly Hindi/Hinglish/Bhojpuri;
      // in Auto or Telugu/Tamil/etc. keep prompt neutral so Whisper never biases away from regional script.
      if (dialect === 'hi' || dialect === 'hinglish' || dialect === 'bho') {
        formData.append('prompt', AGRI_STT_PROMPT);
      } else {
        formData.append('prompt', 'Agriculture, farming, crop.');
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
      if (transcript && !isLikelySilenceHallucination(transcript)) {
        return {
          text: transcript,
          detectedDialect: isoLang ? dialect : mapWhisperLanguageNameToDialect(data?.language),
          detectedLanguageName: data?.language,
        };
      }
      return null;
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
 * Real-time Microphone + Web Audio VAD Utterance Detector.
 * Automatically captures speech segments and emits a clean Blob on pause (~1.1s silence)
 * or when flushNow() is called manually.
 */
export class PayalMicVadListener {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private rafTimer: number | null = null;
  private isPaused = false;
  private isAgentSpeaking = false;
  private bargeInFrames = 0;
  private isSpeakingNow = false;
  private speechStartTs = 0;
  private lastLoudTs = 0;
  private destroyed = false;
  private mimeType = 'audio/webm';
  private callbacks: VadRecorderCallbacks;

  // Tuned thresholds for full-duplex phone-call responsiveness + echo rejection
  private readonly SPEECH_THRESHOLD = 0.022;
  private readonly BARGE_IN_THRESHOLD = 0.045;
  private readonly BARGE_IN_FRAMES_REQUIRED = 3; // ~195ms sustained human voice to interrupt
  private readonly SILENCE_HOLD_MS = 850;
  private readonly MIN_SPEECH_MS = 320;
  private readonly MAX_UTTERANCE_MS = 14000;

  constructor(callbacks: VadRecorderCallbacks) {
    this.callbacks = callbacks;
    this.mimeType = getSupportedRecordingMimeType();
  }

  async start(): Promise<void> {
    if (this.destroyed) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume().catch(() => {});
      }

      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      source.connect(this.analyser);

      this.monitorAudio();
    } catch (err: any) {
      this.callbacks.onError?.(err?.message || 'Microphone access denied or unavailable');
    }
  }

  setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused && this.isSpeakingNow) {
      this.cancelActiveRecording();
    }
    if (paused) {
      this.bargeInFrames = 0;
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
    if (this.isSpeakingNow && this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.stopAndEmitRecording();
    }
  }

  private monitorAudio(): void {
    if (this.destroyed || !this.analyser) return;

    const dataArray = new Uint8Array(this.analyser.fftSize);

    const tick = () => {
      if (this.destroyed || !this.analyser) return;

      if (!this.isPaused) {
        this.analyser.getByteTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sumSquares += norm * norm;
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        const uiLevel = Math.min(1, rms * 6);
        this.callbacks.onVolumeChange?.(uiLevel);

        const now = Date.now();

        if (!this.isSpeakingNow) {
          if (this.isAgentSpeaking) {
            // Require sustained louder voice to barge in while Payal is speaking (echo guard)
            if (rms >= this.BARGE_IN_THRESHOLD) {
              this.bargeInFrames += 1;
              if (this.bargeInFrames >= this.BARGE_IN_FRAMES_REQUIRED) {
                this.bargeInFrames = 0;
                this.lastLoudTs = now;
                this.beginRecording(now);
              }
            } else {
              this.bargeInFrames = 0;
            }
          } else if (rms >= this.SPEECH_THRESHOLD) {
            this.lastLoudTs = now;
            this.beginRecording(now);
          }
        } else {
          if (rms >= this.SPEECH_THRESHOLD) {
            this.lastLoudTs = now;
          }

          const spokenFor = now - this.speechStartTs;
          const silentFor = now - this.lastLoudTs;

          if (
            (silentFor >= this.SILENCE_HOLD_MS && spokenFor >= this.MIN_SPEECH_MS) ||
            spokenFor >= this.MAX_UTTERANCE_MS
          ) {
            this.stopAndEmitRecording();
          }
        }
      }

      this.rafTimer = window.setTimeout(tick, 65);
    };

    tick();
  }

  private beginRecording(now: number): void {
    if (!this.stream || this.mediaRecorder?.state === 'recording') return;
    this.isSpeakingNow = true;
    this.speechStartTs = now;
    this.lastLoudTs = now;
    this.chunks = [];
    this.callbacks.onSpeechStart?.();

    try {
      const recorder = new MediaRecorder(this.stream, { mimeType: this.mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.chunks.push(e.data);
        }
      };
      recorder.start(150);
      this.mediaRecorder = recorder;
    } catch {
      try {
        const recorder = new MediaRecorder(this.stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            this.chunks.push(e.data);
          }
        };
        recorder.start(150);
        this.mediaRecorder = recorder;
      } catch (err: any) {
        this.isSpeakingNow = false;
        this.callbacks.onError?.(err?.message || 'Unable to record audio');
      }
    }
  }

  private stopAndEmitRecording(): void {
    const recorder = this.mediaRecorder;
    const duration = Date.now() - this.speechStartTs;
    this.isSpeakingNow = false;
    this.mediaRecorder = null;

    if (!recorder || recorder.state === 'inactive') return;

    recorder.onstop = () => {
      if (this.destroyed || duration < this.MIN_SPEECH_MS) {
        this.chunks = [];
        return;
      }
      const blob = new Blob(this.chunks, { type: recorder.mimeType || this.mimeType });
      this.chunks = [];
      if (blob.size >= 1200) {
        this.callbacks.onUtteranceCaptured(blob);
      }
    };

    try {
      recorder.stop();
    } catch {
      this.chunks = [];
    }
  }

  private cancelActiveRecording(): void {
    const recorder = this.mediaRecorder;
    this.isSpeakingNow = false;
    this.mediaRecorder = null;
    this.chunks = [];
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {}
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.rafTimer !== null) {
      clearTimeout(this.rafTimer);
      this.rafTimer = null;
    }
    this.cancelActiveRecording();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }
}
