import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AgentState, CallState } from '../types';

interface WhiteOrbProps {
  agentState: AgentState;
  callState: CallState;
  audioLevel?: number;
  onClick?: () => void;
  tapCount?: number;
  isFullscreen?: boolean;
}

export const WhiteOrb: React.FC<WhiteOrbProps> = ({
  agentState,
  callState,
  audioLevel = 0.2,
  onClick,
  tapCount = 0,
  isFullscreen = false,
}) => {
  const isConnected = callState === 'connected';
  const isConnecting = callState === 'connecting' || callState === 'reconnecting';
  const isSpeaking = agentState === 'speaking';

  // Dynamic scale factor based on audio reactivity
  const dynamicScale = isConnected ? 1 + audioLevel * 0.24 : 1;

  return (
    <div className="relative flex flex-col items-center justify-center my-2 sm:my-4 select-none">
      {/* Tap Counter Toast Feedback */}
      <AnimatePresence>
        {tapCount > 0 && isFullscreen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.9 }}
            animate={{ opacity: 1, y: -24, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.9 }}
            className="absolute top-0 z-30 px-3.5 py-1.5 rounded-full bg-white/95 border border-emerald-200 text-xs font-bold text-emerald-900 shadow-lg backdrop-blur-md whitespace-nowrap"
          >
            Tap center 5 times to exit ({tapCount}/5)
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ambient Emerald / Agritech Atmospheric Glow Rings */}
      <motion.div
        animate={{
          scale: isSpeaking ? [1, 1.28, 1] : [1, 1.12, 1],
          opacity: isSpeaking ? [0.65, 0.92, 0.65] : [0.28, 0.52, 0.28],
        }}
        transition={{
          duration: isSpeaking ? 1.2 : 3,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full bg-emerald-200/60 blur-3xl pointer-events-none"
      />

      <motion.div
        animate={{
          scale: [1, 1.16, 1],
          opacity: [0.22, 0.45, 0.22],
        }}
        transition={{
          duration: 4,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: 0.5,
        }}
        className="absolute w-52 h-52 sm:w-68 sm:h-68 rounded-full border border-emerald-300/50 pointer-events-none"
      />

      {/* 3D Glossy Agritech Pearl Sphere */}
      <motion.div
        whileTap={{ scale: dynamicScale * 0.95 }}
        animate={{ scale: dynamicScale }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        onClick={onClick}
        onPointerDown={() => {
          if (onClick) onClick();
        }}
        className="relative w-32 h-32 xs:w-36 xs:h-36 sm:w-44 sm:h-44 rounded-full pearl-orb-3d flex items-center justify-center cursor-pointer shadow-xl z-10 active:scale-95 transition-transform select-none"
      >
        {/* Top Gloss Highlight Specular Lens */}
        <div className="absolute top-2 left-4 sm:top-3 sm:left-6 w-9 h-5 sm:w-12 sm:h-7 rounded-full bg-white/90 blur-[2px] transform -rotate-45 pointer-events-none" />

        {/* Center Crystal Core / Lens */}
        <motion.div
          animate={{
            scale: isSpeaking ? [0.88, 1.05, 0.88] : [0.96, 1, 0.96],
          }}
          transition={{
            duration: isSpeaking ? 0.8 : 2.5,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="w-18 h-18 xs:w-20 xs:h-20 sm:w-24 sm:h-24 rounded-full pearl-orb-inner-lens flex items-center justify-center relative overflow-hidden border border-emerald-300/50"
        >
          {/* Inner Core Pulsing Emerald-Gold Glow */}
          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-emerald-400/80 blur-md animate-pulse" />
        </motion.div>

        {/* Connecting Spinner Ring if in loading state */}
        {isConnecting && (
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-[-6px] rounded-full border-2 border-transparent border-t-emerald-600 border-r-amber-400"
          />
        )}
      </motion.div>
    </div>
  );
};

export const RedOrb = WhiteOrb;
export const LavenderOrb = WhiteOrb;
export const PearlOrb = WhiteOrb;
