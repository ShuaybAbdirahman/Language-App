import type {
  AssessmentReport,
  CefrLevel,
  PlacementAnswer,
  PlacementQuestion,
  PlacementSkill,
  TargetLanguage,
} from '../types/lingua';

export const CEFR_ORDER: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const CEFR_LABELS: Record<CefrLevel, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper Intermediate',
  C1: 'Advanced',
  C2: 'Proficient',
};

export function cefrToDifficulty(level: CefrLevel): number {
  return CEFR_ORDER.indexOf(level) + 1;
}

export function difficultyToCefr(score: number): CefrLevel {
  if (score < 28) return 'A1';
  if (score < 44) return 'A2';
  if (score < 60) return 'B1';
  if (score < 76) return 'B2';
  if (score < 90) return 'C1';
  return 'C2';
}

/**
 * Selects the next adaptive placement question based on current ability estimate (1..6),
 * prioritizing skills that have not yet been tested sufficiently.
 */
export function selectNextAdaptiveQuestion(
  bank: PlacementQuestion[],
  answered: PlacementAnswer[],
  language: TargetLanguage
): PlacementQuestion | null {
  const pool = bank.filter((q) => q.language === language);
  const answeredIds = new Set(answered.map((a) => a.questionId));
  const remaining = pool.filter((q) => !answeredIds.has(q.id));
  if (remaining.length === 0) return null;

  // Estimate current ability level (starts at 2.5 = A2/B1 boundary)
  let ability = 2.5;
  const skillCounts: Record<PlacementSkill, number> = {
    grammar: 0,
    vocabulary: 0,
    reading: 0,
    sentence: 0,
    listening: 0,
    communication: 0,
  };

  for (const ans of answered) {
    const q = pool.find((item) => item.id === ans.questionId);
    if (!q) continue;
    skillCounts[q.skill] = (skillCounts[q.skill] || 0) + 1;
    const isCorrect = ans.selectedIndex === q.correctIndex;
    const delta = isCorrect ? 0.75 : -0.65;
    ability = Math.max(1, Math.min(6, ability + delta));
  }

  // Prefer the least-tested skill first, then closest difficulty to current ability
  const minSkillCount = Math.min(...Object.values(skillCounts));
  const preferredSkills = new Set(
    (Object.keys(skillCounts) as PlacementSkill[]).filter((s) => skillCounts[s] === minSkillCount)
  );

  const sorted = [...remaining].sort((a, b) => {
    const aPreferred = preferredSkills.has(a.skill) ? 0 : 1;
    const bPreferred = preferredSkills.has(b.skill) ? 0 : 1;
    if (aPreferred !== bPreferred) return aPreferred - bPreferred;
    const aDiff = Math.abs(a.difficulty - ability);
    const bDiff = Math.abs(b.difficulty - ability);
    if (aDiff !== bDiff) return aDiff - bDiff;
    return a.id.localeCompare(b.id);
  });

  return sorted[0] ?? null;
}

/**
 * Evaluates all placement answers across the 6 skills using difficulty-weighted scoring
 * and maps the final result to CEFR A1-C2 (never relying on self-assessment).
 */
export function evaluatePlacementTest(
  bank: PlacementQuestion[],
  answers: PlacementAnswer[],
  language: TargetLanguage
): AssessmentReport {
  const pool = bank.filter((q) => q.language === language);
  const skillTotals: Record<PlacementSkill, { earned: number; possible: number }> = {
    grammar: { earned: 0, possible: 0 },
    vocabulary: { earned: 0, possible: 0 },
    reading: { earned: 0, possible: 0 },
    sentence: { earned: 0, possible: 0 },
    listening: { earned: 0, possible: 0 },
    communication: { earned: 0, possible: 0 },
  };

  let weightedEarned = 0;
  let weightedPossible = 0;

  for (const ans of answers) {
    const q = pool.find((item) => item.id === ans.questionId);
    if (!q) continue;
    const weight = q.difficulty; // 1..6
    const correct = ans.selectedIndex === q.correctIndex;
    weightedPossible += weight;
    skillTotals[q.skill].possible += 1;
    if (correct) {
      weightedEarned += weight;
      skillTotals[q.skill].earned += 1;
    }
  }

  const pct = (skill: PlacementSkill): number => {
    const t = skillTotals[skill];
    if (t.possible === 0) return 50;
    return Math.round((t.earned / t.possible) * 100);
  };

  const grammarScore = pct('grammar');
  const vocabularyScore = pct('vocabulary');
  const readingScore = pct('reading');
  const sentenceScore = pct('sentence');
  const listeningScore = pct('listening');
  const communicationScore = pct('communication');

  const overallScore =
    weightedPossible > 0 ? Math.round((weightedEarned / weightedPossible) * 100) : 0;

  const calculatedLevel = difficultyToCefr(overallScore);

  const skillEntries: { label: string; score: number }[] = [
    { label: 'Grammar', score: grammarScore },
    { label: 'Vocabulary', score: vocabularyScore },
    { label: 'Reading Comprehension', score: readingScore },
    { label: 'Sentence Construction', score: sentenceScore },
    { label: 'Listening Comprehension', score: listeningScore },
    { label: 'Communication', score: communicationScore },
  ];

  const weakAreas = skillEntries
    .filter((s) => s.score < 70)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((s) => s.label);

  const formatSkillList = (items: string[]): string => {
    if (items.length <= 1) return items[0] ?? '';
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  };

  const langLabel = language === 'arabic' ? 'Modern Standard Arabic' : 'Academic English';
  const recommendationText =
    weakAreas.length > 0
      ? `Start in ${langLabel} Level ${calculatedLevel} (${CEFR_LABELS[calculatedLevel]}). Prioritize ${formatSkillList(weakAreas)} to unlock the next CEFR tier faster.`
      : `Strong balanced foundation! Begin in ${langLabel} Level ${calculatedLevel} (${CEFR_LABELS[calculatedLevel]}) and challenge yourself with weekly exams.`;

  return {
    id: `assess_${language}_${Date.now()}`,
    language,
    calculatedLevel,
    overallScore,
    grammarScore,
    vocabularyScore,
    readingScore,
    listeningScore,
    sentenceScore,
    communicationScore,
    weakAreas,
    recommendationText,
    createdAtIso: new Date().toISOString(),
  };
}
