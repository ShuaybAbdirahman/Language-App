import test from 'node:test';
import assert from 'node:assert/strict';
import type { LessonProgressRecord } from '../../types/lingua';
import {
  ALL_ZERO_TO_A1_LESSONS,
  BEGINNER_PASS_SCORE,
  BEGINNER_STEPS_META,
  getLessonProgressState,
  getStepProgressSummary,
  getZeroToA1LessonsForStep,
  getZeroToA1StepJson,
  gradeZeroToA1Quiz,
  LOCKED_LESSON_MESSAGE,
} from './index';

const EXPECTED_LESSON_CODES = [
  '1.1', '1.2', '1.3', '1.4',
  '2.1', '2.2', '2.3', '2.4',
  '3.1', '3.2', '3.3', '3.4',
  '4.1', '4.2', '4.3', '4.4',
  '5.1', '5.2', '5.3', '5.4', '5.5',
  '6.1', '6.2', '6.3', '6.4', '6.5',
  '7.1', '7.2', '7.3',
  '8.1', '8.2', '8.3', '8.4',
  '9.1', '9.2', '9.3',
  '10.1', '10.2', '10.3',
];

function makeCompletedProgress(lessonId: string, quizScore: number): LessonProgressRecord {
  return {
    lessonId,
    language: 'english',
    cefrLevel: 'A1',
    completed: quizScore >= BEGINNER_PASS_SCORE,
    quizScore,
    writingScore: 0,
    writingSubmission: '',
    aiFeedback: '',
    offlineSaved: false,
    updatedAtIso: '2026-12-18T00:00:00.000Z',
  };
}

test('All 10 Steps and all 39 lessons exist in order with unique color themes', () => {
  assert.equal(BEGINNER_STEPS_META.length, 10);
  assert.equal(ALL_ZERO_TO_A1_LESSONS.length, EXPECTED_LESSON_CODES.length);
  const actualCodes = ALL_ZERO_TO_A1_LESSONS.map((l) => l.lessonCode);
  assert.deepEqual(actualCodes, EXPECTED_LESSON_CODES);

  const uniqueThemes = new Set(BEGINNER_STEPS_META.map((s) => s.colorTheme));
  assert.equal(uniqueThemes.size, 10, 'Each of the 10 steps must have its own unique color theme');
});

test('Every lesson strictly satisfies the 4-Screen Formula and Progression JSON fields', () => {
  for (const step of BEGINNER_STEPS_META) {
    assert.equal(step.order, step.stepNumber);
    assert.equal(step.pass_score_percent, 80);
    assert.ok(step.unlock_condition.trim().length > 0);
    assert.ok(step.xp_reward >= 40, `Step ${step.stepNumber} XP reward should sum lessons`);
    assert.equal(step.is_locked, step.stepNumber !== 1);
  }

  for (const lesson of ALL_ZERO_TO_A1_LESSONS) {
    assert.ok(lesson.order >= 1);
    assert.equal(lesson.pass_score_percent, 80);
    assert.ok(lesson.unlock_condition.trim().length > 0);
    assert.ok(
      lesson.xp_reward >= 10 && lesson.xp_reward <= 25,
      `${lesson.lessonCode} xp_reward must be 10-25`
    );
    assert.equal(lesson.is_locked, lesson.lessonCode !== '1.1');

    assert.ok(lesson.title.trim().length > 0, `${lesson.lessonCode} missing title`);
    assert.ok(lesson.subtitle.trim().length > 0, `${lesson.lessonCode} missing subtitle`);
    assert.ok(lesson.intro.trim().length > 0, `${lesson.lessonCode} missing intro`);
    assert.ok(lesson.icon.trim().length > 0, `${lesson.lessonCode} missing icon`);

    assert.ok(lesson.learn.length >= 3, `${lesson.lessonCode} must have >=3 learn items`);
    assert.ok(lesson.listen.length >= 2, `${lesson.lessonCode} must have >=2 listen items`);
    assert.ok(lesson.quiz.length >= 4 && lesson.quiz.length <= 5, `${lesson.lessonCode} must have 4-5 quiz items`);
    assert.ok(lesson.review_prompt.en.trim().length > 0, `${lesson.lessonCode} missing review_prompt.en`);
    assert.ok(lesson.review_prompt.cue.trim().length > 0, `${lesson.lessonCode} missing review_prompt.cue`);

    for (const q of lesson.quiz) {
      if (q.type === 'match_pairs') {
        assert.ok(Array.isArray(q.pairs) && q.pairs.length >= 3, `${lesson.lessonCode} ${q.id} needs >=3 pairs`);
        const expectedAnswer = q.pairs.map((p) => `${p.en}=${p.meaning}`).join('|');
        assert.equal(q.answer, expectedAnswer, `${lesson.lessonCode} ${q.id} match_pairs answer mismatch`);
      } else {
        assert.ok(Array.isArray(q.options) && q.options.includes(q.answer), `${lesson.lessonCode} ${q.id} answer must be in options`);
      }
    }
  }
});

test('Strict Default Lock Rule: ONLY Step 1 and Lesson 1.1 start unlocked', () => {
  const emptyProgress: Record<string, LessonProgressRecord> = {};

  for (const step of BEGINNER_STEPS_META) {
    const summary = getStepProgressSummary(step.stepNumber, ALL_ZERO_TO_A1_LESSONS, emptyProgress);
    assert.equal(summary.isLocked, step.stepNumber !== 1);
  }

  for (const lesson of ALL_ZERO_TO_A1_LESSONS) {
    const state = getLessonProgressState(lesson, ALL_ZERO_TO_A1_LESSONS, emptyProgress);
    assert.equal(state.isLocked, lesson.lessonCode !== '1.1');
    assert.equal(state.canOpen, lesson.lessonCode === '1.1');
  }
});

test('80% Lesson & Step Unlock Rules + quiz grader work accurately', () => {
  const lesson11 = ALL_ZERO_TO_A1_LESSONS.find((l) => l.lessonCode === '1.1')!;
  const lesson12 = ALL_ZERO_TO_A1_LESSONS.find((l) => l.lessonCode === '1.2')!;
  const lesson21 = ALL_ZERO_TO_A1_LESSONS.find((l) => l.lessonCode === '2.1')!;

  // Grading < 80% on 1.1 keeps 1.2 locked
  const partialProgress: Record<string, LessonProgressRecord> = {
    [lesson11.id]: makeCompletedProgress(lesson11.id, 75),
  };
  assert.equal(
    getLessonProgressState(lesson12, ALL_ZERO_TO_A1_LESSONS, partialProgress).isLocked,
    true
  );

  // Scoring 80%+ on 1.1 unlocks 1.2, while Step 2 remains locked
  const passed11Progress: Record<string, LessonProgressRecord> = {
    [lesson11.id]: makeCompletedProgress(lesson11.id, 80),
  };
  assert.equal(
    getLessonProgressState(lesson12, ALL_ZERO_TO_A1_LESSONS, passed11Progress).isLocked,
    false
  );
  assert.equal(
    getStepProgressSummary(2, ALL_ZERO_TO_A1_LESSONS, passed11Progress).isLocked,
    true
  );
  assert.equal(
    getLessonProgressState(lesson21, ALL_ZERO_TO_A1_LESSONS, passed11Progress).isLocked,
    true
  );

  // Completing ALL Step 1 lessons with >= 80% unlocks Step 2 and Lesson 2.1 (while 2.2 stays locked)
  const fullStep1Progress: Record<string, LessonProgressRecord> = {
    step_1_1: makeCompletedProgress('step_1_1', 80),
    step_1_2: makeCompletedProgress('step_1_2', 90),
    step_1_3: makeCompletedProgress('step_1_3', 85),
    step_1_4: makeCompletedProgress('step_1_4', 85),
  };
  const step2Summary = getStepProgressSummary(2, ALL_ZERO_TO_A1_LESSONS, fullStep1Progress);
  assert.equal(step2Summary.isLocked, false);
  assert.equal(
    getLessonProgressState(lesson21, ALL_ZERO_TO_A1_LESSONS, fullStep1Progress).isLocked,
    false
  );
  const lesson22 = ALL_ZERO_TO_A1_LESSONS.find((l) => l.lessonCode === '2.2')!;
  assert.equal(
    getLessonProgressState(lesson22, ALL_ZERO_TO_A1_LESSONS, fullStep1Progress).isLocked,
    true
  );

  // Exact quiz grading check
  const answers: Record<string, string> = {};
  for (const q of lesson11.quiz) {
    answers[q.id] = q.answer;
  }
  const perfect = gradeZeroToA1Quiz(lesson11.quiz, answers);
  assert.equal(perfect.scorePercent, 100);
  assert.equal(perfect.passed, true);

  assert.equal(LOCKED_LESSON_MESSAGE, 'Complete the previous lesson with 80%+ to unlock.');
});

test('Curriculum highlights key phonics sounds (P, V, Z, SH, CH, TH, PH) and contains zero Somali text', () => {
  const covered = new Set(ALL_ZERO_TO_A1_LESSONS.flatMap((l) => l.sound_focus));
  for (const sound of ['P', 'V', 'Z', 'SH', 'CH', 'TH', 'PH'] as const) {
    assert.ok(covered.has(sound), `Key sound ${sound} must be highlighted across curriculum`);
  }

  const serializedAll = JSON.stringify({
    steps: BEGINNER_STEPS_META,
    lessons: ALL_ZERO_TO_A1_LESSONS,
    lockedMessage: LOCKED_LESSON_MESSAGE,
  });

  const forbiddenSomaliTokens = [
    /\bSomali\b/i,
    /\bSoomaali\b/i,
    /\bXiran\b/i,
    /\bBilow\b/i,
    /\bCashar\b/i,
    /\bDhageyso\b/i,
    /\bImtixaan\b/i,
    /\bMacnaha\b/i,
    /\bHambalyo\b/i,
    /\bDhammee\b/i,
    /\bSafarkaaga\b/i,
    /\bHorumarka\b/i,
    /\bwaxaan\b/i,
    /\bsubax\b/i,
    /\bdaqiiqo\b/i,
  ];
  for (const pattern of forbiddenSomaliTokens) {
    assert.equal(pattern.test(serializedAll), false, `Found forbidden non-English token matching ${pattern}`);
  }
});

test('Step JSON serializer returns valid parseable 4-screen JSON with progression metadata', () => {
  for (let step = 1; step <= 10; step++) {
    const raw = getZeroToA1StepJson(step);
    const parsed = JSON.parse(raw) as {
      step: number;
      order: number;
      is_locked: boolean;
      pass_score_percent: number;
      unlock_condition: string;
      xp_reward: number;
      lessons: {
        order: number;
        lessonCode: string;
        is_locked: boolean;
        pass_score_percent: number;
        unlock_condition: string;
        xp_reward: number;
      }[];
    };
    assert.equal(parsed.step, step);
    assert.equal(parsed.order, step);
    assert.equal(parsed.pass_score_percent, 80);
    assert.equal(parsed.is_locked, step !== 1);
    assert.equal(parsed.lessons.length, getZeroToA1LessonsForStep(step).length);
    for (const l of parsed.lessons) {
      assert.equal(l.pass_score_percent, 80);
      assert.equal(l.is_locked, l.lessonCode !== '1.1');
    }
  }
});
