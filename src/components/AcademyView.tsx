import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Crown,
  FileText,
  GraduationCap,
  Lock,
  MessageSquare,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { ALL_LESSONS } from '../data/curriculum';
import { speakText } from '../services/audioService';
import type {
  CourseTrack,
  LessonModule,
  LessonProgressRecord,
  StudentProfile,
  VocabItem,
} from '../types/lingua';
import { CEFR_LABELS } from '../utils/assessmentEngine';
import {
  cefrToTrack,
  getDailyNewWords,
  getLessonsForLanguage,
  isLessonUnlocked,
  PASSING_SCORE,
} from '../utils/progressionEngine';
import { canAccessLesson, getEffectiveTier } from '../utils/subscriptionEngine';

interface AcademyViewProps {
  profile: StudentProfile;
  lessons?: LessonModule[];
  isAdmin?: boolean;
  selectedTrack?: CourseTrack;
  onChangeTrack?: (track: CourseTrack) => void;
  lessonProgress: Record<string, LessonProgressRecord>;
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string | null) => void;
  onCompleteExam: (lesson: LessonModule, quizScore: number) => void;
  onReviewWord: (word: VocabItem) => void;
  onOpenUpgrade: () => void;
  onOpenAdmin?: () => void;
}

type LessonTab = 'grammar' | 'vocabulary' | 'sentences' | 'verbs' | 'quiz';

const TRACK_FILTERS: { id: 'all' | CourseTrack; label: string }[] = [
  { id: 'all', label: 'All Levels' },
  { id: 'beginner', label: 'Beginner (Free)' },
  { id: 'intermediate', label: 'Intermediate (Pro)' },
  { id: 'advanced', label: 'Advanced (Pro)' },
];

export const AcademyView: React.FC<AcademyViewProps> = ({
  profile,
  lessons: catalogLessons = ALL_LESSONS,
  isAdmin = false,
  selectedTrack = 'beginner',
  onChangeTrack,
  lessonProgress,
  selectedLessonId,
  onSelectLesson,
  onCompleteExam,
  onReviewWord,
  onOpenUpgrade,
  onOpenAdmin,
}) => {
  const [filterTrack, setFilterTrack] = useState<'all' | CourseTrack>(selectedTrack);
  const [activeTab, setActiveTab] = useState<LessonTab>('grammar');
  const [speakingTextId, setSpeakingTextId] = useState<string | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [lastExamScore, setLastExamScore] = useState<number | null>(null);

  useEffect(() => {
    setFilterTrack(selectedTrack);
  }, [selectedTrack]);

  const effectiveTier = isAdmin ? 'pro' : getEffectiveTier(profile);
  const placedLevel = profile.englishLevel;
  const lessons = getLessonsForLanguage(catalogLessons, 'english');

  const rawActiveLesson = lessons.find((l) => l.id === selectedLessonId) ?? null;
  const activeLesson =
    rawActiveLesson && canAccessLesson(rawActiveLesson, effectiveTier) ? rawActiveLesson : null;

  const visibleLessons =
    filterTrack === 'all'
      ? lessons
      : lessons.filter((l) => cefrToTrack(l.cefrLevel) === filterTrack);

  const allVocabPool = lessons.flatMap((l) => l.vocabulary);
  const dailyWords = getDailyNewWords(allVocabPool, 4);

  const handleOpenLesson = (lesson: LessonModule) => {
    const existing = lessonProgress[lesson.id];
    setActiveTab('grammar');
    setExamAnswers({});
    setExamSubmitted(false);
    setLastExamScore(existing?.completed ? existing.quizScore : null);
    onSelectLesson(lesson.id);
  };

  const handleSpeak = async (id: string, text: string, rate = 1.0) => {
    setSpeakingTextId(id);
    try {
      await speakText(text, 'english', rate);
    } finally {
      setSpeakingTextId(null);
    }
  };

  const handleSubmitExercises = (lesson: LessonModule) => {
    const total = lesson.examQuestions.length;
    let correct = 0;
    for (const q of lesson.examQuestions) {
      if (examAnswers[q.id] === q.correctIndex) correct += 1;
    }
    const score = Math.round((correct / total) * 100);
    setExamSubmitted(true);
    setLastExamScore(score);
    onCompleteExam(lesson, score);
  };

  if (!activeLesson) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              English Lessons
            </h1>
            <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
              Free Beginner lessons with pronunciations, easy grammar, daily sentences, and exercises.
            </p>
          </div>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
            >
              <Sparkles className="w-4 h-4" />
              <span>Add Lesson in Owner Studio</span>
            </button>
          )}
        </div>

        {/* New Words Every Day Strip */}
        {dailyWords.length > 0 && (
          <section
            aria-label="New words for today"
            className="rounded-3xl border border-blue-500/25 bg-gradient-to-br from-blue-50/75 via-white to-teal-50/50 dark:from-[#0E1B3A] dark:via-[#0F172A] dark:to-[#0C2029] p-5 sm:p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    New Words for Today
                  </h2>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Tap Listen or Slow to hear clear daily pronunciation.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Updated Daily · Free
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {dailyWords.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-white dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800/90 p-4 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                          {item.word}
                        </div>
                        <div className="text-xs font-bold text-[#1D4ED8] dark:text-sky-400">
                          {item.pronunciationGuide || item.phonetic}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleSpeak(`dw_${item.id}`, item.audioText, 1.0);
                          onReviewWord(item);
                        }}
                        aria-label={`Pronounce ${item.word}`}
                        className="min-h-[36px] min-w-[36px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white flex items-center justify-center shrink-0"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                      {item.somaliMeaning}
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.exampleSentence}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      handleSpeak(`dw_slow_${item.id}`, item.word, 0.72);
                      onReviewWord(item);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-slate-100/90 dark:bg-slate-900 hover:bg-slate-200/90 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 text-left inline-flex items-center justify-between gap-2"
                  >
                    <span className="whitespace-nowrap">{speakingTextId === `dw_slow_${item.id}` ? 'Speaking...' : 'Slow (0.7x)'}</span>
                    <span className="font-mono text-[11px] text-slate-500 truncate">{item.phonetic}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Track Filter Tabs */}
        <div
          role="tablist"
          aria-label="Lesson level filter"
          className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800/80"
        >
          {TRACK_FILTERS.map((tab) => {
            const active = filterTrack === tab.id;
            const activeStyle =
              tab.id === 'beginner'
                ? 'bg-[#1D4ED8] text-white shadow-sm'
                : tab.id === 'intermediate'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : tab.id === 'advanced'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-sm';

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilterTrack(tab.id);
                  if (tab.id !== 'all') onChangeTrack?.(tab.id);
                }}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold transition whitespace-nowrap shrink-0 ${
                  active
                    ? activeStyle
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Lessons Grid */}
        {visibleLessons.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {visibleLessons.map((lesson) => {
              const track = cefrToTrack(lesson.cefrLevel);
              const isProStage = Boolean(lesson.proOnly || track !== 'beginner');
              const stageUnlocked =
                !isProStage || isLessonUnlocked(lesson, catalogLessons, lessonProgress, placedLevel);
              const tierAllowed = canAccessLesson(lesson, effectiveTier);
              const unlocked = stageUnlocked && tierAllowed;
              const prog = lessonProgress[lesson.id];
              const passed = Boolean(prog?.completed && prog.quizScore >= PASSING_SCORE);

              const accentBorder =
                track === 'beginner'
                  ? 'border-blue-500/25 hover:border-blue-500/60'
                  : track === 'intermediate'
                  ? 'border-amber-500/30 hover:border-amber-400/70'
                  : 'border-rose-500/30 hover:border-rose-500/65';

              return (
                <div
                  key={lesson.id}
                  className={`rounded-3xl border p-6 flex flex-col justify-between bg-white dark:bg-[#0F172A] shadow-sm transition-colors duration-150 ${
                    unlocked ? accentBorder : 'border-slate-200/80 dark:border-slate-800/80 opacity-95'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span
                        className={
                          track === 'beginner'
                            ? 'text-blue-600 dark:text-sky-400'
                            : track === 'intermediate'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-rose-400'
                        }
                      >
                        Lesson {lesson.stageOrder} · {track === 'beginner' ? 'Beginner' : track === 'intermediate' ? 'Intermediate' : 'Advanced'} ({lesson.cefrLevel})
                      </span>
                      <div className="flex items-center gap-2 font-mono-nums">
                        <span className={isProStage ? 'text-amber-600 dark:text-amber-400 inline-flex items-center gap-1' : 'text-emerald-600 dark:text-emerald-400'}>
                          {isProStage && <Crown className="w-3.5 h-3.5" />}
                          <span>{isProStage ? 'Pro' : 'Free'}</span>
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400">{lesson.durationMinutes} min</span>
                      </div>
                    </div>

                    <h2 className="mt-2.5 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      {lesson.title}
                    </h2>
                    <p className="mt-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                      {lesson.subtitle}
                    </p>

                    <div className="mt-3 text-xs font-bold text-slate-500 dark:text-slate-400">
                      {lesson.vocabulary.length} Pronounced Words · {lesson.dailySentences?.length ?? lesson.grammarExamples.length} Daily Sentences · {lesson.examQuestions.length} Exercises
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="text-xs font-extrabold">
                      {passed ? (
                        <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Completed ({prog?.quizScore}%)</span>
                        </span>
                      ) : !tierAllowed ? (
                        <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5" />
                          <span>Pro Plan</span>
                        </span>
                      ) : unlocked ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Ready to Study</span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Complete previous lesson first</span>
                        </span>
                      )}
                    </div>

                    {!tierAllowed ? (
                      <button
                        type="button"
                        onClick={onOpenUpgrade}
                        className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Unlock with Pro</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handleOpenLesson(lesson)}
                        className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-extrabold whitespace-nowrap shrink-0 shadow-sm"
                      >
                        {passed ? 'Review Lesson' : unlocked ? 'Start Lesson' : 'Locked'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border-2 border-amber-400/50 bg-gradient-to-br from-amber-50/80 via-white to-red-50/60 dark:from-amber-950/30 dark:via-slate-900 dark:to-red-950/25 p-7 sm:p-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-sm">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <Crown className="w-4 h-4" />
                <span>LinguaMaster Pro Track</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {filterTrack === 'intermediate'
                  ? 'Intermediate Lessons (B1 & B2)'
                  : 'Advanced Lessons (C1 & C2)'}
              </h2>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {effectiveTier === 'pro'
                  ? 'Your Pro membership is active and new lessons published by the Owner appear here automatically.'
                  : 'Unlock Intermediate and Advanced courses with LinguaMaster Pro for $5.00/mo or $50.00/yr.'}
              </p>
            </div>

            {isAdmin && onOpenAdmin ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="min-h-[46px] px-5 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-md"
              >
                <Sparkles className="w-4 h-4" />
                <span>Publish Lesson in Owner Studio</span>
              </button>
            ) : effectiveTier !== 'pro' ? (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="min-h-[46px] px-6 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-md"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade to Pro</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  const allExamAnswered = activeLesson.examQuestions.every((q) => examAnswers[q.id] !== undefined);
  const dailySentences = activeLesson.dailySentences ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <button
            type="button"
            onClick={() => onSelectLesson(null)}
            className="min-h-[40px] inline-flex items-center gap-2 text-xs font-extrabold text-blue-600 dark:text-sky-400 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All Lessons</span>
          </button>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {activeLesson.title}
          </h1>
          <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
            Lesson {activeLesson.stageOrder} · {CEFR_LABELS[activeLesson.cefrLevel]} ({activeLesson.cefrLevel}) · {activeLesson.durationMinutes} min
          </p>
        </div>
      </div>

      {/* 5 Clean Fast Lesson Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-100/90 dark:bg-[#0B1222] border border-slate-200/80 dark:border-slate-800/80">
        {[
          { id: 'grammar', label: 'Easy Grammar', icon: BookOpen },
          { id: 'vocabulary', label: `Pronunciations & Words (${activeLesson.vocabulary.length})`, icon: FileText },
          { id: 'sentences', label: `Daily Sentences (${dailySentences.length || activeLesson.grammarExamples.length})`, icon: MessageSquare },
          { id: 'verbs', label: 'Verbs (V1 to V3)', icon: GraduationCap },
          { id: 'quiz', label: `Exercises (${activeLesson.examQuestions.length})`, icon: Award },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as LessonTab)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'grammar' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-8 space-y-6 shadow-sm">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {activeLesson.grammarTopic}
            </h2>
            <p className="mt-2 text-sm sm:text-base font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
              {activeLesson.grammarSummary}
            </p>
          </div>

          <div className="rounded-xl bg-blue-50/75 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-500/25 p-4">
            <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300">Easy Pattern</div>
            <div className="mt-1 font-mono text-sm font-extrabold text-slate-900 dark:text-white">
              {activeLesson.grammarFormula}
            </div>
          </div>

          <div className="space-y-3">
            {activeLesson.grammarExamples.map((ex, i) => (
              <div
                key={ex.target}
                className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 flex-1">
                  <div className="text-base font-bold text-slate-900 dark:text-white">{ex.target}</div>
                  <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Somali: {ex.somali}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSpeak(`gex_${i}`, ex.target, 1.0)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{speakingTextId === `gex_${i}` ? 'Speaking...' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSpeak(`gex_slow_${i}`, ex.target, 0.72)}
                    className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-extrabold whitespace-nowrap"
                  >
                    {speakingTextId === `gex_slow_${i}` ? 'Slow...' : '0.7x Slow'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'vocabulary' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeLesson.vocabulary.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-5 flex flex-col justify-between gap-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {idx + 1}. {item.partOfSpeech} {item.syllables ? `· ${item.syllables}` : ''}
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    {item.word}
                  </h3>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-[#1D4ED8] dark:text-sky-400">
                      Say: {item.pronunciationGuide || item.word}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {item.phonetic}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-amber-600 dark:text-amber-400 mt-1.5">
                    {item.somaliMeaning}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      handleSpeak(item.id, item.audioText, 1.0);
                      onReviewWord(item);
                    }}
                    aria-label={`Pronounce ${item.word}`}
                    className="min-h-[40px] px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{speakingTextId === item.id ? 'Playing...' : 'Say'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSpeak(`${item.id}_slow`, item.word, 0.7);
                      onReviewWord(item);
                    }}
                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    {speakingTextId === `${item.id}_slow` ? 'Slow...' : '0.7x'}
                  </button>
                </div>
              </div>
              <p className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-sm font-medium text-slate-700 dark:text-slate-300">
                {item.exampleSentence}
              </p>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'sentences' && (
        <div className="space-y-4">
          {(dailySentences.length > 0
            ? dailySentences
            : activeLesson.grammarExamples.map((ex, i) => ({
                id: `fallback_ds_${i}`,
                situation: `Daily Example ${i + 1}`,
                english: ex.target,
                somali: ex.somali,
                pronunciationTip: 'Listen first and repeat slowly aloud.',
              }))
          ).map((sent, idx) => (
            <div
              key={sent.id}
              className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="space-y-1.5 flex-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {idx + 1}. {sent.situation}
                </div>
                <div className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  {sent.english}
                </div>
                <div className="text-xs font-bold text-[#1D4ED8] dark:text-sky-400">
                  Pronunciation: {sent.pronunciationTip}
                </div>
                <div className="text-xs sm:text-sm font-semibold text-amber-600 dark:text-amber-400">
                  Somali: {sent.somali}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSpeak(`ds_${sent.id}`, sent.english, 1.0)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{speakingTextId === `ds_${sent.id}` ? 'Speaking...' : 'Listen'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSpeak(`ds_slow_${sent.id}`, sent.english, 0.72)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-extrabold whitespace-nowrap"
                >
                  {speakingTextId === `ds_slow_${sent.id}` ? 'Slow...' : '0.7x Slow'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'verbs' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-6 overflow-x-auto shadow-sm">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white mb-4">
            {activeLesson.verbTitle}
          </h2>
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-extrabold text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4">V1 (Base)</th>
                <th className="py-3 pr-4">V2 (Past)</th>
                <th className="py-3 pr-4">V3 (Participle)</th>
                <th className="py-3 pr-4">Somali Meaning</th>
                <th className="py-3 text-right">Listen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {activeLesson.verbEntries.map((row) => (
                <tr key={row.baseForm}>
                  <td className="py-3.5 pr-4 font-extrabold text-slate-900 dark:text-white">{row.baseForm}</td>
                  <td className="py-3.5 pr-4 text-blue-600 dark:text-blue-400 font-bold">{row.pastForm}</td>
                  <td className="py-3.5 pr-4 text-rose-600 dark:text-rose-400 font-bold">{row.participleForm}</td>
                  <td className="py-3.5 pr-4 font-semibold text-amber-700 dark:text-amber-300">{row.somaliMeaning}</td>
                  <td className="py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        handleSpeak(
                          `verb_${row.baseForm}`,
                          `${row.baseForm}, ${row.pastForm.replace(/\/.*\//g, '')}, ${row.participleForm.replace(/\/.*\//g, '')}`,
                          0.85
                        )
                      }
                      className="min-h-[36px] px-3 rounded-lg bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-sky-400 text-xs font-extrabold inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{speakingTextId === `verb_${row.baseForm}` ? 'Playing...' : 'Say'}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'quiz' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200/90 dark:border-slate-800/90 p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Lesson Exercises
              </h2>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                Answer every exercise and check explanations right away (70% passes the lesson).
              </p>
            </div>
            {lastExamScore !== null && (
              <div
                className={`font-mono-nums text-sm font-extrabold ${
                  lastExamScore >= PASSING_SCORE
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                Score: {lastExamScore}% {lastExamScore >= PASSING_SCORE ? '· Passed' : '· Try Again'}
              </div>
            )}
          </div>

          <div className="space-y-5">
            {activeLesson.examQuestions.map((q, qIdx) => {
              const selectedIdx = examAnswers[q.id];
              return (
                <div
                  key={q.id}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const selected = selectedIdx === optIdx;
                      const isCorrect = optIdx === q.correctIndex;
                      let cls =
                        'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200';
                      if (examSubmitted) {
                        if (isCorrect)
                          cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                        else if (selected)
                          cls = 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300';
                      } else if (selected) {
                        cls = 'border-blue-500 bg-blue-600/10 text-blue-700 dark:text-blue-300';
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={examSubmitted}
                          onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-left text-xs sm:text-sm font-bold transition-colors ${cls}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {examSubmitted && q.studyTip && (
                    <div className="pt-2 text-xs font-bold text-blue-600 dark:text-sky-400">
                      Tip: {q.studyTip}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={!allExamAnswered || examSubmitted}
              onClick={() => handleSubmitExercises(activeLesson)}
              className="min-h-[46px] px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-extrabold whitespace-nowrap"
            >
              Submit Exercises
            </button>

            {examSubmitted && (
              <button
                type="button"
                onClick={() => {
                  setExamAnswers({});
                  setExamSubmitted(false);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Retake Exercises
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
