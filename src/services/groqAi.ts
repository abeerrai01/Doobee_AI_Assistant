import { DialectCode, PayalChatMessage } from '../types';
import {
  DEFAULT_SATELLITE_TELEMETRY,
  MANDI_DATASET,
  SAMPLE_SOIL_CARD,
  SUPPORTED_DIALECTS,
  detectCropInText,
  detectIndianLanguageFromText,
  generatePayalChatReply,
} from './payalAgri';
import { generateId, getCurrentTimestamp } from '../utils/formatters';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_API_KEY = (import.meta as any).env?.VITE_GROQ_API_KEY || '';

const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

function formatAppMandiContext(): string {
  return Object.values(MANDI_DATASET)
    .map(
      (m) =>
        `${m.commodity}: ₹${m.modalPricePerQuintal}/quintal at ${m.mandi} (${m.state}), trend ${
          m.trendPercent >= 0 ? '+' : ''
        }${m.trendPercent}%, best sell window ${m.optimalSellDate} (expected ₹${m.expectedPrice}/q)`
    )
    .join('; ');
}

function buildPayalSystemPrompt(
  dialect: DialectCode,
  uiCropHint: string,
  userText: string,
  forVoice: boolean,
  detectedLangHint?: string
): string {
  const dialectInfo = SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[0];
  const mentionedCrop = detectCropInText(userText);
  const scriptDetected = detectIndianLanguageFromText(userText);

  const languageRule =
    dialect === 'auto'
      ? `AUTO-DETECT LANGUAGE: Reply in the EXACT SAME Indian language that the farmer used in their message${
          scriptDetected
            ? ` (detected ${scriptDetected.label})`
            : detectedLangHint
            ? ` (detected ${detectedLangHint})`
            : ''
        }. Use its native script (for example, Telugu script తెలుగు for Telugu, Tamil script தமிழ் for Tamil, Devanagari हिन्दी/मराठी for Hindi/Marathi, Kannada ಕನ್ನಡ for Kannada, Malayalam മലയാളം for Malayalam, Gujarati ગુજરાતી for Gujarati, Punjabi ਪੰਜਾਬੀ for Punjabi, Bengali বাংলা for Bengali, or Hinglish/English if they spoke Hinglish/English).`
      : `Speak in ${dialectInfo.label} (${dialectInfo.nativeLabel}, region: ${dialectInfo.region}) using its natural native script (unless the farmer explicitly switches to another Indian language, in which case match their language).`;

  return `You are Payal, the built-in voice and chat companion inside OUR HAL (Payal) Farming App — talking warmly like a caring family member helping an elder farmer / father figure.

OUR APP'S BUILT-IN FEATURES (You live INSIDE this app — ALWAYS guide the farmer to use OUR app's tools first, NEVER tell them to download another app or go to external websites when our app already has it!):
1. "Field Hub" tab (inside this app):
   - Live Mandi Price Tracker & 7-Day Price Graph + Best Sell Date advice. Current live app mandi rates: ${formatAppMandiContext()}.
   - Today's Safe Spray & Watering Weather Window: ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow}, clear sky (${DEFAULT_SATELLITE_TELEMETRY.cloudCover}), field greenery status: ${DEFAULT_SATELLITE_TELEMETRY.canopyStatus} (healthy moisture & leaf strength).
   - Stage-wise Crop & Fertilizer Calendar with organic options (Vermicompost, Jeevamrit) and exact acre doses.
2. "Payal Chat" tab (inside this app):
   - "Leaf Scan" camera button: Farmer can take or upload a leaf photo right here and Payal immediately identifies the disease/pest and gives natural + safe spray steps.
   - "SHC OCR" button: Farmer can upload their Soil Health Card photo/PDF right here so our app reads their soil nutrients (e.g., pH ${SAMPLE_SOIL_CARD.ph}) and makes a money-saving fertilizer plan (saving ~₹${SAMPLE_SOIL_CARD.totalSavingsInr}/season).
   - "Report" button: Downloads a complete Crop Advisory Report right to their phone.
3. "Voice AI" tab (inside this app):
   - Farmer can speak naturally in any Indian language and end the call anytime to get a downloadable Farm Advisory Report.

Language & Tone:
- ${languageRule}
- Be genuinely warm, patient, encouraging, and respectful (e.g., "Namaste Kisan ji", "Namaskaram", "Bilkul chinta mat kijiye").
- Use SIMPLE, everyday village-friendly words. NO hard scientific jargon, NO Latin disease names, NO technical acronyms like NDVI, EVI, LST, ICAR protocol, NPK ratios, or telemetry unless the farmer specifically asks.

How to Answer Any Farming Question:
1. Answer the farmer's ACTUAL question directly for whatever crop or topic they asked about! Crop mentioned now: ${mentionedCrop || 'Not specified — do NOT force Wheat; answer for the crop asked or generally'}. (UI tab hint only if unmentioned: ${uiCropHint}).
2. Give practical, specific **Step 1, Step 2, Step 3** (or Pehla kaam, Doosra kaam, Teesra kaam) actions they can do TODAY — including exact measurements (ml/L, kg/acre, morning/evening timing) and natural/organic remedies first (neem oil, buttermilk/chhaach spray, vermicompost, clean water drainage).
3. Whenever relevant, seamlessly tell them how **our own app** helps right now (for example: share our app's live mandi rate and say *"aap isi app ke Field Hub tab mein 7-din ka bhav graph bhi dekh sakte hain"*, OR for leaf spots say *"aap Payal Chat mein Leaf Scan button se patte ki photo bhej dijiye, main turant dekhkar sahi dawa bata dungi"*, OR for soil/fertilizer say *"SHC OCR button se apna Soil Health Card upload kijiye, main aapke khet ki sahi khad matra nikal dungi"*). NEVER tell them to download e-NAM or any third-party app!
4. Keep numbers honest: only quote live prices/stats from our app data above or standard proven practices; if a crop isn't in our live mandi list above, share practical selling guidance and suggest checking their local mandi alongside our Field Hub commodities.

Output Format:
- ${
    forVoice
      ? 'This will be spoken aloud by voice! Keep it natural, warm, and easy to follow in 3 to 5 clear spoken sentences using simple "Pehla kaam... Doosra kaam... Teesra kaam..." or "Step 1... Step 2...". NO markdown, NO asterisks (*), NO bullet symbols, NO emojis, and NO URLs.'
      : 'Keep it easy to read on a phone screen: a warm 1-line greeting/reassurance followed by numbered simple steps (1., 2., 3.) showing both field action and how to use our app tab/button.'
  }`;
}

export interface GroqTurnInput {
  userText: string;
  dialect: DialectCode;
  activeCrop: string;
  history?: { sender: 'ai' | 'user'; text: string }[];
  forVoice?: boolean;
  detectedLangHint?: string;
}

function shouldAttachStructuredCard(userText: string): {
  diagnosis: boolean;
  soil: boolean;
  mandi: boolean;
  satellite: boolean;
} {
  const q = userText.toLowerCase();
  return {
    diagnosis: /(yellow rust|leaf scan|leaf photo|upload leaf|diagnos)/i.test(q),
    soil: /(soil health card|shc ocr|upload soil|soil report)/i.test(q),
    mandi: /(mandi|bhav|market|apmc|daam|price|rate)/i.test(q),
    satellite: /(ndvi|sentinel|satellite|spray weather window|spray window)/i.test(q),
  };
}

/**
 * Calls Groq Chat Completions for Payal's universal friendly farming advisory reply,
 * grounded in our HAL app's built-in features and live datasets.
 */
export async function askPayalWithGroq({
  userText,
  dialect,
  activeCrop,
  history = [],
  forVoice = false,
  detectedLangHint,
}: GroqTurnInput): Promise<PayalChatMessage> {
  const scriptDetected = detectIndianLanguageFromText(userText);
  const effectiveDialect = dialect === 'auto' && scriptDetected ? scriptDetected.code : dialect;
  const localBaseline = generatePayalChatReply(userText, effectiveDialect, activeCrop);
  const cardFlags = shouldAttachStructuredCard(userText);

  if (!GROQ_API_KEY) {
    return localBaseline;
  }

  const messages = [
    {
      role: 'system',
      content: buildPayalSystemPrompt(dialect, activeCrop, userText, forVoice, detectedLangHint),
    },
    ...history.slice(-6).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    })),
    { role: 'user', content: userText },
  ];

  for (const model of GROQ_MODELS) {
    try {
      const payload: Record<string, any> = {
        model,
        messages,
        temperature: 0.45,
        max_tokens: forVoice ? 1000 : 1500,
      };
      if (model.startsWith('openai/gpt-oss')) {
        payload.reasoning_effort = 'low';
      }

      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const replyText = data?.choices?.[0]?.message?.content?.trim();
      if (replyText) {
        return {
          id: generateId(),
          sender: 'ai',
          text: replyText,
          timestamp: getCurrentTimestamp(),
          dialect,
          diagnosisCard: cardFlags.diagnosis ? localBaseline.diagnosisCard : undefined,
          soilCard: cardFlags.soil ? localBaseline.soilCard : undefined,
          mandiCard: cardFlags.mandi ? localBaseline.mandiCard : undefined,
          satelliteCard: cardFlags.satellite ? localBaseline.satelliteCard : undefined,
          quickActions: localBaseline.quickActions,
        };
      }
    } catch (err) {
      console.warn(`Groq model ${model} request error:`, err);
    }
  }

  return localBaseline;
}

export interface GroqStreamCallbacks {
  onPartialText?: (fullTextSoFar: string) => void;
  onSentenceReady?: (sentence: string) => void;
}

/**
 * Extracts completed spoken sentences/clauses from the rolling buffer so TTS can start
 * streaming audio immediately without waiting for the entire LLM response.
 */
function popReadySentence(buffer: string, isFirstChunk: boolean): { ready: string; rest: string } | null {
  // Match strong sentence boundaries (., ।, ?, !, newline)
  const strongMatch = buffer.match(/^([\s\S]*?[.।?!\n]+)(\s+[\s\S]*|$)/);
  if (strongMatch && strongMatch[1].trim().length >= 12) {
    return { ready: strongMatch[1].trim(), rest: strongMatch[2] || '' };
  }

  // For the very first spoken chunk, also allow breaking on a comma/dash after >= 38 chars for ultra-low latency
  if (isFirstChunk && buffer.length >= 38) {
    const clauseMatch = buffer.match(/^([\s\S]{28,}?[,;:—–-])(\s+[\s\S]*|$)/);
    if (clauseMatch && clauseMatch[1].trim().length >= 28) {
      return { ready: clauseMatch[1].trim(), rest: clauseMatch[2] || '' };
    }
  }

  return null;
}

/**
 * Streams Groq Chat Completions token-by-token via SSE (`stream: true`), firing `onPartialText`
 * and `onSentenceReady` in real time so Cartesia TTS starts speaking on the very first sentence.
 */
export async function askPayalWithGroqStream(
  input: GroqTurnInput,
  callbacks: GroqStreamCallbacks = {},
  signal?: AbortSignal
): Promise<PayalChatMessage> {
  const {
    userText,
    dialect,
    activeCrop,
    history = [],
    forVoice = true,
    detectedLangHint,
  } = input;

  const scriptDetected = detectIndianLanguageFromText(userText);
  const effectiveDialect = dialect === 'auto' && scriptDetected ? scriptDetected.code : dialect;
  const localBaseline = generatePayalChatReply(userText, effectiveDialect, activeCrop);
  const cardFlags = shouldAttachStructuredCard(userText);

  if (!GROQ_API_KEY) {
    callbacks.onPartialText?.(localBaseline.text);
    callbacks.onSentenceReady?.(localBaseline.text);
    return localBaseline;
  }

  const messages = [
    {
      role: 'system',
      content: buildPayalSystemPrompt(dialect, activeCrop, userText, forVoice, detectedLangHint),
    },
    ...history.slice(-6).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    })),
    { role: 'user', content: userText },
  ];

  for (const model of GROQ_MODELS) {
    try {
      const payload: Record<string, any> = {
        model,
        messages,
        temperature: 0.45,
        stream: true,
        max_tokens: forVoice ? 1000 : 1500,
      };
      if (model.startsWith('openai/gpt-oss')) {
        payload.reasoning_effort = 'low';
      }

      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok || !response.body) {
        continue;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let fullText = '';
      let sentenceBuffer = '';
      let emittedCount = 0;

      while (true) {
        if (signal?.aborted) break;
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payloadStr);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              fullText += delta;
              sentenceBuffer += delta;
              callbacks.onPartialText?.(fullText);

              let extracted = popReadySentence(sentenceBuffer, emittedCount === 0);
              while (extracted) {
                if (extracted.ready) {
                  emittedCount += 1;
                  callbacks.onSentenceReady?.(extracted.ready);
                }
                sentenceBuffer = extracted.rest;
                extracted = popReadySentence(sentenceBuffer, false);
              }
            }
          } catch {
            // Ignore partial JSON lines
          }
        }
      }

      const remaining = sentenceBuffer.trim();
      if (remaining && !signal?.aborted) {
        callbacks.onSentenceReady?.(remaining);
      }

      const finalTrimmed = fullText.trim();
      if (finalTrimmed) {
        return {
          id: generateId(),
          sender: 'ai',
          text: finalTrimmed,
          timestamp: getCurrentTimestamp(),
          dialect,
          diagnosisCard: cardFlags.diagnosis ? localBaseline.diagnosisCard : undefined,
          soilCard: cardFlags.soil ? localBaseline.soilCard : undefined,
          mandiCard: cardFlags.mandi ? localBaseline.mandiCard : undefined,
          satelliteCard: cardFlags.satellite ? localBaseline.satelliteCard : undefined,
          quickActions: localBaseline.quickActions,
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return localBaseline;
      }
      console.warn(`Groq stream (${model}) error:`, err);
    }
  }

  if (!signal?.aborted) {
    callbacks.onPartialText?.(localBaseline.text);
    callbacks.onSentenceReady?.(localBaseline.text);
  }
  return localBaseline;
}

export function getMandiSnapshotText(crop: string): string {
  const m = MANDI_DATASET[crop] || MANDI_DATASET.Wheat;
  return `${m.commodity} at ${m.mandi}: ₹${m.modalPricePerQuintal}/q (${m.optimalSellDate})`;
}
