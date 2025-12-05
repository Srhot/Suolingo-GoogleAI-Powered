
export type LanguageCode = 'tr' | 'en';
export type Gender = 'female' | 'male';
export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type ViewMode = 
  | 'home'
  | 'translation' 
  | 'conversation' 
  | 'grammar_correction' 
  | 'word_of_day' 
  | 'flashcard' 
  | 'quiz' 
  | 'quiz_past_tenses'
  | 'quiz_present_tenses'
  | 'quiz_future_tenses'
  | 'quiz_prepositions'
  | 'ielts_prep'
  | 'ielts_reading'
  | 'ielts_listening'
  | 'ielts_speaking'
  | 'ielts_writing'
  | 'roleplay_restaurant'
  | 'roleplay_interview'
  | 'roleplay_shopping'
  | 'roleplay_doctor'
  | 'roleplay_hotel'
  | 'roleplay_airport';

export interface LanguageConfig {
  code: LanguageCode;
  label: string;
  placeholder: string;
}

export enum AppStatus {
  IDLE = 'IDLE',
  TRANSLATING = 'TRANSLATING',
  RECORDING = 'RECORDING',
  SPEAKING = 'SPEAKING',
  GENERATING_AVATAR = 'GENERATING_AVATAR',
  LOADING_WOTD = 'LOADING_WOTD',
  LOADING_FLASHCARDS = 'LOADING_FLASHCARDS',
  GENERATING_TEST = 'GENERATING_TEST',
  GENERATING_SCENE = 'GENERATING_SCENE',
}

export interface Message {
  role: 'user' | 'model';
  text: string;
}

export interface WordOfTheDayData {
  word: string;
  pronunciation: string;
  type: string;
  englishDefinition: string;
  turkishDefinition: string;
  exampleSentences: string[];
  exampleTranslations: string[];
}

export interface GrammarChallenge {
  incorrectSentence: string;
  hint: string;
  topic: string;
}

export interface GrammarChallengeResult {
  isCorrect: boolean;
  correctSentence: string;
  explanation: string;
  userFeedback: string;
}

export interface GrammarAnalysisResult {
  original: string;
  corrected: string;
  isCorrect: boolean;
  explanation: string;
  errors: string[];
}

export interface Flashcard {
  id: string;
  word: string;
  pronunciation: string;
  synonyms: string[];
  turkishDefinition: string;
  contextSentence: string;
  type: string; // noun, verb, etc.
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface GeneratedTest {
  id: string;
  type: 'quiz' | 'reading' | 'listening' | 'writing' | 'speaking';
  title: string;
  content?: string; // Passage for reading, Prompt for writing/speaking, Script for listening
  questions?: QuizQuestion[]; // For quiz, reading, listening
}