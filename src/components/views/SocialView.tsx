import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Compass,
  Film,
  Hash,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  formatVideoDuration,
  MAX_POST_IMAGES,
  readVideoDuration,
  validateVideoFile,
} from '../../lib/mediaUpload';
import type { ToastTone } from '../common/ToastStack';
import type {
  AppRoute,
  DepartmentId,
  HangoutRoom,
  PersonProfile,
  SocialCommunity,
  SocialPost,
  SpaceCheckIn,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { PostSlideshow } from '../common/PostSlideshow';
import {
  SOCIAL_PHOTO_FRAME_LABEL,
  SOCIAL_VIDEO_FRAME_LABEL,
  SocialPhotoFrame,
  SocialVideoFrame,
} from '../common/SocialMediaFrame';
import { SafeImage } from '../common/SafeImage';
import { SpaceCheckIns, type CreateCheckInInput } from './SpaceCheckIns';

interface SocialViewProps {
  user: UserProfile;
  firebaseUid?: string | null;
  posts: SocialPost[];
  communities: SocialCommunity[];
  people: PersonProfile[];
  onCreatePost: (
    topic: string,
    content: string,
    media?: {
      imageFiles?: File[];
      videoFile?: File;
      videoDuration?: number;
      onProgress?: (pct: number, stage?: string) => void;
    }
  ) => Promise<{ ok: boolean; error?: string }> | void;
  postMediaById?: Record<string, string[]>;
  loadingMediaById?: Record<string, boolean>;
  onUpdatePost?: (
    postId: string,
    updates: { topic: string; content: string; image?: string; imageCaption?: string }
  ) => void;
  onDeletePost?: (postId: string) => void;
  onToggleLike: (postId: string) => void;
  onToggleSave: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onUpdateComment?: (postId: string, commentId: string, text: string) => void;
  onDeleteComment?: (postId: string, commentId: string) => void;
  onLoadComments?: (postId: string) => void;
  onToggleCommunity: (communityId: string) => void;
  onToggleConnect: (personId: string) => void;
  onStartMessage: (personId: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
  highlightedPostId?: string | null;
  onClearHighlightedPost?: () => void;
  onNotify?: (tone: ToastTone, message: string) => void;
  checkIns?: SpaceCheckIn[];
  rooms?: HangoutRoom[];
  onCreateCheckIn?: (input: CreateCheckInInput) => Promise<boolean> | void;
  onDeleteCheckIn?: (checkInId: string) => void;
  onToggleCheckInReaction?: (checkInId: string) => void;
  onOpenRoom?: (roomId: string) => void;
  onNavigate?: (route: AppRoute) => void;
  onStartSpaceMessage?: (personId: string, department: DepartmentId) => void;
}

const TOPICS = ['All', 'Neighborhood', 'Spaces', 'Reading & Life', 'Everyday', 'Photography'];

export const SocialView: React.FC<SocialViewProps> = ({
  user,
  firebaseUid = null,
  posts,
  communities,
  people,
  onCreatePost,
  postMediaById = {},
  loadingMediaById = {},
  onUpdatePost,
  onDeletePost,
  onToggleLike,
  onToggleSave,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onLoadComments,
  onToggleCommunity,
  onToggleConnect,
  onStartMessage,
  onOpenMemberProfile,
  highlightedPostId = null,
  onClearHighlightedPost,
  onNotify,
  checkIns = [],
  rooms = [],
  onCreateCheckIn,
  onDeleteCheckIn,
  onToggleCheckInReaction,
  onOpenRoom,
  onNavigate,
  onStartSpaceMessage,
}) => {
  const [composerText, setComposerText] = useState('');
  const [composerTopic, setComposerTopic] = useState('Everyday');
  const [selectedImages, setSelectedImages] = useState<{ file: File; previewUrl: string }[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedVideo, setSelectedVideo] = useState<{
    file: File;
    previewUrl: string;
    duration: number;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ pct: number; stage: string } | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const selectedImagesRef = useRef<{ file: File; previewUrl: string }[]>([]);
  const selectedVideoRef = useRef<{ file: File; previewUrl: string; duration: number } | null>(null);
  selectedImagesRef.current = selectedImages;
  selectedVideoRef.current = selectedVideo;
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostText, setEditPostText] = useState('');
  const [editingComment, setEditingComment] = useState<{ postId: string; commentId: string } | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      selectedImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      if (selectedVideoRef.current) URL.revokeObjectURL(selectedVideoRef.current.previewUrl);
    };
  }, []);

  useEffect(() => {
    if (!highlightedPostId) return;
    setSelectedTopic('All');
    setOpenComments((prev) => ({ ...prev, [highlightedPostId]: true }));
    onLoadComments?.(highlightedPostId);
    const scrollTimer = window.setTimeout(() => {
      document.getElementById(`post-${highlightedPostId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const clearTimer = window.setTimeout(() => {
      onClearHighlightedPost?.();
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightedPostId, onLoadComments, onClearHighlightedPost]);

  const copyShareLink = async (postId?: string) => {
    if (typeof window === 'undefined') return;
    const url = postId
      ? `${window.location.origin}/social?post=${encodeURIComponent(postId)}`
      : `${window.location.origin}/social`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(postId || 'feed');
      onNotify?.('success', postId ? 'Post link copied.' : 'Social feed link copied.');
      window.setTimeout(() => setCopiedId((cur) => (cur === (postId || 'feed') ? null : cur)), 2000);
    } catch {
      onNotify?.('error', 'Could not copy link. Copy the address bar URL instead.');
    }
  };

  const socialPeople = people.filter((p) => p.departments.includes('social'));
  const filteredPosts =
    selectedTopic === 'All' ? posts : posts.filter((p) => p.topic === selectedTopic);

  const resolveAvatar = (authorId?: string, stored?: string) => {
    if (stored) return stored;
    if (authorId && authorId === firebaseUid) return user.avatarUrl || undefined;
    return authorId ? people.find((p) => p.id === authorId)?.avatarUrl : undefined;
  };

  const activeThreads = useMemo(() => {
    return [...posts]
      .sort(
        (a, b) =>
          (b.commentCount ?? b.comments.length) +
          b.likes -
          ((a.commentCount ?? a.comments.length) + a.likes)
      )
      .slice(0, 3);
  }, [posts]);

  const clearSelectedImages = () => {
    setSelectedImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
    setSelectedImageIndex(0);
  };

  const clearSelectedVideo = () => {
    setSelectedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleSelectPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (picked.length === 0) {
      setComposerError('Please select image files (JPG, PNG, WebP, etc.).');
      return;
    }
    if (selectedVideo) clearSelectedVideo();
    setComposerError(null);
    setSelectedImages((prev) => {
      const remaining = MAX_POST_IMAGES - prev.length;
      if (remaining <= 0) {
        setComposerError(`You can attach up to ${MAX_POST_IMAGES} photos per post.`);
        return prev;
      }
      if (picked.length > remaining) {
        setComposerError(`Added ${remaining} more — max ${MAX_POST_IMAGES} photos per post.`);
      }
      const nextItems = picked.slice(0, remaining).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...nextItems];
    });
  };

  const handleRemovePhoto = (idx: number) => {
    setSelectedImages((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((_, i) => i !== idx);
      setSelectedImageIndex((cur) => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
  };

  const handleSelectVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setComposerError(null);
    try {
      const duration = await readVideoDuration(file);
      validateVideoFile(file, duration);
      if (selectedImages.length > 0) clearSelectedImages();
      clearSelectedVideo();
      setSelectedVideo({
        file,
        previewUrl: URL.createObjectURL(file),
        duration,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not load that video.');
    }
  };

  const canPublish =
    (composerText.trim().length > 0 || selectedImages.length > 0 || Boolean(selectedVideo)) &&
    !isPublishing;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish) return;
    setComposerError(null);
    setIsPublishing(true);
    setUploadProgress(
      selectedImages.length > 0 || selectedVideo
        ? { pct: 4, stage: selectedVideo ? 'Checking video…' : 'Preparing photos…' }
        : null
    );
    try {
      const result = await onCreatePost(composerTopic, composerText.trim(), {
        imageFiles: selectedImages.length > 0 ? selectedImages.map((item) => item.file) : undefined,
        videoFile: selectedVideo?.file,
        videoDuration: selectedVideo?.duration,
        onProgress: (pct, stage) => {
          setUploadProgress({ pct, stage: stage || 'Uploading…' });
        },
      });
      if (result && !result.ok) {
        setComposerError(result.error || 'Could not save your post. Please try again.');
        return;
      }
      setComposerText('');
      clearSelectedImages();
      clearSelectedVideo();
      setSelectedTopic('All');
    } finally {
      setIsPublishing(false);
      setUploadProgress(null);
    }
  };

  const handleComment = (postId: string) => {
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    onAddComment(postId, text);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    setOpenComments((prev) => ({ ...prev, [postId]: true }));
  };

  const handleJumpToThread = (post: SocialPost) => {
    setSelectedTopic('All');
    setOpenComments((prev) => ({ ...prev, [post.id]: true }));
    onLoadComments?.(post.id);
    window.setTimeout(() => {
      document.getElementById(`post-${post.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 60);
  };

  const renderCommunitiesList = () => (
    <section className="bg-card border border-line rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-divider flex items-center gap-2">
        <Users className="w-4 h-4 text-accent" />
        <h2 className="type-card text-sm text-ink">Local circles</h2>
      </div>
      {communities.length === 0 ? (
        <div className="p-4 text-xs text-muted">No local circles yet.</div>
      ) : (
        <div className="divide-y divide-divider">
          {communities.map((comm) => (
            <div key={comm.id} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">{comm.name}</p>
                  <p className="type-meta">
                    {comm.members.toLocaleString()} members
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleCommunity(comm.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg shrink-0 cursor-pointer transition-colors ${
                    comm.joined
                      ? 'bg-accent-soft text-accent border border-accent-line'
                      : 'bg-brand text-brand-fg hover:bg-brand-hover'
                  }`}
                >
                  {comm.joined ? 'Joined' : 'Join'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-4 space-y-4">
      {/* Uniform Space Header */}
      <header className="border-b border-line pb-3.5 flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="type-kicker inline-flex items-center gap-1.5 text-accent">
            <Compass className="w-3.5 h-3.5" strokeWidth={2} />
            <span>03 · Social</span>
          </p>
          <h1 className="type-page text-ink">
            Feed & local circles
          </h1>
          <p className="type-body text-muted max-w-2xl">
            Everyday notes, snapshots, and neighborhood groups saved live for everyone in the community.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => copyShareLink()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-full bg-card border border-line text-ink hover:bg-surface-hover transition-colors cursor-pointer"
          >
            {copiedId === 'feed' ? (
              <Check className="w-3.5 h-3.5 text-accent" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-muted" />
            )}
            <span>{copiedId === 'feed' ? 'Link copied' : 'Share feed'}</span>
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Rail: Topics & Local Circles (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 sticky top-[76px] space-y-4">
          <nav className="bg-card border border-line rounded-xl p-2.5 space-y-0.5" aria-label="Filter feed topics">
            <p className="px-3 py-1.5 type-meta">Topics</p>
            {TOPICS.map((topic) => {
              const active = selectedTopic === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSelectedTopic(topic)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-brand text-brand-fg'
                      : 'text-body hover:bg-surface-hover hover:text-ink'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 opacity-75" />
                  <span>{topic}</span>
                </button>
              );
            })}
          </nav>

          {renderCommunitiesList()}
        </aside>

        {/* CENTER COLUMN: Space Check-ins + Composer + Rich Photo/Text Feed */}
        <section className="lg:col-span-6 xl:col-span-7 space-y-4">
          {/* 24h Space Check-ins (Anti-IG editorial ticket cards) */}
          {onCreateCheckIn && onDeleteCheckIn && onToggleCheckInReaction ? (
            <SpaceCheckIns
              user={user}
              firebaseUid={firebaseUid}
              checkIns={checkIns}
              rooms={rooms}
              onCreateCheckIn={onCreateCheckIn}
              onDeleteCheckIn={onDeleteCheckIn}
              onToggleReaction={onToggleCheckInReaction}
              onOpenRoom={onOpenRoom}
              onNavigate={onNavigate}
              onStartMessage={onStartSpaceMessage}
              onOpenMemberProfile={onOpenMemberProfile}
            />
          ) : null}

          {/* Mobile topic filter chips */}
          <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 thin-scroll">
            {TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setSelectedTopic(topic)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedTopic === topic
                    ? 'bg-brand text-brand-fg'
                    : 'bg-card border border-line text-body'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>

          {/* Expressive Composer */}
          <form
            onSubmit={handlePublish}
            className="bg-card border border-line rounded-xl p-3.5 sm:p-4 space-y-2.5"
          >
            <div className="flex items-start gap-3">
              <Avatar
                name={user.name}
                initials={user.initials}
                src={user.avatarUrl}
                size="md"
              />
              <textarea
                rows={2}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder="What's happening in your world today?"
                aria-label="Create a social post"
                className="flex-1 min-w-0 p-3 text-sm bg-input border border-line rounded-2xl text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none resize-none"
              />
            </div>

            {/* Hidden file pickers */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleSelectPhotos}
              className="hidden"
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              onChange={handleSelectVideo}
              className="hidden"
            />

            {/* Selected Photos Live Frame Preview (exact 4:5 feed frame) */}
            {selectedImages.length > 0 && (
              <div className="pt-1 space-y-2.5">
                <div className="max-w-[460px] mx-auto flex items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    Preview · {selectedImages.length} / {MAX_POST_IMAGES} photos · {SOCIAL_PHOTO_FRAME_LABEL} frame
                  </span>
                  <button
                    type="button"
                    onClick={clearSelectedImages}
                    disabled={isPublishing}
                    className="font-medium text-muted hover:text-ink cursor-pointer disabled:opacity-50"
                  >
                    Clear all
                  </button>
                </div>

                <PostSlideshow
                  images={selectedImages.map((item) => item.previewUrl)}
                  activeIndex={selectedImageIndex}
                  onIndexChange={setSelectedImageIndex}
                  alt="Photo preview"
                />

                <div className="max-w-[460px] mx-auto flex items-center gap-2 overflow-x-auto pb-1 thin-scroll">
                  {selectedImages.map((item, idx) => {
                    const isActive = idx === selectedImageIndex;
                    return (
                      <div
                        key={item.previewUrl}
                        className={`relative w-14 aspect-[4/5] shrink-0 rounded-lg overflow-hidden border transition-all bg-subtle ${
                          isActive
                            ? 'border-ink ring-2 ring-ink/25'
                            : 'border-line opacity-75 hover:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedImageIndex(idx)}
                          aria-label={`Preview photo ${idx + 1}`}
                          className="w-full h-full block cursor-pointer"
                        >
                          <img
                            src={item.previewUrl}
                            alt={`Upload preview ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <span className="absolute bottom-0.5 left-0.5 px-1 rounded bg-black/70 text-white text-[9px] font-mono leading-tight pointer-events-none">
                          {idx + 1}
                        </span>
                        {!isPublishing && (
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="absolute top-0.5 right-0.5 w-4.5 h-4.5 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {selectedImages.length < MAX_POST_IMAGES && !isPublishing && (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="w-14 aspect-[4/5] shrink-0 rounded-lg border border-dashed border-line hover:border-line-strong bg-subtle/60 hover:bg-subtle flex flex-col items-center justify-center gap-0.5 text-muted hover:text-ink cursor-pointer transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span className="text-[10px] font-medium">Add</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Selected Video Live Frame Preview (exact 9:16 feed frame) */}
            {selectedVideo && (
              <div className="pt-1 space-y-2.5">
                <div className="max-w-[320px] mx-auto flex items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    Preview · {SOCIAL_VIDEO_FRAME_LABEL} video frame
                  </span>
                  {!isPublishing && (
                    <button
                      type="button"
                      onClick={clearSelectedVideo}
                      className="font-medium text-muted hover:text-ink cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <SocialVideoFrame
                  src={selectedVideo.previewUrl}
                  duration={selectedVideo.duration}
                  maxDurationLabel="5:00"
                  overlayTopRight={
                    !isPublishing ? (
                      <button
                        type="button"
                        onClick={clearSelectedVideo}
                        aria-label="Remove video"
                        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : null
                  }
                />
              </div>
            )}

            {/* Upload Progress Bar */}
            {uploadProgress && (
              <div className="pl-0 sm:pl-[52px] space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin text-accent" />
                    {uploadProgress.stage}
                  </span>
                  <span className="font-mono tabular-nums">{uploadProgress.pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                  <div
                    className="h-full bg-brand transition-all duration-200 rounded-full"
                    style={{ width: `${uploadProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            {composerError && (
              <p role="alert" className="pl-0 sm:pl-[52px] text-xs text-rose-600">
                {composerError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pl-0 sm:pl-[52px]">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={composerTopic}
                  onChange={(e) => setComposerTopic(e.target.value)}
                  aria-label="Circle topic"
                  className="h-8 px-3 text-xs font-medium bg-subtle border border-line rounded-full text-ink focus:outline-none"
                >
                  {TOPICS.filter((t) => t !== 'All').map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isPublishing || selectedImages.length >= MAX_POST_IMAGES}
                  onClick={() => photoInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedImages.length > 0
                      ? 'bg-accent-soft border-accent-line text-accent'
                      : 'bg-subtle border-line text-body hover:text-ink'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>
                    {selectedImages.length > 0
                      ? `Photos (${selectedImages.length}/${MAX_POST_IMAGES})`
                      : 'Photos (max 20)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={() => videoInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedVideo
                      ? 'bg-accent-soft border-accent-line text-accent'
                      : 'bg-subtle border-line text-body hover:text-ink'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>
                    {selectedVideo
                      ? `Video (${formatVideoDuration(selectedVideo.duration)})`
                      : 'Video (max 5m)'}
                  </span>
                </button>
              </div>
              <button
                type="submit"
                disabled={!canPublish}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-brand text-brand-fg rounded-full hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isPublishing ? 'Uploading...' : 'Share'}</span>
              </button>
            </div>
          </form>

          {/* Feed Stream */}
          {filteredPosts.length === 0 ? (
            <div className="bg-card border border-line rounded-2xl p-10 text-center text-sm text-muted">
              No posts in {selectedTopic} yet. Start the thread above.
            </div>
          ) : (
            <div className="space-y-5">
              {filteredPosts.map((post) => {
                const isCommentsOpen = !!openComments[post.id];
                const isMyPost = Boolean(firebaseUid && post.authorId === firebaseUid);
                const isEditingThisPost = editingPostId === post.id;
                const replyTotal = post.commentCount ?? post.comments.length;
                return (
                  <article
                    id={`post-${post.id}`}
                    key={post.id}
                    className={`bg-card border rounded-3xl overflow-hidden transition-shadow ${
                      highlightedPostId === post.id
                        ? 'border-accent ring-2 ring-accent/30'
                        : 'border-line'
                    }`}
                  >
                    <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={isMyPost || !onOpenMemberProfile || !post.authorId}
                        onClick={() => post.authorId && onOpenMemberProfile?.(post.authorId)}
                        className="flex items-center gap-3 min-w-0 text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                      >
                        <Avatar
                          name={post.author}
                          initials={post.authorInitials}
                          src={resolveAvatar(post.authorId, post.authorAvatar)}
                          toneClass={post.authorTone}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-display font-bold text-ink truncate">
                              {post.author}
                            </span>
                            <span className="text-xs text-muted truncate hidden sm:inline">
                              {post.handle}
                            </span>
                          </div>
                          <p className="text-xs text-muted tabular-nums">
                            {post.topic} · {post.time}
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {isMyPost && !isEditingThisPost && (onUpdatePost || onDeletePost) && (
                          <>
                            {onUpdatePost && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPostId(post.id);
                                  setEditPostText(post.content);
                                }}
                                aria-label="Edit post"
                                className="p-2 rounded-full text-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeletePost && (
                              <button
                                type="button"
                                onClick={() => onDeletePost(post.id)}
                                aria-label="Delete post"
                                className="p-2 rounded-full text-muted hover:text-rose-600 hover:bg-surface-hover cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleSave(post.id)}
                          aria-label={post.saved ? 'Remove bookmark' : 'Save post'}
                          className={`p-2 rounded-full transition-colors cursor-pointer shrink-0 ${
                            post.saved
                              ? 'text-accent bg-accent-soft'
                              : 'text-muted hover:text-ink hover:bg-surface-hover'
                          }`}
                        >
                          <Bookmark
                            className="w-4 h-4"
                            fill={post.saved ? 'currentColor' : 'none'}
                          />
                        </button>
                      </div>
                    </div>

                    {isEditingThisPost ? (
                      <div className="px-4 sm:px-5 pb-4 space-y-2">
                        <textarea
                          rows={3}
                          value={editPostText}
                          onChange={(e) => setEditPostText(e.target.value)}
                          className="w-full p-3 text-sm bg-input border border-line rounded-xl text-ink focus:outline-none focus:border-line-strong resize-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!editPostText.trim()) return;
                              onUpdatePost?.(post.id, {
                                topic: post.topic,
                                content: editPostText.trim(),
                              });
                              setEditingPostId(null);
                            }}
                            className="px-3.5 py-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-full cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="px-2.5 py-1.5 text-xs text-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : post.content ? (
                      <p className="px-4 sm:px-5 pb-3 text-[15px] leading-relaxed text-ink whitespace-pre-line break-words">
                        {post.content}
                      </p>
                    ) : null}

                    {post.mediaType === 'images' && (
                      <div className="px-4 sm:px-5 pb-4">
                        <PostSlideshow
                          images={postMediaById[post.id] || []}
                          loading={Boolean(loadingMediaById[post.id])}
                          expectedCount={post.mediaCount || 1}
                          alt={post.content || post.topic}
                        />
                      </div>
                    )}

                    {post.mediaType === 'video' && post.videoUrl && (
                      <div className="px-4 sm:px-5 pb-4">
                        <SocialVideoFrame
                          src={post.videoUrl}
                          duration={post.videoDuration}
                        />
                      </div>
                    )}

                    {post.mediaType !== 'images' && post.mediaType !== 'video' && post.image && (
                      <figure className="px-4 sm:px-5 pb-4 space-y-2">
                        <SocialPhotoFrame>
                          <SafeImage
                            src={post.image}
                            alt={post.imageCaption || post.topic}
                            className="w-full h-full object-cover object-center"
                            fallbackTitle={post.imageCaption}
                          />
                        </SocialPhotoFrame>
                        {post.imageCaption && (
                          <figcaption className="max-w-[460px] mx-auto text-xs text-muted">
                            {post.imageCaption}
                          </figcaption>
                        )}
                      </figure>
                    )}

                    <div className="px-4 sm:px-5 py-3.5 flex items-center gap-6 border-t border-divider">
                      <button
                        type="button"
                        onClick={() => onToggleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-transform active:scale-95 cursor-pointer ${
                          post.liked
                            ? 'text-accent'
                            : 'text-body hover:text-ink'
                        }`}
                      >
                        <Heart
                          className="w-4 h-4"
                          fill={post.liked ? 'currentColor' : 'none'}
                          strokeWidth={2}
                        />
                        <span className="tabular-nums font-mono">{post.likes}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const nextOpen = !openComments[post.id];
                          setOpenComments((prev) => ({ ...prev, [post.id]: nextOpen }));
                          if (nextOpen) onLoadComments?.(post.id);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-body hover:text-ink transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" strokeWidth={2} />
                        <span className="tabular-nums font-mono">{replyTotal}</span>
                        <span>{replyTotal === 1 ? 'Reply' : 'Replies'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => copyShareLink(post.id)}
                        className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
                        aria-label="Copy link to post"
                      >
                        {copiedId === post.id ? (
                          <Check className="w-3.5 h-3.5 text-accent" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === post.id ? 'Copied' : 'Share'}</span>
                      </button>
                    </div>

                    {isCommentsOpen && (
                      <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-divider bg-subtle/40 space-y-3">
                        {post.comments.map((comment) => {
                          const isMyComment = Boolean(firebaseUid && comment.authorId === firebaseUid);
                          const isEditingThisComment =
                            editingComment?.postId === post.id &&
                            editingComment?.commentId === comment.id;
                          return (
                            <div key={comment.id} className="flex items-start gap-2.5 group">
                              <button
                                type="button"
                                disabled={isMyComment || !onOpenMemberProfile || !comment.authorId}
                                onClick={() =>
                                  comment.authorId && onOpenMemberProfile?.(comment.authorId)
                                }
                                className="shrink-0 enabled:cursor-pointer"
                              >
                                <Avatar
                                  name={comment.author}
                                  initials={comment.authorInitials}
                                  src={resolveAvatar(comment.authorId, comment.authorAvatar)}
                                  toneClass={comment.authorTone}
                                  size="xs"
                                />
                              </button>
                              <div className="min-w-0 flex-1 bg-card border border-line rounded-2xl px-3.5 py-2.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="font-semibold text-ink truncate">
                                      {comment.author}
                                    </span>
                                    <span className="text-muted shrink-0">
                                      {comment.time}
                                      {comment.editedAt ? ' · edited' : ''}
                                    </span>
                                  </div>
                                  {isMyComment && !isEditingThisComment && (onUpdateComment || onDeleteComment) && (
                                    <div className="flex items-center gap-1.5 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                                      {onUpdateComment && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingComment({ postId: post.id, commentId: comment.id });
                                            setEditCommentText(comment.text);
                                          }}
                                          aria-label="Edit reply"
                                          className="text-muted hover:text-ink cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3" />
                                        </button>
                                      )}
                                      {onDeleteComment && (
                                        <button
                                          type="button"
                                          onClick={() => onDeleteComment(post.id, comment.id)}
                                          aria-label="Delete reply"
                                          className="text-muted hover:text-rose-600 cursor-pointer"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                                {isEditingThisComment ? (
                                  <div className="flex items-center gap-1.5 mt-1.5">
                                    <input
                                      type="text"
                                      value={editCommentText}
                                      onChange={(e) => setEditCommentText(e.target.value)}
                                      className="flex-1 min-w-0 h-7 px-2 text-xs bg-input border border-line rounded text-ink focus:outline-none focus:border-line-strong"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!editCommentText.trim()) return;
                                        onUpdateComment?.(post.id, comment.id, editCommentText.trim());
                                        setEditingComment(null);
                                      }}
                                      className="px-2 py-1 text-[11px] font-semibold bg-brand text-brand-fg rounded cursor-pointer"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingComment(null)}
                                      className="px-1.5 py-1 text-[11px] text-muted hover:text-ink cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <p className="text-sm text-body mt-0.5 leading-relaxed break-words">
                                    {comment.text}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={commentDrafts[post.id] || ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [post.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleComment(post.id);
                              }
                            }}
                            placeholder="Write a reply..."
                            className="flex-1 min-w-0 h-9 px-3.5 text-sm bg-card border border-line rounded-full text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleComment(post.id)}
                            className="h-9 px-4 text-xs font-bold bg-brand text-brand-fg rounded-full hover:bg-brand-hover cursor-pointer shrink-0"
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT RAIL: Local Circles (Mobile/Tablet) + People to Follow + Live Active Threads */}
        <aside className="lg:col-span-3 xl:col-span-3 lg:sticky lg:top-[76px] space-y-5">
          <div className="lg:hidden">{renderCommunitiesList()}</div>

          <section className="bg-card border border-line rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-divider">
              <h2 className="font-display font-semibold text-sm text-ink">
                People to follow
              </h2>
            </div>
            {socialPeople.length === 0 ? (
              <div className="p-4 text-xs text-muted">
                New members joining Social will appear here.
              </div>
            ) : (
              <div className="divide-y divide-divider">
                {socialPeople.map((person) => (
                  <div key={person.id} className="p-4 space-y-2.5">
                    <button
                      type="button"
                      disabled={!onOpenMemberProfile}
                      onClick={() => onOpenMemberProfile?.(person.id)}
                      className="flex items-start gap-2.5 min-w-0 w-full text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                    >
                      <Avatar
                        name={person.name}
                        initials={person.initials}
                        src={person.avatarUrl}
                        toneClass={person.avatarTone}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
                        <p className="text-xs text-muted truncate">{person.location}</p>
                      </div>
                    </button>
                    {person.socialInterests && (
                      <p className="text-xs text-body leading-snug">
                        {person.socialInterests.join(' · ')}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleConnect(person.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold rounded-full cursor-pointer ${
                          person.connected
                            ? 'bg-subtle text-body'
                            : 'bg-brand text-brand-fg hover:bg-brand-hover'
                        }`}
                      >
                        {person.connected && <Check className="w-3 h-3" />}
                        <span>{person.connected ? 'Friend' : 'Add friend'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartMessage(person.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-line text-body hover:text-ink rounded-full cursor-pointer"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>DM</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-accent-soft border border-accent-line rounded-2xl p-4 space-y-2.5">
            <p className="text-xs font-bold text-accent">
              Active conversations
            </p>
            {activeThreads.length === 0 ? (
              <p className="text-xs text-muted">
                Share a post to spark the first conversation.
              </p>
            ) : (
              <div className="divide-y divide-accent-line/60 text-xs">
                {activeThreads.map((thread) => (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => handleJumpToThread(thread)}
                    className="w-full py-2.5 first:pt-0 last:pb-0 text-left hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <p className="text-ink font-medium leading-snug line-clamp-2">
                      {thread.content}
                    </p>
                    <p className="text-muted mt-0.5 tabular-nums">
                      {thread.topic} · {thread.commentCount ?? thread.comments.length}{' '}
                      {(thread.commentCount ?? thread.comments.length) === 1 ? 'reply' : 'replies'} · {thread.likes} likes
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
};
