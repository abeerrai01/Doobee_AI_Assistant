import { StartSessionResponse, DiseaseDiagnosis, SoilHealthParams, MandiPriceTrend } from '../types';

const VOICE_BACKEND_URL = 'https://theabeerrai-payal-2-0.hf.space/start';
const HAL_API_BASE = (import.meta as any).env?.VITE_HAL_API_URL || '';

/**
 * Initiates a LiveKit voice session with Payal (Krishi Sakhi / HAL).
 * Returns livekitUrl, token, roomName, and identity.
 */
export async function startVoiceSession(): Promise<StartSessionResponse> {
  try {
    const response = await fetch(VOICE_BACKEND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to start session: ${response.status} ${response.statusText}`);
    }

    const data: StartSessionResponse = await response.json();

    if (data.status !== 'success' || !data.token || !data.livekitUrl) {
      throw new Error(data.message || 'Invalid session credentials received from Payal backend');
    }

    return data;
  } catch (error: any) {
    console.error('API Error starting Payal voice session:', error);
    throw new Error(error?.message || 'Network error connecting to Payal AI voice backend');
  }
}

/**
 * Optional live HAL backend call for conversational disease/farming chat with graceful fallback.
 */
export async function fetchHalDiseaseChat(
  message: string,
  crop: string,
  history: { sender: string; text: string }[]
): Promise<{ reply: string; organic_options?: string[] } | null> {
  if (!HAL_API_BASE) return null;
  try {
    const res = await fetch(`${HAL_API_BASE}/api/v1/disease-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, crop, history }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Optional live HAL backend call for leaf image classification (/api/v1/pest-disease/classify).
 */
export async function classifyLeafImageRemote(file: File): Promise<DiseaseDiagnosis | null> {
  if (!HAL_API_BASE) return null;
  try {
    const formData = new FormData();
    formData.append('image', file);
    const res = await fetch(`${HAL_API_BASE}/api/v1/pest-disease/classify`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.diagnosis) return null;
    return {
      crop: data.crop || 'Wheat',
      diagnosis: data.diagnosis,
      confidence: data.confidence ?? 0.94,
      severity: data.severity || 'Moderate',
      organicTreatment: data.treatment?.organic || 'Spray 5% NSKE or bio-fungicide Trichoderma viride.',
      chemicalTreatment: data.treatment?.chemical || 'Propiconazole 25% EC @ 1 ml/L water.',
      prevention: data.treatment?.prevention || 'Maintain field drainage and avoid excess Urea.',
    };
  } catch {
    return null;
  }
}

/**
 * Optional live HAL backend call for Soil Health Card OCR extraction (/api/v1/soil-health-card/extract).
 */
export async function extractSoilCardRemote(file: File): Promise<Partial<SoilHealthParams> | null> {
  if (!HAL_API_BASE) return null;
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${HAL_API_BASE}/api/v1/soil-health-card/extract`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Optional live HAL backend call for APMC Mandi prices (/api/v1/market-prices).
 */
export async function fetchMandiPricesRemote(
  commodity: string,
  state: string,
  district: string
): Promise<MandiPriceTrend | null> {
  if (!HAL_API_BASE) return null;
  try {
    const params = new URLSearchParams({ commodity, state, district });
    const res = await fetch(`${HAL_API_BASE}/api/v1/market-prices?${params.toString()}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
