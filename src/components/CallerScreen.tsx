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
  Sprout,
} from 'lucide-react';

import { WhiteOrb } from './RedOrb';
import { Transcript } from './Transcript';
import {
  CallState,
  AgentState,
  StartSessionResponse,
  TranscriptMessage,
  DialectCode,
} from '../types';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { startRemotePayalVoiceSession } from '../services/api';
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

export const CallerScreen: React.FC = () => {
  const dialect: DialectCode = 'auto';
  const [activeCrop, setActiveCrop] = useState<string>('Wheat');
  const [callState, setCallState] = useState<CallState>('idle');
  const [agentState, setAgentState] = useState<AgentState>('idle');
  const [sessionCredentials, setSessionCredentials] = useState<StartSessionResponse | null>(null);
  const [isLocalVoiceCall, setIsLocalVoiceCall] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [transcriptMessages, setTranscriptMessages] = useState<TranscriptMessage[]>([]);

  const isSpeaking = agentState === 'speaking';
  const audioLevel = useAudioLevel(isSpeaking, agentState);

  const handleConnect = useCallback(async () => {
    if (isLoading) return;
    unlockPayalAudio();
    playConnectChime();

    setIsLoading(true);
    setErrorMessage(null);
    setCallState('connecting');
    setIsMuted(false);

    const initialGreeting = DIALECT_GREETINGS[dialect];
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

        void speakAsPayal({
          text: initialGreeting,
          lang: 'hi-IN',
          onStart: () => setAgentState('speaking'),
          onEnd: () => setAgentState('listening'),
        });
      }
    } catch (error: any) {
      console.error('Payal call initialization failed:', error);
      setErrorMessage(error?.message || 'Unable to start call');
      setCallState('error');
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, dialect]);

  const handleEndCall = useCallback(() => {
    stopPayalSpeech();
    setCallState('idle');
    setAgentState('idle');
    setSessionCredentials(null);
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

  const isRemoteLiveKitCall = Boolean(sessionCredentials && callState === 'connected' && !isLocalVoiceCall);
  const isLocalActiveCall = isLocalVoiceCall && callState === 'connected';

  return (
    <div className="w-full h-[100dvh] max-h-[100dvh] bg-emerald-50/40 text-slate-900 flex flex-col items-center justify-center p-0 sm:p-4 selection:bg-emerald-600 selection:text-white relative overflow-hidden fixed inset-0 touch-none overscroll-none select-none">
      <div
        className={`absolute inset-0 transition-all duration-700 pointer-events-none ${
          isSpeaking ? 'white-ambient-glow-speaking' : 'white-ambient-glow'
        }`}
      />

      <div className="w-full h-[100dvh] max-h-[100dvh] sm:min-h-0 sm:max-w-[420px] sm:h-[780px] sm:max-h-[92vh] sm:rounded-[44px] sm:border sm:border-emerald-200/80 sm:shadow-2xl sm:shadow-emerald-900/10 bg-white/95 rounded-none border-0 flex flex-col justify-between p-4 pt-safe pb-safe sm:p-6 relative overflow-hidden z-10 touch-none overscroll-none">
        {/* Minimal Brand Header */}
        <header className="w-full flex items-center justify-center gap-2 pb-2 z-20">
          <div className="w-7 h-7 rounded-xl bg-emerald-600 flex items-center justify-center shadow-xs">
            <Sprout className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-extrabold tracking-tight text-slate-900">
            Payal
          </span>
        </header>

        {isRemoteLiveKitCall && sessionCredentials ? (
          <LiveKitRoom
            serverUrl={sessionCredentials.livekitUrl}
            token={sessionCredentials.token}
            connect={true}
            audio={true}
            video={false}
            onError={(err) => {
              console.error('LiveKit Error:', err);
              setErrorMessage('Connection error');
            }}
            className="w-full flex-1 flex flex-col items-center justify-between min-h-0"
          >
            <RoomAudioRenderer />
            <RemoteConnectedCallerUI
              agentState={agentState}
              setAgentState={setAgentState}
              isMuted={isMuted}
              setIsMuted={setIsMuted}
              onEndCall={handleEndCall}
              transcriptMessages={transcriptMessages}
              setTranscriptMessages={setTranscriptMessages}
            />
          </LiveKitRoom>
        ) : isLocalActiveCall ? (
          <LocalPayalVoiceCallUI
            callState={callState}
            agentState={agentState}
            setAgentState={setAgentState}
            audioLevel={audioLevel}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
            onEndCall={handleEndCall}
            transcriptMessages={transcriptMessages}
            setTranscriptMessages={setTranscriptMessages}
            dialect={dialect}
            activeCrop={activeCrop}
            onDetectedCrop={setActiveCrop}
          />
        ) : (
          <div className="w-full flex-1 flex flex-col items-center justify-between z-10 min-h-0">
            <div className="flex-1 flex items-center justify-center">
              <WhiteOrb
                agentState={agentState}
                callState={callState}
                audioLevel={audioLevel}
              />
            </div>

            {errorMessage && (
              <p className="text-xs text-rose-600 font-medium mb-2 text-center">
                {errorMessage}
              </p>
            )}

            <div className="w-full pb-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleConnect}
                disabled={isLoading}
                className="w-full h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-base flex items-center justify-center gap-3 shadow-lg shadow-emerald-200 cursor-pointer transition-all"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <>
                    <PhoneCall className="w-5 h-5 fill-current" />
                    <span>Call Payal</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        )}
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
  onEndCall: () => void;
  transcriptMessages: TranscriptMessage[];
  setTranscriptMessages: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
  dialect: DialectCode;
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
  onEndCall,
  transcriptMessages,
  setTranscriptMessages,
  dialect,
  activeCrop,
  onDetectedCrop,
}) => {
  const [micLevel, setMicLevel] = useState<number>(0);
  const [isHearingSpeech, setIsHearingSpeech] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);

  const vadRef = useRef<PayalMicVadListener | null>(null);
  const fallbackRecRef = useRef<any>(null);
  const isMountedRef = useRef<boolean>(true);
  const turnGenRef = useRef<number>(0);
  const llmAbortRef = useRef<AbortController | null>(null);
  const handleUtteranceRef = useRef<
    (text: string, detectedDialect?: DialectCode, detectedLangName?: string) => void
  >(() => {});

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
        SUPPORTED_DIALECTS.find((d) => d.code === activeDialectForTurn)?.speechLang || 'hi-IN';

      const controller = new AbortController();
      llmAbortRef.current = controller;

      const speaker = new PayalStreamingSpeaker({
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
      });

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
            speaker.pushSentence(sentence);
          },
        },
        controller.signal
      );

      if (!isMountedRef.current || myGen !== turnGenRef.current) {
        speaker.cancel();
        return;
      }

      setTranscriptMessages((prev) =>
        prev.map((m) => (m.id === aiMsgId ? { ...m, text: finalReply.text } : m))
      );

      speaker.finishInput();
    },
    [dialect, activeCrop, transcriptMessages, onDetectedCrop, setAgentState, setTranscriptMessages]
  );

  handleUtteranceRef.current = handleUserUtterance;

  useEffect(() => {
    isMountedRef.current = true;

    if (hasCloudOpenSourceSTT()) {
      const vad = new PayalMicVadListener({
        onSpeechStart: () => {
          if (!isMountedRef.current) return;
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

  useEffect(() => {
    vadRef.current?.setPaused(isMuted);
    if (isMuted) {
      setIsHearingSpeech(false);
      setMicLevel(0);
    }
  }, [isMuted]);

  useEffect(() => {
    vadRef.current?.setAgentSpeaking(agentState === 'speaking');
  }, [agentState]);

  useEffect(() => {
    if (hasCloudOpenSourceSTT()) return;

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setMicError('Microphone speech recognition unavailable');
      return;
    }

    if (isMuted) {
      try {
        fallbackRecRef.current?.stop();
      } catch {}
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'hi-IN';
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
      if (isMountedRef.current && !isMuted) {
        setTimeout(() => {
          if (isMountedRef.current && !isMuted) {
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
  }, [isMuted]);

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

  const combinedOrbLevel =
    agentState === 'speaking' ? audioLevel : Math.max(audioLevel * 0.3, micLevel * 0.85);

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-between z-10 min-h-0 gap-3">
      {/* Compact Live Orb & Status */}
      <div className="flex flex-col items-center shrink-0">
        <div className="scale-75 -my-5">
          <WhiteOrb
            agentState={agentState}
            callState={callState}
            audioLevel={combinedOrbLevel}
          />
        </div>

        <p className="text-xs font-semibold text-emerald-800 mt-1">
          {isHearingSpeech
            ? 'Listening to you...'
            : agentState === 'speaking'
            ? 'Payal speaking...'
            : isTranscribing || agentState === 'thinking'
            ? 'Thinking...'
            : isMuted
            ? 'Muted'
            : 'Listening...'}
        </p>

        {micError && (
          <p className="text-[11px] text-rose-600 mt-1 text-center">{micError}</p>
        )}
      </div>

      {/* Live Transcription */}
      <div className="w-full flex-1 min-h-0 flex flex-col">
        <Transcript messages={transcriptMessages} />
      </div>

      {/* Minimal Bottom Call Controls: Mic Mute + End Call */}
      <div className="w-full flex items-center gap-3 pt-1 pb-1 shrink-0">
        <button
          onClick={() => setIsMuted((m) => !m)}
          className={`flex-1 h-13 rounded-full font-bold text-sm flex items-center justify-center gap-2 border cursor-pointer transition-all ${
            isMuted
              ? 'bg-rose-50 border-rose-200 text-rose-600'
              : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
          }`}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-emerald-600" />}
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          onClick={onEndCall}
          className="flex-1 h-13 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
        >
          <PhoneOff className="w-5 h-5 fill-current" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
};

interface RemoteConnectedCallerUIProps {
  agentState: AgentState;
  setAgentState: (state: AgentState) => void;
  isMuted: boolean;
  setIsMuted: React.Dispatch<React.SetStateAction<boolean>>;
  onEndCall: () => void;
  transcriptMessages: TranscriptMessage[];
  setTranscriptMessages: React.Dispatch<React.SetStateAction<TranscriptMessage[]>>;
}

const RemoteConnectedCallerUI: React.FC<RemoteConnectedCallerUIProps> = ({
  agentState,
  setAgentState,
  isMuted,
  setIsMuted,
  onEndCall,
  transcriptMessages,
  setTranscriptMessages,
}) => {
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();

  useEffect(() => {
    if (!room) return;

    if (localParticipant) {
      localParticipant.setMicrophoneEnabled(true).catch(() => {});
    }
    room.startAudio().catch(() => {});

    const handleTranscription = (transcripts: any[], participant?: Participant) => {
      transcripts.forEach((t) => {
        if (t.text && t.text.trim().length > 0) {
          const isUser = participant?.identity === localParticipant?.identity;
          setTranscriptMessages((prev) => [
            ...prev,
            {
              id: t.id || generateId(),
              sender: isUser ? 'user' : 'ai',
              text: t.text,
              timestamp: getCurrentTimestamp(),
              isFinal: t.isFinal,
            },
          ]);
        }
      });
    };

    const handleActiveSpeakers = (speakers: Participant[]) => {
      const isRemoteSpeaking = speakers.some(
        (s) => localParticipant && s.identity !== localParticipant.identity
      );
      setAgentState(isRemoteSpeaking ? 'speaking' : 'listening');
    };

    room.on(RoomEvent.TranscriptionReceived, handleTranscription);
    room.on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);

    return () => {
      room.off(RoomEvent.TranscriptionReceived, handleTranscription);
      room.off(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers);
    };
  }, [room, localParticipant, setAgentState, setTranscriptMessages]);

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
    <div className="w-full flex-1 flex flex-col items-center justify-between z-10 min-h-0 gap-3">
      <p className="text-xs font-semibold text-emerald-800">
        {agentState === 'speaking' ? 'Payal speaking...' : 'Listening...'}
      </p>

      <div className="w-full flex-1 min-h-0 flex flex-col">
        <Transcript messages={transcriptMessages} />
      </div>

      <div className="w-full flex items-center gap-3 pt-1 pb-1 shrink-0">
        <button
          onClick={toggleMic}
          className={`flex-1 h-13 rounded-full font-bold text-sm flex items-center justify-center gap-2 border cursor-pointer transition-all ${
            isMuted
              ? 'bg-rose-50 border-rose-200 text-rose-600'
              : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
          }`}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-emerald-600" />}
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        <button
          onClick={onEndCall}
          className="flex-1 h-13 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all active:scale-95"
        >
          <PhoneOff className="w-5 h-5 fill-current" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
};
