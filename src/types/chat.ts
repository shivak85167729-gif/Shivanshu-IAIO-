export type LanguageMode = 'auto' | 'en' | 'hi';

export type BoardMode = 'up-board' | 'cbse-ncert' | 'general';

export type SubjectMode =
  | 'all'
  | 'mathematics'
  | 'science'
  | 'english'
  | 'hindi'
  | 'history'
  | 'geography'
  | 'gk';

export interface StudyPreferences {
  language: LanguageMode;
  grade: string; // 'general' | '1' .. '12'
  board: BoardMode;
  subject: SubjectMode;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  isError?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  preferences: StudyPreferences;
  createdAt: number;
  updatedAt: number;
}
