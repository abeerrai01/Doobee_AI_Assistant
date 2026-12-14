import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useRoomContext,
  useLocalParticipant,
} from '@livekit/components-react';
import { RoomEvent, Track, TrackPublication, Participant } from 'livekit-client';
import { motion } from 'framer-motion';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Loader2,
  Volume2,
  Sprout,
  Maximize,
  Minimize,
  MessageSquare,
  Satellite,
  Languages,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

import { WhiteOrb } from './RedOrb';
import { FarmAdvisorySummaryCard } from './BISSummaryCard';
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
import { startVoiceSession } from '../services/api';
import { extractFarmAdvisoryFromTranscript } from '../utils/summaryExtractor';
import { generateId, getCurrentTimestamp } from '../utils/formatters';
import { DIALECT_GREETINGS, SUPPORTED_DIALECTS } from '../services/payalAgri';
import blueSphereImg from '../assets/blue-sphere.jpg';

const QUICK_FARM_PROMPTS = [
  'Yellow Rust Leaf Check',
  'Soil Health Card NPK',
  'Sentinel-2 NDVI Status',
  'Live Wheat Mandi Price',
];

export const CallerScreen: React.FC = () => {
  const [viewMode, setViewMode] = useState<AppViewMode>('chat');
  const [dialect, setDialect] = useState<DialectCode>('hinglish');
  const [activeCrop, setActiveCrop] = useState<string>('Wheat');
  const [queuedChatPrompt, setQueuedChatPrompt] = useState<string | null>(null);

  const [callState, setCallState] = useState<CallState>('idle');
  const [agentState, setAgentState] = useState<AgentState>('idle');
  const [sessionCredentials, setSessionCredentials] = useState<StartSessionResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Post-Call / Post-Chat Farm Advisory Summary State
  const [summaryDetails, setSummaryDetails] = useState<FarmAdvisorySummary | null>(null);
  const [transcriptMessages, setTranscriptMessages] = useState<TranscriptMessage[]>([]);

  // Fullscreen state and 5-tap counter
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isPseudoFs, setIsPseudoFs] = useState<boolean>(false);
  const [tapCount, setTapCount] = useState<number>(0);
  const lastTapTimeRef = useRef<number>(0);

  const currentDialect =
    SUPPORTED_DIALECTS.find((d) => d.code === dialect) || SUPPORTED_DIALECTS[1];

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
    setViewMode('voice');
    setIsLoading(true);
    setErrorMessage(null);
    setCallState('connecting');
    setSummaryDetails(null);

    const initialGreeting = presetPrompt
      ? `Namaste! Main Payal hoon (HAL Krishi Sakhi). Aapne "${presetPrompt}" ke baare mein poocha hai — batayein main kya madad karoon?`
      : DIALECT_GREETINGS[dialect];

    setTranscriptMessages([
      {
        id: generateId(),
        sender: 'ai',
        text: initialGreeting,
        timestamp: getCurrentTimestamp(),
      },
    ]);

    try {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (micErr) {
        console.warn('Microphone permission warning:', micErr);
      }

      console.log('Initiating Payal HAL voice session...');
      const session = await startVoiceSession();
      setSessionCredentials(session);
      setCallState('connected');
      setAgentState('speaking');

      setTimeout(() => {
        setAgentState('listening');
      }, 3500);
    } catch (error: any) {
      console.error('Payal call initialization failed:', error);
      setErrorMessage(error?.message || 'Failed to connect to Payal AI voice server');
      setCallState('error');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, dialect]);

  const handleEndCall = useCallback(() => {
    setCallState('disconnected');
    setAgentState('idle');
    setSessionCredentials(null);

    const extracted = extractFarmAdvisoryFromTranscript(
      transcriptMessages,
      `${currentDialect.nativeLabel} (${currentDialect.label})`,
      activeCrop
    );
    setSummaryDetails(extracted);

    setTimeout(() => {
      setCallState('idle');
    }, 500);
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
    setSummaryDetails(null);
    setCallState('idle');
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
  const isInActiveVoiceCall = Boolean(sessionCredentials && callState === 'connected');

  return (
    <div
      className={`w-full h-[100dvh] max-h-[100dvh] bg-emerald-50/50 text-slate-900 flex flex-col items-center justify-center p-0 sm:p-4 selection:bg-emerald-600 selection:text-white relative overflow-hidden fixed inset-0 touch-none overscroll-none select-none ${
        isFsActive ? 'z-[9999]' : ''
      }`}
    >
      {/* Background Soft Agritech Aura Glow */}
      <div
        className={`absolute inset-0 transition-all duration-700 pointer-events-none ${
          isSpeaking ? 'white-ambient-glow-speaking' : 'white-ambient-glow'
        }`}
      />

      {/* Outer Phone Frame Container */}
      <div
        className={`w-full h-[100dvh] max-h-[100dvh] ${
          isFsActive
            ? 'max-w-none rounded-none border-0'
            : 'sm:min-h-0 sm:max-w-[440px] sm:h-[820px] sm:max-h-[94vh] sm:rounded-[44px] sm:border sm:border-emerald-200/80 sm:shadow-2xl sm:shadow-emerald-900/10'
        } bg-white/95 rounded-none border-0 flex flex-col justify-between p-3.5 pt-safe pb-safe sm:p-5 relative overflow-hidden z-10 touch-none overscroll-none`}
      >
        {/* Top Status & Header Bar */}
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

        {/* Primary Mode Navigation Tabs (hidden during active call or summary modal) */}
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

        {/* Main Content Switcher */}
        {summaryDetails ? (
          <FarmAdvisorySummaryCard summary={summaryDetails} onNewCall={handleResetNewCall} />
        ) : isInActiveVoiceCall && sessionCredentials ? (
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
            <ConnectedCallerUI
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
      {/* Dialect Selector Pill */}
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

      {/* Center 3D Agritech Pearl Sphere */}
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

      {/* Main Headlines */}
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

        {/* Quick Topic Chips */}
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

      {/* Bottom White Translucent Pill Control */}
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

interface ConnectedCallerUIProps {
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

const ConnectedCallerUI: React.FC<ConnectedCallerUIProps> = ({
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

    const handleTrackSubscribed = (
      track: Track,
      _publication: TrackPublication,
      participant: Participant
    ) => {
      if (track.kind === Track.Kind.Audio) {
        console.log('Subscribed to remote audio track from participant:', participant.identity);
        const audioElement = track.attach();
        audioElement.autoplay = true;
        document.body.appendChild(audioElement);
        audioElement.play().catch((playErr) => {
          console.warn('Remote audio playback blocked by browser:', playErr);
          setAudioUnlocked(false);
        });
      }
    };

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

    const handleTrackUnsubscribed = (track: Track) => {
      if (track.kind === Track.Kind.Audio) {
        track.detach().forEach((el) => el.remove());
      }
    };

    room.on(RoomEvent.TrackSubscribed, handleTrackSubscribed);
    room.on(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed);
    room.on(RoomEvent.TranscriptionReceived, handleTranscription);
    room.on(RoomEvent.DataReceived, handleDataReceived);
    room.on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);

    return () => {
      room.off(RoomEvent.TrackSubscribed, handleTrackSubscribed);
      room.off(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed);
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
      {/* Center 3D Pearl Sphere or Live Transcript */}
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

      {/* Main Headlines & Transcript Toggle */}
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

      {/* Bottom White Translucent Pill Control */}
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
