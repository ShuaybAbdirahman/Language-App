import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Copy,
  Crown,
  Flag,
  KeyRound,
  Lock,
  Mic,
  MicOff,
  Plus,
  Radio,
  Search,
  Send,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import { speakText, startVoiceCapture, type SpeechCaptureController } from '../services/audioService';
import { RoomSocketClient, type RoomParticipant } from '../services/roomSocketService';
import type { LanguageRoom, RoomChatMessage, StudentProfile } from '../types/lingua';

interface LanguageRoomsViewProps {
  profile: StudentProfile;
  rooms: LanguageRoom[];
  onCreateRoom: (room: LanguageRoom) => void;
  onBlockUser: (targetUid: string) => void;
  onReportContent: (params: {
    targetType: 'room_message' | 'user';
    targetId: string;
    targetUserId: string;
    reason: string;
  }) => void;
  onOpenUpgrade: () => void;
}

const DUO_TOPICS = [
  'Everyday Talk & Morning Routine',
  'Job Interview & Career Questions',
  'Travel, Hotels & Ordering Food',
  'Friendly Debate & Clear Opinions',
  'Free Conversation Practice',
];

export const LanguageRoomsView: React.FC<LanguageRoomsViewProps> = ({
  profile,
  rooms,
  onCreateRoom,
  onBlockUser,
  onReportContent,
  onOpenUpgrade,
}) => {
  const [levelFilter, setLevelFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [activeRoom, setActiveRoom] = useState<LanguageRoom | null>(null);
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [maxSeats, setMaxSeats] = useState<number | null>(null);
  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [typingPartner, setTypingPartner] = useState<string | null>(null);

  // 2-Person Matchmaking & Private Invite states
  const [duoTopic, setDuoTopic] = useState(DUO_TOPICS[0]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [searchingPartner, setSearchingPartner] = useState(false);
  const [duoBannerError, setDuoBannerError] = useState('');

  const [draft, setDraft] = useState('');
  const [socketError, setSocketError] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);

  // Schedule / Host Room state
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newTier, setNewTier] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [newSchedule, setNewSchedule] = useState('Live Now');

  const clientRef = useRef<RoomSocketClient | null>(null);
  const voiceRef = useRef<SpeechCaptureController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPro = profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active';
  const blockedSet = new Set(profile.blockedUserIds ?? []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      clientRef.current?.disconnect();
      voiceRef.current?.stop();
    };
  }, []);

  const createSocketClient = (): RoomSocketClient => {
    clientRef.current?.disconnect();
    const client = new RoomSocketClient({
      onStatusChange: setSocketStatus,
      onHistory: (hist) => setMessages(hist),
      onMessage: (msg) =>
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg])),
      onPresence: (list, _count, meta) => {
        setParticipants(list);
        if (meta?.maxSeats !== undefined) setMaxSeats(meta.maxSeats);
        if (meta?.inviteCode) setInviteCode(meta.inviteCode);
      },
      onDuoWaiting: () => {
        setSearchingPartner(true);
        setDuoBannerError('');
      },
      onDuoMatched: (info) => {
        const now = new Date().toISOString();
        setSearchingPartner(false);
        setMaxSeats(2);
        setInviteCode(null);
        setActiveRoom({
          roomId: info.roomId,
          title: `1-on-1 Live Partner: ${info.partnerName}`,
          language: 'english',
          levelTier: 'beginner',
          proOnly: false,
          topic: info.topic,
          hostId: profile.uid,
          hostName: `${profile.fullName} & ${info.partnerName}`,
          scheduledFor: 'Live 2-Person Session',
          status: 'live',
          maxSeats: 2,
          createdAtIso: now,
          updatedAtIso: now,
        });
      },
      onDuoCreated: (info) => {
        const now = new Date().toISOString();
        setSearchingPartner(false);
        setMaxSeats(2);
        setInviteCode(info.inviteCode);
        setActiveRoom({
          roomId: info.roomId,
          title: 'Private 2-Person Conversation',
          language: 'english',
          levelTier: 'beginner',
          proOnly: false,
          topic: info.topic,
          hostId: profile.uid,
          hostName: profile.fullName,
          scheduledFor: `Code: ${info.inviteCode}`,
          status: 'live',
          maxSeats: 2,
          createdAtIso: now,
          updatedAtIso: now,
        });
      },
      onDuoJoined: (info) => {
        const now = new Date().toISOString();
        setSearchingPartner(false);
        setMaxSeats(2);
        setInviteCode(info.inviteCode);
        setActiveRoom({
          roomId: info.roomId,
          title: 'Private 2-Person Conversation',
          language: 'english',
          levelTier: 'beginner',
          proOnly: false,
          topic: info.topic,
          hostId: profile.uid,
          hostName: '2-Person Practice',
          scheduledFor: `Code: ${info.inviteCode}`,
          status: 'live',
          maxSeats: 2,
          createdAtIso: now,
          updatedAtIso: now,
        });
      },
      onRoomFull: (errText) => {
        setSearchingPartner(false);
        setDuoBannerError(errText);
        setSocketError(errText);
        setActiveRoom(null);
      },
      onTyping: (info) => {
        if (info.userId === profile.uid) return;
        setTypingPartner(info.isTyping ? info.userName : null);
      },
      onError: (errText) => {
        setSearchingPartner(false);
        setDuoBannerError(errText);
        setSocketError(errText);
      },
    });
    clientRef.current = client;
    return client;
  };

  const joinRoom = (room: LanguageRoom) => {
    if (room.proOnly && !isPro) {
      onOpenUpgrade();
      return;
    }
    setDuoBannerError('');
    setSocketError('');
    setMessages([]);
    setParticipants([]);
    setMaxSeats(room.maxSeats ?? null);
    setInviteCode(null);
    setTypingPartner(null);
    setActiveRoom(room);

    const client = createSocketClient();
    client.connect(room.roomId, profile.uid, profile.fullName, profile.englishLevel);
  };

  const handleFindPartner = () => {
    setDuoBannerError('');
    setSocketError('');
    setMessages([]);
    setParticipants([]);
    setSearchingPartner(true);
    const client = createSocketClient();
    client.findDuoPartner(profile.uid, profile.fullName, profile.englishLevel, duoTopic);
  };

  const handleCancelFind = () => {
    clientRef.current?.cancelFindDuo();
    clientRef.current?.disconnect();
    setSearchingPartner(false);
  };

  const handleCreatePrivateDuo = () => {
    setDuoBannerError('');
    setSocketError('');
    setMessages([]);
    setParticipants([]);
    const client = createSocketClient();
    client.createDuoRoom(profile.uid, profile.fullName, profile.englishLevel, duoTopic);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setDuoBannerError('Enter a friend invite code (for example LM-7K2P).');
      return;
    }
    setDuoBannerError('');
    setSocketError('');
    setMessages([]);
    setParticipants([]);
    const client = createSocketClient();
    client.joinDuoByCode(cleanCode, profile.uid, profile.fullName, profile.englishLevel);
  };

  const handleCopyInviteCode = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const leaveRoom = () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    clientRef.current?.sendTyping(false);
    clientRef.current?.disconnect();
    setActiveRoom(null);
    setInviteCode(null);
    setMaxSeats(null);
    setTypingPartner(null);
    setSocketStatus('disconnected');
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    clientRef.current?.sendTyping(val.trim().length > 0);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      clientRef.current?.sendTyping(false);
    }, 1800);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    clientRef.current?.sendTyping(false);
    clientRef.current?.sendMessage(draft, false);
    setDraft('');
  };

  const handleVoiceSpeak = () => {
    if (!activeRoom) return;
    if (listeningVoice) {
      voiceRef.current?.stop();
      setListeningVoice(false);
      return;
    }
    setListeningVoice(true);
    voiceRef.current = startVoiceCapture(
      'english',
      (transcript) => {
        clientRef.current?.sendMessage(transcript, true);
      },
      (err) => setSocketError(err),
      () => setListeningVoice(false)
    );
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newTopic.trim()) return;
    const nowIso = new Date().toISOString();
    const room: LanguageRoom = {
      roomId: `room_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: newTitle.trim().slice(0, 120),
      language: 'english',
      levelTier: newTier,
      proOnly: false,
      topic: newTopic.trim().slice(0, 240),
      hostId: profile.uid,
      hostName: profile.fullName,
      scheduledFor: newSchedule.trim() || 'Live Session',
      status: 'live',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    onCreateRoom(room);
    setShowCreate(false);
    setNewTitle('');
    setNewTopic('');
    joinRoom(room);
  };

  const visibleRooms = rooms.filter((r) => {
    if (levelFilter !== 'all' && r.levelTier !== levelFilter) return false;
    return true;
  });

  if (activeRoom) {
    const visibleMessages = messages.filter((m) => !blockedSet.has(m.senderId));
    const isDuo = maxSeats === 2 || Boolean(inviteCode);

    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-blue-500/25 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
              <Radio className="w-4 h-4" />
              <span>
                {socketStatus === 'connected'
                  ? isDuo
                    ? `Live 2-Person Room · ${participants.length} / 2 Connected`
                    : `Live WebSocket Connected · ${participants.length} online`
                  : socketStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Disconnected'}
              </span>
              {inviteCode && (
                <button
                  type="button"
                  onClick={handleCopyInviteCode}
                  className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono-nums text-xs font-extrabold"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedCode ? `Copied ${inviteCode}!` : `Invite Code: ${inviteCode}`}</span>
                </button>
              )}
            </div>
            <h2 className="mt-1 font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {activeRoom.title}
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{activeRoom.topic}</p>
          </div>
          <button
            type="button"
            onClick={leaveRoom}
            className="min-h-[44px] px-4 rounded-xl border-2 border-red-400/50 bg-red-500/10 hover:bg-red-500/20 text-xs font-extrabold text-red-600 dark:text-red-400"
          >
            Leave Conversation
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Active Room Stream */}
          <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col h-[500px]">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {visibleMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 px-6">
                  <Users className="w-9 h-9 mb-2 text-blue-500" />
                  <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    {isDuo && participants.length < 2
                      ? inviteCode
                        ? `Share code ${inviteCode} with a friend so they can join seat 2 of 2.`
                        : 'Waiting for your live partner to send the first greeting...'
                      : 'Both seats connected. Say hello to start speaking live!'}
                  </p>
                  <p className="mt-1 text-xs font-medium">
                    Real human-to-human messages and voice transcripts appear instantly here.
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg) => {
                  const isMe = msg.senderId === profile.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl p-4 border-2 ${
                        isMe
                          ? 'bg-blue-600/10 border-blue-500/40 ml-6'
                          : 'bg-amber-50/70 dark:bg-slate-950 border-amber-400/35 dark:border-slate-800 mr-6'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-extrabold text-slate-900 dark:text-white">
                          {msg.senderName} ({msg.senderLevel})
                          {msg.isVoiceTranscript ? ' · Voice' : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakText(msg.text, 'english')}
                            aria-label="Listen to room message"
                            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          {!isMe && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onReportContent({
                                    targetType: 'room_message',
                                    targetId: msg.id,
                                    targetUserId: msg.senderId,
                                    reason: 'Inappropriate room message reported.',
                                  })
                                }
                                aria-label="Report message"
                                className="p-1.5 rounded-lg hover:bg-amber-500/15 text-slate-400 hover:text-amber-500"
                              >
                                <Flag className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onBlockUser(msg.senderId)}
                                aria-label="Block user"
                                className="p-1.5 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-500"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-slate-800 dark:text-slate-100">
                        {msg.text}
                      </p>
                    </div>
                  );
                })
              )}
              {typingPartner && (
                <div className="text-xs font-bold text-blue-600 dark:text-amber-400 px-1">
                  {typingPartner} is typing...
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {socketError && (
              <div className="mx-5 mb-2 rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-300">
                {socketError}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={handleVoiceSpeak}
                aria-label={listeningVoice ? 'Stop voice note' : 'Speak into room'}
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border-2 ${
                  listeningVoice
                    ? 'bg-red-600 text-white border-red-500'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {listeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder="Type your English reply live..."
                className="flex-1 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-medium text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>

          {/* Participants & Safety Column */}
          <aside className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              <span>
                {isDuo
                  ? `2-Person Seats (${participants.length} / 2)`
                  : `Active Participants (${participants.length})`}
              </span>
            </h3>
            <ul className="space-y-2">
              {participants.map((p, idx) => (
                <li
                  key={`${p.userId}_${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs border border-slate-200/70 dark:border-slate-800"
                >
                  <div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{p.userName}</div>
                    <div className="text-slate-500 dark:text-slate-400 font-semibold">CEFR {p.userLevel}</div>
                  </div>
                  {p.userId !== profile.uid && (
                    <button
                      type="button"
                      onClick={() => onBlockUser(p.userId)}
                      className="text-[11px] font-bold text-slate-400 hover:text-red-500"
                    >
                      Block
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
              100% real human conversation over live WebSockets. Use Flag or Block anytime to stay safe.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Real Conversation Between Two People Hero Hub */}
      <section className="rounded-3xl border-2 border-blue-500/35 bg-gradient-to-br from-blue-700 via-sky-600 to-indigo-700 p-6 sm:p-7 text-white shadow-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
              <Users className="w-4 h-4" />
              <span>Real Conversation Between Two People · Zero Bots</span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-white">
              Talk 1-on-1 With a Live English Partner
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-blue-50/95">
              Match instantly with another real person online or create a private 2-seat invite code to practice with a friend.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="whitespace-nowrap shrink-0 min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            <span>Host Group Room</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end bg-slate-950/35 backdrop-blur-sm border border-white/20 rounded-2xl p-4 sm:p-5">
          <div className="lg:col-span-5">
            <label htmlFor="duo-topic-select" className="block text-xs font-extrabold uppercase tracking-wider text-amber-300 mb-1.5">
              1. Pick Conversation Topic
            </label>
            <select
              id="duo-topic-select"
              value={duoTopic}
              onChange={(e) => setDuoTopic(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white text-slate-900 px-3.5 text-xs sm:text-sm font-bold"
            >
              {DUO_TOPICS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-center gap-2.5">
            {searchingPartner ? (
              <button
                type="button"
                onClick={handleCancelFind}
                className="whitespace-nowrap shrink-0 min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-md"
              >
                <Search className="w-4 h-4 animate-spin" />
                <span>Waiting for Partner... (Cancel)</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFindPartner}
                className="whitespace-nowrap shrink-0 min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 shadow-md"
              >
                <Radio className="w-4 h-4" />
                <span>Find Live Partner (1-on-1)</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCreatePrivateDuo}
              className="whitespace-nowrap shrink-0 min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 shadow-md"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create 2-Person Code</span>
            </button>
          </div>
        </div>

        {/* Join Friend By Invite Code */}
        <form onSubmit={handleJoinByCode} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter friend code (e.g. LM-7K2P)"
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-mono-nums font-extrabold uppercase"
            />
          </div>
          <button
            type="submit"
            className="whitespace-nowrap shrink-0 min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold shadow-md"
          >
            Join Friend Conversation
          </button>
        </form>

        {duoBannerError && (
          <div role="alert" className="rounded-xl bg-red-950/80 border border-red-400/50 px-4 py-2.5 text-xs font-bold text-red-200">
            {duoBannerError}
          </div>
        )}
      </section>

      {showCreate && (
        <form
          onSubmit={handleCreateRoom}
          className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-blue-400/35 p-6 space-y-4 shadow-sm"
        >
          <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            Open an English Practice Room
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Room title (e.g., Afternoon English Speaking Circle)"
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-semibold"
            />
            <input
              type="text"
              required
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Discussion topic"
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-semibold"
            />
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-bold"
            >
              <option value="beginner">Beginner (A1 to A2)</option>
              <option value="intermediate">Intermediate (B1 to B2)</option>
              <option value="advanced">Advanced (C1 to C2)</option>
            </select>
            <input
              type="text"
              value={newSchedule}
              onChange={(e) => setNewSchedule(e.target.value)}
              placeholder="Schedule (e.g., Live Now or Fri 18:00 UTC)"
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-semibold"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-extrabold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-white text-xs font-extrabold"
            >
              Launch Live Room
            </button>
          </div>
        </form>
      )}

      {/* Community English Rooms Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
          Open Community Speaking Rooms
        </h3>
        <div className="flex flex-wrap gap-2">
          {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setLevelFilter(tier)}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-extrabold border-2 capitalize transition ${
                levelFilter === tier
                  ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
      </div>

      {/* Rooms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleRooms.map((room) => {
          const locked = room.proOnly && !isPro;
          return (
            <article
              key={room.roomId}
              className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    English · {room.levelTier}
                  </span>
                  {room.proOnly ? (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Crown className="w-3.5 h-3.5" />
                      <span>PRO ROOM</span>
                    </span>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">OPEN FREE</span>
                  )}
                </div>
                <h4 className="mt-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {room.title}
                </h4>
                <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                  {room.topic}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <div className="font-bold text-slate-700 dark:text-slate-200">{room.hostName}</div>
                  <div className="font-medium">{room.scheduledFor}</div>
                </div>
                <button
                  type="button"
                  onClick={() => joinRoom(room)}
                  className={`whitespace-nowrap shrink-0 min-h-[44px] px-4 rounded-xl text-xs font-extrabold flex items-center gap-2 ${
                    locked
                      ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      : 'bg-blue-600 hover:bg-blue-500 text-white'
                  }`}
                >
                  {locked ? <Lock className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
                  <span>{locked ? 'Unlock with Pro' : 'Join Live Room'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
