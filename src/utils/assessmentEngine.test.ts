import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACEMENT_QUESTIONS } from '../data/placementQuestions';
import {
  difficultyToCefr,
  evaluatePlacementTest,
  selectNextAdaptiveQuestion,
} from './assessmentEngine';

test('difficultyToCefr maps scores accurately across A1-C2', () => {
  assert.equal(difficultyToCefr(15), 'A1');
  assert.equal(difficultyToCefr(30), 'A2');
  assert.equal(difficultyToCefr(50), 'B1');
  assert.equal(difficultyToCefr(68), 'B2');
  assert.equal(difficultyToCefr(82), 'C1');
  assert.equal(difficultyToCefr(95), 'C2');
});

test('selectNextAdaptiveQuestion steps difficulty up on correct answers and covers skills', () => {
  const first = selectNextAdaptiveQuestion(PLACEMENT_QUESTIONS, [], 'english');
  assert.ok(first !== null);
  assert.equal(first.language, 'english');

  const second = selectNextAdaptiveQuestion(
    PLACEMENT_QUESTIONS,
    [{ questionId: first.id, selectedIndex: first.correctIndex }],
    'english'
  );
  assert.ok(second !== null);
  assert.notEqual(second.id, first.id);
  assert.notEqual(second.skill, first.skill);
});

test('evaluatePlacementTest calculates CEFR level and weak areas from answers, not self-assessment', () => {
  const englishQs = PLACEMENT_QUESTIONS.filter((q) => q.language === 'english');
  const allCorrectAnswers = englishQs.map((q) => ({
    questionId: q.id,
    selectedIndex: q.correctIndex,
  }));
  const c2Report = evaluatePlacementTest(PLACEMENT_QUESTIONS, allCorrectAnswers, 'english');
  assert.equal(c2Report.calculatedLevel, 'C2');
  assert.equal(c2Report.overallScore, 100);
  assert.equal(c2Report.weakAreas.length, 0);

  const allWrongAnswers = englishQs.map((q) => ({
    questionId: q.id,
    selectedIndex: (q.correctIndex + 1) % q.options.length,
  }));
  const a1Report = evaluatePlacementTest(PLACEMENT_QUESTIONS, allWrongAnswers, 'english');
  assert.equal(a1Report.calculatedLevel, 'A1');
  assert.equal(a1Report.overallScore, 0);
  assert.ok(a1Report.weakAreas.length > 0);
});
