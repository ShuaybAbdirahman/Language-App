import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Headphones,
  Mic,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  BEGINNER_PASS_SCORE,
  gradeZeroToA1Quiz,
  type ZeroToA1QuizGradeResult,
} from '../data/beginnerSteps';
import { speakText } from '../services/audioService';
import type {
  BeginnerStepColorTheme,
  ZeroToA1Lesson,
  ZeroToA1QuizQuestion,
} from '../types/lingua';

interface ZeroToA1PlayerProps {
  lesson: ZeroToA1Lesson;
  savedScore: number | null;
  isCompleted: boolean;
  accentColorTheme?: BeginnerStepColorTheme;
  nextLesson?: { id: string; lessonCode: string; title: string } | null;
  onBack: () => void;
  onCompleteLesson: (lesson: ZeroToA1Lesson, quizScore: number) => void;
  onOpenLessonById?: (lessonId: string) => void;
}

type PlayerScreen = 'learn' | 'listen' | 'quiz' | 'review';

const PLAYER_ACCENT_HEX: Record<BeginnerStepColorTheme, string> = {
  indigo: '#4F46E5',
  emerald: '#059669',
  amber: '#D97706',
  rose: '#E11D48',
  sky: '#0284C7',
  purple: '#7C3AED',
  cyan: '#0891B2',
  orange: '#EA580C',
  pink: '#DB2777',
  teal: '#0F766E',
};

function getSortedMatchOptions(q: ZeroToA1QuizQuestion): string[] {
  const pairs = q.pairs ?? [];
  return [...pairs.map((p) => p.meaning)].sort((a, b) => a.localeCompare(b));
}

export const ZeroToA1Player: React.FC<ZeroToA1PlayerProps> = ({
  lesson,
  savedScore,
  isCompleted,
  accentColorTheme = 'indigo',
  nextLesson,
  onBack,
  onCompleteLesson,
  onOpenLessonById,
}) => {
  const [screen, setScreen] = useState<PlayerScreen>('learn');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [revealedListenIds, setRevealedListenIds] = useState<Record<string, boolean>>({});
  const [choiceAnswers, setChoiceAnswers] = useState<Record<string, string>>({});
  const [matchSelections, setMatchSelections] = useState<Record<string, Record<string, string>>>({});
  const [gradeResult, setGradeResult] = useState<ZeroToA1QuizGradeResult | null>(null);

  const primaryHex = PLAYER_ACCENT_HEX[accentColorTheme];

  useEffect(() => {
    setScreen('learn');
    setRevealedListenIds({});
    setChoiceAnswers({});
    setMatchSelections({});
    setGradeResult(null);
  }, [lesson.id]);

  const handleSpeak = async (id: string, text: string, rate = 1.0) => {
    setSpeakingId(id);
    try {
      await speakText(text, 'english', rate);
    } finally {
      setSpeakingId(null);
    }
  };

  const assembledQuizAnswers = useMemo(() => {
    const out: Record<string, string> = {};
    for (const q of lesson.quiz) {
      if (q.type === 'match_pairs') {
        const pairs = q.pairs ?? [];
        const sel = matchSelections[q.id] ?? {};
        const allPicked = pairs.length > 0 && pairs.every((p) => Boolean(sel[p.en]));
        out[q.id] = allPicked ? pairs.map((p) => `${p.en}=${sel[p.en]}`).join('|') : '';
      } else {
        out[q.id] = choiceAnswers[q.id] ?? '';
      }
    }
    return out;
  }, [lesson.quiz, choiceAnswers, matchSelections]);

  const allQuizAnswered = lesson.quiz.every(
    (q) => (assembledQuizAnswers[q.id] ?? '').trim().length > 0
  );

  const handleSubmitQuiz = () => {
    const graded = gradeZeroToA1Quiz(lesson.quiz, assembledQuizAnswers);
    setGradeResult(graded);
    onCompleteLesson(lesson, graded.scorePercent);
  };

  const handleRetryQuiz = () => {
    setChoiceAnswers({});
    setMatchSelections({});
    setGradeResult(null);
  };

  const effectivePassed = Boolean(
    isCompleted || (gradeResult && gradeResult.passed)
  );
  const displayedScore = gradeResult
    ? gradeResult.scorePercent
    : savedScore;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className="rounded-2xl border bg-white dark:bg-[#0F172A] p-5 sm:p-7 shadow-sm space-y-4 overflow-hidden relative"
        style={{ borderColor: `${primaryHex}40` }}
      >
        <div
          className="absolute top-0 left-0 right-0 h-1.5"
          style={{ backgroundColor: primaryHex }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-2 text-xs font-bold hover:underline whitespace-nowrap"
            style={{ color: primaryHex }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Lessons</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold font-mono-nums">
            <span
              className="px-2.5 py-1 rounded-lg text-white"
              style={{ backgroundColor: primaryHex }}
            >
              Step {lesson.stepNumber} · Lesson {lesson.lessonCode} ({lesson.cefr})
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
              +{lesson.xp_reward} XP
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
              {BEGINNER_PASS_SCORE}%+ to Pass
            </span>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
            style={{ backgroundColor: `${primaryHex}18` }}
            aria-hidden="true"
          >
            {lesson.icon}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
              {lesson.title}
            </h1>
            <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
              {lesson.subtitle} · {lesson.durationMinutes} min
            </div>
            <p className="mt-2.5 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              {lesson.intro}
            </p>
          </div>
        </div>

        {lesson.sound_focus.length > 0 && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-50/80 dark:bg-amber-950/25 px-4 py-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Key Sounds Focus:</span>
            {lesson.sound_focus.map((sound) => (
              <span
                key={sound}
                className="font-mono font-bold px-2 py-0.5 rounded bg-amber-400/25 text-amber-950 dark:text-amber-100"
              >
                {sound}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 4-Screen Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Lesson learning steps"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800/80"
      >
        {[
          { id: 'learn', label: `1. Learn (${lesson.learn.length})`, icon: BookOpen },
          { id: 'listen', label: `2. Listen (${lesson.listen.length})`, icon: Headphones },
          { id: 'quiz', label: `3. Quiz (${lesson.quiz.length})`, icon: Award },
          { id: 'review', label: '4. Speak & Review', icon: Mic },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = screen === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setScreen(tab.id as PlayerScreen)}
              style={active ? { backgroundColor: primaryHex } : undefined}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                active
                  ? 'text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SCREEN 1: LEARN */}
      {screen === 'learn' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lesson.learn.map((item, idx) => (
              <div
                key={`${item.en}_${idx}`}
                className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-5 flex flex-col justify-between gap-4 shadow-sm"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {item.cue_icon && (
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                          style={{ backgroundColor: `${primaryHex}14` }}
                          aria-hidden="true"
                        >
                          {item.cue_icon}
                        </span>
                      )}
                      <div>
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Card {idx + 1}
                        </div>
                        <h2 className="mt-0.5 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                          {item.en}
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSpeak(`learn_${idx}`, item.audio_text, 1.0)}
                        style={{ backgroundColor: primaryHex }}
                        className="min-h-[38px] px-3 rounded-xl hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>{speakingId === `learn_${idx}` ? 'Playing...' : 'Listen'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSpeak(`learn_slow_${idx}`, item.audio_text, 0.7)}
                        className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                      >
                        0.7x
                      </button>
                    </div>
                  </div>

                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {item.meaning}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: primaryHex }}>
                    Say it: {item.pronunciation}
                  </div>
                  {item.special_sounds && item.special_sounds.length > 0 && (
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                      Focus Sounds: {item.special_sounds.join(', ')}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {item.example_en}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {item.example_cue}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setScreen('listen')}
              style={{ backgroundColor: primaryHex }}
              className="min-h-[46px] px-6 py-3 rounded-2xl hover:opacity-90 text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
            >
              <span>Continue to Listening</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 2: LISTEN */}
      {screen === 'listen' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-teal-500/30 bg-teal-50/70 dark:bg-teal-950/25 p-4 text-xs sm:text-sm font-semibold text-teal-900 dark:text-teal-200">
            Tap Listen to hear clear native pronunciation. Use 0.7x Slow anytime you want to hear each sound slowly.
          </div>

          <div className="space-y-3.5">
            {lesson.listen.map((item, idx) => {
              const revealed = Boolean(revealedListenIds[item.id]);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Audio {idx + 1}
                    </div>
                    <div className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
                      {item.hint}
                    </div>
                    {revealed ? (
                      <div className="mt-2 rounded-xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-sky-300">
                        {item.audio_text}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedListenIds((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="text-xs font-bold hover:underline"
                        style={{ color: primaryHex }}
                      >
                        Show Text
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSpeak(`listen_${item.id}`, item.audio_text, 1.0)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>{speakingId === `listen_${item.id}` ? 'Playing...' : 'Listen'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSpeak(`listen_slow_${item.id}`, item.audio_text, 0.7)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      0.7x Slow
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between items-center gap-3">
            <button
              type="button"
              onClick={() => setScreen('learn')}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              Review Cards
            </button>
            <button
              type="button"
              onClick={() => setScreen('quiz')}
              style={{ backgroundColor: primaryHex }}
              className="min-h-[46px] px-6 py-3 rounded-2xl hover:opacity-90 text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
            >
              <span>Start Quiz ({BEGINNER_PASS_SCORE}%+ to Pass)</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 3: QUIZ (80%+ Passing Threshold) */}
      {screen === 'quiz' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-5 sm:p-8 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                Lesson {lesson.lessonCode} Quiz
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Score at least{' '}
                <span className="font-mono-nums font-bold" style={{ color: primaryHex }}>
                  {BEGINNER_PASS_SCORE}%
                </span>{' '}
                to unlock the next lesson.
              </p>
            </div>

            {displayedScore !== null && (
              <div
                className={`font-mono-nums text-sm font-bold px-3.5 py-2 rounded-xl border ${
                  displayedScore >= BEGINNER_PASS_SCORE
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                Score: {displayedScore}% {displayedScore >= BEGINNER_PASS_SCORE ? '✓ Passed' : '· Try Again'}
              </div>
            )}
          </div>

          <div className="space-y-5">
            {lesson.quiz.map((q, qIdx) => {
              const submitted = Boolean(gradeResult);
              const qCorrect = gradeResult?.results[q.id];

              return (
                <div
                  key={q.id}
                  className="rounded-2xl bg-slate-50 dark:bg-[#0B1222] border border-slate-200/90 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.question}
                    </div>
                    {submitted && (
                      <span
                        className={`text-xs font-bold whitespace-nowrap ${
                          qCorrect
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {qCorrect ? '✓ Correct' : '✕ Incorrect'}
                      </span>
                    )}
                  </div>

                  {q.type === 'match_pairs' && q.pairs ? (
                    <div className="space-y-2.5">
                      {q.pairs.map((pair) => {
                        const selectedVal = matchSelections[q.id]?.[pair.en] ?? '';
                        const matchChoices = getSortedMatchOptions(q);
                        return (
                          <div
                            key={pair.en}
                            className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                              {pair.en}
                            </span>
                            <select
                              aria-label={`Match clue for ${pair.en}`}
                              disabled={submitted}
                              value={selectedVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMatchSelections((prev) => ({
                                  ...prev,
                                  [q.id]: {
                                    ...(prev[q.id] ?? {}),
                                    [pair.en]: val,
                                  },
                                }));
                              }}
                              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1222] text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              <option value="">-- Choose match --</option>
                              {matchChoices.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                      {submitted && !qCorrect && (
                        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 pt-1">
                          Correct answers: {q.pairs.map((p) => `${p.en} = ${p.meaning}`).join(' · ')}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {(q.options ?? []).map((opt) => {
                        const selected = choiceAnswers[q.id] === opt;
                        const isAnswer = opt === q.answer;
                        let cls =
                          'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-slate-800 dark:text-slate-200 hover:border-slate-400';

                        if (submitted) {
                          if (isAnswer) {
                            cls =
                              'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                          } else if (selected) {
                            cls =
                              'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200';
                          }
                        } else if (selected) {
                          cls =
                            'border-indigo-600 bg-indigo-600/10 text-indigo-700 dark:text-indigo-300';
                        }

                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={submitted}
                            onClick={() =>
                              setChoiceAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-left text-xs sm:text-sm font-semibold transition-colors ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {gradeResult && (
            <div
              role="status"
              className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                gradeResult.passed
                  ? 'border-emerald-500/45 bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                  : 'border-rose-500/45 bg-rose-50/90 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200'
              }`}
            >
              <div className="flex items-start gap-3">
                {gradeResult.passed ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-display font-bold text-base">
                    {gradeResult.passed
                      ? `Well done! You scored ${gradeResult.scorePercent}% (${gradeResult.correctCount}/${gradeResult.totalCount})`
                      : `You scored ${gradeResult.scorePercent}% (${gradeResult.correctCount}/${gradeResult.totalCount})`}
                  </div>
                  <div className="text-xs sm:text-sm font-medium mt-0.5">
                    {gradeResult.passed
                      ? `Lesson passed (+${lesson.xp_reward} XP)! Continue to Speak & Review or open the next lesson.`
                      : `You need ${BEGINNER_PASS_SCORE}%+ to unlock the next lesson. Try again!`}
                  </div>
                </div>
              </div>

              {gradeResult.passed && (
                <button
                  type="button"
                  onClick={() => setScreen('review')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <span>Speak &amp; Review</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            {!gradeResult ? (
              <button
                type="button"
                disabled={!allQuizAnswered}
                onClick={handleSubmitQuiz}
                style={{ backgroundColor: primaryHex }}
                className="min-h-[46px] px-6 py-3 rounded-2xl hover:opacity-90 disabled:opacity-45 text-white font-display font-bold text-sm shadow-sm whitespace-nowrap"
              >
                Check Answers
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRetryQuiz}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try Quiz Again</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* SCREEN 4: REVIEW & SPEAK */}
      {screen === 'review' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <Mic className="w-4 h-4" />
              <span>Screen 4 · Speak &amp; Review</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {lesson.review_prompt.instruction}
            </h2>
          </div>

          <div
            className="rounded-2xl border p-5 sm:p-6 space-y-3"
            style={{
              borderColor: `${primaryHex}35`,
              backgroundColor: `${primaryHex}0A`,
            }}
          >
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              &ldquo;{lesson.review_prompt.en}&rdquo;
            </div>
            <div className="text-sm font-semibold" style={{ color: primaryHex }}>
              Pronunciation: {lesson.review_prompt.pronunciation}
            </div>
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {lesson.review_prompt.cue}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  handleSpeak('review_speak', lesson.review_prompt.audio_text, 1.0)
                }
                style={{ backgroundColor: primaryHex }}
                className="min-h-[42px] px-4 py-2 rounded-xl hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                <span>{speakingId === 'review_speak' ? 'Playing...' : 'Listen & Repeat'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSpeak('review_speak_slow', lesson.review_prompt.audio_text, 0.7)
                }
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap"
              >
                0.7x Slow
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Back to Lessons
            </button>

            {effectivePassed && nextLesson && onOpenLessonById ? (
              <button
                type="button"
                onClick={() => onOpenLessonById(nextLesson.id)}
                className="min-h-[46px] px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm inline-flex items-center gap-2 shadow-sm whitespace-nowrap"
              >
                <span>Next Lesson ({nextLesson.lessonCode})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : !effectivePassed ? (
              <button
                type="button"
                onClick={() => setScreen('quiz')}
                className="min-h-[46px] px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Pass Quiz ({BEGINNER_PASS_SCORE}%+) to Unlock Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
