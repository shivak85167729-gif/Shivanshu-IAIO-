import React from 'react';
import type { BoardMode, LanguageMode, StudyPreferences, SubjectMode } from '../types/chat';

export const SUBJECT_OPTIONS: Array<{ value: SubjectMode; label: string; hiLabel: string }> = [
  { value: 'all', label: 'All Subjects', hiLabel: 'सभी विषय' },
  { value: 'mathematics', label: 'Mathematics', hiLabel: 'गणित' },
  { value: 'science', label: 'Science', hiLabel: 'विज्ञान' },
  { value: 'english', label: 'English', hiLabel: 'अंग्रेज़ी' },
  { value: 'hindi', label: 'Hindi', hiLabel: 'हिन्दी' },
  { value: 'history', label: 'History', hiLabel: 'इतिहास' },
  { value: 'geography', label: 'Geography', hiLabel: 'भूगोल' },
  { value: 'gk', label: 'General Knowledge', hiLabel: 'सामान्य ज्ञान' },
];

export const CLASS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'general', label: 'General (All Levels)' },
  ...Array.from({ length: 12 }, (_, idx) => {
    const num = String(idx + 1);
    return { value: num, label: `Class ${num}` };
  }),
];

interface StudyContextBarProps {
  preferences: StudyPreferences;
  onChange: (next: StudyPreferences) => void;
  compact?: boolean;
}

export const StudyContextBar: React.FC<StudyContextBarProps> = ({
  preferences,
  onChange,
  compact = false,
}) => {
  const setLanguage = (language: LanguageMode) => onChange({ ...preferences, language });
  const setGrade = (grade: string) => onChange({ ...preferences, grade });
  const setBoard = (board: BoardMode) => onChange({ ...preferences, board });
  const setSubject = (subject: SubjectMode) => onChange({ ...preferences, subject });

  return (
    <div className={compact ? 'space-y-4' : 'space-y-3'}>
      {/* Row 1: Language + Class + Board */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Language segmented control */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80"
          role="group"
          aria-label="Response language"
        >
          {(
            [
              { id: 'auto', label: 'Auto' },
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिन्दी' },
            ] as const
          ).map((item) => {
            const active = preferences.language === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLanguage(item.id)}
                className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Class 1-12 selector */}
        <label className="inline-flex items-center gap-1.5">
          <span className="sr-only">Class level</span>
          <select
            value={preferences.grade}
            onChange={(e) => setGrade(e.target.value)}
            aria-label="Select class"
            className="min-h-[42px] px-3 py-1.5 text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
          >
            {CLASS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Board selector */}
        <label className="inline-flex items-center gap-1.5">
          <span className="sr-only">Education board</span>
          <select
            value={preferences.board}
            onChange={(e) => setBoard(e.target.value as BoardMode)}
            aria-label="Select curriculum board"
            className="min-h-[42px] px-3 py-1.5 text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 cursor-pointer"
          >
            <option value="up-board">UP Board</option>
            <option value="cbse-ncert">CBSE / NCERT</option>
            <option value="general">General</option>
          </select>
        </label>
      </div>

      {/* Row 2: Subject selector */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Subject focus"
      >
        {SUBJECT_OPTIONS.map((subj) => {
          const active = preferences.subject === subj.value;
          const displayLabel = preferences.language === 'hi' ? subj.hiLabel : subj.label;
          return (
            <button
              key={subj.value}
              type="button"
              onClick={() => setSubject(subj.value)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {displayLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
};
