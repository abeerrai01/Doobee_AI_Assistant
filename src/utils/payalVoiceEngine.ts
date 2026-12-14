/**
 * Payal Voice Audio Engine
 * Primary TTS: Cartesia Sonic API (`sonic-latest`) played via unlocked Web AudioContext
 * Fallback TTS: HTMLAudioElement -> Browser Web Speech Synthesis
 */

import { detectIndianLanguageFromText } from '../services/payalAgri';

const CARTESIA_TTS_URL = 'https://api.cartesia.ai/tts/bytes';
const CARTESIA_VOICE_ID =
  (import.meta as any).env?.VITE_CARTESIA_VOICE_ID ||
  '4459a9a5-69d6-4680-b970-e13dc51845b6';
const CARTESIA_API_KEY = (import.meta as any).env?.VITE_CARTESIA_API_KEY || '';

let sharedAudioCtx: AudioContext | null = null;
let activeBufferSource: AudioBufferSourceNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;

function mapSpeechLangToCartesiaLanguage(speechLang: string): string {
  const code = speechLang.split('-')[0].toLowerCase();
  const supported = ['en', 'hi', 'pa', 'mr', 'ta', 'te', 'bn', 'gu', 'kn', 'ml'];
  return supported.includes(code) ? code : 'hi';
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
  try {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    if (activeBufferSource) {
      activeBufferSource.onended = null;
      try {
        activeBufferSource.stop();
      } catch {}
      activeBufferSource.disconnect();
      activeBufferSource = null;
    }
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
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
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
    if (voice) {
      utterance.voice = voice;
    }

    let finished = false;
    const finishOnce = () => {
      if (!finished) {
        finished = true;
        onEnd?.();
      }
    };

    utterance.onstart = () => onStart?.();
    utterance.onend = finishOnce;
    utterance.onerror = finishOnce;

    onStart?.();
    window.speechSynthesis.speak(utterance);

    const approxMs = Math.min(18000, Math.max(3000, cleanText.length * 75));
    setTimeout(finishOnce, approxMs);
  } catch {
    onEnd?.();
  }
}

async function fetchCartesiaAudioBuffer(
  transcript: string,
  language: string | undefined,
  signal: AbortSignal
): Promise<ArrayBuffer | null> {
  if (!CARTESIA_API_KEY || !CARTESIA_VOICE_ID) return null;

  const attempts: Array<{ modelId: string; lang?: string }> = [
    { modelId: 'sonic-latest', lang: language },
    { modelId: 'sonic-latest', lang: undefined },
    { modelId: 'sonic-3', lang: language },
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
          container: 'wav',
          encoding: 'pcm_s16le',
          sample_rate: 24000,
        },
      };
      if (attempt.lang) {
        bodyPayload.language = attempt.lang;
      }

      const response = await fetch(CARTESIA_TTS_URL, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${CARTESIA_API_KEY}`,
          'Cartesia-Version': '2024-06-10',
        },
        body: JSON.stringify(bodyPayload),
      });

      if (response.ok) {
        return await response.arrayBuffer();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      console.warn(`Cartesia TTS (${attempt.modelId}) error:`, err);
    }
  }
  return null;
}

export interface SpeakOptions {
  text: string;
  lang: string;
  onStart?: () => void;
  onEnd?: () => void;
}

export async function speakAsPayal({ text, lang, onStart, onEnd }: SpeakOptions): Promise<void> {
  stopPayalSpeech();

  const cleanText = text
    .replace(/[*_`#•🌾🌿]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    onEnd?.();
    return;
  }

  const controller = new AbortController();
  activeAbortController = controller;

  // Auto-detect Indian script from the actual reply text so Telugu/Tamil/Kannada/etc.
  // always use their exact Cartesia & speechSynthesis language even in Auto mode.
  const detectedScript = detectIndianLanguageFromText(cleanText);
  const resolvedSpeechLang = detectedScript?.speechLang || lang;
  const cartesiaLang =
    detectedScript?.cartesiaLang || mapSpeechLangToCartesiaLanguage(resolvedSpeechLang);

  onStart?.();

  const wavBuffer = await fetchCartesiaAudioBuffer(cleanText, cartesiaLang, controller.signal);

  if (controller.signal.aborted) {
    return;
  }

  if (wavBuffer && wavBuffer.byteLength > 44) {
    // 1. Primary: play through unlocked AudioContext (immune to async autoplay blocks)
    const ctx = unlockPayalAudio();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        const decoded = await ctx.decodeAudioData(wavBuffer.slice(0));
        if (controller.signal.aborted) return;

        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(ctx.destination);
        activeBufferSource = source;

        source.onended = () => {
          if (activeBufferSource === source) {
            activeBufferSource = null;
          }
          onEnd?.();
        };

        source.start(0);
        return;
      } catch (ctxErr) {
        console.warn('AudioContext playback fallback to Audio element:', ctxErr);
      }
    }

    // 2. Secondary: HTMLAudioElement playback
    try {
      const blob = new Blob([wavBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      activeAudioUrl = url;
      const audio = new Audio(url);
      audio.volume = 1.0;
      activeAudioEl = audio;

      let finished = false;
      const cleanupAndEnd = () => {
        if (finished) return;
        finished = true;
        if (activeAudioUrl === url) {
          URL.revokeObjectURL(url);
          activeAudioUrl = null;
        }
        if (activeAudioEl === audio) {
          activeAudioEl = null;
        }
        onEnd?.();
      };

      audio.onended = cleanupAndEnd;
      audio.onerror = cleanupAndEnd;
      await audio.play();
      return;
    } catch (playErr) {
      console.warn('Cartesia HTMLAudio playback failed, falling back to browser speech:', playErr);
    }
  }

  if (!controller.signal.aborted) {
    speakWithBrowserFallback(cleanText, resolvedSpeechLang, onStart, onEnd);
  }
}
