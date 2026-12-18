import type {
  LessonProgressRecord,
  ZeroToA1Lesson,
  ZeroToA1LessonDraft,
  ZeroToA1StepMeta,
} from '../../types/lingua';
import { BEGINNER_STEPS_1_TO_3 } from './steps1to3';
import { BEGINNER_STEPS_4_TO_6 } from './steps4to6';
import { BEGINNER_STEPS_7_TO_10 } from './steps7to10';
import {
  BEGINNER_PASS_SCORE,
  getLessonProgressState,
  getStepProgressSummary,
} from './progression';

const RAW_DRAFTS: ZeroToA1LessonDraft[] = [
  ...BEGINNER_STEPS_1_TO_3,
  ...BEGINNER_STEPS_4_TO_6,
  ...BEGINNER_STEPS_7_TO_10,
];

function computeLessonXpReward(draft: ZeroToA1LessonDraft, isLastInStep: boolean): number {
  if (draft.lessonCode === '10.3' || isLastInStep) return 25;
  if (draft.durationMinutes >= 5) return 20;
  return 15;
}

function buildEnrichedLessons(drafts: ZeroToA1LessonDraft[]): ZeroToA1Lesson[] {
  const byStep = new Map<number, ZeroToA1LessonDraft[]>();
  for (const d of drafts) {
    const arr = byStep.get(d.stepNumber) ?? [];
    arr.push(d);
    byStep.set(d.stepNumber, arr);
  }

  const enriched: ZeroToA1Lesson[] = [];
  for (let step = 1; step <= 10; step++) {
    const stepDrafts = byStep.get(step) ?? [];
    stepDrafts.forEach((draft, idx) => {
      const order = idx + 1;
      const isDefaultUnlocked = step === 1 && order === 1;
      const prevDraft = idx > 0 ? stepDrafts[idx - 1] : null;
      const unlock_condition = isDefaultUnlocked
        ? 'Unlocked by default (Start here)'
        : prevDraft
        ? `Complete Lesson ${prevDraft.lessonCode} with ${BEGINNER_PASS_SCORE}%+ score`
        : `Complete all lessons in Step ${step - 1} with ${BEGINNER_PASS_SCORE}%+ score`;

      enriched.push({
        ...draft,
        order,
        is_locked: !isDefaultUnlocked,
        pass_score_percent: BEGINNER_PASS_SCORE,
        unlock_condition,
        xp_reward: computeLessonXpReward(draft, idx === stepDrafts.length - 1),
      });
    });
  }

  return enriched;
}

export const ALL_ZERO_TO_A1_LESSONS: ZeroToA1Lesson[] = buildEnrichedLessons(RAW_DRAFTS);

const RAW_STEPS_META: Omit<
  ZeroToA1StepMeta,
  'order' | 'is_locked' | 'pass_score_percent' | 'unlock_condition' | 'xp_reward'
>[] = [
  {
    stepNumber: 1,
    title: 'Alphabet & Basic Sounds',
    summary:
      'Learn A to Z letters, clear vowel sounds, special sounds (sh, ch, th, ph, oo), and short 3-letter words.',
    colorTheme: 'indigo',
  },
  {
    stepNumber: 2,
    title: 'Greetings & Introductions',
    summary:
      'Say hello morning to night, use polite everyday words, introduce yourself, and ask people to repeat.',
    colorTheme: 'emerald',
  },
  {
    stepNumber: 3,
    title: 'Numbers, Time & Calendar',
    summary:
      'Count 0 to 1,000, share your age and phone number, name days and months, and tell the time.',
    colorTheme: 'amber',
  },
  {
    stepNumber: 4,
    title: 'Essential Everyday Vocabulary',
    summary:
      'Learn family words, common colors and opposites, home objects, and everyday food and drinks.',
    colorTheme: 'rose',
  },
  {
    stepNumber: 5,
    title: 'First Grammar',
    summary:
      'Build simple sentences with I/You/He/She, am/is/are, a/an/the, singular and plural, and this/that.',
    colorTheme: 'sky',
  },
  {
    stepNumber: 6,
    title: 'Daily Verbs & Present Simple',
    summary:
      'Practice 25 action verbs, positive and question forms, have/has, can/can’t, and daily routines.',
    colorTheme: 'purple',
  },
  {
    stepNumber: 7,
    title: 'Questions & Prepositions',
    summary:
      'Ask Who, What, Where, When, Why, and How much, and place things clearly using in, on, under, and at.',
    colorTheme: 'cyan',
  },
  {
    stepNumber: 8,
    title: 'Real-Life Conversations',
    summary:
      'Speak naturally at the shop, restaurant, on the street asking directions, and at the health clinic.',
    colorTheme: 'orange',
  },
  {
    stepNumber: 9,
    title: 'Present Continuous & Basic Past',
    summary:
      'Talk about what is happening right now (am eating) and what happened yesterday (was, were, went).',
    colorTheme: 'pink',
  },
  {
    stepNumber: 10,
    title: 'Basic Future & Final Review',
    summary:
      'Share tomorrow’s plans with going to and will, practice full speaking, and pass the A0 to A1 checkpoint.',
    colorTheme: 'teal',
  },
];

export const BEGINNER_STEPS_META: ZeroToA1StepMeta[] = RAW_STEPS_META.map((step) => {
  const stepLessons = ALL_ZERO_TO_A1_LESSONS.filter((l) => l.stepNumber === step.stepNumber);
  const stepXp = stepLessons.reduce((sum, l) => sum + l.xp_reward, 0);
  const isDefaultUnlocked = step.stepNumber === 1;
  return {
    ...step,
    order: step.stepNumber,
    is_locked: !isDefaultUnlocked,
    pass_score_percent: BEGINNER_PASS_SCORE,
    unlock_condition: isDefaultUnlocked
      ? 'Unlocked by default (Start here)'
      : `Complete all lessons in Step ${step.stepNumber - 1} with ${BEGINNER_PASS_SCORE}%+ score`,
    xp_reward: stepXp,
  };
});

export function getZeroToA1LessonsForStep(stepNumber: number): ZeroToA1Lesson[] {
  return ALL_ZERO_TO_A1_LESSONS.filter((lesson) => lesson.stepNumber === stepNumber);
}

export function getZeroToA1StepJson(
  stepNumber: number,
  progress?: Record<string, LessonProgressRecord>
): string {
  const meta = BEGINNER_STEPS_META.find((s) => s.stepNumber === stepNumber);
  const stepSummary = progress
    ? getStepProgressSummary(stepNumber, ALL_ZERO_TO_A1_LESSONS, progress)
    : null;

  const lessons = getZeroToA1LessonsForStep(stepNumber).map((lesson) => {
    const dynamicState = progress
      ? getLessonProgressState(lesson, ALL_ZERO_TO_A1_LESSONS, progress)
      : null;

    return {
      order: lesson.order,
      lessonCode: lesson.lessonCode,
      is_locked: dynamicState ? dynamicState.isLocked : lesson.is_locked,
      pass_score_percent: lesson.pass_score_percent,
      unlock_condition: lesson.unlock_condition,
      xp_reward: lesson.xp_reward,
      title: lesson.title,
      subtitle: lesson.subtitle,
      sound_focus: lesson.sound_focus,
      learn: lesson.learn,
      listen: lesson.listen,
      quiz: lesson.quiz,
      review_prompt: lesson.review_prompt,
    };
  });

  return JSON.stringify(
    {
      step: stepNumber,
      order: meta?.order ?? stepNumber,
      is_locked: stepSummary ? stepSummary.isLocked : meta?.is_locked ?? stepNumber !== 1,
      pass_score_percent: meta?.pass_score_percent ?? BEGINNER_PASS_SCORE,
      unlock_condition: meta?.unlock_condition ?? '',
      xp_reward: meta?.xp_reward ?? 0,
      title: meta?.title ?? '',
      summary: meta?.summary ?? '',
      colorTheme: meta?.colorTheme ?? 'indigo',
      lessons,
    },
    null,
    2
  );
}

export * from './progression';
