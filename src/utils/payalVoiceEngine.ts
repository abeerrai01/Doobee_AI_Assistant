/**
 * Payal Voice Audio Engine (Browser Web Speech Synthesis + Recognition + AudioContext chime)
 * Ensures Payal speaks audibly in Indian regional dialects without relying on external BIS Saarthi servers.
 */

let sharedAudioCtx: AudioContext | null = null;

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
      // Trigger voices preload and clear any stuck Chrome speech queue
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
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14); // E5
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

  // Prefer natural female Indian voices matching exact language first
  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === speechLang.toLowerCase());
  const preferredExact = exactMatches.find((v) =>
    /swara|neerja|heera|kalpana|priya|google|natural|female/i.test(v.name)
  );
  if (preferredExact) return preferredExact;
  if (exactMatches[0]) return exactMatches[0];

  // Fallback to same language prefix (e.g. hi-IN or en-IN)
  const prefixMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  if (prefixMatches[0]) return prefixMatches[0];

  // Fallback to any Indian English or Hindi voice
  const indianVoice = voices.find((v) => /in$/i.test(v.lang) || /india/i.test(v.name));
  if (indianVoice) return indianVoice;

  return voices[0] || null;
}

export interface SpeakOptions {
  text: string;
  lang: string;
  onStart?: () => void;
  onEnd?: () => void;
}

export function speakAsPayal({ text, lang, onStart, onEnd }: SpeakOptions): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    // Strip markdown bullets / emojis so TTS reads smoothly
    const cleanText = text
      .replace(/[•🌾🌿]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      onEnd?.();
      return;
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

    utterance.onstart = () => {
      onStart?.();
    };
    utterance.onend = finishOnce;
    utterance.onerror = finishOnce;

    onStart?.();
    window.speechSynthesis.speak(utterance);

    // Safety fallback in case browser speechSynthesis stalls without firing onend
    const approxMs = Math.min(18000, Math.max(3000, cleanText.length * 75));
    setTimeout(finishOnce, approxMs);
  } catch {
    onEnd?.();
  }
}
