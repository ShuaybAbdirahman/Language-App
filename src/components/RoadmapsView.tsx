import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Crown,
  Lock,
  PlusCircle,
  Sparkles,
} from 'lucide-react';
import type {
  CefrLevel,
  LessonModule,
  LessonProgressRecord,
  StudentProfile,
  TargetLanguage,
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
  onSwitchLanguage: (lang: TargetLanguage) => void;
  onOpenLesson: (lessonId: string) => void;
  onOpenUpgrade: () => void;
  onOpenAdmin?: () => void;
}

const ROADMAP_MILESTONES: {
  level: CefrLevel;
  title: string;
  somaliSubtitle: string;
  summary: string;
  accentGradient: string;
  badgeText: string;
  dotColor: string;
}[] = [
  {
    level: 'A1',
    title: 'Everyday Foundations',
    somaliSubtitle: 'Aasaaska Maalinlaha ah',
    summary: 'Polite greetings, daily habits, simple present sentences, and 10+ practical starter words.',
    accentGradient: 'from-emerald-500 via-teal-500 to-cyan-500',
    badgeText: 'Free Starter Stage',
    dotColor: 'bg-emerald-500',
  },
  {
    level: 'A2',
    title: 'Life, Work & Past Stories',
    somaliSubtitle: 'Nolosha, Shaqada & Sheekooyinka',
    summary: 'Describe past experiences, everyday errands, schedules, and natural polite requests.',
    accentGradient: 'from-sky-500 via-blue-500 to-indigo-500',
    badgeText: 'Owner Track · Pro',
    dotColor: 'bg-sky-500',
  },
  {
    level: 'B1',
    title: 'Independent Communicator',
    somaliSubtitle: 'Ku Hadal Madax-Bannaan',
    summary: 'Express clear opinions, handle travel and workplace conversations, and read real stories.',
    accentGradient: 'from-indigo-500 via-violet-500 to-purple-500',
    badgeText: 'Owner Track · Pro',
    dotColor: 'bg-indigo-500',
  },
  {
    level: 'B2',
    title: 'Confident Career & Ideas',
    somaliSubtitle: 'Kalsooni Shaqo & Dood Wanaagsan',
    summary: 'Master interviews, clear arguments, structured writing, and nuanced comprehension.',
    accentGradient: 'from-fuchsia-500 via-pink-500 to-rose-500',
    badgeText: 'Owner Track · Pro',
    dotColor: 'bg-fuchsia-500',
  },
  {
    level: 'C1',
    title: 'Advanced Expression & Precision',
    somaliSubtitle: 'Sareynta Hadalka & Qoraalka',
    summary: 'Use natural idioms, persuasive speaking, and detailed analysis across real-world topics.',
    accentGradient: 'from-amber-500 via-orange-500 to-red-500',
    badgeText: 'Owner Track · Pro',
    dotColor: 'bg-amber-500',
  },
  {
    level: 'C2',
    title: 'Mastery & Near-Native Fluency',
    somaliSubtitle: 'Heerka Ugu Sareeya ee Faseexadda',
    summary: 'Communicate effortlessly with cultural nuance, leadership poise, and full fluency.',
    accentGradient: 'from-yellow-500 via-amber-500 to-emerald-500',
    badgeText: 'Owner Track · Pro',
    dotColor: 'bg-yellow-500',
  },
];

export const RoadmapsView: React.FC<RoadmapsViewProps> = ({
  profile,
  lessons,
  lessonProgress,
  isAdmin,
  onSwitchLanguage,
  onOpenLesson,
  onOpenUpgrade,
  onOpenAdmin,
}) => {
  const effectiveTier = getEffectiveTier(profile);
  const lang = profile.targetLanguage;
  const placedLevel = lang === 'english' ? profile.englishLevel : profile.arabicLevel;
  const effectiveLevel = computeEffectiveCefrLevel(placedLevel, lessons, lessonProgress, lang);
  const langLessons = getLessonsForLanguage(lessons, lang);

  const completedInLang = langLessons.filter((l) => lessonProgress[l.id]?.completed).length;
  const currentStageIdx = Math.max(0, CEFR_ORDER.indexOf(effectiveLevel));
  const trackPct =
    langLessons.length > 0
      ? Math.round((completedInLang / Math.max(1, langLessons.length)) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="relative overflow-hidden rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-br from-indigo-600 via-violet-600 to-blue-600 p-6 sm:p-7 text-white shadow-lg"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-100">
              <Compass className="w-4 h-4" />
              <span>Learning Roadmaps · A1 to C2 for Everyone</span>
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
              {lang === 'arabic'
                ? 'Khariidadda Barashada Carabiga (الفُصحى)'
                : 'Your English Mastery Roadmap'}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-indigo-50/90 leading-relaxed">
              Follow each milestone step by step. Start free with A1 Foundations, and unlock new real-world stages published directly by the Owner inside Owner Studio.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSwitchLanguage('english')}
                className={`whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold transition shadow-sm ${
                  lang === 'english'
                    ? 'bg-white text-indigo-700 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                }`}
              >
                English Track
              </button>
              <button
                type="button"
                onClick={() => onSwitchLanguage('arabic')}
                className={`whitespace-nowrap shrink-0 px-4 py-2.5 rounded-xl text-sm font-bold transition shadow-sm ${
                  lang === 'arabic'
                    ? 'bg-white text-emerald-700 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                }`}
              >
                Arabic الفصحى Track
              </button>
              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold shadow-md"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Add Roadmap Lesson</span>
                </button>
              )}
            </div>
          </div>

          <div className="shrink-0 rounded-2xl bg-slate-950/35 backdrop-blur-sm border border-white/20 p-5 min-w-[230px]">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-indigo-100">
              <span>Current Milestone</span>
              <span className="font-mono-nums">{effectiveLevel}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono-nums text-3xl font-extrabold text-white">{completedInLang}</span>
              <span className="text-sm text-indigo-100">/ {langLessons.length} active lessons</span>
            </div>
            <div className="mt-3 h-2.5 w-full rounded-full bg-white/20 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(8, trackPct)}%` }}
                transition={{ duration: 0.5 }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300"
              />
            </div>
            <p className="mt-2 text-xs text-indigo-100/90 font-mono-nums tabular-nums">
              {trackPct}% published stages completed
            </p>
          </div>
        </div>
      </motion.section>

      {/* Connected CEFR Milestone Cards */}
      <div className="relative space-y-5">
        {ROADMAP_MILESTONES.map((milestone, idx) => {
          const levelLessons = langLessons.filter((l) => l.cefrLevel === milestone.level);
          const isCurrent = milestone.level === effectiveLevel;
          const isPassed = idx < currentStageIdx;
          const completedCount = levelLessons.filter((l) => lessonProgress[l.id]?.completed).length;

          return (
            <motion.div
              key={milestone.level}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              className={`rounded-2xl border p-5 sm:p-6 transition shadow-sm ${
                isCurrent
                  ? 'border-indigo-400 dark:border-indigo-500 bg-white dark:bg-slate-900/90 shadow-md'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/65'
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
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-90 mt-0.5">
                      Stage
                    </span>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                        {milestone.title}
                      </h3>
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isCurrent
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : isPassed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {isCurrent
                          ? '● Active Milestone'
                          : isPassed
                          ? '✓ Reached'
                          : milestone.badgeText}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-300 mt-0.5">
                      {milestone.somaliSubtitle}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                      {milestone.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Add {milestone.level}</span>
                    </button>
                  )}
                </div>
              </div>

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
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition ${
                          prog?.completed
                            ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/20'
                            : canOpen
                            ? 'border-indigo-200 dark:border-indigo-500/30 bg-slate-50 dark:bg-slate-950/60'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider">
                            <span className="text-indigo-600 dark:text-indigo-400">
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

                          <h4
                            dir={lesson.language === 'arabic' ? 'rtl' : 'ltr'}
                            className={`mt-1.5 font-display text-base font-extrabold text-slate-900 dark:text-white ${
                              lesson.language === 'arabic' ? 'font-arabic text-right' : ''
                            }`}
                          >
                            {lesson.title}
                          </h4>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {lesson.subtitle || lesson.grammarTopic}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                            {lesson.grammarTopic}
                          </span>
                          {!proPermitted ? (
                            <button
                              type="button"
                              onClick={onOpenUpgrade}
                              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-extrabold shadow-sm"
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
                                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white'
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
                    <Sparkles className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {milestone.level} Lessons Ready for Owner Publishing
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Starter filler lessons were removed so only curated, high-value {milestone.level} lessons added by the Owner appear here.
                      </p>
                    </div>
                  </div>
                  {isAdmin && onOpenAdmin ? (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold shadow-sm"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Publish {milestone.level} Lesson</span>
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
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
