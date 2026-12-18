import type {
  AcademicTopic,
  CommunityPost,
  DictionaryEntry,
  LanguageRoom,
  ListeningTrack,
  PlatformAnnouncement,
  PlatformExamDefinition,
  RoadmapStepTip,
  TargetLanguage,
  VocabItem,
} from '../types/lingua';
import { ALL_VOCABULARY } from './curriculum';

const EXTRA_DICTIONARY_ENTRIES: DictionaryEntry[] = [
  {
    id: 'dict_en_1',
    language: 'english',
    word: 'Confidence',
    partOfSpeech: 'noun',
    phonetic: '/ˈkɒn.fɪ.dəns/',
    somaliMeaning: 'Trust in your own ability',
    englishGloss: 'A feeling of trust in your own voice and ability',
    exampleSentence: 'Daily speaking practice builds real confidence in English.',
    cefrLevel: 'B1',
  },
  {
    id: 'dict_en_2',
    language: 'english',
    word: 'Synthesize',
    partOfSpeech: 'verb',
    phonetic: '/ˈsɪn.θə.saɪz/',
    somaliMeaning: 'Combine ideas into one clear point',
    englishGloss: 'Combine several ideas into one clear point',
    exampleSentence: 'Good speakers synthesize key facts into simple language.',
    cefrLevel: 'C1',
  },
  {
    id: 'dict_en_3',
    language: 'english',
    word: 'Reliable',
    partOfSpeech: 'adjective',
    phonetic: '/rɪˈlaɪ.ə.bəl/',
    somaliMeaning: 'Consistent and trustworthy',
    englishGloss: 'Consistent and trustworthy in work or daily life',
    exampleSentence: 'A reliable partner shows up on time and listens carefully.',
    cefrLevel: 'B2',
  },
  {
    id: 'dict_en_4',
    language: 'english',
    word: 'Curriculum',
    partOfSpeech: 'noun',
    phonetic: '/kəˈrɪk.jə.ləm/',
    somaliMeaning: 'Structured path of lessons',
    englishGloss: 'A structured path of lessons and skill milestones',
    exampleSentence: 'Our curriculum follows clear daily steps from A1 to C2.',
    cefrLevel: 'B1',
  },
];

export function getIntegratedDictionary(): DictionaryEntry[] {
  const fromLessons: DictionaryEntry[] = ALL_VOCABULARY.map((item: VocabItem) => ({
    id: item.id,
    language: item.language,
    word: item.word,
    partOfSpeech: item.partOfSpeech,
    phonetic: item.phonetic,
    somaliMeaning: item.somaliMeaning,
    englishGloss: 'Core English vocabulary term',
    exampleSentence: item.exampleSentence,
    cefrLevel: item.cefrLevel,
  }));
  return [...EXTRA_DICTIONARY_ENTRIES, ...fromLessons];
}

export function getWordOfTheDay(_language: TargetLanguage = 'english', now = new Date()): DictionaryEntry {
  const pool = getIntegratedDictionary();
  const daySeed = Math.floor(now.getTime() / (1000 * 60 * 60 * 24));
  const idx = Math.abs(daySeed) % Math.max(1, pool.length);
  return pool[idx] ?? EXTRA_DICTIONARY_ENTRIES[0];
}

export const STAGE_ROADMAP_STEPS: RoadmapStepTip[] = [
  {
    id: 'step_a1_1',
    cefrLevel: 'A1',
    stepOrder: 1,
    title: 'Speak 5 Daily Routine Sentences Aloud',
    actionTask: 'Say what you do every morning, afternoon, and evening using Present Simple.',
    practicalTip: 'Record a 20-second voice memo on your phone and play it back to hear word endings clearly.',
    accentColor: 'blue',
  },
  {
    id: 'step_a1_2',
    cefrLevel: 'A1',
    stepOrder: 2,
    title: 'Learn 10 High-Frequency Everyday Words',
    actionTask: 'Master today’s core vocabulary cards and write 2 short sentences using your favorite words.',
    practicalTip: 'Label 5 items around your desk or kitchen in English so you recall them naturally without translating.',
    accentColor: 'yellow',
  },
  {
    id: 'step_a2_1',
    cefrLevel: 'A2',
    stepOrder: 1,
    title: 'Tell Past Stories Using V2 Verbs',
    actionTask: 'Share 4 things you did yesterday using spoke, went, wrote, and practiced.',
    practicalTip: 'Never stop mid-sentence for grammar perfection. Finish your thought first, then polish one verb.',
    accentColor: 'red',
  },
  {
    id: 'step_a2_2',
    cefrLevel: 'A2',
    stepOrder: 2,
    title: 'Complete One 1-on-1 Partner Greeting',
    actionTask: 'Join a Live 2-Person Partner Talk session and ask your partner two open questions.',
    practicalTip: 'Use "How is your week going?" and "What do you enjoy doing?" to keep conversations flowing.',
    accentColor: 'emerald',
  },
  {
    id: 'step_b1_1',
    cefrLevel: 'B1',
    stepOrder: 1,
    title: 'Summarize Short Articles in Your Own Words',
    actionTask: 'Read a 1-minute passage and write a 3-sentence summary without copying lines.',
    practicalTip: 'Focus on Who, What happened, and Why it matters to structure clear spoken answers fast.',
    accentColor: 'blue',
  },
  {
    id: 'step_b1_2',
    cefrLevel: 'B1',
    stepOrder: 2,
    title: 'Practice Real Work & Travel Scenarios',
    actionTask: 'Run a Job Interview or Travel roleplay session for 5 consecutive minutes.',
    practicalTip: 'Replace vague fillers like "thing" or "good" with specific words like "project" or "helpful".',
    accentColor: 'yellow',
  },
  {
    id: 'step_b2_1',
    cefrLevel: 'B2',
    stepOrder: 1,
    title: 'Connect Ideas With Natural Transitions',
    actionTask: 'Use "however", "for example", and "as a result" across two partner replies.',
    practicalTip: 'Pausing cleanly for half a second before a transition sounds confident and polished.',
    accentColor: 'red',
  },
  {
    id: 'step_b2_2',
    cefrLevel: 'B2',
    stepOrder: 2,
    title: 'Shadow Native English Rhythm',
    actionTask: 'Play a Listening Studio track and speak half a second behind the voice.',
    practicalTip: 'Copy rising and falling stress on key nouns and verbs rather than rushing every syllable.',
    accentColor: 'emerald',
  },
  {
    id: 'step_c1_1',
    cefrLevel: 'C1',
    stepOrder: 1,
    title: 'Defend an Opinion Under Friendly Questions',
    actionTask: 'Enter Debate & Writing Studio, pick a topic, and state two evidence-backed points.',
    practicalTip: 'Acknowledge the other view politely ("That is a fair point, yet...") before giving yours.',
    accentColor: 'blue',
  },
  {
    id: 'step_c2_1',
    cefrLevel: 'C2',
    stepOrder: 1,
    title: 'Lead Live Discussions With Precision',
    actionTask: 'Host a 2-Person Invite session and guide your partner through a full real-world scenario.',
    practicalTip: 'Ask sharp follow-up questions and mirror natural idioms effortlessly at full speed.',
    accentColor: 'yellow',
  },
];

export const ACADEMIC_TOPICS: AcademicTopic[] = [
  {
    id: 'acad_research_writing',
    title: 'Clear Reports & Structured Writing',
    category: 'research_writing',
    proOnly: false,
    summary: 'Master clear main ideas, topic sentences, polite hedging phrases, and smooth transitions.',
    keyPhrases: [
      'The main goal of this report is to highlight...',
      'Recent results strongly indicate that...',
      'On the other hand, some people argue that...',
    ],
    sampleParagraph:
      'While digital tools make writing faster, every writer should double-check facts and structure ideas clearly so any reader can follow easily.',
  },
  {
    id: 'acad_presentations',
    title: 'Confident Meetings & Presentations',
    category: 'presentations',
    proOnly: true,
    summary: 'Signposting transitions, handling live questions calmly, and clear vocal pacing.',
    keyPhrases: [
      'Turning now to our next key point...',
      'That is a helpful question; let me clarify...',
    ],
    sampleParagraph:
      'Good afternoon, everyone. Today I will share three practical habits that improve everyday communication and teamwork.',
  },
  {
    id: 'acad_citations',
    title: 'Quoting Sources & Original Voice',
    category: 'citations',
    proOnly: true,
    summary: 'Give fair credit through paraphrasing and clear source attribution.',
    keyPhrases: [
      'As Hassan (2025) notes in his recent guide...',
      'According to the published report...',
    ],
    sampleParagraph:
      'Rather than copying full paragraphs word for word, share the core idea in your own clear voice and credit the original source.',
  },
  {
    id: 'acad_formal_comm',
    title: 'Professional Emails & Everyday Requests',
    category: 'formal_communication',
    proOnly: false,
    summary: 'Write respectful, concise emails for jobs, managers, clients, and services.',
    keyPhrases: [
      'I hope this message finds you well. I am writing to ask about...',
      'Thank you for your time and helpful support.',
    ],
    sampleParagraph:
      'Dear Manager Ahmed, thank you for reviewing my application. I would appreciate a brief call this week to discuss the next steps.',
  },
];

export interface DebateTopicPrompt {
  id: string;
  language: TargetLanguage;
  title: string;
  openingStatement: string;
  proOnly: boolean;
}

export const DEBATE_PROMPTS: DebateTopicPrompt[] = [
  {
    id: 'deb_en_ai_uni',
    language: 'english',
    title: 'Should workplaces and schools encourage AI writing tools?',
    openingStatement:
      'Supporters say AI boosts everyday productivity, while critics warn it can weaken independent thinking. Share two clear reasons for your view.',
    proOnly: false,
  },
  {
    id: 'deb_en_remote',
    language: 'english',
    title: 'Remote Learning & Work vs. In-Person Collaboration',
    openingStatement:
      'Does flexible online collaboration open more opportunities without losing quality? State your position and respond to one counter-argument.',
    proOnly: true,
  },
];

export const LISTENING_TRACKS: ListeningTrack[] = [
  {
    id: 'listen_en_a1',
    title: 'Morning Coffee & Daily Schedule (A1 to A2)',
    language: 'english',
    cefrLevel: 'A1',
    proOnly: false,
    durationLabel: '1 min · Clear American English',
    transcript:
      'Welcome to the Community Study Center. On the first floor, you can pick up daily reading cards. The quiet reading room is on the second floor, and partner speaking tables stay open until nine in the evening.',
    questions: [
      {
        id: 'lq_en_1',
        question: 'Where is the quiet reading room located?',
        options: ['On the ground floor', 'On the second floor', 'In the cafe', 'Outside the building'],
        correctIndex: 1,
      },
      {
        id: 'lq_en_2',
        question: 'Until what time do partner speaking tables stay open?',
        options: ['5:00 PM', '7:00 PM', '9:00 PM', 'Midnight'],
        correctIndex: 2,
      },
    ],
  },
  {
    id: 'listen_en_b2',
    title: 'Team Decisions & Clear Feedback (B2 to C1)',
    language: 'english',
    cefrLevel: 'B2',
    proOnly: true,
    durationLabel: '2 min · Professional English',
    transcript:
      'Before launching any new product feature, independent reviewers check usability, customer feedback, and reliability. If results are mixed, the team refines the design rather than rushing an early release.',
    questions: [
      {
        id: 'lq_en_b2_1',
        question: 'What happens if initial review results are mixed?',
        options: [
          'The product launches immediately',
          'The team refines the design before releasing',
          'Reviewers cancel the project',
          'Customers write the code themselves',
        ],
        correctIndex: 1,
      },
    ],
  },
];

export const EXAM_CATALOG: PlatformExamDefinition[] = [
  {
    id: 'exam_en_a1_mastery',
    title: 'English A1 Foundation Certification Exam',
    category: 'final_mastery',
    language: 'english',
    cefrLevel: 'A1',
    proOnly: false,
    durationMinutes: 12,
    passingScore: 70,
    questions: [
      {
        id: 'ex_en_a1_q1',
        question: 'Choose the correct sentence:',
        options: [
          'She practice English every morning at home.',
          'She practices English every morning at home.',
          'She practicing English every morning at home.',
          'She are practice English every morning at home.',
        ],
        correctIndex: 1,
      },
      {
        id: 'ex_en_a1_q2',
        question: 'Which word means "a daily plan of times and tasks"?',
        options: ['Schedule', 'Notebook', 'Neighbor', 'Message'],
        correctIndex: 0,
      },
      {
        id: 'ex_en_a1_q3',
        question: 'Complete the sentence: "Yesterday, my friend ____ me a clear message."',
        options: ['send', 'sent', 'sending', 'sends'],
        correctIndex: 1,
      },
      {
        id: 'ex_en_a1_q4',
        question: 'Select the polite way to ask someone to repeat a point:',
        options: [
          'Tell me now.',
          'Excuse me, could you repeat that point please?',
          'You speak too fast.',
          'Say it again fast.',
        ],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'exam_en_b2_weekly',
    title: 'English B2 Professional Fluency Exam',
    category: 'weekly',
    language: 'english',
    cefrLevel: 'B2',
    proOnly: true,
    durationMinutes: 18,
    passingScore: 70,
    questions: [
      {
        id: 'ex_en_b2_q1',
        question: 'Which sentence demonstrates polite professional hedging?',
        options: [
          'This proves beyond doubt that everyone fails without coaching.',
          'The results suggest that daily speaking practice may significantly improve confidence.',
          'Everyone knows coaching works always.',
          'Speakers obviously become fluent immediately.',
        ],
        correctIndex: 1,
      },
      {
        id: 'ex_en_b2_q2',
        question: 'Identify the correct inverted conditional structure:',
        options: [
          'Had the team reviewed the schedule, they would have finished on time.',
          'If the team had review the schedule, they finish on time.',
          'Were the team reviewed the schedule, they finished.',
          'Has the team reviewed, they would finished.',
        ],
        correctIndex: 0,
      },
      {
        id: 'ex_en_b2_q3',
        question: 'Choose the closest synonym for "corroborate":',
        options: ['Contradict', 'Confirm with evidence', 'Postpone', 'Omit'],
        correctIndex: 1,
      },
    ],
  },
];

export const DEFAULT_LANGUAGE_ROOMS: LanguageRoom[] = [
  {
    roomId: 'room_en_beginner_campus',
    title: 'Everyday English Introductions & Daily Talk',
    language: 'english',
    levelTier: 'beginner',
    proOnly: false,
    topic: 'Introduce yourself, chat about your daily routine, and ask friendly follow-up questions.',
    hostId: 'lingua_academy_host',
    hostName: 'LinguaMaster Community Host',
    scheduledFor: 'Open Daily · Live Voice & Text',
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
    topic: 'Job interviews, confident meetings, travel dialogue, and natural phrasing.',
    hostId: 'lingua_academy_host',
    hostName: 'Pro Speaking Studio',
    scheduledFor: 'Live Session · Pro Members',
    status: 'live',
    createdAtIso: '2026-01-01T09:00:00.000Z',
    updatedAtIso: '2026-01-01T09:00:00.000Z',
  },
];

export const DEFAULT_ANNOUNCEMENTS: PlatformAnnouncement[] = [
  {
    announcementId: 'ann_platform_launch',
    title: 'Live 2-Person Partner Talk & Interactive Roadmaps',
    body: 'Match 1-on-1 with a real speaking partner or invite a friend with a private code, and follow step-by-step A1 to C2 roadmap tips.',
    category: 'course',
    active: true,
    authorEmail: 'engshuaybabdirahman@gmail.com',
    createdAtIso: '2026-01-02T09:00:00.000Z',
  },
  {
    announcementId: 'ann_pro_billing',
    title: 'LinguaMaster Pro · $3.00/Month via Verified EVC Plus Vault',
    body: 'Upgrade in LinguaMaster Pro for $3.00/month with 3-step EVC Plus Security Vault protection, or reach WhatsApp Support at +252 610 999 089.',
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
    title: 'Weekly Writing Challenge: Share a Daily Habit (3 to 5 Sentences)',
    body: 'Post 3 to 5 clear English sentences describing a habit that helps you grow at work, home, or daily life.',
    likesCount: 14,
    hiddenByModerator: false,
    createdAtIso: '2026-01-02T08:00:00.000Z',
    updatedAtIso: '2026-01-02T08:00:00.000Z',
  },
];

export const WEEKLY_CHALLENGES = [
  {
    id: 'chal_vocab_20',
    title: 'Master 20 Useful Words',
    targetCount: 20,
    xpReward: 150,
    metric: 'vocab' as const,
  },
  {
    id: 'chal_lessons_2',
    title: 'Complete 2 Structured Lessons',
    targetCount: 2,
    xpReward: 200,
    metric: 'lessons' as const,
  },
  {
    id: 'chal_streak_5',
    title: 'Maintain a 5-Day Study Streak',
    targetCount: 5,
    xpReward: 120,
    metric: 'streak' as const,
  },
];
