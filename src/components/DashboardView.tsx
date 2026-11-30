import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  GraduationCap,
  Layers,
  Megaphone,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  Wrench,
} from 'lucide-react';
import { getWordOfTheDay, WEEKLY_CHALLENGES } from '../data/platformData';
import { generatePersonalizedDrill, type AiTutorExerciseResponse } from '../services/aiService';
import { speakText } from '../services/audioService';
import type {
  AssessmentReport,
  LeaderboardEntry,
  LessonModule,
  LessonProgressRecord,
  PlatformAnnouncement,
  StudentProfile,
  TargetLanguage,
  VocabProgressRecord,
} from '../types/lingua';
import { CEFR_LABELS, CEFR_ORDER } from '../utils/assessmentEngine';
import {
  computeDashboardStats,
  computeEffectiveCefrLevel,
  generateTutorRecommendation,
} from '../utils/progressionEngine';
import { BADGE_CATALOG, getEffectiveTier } from '../utils/subscriptionEngine';
import { AnimatedProgressRing, GeometricAcademyArt, WeeklyStudyChart } from './AbstractVisuals';

export type AppNavTab =
  | 'home'
  | 'roadmaps'
  | 'learn'
  | 'conversation'
  | 'vocabulary'
  | 'rooms'
  | 'exams'
  | 'community'
  | 'tools'
  | 'pro'
  | 'admin'
  | 'profile';

interface DashboardViewProps {
  profile: StudentProfile;
  lessons: LessonModule[];
  lessonProgress: Record<string, LessonProgressRecord>;
  vocabProgress: Record<string, VocabProgressRecord>;
  assessments: AssessmentReport[];
  announcements?: PlatformAnnouncement[];
  leaderboard?: LeaderboardEntry[];
  certificatesCount?: number;
  isAdmin?: boolean;
  onSwitchLanguage: (lang: TargetLanguage) => void;
  onOpenLesson: (lessonId: string) => void;
  onNavigateTab: (tab: AppNavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  lessons,
  lessonProgress,
  vocabProgress,
  assessments,
  announcements = [],
  leaderboard = [],
  certificatesCount = 0,
  isAdmin = false,
  onSwitchLanguage,
  onOpenLesson,
  onNavigateTab,
}) => {
  const effectiveTier = getEffectiveTier(profile);
  const wotdEn = getWordOfTheDay('english');
  const wotdAr = getWordOfTheDay('arabic');
  const stats = computeDashboardStats(lessons, lessonProgress, vocabProgress);
  const englishCurrent = computeEffectiveCefrLevel(
    profile.englishLevel,
    lessons,
    lessonProgress,
    'english'
  );
  const arabicCurrent = computeEffectiveCefrLevel(
    profile.arabicLevel,
    lessons,
    lessonProgress,
    'arabic'
  );
  const currentLevel = profile.targetLanguage === 'english' ? englishCurrent : arabicCurrent;

  const recommendation = generateTutorRecommendation(
    profile,
    lessons,
    lessonProgress,
    vocabProgress,
    assessments
  );

  const [drill, setDrill] = useState<AiTutorExerciseResponse | null>(null);
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillError, setDrillError] = useState('');
  const [drillChoice, setDrillChoice] = useState<number | null>(null);

  const levelPct = Math.round(((CEFR_ORDER.indexOf(currentLevel) + 1) / CEFR_ORDER.length) * 100);
  const dailyGoalPct = Math.min(100, Math.round(((profile.weeklyMinutes[6] || 15) / 30) * 100));

  const masteredWordsList = Object.values(vocabProgress)
    .filter((v) => v.mastery >= 70)
    .map((v) => v.wordId);

  const handleGenerateAiDrill = async () => {
    setDrillLoading(true);
    setDrillError('');
    setDrillChoice(null);
    try {
      const generated = await generatePersonalizedDrill({
        language: profile.targetLanguage,
        cefrLevel: currentLevel,
        explanationLanguage: profile.explanationLanguage,
        weakArea: recommendation.weakestSkill,
        masteredWords: masteredWordsList,
        goal: profile.goals[0] ?? 'Everyday fluency & career readiness',
      });
      setDrill(generated);
    } catch (err) {
      setDrillError(err instanceof Error ? err.message : 'Unable to reach AI Teacher right now.');
    } finally {
      setDrillLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Announcement Banner */}
      {announcements.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-indigo-200 dark:border-indigo-500/35 bg-gradient-to-r from-indigo-50 via-violet-50 to-sky-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-sky-950/30 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Megaphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-1" />
            <div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                {announcements[0].title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {announcements[0].body}
              </p>
            </div>
          </div>
          {effectiveTier === 'free' && !isAdmin && (
            <button
              type="button"
              onClick={() => onNavigateTab('pro')}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-sm"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Pro · $5/mo</span>
            </button>
          )}
        </motion.div>
      )}

      {/* Hero Greeting & Vibrant Actions */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 sm:p-7 shadow-sm"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <span>{profile.targetLanguage === 'arabic' ? 'Arabic · الفُصحى Track' : 'English Track'}</span>
              <span>·</span>
              <span>CEFR {currentLevel} ({CEFR_LABELS[currentLevel]})</span>
              <span>·</span>
              <span className={effectiveTier === 'pro' || isAdmin ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                {isAdmin ? 'Owner Free Pro' : effectiveTier === 'pro' ? 'Pro Active' : 'Free Plan'}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Welcome back, {profile.fullName}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {profile.explanationLanguage === 'somali'
                ? recommendation.somaliGuidance
                : recommendation.guidance}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {recommendation.nextLesson && (
                <button
                  type="button"
                  onClick={() => onOpenLesson(recommendation.nextLesson!.id)}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 hover:from-indigo-500 hover:via-violet-500 hover:to-blue-500 text-white font-display font-extrabold text-sm shadow-md"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Continue: {recommendation.nextLesson.cefrLevel} Stage</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigateTab('roadmaps')}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-display font-extrabold text-sm shadow-md"
              >
                <Compass className="w-4 h-4" />
                <span>Open Roadmaps</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('conversation')}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 font-display font-bold text-sm"
              >
                <MessageSquare className="w-4 h-4" />
                <span>AI Partner</span>
              </button>

              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-1 bg-slate-50 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => onSwitchLanguage('english')}
                  className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    profile.targetLanguage === 'english'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchLanguage('arabic')}
                  className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    profile.targetLanguage === 'arabic'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  العربية
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col items-center gap-4">
            <div className="w-full">
              <GeometricAcademyArt />
            </div>
            <div className="flex items-center justify-around w-full gap-4">
              <div className="flex flex-col items-center gap-1.5">
                <AnimatedProgressRing
                  percent={dailyGoalPct}
                  label="Daily Goal"
                  accentColor="#10B981"
                  size={96}
                />
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 font-mono-nums">
                  {profile.weeklyMinutes[6] || 15}/30 min
                </span>
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <AnimatedProgressRing
                  percent={levelPct}
                  label="CEFR Path"
                  accentColor="#4F46E5"
                  size={96}
                />
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Level {currentLevel}
                </span>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Colorful Quick-Access Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateTab('roadmaps')}
          className="text-left rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-gradient-to-br from-emerald-50 to-teal-50/70 dark:from-emerald-950/35 dark:to-slate-900 p-4 hover:shadow-md transition"
        >
          <Compass className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          <div className="mt-2.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            A1–C2 Roadmaps
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Track milestones &amp; Owner stages
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('vocabulary')}
          className="text-left rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-50 to-blue-50/70 dark:from-indigo-950/35 dark:to-slate-900 p-4 hover:shadow-md transition"
        >
          <Layers className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          <div className="mt-2.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            Vocabulary Flashcards
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Words with Somali meaning &amp; audio
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('rooms')}
          className="text-left rounded-2xl border border-violet-200 dark:border-violet-500/30 bg-gradient-to-br from-violet-50 to-fuchsia-50/70 dark:from-violet-950/35 dark:to-slate-900 p-4 hover:shadow-md transition"
        >
          <Radio className="w-6 h-6 text-violet-600 dark:text-violet-400" />
          <div className="mt-2.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            Live Speaking Rooms
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Real-time peer English &amp; Arabic
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('exams')}
          className="text-left rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-gradient-to-br from-amber-50 to-orange-50/70 dark:from-amber-950/35 dark:to-slate-900 p-4 hover:shadow-md transition"
        >
          <GraduationCap className="w-6 h-6 text-amber-600 dark:text-amber-400" />
          <div className="mt-2.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            Exams &amp; Certificates
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {certificatesCount} verified certificates
          </div>
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Active Streak &amp; XP</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
            {profile.streakDays}d · {profile.xpPoints.toLocaleString()} XP
          </div>
          <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
            {profile.badges.length} badges unlocked
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Lessons Completed</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.completedLessonsCount} / {lessons.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {stats.offlineSavedCount} saved offline
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Vocabulary Mastered</span>
            <Layers className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.vocabularyLearnedCount} words
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {recommendation.unlearnedVocabCount} ready to practice
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Average Exam Score</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono-nums text-2xl font-extrabold text-slate-900 dark:text-white">
            {stats.averageTestScore > 0 ? `${stats.averageTestScore}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            70%+ passes each stage
          </div>
        </div>
      </div>

      {/* Word of the Day (English & Arabic) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900/75 p-5 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Word of the Day · English ({wotdEn.cefrLevel})
              </span>
              <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {wotdEn.word}{' '}
                <span className="text-xs font-mono-nums text-slate-500 font-normal">
                  {wotdEn.phoneticOrTashkeel}
                </span>
              </h3>
              <p className="text-sm font-bold text-amber-600 dark:text-amber-300 mt-0.5">
                Somali: {wotdEn.somaliMeaning}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
                “{wotdEn.exampleSentence}”
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakText(`${wotdEn.word}. ${wotdEn.exampleSentence}`, 'english')}
              className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition"
              title="Listen to pronunciation"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-slate-900/75 p-5 flex flex-col justify-between gap-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                كَلِمَةُ اليَوْمِ · Arabic ({wotdAr.cefrLevel})
              </span>
              <h3 dir="rtl" className="mt-1 font-arabic text-xl font-bold text-slate-900 dark:text-white text-right">
                {wotdAr.word}
              </h3>
              <p className="text-sm font-bold text-amber-600 dark:text-amber-300 mt-0.5">
                Somali: {wotdAr.somaliMeaning}
              </p>
              <p dir="rtl" className="font-arabic text-xs text-slate-600 dark:text-slate-400 mt-1 text-right">
                {wotdAr.exampleSentence}
              </p>
            </div>
            <button
              type="button"
              onClick={() => speakText(`${wotdAr.word}. ${wotdAr.exampleSentence}`, 'arabic')}
              className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition"
              title="Listen to Arabic pronunciation"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Weekly Activity Chart & AI Drill */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1">
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Weekly Practice Momentum
              </h2>
              <span className="font-mono-nums text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {profile.weeklyMinutes.reduce((a, b) => a + b, 0)} min
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              Consistent 15-minute daily practice builds natural fluency.
            </p>
          </div>
          <WeeklyStudyChart minutes={profile.weeklyMinutes} />
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <div>
                <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                  Personalized AI Practice Drill
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Targeted at your focus area: {recommendation.weakestSkill}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGenerateAiDrill}
              disabled={drillLoading}
              className="whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-extrabold shadow-sm"
            >
              {drillLoading ? 'Generating...' : drill ? 'New AI Drill' : 'Generate Fresh Drill'}
            </button>
          </div>

          {drillError && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              {drillError}
            </div>
          )}

          {drill ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {drill.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  {drill.conceptExplanation}
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-2 font-semibold">
                  Somali Tip: {drill.somaliTip}
                </p>
              </div>

              <p className="text-sm font-bold text-slate-900 dark:text-white">{drill.question}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {drill.options.map((opt, i) => {
                  const chosen = drillChoice === i;
                  const isCorrect = i === drill.correctIndex;
                  const revealed = drillChoice !== null;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={revealed}
                      onClick={() => setDrillChoice(i)}
                      className={`p-3 rounded-xl border text-left text-xs font-bold transition ${
                        revealed
                          ? isCorrect
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                            : chosen
                            ? 'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                            : 'border-slate-200 dark:border-slate-800 opacity-60'
                          : 'border-slate-200 dark:border-slate-800 hover:border-indigo-500'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {drillChoice !== null && (
                <p className="text-xs text-indigo-700 dark:text-indigo-300 font-semibold">
                  {drill.answerExplanation}
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center">
              <Target className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                Ready for a personalized {currentLevel} mini-exercise?
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Click Generate Fresh Drill for a new question without repeating mastered words.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Weekly Challenges, Badges & Live Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Weekly Learning Challenges &amp; Badges
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('tools')}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 hover:underline"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Tools Hub</span>
            </button>
          </div>
          <div className="space-y-3">
            {WEEKLY_CHALLENGES.map((ch) => {
              const currentVal =
                ch.metric === 'vocab'
                  ? stats.vocabularyLearnedCount
                  : ch.metric === 'lessons'
                  ? stats.completedLessonsCount
                  : profile.streakDays;
              const pct = Math.min(100, Math.round((currentVal / ch.targetCount) * 100));
              return (
                <div key={ch.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {profile.explanationLanguage === 'somali' ? ch.somaliTitle : ch.title}
                    </span>
                    <span className="font-mono-nums text-indigo-600 dark:text-indigo-400 font-bold">
                      {Math.min(currentVal, ch.targetCount)} / {ch.targetCount} · +{ch.xpReward} XP
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2">
            {BADGE_CATALOG.slice(0, 6).map((b) => {
              const earned = profile.badges.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={`p-2.5 rounded-xl border text-center ${
                    earned
                      ? 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-800 opacity-50'
                  }`}
                >
                  <div className="text-[11px] font-bold truncate">{b.title}</div>
                  <div className="text-[10px] font-mono-nums">{earned ? 'Earned' : `+${b.xpReward} XP`}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Global Community Leaderboard
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('community')}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Join Community
            </button>
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Sign in with Email or Google to sync your XP and appear on the live community leaderboard.
            </p>
          ) : (
            <div className="space-y-2">
              {leaderboard.slice(0, 5).map((entry, idx) => (
                <div
                  key={entry.uid}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono-nums font-extrabold text-slate-500 w-5">#{idx + 1}</span>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{entry.displayName}</div>
                      <div className="text-slate-500">
                        EN {entry.englishLevel} · AR {entry.arabicLevel} · {entry.streakDays}d streak
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-nums font-extrabold text-indigo-600 dark:text-indigo-400">
                    {entry.xpPoints.toLocaleString()} XP
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
