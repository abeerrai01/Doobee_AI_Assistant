import React from 'react';
import { motion } from 'framer-motion';
import { FarmAdvisorySummary } from '../types';
import {
  Sprout,
  Satellite,
  ExternalLink,
  Download,
  RotateCcw,
  CheckCircle2,
  FlaskConical,
  Leaf,
  BookmarkCheck,
} from 'lucide-react';

interface FarmAdvisorySummaryCardProps {
  summary: FarmAdvisorySummary;
  onNewCall: () => void;
}

export const FarmAdvisorySummaryCard: React.FC<FarmAdvisorySummaryCardProps> = ({
  summary,
  onNewCall,
}) => {
  const handleDownloadAdvisory = () => {
    const textContent = `
====================================================
    PAYAL (HAL / हल) — FARM ADVISORY REPORT
====================================================
Advisory ID:       ${summary.advisoryId}
Date:              ${summary.advisoryDate}
Crop:              ${summary.crop}
Dialect:           ${summary.dialectLabel}
Category:          ${summary.category}
Topic:             ${summary.topic}

SENTINEL-2 SATELLITE TELEMETRY:
- NDVI:            ${summary.satelliteSnapshot.ndvi} (${summary.satelliteSnapshot.canopyStatus})
- EVI:             ${summary.satelliteSnapshot.evi}
- Land Temp (LST): ${summary.satelliteSnapshot.lstCelsius} °C

SOIL HEALTH CARD SNAPSHOT:
${summary.soilMetrics ? `- N: ${summary.soilMetrics.n} kg/ha | P: ${summary.soilMetrics.p} kg/ha | K: ${summary.soilMetrics.k} kg/ha | pH: ${summary.soilMetrics.ph} | OC: ${summary.soilMetrics.oc}%` : '- General Soil Calibration'}

ICAR-ALIGNED RECOMMENDATIONS:
${summary.icarRecommendations.map((g, i) => `${i + 1}. ${g}`).join('\n')}

ORGANIC-FIRST REMEDIES:
${summary.organicRemedies.map((g, i) => `${i + 1}. ${g}`).join('\n')}

OFFICIAL AGRITECH PORTALS:
${summary.officialPortals.map((p) => `- ${p.name}: ${p.url}`).join('\n')}

NOTE:
${summary.notes}
====================================================
    `.trim();

    const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Payal_HAL_Advisory_${summary.advisoryId}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94, y: 15 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="w-full max-w-md mx-auto my-auto p-4 sm:p-5 bg-white/95 border border-emerald-200 rounded-3xl shadow-xl shadow-emerald-200/40 backdrop-blur-xl text-slate-900 flex flex-col justify-between z-20 relative overflow-hidden select-none max-h-[78vh] overflow-y-auto"
    >
      <div className="absolute -top-20 -right-20 w-44 h-44 bg-emerald-100/70 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -left-20 w-44 h-44 bg-amber-100/60 rounded-full blur-3xl pointer-events-none" />

      <div>
        {/* Header Banner */}
        <div className="flex flex-col items-center text-center pb-3 border-b border-slate-200">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.15 }}
            className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shadow-sm mb-2"
          >
            <Sprout className="w-6 h-6 text-emerald-700" />
          </motion.div>

          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800 mb-1">
            <BookmarkCheck className="w-3 h-3 text-emerald-600" />
            <span>HAL HARVEST ADVISORY REPORT</span>
          </div>

          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 mt-0.5 leading-snug">
            {summary.topic}
          </h2>

          <p className="text-[11px] text-slate-500 font-mono mt-0.5">
            {summary.advisoryId} • {summary.dialectLabel} • {summary.crop}
          </p>
        </div>

        {/* Satellite & Soil Snapshot */}
        <div className="mt-3 p-3 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium flex items-center gap-1.5">
              <Satellite className="w-3.5 h-3.5 text-emerald-700" /> Sentinel-2 NDVI:
            </span>
            <span className="font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-md text-[11px]">
              {summary.satelliteSnapshot.ndvi} ({summary.satelliteSnapshot.canopyStatus})
            </span>
          </div>

          {summary.soilMetrics && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-amber-600" /> Soil NPK / pH:
              </span>
              <span className="font-semibold text-slate-800 text-[11px]">
                N:{summary.soilMetrics.n} • P:{summary.soilMetrics.p} • K:{summary.soilMetrics.k} • pH {summary.soilMetrics.ph}
              </span>
            </div>
          )}
        </div>

        {/* Organic-First Remedies */}
        <div className="mt-3">
          <h3 className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider mb-1.5 flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5 text-emerald-600" /> Organic-First Remediation
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-700">
            {summary.organicRemedies.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 bg-emerald-50/50 p-2 rounded-xl border border-emerald-100">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span className="leading-snug text-[11px]">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* ICAR Guidance */}
        <div className="mt-3">
          <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            ICAR Agronomic Guidance
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-600">
            {summary.icarRecommendations.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 bg-slate-50 p-2 rounded-xl border border-slate-100">
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                <span className="leading-snug text-[11px]">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Official Agritech Portals */}
        <div className="mt-3 pt-2 border-t border-slate-200">
          <h3 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Official Farmer Portals
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {summary.officialPortals.map((portal, idx) => (
              <a
                key={idx}
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] p-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 text-emerald-800 font-medium flex items-center justify-between transition-colors shadow-xs"
              >
                <span className="truncate">{portal.name}</span>
                <ExternalLink className="w-3 h-3 text-slate-400 shrink-0 ml-1" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Controls */}
      <div className="mt-4 pt-3 border-t border-slate-200 flex items-center gap-2">
        <button
          onClick={handleDownloadAdvisory}
          className="flex-1 h-10 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download Report</span>
        </button>

        <button
          onClick={onNewCall}
          className="h-10 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer border border-slate-200"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
          <span>New Call</span>
        </button>
      </div>
    </motion.div>
  );
};

export const BISSummaryCard = FarmAdvisorySummaryCard;
export const BookingSummaryCard = FarmAdvisorySummaryCard;
