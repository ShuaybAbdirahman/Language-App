import React, { useEffect, useState } from 'react';
import {
  History,
  Languages,
  Mic,
  Plus,
  Send,
  Square,
  Volume2,
  Sparkles,
  Crown,
  Radio,
} from 'lucide-react';
import { CONVERSATION_SCENARIOS } from '../data/curriculum';
import { sendConversationTurn } from '../services/aiService';
import { speakText, startVoiceCapture, type SpeechCaptureController } from '../services/audioService';
import type {
  ConversationMessage,
  ConversationScenarioId,
  ConversationSession,
  ExplanationLanguage,
  StudentProfile,
  TargetLanguage,
} from '../types/lingua';
import { canUseVoiceEvaluation, getEffectiveTier } from '../utils/subscriptionEngine';

interface ConversationViewProps {
  profile: StudentProfile;
  sessions: ConversationSession[];
  dailyQuota?: { usedToday: number; limit: number } | null;
  onQuotaUpdate?: (quota: { usedToday: number; limit: number }) => void;
  onOpenRooms?: () => void;
  onOpenUpgrade?: () => void;
  onSaveTurn: (
    session: ConversationSession,
    userMsg: ConversationMessage,
    assistantMsg: ConversationMessage
  ) => void;
}

export const ConversationView: React.FC<ConversationViewProps> = ({
  profile,
  sessions,
  dailyQuota,
  onQuotaUpdate,
  onOpenRooms,
  onOpenUpgrade,
  onSaveTurn,
}) => {
  const [language, setLanguage] = useState<TargetLanguage>(profile.targetLanguage);
  const [scenario, setScenario] = useState<ConversationScenarioId>('everyday');
  const [explanationLanguage, setExplanationLanguage] = useState<ExplanationLanguage>(
    profile.explanationLanguage
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    sessions[0]?.sessionId ?? null
  );
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setLanguage(profile.targetLanguage);
  }, [profile.targetLanguage]);

  useEffect(() => {
    setExplanationLanguage(profile.explanationLanguage);
  }, [profile.explanationLanguage]);

  const [inputText, setInputText] = useState('');
  const [usedVoiceCapture, setUsedVoiceCapture] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [captureCtrl, setCaptureCtrl] = useState<SpeechCaptureController | null>(null);

  const effectiveTier = getEffectiveTier(profile);
  const voiceEvalEnabled = canUseVoiceEvaluation(effectiveTier);

  const activeSession = sessions.find((s) => s.sessionId === activeSessionId) ?? null;
  const activeScenarioMeta =
    CONVERSATION_SCENARIOS.find((s) => s.id === (activeSession?.scenario ?? scenario)) ??
    CONVERSATION_SCENARIOS[0];

  const currentCefr = language === 'arabic' ? profile.arabicLevel : profile.englishLevel;

  const handleStartNewSession = () => {
    setActiveSessionId(null);
    setErrorMsg('');
    setShowHistory(false);
  };

  const handleSpeak = async (id: string, text: string, lang: TargetLanguage) => {
    setSpeakingId(id);
    try {
      await speakText(text, lang);
    } finally {
      setSpeakingId(null);
    }
  };

  const handleVoiceInput = () => {
    if (isRecording && captureCtrl) {
      captureCtrl.stop();
      setIsRecording(false);
      setCaptureCtrl(null);
      return;
    }
    setErrorMsg('');
    setIsRecording(true);
    const ctrl = startVoiceCapture(
      language,
      (transcript) => {
        setUsedVoiceCapture(true);
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      },
      (err) => setErrorMsg(err),
      () => {
        setIsRecording(false);
        setCaptureCtrl(null);
      }
    );
    setCaptureCtrl(ctrl);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setErrorMsg('');

    const sessionLang = activeSession?.language ?? language;
    const sessionScenario = activeSession?.scenario ?? scenario;
    const sessionCefr = activeSession?.cefrLevel ?? currentCefr;
    const now = new Date().toISOString();

    const targetSession: ConversationSession = activeSession ?? {
      sessionId: `conv_${Date.now()}`,
      language: sessionLang,
      scenario: sessionScenario,
      cefrLevel: sessionCefr,
      explanationLanguage,
      title: `${activeScenarioMeta.title} · ${sessionLang === 'arabic' ? 'Arabic' : 'English'}`,
      messageCount: 0,
      lastMessagePreview: trimmed.slice(0, 100),
      updatedAtIso: now,
      messages: [],
    };

    try {
      const response = await sendConversationTurn({
        language: sessionLang,
        scenario: sessionScenario,
        cefrLevel: sessionCefr,
        explanationLanguage,
        studentName: profile.fullName,
        history: targetSession.messages.map((m) => ({ role: m.role, content: m.content })),
        userMessage: trimmed,
        voiceMode: usedVoiceCapture && voiceEvalEnabled,
      });

      const userMsg: ConversationMessage = {
        id: `msg_u_${Date.now()}`,
        role: 'user',
        content: trimmed,
        correction: '',
        somaliExplanation: '',
        naturalExpression: '',
        createdAtIso: now,
      };
      const assistantMsg: ConversationMessage = {
        id: `msg_a_${Date.now() + 1}`,
        role: 'assistant',
        content: response.reply,
        correction: response.grammarCorrection,
        somaliExplanation: response.somaliExplanation,
        naturalExpression: response.naturalExpression,
        vocabRecommendations: response.vocabRecommendations ?? [],
        pronunciationFeedback: response.pronunciationFeedback ?? '',
        fluencyScore: response.fluencyScore,
        conversationScore: response.conversationScore,
        createdAtIso: new Date().toISOString(),
      };

      if (response.quota) {
        onQuotaUpdate?.(response.quota);
      }
      onSaveTurn(targetSession, userMsg, assistantMsg);
      setActiveSessionId(targetSession.sessionId);
      setInputText('');
      setUsedVoiceCapture(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const starterText =
    (activeSession?.language ?? language) === 'arabic'
      ? activeScenarioMeta.starterArabic
      : activeScenarioMeta.starterEnglish;
  const isArabic = (activeSession?.language ?? language) === 'arabic';

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            1-to-1 AI Speaking Partner
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Real-time voice &amp; text partner · CEFR {currentCefr} · Fluency scoring &amp; Somali explanations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dailyQuota && (
            <span className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono-nums font-bold text-slate-700 dark:text-slate-200 inline-flex items-center">
              AI Quota: {dailyQuota.usedToday} / {dailyQuota.limit} today
            </span>
          )}

          {onOpenRooms && (
            <button
              type="button"
              onClick={onOpenRooms}
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Radio className="w-4 h-4" />
              <span>Live Language Rooms</span>
            </button>
          )}

          {!voiceEvalEnabled && onOpenUpgrade && (
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
            >
              <Crown className="w-4 h-4" />
              <span>Unlock Pro Voice</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <History className="w-4 h-4" />
            <span>History ({sessions.length})</span>
          </button>

          <button
            type="button"
            onClick={handleStartNewSession}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      {/* Session Settings Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={Boolean(activeSession)}
              onClick={() => setLanguage('english')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-60 ${
                (activeSession?.language ?? language) === 'english'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              English
            </button>
            <button
              type="button"
              disabled={Boolean(activeSession)}
              onClick={() => setLanguage('arabic')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-60 ${
                (activeSession?.language ?? language) === 'arabic'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Arabic (الفصحى)
            </button>
          </div>

          <label htmlFor="conv-scenario" className="sr-only">
            Conversation Scenario
          </label>
          <select
            id="conv-scenario"
            disabled={Boolean(activeSession)}
            value={activeSession?.scenario ?? scenario}
            onChange={(e) => setScenario(e.target.value as ConversationScenarioId)}
            className="min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-60"
          >
            {CONVERSATION_SCENARIOS.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            setExplanationLanguage((prev) => (prev === 'somali' ? 'english' : 'somali'))
          }
          className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-colors ${
            explanationLanguage === 'somali'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Languages className="w-4 h-4" />
          <span>
            {explanationLanguage === 'somali' ? 'Explanations: Somali' : 'Explanations: English'}
          </span>
        </button>
      </div>

      {/* Optional History Drawer */}
      {showHistory && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Saved Conversations
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No saved sessions yet. Send your first message below to start one.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {sessions.map((s) => (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => {
                    setActiveSessionId(s.sessionId);
                    setLanguage(s.language);
                    setScenario(s.scenario);
                    setShowHistory(false);
                  }}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    s.sessionId === activeSessionId
                      ? 'border-blue-500 bg-blue-600/10'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-950'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {s.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {s.lastMessagePreview}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Conversation Stream */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 min-h-[420px] flex flex-col justify-between">
        <div className="space-y-4 overflow-y-auto max-h-[52vh] pr-1">
          {/* Starter Prompt from Partner */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                LinguaMaster Partner · {activeScenarioMeta.title}
              </span>
              <button
                type="button"
                onClick={() => handleSpeak('starter', starterText, activeSession?.language ?? language)}
                aria-label="Listen to conversation prompt"
                className="min-h-[38px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 text-blue-500" />
                <span>{speakingId === 'starter' ? 'Speaking...' : 'Listen'}</span>
              </button>
            </div>
            <p
              dir={isArabic ? 'rtl' : 'ltr'}
              className={`text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            >
              {starterText}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeScenarioMeta.somaliSubtitle} · {activeScenarioMeta.description}
            </p>
          </div>

          {activeSession?.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[78%] rounded-2xl p-4 space-y-2.5 ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`text-[11px] font-bold ${
                      msg.role === 'user' ? 'text-blue-100' : 'text-violet-600 dark:text-violet-400'
                    }`}
                  >
                    {msg.role === 'user' ? profile.fullName : 'AI Partner'}
                  </span>
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg.id, msg.content, activeSession.language)}
                      aria-label="Play AI partner response"
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-blue-500" />
                      <span>{speakingId === msg.id ? 'Speaking' : 'Speak'}</span>
                    </button>
                  )}
                </div>

                <p
                  dir={isArabic ? 'rtl' : 'ltr'}
                  className={`text-sm sm:text-base leading-relaxed ${
                    isArabic ? 'font-arabic text-right' : ''
                  }`}
                >
                  {msg.content}
                </p>

                {msg.role === 'assistant' &&
                  (msg.correction ||
                    msg.somaliExplanation ||
                    msg.naturalExpression ||
                    msg.pronunciationFeedback ||
                    typeof msg.fluencyScore === 'number' ||
                    (msg.vocabRecommendations && msg.vocabRecommendations.length > 0)) && (
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    {(typeof msg.fluencyScore === 'number' || typeof msg.conversationScore === 'number') && (
                      <div className="flex flex-wrap gap-3 font-mono-nums font-bold text-violet-700 dark:text-violet-300">
                        {typeof msg.fluencyScore === 'number' && (
                          <span>Fluency: {msg.fluencyScore}/100</span>
                        )}
                        {typeof msg.conversationScore === 'number' && (
                          <span>Conversation Score: {msg.conversationScore}/100</span>
                        )}
                      </div>
                    )}
                    {msg.correction && (
                      <div className="text-emerald-700 dark:text-emerald-300">
                        <span className="font-bold">Correction: </span>
                        <span>{msg.correction}</span>
                      </div>
                    )}
                    {msg.somaliExplanation && (
                      <div className="text-amber-700 dark:text-amber-300">
                        <span className="font-bold">
                          {explanationLanguage === 'somali' ? 'Somali Note: ' : 'Grammar Note: '}
                        </span>
                        <span>{msg.somaliExplanation}</span>
                      </div>
                    )}
                    {msg.pronunciationFeedback && (
                      <div className="text-indigo-700 dark:text-indigo-300">
                        <span className="font-bold">Pronunciation Tip: </span>
                        <span>{msg.pronunciationFeedback}</span>
                      </div>
                    )}
                    {msg.naturalExpression && (
                      <div className="text-blue-700 dark:text-blue-300 inline-flex items-start gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>More Natural: </strong>
                          {msg.naturalExpression}
                        </span>
                      </div>
                    )}
                    {msg.vocabRecommendations && msg.vocabRecommendations.length > 0 && (
                      <div className="text-slate-600 dark:text-slate-300">
                        <span className="font-bold">Key Words to Practice: </span>
                        <span>{msg.vocabRecommendations.join(' · ')}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Input Dock */}
        <form onSubmit={handleSend} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceInput}
              aria-label={isRecording ? 'Stop voice recording' : 'Start voice input'}
              className={`min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                isRecording
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isRecording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <label htmlFor="conversation-message-input" className="sr-only">
              Type your message in {isArabic ? 'Arabic' : 'English'}
            </label>
            <input
              id="conversation-message-input"
              type="text"
              dir={isArabic ? 'rtl' : 'ltr'}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isArabic
                  ? 'اُكْتُبْ رَدَّكَ بِالعَرَبِيَّةِ أَوِ اسْتَخْدِمِ المِيكْرُوفُونَ...'
                  : 'Type your reply or tap the microphone to speak...'
              }
              className={`flex-1 min-h-[48px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                isArabic ? 'font-arabic text-right' : ''
              }`}
            />

            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              aria-label="Send message"
              className="min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center gap-2 shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{sending ? 'Thinking...' : 'Send'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
