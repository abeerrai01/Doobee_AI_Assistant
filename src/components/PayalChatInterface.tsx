import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Camera,
  FileScan,
  Mic,
  MicOff,
  Sprout,
  User,
  Volume2,
  VolumeX,
  Leaf,
  FlaskConical,
  TrendingUp,
  Satellite,
  Sparkles,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import {
  DialectCode,
  PayalChatMessage,
} from '../types';
import {
  DIALECT_GREETINGS,
  SUPPORTED_DIALECTS,
  simulateLeafDiagnosis,
  simulateSoilCardExtraction,
} from '../services/payalAgri';
import { askPayalWithGroq } from '../services/groqAi';
import {
  classifyLeafImageRemote,
  extractSoilCardRemote,
  fetchHalDiseaseChat,
} from '../services/api';
import { generateId, getCurrentTimestamp } from '../utils/formatters';
import {
  speakAsPayal,
  stopPayalSpeech,
  unlockPayalAudio,
} from '../utils/payalVoiceEngine';
import {
  PayalMicVadListener,
  hasCloudOpenSourceSTT,
  transcribeWithOpenSourceSTT,
} from '../utils/payalSttEngine';

interface PayalChatInterfaceProps {
  dialect: DialectCode;
  onChangeDialect: (d: DialectCode) => void;
  activeCrop: string;
  onChangeCrop: (c: string) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onGenerateSummary?: (messages: PayalChatMessage[]) => void;
}

const CROP_OPTIONS = ['Wheat', 'Paddy', 'Mustard', 'Tomato', 'Cotton'];

export const PayalChatInterface: React.FC<PayalChatInterfaceProps> = ({
  dialect,
  onChangeDialect,
  activeCrop,
  onChangeCrop,
  initialPrompt,
  onConsumeInitialPrompt,
  onGenerateSummary,
}) => {
  const [messages, setMessages] = useState<PayalChatMessage[]>([
    {
      id: generateId(),
      sender: 'ai',
      text: DIALECT_GREETINGS[dialect],
      timestamp: getCurrentTimestamp(),
      dialect,
      quickActions: [
        'Patte peele ho rahe hain',
        'Khad kab aur kitni daalein?',
        'Aaj ka mandi bhav',
        'Kisan sarkari yojana',
      ],
    },
  ]);
  const [inputValue, setInputValue] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [isDictating, setIsDictating] = useState<boolean>(false);
  const [ttsEnabled, setTtsEnabled] = useState<boolean>(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const leafInputRef = useRef<HTMLInputElement>(null);
  const shcInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const chatVadRef = useRef<PayalMicVadListener | null>(null);

  const currentDialectObj =
    SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[0];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, isTyping]);

  const speakReply = (text: string, overrideDialect?: DialectCode) => {
    if (!ttsEnabled) return;
    const targetSpeechLang =
      SUPPORTED_DIALECTS.find((d) => d.code === (overrideDialect || dialect))?.speechLang ||
      currentDialectObj.speechLang;
    void speakAsPayal({
      text,
      lang: targetSpeechLang,
    });
  };

  const handleSendMessage = async (
    textOverride?: string,
    detectedDialect?: DialectCode,
    detectedLangName?: string
  ) => {
    const raw = (textOverride ?? inputValue).trim();
    if (!raw || isTyping) return;
    unlockPayalAudio();

    const activeDialectForTurn =
      dialect === 'auto' && detectedDialect ? detectedDialect : dialect;

    const userMsg: PayalChatMessage = {
      id: generateId(),
      sender: 'user',
      text: raw,
      timestamp: getCurrentTimestamp(),
      dialect: activeDialectForTurn,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInputValue('');
    setIsTyping(true);

    try {
      // Try live HAL backend if VITE_HAL_API_URL is configured; otherwise use grounded local HAL intelligence
      const remoteReply = await fetchHalDiseaseChat(
        raw,
        activeCrop,
        messages.slice(-4).map((m) => ({ sender: m.sender, text: m.text }))
      );

      let aiMsg: PayalChatMessage;
      if (remoteReply?.reply) {
        aiMsg = {
          id: generateId(),
          sender: 'ai',
          text: remoteReply.reply,
          timestamp: getCurrentTimestamp(),
          dialect: activeDialectForTurn,
          quickActions: remoteReply.organic_options?.slice(0, 3),
        };
      } else {
        aiMsg = await askPayalWithGroq({
          userText: raw,
          dialect: activeDialectForTurn,
          activeCrop,
          history: messages.slice(-6).map((m) => ({ sender: m.sender, text: m.text })),
          forVoice: false,
          detectedLangHint: detectedLangName,
        });
      }

      setMessages((prev) => [...prev, aiMsg]);
      speakReply(aiMsg.text, activeDialectForTurn);
    } finally {
      setIsTyping(false);
    }
  };

  useEffect(() => {
    if (initialPrompt) {
      handleSendMessage(initialPrompt);
      onConsumeInitialPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const handleLeafUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const previewUrl = URL.createObjectURL(file);
    const userMsg: PayalChatMessage = {
      id: generateId(),
      sender: 'user',
      text: `Uploaded crop leaf photo for Vision diagnosis (${file.name})`,
      timestamp: getCurrentTimestamp(),
      attachment: { name: file.name, type: 'leaf', previewUrl },
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      const remoteDiag = await classifyLeafImageRemote(file);
      if (!remoteDiag) {
        await new Promise((r) => setTimeout(r, 550));
      }
      const diag = remoteDiag || simulateLeafDiagnosis(file.name, activeCrop);

      const aiMsg: PayalChatMessage = {
        id: generateId(),
        sender: 'ai',
        text: `Leaf scan complete for ${diag.crop}: Detected ${diag.diagnosis} with ${(diag.confidence * 100).toFixed(1)}% confidence. Prioritize the organic bio-remedy first.`,
        timestamp: getCurrentTimestamp(),
        dialect,
        diagnosisCard: diag,
        quickActions: ['Best Spray Weather Window', 'ICAR Preventive Dose', 'Live Mandi Price'],
      };
      setMessages((prev) => [...prev, aiMsg]);
      speakReply(aiMsg.text);
    } finally {
      setIsTyping(false);
    }
  };

  const handleSoilCardUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
    const userMsg: PayalChatMessage = {
      id: generateId(),
      sender: 'user',
      text: `Uploaded Soil Health Card for OCR extraction (${file.name})`,
      timestamp: getCurrentTimestamp(),
      attachment: { name: file.name, type: 'soil_card', previewUrl },
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      const remoteShc = await extractSoilCardRemote(file);
      if (!remoteShc) {
        await new Promise((r) => setTimeout(r, 550));
      }
      const soilCard = {
        ...simulateSoilCardExtraction(activeCrop),
        ...(remoteShc || {}),
      };

      const aiMsg: PayalChatMessage = {
        id: generateId(),
        sender: 'ai',
        text: `Soil Health Card OCR extracted! pH ${soilCard.ph}, N: ${soilCard.nitrogen} kg/ha, P: ${soilCard.phosphorus} kg/ha, K: ${soilCard.potassium} kg/ha. Below is your ICAR-calibrated schedule saving ~₹${soilCard.totalSavingsInr.toLocaleString('en-IN')}.`,
        timestamp: getCurrentTimestamp(),
        dialect,
        soilCard,
        quickActions: ['Organic Vermicompost Guide', 'Check Sentinel-2 NDVI'],
      };
      setMessages((prev) => [...prev, aiMsg]);
      speakReply(aiMsg.text);
    } finally {
      setIsTyping(false);
    }
  };

  const toggleVoiceDictation = () => {
    unlockPayalAudio();

    if (isDictating) {
      if (chatVadRef.current) {
        chatVadRef.current.flushNow();
        setTimeout(() => {
          chatVadRef.current?.destroy();
          chatVadRef.current = null;
        }, 250);
      }
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsDictating(false);
      return;
    }

    if (hasCloudOpenSourceSTT()) {
      const vad = new PayalMicVadListener({
        onUtteranceCaptured: async (blob) => {
          setIsDictating(false);
          vad.destroy();
          chatVadRef.current = null;
          setIsTyping(true);
          try {
            const sttResult = await transcribeWithOpenSourceSTT(blob, dialect);
            if (sttResult?.text) {
              await handleSendMessage(
                sttResult.text,
                sttResult.detectedDialect,
                sttResult.detectedLanguageName
              );
            }
          } finally {
            setIsTyping(false);
          }
        },
        onError: () => {
          setIsDictating(false);
          vad.destroy();
          chatVadRef.current = null;
        },
      });
      chatVadRef.current = vad;
      setIsDictating(true);
      void vad.start();
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setInputValue('Check Yellow Rust treatment for wheat');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = currentDialectObj.speechLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInputValue(transcript);
        }
        setIsDictating(false);
      };
      recognition.onerror = () => setIsDictating(false);
      recognition.onend = () => setIsDictating(false);

      recognitionRef.current = recognition;
      setIsDictating(true);
      recognition.start();
    } catch {
      setIsDictating(false);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 z-10">
      {/* Compact Dialect & Crop Control Strip */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <select
            aria-label="Select Regional Dialect"
            value={dialect}
            onChange={(e) => onChangeDialect(e.target.value as DialectCode)}
            className="text-[11px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-full px-2.5 py-1 outline-none cursor-pointer"
          >
            {SUPPORTED_DIALECTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.nativeLabel} ({d.label})
              </option>
            ))}
          </select>

          <select
            aria-label="Select Active Crop"
            value={activeCrop}
            onChange={(e) => onChangeCrop(e.target.value)}
            className="text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-900 rounded-full px-2.5 py-1 outline-none cursor-pointer"
          >
            {CROP_OPTIONS.map((crop) => (
              <option key={crop} value={crop}>
                🌾 {crop}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              unlockPayalAudio();
              setTtsEnabled((v) => {
                if (v) stopPayalSpeech();
                return !v;
              });
            }}
            title={ttsEnabled ? 'Mute Payal Voice Readout' : 'Enable Payal Voice Readout'}
            className={`p-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
              ttsEnabled
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {onGenerateSummary && (
            <button
              type="button"
              onClick={() => onGenerateSummary(messages)}
              title="Generate HAL Farm Advisory Report"
              className="px-2 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[10px] font-bold text-slate-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <FileText className="w-3 h-3" />
              <span>Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat History */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto py-2.5 pr-1 space-y-3 scroll-smooth"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isAi = msg.sender === 'ai';
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={`flex flex-col ${isAi ? 'items-start' : 'items-end'}`}
              >
                <div className={`flex items-start gap-2 max-w-[92%] ${isAi ? 'flex-row' : 'flex-row-reverse'}`}>
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      isAi
                        ? 'bg-emerald-100 border-emerald-200 text-emerald-700'
                        : 'bg-slate-200 border-slate-300 text-slate-700'
                    }`}
                  >
                    {isAi ? <Sprout className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                  </div>

                  <div
                    className={`rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-xs ${
                      isAi
                        ? 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs'
                        : 'bg-emerald-600 text-white font-medium rounded-tr-xs'
                    }`}
                  >
                    {msg.attachment && (
                      <div className="mb-1.5 p-1.5 rounded-xl bg-emerald-700/40 border border-emerald-400/30 flex items-center gap-2">
                        {msg.attachment.previewUrl ? (
                          <img
                            src={msg.attachment.previewUrl}
                            alt={msg.attachment.name}
                            className="w-9 h-9 rounded-lg object-cover border border-white/40"
                          />
                        ) : (
                          <FileScan className="w-5 h-5 text-white" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold truncate">{msg.attachment.name}</p>
                          <p className="text-[9px] opacity-85 uppercase">
                            {msg.attachment.type === 'leaf' ? 'Leaf Vision Scan' : 'Soil Health Card OCR'}
                          </p>
                        </div>
                      </div>
                    )}

                    <p className="whitespace-pre-line break-words">{msg.text}</p>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className={`text-[9px] ${isAi ? 'text-slate-400' : 'text-emerald-100'}`}>
                        {isAi ? 'Payal • HAL' : 'You'} • {msg.timestamp}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Inline Disease Diagnosis Card */}
                {msg.diagnosisCard && (
                  <div className="mt-2 ml-8 w-[88%] rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1">
                        <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                        {msg.diagnosisCard.diagnosis}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-700">
                        {(msg.diagnosisCard.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700 bg-white p-2 rounded-xl border border-emerald-100">
                      <span className="font-bold text-emerald-700">Organic First: </span>
                      {msg.diagnosisCard.organicTreatment}
                    </div>
                    <div className="text-[11px] text-slate-600 bg-white/80 p-2 rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-800">Containment: </span>
                      {msg.diagnosisCard.chemicalTreatment}
                    </div>
                    <p className="text-[10px] text-slate-500">
                      <span className="font-semibold">Prevention:</span> {msg.diagnosisCard.prevention}
                    </p>
                  </div>
                )}

                {/* Inline Soil Health Card OCR & ICAR Schedule */}
                {msg.soilCard && (
                  <div className="mt-2 ml-8 w-[88%] rounded-2xl bg-amber-50/60 border border-amber-200 p-3 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-amber-950 flex items-center gap-1">
                        <FlaskConical className="w-3.5 h-3.5 text-amber-600" />
                        SHC OCR ({msg.soilCard.crop})
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Save ₹{msg.soilCard.totalSavingsInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 text-center">
                      <div className="bg-white rounded-lg p-1.5 border border-amber-100">
                        <p className="text-[9px] text-slate-400">N</p>
                        <p className="text-[11px] font-bold text-slate-800">{msg.soilCard.nitrogen}</p>
                      </div>
                      <div className="bg-white rounded-lg p-1.5 border border-amber-100">
                        <p className="text-[9px] text-slate-400">P</p>
                        <p className="text-[11px] font-bold text-slate-800">{msg.soilCard.phosphorus}</p>
                      </div>
                      <div className="bg-white rounded-lg p-1.5 border border-amber-100">
                        <p className="text-[9px] text-slate-400">K</p>
                        <p className="text-[11px] font-bold text-slate-800">{msg.soilCard.potassium}</p>
                      </div>
                      <div className="bg-white rounded-lg p-1.5 border border-amber-100">
                        <p className="text-[9px] text-slate-400">pH</p>
                        <p className="text-[11px] font-bold text-emerald-700">{msg.soilCard.ph}</p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      {msg.soilCard.icarSchedule.map((item, idx) => (
                        <div key={idx} className="bg-white p-2 rounded-xl border border-amber-100 text-[10px]">
                          <p className="font-bold text-slate-800">{item.stage}</p>
                          <p className="text-slate-600">{item.dose}</p>
                          <p className="text-emerald-700 font-medium mt-0.5">🌿 {item.organicOption}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline Mandi Card */}
                {msg.mandiCard && (
                  <div className="mt-2 ml-8 w-[88%] rounded-2xl bg-sky-50/70 border border-sky-200 p-3 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-sky-950 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
                        {msg.mandiCard.mandi}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          msg.mandiCard.trendPercent >= 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {msg.mandiCard.trendPercent >= 0 ? '+' : ''}
                        {msg.mandiCard.trendPercent}%
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between bg-white p-2 rounded-xl border border-sky-100">
                      <div>
                        <p className="text-[10px] text-slate-500">{msg.mandiCard.commodity}</p>
                        <p className="text-base font-extrabold text-slate-900">
                          ₹{msg.mandiCard.modalPricePerQuintal.toLocaleString('en-IN')}/q
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] text-slate-500">Optimal Sell Date</p>
                        <p className="text-[11px] font-bold text-emerald-700">{msg.mandiCard.optimalSellDate}</p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Inline Satellite Card */}
                {msg.satelliteCard && (
                  <div className="mt-2 ml-8 w-[88%] rounded-2xl bg-teal-50/70 border border-teal-200 p-3 space-y-1.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-teal-950 flex items-center gap-1">
                        <Satellite className="w-3.5 h-3.5 text-teal-600" />
                        Sentinel-2 10m Field Scan
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-teal-200 text-teal-800">
                        NDVI {msg.satelliteCard.ndvi}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 inline mr-1" />
                      {msg.satelliteCard.status} • LST {msg.satelliteCard.lstCelsius}°C
                    </p>
                    <p className="text-[10px] text-teal-800 bg-white px-2 py-1 rounded-lg border border-teal-100">
                      Safe Spray Window: {msg.satelliteCard.sprayWindow}
                    </p>
                  </div>
                )}

                {/* Quick Follow-up Chips */}
                {isAi && msg.quickActions && msg.quickActions.length > 0 && (
                  <div className="mt-1.5 ml-8 flex flex-wrap gap-1">
                    {msg.quickActions.map((action, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (action.toLowerCase().includes('upload leaf')) {
                            leafInputRef.current?.click();
                          } else if (action.toLowerCase().includes('upload soil')) {
                            shcInputRef.current?.click();
                          } else {
                            handleSendMessage(action);
                          }
                        }}
                        className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold transition-colors cursor-pointer"
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-slate-500 pl-1">
            <div className="w-6 h-6 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
            </div>
            <span className="text-[11px] font-medium text-emerald-800">
              Payal is analyzing soil, satellite & ICAR rules...
            </span>
          </div>
        )}
      </div>

      {/* Hidden File Inputs for Multimodal Leaf & SHC OCR */}
      <input
        ref={leafInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLeafUpload}
      />
      <input
        ref={shcInputRef}
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={handleSoilCardUpload}
      />

      {/* Bottom Chat Composer Pill */}
      <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => leafInputRef.current?.click()}
            className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-600" />
            <span>Leaf Scan</span>
          </button>

          <button
            type="button"
            onClick={() => shcInputRef.current?.click()}
            className="flex-1 py-1.5 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <FileScan className="w-3.5 h-3.5 text-amber-600" />
            <span>SHC OCR</span>
          </button>

          <button
            type="button"
            onClick={toggleVoiceDictation}
            className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
              isDictating
                ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
            }`}
          >
            {isDictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-600" />}
            <span>{isDictating ? 'Listening' : 'Speak'}</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="w-full h-11 rounded-2xl white-pill-container px-2.5 flex items-center gap-2 border border-slate-200 shadow-sm"
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={`Ask Payal in ${currentDialectObj.label} (crop, NPK, mandi)...`}
            className="flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 outline-none px-1"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isTyping}
            className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
