import type { ConversationScenarioId, LessonModule, VocabItem } from '../types/lingua';
import { ARABIC_LESSONS } from './arabicCurriculum';
import { ENGLISH_LESSONS } from './englishCurriculum';

export const ALL_LESSONS: LessonModule[] = [...ENGLISH_LESSONS, ...ARABIC_LESSONS];

export const ALL_VOCABULARY: VocabItem[] = ALL_LESSONS.flatMap((lesson) => lesson.vocabulary);

export interface ScenarioMetadata {
  id: ConversationScenarioId;
  title: string;
  somaliSubtitle: string;
  description: string;
  starterEnglish: string;
  starterArabic: string;
}

export const CONVERSATION_SCENARIOS: ScenarioMetadata[] = [
  {
    id: 'everyday',
    title: 'Everyday Dialogue',
    somaliSubtitle: 'Wadahadalka maalinlaha ah',
    description: 'Natural daily conversations, coffee chats, family, shopping, and polite social phrasing.',
    starterEnglish: 'Good morning! How is your week going so far?',
    starterArabic: 'صَبَاحُ الخَيْرِ! كَيْفَ تَسِيرُ أُمُورُكَ هَذَا الأُسْبُوعَ؟',
  },
  {
    id: 'university',
    title: 'Work, Study & Career',
    somaliSubtitle: 'Shaqada, waxbarashada & xirfadda',
    description: 'Discussing projects, teamwork, daily schedules, learning goals, and helpful communication.',
    starterEnglish: 'Hi! What project, skill, or daily goal are you working on this week?',
    starterArabic: 'أَهْلًا بِكَ! مَا المَشْرُوعُ أَوِ الهَدَفُ الَّذِي تَعْمَلُ عَلَيْهِ هَذَا الأُسْبُوعَ؟',
  },
  {
    id: 'job_interview',
    title: 'Job & Business Interview',
    somaliSubtitle: 'Waraysiga shaqada iyo ganacsiga',
    description: 'Clear interview answers, describing your experience, and confident professional speaking.',
    starterEnglish: 'Welcome! Tell me briefly about a skill or achievement you are proud of.',
    starterArabic: 'مَرْحَبًا بِكَ! حَدِّثْنِي بِإِيجَازٍ عَنْ مَهَارَةٍ أَوْ إِنْجَازٍ تَفْتَخِرُ بِهِ.',
  },
  {
    id: 'academic_debate',
    title: 'Ideas & Critical Discussion',
    somaliSubtitle: 'Doodda fikradaha & hal-abuurka',
    description: 'Sharing clear opinions, giving reasons, and respectful real-world discussions.',
    starterEnglish: 'How is technology changing how people learn new languages today? What is your view?',
    starterArabic: 'كَيْفَ تُغَيِّرُ التِّقْنِيَةُ طَرِيقَةَ تَعَلُّمِ اللُّغَاتِ اليَوْمَ؟ مَا رَأْيُكَ؟',
  },
  {
    id: 'travel',
    title: 'Travel & Global Culture',
    somaliSubtitle: 'Safarka iyo dhaqamada adduunka',
    description: 'Navigating airports, hotels, directions, restaurants, and welcoming conversations abroad.',
    starterEnglish: 'Welcome! Where are you traveling today and what places would you like to visit?',
    starterArabic: 'أَهْلًا وَسَهْلًا! إِلَى أَيْنَ تُسَافِرُ اليَوْمَ، وَمَا الأَمَاكِنُ الَّتِي تَوَدُّ زِيَارَتَهَا؟',
  },
];
