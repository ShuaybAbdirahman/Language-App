import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  HandHeart,
  History,
  Home,
  Lock,
  MessageCircle,
  Puzzle,
  ShieldAlert,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  ALL_ZERO_TO_A1_LESSONS,
  BEGINNER_PASS_SCORE,
  BEGINNER_STEPS_META,
  getLessonProgressState,
  getStepProgressSummary,
  getZeroToA1LessonsForStep,
  LOCKED_LESSON_MESSAGE,
} from '../data/beginnerSteps';
import type {
  BeginnerStepColorTheme,
  CourseTrack,
  LessonModule,
  LessonProgressRecord,
  StudentProfile,
  VocabItem,
  ZeroToA1Lesson,
} from '../types/lingua';
import { ZeroToA1Player } from './ZeroToA1Player';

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
  onCompleteBeginnerLesson?: (lesson: ZeroToA1Lesson, quizScore: number) => void;
  onReviewWord: (word: VocabItem) => void;
  onOpenUpgrade: () => void;
  onOpenAdmin?: () => void;
}

interface StepPalette {
  accentHex: string;
  softBgHex: string;
  stripShades: string[];
  badgeBgClass: string;
  badgeTextClass: string;
  softSurfaceClass: string;
  borderClass: string;
  hoverBorderClass: string;
  activeStepBgClass: string;
  buttonClass: string;
  accentTextClass: string;
}

const STEP_PALETTES: Record<BeginnerStepColorTheme, StepPalette> = {
  indigo: {
    accentHex: '#4F46E5',
    softBgHex: '#EEF2FF',
    stripShades: ['#4F46E5', '#6366F1', '#4338CA', '#818CF8', '#3730A3'],
    badgeBgClass: 'bg-indigo-600 text-white',
    badgeTextClass: 'text-indigo-700 dark:text-indigo-300',
    softSurfaceClass: 'bg-[#EEF2FF] dark:bg-indigo-950/35',
    borderClass: 'border-indigo-200 dark:border-indigo-500/35',
    hoverBorderClass: 'hover:border-indigo-400 dark:hover:border-indigo-400',
    activeStepBgClass: 'bg-[#4F46E5] border-[#4F46E5] text-white',
    buttonClass: 'bg-[#4F46E5] hover:bg-indigo-700 text-white',
    accentTextClass: 'text-[#4F46E5] dark:text-indigo-400',
  },
  emerald: {
    accentHex: '#059669',
    softBgHex: '#ECFDF5',
    stripShades: ['#059669', '#10B981', '#047857', '#34D399', '#065F46'],
    badgeBgClass: 'bg-emerald-600 text-white',
    badgeTextClass: 'text-emerald-700 dark:text-emerald-300',
    softSurfaceClass: 'bg-[#ECFDF5] dark:bg-emerald-950/35',
    borderClass: 'border-emerald-200 dark:border-emerald-500/35',
    hoverBorderClass: 'hover:border-emerald-400 dark:hover:border-emerald-400',
    activeStepBgClass: 'bg-[#059669] border-[#059669] text-white',
    buttonClass: 'bg-[#059669] hover:bg-emerald-700 text-white',
    accentTextClass: 'text-[#059669] dark:text-emerald-400',
  },
  amber: {
    accentHex: '#D97706',
    softBgHex: '#FFFBEB',
    stripShades: ['#D97706', '#F59E0B', '#B45309', '#FBBF24', '#92400E'],
    badgeBgClass: 'bg-amber-600 text-white',
    badgeTextClass: 'text-amber-700 dark:text-amber-300',
    softSurfaceClass: 'bg-[#FFFBEB] dark:bg-amber-950/35',
    borderClass: 'border-amber-200 dark:border-amber-500/35',
    hoverBorderClass: 'hover:border-amber-400 dark:hover:border-amber-400',
    activeStepBgClass: 'bg-[#D97706] border-[#D97706] text-white',
    buttonClass: 'bg-[#D97706] hover:bg-amber-700 text-white',
    accentTextClass: 'text-[#D97706] dark:text-amber-400',
  },
  rose: {
    accentHex: '#E11D48',
    softBgHex: '#FFF1F2',
    stripShades: ['#E11D48', '#F43F5E', '#BE123C', '#FB7185', '#9F1239'],
    badgeBgClass: 'bg-rose-600 text-white',
    badgeTextClass: 'text-rose-700 dark:text-rose-300',
    softSurfaceClass: 'bg-[#FFF1F2] dark:bg-rose-950/35',
    borderClass: 'border-rose-200 dark:border-rose-500/35',
    hoverBorderClass: 'hover:border-rose-400 dark:hover:border-rose-400',
    activeStepBgClass: 'bg-[#E11D48] border-[#E11D48] text-white',
    buttonClass: 'bg-[#E11D48] hover:bg-rose-700 text-white',
    accentTextClass: 'text-[#E11D48] dark:text-rose-400',
  },
  sky: {
    accentHex: '#0284C7',
    softBgHex: '#F0F9FF',
    stripShades: ['#0284C7', '#0EA5E9', '#0369A1', '#38BDF8', '#075985'],
    badgeBgClass: 'bg-sky-600 text-white',
    badgeTextClass: 'text-sky-700 dark:text-sky-300',
    softSurfaceClass: 'bg-[#F0F9FF] dark:bg-sky-950/35',
    borderClass: 'border-sky-200 dark:border-sky-500/35',
    hoverBorderClass: 'hover:border-sky-400 dark:hover:border-sky-400',
    activeStepBgClass: 'bg-[#0284C7] border-[#0284C7] text-white',
    buttonClass: 'bg-[#0284C7] hover:bg-sky-700 text-white',
    accentTextClass: 'text-[#0284C7] dark:text-sky-400',
  },
  purple: {
    accentHex: '#7C3AED',
    softBgHex: '#F5F3FF',
    stripShades: ['#7C3AED', '#8B5CF6', '#6D28D9', '#A78BFA', '#5B21B6'],
    badgeBgClass: 'bg-violet-600 text-white',
    badgeTextClass: 'text-violet-700 dark:text-violet-300',
    softSurfaceClass: 'bg-[#F5F3FF] dark:bg-violet-950/35',
    borderClass: 'border-violet-200 dark:border-violet-500/35',
    hoverBorderClass: 'hover:border-violet-400 dark:hover:border-violet-400',
    activeStepBgClass: 'bg-[#7C3AED] border-[#7C3AED] text-white',
    buttonClass: 'bg-[#7C3AED] hover:bg-violet-700 text-white',
    accentTextClass: 'text-[#7C3AED] dark:text-violet-400',
  },
  cyan: {
    accentHex: '#0891B2',
    softBgHex: '#ECFEFF',
    stripShades: ['#0891B2', '#06B6D4', '#0E7490', '#22D3EE', '#155E75'],
    badgeBgClass: 'bg-cyan-600 text-white',
    badgeTextClass: 'text-cyan-700 dark:text-cyan-300',
    softSurfaceClass: 'bg-[#ECFEFF] dark:bg-cyan-950/35',
    borderClass: 'border-cyan-200 dark:border-cyan-500/35',
    hoverBorderClass: 'hover:border-cyan-400 dark:hover:border-cyan-400',
    activeStepBgClass: 'bg-[#0891B2] border-[#0891B2] text-white',
    buttonClass: 'bg-[#0891B2] hover:bg-cyan-700 text-white',
    accentTextClass: 'text-[#0891B2] dark:text-cyan-400',
  },
  orange: {
    accentHex: '#EA580C',
    softBgHex: '#FFF7ED',
    stripShades: ['#EA580C', '#F97316', '#C2410C', '#FB923C', '#9A3412'],
    badgeBgClass: 'bg-orange-600 text-white',
    badgeTextClass: 'text-orange-700 dark:text-orange-300',
    softSurfaceClass: 'bg-[#FFF7ED] dark:bg-orange-950/35',
    borderClass: 'border-orange-200 dark:border-orange-500/35',
    hoverBorderClass: 'hover:border-orange-400 dark:hover:border-orange-400',
    activeStepBgClass: 'bg-[#EA580C] border-[#EA580C] text-white',
    buttonClass: 'bg-[#EA580C] hover:bg-orange-700 text-white',
    accentTextClass: 'text-[#EA580C] dark:text-orange-400',
  },
  pink: {
    accentHex: '#DB2777',
    softBgHex: '#FDF2F8',
    stripShades: ['#DB2777', '#EC4899', '#BE185D', '#F472B6', '#9D174D'],
    badgeBgClass: 'bg-pink-600 text-white',
    badgeTextClass: 'text-pink-700 dark:text-pink-300',
    softSurfaceClass: 'bg-[#FDF2F8] dark:bg-pink-950/35',
    borderClass: 'border-pink-200 dark:border-pink-500/35',
    hoverBorderClass: 'hover:border-pink-400 dark:hover:border-pink-400',
    activeStepBgClass: 'bg-[#DB2777] border-[#DB2777] text-white',
    buttonClass: 'bg-[#DB2777] hover:bg-pink-700 text-white',
    accentTextClass: 'text-[#DB2777] dark:text-pink-400',
  },
  teal: {
    accentHex: '#0F766E',
    softBgHex: '#F0FDFA',
    stripShades: ['#0F766E', '#14B8A6', '#115E59', '#2DD4BF', '#134E4A'],
    badgeBgClass: 'bg-teal-700 text-white',
    badgeTextClass: 'text-teal-700 dark:text-teal-300',
    softSurfaceClass: 'bg-[#F0FDFA] dark:bg-teal-950/35',
    borderClass: 'border-teal-200 dark:border-teal-500/35',
    hoverBorderClass: 'hover:border-teal-400 dark:hover:border-teal-400',
    activeStepBgClass: 'bg-[#0F766E] border-[#0F766E] text-white',
    buttonClass: 'bg-[#0F766E] hover:bg-teal-800 text-white',
    accentTextClass: 'text-[#0F766E] dark:text-teal-400',
  },
};

function getStepIcon(stepNumber: number): React.ComponentType<{ className?: string }> {
  switch (stepNumber) {
    case 1:
      return Volume2;
    case 2:
      return HandHeart;
    case 3:
      return Clock;
    case 4:
      return Home;
    case 5:
      return Puzzle;
    case 6:
      return Briefcase;
    case 7:
      return Compass;
    case 8:
      return MessageCircle;
    case 9:
      return History;
    case 10:
    default:
      return Flag;
  }
}

export const AcademyView: React.FC<AcademyViewProps> = ({
  profile,
  lessonProgress,
  selectedLessonId,
  onSelectLesson,
  onCompleteBeginnerLesson,
}) => {
  const [activeBeginnerStep, setActiveBeginnerStep] = useState<number>(1);
  const [lockedBannerMsg, setLockedBannerMsg] = useState<string>('');
  const [lockedTarget, setLockedTarget] = useState<
    { type: 'step'; stepNumber: number } | { type: 'lesson'; lessonId: string } | null
  >(null);

  const rawBeginnerLesson =
    ALL_ZERO_TO_A1_LESSONS.find((l) => l.id === selectedLessonId) ?? null;
  const beginnerLessonState = rawBeginnerLesson
    ? getLessonProgressState(rawBeginnerLesson, ALL_ZERO_TO_A1_LESSONS, lessonProgress)
    : null;
  const activeBeginnerLesson =
    rawBeginnerLesson && beginnerLessonState?.canOpen ? rawBeginnerLesson : null;

  const handleOpenBeginnerLesson = (lesson: ZeroToA1Lesson) => {
    const state = getLessonProgressState(lesson, ALL_ZERO_TO_A1_LESSONS, lessonProgress);
    if (state.isLocked) {
      setLockedBannerMsg(LOCKED_LESSON_MESSAGE);
      setLockedTarget({ type: 'lesson', lessonId: lesson.id });
      return;
    }
    setLockedBannerMsg('');
    setLockedTarget(null);
    onSelectLesson(lesson.id);
  };

  const handleSelectBeginnerStep = (stepNumber: number) => {
    const summary = getStepProgressSummary(stepNumber, ALL_ZERO_TO_A1_LESSONS, lessonProgress);
    if (summary.isLocked) {
      setLockedBannerMsg(LOCKED_LESSON_MESSAGE);
      setLockedTarget({ type: 'step', stepNumber });
      return;
    }
    setLockedBannerMsg('');
    setLockedTarget(null);
    setActiveBeginnerStep(stepNumber);
  };

  if (activeBeginnerLesson) {
    const lessonIdx = ALL_ZERO_TO_A1_LESSONS.findIndex(
      (l) => l.id === activeBeginnerLesson.id
    );
    const nextCandidate =
      lessonIdx >= 0 && lessonIdx + 1 < ALL_ZERO_TO_A1_LESSONS.length
        ? ALL_ZERO_TO_A1_LESSONS[lessonIdx + 1]
        : null;
    const state = getLessonProgressState(
      activeBeginnerLesson,
      ALL_ZERO_TO_A1_LESSONS,
      lessonProgress
    );
    const stepMeta =
      BEGINNER_STEPS_META.find((s) => s.stepNumber === activeBeginnerLesson.stepNumber) ??
      BEGINNER_STEPS_META[0];

    return (
      <ZeroToA1Player
        lesson={activeBeginnerLesson}
        savedScore={state.savedScore}
        isCompleted={state.isCompleted}
        accentColorTheme={stepMeta.colorTheme}
        nextLesson={
          nextCandidate
            ? {
                id: nextCandidate.id,
                lessonCode: nextCandidate.lessonCode,
                title: nextCandidate.title,
              }
            : null
        }
        onBack={() => onSelectLesson(null)}
        onCompleteLesson={(completedLesson, scorePercent) => {
          onCompleteBeginnerLesson?.(completedLesson, scorePercent);
        }}
        onOpenLessonById={(nextId) => {
          const target = ALL_ZERO_TO_A1_LESSONS.find((l) => l.id === nextId);
          if (target) {
            setActiveBeginnerStep(target.stepNumber);
            onSelectLesson(target.id);
          }
        }}
      />
    );
  }

  const totalLessons = ALL_ZERO_TO_A1_LESSONS.length;
  const totalCompleted = ALL_ZERO_TO_A1_LESSONS.filter(
    (l) => getLessonProgressState(l, ALL_ZERO_TO_A1_LESSONS, lessonProgress).isCompleted
  ).length;
  const progressPercent = Math.round((totalCompleted / Math.max(1, totalLessons)) * 100);

  const activeMeta =
    BEGINNER_STEPS_META.find((s) => s.stepNumber === activeBeginnerStep) ??
    BEGINNER_STEPS_META[0];
  const activePalette = STEP_PALETTES[activeMeta.colorTheme];
  const ActiveStepIcon = getStepIcon(activeMeta.stepNumber);
  const activeStepSummary = getStepProgressSummary(
    activeBeginnerStep,
    ALL_ZERO_TO_A1_LESSONS,
    lessonProgress
  );
  const stepLessons = getZeroToA1LessonsForStep(activeBeginnerStep);

  return (
    <div className="space-y-6">
      {/* Compact Top Hero Progress Bar */}
      <section
        aria-label="Overall course progress"
        className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 shadow-sm"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>10-Step Pre-A1 → A1 Curriculum</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Your English Journey (A0 → A1)
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Start at Step 1 and score {BEGINNER_PASS_SCORE}%+ on each quiz to unlock the next lesson.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0B1222] border border-slate-200 dark:border-slate-800 text-xs font-bold font-mono-nums text-slate-800 dark:text-slate-200 inline-flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>
                Progress: {totalCompleted}/{totalLessons} Lessons
              </span>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/35 text-xs font-bold font-mono-nums text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{profile.xpPoints} XP</span>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(totalCompleted > 0 ? progressPercent : 3, 0)}%`,
                backgroundColor: activePalette.accentHex,
              }}
            />
          </div>
        </div>
      </section>

      {/* Organized Step Selector: Horizontal Scrollable Bar (Mobile) + Crisp 5x2 Grid (Desktop) */}
      <section aria-label="10-Step Roadmap Selector" className="space-y-3">
        {/* Mobile Horizontal Scrollable Bar */}
        <div className="flex md:hidden overflow-x-auto gap-2.5 pb-2 snap-x">
          {BEGINNER_STEPS_META.map((stepMeta) => {
            const summary = getStepProgressSummary(
              stepMeta.stepNumber,
              ALL_ZERO_TO_A1_LESSONS,
              lessonProgress
            );
            const palette = STEP_PALETTES[stepMeta.colorTheme];
            const StepIcon = getStepIcon(stepMeta.stepNumber);
            const isSelected = activeBeginnerStep === stepMeta.stepNumber;

            return (
              <button
                key={`mob_step_${stepMeta.stepNumber}`}
                type="button"
                onClick={() => handleSelectBeginnerStep(stepMeta.stepNumber)}
                aria-label={`Step ${stepMeta.stepNumber}: ${stepMeta.title} ${summary.isLocked ? 'Locked' : summary.isCompleted ? 'Completed' : 'Unlocked'}`}
                className={`snap-start min-w-[168px] shrink-0 rounded-2xl border p-3.5 text-left transition-all flex flex-col justify-between gap-2 ${
                  summary.isLocked
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-[#0B1222] text-slate-500 dark:text-slate-400 opacity-75'
                    : isSelected
                    ? `${palette.activeStepBgClass} shadow-md`
                    : `${palette.softSurfaceClass} ${palette.borderClass} text-slate-900 dark:text-white`
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      summary.isLocked
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        : isSelected
                        ? 'bg-white/20 text-white'
                        : palette.badgeBgClass
                    }`}
                  >
                    <StepIcon className="w-3.5 h-3.5" />
                  </span>

                  <span className="text-[11px] font-bold font-mono-nums inline-flex items-center gap-1">
                    {summary.isLocked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : summary.isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <span>
                        {summary.completedCount}/{summary.totalCount}
                      </span>
                    )}
                  </span>
                </div>

                <div>
                  <div
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      isSelected ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Step {stepMeta.stepNumber}
                  </div>
                  <div className="text-xs font-extrabold leading-snug line-clamp-2 mt-0.5 font-display">
                    {stepMeta.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Desktop 5x2 Grid */}
        <div className="hidden md:grid md:grid-cols-5 gap-3">
          {BEGINNER_STEPS_META.map((stepMeta) => {
            const summary = getStepProgressSummary(
              stepMeta.stepNumber,
              ALL_ZERO_TO_A1_LESSONS,
              lessonProgress
            );
            const palette = STEP_PALETTES[stepMeta.colorTheme];
            const StepIcon = getStepIcon(stepMeta.stepNumber);
            const isSelected = activeBeginnerStep === stepMeta.stepNumber;

            return (
              <button
                key={`desk_step_${stepMeta.stepNumber}`}
                type="button"
                onClick={() => handleSelectBeginnerStep(stepMeta.stepNumber)}
                aria-label={`Step ${stepMeta.stepNumber}: ${stepMeta.title} ${summary.isLocked ? 'Locked' : summary.isCompleted ? 'Completed' : 'Unlocked'}`}
                className={`rounded-2xl border p-4 text-left transition-all flex flex-col justify-between gap-2.5 ${
                  summary.isLocked
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/75 dark:bg-[#0B1222] text-slate-500 dark:text-slate-400 opacity-75 hover:opacity-90'
                    : isSelected
                    ? `${palette.activeStepBgClass} shadow-md`
                    : `${palette.softSurfaceClass} ${palette.borderClass} ${palette.hoverBorderClass} text-slate-900 dark:text-white`
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      summary.isLocked
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        : isSelected
                        ? 'bg-white/20 text-white'
                        : palette.badgeBgClass
                    }`}
                  >
                    <StepIcon className="w-4 h-4" />
                  </span>

                  <span className="text-xs font-bold font-mono-nums inline-flex items-center gap-1">
                    {summary.isLocked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : summary.isCompleted ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <span className={isSelected ? 'text-white' : palette.badgeTextClass}>
                        {summary.completedCount}/{summary.totalCount}
                      </span>
                    )}
                  </span>
                </div>

                <div>
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wider font-mono-nums ${
                      isSelected ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Step {stepMeta.stepNumber}
                  </div>
                  <div className="text-xs font-extrabold leading-snug line-clamp-2 mt-0.5 font-display">
                    {stepMeta.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {lockedBannerMsg && lockedTarget?.type === 'step' && (
          <div
            role="status"
            className="rounded-2xl border border-amber-400/55 bg-amber-50/95 dark:bg-amber-950/45 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Step {lockedTarget.stepNumber}: {lockedBannerMsg}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLockedBannerMsg('');
                setLockedTarget(null);
              }}
              className="text-xs font-bold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Active Step Summary & Spacious 2-Column Lessons Grid */}
      <section
        aria-label={`Step ${activeMeta.stepNumber} Lessons`}
        className={`rounded-2xl border p-5 sm:p-6 space-y-5 transition-colors ${activePalette.softSurfaceClass} ${activePalette.borderClass}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${activePalette.badgeBgClass}`}
            >
              <ActiveStepIcon className="w-5 h-5" />
            </div>
            <div>
              <div className={`text-xs font-extrabold uppercase tracking-wider font-mono-nums ${activePalette.badgeTextClass}`}>
                STEP {activeMeta.stepNumber}: {activeMeta.title}
              </div>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200 max-w-2xl">
                {activeMeta.summary}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-700 text-xs font-bold font-mono-nums text-slate-700 dark:text-slate-200">
              {activeStepSummary.completedCount}/{activeStepSummary.totalCount} Done · +{activeMeta.xp_reward} XP
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stepLessons.map((lesson, idx) => {
            const state = getLessonProgressState(
              lesson,
              ALL_ZERO_TO_A1_LESSONS,
              lessonProgress
            );
            const stripColor =
              activePalette.stripShades[idx % activePalette.stripShades.length];

            return (
              <div
                key={lesson.id}
                className={`relative overflow-hidden rounded-2xl border bg-white dark:bg-[#0F172A] p-5 flex flex-col justify-between gap-4 transition-all duration-150 ${
                  state.isLocked
                    ? 'opacity-75 border-slate-200/90 dark:border-slate-800'
                    : state.isCompleted
                    ? 'border-emerald-400/50 dark:border-emerald-500/40 shadow-xs hover:-translate-y-0.5 hover:shadow-md'
                    : `${activePalette.borderClass} ${activePalette.hoverBorderClass} shadow-xs hover:-translate-y-0.5 hover:shadow-md`
                }`}
              >
                {/* Unique Subtle Accent Strip per Lesson Card */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5"
                  style={{
                    backgroundColor: state.isLocked ? '#CBD5E1' : stripColor,
                  }}
                />

                <div className="space-y-3 pt-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                          state.isLocked ? 'bg-slate-100 dark:bg-slate-800' : ''
                        }`}
                        style={state.isLocked ? undefined : { backgroundColor: `${stripColor}18` }}
                        aria-hidden="true"
                      >
                        {lesson.icon}
                      </span>
                      <div>
                        <span
                          className="text-xs font-bold font-mono-nums"
                          style={{ color: state.isLocked ? '#64748B' : stripColor }}
                        >
                          Lesson {lesson.lessonCode} · {lesson.cefr}
                        </span>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-nums">
                          {lesson.durationMinutes} min · +{lesson.xp_reward} XP
                        </div>
                      </div>
                    </div>

                    {state.isCompleted && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 text-[11px] font-bold font-mono-nums text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{state.savedScore}%</span>
                      </span>
                    )}
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                      {lesson.title}
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {lesson.subtitle}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-semibold">
                      {state.isCompleted ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          ✓ Completed ({state.savedScore}%)
                        </span>
                      ) : state.isLocked ? (
                        <span className="text-slate-500 dark:text-slate-400">
                          {lesson.pass_score_percent}%+ to Pass
                        </span>
                      ) : (
                        <span style={{ color: stripColor }}>
                          Ready · {lesson.pass_score_percent}%+ to Pass
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenBeginnerLesson(lesson)}
                      style={
                        !state.isLocked && !state.isCompleted
                          ? { backgroundColor: stripColor }
                          : undefined
                      }
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-opacity ${
                        state.isLocked
                          ? 'bg-slate-200/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          : state.isCompleted
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                          : 'hover:opacity-90 text-white shadow-xs'
                      }`}
                    >
                      {state.isLocked && <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                      <span>
                        {state.isLocked
                          ? 'Locked'
                          : state.isCompleted
                          ? 'Practice Again'
                          : 'Start Lesson'}
                      </span>
                    </button>
                  </div>

                  {state.isLocked &&
                    lockedBannerMsg &&
                    lockedTarget?.type === 'lesson' &&
                    lockedTarget.lessonId === lesson.id && (
                      <div
                        role="status"
                        className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/55 px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-amber-950 dark:text-amber-200"
                      >
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{lockedBannerMsg}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setLockedBannerMsg('');
                            setLockedTarget(null);
                          }}
                          className="text-[11px] font-bold underline shrink-0"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
