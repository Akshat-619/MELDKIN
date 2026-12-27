import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Infinity as InfinityIcon,
  Layers,
  Maximize2,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  SlidersHorizontal,
  Square,
  Timer,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { MEDIA_ASSETS } from '../../data/seedData';
import type {
  EducationalDiscussion,
  HangoutRoom,
  PersonProfile,
  ReadingGoal,
  StudyGroup,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { CustomDurationEditor } from '../common/FocusModeOverlay';
import { SafeImage } from '../common/SafeImage';
import { StudyServerPanel } from './StudyServerPanel';
import {
  formatDurationLabel,
  formatFocusClock,
  type FocusTimerMode,
} from '../../lib/focusTimer';

interface EducationalViewProps {
  user?: UserProfile;
  firebaseUid?: string | null;
  studyRooms?: HangoutRoom[];
  activeStudyRoomId?: string | null;
  onJoinStudyRoom?: (roomId: string) => void;
  onLeaveStudyRoom?: (roomId: string) => void;
  onCreateStudyRoom?: (payload: {
    title: string;
    description: string;
    vibe: string;
    capacity: number;
  }) => void;
  studyGroups: StudyGroup[];
  discussions: EducationalDiscussion[];
  people: PersonProfile[];
  readingGoals?: ReadingGoal[];
  onSaveReadingGoals?: (goals: ReadingGoal[]) => void;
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
  onToggleStudyGroup: (groupId: string) => void;
  onToggleUpvote: (discussionId: string) => void;
  onAddDiscussion: (title: string, subject: string, excerpt: string) => void;
  onUpdateDiscussion?: (
    discussionId: string,
    updates: { title: string; subject: string; excerpt: string }
  ) => void;
  onDeleteDiscussion?: (discussionId: string) => void;
  onAddReply: (discussionId: string, text: string) => void;
  onUpdateReply?: (discussionId: string, replyId: string, content: string) => void;
  onDeleteReply?: (discussionId: string, replyId: string) => void;
  onLoadReplies?: (discussionId: string) => void;
  onToggleConnect: (personId: string) => void;
  onStartMessage: (personId: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

type EduTab = 'server' | 'groups' | 'discussions' | 'flashcards' | 'partners';
type QASort = 'votes' | 'newest' | 'notes';
type CohortLevelFilter = 'All' | 'Enrolled' | StudyGroup['level'];

interface StudyFlashcard {
  id: string;
  deck: string;
  prompt: string;
  answer: string;
  mastered: boolean;
}

const FLASHCARDS_STORAGE_KEY = 'meldkin-study-flashcards';

const SUBJECT_OPTIONS = [
  'Distributed Systems',
  'Product Design',
  'Statistics & Research',
  'Data Science',
];

const DEFAULT_FLASHCARDS: StudyFlashcard[] = [
  {
    id: 'fc-1',
    deck: 'Distributed Systems',
    prompt: 'What is the core guarantee of the CAP theorem during a network partition?',
    answer: 'When a partition occurs, a distributed store must choose between linearizable Consistency and total Availability.',
    mastered: false,
  },
  {
    id: 'fc-2',
    deck: 'Product Design',
    prompt: 'How do you calculate nested border radius so inner corners look optically even?',
    answer: 'Inner radius equals outer radius minus the padding between the two surfaces (r_inner = r_outer − padding).',
    mastered: false,
  },
  {
    id: 'fc-3',
    deck: 'Statistics & Research',
    prompt: 'What does a p-value actually measure?',
    answer: 'The probability of observing data at least as extreme as yours assuming the null hypothesis is true—not the probability the hypothesis itself is true.',
    mastered: false,
  },
  {
    id: 'fc-4',
    deck: 'Data Science',
    prompt: 'When should you prefer Precision over Recall?',
    answer: 'When false positives are costly (e.g., spam filters or recommending irreversible automated actions).',
    mastered: false,
  },
];

function loadFlashcards(): StudyFlashcard[] {
  try {
    const raw = localStorage.getItem(FLASHCARDS_STORAGE_KEY);
    if (!raw) return DEFAULT_FLASHCARDS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FLASHCARDS;
    const clean = parsed.filter(
      (c): c is StudyFlashcard =>
        c &&
        typeof c.id === 'string' &&
        typeof c.deck === 'string' &&
        typeof c.prompt === 'string' &&
        typeof c.answer === 'string' &&
        typeof c.mastered === 'boolean'
    );
    return clean.length > 0 ? clean : DEFAULT_FLASHCARDS;
  } catch {
    return DEFAULT_FLASHCARDS;
  }
}

function saveFlashcards(cards: StudyFlashcard[]): void {
  try {
    localStorage.setItem(FLASHCARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // ignore storage quota errors
  }
}

export const EducationalView: React.FC<EducationalViewProps> = ({
  user,
  firebaseUid = null,
  studyRooms = [],
  activeStudyRoomId = null,
  onJoinStudyRoom,
  onLeaveStudyRoom,
  onCreateStudyRoom,
  studyGroups,
  discussions,
  people,
  readingGoals,
  onSaveReadingGoals,
  focusMode: sharedFocusMode,
  focusDurationSeconds: sharedFocusDurationSeconds,
  focusSeconds: sharedFocusSeconds,
  focusRunning,
  onSetFocusMode,
  onSetFocusDuration,
  onToggleFocusTimer,
  onResetFocusTimer,
  onOpenFocusMode,
  onToggleStudyGroup,
  onToggleUpvote,
  onAddDiscussion,
  onUpdateDiscussion,
  onDeleteDiscussion,
  onAddReply,
  onUpdateReply,
  onDeleteReply,
  onLoadReplies,
  onToggleConnect,
  onStartMessage,
  onOpenMemberProfile,
}) => {
  const [activeTab, setActiveTab] = useState<EduTab>('server');
  const [expandedId, setExpandedId] = useState<string | null>(discussions[0]?.id ?? null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [showAskForm, setShowAskForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Distributed Systems');
  const [newBody, setNewBody] = useState('');
  const [askError, setAskError] = useState<string | null>(null);

  // Search & filter state
  const [cohortQuery, setCohortQuery] = useState('');
  const [cohortLevel, setCohortLevel] = useState<CohortLevelFilter>('All');
  const [qaQuery, setQaQuery] = useState('');
  const [qaSort, setQaSort] = useState<QASort>('votes');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [partnerQuery, setPartnerQuery] = useState('');

  // Inline edit states for own threads and replies
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [editThreadTitle, setEditThreadTitle] = useState('');
  const [editThreadSubject, setEditThreadSubject] = useState('Distributed Systems');
  const [editThreadBody, setEditThreadBody] = useState('');
  const [editingReply, setEditingReply] = useState<{ threadId: string; replyId: string } | null>(null);
  const [editReplyText, setEditReplyText] = useState('');

  // Active recall flashcards (localStorage persisted)
  const [flashcards, setFlashcards] = useState<StudyFlashcard[]>(() => loadFlashcards());
  const [activeDeckFilter, setActiveDeckFilter] = useState<string>('All');
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [showNewCardForm, setShowNewCardForm] = useState(false);
  const [newCardDeck, setNewCardDeck] = useState('Distributed Systems');
  const [newCardPrompt, setNewCardPrompt] = useState('');
  const [newCardAnswer, setNewCardAnswer] = useState('');

  // Fallback local timer state when shared props aren't passed
  const [localMode, setLocalMode] = useState<FocusTimerMode>('countdown');
  const [localDurationSeconds, setLocalDurationSeconds] = useState<number>(25 * 60);
  const [localSeconds, setLocalSeconds] = useState(25 * 60);
  const [localRunning, setLocalRunning] = useState(false);
  const [showCustomTimer, setShowCustomTimer] = useState(false);
  const [localGoals, setLocalGoals] = useState<ReadingGoal[]>([]);
  const [newGoalText, setNewGoalText] = useState('');

  const mode = sharedFocusMode ?? localMode;
  const durationSeconds = sharedFocusDurationSeconds ?? localDurationSeconds;
  const seconds = sharedFocusSeconds ?? localSeconds;
  const running = focusRunning ?? localRunning;
  const goals = readingGoals ?? localGoals;

  useEffect(() => {
    saveFlashcards(flashcards);
  }, [flashcards]);

  const updateGoals = (next: ReadingGoal[]) => {
    if (onSaveReadingGoals) onSaveReadingGoals(next);
    else setLocalGoals(next);
  };

  useEffect(() => {
    if (focusRunning !== undefined || !localRunning) return;
    const id = window.setInterval(() => {
      if (localMode === 'stopwatch') {
        setLocalSeconds((prev) => Math.min(Number.MAX_SAFE_INTEGER, prev + 1));
      } else {
        setLocalSeconds((prev) => {
          if (prev <= 1) {
            setLocalRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [localRunning, focusRunning, localMode]);

  const applyTimerDuration = (secs: number) => {
    setShowCustomTimer(false);
    if (onSetFocusDuration) {
      onSetFocusDuration(secs);
      return;
    }
    setLocalRunning(false);
    setLocalMode('countdown');
    setLocalDurationSeconds(secs);
    setLocalSeconds(secs);
  };

  const applyTimerMode = (nextMode: FocusTimerMode) => {
    setShowCustomTimer(false);
    if (onSetFocusMode) {
      onSetFocusMode(nextMode);
      return;
    }
    setLocalRunning(false);
    setLocalMode(nextMode);
    setLocalSeconds(nextMode === 'stopwatch' ? 0 : localDurationSeconds);
  };

  const handleToggleTimer = () => {
    if (onToggleFocusTimer) {
      onToggleFocusTimer();
      return;
    }
    if (localMode === 'countdown' && localSeconds === 0) setLocalSeconds(localDurationSeconds);
    setLocalRunning((prev) => !prev);
  };

  const handleResetTimer = () => {
    if (onResetFocusTimer) {
      onResetFocusTimer();
      return;
    }
    setLocalRunning(false);
    setLocalSeconds(localMode === 'stopwatch' ? 0 : localDurationSeconds);
  };

  const formattedTime = formatFocusClock(seconds);

  // Smooth SVG progress ring math
  const timerProgress = useMemo(() => {
    if (mode === 'stopwatch') {
      return (seconds % 3600) / 3600;
    }
    if (durationSeconds <= 0) return 0;
    return Math.min(1, Math.max(0, 1 - seconds / durationSeconds));
  }, [mode, seconds, durationSeconds]);

  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - timerProgress);

  const resolveAvatar = (authorId?: string, stored?: string) => {
    if (stored) return stored;
    if (authorId && authorId === firebaseUid) return user?.avatarUrl || undefined;
    return authorId ? people.find((p) => p.id === authorId)?.avatarUrl : undefined;
  };

  const studyPartners = useMemo(
    () => people.filter((p) => p.departments.includes('educational')),
    [people]
  );

  const enrolledCount = useMemo(
    () => studyGroups.filter((g) => g.joined).length,
    [studyGroups]
  );

  const totalStudying = useMemo(
    () => studyRooms.reduce((sum, r) => sum + (r.participants || 0), 0),
    [studyRooms]
  );

  const goalsDone = useMemo(() => goals.filter((g) => g.done).length, [goals]);
  const goalPct = goals.length > 0 ? Math.round((goalsDone / goals.length) * 100) : 0;

  const filteredCohorts = useMemo(() => {
    const q = cohortQuery.trim().toLowerCase();
    return studyGroups.filter((g) => {
      if (cohortLevel === 'Enrolled' && !g.joined) return false;
      if (cohortLevel !== 'All' && cohortLevel !== 'Enrolled' && g.level !== cohortLevel) {
        return false;
      }
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.subject.toLowerCase().includes(q) ||
        g.nextTopic.toLowerCase().includes(q) ||
        g.lead.toLowerCase().includes(q)
      );
    });
  }, [studyGroups, cohortLevel, cohortQuery]);

  const filterSubjects = useMemo(() => {
    const set = new Set<string>(SUBJECT_OPTIONS);
    discussions.forEach((d) => {
      if (d.subject) set.add(d.subject);
    });
    return ['All', ...Array.from(set)];
  }, [discussions]);

  const filteredDiscussions = useMemo(() => {
    const q = qaQuery.trim().toLowerCase();
    const list = discussions.filter((d) => {
      if (subjectFilter !== 'All' && d.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.excerpt.toLowerCase().includes(q) ||
        d.subject.toLowerCase().includes(q) ||
        d.author.toLowerCase().includes(q)
      );
    });
    const sorted = [...list];
    if (qaSort === 'votes') {
      sorted.sort((a, b) => b.upvotes - a.upvotes);
    } else if (qaSort === 'notes') {
      sorted.sort(
        (a, b) => (b.replyCount ?? b.replies.length) - (a.replyCount ?? a.replies.length)
      );
    }
    return sorted;
  }, [discussions, subjectFilter, qaQuery, qaSort]);

  const filteredPartners = useMemo(() => {
    const q = partnerQuery.trim().toLowerCase();
    if (!q) return studyPartners;
    return studyPartners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.studyFocus || '').toLowerCase().includes(q) ||
        (p.learningGoal || '').toLowerCase().includes(q)
    );
  }, [studyPartners, partnerQuery]);

  // Flashcards derived state
  const deckOptions = useMemo(() => {
    const set = new Set<string>(SUBJECT_OPTIONS);
    flashcards.forEach((c) => {
      if (c.deck) set.add(c.deck);
    });
    return ['All', ...Array.from(set)];
  }, [flashcards]);

  const activeDeckCards = useMemo(
    () =>
      activeDeckFilter === 'All'
        ? flashcards
        : flashcards.filter((c) => c.deck === activeDeckFilter),
    [flashcards, activeDeckFilter]
  );

  const safeCardIndex = activeDeckCards.length > 0 ? cardIndex % activeDeckCards.length : 0;
  const currentCard = activeDeckCards[safeCardIndex] ?? null;
  const masteredCount = useMemo(
    () => flashcards.filter((c) => c.mastered).length,
    [flashcards]
  );

  // Keyboard navigation while on the Flashcards tab
  useEffect(() => {
    if (activeTab !== 'flashcards' || activeDeckCards.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setCardFlipped((f) => !f);
      } else if (e.key === 'ArrowRight') {
        setCardFlipped(false);
        setCardIndex((i) => (i + 1) % activeDeckCards.length);
      } else if (e.key === 'ArrowLeft') {
        setCardFlipped(false);
        setCardIndex((i) => (i - 1 + activeDeckCards.length) % activeDeckCards.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, activeDeckCards.length]);

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newGoalText.trim();
    if (!text) return;
    updateGoals([{ id: `g-${Date.now()}`, text, done: false }, ...goals]);
    setNewGoalText('');
  };

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) {
      setAskError('Add both a question title and context before publishing.');
      return;
    }
    setAskError(null);
    onAddDiscussion(newTitle.trim(), newSubject, newBody.trim());
    setNewTitle('');
    setNewBody('');
    setShowAskForm(false);
    setSubjectFilter('All');
    setActiveTab('discussions');
  };

  const handleSendReply = (discussionId: string) => {
    const text = (replyDrafts[discussionId] || '').trim();
    if (!text) return;
    onAddReply(discussionId, text);
    setReplyDrafts((prev) => ({ ...prev, [discussionId]: '' }));
  };

  const handleCreateFlashcard = (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = newCardPrompt.trim();
    const answer = newCardAnswer.trim();
    if (!prompt || !answer) return;
    const created: StudyFlashcard = {
      id: `fc-${Date.now()}`,
      deck: newCardDeck,
      prompt,
      answer,
      mastered: false,
    };
    setFlashcards((prev) => [created, ...prev]);
    setActiveDeckFilter('All');
    setCardIndex(0);
    setCardFlipped(false);
    setNewCardPrompt('');
    setNewCardAnswer('');
    setShowNewCardForm(false);
  };

  const handleShuffleCards = () => {
    setCardFlipped(false);
    setCardIndex(0);
    setFlashcards((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
  };

  const handleRateCard = (mastered: boolean) => {
    if (!currentCard) return;
    setFlashcards((prev) =>
      prev.map((c) => (c.id === currentCard.id ? { ...c, mastered } : c))
    );
    setCardFlipped(false);
    if (activeDeckCards.length > 1) {
      setCardIndex((i) => (i + 1) % activeDeckCards.length);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      {/* Atmospheric Study Studio Hero Banner (hidden inside live study room for maximum cam space) */}
      {!(activeTab === 'server' && activeStudyRoomId) && (
        <section className="relative rounded-2xl overflow-hidden border border-line bg-neutral-950 text-white min-h-[210px] flex flex-col justify-end p-5 sm:p-8">
        <SafeImage
          src={MEDIA_ASSETS.deptEducational}
          alt="Quiet study library and notebooks"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
          fallbackTitle="Study"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/30" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-white/75 inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" strokeWidth={2} />
              <span>02 · Study</span>
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-4xl tracking-[-0.025em] leading-[1.08] text-white">
              Silent-cam study server.
            </h1>
            <p className="text-sm text-white/80 leading-relaxed max-w-xl">
              Study live with students from everywhere. Turn on your camera, pin desks, share notes, and stay quietly focused—mics stay muted at all times.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('server');
                  if (!activeStudyRoomId && studyRooms.length > 0 && onJoinStudyRoom) {
                    const available = studyRooms.filter(
                      (r) => (r.participants || 0) < (r.capacity || 24)
                    );
                    const activePool = available.filter((r) => (r.participants || 0) > 0);
                    const pool = activePool.length > 0 ? activePool : available;
                    const pick = pool[Math.floor(Math.random() * pool.length)];
                    if (pick) onJoinStudyRoom(pick.id);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-black rounded-lg hover:bg-neutral-200 transition-colors cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>{activeStudyRoomId ? 'Open active desk' : 'Join random desk'}</span>
              </button>
              {onOpenFocusMode && (
                <button
                  type="button"
                  onClick={onOpenFocusMode}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-white/30 text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Focus mode</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('discussions');
                  setShowAskForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-white/30 text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ask Q&A</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-white/75 tabular-nums">
            <span>{totalStudying} studying live</span>
            <span aria-hidden="true">·</span>
            <span>{studyRooms.length} silent rooms</span>
            <span aria-hidden="true">·</span>
            <span>{studyGroups.length} cohorts</span>
            <span aria-hidden="true">·</span>
            <span>{goalsDone}/{goals.length} goals</span>
          </div>
        </div>
      </section>
      )}

      {/* Clean Underline Workspace Tabs */}
      <nav
        aria-label="Study sections"
        className="flex items-center gap-6 sm:gap-8 border-b border-line text-sm overflow-x-auto thin-scroll"
      >
        {(
          [
            { id: 'server', label: 'Study Server', count: totalStudying, Icon: Video },
            { id: 'groups', label: 'Cohorts', count: studyGroups.length, Icon: BookOpen },
            { id: 'discussions', label: 'Q&A', count: discussions.length, Icon: MessageSquare },
            { id: 'flashcards', label: 'Flashcards', count: flashcards.length, Icon: Layers },
            { id: 'partners', label: 'Partners', count: studyPartners.length, Icon: Users },
          ] as const
        ).map(({ id, label, count, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`pb-3 inline-flex items-center gap-1.5 font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-brand text-accent'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              <span className="font-mono text-xs opacity-70 tabular-nums">{count}</span>
            </button>
          );
        })}
      </nav>

      {/* Full-width Live Silent-Cam Study Server Stage */}
      {activeTab === 'server' && user && (
        <StudyServerPanel
          user={user}
          firebaseUid={firebaseUid}
          studyRooms={studyRooms}
          activeRoomId={activeStudyRoomId}
          focusClock={formattedTime}
          focusRunning={running}
          onJoinRoom={(roomId) => onJoinStudyRoom?.(roomId)}
          onLeaveRoom={(roomId) => onLeaveStudyRoom?.(roomId)}
          onCreateRoom={onCreateStudyRoom}
          onOpenMemberProfile={onOpenMemberProfile}
        />
      )}

      {/* Asymmetric Reading Desk */}
      <div
        className={
          activeTab === 'server'
            ? 'space-y-5'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
        }
      >
        {/* Left Study Rail: Progress Ring Timer + Goals + Snapshot */}
        <aside
          className={
            activeTab === 'server'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start'
              : 'lg:col-span-4 xl:col-span-3 space-y-5 lg:sticky lg:top-[76px]'
          }
        >
          {/* Focus Timer with Live SVG Progress Ring */}
          <section className="bg-card border border-line rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                {mode === 'stopwatch' ? (
                  <InfinityIcon className="w-3.5 h-3.5" />
                ) : (
                  <Timer className="w-3.5 h-3.5" />
                )}
                <span>Focus Timer</span>
              </span>
              {onOpenFocusMode && (
                <button
                  type="button"
                  onClick={onOpenFocusMode}
                  title="Open distraction-free Focus mode"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-line text-[11px] font-medium text-body hover:text-ink hover:bg-subtle transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>Focus</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1 text-xs">
              {[
                { label: '15m', secs: 15 * 60 },
                { label: '25m', secs: 25 * 60 },
                { label: '50m', secs: 50 * 60 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyTimerDuration(preset.secs)}
                  className={`px-2 py-1 rounded-md font-mono text-[11px] tabular-nums cursor-pointer transition-colors ${
                    mode === 'countdown' && durationSeconds === preset.secs && !showCustomTimer
                      ? 'bg-accent-soft text-accent font-semibold'
                      : 'text-muted hover:text-ink hover:bg-subtle'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowCustomTimer((prev) => !prev)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  showCustomTimer
                    ? 'bg-accent-soft text-accent'
                    : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                <SlidersHorizontal className="w-2.5 h-2.5" />
                <span>Custom</span>
              </button>
              <button
                type="button"
                onClick={() => applyTimerMode('stopwatch')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  mode === 'stopwatch'
                    ? 'bg-accent-soft text-accent font-semibold'
                    : 'text-muted hover:text-ink hover:bg-subtle'
                }`}
              >
                <InfinityIcon className="w-3 h-3" />
                <span>No limit</span>
              </button>
            </div>

            {showCustomTimer && (
              <CustomDurationEditor
                compact
                initialSeconds={durationSeconds}
                onApply={applyTimerDuration}
                onCancel={() => setShowCustomTimer(false)}
              />
            )}

            {/* Circular Progress Ring Dial */}
            <div className="flex flex-col items-center justify-center py-1">
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 156 156" aria-hidden="true">
                  <circle
                    cx="78"
                    cy="78"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    className="text-line/70"
                  />
                  <circle
                    cx="78"
                    cy="78"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className={`transition-all duration-500 ${
                      running ? 'text-accent' : 'text-ink/50'
                    }`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                  <p
                    className={`font-mono font-bold tracking-tight text-ink tabular-nums ${
                      formattedTime.length > 7
                        ? 'text-lg'
                        : formattedTime.length > 5
                          ? 'text-xl'
                          : 'text-3xl'
                    }`}
                  >
                    {formattedTime}
                  </p>
                  <p className="text-[10px] text-muted mt-1 leading-tight">
                    {mode === 'stopwatch'
                      ? running
                        ? 'Counting up'
                        : 'Hourly chime'
                      : running
                        ? 'In progress'
                        : seconds === 0
                          ? 'Complete'
                          : formatDurationLabel(durationSeconds)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTimer}
                className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer"
              >
                {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {running
                    ? 'Pause'
                    : mode === 'countdown' && seconds === 0
                      ? 'Restart'
                      : 'Start sprint'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleResetTimer}
                aria-label="Reset timer"
                className="h-10 w-10 inline-flex items-center justify-center border border-line text-body hover:text-ink rounded-lg hover:bg-subtle cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* Today's Reading Checklist with Progress Bar */}
          <section className="bg-card border border-line rounded-2xl p-5 space-y-3.5">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display font-semibold text-sm text-ink">
                  Reading checklist
                </h2>
                <span className="text-xs font-mono text-muted tabular-nums">
                  {goalsDone}/{goals.length}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
                <div
                  className="h-full bg-brand transition-all duration-300"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>

            <form onSubmit={handleAddGoal} className="flex items-center gap-1.5">
              <input
                type="text"
                value={newGoalText}
                onChange={(e) => setNewGoalText(e.target.value)}
                placeholder="Add chapter or goal..."
                aria-label="Add reading goal"
                className="flex-1 min-w-0 h-9 px-3 text-xs bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newGoalText.trim()}
                aria-label="Add goal"
                className="h-9 w-9 inline-flex items-center justify-center bg-brand text-brand-fg rounded-lg hover:bg-brand-hover disabled:opacity-45 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>

            {goals.length === 0 ? (
              <p className="text-xs text-muted py-1.5 leading-relaxed">
                Break today&apos;s reading into small checkable goals.
              </p>
            ) : (
              <div className="divide-y divide-divider">
                {goals.map((goal) => (
                  <div key={goal.id} className="py-2.5 flex items-start gap-2 group">
                    <button
                      type="button"
                      onClick={() =>
                        updateGoals(
                          goals.map((g) => (g.id === goal.id ? { ...g, done: !g.done } : g))
                        )
                      }
                      className="flex-1 min-w-0 flex items-start gap-2.5 text-left cursor-pointer"
                    >
                      {goal.done ? (
                        <CheckSquare className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-muted group-hover:text-ink shrink-0 mt-0.5" />
                      )}
                      <span
                        className={`text-xs leading-relaxed break-words ${
                          goal.done ? 'line-through text-muted' : 'text-body group-hover:text-ink'
                        }`}
                      >
                        {goal.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateGoals(goals.filter((g) => g.id !== goal.id))}
                      aria-label="Remove goal"
                      className="p-0.5 text-muted hover:text-rose-600 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {goalsDone > 0 && (
              <button
                type="button"
                onClick={() => updateGoals(goals.filter((g) => !g.done))}
                className="text-[11px] font-medium text-muted hover:text-ink cursor-pointer"
              >
                Clear {goalsDone} completed
              </button>
            )}
          </section>

          {/* Quiet Desk Snapshot */}
          <section className="bg-card border border-line rounded-2xl p-5 grid grid-cols-2 gap-4">
            <div className="space-y-0.5">
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {enrolledCount}
              </p>
              <p className="text-[11px] text-muted">Enrolled cohorts</p>
            </div>
            <div className="space-y-0.5">
              <p className="font-mono text-xl font-bold text-ink tabular-nums">
                {masteredCount}/{flashcards.length}
              </p>
              <p className="text-[11px] text-muted">Cards mastered</p>
            </div>
          </section>
        </aside>

        {/* Right Main Workspace */}
        {activeTab !== 'server' && (
          <section className="lg:col-span-8 xl:col-span-9 space-y-5">
          {/* ─── COHORTS TAB ─────────────────────────────────────────── */}
          {activeTab === 'groups' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={cohortQuery}
                    onChange={(e) => setCohortQuery(e.target.value)}
                    placeholder="Search cohorts or topics..."
                    aria-label="Search cohorts"
                    className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-lg text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
                  {(['All', 'Enrolled', 'Foundations', 'Intermediate', 'Advanced'] as const).map(
                    (lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setCohortLevel(lvl)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          cohortLevel === lvl
                            ? 'bg-brand text-brand-fg border-brand'
                            : 'bg-card border-line text-body hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        {lvl}
                      </button>
                    )
                  )}
                </div>
              </div>

              {filteredCohorts.length === 0 ? (
                <div className="bg-card border border-line rounded-2xl p-10 text-center text-sm text-muted">
                  No matching study cohorts found. Try another filter or ask a question in Q&amp;A.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredCohorts.map((group) => (
                    <article
                      key={group.id}
                      className={`bg-card border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                        group.joined
                          ? 'border-accent-line'
                          : 'border-line hover:border-line-strong'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                          <span className="font-semibold text-accent">{group.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{group.level}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{group.members} learners</span>
                        </div>
                        <h3 className="font-display font-bold text-lg tracking-[-0.015em] text-ink leading-snug">
                          {group.name}
                        </h3>
                        <div className="rounded-lg bg-subtle px-3.5 py-2.5 space-y-0.5">
                          <p className="text-[10px] font-mono uppercase tracking-wider text-muted">
                            Next session
                          </p>
                          <p className="text-xs font-medium text-ink leading-relaxed">
                            {group.nextTopic}
                          </p>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-divider flex items-center justify-between gap-3">
                        <div className="min-w-0 text-xs text-muted truncate">
                          <span>{group.cadence}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="text-body">{group.lead}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleStudyGroup(group.id)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            group.joined
                              ? 'bg-accent-soft text-accent border border-accent-line hover:bg-subtle'
                              : 'bg-brand text-brand-fg hover:bg-brand-hover'
                          }`}
                        >
                          {group.joined && <Check className="w-3.5 h-3.5" />}
                          <span>{group.joined ? 'Enrolled' : 'Enroll'}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ─── Q&A TAB ─────────────────────────────────────────────── */}
          {activeTab === 'discussions' && (
            <div className="space-y-4">
              {showAskForm && (
                <form
                  onSubmit={handleSubmitQuestion}
                  className="bg-card border border-accent-line rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm text-ink">
                      New seminar question or reading note
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAskError(null);
                        setShowAskForm(false);
                      }}
                      className="text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Concise question title"
                      className="sm:col-span-2 h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                    <select
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      aria-label="Subject"
                      className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:outline-none"
                    >
                      {SUBJECT_OPTIONS.map((subj) => (
                        <option key={subj}>{subj}</option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={newBody}
                    onChange={(e) => setNewBody(e.target.value)}
                    placeholder="Provide context, chapter page numbers, or assumptions..."
                    className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted">
                      {askError ? (
                        <span className="text-rose-600">{askError}</span>
                      ) : !newTitle.trim() || !newBody.trim() ? (
                        'Enter both a title and context to publish.'
                      ) : (
                        ''
                      )}
                    </span>
                    <button
                      type="submit"
                      disabled={!newTitle.trim() || !newBody.trim()}
                      className="px-4 py-2 text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                    >
                      Publish question
                    </button>
                  </div>
                </form>
              )}

              {/* Search + Sort Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={qaQuery}
                    onChange={(e) => setQaQuery(e.target.value)}
                    placeholder="Search questions or authors..."
                    aria-label="Search questions"
                    className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-lg text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="inline-flex items-center gap-0.5 p-1 bg-subtle border border-line rounded-lg self-start">
                  {(
                    [
                      ['votes', 'Top voted'],
                      ['newest', 'Newest'],
                      ['notes', 'Most notes'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setQaSort(id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        qaSort === id ? 'bg-card text-ink border border-line' : 'text-muted hover:text-ink border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject filter controls */}
              <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
                {filterSubjects.map((subject) => (
                  <button
                    key={subject}
                    type="button"
                    onClick={() => setSubjectFilter(subject)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      subjectFilter === subject
                        ? 'bg-brand text-brand-fg border-brand'
                        : 'bg-card border-line text-body hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {subject}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {filteredDiscussions.length === 0 ? (
                  <div className="bg-card border border-line rounded-2xl p-10 text-center space-y-3 text-sm text-muted">
                    <p>No matching questions found.</p>
                    <button
                      type="button"
                      onClick={() => setShowAskForm(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ask a question</span>
                    </button>
                  </div>
                ) : (
                  filteredDiscussions.map((thread) => {
                    const isExpanded = expandedId === thread.id;
                    const isMine = Boolean(firebaseUid && thread.authorId === firebaseUid);
                    const isEditingThis = editingThreadId === thread.id;
                    const replyCount = thread.replyCount ?? thread.replies.length;
                    return (
                      <article
                        key={thread.id}
                        className={`bg-card border rounded-2xl p-5 sm:p-6 space-y-4 transition-colors ${
                          isExpanded ? 'border-line-strong' : 'border-line'
                        }`}
                      >
                        <div className="flex items-start gap-3 sm:gap-4">
                          <button
                            type="button"
                            onClick={() => onToggleUpvote(thread.id)}
                            aria-label={`Upvote (${thread.upvotes})`}
                            className={`flex flex-col items-center justify-center w-11 py-2 rounded-lg border shrink-0 cursor-pointer transition-colors ${
                              thread.upvoted
                                ? 'bg-accent-soft border-accent-line text-accent'
                                : 'bg-subtle border-line text-body hover:text-ink hover:border-line-strong'
                            }`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" strokeWidth={2.2} />
                            <span className="text-xs font-mono font-semibold tabular-nums">
                              {thread.upvotes}
                            </span>
                          </button>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                              <div className="flex flex-wrap items-center gap-x-2">
                                <span className="font-semibold text-accent">{thread.subject}</span>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  disabled={isMine || !onOpenMemberProfile || !thread.authorId}
                                  onClick={() =>
                                    thread.authorId && onOpenMemberProfile?.(thread.authorId)
                                  }
                                  className="enabled:hover:text-ink enabled:cursor-pointer"
                                >
                                  {thread.author}
                                </button>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{thread.time}</span>
                              </div>
                              {isMine && !isEditingThis && (onUpdateDiscussion || onDeleteDiscussion) && (
                                <div className="flex items-center gap-2">
                                  {onUpdateDiscussion && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingThreadId(thread.id);
                                        setEditThreadTitle(thread.title);
                                        setEditThreadSubject(thread.subject);
                                        setEditThreadBody(thread.excerpt);
                                      }}
                                      aria-label="Edit question"
                                      className="text-muted hover:text-ink cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {onDeleteDiscussion && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteDiscussion(thread.id)}
                                      aria-label="Delete question"
                                      className="text-muted hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {isEditingThis ? (
                              <div className="space-y-2 pt-1">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="text"
                                    value={editThreadTitle}
                                    onChange={(e) => setEditThreadTitle(e.target.value)}
                                    className="sm:col-span-2 h-8 px-2.5 text-sm bg-input border border-line rounded-md text-ink focus:outline-none focus:border-line-strong"
                                  />
                                  <select
                                    value={editThreadSubject}
                                    onChange={(e) => setEditThreadSubject(e.target.value)}
                                    className="h-8 px-2.5 text-xs bg-input border border-line rounded-md text-ink focus:outline-none"
                                  >
                                    {SUBJECT_OPTIONS.map((subj) => (
                                      <option key={subj}>{subj}</option>
                                    ))}
                                  </select>
                                </div>
                                <textarea
                                  rows={2}
                                  value={editThreadBody}
                                  onChange={(e) => setEditThreadBody(e.target.value)}
                                  className="w-full p-2.5 text-sm bg-input border border-line rounded-md text-ink focus:outline-none focus:border-line-strong resize-none"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!editThreadTitle.trim() || !editThreadBody.trim()) return;
                                      onUpdateDiscussion?.(thread.id, {
                                        title: editThreadTitle.trim(),
                                        subject: editThreadSubject,
                                        excerpt: editThreadBody.trim(),
                                      });
                                      setEditingThreadId(null);
                                    }}
                                    className="px-3 py-1 text-xs font-semibold bg-brand text-brand-fg rounded-md cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingThreadId(null)}
                                    className="px-2 py-1 text-xs text-muted hover:text-ink cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <h3 className="font-display font-bold text-base sm:text-lg text-ink leading-snug">
                                  {thread.title}
                                </h3>
                                <p className="text-sm text-body leading-relaxed max-w-[68ch]">
                                  {thread.excerpt}
                                </p>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const next = isExpanded ? null : thread.id;
                                setExpandedId(next);
                                if (next) onLoadReplies?.(next);
                              }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline pt-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span className="tabular-nums">
                                {isExpanded
                                  ? 'Hide notes'
                                  : `${replyCount} ${replyCount === 1 ? 'note' : 'notes'}`}
                              </span>
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="pt-4 border-t border-divider space-y-3 sm:pl-15">
                            {thread.replies.length === 0 ? (
                              <p className="text-xs text-muted">
                                No notes yet. Share your takeaway or a reference below.
                              </p>
                            ) : (
                              thread.replies.map((reply) => {
                                const isMyReply = Boolean(firebaseUid && reply.authorId === firebaseUid);
                                const isEditingThisReply =
                                  editingReply?.threadId === thread.id &&
                                  editingReply?.replyId === reply.id;
                                return (
                                  <div
                                    key={reply.id}
                                    className="flex items-start gap-3 group rounded-xl bg-subtle/60 p-3"
                                  >
                                    <button
                                      type="button"
                                      disabled={isMyReply || !onOpenMemberProfile || !reply.authorId}
                                      onClick={() =>
                                        reply.authorId && onOpenMemberProfile?.(reply.authorId)
                                      }
                                      className="shrink-0 enabled:cursor-pointer"
                                    >
                                      <Avatar
                                        name={reply.author}
                                        initials={reply.authorInitials}
                                        src={resolveAvatar(reply.authorId, reply.authorAvatar)}
                                        toneClass={reply.authorTone}
                                        size="xs"
                                      />
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-baseline justify-between gap-2">
                                        <p className="text-xs text-muted">
                                          <span className="font-semibold text-ink">{reply.author}</span> ·{' '}
                                          {reply.time}
                                          {reply.editedAt ? ' · edited' : ''}
                                        </p>
                                        {isMyReply &&
                                          !isEditingThisReply &&
                                          (onUpdateReply || onDeleteReply) && (
                                            <div className="flex items-center gap-1.5 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                              {onUpdateReply && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setEditingReply({
                                                      threadId: thread.id,
                                                      replyId: reply.id,
                                                    });
                                                    setEditReplyText(reply.content);
                                                  }}
                                                  aria-label="Edit note"
                                                  className="text-muted hover:text-ink cursor-pointer"
                                                >
                                                  <Pencil className="w-3 h-3" />
                                                </button>
                                              )}
                                              {onDeleteReply && (
                                                <button
                                                  type="button"
                                                  onClick={() => onDeleteReply(thread.id, reply.id)}
                                                  aria-label="Delete note"
                                                  className="text-muted hover:text-rose-600 cursor-pointer"
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                </button>
                                              )}
                                            </div>
                                          )}
                                      </div>
                                      {isEditingThisReply ? (
                                        <div className="flex items-center gap-1.5 mt-1">
                                          <input
                                            type="text"
                                            value={editReplyText}
                                            onChange={(e) => setEditReplyText(e.target.value)}
                                            className="flex-1 min-w-0 h-7 px-2 text-xs bg-input border border-line rounded text-ink focus:outline-none focus:border-line-strong"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              if (!editReplyText.trim()) return;
                                              onUpdateReply?.(
                                                thread.id,
                                                reply.id,
                                                editReplyText.trim()
                                              );
                                              setEditingReply(null);
                                            }}
                                            className="px-2 py-1 text-[11px] font-semibold bg-brand text-brand-fg rounded cursor-pointer"
                                          >
                                            Save
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingReply(null)}
                                            className="px-1.5 py-1 text-[11px] text-muted hover:text-ink cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      ) : (
                                        <p className="text-sm text-body mt-0.5 leading-relaxed break-words">
                                          {reply.content}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={replyDrafts[thread.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [thread.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSendReply(thread.id);
                                  }
                                }}
                                placeholder="Contribute a note or reference..."
                                className="flex-1 min-w-0 h-9 px-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSendReply(thread.id)}
                                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Add</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ─── FLASHCARDS TAB (Active Recall Deck) ─────────────────── */}
          {activeTab === 'flashcards' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
                  {deckOptions.map((deck) => (
                    <button
                      key={deck}
                      type="button"
                      onClick={() => {
                        setActiveDeckFilter(deck);
                        setCardIndex(0);
                        setCardFlipped(false);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        activeDeckFilter === deck
                          ? 'bg-brand text-brand-fg border-brand'
                          : 'bg-card border-line text-body hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      {deck}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleShuffleCards}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-line bg-card text-body hover:text-ink hover:bg-subtle rounded-lg cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewCardForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New card</span>
                  </button>
                </div>
              </div>

              {showNewCardForm && (
                <form
                  onSubmit={handleCreateFlashcard}
                  className="bg-card border border-accent-line rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm text-ink">
                      Create active-recall flashcard
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowNewCardForm(false)}
                      className="text-xs text-muted hover:text-ink cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <select
                    value={newCardDeck}
                    onChange={(e) => setNewCardDeck(e.target.value)}
                    aria-label="Deck topic"
                    className="h-9 px-3 text-xs bg-input border border-line rounded-lg text-ink focus:outline-none"
                  >
                    {SUBJECT_OPTIONS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newCardPrompt}
                    onChange={(e) => setNewCardPrompt(e.target.value)}
                    placeholder="Front prompt / question..."
                    className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={newCardAnswer}
                    onChange={(e) => setNewCardAnswer(e.target.value)}
                    placeholder="Back answer / concise explanation..."
                    className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!newCardPrompt.trim() || !newCardAnswer.trim()}
                      className="px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
                    >
                      Save card
                    </button>
                  </div>
                </form>
              )}

              {currentCard ? (
                <div className="space-y-4">
                  {/* Tactile Click-to-Flip Study Card */}
                  <button
                    type="button"
                    onClick={() => setCardFlipped((f) => !f)}
                    className={`w-full min-h-[260px] rounded-2xl border p-7 sm:p-10 text-left flex flex-col justify-between transition-all cursor-pointer ${
                      cardFlipped
                        ? 'bg-subtle border-accent-line'
                        : 'bg-card border-line hover:border-line-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono text-muted w-full">
                      <span>
                        {currentCard.deck} · {cardFlipped ? 'Answer' : 'Prompt'}
                      </span>
                      <span className="tabular-nums">
                        {safeCardIndex + 1} / {activeDeckCards.length}
                        {currentCard.mastered ? ' · Mastered' : ''}
                      </span>
                    </div>

                    <p
                      className={`my-6 font-display font-bold tracking-[-0.02em] leading-snug ${
                        cardFlipped
                          ? 'text-lg sm:text-xl text-body'
                          : 'text-xl sm:text-2xl text-ink'
                      }`}
                    >
                      {cardFlipped ? currentCard.answer : currentCard.prompt}
                    </p>

                    <div className="flex items-center justify-between text-xs text-muted w-full">
                      <span>
                        {cardFlipped ? 'Click to flip back' : 'Click or press Space to reveal answer'}
                      </span>
                      <span>← → navigate</span>
                    </div>
                  </button>

                  {/* Card Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCardFlipped(false);
                          setCardIndex(
                            (i) => (i - 1 + activeDeckCards.length) % activeDeckCards.length
                          );
                        }}
                        aria-label="Previous card"
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-line bg-card text-body hover:text-ink hover:bg-subtle cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCardFlipped(false);
                          setCardIndex((i) => (i + 1) % activeDeckCards.length);
                        }}
                        aria-label="Next card"
                        className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-line bg-card text-body hover:text-ink hover:bg-subtle cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRateCard(false)}
                        className="px-4 py-2 text-xs font-semibold rounded-lg border border-line bg-card text-body hover:text-ink hover:bg-subtle cursor-pointer"
                      >
                        Review again
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRateCard(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Got it</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Card Index */}
                  <div className="bg-card border border-line rounded-2xl divide-y divide-divider">
                    <div className="px-4 py-2.5 flex items-center justify-between text-xs text-muted">
                      <span>Cards in view ({activeDeckCards.length})</span>
                      {masteredCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFlashcards((prev) => prev.map((c) => ({ ...c, mastered: false })))
                          }
                          className="hover:text-ink cursor-pointer"
                        >
                          Reset mastery
                        </button>
                      )}
                    </div>
                    {activeDeckCards.map((card, idx) => (
                      <div
                        key={card.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 ${
                          idx === safeCardIndex ? 'bg-subtle/70' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setCardIndex(idx);
                            setCardFlipped(false);
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-ink truncate">{card.prompt}</p>
                          <p className="text-[11px] text-muted truncate">
                            {card.deck}
                            {card.mastered ? ' · Mastered' : ''}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFlashcards((prev) => prev.filter((c) => c.id !== card.id));
                            setCardFlipped(false);
                          }}
                          aria-label="Delete flashcard"
                          className="p-1 text-muted hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-card border border-line rounded-2xl p-10 text-center space-y-3 text-sm text-muted">
                  <p>No flashcards in this deck yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowNewCardForm(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add your first card</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ─── PARTNERS TAB ────────────────────────────────────────── */}
          {activeTab === 'partners' && (
            <div className="space-y-4">
              <div className="relative max-w-sm">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={partnerQuery}
                  onChange={(e) => setPartnerQuery(e.target.value)}
                  placeholder="Search partners by topic or goal..."
                  aria-label="Search study partners"
                  className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-lg text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
                />
              </div>

              {filteredPartners.length === 0 ? (
                <div className="bg-card border border-line rounded-2xl p-10 text-center text-sm text-muted">
                  No matching study partners found right now.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPartners.map((person) => (
                    <article
                      key={person.id}
                      className="bg-card border border-line rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMemberProfile?.(person.id)}
                        disabled={!onOpenMemberProfile}
                        className="flex items-start gap-3.5 min-w-0 text-left enabled:cursor-pointer enabled:hover:opacity-85 transition-opacity"
                      >
                        <Avatar
                          name={person.name}
                          initials={person.initials}
                          src={person.avatarUrl}
                          toneClass={person.avatarTone}
                          size="md"
                        />
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-sm font-bold text-ink truncate">{person.name}</h3>
                          <p className="text-xs font-semibold text-accent truncate">
                            {person.studyFocus || 'General Studies'}
                          </p>
                          <p className="text-xs text-body leading-relaxed line-clamp-2">
                            {person.learningGoal || 'Weekly reading & accountability sprints.'}
                          </p>
                        </div>
                      </button>

                      <div className="pt-3 border-t border-divider flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onStartMessage(person.id)}
                          className="flex-1 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
                        >
                          Request session
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleConnect(person.id)}
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-semibold border border-line text-body hover:text-ink hover:bg-subtle rounded-lg cursor-pointer"
                        >
                          {person.connected && <Check className="w-3.5 h-3.5" />}
                          <span>{person.connected ? 'Friend' : 'Add friend'}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
          </section>
        )}
      </div>
    </div>
  );
};
