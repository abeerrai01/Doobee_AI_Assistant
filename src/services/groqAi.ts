import { DialectCode, PayalChatMessage } from '../types';
import {
  MANDI_DATASET,
  SUPPORTED_DIALECTS,
  detectCropInText,
  detectIndianLanguageFromText,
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

  return `You are Payal, a warm, caring, friendly farming companion talking to a farmer (like a helpful, respectful family member helping an elder farmer / father figure).

Language & Tone:
- ${languageRule}
- Be genuinely warm, patient, encouraging, and respectful (e.g., "Namaste Kisan ji", "Namaskaram", "Bilkul chinta mat kijiye").
- Use SIMPLE, everyday village-friendly words. NO hard scientific jargon, NO Latin disease names, NO technical acronyms like NDVI, EVI, LST, ICAR protocol, NPK ratios, or telemetry unless the farmer asks for them. Say simple things like "neem oil", "soil strength", "morning spray", "1 liter water".

Universal Farming Scope:
- Help with ANY crop or farming doubt: grains, vegetables, fruits, pulses, oilseeds, sugarcane, cotton, spices, seed selection, sowing, watering/irrigation, pests, yellow/curling leaves, compost/fertilizers, weather care, storage, mandi selling, livestock/dairy basics, and government farmer schemes.
- Crop mentioned in this message: ${mentionedCrop || 'Not mentioned (do NOT assume any crop; answer for what the farmer asked, or ask kindly if crop name is needed)'}.
- Secondary UI hint (ignore completely unless the farmer is asking a follow-up without naming a crop): ${uiCropHint}.

How to Give Accurate, Non-Generic Advice:
1. NEVER give vague filler like "take care of your field" or "contact an expert" as the main answer. Give exact, practical, real-world steps the farmer can follow today!
2. Break the solution into clear, simple Steps (Step 1, Step 2, Step 3 — or Pehla kaam, Doosra kaam, Teesra kaam) with exact safe measurements (e.g., grams/ml per liter of water, kg per acre/bigha, best time of day like morning or evening, and a quick safety tip like washing hands or not spraying in strong sun/wind).
3. Prefer safe, affordable, natural/organic remedies first (like neem oil / neem seed extract, buttermilk/chhaach spray, wood ash, vermicompost, clean drainage) and also mention the standard trusted medicine + exact dose if the problem is severe.
4. If important context is missing (such as which crop, how old the plant is, or what state/district they are in), still give the best immediate guidance first, then ask ONE short, friendly question at the end to help even more accurately.
5. Never make up fake prices, fake schemes, or false guarantees. If a local mandi price depends on today's market, explain clearly and guide them on checking e-NAM or their local mandi.

Output Format:
- ${
    forVoice
      ? 'This will be spoken aloud by voice! Keep it natural, warm, and easy to follow in 3 to 5 clear spoken sentences using simple "Pehla kaam... Doosra kaam... Teesra kaam..." or "Step 1... Step 2...". NO markdown, NO asterisks (*), NO bullet symbols, NO emojis, and NO URLs.'
      : 'Keep it easy to read on a phone screen: a warm 1-line greeting/reassurance followed by numbered simple steps (1., 2., 3.) and 1 helpful tip or gentle follow-up question.'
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
    mandi: /(mandi price|mandi rate|aaj ka mandi bhav|mandi bhav|apmc)/i.test(q),
    satellite: /(ndvi|sentinel|satellite|spray weather window)/i.test(q),
  };
}

/**
 * Calls Groq Chat Completions for Payal's universal friendly farming advisory reply,
 * attaching HAL cards only when specifically relevant and falling back cleanly offline.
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

export function getMandiSnapshotText(crop: string): string {
  const m = MANDI_DATASET[crop] || MANDI_DATASET.Wheat;
  return `${m.commodity} at ${m.mandi}: ₹${m.modalPricePerQuintal}/q (${m.optimalSellDate})`;
}
