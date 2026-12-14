export interface StartSessionResponse {
  status: string;
  message: string;
  livekitUrl: string;
  token: string;
  roomName: string;
  identity: string;
}

export type CallState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export type AgentState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking';

export type AppViewMode = 'voice' | 'chat' | 'dashboard';

export type DialectCode =
  | 'hi'
  | 'en'
  | 'hinglish'
  | 'bho'
  | 'mr'
  | 'pa'
  | 'ta'
  | 'te'
  | 'bn';

export interface DialectOption {
  code: DialectCode;
  label: string;
  nativeLabel: string;
  region: string;
  speechLang: string;
}

export interface TranscriptMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: string;
  isFinal?: boolean;
}

export interface DiseaseDiagnosis {
  crop: string;
  diagnosis: string;
  confidence: number;
  severity: 'Low' | 'Moderate' | 'High';
  organicTreatment: string;
  chemicalTreatment: string;
  prevention: string;
}

export interface SoilHealthParams {
  farmerName?: string;
  village?: string;
  crop: string;
  fieldSizeAcres: number;
  nitrogen: number; // kg/ha
  phosphorus: number; // kg/ha
  potassium: number; // kg/ha
  organicCarbon: number; // %
  ph: number;
  micronutrients?: string[];
  icarSchedule: {
    stage: string;
    dose: string;
    organicOption: string;
    estimatedCostInr: number;
  }[];
  totalSavingsInr: number;
}

export interface MandiPriceTrend {
  commodity: string;
  state: string;
  district: string;
  mandi: string;
  modalPricePerQuintal: number;
  minPrice: number;
  maxPrice: number;
  trendPercent: number;
  optimalSellDate: string;
  expectedPrice: number;
  last7Days: number[];
}

export interface ChatAttachmentPreview {
  name: string;
  type: 'leaf' | 'soil_card';
  previewUrl?: string;
}

export interface PayalChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: string;
  dialect?: DialectCode;
  attachment?: ChatAttachmentPreview;
  diagnosisCard?: DiseaseDiagnosis;
  soilCard?: SoilHealthParams;
  mandiCard?: MandiPriceTrend;
  satelliteCard?: {
    ndvi: number;
    evi: number;
    lstCelsius: number;
    status: string;
    sprayWindow: string;
  };
  quickActions?: string[];
}

export type HALAdvisoryCategory =
  | 'Pest & Leaf Disease Diagnosis'
  | 'Soil Health Card (NPK & pH)'
  | 'Sentinel-2 Satellite & NDVI'
  | 'APMC Mandi Price Intelligence'
  | 'Weather 4.0 Spray Advisory'
  | 'ICAR Crop & Fertilizer Schedule';

export interface FarmAdvisorySummary {
  advisoryId: string;
  advisoryDate: string;
  topic: string;
  crop: string;
  dialectLabel: string;
  category: HALAdvisoryCategory;
  satelliteSnapshot: {
    ndvi: number;
    evi: number;
    lstCelsius: number;
    canopyStatus: string;
  };
  soilMetrics?: {
    n: number;
    p: number;
    k: number;
    ph: number;
    oc: number;
  };
  icarRecommendations: string[];
  organicRemedies: string[];
  officialPortals: { name: string; url: string }[];
  notes: string;
  createdAt: string;
}

// Backwards-compatible aliases
export type BISInquirySummary = FarmAdvisorySummary;
export type BISSchemeType = HALAdvisoryCategory;

export interface AgritechModuleInfo {
  code: string;
  name: string;
  description: string;
  exampleMetric: string;
}
export type BISDepartmentInfo = AgritechModuleInfo;
