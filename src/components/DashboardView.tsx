import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Crown,
  GraduationCap,
  Lock,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type {
  CourseTrack,
  LessonModule,
  LessonProgressRecord,
  PlatformPricingConfig,
  StudentProfile,
} from '../types/lingua';
import { cefrToTrack } from '../utils/progressionEngine';
import { getEffectiveTier } from '../utils/subscriptionEngine';

export type AppNavTab = 'home' | 'learn' | 'pro' | 'admin';

interface DashboardViewProps {
  profile: StudentProfile;
  lessons: LessonModule[];
  lessonProgress: Record<string, LessonProgressRecord>;
  selectedTrack: CourseTrack;
  pricing: PlatformPricingConfig;
  isAdmin?: boolean;
  onSelectTrackAndOpenLessons: (track: CourseTrack) => void;
  onNavigateTab: (tab: AppNavTab) => void;
}

interface TrackCardSpec {
  id: CourseTrack;
  title: string;
  levelsLabel: string;
  accessLabel: string;
  summary: string;
  buttonLabel: string;
  gradient: string;
  border: string;
  buttonBg: string;
  freeTrack: boolean;
}

const TRACK_CARDS: TrackCardSpec[] = [
  {
    id: 'beginner',
    title: 'Beginner',
    levelsLabel: 'Levels A1 & A2',
    accessLabel: 'Free Lessons Available',
    summary: 'Build everyday vocabulary, simple grammar, and clear daily sentences.',
    buttonLabel: 'Start Beginner Free',
    gradient: 'from-[#1D4ED8] via-[#2563EB] to-[#0D9488]',
    border: 'border-blue-500/40 dark:border-sky-500/40',
    buttonBg: 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white',
    freeTrack: true,
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    levelsLabel: 'Levels B1 & B2',
    accessLabel: 'LinguaMaster Pro',
    summary: 'Speak clearly at work, tell past stories, and strengthen fluency.',
    buttonLabel: 'Open Intermediate',
    gradient: 'from-[#D97706] via-[#EA580C] to-[#F59E0B]',
    border: 'border-amber-500/45 dark:border-amber-400/45',
    buttonBg: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
    freeTrack: false,
  },
  {
    id: 'advanced',
    title: 'Advanced',
    levelsLabel: 'Levels C1 & C2',
    accessLabel: 'LinguaMaster Pro',
    summary: 'Master confident expression, sharp writing, and full fluency.',
    buttonLabel: 'Open Advanced',
    gradient: 'from-[#B91C1C] via-[#DC2626] to-[#E11D48]',
    border: 'border-rose-500/40 dark:border-rose-500/40',
    buttonBg: 'bg-rose-600 hover:bg-rose-500 text-white',
    freeTrack: false,
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  lessons,
  lessonProgress,
  selectedTrack,
  pricing,
  isAdmin = false,
  onSelectTrackAndOpenLessons,
  onNavigateTab,
}) => {
  const effectiveTier = getEffectiveTier(profile);
  const isPro = isAdmin || effectiveTier === 'pro';

  const getTrackStats = (track: CourseTrack) => {
    const trackLessons = lessons.filter((l) => cefrToTrack(l.cefrLevel) === track);
    const doneCount = trackLessons.filter((l) => lessonProgress[l.id]?.completed).length;
    return { total: trackLessons.length, done: doneCount };
  };

  return (
    <div className="space-y-8">
      {/* Clean Hero Section: Top Logo + Only "Welcome to The LinguaMaster" + 1 Clear Sentence */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0F2454] via-[#1D4ED8] to-[#0284C7] dark:from-[#0B1535] dark:via-[#16347A] dark:to-[#0B4F6C] p-7 sm:p-11 text-white shadow-lg"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-amber-300/15 blur-3xl"
        />
        <div className="relative max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white flex items-center justify-center shadow-md ring-1 ring-white/20 shrink-0">
              <GraduationCap className="w-7 h-7" />
            </div>
            <span className="font-display text-2xl font-extrabold tracking-tight text-white">
              LinguaMaster
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white text-balance leading-[1.08]">
            Welcome to The LinguaMaster
          </h1>

          <p className="text-base sm:text-lg font-medium text-blue-50/95 max-w-2xl leading-relaxed">
            Choose your level below and start clear, practical English lessons today.
          </p>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs sm:text-sm font-bold text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-4 h-4" />
              Simple &amp; Fast
            </span>
            <span aria-hidden="true" className="text-white/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Secure &amp; Reliable
            </span>
            <span aria-hidden="true" className="text-white/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Free Beginner Access
            </span>
          </div>
        </div>
      </motion.section>

      {/* Level Selection: Beginner, Intermediate, Advanced */}
      <section aria-labelledby="choose-level-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="choose-level-heading" className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              Choose Your English Level
            </h2>
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mt-1">
              Select the stage you want to study right now.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {TRACK_CARDS.map((card, idx) => {
            const active = selectedTrack === card.id;
            const stats = getTrackStats(card.id);
            const lockedForUser = !card.freeTrack && !isPro;

            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-3xl border bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col justify-between shadow-sm transition-shadow hover:shadow-lg ${
                  active
                    ? `${card.border} ring-2 ring-blue-500/30`
                    : 'border-slate-200/90 dark:border-slate-800/90'
                }`}
              >
                <div>
                  <div className={`bg-gradient-to-r ${card.gradient} px-6 py-5 text-white`}>
                    <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-white/95">
                      <span>{card.levelsLabel}</span>
                      <span className="inline-flex items-center gap-1">
                        {card.freeTrack || isPro ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        {card.freeTrack ? 'Free' : isPro ? 'Pro Unlocked' : 'Pro'}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {card.title}
                    </h3>
                  </div>

                  <div className="p-6 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {card.accessLabel}
                      {stats.total > 0 && ` · ${stats.done}/${stats.total} Done`}
                    </div>
                    <p className="text-sm sm:text-[15px] font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                      {card.summary}
                    </p>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectTrackAndOpenLessons(card.id)}
                    className={`w-full min-h-[46px] px-5 py-3 rounded-2xl font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm whitespace-nowrap ${card.buttonBg}`}
                  >
                    {lockedForUser ? <Crown className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                    <span>{card.buttonLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* LinguaMaster Pro Highlight Strip */}
      <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-r from-amber-50/90 via-white to-blue-50/80 dark:from-[#1B1726] dark:via-[#0F172A] dark:to-[#0C1D3B] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <Crown className="w-4 h-4" />
            <span>LinguaMaster Pro</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {isPro
              ? 'Your Pro Access Is Active'
              : `Unlock Intermediate & Advanced Lessons for $${pricing.monthlyPriceUsd.toFixed(2)}/mo`}
          </h2>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {isPro
              ? 'All Beginner, Intermediate, and Advanced English lessons are unlocked on your account.'
              : `Beginner stays free forever, and Pro unlocks Intermediate and Advanced for $${pricing.monthlyPriceUsd.toFixed(2)}/mo or $${pricing.annualPriceUsd.toFixed(2)}/yr.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('pro')}
          className="whitespace-nowrap shrink-0 min-h-[46px] px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-sm"
        >
          <Crown className="w-4 h-4" />
          <span>{isPro ? 'View Pro Plan' : 'Explore LinguaMaster Pro'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
