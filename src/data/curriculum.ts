import type { ConversationScenarioId, LessonModule, VocabItem } from '../types/lingua';
import { ENGLISH_LESSONS } from './englishCurriculum';

export const ALL_LESSONS: LessonModule[] = [...ENGLISH_LESSONS];

export const ALL_VOCABULARY: VocabItem[] = ALL_LESSONS.flatMap((lesson) => lesson.vocabulary);

export interface ScenarioMetadata {
  id: ConversationScenarioId;
  title: string;
  description: string;
  starterEnglish: string;
}

export const CONVERSATION_SCENARIOS: ScenarioMetadata[] = [
  {
    id: 'everyday',
    title: 'Everyday Dialogue',
    description: 'Natural daily conversations, coffee chats, family, shopping, and polite phrasing.',
    starterEnglish: 'Good morning! How is your week going so far?',
  },
  {
    id: 'university',
    title: 'Work, Study & Career',
    description: 'Discussing projects, teamwork, daily schedules, learning goals, and helpful communication.',
    starterEnglish: 'Hi! What project, skill, or daily goal are you working on this week?',
  },
  {
    id: 'job_interview',
    title: 'Job & Business Interview',
    description: 'Clear interview answers, describing your experience, and confident professional speaking.',
    starterEnglish: 'Welcome! Tell me briefly about a skill or achievement you are proud of.',
  },
  {
    id: 'academic_debate',
    title: 'Ideas & Critical Discussion',
    description: 'Sharing clear opinions, giving reasons, and respectful real-world discussions.',
    starterEnglish: 'How is technology changing how people learn new languages today? What is your view?',
  },
  {
    id: 'travel',
    title: 'Travel & Global Culture',
    description: 'Navigating airports, hotels, directions, restaurants, and welcoming conversations abroad.',
    starterEnglish: 'Welcome! Where are you traveling today and what places would you like to visit?',
  },
];
