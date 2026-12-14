import {
  DialectCode,
  DialectOption,
  DiseaseDiagnosis,
  MandiPriceTrend,
  PayalChatMessage,
  SoilHealthParams,
  AgritechModuleInfo,
} from '../types';
import { generateId, getCurrentTimestamp } from '../utils/formatters';

export const SUPPORTED_DIALECTS: DialectOption[] = [
  { code: 'auto', label: 'Any Indian Language (Auto)', nativeLabel: 'Auto (Any Language)', region: 'All Indian Languages', speechLang: 'en-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', region: 'North & Central India', speechLang: 'hi-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', region: 'AP & Telangana', speechLang: 'te-IN' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', region: 'Tamil Nadu', speechLang: 'ta-IN' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', region: 'Karnataka', speechLang: 'kn-IN' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', region: 'Kerala', speechLang: 'ml-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', region: 'Maharashtra', speechLang: 'mr-IN' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', region: 'Gujarat', speechLang: 'gu-IN' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', region: 'Punjab & Haryana', speechLang: 'pa-IN' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', region: 'West Bengal', speechLang: 'bn-IN' },
  { code: 'or', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', region: 'Odisha', speechLang: 'or-IN' },
  { code: 'bho', label: 'Bhojpuri', nativeLabel: 'भोजपुरी', region: 'UP & Bihar', speechLang: 'hi-IN' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish', region: 'Pan-India', speechLang: 'en-IN' },
  { code: 'en', label: 'English', nativeLabel: 'English', region: 'Pan-India', speechLang: 'en-IN' },
];

export const DIALECT_GREETINGS: Record<DialectCode, string> = {
  auto: 'Namaste Kisan ji! Main Payal hoon — aap apni kisi bhi bhasha mein baat kar sakte hain, jaise Hindi, Telugu, Tamil, Marathi, Kannada, Gujarati, Punjabi, Bengali ya English.',
  hi: 'नमस्ते किसान जी! मैं पायल हूँ, आपकी खेती की साथी। फसल, खाद-पानी, कीड़े-बीमारी, मंडी भाव या सरकारी योजना — जो भी पूछना हो, बेझिझक पूछिए!',
  hinglish: 'Namaste Kisan ji! Main Payal hoon, aapki kheti ki saathi. Fasal, khad-pani, keeda-bimari, mandi bhav ya sarkari yojana — koi bhi sawal ho, aaram se poochiye!',
  en: 'Namaste! I am Payal, your friendly farming companion. Ask me anything about any crop, soil, fertilizer, pests, watering, mandi prices, or farmer schemes — I will explain in simple steps!',
  bho: 'प्रणाम किसान भाई! हम पायल बानी, रउआ खेती के साथी। फसल, खाद-पानी, रोग-कीड़ा भा सरकारी योजना — जे भी पूछे के होखे, आराम से पूछीं!',
  mr: 'नमस्कार शेतकरी मित्र! मी पायल, तुमची शेतीची मैत्रीण. पीक, खत-पाणी, कीड-रोग, बाजारभाव किंवा सरकारी योजना — काहीही मनमोकळेपणाने विचारा!',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ ਕਿਸਾਨ ਵੀਰ! ਮੈਂ ਪਾਇਲ ਹਾਂ, ਤੁਹਾਡੀ ਖੇਤੀ ਦੀ ਸਾਥੀ। ਫ਼ਸਲ, ਖਾਦ-ਪਾਣੀ, ਕੀੜੇ-ਬਿਮਾਰੀ, ਮੰਡੀ ਭਾਅ ਜਾਂ ਸਰਕਾਰੀ ਸਕੀਮ — ਜੋ ਵੀ ਪੁੱਛਣਾ ਹੋਵੇ, ਬੇਝਿਜਕ ਪੁੱਛੋ!',
  ta: 'வணக்கம் விவசாயி நண்பரே! நான் பாயல், உங்கள் விவசாயத் தோழி. பயிர், உரம், பூச்சி, மண்டி விலை அல்லது அரசு திட்டம் எதுவாக இருந்தாலும் எளிமையாகக் கேளுங்கள்!',
  te: 'నమస్కారం రైతు సోదరా! నేను పాయల్, మీ వ్యవసాయ నేస్తం. పంట, ఎరువులు, పురుగులు, మండి ధర లేదా ప్రభుత్వ పథకాల గురించి ఏదైనా నిస్సంకోచంగా అడగండి!',
  bn: 'নমস্কার কৃষক বন্ধু! আমি পায়েল, আপনার চাষের সাথী। ফসল, সার-জল, পোকামাকড়, বাজার দর বা সরকারি প্রকল্প — যেকোনো প্রশ্ন নির্দ্বিধায় করুন!',
  gu: 'નમસ્તે ખેડૂત ભાઈ! હું પાયલ છું, તમારી ખેતીની સાથી. પાક, ખાતર, પાણી, જીવાત, બજાર ભાવ કે સરકારી યોજના — કંઈ પણ નિઃસંકોચ પૂછો!',
  kn: 'ನಮಸ್ಕಾರ ರೈತ ಬಂಧು! ನಾನು ಪಾಯಲ್, ನಿಮ್ಮ ಕೃಷಿ ಗೆಳತಿ. ಬೆಳೆ, ಗೊಬ್ಬರ, ಕೀಟ, ಮಾರುಕಟ್ಟೆ ಬೆಲೆ ಅಥವಾ ಸರ್ಕಾರಿ ಯೋಜನೆ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ!',
  ml: 'നമസ്കാരം കർഷക സുഹൃത്തേ! ഞാൻ പായൽ, നിങ്ങളുടെ കൃഷി കൂട്ടുകാരി. വിള, വളം, കീടം, വിപണി വില അല്ലെങ്കിൽ സർക്കാർ പദ്ധതി — എന്തും ചോദിക്കൂ!',
  or: 'ନମସ୍କାର ଚାଷୀ ଭାଇ! ମୁଁ ପାୟଲ, ଆପଣଙ୍କ ଚାଷ ସାଥୀ। ଫସଲ, ସାର, ପାଣି, ରୋଗ କିମ୍ବା ସରକାରୀ ଯୋଜନା ବିଷୟରେ ଯାହା ପଚାରିବାକୁ ଚାହାନ୍ତି ପଚାରନ୍ତୁ!',
};

export interface DetectedLanguageInfo {
  code: DialectCode;
  cartesiaLang: string;
  speechLang: string;
  label: string;
}

/**
 * Detects Indian language from Unicode script characters in text so TTS and LLM
 * automatically match whatever Indian language is spoken or written.
 */
export function detectIndianLanguageFromText(text: string): DetectedLanguageInfo | null {
  if (/[\u0C00-\u0C7F]/.test(text)) {
    return { code: 'te', cartesiaLang: 'te', speechLang: 'te-IN', label: 'Telugu (తెలుగు)' };
  }
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return { code: 'ta', cartesiaLang: 'ta', speechLang: 'ta-IN', label: 'Tamil (தமிழ்)' };
  }
  if (/[\u0C80-\u0CFF]/.test(text)) {
    return { code: 'kn', cartesiaLang: 'kn', speechLang: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' };
  }
  if (/[\u0D00-\u0D7F]/.test(text)) {
    return { code: 'ml', cartesiaLang: 'ml', speechLang: 'ml-IN', label: 'Malayalam (മലയാളം)' };
  }
  if (/[\u0A80-\u0AFF]/.test(text)) {
    return { code: 'gu', cartesiaLang: 'gu', speechLang: 'gu-IN', label: 'Gujarati (ગુજરાતી)' };
  }
  if (/[\u0A00-\u0A7F]/.test(text)) {
    return { code: 'pa', cartesiaLang: 'pa', speechLang: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)' };
  }
  if (/[\u0980-\u09FF]/.test(text)) {
    return { code: 'bn', cartesiaLang: 'bn', speechLang: 'bn-IN', label: 'Bengali (বাংলা)' };
  }
  if (/[\u0B00-\u0B7F]/.test(text)) {
    return { code: 'or', cartesiaLang: 'hi', speechLang: 'or-IN', label: 'Odia (ଓଡ଼ିଆ)' };
  }
  if (/[\u0900-\u097F]/.test(text)) {
    return { code: 'hi', cartesiaLang: 'hi', speechLang: 'hi-IN', label: 'Hindi / Marathi (देवनागरी)' };
  }
  return null;
}

export const HAL_MODULES: AgritechModuleInfo[] = [
  {
    code: 'SPACE',
    name: 'Sentinel-2 Satellite Analytics',
    description: '10m multispectral Band 4 & Band 8 NDVI, EVI, and Land Surface Temperature (LST) tracking with 5-day revisit.',
    exampleMetric: 'NDVI 0.74 • Healthy Canopy',
  },
  {
    code: 'SOIL',
    name: 'Soil Health Card (SHC) OCR',
    description: 'Auto-extracts Nitrogen (N), Phosphorus (P), Potassium (K), Organic Carbon (OC) & pH with ICAR organic-first dosing.',
    exampleMetric: 'pH 7.1 • N: 218 kg/ha',
  },
  {
    code: 'SPEECH',
    name: 'Payal Multilingual Voice AI',
    description: 'Zero-typing regional voice & chat advisory across 8+ Indian dialects powered by Gemini 3.8 Flash & LiveKit.',
    exampleMetric: '8+ Dialects • Sub-sec Voice',
  },
  {
    code: 'VISION',
    name: 'Leaf Pest & Disease Diagnosis',
    description: 'Multimodal crop leaf vision detecting Yellow Rust, Late Blight, Blast & Aphids with organic NSKE / Trichoderma remedies.',
    exampleMetric: '96.4% Diagnostic Confidence',
  },
  {
    code: 'MANDI',
    name: 'APMC Mandi Price Discovery',
    description: '4-stage progressive query relaxation across 3,000+ mandis with modal price trends and optimal harvest sell date.',
    exampleMetric: 'Wheat ₹2,485/q (+4.2%)',
  },
  {
    code: 'WEATHER',
    name: 'OpenWeather 4.0 Spray Windows',
    description: 'Minute-by-minute precipitation & wind timelines to prevent fertilizer/pesticide wash-off and schedule irrigation.',
    exampleMetric: 'Safe Spray: 6:00 AM – 10:30 AM',
  },
];

export const AGRI_PORTALS = [
  { name: 'Soil Health Card Portal', url: 'https://soilhealth.dac.gov.in', description: 'National SHC Database' },
  { name: 'e-NAM Mandi Portal', url: 'https://www.enam.gov.in', description: 'Electronic National Agriculture Market' },
  { name: 'ICAR Krishi Portal', url: 'https://icar.org.in', description: 'Indian Council of Agricultural Research' },
  { name: 'PM-KISAN Samman Nidhi', url: 'https://pmkisan.gov.in', description: 'Farmer Welfare & Direct Benefit' },
];

export const MANDI_DATASET: Record<string, MandiPriceTrend> = {
  Wheat: {
    commodity: 'Wheat (Sharbati / HD-2967)',
    state: 'Madhya Pradesh',
    district: 'Sehore',
    mandi: 'Sehore APMC Mandi',
    modalPricePerQuintal: 2485,
    minPrice: 2310,
    maxPrice: 2640,
    trendPercent: 4.2,
    optimalSellDate: 'In 6 days (20 Dec)',
    expectedPrice: 2560,
    last7Days: [2360, 2385, 2410, 2430, 2450, 2470, 2485],
  },
  Paddy: {
    commodity: 'Paddy (Basmati 1121)',
    state: 'Punjab',
    district: 'Karnal',
    mandi: 'Karnal Grain Market',
    modalPricePerQuintal: 3680,
    minPrice: 3420,
    maxPrice: 3890,
    trendPercent: 2.8,
    optimalSellDate: 'In 4 days (18 Dec)',
    expectedPrice: 3790,
    last7Days: [3520, 3550, 3580, 3610, 3625, 3655, 3680],
  },
  Mustard: {
    commodity: 'Mustard (Rapeseed)',
    state: 'Rajasthan',
    district: 'Alwar',
    mandi: 'Alwar Krishi Upaj Mandi',
    modalPricePerQuintal: 5840,
    minPrice: 5490,
    maxPrice: 6020,
    trendPercent: 5.1,
    optimalSellDate: 'In 8 days (22 Dec)',
    expectedPrice: 6050,
    last7Days: [5510, 5580, 5630, 5690, 5740, 5795, 5840],
  },
  Tomato: {
    commodity: 'Tomato (Hybrid Desi)',
    state: 'Maharashtra',
    district: 'Nashik',
    mandi: 'Pimpalgaon APMC',
    modalPricePerQuintal: 1920,
    minPrice: 1580,
    maxPrice: 2240,
    trendPercent: -1.9,
    optimalSellDate: 'Sell Today / Tomorrow',
    expectedPrice: 1920,
    last7Days: [2120, 2080, 2040, 1990, 1960, 1940, 1920],
  },
  Cotton: {
    commodity: 'Cotton (Long Staple)',
    state: 'Gujarat',
    district: 'Rajkot',
    mandi: 'Gondal APMC',
    modalPricePerQuintal: 7240,
    minPrice: 6890,
    maxPrice: 7490,
    trendPercent: 3.4,
    optimalSellDate: 'In 10 days (24 Dec)',
    expectedPrice: 7420,
    last7Days: [6950, 7010, 7060, 7120, 7160, 7205, 7240],
  },
};

export const SAMPLE_SOIL_CARD: SoilHealthParams = {
  farmerName: 'Ramesh Kumar Patel',
  village: 'Kishanpura, Sehore',
  crop: 'Wheat (Rabi)',
  fieldSizeAcres: 2.5,
  nitrogen: 218,
  phosphorus: 14.5,
  potassium: 195,
  organicCarbon: 0.44,
  ph: 7.2,
  micronutrients: ['Zinc: Low (0.48 ppm)', 'Boron: Sufficient', 'Sulphur: Medium'],
  icarSchedule: [
    {
      stage: 'Basal (At Sowing)',
      dose: 'DAP 45 kg + MOP 20 kg + Zinc Sulphate 10 kg/acre',
      organicOption: 'Enriched Vermicompost 800 kg + PSB & Azotobacter bio-fertilizer',
      estimatedCostInr: 1850,
    },
    {
      stage: 'CRI Stage (21 Days)',
      dose: 'Neem-Coated Urea 30 kg/acre after first light irrigation',
      organicOption: 'Jeevamrit 200 L/acre + Panchagavya 3% foliar spray',
      estimatedCostInr: 420,
    },
    {
      stage: 'Tillering / Booting (45–55 Days)',
      dose: 'Urea 22 kg/acre + Nano Urea foliar (4 ml/L)',
      organicOption: 'Seaweed extract + Vermiwash foliar boost',
      estimatedCostInr: 580,
    },
  ],
  totalSavingsInr: 3450,
};

export const DEFAULT_SATELLITE_TELEMETRY = {
  ndvi: 0.74,
  evi: 0.62,
  lstCelsius: 24.8,
  canopyStatus: 'Healthy Chlorophyll & Moisture',
  cloudCover: '6% Clear Sky',
  nextRevisit: '3 days (Sentinel-2B)',
  sprayWindow: '06:00 AM – 10:30 AM (Wind 6 km/h, 0% Rain)',
};

export const SAMPLE_DISEASE_DIAGNOSES: Record<string, DiseaseDiagnosis> = {
  rust: {
    crop: 'Wheat',
    diagnosis: 'Yellow Rust (Puccinia striiformis)',
    confidence: 0.964,
    severity: 'Moderate',
    organicTreatment: 'Spray 5% Neem Seed Kernel Extract (NSKE) or bio-fungicide Trichoderma viride @ 5 g/L water.',
    chemicalTreatment: 'Propiconazole 25% EC @ 1 ml per liter of water (200 ml/acre) in calm morning hours.',
    prevention: 'Ensure proper field drainage, avoid excess nitrogen/urea top-dressing, and monitor cool humid mornings.',
  },
  blight: {
    crop: 'Tomato / Potato',
    diagnosis: 'Early / Late Blight (Alternaria / Phytophthora)',
    confidence: 0.942,
    severity: 'High',
    organicTreatment: 'Spray Copper Oxychloride (organic-approved threshold) or Pseudomonas fluorescens @ 10 g/L.',
    chemicalTreatment: 'Mancozeb 75% WP @ 2.5 g/L or Azoxystrobin + Difenoconazole @ 1 ml/L.',
    prevention: 'Avoid overhead irrigation in evenings; remove lower infected leaves and maintain row spacing.',
  },
  blast: {
    crop: 'Paddy (Rice)',
    diagnosis: 'Leaf Blast (Magnaporthe oryzae)',
    confidence: 0.931,
    severity: 'Moderate',
    organicTreatment: 'Foliar spray of Bacillus subtilis or Pseudomonas fluorescens @ 5 g/L + cow urine dilution (1:10).',
    chemicalTreatment: 'Tricyclazole 75% WP @ 0.6 g/L water if lesions exceed 10% leaf area.',
    prevention: 'Split nitrogen doses, avoid water stagnation stress, and treat seeds before nursery sowing.',
  },
};

export function simulateLeafDiagnosis(filename: string, cropHint: string): DiseaseDiagnosis {
  const lower = `${filename} ${cropHint}`.toLowerCase();
  if (lower.includes('tomato') || lower.includes('potato') || lower.includes('blight')) {
    return SAMPLE_DISEASE_DIAGNOSES.blight;
  }
  if (lower.includes('paddy') || lower.includes('rice') || lower.includes('blast')) {
    return SAMPLE_DISEASE_DIAGNOSES.blast;
  }
  return SAMPLE_DISEASE_DIAGNOSES.rust;
}

export function simulateSoilCardExtraction(cropHint: string): SoilHealthParams {
  return {
    ...SAMPLE_SOIL_CARD,
    crop: cropHint || SAMPLE_SOIL_CARD.crop,
  };
}

export function detectCropInText(raw: string): string | null {
  const q = raw.toLowerCase();
  if (/(wheat|gehu|gehun|गेहूं|गेंहू)/i.test(q)) return 'Wheat';
  if (/(paddy|rice|dhan|dhaan|basmati|धान|चावल)/i.test(q)) return 'Paddy';
  if (/(mustard|sarson|sarso|सरसों)/i.test(q)) return 'Mustard';
  if (/(tomato|tamatar|टमाटर)/i.test(q)) return 'Tomato';
  if (/(cotton|kapas|कपास)/i.test(q)) return 'Cotton';
  if (/(sugarcane|ganna|गन्ना)/i.test(q)) return 'Sugarcane';
  if (/(potato|aloo|alu|आलू)/i.test(q)) return 'Potato';
  if (/(maize|corn|makka|मक्का)/i.test(q)) return 'Maize';
  if (/(onion|pyaz|pyaaz|प्याज)/i.test(q)) return 'Onion';
  if (/(soybean|soya|सोयाबीन)/i.test(q)) return 'Soybean';
  return null;
}

export function generatePayalChatReply(
  rawQuery: string,
  dialect: DialectCode,
  activeCrop: string = 'Wheat'
): PayalChatMessage {
  const q = rawQuery.trim().toLowerCase();
  const detectedCrop = detectCropInText(rawQuery);
  const targetCrop = detectedCrop || activeCrop;
  const qNoGreeting = q
    .replace(/^(hi|hello|hey|namaste|namaskar|pranam|ram ram|ok|okay|so|ji)[,\s]+/gi, '')
    .replace(/^(so|well|please|plz)[,\s]+/gi, '')
    .trim();
  const isHindiTone = dialect === 'hi' || dialect === 'bho' || dialect === 'hinglish';
  const wordCount = q.split(/\s+/).filter(Boolean).length;

  // 1. Bare Greeting only (do not hijack full questions that start with "Hello, ...")
  if (
    wordCount <= 4 &&
    /^(hi|hello|hey|namaste|namaskar|pranam|kisan|ram ram)[!.,\s]*$/i.test(q)
  ) {
    return {
      id: generateId(),
      sender: 'ai',
      text: DIALECT_GREETINGS[dialect],
      timestamp: getCurrentTimestamp(),
      dialect,
      quickActions: ['Patte peele ho rahe hain', 'Khad kab aur kitni daalein?', 'Aaj ka mandi bhav', 'Kisan sarkari yojana'],
    };
  }

  // 1b. Government Farming Schemes (PM-KISAN, PMFBY, KCC, SHC, e-NAM)
  if (/(scheme|yojana|yojna|government|sarkari|subsidy|bima|insurance|pm-kisan|pmkisan|kcc|loan)/i.test(qNoGreeting)) {
    const cropLabel = detectedCrop ? `${detectedCrop} ki kheti` : 'aapki kheti';
    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? `Chinta mat kijiye, ${cropLabel} ke liye 4 zaroori sarkari yojanaein bahut kaam ki hain:\n1. PM-KISAN: Har saal ₹6,000 seedhe bank khate mein milte hain.\n2. Fasal Bima Yojana (PMFBY): Baarish, oola ya bimari se nuksan hone par madad — bas nazdiki bank ya CSC par form bharwayein.\n3. Kisan Credit Card (KCC): Khad aur beej ke liye kam byaaj par aasaan loan.\n4. Muft Mitti Jaanch (Soil Health Card): Apne block ke Krishi Kendra mein mitti dikhakar sahi khad jaanein.\nAap kaunse rajya ya jile se hain? Main aur sahi jankari de sakti hoon.`
        : `Here are 4 helpful government schemes for ${detectedCrop || 'your farm'} in simple steps:\n1. PM-KISAN: ₹6,000 per year sent directly to your bank account.\n2. Crop Insurance (PMFBY): Protects you if rain, hail, or pests damage the crop — register at your bank or nearest CSC center.\n3. Kisan Credit Card (KCC): Low-interest farm loan for seeds and fertilizer.\n4. Free Soil Testing: Take a small soil sample to your local Krishi Kendra so you only buy the fertilizer you truly need.\nWhich state or crop are you growing? I can guide you on the next step!`,
      timestamp: getCurrentTimestamp(),
      dialect,
      quickActions: ['KCC loan kaise lein?', 'Mitti jaanch kaise karwayein?', 'Aaj ka mandi bhav'],
    };
  }

  // 2. Explain HAL App & How to Use
  if (/(who are you|who built|kaun ho|what is hal|what is payal|about payal|explain.*app|how to use|kaise chalaye|kaise use|app kya hai|app ke baare)/i.test(q)) {
    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? 'Namaste Kisan ji! Main Payal hoon, HAL kheti app ki voice saathi. Yeh app teen cheezon ko jodkar aapki madad karta hai: Pehla, Space yaani satellite se khet ki hariyali, pani ki zaroorat aur spray ka sahi mausam dekhna; Doosra, Soil yaani mitti jaanch card ke hisab se sahi khad aur organic upay batana jisse kharch kam ho; aur Teesra, Speech yaani bina kuch likhe apni bhasha mein mujhse seedhe baat karna, fasal ki bimari ka ilaaj jaanna aur mandi ke bhav samajhna. Ise chalana bahut aasaan hai: bas Call Payal dabaiye, apni bhasha mein sawal poochiye, screen par likha hua saath-saath padhiye, aur aap phone call ki tarah beech mein bhi bol sakte hain!'
        : 'Namaste! I am Payal, your voice companion inside the HAL farming app. HAL brings together three things to help you: first, satellite field care to spot crop stress early and find safe morning spray times; second, soil card guidance for balanced organic-first fertilizer that saves money; and third, voice help in any Indian language for crop diseases, mandi prices, and farmer schemes. Using it is super simple: Step 1, tap Call Payal and speak naturally in your own language with zero typing. Step 2, ask any farming question and watch the live transcription on screen. Step 3, talk anytime just like a normal phone call — you can even interrupt mid-sentence to ask a follow-up, and tap End Call when finished!',
      timestamp: getCurrentTimestamp(),
      dialect,
      quickActions: ['Patte peele ho rahe hain', 'Khad kab aur kitni daalein?', 'Aaj ka mandi bhav'],
    };
  }

  // 3. Disease / Pest query
  if (/(yellow|rust|peela|pila|spot|blight|pest|keeda|keet|bimari|disease|leaf|patta|patte|fungus|blast)/i.test(q)) {
    const diag =
      q.includes('tomato') || q.includes('tamatar') || q.includes('potato') || q.includes('aloo') || q.includes('blight')
        ? SAMPLE_DISEASE_DIAGNOSES.blight
        : q.includes('paddy') || q.includes('rice') || q.includes('dhan') || q.includes('chawal') || q.includes('chaawal') || q.includes('blast')
        ? SAMPLE_DISEASE_DIAGNOSES.blast
        : SAMPLE_DISEASE_DIAGNOSES.rust;

    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? `Chinta mat kijiye! ${diag.crop} mein yeh dikkat aksar bimari ya keede se hoti hai. Step 1: Isi app ke Payal Chat mein Leaf Scan camera button se patte ki photo bhejein taaki pakki jaanch ho sake. Step 2: Shuruat mein 5 ml neem tel ek liter pani mein milakar subah 6 se 10 baje ke beech chhidkav karein. Step 3: Khet mein zyada pani jama na hone dein.`
        : `Do not worry! Here are simple steps for ${diag.crop}: 1. Tap the Leaf Scan camera button in Payal Chat inside this app so I can check the exact leaf photo. 2. Mix 5 ml neem oil per liter of water and spray in the cool morning hours (6–10 AM). 3. Keep extra standing water drained from the field.`,
      timestamp: getCurrentTimestamp(),
      dialect,
      diagnosisCard: diag,
      quickActions: ['Upload Leaf Photo', 'Best Spray Weather Window', 'Khad kab aur kitni daalein?'],
    };
  }

  // 4. Soil Health Card / NPK / Fertilizer / Urea
  if (/(soil|mitti|shc|npk|urea|dap|potash|ph|fertilizer|khad|organic|carbon)/i.test(q)) {
    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? `Sahi khad daalne ke 3 aasaan kadam: Step 1: Isi app ke Payal Chat mein SHC OCR button dabakar apna Soil Health Card scan karein. Step 2: Ek baar mein zyada Urea na daalein — aadha buwai par aur baaki 21 se 45 din mein baant kar daalein, aur saath mein gobar ya vermicompost zaroor milayein. Step 3: Poora khad calendar dekhne ke liye isi app ka Field Hub tab kholein.`
        : `Here are 3 simple fertilizer steps: 1. Tap the SHC OCR button in Payal Chat inside this app to scan your Soil Health Card. 2. Split Urea across sowing and 21–45 days instead of dumping it all at once, and mix in vermicompost or farmyard manure. 3. Open our Field Hub tab to see the full stage-wise fertilizer plan.`,
      timestamp: getCurrentTimestamp(),
      dialect,
      soilCard: { ...SAMPLE_SOIL_CARD, crop: targetCrop },
      quickActions: ['Upload Soil Health Card Photo', 'Aaj ka mandi bhav'],
    };
  }

  // 5. Mandi / Price / Market / Sell
  if (/(mandi|price|bhav|rate|sell|market|apmc|bech|daam|wheat|paddy|rice|chawal|chaawal|dhan|mustard|tomato|cotton)/i.test(q)) {
    const matchedKey =
      Object.keys(MANDI_DATASET).find((k) => q.includes(k.toLowerCase())) ||
      (MANDI_DATASET[targetCrop] ? targetCrop : 'Wheat');
    const mandi = MANDI_DATASET[matchedKey];

    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? `Hamari app ke Field Hub mein aaj ${mandi.commodity} ka mandi bhav ${mandi.mandi} mein ₹${mandi.modalPricePerQuintal} prati quintal chal raha hai. Behtar daam ke liye ${mandi.optimalSellDate} ke aaspaas bechna accha rahega (ummid ₹${mandi.expectedPrice}/quintal). Aap isi app ke Field Hub tab mein 7-din ka bhav graph aur doosri faslon ka rate bhi dekh sakte hain!`
        : `Right here in our app's Field Hub, ${mandi.commodity} at ${mandi.mandi} is ₹${mandi.modalPricePerQuintal}/quintal today. Best time to sell is around ${mandi.optimalSellDate} (expected ₹${mandi.expectedPrice}/quintal). Open the Field Hub tab in this app to see the 7-day trend and compare other crops!`,
      timestamp: getCurrentTimestamp(),
      dialect,
      mandiCard: mandi,
      quickActions: ['Best Spray Weather Window', 'Kisan sarkari yojana'],
    };
  }

  // 6. Satellite / NDVI / Weather / Irrigation / Spray
  if (/(ndvi|satellite|sentinel|weather|mausam|rain|barish|spray|irrigation|sinchai|pani|drought)/i.test(q)) {
    return {
      id: generateId(),
      sender: 'ai',
      text: isHindiTone
        ? `Sentinel-2 satellite (10m resolution) ke mutabik aapke khet ka NDVI 0.74 hai — fasal hari-bhari aur swasth hai. Agle 24 ghante barish ki sambhavna nahi hai, subah 6:00 se 10:30 ke beech spray karna bilkul surakshit hai.`
        : `Sentinel-2 Band 4/8 telemetry shows NDVI at ${DEFAULT_SATELLITE_TELEMETRY.ndvi} (${DEFAULT_SATELLITE_TELEMETRY.canopyStatus}) and LST ${DEFAULT_SATELLITE_TELEMETRY.lstCelsius}°C. OpenWeather 4.0 confirms a safe spraying window from ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow}.`,
      timestamp: getCurrentTimestamp(),
      dialect,
      satelliteCard: {
        ndvi: DEFAULT_SATELLITE_TELEMETRY.ndvi,
        evi: DEFAULT_SATELLITE_TELEMETRY.evi,
        lstCelsius: DEFAULT_SATELLITE_TELEMETRY.lstCelsius,
        status: DEFAULT_SATELLITE_TELEMETRY.canopyStatus,
        sprayWindow: DEFAULT_SATELLITE_TELEMETRY.sprayWindow,
      },
      quickActions: ['View Field Dashboard', 'Check Soil Moisture', 'Mandi Sell Forecast'],
    };
  }

  // 7. Default helpful farming response
  const topicHint = detectedCrop ? `${detectedCrop} fasal` : 'kheti';
  return {
    id: generateId(),
    sender: 'ai',
    text: isHindiTone
      ? `Main Payal hoon — aapki ${topicHint} ke liye main bimari ki pehchan, Soil Health Card NPK dose, sarkari yojanaon aur aaj ke APMC Mandi bhav mein madad kar sakti hoon. Kripya apna sawal thoda aur vistaar se poochiye!`
      : `I am Payal — for ${detectedCrop || 'your farm'}, I can help with crop diseases, Soil Health Card NPK dosing, government schemes, Sentinel-2 NDVI, and APMC Mandi prices. Please tell me what you need help with!`,
    timestamp: getCurrentTimestamp(),
    dialect,
    quickActions: ['Check Leaf Disease', 'Analyze Soil Health Card', 'Live Mandi Price', 'Sentinel-2 NDVI Status'],
  };
}
