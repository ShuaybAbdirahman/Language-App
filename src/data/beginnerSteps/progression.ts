import type {
  LessonProgressRecord,
  ZeroToA1Lesson,
  ZeroToA1QuizQuestion,
  ZeroToA1StepMeta,
} from '../../types/lingua';

export const BEGINNER_PASS_SCORE = 80;
export const LOCKED_LESSON_MESSAGE =
  'Complete the previous lesson with 80%+ to unlock.';

export interface StepProgressSummary {
  stepNumber: number;
  isLocked: boolean;
  isCompleted: boolean;
  completedCount: number;
  totalCount: number;
  averageScore: number;
  unlockCondition: string;
}

export interface LessonProgressState {
  lessonId: string;
  isLocked: boolean;
  isCompleted: boolean;
  savedScore: number | null;
  canOpen: boolean;
  unlockCondition: string;
}

export interface ZeroToA1QuizGradeResult {
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  results: Record<string, boolean>;
}

export function isBeginnerLessonCompleted(
  lessonId: string,
  progress: Record<string, LessonProgressRecord>
): boolean {
  const rec = progress[lessonId];
  return Boolean(rec && rec.completed && rec.quizScore >= BEGINNER_PASS_SCORE);
}

export function getStepProgressSummary(
  stepNumber: number,
  allLessons: ZeroToA1Lesson[],
  progress: Record<string, LessonProgressRecord>
): StepProgressSummary {
  const lessonsInStep = allLessons
    .filter((l) => l.stepNumber === stepNumber)
    .sort((a, b) => a.order - b.order);

  let completedCount = 0;
  let scoreSumAll = 0;

  for (const lesson of lessonsInStep) {
    const rec = progress[lesson.id];
    const score = rec ? Math.max(0, Math.min(100, rec.quizScore)) : 0;
    scoreSumAll += score;
    if (isBeginnerLessonCompleted(lesson.id, progress)) {
      completedCount += 1;
    }
  }

  const totalCount = lessonsInStep.length;
  const averageScore = totalCount > 0 ? Math.round(scoreSumAll / totalCount) : 0;
  const isCompleted =
    totalCount > 0 &&
    completedCount === totalCount &&
    averageScore >= BEGINNER_PASS_SCORE;

  if (stepNumber <= 1) {
    return {
      stepNumber: 1,
      isLocked: false,
      isCompleted,
      completedCount,
      totalCount,
      averageScore,
      unlockCondition: 'Unlocked by default (Start here)',
    };
  }

  const prevStep = getStepProgressSummary(stepNumber - 1, allLessons, progress);
  const isLocked = !(prevStep.isCompleted && prevStep.averageScore >= BEGINNER_PASS_SCORE);

  return {
    stepNumber,
    isLocked,
    isCompleted,
    completedCount,
    totalCount,
    averageScore,
    unlockCondition: `Complete all lessons in Step ${stepNumber - 1} with ${BEGINNER_PASS_SCORE}%+ score`,
  };
}

export function getLessonProgressState(
  lesson: ZeroToA1Lesson,
  allLessons: ZeroToA1Lesson[],
  progress: Record<string, LessonProgressRecord>
): LessonProgressState {
  const stepSummary = getStepProgressSummary(lesson.stepNumber, allLessons, progress);
  const lessonsInStep = allLessons
    .filter((l) => l.stepNumber === lesson.stepNumber)
    .sort((a, b) => a.order - b.order);
  const idx = lessonsInStep.findIndex((l) => l.id === lesson.id);

  const rec = progress[lesson.id];
  const savedScore = rec ? rec.quizScore : null;
  const isCompleted = isBeginnerLessonCompleted(lesson.id, progress);

  let isLocked = true;
  if (!stepSummary.isLocked) {
    if (idx === 0) {
      isLocked = false;
    } else if (idx > 0) {
      const prevLesson = lessonsInStep[idx - 1];
      isLocked = !isBeginnerLessonCompleted(prevLesson.id, progress);
    }
  }

  return {
    lessonId: lesson.id,
    isLocked,
    isCompleted,
    savedScore,
    canOpen: !isLocked,
    unlockCondition: lesson.unlock_condition,
  };
}

export function resolveDynamicStepsMeta(
  stepsMeta: ZeroToA1StepMeta[],
  allLessons: ZeroToA1Lesson[],
  progress: Record<string, LessonProgressRecord>
): ZeroToA1StepMeta[] {
  return stepsMeta.map((meta) => {
    const summary = getStepProgressSummary(meta.stepNumber, allLessons, progress);
    return {
      ...meta,
      is_locked: summary.isLocked,
    };
  });
}

export function resolveDynamicLessons(
  allLessons: ZeroToA1Lesson[],
  progress: Record<string, LessonProgressRecord>
): ZeroToA1Lesson[] {
  return allLessons.map((lesson) => {
    const state = getLessonProgressState(lesson, allLessons, progress);
    return {
      ...lesson,
      is_locked: state.isLocked,
    };
  });
}

export function gradeZeroToA1Quiz(
  quiz: ZeroToA1QuizQuestion[],
  answers: Record<string, string>
): ZeroToA1QuizGradeResult {
  const totalCount = quiz.length;
  let correctCount = 0;
  const results: Record<string, boolean> = {};

  for (const q of quiz) {
    const submitted = (answers[q.id] ?? '').trim();
    const ok = submitted.length > 0 && submitted === q.answer.trim();
    results[q.id] = ok;
    if (ok) correctCount += 1;
  }

  const scorePercent =
    totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  return {
    scorePercent,
    correctCount,
    totalCount,
    passed: scorePercent >= BEGINNER_PASS_SCORE,
    results,
  };
}
