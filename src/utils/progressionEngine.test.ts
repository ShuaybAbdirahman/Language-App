import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS } from '../data/curriculum';
import type { CatalogLessonRecord, LessonProgressRecord, StudentProfile } from '../types/lingua';
import {
  computeDashboardStats,
  computeEffectiveCefrLevel,
  generateTutorRecommendation,
  isLessonUnlocked,
  mergeCurriculumLessons,
} from './progressionEngine';

const sampleProfile: StudentProfile = {
  uid: 'learner_1',
  fullName: 'Amina Hassan',
  email: 'amina@example.com',
  targetLanguage: 'english',
  explanationLanguage: 'somali',
  goals: ['Daily Conversation & Fluency'],
  englishLevel: 'A1',
  arabicLevel: 'A1',
  streakDays: 3,
  totalStudyMinutes: 90,
  lessonsCompletedCount: 0,
  vocabularyLearnedCount: 0,
  averageTestScore: 0,
  weeklyMinutes: [10, 15, 20, 15, 10, 10, 10],
  placementCompleted: true,
  theme: 'dark',
  subscriptionTier: 'free',
  subscriptionPlan: 'free',
  subscriptionStatus: 'active',
  xpPoints: 100,
  badges: [],
  blockedUserIds: [],
};

const ownerCatalogSample: CatalogLessonRecord[] = [
  {
    lessonId: 'owner_eng_a2_1',
    language: 'english',
    cefrLevel: 'A2',
    stageOrder: 2,
    durationMinutes: 16,
    proOnly: true,
    title: 'Everyday Past Stories',
    subtitle: 'Describing yesterday at work, home, and travel',
    grammarTopic: 'Past Simple',
    grammarSummary: 'Use Past Simple to narrate completed actions.',
    somaliExplanation: 'Past Simple waxaa loo isticmaalaa wax dhacay oo dhammaaday.',
    exampleSentence: 'I visited my family and practiced English.',
    somaliTranslation: 'Waxaan booqday qoyskayga waxaana ku celceliyay Ingiriisiga.',
    active: true,
    updatedAtIso: '2026-01-01T00:00:00.000Z',
  },
];

const mergedTestLessons = mergeCurriculumLessons(ALL_LESSONS, ownerCatalogSample);

test('mergeCurriculumLessons converts and integrates Owner catalog lessons cleanly', () => {
  const added = mergedTestLessons.find((l) => l.id === 'owner_eng_a2_1');
  assert.ok(added);
  assert.equal(added.cefrLevel, 'A2');
  assert.equal(added.proOnly, true);
  assert.equal(added.title, 'Everyday Past Stories');
});

test('isLessonUnlocked enforces sequential stage locking until passing score (>= 70)', () => {
  const engA1 = mergedTestLessons.find((l) => l.id === 'eng_a1_1')!;
  const engA2 = mergedTestLessons.find((l) => l.id === 'owner_eng_a2_1')!;

  assert.equal(isLessonUnlocked(engA1, mergedTestLessons, {}, 'A1'), true);
  assert.equal(isLessonUnlocked(engA2, mergedTestLessons, {}, 'A1'), false);

  const failingProgress: Record<string, LessonProgressRecord> = {
    eng_a1_1: {
      lessonId: 'eng_a1_1',
      language: 'english',
      cefrLevel: 'A1',
      completed: true,
      quizScore: 60,
      writingScore: 70,
      writingSubmission: 'test',
      aiFeedback: '',
      offlineSaved: false,
      updatedAtIso: new Date().toISOString(),
    },
  };
  assert.equal(isLessonUnlocked(engA2, mergedTestLessons, failingProgress, 'A1'), false);

  const passingProgress: Record<string, LessonProgressRecord> = {
    eng_a1_1: {
      ...failingProgress.eng_a1_1,
      quizScore: 85,
    },
  };
  assert.equal(isLessonUnlocked(engA2, mergedTestLessons, passingProgress, 'A1'), true);
});

test('computeEffectiveCefrLevel advances when all lessons in current level pass', () => {
  const passingA1: Record<string, LessonProgressRecord> = {
    eng_a1_1: {
      lessonId: 'eng_a1_1',
      language: 'english',
      cefrLevel: 'A1',
      completed: true,
      quizScore: 90,
      writingScore: 80,
      writingSubmission: '',
      aiFeedback: '',
      offlineSaved: true,
      updatedAtIso: new Date().toISOString(),
    },
  };
  assert.equal(computeEffectiveCefrLevel('A1', mergedTestLessons, passingA1, 'english'), 'A2');
});

test('generateTutorRecommendation skips completed lessons and picks next Owner-added stage', () => {
  const progress: Record<string, LessonProgressRecord> = {
    eng_a1_1: {
      lessonId: 'eng_a1_1',
      language: 'english',
      cefrLevel: 'A1',
      completed: true,
      quizScore: 90,
      writingScore: 80,
      writingSubmission: '',
      aiFeedback: '',
      offlineSaved: true,
      updatedAtIso: new Date().toISOString(),
    },
  };
  const rec = generateTutorRecommendation(sampleProfile, mergedTestLessons, progress, {}, []);
  assert.equal(rec.nextLesson?.id, 'owner_eng_a2_1');

  const stats = computeDashboardStats(mergedTestLessons, progress, {});
  assert.equal(stats.completedLessonsCount, 1);
  assert.equal(stats.vocabularyLearnedCount, 10);
  assert.equal(stats.averageTestScore, 90);
  assert.equal(stats.offlineSavedCount, 1);
});
