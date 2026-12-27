import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  Check,
  Compass,
  Film,
  Heart,
  ImagePlus,
  Infinity as InfinityIcon,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Timer,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { DEPARTMENT_ORDER, DEPARTMENTS, MEDIA_ASSETS } from '../../data/seedData';
import {
  formatVideoDuration,
  MAX_POST_IMAGES,
  readVideoDuration,
  validateVideoFile,
} from '../../lib/mediaUpload';
import type {
  ActivitySummaryItem,
  AppRoute,
  Conversation,
  DepartmentId,
  EducationalDiscussion,
  HangoutRoom,
  NotificationItem,
  PersonProfile,
  ProfessionalOpportunity,
  ProfessionalProject,
  SocialPost,
  StudyGroup,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { CustomDurationEditor } from '../common/FocusModeOverlay';
import { PostSlideshow } from '../common/PostSlideshow';
import {
  SOCIAL_PHOTO_FRAME_LABEL,
  SOCIAL_VIDEO_FRAME_LABEL,
  SocialVideoFrame,
} from '../common/SocialMediaFrame';
import { SafeImage } from '../common/SafeImage';
import { DEPARTMENT_ICONS } from '../layout/AppShell';
import {
  formatDurationLabel,
  formatFocusClock,
  type FocusTimerMode,
} from '../../lib/focusTimer';

interface DashboardViewProps {
  user: UserProfile;
  onNavigate: (route: AppRoute) => void;
  activity: ActivitySummaryItem[];
  people: PersonProfile[];
  hangoutRooms: HangoutRoom[];
  studyGroups: StudyGroup[];
  discussions: EducationalDiscussion[];
  socialPosts: SocialPost[];
  projects: ProfessionalProject[];
  opportunities: ProfessionalOpportunity[];
  conversations: Conversation[];
  onToggleConnect: (personId: string) => void;
  onOpenRoom: (roomId: string) => void;
  onCreateRoom: (
    payload: Pick<HangoutRoom, 'title' | 'category' | 'capacity' | 'description' | 'vibe'>
  ) => void;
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
  onAddDiscussion: (title: string, subject: string, excerpt: string) => void;
  onToggleStudyGroup: (groupId: string) => void;
  onToggleUpvote: (discussionId: string) => void;
  onToggleLike: (postId: string) => void;
  onToggleSocialSave: (postId: string) => void;
  onToggleProjectRequest: (projectId: string) => void;
  onToggleOpportunitySave: (oppId: string) => void;
  onOpenConversation: (conversationId: string) => void;
  notifications: NotificationItem[];
  onStartMessage: (personId: string, department: DepartmentId) => void;
  onLoadStarterData?: () => void;
  seedingData?: boolean;
  isNewUser?: boolean;
  visitCount?: number;
  onOpenTour?: () => void;
  onOpenMemberProfile?: (personId: string) => void;
  focusMode?: FocusTimerMode;
  focusDurationSeconds?: number;
  focusSeconds?: number;
  focusRunning?: boolean;
  onSetFocusMode?: (mode: FocusTimerMode) => void;
  onSetFocusDuration?: (seconds: number) => void;
  onAddFocusSeconds?: (delta: number) => void;
  onToggleFocusTimer?: () => void;
  onResetFocusTimer?: () => void;
  onOpenFocusMode?: () => void;
}

type ComposerMode = 'post' | 'room' | 'thread';

function getDayVibe(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  if (hr < 22) return 'Good evening';
  return 'Late night';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  onNavigate,
  activity,
  people,
  hangoutRooms,
  studyGroups,
  discussions,
  socialPosts,
  projects,
  opportunities,
  conversations,
  onToggleConnect,
  onOpenRoom,
  onCreateRoom,
  onCreatePost,
  postMediaById = {},
  onAddDiscussion,
  onToggleStudyGroup,
  onToggleUpvote,
  onToggleLike,
  onToggleSocialSave,
  onToggleProjectRequest,
  onToggleOpportunitySave,
  onOpenConversation,
  notifications,
  onStartMessage,
  onLoadStarterData,
  seedingData = false,
  isNewUser = false,
  visitCount = 1,
  onOpenTour,
  onOpenMemberProfile,
  focusMode: sharedFocusMode,
  focusDurationSeconds: sharedFocusDurationSeconds,
  focusSeconds: sharedFocusSeconds,
  focusRunning: sharedFocusRunning,
  onSetFocusMode,
  onSetFocusDuration,
  onToggleFocusTimer,
  onResetFocusTimer,
  onOpenFocusMode,
}) => {
  const firstName = user.name.split(' ')[0] || 'there';
  const unreadCount = notifications.filter((n) => !n.read).length;

  // Quick-create composer state
  const [composerMode, setComposerMode] = useState<ComposerMode>('post');
  const [postTopic, setPostTopic] = useState('Everyday');
  const [postText, setPostText] = useState('');
  const [postImages, setPostImages] = useState<{ file: File; previewUrl: string }[]>([]);
  const [postImagePreviewIdx, setPostImagePreviewIdx] = useState(0);
  const [postVideo, setPostVideo] = useState<{
    file: File;
    previewUrl: string;
    duration: number;
  } | null>(null);
  const [postPublishing, setPostPublishing] = useState(false);
  const [postProgress, setPostProgress] = useState<{ pct: number; stage: string } | null>(null);
  const [postImageError, setPostImageError] = useState<string | null>(null);
  const postPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const postVideoInputRef = useRef<HTMLInputElement | null>(null);
  const postImagesRef = useRef<{ file: File; previewUrl: string }[]>([]);
  const postVideoRef = useRef<{ file: File; previewUrl: string; duration: number } | null>(null);
  postImagesRef.current = postImages;
  postVideoRef.current = postVideo;
  const [roomTitle, setRoomTitle] = useState('');
  const [roomCategory, setRoomCategory] = useState<HangoutRoom['category']>('Conversation');
  const [roomCapacity, setRoomCapacity] = useState(8);
  const [threadTitle, setThreadTitle] = useState('');
  const [threadSubject, setThreadSubject] = useState('Computer Science');
  const [composerNotice, setComposerNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      postImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      if (postVideoRef.current) URL.revokeObjectURL(postVideoRef.current.previewUrl);
    };
  }, []);

  // Study card tab toggle
  const [studyTab, setStudyTab] = useState<'groups' | 'threads'>('groups');

  // Activity filter
  const [activityFilter, setActivityFilter] = useState<'all' | DepartmentId>('all');

  // People filter
  const [peopleFilter, setPeopleFilter] = useState('');

  // Focus sprint timer (uses shared timer from App when provided)
  const [localFocusMode, setLocalFocusMode] = useState<FocusTimerMode>('countdown');
  const [localDurationSeconds, setLocalDurationSeconds] = useState<number>(25 * 60);
  const [localSeconds, setLocalSeconds] = useState(25 * 60);
  const [localTimerRunning, setLocalTimerRunning] = useState(false);
  const [showCustomTimer, setShowCustomTimer] = useState(false);

  const isSharedTimer =
    sharedFocusMode !== undefined &&
    sharedFocusDurationSeconds !== undefined &&
    sharedFocusSeconds !== undefined &&
    sharedFocusRunning !== undefined &&
    !!onSetFocusMode &&
    !!onSetFocusDuration &&
    !!onToggleFocusTimer &&
    !!onResetFocusTimer;

  const focusMode = isSharedTimer ? sharedFocusMode : localFocusMode;
  const focusDurationSeconds = isSharedTimer ? sharedFocusDurationSeconds : localDurationSeconds;
  const focusSeconds = isSharedTimer ? sharedFocusSeconds : localSeconds;
  const timerRunning = isSharedTimer ? sharedFocusRunning : localTimerRunning;

  useEffect(() => {
    if (isSharedTimer || !localTimerRunning) return;
    const id = window.setInterval(() => {
      if (localFocusMode === 'stopwatch') {
        setLocalSeconds((prev) => Math.min(Number.MAX_SAFE_INTEGER, prev + 1));
      } else {
        setLocalSeconds((prev) => {
          if (prev <= 1) {
            setLocalTimerRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isSharedTimer, localTimerRunning, localFocusMode]);

  useEffect(() => {
    if (!composerNotice) return;
    const id = window.setTimeout(() => setComposerNotice(null), 2800);
    return () => window.clearTimeout(id);
  }, [composerNotice]);

  const applyFocusDuration = (seconds: number) => {
    setShowCustomTimer(false);
    if (onSetFocusDuration) {
      onSetFocusDuration(seconds);
      return;
    }
    setLocalTimerRunning(false);
    setLocalFocusMode('countdown');
    setLocalDurationSeconds(seconds);
    setLocalSeconds(seconds);
  };

  const applyFocusMode = (mode: FocusTimerMode) => {
    setShowCustomTimer(false);
    if (onSetFocusMode) {
      onSetFocusMode(mode);
      return;
    }
    setLocalTimerRunning(false);
    setLocalFocusMode(mode);
    setLocalSeconds(mode === 'stopwatch' ? 0 : localDurationSeconds);
  };

  const toggleFocus = () => {
    if (onToggleFocusTimer) {
      onToggleFocusTimer();
      return;
    }
    if (localFocusMode === 'countdown' && localSeconds === 0) {
      setLocalSeconds(localDurationSeconds);
    }
    setLocalTimerRunning((prev) => !prev);
  };

  const resetFocus = () => {
    if (onResetFocusTimer) {
      onResetFocusTimer();
      return;
    }
    setLocalTimerRunning(false);
    setLocalSeconds(localFocusMode === 'stopwatch' ? 0 : localDurationSeconds);
  };

  const clearPostImages = () => {
    setPostImages((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
    setPostImagePreviewIdx(0);
  };

  const clearPostVideo = () => {
    setPostVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handleSelectPostPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (picked.length === 0) {
      setPostImageError('Please select image files (JPG, PNG, WebP, etc.).');
      return;
    }
    if (postVideo) clearPostVideo();
    setPostImageError(null);
    setPostImages((prev) => {
      const remaining = MAX_POST_IMAGES - prev.length;
      if (remaining <= 0) {
        setPostImageError(`Max ${MAX_POST_IMAGES} photos per post.`);
        return prev;
      }
      if (picked.length > remaining) {
        setPostImageError(`Added ${remaining} more — max ${MAX_POST_IMAGES} photos per post.`);
      }
      const next = picked.slice(0, remaining).map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...next];
    });
  };

  const handleSelectPostVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostImageError(null);
    try {
      const duration = await readVideoDuration(file);
      validateVideoFile(file, duration);
      if (postImages.length > 0) clearPostImages();
      clearPostVideo();
      setPostVideo({
        file,
        previewUrl: URL.createObjectURL(file),
        duration,
      });
    } catch (err) {
      setPostImageError(err instanceof Error ? err.message : 'Could not load that video.');
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (composerMode === 'post') {
      const clean = postText.trim();
      if ((!clean && postImages.length === 0 && !postVideo) || postPublishing) return;
      setPostImageError(null);
      setPostPublishing(true);
      setPostProgress(
        postImages.length > 0 || postVideo
          ? { pct: 4, stage: postVideo ? 'Checking video…' : 'Preparing photos…' }
          : null
      );
      try {
        const result = await onCreatePost(postTopic, clean, {
          imageFiles: postImages.length > 0 ? postImages.map((item) => item.file) : undefined,
          videoFile: postVideo?.file,
          videoDuration: postVideo?.duration,
          onProgress: (pct, stage) => {
            setPostProgress({ pct, stage: stage || 'Uploading…' });
          },
        });
        if (result && !result.ok) {
          setPostImageError(result.error || 'Could not publish post right now. Please try again.');
          return;
        }
        setPostText('');
        clearPostImages();
        clearPostVideo();
        setComposerNotice('Posted live to Social for everyone.');
      } finally {
        setPostPublishing(false);
        setPostProgress(null);
      }
      return;
    }
    if (composerMode === 'room') {
      const clean = roomTitle.trim();
      if (!clean) return;
      onCreateRoom({
        title: clean,
        category: roomCategory,
        capacity: roomCapacity,
        description: `Quick room hosted by ${user.name}.`,
        vibe: 'Open hangout',
      });
      setRoomTitle('');
      setComposerNotice('Room created — opening Lounge.');
      onNavigate('chilling');
      return;
    }
    const clean = threadTitle.trim();
    if (!clean) return;
    onAddDiscussion(clean, threadSubject, `Started by ${user.name} from Home.`);
    setThreadTitle('');
    setComposerNotice('Thread posted to Study.');
  };

  const liveRoomsPreview = useMemo(() => {
    const customActive = hangoutRooms.filter((r) => !r.isPermanent);
    const permanentTopics = hangoutRooms.filter((r) => r.isPermanent);
    return [...customActive, ...permanentTopics].slice(0, 4);
  }, [hangoutRooms]);
  const studyPreview = studyGroups.slice(0, 3);
  const threadsPreview = discussions.slice(0, 3);
  const recentChats = conversations.slice(0, 3);
  const recentPosts = socialPosts.slice(0, 3);
  const topOpportunities = opportunities.slice(0, 2);
  const topProjects = projects.slice(0, 2);

  const filteredActivity = useMemo(() => {
    if (activityFilter === 'all') return activity;
    return activity.filter((item) => item.department === activityFilter);
  }, [activity, activityFilter]);

  const filteredPeople = useMemo(() => {
    const q = peopleFilter.trim().toLowerCase();
    const base = q ? people : people.filter((p) => !p.connected);
    return base
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          p.headline.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [people, peopleFilter]);

  const timerProgress =
    focusMode === 'countdown' && focusDurationSeconds > 0
      ? Math.max(
          0,
          Math.min(100, ((focusDurationSeconds - focusSeconds) / focusDurationSeconds) * 100)
        )
      : timerRunning
        ? 100
        : 0;

  const heading = isNewUser
    ? `Hey ${firstName}, welcome in.`
    : `${getDayVibe()}, ${firstName}.`;

  const subline = isNewUser
    ? 'Take a quick tour or drop your first post, room, or study thread right below.'
    : 'Drop an update, spin up a room, or jump into anything moving across your spaces.';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6 sm:space-y-7">
      {/* Greeting Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted">
            <span>{isNewUser ? 'First visit' : 'Welcome back'}</span>
            <span aria-hidden="true"> · </span>
            <span>{user.location}</span>
          </p>
          <h1 className="font-display font-semibold text-3xl sm:text-4xl lg:text-[2.65rem] tracking-[-0.024em] leading-[1.06] text-ink balance-text">
            {heading}
          </h1>
          <p className="text-sm text-body max-w-2xl">{subline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={onOpenTour}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-body hover:text-ink bg-card border border-line rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{isNewUser ? 'Take tour' : 'Tour'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-ink bg-card border border-line rounded-full hover:bg-surface-hover transition-colors cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="tabular-nums">{unreadCount > 0 ? `${unreadCount} alerts` : 'Alerts'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="soft-lift px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover cursor-pointer whitespace-nowrap"
          >
            My profile
          </button>
        </div>
      </header>

      {onLoadStarterData && (
        <section className="rounded-2xl bg-card border border-line px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-ink">
              Want starter rooms and posts to explore?
            </p>
            <p className="text-sm text-muted">
              Fill your spaces with sample hangouts, study squads, posts, and roles to test-drive.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadStarterData}
            disabled={seedingData}
            className="soft-lift px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 hover:bg-brand-hover"
          >
            {seedingData ? 'Loading...' : 'Load starter data'}
          </button>
        </section>
      )}

      {/* 1. Asymmetric 3-Column Hero Mosaic (5 / 4 / 3) with Integrated Focus Sprint */}
      <section
        aria-label="Your four spaces and focus sprint"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch lg:min-h-[436px]"
      >
        {/* Dominant Left Portrait Anchor: Lounge */}
        <button
          type="button"
          onClick={() => onNavigate('chilling')}
          className="soft-lift md:col-span-2 lg:col-span-5 relative min-h-[260px] lg:min-h-0 h-full rounded-[30px] overflow-hidden text-left group cursor-pointer bg-black"
        >
          <SafeImage
            src={MEDIA_ASSETS.genzRooftopHangout}
            alt="Lounge live rooms"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            fallbackTitle="Lounge"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/30 to-black/5" />
          <div className="relative z-10 h-full p-6 sm:p-7 flex flex-col justify-between text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-[0.02em] text-white/90">Lounge</span>
              <ArrowUpRight className="w-5 h-5 text-white/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <h2 className="font-display font-semibold text-3xl sm:text-[2.15rem] tracking-[-0.024em] leading-[1.06]">
                Drop into a live room.
              </h2>
              <p className="text-sm text-white/80">Live hangouts, watch parties &amp; gaming squads</p>
            </div>
          </div>
        </button>

        {/* Center Stacked Pair: Study + Social */}
        <div className="lg:col-span-4 flex flex-col gap-4 sm:gap-5 h-full">
          <button
            type="button"
            onClick={() => onNavigate('educational')}
            className="soft-lift flex-[1.2] relative min-h-[185px] lg:min-h-0 rounded-2xl overflow-hidden text-left group cursor-pointer bg-black"
          >
            <SafeImage
              src={MEDIA_ASSETS.genzCreatorDesk}
              alt="Study desk"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
              fallbackTitle="Study"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/86 via-black/28 to-transparent" />
            <div className="relative z-10 h-full p-5 sm:p-6 flex flex-col justify-between text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">Study</span>
                <ArrowUpRight className="w-4 h-4 text-white/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display font-bold text-2xl tracking-[-0.02em]">
                  Focus &amp; study
                </h2>
                <p className="text-xs text-white/75">Silent cams, groups &amp; study threads</p>
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('social')}
            className="soft-lift flex-1 relative min-h-[168px] lg:min-h-0 rounded-2xl overflow-hidden text-left group cursor-pointer bg-black"
          >
            <SafeImage
              src={DEPARTMENTS.social.image}
              alt="Social photo dumps and circles"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
              fallbackTitle="Social"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/86 via-black/32 to-transparent" />
            <div className="relative z-10 h-full p-5 sm:p-6 flex flex-col justify-between text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">Social</span>
                <ArrowUpRight className="w-4 h-4 text-white/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display font-bold text-2xl tracking-[-0.02em]">
                  Everyday life
                </h2>
                <p className="text-xs text-white/75">Everyday notes, photos &amp; circles</p>
              </div>
            </div>
          </button>
        </div>

        {/* Right Utility Tower: Work + Live Focus Sprint Control */}
        <div className="lg:col-span-3 flex flex-col gap-4 sm:gap-5 h-full">
          <button
            type="button"
            onClick={() => onNavigate('professional')}
            className="soft-lift flex-1 relative min-h-[180px] lg:min-h-0 rounded-[28px] overflow-hidden text-left group cursor-pointer bg-black"
          >
            <SafeImage
              src={DEPARTMENTS.professional.image}
              alt="Work builds and roles"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
              fallbackTitle="Work"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/86 via-black/32 to-transparent" />
            <div className="relative z-10 h-full p-5 flex flex-col justify-between text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/90">Work</span>
                <ArrowUpRight className="w-4 h-4 text-white/80 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div className="space-y-0.5">
                <h2 className="font-display font-bold text-xl tracking-[-0.02em]">
                  Roles &amp; builds
                </h2>
                <p className="text-xs text-white/75">Open roles &amp; side projects</p>
              </div>
            </div>
          </button>

          {/* Compact Focus Sprint Tile locked cleanly into the tower */}
          <div className="bg-card border border-line rounded-2xl p-4 flex flex-col justify-between gap-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm text-ink inline-flex items-center gap-1.5">
                {focusMode === 'stopwatch' ? (
                  <InfinityIcon className="w-3.5 h-3.5 text-accent" />
                ) : (
                  <Timer className="w-3.5 h-3.5 text-muted" />
                )}
                <span>Focus sprint</span>
              </h2>
              {onOpenFocusMode && (
                <button
                  type="button"
                  onClick={onOpenFocusMode}
                  title="Open distraction-free Focus mode"
                  aria-label="Open distraction-free Focus mode"
                  className="p-1.5 rounded-lg border border-line text-muted hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono font-semibold text-2xl sm:text-[1.75rem] tracking-[-0.03em] text-ink tabular-nums leading-none">
                  {formatFocusClock(focusSeconds)}
                </span>
                <span className="text-[11px] text-muted truncate">
                  {focusMode === 'stopwatch'
                    ? timerRunning
                      ? 'Counting up'
                      : 'No limit'
                    : focusSeconds === 0
                      ? 'Done'
                      : timerRunning
                        ? 'Running'
                        : formatDurationLabel(focusDurationSeconds)}
                </span>
              </div>
              <div className="w-full h-1 rounded-full bg-subtle overflow-hidden">
                <div
                  className={`h-full bg-brand transition-all duration-500 rounded-full ${
                    focusMode === 'stopwatch' && timerRunning ? 'animate-pulse opacity-70' : ''
                  }`}
                  style={{ width: `${timerProgress}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: '15m', secs: 15 * 60 },
                  { label: '25m', secs: 25 * 60 },
                  { label: '50m', secs: 50 * 60 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyFocusDuration(preset.secs)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold font-mono tabular-nums cursor-pointer transition-colors ${
                      focusMode === 'countdown' && focusDurationSeconds === preset.secs && !showCustomTimer
                        ? 'bg-brand text-brand-fg'
                        : 'bg-subtle text-muted hover:text-ink'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowCustomTimer((prev) => !prev)}
                  title="Custom duration"
                  aria-label="Custom duration"
                  className={`p-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    showCustomTimer
                      ? 'bg-accent-soft text-accent'
                      : 'bg-subtle text-muted hover:text-ink'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFocusMode('stopwatch')}
                  title="Count-up timer with no limit"
                  aria-label="Count-up timer with no limit"
                  className={`p-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    focusMode === 'stopwatch'
                      ? 'bg-brand text-brand-fg'
                      : 'bg-subtle text-muted hover:text-ink'
                  }`}
                >
                  <InfinityIcon className="w-3 h-3" />
                </button>
              </div>
            </div>

            {showCustomTimer && (
              <CustomDurationEditor
                compact
                initialSeconds={focusDurationSeconds}
                onApply={applyFocusDuration}
                onCancel={() => setShowCustomTimer(false)}
              />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleFocus}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover transition-colors cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {timerRunning
                    ? 'Pause'
                    : focusMode === 'countdown' && focusSeconds === 0
                      ? 'Restart'
                      : 'Start'}
                </span>
              </button>
              <button
                type="button"
                onClick={resetFocus}
                aria-label="Reset focus timer"
                className="p-1.5 rounded-full border border-line text-body hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. High-Priority People Discovery Strip (Unboxed Editorial Roster) */}
      <section aria-label="People to add" className="border-y border-line py-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <h2 className="font-display font-bold text-lg tracking-[-0.02em] text-ink whitespace-nowrap">
              People to add
            </h2>
            <span className="text-xs text-muted hidden sm:inline">
              · Connect across Study, Lounge, Social &amp; Work
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <input
              type="search"
              value={peopleFilter}
              onChange={(e) => setPeopleFilter(e.target.value)}
              placeholder="Find by name or city..."
              className="w-full sm:w-52 rounded-full bg-input border border-line px-3.5 py-1.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
            />
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="text-xs font-semibold text-ink underline underline-offset-4 hover:opacity-70 transition-opacity cursor-pointer whitespace-nowrap"
            >
              Messages
            </button>
          </div>
        </div>

        {filteredPeople.length === 0 ? (
          <p className="py-2 text-sm text-muted">
            {peopleFilter.trim()
              ? `No members match “${peopleFilter}”.`
              : 'Share the MELDKIN link with friends—new members appear here automatically.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(230px,1fr))] divide-y sm:divide-y-0 lg:divide-x divide-divider gap-y-1 sm:gap-y-4 lg:gap-y-0">
            {filteredPeople.map((person) => {
              const primaryDept = person.departments[0] || 'social';
              const deptLabel = DEPARTMENTS[primaryDept]?.name;
              const identity = (
                <>
                  <Avatar
                    name={person.name}
                    initials={person.initials}
                    src={person.avatarUrl}
                    toneClass={person.avatarTone}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-semibold text-ink truncate leading-tight">
                      {person.name}
                    </p>
                    <p className="text-xs text-muted truncate">
                      <span>{person.location}</span>
                      {deptLabel && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{deptLabel}</span>
                        </>
                      )}
                    </p>
                    {person.headline && (
                      <p className="text-[11px] text-body/80 truncate">{person.headline}</p>
                    )}
                  </div>
                </>
              );

              return (
                <div
                  key={person.id}
                  className="py-3.5 sm:py-1 sm:pr-5 lg:px-5 lg:first:pl-0 lg:last:pr-0 flex flex-col justify-between gap-3"
                >
                  {onOpenMemberProfile ? (
                    <button
                      type="button"
                      onClick={() => onOpenMemberProfile(person.id)}
                      className="flex items-center gap-3.5 min-w-0 text-left cursor-pointer hover:opacity-85 transition-opacity"
                    >
                      {identity}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3.5 min-w-0">{identity}</div>
                  )}

                  <div className="flex items-center gap-2 pl-[70px]">
                    <button
                      type="button"
                      onClick={() => onToggleConnect(person.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer transition-colors whitespace-nowrap ${
                        person.connected
                          ? 'bg-subtle text-body hover:text-ink'
                          : 'bg-brand text-brand-fg hover:bg-brand-hover'
                      }`}
                    >
                      {person.connected ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <UserPlus className="w-3.5 h-3.5" />
                      )}
                      <span>{person.connected ? 'Friend' : 'Add friend'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartMessage(person.id, primaryDept)}
                      aria-label={`Message ${person.name}`}
                      title={`Message ${person.name}`}
                      className="p-1.5 text-body hover:text-ink border border-line rounded-full hover:bg-surface-hover cursor-pointer transition-colors shrink-0"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Balanced Editorial Split: Feed (8) + Quick-Create Studio (4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 bg-card border border-line rounded-[28px] p-5 sm:p-6 flex flex-col h-full">
          <div className="flex items-baseline justify-between gap-3 pb-3 border-b border-divider">
            <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
              From the feed
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('social')}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              Open Social
            </button>
          </div>

          <div className="divide-y divide-divider flex-1 flex flex-col justify-center">
            {recentPosts.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <p className="text-sm font-semibold text-ink">Nothing posted yet</p>
                <p className="text-xs text-muted">
                  Use the Quick post box beside this feed to share the first update with your circles.
                </p>
              </div>
            ) : (
              recentPosts.map((post) => (
                <div
                  key={post.id}
                  className="py-4 first:pt-4 last:pb-3 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {post.authorId && onOpenMemberProfile ? (
                      <button
                        type="button"
                        onClick={() => onOpenMemberProfile(post.authorId!)}
                        aria-label={`View ${post.author}'s profile`}
                        className="shrink-0 rounded-full cursor-pointer hover:opacity-85 transition-opacity"
                      >
                        <Avatar
                          name={post.author}
                          initials={post.authorInitials}
                          src={post.authorAvatar}
                          toneClass={post.authorTone}
                          size="md"
                        />
                      </button>
                    ) : (
                      <Avatar
                        name={post.author}
                        initials={post.authorInitials}
                        src={post.authorAvatar}
                        toneClass={post.authorTone}
                        size="md"
                      />
                    )}
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <p className="text-xs text-muted">
                        {post.authorId && onOpenMemberProfile ? (
                          <button
                            type="button"
                            onClick={() => onOpenMemberProfile(post.authorId!)}
                            className="font-semibold text-ink hover:underline cursor-pointer"
                          >
                            {post.author}
                          </button>
                        ) : (
                          <span className="font-semibold text-ink">{post.author}</span>
                        )}
                        <span aria-hidden="true"> · </span>
                        <span>{post.topic}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{post.time}</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('social')}
                        className="text-left text-sm text-body hover:text-ink transition-colors line-clamp-2 leading-relaxed cursor-pointer"
                      >
                        {post.content}
                      </button>
                      <div className="flex items-center gap-4 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleLike(post.id)}
                          aria-label={post.liked ? 'Unlike post' : 'Like post'}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                            post.liked ? 'text-accent' : 'text-muted hover:text-ink'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${post.liked ? 'fill-current' : ''}`} />
                          <span>{post.likes}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSocialSave(post.id)}
                          aria-label={post.saved ? 'Remove saved post' : 'Save post'}
                          className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer transition-colors ${
                            post.saved ? 'text-accent' : 'text-muted hover:text-ink'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${post.saved ? 'fill-current' : ''}`} />
                          <span>{post.saved ? 'Saved' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  {post.mediaType === 'images' && (postMediaById[post.id]?.[0] || (post.mediaCount ?? 0) > 0) ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('social')}
                      className="relative w-24 aspect-[4/3] rounded-xl overflow-hidden bg-subtle shrink-0 hidden sm:flex items-center justify-center cursor-pointer"
                    >
                      {postMediaById[post.id]?.[0] ? (
                        <img
                          src={postMediaById[post.id][0]}
                          alt={post.topic}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="w-4 h-4 text-muted" />
                      )}
                      {(post.mediaCount ?? 0) > 1 && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-mono leading-none">
                          +{post.mediaCount! - 1}
                        </span>
                      )}
                    </button>
                  ) : post.mediaType === 'video' ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('social')}
                      className="relative w-24 aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 text-white shrink-0 hidden sm:flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Film className="w-4 h-4" />
                      {typeof post.videoDuration === 'number' && post.videoDuration > 0 && (
                        <span className="text-[9px] font-mono opacity-85">
                          {formatVideoDuration(post.videoDuration)}
                        </span>
                      )}
                    </button>
                  ) : post.image ? (
                    <button
                      type="button"
                      onClick={() => onNavigate('social')}
                      className="w-24 aspect-[4/3] rounded-xl overflow-hidden bg-subtle shrink-0 hidden sm:block cursor-pointer"
                    >
                      <SafeImage
                        src={post.image}
                        alt={post.imageCaption || post.topic}
                        className="w-full h-full object-cover"
                        fallbackTitle={post.topic}
                      />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-divider flex items-center justify-between text-xs">
            <span className="text-muted">Latest updates from your circles</span>
            <button
              type="button"
              onClick={() => onNavigate('social')}
              className="inline-flex items-center gap-1 font-semibold text-ink hover:opacity-75 transition-opacity cursor-pointer"
            >
              <span>Browse full feed</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Composer Studio stretched flush with Feed */}
        <form
          onSubmit={handleComposerSubmit}
          className="lg:col-span-4 bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col gap-4 h-full"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-ink">Quick create</h2>
              {composerNotice && (
                <span className="text-[11px] font-medium text-accent truncate" role="status">
                  {composerNotice}
                </span>
              )}
            </div>

            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle"
              role="tablist"
              aria-label="Quick create mode"
            >
              {([
                { id: 'post', label: 'Post' },
                { id: 'room', label: 'Room' },
                { id: 'thread', label: 'Thread' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={composerMode === tab.id}
                  onClick={() => setComposerMode(tab.id)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    composerMode === tab.id
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {composerMode === 'post' && (
            <div className="flex flex-col flex-1 gap-3">
              <textarea
                rows={4}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="Share a quick thought, win, or photo update with your circles..."
                className="w-full flex-1 min-h-[120px] rounded-xl bg-input border border-line px-3.5 py-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-line-strong resize-none"
              />
              <input
                ref={postPhotoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleSelectPostPhotos}
                className="hidden"
              />
              <input
                ref={postVideoInputRef}
                type="file"
                accept="video/*"
                onChange={handleSelectPostVideo}
                className="hidden"
              />
              {postImages.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>
                      Preview · {postImages.length} / {MAX_POST_IMAGES} photos · {SOCIAL_PHOTO_FRAME_LABEL}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearPostImages();
                        setPostImagePreviewIdx(0);
                      }}
                      disabled={postPublishing}
                      className="hover:text-ink cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <PostSlideshow
                    compact
                    images={postImages.map((item) => item.previewUrl)}
                    activeIndex={postImagePreviewIdx}
                    onIndexChange={setPostImagePreviewIdx}
                    alt="Photo preview"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 thin-scroll">
                    {postImages.map((item, idx) => (
                      <div
                        key={item.previewUrl}
                        className={`relative w-10 aspect-[4/5] shrink-0 rounded-lg overflow-hidden border bg-subtle ${
                          idx === postImagePreviewIdx
                            ? 'border-ink ring-2 ring-ink/20'
                            : 'border-line opacity-75 hover:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setPostImagePreviewIdx(idx)}
                          aria-label={`Preview photo ${idx + 1}`}
                          className="w-full h-full block cursor-pointer"
                        >
                          <img src={item.previewUrl} alt="" className="w-full h-full object-cover" />
                        </button>
                        {!postPublishing && (
                          <button
                            type="button"
                            onClick={() =>
                              setPostImages((prev) => {
                                const target = prev[idx];
                                if (target) URL.revokeObjectURL(target.previewUrl);
                                const next = prev.filter((_, i) => i !== idx);
                                setPostImagePreviewIdx((cur) =>
                                  Math.max(0, Math.min(cur, next.length - 1))
                                );
                                return next;
                              })
                            }
                            aria-label={`Remove photo ${idx + 1}`}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {postImages.length < MAX_POST_IMAGES && !postPublishing && (
                      <button
                        type="button"
                        onClick={() => postPhotoInputRef.current?.click()}
                        className="w-10 aspect-[4/5] shrink-0 rounded-lg border border-dashed border-line hover:border-line-strong bg-subtle/60 flex items-center justify-center text-muted hover:text-ink cursor-pointer"
                        aria-label="Add more photos"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
              {postVideo && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Preview · {SOCIAL_VIDEO_FRAME_LABEL} video</span>
                    {!postPublishing && (
                      <button
                        type="button"
                        onClick={clearPostVideo}
                        className="hover:text-ink cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <SocialVideoFrame
                    compact
                    src={postVideo.previewUrl}
                    duration={postVideo.duration}
                    maxDurationLabel="5:00"
                    overlayTopRight={
                      !postPublishing ? (
                        <button
                          type="button"
                          onClick={clearPostVideo}
                          aria-label="Remove video"
                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      ) : null
                    }
                  />
                </div>
              )}
              {postProgress && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin text-accent" />
                      {postProgress.stage}
                    </span>
                    <span className="font-mono tabular-nums">{postProgress.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full bg-brand transition-all duration-200 rounded-full"
                      style={{ width: `${postProgress.pct}%` }}
                    />
                  </div>
                </div>
              )}
              {postImageError && (
                <p className="text-xs text-rose-600" role="alert">
                  {postImageError}
                </p>
              )}
              <div className="mt-auto space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    id="home-post-topic"
                    aria-label="Post topic"
                    value={postTopic}
                    onChange={(e) => setPostTopic(e.target.value)}
                    className="rounded-lg bg-input border border-line px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none"
                  >
                    <option value="Everyday">Everyday</option>
                    <option value="Music">Music</option>
                    <option value="Outdoors">Outdoors</option>
                    <option value="Food">Food</option>
                    <option value="Milestone">Milestone</option>
                  </select>
                  <button
                    type="button"
                    disabled={postPublishing || postImages.length >= MAX_POST_IMAGES}
                    onClick={() => postPhotoInputRef.current?.click()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                      postImages.length > 0
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-line text-body hover:text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {postImages.length > 0
                        ? `${postImages.length}/${MAX_POST_IMAGES}`
                        : 'Photos'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={postPublishing}
                    onClick={() => postVideoInputRef.current?.click()}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                      postVideo
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-line text-body hover:text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{postVideo ? formatVideoDuration(postVideo.duration) : 'Video'}</span>
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={
                    (!postText.trim() && postImages.length === 0 && !postVideo) || postPublishing
                  }
                  className="soft-lift w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{postPublishing ? 'Uploading...' : 'Publish post'}</span>
                </button>
              </div>
            </div>
          )}

          {composerMode === 'room' && (
            <div className="flex flex-col flex-1 gap-3">
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={roomTitle}
                  onChange={(e) => setRoomTitle(e.target.value)}
                  placeholder="Name your live room (e.g. Late-night vinyl)..."
                  className="w-full rounded-xl bg-input border border-line px-3.5 py-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={roomCategory}
                    onChange={(e) =>
                      setRoomCategory(e.target.value as HangoutRoom['category'])
                    }
                    className="rounded-lg bg-input border border-line px-2.5 py-2 text-xs font-medium text-ink focus:outline-none"
                  >
                    <option value="Conversation">Conversation</option>
                    <option value="Late Night">Late Night</option>
                    <option value="Music & Audio">Music &amp; Audio</option>
                    <option value="Watch Party">Watch Party</option>
                  </select>
                  <select
                    value={roomCapacity}
                    onChange={(e) => setRoomCapacity(Number(e.target.value))}
                    className="rounded-lg bg-input border border-line px-2.5 py-2 text-xs font-medium text-ink focus:outline-none"
                  >
                    <option value={4}>Up to 4</option>
                    <option value={8}>Up to 8</option>
                    <option value={12}>Up to 12</option>
                    <option value={20}>Up to 20</option>
                  </select>
                </div>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Starts an open hangout in Lounge with voice, video, and optional access controls.
              </p>
              <button
                type="submit"
                disabled={!roomTitle.trim()}
                className="soft-lift mt-auto w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Go live</span>
              </button>
            </div>
          )}

          {composerMode === 'thread' && (
            <div className="flex flex-col flex-1 gap-3">
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={threadTitle}
                  onChange={(e) => setThreadTitle(e.target.value)}
                  placeholder="Ask a question or kick off a study thread..."
                  className="w-full rounded-xl bg-input border border-line px-3.5 py-3 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-line-strong"
                />
                <select
                  id="home-thread-subject"
                  aria-label="Thread subject"
                  value={threadSubject}
                  onChange={(e) => setThreadSubject(e.target.value)}
                  className="w-full rounded-lg bg-input border border-line px-3 py-2 text-xs font-medium text-ink focus:outline-none"
                >
                  <option value="Computer Science">Computer Science</option>
                  <option value="Design">Design</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="Writing">Writing</option>
                  <option value="Career">Career</option>
                </select>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                Published straight to Study so members can share notes, links, and upvotes.
              </p>
              <button
                type="submit"
                disabled={!threadTitle.trim()}
                className="soft-lift mt-auto w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Post thread</span>
              </button>
            </div>
          )}
        </form>
      </section>

      {/* 4. Synchronized 3-Column Feature Trio (Equal Height & Alternating Corner Geometry) */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {/* Column 1: Live Rooms */}
        <div className="bg-card border border-line rounded-[28px] p-5 sm:p-6 flex flex-col h-full">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-divider">
            <h2 className="font-display font-bold text-lg text-ink inline-flex items-center gap-2">
              <Video className="w-4 h-4 text-muted" />
              <span>Live rooms</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('chilling')}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              See all
            </button>
          </div>

          <div className="divide-y divide-divider flex-1">
            {liveRoomsPreview.length === 0 ? (
              <div className="py-8 space-y-1.5">
                <p className="text-sm text-muted">No live rooms open right now.</p>
                <button
                  type="button"
                  onClick={() => setComposerMode('room')}
                  className="text-xs font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  Start one above
                </button>
              </div>
            ) : (
              liveRoomsPreview.map((room) => {
                const isFull = room.participants >= room.capacity && !room.joined && !room.isAdmin;
                const isLocked = room.settings?.access === 'locked';
                const isBlocked = (isLocked && !room.isAdmin && !room.joined) || isFull;
                return (
                  <div
                    key={room.id}
                    className="py-3.5 first:pt-3.5 last:pb-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate inline-flex items-center gap-1.5 max-w-full">
                        <span className="truncate">{room.title}</span>
                        {isLocked && <Lock className="w-3.5 h-3.5 text-muted shrink-0" />}
                      </p>
                      <p className="text-xs text-muted truncate tabular-nums">
                        {room.isPermanent ? 'Topic VC' : room.host} · {room.participants}/
                        {room.capacity} · {room.category}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() => onOpenRoom(room.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-full shrink-0 transition-colors ${
                        room.joined
                          ? 'bg-subtle text-ink cursor-pointer'
                          : isBlocked
                            ? 'bg-subtle text-muted cursor-not-allowed opacity-75'
                            : 'bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer'
                      }`}
                    >
                      {room.joined ? 'In room' : isLocked ? 'Locked' : isFull ? 'Full' : 'Join'}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('chilling')}
            className="mt-auto pt-3 border-t border-divider inline-flex items-center justify-between text-xs font-semibold text-ink hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span>Open Lounge</span>
            <ArrowRight className="w-3.5 h-3.5 text-muted" />
          </button>
        </div>

        {/* Column 2: Study Groups & Threads */}
        <div className="bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col h-full">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-divider">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-subtle">
              <button
                type="button"
                onClick={() => setStudyTab('groups')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  studyTab === 'groups'
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Groups
              </button>
              <button
                type="button"
                onClick={() => setStudyTab('threads')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  studyTab === 'threads'
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Threads
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('educational')}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              See all
            </button>
          </div>

          <div className="divide-y divide-divider flex-1">
            {studyTab === 'groups' ? (
              studyPreview.length === 0 ? (
                <div className="py-8 space-y-1.5">
                  <p className="text-sm text-muted">No study groups created yet.</p>
                  <button
                    type="button"
                    onClick={() => onNavigate('educational')}
                    className="text-xs font-semibold text-ink underline underline-offset-4 cursor-pointer"
                  >
                    Open Study
                  </button>
                </div>
              ) : (
                studyPreview.map((group) => (
                  <div
                    key={group.id}
                    className="py-3.5 first:pt-3.5 last:pb-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{group.name}</p>
                      <p className="text-xs text-muted truncate tabular-nums">
                        {group.subject} · {group.level}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleStudyGroup(group.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-full shrink-0 cursor-pointer transition-colors ${
                        group.joined
                          ? 'bg-subtle text-body'
                          : 'border border-line-strong text-ink hover:bg-surface-hover'
                      }`}
                    >
                      {group.joined ? 'Joined' : 'Join'}
                    </button>
                  </div>
                ))
              )
            ) : threadsPreview.length === 0 ? (
              <div className="py-8 space-y-1.5">
                <p className="text-sm text-muted">No study threads yet.</p>
                <button
                  type="button"
                  onClick={() => setComposerMode('thread')}
                  className="text-xs font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  Start a thread above
                </button>
              </div>
            ) : (
              threadsPreview.map((disc) => (
                <div
                  key={disc.id}
                  className="py-3.5 first:pt-3.5 last:pb-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate('educational')}
                    className="min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
                  >
                    <p className="text-sm font-semibold text-ink truncate">{disc.title}</p>
                    <p className="text-xs text-muted truncate">
                      {disc.subject} · {disc.author}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleUpvote(disc.id)}
                    aria-label={disc.upvoted ? 'Remove upvote' : 'Upvote thread'}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold tabular-nums shrink-0 cursor-pointer transition-colors ${
                      disc.upvoted
                        ? 'bg-brand text-brand-fg'
                        : 'border border-line text-body hover:text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>{disc.upvotes}</span>
                  </button>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('educational')}
            className="mt-auto pt-3 border-t border-divider inline-flex items-center justify-between text-xs font-semibold text-ink hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span>Open Study</span>
            <ArrowRight className="w-3.5 h-3.5 text-muted" />
          </button>
        </div>

        {/* Column 3: Roles & Builds */}
        <div className="md:col-span-2 lg:col-span-1 bg-card border border-line rounded-[28px] p-5 sm:p-6 flex flex-col h-full">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-divider">
            <h2 className="font-display font-bold text-lg text-ink inline-flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-muted" />
              <span>Roles &amp; builds</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('professional')}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              See all
            </button>
          </div>

          <div className="divide-y divide-divider flex-1">
            {topOpportunities.length === 0 && topProjects.length === 0 ? (
              <p className="py-8 text-sm text-muted">
                No open roles or side-projects listed yet. Check back or browse Work.
              </p>
            ) : (
              <>
                {topOpportunities.map((op) => (
                  <div
                    key={op.id}
                    className="py-3.5 first:pt-3.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('professional')}
                      className="min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
                    >
                      <p className="text-sm font-semibold text-ink truncate">{op.title}</p>
                      <p className="text-xs text-muted truncate">
                        {op.organization} · {op.type}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleOpportunitySave(op.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        op.saved
                          ? 'bg-subtle text-ink'
                          : 'border border-line text-body hover:text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <Bookmark className={`w-3 h-3 ${op.saved ? 'fill-current' : ''}`} />
                      <span>{op.saved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                ))}
                {topProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="py-3.5 last:pb-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('professional')}
                      className="min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
                    >
                      <p className="text-sm font-semibold text-ink truncate">{proj.title}</p>
                      <p className="text-xs text-muted truncate">
                        Build · {proj.stage}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleProjectRequest(proj.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        proj.requested
                          ? 'bg-subtle text-ink'
                          : 'bg-brand text-brand-fg hover:bg-brand-hover'
                      }`}
                    >
                      {proj.requested ? 'Requested' : 'Join'}
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('professional')}
            className="mt-auto pt-3 border-t border-divider inline-flex items-center justify-between text-xs font-semibold text-ink hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span>Open Work</span>
            <ArrowRight className="w-3.5 h-3.5 text-muted" />
          </button>
        </div>
      </section>

      {/* 5. Synchronized Bottom Row: Recent Chats (4) + 2-Column Activity Stream (8) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Recent Messages */}
        <section className="lg:col-span-4 bg-card border border-line rounded-[28px] p-5 sm:p-6 flex flex-col h-full">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-divider">
            <h2 className="font-display font-bold text-lg text-ink inline-flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-muted" />
              <span>Recent chats</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer"
            >
              Open inbox
            </button>
          </div>

          <div className="divide-y divide-divider flex-1">
            {recentChats.length === 0 ? (
              <div className="py-8 space-y-1.5">
                <p className="text-sm text-muted">No messages yet. Say hello to someone above.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('messages')}
                  className="text-xs font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  Open messages
                </button>
              </div>
            ) : (
              recentChats.map((conv) => {
                const lastText = conv.messages[conv.messages.length - 1]?.text || 'No messages yet';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onOpenConversation(conv.id)}
                    className="w-full py-3.5 first:pt-3.5 last:pb-3 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        name={conv.personName}
                        initials={conv.personInitials}
                        src={conv.personAvatar}
                        toneClass={conv.personTone}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">
                          {conv.personName}
                        </p>
                        <p className="text-xs text-muted truncate">{lastText}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[11px] text-muted tabular-nums">
                        {conv.lastTimestamp}
                      </span>
                      {conv.unread > 0 && (
                        <span className="text-[10px] font-mono font-semibold bg-brand text-brand-fg px-1.5 py-0.5 rounded-full tabular-nums">
                          {conv.unread}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('messages')}
            className="mt-auto pt-3 border-t border-divider inline-flex items-center justify-between text-xs font-semibold text-ink hover:opacity-75 transition-opacity cursor-pointer"
          >
            <span>Open messages</span>
            <ArrowRight className="w-3.5 h-3.5 text-muted" />
          </button>
        </section>

        {/* Filterable Activity Stream (2-column internal rhythm so wide width feels filled) */}
        <section className="lg:col-span-8 bg-card border border-line rounded-2xl p-5 sm:p-6 flex flex-col h-full">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-divider">
            <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
              Recent activity
            </h2>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-subtle max-w-full overflow-x-auto thin-scroll">
              <button
                type="button"
                onClick={() => setActivityFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activityFilter === 'all'
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                All
              </button>
              {DEPARTMENT_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActivityFilter(id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    activityFilter === id
                      ? 'bg-card text-ink shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {DEPARTMENTS[id].name}
                </button>
              ))}
            </div>
          </div>

          {filteredActivity.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-10">
              <p className="text-sm text-muted">No activity in this filter yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 flex-1 content-start">
              {filteredActivity.map((item) => {
                const dept = DEPARTMENTS[item.department];
                const Icon = DEPARTMENT_ICONS[item.department];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.targetRoute)}
                    className="w-full py-3.5 border-b border-divider text-left hover:opacity-80 transition-opacity flex items-start justify-between gap-3 cursor-pointer group"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${dept.surfaceClass}`}
                      >
                        <Icon className="w-4 h-4 text-accent" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs text-muted">
                          <span className="font-medium text-accent">{dept.name}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{item.timestamp}</span>
                        </p>
                        <p className="text-sm font-semibold text-ink truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-body line-clamp-1">{item.detail}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-muted group-hover:text-ink group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
