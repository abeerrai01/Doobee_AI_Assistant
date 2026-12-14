import React, { useState } from 'react';
import {
  Satellite,
  CloudSun,
  TrendingUp,
  FlaskConical,
  Sprout,
  PhoneCall,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import {
  AGRI_PORTALS,
  DEFAULT_SATELLITE_TELEMETRY,
  MANDI_DATASET,
  SAMPLE_SOIL_CARD,
} from '../services/payalAgri';

interface FieldHubDashboardProps {
  activeCrop: string;
  onChangeCrop: (crop: string) => void;
  onAskPayalInChat: (prompt: string) => void;
  onStartVoiceWithPrompt: (prompt: string) => void;
}

export const FieldHubDashboard: React.FC<FieldHubDashboardProps> = ({
  activeCrop,
  onChangeCrop,
  onAskPayalInChat,
  onStartVoiceWithPrompt,
}) => {
  const [selectedCommodity, setSelectedCommodity] = useState<string>(
    MANDI_DATASET[activeCrop] ? activeCrop : 'Wheat'
  );

  const mandi = MANDI_DATASET[selectedCommodity] || MANDI_DATASET.Wheat;
  const maxDayPrice = Math.max(...mandi.last7Days);
  const minDayPrice = Math.min(...mandi.last7Days);

  return (
    <div className="w-full flex-1 min-h-0 overflow-y-auto pr-1 py-2 space-y-3 z-10">
      {/* Space: Sentinel-2 Satellite Card */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white p-3.5 shadow-md relative overflow-hidden">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <Satellite className="w-4 h-4 text-emerald-300" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Sentinel-2 10m Field Telemetry
            </span>
          </div>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-700/80 border border-emerald-500/40 font-semibold">
            {DEFAULT_SATELLITE_TELEMETRY.cloudCover}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 my-2">
          <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs">
            <p className="text-[10px] text-emerald-200">NDVI</p>
            <p className="text-lg font-extrabold">{DEFAULT_SATELLITE_TELEMETRY.ndvi}</p>
            <p className="text-[9px] text-emerald-300">Healthy</p>
          </div>
          <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs">
            <p className="text-[10px] text-emerald-200">EVI</p>
            <p className="text-lg font-extrabold">{DEFAULT_SATELLITE_TELEMETRY.evi}</p>
            <p className="text-[9px] text-emerald-300">Dense Canopy</p>
          </div>
          <div className="rounded-xl bg-white/10 p-2 backdrop-blur-xs">
            <p className="text-[10px] text-emerald-200">LST Temp</p>
            <p className="text-lg font-extrabold">{DEFAULT_SATELLITE_TELEMETRY.lstCelsius}°C</p>
            <p className="text-[9px] text-amber-200">Optimal</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] text-emerald-100 pt-1 border-t border-white/15">
          <span>Revisit: {DEFAULT_SATELLITE_TELEMETRY.nextRevisit}</span>
          <button
            type="button"
            onClick={() => onAskPayalInChat('Explain my Sentinel-2 NDVI and irrigation status')}
            className="underline font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
          >
            Ask Payal →
          </button>
        </div>
      </div>

      {/* Weather 4.0 Spray Window */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-xs space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <CloudSun className="w-4 h-4 text-amber-500" />
            OpenWeather 4.0 Spray Window
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
            Safe to Spray
          </span>
        </div>
        <p className="text-xs font-semibold text-emerald-800">
          {DEFAULT_SATELLITE_TELEMETRY.sprayWindow}
        </p>
        <p className="text-[10px] text-slate-500">
          Zero wash-off risk in next 24h • Humidity 54% • Ideal for foliar bio-fungicide or Nano Urea.
        </p>
      </div>

      {/* APMC Live Mandi Price Intelligence */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-sky-600" />
            APMC Live Mandi Intelligence
          </span>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              mandi.trendPercent >= 0
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-700'
            }`}
          >
            {mandi.trendPercent >= 0 ? '+' : ''}
            {mandi.trendPercent}% 7d
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {Object.keys(MANDI_DATASET).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setSelectedCommodity(c);
                onChangeCrop(c);
              }}
              className={`text-[10px] px-2.5 py-1 rounded-full font-bold border transition-colors cursor-pointer ${
                selectedCommodity === c
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-emerald-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200">
          <div>
            <p className="text-[10px] text-slate-500">{mandi.mandi}, {mandi.state}</p>
            <p className="text-lg font-extrabold text-slate-900">
              ₹{mandi.modalPricePerQuintal.toLocaleString('en-IN')}
              <span className="text-[10px] font-medium text-slate-500"> /quintal</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[9px] font-semibold text-slate-500 uppercase">Best Sell Date</p>
            <p className="text-xs font-bold text-emerald-700">{mandi.optimalSellDate}</p>
            <p className="text-[10px] text-slate-500">Est. ₹{mandi.expectedPrice}/q</p>
          </div>
        </div>

        {/* 7-Day Mini Trend Bars */}
        <div className="flex items-end justify-between gap-1.5 h-10 px-1 pt-1">
          {mandi.last7Days.map((price, idx) => {
            const range = Math.max(1, maxDayPrice - minDayPrice);
            const heightPct = 30 + ((price - minDayPrice) / range) * 70;
            const isToday = idx === mandi.last7Days.length - 1;
            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-0.5 h-full justify-end">
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-t-md ${
                    isToday ? 'bg-emerald-600' : 'bg-sky-300'
                  }`}
                  title={`₹${price}`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Soil Health Card & ICAR Fertilizer Calendar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <FlaskConical className="w-4 h-4 text-amber-600" />
            ICAR Stage-Wise Schedule ({activeCrop})
          </span>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            pH {SAMPLE_SOIL_CARD.ph}
          </span>
        </div>

        <div className="space-y-1.5">
          {SAMPLE_SOIL_CARD.icarSchedule.map((stage, idx) => (
            <div key={idx} className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  {stage.stage}
                </span>
                <span className="text-[10px] text-slate-500">₹{stage.estimatedCostInr}/ac</span>
              </div>
              <p className="text-[10px] text-slate-600 mt-0.5">{stage.dose}</p>
              <p className="text-[10px] text-emerald-700 font-medium mt-0.5">
                Organic: {stage.organicOption}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onAskPayalInChat(`Give Soil Health Card NPK advice for ${activeCrop}`)}
            className="py-2 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Chat Payal</span>
          </button>
          <button
            type="button"
            onClick={() => onStartVoiceWithPrompt(`${activeCrop} Fertilizer & Mandi Advisory`)}
            className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Voice Call</span>
          </button>
        </div>
      </div>

      {/* Authoritative Agri Portals */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-xs">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1">
          <Sprout className="w-3.5 h-3.5 text-emerald-600" />
          Government & ICAR Portals
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {AGRI_PORTALS.map((p) => (
            <a
              key={p.name}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[10px] font-semibold text-slate-700 flex items-center justify-between transition-colors"
            >
              <span className="truncate">{p.name}</span>
              <ExternalLink className="w-3 h-3 text-slate-400 shrink-0 ml-1" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};
