import type {
  AiTutorRecommendation,
  AssessmentReport,
  CatalogLessonRecord,
  CefrLevel,
  LessonModule,
  LessonProgressRecord,
  QuizQuestion,
  StudentProfile,
  TargetLanguage,
  VocabItem,
  VocabProgressRecord,
} from '../types/lingua';
import { CEFR_ORDER } from './assessmentEngine';

export const PASSING_SCORE = 70;

export function getLessonsForLanguage(lessons: LessonModule[], _language: TargetLanguage = 'english'): LessonModule[] {
  return lessons
    .filter((l) => l.language === 'english')
    .sort((a, b) => {
      const levelDiff = CEFR_ORDER.indexOf(a.cefrLevel) - CEFR_ORDER.indexOf(b.cefrLevel);
      if (levelDiff !== 0) return levelDiff;
      return a.stageOrder - b.stageOrder;
    });
}

export function cefrToTrack(level: CefrLevel): 'beginner' | 'intermediate' | 'advanced' {
  if (level === 'A1' || level === 'A2') return 'beginner';
  if (level === 'B1' || level === 'B2') return 'intermediate';
  return 'advanced';
}

export function getDailyNewWords(
  allWords: VocabItem[],
  count = 4,
  date: Date = new Date()
): VocabItem[] {
  if (allWords.length === 0 || count <= 0) return [];
  const utcDayNumber = Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000
  );
  const startIdx = (utcDayNumber * count) % allWords.length;
  const picked: VocabItem[] = [];
  const seenWords = new Set<string>();
  for (let i = 0; i < allWords.length && picked.length < count; i += 1) {
    const item = allWords[(startIdx + i) % allWords.length];
    const normalized = item.word.trim().toLowerCase();
    if (!seenWords.has(normalized)) {
      seenWords.add(normalized);
      picked.push(item);
    }
  }
  return picked;
}

export function catalogRecordToLessonModule(
  record: CatalogLessonRecord,
  fallbackStage = 2
): LessonModule {
  const stageOrder = Math.max(1, Math.round(record.stageOrder ?? fallbackStage));
  const durationMinutes = Math.max(5, Math.min(90, Math.round(record.durationMinutes ?? 15)));
  const proOnly =
    typeof record.proOnly === 'boolean' ? record.proOnly : record.cefrLevel !== 'A1';

  const vocabItems: VocabItem[] =
    record.vocabularyItems && record.vocabularyItems.length > 0
      ? record.vocabularyItems.map((v, idx) => ({
          id: `${record.lessonId}_v_${idx + 1}`,
          language: 'english',
          cefrLevel: record.cefrLevel,
          lessonId: record.lessonId,
          word: v.word,
          partOfSpeech: v.partOfSpeech || 'word',
          phonetic: v.phonetic || v.word,
          somaliMeaning: v.somaliMeaning,
          exampleSentence: v.exampleSentence || record.exampleSentence || v.word,
          audioText: `${v.word}. ${v.exampleSentence || record.exampleSentence || v.word}`,
        }))
      : [
          {
            id: `${record.lessonId}_v_1`,
            language: 'english',
            cefrLevel: record.cefrLevel,
            lessonId: record.lessonId,
            word: record.grammarTopic,
            partOfSpeech: 'concept',
            phonetic: record.cefrLevel,
            somaliMeaning: record.title,
            exampleSentence:
              record.exampleSentence || 'Practice this key pattern in your everyday speaking.',
            audioText: record.exampleSentence || record.grammarTopic || record.title,
          },
        ];

  const defaultQuestion: QuizQuestion = {
    id: `${record.lessonId}_q1`,
    question: `Which summary accurately describes "${record.grammarTopic}"?`,
    options: [
      record.grammarSummary.slice(0, 110) || record.title,
      'A rule only used for numbers and dates',
      'Never used in real-life conversation',
      'An outdated spelling pattern',
    ],
    correctIndex: 0,
  };

  const examQuestions =
    record.quizQuestions && record.quizQuestions.length > 0
      ? record.quizQuestions
      : [defaultQuestion];

  const readingPassage =
    record.exampleSentence?.trim() ||
    record.grammarSummary ||
    record.subtitle;

  return {
    id: record.lessonId,
    language: 'english',
    cefrLevel: record.cefrLevel,
    stageOrder,
    proOnly,
    title: record.title,
    subtitle: record.subtitle,
    durationMinutes,
    grammarTopic: record.grammarTopic,
    grammarSummary: record.grammarSummary,
    grammarFormula: `${record.grammarTopic} · Level ${record.cefrLevel}`,
    grammarExamples: [
      {
        target: record.exampleSentence || 'Practice this pattern in daily life.',
        somali: record.somaliTranslation || record.title,
      },
    ],
    vocabulary: vocabItems,
    verbTitle: 'Core Pattern & Everyday Forms',
    verbEntries: vocabItems.slice(0, 4).map((v) => ({
      baseForm: v.word,
      pastForm: v.partOfSpeech,
      participleForm: v.phonetic,
      somaliMeaning: v.somaliMeaning,
    })),
    readingTitle: `${record.title} | Practice Reading`,
    readingPassage,
    readingQuestion: examQuestions[0],
    listeningPromptTitle: `${record.title} | Listening Practice`,
    listeningAudioScript: readingPassage,
    listeningQuestion: examQuestions[0],
    writingPrompt: `Write 2 to 3 original sentences applying "${record.grammarTopic}" in daily life.`,
    writingRubricHint: record.grammarSummary || record.subtitle,
    speakingChallengePrompt: record.exampleSentence || record.title,
    speakingSampleAnswer: record.exampleSentence || record.title,
    examQuestions,
  };
}

export function mergeCurriculumLessons(
  baseLessons: LessonModule[],
  catalogLessons: CatalogLessonRecord[]
): LessonModule[] {
  const byId = new Map<string, LessonModule>();
  for (const lesson of baseLessons) {
    if (lesson.language === 'english') {
      byId.set(lesson.id, lesson);
    }
  }
  const activeCatalog = catalogLessons.filter((item) => item.active && item.language === 'english');
  activeCatalog.forEach((record, index) => {
    const converted = catalogRecordToLessonModule(record, baseLessons.length + index + 1);
    byId.set(converted.id, converted);
  });

  return Array.from(byId.values()).sort((a, b) => {
    const levelDiff = CEFR_ORDER.indexOf(a.cefrLevel) - CEFR_ORDER.indexOf(b.cefrLevel);
    if (levelDiff !== 0) return levelDiff;
    return a.stageOrder - b.stageOrder;
  });
}

export function isLessonUnlocked(
  lesson: LessonModule,
  allLessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  placedLevel: CefrLevel
): boolean {
  const langLessons = getLessonsForLanguage(allLessons, 'english');
  const idx = langLessons.findIndex((l) => l.id === lesson.id);
  if (idx <= 0) return true;

  const placedIdx = CEFR_ORDER.indexOf(placedLevel);
  const lessonCefrIdx = CEFR_ORDER.indexOf(lesson.cefrLevel);

  if (lessonCefrIdx < placedIdx) return true;
  if (lessonCefrIdx === placedIdx) {
    const firstOfPlacedLevel = langLessons.find((l) => l.cefrLevel === placedLevel);
    if (firstOfPlacedLevel && firstOfPlacedLevel.id === lesson.id) return true;
  }

  const prevLesson = langLessons[idx - 1];
  if (!prevLesson) return true;
  const prevProg = progressMap[prevLesson.id];
  return Boolean(prevProg && prevProg.completed && prevProg.quizScore >= PASSING_SCORE);
}

export function computeEffectiveCefrLevel(
  placedLevel: CefrLevel,
  lessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  _language: TargetLanguage = 'english'
): CefrLevel {
  const langLessons = getLessonsForLanguage(lessons, 'english');
  let maxIndex = CEFR_ORDER.indexOf(placedLevel);

  for (const level of CEFR_ORDER) {
    const levelLessons = langLessons.filter((l) => l.cefrLevel === level);
    if (levelLessons.length === 0) continue;
    const allPassed = levelLessons.every((l) => {
      const p = progressMap[l.id];
      return Boolean(p && p.completed && p.quizScore >= PASSING_SCORE);
    });
    if (allPassed) {
      const nextIdx = Math.min(CEFR_ORDER.length - 1, CEFR_ORDER.indexOf(level) + 1);
      if (nextIdx > maxIndex) maxIndex = nextIdx;
    }
  }

  return CEFR_ORDER[maxIndex];
}

export function computeDashboardStats(
  lessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  vocabMap: Record<string, VocabProgressRecord>
): {
  completedLessonsCount: number;
  vocabularyLearnedCount: number;
  averageTestScore: number;
  offlineSavedCount: number;
} {
  const completedRecords = Object.values(progressMap).filter((p) => p.completed);
  const completedLessonIds = new Set(completedRecords.map((p) => p.lessonId));

  const learnedWordIds = new Set<string>();
  for (const lesson of lessons) {
    if (completedLessonIds.has(lesson.id)) {
      for (const word of lesson.vocabulary) {
        learnedWordIds.add(word.id);
      }
    }
  }
  for (const vp of Object.values(vocabMap)) {
    if (vp.mastery >= 50 || vp.reviewCount > 0) {
      learnedWordIds.add(vp.wordId);
    }
  }

  const scored = completedRecords.filter((p) => p.quizScore > 0);
  const averageTestScore =
    scored.length > 0
      ? Math.round(scored.reduce((sum, p) => sum + p.quizScore, 0) / scored.length)
      : 0;

  const offlineSavedCount = Object.values(progressMap).filter((p) => p.offlineSaved).length;

  return {
    completedLessonsCount: completedRecords.length,
    vocabularyLearnedCount: learnedWordIds.size,
    averageTestScore,
    offlineSavedCount,
  };
}

export function generateTutorRecommendation(
  profile: StudentProfile,
  lessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  vocabMap: Record<string, VocabProgressRecord>,
  assessments: AssessmentReport[]
): AiTutorRecommendation {
  const placedLevel = profile.englishLevel;
  const langLessons = getLessonsForLanguage(lessons, 'english');

  const nextLesson =
    langLessons.find((l) => {
      const prog = progressMap[l.id];
      const unlocked = isLessonUnlocked(l, lessons, progressMap, placedLevel);
      return unlocked && !(prog && prog.completed);
    }) ??
    langLessons[langLessons.length - 1] ??
    null;

  const latestAssessment = [...assessments]
    .filter((a) => a.language === 'english')
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))[0];

  let weakestSkill = 'Grammar & Everyday Speaking';
  if (latestAssessment && latestAssessment.weakAreas.length > 0) {
    weakestSkill = latestAssessment.weakAreas[0];
  } else {
    const langProgress = Object.values(progressMap).filter((p) => p.language === 'english' && p.completed);
    if (langProgress.length > 0) {
      const avgQuiz = langProgress.reduce((s, p) => s + p.quizScore, 0) / langProgress.length;
      const avgWrite =
        langProgress.reduce((s, p) => s + (p.writingScore > 0 ? p.writingScore : p.quizScore), 0) /
        langProgress.length;
      weakestSkill = avgWrite < avgQuiz ? 'Writing Practice' : 'Listening & Speaking';
    }
  }

  const totalLangVocab = langLessons.flatMap((l) => l.vocabulary);
  const unlearnedVocabCount = totalLangVocab.filter((v) => {
    const vp = vocabMap[v.id];
    const lp = progressMap[v.lessonId];
    return !(lp?.completed) && !(vp && vp.mastery >= 70);
  }).length;

  const nextCompleted = nextLesson ? Boolean(progressMap[nextLesson.id]?.completed) : false;

  const headline =
    nextLesson && !nextCompleted
      ? `Next Stage: ${nextLesson.cefrLevel} · ${nextLesson.title}`
      : 'Ready for Your Next Owner Stage';

  const guidance =
    nextLesson && !nextCompleted
      ? `Focus on ${weakestSkill}. Complete "${nextLesson.title}" and pass its quiz (70%+) to build lasting English fluency.`
      : 'Great progress on all published stages! Practice live 1-on-1 speaking in Partner Talk while new stages arrive.';

  return {
    nextLesson,
    weakestSkill,
    headline,
    guidance,
    unlearnedVocabCount,
  };
}

export function sanitizeProfileBounds(profile: StudentProfile): StudentProfile {
  return {
    ...profile,
    targetLanguage: 'english',
    fullName: (profile.fullName || 'Learner').trim().slice(0, 120),
    email: (profile.email || '').trim().slice(0, 200),
    goals: profile.goals.slice(0, 6).map((g) => g.trim().slice(0, 80)),
    streakDays: Math.max(0, Math.min(10000, Math.round(profile.streakDays))),
    totalStudyMinutes: Math.max(0, Math.min(1000000, Math.round(profile.totalStudyMinutes))),
    lessonsCompletedCount: Math.max(0, Math.min(5000, Math.round(profile.lessonsCompletedCount))),
    vocabularyLearnedCount: Math.max(0, Math.min(50000, Math.round(profile.vocabularyLearnedCount))),
    averageTestScore: Math.max(0, Math.min(100, Math.round(profile.averageTestScore))),
    weeklyMinutes:
      profile.weeklyMinutes.length === 7
        ? profile.weeklyMinutes.map((m) => Math.max(0, Math.min(1440, Math.round(m))))
        : [15, 25, 20, 35, 30, 40, 25],
    subscriptionTier: profile.subscriptionTier === 'pro' ? 'pro' : 'free',
    subscriptionPlan: ['free', 'monthly', 'annual', 'lifetime'].includes(profile.subscriptionPlan)
      ? profile.subscriptionPlan
      : 'free',
    subscriptionStatus: ['active', 'canceled', 'expired', 'refunded'].includes(profile.subscriptionStatus)
      ? profile.subscriptionStatus
      : 'active',
    xpPoints: Math.max(0, Math.min(5000000, Math.round(profile.xpPoints ?? 0))),
    badges: Array.isArray(profile.badges) ? profile.badges.slice(0, 40).map((b) => String(b).slice(0, 64)) : [],
    completedRoadmapStepIds: Array.isArray(profile.completedRoadmapStepIds)
      ? profile.completedRoadmapStepIds.slice(0, 80).map((s) => String(s).slice(0, 64))
      : [],
    blockedUserIds: Array.isArray(profile.blockedUserIds)
      ? profile.blockedUserIds
          .slice(0, 100)
          .map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128))
          .filter(Boolean)
      : [],
  };
}
