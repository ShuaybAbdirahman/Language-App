import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  DownloadCloud,
  FileText,
  GraduationCap,
  Headphones,
  Lock,
  Mic,
  PenTool,
  Play,
  Square,
  Volume2,
  Award,
  Crown,
  Compass,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ALL_LESSONS } from '../data/curriculum';
import { gradeWritingWithAi, type AiTutorGradeResponse } from '../services/aiService';
import { speakText, startVoiceCapture, type SpeechCaptureController } from '../services/audioService';
import type {
  ExplanationLanguage,
  LessonModule,
  LessonProgressRecord,
  StudentProfile,
  TargetLanguage,
  VocabItem,
} from '../types/lingua';
import { CEFR_LABELS } from '../utils/assessmentEngine';
import {
  getLessonsForLanguage,
  isLessonUnlocked,
  PASSING_SCORE,
} from '../utils/progressionEngine';
import { canAccessLesson, getEffectiveTier } from '../utils/subscriptionEngine';

interface AcademyViewProps {
  profile: StudentProfile;
  lessons?: LessonModule[];
  isAdmin?: boolean;
  lessonProgress: Record<string, LessonProgressRecord>;
  offlineLessons: Record<string, LessonModule>;
  selectedLessonId: string | null;
  onSelectLesson: (lessonId: string | null) => void;
  onSwitchLanguage: (lang: TargetLanguage) => void;
  onCompleteExam: (lesson: LessonModule, quizScore: number) => void;
  onSaveWritingGrade: (lesson: LessonModule, submission: string, grade: AiTutorGradeResponse) => void;
  onToggleOfflineLesson: (lesson: LessonModule) => void;
  onReviewWord: (word: VocabItem) => void;
  onOpenUpgrade?: () => void;
  onOpenVocabulary?: () => void;
  onOpenRoadmaps?: () => void;
  onOpenAdmin?: () => void;
}

type LessonTab = 'grammar' | 'vocabulary' | 'verbs' | 'media' | 'practice' | 'exam';

export const AcademyView: React.FC<AcademyViewProps> = ({
  profile,
  lessons: catalogLessons = ALL_LESSONS,
  isAdmin = false,
  lessonProgress,
  offlineLessons,
  selectedLessonId,
  onSelectLesson,
  onSwitchLanguage,
  onCompleteExam,
  onSaveWritingGrade,
  onToggleOfflineLesson,
  onReviewWord,
  onOpenUpgrade,
  onOpenVocabulary,
  onOpenRoadmaps,
  onOpenAdmin,
}) => {
  const [activeTab, setActiveTab] = useState<LessonTab>('grammar');
  const [speakingTextId, setSpeakingTextId] = useState<string | null>(null);

  // Reading / Listening mini-checks
  const [readingChoice, setReadingChoice] = useState<number | null>(null);
  const [listeningChoice, setListeningChoice] = useState<number | null>(null);

  // Writing & Speaking Practice
  const [writingText, setWritingText] = useState('');
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState('');
  const [gradeResult, setGradeResult] = useState<AiTutorGradeResponse | null>(null);

  const [spokenTranscript, setSpokenTranscript] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recError, setRecError] = useState('');
  const [recorderRef, setRecorderRef] = useState<SpeechCaptureController | null>(null);

  // Stage Exam state
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [lastExamScore, setLastExamScore] = useState<number | null>(null);

  const activeLanguage = profile.targetLanguage;
  const effectiveTier = getEffectiveTier(profile);
  const placedLevel = activeLanguage === 'english' ? profile.englishLevel : profile.arabicLevel;
  const lessons = getLessonsForLanguage(catalogLessons, activeLanguage);
  const rawActiveLesson = lessons.find((l) => l.id === selectedLessonId) ?? null;
  const activeLesson =
    rawActiveLesson && canAccessLesson(rawActiveLesson, effectiveTier) ? rawActiveLesson : null;

  const handleOpenLesson = (lesson: LessonModule) => {
    const existing = lessonProgress[lesson.id];
    setActiveTab('grammar');
    setReadingChoice(null);
    setListeningChoice(null);
    setWritingText(existing?.writingSubmission ?? '');
    setGradeError('');
    setGradeResult(
      existing?.aiFeedback
        ? {
            score: existing.writingScore,
            feedback: existing.aiFeedback,
            correctedVersion: '',
            somaliNotes: '',
            nextFocus: '',
          }
        : null
    );
    setSpokenTranscript('');
    setRecError('');
    setExamAnswers({});
    setExamSubmitted(false);
    setLastExamScore(existing?.completed ? existing.quizScore : null);
    onSelectLesson(lesson.id);
  };

  const handleSpeak = async (id: string, text: string, lang: TargetLanguage) => {
    setSpeakingTextId(id);
    try {
      await speakText(text, lang);
    } finally {
      setSpeakingTextId(null);
    }
  };

  const handleGradeWriting = async (lesson: LessonModule) => {
    setGrading(true);
    setGradeError('');
    try {
      const res = await gradeWritingWithAi({
        language: lesson.language,
        cefrLevel: lesson.cefrLevel,
        explanationLanguage: profile.explanationLanguage,
        lessonTitle: lesson.title,
        promptText: lesson.writingPrompt,
        submission: writingText,
        taughtWords: lesson.vocabulary.map((v) => v.word),
      });
      setGradeResult(res);
      onSaveWritingGrade(lesson, writingText, res);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Unable to grade writing submission.');
    } finally {
      setGrading(false);
    }
  };

  const handleToggleSpeakingCapture = (lang: TargetLanguage) => {
    if (isRecording && recorderRef) {
      recorderRef.stop();
      setIsRecording(false);
      setRecorderRef(null);
      return;
    }
    setRecError('');
    setIsRecording(true);
    const ctrl = startVoiceCapture(
      lang,
      (transcript) => setSpokenTranscript(transcript),
      (err) => setRecError(err),
      () => {
        setIsRecording(false);
        setRecorderRef(null);
      }
    );
    setRecorderRef(ctrl);
  };

  const handleSubmitExam = (lesson: LessonModule) => {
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
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {activeLanguage === 'arabic'
                ? 'Arabic Learning Academy (الفصحى)'
                : 'English Learning Academy'}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {activeLanguage === 'arabic'
                ? 'Modern Standard Arabic for Everyone · النحو والصرف · Vowel marks & Somali support'
                : 'Practical English for Everyone · Grammar, Real-Life Vocabulary & V1/V2/V3'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onSwitchLanguage('english')}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 ${
                  activeLanguage === 'english'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onSwitchLanguage('arabic')}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 ${
                  activeLanguage === 'arabic'
                    ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Arabic
              </button>
            </div>
            {onOpenRoadmaps && (
              <button
                type="button"
                onClick={onOpenRoadmaps}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
              >
                <Compass className="w-4 h-4" />
                <span>Roadmaps</span>
              </button>
            )}
            {onOpenVocabulary && (
              <button
                type="button"
                onClick={onOpenVocabulary}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-extrabold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Vocabulary Bank
              </button>
            )}
          </div>
        </div>

        {/* Structured Stage Progression Map */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {lessons.map((lesson, idx) => {
            const stageUnlocked = isLessonUnlocked(lesson, catalogLessons, lessonProgress, placedLevel);
            const tierAllowed = canAccessLesson(lesson, effectiveTier);
            const unlocked = stageUnlocked && tierAllowed;
            const prog = lessonProgress[lesson.id];
            const isOffline = Boolean(offlineLessons[lesson.id]);
            const passed = Boolean(prog?.completed && prog.quizScore >= PASSING_SCORE);
            const isProStage = Boolean(lesson.proOnly || lesson.cefrLevel !== 'A1');

            return (
              <motion.div
                key={lesson.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(idx * 0.05, 0.3) }}
                className={`rounded-3xl border-2 p-6 flex flex-col justify-between transition-all shadow-sm ${
                  unlocked
                    ? activeLanguage === 'arabic'
                      ? 'bg-white dark:bg-slate-900 border-violet-200 dark:border-violet-800/70 hover:border-violet-400'
                      : 'bg-white dark:bg-slate-900 border-blue-200 dark:border-blue-800/70 hover:border-blue-400'
                    : 'bg-slate-100/80 dark:bg-slate-950/70 border-slate-200/70 dark:border-slate-800/60 opacity-90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className={activeLanguage === 'arabic' ? 'text-violet-600 dark:text-violet-400' : 'text-blue-600 dark:text-blue-400'}>
                      Stage {lesson.stageOrder} · {lesson.cefrLevel} {CEFR_LABELS[lesson.cefrLevel]}
                    </span>
                    <div className="flex items-center gap-2 font-mono-nums">
                      <span className={isProStage ? 'text-amber-600 dark:text-amber-400 inline-flex items-center gap-1' : 'text-emerald-600 dark:text-emerald-400'}>
                        {isProStage && <Crown className="w-3.5 h-3.5" />}
                        <span>{isProStage ? 'Pro' : 'Free'}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {lesson.durationMinutes} min · {lesson.vocabulary.length} words
                      </span>
                    </div>
                  </div>

                  <h2
                    dir={activeLanguage === 'arabic' ? 'rtl' : 'ltr'}
                    className={`mt-2.5 text-lg font-extrabold text-slate-900 dark:text-white ${
                      activeLanguage === 'arabic' ? 'font-arabic text-right' : ''
                    }`}
                  >
                    {lesson.title}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lesson.subtitle}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold">
                    {passed ? (
                      <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Passed ({prog?.quizScore}%)</span>
                      </span>
                    ) : !tierAllowed ? (
                      <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5" />
                        <span>Pro required for {lesson.cefrLevel}</span>
                      </span>
                    ) : unlocked ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        Unlocked · Pass exam (70%+) to advance
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" />
                        <span>Pass Stage {lesson.stageOrder - 1} to unlock</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleOfflineLesson(lesson)}
                      aria-label={isOffline ? `Remove ${lesson.title} from offline storage` : `Save ${lesson.title} for offline study`}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                        isOffline
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <DownloadCloud className="w-4 h-4" />
                      <span>{isOffline ? 'Offline Ready' : 'Save Offline'}</span>
                    </button>

                    {!tierAllowed ? (
                      <button
                        type="button"
                        onClick={() => onOpenUpgrade?.()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 shadow-sm"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Unlock with Pro</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!unlocked}
                        onClick={() => handleOpenLesson(lesson)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 disabled:bg-none disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-extrabold transition-all whitespace-nowrap shrink-0 shadow-sm"
                      >
                        {passed ? 'Review Lesson' : unlocked ? 'Start Lesson' : 'Locked'}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Owner Curated Roadmap Notice when only starter A1 is published */}
        {lessons.length <= 1 && (
          <div className="rounded-3xl bg-gradient-to-br from-emerald-500/10 via-blue-500/10 to-violet-500/10 border border-emerald-500/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Curated Roadmap Stages (A1–C2)</span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Clean Curriculum — New Lessons Published by Academy Owner
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Filler modules were cleared so every lesson here delivers real value. Follow your A1–C2 roadmap milestones or check back as the Owner adds new stages.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onOpenRoadmaps && (
                <button
                  type="button"
                  onClick={onOpenRoadmaps}
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Compass className="w-4 h-4" />
                  <span>Open Roadmaps</span>
                </button>
              )}
              {isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Publish Stage in Owner Studio</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  const explLang: ExplanationLanguage = profile.explanationLanguage;
  const isArabic = activeLesson.language === 'arabic';
  const allExamAnswered = activeLesson.examQuestions.every((q) => examAnswers[q.id] !== undefined);

  return (
    <div className="space-y-6">
      {/* Lesson Top Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <button
            type="button"
            onClick={() => onSelectLesson(null)}
            className="min-h-[40px] inline-flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {isArabic ? 'Arabic' : 'English'} Curriculum</span>
          </button>
          <h1
            dir={isArabic ? 'rtl' : 'ltr'}
            className={`mt-2 text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white ${
              isArabic ? 'font-arabic text-right' : ''
            }`}
          >
            {activeLesson.cefrLevel} · {activeLesson.title}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Stage {activeLesson.stageOrder} · {CEFR_LABELS[activeLesson.cefrLevel]} · {activeLesson.durationMinutes} min
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleOfflineLesson(activeLesson)}
          className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 shrink-0 ${
            offlineLessons[activeLesson.id]
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <DownloadCloud className="w-4 h-4" />
          <span>{offlineLessons[activeLesson.id] ? 'Saved Offline' : 'Download Lesson Offline'}</span>
        </button>
      </div>

      {/* Lesson Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'grammar', label: 'Grammar', icon: BookOpen },
          { id: 'vocabulary', label: `Vocabulary (${activeLesson.vocabulary.length})`, icon: FileText },
          { id: 'verbs', label: isArabic ? 'Roots & Morphology' : 'Verb Forms V1-V3', icon: GraduationCap },
          { id: 'media', label: 'Read & Listen', icon: Headphones },
          { id: 'practice', label: 'Write & Speak (AI)', icon: PenTool },
          { id: 'exam', label: 'Stage Exam', icon: Award },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as LessonTab)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: GRAMMAR */}
      {activeTab === 'grammar' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          <div>
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Grammar &amp; Structure
            </div>
            <h2
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`mt-1 text-xl font-bold text-slate-900 dark:text-white ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.grammarTopic}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
              {activeLesson.grammarSummary}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Structural Formula
            </div>
            <div
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`mt-1.5 font-mono text-sm font-semibold text-blue-700 dark:text-blue-300 ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.grammarFormula}
            </div>
          </div>

          {explLang === 'somali' && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4">
              <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                Sharaxaad Af-Soomaali ah (Somali Explanation)
              </div>
              <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                {activeLesson.grammarExplanationSomali}
              </p>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Real-Life Examples
            </h3>
            {activeLesson.grammarExamples.map((ex, i) => (
              <div
                key={ex.target}
                className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 flex-1">
                  <div
                    dir={isArabic ? 'rtl' : 'ltr'}
                    className={`text-base font-semibold text-slate-900 dark:text-white ${
                      isArabic ? 'font-arabic text-right' : ''
                    }`}
                  >
                    {ex.target}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Somali: {ex.somali}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSpeak(`gex_${i}`, ex.target, activeLesson.language)}
                  aria-label={`Listen to example ${i + 1}`}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Volume2 className="w-4 h-4 text-blue-500" />
                  <span>{speakingTextId === `gex_${i}` ? 'Speaking...' : 'Listen'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: 10 VOCABULARY WORDS */}
      {activeTab === 'vocabulary' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeLesson.vocabulary.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Word {idx + 1} of {activeLesson.vocabulary.length} · {item.partOfSpeech} · {item.phoneticOrTashkeel}
                    </div>
                    <h3
                      dir={isArabic ? 'rtl' : 'ltr'}
                      className={`mt-1 text-xl font-extrabold text-slate-900 dark:text-white ${
                        isArabic ? 'font-arabic text-right' : ''
                      }`}
                    >
                      {item.word}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleSpeak(item.id, item.audioText, item.language);
                      onReviewWord(item);
                    }}
                    aria-label={`Pronounce ${item.word}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>

                <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                  Somali: {item.somaliMeaning}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                  <p
                    dir={isArabic ? 'rtl' : 'ltr'}
                    className={`text-sm text-slate-800 dark:text-slate-200 ${
                      isArabic ? 'font-arabic text-right' : ''
                    }`}
                  >
                    {item.exampleSentence}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.somaliTranslation}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: VERB FORMS (V1, V2, V3) OR ARABIC ROOTS */}
      {activeTab === 'verbs' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 overflow-x-auto">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
            {activeLesson.verbOrMorphologyTitle}
          </h2>
          <table className="w-full text-left border-collapse min-w-[520px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500 dark:text-slate-400">
                <th className="py-3 pr-4">{isArabic ? 'Root (الجذر)' : 'V1 (Base)'}</th>
                <th className="py-3 pr-4">{isArabic ? 'Pattern / Form' : 'V2 (Past)'}</th>
                <th className="py-3 pr-4">{isArabic ? 'Derived Example' : 'V3 (Participle)'}</th>
                <th className="py-3">Somali Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {activeLesson.verbOrMorphologyEntries.map((row) => (
                <tr key={row.baseOrRoot}>
                  <td className={`py-3.5 pr-4 font-bold text-slate-900 dark:text-white ${isArabic ? 'font-arabic' : ''}`}>
                    {row.baseOrRoot}
                  </td>
                  <td className={`py-3.5 pr-4 text-blue-600 dark:text-blue-400 font-medium ${isArabic ? 'font-arabic' : ''}`}>
                    {row.form2OrPattern}
                  </td>
                  <td className={`py-3.5 pr-4 text-violet-600 dark:text-violet-400 font-medium ${isArabic ? 'font-arabic' : ''}`}>
                    {row.form3OrExample}
                  </td>
                  <td className="py-3.5 text-slate-600 dark:text-slate-300">{row.somaliMeaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: READING & LISTENING */}
      {activeTab === 'media' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Reading Comprehension
            </div>
            <h2
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`text-lg font-bold text-slate-900 dark:text-white ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.readingTitle}
            </h2>
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-sm sm:text-base leading-relaxed text-slate-800 dark:text-slate-200 ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.readingPassage}
            </p>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeLesson.readingQuestion.question}
            </div>
            <div className="space-y-2">
              {activeLesson.readingQuestion.options.map((opt, idx) => {
                const selected = readingChoice === idx;
                const isCorrect = idx === activeLesson.readingQuestion.correctIndex;
                let cls = 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950';
                if (readingChoice !== null) {
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                  else if (selected) cls = 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setReadingChoice(idx)}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {readingChoice !== null && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {explLang === 'somali'
                  ? activeLesson.readingQuestion.explanationSomali
                  : activeLesson.readingQuestion.explanationEnglish}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="text-xs font-semibold text-violet-600 dark:text-violet-400">
              Listening Comprehension
            </div>
            <h2
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`text-lg font-bold text-slate-900 dark:text-white ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.listeningPromptTitle}
            </h2>
            <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 p-4 flex items-center justify-between gap-4">
              <span className="text-xs text-slate-700 dark:text-slate-200">
                Listen carefully and answer below
              </span>
              <button
                type="button"
                onClick={() =>
                  handleSpeak('lesson_listen', activeLesson.listeningAudioScript, activeLesson.language)
                }
                className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0"
              >
                <Play className="w-4 h-4" />
                <span>{speakingTextId === 'lesson_listen' ? 'Playing...' : 'Play Audio'}</span>
              </button>
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeLesson.listeningQuestion.question}
            </div>
            <div className="space-y-2">
              {activeLesson.listeningQuestion.options.map((opt, idx) => {
                const selected = listeningChoice === idx;
                const isCorrect = idx === activeLesson.listeningQuestion.correctIndex;
                let cls = 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950';
                if (listeningChoice !== null) {
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                  else if (selected) cls = 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setListeningChoice(idx)}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {listeningChoice !== null && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {explLang === 'somali'
                  ? activeLesson.listeningQuestion.explanationSomali
                  : activeLesson.listeningQuestion.explanationEnglish}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: WRITING & SPEAKING PRACTICE WITH AI TEACHER */}
      {activeTab === 'practice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              Writing Assignment · Graded by AI Teacher
            </div>
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`text-sm font-semibold text-slate-900 dark:text-white ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.writingPrompt}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tip: {activeLesson.writingRubricHint}
            </p>
            <textarea
              dir={isArabic ? 'rtl' : 'ltr'}
              rows={5}
              value={writingText}
              onChange={(e) => setWritingText(e.target.value)}
              placeholder={isArabic ? 'اُكْتُبْ إِجَابَتَكَ هُنَا...' : 'Write your response here...'}
              className={`w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            />
            {gradeError && (
              <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                {gradeError}
              </p>
            )}
            <button
              type="button"
              disabled={grading || writingText.trim().length < 5}
              onClick={() => handleGradeWriting(activeLesson)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
            >
              {grading ? 'AI Teacher Grading...' : 'Submit for AI Teacher Grading'}
            </button>

            {gradeResult && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
                <div className="font-bold text-emerald-600 dark:text-emerald-400 text-sm font-mono-nums">
                  Score: {gradeResult.score} / 100
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {gradeResult.feedback}
                </p>
                {gradeResult.correctedVersion && (
                  <p className="text-blue-700 dark:text-blue-300 font-medium">
                    Model Version: {gradeResult.correctedVersion}
                  </p>
                )}
                {gradeResult.somaliNotes && (
                  <p className="text-amber-700 dark:text-amber-300">
                    Somali Notes: {gradeResult.somaliNotes}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="text-xs font-semibold text-amber-500">
              Pronunciation &amp; Speaking Challenge
            </div>
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`text-sm font-semibold text-slate-900 dark:text-white ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {activeLesson.speakingChallengePrompt}
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  handleSpeak('speak_model', activeLesson.speakingSampleAnswer, activeLesson.language)
                }
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold inline-flex items-center gap-2"
              >
                <Volume2 className="w-4 h-4 text-blue-500" />
                <span>Hear Model Pronunciation</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleSpeakingCapture(activeLesson.language)}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors ${
                  isRecording
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-violet-600 hover:bg-violet-700 text-white'
                }`}
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{isRecording ? 'Stop Recording' : 'Record Pronunciation'}</span>
              </button>
            </div>

            {recError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {recError}
              </p>
            )}

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Captured Speech Transcript
              </div>
              <p
                dir={isArabic ? 'rtl' : 'ltr'}
                className={`text-sm text-slate-800 dark:text-slate-100 ${
                  isArabic ? 'font-arabic text-right' : ''
                }`}
              >
                {spokenTranscript || 'Tap "Record Pronunciation" and speak the target sentence aloud.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: STAGE EXAM */}
      {activeTab === 'exam' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Stage {activeLesson.stageOrder} Assessment Exam
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Score 70% or higher to complete this stage and unlock the next CEFR level.
              </p>
            </div>
            {lastExamScore !== null && (
              <div
                className={`font-mono-nums text-sm font-bold ${
                  lastExamScore >= PASSING_SCORE
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                Score: {lastExamScore}% {lastExamScore >= PASSING_SCORE ? '· Passed' : '· Retry'}
              </div>
            )}
          </div>

          <div className="space-y-6">
            {activeLesson.examQuestions.map((q, qIdx) => (
              <div
                key={q.id}
                className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
              >
                <div
                  dir={isArabic ? 'rtl' : 'ltr'}
                  className={`text-sm sm:text-base font-bold text-slate-900 dark:text-white ${
                    isArabic ? 'font-arabic text-right' : ''
                  }`}
                >
                  {qIdx + 1}. {q.question}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, optIdx) => {
                    const selected = examAnswers[q.id] === optIdx;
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
                        className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {examSubmitted && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                    {explLang === 'somali' ? q.explanationSomali : q.explanationEnglish}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={!allExamAnswered || examSubmitted}
              onClick={() => handleSubmitExam(activeLesson)}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold transition-colors"
            >
              Submit Stage Exam
            </button>

            {examSubmitted && (
              <button
                type="button"
                onClick={() => {
                  setExamAnswers({});
                  setExamSubmitted(false);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Retake Exam
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
