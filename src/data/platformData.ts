import type {
  AcademicTopic,
  CommunityPost,
  DictionaryEntry,
  LanguageRoom,
  ListeningTrack,
  PlatformAnnouncement,
  PlatformExamDefinition,
  TargetLanguage,
  VocabItem,
} from '../types/lingua';
import { ALL_VOCABULARY } from './curriculum';

const EXTRA_DICTIONARY_ENTRIES: DictionaryEntry[] = [
  {
    id: 'dict_en_1',
    language: 'english',
    word: 'Hypothesis',
    partOfSpeech: 'noun',
    phoneticOrTashkeel: '/haɪˈpɒθ.ə.sɪs/',
    somaliMeaning: 'Mala-awaal cilmiyeed / Aragtida bilowga ah',
    englishOrArabicGloss: 'A testable academic proposition based on evidence',
    exampleSentence: 'Our research group tested the hypothesis through three laboratory trials.',
    somaliTranslation: 'Kooxdayada cilmi-baaristu waxay tijaabisay mala-awaalka cilmiyeed saddex tijaabo shaybaar.',
    cefrLevel: 'B2',
  },
  {
    id: 'dict_en_2',
    language: 'english',
    word: 'Synthesize',
    partOfSpeech: 'verb',
    phoneticOrTashkeel: '/ˈsɪn.θə.saɪz/',
    somaliMeaning: 'Isku-dhafid / Soo koobid xog kala duwan',
    englishOrArabicGloss: 'Combine multiple sources into a coherent argument',
    exampleSentence: 'Graduate students must synthesize findings from peer-reviewed journals.',
    somaliTranslation: 'Ardayda jaamacadda sare waa inay isku-dhafaan natiijooyinka joornaalada cilmiga ah.',
    cefrLevel: 'C1',
  },
  {
    id: 'dict_en_3',
    language: 'english',
    word: 'Empirical',
    partOfSpeech: 'adjective',
    phoneticOrTashkeel: '/ɪmˈpɪr.ɪ.kəl/',
    somaliMeaning: 'Ku salaysan tijaabo iyo xog dhab ah',
    englishOrArabicGloss: 'Verified by observation or experiment rather than theory alone',
    exampleSentence: 'The thesis relies on empirical survey data collected from 400 students.',
    somaliTranslation: 'Qoraalka cilmi-baaristu wuxuu ku tiirsan yahay xog tijaabo ah oo laga ururiyay 400 arday.',
    cefrLevel: 'C1',
  },
  {
    id: 'dict_en_4',
    language: 'english',
    word: 'Curriculum',
    partOfSpeech: 'noun',
    phoneticOrTashkeel: '/kəˈrɪk.jə.ləm/',
    somaliMeaning: 'Manhajka waxbarashada',
    englishOrArabicGloss: 'Structured courses and academic content offered by an institution',
    exampleSentence: 'The faculty updated the curriculum to include academic writing.',
    somaliTranslation: 'Kulliyaddu waxay cusboonaysiisay manhajka si loogu daro qoraalka cilmiga ah.',
    cefrLevel: 'B1',
  },
  {
    id: 'dict_ar_1',
    language: 'arabic',
    word: 'بَحْثٌ عِلْمِيٌّ',
    partOfSpeech: 'اسم',
    phoneticOrTashkeel: 'Baḥthun ʿIlmiyyun',
    somaliMeaning: 'Cilmi-baaris / Baaritaan aqooneed',
    englishOrArabicGloss: 'Academic scientific research',
    exampleSentence: 'أَعَدَّ الطَّالِبُ بَحْثًا عِلْمِيًّا مُتْقَنًا حَوْلَ الطَّاقَةِ المُتَجَدِّدَةِ.',
    somaliTranslation: 'Ardaygu wuxuu diyaariyay cilmi-baaris sugan oo ku saabsan tamarta la cusboonaysiin karo.',
    cefrLevel: 'B2',
  },
  {
    id: 'dict_ar_2',
    language: 'arabic',
    word: 'مَنْهَجِيَّةٌ',
    partOfSpeech: 'اسم',
    phoneticOrTashkeel: 'Manhajiyyatun',
    somaliMeaning: 'Hab-raac cilmiyeed / Nidaam shaqo',
    englishOrArabicGloss: 'Research methodology',
    exampleSentence: 'تَعْتَمِدُ الدِّرَاسَةُ عَلَى مَنْهَجِيَّةٍ وَاضِحَةٍ وَدَقِيقَةٍ.',
    somaliTranslation: 'Daraasaddu waxay ku tiirsan tahay hab-raac cad oo sax ah.',
    cefrLevel: 'C1',
  },
  {
    id: 'dict_ar_3',
    language: 'arabic',
    word: 'اسْتِنْتَاجٌ',
    partOfSpeech: 'اسم',
    phoneticOrTashkeel: 'Istintājun',
    somaliMeaning: 'Gabagabo / Natiijo laga soo saaray xog',
    englishOrArabicGloss: 'Conclusion or deduction',
    exampleSentence: 'وَصَلَ البَاحِثُ إِلَى اسْتِنْتَاجٍ مُقْنِعٍ فِي نِهَايَةِ المُحَاضَرَةِ.',
    somaliTranslation: 'Cilmi-baaruhu wuxuu gaaray gabagabo qancin leh dhammaadka muxaadarada.',
    cefrLevel: 'B2',
  },
  {
    id: 'dict_ar_4',
    language: 'arabic',
    word: 'مُحَاوَرَةٌ',
    partOfSpeech: 'اسم',
    phoneticOrTashkeel: 'Muḥāwaratun',
    somaliMeaning: 'Wada-hadal / Dood aqoon-isweydaarsi',
    englishOrArabicGloss: 'Academic dialogue or constructive exchange',
    exampleSentence: 'تُسَاعِدُ المُحَاوَرَةُ البَنَّاءَةُ عَلَى تَطْوِيرِ مَهَارَاتِ التَّعْبِيرِ.',
    somaliTranslation: 'Wada-hadalka wax-dhisaya wuxuu ka caawiyaa horumarinta xirfadda hadalka.',
    cefrLevel: 'B1',
  },
];

export function getIntegratedDictionary(): DictionaryEntry[] {
  const fromLessons: DictionaryEntry[] = ALL_VOCABULARY.map((item: VocabItem) => ({
    id: item.id,
    language: item.language,
    word: item.word,
    partOfSpeech: item.partOfSpeech,
    phoneticOrTashkeel: item.phoneticOrTashkeel,
    somaliMeaning: item.somaliMeaning,
    englishOrArabicGloss: item.language === 'arabic' ? 'Modern Standard Arabic curriculum term' : 'Academic English curriculum term',
    exampleSentence: item.exampleSentence,
    somaliTranslation: item.somaliTranslation,
    cefrLevel: item.cefrLevel,
  }));
  return [...EXTRA_DICTIONARY_ENTRIES, ...fromLessons];
}

export function getWordOfTheDay(language: TargetLanguage, now = new Date()): DictionaryEntry {
  const pool = getIntegratedDictionary().filter((d) => d.language === language);
  const daySeed = Math.floor(now.getTime() / (1000 * 60 * 60 * 24));
  const idx = Math.abs(daySeed) % Math.max(1, pool.length);
  return pool[idx] ?? EXTRA_DICTIONARY_ENTRIES[0];
}

export const ACADEMIC_TOPICS: AcademicTopic[] = [
  {
    id: 'acad_research_writing',
    title: 'Clear Reports & Structured Writing',
    somaliTitle: 'Qaab-dhismeedka Qoraalka Cad ee Shaqada & Waxbarashada',
    category: 'research_writing',
    proOnly: false,
    summary: 'Master clear main ideas, topic sentences, polite hedging language, and smooth paragraph transitions.',
    somaliGuide: 'Qoraalka wanaagsan ee shaqada iyo waxbarashada wuxuu u baahan yahay fikrad cad, tusaalooyin sugan, iyo erayo taxaddar leh sida "evidence suggests".',
    keyPhrases: [
      { phrase: 'The main goal of this report is to explain...', somaliUsage: 'Ujeeddada koowaad ee warbixintan waa in la sharraxo...' },
      { phrase: 'Recent results strongly indicate that...', somaliUsage: 'Natiijooyinkii u dambeeyay waxay si cad u tilmaamayaan in...' },
      { phrase: 'On the other hand, some people argue that...', somaliUsage: 'Dhanka kale, dadka qaar waxay ku doodayaan in...' },
    ],
    sampleParagraph:
      'While digital tools make writing faster, every writer should double-check facts and structure ideas clearly so any reader can follow easily.',
  },
  {
    id: 'acad_presentations',
    title: 'Confident Meetings & Presentations',
    somaliTitle: 'Soo-bandhigidda Kulamada & Shirarka',
    category: 'presentations',
    proOnly: true,
    summary: 'Signposting transitions, handling live Q&A calmly, and clear vocal pacing for any audience.',
    somaliGuide: 'Markaad horjoogto koox shaqo, bulsho, ama fasal, isticmaal weedho hagaya dhageystayaasha marka aad u gudbayso qodob cusub.',
    keyPhrases: [
      { phrase: 'Turning now to our next key point...', somaliUsage: 'Haddaba aan u gudubno qodobkeenna muhiimka ah ee xiga...' },
      { phrase: 'That is a helpful question; let me clarify...', somaliUsage: 'Waa su’aal waxtar leh; aan kuu caddeeyo...' },
    ],
    sampleParagraph:
      'Good afternoon, everyone. Today I will share three practical habits that improve everyday communication and teamwork.',
  },
  {
    id: 'acad_citations',
    title: 'Quoting Sources & Avoiding Copying',
    somaliTitle: 'Xigashada Saxda ah & Qoraal Daacad ah',
    category: 'citations',
    proOnly: true,
    summary: 'Give fair credit through paraphrasing, accurate attribution, and clear source summaries.',
    somaliGuide: 'Xigashada saxda ah waxay kaa ilaalisaa koobiyeynta tooska ah waxayna kordhisaa kalsoonida akhristahaaga.',
    keyPhrases: [
      { phrase: 'As Hassan (2025) notes in his recent guide...', somaliUsage: 'Sida Hassan (2025) ku xusay hagihiisii dhowaa...' },
      { phrase: 'According to the published report...', somaliUsage: 'Sida ku cad warbixinta la daabacay...' },
    ],
    sampleParagraph:
      'Rather than copying full paragraphs word for word, explain the core idea in your own clear voice and name the original source.',
  },
  {
    id: 'acad_formal_comm',
    title: 'Professional Emails & Everyday Requests',
    somaliTitle: 'Qorista E-mayllada Shaqada & Codsiyada Rasmiga ah',
    category: 'formal_communication',
    proOnly: false,
    summary: 'Write respectful, concise emails for jobs, managers, teachers, clients, and services.',
    somaliGuide: 'E-maylka wanaagsan wuxuu leeyahay cinwaan cad, salaam xushmad leh, ujeeddo kooban, iyo saxeex buuxa.',
    keyPhrases: [
      { phrase: 'I hope this message finds you well. I am writing to ask about...', somaliUsage: 'Waxaan rajaynayaa inaad fiican tahay. Waxaan ku qorayaa si aan wax uga weydiiyo...' },
      { phrase: 'Thank you for your time and helpful support.', somaliUsage: 'Waad ku mahadsan tahay waqtigaaga iyo taageeradaada waxtarka leh.' },
    ],
    sampleParagraph:
      'Dear Manager Ahmed, thank you for reviewing my application. I would appreciate a brief call this week to discuss the next steps.',
  },
];

export interface DebateTopicPrompt {
  id: string;
  language: TargetLanguage;
  title: string;
  somaliContext: string;
  openingStatement: string;
  proOnly: boolean;
}

export const DEBATE_PROMPTS: DebateTopicPrompt[] = [
  {
    id: 'deb_en_ai_uni',
    language: 'english',
    title: 'Should workplaces and schools encourage AI writing tools?',
    somaliContext: 'Dood furan: Goobaha shaqada iyo waxbarashada ma inay dhiirrigeliyaan qalabka AI?',
    openingStatement:
      'Supporters say AI boosts everyday productivity, while critics warn it can weaken independent thinking. Share two clear reasons for your view.',
    proOnly: false,
  },
  {
    id: 'deb_en_remote',
    language: 'english',
    title: 'Remote Learning & Work vs. In-Person Collaboration',
    somaliContext: 'Shaqada iyo barashada fog (Online) iyo kulanka tooska ah: keebaa waxtar badan?',
    openingStatement:
      'Does flexible online collaboration open more opportunities without losing quality? State your position and respond to one counter-argument.',
    proOnly: true,
  },
  {
    id: 'deb_ar_heritage',
    language: 'arabic',
    title: 'أَهَمِّيَّةُ الحِفَاظِ عَلَى اللُّغَةِ العَرَبِيَّةِ الفُصْحَى فِي العَصْرِ الرَّقْمِيِّ',
    somaliContext: 'Muhiimadda ilaalinta Carabiga Fصحى ee casriga dijitaalka ah.',
    openingStatement:
      'هَلْ تُضْعِفُ التِّقْنِيَةُ الحَدِيثَةُ الفُصْحَى أَمْ تَفْتَحُ لَهَا آفَاقًا جَدِيدَةً؟ قَدِّمْ حُجَّتَكَ بِأُسْلُوبٍ وَاضِحٍ.',
    proOnly: false,
  },
  {
    id: 'deb_ar_research',
    language: 'arabic',
    title: 'التَّعَاوُنُ وَتَبَادُلُ الخِبْرَاتِ بَيْنَ المُتَعَلِّمِينَ حَوْلَ العَالَمِ',
    somaliContext: 'Iskaashiga iyo aqoon-isweydaarsiga dadka wax barta ee caalamka.',
    openingStatement:
      'كَيْفَ يُسْهِمُ التَّبَادُلُ الثَّقَافِيُّ فِي تَحْسِينِ مَهَارَاتِ التَّوَاصُلِ؟ نَاقِشْ مَعَ ذِكْرِ مِثَالٍ.',
    proOnly: true,
  },
];

export const LISTENING_TRACKS: ListeningTrack[] = [
  {
    id: 'listen_en_a1',
    title: 'Campus Library Orientation (A1–A2)',
    language: 'english',
    cefrLevel: 'A1',
    proOnly: false,
    durationLabel: '1 min · Clear American English',
    transcript:
      'Welcome to the Central University Library. On the first floor, you can borrow textbooks using your student card. The quiet study hall is on the second floor, and group seminar rooms are open until nine in the evening.',
    somaliSummary: 'Maktabadda jaamacadda: Dabaqa koowaad buugaagta ayaa laga amaahdaa, dabaqa labaadna waa qolka aamusnaanta iyo wax-akhriska.',
    questions: [
      {
        id: 'lq_en_1',
        question: 'Where is the quiet study hall located?',
        options: ['On the ground floor', 'On the second floor', 'In the cafeteria', 'Outside the campus'],
        correctIndex: 1,
        explanationSomali: 'Codku wuxuu sheegay: "The quiet study hall is on the second floor".',
        explanationEnglish: 'The speaker states the quiet study hall is on the second floor.',
      },
      {
        id: 'lq_en_2',
        question: 'Until what time are group seminar rooms open?',
        options: ['5:00 PM', '7:00 PM', '9:00 PM', 'Midnight'],
        correctIndex: 2,
        explanationSomali: 'Qolalka doodda kooxuhu waxay furan yihiin ilaa sagaalka fiidnimo (9:00 PM).',
        explanationEnglish: 'Group seminar rooms stay open until nine in the evening.',
      },
    ],
  },
  {
    id: 'listen_en_b2',
    title: 'Research Ethics & Peer Review Seminar (B2–C1)',
    language: 'english',
    cefrLevel: 'B2',
    proOnly: true,
    durationLabel: '2 min · Academic Seminar',
    transcript:
      'Before any empirical paper appears in an international journal, independent reviewers evaluate its methodology, sample size, and data transparency. If statistical assumptions are unclear, the editorial board requests revisions rather than immediate acceptance.',
    somaliSummary: 'Kahor intaan maqaal cilmi ah la daabicin, khubaro madax-bannaan ayaa hubiya hab-raaca, tirada muunadda, iyo hufnaanta xogta.',
    questions: [
      {
        id: 'lq_en_b2_1',
        question: 'What happens if statistical assumptions in a submitted paper are unclear?',
        options: [
          'It is published immediately',
          'The editorial board requests revisions',
          'Reviewers rewrite the conclusion themselves',
          'The university cancels the degree',
        ],
        correctIndex: 1,
        explanationSomali: 'Haddii xogta tirakoobku caddayn weydo, guddiga tifaftirku wuxuu codsadaa dib-u-habayn (revisions).',
        explanationEnglish: 'The editorial board asks the authors for revisions before publication.',
      },
    ],
  },
  {
    id: 'listen_ar_a1',
    title: 'فِي قَاعَةِ المُحَاضَرَاتِ (A1–A2)',
    language: 'arabic',
    cefrLevel: 'A1',
    proOnly: false,
    durationLabel: '1 min · Modern Standard Arabic',
    transcript:
      'السَّلَامُ عَلَيْكُمْ يَا طُلَّابُ. تَبْدَأُ مُحَاضَرَةُ اللُّغَةِ العَرَبِيَّةِ فِي السَّاعَةِ الثَّامِنَةِ صَبَاحًا. يُرْجَى إِحْضَارُ الدَّفْتَرِ وَالقَلَمِ، وَمُرَاجَعَةُ العَشْرِ كَلِمَاتٍ الجَدِيدَةِ قَبْلَ الدُّخُولِ إِلَى القَاعَةِ.',
    somaliSummary: 'Muxaadarada Carabigu waxay bilaabataa 8:00 subaxnimo; soo qaado buugga qoraalka iyo qalinka, kana sii shaqee 10-ka eray ee cusub.',
    questions: [
      {
        id: 'lq_ar_1',
        question: 'مَتَى تَبْدَأُ مُحَاضَرَةُ اللُّغَةِ العَرَبِيَّةِ؟',
        options: ['السَّاعَةَ السَّادِسَةَ', 'السَّاعَةَ الثَّامِنَةَ صَبَاحًا', 'السَّاعَةَ الثَّانِيَةَ عَشْرَةَ', 'فِي المَسَاءِ'],
        correctIndex: 1,
        explanationSomali: 'Muxaadaradu waxay bilaabataa 8:00 subaxnimo (الثامنة صباحاً).',
        explanationEnglish: 'The lecture starts at 8:00 AM.',
      },
    ],
  },
  {
    id: 'listen_ar_b2',
    title: 'نَدْوَةُ البَحْثِ الأَكَادِيمِيِّ (B2–C1)',
    language: 'arabic',
    cefrLevel: 'B2',
    proOnly: true,
    durationLabel: '2 min · Academic Lecture',
    transcript:
      'يُشْتَرَطُ فِي الرِّسَالَةِ الجَامِعِيَّةِ الرَّصِينَةِ وُضُوحُ الإِشْكَالِيَّةِ البَحْثِيَّةِ وَتَوْثِيقُ المَرَاجِعِ بِأَمَانَةٍ عِلْمِيَّةٍ، لِأَنَّ الدِّقَّةَ المَنْهَجِيَّةَ هِيَ أَسَاسُ الثِّقَةِ الأَكَادِيمِيَّةِ.',
    somaliSummary: 'Qoraalka jaamacadeed ee tayada leh wuxuu ku xiran yahay caddaynta dhibaatada la baarayo iyo xigashada daacadda ah.',
    questions: [
      {
        id: 'lq_ar_b2_1',
        question: 'مَا أَسَاسُ الثِّقَةِ الأَكَادِيمِيَّةِ كَمَا وَرَدَ فِي النَّدْوَةِ؟',
        options: ['سُرْعَةُ الكِتَابَةِ', 'الدِّقَّةُ المَنْهَجِيَّةُ وَالأَمَانَةُ العِلْمِيَّةُ', 'كَثْرَةُ الصُّوَرِ', 'الِاخْتِصَارُ المُخِلُّ'],
        correctIndex: 1,
        explanationSomali: 'Saxnaanta hab-raaca iyo daacadnimada cilmi-baarista ayaa saldhig u ah kalsoonida aqooneed.',
        explanationEnglish: 'Methodological precision and academic honesty form the basis of trust.',
      },
    ],
  },
];

export const EXAM_CATALOG: PlatformExamDefinition[] = [
  {
    id: 'exam_en_a1_mastery',
    title: 'English A1 Foundation Certification Exam',
    somaliTitle: 'Imtixaanka Shahaadada English A1',
    category: 'final_mastery',
    language: 'english',
    cefrLevel: 'A1',
    proOnly: false,
    durationMinutes: 12,
    passingScore: 70,
    questions: [
      {
        id: 'ex_en_a1_q1',
        question: 'Choose the correct academic sentence:',
        options: [
          'She study at the university library every morning.',
          'She studies at the university library every morning.',
          'She studying at the university library every morning.',
          'She are study at the university library every morning.',
        ],
        correctIndex: 1,
        explanationSomali: 'Magac-uyaalka "She" wuxuu qaataa ficilka leh "-es" (studies) marka la joogo Present Simple.',
        explanationEnglish: 'Third-person singular takes -es in the present simple.',
      },
      {
        id: 'ex_en_a1_q2',
        question: 'Which word means "a schedule of classes and topics"?',
        options: ['Syllabus', 'Notebook', 'Library', 'Cafeteria'],
        correctIndex: 0,
        explanationSomali: '"Syllabus" waa qorshaha iyo jadwalka casharrada koorsada.',
        explanationEnglish: 'A syllabus outlines the topics and schedule for a course.',
      },
      {
        id: 'ex_en_a1_q3',
        question: 'Complete the sentence: "Yesterday, the professor ____ the assignment clearly."',
        options: ['explains', 'explained', 'explain', 'explaining'],
        correctIndex: 1,
        explanationSomali: 'Erayga "Yesterday" wuxuu tilmaamayaa waqti tagay, sidaas darteed isticmaal "explained" (V2).',
        explanationEnglish: 'Yesterday signals past simple tense ("explained").',
      },
      {
        id: 'ex_en_a1_q4',
        question: 'Select the polite way to ask a lecturer a question:',
        options: [
          'Tell me now.',
          'Excuse me, could you clarify the second point?',
          'You did not explain good.',
          'Repeat it fast.',
        ],
        correctIndex: 1,
        explanationSomali: 'Isticmaal "Excuse me, could you clarify..." si xushmad leh oo jaamacadeed.',
        explanationEnglish: '"Excuse me, could you clarify..." is polite and appropriate in university settings.',
      },
    ],
  },
  {
    id: 'exam_ar_a1_mastery',
    title: 'Arabic A1 Foundation Certification Exam',
    somaliTitle: 'Imtixaanka Shahaadada Carabiga A1',
    category: 'final_mastery',
    language: 'arabic',
    cefrLevel: 'A1',
    proOnly: false,
    durationMinutes: 12,
    passingScore: 70,
    questions: [
      {
        id: 'ex_ar_a1_q1',
        question: 'اخْتَرِ الجُمْلَةَ الِاسْمِيَّةَ الصَّحِيحَةَ:',
        options: ['الطَّالِبُ مُجْتَهِدٌ', 'الطَّالِبُ مُجْتَهِدَةٌ', 'الطَّالِبَةُ مُجْتَهِدٌ', 'المَكْتَبَةُ كَبِيرٌ'],
        correctIndex: 0,
        explanationSomali: '"الطَّالِبُ مُجْتَهِدٌ" waa is-waafaq sax ah oo lab (masculine) ah.',
        explanationEnglish: 'Subject and predicate agree in gender and definiteness.',
      },
      {
        id: 'ex_ar_a1_q2',
        question: 'مَا مَعْنَى كَلِمَةِ "مَكْتَبَةٌ"؟',
        options: ['Hospital', 'Library', 'Airport', 'Market'],
        correctIndex: 1,
        explanationSomali: '"مَكْتَبَةٌ" waxay ka dhigan tahay Maktabad (Library).',
        explanationEnglish: 'Maktabah means library.',
      },
      {
        id: 'ex_ar_a1_q3',
        question: 'أَكْمِلْ: "يَذْهَبُ الطُّلَّابُ _____ القَاعَةِ صَبَاحًا."',
        options: ['إِلَى', 'عَلَى', 'مِنْ', 'عَنْ'],
        correctIndex: 0,
        explanationSomali: 'Ficilka "يذهب" wuxuu qaataa xarafka "إلى" marka loo socdo meel.',
        explanationEnglish: '"يذهب إلى" means goes to.',
      },
    ],
  },
  {
    id: 'exam_en_b2_weekly',
    title: 'Academic English Weekly & B2 Mastery Exam',
    somaliTitle: 'Imtixaanka Todobaadlaha ee English B2',
    category: 'weekly',
    language: 'english',
    cefrLevel: 'B2',
    proOnly: true,
    durationMinutes: 18,
    passingScore: 70,
    questions: [
      {
        id: 'ex_en_b2_q1',
        question: 'Which sentence demonstrates proper academic hedging?',
        options: [
          'This study proves beyond any doubt that every student fails without tutors.',
          'The findings suggest that structured mentoring may significantly improve retention.',
          'Everyone knows mentoring works always.',
          'Students obviously get smarter immediately.',
        ],
        correctIndex: 1,
        explanationSomali: 'Erayada "suggest" iyo "may" waxay muujiyaan taxaddar cilmiyeed (Academic hedging).',
        explanationEnglish: 'Academic hedging avoids absolute claims by using "suggest" and "may".',
      },
      {
        id: 'ex_en_b2_q2',
        question: 'Identify the correct inverted conditional structure:',
        options: [
          'Had the committee reviewed the appendix, they would have approved the grant.',
          'If the committee had review the appendix, they approve the grant.',
          'Were the committee reviewed the appendix, they approved.',
          'Has the committee reviewed, they would approved.',
        ],
        correctIndex: 0,
        explanationSomali: '"Had the committee reviewed..." waa qaab rasmi ah oo Third Conditional ah.',
        explanationEnglish: '"Had + subject + V3" is a formal inverted third conditional.',
      },
      {
        id: 'ex_en_b2_q3',
        question: 'Choose the closest academic synonym for "corroborate":',
        options: ['Contradict', 'Confirm with evidence', 'Postpone', 'Omit'],
        correctIndex: 1,
        explanationSomali: '"Corroborate" waxaa loola jeedaa in lagu xoojiyo ama lagu caddeeyo xog kale.',
        explanationEnglish: 'Corroborate means to confirm or give support to a finding.',
      },
    ],
  },
  {
    id: 'exam_ar_b2_mastery',
    title: 'Arabic B2 Syntax & Academic Rhetoric Exam',
    somaliTitle: 'Imtixaanka Naxwaha & Qoraalka Carabiga B2',
    category: 'grammar',
    language: 'arabic',
    cefrLevel: 'B2',
    proOnly: true,
    durationMinutes: 18,
    passingScore: 70,
    questions: [
      {
        id: 'ex_ar_b2_q1',
        question: 'أَيُّ الجُمَلِ التَّالِيَةِ تَسْتَخْدِمُ "إِنَّ" بِشَكْلٍ صَحِيحٍ؟',
        options: [
          'إِنَّ البَحْثُ مُثْمِرٌ',
          'إِنَّ البَحْثَ مُثْمِرٌ',
          'إِنَّ البَحْثِ مُثْمِرٍ',
          'إِنَّ البَحْثَ مُثْمِرًا',
        ],
        correctIndex: 1,
        explanationSomali: '"إِنَّ" waxay nasabtaa magaca (البَحْثَ) waxayna rafcisaa khabarka (مُثْمِرٌ).',
        explanationEnglish: 'إِنَّ puts its subject in accusative (-a) and predicate in nominative (-un).',
      },
      {
        id: 'ex_ar_b2_q2',
        question: 'مَا الوَزْنُ الصَّرْفِيُّ لِكَلِمَةِ "اسْتِخْرَاجٌ"؟',
        options: ['إِفْعَالٌ', 'تَفْعِيلٌ', 'اسْتِفْعَالٌ', 'مُفَاعَلَةٌ'],
        correctIndex: 2,
        explanationSomali: 'Erayga "استخراج" wuxuu ku socdaa miisaanka "اسْتِفْعَال" (Form X masdar).',
        explanationEnglish: 'اسْتِخْرَاج follows the Form X verbal noun pattern اسْتِفْعَال.',
      },
    ],
  },
];

export const DEFAULT_LANGUAGE_ROOMS: LanguageRoom[] = [
  {
    roomId: 'room_en_beginner_campus',
    title: 'English Everyday Introductions & Daily Speaking',
    language: 'english',
    levelTier: 'beginner',
    proOnly: false,
    topic: 'Introduce yourself, talk about your daily routine, and practice clear polite questions.',
    hostId: 'lingua_academy_host',
    hostName: 'LinguaMaster Community Host',
    scheduledFor: 'Open Daily · Live Audio & Text',
    status: 'live',
    createdAtIso: '2026-01-01T08:00:00.000Z',
    updatedAtIso: '2026-01-01T08:00:00.000Z',
  },
  {
    roomId: 'room_ar_beginner_fusha',
    title: 'قَاعَةُ التَّعَارُفِ وَالحِوَارِ بِالعَرَبِيَّةِ الفُصْحَى',
    language: 'arabic',
    levelTier: 'beginner',
    proOnly: false,
    topic: 'التحدث عن الحياة اليومية، التحيات، وبناء الجمل البسيطة مع تصحيح النطق.',
    hostId: 'lingua_academy_host',
    hostName: 'LinguaMaster Arabic Host',
    scheduledFor: 'Open Daily · Live Audio & Text',
    status: 'live',
    createdAtIso: '2026-01-01T08:00:00.000Z',
    updatedAtIso: '2026-01-01T08:00:00.000Z',
  },
  {
    roomId: 'room_en_pro_interviews',
    title: 'Pro Career, Travel & Fluent Speaking Club',
    language: 'english',
    levelTier: 'intermediate',
    proOnly: true,
    topic: 'Job interviews, confident presentations, travel dialogue, and live feedback.',
    hostId: 'lingua_academy_host',
    hostName: 'Pro Speaking Studio',
    scheduledFor: 'Live Session · Pro Members',
    status: 'live',
    createdAtIso: '2026-01-01T09:00:00.000Z',
    updatedAtIso: '2026-01-01T09:00:00.000Z',
  },
  {
    roomId: 'room_ar_pro_debate',
    title: 'نَادِي الحِوَارِ المُتَقَدِّمِ وَالبَلَاغَةِ (Pro)',
    language: 'arabic',
    levelTier: 'advanced',
    proOnly: true,
    topic: 'مناقشة الأفكار الثقافية والمهنية واستخدام التراكيب البلاغية الرفيعة.',
    hostId: 'lingua_academy_host',
    hostName: 'Pro Rhetoric Studio',
    scheduledFor: 'Live Session · Pro Members',
    status: 'live',
    createdAtIso: '2026-01-01T10:00:00.000Z',
    updatedAtIso: '2026-01-01T10:00:00.000Z',
  },
];

export const DEFAULT_ANNOUNCEMENTS: PlatformAnnouncement[] = [
  {
    announcementId: 'ann_platform_launch',
    title: 'Interactive Learning Roadmaps & Live Owner Lessons',
    body: 'Follow your step-by-step English & Arabic Roadmap from A1 to C2. New high-impact stages are published directly by the Owner inside Owner Studio.',
    category: 'course',
    active: true,
    authorEmail: 'engshuaybabdirahman@gmail.com',
    createdAtIso: '2026-01-02T09:00:00.000Z',
  },
  {
    announcementId: 'ann_somali_billing',
    title: 'Pro Now $5.00/Month & $50.00/Year — EVC Plus Only (252611560480)',
    body: 'Upgrade anytime via EVC Plus (252611560480) to unlock unlimited AI tutoring, voice evaluation, all Owner lessons (A1–C2), and certificates.',
    category: 'billing',
    active: true,
    authorEmail: 'engshuaybabdirahman@gmail.com',
    createdAtIso: '2026-01-03T10:00:00.000Z',
  },
];

export const DEFAULT_COMMUNITY_POSTS: CommunityPost[] = [
  {
    postId: 'post_guide_writing_week',
    authorId: 'lingua_academy_host',
    authorName: 'LinguaMaster Community Desk',
    authorLevel: 'C1',
    category: 'writing_challenge',
    language: 'english',
    title: 'Weekly Writing Challenge: Describe a Helpful Daily Habit (3–5 Sentences)',
    body: 'Post 3 to 5 clear sentences describing a habit that helps you learn English, grow your career, or communicate better with people.',
    likesCount: 14,
    hiddenByModerator: false,
    createdAtIso: '2026-01-02T08:00:00.000Z',
    updatedAtIso: '2026-01-02T08:00:00.000Z',
  },
  {
    postId: 'post_guide_arabic_vocab',
    authorId: 'lingua_academy_host',
    authorName: 'LinguaMaster Arabic Desk',
    authorLevel: 'B2',
    category: 'vocab_competition',
    language: 'arabic',
    title: 'مُسَابَقَةُ المُفْرَدَاتِ الأُسْبُوعِيَّةِ: اسْتَخْدِمْ "تَوَاصُلٌ" فِي جُمْلَةٍ مُفِيدَةٍ',
    body: 'اكتب جملة عربية فصيحة مضبوطة بالشكل تستخدم فيها كلمة (تَوَاصُلٌ) أو (نَجَاحٌ) مع شرح معناها باختصار.',
    likesCount: 9,
    hiddenByModerator: false,
    createdAtIso: '2026-01-02T11:00:00.000Z',
    updatedAtIso: '2026-01-02T11:00:00.000Z',
  },
];

export const WEEKLY_CHALLENGES = [
  {
    id: 'chal_vocab_20',
    title: 'Master 20 Useful Words',
    somaliTitle: 'Baro 20 Eray oo Muhiim ah',
    targetCount: 20,
    xpReward: 150,
    metric: 'vocab' as const,
  },
  {
    id: 'chal_lessons_2',
    title: 'Complete 2 Structured Lessons',
    somaliTitle: 'Dhammaystir 2 Cashar oo Heerkaaga ah',
    targetCount: 2,
    xpReward: 200,
    metric: 'lessons' as const,
  },
  {
    id: 'chal_streak_5',
    title: 'Maintain a 5-Day Study Streak',
    somaliTitle: 'Ilaali 5 Maalmood oo Joogto ah',
    targetCount: 5,
    xpReward: 120,
    metric: 'streak' as const,
  },
];
