/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { MemberProfileModal } from './components/common/MemberProfileModal';
import {
  BLAST_RING_SIZE,
  ThemeBlastOverlay,
  type ThemeBlast,
} from './components/common/ThemeBlastOverlay';
import {
  isDarkTheme,
  isValidTheme,
  THEME_OPTIONS,
  type ThemeMode,
} from './components/common/ThemeSwitcher';
import { BlockUserModal } from './components/common/BlockUserModal';
import {
  MemberActionMenu,
  type MemberMenuAnchor,
} from './components/common/MemberActionMenu';
import { ReportUserModal } from './components/common/ReportUserModal';
import { ToastStack, type ToastItem, type ToastTone } from './components/common/ToastStack';
import { FocusModeOverlay } from './components/common/FocusModeOverlay';
import { WelcomeTourModal } from './components/common/WelcomeTourModal';
import { DmCallOverlay } from './components/messages/DmCallOverlay';
import { AppShell } from './components/layout/AppShell';
import { AuthView } from './components/views/AuthView';
import { ChillingView } from './components/views/ChillingView';
import { DashboardView } from './components/views/DashboardView';
import { EducationalView } from './components/views/EducationalView';
import { LandingView } from './components/views/LandingView';
import { MessagesView } from './components/views/MessagesView';
import { NotificationsView } from './components/views/NotificationsView';
import { OnboardingView } from './components/views/OnboardingView';
import { ProfessionalView } from './components/views/ProfessionalView';
import { ProfileView } from './components/views/ProfileView';
import { SettingsView } from './components/views/SettingsView';
import { SocialView } from './components/views/SocialView';
import {
  ALWAYS_ON_LOUNGE_VCS,
  ALWAYS_ON_STUDY_ROOMS,
  INITIAL_SETTINGS,
  INITIAL_USER_PROFILE,
} from './data/seedData';
import { useDmCall, type DmCallRecord } from './hooks/useDmCall';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  compressImageToDataUrl,
  MAX_POST_IMAGES,
  readVideoDuration,
  uploadVideoToStorage,
  validateVideoFile,
} from './lib/mediaUpload';
import {
  applyCustomThemeVars,
  clearCustomThemeVars,
  loadCustomPalette,
  saveCustomPalette,
  type CustomThemePalette,
} from './lib/customTheme';
import {
  formatFocusClock,
  loadFocusTimerPrefs,
  playFocusAlarm,
  saveFocusTimerPrefs,
  unlockFocusAudio,
  type FocusAlarmSound,
  type FocusTimerMode,
} from './lib/focusTimer';
import {
  addDiscussionReplyDoc,
  addPostCommentDoc,
  createCheckInDoc,
  createDiscussionDoc,
  createNotificationDoc,
  createOpportunityDoc,
  createPostDoc,
  createProjectDoc,
  createRoomDoc,
  createUserReportDoc,
  DEFAULT_ROOM_SETTINGS,
  deleteCheckInDoc,
  deleteCommentDoc,
  deleteDiscussionDoc,
  deleteNotificationDoc,
  deletePostDoc,
  deleteReplyDoc,
  deleteRoomDoc,
  deriveInitials,
  ensureUserDocs,
  formatRelativeTime,
  formatRelativeTimeMs,
  formatShortClock,
  formatTimeLeft,
  getOrCreateConversationDoc,
  joinRoomSeat,
  leaveRoomSeat,
  loadPostMediaDocs,
  markNotificationReadDoc,
  markNotificationsReadBatch,
  pickAvatarTone,
  respondNotificationRequestDoc,
  saveOpportunityNotesDoc,
  saveReadConvTimestampsDoc,
  saveReadingGoalsDoc,
  saveTourCompletedDoc,
  saveUserListField,
  saveUserProfileDocs,
  saveUserSettingsDoc,
  seedStarterWorkspace,
  sendDirectMessageDoc,
  toggleCheckInReactionDoc,
  toggleDiscussionVoteDoc,
  toggleFollowDoc,
  toggleMembershipDoc,
  togglePostLikeDoc,
  updateCommentDoc,
  updateDiscussionDoc,
  updatePostDoc,
  updateReplyDoc,
  updateRoomDoc,
  type FollowUserSummary,
} from './lib/meldkinDb';
import type { CreateCheckInInput } from './components/views/SpaceCheckIns';
import type {
  ActivitySummaryItem,
  AppRoute,
  AuthMode,
  CasualCommunity,
  ChatMessage,
  CheckInCardTone,
  Conversation,
  DepartmentId,
  DiscussionReply,
  EducationalDiscussion,
  EntertainmentPick,
  GamingSquad,
  HangoutRoom,
  NotificationItem,
  PersonProfile,
  ProfessionalOpportunity,
  ProfessionalProject,
  ReadingGoal,
  ReportReason,
  SocialComment,
  SocialCommunity,
  SocialPost,
  SpaceCheckIn,
  StudyGroup,
  UserProfile,
  UserSettings,
} from './types/ecosystem';

interface TimedDoc {
  createdAtMs: number;
  hasPendingWrites?: boolean;
}

type RawRoom = HangoutRoom & TimedDoc & { hostId: string };
type RawDiscussion = EducationalDiscussion & TimedDoc;
type RawPost = SocialPost & TimedDoc;
type RawOpportunity = ProfessionalOpportunity & TimedDoc;
type RawConversation = Conversation & TimedDoc & { updatedAtMs: number; otherUid: string; lastMessage: string; lastSenderId: string };
type RawNotification = NotificationItem & TimedDoc & { actorId: string };

const ROUTE_PATHS: Record<AppRoute, string> = {
  landing: '/',
  auth: '/auth',
  onboarding: '/onboarding',
  dashboard: '/home',
  chilling: '/lounge',
  educational: '/study',
  social: '/social',
  professional: '/work',
  profile: '/profile',
  messages: '/messages',
  notifications: '/notifications',
  settings: '/settings',
};

function getRouteFromPath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/learn') return 'educational';
  const match = (Object.entries(ROUTE_PATHS) as [AppRoute, string][]).find(
    ([, path]) => path === clean
  );
  return match ? match[0] : 'landing';
}

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export default function App() {
  const [route, setRouteState] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? getRouteFromPath(window.location.pathname) : 'landing'
  );
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<MemberMenuAnchor | null>(null);
  const [reportPersonId, setReportPersonId] = useState<string | null>(null);
  const [blockConfirmPersonId, setBlockConfirmPersonId] = useState<string | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number; ts: number }>({
    x: 0,
    y: 0,
    ts: 0,
  });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY, ts: Date.now() };
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  const handleOpenMemberMenu = useCallback((personId: string) => {
    if (!personId) return;
    const now = Date.now();
    let x = lastPointerRef.current.x;
    let y = lastPointerRef.current.y;
    if (now - lastPointerRef.current.ts > 650 || (x === 0 && y === 0)) {
      const rect = document.activeElement?.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        x = rect.left + Math.min(rect.width, 40);
        y = rect.bottom;
      } else {
        x = window.innerWidth / 2;
        y = window.innerHeight / 3;
      }
    }
    setMenuAnchor({ personId, x, y });
  }, []);

  const pushToast = useCallback((tone: ToastTone, message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setRoute = useCallback((next: AppRoute, opts?: { replace?: boolean }) => {
    setRouteState(next);
    if (typeof window !== 'undefined') {
      const targetPath = ROUTE_PATHS[next] || '/';
      if (window.location.pathname !== targetPath) {
        const search =
          next === 'auth' ||
          next === 'onboarding' ||
          next === 'chilling' ||
          next === 'educational' ||
          next === 'social'
            ? window.location.search
            : '';
        if (opts?.replace) {
          window.history.replaceState({}, '', `${targetPath}${search}`);
        } else {
          window.history.pushState({}, '', `${targetPath}${search}`);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setRouteState(getRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Shared Focus Timer (persists across Study & Home views, unlimited duration + open stopwatch)
  const initialFocusPrefs = useMemo(() => loadFocusTimerPrefs(), []);
  const [focusMode, setFocusMode] = useState<FocusTimerMode>(initialFocusPrefs.mode);
  const [focusDurationSeconds, setFocusDurationSeconds] = useState<number>(
    initialFocusPrefs.durationSeconds
  );
  const [focusSeconds, setFocusSeconds] = useState<number>(
    initialFocusPrefs.mode === 'stopwatch' ? 0 : initialFocusPrefs.durationSeconds
  );
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const [focusLabel, setFocusLabel] = useState<string>(initialFocusPrefs.label);
  const [focusSoundEnabled, setFocusSoundEnabled] = useState<boolean>(
    initialFocusPrefs.soundEnabled
  );
  const [focusAlarmSound, setFocusAlarmSound] = useState<FocusAlarmSound>(
    initialFocusPrefs.alarmSound
  );
  const [focusHourlyAlertEnabled, setFocusHourlyAlertEnabled] = useState<boolean>(
    initialFocusPrefs.hourlyAlertEnabled
  );
  const [focusOverlayOpen, setFocusOverlayOpen] = useState<boolean>(false);
  const focusLastTickRef = useRef<number | null>(null);
  const focusSecondsRef = useRef<number>(focusSeconds);
  const focusLastHourRef = useRef<number>(0);
  const originalDocTitleRef = useRef<string>(
    typeof document !== 'undefined' ? document.title : 'MELDKIN'
  );

  useEffect(() => {
    focusSecondsRef.current = focusSeconds;
  }, [focusSeconds]);

  useEffect(() => {
    saveFocusTimerPrefs({
      mode: focusMode,
      durationSeconds: focusDurationSeconds,
      label: focusLabel,
      soundEnabled: focusSoundEnabled,
      alarmSound: focusAlarmSound,
      hourlyAlertEnabled: focusHourlyAlertEnabled,
    });
  }, [
    focusMode,
    focusDurationSeconds,
    focusLabel,
    focusSoundEnabled,
    focusAlarmSound,
    focusHourlyAlertEnabled,
  ]);

  useEffect(() => {
    if (!focusRunning) {
      focusLastTickRef.current = null;
      return;
    }
    focusLastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const last = focusLastTickRef.current ?? now;
      const elapsed = Math.floor((now - last) / 1000);
      if (elapsed < 1) return;
      focusLastTickRef.current = last + elapsed * 1000;

      if (focusMode === 'stopwatch') {
        const next = Math.min(Number.MAX_SAFE_INTEGER, focusSecondsRef.current + elapsed);
        focusSecondsRef.current = next;
        setFocusSeconds(next);

        const completedHours = Math.floor(next / 3600);
        if (completedHours > focusLastHourRef.current) {
          focusLastHourRef.current = completedHours;
          if (focusSoundEnabled && focusHourlyAlertEnabled) {
            playFocusAlarm(focusAlarmSound, 'hourly');
          }
          pushToast(
            'success',
            completedHours === 1
              ? '1 hour completed in your focus session.'
              : `${completedHours} hours completed in your focus session.`
          );
        }
      } else {
        const next = focusSecondsRef.current - elapsed;
        if (next <= 0) {
          focusSecondsRef.current = 0;
          setFocusSeconds(0);
          setFocusRunning(false);
          if (focusSoundEnabled) {
            playFocusAlarm(focusAlarmSound, 'complete');
          }
          pushToast('success', 'Focus session complete. Take a short break.');
        } else {
          focusSecondsRef.current = next;
          setFocusSeconds(next);
        }
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [
    focusRunning,
    focusMode,
    focusSoundEnabled,
    focusAlarmSound,
    focusHourlyAlertEnabled,
    pushToast,
  ]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (focusRunning || focusOverlayOpen) {
      const tag = focusLabel.trim() ? focusLabel.trim() : 'Focus';
      document.title = `${formatFocusClock(focusSeconds)} · ${tag} — MELDKIN`;
    } else {
      document.title = originalDocTitleRef.current;
    }
  }, [focusRunning, focusOverlayOpen, focusSeconds, focusLabel]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = originalDocTitleRef.current;
      }
    };
  }, []);

  const handleSetFocusMode = useCallback(
    (nextMode: FocusTimerMode) => {
      setFocusRunning(false);
      setFocusMode(nextMode);
      const nextSeconds = nextMode === 'stopwatch' ? 0 : focusDurationSeconds;
      focusSecondsRef.current = nextSeconds;
      focusLastHourRef.current = 0;
      setFocusSeconds(nextSeconds);
    },
    [focusDurationSeconds]
  );

  const handleSetFocusDuration = useCallback((seconds: number) => {
    const safe = Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(seconds)));
    setFocusRunning(false);
    setFocusMode('countdown');
    setFocusDurationSeconds(safe);
    focusSecondsRef.current = safe;
    focusLastHourRef.current = 0;
    setFocusSeconds(safe);
  }, []);

  const handleAddFocusSeconds = useCallback((delta: number) => {
    const add = Math.floor(delta);
    if (!Number.isFinite(add) || add <= 0) return;
    setFocusDurationSeconds((prev) => Math.min(Number.MAX_SAFE_INTEGER, prev + add));
    const next = Math.min(Number.MAX_SAFE_INTEGER, focusSecondsRef.current + add);
    focusSecondsRef.current = next;
    setFocusSeconds(next);
  }, []);

  const handleToggleFocusTimer = useCallback(() => {
    unlockFocusAudio();
    setFocusRunning((running) => {
      if (!running) {
        if (focusMode === 'countdown' && focusSecondsRef.current <= 0) {
          focusSecondsRef.current = focusDurationSeconds;
          setFocusSeconds(focusDurationSeconds);
        }
        focusLastTickRef.current = Date.now();
        return true;
      }
      return false;
    });
  }, [focusMode, focusDurationSeconds]);

  const handleResetFocusTimer = useCallback(() => {
    setFocusRunning(false);
    const next = focusMode === 'stopwatch' ? 0 : focusDurationSeconds;
    focusSecondsRef.current = next;
    focusLastHourRef.current = 0;
    setFocusSeconds(next);
  }, [focusMode, focusDurationSeconds]);

  const handleToggleFocusSound = useCallback(() => {
    unlockFocusAudio();
    setFocusSoundEnabled((prev) => !prev);
  }, []);

  const handleChangeFocusAlarmSound = useCallback((sound: FocusAlarmSound) => {
    unlockFocusAudio();
    setFocusAlarmSound(sound);
    setFocusSoundEnabled(true);
  }, []);

  const handleToggleFocusHourlyAlert = useCallback(() => {
    unlockFocusAudio();
    if (!focusSoundEnabled) {
      setFocusSoundEnabled(true);
      setFocusHourlyAlertEnabled(true);
      return;
    }
    setFocusHourlyAlertEnabled((prev) => !prev);
  }, [focusSoundEnabled]);

  const handleOpenFocusOverlay = useCallback(() => {
    setFocusOverlayOpen(true);
  }, []);

  const handleCloseFocusOverlay = useCallback(() => {
    setFocusOverlayOpen(false);
  }, []);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('meldkin-theme');
      if (isValidTheme(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const [customPalette, setCustomPalette] = useState<CustomThemePalette>(() => loadCustomPalette());

  const applyThemeToDom = (nextTheme: ThemeMode, palette?: CustomThemePalette) => {
    const root = document.documentElement;
    root.classList.remove(
      'dark',
      'warm',
      'yuzu',
      'guava',
      'plum',
      'matcha',
      'espresso',
      'wildstyle',
      'cyanriot',
      'spraybomb',
      'neonalley',
      'custom'
    );
    if (nextTheme === 'custom') {
      const active = palette ?? loadCustomPalette();
      applyCustomThemeVars(active);
      root.classList.add('custom');
      if (active.base === 'dark') {
        root.classList.add('dark');
      }
      saveCustomPalette(active);
    } else {
      clearCustomThemeVars();
      if (isDarkTheme(nextTheme)) {
        root.classList.add('dark');
      }
      if (nextTheme !== 'light' && nextTheme !== 'dark') {
        root.classList.add(nextTheme);
      }
    }
    try {
      localStorage.setItem('meldkin-theme', nextTheme);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    applyThemeToDom(theme, customPalette);
  }, [theme, customPalette]);

  const [themeBlast, setThemeBlast] = useState<ThemeBlast | null>(null);
  const blastSwapTimerRef = useRef<number | null>(null);
  const blastShakeClearRef = useRef<number | null>(null);
  const blastClearTimerRef = useRef<number | null>(null);
  const blastSeqRef = useRef(0);
  const activeVtRef = useRef<{ finished: Promise<void>; ready: Promise<void>; skipTransition?: () => void } | null>(null);

  useEffect(() => {
    return () => {
      if (blastSwapTimerRef.current) window.clearTimeout(blastSwapTimerRef.current);
      if (blastShakeClearRef.current) window.clearTimeout(blastShakeClearRef.current);
      if (blastClearTimerRef.current) window.clearTimeout(blastClearTimerRef.current);
      activeVtRef.current?.skipTransition?.();
      document.documentElement.classList.remove('theme-blasting', 'theme-blast-captured');
      document.getElementById('root')?.classList.remove('theme-page-shake');
    };
  }, []);

  const handleThemeChange = (nextTheme: ThemeMode, nextCustom?: CustomThemePalette) => {
    if (nextTheme === theme && nextTheme !== 'custom') return;
    const effectiveCustom =
      nextTheme === 'custom' ? nextCustom ?? customPalette : undefined;
    if (effectiveCustom) {
      saveCustomPalette(effectiveCustom);
    }

    const presetOpt = THEME_OPTIONS.find((o) => o.id === nextTheme) ?? THEME_OPTIONS[0];
    const blastCanvas = effectiveCustom ? effectiveCustom.canvas : presetOpt.canvasSwatch;
    const blastAccent = effectiveCustom ? effectiveCustom.brand : presetOpt.accentSwatch;
    if (blastSwapTimerRef.current) window.clearTimeout(blastSwapTimerRef.current);
    if (blastShakeClearRef.current) window.clearTimeout(blastShakeClearRef.current);
    if (blastClearTimerRef.current) window.clearTimeout(blastClearTimerRef.current);
    activeVtRef.current?.skipTransition?.();
    activeVtRef.current = null;
    document.documentElement.classList.remove('theme-blasting', 'theme-blast-captured');
    document.getElementById('root')?.classList.remove('theme-page-shake');

    const mySeq = ++blastSeqRef.current;
    const blastId = Date.now();

    // Phase 1: Drop the missile while keeping the entire website 100% on the old theme
    setThemeBlast({
      id: blastId,
      phase: 'drop',
      canvas: blastCanvas,
      accent: blastAccent,
    });

    // Phase 2: Exact impact — spread the new theme strictly inside the expanding blast ring
    blastSwapTimerRef.current = window.setTimeout(() => {
      if (blastSeqRef.current !== mySeq) return;

      const docWithVt = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
          skipTransition?: () => void;
        };
      };

      const playFallbackBlast = () => {
        if (effectiveCustom) setCustomPalette(effectiveCustom);
        setTheme(nextTheme);
        setThemeBlast({
          id: blastId,
          phase: 'blastFallback',
          canvas: blastCanvas,
          accent: blastAccent,
        });
        const rootEl = document.getElementById('root');
        if (rootEl) {
          void rootEl.offsetWidth;
          rootEl.classList.add('theme-page-shake');
        }
        blastShakeClearRef.current = window.setTimeout(() => {
          document.getElementById('root')?.classList.remove('theme-page-shake');
        }, 520);
        blastClearTimerRef.current = window.setTimeout(() => {
          if (blastSeqRef.current !== mySeq) return;
          setThemeBlast(null);
        }, 900);
      };

      if (typeof docWithVt.startViewTransition !== 'function') {
        playFallbackBlast();
        return;
      }

      const root = document.documentElement;
      let vt: { ready: Promise<void>; finished: Promise<void>; skipTransition?: () => void };
      try {
        vt = docWithVt.startViewTransition(() => {
          root.classList.add('theme-blasting');
          applyThemeToDom(nextTheme, effectiveCustom);
          flushSync(() => {
            if (effectiveCustom) setCustomPalette(effectiveCustom);
            setTheme(nextTheme);
            setThemeBlast({
              id: blastId,
              phase: 'blast',
              canvas: blastCanvas,
              accent: blastAccent,
            });
          });
        });
      } catch {
        root.classList.remove('theme-blasting', 'theme-blast-captured');
        playFallbackBlast();
        return;
      }
      activeVtRef.current = vt;

      const endRadius = Math.hypot(window.innerWidth / 2, window.innerHeight / 2) + 8;
      const ringEndScale = (endRadius * 2) / (BLAST_RING_SIZE * 0.965);
      const waveDuration = 860;
      const waveEasing = 'cubic-bezier(0.22, 1, 0.36, 1)';

      vt.ready
        .then(() => {
          if (blastSeqRef.current !== mySeq) return;
          // Snapshots are already captured — hide the real DOM immediately so teardown never flashes a second blast
          root.classList.add('theme-blast-captured');

          // Reveal the new theme strictly inside the expanding circular shockwave
          root.animate(
            {
              clipPath: [
                'circle(0px at 50% 50%)',
                `circle(${endRadius}px at 50% 50%)`,
              ],
            },
            {
              duration: waveDuration,
              easing: waveEasing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          // Main faded shockwave ring locked pixel-for-pixel to the reveal boundary
          root.animate(
            [
              { transform: 'scale(0)', opacity: 0.92 },
              { opacity: 0.62, offset: 0.5 },
              { transform: `scale(${ringEndScale})`, opacity: 0 },
            ],
            {
              duration: waveDuration,
              easing: waveEasing,
              fill: 'both',
              pseudoElement: '::view-transition-new(meldkin-blast-ring)',
            }
          );

          // Soft secondary echo ring slightly trailing the shockwave
          root.animate(
            [
              { transform: 'scale(0)', opacity: 0.52 },
              { transform: `scale(${ringEndScale * 0.84})`, opacity: 0 },
            ],
            {
              duration: 780,
              delay: 55,
              easing: waveEasing,
              fill: 'both',
              pseudoElement: '::view-transition-new(meldkin-blast-echo)',
            }
          );

          // Compact white-hot impact flash right at the blast core
          root.animate(
            [
              { transform: 'scale(0.3)', opacity: 0.95 },
              { transform: 'scale(1.6)', opacity: 0.72, offset: 0.28 },
              { transform: 'scale(2.15)', opacity: 0 },
            ],
            {
              duration: 420,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(meldkin-blast-flash)',
            }
          );

          // Compact faded smoke puffs lingering slightly at the center impact
          root.animate(
            [
              { transform: 'scale(0.32) translateY(0px)', opacity: 0 },
              { transform: 'scale(1.05) translateY(-4px)', opacity: 0.6, offset: 0.22 },
              { transform: 'scale(1.72) translateY(-22px)', opacity: 0 },
            ],
            {
              duration: 900,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(meldkin-blast-smoke)',
            }
          );

          // Crisp short embers shooting outward from the core
          root.animate(
            [
              { transform: 'scale(0.2)', opacity: 0.96 },
              { transform: 'scale(1.35)', opacity: 0.75, offset: 0.45 },
              { transform: 'scale(2.25)', opacity: 0 },
            ],
            {
              duration: 560,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              fill: 'both',
              pseudoElement: '::view-transition-new(meldkin-blast-sparks)',
            }
          );

          // Realistic whole-website damped thrust recoil shaking old & new together seamlessly
          root.animate(
            [
              { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
              { transform: 'translate3d(0, 12px, 0) rotate(-0.35deg)', offset: 0.1 },
              { transform: 'translate3d(-7px, -7px, 0) rotate(0.3deg)', offset: 0.22 },
              { transform: 'translate3d(6px, 6px, 0) rotate(-0.22deg)', offset: 0.34 },
              { transform: 'translate3d(-5px, -4px, 0) rotate(0.18deg)', offset: 0.48 },
              { transform: 'translate3d(3px, 3px, 0) rotate(-0.1deg)', offset: 0.62 },
              { transform: 'translate3d(-2px, -2px, 0) rotate(0.05deg)', offset: 0.76 },
              { transform: 'translate3d(1px, 1px, 0) rotate(0deg)', offset: 0.9 },
              { transform: 'translate3d(0, 0, 0) rotate(0deg)' },
            ],
            {
              duration: 500,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-image-pair(root)',
            }
          );
        })
        .catch(() => {
          // ignore aborted transitions
        });

      vt.finished
        .catch(() => {
          // ignore aborted transitions
        })
        .finally(() => {
          if (blastSeqRef.current !== mySeq) return;
          activeVtRef.current = null;
          flushSync(() => {
            setThemeBlast(null);
          });
          root.classList.remove('theme-blasting', 'theme-blast-captured');
        });
    }, 600);
  };

  // Auth & profile hydration state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [collectionsLoaded, setCollectionsLoaded] = useState(false);
  const [seedingData, setSeedingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isNewUser, setIsNewUser] = useState(false);
  const [visitCount, setVisitCount] = useState(1);
  const [tourCompleted, setTourCompleted] = useState(true);
  const [showTour, setShowTour] = useState(false);

  const [user, setUser] = useState<UserProfile>(INITIAL_USER_PROFILE);
  const [settings, setSettings] = useState<UserSettings>(INITIAL_SETTINGS);

  // Per-user list fields (persisted in users/{uid})
  const [connections, setConnections] = useState<string[]>([]);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [savedEntertainmentIds, setSavedEntertainmentIds] = useState<string[]>([]);
  const [savedOpportunityIds, setSavedOpportunityIds] = useState<string[]>([]);
  const [appliedOpportunityIds, setAppliedOpportunityIds] = useState<string[]>([]);
  const [requestedProjectIds, setRequestedProjectIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [readingGoals, setReadingGoals] = useState<ReadingGoal[]>([]);
  const [opportunityNotes, setOpportunityNotes] = useState<Record<string, string>>({});

  // Per-user membership / toggle sets (hydrated once per item ID from subcollections)
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [joinedStudyGroupIds, setJoinedStudyGroupIds] = useState<Set<string>>(() => new Set());
  const [joinedSquadIds, setJoinedSquadIds] = useState<Set<string>>(() => new Set());
  const [joinedCommunityIds, setJoinedCommunityIds] = useState<Set<string>>(() => new Set());
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(() => new Set());
  const [reactedCheckInIds, setReactedCheckInIds] = useState<Set<string>>(() => new Set());
  const [upvotedDiscussionIds, setUpvotedDiscussionIds] = useState<Set<string>>(() => new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(() => new Set());
  const [followerIds, setFollowerIds] = useState<Set<string>>(() => new Set());
  const [selfFollowersCount, setSelfFollowersCount] = useState<number>(0);

  // Live Firestore collections
  const [rawPeople, setRawPeople] = useState<PersonProfile[]>([]);
  const [rawRooms, setRawRooms] = useState<RawRoom[]>([]);
  const [rawSquads, setRawSquads] = useState<GamingSquad[]>([]);
  const [rawEntertainment, setRawEntertainment] = useState<EntertainmentPick[]>([]);
  const [rawCasualCommunities, setRawCasualCommunities] = useState<CasualCommunity[]>([]);
  const [rawSocialCommunities, setRawSocialCommunities] = useState<SocialCommunity[]>([]);
  const [rawStudyGroups, setRawStudyGroups] = useState<StudyGroup[]>([]);
  const [rawDiscussions, setRawDiscussions] = useState<RawDiscussion[]>([]);
  const [rawPosts, setRawPosts] = useState<RawPost[]>([]);
  const [rawCheckIns, setRawCheckIns] = useState<SpaceCheckIn[]>([]);
  const [rawProjects, setRawProjects] = useState<ProfessionalProject[]>([]);
  const [rawOpportunities, setRawOpportunities] = useState<RawOpportunity[]>([]);
  const [rawConversations, setRawConversations] = useState<RawConversation[]>([]);
  const [rawNotifications, setRawNotifications] = useState<RawNotification[]>([]);
  const [freshlyReadNotifIds, setFreshlyReadNotifIds] = useState<Set<string>>(() => new Set());
  const markingReadNotifIdsRef = useRef<Set<string>>(new Set());
  const notifiedLikePostIdsRef = useRef<Set<string>>(new Set());

  // Live subcollections
  const [postCommentsById, setPostCommentsById] = useState<Record<string, SocialComment[]>>({});
  const [postMediaById, setPostMediaById] = useState<Record<string, string[]>>({});
  const [loadingMediaById, setLoadingMediaById] = useState<Record<string, boolean>>({});
  const [discussionRepliesById, setDiscussionRepliesById] = useState<Record<string, DiscussionReply[]>>({});
  const [messagesByConvId, setMessagesByConvId] = useState<Record<string, ChatMessage[]>>({});
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [readConvTimestamps, setReadConvTimestamps] = useState<Record<string, number>>({});
  const readConvTimestampsRef = useRef<Record<string, number>>({});
  readConvTimestampsRef.current = readConvTimestamps;

  // Guards to avoid duplicate getDoc hydration reads across snapshots
  const checkedToggleRef = useRef<Set<string>>(new Set());
  const requestedMediaRef = useRef<Set<string>>(new Set());
  const routeRef = useRef<AppRoute>(route);
  routeRef.current = route;
  const activeRoomIdRef = useRef<string | null>(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const uidRef = useRef<string | null>(firebaseUser?.uid ?? null);
  uidRef.current = firebaseUser?.uid ?? null;
  const pendingRoomIdRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('room')
      : null
  );
  const pendingPostIdRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('post')
      : null
  );
  const pendingRouteRef = useRef<AppRoute | null>(
    typeof window !== 'undefined'
      ? (() => {
          const initial = getRouteFromPath(window.location.pathname);
          if (initial !== 'landing' && initial !== 'auth' && initial !== 'onboarding') {
            return initial;
          }
          if (new URLSearchParams(window.location.search).get('post')) {
            return 'social';
          }
          return null;
        })()
      : null
  );
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);

  const uid = firebaseUser?.uid ?? null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [route]);

  const isStudyRoomId = (id: string | null | undefined) => Boolean(id && id.startsWith('study-'));

  // Leave active room when user leaves its matching section so no ghost seat remains
  useEffect(() => {
    if (!activeRoomId || !uid || activeRoomId.startsWith('pending-')) return;
    const isValidRoute = isStudyRoomId(activeRoomId)
      ? route === 'educational'
      : route === 'chilling';
    if (!isValidRoute) {
      const leavingId = activeRoomId;
      setActiveRoomId(null);
      leaveRoomSeat(leavingId, uid).catch(() => {});
    }
  }, [route, activeRoomId, uid]);

  // Clean up seat on tab close / navigation away
  useEffect(() => {
    const onPageHide = () => {
      const roomId = activeRoomIdRef.current;
      const currentUid = uidRef.current;
      if (roomId && currentUid && !roomId.startsWith('pending-')) {
        leaveRoomSeat(roomId, currentUid).catch(() => {});
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, []);

  // 1. Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
      if (!fbUser) {
        setProfileLoaded(false);
        setCollectionsLoaded(false);
        setAuthError(null);
        setRawPeople([]);
        setFollowingIds(new Set());
        setFollowerIds(new Set());
        setSelfFollowersCount(0);
        setRawRooms([]);
        setRawSquads([]);
        setRawEntertainment([]);
        setRawCasualCommunities([]);
        setRawSocialCommunities([]);
        setRawStudyGroups([]);
        setRawDiscussions([]);
        setRawPosts([]);
        setRawCheckIns([]);
        setRawProjects([]);
        setRawOpportunities([]);
        setRawConversations([]);
        setRawNotifications([]);
        setFreshlyReadNotifIds(new Set());
        markingReadNotifIdsRef.current.clear();
        notifiedLikePostIdsRef.current.clear();
        setPostCommentsById({});
        setPostMediaById({});
        setLoadingMediaById({});
        setDiscussionRepliesById({});
        setMessagesByConvId({});
        setActiveRoomId(null);
        setActiveConversationId(null);
        setJoinedStudyGroupIds(new Set());
        setJoinedSquadIds(new Set());
        setJoinedCommunityIds(new Set());
        setLikedPostIds(new Set());
        setReactedCheckInIds(new Set());
        setUpvotedDiscussionIds(new Set());
        checkedToggleRef.current.clear();
        requestedMediaRef.current.clear();
        if (routeRef.current !== 'landing' && routeRef.current !== 'auth') {
          setRoute('landing');
        }
      }
    });
    return () => unsub();
  }, []);

  // 2. Load/provision user profile docs on sign-in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;
    setProfileLoaded(false);
    setAuthError(null);

    ensureUserDocs(firebaseUser)
      .then((res) => {
        if (cancelled) return;
        setUser(res.profile);
        setSettings(res.settings);
        setConnections(res.connections);
        setBlockedUserIds(res.blockedUserIds);
        setSavedEntertainmentIds(res.savedEntertainmentIds);
        setSavedOpportunityIds(res.savedOpportunityIds);
        setAppliedOpportunityIds(res.appliedOpportunityIds);
        setRequestedProjectIds(res.requestedProjectIds);
        setSavedPostIds(res.savedPostIds);
        setReadingGoals(res.readingGoals);
        setReadConvTimestamps(res.readConvTimestamps);
        setOpportunityNotes(res.opportunityNotes);
        setIsNewUser(res.isNew);
        setVisitCount(res.visitCount);
        setTourCompleted(res.tourCompleted);
        setProfileLoaded(true);

        if (routeRef.current === 'auth' || routeRef.current === 'landing') {
          if (!res.onboardingCompleted) {
            routeRef.current = 'onboarding';
            setRoute('onboarding', { replace: true });
          } else if (pendingRoomIdRef.current) {
            const nextRoute: AppRoute = pendingRoomIdRef.current.startsWith('study-')
              ? 'educational'
              : 'chilling';
            routeRef.current = nextRoute;
            setRoute(nextRoute, { replace: true });
          } else if (pendingRouteRef.current) {
            const target = pendingRouteRef.current;
            pendingRouteRef.current = null;
            routeRef.current = target;
            setRoute(target, { replace: true });
          } else {
            routeRef.current = 'dashboard';
            setRoute('dashboard', { replace: true });
            if (!res.tourCompleted) {
              setShowTour(true);
            }
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to initialize account:', err);
        setAuthError('Could not load your account right now. Please sign in again.');
        setProfileLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  // 3. Bounded real-time listeners for community & user-owned collections
  useEffect(() => {
    if (!authReady || !uid || !profileLoaded) return;

    const unsubs: Unsubscribe[] = [];
    let roomsArrived = false;
    let postsArrived = false;
    const markLoaded = () => {
      if (roomsArrived && postsArrived) setCollectionsLoaded(true);
    };

    const hydrateToggle = (key: string, docPath: [string, string, string, string], onExists: () => void) => {
      if (checkedToggleRef.current.has(key)) return;
      checkedToggleRef.current.add(key);
      getDoc(doc(db, docPath[0], docPath[1], docPath[2], docPath[3]))
        .then((snap) => {
          if (snap.exists()) onExists();
        })
        .catch(() => {
          // ignore transient check failures
        });
    };

    // publicProfiles (including live bio & follower/following counts)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'publicProfiles'), where('visibility', '==', 'community'), limit(50)),
        (snap) => {
          const list: PersonProfile[] = [];
          snap.forEach((d) => {
            const data = d.data();
            if (d.id === uid) {
              if (typeof data.followersCount === 'number' && Number.isFinite(data.followersCount)) {
                setSelfFollowersCount(Math.max(0, data.followersCount));
              }
              return;
            }
            const depts = Array.isArray(data.activeDepartments) && data.activeDepartments.length > 0
              ? (data.activeDepartments as DepartmentId[])
              : (['chilling', 'educational', 'social', 'professional'] as DepartmentId[]);
            const bioStr = data.bio ? String(data.bio) : '';
            list.push({
              id: d.id,
              name: String(data.name || 'Member'),
              handle: String(data.handle || '@member'),
              initials: String(data.initials || 'MK'),
              avatarTone: String(data.avatarTone || 'bg-slate-800 text-white'),
              avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
              location: String(data.location || 'Remote'),
              bio: bioStr,
              headline: String(data.headline || bioStr || 'MELDKIN community member'),
              departments: depts,
              mutualConnections: 0,
              professionalTitle: data.professionalTitle ? String(data.professionalTitle) : undefined,
              company: data.company ? String(data.company) : undefined,
              skills: Array.isArray(data.skills) ? data.skills : [],
              socialInterests: Array.isArray(data.interests) ? data.interests : [],
              followersCount:
                typeof data.followersCount === 'number' && Number.isFinite(data.followersCount)
                  ? Math.max(0, data.followersCount)
                  : 0,
              followingCount:
                typeof data.followingCount === 'number' && Number.isFinite(data.followingCount)
                  ? Math.max(0, data.followingCount)
                  : 0,
              postsCount:
                typeof data.postsCount === 'number' && Number.isFinite(data.postsCount)
                  ? Math.max(0, data.postsCount)
                  : 0,
            });
          });
          setRawPeople(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'publicProfiles')
      )
    );

    // Direct live listener on own publicProfile (for exact real-time follower count even >50 members)
    unsubs.push(
      onSnapshot(
        doc(db, 'publicProfiles', uid),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data();
          if (typeof data.followersCount === 'number' && Number.isFinite(data.followersCount)) {
            setSelfFollowersCount(Math.max(0, data.followersCount));
          }
        },
        () => {
          // ignore transient read errors
        }
      )
    );

    // Live following subcollection for instant Follow/Following button states
    unsubs.push(
      onSnapshot(
        query(collection(db, 'publicProfiles', uid, 'following'), limit(200)),
        (snap) => {
          const nextSet = new Set<string>();
          snap.forEach((d) => nextSet.add(d.id));
          setFollowingIds(nextSet);
        },
        () => {
          // ignore transient read errors
        }
      )
    );

    // Live followers subcollection for exact real-time follower count & Follow back state
    unsubs.push(
      onSnapshot(
        query(collection(db, 'publicProfiles', uid, 'followers'), limit(200)),
        (snap) => {
          const nextSet = new Set<string>();
          snap.forEach((d) => nextSet.add(d.id));
          setFollowerIds(nextSet);
        },
        () => {
          // ignore transient read errors
        }
      )
    );

    // rooms
    unsubs.push(
      onSnapshot(
        query(collection(db, 'rooms'), where('visibility', '==', 'community'), limit(50)),
        (snap) => {
          const list: RawRoom[] = [];
          snap.forEach((d) => {
            const data = d.data();
            const hostId = String(data.hostId || '');
            const isBuiltInStudy = ALWAYS_ON_STUDY_ROOMS.some((s) => s.id === d.id);
            const isPermanent = Boolean(
              data.isPermanent || d.id.startsWith('vc-') || isBuiltInStudy
            );
            list.push({
              id: d.id,
              hostId,
              title: String(data.title || 'Hangout Room'),
              host: String(data.hostName || 'Host'),
              category: (data.category as HangoutRoom['category']) || 'Conversation',
              participants: typeof data.memberCount === 'number' ? data.memberCount : 0,
              capacity: typeof data.capacity === 'number' ? data.capacity : 15,
              description: String(data.description || ''),
              scheduledLabel: isPermanent ? 'Always open' : String(data.scheduledLabel || 'Live now'),
              joined: false,
              isAdmin: hostId === uid,
              isPermanent,
              vibe: data.vibe ? String(data.vibe) : undefined,
              settings: data.settings || DEFAULT_ROOM_SETTINGS,
              createdAtMs: toMillis(data.createdAt),
            });
            hydrateToggle(`room:${d.id}`, ['rooms', d.id, 'members', uid], () => {
              const expectedRoute = d.id.startsWith('study-') ? 'educational' : 'chilling';
              const curRoute = routeRef.current;
              const isBootRoute =
                curRoute === 'landing' || curRoute === 'auth' || curRoute === 'onboarding';
              if (
                activeRoomIdRef.current === d.id ||
                pendingRoomIdRef.current === d.id ||
                curRoute === expectedRoute ||
                isBootRoute
              ) {
                setActiveRoomId((cur) => cur || d.id);
              } else {
                // Clear stale ghost seat only when definitely on another app section
                leaveRoomSeat(d.id, uid).catch(() => {});
              }
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawRooms(list);
          if (
            pendingRoomIdRef.current &&
            routeRef.current !== 'landing' &&
            routeRef.current !== 'auth' &&
            routeRef.current !== 'onboarding'
          ) {
            const requestedId = pendingRoomIdRef.current;
            const isStudyTarget = requestedId.startsWith('study-');
            const targetRoute: AppRoute = isStudyTarget ? 'educational' : 'chilling';
            const permFallback =
              ALWAYS_ON_LOUNGE_VCS.find((v) => v.id === requestedId) ||
              ALWAYS_ON_STUDY_ROOMS.find((v) => v.id === requestedId);
            const targetRoom = list.find((r) => r.id === requestedId);
            if (targetRoom || permFallback) {
              const targetId = requestedId;
              const settings = targetRoom?.settings || permFallback?.settings || DEFAULT_ROOM_SETTINGS;
              const isHost = targetRoom?.hostId === uid;
              const capacity = targetRoom?.capacity ?? permFallback?.capacity ?? 15;
              const count = targetRoom?.participants ?? 0;
              pendingRoomIdRef.current = null;
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('room');
                window.history.replaceState({}, '', url.toString());
              }
              if (settings.access === 'locked' && !isHost) {
                pushToast('error', 'That room is currently locked by the host.');
                routeRef.current = targetRoute;
                setRoute(targetRoute);
              } else if (count >= capacity && !isHost) {
                pushToast('error', 'That room is full right now.');
                routeRef.current = targetRoute;
                setRoute(targetRoute);
              } else {
                const shouldMute = isStudyTarget
                  ? true
                  : Boolean(settings.muteOnJoin && !isHost);
                routeRef.current = targetRoute;
                setRoute(targetRoute);
                setActiveRoomId(`pending-${targetId}`);
                joinRoomSeat(targetId, uid, user, shouldMute, {
                  permanentRoom: permFallback,
                })
                  .then(() => {
                    setActiveRoomId(targetId);
                  })
                  .catch((err) => {
                    setActiveRoomId((cur) => (cur === `pending-${targetId}` ? null : cur));
                    const rawMsg = err instanceof Error ? err.message : '';
                    const friendly =
                      rawMsg && !rawMsg.startsWith('{')
                        ? rawMsg
                        : 'Could not join that room. Please try again.';
                    pushToast('error', friendly);
                  });
              }
            }
          }
          roomsArrived = true;
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
      )
    );

    // studyGroups
    unsubs.push(
      onSnapshot(
        query(collection(db, 'studyGroups'), where('visibility', '==', 'community'), limit(40)),
        (snap) => {
          const list: StudyGroup[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              name: String(data.name || 'Study Group'),
              subject: String(data.subject || 'General'),
              level: (data.level as StudyGroup['level']) || 'Intermediate',
              members: typeof data.memberCount === 'number' ? data.memberCount : 0,
              cadence: String(data.cadence || 'Weekly'),
              nextTopic: String(data.nextTopic || ''),
              lead: String(data.leadName || 'Lead'),
              joined: false,
            });
            hydrateToggle(`sg:${d.id}`, ['studyGroups', d.id, 'members', uid], () => {
              setJoinedStudyGroupIds((prev) => new Set(prev).add(d.id));
            });
          });
          setRawStudyGroups(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'studyGroups')
      )
    );

    // discussions
    unsubs.push(
      onSnapshot(
        query(collection(db, 'discussions'), where('visibility', '==', 'community'), limit(40)),
        (snap) => {
          const list: RawDiscussion[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              authorId: String(data.authorId || ''),
              title: String(data.title || 'Discussion'),
              subject: String(data.subject || 'General'),
              author: String(data.authorName || 'Member'),
              authorInitials: String(data.authorInitials || 'MK'),
              authorTone: String(data.authorTone || 'bg-blue-800 text-white'),
              time: formatRelativeTime(data.createdAt as Timestamp | null),
              excerpt: String(data.excerpt || ''),
              upvotes: typeof data.upvoteCount === 'number' ? data.upvoteCount : 0,
              upvoted: false,
              replies: [],
              createdAtMs: toMillis(data.createdAt),
              hasPendingWrites: Boolean(d.metadata.hasPendingWrites || !data.createdAt),
            });
            hydrateToggle(`disc:${d.id}`, ['discussions', d.id, 'votes', uid], () => {
              setUpvotedDiscussionIds((prev) => new Set(prev).add(d.id));
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawDiscussions(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'discussions')
      )
    );

    // posts
    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('visibility', '==', 'community'), limit(120)),
        (snap) => {
          const list: RawPost[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              authorId: String(data.authorId || ''),
              author: String(data.authorName || 'Member'),
              handle: String(data.authorHandle || '@member'),
              authorInitials: String(data.authorInitials || 'MK'),
              authorTone: String(data.authorTone || 'bg-sky-800 text-white'),
              authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
              time: formatRelativeTime(data.createdAt as Timestamp | null),
              topic: String(data.topic || 'Everyday'),
              content: String(data.content || ''),
              image: data.image ? String(data.image) : undefined,
              imageCaption: data.imageCaption ? String(data.imageCaption) : undefined,
              mediaType: (data.mediaType as SocialPost['mediaType']) || undefined,
              mediaCount: typeof data.mediaCount === 'number' ? data.mediaCount : undefined,
              videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
              videoDuration: typeof data.videoDuration === 'number' ? data.videoDuration : undefined,
              likes: typeof data.likeCount === 'number' ? data.likeCount : 0,
              liked: false,
              comments: [],
              saved: false,
              createdAtMs: toMillis(data.createdAt),
              hasPendingWrites: Boolean(d.metadata.hasPendingWrites || !data.createdAt),
            });
            hydrateToggle(`post:${d.id}`, ['posts', d.id, 'likes', uid], () => {
              setLikedPostIds((prev) => new Set(prev).add(d.id));
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawPosts(list);
          if (pendingPostIdRef.current) {
            const targetPostId = pendingPostIdRef.current;
            const found = list.find((p) => p.id === targetPostId);
            if (found) {
              pendingPostIdRef.current = null;
              setHighlightedPostId(targetPostId);
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('post');
                window.history.replaceState({}, '', url.toString());
              }
            }
          }
          postsArrived = true;
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
      )
    );

    // checkIns (24-hour Space Check-ins)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'checkIns'), where('visibility', '==', 'community'), limit(80)),
        (snap) => {
          const now = Date.now();
          const list: SpaceCheckIn[] = [];
          snap.forEach((d) => {
            const data = d.data();
            const expiresAtMs = Number(data.expiresAtMs || 0);
            if (expiresAtMs <= now) return;
            list.push({
              id: d.id,
              authorId: String(data.authorId || ''),
              authorName: String(data.authorName || 'Member'),
              authorHandle: String(data.authorHandle || '@member'),
              authorInitials: String(data.authorInitials || 'MK'),
              authorTone: String(data.authorTone || 'bg-slate-800 text-white'),
              authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
              department: (data.department as DepartmentId) || 'social',
              mood: String(data.mood || 'Right now'),
              note: String(data.note || ''),
              image: data.imageDataUrl
                ? String(data.imageDataUrl)
                : data.image
                  ? String(data.image)
                  : undefined,
              cardTone: (data.cardTone as CheckInCardTone) || 'obsidian',
              actionLabel: data.actionLabel ? String(data.actionLabel) : undefined,
              actionRoute: data.actionRoute as SpaceCheckIn['actionRoute'],
              actionRoomId: data.actionRoomId ? String(data.actionRoomId) : undefined,
              expiresAtMs,
              createdAtMs: toMillis(data.createdAt),
              time: formatRelativeTime(data.createdAt as Timestamp | null),
              timeLeft: formatTimeLeft(expiresAtMs),
              reactionCount: typeof data.reactionCount === 'number' ? data.reactionCount : 0,
              reacted: false,
            });
            hydrateToggle(`checkin:${d.id}`, ['checkIns', d.id, 'reactions', uid], () => {
              setReactedCheckInIds((prev) => new Set(prev).add(d.id));
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawCheckIns(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'checkIns')
      )
    );

    // squads
    unsubs.push(
      onSnapshot(
        query(collection(db, 'squads'), where('visibility', '==', 'community'), limit(30)),
        (snap) => {
          const list: GamingSquad[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              title: String(data.title || 'Squad'),
              game: String(data.game || ''),
              platform: (data.platform as GamingSquad['platform']) || 'Cross-play',
              members: typeof data.memberCount === 'number' ? data.memberCount : 0,
              maxMembers: typeof data.maxMembers === 'number' ? data.maxMembers : 4,
              style: String(data.style || ''),
              schedule: String(data.schedule || ''),
              joined: false,
            });
            hydrateToggle(`sq:${d.id}`, ['squads', d.id, 'members', uid], () => {
              setJoinedSquadIds((prev) => new Set(prev).add(d.id));
            });
          });
          setRawSquads(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'squads')
      )
    );

    // entertainmentPicks
    unsubs.push(
      onSnapshot(
        query(collection(db, 'entertainmentPicks'), where('visibility', '==', 'community'), limit(30)),
        (snap) => {
          const list: EntertainmentPick[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              title: String(data.title || ''),
              type: (data.type as EntertainmentPick['type']) || 'Film',
              creator: String(data.creator || ''),
              year: typeof data.year === 'number' ? data.year : 2024,
              note: String(data.note || ''),
              recommendedBy: String(data.recommendedBy || 'Member'),
              saved: false,
            });
          });
          setRawEntertainment(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'entertainmentPicks')
      )
    );

    // communities (chilling + social)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'communities'), where('visibility', '==', 'community'), limit(40)),
        (snap) => {
          const casual: CasualCommunity[] = [];
          const social: SocialCommunity[] = [];
          snap.forEach((d) => {
            const data = d.data();
            const dept = String(data.department || 'social');
            if (dept === 'chilling') {
              casual.push({
                id: d.id,
                name: String(data.name || ''),
                members: typeof data.memberCount === 'number' ? data.memberCount : 0,
                topic: String(data.topic || 'General'),
                description: String(data.description || ''),
                recentActivity: String(data.recentActivity || 'Active'),
                joined: false,
              });
            } else {
              social.push({
                id: d.id,
                name: String(data.name || ''),
                category: String(data.topic || 'General'),
                members: typeof data.memberCount === 'number' ? data.memberCount : 0,
                description: String(data.description || ''),
                joined: false,
              });
            }
            hydrateToggle(`comm:${d.id}`, ['communities', d.id, 'members', uid], () => {
              setJoinedCommunityIds((prev) => new Set(prev).add(d.id));
            });
          });
          setRawCasualCommunities(casual);
          setRawSocialCommunities(social);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'communities')
      )
    );

    // projects
    unsubs.push(
      onSnapshot(
        query(collection(db, 'projects'), where('visibility', '==', 'community'), limit(30)),
        (snap) => {
          const list: ProfessionalProject[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              title: String(data.title || 'Project'),
              lead: String(data.leadName || 'Lead'),
              stage: (data.stage as ProfessionalProject['stage']) || 'Discovery',
              commitment: String(data.commitment || ''),
              skillsNeeded: Array.isArray(data.skillsNeeded) ? data.skillsNeeded : [],
              summary: String(data.summary || ''),
              teamCount: typeof data.teamCount === 'number' ? data.teamCount : 1,
              requested: false,
            });
          });
          setRawProjects(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'projects')
      )
    );

    // opportunities
    unsubs.push(
      onSnapshot(
        query(collection(db, 'opportunities'), where('visibility', '==', 'community'), limit(30)),
        (snap) => {
          const list: RawOpportunity[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              title: String(data.title || 'Opportunity'),
              organization: String(data.organization || ''),
              location: String(data.location || 'Remote'),
              type: (data.type as ProfessionalOpportunity['type']) || 'Full-time',
              compensation: String(data.compensation || ''),
              posted: formatRelativeTime(data.createdAt as Timestamp | null),
              skills: Array.isArray(data.skills) ? data.skills : [],
              description: String(data.description || ''),
              saved: false,
              applied: false,
              createdAtMs: toMillis(data.createdAt),
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawOpportunities(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'opportunities')
      )
    );

    // conversations (participant-only)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'conversations'), where('participantIds', 'array-contains', uid), limit(30)),
        (snap) => {
          const list: RawConversation[] = [];
          snap.forEach((d) => {
            const data = d.data();
            const participantIds: string[] = Array.isArray(data.participantIds) ? data.participantIds : [];
            const otherUid = participantIds.find((p) => p !== uid) || uid;
            const profiles = (data.participantProfiles || {}) as Record<
              string,
              { name?: string; initials?: string; tone?: string; avatarUrl?: string }
            >;
            const otherProfile = profiles[otherUid] || {};
            const lastMessage = String(data.lastMessage || '');
            const updatedAtMs = toMillis(data.updatedAt);
            const lastSenderId = String(data.lastSenderId || '');
            list.push({
              id: d.id,
              personId: otherUid,
              otherUid,
              personName: String(otherProfile.name || 'Member'),
              personInitials: String(otherProfile.initials || 'MK'),
              personTone: String(otherProfile.tone || 'bg-slate-800 text-white'),
              personAvatar: otherProfile.avatarUrl || undefined,
              contextDepartment: (data.contextDepartment as DepartmentId) || 'social',
              roleLabel: String(data.roleLabel || 'Community member'),
              unread: lastMessage && lastSenderId && lastSenderId !== uid ? 1 : 0,
              lastTimestamp: formatShortClock(data.updatedAt as Timestamp | null),
              lastMessage,
              lastSenderId,
              messages: [],
              createdAtMs: toMillis(data.createdAt),
              updatedAtMs,
            });
          });
          list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
          setRawConversations(list);
          if (routeRef.current === 'messages') {
            setActiveConversationId((cur) => cur || list[0]?.id || null);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
      )
    );

    // notifications (recipient-only)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('recipientId', '==', uid), limit(40)),
        (snap) => {
          const list: RawNotification[] = [];
          snap.forEach((d) => {
            const data = d.data();
            const actionStatus = String(data.actionStatus || 'none');
            list.push({
              id: d.id,
              actorId: String(data.actorId || ''),
              category: (data.category as NotificationItem['category']) || 'activity',
              department: (data.department as DepartmentId | undefined) || undefined,
              title: String(data.title || 'Notification'),
              body: String(data.body || ''),
              timestamp: formatRelativeTime(data.createdAt as Timestamp | null),
              read: Boolean(data.read),
              actorName: String(data.actorName || 'Member'),
              actorInitials: String(data.actorInitials || 'MK'),
              actorTone: String(data.actorTone || 'bg-slate-800 text-white'),
              actorAvatar: data.actorAvatar ? String(data.actorAvatar) : undefined,
              actionStatus:
                actionStatus === 'none'
                  ? undefined
                  : (actionStatus as 'pending' | 'accepted' | 'declined'),
              targetRoute: (data.targetRoute as AppRoute) || 'dashboard',
              createdAtMs: toMillis(data.createdAt),
            });
          });
          list.sort((a, b) => b.createdAtMs - a.createdAtMs);
          setRawNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, uid, profileLoaded]);

  // 4. Live messages for active conversation
  useEffect(() => {
    if (!authReady || !uid || !activeConversationId) return;
    const existsInList = rawConversations.some((c) => c.id === activeConversationId);
    if (!existsInList) return;

    const unsub = onSnapshot(
      query(collection(db, 'conversations', activeConversationId, 'messages'), limit(100)),
      (snap) => {
        const msgs: (ChatMessage & { createdAtMs: number })[] = [];
        snap.forEach((d) => {
          const data = d.data();
          msgs.push({
            id: d.id,
            sender: data.senderId === uid ? 'me' : 'them',
            text: String(data.text || ''),
            timestamp: formatShortClock(data.createdAt as Timestamp | null),
            createdAtMs: toMillis(data.createdAt),
          });
        });
        msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setMessagesByConvId((prev) => ({
          ...prev,
          [activeConversationId]: msgs.map(({ createdAtMs: _ignored, ...rest }) => rest),
        }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${activeConversationId}/messages`)
    );

    return () => unsub();
  }, [authReady, uid, activeConversationId, rawConversations.length]);

  // 5. Live post comments while on Social (top 15 confirmed recent posts)
  const topPostKey = useMemo(
    () =>
      route === 'social'
        ? rawPosts
            .filter((p) => !p.hasPendingWrites)
            .slice(0, 15)
            .map((p) => p.id)
            .join(',')
        : '',
    [route, rawPosts]
  );

  useEffect(() => {
    if (!authReady || !uid || !topPostKey) return;
    const ids = topPostKey.split(',').filter(Boolean);
    const unsubs = ids.map((postId) =>
      onSnapshot(
        query(collection(db, 'posts', postId, 'comments'), limit(50)),
        (snap) => {
          const list: (SocialComment & { createdAtMs: number })[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              authorId: String(data.authorId || ''),
              author: String(data.authorName || 'Member'),
              authorInitials: String(data.authorInitials || 'MK'),
              authorTone: String(data.authorTone || 'bg-sky-800 text-white'),
              authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
              time: formatRelativeTime(data.createdAt as Timestamp | null),
              text: String(data.text || ''),
              editedAt: data.editedAt ? formatRelativeTime(data.editedAt as Timestamp | null) : undefined,
              createdAtMs: toMillis(data.createdAt),
            });
          });
          list.sort((a, b) => a.createdAtMs - b.createdAtMs);
          setPostCommentsById((prev) => ({
            ...prev,
            [postId]: list.map(({ createdAtMs: _ignored, ...rest }) => rest),
          }));
        },
        (err) => {
          // Ignore transient permission-denied if post is still committing or was deleted
          if (err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied') {
            console.warn(`Skipped comments listener for ${postId}: parent unavailable.`);
            return;
          }
          handleFirestoreError(err, OperationType.LIST, `posts/${postId}/comments`);
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, uid, topPostKey]);

  // 5b. Load uploaded slideshow photos lazily while on Social, Dashboard, Profile, or viewing a member profile
  useEffect(() => {
    if (
      !authReady ||
      !uid ||
      (route !== 'social' && route !== 'dashboard' && route !== 'profile' && !selectedPersonId)
    ) {
      return;
    }
    const targets = rawPosts.filter(
      (p) =>
        p.mediaType === 'images' &&
        (p.mediaCount ?? 0) > 0 &&
        !p.hasPendingWrites &&
        !requestedMediaRef.current.has(p.id)
    );
    if (targets.length === 0) return;

    targets.forEach((post) => {
      requestedMediaRef.current.add(post.id);
      setLoadingMediaById((prev) => ({ ...prev, [post.id]: true }));
      loadPostMediaDocs(post.id)
        .then((urls) => {
          setPostMediaById((prev) => ({ ...prev, [post.id]: urls }));
        })
        .catch(() => {
          requestedMediaRef.current.delete(post.id);
        })
        .finally(() => {
          setLoadingMediaById((prev) => {
            if (!prev[post.id]) return prev;
            const next = { ...prev };
            delete next[post.id];
            return next;
          });
        });
    });
  }, [authReady, uid, route, rawPosts, selectedPersonId]);

  // 6. Live discussion replies while on Educational (top 15 confirmed recent discussions)
  const topDiscussionKey = useMemo(
    () =>
      route === 'educational'
        ? rawDiscussions
            .filter((d) => !d.hasPendingWrites)
            .slice(0, 15)
            .map((d) => d.id)
            .join(',')
        : '',
    [route, rawDiscussions]
  );

  useEffect(() => {
    if (!authReady || !uid || !topDiscussionKey) return;
    const ids = topDiscussionKey.split(',').filter(Boolean);
    const unsubs = ids.map((discId) =>
      onSnapshot(
        query(collection(db, 'discussions', discId, 'replies'), limit(50)),
        (snap) => {
          const list: (DiscussionReply & { createdAtMs: number })[] = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              id: d.id,
              authorId: String(data.authorId || ''),
              author: String(data.authorName || 'Member'),
              authorInitials: String(data.authorInitials || 'MK'),
              authorTone: String(data.authorTone || 'bg-blue-800 text-white'),
              authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
              time: formatRelativeTime(data.createdAt as Timestamp | null),
              content: String(data.content || ''),
              editedAt: data.editedAt ? formatRelativeTime(data.editedAt as Timestamp | null) : undefined,
              createdAtMs: toMillis(data.createdAt),
            });
          });
          list.sort((a, b) => a.createdAtMs - b.createdAtMs);
          setDiscussionRepliesById((prev) => ({
            ...prev,
            [discId]: list.map(({ createdAtMs: _ignored, ...rest }) => rest),
          }));
        },
        (err) => {
          if (err && typeof err === 'object' && 'code' in err && err.code === 'permission-denied') {
            console.warn(`Skipped replies listener for ${discId}: parent unavailable.`);
            return;
          }
          handleFirestoreError(err, OperationType.LIST, `discussions/${discId}/replies`);
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, uid, topDiscussionKey]);

  const handleLoadPostComments = useCallback(async (postId: string) => {
    if (postCommentsById[postId]) return;
    try {
      const snap = await getDocs(query(collection(db, 'posts', postId, 'comments'), limit(50)));
      const list: (SocialComment & { createdAtMs: number })[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          authorId: String(data.authorId || ''),
          author: String(data.authorName || 'Member'),
          authorInitials: String(data.authorInitials || 'MK'),
          authorTone: String(data.authorTone || 'bg-sky-800 text-white'),
          authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
          time: formatRelativeTime(data.createdAt as Timestamp | null),
          text: String(data.text || ''),
          editedAt: data.editedAt ? formatRelativeTime(data.editedAt as Timestamp | null) : undefined,
          createdAtMs: toMillis(data.createdAt),
        });
      });
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      setPostCommentsById((prev) => ({
        ...prev,
        [postId]: list.map(({ createdAtMs: _ignored, ...rest }) => rest),
      }));
    } catch {
      // ignore transient read errors
    }
  }, [postCommentsById]);

  const handleLoadDiscussionReplies = useCallback(async (discId: string) => {
    if (discussionRepliesById[discId]) return;
    try {
      const snap = await getDocs(query(collection(db, 'discussions', discId, 'replies'), limit(50)));
      const list: (DiscussionReply & { createdAtMs: number })[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          authorId: String(data.authorId || ''),
          author: String(data.authorName || 'Member'),
          authorInitials: String(data.authorInitials || 'MK'),
          authorTone: String(data.authorTone || 'bg-blue-800 text-white'),
          authorAvatar: data.authorAvatar ? String(data.authorAvatar) : undefined,
          time: formatRelativeTime(data.createdAt as Timestamp | null),
          content: String(data.content || ''),
          editedAt: data.editedAt ? formatRelativeTime(data.editedAt as Timestamp | null) : undefined,
          createdAtMs: toMillis(data.createdAt),
        });
      });
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      setDiscussionRepliesById((prev) => ({
        ...prev,
        [discId]: list.map(({ createdAtMs: _ignored, ...rest }) => rest),
      }));
    } catch {
      // ignore transient read errors
    }
  }, [discussionRepliesById]);

  // Derived view models combining Firestore data + active user's flags
  const blockedSet = useMemo(() => new Set(blockedUserIds), [blockedUserIds]);

  const allPeople = useMemo(
    () =>
      rawPeople.map((p) => ({
        ...p,
        isFollowing: followingIds.has(p.id),
        followsYou: followerIds.has(p.id),
        connected: connections.includes(p.id),
        blocked: blockedSet.has(p.id),
      })),
    [rawPeople, followingIds, followerIds, connections, blockedSet]
  );

  const liveSelfFollowersCount =
    followerIds.size >= 200
      ? Math.max(selfFollowersCount, followerIds.size)
      : followerIds.size;

  const people = useMemo(
    () => allPeople.filter((p) => !p.blocked),
    [allPeople]
  );

  const blockedPeople = useMemo(
    () => allPeople.filter((p) => p.blocked),
    [allPeople]
  );

  // Merge always-on topic VCs (stay visible even when empty) with live Firestore rooms.
  // Custom rooms with 0 participants are hidden immediately (and auto-deleted on last exit).
  const hangoutRooms = useMemo(() => {
    const permanentIds = new Set(ALWAYS_ON_LOUNGE_VCS.map((v) => v.id));
    const liveById = new Map<string, RawRoom>();
    rawRooms.forEach((r) => liveById.set(r.id, r));

    const alwaysOnMerged: HangoutRoom[] = ALWAYS_ON_LOUNGE_VCS.map((base) => {
      const live = liveById.get(base.id);
      if (!live) {
        return {
          ...base,
          joined: base.id === activeRoomId,
          isPermanent: true,
        };
      }
      const { hostId: _h, createdAtMs: _t, ...rest } = live;
      return {
        ...base,
        ...rest,
        isPermanent: true,
        scheduledLabel: 'Always open',
        joined: live.id === activeRoomId,
      };
    });

    const activeCustomRooms: HangoutRoom[] = rawRooms
      .filter(
        (r) =>
          !permanentIds.has(r.id) &&
          !r.isPermanent &&
          !r.id.startsWith('study-') &&
          (r.participants > 0 || r.id === activeRoomId)
      )
      .map(({ hostId: _h, createdAtMs: _t, ...r }) => ({
        ...r,
        isPermanent: false,
        joined: r.id === activeRoomId,
      }));

    return [...alwaysOnMerged, ...activeCustomRooms];
  }, [rawRooms, activeRoomId]);

  const liveLoungeRoomIds = useMemo(
    () => rawRooms.filter((r) => !r.id.startsWith('study-')).map((r) => r.id),
    [rawRooms]
  );

  // Auto-join pending ?room= share link reliably after auth/onboarding completes
  // (even when the Firestore rooms snapshot arrived while the user was still on onboarding).
  useEffect(() => {
    if (!uid || !profileLoaded) return;
    if (route === 'landing' || route === 'auth' || route === 'onboarding') return;
    const requestedId = pendingRoomIdRef.current;
    if (!requestedId) return;
    const isStudyTarget = requestedId.startsWith('study-');
    const targetRoute: AppRoute = isStudyTarget ? 'educational' : 'chilling';
    const permFallback =
      ALWAYS_ON_LOUNGE_VCS.find((v) => v.id === requestedId) ||
      ALWAYS_ON_STUDY_ROOMS.find((v) => v.id === requestedId);
    const targetRoom = rawRooms.find((r) => r.id === requestedId);
    if (!targetRoom && !permFallback) return;

    pendingRoomIdRef.current = null;
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }

    const settings = targetRoom?.settings || permFallback?.settings || DEFAULT_ROOM_SETTINGS;
    const isHost = targetRoom?.hostId === uid;
    const capacity = targetRoom?.capacity ?? permFallback?.capacity ?? 15;
    const count = targetRoom?.participants ?? 0;

    if (settings.access === 'locked' && !isHost) {
      pushToast('error', 'That room is currently locked by the host.');
      routeRef.current = targetRoute;
      setRoute(targetRoute);
      return;
    }
    if (count >= capacity && !isHost) {
      pushToast('error', 'That room is full right now.');
      routeRef.current = targetRoute;
      setRoute(targetRoute);
      return;
    }

    const shouldMute = isStudyTarget ? true : Boolean(settings.muteOnJoin && !isHost);
    routeRef.current = targetRoute;
    setRoute(targetRoute);
    setActiveRoomId(`pending-${requestedId}`);
    joinRoomSeat(requestedId, uid, user, shouldMute, {
      permanentRoom: permFallback,
    })
      .then(() => {
        setActiveRoomId(requestedId);
      })
      .catch((err) => {
        setActiveRoomId((cur) => (cur === `pending-${requestedId}` ? null : cur));
        const rawMsg = err instanceof Error ? err.message : '';
        const friendly =
          rawMsg && !rawMsg.startsWith('{')
            ? rawMsg
            : 'Could not join that room. Please try again.';
        pushToast('error', friendly);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, profileLoaded, route, rawRooms]);

  const studyRooms = useMemo(() => {
    const permanentStudyIds = new Set(ALWAYS_ON_STUDY_ROOMS.map((s) => s.id));
    const liveById = new Map<string, RawRoom>();
    rawRooms.forEach((r) => liveById.set(r.id, r));

    const alwaysOnMerged: HangoutRoom[] = ALWAYS_ON_STUDY_ROOMS.map((base) => {
      const live = liveById.get(base.id);
      if (!live) {
        return {
          ...base,
          joined: base.id === activeRoomId,
          isPermanent: true,
        };
      }
      const { hostId: _h, createdAtMs: _t, ...rest } = live;
      return {
        ...base,
        ...rest,
        isPermanent: true,
        scheduledLabel: 'Always open',
        joined: live.id === activeRoomId,
      };
    });

    const activeCustomStudyRooms: HangoutRoom[] = rawRooms
      .filter(
        (r) =>
          !permanentStudyIds.has(r.id) &&
          !r.isPermanent &&
          r.id.startsWith('study-') &&
          (r.participants > 0 || r.id === activeRoomId)
      )
      .map(({ hostId: _h, createdAtMs: _t, ...r }) => ({
        ...r,
        isPermanent: false,
        joined: r.id === activeRoomId,
      }));

    return [...activeCustomStudyRooms, ...alwaysOnMerged];
  }, [rawRooms, activeRoomId]);

  const studyGroups = useMemo(
    () => rawStudyGroups.map((g) => ({ ...g, joined: joinedStudyGroupIds.has(g.id) })),
    [rawStudyGroups, joinedStudyGroupIds]
  );

  const discussions = useMemo(
    () =>
      rawDiscussions
        .filter((d) => !d.authorId || !blockedSet.has(d.authorId))
        .map(({ createdAtMs: _t, hasPendingWrites: _p, ...d }) => ({
          ...d,
          upvoted: upvotedDiscussionIds.has(d.id),
          replies: (discussionRepliesById[d.id] || []).filter(
            (r) => !r.authorId || !blockedSet.has(r.authorId)
          ),
        })),
    [rawDiscussions, upvotedDiscussionIds, discussionRepliesById, blockedSet]
  );

  const socialPosts = useMemo(
    () =>
      rawPosts
        .filter((p) => !p.authorId || !blockedSet.has(p.authorId))
        .map(({ createdAtMs: _t, hasPendingWrites: _p, ...p }) => ({
          ...p,
          liked: likedPostIds.has(p.id),
          saved: savedPostIds.includes(p.id),
          comments: (postCommentsById[p.id] || []).filter(
            (c) => !c.authorId || !blockedSet.has(c.authorId)
          ),
        })),
    [rawPosts, likedPostIds, savedPostIds, postCommentsById, blockedSet]
  );

  const spaceCheckIns = useMemo(
    () =>
      rawCheckIns
        .filter((c) => c.expiresAtMs > Date.now() && (!c.authorId || !blockedSet.has(c.authorId)))
        .map((c) => ({
          ...c,
          timeLeft: formatTimeLeft(c.expiresAtMs),
          reacted: reactedCheckInIds.has(c.id),
        })),
    [rawCheckIns, reactedCheckInIds, blockedSet]
  );

  const gamingSquads = useMemo(
    () => rawSquads.map((s) => ({ ...s, joined: joinedSquadIds.has(s.id) })),
    [rawSquads, joinedSquadIds]
  );

  const entertainment = useMemo(
    () => rawEntertainment.map((e) => ({ ...e, saved: savedEntertainmentIds.includes(e.id) })),
    [rawEntertainment, savedEntertainmentIds]
  );

  const casualCommunities = useMemo(
    () => rawCasualCommunities.map((c) => ({ ...c, joined: joinedCommunityIds.has(c.id) })),
    [rawCasualCommunities, joinedCommunityIds]
  );

  const socialCommunities = useMemo(
    () => rawSocialCommunities.map((c) => ({ ...c, joined: joinedCommunityIds.has(c.id) })),
    [rawSocialCommunities, joinedCommunityIds]
  );

  const projects = useMemo(
    () => rawProjects.map((p) => ({ ...p, requested: requestedProjectIds.includes(p.id) })),
    [rawProjects, requestedProjectIds]
  );

  const opportunities = useMemo(
    () =>
      rawOpportunities.map(({ createdAtMs: _t, ...o }) => ({
        ...o,
        saved: savedOpportunityIds.includes(o.id),
        applied: appliedOpportunityIds.includes(o.id),
      })),
    [rawOpportunities, savedOpportunityIds, appliedOpportunityIds]
  );

  const conversations = useMemo(
    () =>
      rawConversations
        .filter((c) => !c.otherUid || !blockedSet.has(c.otherUid))
        .map(({ createdAtMs: _c, updatedAtMs, otherUid: _o, lastMessage, lastSenderId, ...conv }) => {
          const readAt = readConvTimestamps[conv.id] || 0;
          const loadedMsgs = messagesByConvId[conv.id];
          const fallbackMsgs: ChatMessage[] =
            loadedMsgs && loadedMsgs.length > 0
              ? loadedMsgs
              : lastMessage
                ? [{ id: `${conv.id}-last`, sender: lastSenderId && lastSenderId !== uid ? 'them' : 'me', text: lastMessage, timestamp: conv.lastTimestamp }]
                : [];
          const isCurrentlyViewing = route === 'messages' && conv.id === activeConversationId;
          const isRead = updatedAtMs > 0 ? updatedAtMs <= readAt : readAt > 0;
          return {
            ...conv,
            unread: isRead || isCurrentlyViewing ? 0 : conv.unread,
            messages: fallbackMsgs,
          };
        }),
    [rawConversations, messagesByConvId, readConvTimestamps, activeConversationId, route, uid, blockedSet]
  );

  const notifications = useMemo(
    () => rawNotifications,
    [rawNotifications]
  );

  const activity: ActivitySummaryItem[] = useMemo(() => {
    const items: (ActivitySummaryItem & { ms: number })[] = [];
    rawRooms
      .filter((r) => r.participants > 0)
      .slice(0, 2)
      .forEach((r) =>
        items.push({
          id: `act-room-${r.id}`,
          department: 'chilling',
          title: r.title,
          detail: `${r.participants} in room · Hosted by ${r.host}`,
          timestamp: formatRelativeTimeMs(r.createdAtMs),
          targetRoute: 'chilling',
          ms: r.createdAtMs,
        })
      );
    rawDiscussions.slice(0, 2).forEach((d) =>
      items.push({
        id: `act-disc-${d.id}`,
        department: 'educational',
        title: d.title,
        detail: `${d.subject} · Started by ${d.author}`,
        timestamp: d.time,
        targetRoute: 'educational',
        ms: d.createdAtMs,
      })
    );
    rawPosts.slice(0, 2).forEach((p) =>
      items.push({
        id: `act-post-${p.id}`,
        department: 'social',
        title: `${p.author} posted in ${p.topic}`,
        detail: p.content,
        timestamp: p.time,
        targetRoute: 'social',
        ms: p.createdAtMs,
      })
    );
    rawOpportunities.slice(0, 2).forEach((o) =>
      items.push({
        id: `act-opp-${o.id}`,
        department: 'professional',
        title: o.title,
        detail: `${o.organization} · ${o.location}`,
        timestamp: o.posted,
        targetRoute: 'professional',
        ms: o.createdAtMs,
      })
    );
    return items
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 5)
      .map(({ ms: _m, ...rest }) => rest);
  }, [rawRooms, rawDiscussions, rawPosts, rawOpportunities]);

  const unreadMessages = useMemo(
    () =>
      settings.notifications.directMessages
        ? conversations.reduce((sum, conv) => sum + conv.unread, 0)
        : 0,
    [conversations, settings.notifications.directMessages]
  );

  const unreadNotifications = useMemo(
    () =>
      notifications.filter((n) => {
        if (n.read) return false;
        if (n.category === 'request' && !settings.notifications.connectionRequests) return false;
        if (n.category === 'message' && !settings.notifications.directMessages) return false;
        if (n.department === 'chilling' && !settings.notifications.hangoutInvites) return false;
        if (n.department === 'educational' && !settings.notifications.studyReminders) return false;
        if (n.department === 'social' && !settings.notifications.socialMentions) return false;
        if (n.department === 'professional' && !settings.notifications.opportunityAlerts) return false;
        return true;
      }).length,
    [notifications, settings.notifications]
  );

  const isWorkspaceEmpty =
    collectionsLoaded &&
    rawRooms.length === 0 &&
    rawPosts.length === 0 &&
    rawStudyGroups.length === 0 &&
    rawOpportunities.length === 0;

  // =========================================================================
  // Handlers (all synced to Cloud Firestore)
  // =========================================================================

  const handleOpenAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    setRoute('auth');
  };

  const handleLogout = async () => {
    try {
      if (dmCall.activeCall) {
        await dmCall.endCall().catch(() => {});
      }
      if (activeRoomId && uid && !activeRoomId.startsWith('pending-')) {
        await leaveRoomSeat(activeRoomId, uid).catch(() => {});
        setActiveRoomId(null);
      }
      await signOut(auth);
      setRoute('landing', { replace: true });
    } catch (err) {
      console.error('Sign out failed:', err);
      pushToast('error', 'Could not sign out right now. Please try again.');
    }
  };

  const handleLoadStarterData = async () => {
    if (!uid || seedingData) return;
    setSeedingData(true);
    try {
      await seedStarterWorkspace(uid, user);
      pushToast('success', 'Starter workspace content loaded.');
    } catch (err) {
      console.error('Starter seed failed:', err);
      pushToast('error', 'Could not load starter content. Please try again.');
    } finally {
      setSeedingData(false);
    }
  };

  const handleToggleConnect = (personId: string) => {
    if (!uid) return;
    if (blockedUserIds.includes(personId)) {
      pushToast('info', 'Unblock this user before adding them as a friend.');
      return;
    }
    const prev = connections;
    const isConnected = connections.includes(personId);
    const next = isConnected
      ? connections.filter((id) => id !== personId)
      : [...connections, personId];
    setConnections(next);
    saveUserListField(uid, 'connections', next)
      .then(() => {
        pushToast('success', isConnected ? 'Removed from friends.' : 'Added to friends.');
      })
      .catch(() => {
        setConnections(prev);
        pushToast('error', 'Could not update friends list. Please try again.');
      });

    if (!isConnected) {
      createNotificationDoc({
        recipientId: personId,
        actorId: uid,
        actorName: user.name,
        actorInitials: user.initials,
        actorTone: pickAvatarTone(uid),
        actorAvatar: user.avatarUrl || '',
        category: 'request',
        department: 'social',
        title: `${user.name} added you as a friend`,
        body: 'Accept to add them back and chat on MELDKIN.',
        actionStatus: 'pending',
        targetRoute: 'notifications',
      }).catch(() => {});
    }
  };

  const handleToggleFollow = (target: FollowUserSummary, shouldFollow: boolean) => {
    if (!uid || !target.uid || target.uid === uid) return;
    if (blockedSet.has(target.uid)) {
      pushToast('info', 'Unblock this user before following them.');
      return;
    }

    const prevFollowing = new Set(followingIds);
    const nextFollowing = new Set(followingIds);
    if (shouldFollow) nextFollowing.add(target.uid);
    else nextFollowing.delete(target.uid);
    setFollowingIds(nextFollowing);

    const delta = shouldFollow ? 1 : -1;
    setRawPeople((prev) =>
      prev.map((p) =>
        p.id === target.uid
          ? { ...p, followersCount: Math.max(0, (p.followersCount ?? 0) + delta) }
          : p
      )
    );

    toggleFollowDoc(
      uid,
      {
        name: user.name,
        handle: user.handle,
        initials: user.initials,
        avatarUrl: user.avatarUrl,
      },
      target,
      shouldFollow
    )
      .then((outcome) => {
        if (outcome === 'followed') {
          const wasFollower = followerIds.has(target.uid);
          pushToast(
            'success',
            wasFollower
              ? `Followed back ${target.name}.`
              : `Following ${target.name}.`
          );
        } else if (outcome === 'unfollowed') {
          pushToast('info', `Unfollowed ${target.name}.`);
        }
      })
      .catch(() => {
        setFollowingIds(prevFollowing);
        setRawPeople((prev) =>
          prev.map((p) =>
            p.id === target.uid
              ? { ...p, followersCount: Math.max(0, (p.followersCount ?? 0) - delta) }
              : p
          )
        );
        pushToast('error', 'Could not update follow status. Please try again.');
      });
  };

  const handleToggleBlock = (personId: string) => {
    if (!uid || personId === uid) return;
    const isBlocked = blockedUserIds.includes(personId);
    const prevBlocked = blockedUserIds;
    const nextBlocked = isBlocked
      ? blockedUserIds.filter((id) => id !== personId)
      : [...blockedUserIds, personId];
    setBlockedUserIds(nextBlocked);

    const prevConnections = connections;
    const shouldRemoveFriend = !isBlocked && connections.includes(personId);
    const nextConnections = shouldRemoveFriend
      ? connections.filter((id) => id !== personId)
      : connections;
    if (shouldRemoveFriend) {
      setConnections(nextConnections);
    }

    if (!isBlocked) {
      const activeConv = rawConversations.find((c) => c.id === activeConversationId);
      if (activeConv && activeConv.otherUid === personId) {
        setActiveConversationId('');
      }
      if (selectedPersonId === personId) {
        setSelectedPersonId(null);
      }
    }

    const saves: Promise<unknown>[] = [saveUserListField(uid, 'blockedUserIds', nextBlocked)];
    if (shouldRemoveFriend) {
      saves.push(saveUserListField(uid, 'connections', nextConnections));
    }

    Promise.all(saves)
      .then(() => {
        pushToast('success', isBlocked ? 'User unblocked.' : 'User blocked.');
      })
      .catch(() => {
        setBlockedUserIds(prevBlocked);
        if (shouldRemoveFriend) setConnections(prevConnections);
        pushToast('error', 'Could not update block list. Please try again.');
      });
  };

  const handleRequestBlockToggle = (personId: string) => {
    if (blockedUserIds.includes(personId)) {
      handleToggleBlock(personId);
    } else {
      setBlockConfirmPersonId(personId);
    }
  };

  const handleSubmitReport = (
    personId: string,
    reason: ReportReason,
    details: string,
    alsoBlock: boolean
  ) => {
    if (!uid) return;
    const target = allPeople.find((p) => p.id === personId);
    createUserReportDoc({
      reporterId: uid,
      reportedUid: personId,
      reportedName: target?.name || 'Member',
      reason,
      details,
    })
      .then(() => {
        pushToast('success', 'Report submitted. Thanks for keeping MELDKIN safe.');
      })
      .catch(() => {
        pushToast('error', 'Could not submit report. Please try again.');
      });
    if (alsoBlock && !blockedUserIds.includes(personId)) {
      handleToggleBlock(personId);
    }
  };

  const handleCopyHandle = (person: PersonProfile) => {
    const handle = person.handle || `@${person.name.toLowerCase().replace(/\s+/g, '')}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(handle)
        .then(() => pushToast('success', `Copied ${handle}`))
        .catch(() => pushToast('info', handle));
    } else {
      pushToast('info', handle);
    }
  };

  const markConvRead = useCallback(
    (convId: string, knownUpdatedAtMs?: number) => {
      if (!convId) return;
      const target = rawConversations.find((c) => c.id === convId);
      const effectiveUpdatedMs = Math.max(knownUpdatedAtMs ?? 0, target?.updatedAtMs ?? 0);
      // Add a +1500ms buffer over server updatedAt to defeat client/server clock skew
      const watermark = Math.max(Date.now(), effectiveUpdatedMs > 0 ? effectiveUpdatedMs + 1500 : 0);
      const prevReadAt = readConvTimestampsRef.current[convId] || 0;

      if (watermark > prevReadAt && (effectiveUpdatedMs === 0 || effectiveUpdatedMs > prevReadAt || prevReadAt === 0)) {
        const next = { ...readConvTimestampsRef.current, [convId]: watermark };
        readConvTimestampsRef.current = next;
        setReadConvTimestamps(next);
        if (uid) {
          saveReadConvTimestampsDoc(uid, next).catch(() => {});
        }
      }

      // Also clear any unread DM Bell notifications from this exact sender
      if (target?.otherUid) {
        const matchingNotifIds = rawNotifications
          .filter((n) => !n.read && n.category === 'message' && n.actorId === target.otherUid)
          .map((n) => n.id);
        if (matchingNotifIds.length > 0) {
          const idSet = new Set(matchingNotifIds);
          setRawNotifications((prev) =>
            prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n))
          );
          if (uid) {
            markNotificationsReadBatch(matchingNotifIds).catch(() => {});
          }
        }
      }
    },
    [rawConversations, rawNotifications, uid]
  );

  // Auto-select latest conversation when opening Messages & continuously persist read state
  // for whichever thread the user is actively viewing (including when new messages arrive live).
  useEffect(() => {
    if (route !== 'messages' || !uid) return;
    if (rawConversations.length === 0) return;

    const currentConv =
      (activeConversationId && rawConversations.find((c) => c.id === activeConversationId)) ||
      rawConversations[0];
    if (!currentConv) return;

    if (!activeConversationId || !rawConversations.some((c) => c.id === activeConversationId)) {
      setActiveConversationId(currentConv.id);
    }

    const readAt = readConvTimestampsRef.current[currentConv.id] || 0;
    const needsReadWatermark =
      currentConv.updatedAtMs > readAt ||
      (currentConv.unread > 0 && readAt === 0);
    const hasUnreadMsgNotif = rawNotifications.some(
      (n) => !n.read && n.category === 'message' && n.actorId === currentConv.otherUid
    );

    if (needsReadWatermark || hasUnreadMsgNotif) {
      markConvRead(currentConv.id, currentConv.updatedAtMs);
    }
  }, [route, uid, activeConversationId, rawConversations, rawNotifications, markConvRead]);

  const handleStartMessage = (personId: string, department: DepartmentId) => {
    if (!uid) return;
    const existing = rawConversations.find((c) => c.personId === personId);
    if (existing) {
      setActiveConversationId(existing.id);
      markConvRead(existing.id);
      setRoute('messages');
      return;
    }

    const person = people.find((p) => p.id === personId);
    if (!person) return;

    getOrCreateConversationDoc(
      uid,
      user,
      {
        uid: person.id,
        name: person.name,
        initials: person.initials,
        tone: person.avatarTone,
        avatarUrl: person.avatarUrl,
        roleLabel: person.headline.slice(0, 60),
      },
      department
    )
      .then((convId) => {
        setActiveConversationId(convId);
        markConvRead(convId);
        setRoute('messages');
      })
      .catch(() => {
        pushToast('error', 'Could not open that conversation. Please try again.');
      });
  };

  const handleSelectConversation = (convId: string) => {
    setActiveConversationId(convId);
    markConvRead(convId);
  };

  const handleSendMessage = (conversationId: string, text: string) => {
    if (!uid) return;
    const conv = rawConversations.find((c) => c.id === conversationId);
    sendDirectMessageDoc(
      conversationId,
      uid,
      user,
      conv?.otherUid ?? null,
      conv?.contextDepartment ?? 'social',
      text
    ).catch(() => {
      pushToast('error', 'Message failed to send. Please retry.');
    });
  };

  const handleLogDmCallMessage = useCallback(
    (convId: string, recipientUid: string | null, department: DepartmentId, text: string) => {
      if (!uid) return;
      sendDirectMessageDoc(convId, uid, user, recipientUid, department, text).catch(() => {});
    },
    [uid, user]
  );

  const dmCall = useDmCall({
    uid,
    user,
    enabled: Boolean(authReady && uid && profileLoaded),
    onNotify: pushToast,
    onLogCallMessage: handleLogDmCallMessage,
  });

  const handleStartDmCall = (conversationId: string, mode: 'voice' | 'video') => {
    if (!uid) return;
    const conv = rawConversations.find((c) => c.id === conversationId);
    if (!conv || !conv.otherUid || conv.otherUid === uid) return;
    if (blockedSet.has(conv.otherUid)) {
      pushToast('info', 'Unblock this member before calling them.');
      return;
    }
    if (activeRoomId && !activeRoomId.startsWith('pending-')) {
      leaveRoomSeat(activeRoomId, uid).catch(() => {});
      setActiveRoomId(null);
    }
    dmCall.startCall(
      {
        convId: conv.id,
        uid: conv.otherUid,
        name: conv.personName,
        initials: conv.personInitials,
        tone: conv.personTone,
        avatarUrl: conv.personAvatar,
        department: conv.contextDepartment,
      },
      mode
    );
  };

  const handleAcceptDmCall = (call: DmCallRecord) => {
    if (activeRoomId && uid && !activeRoomId.startsWith('pending-')) {
      leaveRoomSeat(activeRoomId, uid).catch(() => {});
      setActiveRoomId(null);
    }
    dmCall.acceptCall(call);
  };

  // Chilling room handlers
  const handleToggleRoom = (roomId: string) => {
    if (!uid) return;
    const prevId = activeRoomId;
    if (prevId === roomId) {
      setActiveRoomId(null);
      leaveRoomSeat(roomId, uid).catch(() => {
        pushToast('error', 'Could not leave room cleanly.');
      });
      return;
    }

    const perm =
      ALWAYS_ON_LOUNGE_VCS.find((v) => v.id === roomId) ||
      ALWAYS_ON_STUDY_ROOMS.find((v) => v.id === roomId);
    const target = rawRooms.find((r) => r.id === roomId);
    const settings = target?.settings || perm?.settings || DEFAULT_ROOM_SETTINGS;
    const isHost = Boolean(target?.isAdmin);
    const capacity = target?.capacity ?? perm?.capacity ?? 15;
    const count = target?.participants ?? 0;

    if (settings.access === 'locked' && !isHost) {
      pushToast('error', 'This room is currently locked by the host.');
      return;
    }
    if (count >= capacity && !isHost) {
      pushToast('error', 'This room is full right now. Try another room.');
      return;
    }

    const shouldMute = isStudyRoomId(roomId) ? true : Boolean(settings.muteOnJoin && !isHost);
    if (prevId && !prevId.startsWith('pending-')) {
      leaveRoomSeat(prevId, uid).catch(() => {});
    }
    const joiningTitle = target?.title || perm?.title || 'voice room';
    setActiveRoomId(`pending-${roomId}`);
    joinRoomSeat(roomId, uid, user, shouldMute, { permanentRoom: perm })
      .then(() => {
        setActiveRoomId(roomId);
        pushToast('success', `Joined ${joiningTitle}.`);
      })
      .catch((err) => {
        setActiveRoomId((cur) => (cur === `pending-${roomId}` ? null : cur));
        const rawMsg = err instanceof Error ? err.message : '';
        const friendly =
          rawMsg && !rawMsg.startsWith('{')
            ? rawMsg
            : 'Could not join this voice room. Please try again.';
        pushToast('error', friendly);
      });
  };

  const handleCreateRoom = (
    payload: Pick<HangoutRoom, 'title' | 'category' | 'capacity' | 'description' | 'vibe' | 'settings'>
  ): HangoutRoom => {
    const tempId = `pending-${Date.now()}`;
    const optimistic: HangoutRoom = {
      id: tempId,
      title: payload.title,
      host: user.name,
      category: payload.category,
      participants: 1,
      capacity: payload.capacity,
      description: payload.description,
      scheduledLabel: 'Live now',
      joined: true,
      isAdmin: true,
      isPermanent: false,
      vibe: payload.vibe,
      settings: payload.settings || DEFAULT_ROOM_SETTINGS,
    };

    if (uid) {
      if (activeRoomId && !activeRoomId.startsWith('pending-')) {
        leaveRoomSeat(activeRoomId, uid).catch(() => {});
      }
      setActiveRoomId(tempId);
      createRoomDoc(uid, user, payload)
        .then((realId) => {
          setActiveRoomId(realId);
          pushToast('success', `Room "${payload.title}" is now live.`);
        })
        .catch(() => {
          setActiveRoomId(null);
          pushToast('error', 'Could not create room. Please try again.');
        });
    }
    return optimistic;
  };

  const handleCreateStudyRoom = (payload: {
    title: string;
    description: string;
    vibe: string;
    capacity: number;
  }) => {
    if (!uid) return;
    const tempId = `pending-study-${Date.now()}`;
    if (activeRoomId && !activeRoomId.startsWith('pending-')) {
      leaveRoomSeat(activeRoomId, uid).catch(() => {});
    }
    setActiveRoomId(tempId);
    createRoomDoc(
      uid,
      user,
      {
        title: payload.title,
        category: 'Conversation',
        capacity: Math.min(24, Math.max(2, payload.capacity)),
        description:
          payload.description.trim() || 'Silent-cam study desk. Mics stay muted at all times.',
        vibe: payload.vibe.trim() || 'Silent focus · Cams optional',
        settings: {
          access: 'open',
          allowVideo: true,
          allowScreenShare: true,
          muteOnJoin: true,
          slowChat: false,
        },
      },
      { idPrefix: 'study-', mutedOnJoin: true }
    )
      .then((realId) => {
        setActiveRoomId(realId);
        pushToast('success', `Study room "${payload.title}" is live.`);
      })
      .catch(() => {
        setActiveRoomId((cur) => (cur === tempId ? null : cur));
        pushToast('error', 'Could not create study room. Please try again.');
      });
  };

  const handleUpdateRoom = (roomId: string, updates: Partial<HangoutRoom>) => {
    if (!uid) return;
    const target = rawRooms.find((r) => r.id === roomId);
    if (!target || !target.isAdmin) return;
    updateRoomDoc(roomId, updates)
      .then(() => pushToast('success', 'Room settings saved.'))
      .catch(() => pushToast('error', 'Could not update room settings.'));
  };

  const handleDeleteRoom = (roomId: string) => {
    if (!uid) return;
    const target = rawRooms.find((r) => r.id === roomId);
    if (!target || !target.isAdmin || target.isPermanent) return;
    if (activeRoomId === roomId) setActiveRoomId(null);
    deleteRoomDoc(roomId)
      .then(() => pushToast('success', 'Room closed and removed.'))
      .catch(() => pushToast('error', 'Could not delete room.'));
  };

  // Toggle joins / saves
  const handleToggleSquad = (squadId: string) => {
    if (!uid) return;
    const joined = joinedSquadIds.has(squadId);
    setJoinedSquadIds((prev) => {
      const next = new Set(prev);
      if (joined) next.delete(squadId);
      else next.add(squadId);
      return next;
    });
    toggleMembershipDoc('squads', squadId, uid, joined)
      .then((actualJoined) => {
        setJoinedSquadIds((prev) => {
          const next = new Set(prev);
          if (actualJoined) next.add(squadId);
          else next.delete(squadId);
          return next;
        });
      })
      .catch(() => {
        setJoinedSquadIds((prev) => {
          const next = new Set(prev);
          if (joined) next.add(squadId);
          else next.delete(squadId);
          return next;
        });
        pushToast('error', 'Could not update squad membership.');
      });
  };

  const handleToggleEntertainmentSave = (pickId: string) => {
    if (!uid) return;
    const prev = savedEntertainmentIds;
    const next = savedEntertainmentIds.includes(pickId)
      ? savedEntertainmentIds.filter((id) => id !== pickId)
      : [...savedEntertainmentIds, pickId];
    setSavedEntertainmentIds(next);
    saveUserListField(uid, 'savedEntertainmentIds', next).catch(() => {
      setSavedEntertainmentIds(prev);
      pushToast('error', 'Could not save recommendation.');
    });
  };

  const handleToggleCommunity = (communityId: string) => {
    if (!uid) return;
    const joined = joinedCommunityIds.has(communityId);
    setJoinedCommunityIds((prev) => {
      const next = new Set(prev);
      if (joined) next.delete(communityId);
      else next.add(communityId);
      return next;
    });
    toggleMembershipDoc('communities', communityId, uid, joined)
      .then((actualJoined) => {
        setJoinedCommunityIds((prev) => {
          const next = new Set(prev);
          if (actualJoined) next.add(communityId);
          else next.delete(communityId);
          return next;
        });
      })
      .catch(() => {
        setJoinedCommunityIds((prev) => {
          const next = new Set(prev);
          if (joined) next.add(communityId);
          else next.delete(communityId);
          return next;
        });
        pushToast('error', 'Could not update circle membership.');
      });
  };

  // Educational handlers
  const handleToggleStudyGroup = (groupId: string) => {
    if (!uid) return;
    const joined = joinedStudyGroupIds.has(groupId);
    setJoinedStudyGroupIds((prev) => {
      const next = new Set(prev);
      if (joined) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
    toggleMembershipDoc('studyGroups', groupId, uid, joined)
      .then((actualJoined) => {
        setJoinedStudyGroupIds((prev) => {
          const next = new Set(prev);
          if (actualJoined) next.add(groupId);
          else next.delete(groupId);
          return next;
        });
      })
      .catch(() => {
        setJoinedStudyGroupIds((prev) => {
          const next = new Set(prev);
          if (joined) next.add(groupId);
          else next.delete(groupId);
          return next;
        });
        pushToast('error', 'Could not update study group membership.');
      });
  };

  const handleToggleUpvote = (discussionId: string) => {
    if (!uid) return;
    const voted = upvotedDiscussionIds.has(discussionId);
    setUpvotedDiscussionIds((prev) => {
      const next = new Set(prev);
      if (voted) next.delete(discussionId);
      else next.add(discussionId);
      return next;
    });
    toggleDiscussionVoteDoc(discussionId, uid, voted)
      .then((actualVoted) => {
        setUpvotedDiscussionIds((prev) => {
          const next = new Set(prev);
          if (actualVoted) next.add(discussionId);
          else next.delete(discussionId);
          return next;
        });
      })
      .catch(() => {
        setUpvotedDiscussionIds((prev) => {
          const next = new Set(prev);
          if (voted) next.add(discussionId);
          else next.delete(discussionId);
          return next;
        });
        pushToast('error', 'Could not update upvote.');
      });
  };

  const handleAddDiscussion = (title: string, subject: string, excerpt: string) => {
    if (!uid) return;
    createDiscussionDoc(uid, user, title, subject, excerpt)
      .then(() => pushToast('success', 'Question posted to Study.'))
      .catch(() => pushToast('error', 'Could not post question.'));
  };

  const handleUpdateDiscussion = (
    discussionId: string,
    updates: { title: string; subject: string; excerpt: string }
  ) => {
    updateDiscussionDoc(discussionId, updates)
      .then(() => pushToast('success', 'Discussion updated.'))
      .catch(() => pushToast('error', 'Could not update discussion.'));
  };

  const handleDeleteDiscussion = (discussionId: string) => {
    deleteDiscussionDoc(discussionId)
      .then(() => pushToast('success', 'Discussion removed.'))
      .catch(() => pushToast('error', 'Could not remove discussion.'));
  };

  const handleAddReply = (discussionId: string, content: string) => {
    if (!uid) return;
    addDiscussionReplyDoc(discussionId, uid, user, content).catch(() =>
      pushToast('error', 'Could not post reply.')
    );
  };

  const handleUpdateReply = (discussionId: string, replyId: string, content: string) => {
    updateReplyDoc(discussionId, replyId, content)
      .then(() => pushToast('success', 'Reply updated.'))
      .catch(() => pushToast('error', 'Could not update reply.'));
  };

  const handleDeleteReply = (discussionId: string, replyId: string) => {
    deleteReplyDoc(discussionId, replyId)
      .then(() => pushToast('success', 'Reply removed.'))
      .catch(() => pushToast('error', 'Could not remove reply.'));
  };

  const handleSaveReadingGoals = (nextGoals: ReadingGoal[]) => {
    const prev = readingGoals;
    setReadingGoals(nextGoals);
    if (uid) {
      saveReadingGoalsDoc(uid, nextGoals).catch(() => {
        setReadingGoals(prev);
        pushToast('error', 'Could not save reading goals.');
      });
    }
  };

  // Social handlers
  const handleCreatePost = async (
    topic: string,
    content: string,
    media?: {
      imageFiles?: File[];
      videoFile?: File;
      videoDuration?: number;
      onProgress?: (pct: number, stage?: string) => void;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!uid) {
      const msg = 'Please sign in to post on Social.';
      pushToast('error', msg);
      return { ok: false, error: msg };
    }
    try {
      const imageFiles = media?.imageFiles?.slice(0, MAX_POST_IMAGES) ?? [];
      const videoFile = media?.videoFile;

      let dbMedia:
        | { type: 'images'; dataUrls: string[]; onProgress?: (pct: number) => void }
        | { type: 'video'; url: string; duration: number }
        | undefined;
      let compressedUrls: string[] | undefined;

      if (imageFiles.length > 0) {
        compressedUrls = [];
        for (let i = 0; i < imageFiles.length; i++) {
          media?.onProgress?.(
            Math.round(((i) / imageFiles.length) * 45),
            `Preparing photo ${i + 1} of ${imageFiles.length}…`
          );
          const dataUrl = await compressImageToDataUrl(imageFiles[i], {
            maxDim: 1080,
            targetMaxChars: 320_000,
          });
          compressedUrls.push(dataUrl);
        }
        dbMedia = {
          type: 'images',
          dataUrls: compressedUrls,
          onProgress: (pct) => {
            media?.onProgress?.(
              45 + Math.round(pct * 0.55),
              `Uploading ${compressedUrls?.length ?? 1} photos…`
            );
          },
        };
      } else if (videoFile) {
        media?.onProgress?.(2, 'Checking video length…');
        const duration =
          typeof media?.videoDuration === 'number' && media.videoDuration > 0
            ? media.videoDuration
            : await readVideoDuration(videoFile);
        validateVideoFile(videoFile, duration);
        media?.onProgress?.(5, 'Uploading video…');
        const url = await uploadVideoToStorage(uid, videoFile, (pct) => {
          media?.onProgress?.(5 + Math.round(pct * 0.9), `Uploading video… ${pct}%`);
        });
        dbMedia = { type: 'video', url, duration };
      }

      const postId = await createPostDoc(uid, user, topic, content, undefined, undefined, dbMedia);
      if (!postId) return { ok: false, error: 'Write something or attach a photo/video first.' };

      if (compressedUrls && compressedUrls.length > 0) {
        requestedMediaRef.current.add(postId);
        setPostMediaById((prev) => ({ ...prev, [postId]: compressedUrls! }));
      }
      media?.onProgress?.(100, 'Posted!');
      pushToast('success', 'Post saved and visible to everyone on Social.');
      const updatedSocial = {
        ...user.socialProfile,
        postsCount: user.socialProfile.postsCount + 1,
      };
      setUser((prev) => ({ ...prev, socialProfile: updatedSocial }));
      saveUserProfileDocs(uid, { socialProfile: updatedSocial }).catch(() => {});
      return { ok: true };
    } catch (err) {
      console.error('Could not publish post:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      const friendly =
        rawMsg && !rawMsg.startsWith('{')
          ? rawMsg
          : 'Could not publish post. Please try again.';
      pushToast('error', friendly);
      return { ok: false, error: friendly };
    }
  };

  const handleUpdatePost = (
    postId: string,
    updates: { topic: string; content: string; image?: string; imageCaption?: string }
  ) => {
    updatePostDoc(postId, updates)
      .then(() => pushToast('success', 'Post updated.'))
      .catch(() => pushToast('error', 'Could not update post.'));
  };

  const handleDeletePost = (postId: string) => {
    deletePostDoc(postId)
      .then(() => {
        requestedMediaRef.current.delete(postId);
        setPostMediaById((prev) => {
          if (!(postId in prev)) return prev;
          const next = { ...prev };
          delete next[postId];
          return next;
        });
        pushToast('success', 'Post deleted.');
      })
      .catch(() => pushToast('error', 'Could not delete post.'));
  };

  const handleToggleLike = (postId: string) => {
    if (!uid) return;
    const liked = likedPostIds.has(postId);
    setLikedPostIds((prev) => {
      const next = new Set(prev);
      if (liked) next.delete(postId);
      else next.add(postId);
      return next;
    });
    togglePostLikeDoc(postId, uid, liked)
      .then((actualLiked) => {
        setLikedPostIds((prev) => {
          const next = new Set(prev);
          if (actualLiked) next.add(postId);
          else next.delete(postId);
          return next;
        });
        if (actualLiked) {
          const targetPost = rawPosts.find((p) => p.id === postId);
          if (
            targetPost &&
            targetPost.authorId &&
            targetPost.authorId !== uid &&
            !notifiedLikePostIdsRef.current.has(postId)
          ) {
            notifiedLikePostIdsRef.current.add(postId);
            createNotificationDoc({
              recipientId: targetPost.authorId,
              actorId: uid,
              actorName: user.name || 'Member',
              actorInitials: user.initials || 'MK',
              actorTone: pickAvatarTone(uid),
              actorAvatar: user.avatarUrl || '',
              category: 'activity',
              department: 'social',
              title: `${user.name || 'Someone'} liked your post`,
              body: (targetPost.content || '').trim().slice(0, 140) || 'Photo post',
              actionStatus: 'none',
              targetRoute: 'social',
            }).catch(() => {});
          }
        }
      })
      .catch(() => {
        setLikedPostIds((prev) => {
          const next = new Set(prev);
          if (liked) next.add(postId);
          else next.delete(postId);
          return next;
        });
        pushToast('error', 'Could not update like.');
      });
  };

  const handleToggleSocialSave = (postId: string) => {
    if (!uid) return;
    const prev = savedPostIds;
    const next = savedPostIds.includes(postId)
      ? savedPostIds.filter((id) => id !== postId)
      : [...savedPostIds, postId];
    setSavedPostIds(next);
    saveUserListField(uid, 'savedPostIds', next).catch(() => {
      setSavedPostIds(prev);
      pushToast('error', 'Could not update saved posts.');
    });
  };

  const handleAddComment = (postId: string, text: string) => {
    if (!uid) return;
    addPostCommentDoc(postId, uid, user, text)
      .then(() => {
        const targetPost = rawPosts.find((p) => p.id === postId);
        if (targetPost && targetPost.authorId && targetPost.authorId !== uid) {
          createNotificationDoc({
            recipientId: targetPost.authorId,
            actorId: uid,
            actorName: user.name || 'Member',
            actorInitials: user.initials || 'MK',
            actorTone: pickAvatarTone(uid),
            actorAvatar: user.avatarUrl || '',
            category: 'activity',
            department: 'social',
            title: `${user.name || 'Someone'} commented on your post`,
            body: text.trim().slice(0, 140),
            actionStatus: 'none',
            targetRoute: 'social',
          }).catch(() => {});
        }
      })
      .catch(() => pushToast('error', 'Could not add comment.'));
  };

  const handleUpdateComment = (postId: string, commentId: string, text: string) => {
    updateCommentDoc(postId, commentId, text)
      .then(() => pushToast('success', 'Comment updated.'))
      .catch(() => pushToast('error', 'Could not update comment.'));
  };

  const handleDeleteComment = (postId: string, commentId: string) => {
    deleteCommentDoc(postId, commentId)
      .then(() => pushToast('success', 'Comment removed.'))
      .catch(() => pushToast('error', 'Could not remove comment.'));
  };

  // Space Check-in handlers
  const handleCreateCheckIn = async (input: CreateCheckInInput): Promise<boolean> => {
    if (!uid) {
      pushToast('error', 'Please sign in to post a check-in.');
      return false;
    }
    try {
      const id = await createCheckInDoc(uid, user, input);
      if (!id) return false;
      pushToast('success', 'Check-in is live for 24 hours.');
      return true;
    } catch (err) {
      console.error('Could not post check-in:', err);
      pushToast('error', 'Could not post check-in. Please try again.');
      return false;
    }
  };

  const handleDeleteCheckIn = (checkInId: string) => {
    deleteCheckInDoc(checkInId)
      .then(() => pushToast('success', 'Check-in deleted.'))
      .catch(() => pushToast('error', 'Could not delete check-in.'));
  };

  const handleToggleCheckInReaction = (checkInId: string) => {
    if (!uid) return;
    const reacted = reactedCheckInIds.has(checkInId);
    setReactedCheckInIds((prev) => {
      const next = new Set(prev);
      if (reacted) next.delete(checkInId);
      else next.add(checkInId);
      return next;
    });
    toggleCheckInReactionDoc(checkInId, uid)
      .then((actual) => {
        setReactedCheckInIds((prev) => {
          const next = new Set(prev);
          if (actual) next.add(checkInId);
          else next.delete(checkInId);
          return next;
        });
      })
      .catch(() => {
        setReactedCheckInIds((prev) => {
          const next = new Set(prev);
          if (reacted) next.add(checkInId);
          else next.delete(checkInId);
          return next;
        });
        pushToast('error', 'Could not update reaction.');
      });
  };

  // Professional handlers
  const handleToggleProjectRequest = (projectId: string) => {
    if (!uid) return;
    const prev = requestedProjectIds;
    const next = requestedProjectIds.includes(projectId)
      ? requestedProjectIds.filter((id) => id !== projectId)
      : [...requestedProjectIds, projectId];
    setRequestedProjectIds(next);
    saveUserListField(uid, 'requestedProjectIds', next).catch(() => {
      setRequestedProjectIds(prev);
      pushToast('error', 'Could not update project request.');
    });
  };

  const handleToggleOpportunitySave = (oppId: string) => {
    if (!uid) return;
    const prev = savedOpportunityIds;
    const next = savedOpportunityIds.includes(oppId)
      ? savedOpportunityIds.filter((id) => id !== oppId)
      : [...savedOpportunityIds, oppId];
    setSavedOpportunityIds(next);
    saveUserListField(uid, 'savedOpportunityIds', next).catch(() => {
      setSavedOpportunityIds(prev);
      pushToast('error', 'Could not save role.');
    });
  };

  const handleApplyOpportunity = (oppId: string, note?: string) => {
    if (!uid || appliedOpportunityIds.includes(oppId)) return;
    const prev = appliedOpportunityIds;
    const next = [...appliedOpportunityIds, oppId];
    setAppliedOpportunityIds(next);
    saveUserListField(uid, 'appliedOpportunityIds', next)
      .then(() => pushToast('success', 'Interest noted for this role.'))
      .catch(() => {
        setAppliedOpportunityIds(prev);
        pushToast('error', 'Could not save interest.');
      });
    if (note && note.trim()) {
      const nextNotes = { ...opportunityNotes, [oppId]: note.trim().slice(0, 300) };
      setOpportunityNotes(nextNotes);
      saveOpportunityNotesDoc(uid, nextNotes).catch(() => {});
    }
  };

  const handleWithdrawOpportunity = (oppId: string) => {
    if (!uid || !appliedOpportunityIds.includes(oppId)) return;
    const prev = appliedOpportunityIds;
    const next = appliedOpportunityIds.filter((id) => id !== oppId);
    setAppliedOpportunityIds(next);
    saveUserListField(uid, 'appliedOpportunityIds', next)
      .then(() => pushToast('info', 'Interest withdrawn.'))
      .catch(() => {
        setAppliedOpportunityIds(prev);
        pushToast('error', 'Could not withdraw interest.');
      });
  };

  const handleCreateProject = (
    payload: Pick<ProfessionalProject, 'title' | 'stage' | 'commitment' | 'skillsNeeded' | 'summary'>
  ) => {
    if (!uid) return;
    createProjectDoc(uid, user, payload)
      .then(() => pushToast('success', 'Project posted to Work.'))
      .catch(() => pushToast('error', 'Could not post project.'));
  };

  const handleCreateOpportunity = (
    payload: Pick<
      ProfessionalOpportunity,
      'title' | 'organization' | 'location' | 'type' | 'compensation' | 'skills' | 'description'
    >
  ) => {
    if (!uid) return;
    createOpportunityDoc(uid, payload)
      .then(() => pushToast('success', 'Role posted to Work.'))
      .catch(() => pushToast('error', 'Could not post role.'));
  };

  // Notifications handlers — auto-clear alert badge immediately once opened
  useEffect(() => {
    if (route !== 'notifications') {
      setFreshlyReadNotifIds((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }
    if (!uid) return;
    const toMark = rawNotifications
      .filter((n) => !n.read && !markingReadNotifIdsRef.current.has(n.id))
      .map((n) => n.id);
    if (toMark.length === 0) return;

    toMark.forEach((id) => markingReadNotifIdsRef.current.add(id));
    setFreshlyReadNotifIds((prev) => {
      const next = new Set(prev);
      toMark.forEach((id) => next.add(id));
      return next;
    });
    const toMarkSet = new Set(toMark);
    setRawNotifications((prev) =>
      prev.map((n) => (toMarkSet.has(n.id) ? { ...n, read: true } : n))
    );
    markNotificationsReadBatch(toMark).catch(() => {});
  }, [route, uid, rawNotifications]);

  const handleMarkAllRead = () => {
    const ids = rawNotifications.filter((n) => !n.read).map((n) => n.id);
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setRawNotifications((prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)));
    markNotificationsReadBatch(ids).catch(() =>
      pushToast('error', 'Could not mark notifications read.')
    );
  };

  const handleMarkRead = (id: string) => {
    setRawNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    markNotificationReadDoc(id).catch(() =>
      pushToast('error', 'Could not mark notification read.')
    );
  };

  const handleDeleteNotification = (id: string) => {
    setRawNotifications((prev) => prev.filter((n) => n.id !== id));
    setFreshlyReadNotifIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    deleteNotificationDoc(id).catch(() =>
      pushToast('error', 'Could not remove notification.')
    );
  };

  const handleClearAllNotifications = () => {
    const ids = rawNotifications.map((n) => n.id);
    if (ids.length === 0) return;
    setRawNotifications([]);
    setFreshlyReadNotifIds(new Set());
    Promise.all(ids.map((id) => deleteNotificationDoc(id).catch(() => {}))).then(() => {
      pushToast('info', 'Notifications cleared.');
    });
  };

  const handleRespondRequest = (id: string, decision: 'accepted' | 'declined') => {
    const target = rawNotifications.find((n) => n.id === id);
    respondNotificationRequestDoc(id, decision)
      .then(() => {
        pushToast('success', decision === 'accepted' ? 'Request accepted.' : 'Request declined.');
      })
      .catch(() => pushToast('error', 'Could not update request.'));
    if (decision === 'accepted' && target && uid && target.actorId && !connections.includes(target.actorId)) {
      const next = [...connections, target.actorId];
      setConnections(next);
      saveUserListField(uid, 'connections', next).catch(() => {});
    }
  };

  const handleUpdateProfile = (updates: Partial<UserProfile>) => {
    setUser((prev) => ({
      ...prev,
      ...updates,
      initials: updates.name ? deriveInitials(updates.name) : prev.initials,
    }));
    if (uid) {
      saveUserProfileDocs(uid, updates)
        .then(() => pushToast('success', 'Profile saved.'))
        .catch(() => pushToast('error', 'Could not save profile changes.'));
    }
  };

  const handleUpdateSettings = (nextSettings: UserSettings) => {
    const prev = settings;
    setSettings(nextSettings);
    if (uid) {
      saveUserSettingsDoc(uid, nextSettings)
        .then(() => pushToast('success', 'Settings saved.'))
        .catch(() => {
          setSettings(prev);
          pushToast('error', 'Could not save settings.');
        });
    }
  };

  const selectedPerson = useMemo(
    () => (selectedPersonId ? allPeople.find((p) => p.id === selectedPersonId) ?? null : null),
    [selectedPersonId, allPeople]
  );

  const menuPerson = useMemo(
    () => (menuAnchor ? allPeople.find((p) => p.id === menuAnchor.personId) ?? null : null),
    [menuAnchor, allPeople]
  );

  const reportPerson = useMemo(
    () => (reportPersonId ? allPeople.find((p) => p.id === reportPersonId) ?? null : null),
    [reportPersonId, allPeople]
  );

  const blockConfirmPerson = useMemo(
    () =>
      blockConfirmPersonId ? allPeople.find((p) => p.id === blockConfirmPersonId) ?? null : null,
    [blockConfirmPersonId, allPeople]
  );

  // Standalone Landing route
  if (route === 'landing') {
    return (
      <>
        <LandingView
          onOpenAuth={handleOpenAuth}
          onEnterDemo={(target) => {
            if (firebaseUser) {
              setRoute(target);
            } else {
              setAuthMode('login');
              setRoute('auth');
            }
          }}
          theme={theme}
          onChangeTheme={handleThemeChange}
        />
        {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Auth route
  if (route === 'auth') {
    return (
      <>
        <AuthView
          initialMode={authMode}
          onBack={() => setRoute('landing')}
          theme={theme}
          onChangeTheme={handleThemeChange}
          onAuthComplete={() => {
            // onAuthStateChanged + ensureUserDocs will route to onboarding or dashboard
          }}
        />
        {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Wait for auth & profile hydration on protected routes
  if (!authReady || (firebaseUser && !profileLoaded)) {
    return (
      <>
        <div className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center gap-3 p-6">
          <Loader2 className="w-6 h-6 animate-spin text-muted" />
          <p className="text-sm text-muted">Loading your MELDKIN workspace...</p>
        </div>
        {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
      </>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <AuthView
          initialMode={authMode}
          onBack={() => setRoute('landing')}
          theme={theme}
          onChangeTheme={handleThemeChange}
          onAuthComplete={() => {}}
        />
        {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (route === 'onboarding') {
    return (
      <>
        <OnboardingView
          initialProfile={user}
          theme={theme}
          onChangeTheme={handleThemeChange}
          onCancel={handleLogout}
          onComplete={(updates) => {
            setUser((prev) => ({ ...prev, ...updates }));
            if (uid) {
              saveUserProfileDocs(uid, updates, { onboardingCompleted: true }).catch(() =>
                pushToast('error', 'Could not save onboarding profile.')
              );
            }
            const nextRoute = pendingRoomIdRef.current
              ? pendingRoomIdRef.current.startsWith('study-')
                ? 'educational'
                : 'chilling'
              : pendingRouteRef.current || 'dashboard';
            if (nextRoute !== 'chilling' && nextRoute !== 'educational') pendingRouteRef.current = null;
            routeRef.current = nextRoute;
            setRoute(nextRoute, { replace: true });
            if (!tourCompleted && nextRoute === 'dashboard') {
              setShowTour(true);
            }
          }}
        />
        {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const sharedTimerProps = {
    focusMode,
    focusDurationSeconds,
    focusSeconds,
    focusRunning,
    onSetFocusMode: handleSetFocusMode,
    onSetFocusDuration: handleSetFocusDuration,
    onAddFocusSeconds: handleAddFocusSeconds,
    onToggleFocusTimer: handleToggleFocusTimer,
    onResetFocusTimer: handleResetFocusTimer,
    onOpenFocusMode: handleOpenFocusOverlay,
  };

  return (
    <AppShell
      currentRoute={route}
      onNavigate={setRoute}
      onLogout={handleLogout}
      theme={theme}
      onChangeTheme={handleThemeChange}
      user={user}
      unreadMessages={unreadMessages}
      unreadNotifications={unreadNotifications}
      people={people}
      hangoutRooms={hangoutRooms}
      studyGroups={studyGroups}
      opportunities={opportunities}
      casualCommunities={casualCommunities}
      discussions={discussions}
      socialPosts={socialPosts}
      projects={projects}
    >
      {authError && (
        <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3 rounded-xl border border-line bg-card text-xs text-muted">
          {authError}
        </div>
      )}

      {route === 'dashboard' && (
        <DashboardView
          user={user}
          onNavigate={setRoute}
          activity={activity}
          people={people}
          hangoutRooms={hangoutRooms}
          studyGroups={studyGroups}
          discussions={discussions}
          socialPosts={socialPosts}
          projects={projects}
          opportunities={opportunities}
          conversations={conversations}
          onToggleConnect={handleToggleConnect}
          onOpenRoom={(roomId) => {
            if (roomId !== activeRoomId) {
              handleToggleRoom(roomId);
            }
            setRoute('chilling');
          }}
          onCreateRoom={handleCreateRoom}
          onCreatePost={handleCreatePost}
          postMediaById={postMediaById}
          onAddDiscussion={handleAddDiscussion}
          onToggleStudyGroup={handleToggleStudyGroup}
          onToggleUpvote={handleToggleUpvote}
          onToggleLike={handleToggleLike}
          onToggleSocialSave={handleToggleSocialSave}
          onToggleProjectRequest={handleToggleProjectRequest}
          onToggleOpportunitySave={handleToggleOpportunitySave}
          onOpenConversation={(convId) => {
            handleSelectConversation(convId);
            setRoute('messages');
          }}
          notifications={notifications}
          onStartMessage={handleStartMessage}
          onLoadStarterData={isWorkspaceEmpty ? handleLoadStarterData : undefined}
          seedingData={seedingData}
          isNewUser={isNewUser}
          visitCount={visitCount}
          onOpenTour={() => setShowTour(true)}
          onOpenMemberProfile={handleOpenMemberMenu}
          {...sharedTimerProps}
        />
      )}

      {route === 'chilling' && (
        <ChillingView
          user={user}
          firebaseUid={uid}
          rooms={hangoutRooms}
          liveRoomIds={liveLoungeRoomIds}
          squads={gamingSquads}
          entertainment={entertainment}
          communities={casualCommunities}
          people={people}
          onToggleRoom={handleToggleRoom}
          onCreateRoom={handleCreateRoom}
          onUpdateRoom={handleUpdateRoom}
          onDeleteRoom={handleDeleteRoom}
          onToggleSquad={handleToggleSquad}
          onToggleEntertainmentSave={handleToggleEntertainmentSave}
          onToggleCommunity={handleToggleCommunity}
          onToggleConnect={handleToggleConnect}
          onStartMessage={(personId) => handleStartMessage(personId, 'chilling')}
          onNotify={pushToast}
          onOpenMemberProfile={handleOpenMemberMenu}
        />
      )}

      {route === 'educational' && (
        <EducationalView
          user={user}
          firebaseUid={uid}
          studyRooms={studyRooms}
          activeStudyRoomId={isStudyRoomId(activeRoomId) ? activeRoomId : null}
          onJoinStudyRoom={(roomId) => {
            if (roomId !== activeRoomId) handleToggleRoom(roomId);
          }}
          onLeaveStudyRoom={(roomId) => {
            if (roomId === activeRoomId) handleToggleRoom(roomId);
          }}
          onCreateStudyRoom={handleCreateStudyRoom}
          studyGroups={studyGroups}
          discussions={discussions}
          people={people}
          readingGoals={readingGoals}
          onSaveReadingGoals={handleSaveReadingGoals}
          onToggleStudyGroup={handleToggleStudyGroup}
          onToggleUpvote={handleToggleUpvote}
          onAddDiscussion={handleAddDiscussion}
          onUpdateDiscussion={handleUpdateDiscussion}
          onDeleteDiscussion={handleDeleteDiscussion}
          onAddReply={handleAddReply}
          onUpdateReply={handleUpdateReply}
          onDeleteReply={handleDeleteReply}
          onLoadReplies={handleLoadDiscussionReplies}
          onToggleConnect={handleToggleConnect}
          onStartMessage={(personId) => handleStartMessage(personId, 'educational')}
          onOpenMemberProfile={handleOpenMemberMenu}
          {...sharedTimerProps}
        />
      )}

      {route === 'social' && (
        <SocialView
          user={user}
          firebaseUid={uid}
          posts={socialPosts}
          communities={socialCommunities}
          people={people}
          onCreatePost={handleCreatePost}
          postMediaById={postMediaById}
          loadingMediaById={loadingMediaById}
          onUpdatePost={handleUpdatePost}
          onDeletePost={handleDeletePost}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSocialSave}
          onAddComment={handleAddComment}
          onUpdateComment={handleUpdateComment}
          onDeleteComment={handleDeleteComment}
          onLoadComments={handleLoadPostComments}
          onToggleCommunity={handleToggleCommunity}
          onToggleConnect={handleToggleConnect}
          onStartMessage={(personId) => handleStartMessage(personId, 'social')}
          onOpenMemberProfile={handleOpenMemberMenu}
          highlightedPostId={highlightedPostId}
          onClearHighlightedPost={() => setHighlightedPostId(null)}
          onNotify={pushToast}
          checkIns={spaceCheckIns}
          rooms={hangoutRooms}
          onCreateCheckIn={handleCreateCheckIn}
          onDeleteCheckIn={handleDeleteCheckIn}
          onToggleCheckInReaction={handleToggleCheckInReaction}
          onOpenRoom={(roomId) => {
            if (roomId !== activeRoomId) {
              handleToggleRoom(roomId);
            }
            setRoute('chilling');
          }}
          onNavigate={setRoute}
          onStartSpaceMessage={handleStartMessage}
        />
      )}

      {route === 'professional' && (
        <ProfessionalView
          people={people}
          projects={projects}
          opportunities={opportunities}
          opportunityNotes={opportunityNotes}
          onToggleConnect={handleToggleConnect}
          onToggleProjectRequest={handleToggleProjectRequest}
          onToggleOpportunitySave={handleToggleOpportunitySave}
          onApplyOpportunity={handleApplyOpportunity}
          onWithdrawOpportunity={handleWithdrawOpportunity}
          onCreateProject={handleCreateProject}
          onCreateOpportunity={handleCreateOpportunity}
          onStartMessage={(personId) => handleStartMessage(personId, 'professional')}
          onOpenMemberProfile={handleOpenMemberMenu}
        />
      )}

      {route === 'profile' && (
        <ProfileView
          user={user}
          firebaseUid={uid}
          followersCount={liveSelfFollowersCount}
          followingCount={followingIds.size}
          followingIds={followingIds}
          followerIds={followerIds}
          posts={socialPosts}
          postMediaById={postMediaById}
          blockedPeople={blockedPeople}
          onUpdateProfile={handleUpdateProfile}
          onToggleFollow={handleToggleFollow}
          onToggleBlock={handleToggleBlock}
          onOpenMemberProfile={handleOpenMemberMenu}
          onOpenPost={(postId) => {
            setHighlightedPostId(postId);
            setRoute('social');
          }}
        />
      )}

      {route === 'messages' && (
        <MessagesView
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onSendMessage={handleSendMessage}
          onStartCall={handleStartDmCall}
          activeCallConvId={dmCall.activeCall?.convId ?? null}
          onOpenActiveCall={() => dmCall.setMinimized(false)}
          people={people}
          onStartMessage={handleStartMessage}
          onOpenMemberProfile={handleOpenMemberMenu}
        />
      )}

      {route === 'notifications' && (
        <NotificationsView
          notifications={notifications}
          freshlyReadIds={freshlyReadNotifIds}
          people={people}
          socialPosts={socialPosts}
          postMediaById={postMediaById}
          followingIds={followingIds}
          followerIds={followerIds}
          onMarkAllRead={handleMarkAllRead}
          onMarkRead={handleMarkRead}
          onDeleteNotification={handleDeleteNotification}
          onClearAll={handleClearAllNotifications}
          onRespondRequest={handleRespondRequest}
          onToggleFollow={handleToggleFollow}
          onOpenMemberProfile={handleOpenMemberMenu}
          onStartMessage={(personId) => handleStartMessage(personId, 'social')}
          onOpenPost={(postId) => {
            setHighlightedPostId(postId);
            setRoute('social');
          }}
          onNavigate={setRoute}
        />
      )}

      {route === 'settings' && (
        <SettingsView
          user={user}
          settings={settings}
          blockedPeople={blockedPeople}
          onToggleBlock={handleToggleBlock}
          onUpdateUser={handleUpdateProfile}
          onUpdateSettings={handleUpdateSettings}
          onOpenTour={() => setShowTour(true)}
        />
      )}

      {menuPerson && menuAnchor && (
        <MemberActionMenu
          person={menuPerson}
          anchor={menuAnchor}
          isBlocked={blockedSet.has(menuPerson.id)}
          followingIds={followingIds}
          followerIds={followerIds}
          onClose={() => setMenuAnchor(null)}
          onToggleFollow={handleToggleFollow}
          onViewProfile={(personId) => setSelectedPersonId(personId)}
          onStartMessage={handleStartMessage}
          onCopyHandle={handleCopyHandle}
          onReportUser={(personId) => setReportPersonId(personId)}
          onRequestBlockToggle={handleRequestBlockToggle}
        />
      )}

      {selectedPerson && (
        <MemberProfileModal
          person={selectedPerson}
          selfUid={uid}
          followingIds={followingIds}
          followerIds={followerIds}
          posts={socialPosts}
          postMediaById={postMediaById}
          isBlocked={blockedSet.has(selectedPerson.id)}
          onClose={() => setSelectedPersonId(null)}
          onToggleFollow={handleToggleFollow}
          onStartMessage={(personId, dept) => {
            setSelectedPersonId(null);
            handleStartMessage(personId, dept);
          }}
          onSelectProfile={(personId) => setSelectedPersonId(personId)}
          onOpenPost={(postId) => {
            setHighlightedPostId(postId);
            setRoute('social');
          }}
          onCopyHandle={handleCopyHandle}
          onReportUser={(personId) => setReportPersonId(personId)}
          onRequestBlockToggle={handleRequestBlockToggle}
        />
      )}

      {reportPerson && (
        <ReportUserModal
          person={reportPerson}
          alreadyBlocked={blockedSet.has(reportPerson.id)}
          onClose={() => setReportPersonId(null)}
          onSubmit={handleSubmitReport}
        />
      )}

      {blockConfirmPerson && (
        <BlockUserModal
          person={blockConfirmPerson}
          onClose={() => setBlockConfirmPersonId(null)}
          onConfirmBlock={handleToggleBlock}
        />
      )}

      {showTour && (
        <WelcomeTourModal
          userName={user.name}
          onSkip={() => {
            setShowTour(false);
            setTourCompleted(true);
            if (uid) saveTourCompletedDoc(uid, true).catch(() => {});
          }}
          onFinish={(targetRoute) => {
            setShowTour(false);
            setTourCompleted(true);
            if (uid) saveTourCompletedDoc(uid, true).catch(() => {});
            if (targetRoute) setRoute(targetRoute);
          }}
        />
      )}
      {focusOverlayOpen && (
        <FocusModeOverlay
          mode={focusMode}
          durationSeconds={focusDurationSeconds}
          seconds={focusSeconds}
          running={focusRunning}
          label={focusLabel}
          soundEnabled={focusSoundEnabled}
          alarmSound={focusAlarmSound}
          hourlyAlertEnabled={focusHourlyAlertEnabled}
          readingGoals={readingGoals}
          onToggleGoal={(goalId) => {
            handleSaveReadingGoals(
              readingGoals.map((g) => (g.id === goalId ? { ...g, done: !g.done } : g))
            );
          }}
          onAddGoal={(text) => {
            handleSaveReadingGoals([{ id: `g-${Date.now()}`, text, done: false }, ...readingGoals]);
          }}
          onClose={handleCloseFocusOverlay}
          onToggleRun={handleToggleFocusTimer}
          onReset={handleResetFocusTimer}
          onSetMode={handleSetFocusMode}
          onSetDuration={handleSetFocusDuration}
          onAddSeconds={handleAddFocusSeconds}
          onChangeLabel={setFocusLabel}
          onToggleSound={handleToggleFocusSound}
          onChangeAlarmSound={handleChangeFocusAlarmSound}
          onToggleHourlyAlert={handleToggleFocusHourlyAlert}
        />
      )}
      {themeBlast && <ThemeBlastOverlay blast={themeBlast} />}
      <DmCallOverlay
        uid={uid}
        user={user}
        incomingCall={dmCall.incomingCall}
        activeCall={dmCall.activeCall}
        minimized={dmCall.minimized}
        onSetMinimized={dmCall.setMinimized}
        localStream={dmCall.localStream}
        screenStream={dmCall.screenStream}
        remoteStream={dmCall.remoteStream}
        connectionState={dmCall.connectionState}
        mediaTick={dmCall.mediaTick}
        micMuted={dmCall.micMuted}
        cameraOn={dmCall.cameraOn}
        screenSharing={dmCall.screenSharing}
        deafened={dmCall.deafened}
        isSpeaking={dmCall.isSpeaking}
        audioLevel={dmCall.audioLevel}
        callSeconds={dmCall.callSeconds}
        mediaError={dmCall.mediaError}
        mediaErrorIsPolicy={dmCall.mediaErrorIsPolicy}
        onAccept={handleAcceptDmCall}
        onDecline={dmCall.declineCall}
        onEnd={dmCall.endCall}
        onToggleMic={dmCall.toggleMic}
        onToggleCamera={dmCall.toggleCamera}
        onToggleScreenShare={dmCall.toggleScreenShare}
        onToggleDeafen={dmCall.toggleDeafen}
        onRetryConnection={dmCall.retryConnection}
        onClearError={dmCall.clearError}
      />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
}
