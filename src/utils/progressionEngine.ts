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

export function getLessonsForLanguage(lessons: LessonModule[], language: TargetLanguage): LessonModule[] {
  return lessons
    .filter((l) => l.language === language)
    .sort((a, b) => {
      const levelDiff = CEFR_ORDER.indexOf(a.cefrLevel) - CEFR_ORDER.indexOf(b.cefrLevel);
      if (levelDiff !== 0) return levelDiff;
      return a.stageOrder - b.stageOrder;
    });
}

export function catalogRecordToLessonModule(
  record: CatalogLessonRecord,
  fallbackStage = 2
): LessonModule {
  const stageOrder = Math.max(1, Math.round(record.stageOrder ?? fallbackStage));
  const durationMinutes = Math.max(5, Math.min(90, Math.round(record.durationMinutes ?? 15)));
  const isArabic = record.language === 'arabic';
  const proOnly =
    typeof record.proOnly === 'boolean' ? record.proOnly : record.cefrLevel !== 'A1';

  const vocabItems: VocabItem[] =
    record.vocabularyItems && record.vocabularyItems.length > 0
      ? record.vocabularyItems.map((v, idx) => ({
          id: `${record.lessonId}_v_${idx + 1}`,
          language: record.language,
          cefrLevel: record.cefrLevel,
          lessonId: record.lessonId,
          word: v.word,
          partOfSpeech: v.partOfSpeech || (isArabic ? 'اِسْمٌ / فِعْلٌ' : 'word'),
          phoneticOrTashkeel: v.phoneticOrTashkeel || v.word,
          somaliMeaning: v.somaliMeaning,
          exampleSentence: v.exampleSentence || record.exampleSentence || v.word,
          somaliTranslation: v.somaliTranslation || record.somaliTranslation || v.somaliMeaning,
          audioText: `${v.word}. ${v.exampleSentence || record.exampleSentence || v.word}`,
        }))
      : [
          {
            id: `${record.lessonId}_v_1`,
            language: record.language,
            cefrLevel: record.cefrLevel,
            lessonId: record.lessonId,
            word: record.grammarTopic,
            partOfSpeech: isArabic ? 'قَاعِدَةٌ' : 'concept',
            phoneticOrTashkeel: record.cefrLevel,
            somaliMeaning: record.title,
            exampleSentence:
              record.exampleSentence ||
              (isArabic
                ? 'هَذَا مِثَالٌ عَمَلِيٌّ مِنْ عَالَمِ القَاعِدَةِ.'
                : 'Practice this key pattern in your everyday speaking.'),
            somaliTranslation:
              record.somaliTranslation || record.somaliExplanation.slice(0, 120),
            audioText:
              record.exampleSentence || record.grammarTopic || record.title,
          },
        ];

  const defaultQuestion: QuizQuestion = {
    id: `${record.lessonId}_q1`,
    question: isArabic
      ? `أَيُّ وَصْفٍ يُطَابِقُ مَوْضُوعَ «${record.grammarTopic}»؟`
      : `Which summary accurately describes "${record.grammarTopic}"?`,
    options: [
      record.grammarSummary.slice(0, 110) || record.title,
      isArabic ? 'قَاعِدَةٌ خَاصَّةٌ بِالأَرْقَامِ فَقَطْ' : 'A rule only used for numbers and dates',
      isArabic ? 'لَا يَنْطَبِقُ عَلَى الجُمَلِ اليَوْمِيَّةِ' : 'Never used in real-life conversation',
      isArabic ? 'حَرْفُ عَطْفٍ غَيْرُ مُسْتَعْمَلٍ' : 'An obsolete spelling pattern',
    ],
    correctIndex: 0,
    explanationSomali: record.somaliExplanation,
    explanationEnglish: record.grammarSummary,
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
    language: record.language,
    cefrLevel: record.cefrLevel,
    stageOrder,
    proOnly,
    title: record.title,
    subtitle: record.subtitle,
    durationMinutes,
    grammarTopic: record.grammarTopic,
    grammarSummary: record.grammarSummary,
    grammarFormula: isArabic
      ? `${record.grammarTopic} (${record.cefrLevel})`
      : `${record.grammarTopic} · Level ${record.cefrLevel}`,
    grammarExplanationSomali: record.somaliExplanation,
    grammarExamples: [
      {
        target:
          record.exampleSentence ||
          (isArabic ? 'أَتَعَلَّمُ كُلَّ يَوْمٍ بِاسْتِمْرَارٍ.' : 'Practice this pattern in daily life.'),
        somali:
          record.somaliTranslation ||
          record.somaliExplanation.slice(0, 140),
      },
    ],
    vocabulary: vocabItems,
    verbOrMorphologyTitle: isArabic
      ? 'الْبِنْيَةُ وَالمَفْرَدَاتُ المِحْوَرِيَّةُ'
      : 'Core Pattern & Everyday Forms',
    verbOrMorphologyEntries: vocabItems.slice(0, 4).map((v) => ({
      baseOrRoot: v.word,
      form2OrPattern: v.partOfSpeech,
      form3OrExample: v.phoneticOrTashkeel,
      somaliMeaning: v.somaliMeaning,
    })),
    readingTitle: `${record.title} — Practice Reading`,
    readingPassage,
    readingQuestion: examQuestions[0],
    listeningPromptTitle: `${record.title} — Listening Practice`,
    listeningAudioScript: readingPassage,
    listeningQuestion: examQuestions[0],
    writingPrompt: isArabic
      ? `اُكْتُبْ جُمْلَتَيْنِ أَوْ ثَلَاثًا تَسْتَخْدِمُ فِيهَا «${record.grammarTopic}».`
      : `Write 2–3 original sentences applying "${record.grammarTopic}" in daily life.`,
    writingRubricHint: record.somaliExplanation,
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
    byId.set(lesson.id, lesson);
  }
  const activeCatalog = catalogLessons.filter((item) => item.active);
  activeCatalog.forEach((record, index) => {
    const converted = catalogRecordToLessonModule(record, baseLessons.length + index + 1);
    byId.set(converted.id, converted);
  });

  return Array.from(byId.values()).sort((a, b) => {
    if (a.language !== b.language) {
      return a.language.localeCompare(b.language);
    }
    const levelDiff = CEFR_ORDER.indexOf(a.cefrLevel) - CEFR_ORDER.indexOf(b.cefrLevel);
    if (levelDiff !== 0) return levelDiff;
    return a.stageOrder - b.stageOrder;
  });
}

/**
 * Determines whether a lesson is unlocked for the student.
 * Lessons up to the student's placed starting CEFR level's first module are unlocked immediately,
 * while higher stages require passing (quizScore >= 70 & completed) the previous lesson.
 */
export function isLessonUnlocked(
  lesson: LessonModule,
  allLessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  placedLevel: CefrLevel
): boolean {
  const langLessons = getLessonsForLanguage(allLessons, lesson.language);
  const idx = langLessons.findIndex((l) => l.id === lesson.id);
  if (idx <= 0) return true;

  const placedIdx = CEFR_ORDER.indexOf(placedLevel);
  const lessonCefrIdx = CEFR_ORDER.indexOf(lesson.cefrLevel);

  // Unlock all stages below the placed level and the first stage of the placed level
  if (lessonCefrIdx < placedIdx) return true;
  if (lessonCefrIdx === placedIdx) {
    const firstOfPlacedLevel = langLessons.find((l) => l.cefrLevel === placedLevel);
    if (firstOfPlacedLevel && firstOfPlacedLevel.id === lesson.id) return true;
  }

  // Otherwise require the immediately preceding stage to be completed with passing score
  const prevLesson = langLessons[idx - 1];
  if (!prevLesson) return true;
  const prevProg = progressMap[prevLesson.id];
  return Boolean(prevProg && prevProg.completed && prevProg.quizScore >= PASSING_SCORE);
}

/**
 * Computes the student's current effective CEFR level from placement + completed stages.
 */
export function computeEffectiveCefrLevel(
  placedLevel: CefrLevel,
  lessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  language: TargetLanguage
): CefrLevel {
  const langLessons = getLessonsForLanguage(lessons, language);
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

  // Count words from completed lessons plus explicitly reviewed words in vocabMap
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

/**
 * Generates an intelligent AI Teacher study recommendation that avoids repeating
 * completed lessons, identifies weakest skills, and suggests the next unlocked stage.
 */
export function generateTutorRecommendation(
  profile: StudentProfile,
  lessons: LessonModule[],
  progressMap: Record<string, LessonProgressRecord>,
  vocabMap: Record<string, VocabProgressRecord>,
  assessments: AssessmentReport[]
): AiTutorRecommendation {
  const targetLang = profile.targetLanguage;
  const placedLevel = targetLang === 'english' ? profile.englishLevel : profile.arabicLevel;
  const langLessons = getLessonsForLanguage(lessons, targetLang);

  // Pick first unlocked, uncompleted lesson (never repeat completed lessons)
  const nextLesson =
    langLessons.find((l) => {
      const prog = progressMap[l.id];
      const unlocked = isLessonUnlocked(l, lessons, progressMap, placedLevel);
      return unlocked && !(prog && prog.completed);
    }) ??
    langLessons[langLessons.length - 1] ??
    null;

  const latestAssessment = [...assessments]
    .filter((a) => a.language === targetLang)
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))[0];

  let weakestSkill = 'Grammar & Everyday Communication';
  if (latestAssessment && latestAssessment.weakAreas.length > 0) {
    weakestSkill = latestAssessment.weakAreas[0];
  } else {
    const langProgress = Object.values(progressMap).filter((p) => p.language === targetLang && p.completed);
    if (langProgress.length > 0) {
      const avgQuiz = langProgress.reduce((s, p) => s + p.quizScore, 0) / langProgress.length;
      const avgWrite =
        langProgress.reduce((s, p) => s + (p.writingScore > 0 ? p.writingScore : p.quizScore), 0) /
        langProgress.length;
      weakestSkill = avgWrite < avgQuiz ? 'Writing Practice' : 'Listening & Comprehension';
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
      ? `Focus on ${weakestSkill}. Complete "${nextLesson.title}" and pass its quiz (70%+) to build lasting fluency in ${targetLang === 'arabic' ? 'Arabic' : 'English'}.`
      : `Great progress on all published ${targetLang === 'arabic' ? 'Arabic' : 'English'} stages! Practice real-life dialogues in Conversation mode while new Owner stages arrive.`;

  const somaliGuidance =
    nextLesson && !nextCompleted
      ? `Diiradda saar ${weakestSkill}. Dhammaystir casharka "${nextLesson.title}" oo ku baas imtixaanka (70%+) si aad u xoojiso xirfaddaada.`
      : `Hambalyo! Waad dhammaysay casharrada hadda jira. Ku celceli wadahadalka maalinlaha ah inta Owner-ku soo gelinayo heerar cusub.`;

  return {
    nextLesson,
    weakestSkill,
    headline,
    guidance,
    somaliGuidance,
    unlearnedVocabCount,
  };
}

/**
 * Sanitizes StudentProfile payload to match firestore.rules and firebase-blueprint.json bounds.
 */
export function sanitizeProfileBounds(profile: StudentProfile): StudentProfile {
  return {
    ...profile,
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
    blockedUserIds: Array.isArray(profile.blockedUserIds)
      ? profile.blockedUserIds
          .slice(0, 100)
          .map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128))
          .filter(Boolean)
      : [],
  };
}
