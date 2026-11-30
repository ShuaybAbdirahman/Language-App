import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Crown,
  Headphones,
  Lock,
  MessageSquareWarning,
  PenTool,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  ACADEMIC_TOPICS,
  DEBATE_PROMPTS,
  getIntegratedDictionary,
  getWordOfTheDay,
  LISTENING_TRACKS,
} from '../data/platformData';
import {
  evaluateReadingSummary,
  gradeWritingWithAi,
  submitDebateArgument,
  type AiDebateResponse,
  type AiReadingCoachResponse,
  type AiTutorGradeResponse,
} from '../services/aiService';
import { speakText } from '../services/audioService';
import type {
  LearningCalendarEvent,
  StudentProfile,
  TargetLanguage,
} from '../types/lingua';

type ToolSubTab =
  | 'dictionary'
  | 'writing'
  | 'reading'
  | 'listening'
  | 'debate'
  | 'academic'
  | 'calendar';

interface ToolsHubViewProps {
  profile: StudentProfile;
  calendarEvents: LearningCalendarEvent[];
  onAddCalendarEvent: (ev: LearningCalendarEvent) => void;
  onToggleCalendarEvent: (eventId: string) => void;
  onDeleteCalendarEvent: (eventId: string) => void;
  onOpenUpgrade: () => void;
  initialSubTab?: ToolSubTab;
}

export const ToolsHubView: React.FC<ToolsHubViewProps> = ({
  profile,
  calendarEvents,
  onAddCalendarEvent,
  onToggleCalendarEvent,
  onDeleteCalendarEvent,
  onOpenUpgrade,
  initialSubTab = 'dictionary',
}) => {
  const [subTab, setSubTab] = useState<ToolSubTab>(initialSubTab);
  const isPro = profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active';

  // Dictionary & Word of the Day
  const [dictLang, setDictLang] = useState<'all' | TargetLanguage>('all');
  const [dictSearch, setDictSearch] = useState('');
  const allDict = useMemo(() => getIntegratedDictionary(), []);
  const wotdEn = useMemo(() => getWordOfTheDay('english'), []);
  const wotdAr = useMemo(() => getWordOfTheDay('arabic'), []);
  const filteredDict = useMemo(() => {
    const q = dictSearch.trim().toLowerCase();
    return allDict
      .filter((entry) => {
        if (dictLang !== 'all' && entry.language !== dictLang) return false;
        if (!q) return true;
        return (
          entry.word.toLowerCase().includes(q) ||
          entry.somaliMeaning.toLowerCase().includes(q) ||
          entry.exampleSentence.toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [allDict, dictLang, dictSearch]);

  // AI Writing Assistant
  const [writeLang, setWriteLang] = useState<TargetLanguage>(profile.targetLanguage);
  const [writeText, setWriteText] = useState('');
  const [writeLoading, setWriteLoading] = useState(false);
  const [writeGrade, setWriteGrade] = useState<AiTutorGradeResponse | null>(null);
  const [writeErr, setWriteErr] = useState('');

  // AI Reading Coach
  const [readingPassage, setReadingPassage] = useState(
    'Clear communication starts with active listening, asking thoughtful follow-up questions, and summarizing key details accurately in daily life and work.'
  );
  const [readingSummary, setReadingSummary] = useState('');
  const [readingLoading, setReadingLoading] = useState(false);
  const [readingFeedback, setReadingFeedback] = useState<AiReadingCoachResponse | null>(null);
  const [readingErr, setReadingErr] = useState('');

  // Listening Academy
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [showTranscriptId, setShowTranscriptId] = useState<string | null>(null);
  const [listeningAns, setListeningAns] = useState<Record<string, number>>({});

  // Debate Academy
  const [selectedDebateId, setSelectedDebateId] = useState(DEBATE_PROMPTS[0].id);
  const [debateArg, setDebateArg] = useState('');
  const [debateLoading, setDebateLoading] = useState(false);
  const [debateResp, setDebateResp] = useState<AiDebateResponse | null>(null);
  const [debateErr, setDebateErr] = useState('');

  // Personal Learning Calendar
  const [calTitle, setCalTitle] = useState('');
  const [calCat, setCalCat] = useState<'lesson' | 'exam' | 'room' | 'custom'>('lesson');
  const [calLang, setCalLang] = useState<TargetLanguage>(profile.targetLanguage);
  const [calDate, setCalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [calTime, setCalTime] = useState('19:00');

  const handleGradeEssay = async (e: React.FormEvent) => {
    e.preventDefault();
    setWriteErr('');
    setWriteLoading(true);
    try {
      const res = await gradeWritingWithAi({
        language: writeLang,
        cefrLevel: writeLang === 'arabic' ? profile.arabicLevel : profile.englishLevel,
        explanationLanguage: profile.explanationLanguage,
        lessonTitle: 'AI Writing Assistant Studio',
        promptText: 'Evaluate clarity, grammar accuracy, flow, and natural vocabulary.',
        submission: writeText,
        taughtWords: [],
      });
      setWriteGrade(res);
    } catch (err) {
      setWriteErr(err instanceof Error ? err.message : 'Unable to grade writing right now.');
    } finally {
      setWriteLoading(false);
    }
  };

  const handleCheckReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setReadingErr('');
    setReadingLoading(true);
    try {
      const res = await evaluateReadingSummary({
        language: profile.targetLanguage,
        passage: readingPassage,
        summaryAttempt: readingSummary,
        explanationLanguage: profile.explanationLanguage,
      });
      setReadingFeedback(res);
    } catch (err) {
      setReadingErr(err instanceof Error ? err.message : 'Unable to reach AI Reading Coach.');
    } finally {
      setReadingLoading(false);
    }
  };

  const handleSubmitDebate = async (e: React.FormEvent) => {
    e.preventDefault();
    const topicObj = DEBATE_PROMPTS.find((d) => d.id === selectedDebateId) ?? DEBATE_PROMPTS[0];
    if (topicObj.proOnly && !isPro) {
      onOpenUpgrade();
      return;
    }
    setDebateErr('');
    setDebateLoading(true);
    try {
      const res = await submitDebateArgument({
        language: topicObj.language,
        topic: topicObj.title,
        argument: debateArg,
        explanationLanguage: profile.explanationLanguage,
        cefrLevel: topicObj.language === 'arabic' ? profile.arabicLevel : profile.englishLevel,
      });
      setDebateResp(res);
    } catch (err) {
      setDebateErr(err instanceof Error ? err.message : 'Unable to reach Debate Academy.');
    } finally {
      setDebateLoading(false);
    }
  };

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim()) return;
    const nowIso = new Date().toISOString();
    onAddCalendarEvent({
      eventId: `cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: calTitle.trim().slice(0, 140),
      category: calCat,
      language: calLang,
      scheduledDate: calDate,
      scheduledTime: calTime,
      completed: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
    setCalTitle('');
  };

  const tabs: { id: ToolSubTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dictionary', label: 'Dictionary & WOTD', icon: Search },
    { id: 'listening', label: 'Listening Academy', icon: Headphones },
    { id: 'writing', label: 'AI Writing Studio', icon: PenTool },
    { id: 'reading', label: 'AI Reading Coach', icon: BookOpen },
    { id: 'debate', label: 'Debate Studio', icon: MessageSquareWarning },
    { id: 'academic', label: 'Work & Study Phrases', icon: Sparkles },
    { id: 'calendar', label: 'Study Calendar', icon: Calendar },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 border transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-500 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Integrated Dictionary & Word of the Day */}
      {subTab === 'dictionary' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              { label: 'English Word of the Day', entry: wotdEn, lang: 'english' as const },
              { label: 'Arabic Word of the Day', entry: wotdAr, lang: 'arabic' as const },
            ].map(({ label, entry, lang }) => (
              <div
                key={entry.id}
                className="rounded-3xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-6 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                  <span>{label}</span>
                  <span>CEFR {entry.cefrLevel}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div
                    dir={lang === 'arabic' ? 'rtl' : 'ltr'}
                    className="text-2xl font-extrabold"
                  >
                    {entry.word}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(entry.word, lang)}
                    aria-label={`Pronounce ${entry.word}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-xs text-indigo-200">
                  {entry.partOfSpeech} · {entry.phoneticOrTashkeel}
                </div>
                <div className="text-sm font-semibold text-amber-200">
                  Somali: {entry.somaliMeaning}
                </div>
                <p
                  dir={lang === 'arabic' ? 'rtl' : 'ltr'}
                  className="text-xs text-slate-200 pt-2 border-t border-white/15"
                >
                  {entry.exampleSentence}
                </p>
                <p className="text-xs text-slate-300">{entry.somaliTranslation}</p>
              </div>
            ))}
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={dictSearch}
                onChange={(e) => setDictSearch(e.target.value)}
                placeholder="Search English, Arabic, or Somali meaning..."
                className="flex-1 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
              />
              <select
                value={dictLang}
                onChange={(e) => setDictLang(e.target.value as 'all' | TargetLanguage)}
                className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-bold"
              >
                <option value="all">English + Arabic Dictionary</option>
                <option value="english">English–Somali</option>
                <option value="arabic">Arabic–Somali</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredDict.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir={item.language === 'arabic' ? 'rtl' : 'ltr'}
                      className="text-base font-extrabold text-slate-900 dark:text-white"
                    >
                      {item.word}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakText(item.word, item.language)}
                      aria-label={`Play ${item.word}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.partOfSpeech} · {item.phoneticOrTashkeel} · {item.cefrLevel}
                  </div>
                  <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                    Somali: {item.somaliMeaning}
                  </div>
                  <p
                    dir={item.language === 'arabic' ? 'rtl' : 'ltr'}
                    className="text-xs text-slate-700 dark:text-slate-300"
                  >
                    {item.exampleSentence}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Listening Academy */}
      {subTab === 'listening' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Listening Academy Speed Control
            </div>
            <div className="flex items-center gap-2">
              {[0.75, 0.9, 1.0, 1.2].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-mono-nums font-bold border ${
                    playbackSpeed === spd
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {LISTENING_TRACKS.map((track) => {
            const locked = track.proOnly && !isPro;
            const showScript = showTranscriptId === track.id;
            return (
              <div
                key={track.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase">
                      {track.language} · {track.cefrLevel} · {track.durationLabel}
                    </div>
                    <h3
                      dir={track.language === 'arabic' ? 'rtl' : 'ltr'}
                      className="mt-1 text-base font-extrabold text-slate-900 dark:text-white"
                    >
                      {track.title}
                    </h3>
                  </div>
                  {locked ? (
                    <button
                      type="button"
                      onClick={onOpenUpgrade}
                      className="min-h-[42px] px-4 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Pro Track</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakText(track.transcript, track.language, playbackSpeed)}
                        className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Play Audio ({playbackSpeed}x)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTranscriptId(showScript ? null : track.id)}
                        className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      >
                        {showScript ? 'Hide Transcript' : 'Transcript'}
                      </button>
                    </div>
                  )}
                </div>

                {!locked && showScript && (
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-sm">
                    <p dir={track.language === 'arabic' ? 'rtl' : 'ltr'}>{track.transcript}</p>
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Somali Summary: {track.somaliSummary}
                    </p>
                  </div>
                )}

                {!locked &&
                  track.questions.map((q) => (
                    <div key={q.id} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div
                        dir={track.language === 'arabic' ? 'rtl' : 'ltr'}
                        className="text-sm font-bold text-slate-900 dark:text-white"
                      >
                        {q.question}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, idx) => {
                          const chosen = listeningAns[q.id] === idx;
                          const isCorrect = idx === q.correctIndex;
                          let cls = 'border-slate-200 dark:border-slate-800';
                          if (listeningAns[q.id] !== undefined) {
                            if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                            else if (chosen) cls = 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300';
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setListeningAns((prev) => ({ ...prev, [q.id]: idx }))}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold text-left ${cls}`}
                            >
                              <span dir={track.language === 'arabic' ? 'rtl' : 'ltr'}>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                      {listeningAns[q.id] !== undefined && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {profile.explanationLanguage === 'somali' ? q.explanationSomali : q.explanationEnglish}
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      )}

      {/* 3. AI Writing Assistant */}
      {subTab === 'writing' && (
        <form
          onSubmit={handleGradeEssay}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                AI Writing Assistant &amp; Essay Evaluator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit a paragraph or essay in English or Arabic for grammar corrections, upgraded model phrasing, and Somali explanations.
              </p>
            </div>
            <select
              value={writeLang}
              onChange={(e) => setWriteLang(e.target.value as TargetLanguage)}
              className="min-h-[40px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold"
            >
              <option value="english">Everyday &amp; Work English</option>
              <option value="arabic">Arabic (الفصحى)</option>
            </select>
          </div>
          <textarea
            rows={5}
            required
            value={writeText}
            onChange={(e) => setWriteText(e.target.value)}
            dir={writeLang === 'arabic' ? 'rtl' : 'ltr'}
            placeholder={
              writeLang === 'arabic'
                ? 'اكتب فقرة أو رسالة للتقييم...'
                : 'Write a paragraph, email, message, or short essay to improve...'
            }
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-4 text-sm"
          />
          {writeErr && <div className="text-xs text-red-600 dark:text-red-400">{writeErr}</div>}
          <button
            type="submit"
            disabled={writeLoading || writeText.trim().length < 5}
            className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold"
          >
            {writeLoading ? 'Evaluating Submission...' : 'Analyze & Score Writing'}
          </button>

          {writeGrade && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-sm">
              <div className="font-mono-nums text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                Writing Score: {writeGrade.score} / 100
              </div>
              <p className="text-slate-700 dark:text-slate-200">{writeGrade.feedback}</p>
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400 pt-1">
                Model Corrected Version:
              </div>
              <p dir={writeLang === 'arabic' ? 'rtl' : 'ltr'} className="text-slate-900 dark:text-white">
                {writeGrade.correctedVersion}
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Somali Notes: {writeGrade.somaliNotes}
              </p>
            </div>
          )}
        </form>
      )}

      {/* 4. AI Reading Coach */}
      {subTab === 'reading' && (
        <form
          onSubmit={handleCheckReading}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            AI Reading Coach
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Paste any passage or use the sample below, summarize it in your own words, and get comprehension feedback.
          </p>
          <textarea
            rows={3}
            value={readingPassage}
            onChange={(e) => setReadingPassage(e.target.value)}
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-3.5 text-sm"
          />
          <textarea
            rows={3}
            required
            value={readingSummary}
            onChange={(e) => setReadingSummary(e.target.value)}
            placeholder="Write a 1–3 sentence summary of what the passage means..."
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-3.5 text-sm"
          />
          {readingErr && <div className="text-xs text-red-600 dark:text-red-400">{readingErr}</div>}
          <button
            type="submit"
            disabled={readingLoading || readingSummary.trim().length < 5}
            className="min-h-[44px] px-5 rounded-xl bg-blue-600 text-white text-xs font-bold"
          >
            {readingLoading ? 'Coaching...' : 'Evaluate Comprehension'}
          </button>
          {readingFeedback && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-sm">
              <div className="font-mono-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                Comprehension Score: {readingFeedback.comprehensionScore}%
              </div>
              <p>{readingFeedback.coachFeedback}</p>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Somali Insight: {readingFeedback.somaliExplanation}
              </p>
              {readingFeedback.keyTerms.length > 0 && (
                <div className="text-xs text-slate-500">
                  Key Terms: {readingFeedback.keyTerms.join(' · ')}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {/* 5. Debate Academy */}
      {subTab === 'debate' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {DEBATE_PROMPTS.map((d) => {
              const active = selectedDebateId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDebateId(d.id)}
                  className={`text-left rounded-2xl p-5 border transition-colors ${
                    active
                      ? 'border-blue-500 bg-blue-600/10'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-blue-600 dark:text-blue-400 uppercase">{d.language} Debate</span>
                    {d.proOnly && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Crown className="w-3.5 h-3.5" />
                        <span>PRO</span>
                      </span>
                    )}
                  </div>
                  <h4
                    dir={d.language === 'arabic' ? 'rtl' : 'ltr'}
                    className="mt-1.5 text-sm font-extrabold text-slate-900 dark:text-white"
                  >
                    {d.title}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{d.somaliContext}</p>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSubmitDebate}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            {(() => {
              const activePrompt = DEBATE_PROMPTS.find((d) => d.id === selectedDebateId) ?? DEBATE_PROMPTS[0];
              return (
                <>
                  <p
                    dir={activePrompt.language === 'arabic' ? 'rtl' : 'ltr'}
                    className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {activePrompt.openingStatement}
                  </p>
                  <textarea
                    rows={4}
                    required
                    value={debateArg}
                    onChange={(e) => setDebateArg(e.target.value)}
                    dir={activePrompt.language === 'arabic' ? 'rtl' : 'ltr'}
                    placeholder="Defend your position with clear evidence and counter-arguments..."
                    className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-4 text-sm"
                  />
                  {debateErr && <div className="text-xs text-red-600 dark:text-red-400">{debateErr}</div>}
                  <button
                    type="submit"
                    disabled={debateLoading}
                    className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold"
                  >
                    {debateLoading ? 'Debate Judge Reviewing...' : 'Submit Debate Argument'}
                  </button>
                </>
              );
            })()}

            {debateResp && (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-2 text-sm">
                <div className="font-mono-nums font-extrabold text-violet-600 dark:text-violet-400">
                  Persuasion Score: {debateResp.persuasionScore}%
                </div>
                <div>
                  <span className="text-xs font-bold uppercase text-slate-500">Counter-Argument:</span>
                  <p className="mt-1 text-slate-900 dark:text-white">{debateResp.counterArgument}</p>
                </div>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Strongest Point: {debateResp.strongestPoint}
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Somali Tip: {debateResp.somaliRhetoricTip}
                </p>
              </div>
            )}
          </form>
        </div>
      )}

      {/* 6. Academic English Mastery */}
      {subTab === 'academic' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {ACADEMIC_TOPICS.map((topic) => {
            const locked = topic.proOnly && !isPro;
            return (
              <article
                key={topic.id}
                className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-blue-600 dark:text-blue-400 uppercase">
                    {topic.category.replace('_', ' ')}
                  </span>
                  {topic.proOnly && (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Crown className="w-3.5 h-3.5" />
                      <span>PRO</span>
                    </span>
                  )}
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {topic.title}
                </h3>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {topic.somaliTitle}
                </p>
                {locked ? (
                  <div className="pt-2 space-y-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400">{topic.summary}</p>
                    <button
                      type="button"
                      onClick={onOpenUpgrade}
                      className="min-h-[42px] px-4 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Unlock with Pro</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{topic.somaliGuide}</p>
                    <div className="space-y-2">
                      {topic.keyPhrases.map((kp) => (
                        <div
                          key={kp.phrase}
                          className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3"
                        >
                          <div className="font-bold text-slate-900 dark:text-white">{kp.phrase}</div>
                          <div className="text-slate-500 dark:text-slate-400 mt-0.5">{kp.somaliUsage}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* 7. Personal Learning Calendar */}
      {subTab === 'calendar' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddEvent}
            className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Schedule Study Target, Exam, or Language Room
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Study goal title..."
                className="sm:col-span-2 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
              />
              <select
                value={calCat}
                onChange={(e) => setCalCat(e.target.value as 'lesson' | 'exam' | 'room' | 'custom')}
                className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold"
              >
                <option value="lesson">Lesson</option>
                <option value="exam">Exam Prep</option>
                <option value="room">Live Room</option>
                <option value="custom">Daily Target</option>
              </select>
              <select
                value={calLang}
                onChange={(e) => setCalLang(e.target.value as TargetLanguage)}
                className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-bold"
              >
                <option value="english">English</option>
                <option value="arabic">Arabic</option>
              </select>
              <input
                type="date"
                value={calDate}
                onChange={(e) => setCalDate(e.target.value)}
                className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-mono-nums"
              />
              <input
                type="time"
                value={calTime}
                onChange={(e) => setCalTime(e.target.value)}
                className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-mono-nums"
              />
              <button
                type="submit"
                className="sm:col-span-2 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Add to Personal Calendar</span>
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {calendarEvents.map((ev) => (
              <div
                key={ev.eventId}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onToggleCalendarEvent(ev.eventId)}
                  className="flex items-center gap-3 text-left"
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 ${
                      ev.completed ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                  <div>
                    <div
                      className={`text-sm font-bold ${
                        ev.completed
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {ev.title}
                    </div>
                    <div className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                      {ev.scheduledDate} at {ev.scheduledTime} · {ev.language.toUpperCase()} · {ev.category}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCalendarEvent(ev.eventId)}
                  aria-label={`Delete ${ev.title}`}
                  className="min-h-[38px] min-w-[38px] rounded-xl text-slate-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
