import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  RotateCw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { ALL_VOCABULARY } from '../data/curriculum';
import { getWordOfTheDay } from '../data/platformData';
import { speakText } from '../services/audioService';
import type {
  CefrLevel,
  LessonModule,
  StudentProfile,
  TargetLanguage,
  VocabItem,
  VocabProgressRecord,
} from '../types/lingua';
import { CEFR_ORDER } from '../utils/assessmentEngine';

interface VocabularyViewProps {
  profile: StudentProfile;
  lessons?: LessonModule[];
  vocabProgress: Record<string, VocabProgressRecord>;
  onUpdateWordMastery: (word: VocabItem, mastered: boolean) => void;
  onOpenDictionaryTool?: () => void;
}

export const VocabularyView: React.FC<VocabularyViewProps> = ({
  profile,
  lessons,
  vocabProgress,
  onUpdateWordMastery,
  onOpenDictionaryTool,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | TargetLanguage>(profile.targetLanguage);
  const [levelFilter, setLevelFilter] = useState<'all' | CefrLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mode, setMode] = useState<'bank' | 'flashcards'>('bank');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const dailyWord = useMemo(() => getWordOfTheDay(profile.targetLanguage), [profile.targetLanguage]);

  useEffect(() => {
    setLangFilter(profile.targetLanguage);
    setCardIndex(0);
  }, [profile.targetLanguage]);

  const combinedVocabulary = useMemo(() => {
    if (!lessons || lessons.length === 0) return ALL_VOCABULARY;
    const map = new Map<string, VocabItem>();
    for (const lesson of lessons) {
      for (const word of lesson.vocabulary) {
        map.set(word.id, word);
      }
    }
    return map.size > 0 ? Array.from(map.values()) : ALL_VOCABULARY;
  }, [lessons]);

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedVocabulary.filter((item) => {
      if (langFilter !== 'all' && item.language !== langFilter) return false;
      if (levelFilter !== 'all' && item.cefrLevel !== levelFilter) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.somaliMeaning.toLowerCase().includes(q) ||
        item.exampleSentence.toLowerCase().includes(q) ||
        item.somaliTranslation.toLowerCase().includes(q)
      );
    });
  }, [combinedVocabulary, langFilter, levelFilter, searchQuery]);

  const activeCard = filteredWords[cardIndex % Math.max(1, filteredWords.length)] ?? null;

  const handlePlay = async (item: VocabItem) => {
    setSpeakingId(item.id);
    try {
      await speakText(item.audioText, item.language);
    } finally {
      setSpeakingId(null);
    }
  };

  const handleFlashcardChoice = (mastered: boolean) => {
    if (!activeCard) return;
    onUpdateWordMastery(activeCard, mastered);
    setFlipped(false);
    setCardIndex((prev) => (prev + 1) % Math.max(1, filteredWords.length));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Vocabulary Mastery Bank
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {filteredWords.length} essential words · Somali meanings, real-life examples &amp; clear audio
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setMode('bank')}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              mode === 'bank'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Word Bank
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('flashcards');
              setCardIndex(0);
              setFlipped(false);
            }}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              mode === 'flashcards'
                ? 'bg-violet-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Flashcard Drill
          </button>
        </div>
      </div>

      {/* Word of the Day Daily Highlight */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-950 to-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold text-amber-300 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Word of the Day · {dailyWord.language === 'arabic' ? 'Arabic' : 'English'} {dailyWord.cefrLevel}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span
              dir={dailyWord.language === 'arabic' ? 'rtl' : 'ltr'}
              className={`text-xl font-extrabold ${dailyWord.language === 'arabic' ? 'font-arabic' : ''}`}
            >
              {dailyWord.word}
            </span>
            <span className="text-xs text-amber-200 font-semibold">
              Somali: {dailyWord.somaliMeaning}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => speakText(dailyWord.word, dailyWord.language)}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Volume2 className="w-4 h-4" />
            <span>Hear Word</span>
          </button>
          {onOpenDictionaryTool && (
            <button
              type="button"
              onClick={onOpenDictionaryTool}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold"
            >
              Open Dictionary
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <label htmlFor="vocab-search" className="sr-only">
            Search vocabulary words or Somali meanings
          </label>
          <input
            id="vocab-search"
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCardIndex(0);
            }}
            placeholder="Search English, Arabic, or Somali meaning..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="vocab-lang-filter" className="sr-only">
            Filter by language
          </label>
          <select
            id="vocab-lang-filter"
            value={langFilter}
            onChange={(e) => {
              setLangFilter(e.target.value as 'all' | TargetLanguage);
              setCardIndex(0);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Languages</option>
            <option value="english">English</option>
            <option value="arabic">Arabic (العربية)</option>
          </select>

          <label htmlFor="vocab-level-filter" className="sr-only">
            Filter by CEFR level
          </label>
          <select
            id="vocab-level-filter"
            value={levelFilter}
            onChange={(e) => {
              setLevelFilter(e.target.value as 'all' | CefrLevel);
              setCardIndex(0);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            <option value="all">All Levels (A1–C2)</option>
            {CEFR_ORDER.map((lvl) => (
              <option key={lvl} value={lvl}>
                Level {lvl}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredWords.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No vocabulary items match your search filter.
        </div>
      ) : mode === 'bank' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredWords.map((item) => {
            const vp = vocabProgress[item.id];
            const isMastered = Boolean(vp && vp.mastery >= 80);
            const isArabic = item.language === 'arabic';
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.cefrLevel} · {item.partOfSpeech} · {item.phoneticOrTashkeel}
                      </div>
                      <h2
                        dir={isArabic ? 'rtl' : 'ltr'}
                        className={`mt-1 text-xl font-extrabold text-slate-900 dark:text-white ${
                          isArabic ? 'font-arabic text-right' : ''
                        }`}
                      >
                        {item.word}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePlay(item)}
                      aria-label={`Play pronunciation for ${item.word}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0"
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

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                    {speakingId === item.id
                      ? 'Playing audio...'
                      : vp
                        ? `Mastery: ${vp.mastery}%`
                        : 'New word'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateWordMastery(item, !isMastered)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      isMastered
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isMastered ? 'Mastered' : 'Mark Learned'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        activeCard && (
          <div className="max-w-xl mx-auto space-y-5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-violet-500" />
                <span>Flashcard Review</span>
              </span>
              <span className="font-mono-nums">
                {(cardIndex % filteredWords.length) + 1} / {filteredWords.length}
              </span>
            </div>

            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 min-h-[280px] flex flex-col justify-between shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {activeCard.language === 'arabic' ? 'Arabic' : 'English'} · {activeCard.cefrLevel} · {activeCard.partOfSpeech}
                </span>
                <button
                  type="button"
                  onClick={() => handlePlay(activeCard)}
                  aria-label={`Pronounce ${activeCard.word}`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
              </div>

              <div className="my-6 text-center space-y-3">
                <div
                  dir={activeCard.language === 'arabic' ? 'rtl' : 'ltr'}
                  className={`text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white ${
                    activeCard.language === 'arabic' ? 'font-arabic' : ''
                  }`}
                >
                  {activeCard.word}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {activeCard.phoneticOrTashkeel}
                </div>

                {flipped && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-base font-bold text-amber-600 dark:text-amber-400">
                      Somali: {activeCard.somaliMeaning}
                    </div>
                    <p
                      dir={activeCard.language === 'arabic' ? 'rtl' : 'ltr'}
                      className={`text-sm text-slate-700 dark:text-slate-200 ${
                        activeCard.language === 'arabic' ? 'font-arabic' : ''
                      }`}
                    >
                      {activeCard.exampleSentence}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {activeCard.somaliTranslation}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                {!flipped ? (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>Reveal Somali Meaning</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleFlashcardChoice(false)}
                      className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Needs Review
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFlashcardChoice(true)}
                      className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                    >
                      Mastered · Next Card
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )
      )}
    </div>
  );
};
