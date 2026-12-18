import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ALL_LESSONS } from '../data/curriculum';
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_COMMUNITY_POSTS,
  DEFAULT_LANGUAGE_ROOMS,
} from '../data/platformData';
import type {
  AssessmentReport,
  CatalogLessonRecord,
  CertificateRecord,
  CommunityCategory,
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
  SafetyReport,
  StudentProfile,
  TargetLanguage,
  VocabProgressRecord,
} from '../types/lingua';
import { computeDashboardStats, sanitizeProfileBounds } from '../utils/progressionEngine';
import { DEFAULT_PRICING_CONFIG } from '../utils/subscriptionEngine';
import { db, deleteCurrentAuthUser, handleFirestoreError, OperationType } from './firebase';

const STORAGE_KEYS = {
  PROFILE: 'linguamaster_profile_v1',
  LESSONS: 'linguamaster_lessons_v1',
  VOCAB: 'linguamaster_vocab_v1',
  CONVERSATIONS: 'linguamaster_conversations_v1',
  ASSESSMENTS: 'linguamaster_assessments_v1',
  OFFLINE_BUNDLES: 'linguamaster_offline_bundles_v1',
  CERTIFICATES: 'linguamaster_certificates_v1',
  CALENDAR: 'linguamaster_calendar_v1',
  COMMUNITY: 'linguamaster_community_v1',
  ROOMS: 'linguamaster_rooms_v1',
  ANNOUNCEMENTS: 'linguamaster_announcements_v1',
};

export interface LocalWorkspaceState {
  profile: StudentProfile | null;
  lessonProgress: Record<string, LessonProgressRecord>;
  vocabProgress: Record<string, VocabProgressRecord>;
  conversations: ConversationSession[];
  assessments: AssessmentReport[];
  offlineLessons: Record<string, LessonModule>;
  certificates: CertificateRecord[];
  calendarEvents: LearningCalendarEvent[];
  communityPosts: CommunityPost[];
  languageRooms: LanguageRoom[];
  announcements: PlatformAnnouncement[];
  pricingConfig: PlatformPricingConfig;
}

export function createAutostartDemoState(): LocalWorkspaceState {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const demoProgress: Record<string, LessonProgressRecord> = {
    eng_a1_1: {
      lessonId: 'eng_a1_1',
      language: 'english',
      cefrLevel: 'A1',
      completed: true,
      quizScore: 92,
      writingScore: 86,
      writingSubmission: 'I practice speaking English every morning and review five new words with my community.',
      aiFeedback: 'Clear sentence structure and strong practical vocabulary usage.',
      offlineSaved: true,
      updatedAtIso: now,
    },
  };
  const engA1 = ALL_LESSONS.find((l) => l.id === 'eng_a1_1')!;
  const stats = computeDashboardStats(ALL_LESSONS, demoProgress, {});

  return {
    profile: {
      uid: 'local_student',
      fullName: 'Amina Hassan',
      email: '',
      targetLanguage: 'english',
      goals: ['Daily Conversation & Fluency', 'Career & Work Communication', 'Clear Pronunciation'],
      englishLevel: 'A2',
      streakDays: 6,
      totalStudyMinutes: 215,
      lessonsCompletedCount: stats.completedLessonsCount,
      vocabularyLearnedCount: stats.vocabularyLearnedCount,
      averageTestScore: stats.averageTestScore,
      weeklyMinutes: [20, 35, 25, 40, 30, 45, 20],
      placementCompleted: true,
      theme: 'dark',
      subscriptionTier: 'free',
      subscriptionPlan: 'free',
      subscriptionStatus: 'active',
      xpPoints: 185,
      badges: ['first_lesson'],
      blockedUserIds: [],
      completedRoadmapStepIds: ['step_a1_1'],
      notificationPrefs: {
        dailyLessonReminder: true,
        vocabularyChallenge: true,
        examAlerts: true,
        weeklyProgressReport: true,
        streakWarning: true,
      },
    },
    lessonProgress: demoProgress,
    vocabProgress: {},
    conversations: [
      {
        sessionId: 'conv_demo_daily',
        language: 'english',
        scenario: 'everyday',
        cefrLevel: 'A2',
        title: 'Everyday Dialogue · Daily Routine',
        messageCount: 2,
        lastMessagePreview: 'That is a great habit! What do you enjoy practicing next?',
        updatedAtIso: now,
        messages: [
          {
            id: 'm_demo_1',
            role: 'user',
            content: 'I go to work yesterday and practice speaking with friends.',
            correction: '',
            naturalExpression: '',
            createdAtIso: now,
          },
          {
            id: 'm_demo_2',
            role: 'assistant',
            content: 'That is a great habit! What do you enjoy practicing next?',
            correction: 'I went to work yesterday and practiced speaking with friends.',
            naturalExpression: 'I went to work yesterday and had a great chat with my friends.',
            vocabRecommendations: ['daily habit', 'natural phrasing', 'confident tone'],
            pronunciationFeedback: 'Pronounce the final /t/ sound clearly in "went" and "worked".',
            fluencyScore: 84,
            conversationScore: 86,
            createdAtIso: now,
          },
        ],
      },
    ],
    assessments: [
      {
        id: 'assess_demo_en',
        language: 'english',
        calculatedLevel: 'A2',
        overallScore: 68,
        grammarScore: 70,
        vocabularyScore: 75,
        readingScore: 72,
        listeningScore: 65,
        sentenceScore: 62,
        communicationScore: 64,
        weakAreas: ['Sentence Construction', 'Communication'],
        recommendationText: 'Start in English Level A2 (Elementary) and strengthen Sentence Construction.',
        createdAtIso: now,
      },
    ],
    offlineLessons: {
      eng_a1_1: engA1,
    },
    certificates: [
      {
        certId: 'CERT-LM-A1-DEMO',
        userId: 'local_student',
        studentName: 'Amina Hassan',
        language: 'english',
        cefrLevel: 'A1',
        finalScore: 92,
        issuer: 'LinguaMaster Online Academy',
        accredited: false,
        revoked: false,
        issuedAtIso: now,
      },
    ],
    calendarEvents: [
      {
        eventId: 'cal_demo_1',
        title: 'Complete English A2 Roadmap Step & Practice Speaking',
        category: 'lesson',
        language: 'english',
        scheduledDate: today,
        scheduledTime: '18:00',
        completed: false,
        createdAtIso: now,
        updatedAtIso: now,
      },
      {
        eventId: 'cal_demo_2',
        title: '1-on-1 Partner Talk Session',
        category: 'room',
        language: 'english',
        scheduledDate: today,
        scheduledTime: '20:00',
        completed: false,
        createdAtIso: now,
        updatedAtIso: now,
      },
    ],
    communityPosts: DEFAULT_COMMUNITY_POSTS,
    languageRooms: DEFAULT_LANGUAGE_ROOMS,
    announcements: DEFAULT_ANNOUNCEMENTS,
    pricingConfig: DEFAULT_PRICING_CONFIG,
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function createPersistentLearnerUid(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `lm_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    }
  } catch {
    // fallback below
  }
  return `lm_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
}

export function createDefaultGuestProfile(): StudentProfile {
  return {
    uid: createPersistentLearnerUid(),
    fullName: 'Learner',
    email: '',
    targetLanguage: 'english',
    selectedTrack: 'beginner',
    goals: ['Daily Fluency'],
    englishLevel: 'A1',
    streakDays: 1,
    totalStudyMinutes: 0,
    lessonsCompletedCount: 0,
    vocabularyLearnedCount: 0,
    averageTestScore: 0,
    weeklyMinutes: [0, 0, 0, 0, 0, 0, 0],
    placementCompleted: true,
    theme: 'dark',
    subscriptionTier: 'free',
    subscriptionPlan: 'free',
    subscriptionStatus: 'active',
    xpPoints: 0,
    badges: [],
    blockedUserIds: [],
    completedRoadmapStepIds: [],
  };
}

export function normalizeStoredProfile(raw: StudentProfile | null): StudentProfile | null {
  if (!raw) return null;
  const validUid = /^lm_[a-zA-Z0-9_-]{8,48}$/.test(String(raw.uid ?? ''))
    ? raw.uid
    : createPersistentLearnerUid();
  return {
    ...raw,
    uid: validUid,
    targetLanguage: 'english',
    selectedTrack: raw.selectedTrack ?? 'beginner',
    placementCompleted: true,
    subscriptionTier: raw.subscriptionTier === 'pro' ? 'pro' : 'free',
    subscriptionPlan: ['free', 'monthly', 'annual', 'lifetime'].includes(raw.subscriptionPlan)
      ? raw.subscriptionPlan
      : 'free',
    subscriptionStatus: ['active', 'canceled', 'expired', 'refunded'].includes(raw.subscriptionStatus)
      ? raw.subscriptionStatus
      : 'active',
    xpPoints: typeof raw.xpPoints === 'number' ? raw.xpPoints : 0,
    badges: Array.isArray(raw.badges) ? raw.badges : [],
    completedRoadmapStepIds: Array.isArray(raw.completedRoadmapStepIds) ? raw.completedRoadmapStepIds : [],
    blockedUserIds: Array.isArray(raw.blockedUserIds) ? raw.blockedUserIds : [],
    notificationPrefs: raw.notificationPrefs ?? {
      dailyLessonReminder: true,
      vocabularyChallenge: true,
      examAlerts: true,
      weeklyProgressReport: true,
      streakWarning: true,
    },
  };
}

export function loadLocalWorkspaceState(): LocalWorkspaceState {
  const storedPosts = safeParse<CommunityPost[]>(
    localStorage.getItem(STORAGE_KEYS.COMMUNITY),
    DEFAULT_COMMUNITY_POSTS
  ).filter((p) => p.language === 'english');

  const storedRooms = safeParse<LanguageRoom[]>(
    localStorage.getItem(STORAGE_KEYS.ROOMS),
    DEFAULT_LANGUAGE_ROOMS
  ).filter((r) => r.language === 'english');

  const storedProfile = normalizeStoredProfile(
    safeParse<StudentProfile | null>(localStorage.getItem(STORAGE_KEYS.PROFILE), null)
  );

  return {
    profile: storedProfile ?? createDefaultGuestProfile(),
    lessonProgress: safeParse<Record<string, LessonProgressRecord>>(localStorage.getItem(STORAGE_KEYS.LESSONS), {}),
    vocabProgress: safeParse<Record<string, VocabProgressRecord>>(localStorage.getItem(STORAGE_KEYS.VOCAB), {}),
    conversations: safeParse<ConversationSession[]>(localStorage.getItem(STORAGE_KEYS.CONVERSATIONS), []),
    assessments: safeParse<AssessmentReport[]>(localStorage.getItem(STORAGE_KEYS.ASSESSMENTS), []),
    offlineLessons: safeParse<Record<string, LessonModule>>(localStorage.getItem(STORAGE_KEYS.OFFLINE_BUNDLES), {}),
    certificates: safeParse<CertificateRecord[]>(localStorage.getItem(STORAGE_KEYS.CERTIFICATES), []),
    calendarEvents: safeParse<LearningCalendarEvent[]>(localStorage.getItem(STORAGE_KEYS.CALENDAR), []),
    communityPosts: storedPosts.length > 0 ? storedPosts : DEFAULT_COMMUNITY_POSTS,
    languageRooms: storedRooms.length > 0 ? storedRooms : DEFAULT_LANGUAGE_ROOMS,
    announcements: DEFAULT_ANNOUNCEMENTS,
    pricingConfig: DEFAULT_PRICING_CONFIG,
  };
}

export function saveLocalWorkspaceState(state: LocalWorkspaceState): void {
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(state.profile));
  localStorage.setItem(STORAGE_KEYS.LESSONS, JSON.stringify(state.lessonProgress));
  localStorage.setItem(STORAGE_KEYS.VOCAB, JSON.stringify(state.vocabProgress));
  localStorage.setItem(STORAGE_KEYS.CONVERSATIONS, JSON.stringify(state.conversations));
  localStorage.setItem(STORAGE_KEYS.ASSESSMENTS, JSON.stringify(state.assessments));
  localStorage.setItem(STORAGE_KEYS.OFFLINE_BUNDLES, JSON.stringify(state.offlineLessons));
  localStorage.setItem(STORAGE_KEYS.CERTIFICATES, JSON.stringify(state.certificates));
  localStorage.setItem(STORAGE_KEYS.CALENDAR, JSON.stringify(state.calendarEvents));
  localStorage.setItem(STORAGE_KEYS.COMMUNITY, JSON.stringify(state.communityPosts));
  localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(state.languageRooms));
  localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(state.announcements));
}

export function clearLocalWorkspaceState(): void {
  Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
}

export function exportWorkspaceJson(state: LocalWorkspaceState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      platform: 'LinguaMaster Online Academy',
      profile: state.profile,
      lessonProgress: state.lessonProgress,
      vocabProgress: state.vocabProgress,
      assessments: state.assessments,
      certificates: state.certificates,
      calendarEvents: state.calendarEvents,
      conversations: state.conversations,
    },
    null,
    2
  );
}

// ---------------------------------------------------------------------------
// Firestore Synchronization Helpers
// ---------------------------------------------------------------------------

export async function syncProfileToFirestore(uid: string, profile: StudentProfile): Promise<void> {
  const path = `users/${uid}`;
  const clean = sanitizeProfileBounds({ ...profile, uid });
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: clean.uid,
        fullName: clean.fullName,
        email: clean.email,
        targetLanguage: 'english',
        explanationLanguage: 'english',
        goals: clean.goals,
        englishLevel: clean.englishLevel,
        arabicLevel: 'A1',
        streakDays: clean.streakDays,
        totalStudyMinutes: clean.totalStudyMinutes,
        lessonsCompletedCount: clean.lessonsCompletedCount,
        vocabularyLearnedCount: clean.vocabularyLearnedCount,
        averageTestScore: clean.averageTestScore,
        weeklyMinutes: clean.weeklyMinutes,
        placementCompleted: clean.placementCompleted,
        theme: clean.theme,
        subscriptionTier: 'free',
        subscriptionPlan: 'free',
        subscriptionStatus: 'active',
        xpPoints: Math.min(250, clean.xpPoints),
        badges: [],
        completedRoadmapStepIds: clean.completedRoadmapStepIds ?? [],
        blockedUserIds: clean.blockedUserIds,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      const currentXp = Number(existingData.xpPoints ?? 0);
      const boundedXp = Math.max(currentXp, Math.min(currentXp + 500, clean.xpPoints));
      await updateDoc(ref, {
        fullName: clean.fullName,
        email: clean.email,
        targetLanguage: 'english',
        explanationLanguage: 'english',
        goals: clean.goals,
        englishLevel: clean.englishLevel,
        arabicLevel: 'A1',
        streakDays: clean.streakDays,
        totalStudyMinutes: clean.totalStudyMinutes,
        lessonsCompletedCount: clean.lessonsCompletedCount,
        vocabularyLearnedCount: clean.vocabularyLearnedCount,
        averageTestScore: clean.averageTestScore,
        weeklyMinutes: clean.weeklyMinutes,
        placementCompleted: clean.placementCompleted,
        theme: clean.theme,
        xpPoints: boundedXp,
        badges: clean.badges,
        completedRoadmapStepIds: clean.completedRoadmapStepIds ?? [],
        blockedUserIds: clean.blockedUserIds,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncLessonProgressToFirestore(
  uid: string,
  record: LessonProgressRecord
): Promise<void> {
  const path = `users/${uid}/lessonProgress/${record.lessonId}`;
  const ref = doc(db, 'users', uid, 'lessonProgress', record.lessonId);
  try {
    const snap = await getDoc(ref);
    const payload = {
      userId: uid,
      lessonId: record.lessonId,
      language: 'english',
      cefrLevel: record.cefrLevel,
      completed: record.completed,
      quizScore: Math.max(0, Math.min(100, record.quizScore)),
      writingScore: Math.max(0, Math.min(100, record.writingScore)),
      writingSubmission: record.writingSubmission.slice(0, 3000),
      aiFeedback: record.aiFeedback.slice(0, 2000),
      offlineSaved: record.offlineSaved,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        completed: payload.completed,
        quizScore: payload.quizScore,
        writingScore: payload.writingScore,
        writingSubmission: payload.writingSubmission,
        aiFeedback: payload.aiFeedback,
        offlineSaved: payload.offlineSaved,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncVocabProgressToFirestore(
  uid: string,
  record: VocabProgressRecord
): Promise<void> {
  const path = `users/${uid}/vocabProgress/${record.wordId}`;
  const ref = doc(db, 'users', uid, 'vocabProgress', record.wordId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        wordId: record.wordId,
        language: 'english',
        mastery: Math.max(0, Math.min(100, Math.round(record.mastery))),
        reviewCount: Math.max(0, Math.min(10000, Math.round(record.reviewCount))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        mastery: Math.max(0, Math.min(100, Math.round(record.mastery))),
        reviewCount: Math.max(0, Math.min(10000, Math.round(record.reviewCount))),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncAssessmentToFirestore(
  uid: string,
  report: AssessmentReport
): Promise<void> {
  const safeId = report.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/assessments/${safeId}`;
  const ref = doc(db, 'users', uid, 'assessments', safeId);
  try {
    await setDoc(ref, {
      userId: uid,
      language: 'english',
      calculatedLevel: report.calculatedLevel,
      overallScore: report.overallScore,
      grammarScore: report.grammarScore,
      vocabularyScore: report.vocabularyScore,
      readingScore: report.readingScore,
      listeningScore: report.listeningScore,
      sentenceScore: report.sentenceScore,
      communicationScore: report.communicationScore,
      weakAreas: report.weakAreas.slice(0, 6).map((w) => w.slice(0, 80)),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function syncConversationMessageToFirestore(
  uid: string,
  session: ConversationSession,
  message: ConversationMessage
): Promise<void> {
  const safeSessionId = session.sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeMsgId = message.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const sessPath = `users/${uid}/conversations/${safeSessionId}`;
  const sessRef = doc(db, 'users', uid, 'conversations', safeSessionId);
  try {
    const snap = await getDoc(sessRef);
    if (!snap.exists()) {
      await setDoc(sessRef, {
        userId: uid,
        sessionId: safeSessionId,
        language: 'english',
        scenario: session.scenario.slice(0, 80),
        cefrLevel: session.cefrLevel,
        explanationLanguage: 'english',
        title: session.title.slice(0, 140),
        messageCount: session.messageCount,
        lastMessagePreview: session.lastMessagePreview.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(sessRef, {
        title: session.title.slice(0, 140),
        messageCount: session.messageCount,
        lastMessagePreview: session.lastMessagePreview.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    }

    const msgRef = doc(db, 'users', uid, 'conversations', safeSessionId, 'messages', safeMsgId);
    await setDoc(msgRef, {
      userId: uid,
      role: message.role,
      content: message.content.slice(0, 4000),
      correction: message.correction.slice(0, 1500),
      somaliExplanation: '',
      naturalExpression: message.naturalExpression.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, sessPath);
  }
}

export async function syncCalendarEventToFirestore(
  uid: string,
  ev: LearningCalendarEvent
): Promise<void> {
  const safeId = ev.eventId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/calendarEvents/${safeId}`;
  const ref = doc(db, 'users', uid, 'calendarEvents', safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        eventId: safeId,
        title: ev.title.slice(0, 140),
        category: ev.category,
        language: 'english',
        scheduledDate: ev.scheduledDate.slice(0, 20),
        scheduledTime: ev.scheduledTime.slice(0, 10),
        completed: ev.completed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: ev.title.slice(0, 140),
        category: ev.category,
        language: 'english',
        scheduledDate: ev.scheduledDate.slice(0, 20),
        scheduledTime: ev.scheduledTime.slice(0, 10),
        completed: ev.completed,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCalendarEventFromFirestore(uid: string, eventId: string): Promise<void> {
  const safeId = eventId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/calendarEvents/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'calendarEvents', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncCertificateToFirestore(uid: string, cert: CertificateRecord): Promise<void> {
  const safeId = cert.certId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `certificates/${safeId}`;
  try {
    await setDoc(doc(db, 'certificates', safeId), {
      certId: safeId,
      userId: uid,
      studentName: cert.studentName.slice(0, 120),
      language: 'english',
      cefrLevel: cert.cefrLevel,
      finalScore: Math.max(70, Math.min(100, Math.round(cert.finalScore))),
      issuer: 'LinguaMaster Online Academy',
      accredited: false,
      revoked: false,
      issuedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function lookupCertificateFromFirestore(certId: string): Promise<CertificateRecord | null> {
  const safeId = certId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `certificates/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'certificates', safeId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      certId: String(d.certId ?? snap.id),
      userId: String(d.userId ?? ''),
      studentName: String(d.studentName ?? 'Learner'),
      language: 'english',
      cefrLevel: d.cefrLevel ?? 'A1',
      finalScore: Number(d.finalScore ?? 0),
      issuer: String(d.issuer ?? 'LinguaMaster Online Academy'),
      accredited: Boolean(d.accredited),
      revoked: Boolean(d.revoked),
      issuedAtIso: d.issuedAt?.toDate ? d.issuedAt.toDate().toISOString() : new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function syncLeaderboardToFirestore(uid: string, profile: StudentProfile): Promise<void> {
  const path = `leaderboardProfiles/${uid}`;
  const ref = doc(db, 'leaderboardProfiles', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: profile.fullName.slice(0, 120),
        englishLevel: profile.englishLevel,
        arabicLevel: 'A1',
        xpPoints: Math.min(250, Math.max(0, Math.round(profile.xpPoints))),
        streakDays: Math.max(0, Math.round(profile.streakDays)),
        badgesCount: Math.min(40, profile.badges.length),
        flagged: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      const prevXp = Number(existing.xpPoints ?? 0);
      const boundedXp = Math.max(prevXp, Math.min(prevXp + 250, Math.round(profile.xpPoints)));
      await updateDoc(ref, {
        displayName: profile.fullName.slice(0, 120),
        englishLevel: profile.englishLevel,
        arabicLevel: 'A1',
        xpPoints: boundedXp,
        streakDays: Math.max(0, Math.round(profile.streakDays)),
        badgesCount: Math.min(40, profile.badges.length),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createCommunityPostInFirestore(params: {
  postId: string;
  authorId: string;
  authorName: string;
  authorLevel: StudentProfile['englishLevel'];
  category: CommunityCategory;
  language: TargetLanguage;
  title: string;
  body: string;
}): Promise<void> {
  const safeId = params.postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `communityPosts/${safeId}`;
  try {
    await setDoc(doc(db, 'communityPosts', safeId), {
      postId: safeId,
      authorId: params.authorId,
      authorName: params.authorName.slice(0, 120),
      authorLevel: params.authorLevel,
      category: params.category,
      language: 'english',
      title: params.title.trim().slice(0, 160),
      body: params.body.trim().slice(0, 3000),
      likesCount: 0,
      hiddenByModerator: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function likeCommunityPostInFirestore(postId: string): Promise<void> {
  const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `communityPosts/${safeId}`;
  try {
    await updateDoc(doc(db, 'communityPosts', safeId), {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createCommunityReplyInFirestore(params: {
  postId: string;
  replyId: string;
  authorId: string;
  authorName: string;
  body: string;
}): Promise<void> {
  const safePostId = params.postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeReplyId = params.replyId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `communityPosts/${safePostId}/replies/${safeReplyId}`;
  try {
    await setDoc(doc(db, 'communityPosts', safePostId, 'replies', safeReplyId), {
      replyId: safeReplyId,
      postId: safePostId,
      authorId: params.authorId,
      authorName: params.authorName.slice(0, 120),
      body: params.body.trim().slice(0, 1500),
      hiddenByModerator: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchRepliesForPost(postId: string): Promise<CommunityReply[]> {
  const safePostId = postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `communityPosts/${safePostId}/replies`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'communityPosts', safePostId, 'replies'),
        where('postId', '==', safePostId),
        where('hiddenByModerator', '==', false),
        orderBy('createdAt', 'asc')
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        replyId: String(data.replyId ?? d.id),
        postId: String(data.postId ?? safePostId),
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'Learner'),
        body: String(data.body ?? ''),
        hiddenByModerator: Boolean(data.hiddenByModerator),
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createLanguageRoomInFirestore(room: LanguageRoom): Promise<void> {
  const safeId = room.roomId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `languageRooms/${safeId}`;
  try {
    await setDoc(doc(db, 'languageRooms', safeId), {
      roomId: safeId,
      title: room.title.slice(0, 120),
      language: 'english',
      levelTier: room.levelTier,
      proOnly: room.proOnly,
      topic: room.topic.slice(0, 240),
      hostId: room.hostId,
      hostName: room.hostName.slice(0, 120),
      scheduledFor: room.scheduledFor.slice(0, 60),
      status: room.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitSafetyReportInFirestore(report: SafetyReport): Promise<void> {
  const safeId = report.reportId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `safetyReports/${safeId}`;
  try {
    await setDoc(doc(db, 'safetyReports', safeId), {
      reportId: safeId,
      reporterId: report.reporterId,
      targetType: report.targetType,
      targetId: report.targetId.slice(0, 128),
      targetUserId: report.targetUserId.slice(0, 128),
      reason: report.reason.slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function moderateSafetyReportInFirestore(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<void> {
  const safeId = reportId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `safetyReports/${safeId}`;
  try {
    await updateDoc(doc(db, 'safetyReports', safeId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function moderateCommunityPostInFirestore(
  postId: string,
  hiddenByModerator: boolean
): Promise<void> {
  const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `communityPosts/${safeId}`;
  try {
    await updateDoc(doc(db, 'communityPosts', safeId), {
      hiddenByModerator,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function publishAnnouncementInFirestore(ann: PlatformAnnouncement): Promise<void> {
  const safeId = ann.announcementId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `announcements/${safeId}`;
  try {
    await setDoc(doc(db, 'announcements', safeId), {
      announcementId: safeId,
      title: ann.title.slice(0, 140),
      body: ann.body.slice(0, 1500),
      category: ann.category,
      active: ann.active,
      authorEmail: ann.authorEmail.slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveCatalogLessonInFirestore(lesson: CatalogLessonRecord): Promise<void> {
  const safeId = lesson.lessonId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `catalogLessons/${safeId}`;
  try {
    await setDoc(doc(db, 'catalogLessons', safeId), {
      lessonId: safeId,
      language: 'english',
      cefrLevel: lesson.cefrLevel,
      title: lesson.title.slice(0, 160),
      subtitle: lesson.subtitle.slice(0, 300),
      grammarTopic: lesson.grammarTopic.slice(0, 160),
      grammarSummary: lesson.grammarSummary.slice(0, 1200),
      somaliExplanation: '',
      active: lesson.active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function savePricingConfigInFirestore(pricing: PlatformPricingConfig): Promise<void> {
  const path = `platformConfig/${pricing.configId}`;
  try {
    await setDoc(doc(db, 'platformConfig', pricing.configId), {
      configId: pricing.configId,
      monthlyPriceUsd: pricing.monthlyPriceUsd,
      annualPriceUsd: pricing.annualPriceUsd,
      lifetimePriceUsd: pricing.lifetimePriceUsd,
      freeDailyAiLimit: pricing.freeDailyAiLimit,
      proDailyAiLimit: pricing.proDailyAiLimit,
      updatedBy: pricing.updatedBy.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'leaderboardProfiles';
  const q = query(
    collection(db, path),
    where('flagged', '==', false),
    orderBy('xpPoints', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: LeaderboardEntry[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? 'Learner'),
          englishLevel: data.englishLevel ?? 'A1',
          xpPoints: Number(data.xpPoints ?? 0),
          streakDays: Number(data.streakDays ?? 1),
          badgesCount: Number(data.badgesCount ?? 0),
          flagged: Boolean(data.flagged),
          updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
        };
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('Leaderboard listener error:', err.message);
    }
  );
}

export function subscribeCommunityPosts(onData: (posts: CommunityPost[]) => void): () => void {
  const q = query(
    collection(db, 'communityPosts'),
    where('hiddenByModerator', '==', false),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const posts: CommunityPost[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            postId: String(data.postId ?? d.id),
            authorId: String(data.authorId ?? ''),
            authorName: String(data.authorName ?? 'Learner'),
            authorLevel: data.authorLevel ?? 'A1',
            category: data.category === 'arabic' ? 'english' : (data.category ?? 'english'),
            language: 'english' as const,
            title: String(data.title ?? ''),
            body: String(data.body ?? ''),
            likesCount: Number(data.likesCount ?? 0),
            hiddenByModerator: Boolean(data.hiddenByModerator),
            createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
            updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
          };
        })
        .filter((p) => p.title.length > 0);
      onData(posts);
    },
    () => {}
  );
}

export function subscribeAnnouncements(onData: (items: PlatformAnnouncement[]) => void): () => void {
  const q = query(
    collection(db, 'announcements'),
    where('active', '==', true),
    orderBy('createdAt', 'desc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PlatformAnnouncement[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          announcementId: String(data.announcementId ?? d.id),
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          category: data.category ?? 'course',
          active: Boolean(data.active),
          authorEmail: String(data.authorEmail ?? ''),
          createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        };
      });
      onData(items);
    },
    () => {}
  );
}

export function subscribeLanguageRooms(onData: (rooms: LanguageRoom[]) => void): () => void {
  const q = query(
    collection(db, 'languageRooms'),
    where('status', 'in', ['live', 'scheduled']),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: LanguageRoom[] = snap.docs
        .filter((d) => d.data().language !== 'arabic')
        .map((d) => {
          const data = d.data();
          return {
            roomId: String(data.roomId ?? d.id),
            title: String(data.title ?? ''),
            language: 'english',
            levelTier: data.levelTier ?? 'beginner',
            proOnly: Boolean(data.proOnly),
            topic: String(data.topic ?? ''),
            hostId: String(data.hostId ?? ''),
            hostName: String(data.hostName ?? 'Host'),
            scheduledFor: String(data.scheduledFor ?? 'Live'),
            status: data.status ?? 'live',
            createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
            updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
          };
        });
      onData(items);
    },
    () => {}
  );
}

export async function fetchSafetyReportsForModerator(): Promise<SafetyReport[]> {
  const path = 'safetyReports';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(40)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        reportId: String(data.reportId ?? d.id),
        reporterId: String(data.reporterId ?? ''),
        targetType: data.targetType ?? 'post',
        targetId: String(data.targetId ?? ''),
        targetUserId: String(data.targetUserId ?? ''),
        reason: String(data.reason ?? ''),
        status: data.status ?? 'open',
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadUserFromFirestore(uid: string): Promise<Partial<LocalWorkspaceState> | null> {
  const userPath = `users/${uid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.exists()) return null;

    const raw = userSnap.data();
    const profile: StudentProfile = {
      uid,
      fullName: String(raw.fullName ?? 'Learner'),
      email: String(raw.email ?? ''),
      targetLanguage: 'english',
      goals: Array.isArray(raw.goals) ? raw.goals.map(String) : [],
      englishLevel: raw.englishLevel ?? 'A1',
      streakDays: Number(raw.streakDays ?? 1),
      totalStudyMinutes: Number(raw.totalStudyMinutes ?? 0),
      lessonsCompletedCount: Number(raw.lessonsCompletedCount ?? 0),
      vocabularyLearnedCount: Number(raw.vocabularyLearnedCount ?? 0),
      averageTestScore: Number(raw.averageTestScore ?? 0),
      weeklyMinutes: Array.isArray(raw.weeklyMinutes) ? raw.weeklyMinutes.map(Number) : [0, 0, 0, 0, 0, 0, 0],
      placementCompleted: Boolean(raw.placementCompleted),
      theme: raw.theme === 'light' ? 'light' : 'dark',
      subscriptionTier: raw.subscriptionTier === 'pro' ? 'pro' : 'free',
      subscriptionPlan: raw.subscriptionPlan ?? 'free',
      subscriptionStatus: raw.subscriptionStatus ?? 'active',
      xpPoints: Number(raw.xpPoints ?? 0),
      badges: Array.isArray(raw.badges) ? raw.badges.map(String) : [],
      completedRoadmapStepIds: Array.isArray(raw.completedRoadmapStepIds) ? raw.completedRoadmapStepIds.map(String) : [],
      blockedUserIds: Array.isArray(raw.blockedUserIds) ? raw.blockedUserIds.map(String) : [],
    };

    const lessonSnap = await getDocs(
      query(collection(db, 'users', uid, 'lessonProgress'), where('userId', '==', uid))
    );
    const lessonProgress: Record<string, LessonProgressRecord> = {};
    lessonSnap.forEach((d) => {
      const data = d.data();
      if (data.language === 'arabic') return;
      lessonProgress[d.id] = {
        lessonId: String(data.lessonId ?? d.id),
        language: 'english',
        cefrLevel: data.cefrLevel ?? 'A1',
        completed: Boolean(data.completed),
        quizScore: Number(data.quizScore ?? 0),
        writingScore: Number(data.writingScore ?? 0),
        writingSubmission: String(data.writingSubmission ?? ''),
        aiFeedback: String(data.aiFeedback ?? ''),
        offlineSaved: Boolean(data.offlineSaved),
        updatedAtIso: new Date().toISOString(),
      };
    });

    const vocabSnap = await getDocs(
      query(collection(db, 'users', uid, 'vocabProgress'), where('userId', '==', uid))
    );
    const vocabProgress: Record<string, VocabProgressRecord> = {};
    vocabSnap.forEach((d) => {
      const data = d.data();
      if (data.language === 'arabic') return;
      vocabProgress[d.id] = {
        wordId: String(data.wordId ?? d.id),
        language: 'english',
        mastery: Number(data.mastery ?? 0),
        reviewCount: Number(data.reviewCount ?? 0),
        updatedAtIso: new Date().toISOString(),
      };
    });

    const calSnap = await getDocs(
      query(collection(db, 'users', uid, 'calendarEvents'), where('userId', '==', uid))
    );
    const calendarEvents: LearningCalendarEvent[] = calSnap.docs
      .filter((d) => d.data().language !== 'arabic')
      .map((d) => {
        const data = d.data();
        return {
          eventId: String(data.eventId ?? d.id),
          title: String(data.title ?? ''),
          category: data.category ?? 'custom',
          language: 'english',
          scheduledDate: String(data.scheduledDate ?? ''),
          scheduledTime: String(data.scheduledTime ?? '18:00'),
          completed: Boolean(data.completed),
          createdAtIso: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
        };
      });

    const certSnap = await getDocs(query(collection(db, 'certificates'), where('userId', '==', uid)));
    const certificates: CertificateRecord[] = certSnap.docs
      .filter((d) => d.data().language !== 'arabic')
      .map((d) => {
        const data = d.data();
        return {
          certId: String(data.certId ?? d.id),
          userId: String(data.userId ?? uid),
          studentName: String(data.studentName ?? profile.fullName),
          language: 'english',
          cefrLevel: data.cefrLevel ?? 'A1',
          finalScore: Number(data.finalScore ?? 0),
          issuer: String(data.issuer ?? 'LinguaMaster Online Academy'),
          accredited: Boolean(data.accredited),
          revoked: Boolean(data.revoked),
          issuedAtIso: data.issuedAt?.toDate ? data.issuedAt.toDate().toISOString() : new Date().toISOString(),
        };
      });

    const convSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'conversations'),
        where('userId', '==', uid),
        orderBy('updatedAt', 'desc')
      )
    );
    const conversations: ConversationSession[] = [];
    for (const d of convSnap.docs.slice(0, 12)) {
      const data = d.data();
      if (data.language === 'arabic') continue;
      const msgsSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'conversations', d.id, 'messages'),
          where('userId', '==', uid),
          orderBy('createdAt', 'asc')
        )
      );
      const messages: ConversationMessage[] = msgsSnap.docs.map((m) => {
        const md = m.data();
        return {
          id: m.id,
          role: md.role === 'user' ? 'user' : 'assistant',
          content: String(md.content ?? ''),
          correction: String(md.correction ?? ''),
          naturalExpression: String(md.naturalExpression ?? ''),
          createdAtIso: new Date().toISOString(),
        };
      });
      conversations.push({
        sessionId: d.id,
        language: 'english',
        scenario: data.scenario ?? 'everyday',
        cefrLevel: data.cefrLevel ?? 'A1',
        title: String(data.title ?? 'Conversation'),
        messageCount: Number(data.messageCount ?? messages.length),
        lastMessagePreview: String(data.lastMessagePreview ?? ''),
        updatedAtIso: new Date().toISOString(),
        messages,
      });
    }

    return { profile, lessonProgress, vocabProgress, conversations, calendarEvents, certificates };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export async function deleteAllUserDataInFirestore(uid: string): Promise<void> {
  try {
    const subcollections = ['lessonProgress', 'vocabProgress', 'assessments', 'calendarEvents'];
    for (const sub of subcollections) {
      const snap = await getDocs(query(collection(db, 'users', uid, sub), where('userId', '==', uid)));
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
      }
    }
    const convSnap = await getDocs(
      query(collection(db, 'users', uid, 'conversations'), where('userId', '==', uid))
    );
    for (const c of convSnap.docs) {
      const msgSnap = await getDocs(
        query(collection(db, 'users', uid, 'conversations', c.id, 'messages'), where('userId', '==', uid))
      );
      for (const m of msgSnap.docs) {
        await deleteDoc(m.ref);
      }
      await deleteDoc(c.ref);
    }
    await deleteDoc(doc(db, 'leaderboardProfiles', uid)).catch(() => {});
    await deleteDoc(doc(db, 'users', uid)).catch(() => {});
    await deleteCurrentAuthUser().catch(() => {});
  } catch (err) {
    console.error('Account deletion partial warning:', err);
  }
}
