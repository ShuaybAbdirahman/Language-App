import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Crown,
  Globe,
  GraduationCap,
  Home,
  Layers,
  MessageSquare,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ALL_LESSONS } from './data/curriculum';
import { DEFAULT_ANNOUNCEMENTS, DEFAULT_COMMUNITY_POSTS, DEFAULT_LANGUAGE_ROOMS } from './data/platformData';
import { AcademyView } from './components/AcademyView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CommunityView } from './components/CommunityView';
import { ConversationView } from './components/ConversationView';
import { DashboardView, type AppNavTab } from './components/DashboardView';
import { ExamCenterView } from './components/ExamCenterView';
import { LanguageRoomsView } from './components/LanguageRoomsView';
import { MembershipProView } from './components/MembershipProView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RoadmapsView } from './components/RoadmapsView';
import { ToolsHubView } from './components/ToolsHubView';
import { VocabularyView } from './components/VocabularyView';
import type { AiTutorGradeResponse } from './services/aiService';
import {
  fetchBillingConfig,
  fetchPublicCatalogLessons,
  registerCertificateOnServer,
} from './services/billingService';
import {
  isVerifiedOwnerUser,
  OWNER_EMAIL,
  signInWithGoogle,
  signOutUser,
  subscribeAuth,
  testFirestoreConnection,
} from './services/firebase';
import {
  clearLocalWorkspaceState,
  createAutostartDemoState,
  createCommunityPostInFirestore,
  createCommunityReplyInFirestore,
  createLanguageRoomInFirestore,
  deleteAllUserDataInFirestore,
  deleteCalendarEventFromFirestore,
  exportWorkspaceJson,
  likeCommunityPostInFirestore,
  loadLocalWorkspaceState,
  loadUserFromFirestore,
  saveLocalWorkspaceState,
  submitSafetyReportInFirestore,
  subscribeAnnouncements,
  subscribeCommunityPosts,
  subscribeLanguageRooms,
  subscribeLeaderboard,
  syncAssessmentToFirestore,
  syncCalendarEventToFirestore,
  syncCertificateToFirestore,
  syncConversationMessageToFirestore,
  syncLeaderboardToFirestore,
  syncLessonProgressToFirestore,
  syncProfileToFirestore,
  syncVocabProgressToFirestore,
  type LocalWorkspaceState,
} from './services/storageService';
import type {
  AssessmentReport,
  CatalogLessonRecord,
  CertificateRecord,
  CommunityPost,
  CommunityReply,
  ConversationMessage,
  ConversationSession,
  LanguageRoom,
  LeaderboardEntry,
  LearningCalendarEvent,
  LessonModule,
  LessonProgressRecord,
  PlatformAnnouncement,
  PlatformPricingConfig,
  ProviderAvailability,
  StudentProfile,
  SubscriptionPlan,
  SubscriptionStatus,
  SubscriptionTier,
  TargetLanguage,
  VocabItem,
  VocabProgressRecord,
} from './types/lingua';
import {
  computeDashboardStats,
  computeEffectiveCefrLevel,
  mergeCurriculumLessons,
} from './utils/progressionEngine';
import {
  clampXpIncrement,
  DEFAULT_PRICING_CONFIG,
  evaluateEarnedBadges,
} from './utils/subscriptionEngine';

const DEFAULT_PROVIDERS: ProviderAvailability = {
  apple_iap: false,
  google_play: false,
  revenuecat: false,
  stripe: false,
  waafipay_somali: false,
};

export default function App() {
  const [initialVerifyId, setInitialVerifyId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('verify');
  });

  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => {
    const params = new URLSearchParams(window.location.search);
    const local = loadLocalWorkspaceState();
    if (params.get('autostart') === '1' && !local.profile?.placementCompleted) {
      const demo = createAutostartDemoState();
      saveLocalWorkspaceState(demo);
      return demo;
    }
    return local;
  });

  const [activeTab, setActiveTab] = useState<AppNavTab>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('verify') ? 'exams' : 'home';
  });
  const [toolsInitialSubTab, setToolsInitialSubTab] = useState<'dictionary' | 'writing' | 'reading' | 'listening' | 'debate' | 'academic' | 'calendar'>('dictionary');
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [retakingPlacement, setRetakingPlacement] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [authBannerError, setAuthBannerError] = useState('');

  // Server billing & security context
  const [providers, setProviders] = useState<ProviderAvailability>(DEFAULT_PROVIDERS);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dailyQuota, setDailyQuota] = useState<{ usedToday: number; limit: number } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [catalogLessons, setCatalogLessons] = useState<CatalogLessonRecord[]>([]);

  const mergedLessons = useMemo(
    () => mergeCurriculumLessons(ALL_LESSONS, catalogLessons),
    [catalogLessons]
  );

  const theme = workspace.profile?.theme ?? 'dark';

  // Apply Tailwind dark class cleanly to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Persist local workspace on change
  useEffect(() => {
    saveLocalWorkspaceState(workspace);
  }, [workspace]);

  const refreshCatalogLessons = async () => {
    try {
      const list = await fetchPublicCatalogLessons();
      setCatalogLessons(list);
    } catch {
      // Keep starter lessons on offline fallback
    }
  };

  const refreshServerBillingState = async (userOverride?: User | null) => {
    const currentUser = userOverride !== undefined ? userOverride : firebaseUser;
    const verifiedOwner = isVerifiedOwnerUser(currentUser);
    try {
      const cfg = await fetchBillingConfig();
      setProviders(cfg.providers);
      setIsAdmin(Boolean(cfg.caller.isAdmin) || verifiedOwner);
      setDailyQuota({
        usedToday: cfg.caller.quotaUsedToday,
        limit: cfg.caller.quotaLimitToday,
      });
      setWorkspace((prev) => ({
        ...prev,
        pricingConfig: cfg.pricing ?? prev.pricingConfig,
        profile:
          prev.profile && (cfg.caller.authenticated || verifiedOwner)
            ? {
                ...prev.profile,
                subscriptionTier: verifiedOwner ? 'pro' : cfg.caller.tier,
                subscriptionPlan: verifiedOwner ? 'lifetime' : cfg.caller.plan,
                subscriptionStatus: verifiedOwner ? 'active' : cfg.caller.status,
              }
            : prev.profile,
      }));
    } catch {
      if (verifiedOwner) {
        setIsAdmin(true);
        setWorkspace((prev) => ({
          ...prev,
          profile: prev.profile
            ? {
                ...prev.profile,
                subscriptionTier: 'pro',
                subscriptionPlan: 'lifetime',
                subscriptionStatus: 'active',
              }
            : prev.profile,
        }));
      }
    }
  };

  // Boot Firestore connection check, live subscriptions & auth listener
  useEffect(() => {
    testFirestoreConnection();
    refreshServerBillingState();
    refreshCatalogLessons();

    const unsubLeaderboard = subscribeLeaderboard((entries) => {
      if (entries.length > 0) setLeaderboard(entries);
    });
    const unsubPosts = subscribeCommunityPosts((posts) => {
      if (posts.length > 0) {
        const mergedMap = new Map<string, CommunityPost>();
        [...posts, ...DEFAULT_COMMUNITY_POSTS].forEach((p) => {
          if (!mergedMap.has(p.postId)) mergedMap.set(p.postId, p);
        });
        setWorkspace((prev) => ({ ...prev, communityPosts: Array.from(mergedMap.values()) }));
      }
    });
    const unsubRooms = subscribeLanguageRooms((rooms) => {
      if (rooms.length > 0) {
        const mergedMap = new Map<string, LanguageRoom>();
        [...rooms, ...DEFAULT_LANGUAGE_ROOMS].forEach((r) => {
          if (!mergedMap.has(r.roomId)) mergedMap.set(r.roomId, r);
        });
        setWorkspace((prev) => ({ ...prev, languageRooms: Array.from(mergedMap.values()) }));
      }
    });
    const unsubAnn = subscribeAnnouncements((items) => {
      if (items.length > 0) {
        setWorkspace((prev) => ({ ...prev, announcements: items }));
      } else {
        setWorkspace((prev) => ({
          ...prev,
          announcements: prev.announcements.length > 0 ? prev.announcements : DEFAULT_ANNOUNCEMENTS,
        }));
      }
    });

    const unsubAuth = subscribeAuth(async (user) => {
      setFirebaseUser(user);
      if (user) {
        setSyncing(true);
        try {
          const remote = await loadUserFromFirestore(user.uid);
          if (remote?.profile) {
            setWorkspace((prev) => ({
              ...prev,
              profile: remote.profile ?? prev.profile,
              lessonProgress: { ...prev.lessonProgress, ...(remote.lessonProgress ?? {}) },
              vocabProgress: { ...prev.vocabProgress, ...(remote.vocabProgress ?? {}) },
              calendarEvents:
                remote.calendarEvents && remote.calendarEvents.length > 0
                  ? remote.calendarEvents
                  : prev.calendarEvents,
              certificates:
                remote.certificates && remote.certificates.length > 0
                  ? remote.certificates
                  : prev.certificates,
              conversations:
                remote.conversations && remote.conversations.length > 0
                  ? remote.conversations
                  : prev.conversations,
            }));
          } else if (workspace.profile) {
            await syncProfileToFirestore(user.uid, {
              ...workspace.profile,
              email: user.email || workspace.profile.email,
            });
          }
          await refreshServerBillingState(user);
          await refreshCatalogLessons();
        } catch {
          // Handled via structured Firestore error boundary/logs
        } finally {
          setSyncing(false);
        }
      } else {
        setIsAdmin(false);
        refreshServerBillingState(null);
      }
    });

    return () => {
      unsubLeaderboard();
      unsubPosts();
      unsubRooms();
      unsubAnn();
      unsubAuth();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignInGoogle = async () => {
    setAuthBannerError('');
    setSyncing(true);
    try {
      const user = await signInWithGoogle();
      if (workspace.profile) {
        await syncProfileToFirestore(user.uid, {
          ...workspace.profile,
          email: user.email || workspace.profile.email,
        });
      }
      await refreshServerBillingState();
    } catch (err) {
      setAuthBannerError(err instanceof Error ? err.message : 'Google Sign-In could not complete.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setIsAdmin(false);
  };

  const handleOnboardingComplete = async (newProfile: StudentProfile, report: AssessmentReport) => {
    const updatedProfile: StudentProfile = {
      ...newProfile,
      uid: firebaseUser?.uid ?? newProfile.uid,
      email: firebaseUser?.email ?? newProfile.email,
    };

    setWorkspace((prev) => ({
      ...prev,
      profile: updatedProfile,
      assessments: [report, ...prev.assessments],
    }));
    setRetakingPlacement(false);
    setActiveTab('home');

    if (firebaseUser) {
      try {
        await syncProfileToFirestore(firebaseUser.uid, updatedProfile);
        await syncAssessmentToFirestore(firebaseUser.uid, report);
        await syncLeaderboardToFirestore(firebaseUser.uid, updatedProfile);
      } catch {
        // local state stays preserved
      }
    }
  };

  const updateProfileWithStats = (
    nextLessons: Record<string, LessonProgressRecord>,
    nextVocab: Record<string, VocabProgressRecord>,
    extraMinutes = 0,
    xpDelta = 0,
    profilePatch: Partial<StudentProfile> = {}
  ) => {
    setWorkspace((prev) => {
      if (!prev.profile) return prev;
      const stats = computeDashboardStats(mergedLessons, nextLessons, nextVocab);
      const nextWeekly = [...prev.profile.weeklyMinutes];
      if (extraMinutes > 0 && nextWeekly.length === 7) {
        nextWeekly[6] = nextWeekly[6] + extraMinutes;
      }

      const conversationTurnsCount = prev.conversations.reduce(
        (sum, c) => sum + Math.floor(c.messages.length / 2),
        0
      );

      const provisionalProfile: StudentProfile = {
        ...prev.profile,
        ...profilePatch,
        englishLevel: computeEffectiveCefrLevel(
          prev.profile.englishLevel,
          mergedLessons,
          nextLessons,
          'english'
        ),
        arabicLevel: computeEffectiveCefrLevel(
          prev.profile.arabicLevel,
          mergedLessons,
          nextLessons,
          'arabic'
        ),
        totalStudyMinutes: prev.profile.totalStudyMinutes + extraMinutes,
        weeklyMinutes: nextWeekly,
        lessonsCompletedCount: stats.completedLessonsCount,
        vocabularyLearnedCount: stats.vocabularyLearnedCount,
        averageTestScore:
          stats.averageTestScore > 0 ? stats.averageTestScore : prev.profile.averageTestScore,
        xpPoints: clampXpIncrement(prev.profile.xpPoints ?? 0, xpDelta),
      };

      const nextBadges = evaluateEarnedBadges({
        profile: provisionalProfile,
        lessonProgress: nextLessons,
        certificatesCount: prev.certificates.length,
        communityPostsCount: prev.communityPosts.filter((p) => p.authorId === prev.profile?.uid).length,
        conversationTurnsCount,
      });

      const nextProfile: StudentProfile = {
        ...provisionalProfile,
        badges: nextBadges,
      };

      if (firebaseUser) {
        syncProfileToFirestore(firebaseUser.uid, nextProfile).catch(() => {});
        syncLeaderboardToFirestore(firebaseUser.uid, nextProfile).catch(() => {});
      }

      return {
        ...prev,
        profile: nextProfile,
        lessonProgress: nextLessons,
        vocabProgress: nextVocab,
      };
    });
  };

  const handleCompleteExam = (lesson: LessonModule, quizScore: number) => {
    const existing = workspace.lessonProgress[lesson.id];
    const updatedRecord: LessonProgressRecord = {
      lessonId: lesson.id,
      language: lesson.language,
      cefrLevel: lesson.cefrLevel,
      completed: quizScore >= 70 || Boolean(existing?.completed),
      quizScore: Math.max(quizScore, existing?.quizScore ?? 0),
      writingScore: existing?.writingScore ?? 0,
      writingSubmission: existing?.writingSubmission ?? '',
      aiFeedback: existing?.aiFeedback ?? '',
      offlineSaved: Boolean(existing?.offlineSaved),
      updatedAtIso: new Date().toISOString(),
    };
    const nextLessons = { ...workspace.lessonProgress, [lesson.id]: updatedRecord };

    // Also credit all 10 lesson vocabulary words if passed
    const nextVocab = { ...workspace.vocabProgress };
    if (quizScore >= 70) {
      for (const word of lesson.vocabulary) {
        const cur = nextVocab[word.id];
        nextVocab[word.id] = {
          wordId: word.id,
          language: word.language,
          mastery: Math.max(85, cur?.mastery ?? 0),
          reviewCount: (cur?.reviewCount ?? 0) + 1,
          updatedAtIso: new Date().toISOString(),
        };
        if (firebaseUser) {
          syncVocabProgressToFirestore(firebaseUser.uid, nextVocab[word.id]).catch(() => {});
        }
      }
    }

    if (firebaseUser) {
      syncLessonProgressToFirestore(firebaseUser.uid, updatedRecord).catch(() => {});
    }

    updateProfileWithStats(nextLessons, nextVocab, 15, quizScore >= 70 ? 75 : 20);
  };

  const handleSaveWritingGrade = (
    lesson: LessonModule,
    submission: string,
    grade: AiTutorGradeResponse
  ) => {
    const existing = workspace.lessonProgress[lesson.id];
    const updatedRecord: LessonProgressRecord = {
      lessonId: lesson.id,
      language: lesson.language,
      cefrLevel: lesson.cefrLevel,
      completed: Boolean(existing?.completed),
      quizScore: existing?.quizScore ?? 0,
      writingScore: grade.score,
      writingSubmission: submission,
      aiFeedback: `${grade.feedback} ${grade.somaliNotes}`.trim(),
      offlineSaved: Boolean(existing?.offlineSaved),
      updatedAtIso: new Date().toISOString(),
    };
    const nextLessons = { ...workspace.lessonProgress, [lesson.id]: updatedRecord };
    if (firebaseUser) {
      syncLessonProgressToFirestore(firebaseUser.uid, updatedRecord).catch(() => {});
    }
    updateProfileWithStats(nextLessons, workspace.vocabProgress, 10, 35);
  };

  const handleToggleOfflineLesson = (lesson: LessonModule) => {
    const isCurrentlySaved = Boolean(workspace.offlineLessons[lesson.id]);
    const nextOffline = { ...workspace.offlineLessons };
    if (isCurrentlySaved) {
      delete nextOffline[lesson.id];
    } else {
      nextOffline[lesson.id] = lesson;
    }

    const existing = workspace.lessonProgress[lesson.id];
    const updatedRecord: LessonProgressRecord = {
      lessonId: lesson.id,
      language: lesson.language,
      cefrLevel: lesson.cefrLevel,
      completed: Boolean(existing?.completed),
      quizScore: existing?.quizScore ?? 0,
      writingScore: existing?.writingScore ?? 0,
      writingSubmission: existing?.writingSubmission ?? '',
      aiFeedback: existing?.aiFeedback ?? '',
      offlineSaved: !isCurrentlySaved,
      updatedAtIso: new Date().toISOString(),
    };
    const nextLessons = { ...workspace.lessonProgress, [lesson.id]: updatedRecord };

    setWorkspace((prev) => ({
      ...prev,
      offlineLessons: nextOffline,
      lessonProgress: nextLessons,
    }));

    if (firebaseUser) {
      syncLessonProgressToFirestore(firebaseUser.uid, updatedRecord).catch(() => {});
    }
  };

  const handleUpdateWordMastery = (word: VocabItem, mastered: boolean) => {
    const existing = workspace.vocabProgress[word.id];
    const record: VocabProgressRecord = {
      wordId: word.id,
      language: word.language,
      mastery: mastered ? 95 : 40,
      reviewCount: (existing?.reviewCount ?? 0) + 1,
      updatedAtIso: new Date().toISOString(),
    };
    const nextVocab = { ...workspace.vocabProgress, [word.id]: record };
    if (firebaseUser) {
      syncVocabProgressToFirestore(firebaseUser.uid, record).catch(() => {});
    }
    updateProfileWithStats(workspace.lessonProgress, nextVocab, 2, mastered ? 10 : 3);
  };

  const handleSaveConversationTurn = (
    baseSession: ConversationSession,
    userMsg: ConversationMessage,
    assistantMsg: ConversationMessage
  ) => {
    const updatedSession: ConversationSession = {
      ...baseSession,
      messageCount: baseSession.messages.length + 2,
      lastMessagePreview: assistantMsg.content.slice(0, 120),
      updatedAtIso: assistantMsg.createdAtIso,
      messages: [...baseSession.messages, userMsg, assistantMsg],
    };

    setWorkspace((prev) => {
      const filtered = prev.conversations.filter((c) => c.sessionId !== updatedSession.sessionId);
      const nextWeekly = [...(prev.profile?.weeklyMinutes ?? [0, 0, 0, 0, 0, 0, 0])];
      if (nextWeekly.length === 7) nextWeekly[6] += 3;
      const nextProfile = prev.profile
        ? {
            ...prev.profile,
            totalStudyMinutes: prev.profile.totalStudyMinutes + 3,
            weeklyMinutes: nextWeekly,
            xpPoints: clampXpIncrement(prev.profile.xpPoints ?? 0, 15),
          }
        : prev.profile;
      return {
        ...prev,
        profile: nextProfile,
        conversations: [updatedSession, ...filtered],
      };
    });

    if (firebaseUser) {
      syncConversationMessageToFirestore(firebaseUser.uid, updatedSession, userMsg).catch(() => {});
      syncConversationMessageToFirestore(firebaseUser.uid, updatedSession, assistantMsg).catch(() => {});
    }
  };

  const handleUpdatePreferences = (patch: Partial<StudentProfile>) => {
    setWorkspace((prev) => {
      if (!prev.profile) return prev;
      const updated = { ...prev.profile, ...patch };
      if (firebaseUser) {
        syncProfileToFirestore(firebaseUser.uid, updated).catch(() => {});
      }
      return { ...prev, profile: updated };
    });
  };

  const handleIssueCertificate = (cert: CertificateRecord) => {
    setWorkspace((prev) => {
      const nextCerts = [cert, ...prev.certificates.filter((c) => c.certId !== cert.certId)];
      const nextProfile = prev.profile
        ? {
            ...prev.profile,
            xpPoints: clampXpIncrement(prev.profile.xpPoints ?? 0, 120),
            badges: evaluateEarnedBadges({
              profile: prev.profile,
              lessonProgress: prev.lessonProgress,
              certificatesCount: nextCerts.length,
              communityPostsCount: prev.communityPosts.filter((p) => p.authorId === prev.profile?.uid).length,
              conversationTurnsCount: prev.conversations.length * 2,
            }),
          }
        : prev.profile;
      if (firebaseUser && nextProfile) {
        syncProfileToFirestore(firebaseUser.uid, nextProfile).catch(() => {});
        syncLeaderboardToFirestore(firebaseUser.uid, nextProfile).catch(() => {});
      }
      return { ...prev, certificates: nextCerts, profile: nextProfile };
    });

    registerCertificateOnServer(cert);
    if (firebaseUser) {
      syncCertificateToFirestore(firebaseUser.uid, cert).catch(() => {});
    }
  };

  const handleCreateRoom = (room: LanguageRoom) => {
    setWorkspace((prev) => ({
      ...prev,
      languageRooms: [room, ...prev.languageRooms.filter((r) => r.roomId !== room.roomId)],
    }));
    if (firebaseUser) {
      createLanguageRoomInFirestore(room).catch(() => {});
    }
  };

  const handleCreateCommunityPost = (post: CommunityPost) => {
    setWorkspace((prev) => ({
      ...prev,
      communityPosts: [post, ...prev.communityPosts],
      profile: prev.profile
        ? {
            ...prev.profile,
            xpPoints: clampXpIncrement(prev.profile.xpPoints ?? 0, 20),
          }
        : prev.profile,
    }));
    if (firebaseUser) {
      createCommunityPostInFirestore(post).catch(() => {});
    }
  };

  const handleLikePost = (postId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      communityPosts: prev.communityPosts.map((p) =>
        p.postId === postId ? { ...p, likesCount: p.likesCount + 1 } : p
      ),
    }));
    if (firebaseUser) {
      likeCommunityPostInFirestore(postId).catch(() => {});
    }
  };

  const handleCreateReply = (reply: CommunityReply) => {
    if (firebaseUser) {
      createCommunityReplyInFirestore(reply).catch(() => {});
    }
  };

  const handleBlockUser = (targetUid: string) => {
    if (!targetUid || targetUid === workspace.profile?.uid) return;
    const currentBlocked = workspace.profile?.blockedUserIds ?? [];
    if (currentBlocked.includes(targetUid)) return;
    handleUpdatePreferences({ blockedUserIds: [...currentBlocked, targetUid] });
  };

  const handleUnblockUser = (targetUid: string) => {
    const currentBlocked = workspace.profile?.blockedUserIds ?? [];
    handleUpdatePreferences({
      blockedUserIds: currentBlocked.filter((id) => id !== targetUid),
    });
  };

  const handleReportContent = (params: {
    targetType: 'post' | 'reply' | 'room_message' | 'user';
    targetId: string;
    targetUserId: string;
    reason: string;
  }) => {
    if (!firebaseUser || !workspace.profile) return;
    submitSafetyReportInFirestore({
      reportId: `rep_${Date.now()}`,
      reporterId: firebaseUser.uid,
      targetType: params.targetType,
      targetId: params.targetId,
      targetUserId: params.targetUserId,
      reason: params.reason,
      status: 'open',
      createdAtIso: new Date().toISOString(),
    }).catch(() => {});
  };

  const handleAddCalendarEvent = (ev: LearningCalendarEvent) => {
    setWorkspace((prev) => ({
      ...prev,
      calendarEvents: [ev, ...prev.calendarEvents],
    }));
    if (firebaseUser) {
      syncCalendarEventToFirestore(firebaseUser.uid, ev).catch(() => {});
    }
  };

  const handleToggleCalendarEvent = (eventId: string) => {
    let updatedEvent: LearningCalendarEvent | null = null;
    setWorkspace((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.map((ev) => {
        if (ev.eventId !== eventId) return ev;
        updatedEvent = {
          ...ev,
          completed: !ev.completed,
          updatedAtIso: new Date().toISOString(),
        };
        return updatedEvent;
      }),
    }));
    if (firebaseUser && updatedEvent) {
      syncCalendarEventToFirestore(firebaseUser.uid, updatedEvent).catch(() => {});
    }
  };

  const handleDeleteCalendarEvent = (eventId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      calendarEvents: prev.calendarEvents.filter((ev) => ev.eventId !== eventId),
    }));
    if (firebaseUser) {
      deleteCalendarEventFromFirestore(firebaseUser.uid, eventId).catch(() => {});
    }
  };

  const handleExportData = () => {
    const json = exportWorkspaceJson(workspace);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `linguamaster-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    if (firebaseUser) {
      await deleteAllUserDataInFirestore(firebaseUser.uid);
    }
    clearLocalWorkspaceState();
    setWorkspace(loadLocalWorkspaceState());
    setActiveTab('home');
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

  // Allow direct public QR Certificate Verification via ?verify=<certId> even before onboarding
  if (initialVerifyId && (!workspace.profile || !workspace.profile.placementCompleted)) {
    const guestProfile: StudentProfile = {
      uid: 'public_verifier',
      fullName: 'Public Verifier',
      email: '',
      targetLanguage: 'english',
      explanationLanguage: 'somali',
      goals: [],
      englishLevel: 'A1',
      arabicLevel: 'A1',
      streakDays: 0,
      totalStudyMinutes: 0,
      lessonsCompletedCount: 0,
      vocabularyLearnedCount: 0,
      averageTestScore: 0,
      weeklyMinutes: [0, 0, 0, 0, 0, 0, 0],
      placementCompleted: false,
      theme: 'dark',
      subscriptionTier: 'free',
      subscriptionPlan: 'free',
      subscriptionStatus: 'active',
      xpPoints: 0,
      badges: [],
      blockedUserIds: [],
    };
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 p-4 sm:p-8 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <span className="font-display text-lg font-extrabold">LinguaMaster Certificate Registry</span>
          </div>
          <button
            type="button"
            onClick={() => setInitialVerifyId(null)}
            className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            Enter Academy Onboarding
          </button>
        </div>
        <ExamCenterView
          profile={guestProfile}
          certificates={workspace.certificates}
          initialVerifyId={initialVerifyId}
          onIssueCertificate={handleIssueCertificate}
          onOpenUpgrade={() => setInitialVerifyId(null)}
        />
        <OfflineIndicator />
      </div>
    );
  }

  // Show Welcome & Placement Test on first visit or when retaking placement
  if (!workspace.profile || !workspace.profile.placementCompleted || retakingPlacement) {
    return (
      <>
        <OnboardingFlow
          initialProfile={workspace.profile}
          onComplete={handleOnboardingComplete}
          onSignInGoogle={handleSignInGoogle}
          authEmail={firebaseUser?.email ?? undefined}
          emailVerified={firebaseUser?.emailVerified}
          onAuthSessionChanged={() => refreshServerBillingState()}
        />
        <OfflineIndicator />
      </>
    );
  }

  const profile = workspace.profile;
  const pricingConfig: PlatformPricingConfig = workspace.pricingConfig ?? DEFAULT_PRICING_CONFIG;

  const desktopNavItems: {
    id: AppNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'roadmaps', label: 'Roadmaps (A1–C2)', icon: Compass },
    { id: 'learn', label: 'Lessons', icon: BookOpen },
    { id: 'conversation', label: 'AI Speaking', icon: MessageSquare },
    { id: 'rooms', label: 'Language Rooms', icon: Radio },
    { id: 'vocabulary', label: 'Vocabulary', icon: Layers },
    { id: 'exams', label: 'Exams & Certs', icon: Award },
    { id: 'community', label: 'Community', icon: Globe },
    { id: 'tools', label: 'Tools & Calendar', icon: Wrench },
    { id: 'pro', label: profile.subscriptionTier === 'pro' ? 'Pro Active' : 'Go Pro ($5)', icon: Crown },
    ...(isAdmin ? [{ id: 'admin' as AppNavTab, label: 'Owner Studio', icon: ShieldCheck }] : []),
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const mobileNavItems: {
    id: AppNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'roadmaps', label: 'Roadmaps', icon: Compass },
    { id: 'learn', label: 'Learn', icon: BookOpen },
    { id: 'conversation', label: 'Speak', icon: MessageSquare },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap block leading-none">
              LinguaMaster
            </span>
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              For Everyone
            </span>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3.5 space-y-1">
          {desktopNavItems.map((item) => {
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
                className={`w-full min-h-[42px] px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-3 transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? item.id === 'roadmaps'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                      : item.id === 'admin'
                      ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                      : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                    : item.id === 'pro'
                    ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'
                    : item.id === 'admin'
                    ? 'text-violet-600 dark:text-violet-400 hover:bg-violet-500/10'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <PWAInstallButton variant="full" />
          <button
            type="button"
            onClick={() =>
              handleUpdatePreferences({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
            }
            className="w-full min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between"
          >
            <span>{profile.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            {profile.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-600" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen min-w-0">
        {/* Compact Mobile Header (48px) / Desktop Context Header */}
        <header className="sticky top-0 z-20 h-12 md:h-16 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 md:hidden min-w-0">
            <GraduationCap className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="font-display text-base font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
              LinguaMaster
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>{profile.fullName}</span>
            <span aria-hidden="true">·</span>
            <span>English {profile.englishLevel}</span>
            <span aria-hidden="true">·</span>
            <span>Arabic {profile.arabicLevel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums text-amber-600 dark:text-amber-400 font-bold">
              {profile.xpPoints} XP
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('pro')}
              className={`min-h-[34px] md:min-h-[38px] px-2.5 sm:px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active'
                  ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300 border border-amber-400/40'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{profile.subscriptionTier === 'pro' ? 'Pro' : 'Go Pro'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleUpdatePreferences({
                  targetLanguage: profile.targetLanguage === 'english' ? 'arabic' : 'english',
                })
              }
              className="min-h-[34px] md:min-h-[38px] px-2.5 sm:px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              {profile.targetLanguage === 'arabic' ? 'Arabic' : 'English'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleUpdatePreferences({ theme: profile.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label="Toggle light or dark theme"
              className="md:hidden min-h-[34px] min-w-[34px] rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              {profile.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-blue-600" />}
            </button>
          </div>
        </header>

        {authBannerError && (
          <div role="alert" className="mx-4 sm:mx-8 mt-4 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-300">
            {authBannerError}
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 pb-24 md:pb-10">
          {activeTab === 'home' && (
            <DashboardView
              profile={profile}
              lessons={mergedLessons}
              isAdmin={isAdmin}
              lessonProgress={workspace.lessonProgress}
              vocabProgress={workspace.vocabProgress}
              assessments={workspace.assessments}
              announcements={workspace.announcements}
              leaderboard={leaderboard}
              certificatesCount={workspace.certificates.length}
              onSwitchLanguage={(lang: TargetLanguage) =>
                handleUpdatePreferences({ targetLanguage: lang })
              }
              onOpenLesson={(lessonId) => {
                const lesson = mergedLessons.find((l) => l.id === lessonId);
                if (lesson) {
                  handleUpdatePreferences({ targetLanguage: lesson.language });
                }
                setSelectedLessonId(lessonId);
                setActiveTab('learn');
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'roadmaps' && (
            <RoadmapsView
              profile={profile}
              lessons={mergedLessons}
              lessonProgress={workspace.lessonProgress}
              isAdmin={isAdmin}
              onSwitchLanguage={(lang: TargetLanguage) =>
                handleUpdatePreferences({ targetLanguage: lang })
              }
              onOpenLesson={(lessonId) => {
                const lesson = mergedLessons.find((l) => l.id === lessonId);
                if (lesson) {
                  handleUpdatePreferences({ targetLanguage: lesson.language });
                }
                setSelectedLessonId(lessonId);
                setActiveTab('learn');
              }}
              onOpenUpgrade={() => setActiveTab('pro')}
              onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
            />
          )}

          {activeTab === 'learn' && (
            <AcademyView
              profile={profile}
              lessons={mergedLessons}
              isAdmin={isAdmin}
              lessonProgress={workspace.lessonProgress}
              offlineLessons={workspace.offlineLessons}
              selectedLessonId={selectedLessonId}
              onSelectLesson={setSelectedLessonId}
              onSwitchLanguage={(lang) => handleUpdatePreferences({ targetLanguage: lang })}
              onCompleteExam={handleCompleteExam}
              onSaveWritingGrade={handleSaveWritingGrade}
              onToggleOfflineLesson={handleToggleOfflineLesson}
              onReviewWord={(word) => handleUpdateWordMastery(word, true)}
              onOpenUpgrade={() => setActiveTab('pro')}
              onOpenVocabulary={() => setActiveTab('vocabulary')}
              onOpenRoadmaps={() => setActiveTab('roadmaps')}
              onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
            />
          )}

          {activeTab === 'conversation' && (
            <ConversationView
              profile={profile}
              sessions={workspace.conversations}
              dailyQuota={dailyQuota}
              onQuotaUpdate={setDailyQuota}
              onOpenRooms={() => setActiveTab('rooms')}
              onOpenUpgrade={() => setActiveTab('pro')}
              onSaveTurn={handleSaveConversationTurn}
            />
          )}

          {activeTab === 'rooms' && (
            <LanguageRoomsView
              profile={profile}
              rooms={workspace.languageRooms}
              onCreateRoom={handleCreateRoom}
              onBlockUser={handleBlockUser}
              onReportContent={handleReportContent}
              onOpenUpgrade={() => setActiveTab('pro')}
            />
          )}

          {activeTab === 'vocabulary' && (
            <VocabularyView
              profile={profile}
              lessons={mergedLessons}
              vocabProgress={workspace.vocabProgress}
              onUpdateWordMastery={handleUpdateWordMastery}
              onOpenDictionaryTool={() => {
                setToolsInitialSubTab('dictionary');
                setActiveTab('tools');
              }}
            />
          )}

          {activeTab === 'exams' && (
            <ExamCenterView
              profile={profile}
              certificates={workspace.certificates}
              initialVerifyId={initialVerifyId}
              onIssueCertificate={handleIssueCertificate}
              onOpenUpgrade={() => setActiveTab('pro')}
            />
          )}

          {activeTab === 'community' && (
            <CommunityView
              profile={profile}
              posts={workspace.communityPosts}
              isAuthenticated={Boolean(firebaseUser)}
              onCreatePost={handleCreateCommunityPost}
              onLikePost={handleLikePost}
              onCreateReply={handleCreateReply}
              onBlockUser={handleBlockUser}
              onReportContent={handleReportContent}
            />
          )}

          {activeTab === 'tools' && (
            <ToolsHubView
              profile={profile}
              calendarEvents={workspace.calendarEvents}
              onAddCalendarEvent={handleAddCalendarEvent}
              onToggleCalendarEvent={handleToggleCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
              onOpenUpgrade={() => setActiveTab('pro')}
              initialSubTab={toolsInitialSubTab}
            />
          )}

          {activeTab === 'pro' && (
            <MembershipProView
              profile={profile}
              pricing={pricingConfig}
              providers={providers}
              isAuthenticated={Boolean(firebaseUser)}
              isAdmin={isAdmin}
              onSignInGoogle={handleSignInGoogle}
              onOpenProfile={() => setActiveTab('profile')}
              onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
              onEntitlementUpdated={handleEntitlementUpdated}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminDashboardView
              adminEmail={firebaseUser?.email || OWNER_EMAIL}
              onPricingUpdated={(updatedPricing) =>
                setWorkspace((prev) => ({ ...prev, pricingConfig: updatedPricing }))
              }
              onAnnouncementPublished={(ann: PlatformAnnouncement) =>
                setWorkspace((prev) => ({
                  ...prev,
                  announcements: [ann, ...prev.announcements],
                }))
              }
              onCatalogUpdated={refreshCatalogLessons}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              firebaseUser={firebaseUser}
              offlineLessons={workspace.offlineLessons}
              syncing={syncing}
              isAdmin={isAdmin}
              onUpdatePreferences={handleUpdatePreferences}
              onSignInGoogle={handleSignInGoogle}
              onSignOut={handleSignOut}
              onAuthSessionChanged={() => refreshServerBillingState()}
              onRetakePlacement={() => setRetakingPlacement(true)}
              onOpenOfflineLesson={(lessonId) => {
                const lesson = mergedLessons.find((l) => l.id === lessonId);
                if (lesson) handleUpdatePreferences({ targetLanguage: lesson.language });
                setSelectedLessonId(lessonId);
                setActiveTab('learn');
              }}
              onRemoveOfflineLesson={handleToggleOfflineLesson}
              onOpenUpgrade={() => setActiveTab('pro')}
              onOpenAdmin={isAdmin ? () => setActiveTab('admin') : undefined}
              onExportData={handleExportData}
              onDeleteAccount={handleDeleteAccount}
              onUnblockUser={handleUnblockUser}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (60px height, 5 ergonomic items) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] pb-safe bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {mobileNavItems.map((item) => {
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
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-colors ${
                active
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
