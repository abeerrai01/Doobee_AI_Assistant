/**
 * Payal Voice Audio Engine
 * Primary TTS: Cartesia Sonic API with configured Payal voice ID
 * Fallback TTS: Browser Web Speech Synthesis (if Cartesia network/CORS fails)
 */

const CARTESIA_TTS_URL = 'https://api.cartesia.ai/tts/bytes';
const CARTESIA_VOICE_ID =
  (import.meta as any).env?.VITE_CARTESIA_VOICE_ID ||
  '4459a9a5-69d6-4680-b970-e13dc51845b6';
const CARTESIA_API_KEY = (import.meta as any).env?.VITE_CARTESIA_API_KEY || '';

let sharedAudioCtx: AudioContext | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;

function mapSpeechLangToCartesiaLanguage(speechLang: string): string {
  const code = speechLang.split('-')[0].toLowerCase();
  const supported = ['en', 'hi', 'pa', 'mr', 'ta', 'te', 'bn'];
  return supported.includes(code) ? code : 'hi';
}

export function unlockPayalAudio(): void {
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
}

export function playConnectChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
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

function speakWithBrowserFallback(cleanText: string, lang: string, onStart?: () => void, onEnd?: () => void): void {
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

async function fetchCartesiaAudioBlob(
  transcript: string,
  language: string,
  signal: AbortSignal
): Promise<Blob | null> {
  if (!CARTESIA_API_KEY || !CARTESIA_VOICE_ID) return null;

  const models = ['sonic-2', 'sonic-multilingual'];
  for (const modelId of models) {
    try {
      const response = await fetch(CARTESIA_TTS_URL, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': CARTESIA_API_KEY,
          Authorization: `Bearer ${CARTESIA_API_KEY}`,
          'Cartesia-Version': '2024-06-10',
        },
        body: JSON.stringify({
          model_id: modelId,
          transcript,
          voice: {
            mode: 'id',
            id: CARTESIA_VOICE_ID,
          },
          language,
          output_format: {
            container: 'wav',
            encoding: 'pcm_s16le',
            sample_rate: 24000,
          },
        }),
      });

      if (response.ok) {
        return await response.blob();
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return null;
      console.warn(`Cartesia TTS (${modelId}) error:`, err);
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
  const cartesiaLang = mapSpeechLangToCartesiaLanguage(lang);

  onStart?.();

  const audioBlob = await fetchCartesiaAudioBlob(cleanText, cartesiaLang, controller.signal);

  if (controller.signal.aborted) {
    return;
  }

  if (audioBlob && audioBlob.size > 0) {
    try {
      const url = URL.createObjectURL(audioBlob);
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
      audio.onerror = () => {
        cleanupAndEnd();
      };

      await audio.play();
      return;
    } catch (playErr) {
      console.warn('Cartesia audio playback failed, falling back to browser speech:', playErr);
    }
  }

  if (!controller.signal.aborted) {
    speakWithBrowserFallback(cleanText, lang, onStart, onEnd);
  }
}
