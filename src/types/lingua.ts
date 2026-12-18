export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type CourseTrack = 'beginner' | 'intermediate' | 'advanced';

export type TargetLanguage = 'english';

export type ThemeMode = 'dark' | 'light';

export type SubscriptionTier = 'free' | 'pro';

export type SubscriptionPlan = 'free' | 'monthly' | 'annual' | 'lifetime';

export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'refunded';

export type PaymentProvider =
  | 'apple_iap'
  | 'google_play'
  | 'revenuecat'
  | 'stripe'
  | 'waafipay_somali'
  | 'admin_grant';

export type AdminRole = 'super_admin' | 'content_editor' | 'moderator' | 'finance_admin';

export type PlacementSkill =
  | 'grammar'
  | 'vocabulary'
  | 'reading'
  | 'sentence'
  | 'listening'
  | 'communication';

export interface NotificationPreferences {
  dailyLessonReminder: boolean;
  vocabularyChallenge: boolean;
  examAlerts: boolean;
  weeklyProgressReport: boolean;
  streakWarning: boolean;
}

export interface RoadmapStepTip {
  id: string;
  cefrLevel: CefrLevel;
  stepOrder: number;
  title: string;
  actionTask: string;
  practicalTip: string;
  accentColor: 'blue' | 'yellow' | 'red' | 'emerald';
}

export interface StudentProfile {
  uid: string;
  fullName: string;
  email: string;
  targetLanguage: TargetLanguage;
  selectedTrack?: CourseTrack;
  goals: string[];
  englishLevel: CefrLevel;
  streakDays: number;
  totalStudyMinutes: number;
  lessonsCompletedCount: number;
  vocabularyLearnedCount: number;
  averageTestScore: number;
  weeklyMinutes: number[];
  placementCompleted: boolean;
  theme: ThemeMode;
  subscriptionTier: SubscriptionTier;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  xpPoints: number;
  badges: string[];
  blockedUserIds: string[];
  completedRoadmapStepIds?: string[];
  notificationPrefs?: NotificationPreferences;
}

export interface PlacementQuestion {
  id: string;
  language: TargetLanguage;
  skill: PlacementSkill;
  level: CefrLevel;
  difficulty: number;
  prompt: string;
  passage?: string;
  audioScript?: string;
  options: string[];
  correctIndex: number;
}

export interface PlacementAnswer {
  questionId: string;
  selectedIndex: number;
}

export interface AssessmentReport {
  id: string;
  language: TargetLanguage;
  calculatedLevel: CefrLevel;
  overallScore: number;
  grammarScore: number;
  vocabularyScore: number;
  readingScore: number;
  listeningScore: number;
  sentenceScore: number;
  communicationScore: number;
  weakAreas: string[];
  recommendationText: string;
  createdAtIso: string;
}

export interface VocabItem {
  id: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  lessonId: string;
  word: string;
  partOfSpeech: string;
  phonetic: string;
  pronunciationGuide?: string;
  syllables?: string;
  somaliMeaning: string;
  exampleSentence: string;
  audioText: string;
}

export interface VerbPatternEntry {
  baseForm: string;
  pastForm: string;
  participleForm: string;
  somaliMeaning: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  studyTip?: string;
}

export interface DailyLifeSentence {
  id: string;
  situation: string;
  english: string;
  somali: string;
  pronunciationTip: string;
}

export interface LessonModule {
  id: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  stageOrder: number;
  proOnly?: boolean;
  title: string;
  subtitle: string;
  durationMinutes: number;
  grammarTopic: string;
  grammarSummary: string;
  grammarFormula: string;
  grammarExamples: { target: string; somali: string }[];
  dailySentences?: DailyLifeSentence[];
  vocabulary: VocabItem[];
  verbTitle: string;
  verbEntries: VerbPatternEntry[];
  readingTitle: string;
  readingPassage: string;
  readingQuestion: QuizQuestion;
  listeningPromptTitle: string;
  listeningAudioScript: string;
  listeningQuestion: QuizQuestion;
  writingPrompt: string;
  writingRubricHint: string;
  speakingChallengePrompt: string;
  speakingSampleAnswer: string;
  examQuestions: QuizQuestion[];
}

export type SpecialEnglishSound = 'P' | 'V' | 'Z' | 'SH' | 'CH' | 'TH' | 'PH';

export type BeginnerStepColorTheme =
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'purple'
  | 'cyan'
  | 'orange'
  | 'pink'
  | 'teal';

export interface ZeroToA1LearnItem {
  en: string;
  meaning: string;
  pronunciation: string;
  cue_icon?: string;
  special_sounds?: SpecialEnglishSound[];
  example_en: string;
  example_cue: string;
  audio_text: string;
}

export interface ZeroToA1ListenItem {
  id: string;
  audio_text: string;
  hint: string;
}

export interface ZeroToA1QuizQuestion {
  id: string;
  type: 'multiple_choice' | 'fill_blank' | 'match_pairs';
  question: string;
  options?: string[];
  pairs?: { en: string; meaning: string }[];
  answer: string;
}

export interface ZeroToA1ReviewPrompt {
  instruction: string;
  en: string;
  cue: string;
  pronunciation: string;
  audio_text: string;
}

export interface ZeroToA1LessonDraft {
  id: string;
  stepNumber: number;
  lessonCode: string;
  cefr: 'Pre-A1' | 'A1';
  durationMinutes: number;
  title: string;
  subtitle: string;
  intro: string;
  icon: string;
  sound_focus: SpecialEnglishSound[];
  learn: ZeroToA1LearnItem[];
  listen: ZeroToA1ListenItem[];
  quiz: ZeroToA1QuizQuestion[];
  review_prompt: ZeroToA1ReviewPrompt;
}

export interface ZeroToA1Lesson extends ZeroToA1LessonDraft {
  order: number;
  is_locked: boolean;
  pass_score_percent: 80;
  unlock_condition: string;
  xp_reward: number;
}

export interface ZeroToA1StepMeta {
  stepNumber: number;
  order: number;
  is_locked: boolean;
  pass_score_percent: 80;
  unlock_condition: string;
  xp_reward: number;
  title: string;
  summary: string;
  colorTheme: BeginnerStepColorTheme;
}

export interface LessonProgressRecord {
  lessonId: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  completed: boolean;
  quizScore: number;
  writingScore: number;
  writingSubmission: string;
  aiFeedback: string;
  offlineSaved: boolean;
  updatedAtIso: string;
}

export interface VocabProgressRecord {
  wordId: string;
  language: TargetLanguage;
  mastery: number;
  reviewCount: number;
  updatedAtIso: string;
}

export type ConversationScenarioId =
  | 'everyday'
  | 'university'
  | 'job_interview'
  | 'academic_debate'
  | 'travel';

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  correction: string;
  naturalExpression: string;
  vocabRecommendations?: string[];
  pronunciationFeedback?: string;
  fluencyScore?: number;
  conversationScore?: number;
  createdAtIso: string;
}

export interface ConversationSession {
  sessionId: string;
  language: TargetLanguage;
  scenario: ConversationScenarioId;
  cefrLevel: CefrLevel;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  updatedAtIso: string;
  messages: ConversationMessage[];
}

export interface AiTutorRecommendation {
  nextLesson: LessonModule | null;
  weakestSkill: string;
  headline: string;
  guidance: string;
  unlearnedVocabCount: number;
}

export interface PlatformPricingConfig {
  configId: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  lifetimePriceUsd: number;
  freeDailyAiLimit: number;
  proDailyAiLimit: number;
  updatedBy: string;
  updatedAtIso: string;
}

export interface ProviderAvailability {
  apple_iap: boolean;
  google_play: boolean;
  revenuecat: boolean;
  stripe: boolean;
  waafipay_somali: boolean;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  plan: SubscriptionPlan;
  provider: PaymentProvider;
  amountUsd: number;
  status: 'succeeded' | 'failed' | 'refunded' | 'canceled';
  externalRef: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AiUsageLogEntry {
  id: string;
  userId: string;
  endpoint: string;
  tier: SubscriptionTier;
  estimatedTokens: number;
  estimatedCostUsd: number;
  createdAtIso: string;
}

export interface LanguageRoom {
  roomId: string;
  title: string;
  language: TargetLanguage;
  levelTier: 'beginner' | 'intermediate' | 'advanced';
  proOnly: boolean;
  topic: string;
  hostId: string;
  hostName: string;
  scheduledFor: string;
  status: 'live' | 'scheduled' | 'closed';
  maxSeats?: number;
  createdAtIso: string;
  updatedAtIso: string;
  activeParticipantsCount?: number;
}

export interface RoomChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderLevel: CefrLevel;
  text: string;
  isVoiceTranscript?: boolean;
  createdAtIso: string;
}

export type ExamCategory =
  | 'placement'
  | 'weekly'
  | 'monthly'
  | 'grammar'
  | 'vocabulary'
  | 'reading'
  | 'listening'
  | 'writing'
  | 'speaking'
  | 'final_mastery';

export interface PlatformExamDefinition {
  id: string;
  title: string;
  category: ExamCategory;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  proOnly: boolean;
  durationMinutes: number;
  passingScore: number;
  questions: QuizQuestion[];
  listeningScript?: string;
  writingPrompt?: string;
  speakingPrompt?: string;
}

export interface CertificateRecord {
  certId: string;
  userId: string;
  studentName: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  finalScore: number;
  issuer: string;
  accredited: boolean;
  revoked: boolean;
  issuedAtIso: string;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  englishLevel: CefrLevel;
  xpPoints: number;
  streakDays: number;
  badgesCount: number;
  flagged: boolean;
  updatedAtIso: string;
}

export type CommunityCategory =
  | 'english'
  | 'writing_challenge'
  | 'vocab_competition'
  | 'qa'
  | 'announcement';

export interface CommunityPost {
  postId: string;
  authorId: string;
  authorName: string;
  authorLevel: CefrLevel;
  category: CommunityCategory;
  language: TargetLanguage;
  title: string;
  body: string;
  likesCount: number;
  hiddenByModerator: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CommunityReply {
  replyId: string;
  postId: string;
  authorId: string;
  authorName: string;
  body: string;
  hiddenByModerator: boolean;
  createdAtIso: string;
}

export interface SafetyReport {
  reportId: string;
  reporterId: string;
  targetType: 'post' | 'reply' | 'room_message' | 'user';
  targetId: string;
  targetUserId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAtIso: string;
}

export interface PlatformAnnouncement {
  announcementId: string;
  title: string;
  body: string;
  category: 'course' | 'exam' | 'community' | 'billing';
  active: boolean;
  authorEmail: string;
  createdAtIso: string;
}

export interface LearningCalendarEvent {
  eventId: string;
  title: string;
  category: 'lesson' | 'exam' | 'room' | 'custom';
  language: TargetLanguage;
  scheduledDate: string;
  scheduledTime: string;
  completed: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface DictionaryEntry {
  id: string;
  language: TargetLanguage;
  word: string;
  partOfSpeech: string;
  phonetic: string;
  somaliMeaning: string;
  englishGloss: string;
  exampleSentence: string;
  cefrLevel: CefrLevel;
}

export interface AcademicTopic {
  id: string;
  title: string;
  category: 'research_writing' | 'presentations' | 'citations' | 'formal_communication';
  proOnly: boolean;
  summary: string;
  keyPhrases: string[];
  sampleParagraph: string;
}

export interface ListeningTrack {
  id: string;
  title: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  proOnly: boolean;
  durationLabel: string;
  transcript: string;
  questions: QuizQuestion[];
}

export interface BadgeDefinition {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  iconName: 'award' | 'flame' | 'book' | 'mic' | 'globe' | 'shield' | 'sparkles';
}

export interface CatalogVocabDraft {
  word: string;
  partOfSpeech: string;
  phonetic: string;
  somaliMeaning: string;
  exampleSentence: string;
}

export interface CatalogLessonRecord {
  lessonId: string;
  language: TargetLanguage;
  cefrLevel: CefrLevel;
  stageOrder?: number;
  durationMinutes?: number;
  proOnly?: boolean;
  title: string;
  subtitle: string;
  grammarTopic: string;
  grammarSummary: string;
  exampleSentence?: string;
  somaliTranslation?: string;
  vocabularyItems?: CatalogVocabDraft[];
  quizQuestions?: QuizQuestion[];
  active: boolean;
  updatedAtIso: string;
}

export interface EvcHumanChallengeResponse {
  challengeId: string;
  question: string;
  issuedAtMs: number;
  challengeToken: string;
}

export interface EvcCheckoutIntentResponse {
  intentId: string;
  intentToken: string;
  paymentTag: string;
  plan: 'monthly';
  amountUsd: number;
  senderPhone: string;
  maskedMerchantPhone: string;
  expiresAtMs: number;
}

export interface EvcCheckoutRevealResponse {
  intentId: string;
  merchantNumber: string;
  merchantLocalNumber: string;
  ussdCode: string;
  paymentTag: string;
  nonce: string;
  amountUsd: number;
  expiresAtMs: number;
}

export interface EvcPaymentRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  plan: 'monthly' | 'annual';
  amountUsd: number;
  senderPhone: string;
  transactionRef: string;
  paymentTag?: string;
  merchantNumber: string;
  status: 'pending' | 'approved' | 'rejected';
  riskLevel?: 'trusted' | 'review' | 'flagged';
  priorRejections?: number;
  note?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  role: AdminRole;
  active: boolean;
  createdAtIso: string;
}
