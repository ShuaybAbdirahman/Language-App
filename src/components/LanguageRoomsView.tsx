import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Crown,
  Flag,
  Lock,
  Mic,
  MicOff,
  Plus,
  Radio,
  Send,
  Users,
  Volume2,
} from 'lucide-react';
import { speakText, startVoiceCapture, type SpeechCaptureController } from '../services/audioService';
import { RoomSocketClient, type RoomParticipant } from '../services/roomSocketService';
import type { LanguageRoom, RoomChatMessage, StudentProfile, TargetLanguage } from '../types/lingua';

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

export const LanguageRoomsView: React.FC<LanguageRoomsViewProps> = ({
  profile,
  rooms,
  onCreateRoom,
  onBlockUser,
  onReportContent,
  onOpenUpgrade,
}) => {
  const [langFilter, setLangFilter] = useState<'all' | TargetLanguage>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [activeRoom, setActiveRoom] = useState<LanguageRoom | null>(null);
  const [socketStatus, setSocketStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [draft, setDraft] = useState('');
  const [socketError, setSocketError] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);

  // Schedule / Create Room state
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newLang, setNewLang] = useState<TargetLanguage>(profile.targetLanguage);
  const [newTier, setNewTier] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [newSchedule, setNewSchedule] = useState('Live Now');

  const clientRef = useRef<RoomSocketClient | null>(null);
  const voiceRef = useRef<SpeechCaptureController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isPro = profile.subscriptionTier === 'pro' && profile.subscriptionStatus === 'active';
  const blockedSet = new Set(profile.blockedUserIds ?? []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
      voiceRef.current?.stop();
    };
  }, []);

  const joinRoom = (room: LanguageRoom) => {
    if (room.proOnly && !isPro) {
      onOpenUpgrade();
      return;
    }
    setSocketError('');
    setMessages([]);
    setParticipants([]);
    setActiveRoom(room);

    clientRef.current?.disconnect();
    const client = new RoomSocketClient({
      onStatusChange: setSocketStatus,
      onHistory: (hist) => setMessages(hist),
      onMessage: (msg) =>
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg])),
      onPresence: (list) => setParticipants(list),
      onError: setSocketError,
    });
    clientRef.current = client;
    const myLevel = room.language === 'arabic' ? profile.arabicLevel : profile.englishLevel;
    client.connect(room.roomId, profile.uid, profile.fullName, myLevel);
  };

  const leaveRoom = () => {
    clientRef.current?.disconnect();
    setActiveRoom(null);
    setSocketStatus('disconnected');
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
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
      activeRoom.language,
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
      language: newLang,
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
    if (langFilter !== 'all' && r.language !== langFilter) return false;
    if (levelFilter !== 'all' && r.levelTier !== levelFilter) return false;
    return true;
  });

  if (activeRoom) {
    const visibleMessages = messages.filter((m) => !blockedSet.has(m.senderId));
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
              <Radio className="w-4 h-4" />
              <span>
                {socketStatus === 'connected'
                  ? `Live WebSocket Connected · ${participants.length} online`
                  : socketStatus === 'connecting'
                  ? 'Connecting to Language Room...'
                  : 'Disconnected'}
              </span>
            </div>
            <h2
              dir={activeRoom.language === 'arabic' ? 'rtl' : 'ltr'}
              className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white"
            >
              {activeRoom.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{activeRoom.topic}</p>
          </div>
          <button
            type="button"
            onClick={leaveRoom}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Leave Room
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Active Room Stream */}
          <div className="lg:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col h-[500px]">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {visibleMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 px-6">
                  <Users className="w-8 h-8 mb-2 text-blue-500" />
                  <p className="text-sm font-semibold">
                    You are live in this {activeRoom.language === 'arabic' ? 'Arabic' : 'English'} room.
                  </p>
                  <p className="mt-1 text-xs">
                    Say hello via text or microphone. Every connected participant sees messages in real time.
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg) => {
                  const isMe = msg.senderId === profile.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl p-4 border ${
                        isMe
                          ? 'bg-blue-600/10 border-blue-500/30 ml-6'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 mr-6'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {msg.senderName} ({msg.senderLevel})
                          {msg.isVoiceTranscript ? ' · Voice' : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => speakText(msg.text, activeRoom.language)}
                            aria-label="Listen to room message"
                            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500"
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
                                    reason: 'Inappropriate room message reported by student.',
                                  })
                                }
                                aria-label="Report message"
                                className="p-1.5 rounded-lg hover:bg-amber-500/10 text-slate-400 hover:text-amber-500"
                              >
                                <Flag className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onBlockUser(msg.senderId)}
                                aria-label="Block user"
                                className="p-1.5 rounded-lg hover:bg-red-500/10 text-slate-400 hover:text-red-500"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <p
                        dir={activeRoom.language === 'arabic' ? 'rtl' : 'ltr'}
                        className="mt-1.5 text-sm text-slate-800 dark:text-slate-100"
                      >
                        {msg.text}
                      </p>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {socketError && (
              <div className="mx-5 mb-2 rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-600 dark:text-red-300">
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
                className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center border ${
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
                onChange={(e) => setDraft(e.target.value)}
                dir={activeRoom.language === 'arabic' ? 'rtl' : 'ltr'}
                placeholder={
                  activeRoom.language === 'arabic'
                    ? 'اكتب رسالتك هنا...'
                    : 'Type a live message in this room...'
                }
                className="flex-1 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!draft.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </div>

          {/* Participants & Safety Column */}
          <aside className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              <span>Active Participants ({participants.length})</span>
            </h3>
            <ul className="space-y-2">
              {participants.map((p, idx) => (
                <li
                  key={`${p.userId}_${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{p.userName}</div>
                    <div className="text-slate-500 dark:text-slate-400">CEFR {p.userLevel}</div>
                  </div>
                  {p.userId !== profile.uid && (
                    <button
                      type="button"
                      onClick={() => onBlockUser(p.userId)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-red-500"
                    >
                      Block
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
              All participants are real learners connected via LinguaMaster WebSockets. Use the Flag or Block icons on any message if someone violates community rules.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Live Language Conversation Rooms
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Practice English &amp; Arabic speaking live with fellow students across beginner, intermediate, and advanced sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>Host / Schedule Room</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateRoom}
          className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Open a New Language Room</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Room title (e.g., Afternoon English Speaking Circle)"
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
            />
            <input
              type="text"
              required
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Discussion topic"
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
            />
            <select
              value={newLang}
              onChange={(e) => setNewLang(e.target.value as TargetLanguage)}
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
            >
              <option value="english">English Room</option>
              <option value="arabic">Arabic Room</option>
            </select>
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
              className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
            >
              <option value="beginner">Beginner (A1–A2)</option>
              <option value="intermediate">Intermediate (B1–B2)</option>
              <option value="advanced">Advanced (C1–C2)</option>
            </select>
            <input
              type="text"
              value={newSchedule}
              onChange={(e) => setNewSchedule(e.target.value)}
              placeholder="Schedule (e.g., Live Now or Fri 18:00 UTC)"
              className="sm:col-span-2 min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 rounded-xl bg-blue-600 text-white text-xs font-bold"
            >
              Launch Live Room
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'english', 'arabic'] as const).map((lang) => (
          <button
            key={lang}
            type="button"
            onClick={() => setLangFilter(lang)}
            className={`min-h-[40px] px-4 rounded-full text-xs font-bold border ${
              langFilter === lang
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {lang === 'all' ? 'All Languages' : lang === 'english' ? 'English Rooms' : 'Arabic Rooms'}
          </button>
        ))}
        {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((tier) => (
          <button
            key={tier}
            type="button"
            onClick={() => setLevelFilter(tier)}
            className={`min-h-[40px] px-4 rounded-full text-xs font-bold border capitalize ${
              levelFilter === tier
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {tier}
          </button>
        ))}
      </div>

      {/* Rooms Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visibleRooms.map((room) => {
          const locked = room.proOnly && !isPro;
          return (
            <article
              key={room.roomId}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    {room.language} · {room.levelTier}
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
                <h3
                  dir={room.language === 'arabic' ? 'rtl' : 'ltr'}
                  className="mt-2 text-base font-extrabold text-slate-900 dark:text-white"
                >
                  {room.title}
                </h3>
                <p
                  dir={room.language === 'arabic' ? 'rtl' : 'ltr'}
                  className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                >
                  {room.topic}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">{room.hostName}</div>
                  <div>{room.scheduledFor}</div>
                </div>
                <button
                  type="button"
                  onClick={() => joinRoom(room)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    locked
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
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
