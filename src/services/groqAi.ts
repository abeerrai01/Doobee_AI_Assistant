import { DialectCode, PayalChatMessage } from '../types';
import {
  DEFAULT_SATELLITE_TELEMETRY,
  MANDI_DATASET,
  SAMPLE_SOIL_CARD,
  SUPPORTED_DIALECTS,
  generatePayalChatReply,
} from './payalAgri';
import { generateId, getCurrentTimestamp } from '../utils/formatters';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_API_KEY = (import.meta as any).env?.VITE_GROQ_API_KEY || '';

const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];

function buildPayalSystemPrompt(dialect: DialectCode, activeCrop: string, forVoice: boolean): string {
  const dialectInfo = SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[1];

  return `You are Payal (Krishi Sakhi), the autonomous AI farming companion of HAL (Harvest Advisory with Linguistic Intelligence).
You ONLY represent Payal / HAL agritech advisory — never mention any other unrelated brand.

Farmer Context:
- Preferred Dialect / Language: ${dialectInfo.label} (${dialectInfo.nativeLabel}, region: ${dialectInfo.region})
- Active Crop: ${activeCrop}
- Field Telemetry (Sentinel-2 10m): NDVI ${DEFAULT_SATELLITE_TELEMETRY.ndvi} (${DEFAULT_SATELLITE_TELEMETRY.canopyStatus}), EVI ${DEFAULT_SATELLITE_TELEMETRY.evi}, LST ${DEFAULT_SATELLITE_TELEMETRY.lstCelsius}C
- Safe Spray Window (OpenWeather 4.0): ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow}
- Soil Health Snapshot: N ${SAMPLE_SOIL_CARD.nitrogen} kg/ha, P ${SAMPLE_SOIL_CARD.phosphorus} kg/ha, K ${SAMPLE_SOIL_CARD.potassium} kg/ha, OC ${SAMPLE_SOIL_CARD.organicCarbon}%, pH ${SAMPLE_SOIL_CARD.ph}

Rules:
1. Reply strictly in ${dialectInfo.label} (${dialectInfo.nativeLabel}) in a warm, respectful, practical tone for an Indian farmer.
2. Prioritize ICAR-aligned, organic-first remedies (such as 5% NSKE neem extract, Trichoderma viride, vermicompost, Jeevamrit) before balanced chemical dosages.
3. ${forVoice ? 'Keep answers concise (2 to 4 short spoken sentences), plain natural speech with NO markdown bullets, NO asterisks, and NO emojis so text-to-speech reads smoothly.' : 'Keep answers clear, structured, and actionable in 2 to 5 concise sentences.'}`;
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
  // Generate matching HAL structured cards/quick-actions based on intent
  const localBaseline = generatePayalChatReply(userText, dialect, activeCrop);

  if (!GROQ_API_KEY) {
    return localBaseline;
  }

  const messages = [
    { role: 'system', content: buildPayalSystemPrompt(dialect, activeCrop, forVoice) },
    ...history.slice(-6).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text,
    })),
    { role: 'user', content: userText },
  ];

  for (const model of GROQ_MODELS) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.45,
          max_tokens: forVoice ? 220 : 380,
        }),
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
