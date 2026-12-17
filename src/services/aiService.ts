import type {
  CefrLevel,
  ConversationScenarioId,
  TargetLanguage,
} from '../types/lingua';
import { getAuthIdToken } from './firebase';

export interface AiConversationResponse {
  reply: string;
  grammarCorrection: string;
  naturalExpression: string;
  vocabRecommendations: string[];
  pronunciationFeedback: string;
  fluencyScore: number;
  conversationScore: number;
  quota?: { usedToday: number; limit: number };
}

export interface AiTutorGradeResponse {
  score: number;
  feedback: string;
  correctedVersion: string;
  nextFocus: string;
}

export interface AiTutorExerciseResponse {
  title: string;
  keyPattern: string;
  practiceTip: string;
  question: string;
  options: string[];
  correctIndex: number;
  answerNote: string;
}

export interface AiDebateResponse {
  counterArgument: string;
  persuasionScore: number;
  strongestPoint: string;
  rhetoricTip: string;
}

export interface AiReadingCoachResponse {
  comprehensionScore: number;
  coachFeedback: string;
  keyTerms: string[];
}

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAuthIdToken();
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}

export async function sendConversationTurn(params: {
  language?: TargetLanguage;
  scenario: ConversationScenarioId;
  cefrLevel: CefrLevel;
  studentName: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  userMessage: string;
  voiceMode?: boolean;
}): Promise<AiConversationResponse> {
  const res = await fetch('/api/ai/conversation', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...params, language: 'english' }),
  });
  const data = (await res.json()) as AiConversationResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to reach AI conversation partner.');
  }
  return data;
}

export async function gradeWritingWithAi(params: {
  language?: TargetLanguage;
  cefrLevel: CefrLevel;
  lessonTitle: string;
  promptText: string;
  submission: string;
  taughtWords: string[];
}): Promise<AiTutorGradeResponse> {
  const res = await fetch('/api/ai/tutor-grade', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...params, language: 'english' }),
  });
  const data = (await res.json()) as AiTutorGradeResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to grade submission.');
  }
  return data;
}

export async function generatePersonalizedDrill(params: {
  language?: TargetLanguage;
  cefrLevel: CefrLevel;
  weakArea: string;
  masteredWords: string[];
  goal: string;
}): Promise<AiTutorExerciseResponse> {
  const res = await fetch('/api/ai/tutor-exercise', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...params, language: 'english' }),
  });
  const data = (await res.json()) as AiTutorExerciseResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate personalized drill.');
  }
  return data;
}

export async function submitDebateArgument(params: {
  language?: TargetLanguage;
  topic: string;
  argument: string;
  cefrLevel: CefrLevel;
}): Promise<AiDebateResponse> {
  const res = await fetch('/api/ai/debate', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...params, language: 'english' }),
  });
  const data = (await res.json()) as AiDebateResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to reach Debate Coach.');
  }
  return data;
}

export async function evaluateReadingSummary(params: {
  language?: TargetLanguage;
  passage: string;
  summaryAttempt: string;
}): Promise<AiReadingCoachResponse> {
  const res = await fetch('/api/ai/reading-coach', {
    method: 'POST',
    headers: await authHeaders(),
    body: JSON.stringify({ ...params, language: 'english' }),
  });
  const data = (await res.json()) as AiReadingCoachResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to evaluate reading summary.');
  }
  return data;
}
