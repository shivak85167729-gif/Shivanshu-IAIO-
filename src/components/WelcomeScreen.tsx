import React from 'react';
import { BookOpen, Calculator, Globe2, Sparkles } from 'lucide-react';
import type { StudyPreferences } from '../types/chat';
import { IaiOLogo } from './IaiOLogo';
import { StudyContextBar } from './StudyContextBar';

interface WelcomeScreenProps {
  preferences: StudyPreferences;
  onPreferencesChange: (next: StudyPreferences) => void;
  onSelectPrompt: (prompt: string) => void;
}

const STARTER_PROMPTS = [
  {
    icon: Calculator,
    kicker: 'Mathematics · Class 10 UP Board',
    title: 'Solve quadratic equation step by step',
    prompt:
      'Solve x² - 5x + 6 = 0 step by step using factorization and the quadratic formula, suitable for Class 10 UP Board exam.',
  },
  {
    icon: BookOpen,
    kicker: 'विज्ञान · कक्षा 10 यूपी बोर्ड',
    title: 'ओम का नियम (Ohm’s Law) हिन्दी में समझें',
    prompt:
      'ओम का नियम (Ohm’s Law) क्या है? इसका सूत्र, मात्रक और दैनिक उदाहरण सरल हिन्दी में समझाएँ।',
  },
  {
    icon: Globe2,
    kicker: 'History & General Knowledge',
    title: 'Revolt of 1857 — Causes & Leaders',
    prompt:
      'Explain the main causes, key leaders, and historical impact of the Revolt of 1857 in India in clear bullet points.',
  },
  {
    icon: Sparkles,
    kicker: 'About IAIO · Indian AI Organisation',
    title: 'Who created IAIO?',
    prompt: 'Who created you and what is the full form of IAIO?',
  },
];

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  preferences,
  onPreferencesChange,
  onSelectPrompt,
}) => {
  const isHindi = preferences.language === 'hi';

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-10 space-y-7">
      {/* Hero anchor */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center justify-center">
          <IaiOLogo size={48} className="shadow-sm" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
          {isHindi
            ? 'हिन्दी या English में कुछ भी पूछें'
            : 'Ask anything in English or हिन्दी'}
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
          {isHindi
            ? 'कक्षा 1 से 12 (UP Board व NCERT), गणित, विज्ञान, इतिहास, भूगोल और सामान्य ज्ञान के लिए सटीक उत्तर।'
            : 'Intelligent answers for Class 1–12 (UP Board & NCERT), Mathematics, Science, English, Hindi, History, Geography, and General Knowledge.'}
        </p>
      </div>

      {/* Interactive Study Preferences */}
      <section
        aria-label="Study context settings"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {isHindi ? 'भाषा, कक्षा और विषय चुनें' : 'Choose Language, Class & Subject'}
          </span>
          <span>
            {preferences.grade === 'general' ? 'All Levels' : `Class ${preferences.grade}`}
            {' · '}
            {preferences.board === 'up-board'
              ? 'UP Board'
              : preferences.board === 'cbse-ncert'
                ? 'CBSE / NCERT'
                : 'General'}
          </span>
        </div>
        <StudyContextBar preferences={preferences} onChange={onPreferencesChange} />
      </section>

      {/* Starter Prompt Cards */}
      <section aria-label="Suggested questions" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {STARTER_PROMPTS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onSelectPrompt(item.prompt)}
              className="group text-left p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:border-blue-400 dark:hover:border-blue-500/70 hover:bg-slate-50/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer flex items-start gap-3 min-h-[76px]"
            >
              <div className="mt-0.5 p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 shrink-0 group-hover:bg-blue-50 dark:group-hover:bg-blue-950/60 transition-colors">
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {item.kicker}
                </div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {item.title}
                </div>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
};
