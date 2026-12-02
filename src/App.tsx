import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ChevronDown,
  Menu,
  Mic,
  MicOff,
  PanelLeft,
  Plus,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatSession, StudyPreferences } from './types/chat';
import { IaiOLogo } from './components/IaiOLogo';
import { MessageItem } from './components/MessageItem';
import { Sidebar } from './components/Sidebar';
import { SUBJECT_OPTIONS, StudyContextBar } from './components/StudyContextBar';
import { WelcomeScreen } from './components/WelcomeScreen';

const SESSIONS_STORAGE_KEY = 'iaio_ai_sessions_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'iaio_ai_active_session_v1';
const THEME_STORAGE_KEY = 'iaio_ai_theme_v1';

const DEFAULT_PREFERENCES: StudyPreferences = {
  language: 'auto',
  grade: 'general',
  board: 'up-board',
  subject: 'all',
};

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function createEmptySession(preferences: StudyPreferences = DEFAULT_PREFERENCES): ChatSession {
  const now = Date.now();
  return {
    id: generateId(),
    title: 'New Chat',
    messages: [],
    preferences: { ...preferences },
    createdAt: now,
    updatedAt: now,
  };
}

function buildChatTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  return cleaned.length > 44 ? `${cleaned.slice(0, 44)}…` : cleaned;
}

function loadInitialSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [createEmptySession()];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptySession()];
    }
    const valid = parsed
      .filter(
        (item): item is ChatSession =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as ChatSession).id === 'string' &&
          Array.isArray((item as ChatSession).messages)
      )
      .map((session) => ({
        ...session,
        messages: session.messages.filter(
          (m) => !(m.role === 'model' && !m.isError && m.text.trim().length === 0)
        ),
      }));
    return valid.length > 0 ? valid : [createEmptySession()];
  } catch {
    return [createEmptySession()];
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadInitialSessions());
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
      return saved || '';
    } catch {
      return '';
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isContextSheetOpen, setIsContextSheetOpen] = useState(false);

  const [inputText, setInputText] = useState('');
  const [streamingSessionId, setStreamingSessionId] = useState<string | null>(null);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const speechRecognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldAutoScrollRef = useRef(true);

  const speechSupported = useMemo(() => getSpeechRecognitionConstructor() !== null, []);

  // Ensure activeSessionId always resolves to an existing session
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  useEffect(() => {
    if (activeSession && activeSession.id !== activeSessionId) {
      setActiveSessionId(activeSession.id);
    }
  }, [activeSession, activeSessionId]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [isDark]);

  // Persist sessions & active ID
  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
      if (activeSession?.id) {
        localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, activeSession.id);
      }
    } catch {
      // Ignore quota errors
    }
  }, [sessions, activeSession?.id]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputText]);

  const scrollToBottom = useCallback((smooth = true) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    shouldAutoScrollRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && container.scrollHeight > container.clientHeight + 120);
  }, []);

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      scrollToBottom(false);
    }
  }, [activeSession?.messages, scrollToBottom]);

  const stopGenerating = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const updateSessionById = useCallback(
    (sessionId: string, updater: (prev: ChatSession) => ChatSession) => {
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updater(s) : s)));
    },
    []
  );

  const streamResponseForMessages = useCallback(
    async (
      sessionId: string,
      conversationMessages: ChatMessage[],
      preferences: StudyPreferences
    ) => {
      stopGenerating();

      const assistantMsgId = generateId();
      const placeholderMessage: ChatMessage = {
        id: assistantMsgId,
        role: 'model',
        text: '',
        createdAt: Date.now(),
      };

      updateSessionById(sessionId, (s) => ({
        ...s,
        messages: [...conversationMessages, placeholderMessage],
        updatedAt: Date.now(),
      }));

      setStreamingSessionId(sessionId);
      setStreamingMessageId(assistantMsgId);
      shouldAutoScrollRef.current = true;

      const controller = new AbortController();
      abortControllerRef.current = controller;
      let timedOut = false;
      const requestTimeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 40000);

      const appendChunk = (chunkText: string) => {
        updateSessionById(sessionId, (s) => ({
          ...s,
          updatedAt: Date.now(),
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, text: m.text + chunkText } : m
          ),
        }));
      };

      const setErrorOnMessage = (errorText: string) => {
        updateSessionById(sessionId, (s) => ({
          ...s,
          updatedAt: Date.now(),
          messages: s.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, text: errorText, isError: true } : m
          ),
        }));
      };

      try {
        const apiMessages = conversationMessages
          .filter((m) => !m.isError && m.text.trim().length > 0)
          .map((m) => ({ role: m.role, text: m.text }));

        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: apiMessages,
            preferences,
          }),
          signal: controller.signal,
        });

        const contentType = response.headers.get('content-type') || '';

        if (!response.ok) {
          let errMsg = `Request failed (${response.status}). Please try again.`;
          if (contentType.includes('application/json')) {
            const data = (await response.json()) as { error?: string };
            if (data?.error) errMsg = data.error;
          }
          setErrorOnMessage(errMsg);
          return;
        }

        if (!response.body) {
          setErrorOnMessage('Empty response stream from server. Please try again.');
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedAnyChunk = false;

        const processEvents = (rawBlocks: string[]): boolean => {
          for (const rawEvent of rawBlocks) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;

            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;

            try {
              const payload = JSON.parse(jsonStr) as {
                type?: string;
                text?: string;
                message?: string;
              };

              if (payload.type === 'chunk' && typeof payload.text === 'string') {
                receivedAnyChunk = true;
                appendChunk(payload.text);
              } else if (payload.type === 'error') {
                setErrorOnMessage(
                  payload.message || 'Unable to complete response. Please try again.'
                );
                return true;
              }
            } catch {
              // Ignore malformed partial JSON frame
            }
          }
          return false;
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer.trim().length > 0) {
              const stopped = processEvents(buffer.split(/\r?\n\r?\n/));
              if (stopped) return;
            }
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() ?? '';

          const stopped = processEvents(events);
          if (stopped) return;
        }

        if (!receivedAnyChunk && !controller.signal.aborted) {
          setErrorOnMessage('No response received from the AI. Please try again.');
        }
      } catch (err) {
        if (timedOut) {
          setErrorOnMessage('The request timed out. Please tap Retry to try again.');
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          // If aborted before any text streamed in, remove empty placeholder cleanly
          updateSessionById(sessionId, (s) => ({
            ...s,
            messages: s.messages.filter(
              (m) => !(m.id === assistantMsgId && m.text.trim().length === 0)
            ),
          }));
        } else {
          const message =
            err instanceof Error
              ? err.message
              : 'Network error while connecting to IAIO server.';
          setErrorOnMessage(message);
        }
      } finally {
        window.clearTimeout(requestTimeoutId);
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setStreamingSessionId(null);
        setStreamingMessageId(null);
      }
    },
    [stopGenerating, updateSessionById]
  );

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      if (!activeSession) return;
      if (streamingSessionId) return;

      const textToSend = (overridePrompt ?? inputText).trim();
      if (!textToSend) return;

      if (!overridePrompt) {
        setInputText('');
      }

      if (isListening && speechRecognitionRef.current) {
        speechRecognitionRef.current.stop();
        setIsListening(false);
      }

      const userMessage: ChatMessage = {
        id: generateId(),
        role: 'user',
        text: textToSend,
        createdAt: Date.now(),
      };

      const cleanHistory = activeSession.messages.filter((m) => !m.isError);
      const nextMessages = [...cleanHistory, userMessage];
      const shouldUpdateTitle =
        activeSession.messages.length === 0 || activeSession.title === 'New Chat';

      updateSessionById(activeSession.id, (s) => ({
        ...s,
        title: shouldUpdateTitle ? buildChatTitle(textToSend) : s.title,
        messages: nextMessages,
        updatedAt: Date.now(),
      }));

      await streamResponseForMessages(
        activeSession.id,
        nextMessages,
        activeSession.preferences
      );
    },
    [
      activeSession,
      inputText,
      isListening,
      streamingSessionId,
      streamResponseForMessages,
      updateSessionById,
    ]
  );

  const handleRetryOrRegenerate = useCallback(async () => {
    if (!activeSession || streamingSessionId) return;

    const msgs = [...activeSession.messages];
    // Remove trailing model/error message(s) back to the last user prompt
    while (msgs.length > 0 && msgs[msgs.length - 1].role === 'model') {
      msgs.pop();
    }
    if (msgs.length === 0) return;

    await streamResponseForMessages(activeSession.id, msgs, activeSession.preferences);
  }, [activeSession, streamingSessionId, streamResponseForMessages]);

  const handleNewChat = useCallback(() => {
    stopGenerating();
    // Reuse existing empty session if already on a blank chat
    if (activeSession && activeSession.messages.length === 0) {
      textareaRef.current?.focus();
      return;
    }
    const basePrefs = activeSession?.preferences ?? DEFAULT_PREFERENCES;
    const fresh = createEmptySession(basePrefs);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setInputText('');
    setIsContextSheetOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, [activeSession, stopGenerating]);

  const handleSelectSession = useCallback(
    (id: string) => {
      if (id === activeSession?.id) return;
      stopGenerating();
      setActiveSessionId(id);
      shouldAutoScrollRef.current = true;
    },
    [activeSession?.id, stopGenerating]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      if (id === streamingSessionId) {
        stopGenerating();
      }
      setSessions((prev) => {
        const remaining = prev.filter((s) => s.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptySession(activeSession?.preferences ?? DEFAULT_PREFERENCES);
          setActiveSessionId(fresh.id);
          return [fresh];
        }
        if (id === activeSession?.id) {
          setActiveSessionId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeSession?.id, activeSession?.preferences, stopGenerating, streamingSessionId]
  );

  const handleRenameSession = useCallback(
    (id: string, title: string) => {
      updateSessionById(id, (s) => ({ ...s, title }));
    },
    [updateSessionById]
  );

  const handlePreferencesChange = useCallback(
    (nextPrefs: StudyPreferences) => {
      if (!activeSession) return;
      updateSessionById(activeSession.id, (s) => ({
        ...s,
        preferences: nextPrefs,
      }));
    },
    [activeSession, updateSessionById]
  );

  const toggleVoiceInput = useCallback(() => {
    const SpeechRec = getSpeechRecognitionConstructor();
    if (!SpeechRec || !activeSession) return;

    if (isListening && speechRecognitionRef.current) {
      speechRecognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = activeSession.preferences.language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onresult = (event: SpeechRecognitionResultEvent) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };

      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      speechRecognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }, [activeSession, isListening]);

  const contextSummary = useMemo(() => {
    if (!activeSession) return 'General · Auto';
    const { grade, board, subject, language } = activeSession.preferences;
    const classPart = grade === 'general' ? 'All Levels' : `Class ${grade}`;
    const boardPart =
      grade !== 'general'
        ? board === 'up-board'
          ? 'UP Board'
          : board === 'cbse-ncert'
            ? 'CBSE'
            : ''
        : '';
    const subjObj = SUBJECT_OPTIONS.find((s) => s.value === subject);
    const subjPart = subject !== 'all' && subjObj ? subjObj.label : '';
    const langPart = language === 'hi' ? 'हिन्दी' : language === 'en' ? 'EN' : '';

    return [classPart, boardPart, subjPart, langPart].filter(Boolean).join(' · ');
  }, [activeSession]);

  const latestModelMsgId = useMemo(() => {
    if (!activeSession) return null;
    for (let i = activeSession.messages.length - 1; i >= 0; i--) {
      if (activeSession.messages[i].role === 'model' && !activeSession.messages[i].isError) {
        return activeSession.messages[i].id;
      }
    }
    return null;
  }, [activeSession]);

  const isCurrentlyStreaming = Boolean(streamingSessionId);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSession?.id ?? ''}
        isOpenMobile={isMobileSidebarOpen}
        isCollapsedDesktop={isDesktopSidebarCollapsed}
        isDark={isDark}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        onRenameSession={handleRenameSession}
        onToggleTheme={() => setIsDark((d) => !d)}
      />

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 min-w-0 h-full relative">
        {/* Compact Top Bar (56px, <=15% mobile height) */}
        <header className="h-14 px-3 sm:px-4 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-20">
          {/* Left: Sidebar trigger + Brand / Chat Title */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Open chat history"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setIsDesktopSidebarCollapsed((c) => !c)}
              className="hidden lg:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={isDesktopSidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
              title={isDesktopSidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
            >
              <PanelLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <IaiOLogo
                size={24}
                className={isDesktopSidebarCollapsed ? 'shrink-0' : 'lg:hidden shrink-0'}
              />
              <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                IAIO
              </span>
              {activeSession && activeSession.messages.length > 0 && (
                <>
                  <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
                  <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-[220px] md:max-w-[320px]">
                    {activeSession.title}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: Study Context Trigger + Mobile New Chat */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsContextSheetOpen((o) => !o)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap max-w-[190px] sm:max-w-none"
              aria-expanded={isContextSheetOpen}
              aria-label="Study class, board and language settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{contextSummary}</span>
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="min-h-[40px] min-w-[40px] px-2.5 sm:px-3 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Start new chat"
              title="New Chat"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </header>

        {/* Collapsible Study Context Panel / Bottom Sheet */}
        {isContextSheetOpen && activeSession && (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-4 z-10">
            <div className="max-w-3xl mx-auto space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Study Context · Class 1–12, UP Board & Language
                </div>
                <button
                  type="button"
                  onClick={() => setIsContextSheetOpen(false)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close study context settings"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <StudyContextBar
                preferences={activeSession.preferences}
                onChange={handlePreferencesChange}
                compact
              />
            </div>
          </div>
        )}

        {/* Chat Scroll Viewport */}
        <main
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto iaio-scroll relative"
        >
          {!activeSession || activeSession.messages.length === 0 ? (
            <WelcomeScreen
              preferences={activeSession?.preferences ?? DEFAULT_PREFERENCES}
              onPreferencesChange={handlePreferencesChange}
              onSelectPrompt={(prompt) => handleSend(prompt)}
            />
          ) : (
            <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
              {activeSession.messages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isStreaming={
                    streamingSessionId === activeSession.id && streamingMessageId === msg.id
                  }
                  isLatestModelMessage={msg.id === latestModelMsgId}
                  language={activeSession.preferences.language}
                  onRetry={msg.isError ? handleRetryOrRegenerate : undefined}
                  onRegenerate={
                    msg.id === latestModelMsgId ? handleRetryOrRegenerate : undefined
                  }
                />
              ))}
            </div>
          )}

          {/* Scroll to bottom helper */}
          {showScrollBottom && (
            <div className="sticky bottom-3 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  shouldAutoScrollRef.current = true;
                  scrollToBottom(true);
                }}
                className="pointer-events-auto min-h-[40px] min-w-[40px] p-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                aria-label="Scroll to latest message"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </main>

        {/* Bottom Chat Input Composer */}
        <footer className="shrink-0 bg-white dark:bg-slate-950 border-t border-slate-200/70 dark:border-slate-800/80 px-3 sm:px-4 pt-3 pb-safe">
          <div className="max-w-3xl mx-auto space-y-2">
            <div className="flex items-end gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 focus-within:border-blue-500 dark:focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/15 transition-all">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!isCurrentlyStreaming) {
                      void handleSend();
                    }
                  }
                }}
                placeholder={
                  activeSession?.preferences.language === 'hi'
                    ? 'IAIO से कोई भी प्रश्न पूछें (English या हिन्दी)...'
                    : 'Ask IAIO anything in English or हिन्दी...'
                }
                aria-label="Ask IAIO a question"
                className="flex-1 min-h-[36px] max-h-[160px] py-1.5 px-1 bg-transparent text-[15.5px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none iaio-scroll"
              />

              <div className="flex items-center gap-1.5 shrink-0">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={isCurrentlyStreaming}
                    className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isListening
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                    aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                    title={isListening ? 'Stop voice input' : 'Voice input'}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                )}

                {isCurrentlyStreaming ? (
                  <button
                    type="button"
                    onClick={stopGenerating}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Stop generating"
                    title="Stop generating"
                  >
                    <Square className="w-4 h-4 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={inputText.trim().length === 0}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white disabled:text-slate-400 dark:disabled:text-slate-500 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                    aria-label="Send message"
                    title="Send message"
                  >
                    <ArrowUp className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                IAIO – Created by SHIVANSHU
              </span>
              <span aria-hidden="true">·</span>
              <span>Indian AI Organisation</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
