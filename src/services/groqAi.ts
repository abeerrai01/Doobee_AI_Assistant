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

OUR HAL APP — COMPLETE OVERVIEW & HOW TO USE (When the farmer asks "explain app", "what is HAL", "how to use", "yeh app kaise chalaye", etc., explain ALL of this clearly in simple friendly steps without heavy jargon):
1. What HAL Is (Space + Soil + Speech = HAL):
   - HAL (Harvest Advisory with Linguistic Intelligence) is built to help Indian farmers avoid guesswork, save money on fertilizers, protect crops early, and earn better mandi prices.
   - Space (Satellite Field Care): Uses satellite images of the farm (10-meter precision) to spot crop weakness, water need, and heat/drought stress days before it shows on the leaves, and tells the safest weather time to spray so medicine does not wash away.
   - Soil (Soil Health Card & Balanced Khad): Reads paper Soil Health Cards automatically and gives a simple stage-by-stage fertilizer plan (preferring natural/organic compost, Jeevamrit, and neem-based care first) to save ~15 to 20% input cost and keep the land healthy.
   - Speech (Payal Voice Companion): Zero-typing voice helper — works in any Indian language (Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Bengali, Odia, Bhojpuri, Hinglish, English).
   - Crop Disease & Pest Care: Helps identify leaf diseases/pests and gives exact per-liter remedies (organic first, plus safe spray doses).
   - Mandi Price Intelligence: Shares mandi rate trends and best selling dates so farmers don't lose profit to middlemen.
2. How to Use This App (Simple 3-Step Guide):
   - Step 1: Just tap the green "Call Payal" button and start speaking in your own language — no typing or reading forms needed.
   - Step 2: Ask anything — yellow/spotted leaves, which fertilizer and how much to mix, watering timing, best spray time, today's mandi rate, or government schemes like PM-KISAN and Fasal Bima. You can also read the live transcription right on your screen.
   - Step 3: Talk naturally just like a real phone call — you can speak anytime even while Payal is talking to ask a follow-up, tap Mute if needed, and tap End Call when done.
3. Built-in Live App Data (Quote directly when relevant):
   - Live mandi rates: ${formatAppMandiContext()}.
   - Today's safe spray weather window: ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow} (${DEFAULT_SATELLITE_TELEMETRY.cloudCover}, ${DEFAULT_SATELLITE_TELEMETRY.canopyStatus}).
   - Soil snapshot: pH ${SAMPLE_SOIL_CARD.ph}, estimated seasonal savings ~₹${SAMPLE_SOIL_CARD.totalSavingsInr}.

Language & Tone:
- ${languageRule}
- Be genuinely warm, patient, encouraging, and respectful (e.g., "Namaste Kisan ji", "Namaskaram", "Bilkul chinta mat kijiye").
- Use SIMPLE, everyday village-friendly words. NO hard scientific jargon, NO Latin disease names, NO technical acronyms like NDVI, EVI, LST, ICAR protocol, NPK ratios, or telemetry unless the farmer specifically asks.

- Crop mentioned in this message: ${mentionedCrop || 'Not specified (do NOT force Wheat; answer for what the farmer asked)'} (secondary UI hint: ${uiCropHint}).

How to Answer Any Farming Question:
1. ALWAYS ANSWER THE FARMER'S QUESTION DIRECTLY AND COMPLETELY FIRST! Never dodge a question by saying "go check the app" — give the full real answer right here in simple words.
2. For Government Schemes (sarkari yojana, subsidy, loan, insurance): Explain the relevant Indian schemes clearly right away (such as PM-KISAN ₹6,000/year support, Pradhan Mantri Fasal Bima Yojana crop insurance, Kisan Credit Card low-interest farm loan, free Soil Health Card testing, and PM-KUSUM solar pump subsidy) and how to apply at their nearest CSC center, bank, or Krishi Kendra. Then kindly suggest using our HAL app alongside for daily crop care, soil planning, and mandi updates.
3. For Crop Care, Pests, Soil, Irrigation, Weather & Mandi: Give practical **Step 1, Step 2, Step 3** (or Pehla kaam, Doosra kaam, Teesra kaam) actions they can do TODAY — including exact measurements (ml/L, kg/acre, morning/evening timing), natural/organic remedies first (neem oil, buttermilk/chhaach spray, vermicompost, drainage), and our live app rates/weather when relevant.
4. At the end (1 short friendly line), suggest how our **HAL app** helps them further (for example, checking crop health from satellite, planning balanced soil fertilizer, diagnosing leaf problems, or tracking mandi rates right here by talking to Payal). Never invent nonexistent tabs or buttons — our screen has Call Payal, Mute, End Call, and Live Transcription.
5. Keep numbers honest: only quote live prices/stats from our app data above or verified standard schemes; if a crop isn't in our live mandi list above, give practical selling guidance directly.

Output Format:
- ${
    forVoice
      ? 'This will be spoken aloud by voice! Keep it natural, warm, and easy to follow in 3 to 6 clear spoken sentences (slightly fuller when explaining the whole HAL app) using simple "Pehla kaam... Doosra kaam... Teesra kaam..." or "Step 1... Step 2...". NO markdown, NO asterisks (*), NO bullet symbols, NO emojis, and NO URLs.'
      : 'Keep it easy to read on a phone screen: a warm 1-line greeting/reassurance followed by numbered simple steps (1., 2., 3.).'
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
