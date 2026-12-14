import React from 'react';
import { motion } from 'framer-motion';
import { AgentState } from '../types';
import { Sprout, Sparkles } from 'lucide-react';

interface AvatarProps {
  agentState: AgentState;
  audioLevel?: number;
}

export const Avatar: React.FC<AvatarProps> = ({ agentState, audioLevel = 0.3 }) => {
  const getStateConfig = () => {
    switch (agentState) {
      case 'speaking':
        return {
          glowColor: 'rgba(16, 185, 129, 0.42)',
          badgeText: 'Payal (Krishi Sakhi) Speaking',
          iconColor: 'text-emerald-600',
        };
      case 'listening':
        return {
          glowColor: 'rgba(20, 184, 166, 0.35)',
          badgeText: 'Listening in Your Dialect',
          iconColor: 'text-teal-600',
        };
      case 'thinking':
        return {
          glowColor: 'rgba(245, 158, 11, 0.32)',
          badgeText: 'Checking Satellite & Soil...',
          iconColor: 'text-amber-600',
        };
      default:
        return {
          glowColor: 'rgba(148, 163, 184, 0.2)',
          badgeText: 'Payal Ready',
          iconColor: 'text-emerald-700',
        };
    }
  };

  const config = getStateConfig();
  const scaleEffect = 1 + audioLevel * 0.15;

  return (
    <div className="relative flex flex-col items-center justify-center my-4">
      <motion.div
        animate={{
          scale: [1, 1.25, 1],
          opacity: [0.3, 0.6, 0.3],
        }}
        transition={{
          duration: agentState === 'speaking' ? 1.5 : 3,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        style={{
          boxShadow: `0 0 50px 15px ${config.glowColor}`,
        }}
        className="absolute w-40 h-40 rounded-full border border-emerald-200 pointer-events-none"
      />

      <motion.div
        animate={{ scale: scaleEffect }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        className="relative w-32 h-32 rounded-full p-[3px] bg-gradient-to-tr from-emerald-600 via-teal-400 to-amber-400 shadow-xl z-10"
      >
        <div className="w-full h-full rounded-full bg-white flex flex-col items-center justify-center relative overflow-hidden border border-slate-100">
          <div className="relative z-10 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shadow-xs">
              <Sprout className={`w-8 h-8 ${config.iconColor}`} />
            </div>

            <div className="flex items-center gap-1 mt-1.5">
              <Sparkles className="w-2.5 h-2.5 text-emerald-600" />
              <span className="text-[9px] font-extrabold tracking-widest text-slate-800 uppercase">
                PAYAL • HAL
              </span>
            </div>
          </div>

          {agentState === 'speaking' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute bottom-1.5 flex gap-1 items-end h-2.5"
            >
              {[0.4, 0.8, 0.5, 0.9, 0.3].map((_, i) => (
                <motion.div
                  key={i}
                  animate={{ height: ['3px', '10px', '3px'] }}
                  transition={{
                    duration: 0.6,
                    repeat: Infinity,
                    delay: i * 0.1,
                  }}
                  className="w-1 bg-emerald-600 rounded-full"
                />
              ))}
            </motion.div>
          )}
        </div>
      </motion.div>

      <motion.div
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="mt-3 px-3 py-1 rounded-full bg-white border border-slate-200 shadow-xs flex items-center gap-1.5"
      >
        <div
          className={`w-2 h-2 rounded-full ${
            agentState === 'speaking'
              ? 'bg-emerald-600 animate-ping'
              : agentState === 'listening'
              ? 'bg-teal-500 animate-pulse'
              : agentState === 'thinking'
              ? 'bg-amber-500 animate-spin'
              : 'bg-emerald-600'
          }`}
        />
        <span className="text-xs font-semibold text-slate-700">
          {config.badgeText}
        </span>
      </motion.div>
    </div>
  );
};
