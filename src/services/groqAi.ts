import { DialectCode, PayalChatMessage } from '../types';
import {
  DEFAULT_SATELLITE_TELEMETRY,
  MANDI_DATASET,
  SAMPLE_SOIL_CARD,
  SUPPORTED_DIALECTS,
  detectCropInText,
  generatePayalChatReply,
} from './payalAgri';
import { generateId, getCurrentTimestamp } from '../utils/formatters';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_API_KEY = (import.meta as any).env?.VITE_GROQ_API_KEY || '';

const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

function buildPayalSystemPrompt(
  dialect: DialectCode,
  uiCropHint: string,
  userText: string,
  forVoice: boolean
): string {
  const dialectInfo = SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[1];
  const mentionedCrop = detectCropInText(userText);

  return `You are Payal (Krishi Sakhi), the autonomous AI farming companion of HAL (Harvest Advisory with Linguistic Intelligence).
You ONLY represent Payal / HAL agritech advisory.

Farmer Context:
- Preferred Language / Dialect: ${dialectInfo.label} (${dialectInfo.nativeLabel}, region: ${dialectInfo.region})
- Crop mentioned in this question: ${mentionedCrop || 'Not specified — answer generally or for whatever crop the farmer mentions'}
- Selected UI Crop Tab (secondary hint only; ignore if farmer asks about another crop or general farming): ${uiCropHint}
- Optional Farm Telemetry (use only if the farmer asks about satellite/NDVI/spray/soil): NDVI ${DEFAULT_SATELLITE_TELEMETRY.ndvi}, LST ${DEFAULT_SATELLITE_TELEMETRY.lstCelsius}C, Safe Spray Window ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow}, Soil pH ${SAMPLE_SOIL_CARD.ph}.

Strict Rules:
1. Answer the farmer's ACTUAL question directly! Do NOT force Wheat or unrelated soil/NDVI numbers if the farmer asked about another crop (like rice/dhan, sugarcane/ganna, potato, tomato, pulses, vegetables) or general topics like government schemes, weather, or loans.
2. Reply naturally in ${dialectInfo.label} (${dialectInfo.nativeLabel}) in a warm, respectful, practical tone.
3. For pests/diseases/fertilizer, prioritize ICAR-aligned organic-first options (e.g., 5% NSKE neem extract, Trichoderma viride, vermicompost) alongside balanced doses.
4. For Indian schemes, be accurate (e.g., PM-KISAN provides ₹6,000/year per eligible farmer family, PMFBY is crop insurance, KCC is farm credit, Soil Health Card is free soil testing, e-NAM is online mandi trading). Do not fabricate subsidy numbers.
5. ${forVoice ? 'Keep the reply concise (2 to 4 natural spoken sentences) with NO markdown, NO tables, NO asterisks, and NO emojis so text-to-speech reads cleanly.' : 'Keep the reply clear, practical, and concise (3 to 6 sentences).'}`;
}

export interface GroqTurnInput {
  userText: string;
  dialect: DialectCode;
  activeCrop: string;
  history?: { sender: 'ai' | 'user'; text: string }[];
  forVoice?: boolean;
}

/**
 * Calls Groq Chat Completions for Payal's farming advisory reply, preserving HAL structured cards
 * and falling back to local HAL intelligence if the network request fails.
 */
export async function askPayalWithGroq({
  userText,
  dialect,
  activeCrop,
  history = [],
  forVoice = false,
}: GroqTurnInput): Promise<PayalChatMessage> {
  const localBaseline = generatePayalChatReply(userText, dialect, activeCrop);

  if (!GROQ_API_KEY) {
    return localBaseline;
  }

  const messages = [
    {
      role: 'system',
      content: buildPayalSystemPrompt(dialect, activeCrop, userText, forVoice),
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
        temperature: 0.4,
        // Reasoning models (gpt-oss-120b/20b) use reasoning tokens before content,
        // so keep max_tokens generous and reasoning_effort low for fast, complete replies.
        max_tokens: forVoice ? 900 : 1400,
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
          diagnosisCard: localBaseline.diagnosisCard,
          soilCard: localBaseline.soilCard,
          mandiCard: localBaseline.mandiCard,
          satelliteCard: localBaseline.satelliteCard,
          quickActions: localBaseline.quickActions,
        };
      }
    } catch (err) {
      console.warn(`Groq model ${model} request error:`, err);
    }
  }

  return localBaseline;
}

export function getMandiSnapshotText(crop: string): string {
  const m = MANDI_DATASET[crop] || MANDI_DATASET.Wheat;
  return `${m.commodity} at ${m.mandi}: ₹${m.modalPricePerQuintal}/q (${m.optimalSellDate})`;
}
