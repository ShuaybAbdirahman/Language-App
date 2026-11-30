import React, { useState } from 'react';
import {
  Ban,
  Flag,
  Heart,
  MessageCircle,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { fetchRepliesForPost } from '../services/storageService';
import type {
  CommunityCategory,
  CommunityPost,
  CommunityReply,
  StudentProfile,
  TargetLanguage,
} from '../types/lingua';

interface CommunityViewProps {
  profile: StudentProfile;
  posts: CommunityPost[];
  isAuthenticated: boolean;
  onCreatePost: (post: CommunityPost) => void;
  onLikePost: (postId: string) => void;
  onCreateReply: (reply: CommunityReply) => void;
  onBlockUser: (targetUid: string) => void;
  onReportContent: (params: {
    targetType: 'post' | 'reply';
    targetId: string;
    targetUserId: string;
    reason: string;
  }) => void;
}

const CATEGORIES: { id: 'all' | CommunityCategory; label: string }[] = [
  { id: 'all', label: 'All Topics' },
  { id: 'english', label: 'English Discussions' },
  { id: 'arabic', label: 'Arabic Discussions' },
  { id: 'writing_challenge', label: 'Writing Challenges' },
  { id: 'vocab_competition', label: 'Vocab Challenges' },
  { id: 'qa', label: 'Learner Q&A' },
];

export const CommunityView: React.FC<CommunityViewProps> = ({
  profile,
  posts,
  isAuthenticated,
  onCreatePost,
  onLikePost,
  onCreateReply,
  onBlockUser,
  onReportContent,
}) => {
  const [filter, setFilter] = useState<'all' | CommunityCategory>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('english');
  const [language, setLanguage] = useState<TargetLanguage>(profile.targetLanguage);
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [repliesMap, setRepliesMap] = useState<Record<string, CommunityReply[]>>({});
  const [replyDraft, setReplyDraft] = useState('');

  const blockedSet = new Set(profile.blockedUserIds ?? []);
  const visiblePosts = posts.filter((p) => {
    if (p.hiddenByModerator || blockedSet.has(p.authorId)) return false;
    if (filter !== 'all' && p.category !== filter) return false;
    return true;
  });

  const handlePostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const nowIso = new Date().toISOString();
    const post: CommunityPost = {
      postId: `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: profile.uid,
      authorName: profile.fullName,
      authorLevel: language === 'arabic' ? profile.arabicLevel : profile.englishLevel,
      category: category === 'announcement' ? 'qa' : category,
      language,
      title: title.trim().slice(0, 160),
      body: body.trim().slice(0, 3000),
      likesCount: 0,
      hiddenByModerator: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    onCreatePost(post);
    setTitle('');
    setBody('');
  };

  const handleToggleReplies = async (postId: string) => {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
      return;
    }
    setExpandedPostId(postId);
    if (isAuthenticated && !repliesMap[postId]) {
      try {
        const fetched = await fetchRepliesForPost(postId);
        setRepliesMap((prev) => ({ ...prev, [postId]: fetched }));
      } catch {
        // fallback empty
      }
    }
  };

  const handleSubmitReply = (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!replyDraft.trim()) return;
    const reply: CommunityReply = {
      replyId: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      postId,
      authorId: profile.uid,
      authorName: profile.fullName,
      body: replyDraft.trim().slice(0, 1500),
      hiddenByModerator: false,
      createdAtIso: new Date().toISOString(),
    };
    setRepliesMap((prev) => ({ ...prev, [postId]: [...(prev[postId] ?? []), reply] }));
    onCreateReply(reply);
    setReplyDraft('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
          Learner Community &amp; Practice Forums
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Discuss English &amp; Arabic grammar, join weekly writing challenges, and share study tips for everyday life, work, and travel.
        </p>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold border transition-all whitespace-nowrap shrink-0 ${
              filter === c.id
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-blue-500 shadow-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* New Post Composer */}
      <form
        onSubmit={handlePostSubmit}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Start a Discussion or Submit a Challenge Entry
          </h3>
          {!isAuthenticated && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
              Saved locally until signed in with Google
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CommunityCategory)}
            className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold"
          >
            <option value="english">English Discussion</option>
            <option value="arabic">Arabic Discussion</option>
            <option value="writing_challenge">Daily Writing Challenge</option>
            <option value="vocab_competition">Vocabulary Challenge</option>
            <option value="qa">Learner Q&amp;A</option>
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as TargetLanguage)}
            className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold"
          >
            <option value="english">English Post</option>
            <option value="arabic">Arabic Post</option>
          </select>
        </div>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          dir={language === 'arabic' ? 'rtl' : 'ltr'}
          placeholder={language === 'arabic' ? 'عنوان المشاركة...' : 'Post headline or question...'}
          className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3.5 text-sm"
        />
        <textarea
          rows={3}
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          dir={language === 'arabic' ? 'rtl' : 'ltr'}
          placeholder={
            language === 'arabic'
              ? 'اكتب مشاركتك أو جملتك للتدريب...'
              : 'Write your paragraph, question, or vocabulary example...'
          }
          className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 p-3.5 text-sm"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            <span>Publish Post</span>
          </button>
        </div>
      </form>

      {/* Forum Feed */}
      <div className="space-y-4">
        {visiblePosts.map((post) => {
          const replies = (repliesMap[post.postId] ?? []).filter(
            (r) => !r.hiddenByModerator && !blockedSet.has(r.authorId)
          );
          const isOwn = post.authorId === profile.uid;
          return (
            <article
              key={post.postId}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    {post.category.replace('_', ' ')} · {post.language}
                  </div>
                  <h3
                    dir={post.language === 'arabic' ? 'rtl' : 'ltr'}
                    className="mt-1 text-base font-extrabold text-slate-900 dark:text-white"
                  >
                    {post.title}
                  </h3>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {post.authorName} · CEFR {post.authorLevel} ·{' '}
                    {new Date(post.createdAtIso).toLocaleDateString()}
                  </div>
                </div>
                {!isOwn && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onReportContent({
                          targetType: 'post',
                          targetId: post.postId,
                          targetUserId: post.authorId,
                          reason: 'Community post flagged by student for moderator review.',
                        })
                      }
                      aria-label="Report post"
                      className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-amber-500/10 text-slate-400 hover:text-amber-500 flex items-center justify-center"
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(post.authorId)}
                      aria-label="Block author"
                      className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-red-500/10 text-slate-400 hover:text-red-500 flex items-center justify-center"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <p
                dir={post.language === 'arabic' ? 'rtl' : 'ltr'}
                className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
              >
                {post.body}
              </p>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-4 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => onLikePost(post.postId)}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 text-slate-700 dark:text-slate-200 hover:text-rose-500 flex items-center gap-1.5"
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span className="font-mono-nums">{post.likesCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleReplies(post.postId)}
                  className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {expandedPostId === post.postId ? 'Hide Replies' : `Replies (${replies.length})`}
                  </span>
                </button>
              </div>

              {expandedPostId === post.postId && (
                <div className="pt-3 space-y-3">
                  {replies.map((r) => (
                    <div
                      key={r.replyId}
                      className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{r.authorName}</span>
                        {r.authorId !== profile.uid && (
                          <button
                            type="button"
                            onClick={() =>
                              onReportContent({
                                targetType: 'reply',
                                targetId: r.replyId,
                                targetUserId: r.authorId,
                                reason: 'Reply flagged by student.',
                              })
                            }
                            className="text-slate-400 hover:text-amber-500"
                          >
                            Report
                          </button>
                        )}
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">{r.body}</p>
                    </div>
                  ))}
                  <form onSubmit={(e) => handleSubmitReply(e, post.postId)} className="flex gap-2">
                    <input
                      type="text"
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Write a helpful reply..."
                      className="flex-1 min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-3 text-xs"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-xl bg-blue-600 text-white text-xs font-bold"
                    >
                      Reply
                    </button>
                  </form>
                </div>
              )}
            </article>
          );
        })}

        {visiblePosts.length === 0 && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-sm text-slate-500 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            <span>No discussions match your current filter.</span>
          </div>
        )}
      </div>
    </div>
  );
};
