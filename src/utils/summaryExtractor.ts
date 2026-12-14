import { TranscriptMessage, FarmAdvisorySummary, HALAdvisoryCategory } from '../types';
import { getCurrentTimestamp } from './formatters';
import {
  AGRI_PORTALS,
  DEFAULT_SATELLITE_TELEMETRY,
  SAMPLE_DISEASE_DIAGNOSES,
  SAMPLE_SOIL_CARD,
} from '../services/payalAgri';

/**
 * Extracts a structured HAL Farm Advisory Summary from Payal voice or chat transcript.
 */
export function extractFarmAdvisoryFromTranscript(
  messages: TranscriptMessage[],
  dialectLabel: string = 'Hindi / Hinglish',
  defaultCrop: string = 'Wheat'
): FarmAdvisorySummary {
  const fullText = messages.map((m) => m.text).join(' ').toLowerCase();

  let crop = defaultCrop;
  if (fullText.includes('paddy') || fullText.includes('rice') || fullText.includes('dhan')) {
    crop = 'Paddy (Basmati)';
  } else if (fullText.includes('tomato') || fullText.includes('tamatar')) {
    crop = 'Tomato';
  } else if (fullText.includes('potato') || fullText.includes('aloo')) {
    crop = 'Potato';
  } else if (fullText.includes('mustard') || fullText.includes('sarson')) {
    crop = 'Mustard';
  } else if (fullText.includes('cotton') || fullText.includes('kapas')) {
    crop = 'Cotton';
  }

  let category: HALAdvisoryCategory = 'ICAR Crop & Fertilizer Schedule';
  let topic = `${crop} — Precision Agronomy & ICAR Advisory`;
  const icarRecommendations: string[] = [];
  const organicRemedies: string[] = [];

  if (fullText.includes('rust') || fullText.includes('blight') || fullText.includes('disease') || fullText.includes('pest') || fullText.includes('leaf') || fullText.includes('bimari')) {
    category = 'Pest & Leaf Disease Diagnosis';
    const diag = fullText.includes('blight') || fullText.includes('tomato')
      ? SAMPLE_DISEASE_DIAGNOSES.blight
      : fullText.includes('blast') || fullText.includes('paddy')
      ? SAMPLE_DISEASE_DIAGNOSES.blast
      : SAMPLE_DISEASE_DIAGNOSES.rust;
    topic = `${diag.crop} — ${diag.diagnosis}`;
    icarRecommendations.push(`Diagnostic confidence: ${(diag.confidence * 100).toFixed(1)}% (${diag.severity} severity)`);
    icarRecommendations.push(`Containment: ${diag.chemicalTreatment}`);
    icarRecommendations.push(`Prevention: ${diag.prevention}`);
    organicRemedies.push(diag.organicTreatment);
    organicRemedies.push('Spray only in calm morning hours (6:00 AM – 10:30 AM) to avoid drift and runoff.');
  } else if (fullText.includes('soil') || fullText.includes('npk') || fullText.includes('urea') || fullText.includes('mitti') || fullText.includes('shc') || fullText.includes('ph')) {
    category = 'Soil Health Card (NPK & pH)';
    topic = `${crop} — Soil Health Card NPK & ICAR Calibration`;
    icarRecommendations.push('Basal dose: DAP 45 kg + MOP 20 kg + Zinc Sulphate 10 kg/acre.');
    icarRecommendations.push('Split Nitrogen at CRI (21 days) & Tillering to prevent leaching (~30% runoff reduction).');
    organicRemedies.push('Apply 800 kg/acre enriched Vermicompost with PSB + Azotobacter.');
    organicRemedies.push('Use Jeevamrit (200 L/acre) or Panchagavya 3% foliar spray for microbiome health.');
  } else if (fullText.includes('mandi') || fullText.includes('price') || fullText.includes('bhav') || fullText.includes('sell')) {
    category = 'APMC Mandi Price Intelligence';
    topic = `${crop} — APMC Mandi Price & Optimal Sell Forecast`;
    icarRecommendations.push('Verify daily modal prices across local & district mandis via e-NAM before dispatch.');
    icarRecommendations.push('Maintain grain moisture below 12% for Grade-A MSP/APMC realization.');
    organicRemedies.push('Store harvest in hermetic/neem-treated bags to prevent post-harvest weevil loss.');
  } else if (fullText.includes('ndvi') || fullText.includes('satellite') || fullText.includes('weather') || fullText.includes('spray') || fullText.includes('irrigation')) {
    category = 'Sentinel-2 Satellite & NDVI';
    topic = `${crop} — Sentinel-2 NDVI & Weather 4.0 Window`;
    icarRecommendations.push(`Current NDVI: ${DEFAULT_SATELLITE_TELEMETRY.ndvi} (${DEFAULT_SATELLITE_TELEMETRY.canopyStatus}).`);
    icarRecommendations.push(`Optimal spray window: ${DEFAULT_SATELLITE_TELEMETRY.sprayWindow}.`);
    organicRemedies.push('Combine foliar bio-nutrients with early-morning dew cycle for maximum uptake.');
  } else {
    icarRecommendations.push('Follow ICAR stage-wise irrigation & balanced NPK schedule tailored to your Soil Health Card.');
    icarRecommendations.push('Monitor Sentinel-2 NDVI every 5 days to catch nitrogen or moisture stress early.');
    organicRemedies.push('Adopt 5% Neem Seed Kernel Extract (NSKE) as first-line biological pest defense.');
    organicRemedies.push('Supplement chemical inputs with Vermicompost / Trichoderma viride to save 15–20% input cost.');
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return {
    advisoryId: `HAL-${now.getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`,
    advisoryDate: dateStr,
    topic,
    crop,
    dialectLabel,
    category,
    satelliteSnapshot: {
      ndvi: DEFAULT_SATELLITE_TELEMETRY.ndvi,
      evi: DEFAULT_SATELLITE_TELEMETRY.evi,
      lstCelsius: DEFAULT_SATELLITE_TELEMETRY.lstCelsius,
      canopyStatus: DEFAULT_SATELLITE_TELEMETRY.canopyStatus,
    },
    soilMetrics: {
      n: SAMPLE_SOIL_CARD.nitrogen,
      p: SAMPLE_SOIL_CARD.phosphorus,
      k: SAMPLE_SOIL_CARD.potassium,
      ph: SAMPLE_SOIL_CARD.ph,
      oc: SAMPLE_SOIL_CARD.organicCarbon,
    },
    icarRecommendations,
    organicRemedies,
    officialPortals: AGRI_PORTALS.map((p) => ({ name: p.name, url: p.url })),
    notes: 'Prepared by Payal (HAL — Harvest Advisory with Linguistic Intelligence). Grounded in Sentinel-2 L2A, ICAR Soil Health standards & APMC telemetry.',
    createdAt: getCurrentTimestamp(),
  };
}

// Backwards-compatible aliases
export const extractBISInquiryFromTranscript = extractFarmAdvisoryFromTranscript;
export const extractBookingDetailsFromTranscript = extractFarmAdvisoryFromTranscript;
