import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_LESSONS, ALL_VOCABULARY } from '../data/curriculum';
import type { CatalogLessonRecord, LessonProgressRecord, StudentProfile } from '../types/lingua';
import {
  computeDashboardStats,
  computeEffectiveCefrLevel,
  generateTutorRecommendation,
  getDailyNewWords,
  isLessonUnlocked,
  mergeCurriculumLessons,
} from './progressionEngine';

const sampleProfile: StudentProfile = {
  uid: 'learner_1',
  fullName: 'Amina Hassan',
  email: 'amina@example.com',
  targetLanguage: 'english',
  goals: ['Daily Conversation & Fluency'],
  englishLevel: 'A1',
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
    lessonId: 'owner_eng_b1_1',
    language: 'english',
    cefrLevel: 'B1',
    stageOrder: 1,
    durationMinutes: 16,
    proOnly: true,
    title: 'Everyday Work Discussions',
    subtitle: 'Describing tasks, meetings, and clear solutions',
    grammarTopic: 'Present Perfect',
    grammarSummary: 'Use Present Perfect to connect past work to the present.',
    exampleSentence: 'I have finished the daily report and sent the email.',
    somaliTranslation: 'Waxaan dhammeeyay warbixinta maalinlaha ah waxaana diray iimaylka.',
    active: true,
    updatedAtIso: '2026-01-01T00:00:00.000Z',
  },
];

const mergedTestLessons = mergeCurriculumLessons(ALL_LESSONS, ownerCatalogSample);

function makeDoneRecord(lessonId: string, cefrLevel: 'A1' | 'A2' | 'B1', score: number): LessonProgressRecord {
  return {
    lessonId,
    language: 'english',
    cefrLevel,
    completed: true,
    quizScore: score,
    writingScore: score,
    writingSubmission: '',
    aiFeedback: '',
    offlineSaved: true,
    updatedAtIso: new Date().toISOString(),
  };
}

test('mergeCurriculumLessons converts and integrates Owner catalog lessons cleanly', () => {
  const added = mergedTestLessons.find((l) => l.id === 'owner_eng_b1_1');
  assert.ok(added);
  assert.equal(added.cefrLevel, 'B1');
  assert.equal(added.proOnly, true);
  assert.equal(added.title, 'Everyday Work Discussions');
});

test('isLessonUnlocked enforces sequential stage locking until passing score (>= 70)', () => {
  const engA1First = mergedTestLessons.find((l) => l.id === 'eng_a1_1')!;
  const engA1Second = mergedTestLessons.find((l) => l.id === 'eng_a1_2')!;

  assert.equal(isLessonUnlocked(engA1First, mergedTestLessons, {}, 'A1'), true);
  assert.equal(isLessonUnlocked(engA1Second, mergedTestLessons, {}, 'A1'), false);

  const failingProgress: Record<string, LessonProgressRecord> = {
    eng_a1_1: makeDoneRecord('eng_a1_1', 'A1', 60),
  };
  assert.equal(isLessonUnlocked(engA1Second, mergedTestLessons, failingProgress, 'A1'), false);

  const passingProgress: Record<string, LessonProgressRecord> = {
    eng_a1_1: makeDoneRecord('eng_a1_1', 'A1', 85),
  };
  assert.equal(isLessonUnlocked(engA1Second, mergedTestLessons, passingProgress, 'A1'), true);
});

test('computeEffectiveCefrLevel advances when all lessons in current level pass', () => {
  const allA1 = mergedTestLessons.filter((l) => l.cefrLevel === 'A1');
  const passingA1: Record<string, LessonProgressRecord> = {};
  for (const lesson of allA1) {
    passingA1[lesson.id] = makeDoneRecord(lesson.id, 'A1', 90);
  }
  assert.equal(computeEffectiveCefrLevel('A1', mergedTestLessons, passingA1, 'english'), 'A2');
});

test('generateTutorRecommendation skips completed lessons and picks next stage cleanly', () => {
  const progress: Record<string, LessonProgressRecord> = {
    eng_a1_1: makeDoneRecord('eng_a1_1', 'A1', 90),
  };
  const rec = generateTutorRecommendation(sampleProfile, mergedTestLessons, progress, {}, []);
  assert.equal(rec.nextLesson?.id, 'eng_a1_2');

  const stats = computeDashboardStats(mergedTestLessons, progress, {});
  assert.equal(stats.completedLessonsCount, 1);
  assert.equal(stats.vocabularyLearnedCount, 10);
  assert.equal(stats.averageTestScore, 90);
  assert.equal(stats.offlineSavedCount, 1);
});

test('getDailyNewWords returns unique daily words and rotates cleanly across days', () => {
  const dayOne = getDailyNewWords(ALL_VOCABULARY, 4, new Date('2026-12-17T10:00:00Z'));
  const dayTwo = getDailyNewWords(ALL_VOCABULARY, 4, new Date('2026-12-18T10:00:00Z'));
  assert.equal(dayOne.length, 4);
  assert.equal(dayTwo.length, 4);
  assert.notDeepEqual(
    dayOne.map((w) => w.word),
    dayTwo.map((w) => w.word)
  );
  assert.equal(new Set(dayOne.map((w) => w.word.toLowerCase())).size, 4);
});
