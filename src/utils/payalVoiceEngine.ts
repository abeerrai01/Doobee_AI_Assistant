/**
 * Payal Voice Audio Engine
 * Real-time Streaming TTS via Cartesia `/tts/sse` (24kHz `pcm_f32le` chunks)
 * scheduled gaplessly on an unlocked Web AudioContext, with `/tts/bytes` and
 * browser Web Speech Synthesis fallback.
 */

import { detectIndianLanguageFromText } from '../services/payalAgri';

const CARTESIA_SSE_URL = 'https://api.cartesia.ai/tts/sse';
const CARTESIA_BYTES_URL = 'https://api.cartesia.ai/tts/bytes';
const CARTESIA_VOICE_ID =
  (import.meta as any).env?.VITE_CARTESIA_VOICE_ID ||
  '4459a9a5-69d6-4680-b970-e13dc51845b6';
const CARTESIA_API_KEY = (import.meta as any).env?.VITE_CARTESIA_API_KEY || '';
const CARTESIA_SAMPLE_RATE = 24000;

let sharedAudioCtx: AudioContext | null = null;
const activeBufferSources = new Set<AudioBufferSourceNode>();
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeStreamSession: PayalStreamingSpeaker | null = null;

function mapSpeechLangToCartesiaLanguage(speechLang: string): string {
  const code = speechLang.split('-')[0].toLowerCase();
  const supported = ['en', 'hi', 'pa', 'mr', 'ta', 'te', 'bn', 'gu', 'kn', 'ml'];
  return supported.includes(code) ? code : 'hi';
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/[*_`#•🌾🌿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeBase64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLen = binary.length;
  const alignedLen = Math.floor(byteLen / 4) * 4;
  const buffer = new ArrayBuffer(alignedLen);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < alignedLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Float32Array(buffer);
}

export function unlockPayalAudio(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
    }
  } catch {
    // Ignore AudioContext restriction errors
  }

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    }
  } catch {
    // Ignore speechSynthesis init errors
  }

  return sharedAudioCtx;
}

export function playConnectChime(): void {
  try {
    const ctx = unlockPayalAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // Ignore chime failure
  }
}

export function stopPayalSpeech(): void {
  if (activeStreamSession) {
    const session = activeStreamSession;
    activeStreamSession = null;
    session.cancel();
  }

  try {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    activeBufferSources.forEach((src) => {
      src.onended = null;
      try {
        src.stop();
      } catch {}
      try {
        src.disconnect();
      } catch {}
    });
    activeBufferSources.clear();

    if (activeAudioEl) {
      activeAudioEl.pause();
      activeAudioEl.src = '';
      activeAudioEl = null;
    }
    if (activeAudioUrl) {
      URL.revokeObjectURL(activeAudioUrl);
      activeAudioUrl = null;
    }
  } catch {
    // Ignore audio stop errors
  }

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Ignore
  }
}

function selectBestVoice(speechLang: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const langPrefix = speechLang.split('-')[0].toLowerCase();
  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === speechLang.toLowerCase());
  const preferredExact = exactMatches.find((v) =>
    /swara|neerja|heera|kalpana|priya|google|natural|female/i.test(v.name)
  );
  if (preferredExact) return preferredExact;
  if (exactMatches[0]) return exactMatches[0];

  const prefixMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  if (prefixMatches[0]) return prefixMatches[0];

  const indianVoice = voices.find((v) => /in$/i.test(v.lang) || /india/i.test(v.name));
  if (indianVoice) return indianVoice;

  return voices[0] || null;
}

function speakWithBrowserFallback(
  cleanText: string,
  lang: string,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onEnd?.();
      resolve();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = lang;
      utterance.rate = 0.98;
      utterance.pitch = 1.05;
      utterance.volume = 1.0;

      const voice = selectBestVoice(lang);
      if (voice) utterance.voice = voice;

      let finished = false;
      const finishOnce = () => {
        if (!finished) {
          finished = true;
          onEnd?.();
          resolve();
        }
      };

      utterance.onstart = () => onStart?.();
      utterance.onend = finishOnce;
      utterance.onerror = finishOnce;

      onStart?.();
      window.speechSynthesis.speak(utterance);

      const approxMs = Math.min(18000, Math.max(2500, cleanText.length * 75));
      setTimeout(finishOnce, approxMs);
    } catch {
      onEnd?.();
      resolve();
    }
  });
}

/**
 * Streams a single sentence from Cartesia `/tts/sse` (`pcm_f32le` @ 24kHz) and schedules
 * every audio chunk immediately onto the shared AudioContext clock (`nextTimeRef`) for gapless playback.
 */
async function streamCartesiaSentenceToAudioContext(
  transcript: string,
  language: string,
  ctx: AudioContext,
  nextTimeRef: { value: number },
  signal: AbortSignal,
  onFirstChunkScheduled: () => void
): Promise<boolean> {
  if (!CARTESIA_API_KEY || !CARTESIA_VOICE_ID) return false;

  const attempts: Array<{ modelId: string; lang?: string }> = [
    { modelId: 'sonic-latest', lang: language },
    { modelId: 'sonic-latest', lang: undefined },
  ];

  for (const attempt of attempts) {
    try {
      const bodyPayload: Record<string, any> = {
        model_id: attempt.modelId,
        transcript,
        voice: {
          mode: 'id',
          id: CARTESIA_VOICE_ID,
        },
        output_format: {
          container: 'raw',
          encoding: 'pcm_f32le',
          sample_rate: CARTESIA_SAMPLE_RATE,
        },
      };
      if (attempt.lang) bodyPayload.language = attempt.lang;

      const response = await fetch(CARTESIA_SSE_URL, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${CARTESIA_API_KEY}`,
          'Cartesia-Version': '2024-06-10',
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok || !response.body) {
        continue;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let scheduledAny = false;

      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      while (true) {
        if (signal.aborted) break;
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(jsonStr);
            if (parsed?.type === 'chunk' && parsed?.data) {
              const pcm = decodeBase64ToFloat32(parsed.data);
              if (pcm.length === 0) continue;

              const audioBuf = ctx.createBuffer(1, pcm.length, CARTESIA_SAMPLE_RATE);
              audioBuf.copyToChannel(pcm, 0);

              const src = ctx.createBufferSource();
              src.buffer = audioBuf;
              src.connect(ctx.destination);
              activeBufferSources.add(src);
              src.onended = () => {
                activeBufferSources.delete(src);
              };

              const startAt = Math.max(ctx.currentTime + 0.015, nextTimeRef.value);
              src.start(startAt);
              nextTimeRef.value = startAt + audioBuf.duration;

              if (!scheduledAny) {
                scheduledAny = true;
                onFirstChunkScheduled();
              }
            }
          } catch {
            // Ignore malformed SSE lines
          }
        }
      }

      if (scheduledAny) {
        return true;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return true;
      console.warn(`Cartesia SSE (${attempt.modelId}) error:`, err);
    }
  }

  return false;
}

async function fetchCartesiaBytesFallback(
  transcript: string,
  language: string,
  signal: AbortSignal
): Promise<ArrayBuffer | null> {
  if (!CARTESIA_API_KEY || !CARTESIA_VOICE_ID) return null;
  try {
    const response = await fetch(CARTESIA_BYTES_URL, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CARTESIA_API_KEY}`,
        'Cartesia-Version': '2024-06-10',
      },
      body: JSON.stringify({
        model_id: 'sonic-latest',
        transcript,
        voice: { mode: 'id', id: CARTESIA_VOICE_ID },
        language,
        output_format: {
          container: 'wav',
          encoding: 'pcm_s16le',
          sample_rate: 24000,
        },
      }),
    });
    return response.ok ? await response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export interface StreamingSpeakerCallbacks {
  defaultLang: string;
  onStart?: () => void;
  onAllFinished?: () => void;
}

/**
 * Sentence-pipelined real-time Streaming TTS Speaker.
 * Accepts sentences as Groq produces them, streams Cartesia SSE PCM chunks gaplessly
 * onto AudioContext, and fires onAllFinished only once the final scheduled audio finishes playing.
 */
export class PayalStreamingSpeaker {
  private queue: string[] = [];
  private isProcessing = false;
  private inputEnded = false;
  private cancelled = false;
  private startedSpeech = false;
  private controller = new AbortController();
  private nextTimeRef = { value: 0 };
  private callbacks: StreamingSpeakerCallbacks;

  constructor(callbacks: StreamingSpeakerCallbacks) {
    this.callbacks = callbacks;
    stopPayalSpeech();
    activeStreamSession = this;
  }

  pushSentence(sentence: string): void {
    if (this.cancelled) return;
    const clean = cleanTextForSpeech(sentence);
    if (!clean) return;
    this.queue.push(clean);
    if (!this.isProcessing) {
      void this.drainQueue();
    }
  }

  finishInput(): void {
    this.inputEnded = true;
    if (!this.isProcessing && this.queue.length === 0) {
      this.waitAndComplete();
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.queue = [];
    try {
      this.controller.abort();
    } catch {}
  }

  private markStarted(): void {
    if (!this.startedSpeech && !this.cancelled) {
      this.startedSpeech = true;
      this.callbacks.onStart?.();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isProcessing || this.cancelled) return;
    this.isProcessing = true;

    const ctx = unlockPayalAudio();

    try {
      while (this.queue.length > 0 && !this.cancelled) {
        const sentence = this.queue.shift()!;
        const detectedScript = detectIndianLanguageFromText(sentence);
        const resolvedSpeechLang = detectedScript?.speechLang || this.callbacks.defaultLang;
        const cartesiaLang =
          detectedScript?.cartesiaLang || mapSpeechLangToCartesiaLanguage(resolvedSpeechLang);

        let streamed = false;
        if (ctx) {
          streamed = await streamCartesiaSentenceToAudioContext(
            sentence,
            cartesiaLang,
            ctx,
            this.nextTimeRef,
            this.controller.signal,
            () => this.markStarted()
          );
        }

        if (!streamed && !this.cancelled) {
          // Fallback to /tts/bytes or browser speechSynthesis
          const wav = await fetchCartesiaBytesFallback(sentence, cartesiaLang, this.controller.signal);
          if (wav && ctx && !this.cancelled) {
            try {
              const decoded = await ctx.decodeAudioData(wav.slice(0));
              const src = ctx.createBufferSource();
              src.buffer = decoded;
              src.connect(ctx.destination);
              activeBufferSources.add(src);
              src.onended = () => activeBufferSources.delete(src);
              const startAt = Math.max(ctx.currentTime + 0.015, this.nextTimeRef.value);
              src.start(startAt);
              this.nextTimeRef.value = startAt + decoded.duration;
              this.markStarted();
              streamed = true;
            } catch {}
          }

          if (!streamed && !this.cancelled) {
            await speakWithBrowserFallback(
              sentence,
              resolvedSpeechLang,
              () => this.markStarted()
            );
          }
        }
      }
    } finally {
      this.isProcessing = false;
      if (!this.cancelled && this.inputEnded && this.queue.length === 0) {
        this.waitAndComplete();
      }
    }
  }

  private waitAndComplete(): void {
    if (this.cancelled) return;
    const ctx = sharedAudioCtx;
    const remainingMs = ctx
      ? Math.max(0, (this.nextTimeRef.value - ctx.currentTime) * 1000)
      : 0;

    setTimeout(() => {
      if (this.cancelled) return;
      if (activeStreamSession === this) {
        activeStreamSession = null;
      }
      this.callbacks.onAllFinished?.();
    }, remainingMs + 40);
  }
}

export interface SpeakOptions {
  text: string;
  lang: string;
  onStart?: () => void;
  onEnd?: () => void;
}

export async function speakAsPayal({ text, lang, onStart, onEnd }: SpeakOptions): Promise<void> {
  const clean = cleanTextForSpeech(text);
  if (!clean) {
    onEnd?.();
    return;
  }

  const session = new PayalStreamingSpeaker({
    defaultLang: lang,
    onStart,
    onAllFinished: onEnd,
  });
  session.pushSentence(clean);
  session.finishInput();
}
