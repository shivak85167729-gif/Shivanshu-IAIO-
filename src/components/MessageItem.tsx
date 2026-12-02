import React, { useState } from 'react';
import { AlertCircle, Check, Copy, RotateCcw, Square, Volume2 } from 'lucide-react';
import type { ChatMessage, LanguageMode } from '../types/chat';
import { IaiOLogo } from './IaiOLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLatestModelMessage: boolean;
  language: LanguageMode;
  onRetry?: () => void;
  onRegenerate?: () => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isStreaming,
  isLatestModelMessage,
  language,
  onRetry,
  onRegenerate,
}) => {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = message.text.replace(/[#*`$\\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
    utterance.lang = hasDevanagari || language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl bg-slate-100 dark:bg-slate-800/95 text-slate-900 dark:text-slate-100 px-4 py-3 text-[15.5px] leading-relaxed whitespace-pre-wrap break-words border border-slate-200/70 dark:border-slate-700/70">
          {message.text}
        </div>
      </div>
    );
  }

  const showThinkingDots = isStreaming && message.text.length === 0;
  const thinkingText = language === 'hi' ? 'IAIO सोच रहा है...' : 'IAIO is thinking...';

  return (
    <div className="flex items-start gap-3 sm:gap-3.5">
      <div className="mt-0.5 shrink-0">
        <IaiOLogo size={28} />
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>IAIO</span>
          <span className="font-normal text-slate-400 dark:text-slate-500">·</span>
          <span className="font-normal text-slate-500 dark:text-slate-400">
            Indian AI Organisation
          </span>
        </div>

        {message.isError ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/40 p-3.5 text-sm text-red-800 dark:text-red-200 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-400" />
              <p className="leading-relaxed">{message.text}</p>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        ) : showThinkingDots ? (
          <div
            className="inline-flex items-center gap-2.5 py-2 text-sm text-slate-500 dark:text-slate-400"
            role="status"
            aria-live="polite"
          >
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="iaio-dot w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" />
              <span className="iaio-dot w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" />
              <span className="iaio-dot w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400" />
            </span>
            <span>{thinkingText}</span>
          </div>
        ) : (
          <div className="space-y-2">
            <MarkdownRenderer content={message.text} />

            {isStreaming && (
              <span
                className="inline-block w-2 h-4 align-middle bg-blue-600 dark:bg-blue-400 rounded-xs animate-pulse"
                aria-hidden="true"
              />
            )}

            {!isStreaming && message.text.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Copy answer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    aria-label={isSpeaking ? 'Stop reading aloud' : 'Read aloud'}
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="w-3 h-3 fill-current text-blue-600 dark:text-blue-400" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Listen</span>
                      </>
                    )}
                  </button>
                )}

                {isLatestModelMessage && onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    aria-label="Regenerate answer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Regenerate</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
