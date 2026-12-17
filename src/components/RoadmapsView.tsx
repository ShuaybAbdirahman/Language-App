import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Compass,
  Crown,
  Lightbulb,
  Lock,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
import { STAGE_ROADMAP_STEPS } from '../data/platformData';
import type {
  CefrLevel,
  LessonModule,
  LessonProgressRecord,
  StudentProfile,
} from '../types/lingua';
import { CEFR_ORDER } from '../utils/assessmentEngine';
import {
  computeEffectiveCefrLevel,
  getLessonsForLanguage,
  isLessonUnlocked,
} from '../utils/progressionEngine';
import { canAccessLesson, getEffectiveTier } from '../utils/subscriptionEngine';

interface RoadmapsViewProps {
  profile: StudentProfile;
  lessons: LessonModule[];
  lessonProgress: Record<string, LessonProgressRecord>;
  isAdmin: boolean;
  onOpenLesson: (lessonId: string) => void;
  onToggleRoadmapStep: (stepId: string) => void;
  onOpenUpgrade: () => void;
  onOpenAdmin?: () => void;
}

const ROADMAP_MILESTONES: {
  level: CefrLevel;
  title: string;
  tagline: string;
  summary: string;
  accentGradient: string;
  badgeText: string;
  borderAccent: string;
}[] = [
  {
    level: 'A1',
    title: 'Everyday Foundations',
    tagline: 'Daily Habits & Clear Basics',
    summary: 'Polite greetings, daily routines, simple present sentences, and starter high-frequency words.',
    accentGradient: 'from-blue-600 to-sky-500',
    badgeText: 'Free Starter Stage',
    borderAccent: 'border-blue-400/40',
  },
  {
    level: 'A2',
    title: 'Life, Work & Past Stories',
    tagline: 'Past Verbs & Real Requests',
    summary: 'Share past events, everyday errands, schedules, and friendly 1-on-1 partner dialogue.',
    accentGradient: 'from-amber-500 to-yellow-400',
    badgeText: 'Pro Track',
    borderAccent: 'border-amber-400/45',
  },
  {
    level: 'B1',
    title: 'Independent Communicator',
    tagline: 'Work, Travel & Clear Summaries',
    summary: 'Express clear opinions, handle travel and workplace conversations, and summarize stories.',
    accentGradient: 'from-red-600 to-rose-500',
    badgeText: 'Pro Track',
    borderAccent: 'border-red-400/40',
  },
  {
    level: 'B2',
    title: 'Confident Career & Ideas',
    tagline: 'Smooth Transitions & Interviews',
    summary: 'Master interviews, clear arguments, structured writing, and natural vocal stress.',
    accentGradient: 'from-emerald-600 to-teal-500',
    badgeText: 'Pro Track',
    borderAccent: 'border-emerald-400/40',
  },
  {
    level: 'C1',
    title: 'Advanced Expression & Precision',
    tagline: 'Persuasive Speaking & Nuance',
    summary: 'Use natural idioms, persuasive reasoning, and sharp comprehension across real-world topics.',
    accentGradient: 'from-blue-600 to-indigo-600',
    badgeText: 'Pro Track',
    borderAccent: 'border-blue-500/40',
  },
  {
    level: 'C2',
    title: 'Mastery & Full Fluency',
    tagline: 'Leadership Voice & Natural Speed',
    summary: 'Lead live conversations effortlessly with precision, warmth, and full fluency.',
    accentGradient: 'from-amber-500 via-red-500 to-blue-600',
    badgeText: 'Pro Track',
    borderAccent: 'border-amber-500/45',
  },
];

const STEP_ACCENT_STYLES = {
  blue: 'border-blue-400/45 bg-blue-50/70 dark:bg-blue-950/30',
  yellow: 'border-amber-400/50 bg-amber-50/70 dark:bg-amber-950/25',
  red: 'border-red-400/45 bg-red-50/70 dark:bg-red-950/25',
  emerald: 'border-emerald-400/45 bg-emerald-50/70 dark:bg-emerald-950/25',
};

export const RoadmapsView: React.FC<RoadmapsViewProps> = ({
  profile,
  lessons,
  lessonProgress,
  isAdmin,
  onOpenLesson,
  onToggleRoadmapStep,
  onOpenUpgrade,
  onOpenAdmin,
}) => {
  const effectiveTier = getEffectiveTier(profile);
  const placedLevel = profile.englishLevel;
  const effectiveLevel = computeEffectiveCefrLevel(placedLevel, lessons, lessonProgress, 'english');
  const langLessons = getLessonsForLanguage(lessons, 'english');
  const completedStepsSet = new Set(profile.completedRoadmapStepIds ?? []);

  const completedInLang = langLessons.filter((l) => lessonProgress[l.id]?.completed).length;
  const currentStageIdx = Math.max(0, CEFR_ORDER.indexOf(effectiveLevel));
  const completedStepsCount = STAGE_ROADMAP_STEPS.filter((s) => completedStepsSet.has(s.id)).length;
  const totalTrackItems = langLessons.length + STAGE_ROADMAP_STEPS.length;
  const trackPct =
    totalTrackItems > 0
      ? Math.round(((completedInLang + completedStepsCount) / totalTrackItems) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Bold Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="relative overflow-hidden rounded-2xl border-2 border-blue-400/35 bg-gradient-to-br from-blue-700 via-sky-600 to-emerald-600 p-6 sm:p-7 text-white shadow-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Compass className="w-4 h-4" />
              <span>Real Steps &amp; Practical Roadmaps · A1 to C2</span>
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
              Your English Mastery Roadmap &amp; Action Tips
            </h2>
            <p className="mt-2 text-sm sm:text-base font-semibold text-blue-50/95 leading-relaxed">
              Check off real daily speaking steps, apply practical tips at every CEFR stage, and complete Owner-published lessons from A1 to C2.
            </p>

            {isAdmin && onOpenAdmin && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold shadow-md"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Add Roadmap Lesson</span>
                </button>
              </div>
            )}
          </div>

          <div className="shrink-0 rounded-2xl bg-slate-950/45 backdrop-blur-sm border border-white/25 p-5 min-w-[250px]">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <span>Current Stage</span>
              <span className="font-mono-nums">{effectiveLevel}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono-nums text-3xl font-extrabold text-white">
                {completedStepsCount} / {STAGE_ROADMAP_STEPS.length}
              </span>
              <span className="text-xs font-bold text-blue-100">real action steps</span>
            </div>
            <div className="mt-3 h-3 w-full rounded-full bg-white/20 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(8, trackPct)}%` }}
                transition={{ duration: 0.5 }}
                className="h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-emerald-400"
              />
            </div>
            <p className="mt-2 text-xs text-blue-100 font-mono-nums font-bold tabular-nums">
              {trackPct}% roadmap &amp; lessons done ({completedInLang}/{langLessons.length} lessons)
            </p>
          </div>
        </div>
      </motion.section>

      {/* Connected CEFR Milestone Cards */}
      <div className="relative space-y-5">
        {ROADMAP_MILESTONES.map((milestone, idx) => {
          const levelLessons = langLessons.filter((l) => l.cefrLevel === milestone.level);
          const stageSteps = STAGE_ROADMAP_STEPS.filter((s) => s.cefrLevel === milestone.level);
          const isCurrent = milestone.level === effectiveLevel;
          const isPassed = idx < currentStageIdx;
          const completedCount = levelLessons.filter((l) => lessonProgress[l.id]?.completed).length;

          return (
            <motion.div
              key={milestone.level}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className={`rounded-2xl border-2 p-5 sm:p-6 transition shadow-sm ${
                isCurrent
                  ? 'border-blue-500 bg-white dark:bg-slate-900/95 shadow-md'
                  : `${milestone.borderAccent} bg-white dark:bg-slate-900/70`
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div
                    className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${milestone.accentGradient} text-white flex flex-col items-center justify-center shrink-0 shadow-md`}
                  >
                    <span className="font-mono-nums text-lg font-extrabold leading-none">
                      {milestone.level}
                    </span>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-95 mt-0.5">
                      Stage
                    </span>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                        {milestone.title}
                      </h3>
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wider ${
                          isCurrent
                            ? 'text-blue-600 dark:text-amber-400'
                            : isPassed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isCurrent
                          ? 'Active Stage'
                          : isPassed
                          ? 'Reached'
                          : milestone.badgeText}
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-blue-600 dark:text-sky-400 mt-0.5">
                      {milestone.tagline}
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300 max-w-2xl">
                      {milestone.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Lessons
                    </div>
                    <div className="font-mono-nums text-lg font-extrabold text-slate-900 dark:text-white">
                      {completedCount} / {levelLessons.length}
                    </div>
                  </div>
                  {isAdmin && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Add {milestone.level}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Real Steps & Practical Tips Checklist */}
              {stageSteps.length > 0 && (
                <div className="mt-5 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Real Steps &amp; Practical Tips
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {stageSteps.map((stepTip) => {
                      const done = completedStepsSet.has(stepTip.id);
                      return (
                        <div
                          key={stepTip.id}
                          className={`rounded-xl border-2 p-4 space-y-2.5 transition ${
                            done
                              ? 'border-emerald-500/60 bg-emerald-50/80 dark:bg-emerald-950/30'
                              : STEP_ACCENT_STYLES[stepTip.accentColor]
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="text-[11px] font-mono-nums font-extrabold uppercase text-blue-700 dark:text-amber-300">
                                Step {stepTip.stepOrder}
                              </span>
                              <h4 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                                {stepTip.title}
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleRoadmapStep(stepTip.id)}
                              aria-label={done ? `Mark step ${stepTip.title} incomplete` : `Complete step ${stepTip.title}`}
                              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                                done
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-500'
                              }`}
                            >
                              {done ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              ) : (
                                <Circle className="w-3.5 h-3.5" />
                              )}
                              <span>{done ? 'Done' : 'Mark Done'}</span>
                            </button>
                          </div>

                          <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                            {stepTip.actionTask}
                          </p>

                          <div className="rounded-lg bg-white/85 dark:bg-slate-950/75 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-start gap-2 text-xs">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              <strong className="text-slate-900 dark:text-white">Tip:</strong> {stepTip.practicalTip}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Lessons list inside this Roadmap Stage */}
              {levelLessons.length > 0 ? (
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {levelLessons.map((lesson) => {
                    const prog = lessonProgress[lesson.id];
                    const unlocked = isLessonUnlocked(lesson, lessons, lessonProgress, placedLevel);
                    const proPermitted = canAccessLesson(lesson, effectiveTier);
                    const canOpen = unlocked && proPermitted;

                    return (
                      <div
                        key={lesson.id}
                        className={`rounded-xl border-2 p-4 flex flex-col justify-between gap-3 transition ${
                          prog?.completed
                            ? 'border-emerald-400/50 bg-emerald-50/70 dark:bg-emerald-950/20'
                            : canOpen
                            ? 'border-blue-300 dark:border-blue-500/35 bg-slate-50 dark:bg-slate-950/60'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider">
                            <span className="text-blue-600 dark:text-blue-400">
                              {lesson.cefrLevel} · {lesson.durationMinutes} min
                            </span>
                            {prog?.completed ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Completed ({prog.quizScore}%)
                              </span>
                            ) : !proPermitted ? (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                <Crown className="w-3.5 h-3.5" />
                                Pro Stage
                              </span>
                            ) : !unlocked ? (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <Lock className="w-3.5 h-3.5" />
                                Pass Prior Stage
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">Ready</span>
                            )}
                          </div>

                          <h4 className="mt-1.5 font-display text-base font-extrabold text-slate-900 dark:text-white">
                            {lesson.title}
                          </h4>
                          <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400 line-clamp-2">
                            {lesson.subtitle || lesson.grammarTopic}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                            {lesson.grammarTopic}
                          </span>
                          {!proPermitted ? (
                            <button
                              type="button"
                              onClick={onOpenUpgrade}
                              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-sm"
                            >
                              <Crown className="w-3.5 h-3.5" />
                              <span>Unlock Pro · $5</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!unlocked}
                              onClick={() => onOpenLesson(lesson.id)}
                              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-sm ${
                                unlocked
                                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-110 text-white'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>{prog?.completed ? 'Review Lesson' : 'Open Lesson'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Sparkles className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
                        {milestone.level} Lessons Ready for Owner Publishing
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-0.5">
                        Complete the real action steps above while curated {milestone.level} lessons publish here.
                      </p>
                    </div>
                  </div>
                  {isAdmin && onOpenAdmin ? (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Publish {milestone.level} Lesson</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-600 dark:text-amber-400 shrink-0">
                      <Award className="w-4 h-4" />
                      <span>Owner Curated Track</span>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
