import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Crown,
  GraduationCap,
  Home,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { BEGINNER_PASS_SCORE } from './data/beginnerSteps';
import { ALL_LESSONS } from './data/curriculum';
import { AcademyView } from './components/AcademyView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { DashboardView, type AppNavTab } from './components/DashboardView';
import { MembershipProView } from './components/MembershipProView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OwnerAccessModal } from './components/OwnerAccessModal';
import {
  clearOwnerSessionToken,
  fetchBeginnerProgressFromServer,
  fetchBillingConfig,
  fetchPublicCatalogLessons,
  saveBeginnerProgressToServer,
  setClientLearnerId,
} from './services/billingService';
import {
  createAutostartDemoState,
  createDefaultGuestProfile,
  loadLocalWorkspaceState,
  saveLocalWorkspaceState,
  type LocalWorkspaceState,
} from './services/storageService';
import type {
  CatalogLessonRecord,
  CourseTrack,
  LessonModule,
  LessonProgressRecord,
  PlatformPricingConfig,
  ProviderAvailability,
  StudentProfile,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionTier,
  VocabItem,
  VocabProgressRecord,
  ZeroToA1Lesson,
} from './types/lingua';
import {
  computeDashboardStats,
  computeEffectiveCefrLevel,
  mergeCurriculumLessons,
} from './utils/progressionEngine';
import {
  clampXpIncrement,
  DEFAULT_PRICING_CONFIG,
} from './utils/subscriptionEngine';

const DEFAULT_PROVIDERS: ProviderAvailability = {
  apple_iap: false,
  google_play: false,
  revenuecat: false,
  stripe: false,
  waafipay_somali: false,
};

export default function App() {
  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => {
    const params = new URLSearchParams(window.location.search);
    const local = loadLocalWorkspaceState();
    if (params.get('autostart') === '1') {
      const demo = createAutostartDemoState();
      saveLocalWorkspaceState(demo);
      return demo;
    }
    return local;
  });

  const [activeTab, setActiveTab] = useState<AppNavTab>('home');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);

  // Server billing & Owner state
  const [providers, setProviders] = useState<ProviderAvailability>(DEFAULT_PROVIDERS);
  const [isAdmin, setIsAdmin] = useState(false);
  const [catalogLessons, setCatalogLessons] = useState<CatalogLessonRecord[]>([]);

  const profile: StudentProfile = workspace.profile ?? createDefaultGuestProfile();
  const selectedTrack: CourseTrack = profile.selectedTrack ?? 'beginner';
  const theme = profile.theme ?? 'dark';

  setClientLearnerId(profile.uid);

  const mergedLessons = useMemo(
    () => mergeCurriculumLessons(ALL_LESSONS, catalogLessons),
    [catalogLessons]
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Persist workspace locally
  useEffect(() => {
    saveLocalWorkspaceState(workspace);
  }, [workspace]);

  // Ensure switching main sections or opening a lesson starts cleanly at the top
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab, selectedLessonId]);

  const refreshCatalogLessons = async () => {
    try {
      const list = await fetchPublicCatalogLessons();
      setCatalogLessons(list);
    } catch {
      // Keep starter lessons on offline fallback
    }
  };

  const refreshServerBillingState = async () => {
    try {
      const cfg = await fetchBillingConfig();
      setProviders(cfg.providers);
      setIsAdmin(Boolean(cfg.caller.isAdmin));
      setWorkspace((prev) => ({
        ...prev,
        pricingConfig: cfg.pricing ?? prev.pricingConfig,
        profile:
          prev.profile && cfg.caller.authenticated
            ? {
                ...prev.profile,
                subscriptionTier: cfg.caller.tier,
                subscriptionPlan: cfg.caller.plan,
                subscriptionStatus: cfg.caller.status,
              }
            : prev.profile,
      }));
    } catch {
      // Offline fallback preserves local workspace state
    }
  };

  useEffect(() => {
    setClientLearnerId(profile.uid);
    refreshServerBillingState();
    refreshCatalogLessons();

    fetchBeginnerProgressFromServer()
      .then((serverProgress) => {
        const entries = Object.entries(serverProgress);
        if (entries.length === 0) return;
        setWorkspace((prev) => {
          const merged = { ...prev.lessonProgress };
          for (const [lessonId, remote] of entries) {
            const local = merged[lessonId];
            const bestScore = Math.max(remote.quizScore ?? 0, local?.quizScore ?? 0);
            merged[lessonId] = {
              lessonId,
              language: 'english',
              cefrLevel: 'A1',
              completed: Boolean(remote.completed || local?.completed),
              quizScore: bestScore,
              writingScore: local?.writingScore ?? 0,
              writingSubmission: local?.writingSubmission ?? '',
              aiFeedback: local?.aiFeedback ?? '',
              offlineSaved: Boolean(local?.offlineSaved),
              updatedAtIso: remote.updatedAtIso || local?.updatedAtIso || new Date().toISOString(),
            };
          }
          return { ...prev, lessonProgress: merged };
        });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdatePreferences = (patch: Partial<StudentProfile>) => {
    setWorkspace((prev) => {
      const base = prev.profile ?? createDefaultGuestProfile();
      const updated: StudentProfile = { ...base, ...patch };
      return { ...prev, profile: updated };
    });
  };

  const handleSelectTrack = (track: CourseTrack, openLessons = true) => {
    handleUpdatePreferences({ selectedTrack: track });
    if (openLessons) {
      setSelectedLessonId(null);
      setActiveTab('learn');
    }
  };

  const handleCompleteBeginnerLesson = (lesson: ZeroToA1Lesson, quizScore: number) => {
    const existing = workspace.lessonProgress[lesson.id];
    const passed = quizScore >= BEGINNER_PASS_SCORE;
    const wasAlreadyPassed = Boolean(existing?.completed && existing.quizScore >= BEGINNER_PASS_SCORE);

    const updatedRecord: LessonProgressRecord = {
      lessonId: lesson.id,
      language: 'english',
      cefrLevel: 'A1',
      completed: passed || Boolean(existing?.completed),
      quizScore: Math.max(quizScore, existing?.quizScore ?? 0),
      writingScore: existing?.writingScore ?? 0,
      writingSubmission: existing?.writingSubmission ?? '',
      aiFeedback: existing?.aiFeedback ?? '',
      offlineSaved: Boolean(existing?.offlineSaved),
      updatedAtIso: new Date().toISOString(),
    };

    const nextLessons = { ...workspace.lessonProgress, [lesson.id]: updatedRecord };
    saveBeginnerProgressToServer(lesson.id, quizScore).catch(() => {});

    setWorkspace((prev) => {
      const base = prev.profile ?? createDefaultGuestProfile();
      const xpGain = passed && !wasAlreadyPassed ? lesson.xp_reward : 0;
      const completedBeginnerCount = Object.values(nextLessons).filter(
        (rec) => rec.lessonId.startsWith('step_') && rec.completed && rec.quizScore >= BEGINNER_PASS_SCORE
      ).length;
      const stats = computeDashboardStats(mergedLessons, nextLessons, prev.vocabProgress);
      const nextProfile: StudentProfile = {
        ...base,
        lessonsCompletedCount: Math.max(stats.completedLessonsCount, completedBeginnerCount),
        xpPoints: clampXpIncrement(base.xpPoints ?? 0, xpGain),
      };
      return {
        ...prev,
        profile: nextProfile,
        lessonProgress: nextLessons,
      };
    });
  };

  const handleCompleteExam = (lesson: LessonModule, quizScore: number) => {
    const existing = workspace.lessonProgress[lesson.id];
    const updatedRecord: LessonProgressRecord = {
      lessonId: lesson.id,
      language: 'english',
      cefrLevel: lesson.cefrLevel,
      completed: quizScore >= 70 || Boolean(existing?.completed),
      quizScore: Math.max(quizScore, existing?.quizScore ?? 0),
      writingScore: existing?.writingScore ?? 0,
      writingSubmission: existing?.writingSubmission ?? '',
      aiFeedback: '',
      offlineSaved: Boolean(existing?.offlineSaved),
      updatedAtIso: new Date().toISOString(),
    };
    const nextLessons = { ...workspace.lessonProgress, [lesson.id]: updatedRecord };

    const nextVocab = { ...workspace.vocabProgress };
    if (quizScore >= 70) {
      for (const word of lesson.vocabulary) {
        const cur = nextVocab[word.id];
        nextVocab[word.id] = {
          wordId: word.id,
          language: 'english',
          mastery: Math.max(85, cur?.mastery ?? 0),
          reviewCount: (cur?.reviewCount ?? 0) + 1,
          updatedAtIso: new Date().toISOString(),
        };
      }
    }

    setWorkspace((prev) => {
      const base = prev.profile ?? createDefaultGuestProfile();
      const stats = computeDashboardStats(mergedLessons, nextLessons, nextVocab);
      const nextProfile: StudentProfile = {
        ...base,
        englishLevel: computeEffectiveCefrLevel(base.englishLevel, mergedLessons, nextLessons, 'english'),
        lessonsCompletedCount: stats.completedLessonsCount,
        vocabularyLearnedCount: stats.vocabularyLearnedCount,
        averageTestScore: stats.averageTestScore > 0 ? stats.averageTestScore : base.averageTestScore,
        xpPoints: clampXpIncrement(base.xpPoints ?? 0, quizScore >= 70 ? 50 : 15),
      };
      return {
        ...prev,
        profile: nextProfile,
        lessonProgress: nextLessons,
        vocabProgress: nextVocab,
      };
    });
  };

  const handleUpdateWordMastery = (word: VocabItem) => {
    const existing = workspace.vocabProgress[word.id];
    const record: VocabProgressRecord = {
      wordId: word.id,
      language: 'english',
      mastery: 85,
      reviewCount: (existing?.reviewCount ?? 0) + 1,
      updatedAtIso: new Date().toISOString(),
    };
    const nextVocab = { ...workspace.vocabProgress, [word.id]: record };
    setWorkspace((prev) => ({ ...prev, vocabProgress: nextVocab }));
  };

  const handleEntitlementUpdated = (
    tier: SubscriptionTier,
    plan: SubscriptionPlan,
    status: SubscriptionStatus
  ) => {
    handleUpdatePreferences({
      subscriptionTier: tier,
      subscriptionPlan: plan,
      subscriptionStatus: status,
    });
    refreshServerBillingState();
  };

  const pricingConfig: PlatformPricingConfig = workspace.pricingConfig ?? DEFAULT_PRICING_CONFIG;

  const navItems: {
    id: AppNavTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
    { id: 'learn', label: 'Lessons', mobileLabel: 'Lessons', icon: BookOpen },
    { id: 'pro', label: 'LinguaMaster Pro', mobileLabel: 'Pro', icon: Crown },
  ];

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#080D1A] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-[#0B1222]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-6">
          {/* Zone 1: Logo */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('home');
              setSelectedLessonId(null);
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1D4ED8] via-[#0284C7] to-[#0D9488] text-white flex items-center justify-center shadow-sm ring-1 ring-white/15 shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              LinguaMaster
            </span>
          </button>

          {/* Zone 2: Exactly 3 Main Sections */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    if (item.id !== 'learn') setSelectedLessonId(null);
                  }}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    active
                      ? item.id === 'pro'
                        ? 'bg-amber-400 text-slate-950 shadow-sm font-extrabold'
                        : 'bg-[#1D4ED8] text-white shadow-sm font-extrabold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  activeTab === 'admin'
                    ? 'bg-rose-600 text-white shadow-sm font-extrabold'
                    : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Owner Studio</span>
              </button>
            )}
          </nav>

          {/* Zone 3: Theme Toggle & Active Owner Badge */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setOwnerModalOpen(true)}
                className="min-h-[38px] px-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Owner</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                handleUpdatePreferences({ theme: theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label="Toggle light or dark theme"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-blue-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 pb-24 md:pb-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'home' && (
              <DashboardView
                profile={profile}
                lessons={mergedLessons}
                lessonProgress={workspace.lessonProgress}
                selectedTrack={selectedTrack}
                pricing={pricingConfig}
                isAdmin={isAdmin}
                onSelectTrackAndOpenLessons={(track) => handleSelectTrack(track, true)}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'learn' && (
              <AcademyView
                profile={profile}
                lessons={mergedLessons}
                isAdmin={isAdmin}
                selectedTrack={selectedTrack}
                onChangeTrack={(track) => handleSelectTrack(track, false)}
                lessonProgress={workspace.lessonProgress}
                selectedLessonId={selectedLessonId}
                onSelectLesson={setSelectedLessonId}
                onCompleteExam={handleCompleteExam}
                onCompleteBeginnerLesson={handleCompleteBeginnerLesson}
                onReviewWord={(word) => handleUpdateWordMastery(word)}
                onOpenUpgrade={() => setActiveTab('pro')}
                onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
              />
            )}

            {activeTab === 'pro' && (
              <MembershipProView
                profile={profile}
                pricing={pricingConfig}
                providers={providers}
                isAdmin={isAdmin}
                onUpdateLearnerName={(fullName) => handleUpdatePreferences({ fullName })}
                onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
                onEntitlementUpdated={handleEntitlementUpdated}
              />
            )}

            {activeTab === 'admin' && isAdmin && (
              <AdminDashboardView
                adminEmail="owner@linguamaster.local"
                onPricingUpdated={(updatedPricing) =>
                  setWorkspace((prev) => ({ ...prev, pricingConfig: updatedPricing }))
                }
                onAnnouncementPublished={() => {}}
                onCatalogUpdated={refreshCatalogLessons}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Discreet Footer with Passcode-Protected Owner Studio Access */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-8 pb-24 md:pb-8 pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-semibold">
          LinguaMaster · Absolute Beginner English (Pre-A1 to A1)
        </span>
        <button
          type="button"
          onClick={() => setOwnerModalOpen(true)}
          className="inline-flex items-center gap-1.5 font-bold hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{isAdmin ? 'Owner Studio Unlocked' : 'Owner Studio'}</span>
        </button>
      </footer>

      {/* Mobile Fixed 3-Section Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[62px] pb-safe bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-3 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id !== 'learn') setSelectedLessonId(null);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-xs font-extrabold transition-colors ${
                active
                  ? item.id === 'pro'
                    ? 'text-amber-500'
                    : 'text-blue-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      <OwnerAccessModal
        open={ownerModalOpen}
        isAdmin={isAdmin}
        onClose={() => setOwnerModalOpen(false)}
        onUnlocked={async () => {
          await refreshServerBillingState();
          await refreshCatalogLessons();
        }}
        onLocked={() => {
          clearOwnerSessionToken();
          setIsAdmin(false);
          if (activeTab === 'admin') setActiveTab('home');
        }}
        onOpenAdmin={() => setActiveTab('admin')}
      />

      <OfflineIndicator />
    </div>
  );
}
