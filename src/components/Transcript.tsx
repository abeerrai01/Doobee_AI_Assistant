import React, { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TranscriptMessage } from '../types';
import { Sprout, User } from 'lucide-react';

interface TranscriptProps {
  messages: TranscriptMessage[];
}

export const Transcript: React.FC<TranscriptProps> = ({ messages }) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages]);

  return (
    <div className="w-full flex-1 min-h-0 rounded-3xl bg-white/90 border border-emerald-100 shadow-sm p-3.5 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Transcription
        </span>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto pr-1 space-y-2.5 scroll-smooth"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
            <Sprout className="w-7 h-7 mb-2 opacity-60 text-emerald-600 animate-pulse" />
            <p className="text-xs font-medium text-slate-500">
              Speak naturally in any language...
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isAi = msg.sender === 'ai';

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className={`flex items-start gap-2 ${
                    isAi ? 'justify-start' : 'justify-end'
                  }`}
                >
                  {isAi && (
                    <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 mt-0.5">
                      <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                    </div>
                  )}

                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      isAi
                        ? 'bg-slate-50 border border-slate-200/80 text-slate-800 rounded-tl-xs'
                        : 'bg-emerald-600 text-white font-medium rounded-tr-xs'
                    }`}
                  >
                    <p className="whitespace-pre-line break-words">{msg.text}</p>
                  </div>

                  {!isAi && (
                    <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5 text-slate-700" />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};
