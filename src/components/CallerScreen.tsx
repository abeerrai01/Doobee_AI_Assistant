import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useRoomContext,
  useLocalParticipant,
} from '@livekit/components-react';
import { RoomEvent, Participant } from 'livekit-client';
import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Loader2,
  Volume2,
  VolumeX,
  Sprout,
  Maximize,
  Minimize,
  MessageSquare,
  Satellite,
  Languages,
  ChevronUp,
  ChevronDown,
  Send,
} from 'lucide-react';

import { WhiteOrb } from './RedOrb';
import { FarmAdvisorySummaryCard } from './FarmAdvisorySummaryCard';
import { PayalChatInterface } from './PayalChatInterface';
import { FieldHubDashboard } from './FieldHubDashboard';
import { Transcript } from './Transcript';
import {
  CallState,
  AgentState,
  StartSessionResponse,
  TranscriptMessage,
  FarmAdvisorySummary,
  AppViewMode,
  DialectCode,
  PayalChatMessage,
} from '../types';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { startRemotePayalVoiceSession } from '../services/api';
import { extractFarmAdvisoryFromTranscript } from '../utils/summaryExtractor';
import { generateId, getCurrentTimestamp } from '../utils/formatters';
import {
  DIALECT_GREETINGS,
  SUPPORTED_DIALECTS,
  detectCropInText,
} from '../services/payalAgri';
import { askPayalWithGroqStream } from '../services/groqAi';
import {
  PayalStreamingSpeaker,
  playConnectChime,
  speakAsPayal,
  stopPayalSpeech,
  unlockPayalAudio,
} from '../utils/payalVoiceEngine';
import {
  PayalMicVadListener,
  hasCloudOpenSourceSTT,
  transcribeWithOpenSourceSTT,
} from '../utils/payalSttEngine';
import blueSphereImg from '../assets/blue-sphere.jpg';

const QUICK_FARM_PROMPTS = [
  'Patte peele ho rahe hain',
  'Khad kab aur kitni daalein?',
  'Aaj ka mandi bhav',
  'Kisan sarkari yojana',
];

export const CallerScreen: React.FC = () => {
  const [viewMode, setViewMode] = useState<AppViewMode>('chat');
  const [dialect, setDialect] = useState<DialectCode>('auto');
  const [activeCrop, setActiveCrop] = useState<string>('Wheat');
  const [queuedChatPrompt, setQueuedChatPrompt] = useState<string | null>(null);

  const [callState, setCallState] = useState<CallState>('idle');
  const [agentState, setAgentState] = useState<AgentState>('idle');
  const [sessionCredentials, setSessionCredentials] = useState<StartSessionResponse | null>(null);
  const [isLocalVoiceCall, setIsLocalVoiceCall] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState<boolean>(true);

  // Post-Call / Post-Chat Farm Advisory Summary State
  const [summaryDetails, setSummaryDetails] = useState<FarmAdvisorySummary | null>(null);
  const [transcriptMessages, setTranscriptMessages] = useState<TranscriptMessage[]>([]);

  // Fullscreen state and 5-tap counter
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isPseudoFs, setIsPseudoFs] = useState<boolean>(false);
  const [tapCount, setTapCount] = useState<number>(0);
  const lastTapTimeRef = useRef<number>(0);

  const currentDialect =
    SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[0];

  useEffect(() => {
    const handleFsChange = () => {
      const isFs = !!(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement
      );
      setIsFullscreen(isFs);
      if (!isFs) {
        setIsPseudoFs(false);
        setTapCount(0);
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const currentlyActive = isFullscreen || isPseudoFs;

    if (!currentlyActive) {
      try {
        const elem = document.documentElement;
        if (elem.requestFullscreen) {
          await elem.requestFullscreen();
        } else if ((elem as any).webkitRequestFullscreen) {
          await (elem as any).webkitRequestFullscreen();
        }
      } catch (err) {
        console.warn('Native fullscreen request rejected/unsupported:', err);
      }
      setIsPseudoFs(true);
      setIsFullscreen(true);
    } else {
      try {
        if (document.fullscreenElement || (document as any).webkitFullscreenElement) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if ((document as any).webkitExitFullscreen) {
            await (document as any).webkitExitFullscreen();
          }
        }
      } catch (err) {
        console.warn('Native exitFullscreen error:', err);
      }
      setIsPseudoFs(false);
      setIsFullscreen(false);
      setTapCount(0);
    }
  }, [isFullscreen, isPseudoFs]);

  const handleCenterTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 1500) {
      const nextCount = tapCount + 1;
      if (nextCount >= 5) {
        if (document.fullscreenElement || (document as any).webkitFullscreenElement) {
          try {
            if (document.exitFullscreen) {
              document.exitFullscreen();
            } else if ((document as any).webkitExitFullscreen) {
              (document as any).webkitExitFullscreen();
            }
          } catch {}
        }
        setIsPseudoFs(false);
        setIsFullscreen(false);
        setTapCount(0);
      } else {
        setTapCount(nextCount);
      }
    } else {
      setTapCount(1);
    }
    lastTapTimeRef.current = now;
  }, [tapCount]);

  const isSpeaking = agentState === 'speaking';
  const audioLevel = useAudioLevel(isSpeaking, agentState);

  const handleConnect = useCallback(async (presetPrompt?: string) => {
    if (isLoading) return;
    unlockPayalAudio();
    playConnectChime();

    setViewMode('voice');
    setIsLoading(true);
    setErrorMessage(null);
    setCallState('connecting');
    setSummaryDetails(null);
    setIsMuted(false);

    const initialGreeting = presetPrompt
      ? `Namaste! Main Payal hoon. Aapne ${presetPrompt} ke baare mein poocha hai — main abhi check kar rahi hoon.`
      : DIALECT_GREETINGS[dialect];

    const initialMessages: TranscriptMessage[] = presetPrompt
      ? [
          {
            id: generateId(),
            sender: 'user',
            text: presetPrompt,
            timestamp: getCurrentTimestamp(),
          },
          {
            id: generateId(),
            sender: 'ai',
            text: initialGreeting,
            timestamp: getCurrentTimestamp(),
          },
        ]
      : [
          {
            id: generateId(),
            sender: 'ai',
            text: initialGreeting,
            timestamp: getCurrentTimestamp(),
          },
        ];

    setTranscriptMessages(initialMessages);

    try {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (micErr) {
        console.warn('Microphone permission warning:', micErr);
      }

      const remoteSession = await startRemotePayalVoiceSession();
      if (remoteSession) {
        setSessionCredentials(remoteSession);
        setIsLocalVoiceCall(false);
        setCallState('connected');
        setAgentState('speaking');
        setTimeout(() => {
          setAgentState('listening');
        }, 3500);
      } else {
        setSessionCredentials(null);
        setIsLocalVoiceCall(true);
        setCallState('connected');

        if (presetPrompt) {
          const presetAiId = generateId();
          const ts = getCurrentTimestamp();
          setTranscriptMessages([
            { id: generateId(), sender: 'user', text: presetPrompt, timestamp: ts },
            { id: presetAiId, sender: 'ai', text: '...', timestamp: ts },
          ]);
          setAgentState('thinking');

          const speaker = isSpeakerOn
            ? new PayalStreamingSpeaker({
                defaultLang: currentDialect.speechLang,
                onStart: () => setAgentState('speaking'),
                onAllFinished: () => setAgentState('listening'),
              })
            : null;

          const finalPreset = await askPayalWithGroqStream(
            { userText: presetPrompt, dialect, activeCrop, forVoice: true },
            {
              onPartialText: (txt) => {
                setTranscriptMessages((prev) =>
                  prev.map((m) => (m.id === presetAiId ? { ...m, text: txt } : m))
                );
              },
              onSentenceReady: (sentence) => {
                speaker?.pushSentence(sentence);
              },
            }
          );

          setTranscriptMessages((prev) =>
            prev.map((m) => (m.id === presetAiId ? { ...m, text: finalPreset.text } : m))
          );

          if (speaker) {
            speaker.finishInput();
          } else {
            setAgentState('listening');
          }
        } else if (isSpeakerOn) {
          void speakAsPayal({
            text: initialGreeting,
            lang: currentDialect.speechLang,
            onStart: () => setAgentState('speaking'),
            onEnd: () => setAgentState('listening'),
          });
        } else {
          setAgentState('listening');
        }
      }
    } catch (error: any) {
      console.error('Payal call initialization failed:', error);
      setErrorMessage(error?.message || 'Failed to start Payal voice session');
      setCallState('error');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, dialect, activeCrop, isSpeakerOn, currentDialect.speechLang]);

  const handleEndCall = useCallback(() => {
    stopPayalSpeech();
    setCallState('disconnected');
    setAgentState('idle');
    setSessionCredentials(null);
    setIsLocalVoiceCall(false);

    const extracted = extractFarmAdvisoryFromTranscript(
      transcriptMessages,
      `${currentDialect.nativeLabel} (${currentDialect.label})`,
      activeCrop
    );
    setSummaryDetails(extracted);

    setTimeout(() => {
      setCallState('idle');
    }, 400);
  }, [transcriptMessages, currentDialect, activeCrop]);

  const handleGenerateChatSummary = useCallback(
    (chatMessages: PayalChatMessage[]) => {
      const converted: TranscriptMessage[] = chatMessages.map((m) => ({
        id: m.id,
        sender: m.sender,
        text: m.text,
        timestamp: m.timestamp,
      }));
      const extracted = extractFarmAdvisoryFromTranscript(
        converted,
        `${currentDialect.nativeLabel} (${currentDialect.label})`,
        activeCrop
      );
      setSummaryDetails(extracted);
    },
    [currentDialect, activeCrop]
  );

  const handleResetNewCall = useCallback(() => {
    stopPayalSpeech();
    setSummaryDetails(null);
    setCallState('idle');
    setIsLocalVoiceCall(false);
    setTranscriptMessages([]);
  }, []);

  useEffect(() => {
    const preventScroll = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (target && target.closest('.overflow-y-auto')) {
        return;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    document.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      document.removeEventListener('touchmove', preventScroll);
    };
  }, []);

  const isFsActive = isFullscreen || isPseudoFs;
  const isRemoteLiveKitCall = Boolean(sessionCredentials && callState === 'connected' && !isLocalVoiceCall);
  const isInActiveVoiceCall = (isRemoteLiveKitCall || isLocalVoiceCall) && callState === 'connected';

  return (
    <div
      className={`w-full h-[100dvh] max-h-[100dvh] bg-emerald-50/50 text-slate-900 flex flex-col items-center justify-center p-0 sm:p-4 selection:bg-emerald-600 selection:text-white relative overflow-hidden fixed inset-0 touch-none overscroll-none select-none ${
        isFsActive ? 'z-[9999]' : ''
      }`}
    >
      <div
        className={`absolute inset-0 transition-all duration-700 pointer-events-none ${
          isSpeaking ? 'white-ambient-glow-speaking' : 'white-ambient-glow'
        }`}
      />

      <div
        className={`w-full h-[100dvh] max-h-[100dvh] ${
          isFsActive
            ? 'max-w-none rounded-none border-0'
            : 'sm:min-h-0 sm:max-w-[440px] sm:h-[820px] sm:max-h-[94vh] sm:rounded-[44px] sm:border sm:border-emerald-200/80 sm:shadow-2xl sm:shadow-emerald-900/10'
        } bg-white/95 rounded-none border-0 flex flex-col justify-between p-3.5 pt-safe pb-safe sm:p-5 relative overflow-hidden z-10 touch-none overscroll-none`}
      >
        <header className="w-full flex items-center justify-between z-20 pt-0.5 px-0.5 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm shadow-emerald-200">
              <Sprout className="w-4 h-4 text-white" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-extrabold tracking-tight text-slate-900">
                  Payal • HAL / हल
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">
                  Krishi Sakhi
                </span>
              </div>
              <span className="text-[9px] text-slate-500 font-medium -mt-0.5">
                Space + Soil + Speech Agritech AI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={(e) => {
                e.preventDefault();
                toggleFullscreen();
              }}
              title={isFsActive ? 'Exit Fullscreen (or tap orb 5 times)' : 'Enter Fullscreen Mode'}
              className="px-2.5 py-1.5 rounded-full bg-slate-100 border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 transition-all z-30 select-none"
            >
              {isFsActive ? (
                <>
                  <Minimize className="w-3 h-3 text-slate-600" />
                  <span>Exit</span>
                </>
              ) : (
                <>
                  <Maximize className="w-3 h-3 text-slate-600" />
                  <span>Full</span>
                </>
              )}
            </button>

            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 via-teal-500 to-amber-400 p-[2px] shadow-xs">
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center overflow-hidden">
                <img src={blueSphereImg} alt="Payal HAL" className="w-full h-full object-cover rounded-full" />
              </div>
            </div>
          </div>
        </header>

        {!isInActiveVoiceCall && !summaryDetails && (
          <nav className="w-full grid grid-cols-3 gap-1.5 p-1 my-2 rounded-2xl bg-slate-100 border border-slate-200/80 z-20">
            <button
              type="button"
              onClick={() => setViewMode('chat')}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'chat'
                  ? 'bg-white text-emerald-700 shadow-xs border border-emerald-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Payal Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('voice')}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'voice'
                  ? 'bg-white text-emerald-700 shadow-xs border border-emerald-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Voice AI</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('dashboard')}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'dashboard'
                  ? 'bg-white text-emerald-700 shadow-xs border border-emerald-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              <span>Field Hub</span>
            </button>
          </nav>
        )}

        {summaryDetails ? (
          <FarmAdvisorySummaryCard summary={summaryDetails} onNewCall={handleResetNewCall} />
        ) : isRemoteLiveKitCall && sessionCredentials ? (
          <LiveKitRoom
            serverUrl={sessionCredentials.livekitUrl}
            token={sessionCredentials.token}
            connect={true}
            audio={true}
            video={false}
            onError={(err) => {
              console.error('LiveKit Error:', err);
              setErrorMessage('LiveKit connection error');
            }}
            className="w-full flex-1 flex flex-col items-center justify-between min-h-0"
          >
            <RoomAudioRenderer />
            <RemoteConnectedCallerUI
              callState={callState}
              agentState={agentState}
              setAgentState={setAgentState}
              audioLevel={audioLevel}
              isMuted={isMuted}
              setIsMuted={setIsMuted}
              onEndCall={handleEndCall}
              onCenterTap={handleCenterTap}
              tapCount={tapCount}
              isFullscreen={isFullscreen}
              transcriptMessages={transcriptMessages}
              setTranscriptMessages={setTranscriptMessages}
              dialectLabel={`${currentDialect.nativeLabel} (${currentDialect.label})`}
            />
          </LiveKitRoom>
        ) : isLocalVoiceCall && callState === 'connected' ? (
          <LocalPayalVoiceCallUI
            callState={callState}
            agentState={agentState}
            setAgentState={setAgentState}
            audioLevel={audioLevel}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            isSpeakerOn={isSpeakerOn}
            setIsSpeakerOn={setIsSpeakerOn}
            onEndCall={handleEndCall}
            onCenterTap={handleCenterTap}
            tapCount={tapCount}
            isFullscreen={isFullscreen}
            transcriptMessages={transcriptMessages}
            setTranscriptMessages={setTranscriptMessages}
            dialect={dialect}
            speechLang={currentDialect.speechLang}
            dialectLabel={`${currentDialect.nativeLabel} (${currentDialect.label})`}
            activeCrop={activeCrop}
            onDetectedCrop={(crop) => setActiveCrop(crop)}
          />
        ) : viewMode === 'chat' ? (
          <PayalChatInterface
            dialect={dialect}
            onChangeDialect={setDialect}
            activeCrop={activeCrop}
            onChangeCrop={setActiveCrop}
            initialPrompt={queuedChatPrompt}
            onConsumeInitialPrompt={() => setQueuedChatPrompt(null)}
            onGenerateSummary={handleGenerateChatSummary}
          />
        ) : viewMode === 'dashboard' ? (
          <FieldHubDashboard
            activeCrop={activeCrop}
            onChangeCrop={setActiveCrop}
            onAskPayalInChat={(prompt) => {
              setQueuedChatPrompt(prompt);
              setViewMode('chat');
            }}
            onStartVoiceWithPrompt={(prompt) => handleConnect(prompt)}
          />
        ) : (
          <DisconnectedCallerUI
            callState={callState}
            agentState={agentState}
            audioLevel={audioLevel}
            onConnect={handleConnect}
            isLoading={isLoading}
            errorMessage={errorMessage}
            onCenterTap={handleCenterTap}
            tapCount={tapCount}
            isFullscreen={isFullscreen}
            dialect={dialect}
            onChangeDialect={setDialect}
          />
        )}
      </div>
    </div>
  );
};

interface DisconnectedCallerUIProps {
  callState: CallState;
  agentState: AgentState;
  audioLevel: number;
  onConnect: (preset?: string) => void;
  isLoading: boolean;
  errorMessage: string | null;
  onCenterTap?: () => void;
  tapCount?: number;
  isFullscreen?: boolean;
  dialect: DialectCode;
  onChangeDialect: (d: DialectCode) => void;
}

const DisconnectedCallerUI: React.FC<DisconnectedCallerUIProps> = ({
  callState,
  agentState,
  audioLevel,
  onConnect,
  isLoading,
  errorMessage,
  onCenterTap,
  tapCount = 0,
  isFullscreen = false,
  dialect,
  onChangeDialect,
}) => {
  return (
    <div className="w-full flex-1 flex flex-col items-center justify-between z-10 pt-1 min-h-0">
      <div className="w-full flex items-center justify-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 shadow-2xs">
          <Languages className="w-3.5 h-3.5 text-emerald-600" />
          <select
            aria-label="Voice Dialect"
            value={dialect}
            onChange={(e) => onChangeDialect(e.target.value as DialectCode)}
            className="bg-transparent text-[11px] font-bold outline-none cursor-pointer"
          >
            {SUPPORTED_DIALECTS.map((d) => (
              <option key={d.code} value={d.code}>
                {d.nativeLabel} — {d.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <WhiteOrb
          agentState={agentState}
          callState={callState}
          audioLevel={audioLevel}
          onClick={onCenterTap}
          tapCount={tapCount}
          isFullscreen={isFullscreen}
        />
      </div>

      <div className="text-center my-2 space-y-1.5 w-full">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 shadow-xs mx-auto">
          <img src={blueSphereImg} alt="Payal HAL" className="w-4 h-4 rounded-full object-cover border border-emerald-300" />
          <span className="text-xs font-semibold">Krishi Sakhi: Payal (HAL)</span>
          <Sprout className="w-3.5 h-3.5 text-emerald-600" />
        </div>

        <p className="text-xs font-medium text-slate-500 tracking-wide">
          {callState === 'connecting' ? 'Connecting to Payal Krishi Sakhi...' : 'Space + Soil + Speech Farming Voice AI'}
        </p>

        <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 leading-tight">
          Speak Naturally in Your Mother Tongue
        </h1>

        {errorMessage && (
          <p className="text-xs text-rose-600 font-medium mt-1 px-2">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-1.5 pt-1 max-w-sm mx-auto">
          {QUICK_FARM_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              onClick={() => onConnect(prompt)}
              disabled={isLoading}
              className="text-[11px] px-2.5 py-1 rounded-full bg-slate-50 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 border border-slate-200 text-slate-600 font-medium transition-colors cursor-pointer shadow-2xs"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full mb-1">
        <motion.button
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onConnect()}
          disabled={isLoading}
          className="w-full h-14 rounded-3xl white-pill-container px-5 flex items-center justify-between border border-emerald-200 cursor-pointer group shadow-lg"
        >
          <span className="text-slate-700 text-xs sm:text-sm font-semibold group-hover:text-emerald-700 transition-colors flex items-center gap-2">
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                <span>Connecting to Payal...</span>
              </>
            ) : (
              <span>Talk to Payal about Crops, Soil, Mandi...</span>
            )}
          </span>

          <div className="w-10 h-10 rounded-full bg-emerald-600 group-hover:bg-emerald-700 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-all">
            <PhoneCall className="w-4 h-4 fill-current" />
          </div>
        </motion.button>
      </div>
    </div>
  );
};

interface LocalPayalVoiceCallUIProps {
  callState: CallState;
  agentState: AgentState;
  setAgentState: (state: AgentState) => void;
  audioLevel: number;
  isMuted: boolean;
  setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
  isSpeakerOn: boolean;
  setIsSpeakerOn: React.Dispatch<React.SetStateAction<boolean>>;
  onEndCall: () => void;
  onCenterTap?: () => void;
  tapCount?: number;
  isFullscreen?: boolean;
  transcriptMessages: TranscriptMessage[];
  setTranscriptMessages: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
  dialect: DialectCode;
  speechLang: string;
  dialectLabel: string;
  activeCrop: string;
  onDetectedCrop?: (crop: string) => void;
}

const LocalPayalVoiceCallUI: React.FC<LocalPayalVoiceCallUIProps> = ({
  callState,
  agentState,
  setAgentState,
  audioLevel,
  isMuted,
  setIsMuted,
  isSpeakerOn,
  setIsSpeakerOn,
  onEndCall,
  onCenterTap,
  tapCount = 0,
  isFullscreen = false,
  transcriptMessages,
  setTranscriptMessages,
  dialect,
  speechLang,
  dialectLabel,
  activeCrop,
  onDetectedCrop,
}) => {
  const [showTranscript, setShowTranscript] = useState<boolean>(false);
  const [quickInput, setQuickInput] = useState<string>('');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [isHearingSpeech, setIsHearingSpeech] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);

  const vadRef = useRef<PayalMicVadListener | null>(null);
  const fallbackRecRef = useRef<any>(null);
  const isMountedRef = useRef<boolean>(true);
  const turnGenRef = useRef<number>(0);
  const llmAbortRef = useRef<AbortController | null>(null);
  const handleUtteranceRef = useRef<(text: string, detectedDialect?: DialectCode, detectedLangName?: string) => void>(() => {});

  const handleUserUtterance = useCallback(
    async (spokenText: string, detectedDialect?: DialectCode, detectedLangName?: string) => {
      const trimmed = spokenText.trim();
      if (!trimmed || !isMountedRef.current) return;

      turnGenRef.current += 1;
      const myGen = turnGenRef.current;
      llmAbortRef.current?.abort();
      stopPayalSpeech();

      const mentioned = detectCropInText(trimmed);
      if (mentioned && onDetectedCrop) {
        onDetectedCrop(mentioned);
      }

      unlockPayalAudio();
      const updatedHistory = [
        ...transcriptMessages.slice(-6).map((m) => ({ sender: m.sender, text: m.text })),
      ];

      const aiMsgId = generateId();
      const timestamp = getCurrentTimestamp();

      setTranscriptMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          sender: 'user',
          text: trimmed,
          timestamp,
        },
        {
          id: aiMsgId,
          sender: 'ai',
          text: '...',
          timestamp,
        },
      ]);

      setAgentState('thinking');

      const activeDialectForTurn =
        dialect === 'auto' && detectedDialect ? detectedDialect : dialect;
      const turnSpeechLang =
        SUPPORTED_DIALECTS.find((d) => d.code === activeDialectForTurn)?.speechLang || speechLang;

      const controller = new AbortController();
      llmAbortRef.current = controller;

      const speaker = isSpeakerOn
        ? new PayalStreamingSpeaker({
            defaultLang: turnSpeechLang,
            onStart: () => {
              if (isMountedRef.current && myGen === turnGenRef.current) {
                setAgentState('speaking');
              }
            },
            onAllFinished: () => {
              if (isMountedRef.current && myGen === turnGenRef.current) {
                setAgentState('listening');
              }
            },
          })
        : null;

      const finalReply = await askPayalWithGroqStream(
        {
          userText: trimmed,
          dialect: activeDialectForTurn,
          activeCrop,
          history: updatedHistory,
          forVoice: true,
          detectedLangHint: detectedLangName,
        },
        {
          onPartialText: (partialText) => {
            if (!isMountedRef.current || myGen !== turnGenRef.current) return;
            setTranscriptMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, text: partialText } : m))
            );
          },
          onSentenceReady: (sentence) => {
            if (!isMountedRef.current || myGen !== turnGenRef.current) return;
            speaker?.pushSentence(sentence);
          },
        },
        controller.signal
      );

      if (!isMountedRef.current || myGen !== turnGenRef.current) {
        speaker?.cancel();
        return;
      }

      setTranscriptMessages((prev) =>
        prev.map((m) => (m.id === aiMsgId ? { ...m, text: finalReply.text } : m))
      );

      if (speaker) {
        speaker.finishInput();
      } else {
        setAgentState('listening');
      }
    },
    [dialect, activeCrop, isSpeakerOn, speechLang, transcriptMessages, onDetectedCrop, setAgentState, setTranscriptMessages]
  );

  handleUtteranceRef.current = handleUserUtterance;

  // Primary Open-Source Whisper Large v3 + Full-Duplex Web Audio VAD Microphone Listener
  useEffect(() => {
    isMountedRef.current = true;
    const useWhisperVad = hasCloudOpenSourceSTT();

    if (useWhisperVad) {
      const vad = new PayalMicVadListener({
        onSpeechStart: () => {
          if (!isMountedRef.current) return;
          // Instant barge-in: abort any in-flight LLM stream + stop Payal audio mid-sentence
          turnGenRef.current += 1;
          llmAbortRef.current?.abort();
          stopPayalSpeech();
          setAgentState('listening');
          setIsHearingSpeech(true);
        },
        onVolumeChange: (lvl) => {
          if (isMountedRef.current) setMicLevel(lvl);
        },
        onUtteranceCaptured: async (blob) => {
          if (!isMountedRef.current) return;
          const capturedGen = turnGenRef.current;
          setIsHearingSpeech(false);
          setIsTranscribing(true);
          setAgentState('thinking');
          try {
            const sttResult = await transcribeWithOpenSourceSTT(blob, dialect);
            if (!isMountedRef.current || capturedGen !== turnGenRef.current) return;
            if (sttResult?.text) {
              handleUtteranceRef.current(
                sttResult.text,
                sttResult.detectedDialect,
                sttResult.detectedLanguageName
              );
            } else {
              setAgentState('listening');
            }
          } finally {
            if (isMountedRef.current) setIsTranscribing(false);
          }
        },
        onError: (errMsg) => {
          if (isMountedRef.current) setMicError(errMsg);
        },
      });

      vadRef.current = vad;
      void vad.start();

      return () => {
        vad.destroy();
        vadRef.current = null;
      };
    }

    return undefined;
  }, [dialect, setAgentState]);

  // Keep mic live for full-duplex interruption unless explicitly muted
  useEffect(() => {
    vadRef.current?.setPaused(isMuted);
    if (isMuted) {
      setIsHearingSpeech(false);
      setMicLevel(0);
    }
  }, [isMuted]);

  // Inform VAD when Payal is speaking so echo guard applies during barge-in
  useEffect(() => {
    vadRef.current?.setAgentSpeaking(agentState === 'speaking');
  }, [agentState]);

  // Browser SpeechRecognition fallback ONLY when no cloud open-source STT key is configured
  useEffect(() => {
    if (hasCloudOpenSourceSTT()) return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setMicError('Add VITE_GROQ_API_KEY in Vercel for open-source Whisper Indian STT');
      return;
    }

    if (isMuted || agentState === 'speaking' || agentState === 'thinking') {
      try {
        fallbackRecRef.current?.stop();
      } catch {}
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = speechLang;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript;
      if (text && isMountedRef.current) {
        handleUtteranceRef.current(text);
      }
    };
    recognition.onerror = () => {};
    recognition.onend = () => {
      if (isMountedRef.current && !isMuted && agentState === 'listening') {
        setTimeout(() => {
          if (isMountedRef.current && !isMuted && agentState === 'listening') {
            try {
              recognition.start();
            } catch {}
          }
        }, 350);
      }
    };

    fallbackRecRef.current = recognition;
    try {
      recognition.start();
    } catch {}

    return () => {
      try {
        recognition.onend = null;
        recognition.stop();
      } catch {}
    };
  }, [isMuted, agentState, speechLang]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      llmAbortRef.current?.abort();
      stopPayalSpeech();
      vadRef.current?.destroy();
      try {
        fallbackRecRef.current?.stop();
      } catch {}
    };
  }, []);

  const toggleSpeaker = () => {
    setIsSpeakerOn((prev) => {
      if (prev) stopPayalSpeech();
      return !prev;
    });
  };

  const combinedOrbLevel =
    agentState === 'speaking' ? audioLevel : Math.max(audioLevel * 0.4, micLevel * 0.9);

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-between z-10 pt-2 min-h-0">
      {showTranscript ? (
        <div className="w-full flex-1 flex flex-col justify-center min-h-0 py-2">
          <Transcript messages={transcriptMessages} />
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <WhiteOrb
            agentState={agentState}
            callState={callState}
            audioLevel={combinedOrbLevel}
            onClick={onCenterTap}
            tapCount={tapCount}
            isFullscreen={isFullscreen}
          />
        </div>
      )}

      <div className="text-center my-2 space-y-1.5 w-full">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 shadow-xs mx-auto">
          <img src={blueSphereImg} alt="Payal HAL" className="w-4 h-4 rounded-full object-cover border border-emerald-300" />
          <span className="text-xs font-semibold">Payal • {dialectLabel}</span>
        </div>

        <p className="text-xs font-medium text-slate-600 tracking-wide">
          {isHearingSpeech
            ? 'Hearing Your Voice — Speak Naturally...'
            : agentState === 'speaking'
            ? 'Payal Speaking (Speak Anytime to Interrupt)...'
            : isTranscribing
            ? 'Understanding Your Voice...'
            : agentState === 'thinking'
            ? 'Payal Thinking...'
            : isMuted
            ? 'Microphone Muted'
            : 'Live Call Active — Speak Anytime...'}
        </p>

        {micError && (
          <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-0.5 inline-block">
            {micError}
          </p>
        )}

        <div className="flex items-center justify-center gap-2 flex-wrap">
          {isHearingSpeech && (
            <button
              type="button"
              onClick={() => vadRef.current?.flushNow()}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer shadow-xs animate-pulse"
            >
              <span>Send Voice Now</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            {showTranscript ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>{showTranscript ? 'Show Orb' : `Transcript (${transcriptMessages.length})`}</span>
          </button>

          <button
            type="button"
            onClick={toggleSpeaker}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
              isSpeakerOn
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-slate-100 border-slate-200 text-slate-500'
            }`}
          >
            {isSpeakerOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{isSpeakerOn ? 'Voice On' : 'Voice Muted'}</span>
          </button>
        </div>

        {/* Fallback / Quick-Ask bar during Voice Call */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickInput.trim()) return;
            void handleUserUtterance(quickInput);
            setQuickInput('');
          }}
          className="w-full flex items-center gap-1.5 pt-1"
        >
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Or type question for Payal to speak..."
            className="flex-1 h-9 rounded-2xl bg-slate-50 border border-slate-200 px-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={!quickInput.trim()}
            className="w-9 h-9 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      <div className="w-full mb-1">
        <div className="w-full h-14 rounded-3xl white-pill-container px-5 flex items-center justify-between border border-emerald-200 shadow-lg">
          <button
            onClick={() => setIsMuted((m) => !m)}
            className="flex items-center gap-2.5 text-slate-700 text-xs sm:text-sm font-semibold hover:text-emerald-700 cursor-pointer"
          >
            {isMuted ? (
              <MicOff className="w-5 h-5 text-rose-500" />
            ) : (
              <Mic className={`w-5 h-5 ${isHearingSpeech ? 'text-amber-500 animate-bounce' : 'text-emerald-600 animate-pulse'}`} />
            )}
            <span>{isMuted ? 'Microphone Muted' : isHearingSpeech ? 'Recording Speech...' : 'Listening...'}</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-0.5">
              {[0.4, 0.9, 0.6, 1, 0.5].map((mult, idx) => (
                <motion.span
                  key={idx}
                  animate={{
                    height:
                      agentState === 'speaking'
                        ? ['6px', '18px', '6px']
                        : isHearingSpeech
                        ? `${Math.max(5, Math.round(6 + micLevel * 18 * mult))}px`
                        : ['4px', '10px', '4px'],
                  }}
                  transition={{
                    duration: isHearingSpeech ? 0.1 : 0.5,
                    repeat: isHearingSpeech ? 0 : Infinity,
                    delay: isHearingSpeech ? 0 : idx * 0.1,
                  }}
                  className={`w-1 rounded-full ${isHearingSpeech ? 'bg-amber-500' : 'bg-emerald-600'}`}
                />
              ))}
            </div>

            <button
              onClick={onEndCall}
              className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface RemoteConnectedCallerUIProps {
  callState: CallState;
  agentState: AgentState;
  setAgentState: (state: AgentState) => void;
  audioLevel: number;
  isMuted: boolean;
  setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
  onEndCall: () => void;
  onCenterTap?: () => void;
  tapCount?: number;
  isFullscreen?: boolean;
  transcriptMessages: TranscriptMessage[];
  setTranscriptMessages?: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
  dialectLabel: string;
}

const RemoteConnectedCallerUI: React.FC<RemoteConnectedCallerUIProps> = ({
  callState,
  agentState,
  setAgentState,
  audioLevel,
  isMuted,
  setIsMuted,
  onEndCall,
  onCenterTap,
  tapCount = 0,
  isFullscreen = false,
  transcriptMessages,
  setTranscriptMessages,
  dialectLabel,
}) => {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(true);
  const [showTranscript, setShowTranscript] = useState<boolean>(false);

  useEffect(() => {
    if (!room) return;

    if (localParticipant) {
      localParticipant.setMicrophoneEnabled(true).catch((err) => {
        console.warn('Auto mic enable warning:', err);
      });
    }

    room.startAudio().catch((err) => {
      console.warn('Audio start warning:', err);
      setAudioUnlocked(false);
    });

    const handleTranscription = (transcripts: any[], participant?: Participant) => {
      if (!setTranscriptMessages) return;
      transcripts.forEach((t) => {
        if (t.text && t.text.trim().length > 0) {
          const isUser = participant?.identity === localParticipant?.identity;
          const sender = isUser ? 'user' : 'ai';
          setTranscriptMessages((prev) => [
            ...prev,
            {
              id: t.id || generateId(),
              sender,
              text: t.text,
              timestamp: getCurrentTimestamp(),
              isFinal: t.isFinal,
            },
          ]);
        }
      });
    };

    const handleDataReceived = (payload: Uint8Array, participant?: Participant) => {
      if (!setTranscriptMessages) return;
      try {
        const str = new TextDecoder().decode(payload);
        const data = JSON.parse(str);
        if (data.type === 'transcript' || data.text) {
          const isUser = participant?.identity === localParticipant?.identity;
          setTranscriptMessages((prev) => [
            ...prev,
            {
              id: generateId(),
              sender: isUser ? 'user' : 'ai',
              text: data.text || data.message,
              timestamp: getCurrentTimestamp(),
            },
          ]);
        }
      } catch {}
    };

    const handleActiveSpeakers = (speakers: Participant[]) => {
      const isRemoteSpeaking = speakers.some(
        (s) => localParticipant && s.identity !== localParticipant.identity
      );

      if (isRemoteSpeaking) {
        setAgentState('speaking');
      } else {
        setAgentState('listening');
      }
    };

    room.on(RoomEvent.TranscriptionReceived, handleTranscription);
    room.on(RoomEvent.DataReceived, handleDataReceived);
    room.on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);

    return () => {
      room.off(RoomEvent.TranscriptionReceived, handleTranscription);
      room.off(RoomEvent.DataReceived, handleDataReceived);
      room.off(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);
    };
  }, [room, localParticipant, setAgentState, setTranscriptMessages]);

  const unlockAudioManually = () => {
    if (room) {
      room.startAudio();
      setAudioUnlocked(true);
    }
  };

  const toggleMic = () => {
    if (localParticipant) {
      const current = localParticipant.isMicrophoneEnabled === false;
      localParticipant.setMicrophoneEnabled(current);
      setIsMuted(!current);
    } else {
      setIsMuted(!isMuted);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-between z-10 pt-2 min-h-0">
      {showTranscript ? (
        <div className="w-full flex-1 flex flex-col justify-center min-h-0 py-2">
          <Transcript messages={transcriptMessages} />
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center">
          <WhiteOrb
            agentState={agentState}
            callState={callState}
            audioLevel={audioLevel}
            onClick={onCenterTap}
            tapCount={tapCount}
            isFullscreen={isFullscreen}
          />
        </div>
      )}

      <div className="text-center my-2 space-y-1.5 w-full">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 shadow-xs mx-auto">
          <img src={blueSphereImg} alt="Payal HAL" className="w-4 h-4 rounded-full object-cover border border-emerald-300" />
          <span className="text-xs font-semibold">Payal • {dialectLabel}</span>
        </div>

        <p className="text-xs font-medium text-slate-500 tracking-wide">
          {agentState === 'speaking' ? 'Payal Speaking...' : 'Payal Listening...'}
        </p>

        <button
          type="button"
          onClick={() => setShowTranscript((v) => !v)}
          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer transition-colors"
        >
          {showTranscript ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{showTranscript ? 'Show Voice Orb' : `Live Transcript (${transcriptMessages.length})`}</span>
        </button>

        {!audioUnlocked && (
          <button
            onClick={unlockAudioManually}
            className="mt-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-xs text-emerald-700 flex items-center gap-1.5 mx-auto cursor-pointer animate-bounce shadow-xs"
          >
            <Volume2 className="w-3.5 h-3.5" /> Tap to Enable Audio Output
          </button>
        )}
      </div>

      <div className="w-full mb-1">
        <div className="w-full h-14 rounded-3xl white-pill-container px-5 flex items-center justify-between border border-emerald-200 shadow-lg">
          <button
            onClick={toggleMic}
            className="flex items-center gap-2.5 text-slate-700 text-xs sm:text-sm font-semibold hover:text-emerald-700 cursor-pointer"
          >
            {isMuted ? (
              <MicOff className="w-5 h-5 text-rose-500" />
            ) : (
              <Mic className="w-5 h-5 text-emerald-600 animate-pulse" />
            )}
            <span>{isMuted ? 'Microphone Muted' : 'Listening...'}</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-0.5">
              {[0.4, 0.9, 0.6, 1, 0.5].map((_, idx) => (
                <motion.span
                  key={idx}
                  animate={{
                    height: agentState === 'speaking' ? ['6px', '18px', '6px'] : ['4px', '10px', '4px'],
                  }}
                  transition={{
                    duration: 0.5,
                    repeat: Infinity,
                    delay: idx * 0.1,
                  }}
                  className="w-1 bg-emerald-600 rounded-full"
                />
              ))}
            </div>

            <button
              onClick={onEndCall}
              className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
