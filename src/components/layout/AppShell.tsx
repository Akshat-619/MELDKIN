import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  Coffee,
  Compass,
  Grid2x2,
  Home,
  LogOut,
  MessageSquare,
  Search,
  Settings,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { DEPARTMENTS } from '../../data/seedData';
import type {
  AppRoute,
  CasualCommunity,
  DepartmentId,
  EducationalDiscussion,
  HangoutRoom,
  PersonProfile,
  ProfessionalOpportunity,
  ProfessionalProject,
  SocialPost,
  StudyGroup,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { BrandMark } from '../common/BrandMark';
import { ThemeSwitcher, type ThemeMode } from '../common/ThemeSwitcher';
import {
  HomeWorldMark,
  LoungeWorldMark,
  SocialWorldMark,
  StudyWorldMark,
  WorkWorldMark,
  type WorldMarkProps,
} from '../common/WorldMarks';
import type { CustomThemePalette } from '../../lib/customTheme';

interface AppShellProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode, customPalette?: CustomThemePalette) => void;
  user: UserProfile;
  unreadMessages: number;
  unreadNotifications: number;
  people: PersonProfile[];
  hangoutRooms: HangoutRoom[];
  studyGroups: StudyGroup[];
  opportunities: ProfessionalOpportunity[];
  casualCommunities: CasualCommunity[];
  discussions?: EducationalDiscussion[];
  socialPosts?: SocialPost[];
  projects?: ProfessionalProject[];
  children: React.ReactNode;
}

export const DEPARTMENT_ICONS: Record<DepartmentId, LucideIcon> = {
  chilling: Coffee,
  educational: BookOpen,
  social: Users,
  professional: Briefcase,
};

function isDepartmentId(route: AppRoute): route is DepartmentId {
  return (
    route === 'chilling' ||
    route === 'educational' ||
    route === 'social' ||
    route === 'professional'
  );
}

const WORLD_EDGE_CLASS: Record<string, string> = {
  chilling: 'world-edge-chilling',
  educational: 'world-edge-educational',
  social: 'world-edge-social',
  professional: 'world-edge-professional',
  default: 'world-edge-default',
};

interface NavTabConfig {
  id: 'dashboard' | DepartmentId;
  label: string;
  tagline: string;
  Mark: React.FC<WorldMarkProps>;
  accentBarClass: string;
  pillClass: string;
  activeTextClass: string;
  hoverIconClass: string;
  beamBgClass: string;
  softGlowStyle: string;
}

const NAV_TABS: NavTabConfig[] = [
  {
    id: 'dashboard',
    label: 'Home',
    tagline: 'Overview across all four worlds',
    Mark: HomeWorldMark,
    accentBarClass: 'bg-brand',
    pillClass: 'bg-card border-line-strong shadow-sm',
    activeTextClass: 'text-ink',
    hoverIconClass: 'group-hover:text-ink',
    beamBgClass: 'bg-brand',
    softGlowStyle:
      'linear-gradient(to top, color-mix(in srgb, var(--brand-primary) 13%, transparent), transparent)',
  },
  {
    id: 'chilling',
    label: DEPARTMENTS.chilling.name,
    tagline: 'Drop-in voice rooms, squads & media shelf',
    Mark: LoungeWorldMark,
    accentBarClass: 'bg-[var(--dept-chilling-text)]',
    pillClass:
      'bg-[var(--dept-chilling-bg)] border-[var(--dept-chilling-border)] shadow-sm',
    activeTextClass: 'text-[var(--dept-chilling-text)]',
    hoverIconClass: 'group-hover:text-[var(--dept-chilling-text)]',
    beamBgClass: 'bg-[var(--dept-chilling-text)]',
    softGlowStyle:
      'linear-gradient(to top, color-mix(in srgb, var(--dept-chilling-text) 14%, transparent), transparent)',
  },
  {
    id: 'educational',
    label: DEPARTMENTS.educational.name,
    tagline: 'Silent-cam study server, cohorts & focus timer',
    Mark: StudyWorldMark,
    accentBarClass: 'bg-[var(--dept-educational-text)]',
    pillClass:
      'bg-[var(--dept-educational-bg)] border-[var(--dept-educational-border)] shadow-sm',
    activeTextClass: 'text-[var(--dept-educational-text)]',
    hoverIconClass: 'group-hover:text-[var(--dept-educational-text)]',
    beamBgClass: 'bg-[var(--dept-educational-text)]',
    softGlowStyle:
      'linear-gradient(to top, color-mix(in srgb, var(--dept-educational-text) 14%, transparent), transparent)',
  },
  {
    id: 'social',
    label: DEPARTMENTS.social.name,
    tagline: 'Community feed, check-ins & local circles',
    Mark: SocialWorldMark,
    accentBarClass: 'bg-[var(--dept-social-text)]',
    pillClass:
      'bg-[var(--dept-social-bg)] border-[var(--dept-social-border)] shadow-sm',
    activeTextClass: 'text-[var(--dept-social-text)]',
    hoverIconClass: 'group-hover:text-[var(--dept-social-text)]',
    beamBgClass: 'bg-[var(--dept-social-text)]',
    softGlowStyle:
      'linear-gradient(to top, color-mix(in srgb, var(--dept-social-text) 14%, transparent), transparent)',
  },
  {
    id: 'professional',
    label: DEPARTMENTS.professional.name,
    tagline: 'Open roles, active builds & directory',
    Mark: WorkWorldMark,
    accentBarClass: 'bg-[var(--dept-professional-text)]',
    pillClass:
      'bg-[var(--dept-professional-bg)] border-[var(--dept-professional-border)] shadow-sm',
    activeTextClass: 'text-[var(--dept-professional-text)]',
    hoverIconClass: 'group-hover:text-[var(--dept-professional-text)]',
    beamBgClass: 'bg-[var(--dept-professional-text)]',
    softGlowStyle:
      'linear-gradient(to top, color-mix(in srgb, var(--dept-professional-text) 13%, transparent), transparent)',
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  onLogout,
  theme,
  onChangeTheme,
  user,
  unreadMessages,
  unreadNotifications,
  people,
  hangoutRooms,
  studyGroups,
  opportunities,
  casualCommunities,
  discussions = [],
  socialPosts = [],
  projects = [],
  children,
}) => {
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileWorldsOpen, setMobileWorldsOpen] = useState(false);
  const [hoveredTab, setHoveredTab] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [pillRect, setPillRect] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const [hoverRect, setHoverRect] = useState<{ left: number; width: number; height: number; visible: boolean }>({
    left: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navTrackRef = useRef<HTMLElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSpotlightOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setSpotlightOpen(false);
        setProfileMenuOpen(false);
        setMobileWorldsOpen(false);
        setHoveredTab(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (spotlightOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [spotlightOpen]);

  const activeNavTab = useMemo(
    () => NAV_TABS.find((t) => t.id === currentRoute) ?? null,
    [currentRoute]
  );

  // Measure active tab to drive the smooth gliding morphing capsule
  useLayoutEffect(() => {
    const measure = () => {
      const container = navTrackRef.current;
      const activeBtn = activeNavTab ? tabRefs.current[activeNavTab.id] : null;
      if (!container || !activeBtn) {
        setPillRect((prev) => (prev.width === 0 ? prev : { ...prev, width: 0, ready: false }));
        return;
      }
      const navRect = container.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      setPillRect({
        left: btnRect.left - navRect.left - container.clientLeft,
        width: btnRect.width,
        ready: true,
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (navTrackRef.current) ro.observe(navTrackRef.current);
    const activeBtn = activeNavTab ? tabRefs.current[activeNavTab.id] : null;
    if (activeBtn) ro.observe(activeBtn);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeNavTab, currentRoute, hangoutRooms.length, studyGroups.length, opportunities.length]);

  useLayoutEffect(() => {
    const container = navTrackRef.current;
    const hoveredBtn = hoveredTab ? tabRefs.current[hoveredTab] : null;
    if (!container || !hoveredBtn) {
      setHoverRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const navRect = container.getBoundingClientRect();
    const btnRect = hoveredBtn.getBoundingClientRect();
    setHoverRect({
      left: btnRect.left - navRect.left - container.clientLeft,
      width: btnRect.width,
      height: btnRect.height,
      visible: true,
    });
  }, [hoveredTab]);

  const hoveredNavTab = useMemo(
    () => (hoveredTab ? NAV_TABS.find((t) => t.id === hoveredTab) ?? null : null),
    [hoveredTab]
  );

  const liveStats = useMemo<Partial<Record<AppRoute, { count: number; label: string }>>>(() => {
    const activeVoiceCount = hangoutRooms.reduce(
      (sum, room) => sum + (room.participants > 0 ? room.participants : 0),
      0
    );
    return {
      chilling:
        activeVoiceCount > 0
          ? { count: activeVoiceCount, label: `${activeVoiceCount} in voice rooms` }
          : hangoutRooms.length > 0
            ? { count: hangoutRooms.length, label: `${hangoutRooms.length} rooms open` }
            : undefined,
      educational:
        studyGroups.length > 0
          ? { count: studyGroups.length, label: `${studyGroups.length} study cohorts` }
          : undefined,
      professional:
        opportunities.length > 0
          ? { count: opportunities.length, label: `${opportunities.length} open roles` }
          : undefined,
    };
  }, [hangoutRooms, studyGroups.length, opportunities.length]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      context: string;
      route: AppRoute;
    }> = [];

    if (!q) {
      results.push(
        { id: 'q-dash', title: 'Home', subtitle: 'Overview of all four worlds', context: '00 Home', route: 'dashboard' },
        { id: 'q-chill', title: 'Lounge', subtitle: 'Audio rooms, squads, and media shelf', context: '01 Lounge', route: 'chilling' },
        { id: 'q-edu', title: 'Study', subtitle: 'Silent-cam study server, cohorts, and focus timer', context: '02 Study', route: 'educational' },
        { id: 'q-soc', title: 'Social', subtitle: 'Community feed, moments, and circles', context: '03 Social', route: 'social' },
        { id: 'q-pro', title: 'Work', subtitle: 'Open roles, projects, and directory', context: '04 Work', route: 'professional' },
        { id: 'q-msg', title: 'Messages', subtitle: `${unreadMessages} unread messages`, context: 'Inbox', route: 'messages' }
      );
      return results;
    }

    people.forEach((p) => {
      if (
        p.name.toLowerCase().includes(q) ||
        p.headline.toLowerCase().includes(q) ||
        (p.skills || []).some((s) => s.toLowerCase().includes(q))
      ) {
        results.push({
          id: `person-${p.id}`,
          title: p.name,
          subtitle: p.headline,
          context: 'People',
          route: p.departments[0] || 'social',
        });
      }
    });

    hangoutRooms.forEach((room) => {
      if (room.title.toLowerCase().includes(q) || room.category.toLowerCase().includes(q)) {
        results.push({
          id: `room-${room.id}`,
          title: room.title,
          subtitle: `${room.category} · Hosted by ${room.host}`,
          context: 'Lounge',
          route: 'chilling',
        });
      }
    });

    casualCommunities.forEach((c) => {
      if (c.name.toLowerCase().includes(q) || c.topic.toLowerCase().includes(q)) {
        results.push({
          id: `cc-${c.id}`,
          title: c.name,
          subtitle: `${c.topic} · ${c.members.toLocaleString()} members`,
          context: 'Lounge',
          route: 'chilling',
        });
      }
    });

    studyGroups.forEach((g) => {
      if (g.name.toLowerCase().includes(q) || g.subject.toLowerCase().includes(q)) {
        results.push({
          id: `sg-${g.id}`,
          title: g.name,
          subtitle: `${g.subject} · ${g.level}`,
          context: 'Study',
          route: 'educational',
        });
      }
    });

    discussions.forEach((d) => {
      if (d.title.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q)) {
        results.push({
          id: `disc-${d.id}`,
          title: d.title,
          subtitle: `${d.subject} · by ${d.author}`,
          context: 'Study',
          route: 'educational',
        });
      }
    });

    socialPosts.forEach((post) => {
      if (post.content.toLowerCase().includes(q) || post.topic.toLowerCase().includes(q) || post.author.toLowerCase().includes(q)) {
        results.push({
          id: `post-${post.id}`,
          title: `${post.author} in ${post.topic}`,
          subtitle: post.content.slice(0, 80),
          context: 'Social',
          route: 'social',
        });
      }
    });

    projects.forEach((proj) => {
      if (proj.title.toLowerCase().includes(q) || proj.skillsNeeded.some((s) => s.toLowerCase().includes(q))) {
        results.push({
          id: `proj-${proj.id}`,
          title: proj.title,
          subtitle: `${proj.stage} · Lead: ${proj.lead}`,
          context: 'Work',
          route: 'professional',
        });
      }
    });

    opportunities.forEach((op) => {
      if (
        op.title.toLowerCase().includes(q) ||
        op.organization.toLowerCase().includes(q) ||
        op.skills.some((s) => s.toLowerCase().includes(q))
      ) {
        results.push({
          id: `op-${op.id}`,
          title: op.title,
          subtitle: `${op.organization} · ${op.location}`,
          context: 'Work',
          route: 'professional',
        });
      }
    });

    return results.slice(0, 10);
  }, [searchQuery, people, hangoutRooms, casualCommunities, studyGroups, discussions, socialPosts, projects, opportunities, unreadMessages]);

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery, spotlightOpen]);

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setSpotlightOpen(false);
    setProfileMenuOpen(false);
    setMobileWorldsOpen(false);
    setHoveredTab(null);
    setSearchQuery('');
  };

  const edgeClass = isDepartmentId(currentRoute)
    ? WORLD_EDGE_CLASS[currentRoute]
    : WORLD_EDGE_CLASS.default;

  const isWorldRoute = isDepartmentId(currentRoute);

  return (
    <div className="min-h-dvh flex flex-col canvas-texture text-ink transition-colors">
      {/* Razor-thin 3px World Identity Horizon Line */}
      <div className={`h-[3px] w-full fixed top-0 left-0 right-0 z-50 transition-all ${edgeClass}`} />

      {/* Top Navigation Bar with Gliding Morphing World Dock */}
      <header className="sticky top-[3px] z-30 h-[64px] bg-header/95 backdrop-blur-xl border-b border-line transition-colors w-full">
        <div className="w-full h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-5">
          {/* Left: Official MELDKIN Wordmark */}
          <div className="flex items-center shrink-0">
            <BrandMark size="sm" onClick={() => handleNav('dashboard')} />
          </div>

          {/* Center (Desktop lg+): Executive Uncontained Navigation with Gliding Hairline & Magnetic Hover */}
          <nav
            ref={navTrackRef}
            aria-label="Primary navigation"
            onMouseLeave={() => setHoveredTab(null)}
            className="hidden lg:flex relative h-full items-center gap-1 xl:gap-2"
          >
            {/* Subtle gliding world-color hairline + soft borderless ambient wash on hovered inactive tab (zero box/container) */}
            {hoveredNavTab && (
              <>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 left-0 h-7 ${
                    hoverRect.visible && hoveredTab !== currentRoute
                      ? 'opacity-70 transition-[transform,width,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
                      : 'opacity-0 transition-opacity duration-150'
                  }`}
                  style={{
                    width: `${hoverRect.width}px`,
                    transform: `translateX(${hoverRect.left}px)`,
                    background: hoveredNavTab.softGlowStyle,
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-[-1px] left-0 h-[2px] rounded-full ${hoveredNavTab.beamBgClass} ${
                    hoverRect.visible && hoveredTab !== currentRoute
                      ? 'opacity-70 transition-[transform,width,opacity,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
                      : 'opacity-0 transition-opacity duration-150'
                  }`}
                  style={{
                    width: `${Math.max(0, hoverRect.width - 16)}px`,
                    transform: `translateX(${hoverRect.left + 8}px)`,
                  }}
                />
              </>
            )}

            {/* Gliding active bottom hairline + soft rising ambient light */}
            {activeNavTab && pillRect.ready && pillRect.width > 0 && (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0 left-0 h-8 transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${pillRect.width}px`,
                    transform: `translateX(${pillRect.left}px)`,
                    background: activeNavTab.softGlowStyle,
                  }}
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-[-1px] left-0 h-[2px] rounded-full transition-[transform,width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${activeNavTab.beamBgClass}`}
                  style={{
                    width: `${pillRect.width}px`,
                    transform: `translateX(${pillRect.left}px)`,
                  }}
                />
              </>
            )}

            {NAV_TABS.map((tab) => {
              const isActive = currentRoute === tab.id;
              const Mark = tab.Mark;
              const stat = liveStats[tab.id];
              const isHovered = hoveredTab === tab.id;

              return (
                <div
                  key={tab.id}
                  className="relative h-full flex items-center"
                  onMouseEnter={() => setHoveredTab(tab.id)}
                >
                  <button
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    type="button"
                    onClick={() => handleNav(tab.id)}
                    onFocus={() => setHoveredTab(tab.id)}
                    onBlur={() => setHoveredTab(null)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group relative z-10 inline-flex items-center gap-2 h-9 px-3.5 xl:px-4 rounded-lg text-[13px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? `font-semibold ${tab.activeTextClass}`
                        : isHovered
                          ? `font-medium ${tab.activeTextClass}`
                          : 'font-medium text-muted'
                    }`}
                  >
                    <Mark
                      active={isActive || isHovered}
                      className={`w-[16px] h-[16px] shrink-0 transition-all duration-150 ${
                        isActive
                          ? 'opacity-100'
                          : isHovered
                            ? 'opacity-100 -translate-y-[0.5px]'
                            : 'opacity-75'
                      }`}
                    />
                    <span className="leading-none">{tab.label}</span>
                    {stat && (
                      <span
                        className={`font-mono text-[10px] font-medium leading-none tabular-nums transition-opacity duration-150 ${
                          isActive || isHovered ? 'opacity-80' : 'text-muted/70'
                        }`}
                      >
                        {stat.count}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </nav>

          {/* Right: Search, Theme Dropdown, Hairline Divider, Inbox, Alerts, Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              aria-label="Search ecosystem (Ctrl+K)"
              className="inline-flex items-center gap-2 h-9 px-2.5 sm:px-3.5 rounded-xl bg-subtle/80 hover:bg-surface-hover border border-line hover:border-line-strong text-muted hover:text-ink transition-all cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <kbd className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded-md bg-card border border-line text-muted leading-none">
                ⌘K
              </kbd>
            </button>

            <ThemeSwitcher theme={theme} onChange={onChangeTheme} compact />

            <span className="hidden sm:block w-px h-5 bg-line mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handleNav('messages')}
              aria-label={`Messages (${unreadMessages} unread)`}
              className={`hidden sm:inline-flex relative h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                currentRoute === 'messages'
                  ? 'bg-subtle text-ink'
                  : 'text-body hover:bg-surface-hover hover:text-ink'
              }`}
            >
              <MessageSquare className="w-[17px] h-[17px]" strokeWidth={1.85} />
              {unreadMessages > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 inline-flex items-center justify-center text-[10px] leading-none font-mono font-semibold bg-brand text-brand-fg rounded-full tabular-nums">
                  {unreadMessages}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNav('notifications')}
              aria-label={`Notifications (${unreadNotifications} unread)`}
              className={`hidden sm:inline-flex relative h-9 w-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                currentRoute === 'notifications'
                  ? 'bg-subtle text-ink'
                  : 'text-body hover:bg-surface-hover hover:text-ink'
              }`}
            >
              <Bell className="w-[17px] h-[17px]" strokeWidth={1.85} />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 inline-flex items-center justify-center text-[10px] leading-none font-mono font-semibold bg-brand text-brand-fg rounded-full tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                aria-label="Open user menu"
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-full p-0.5 xl:pr-2.5 hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <Avatar
                  name={user.name}
                  initials={user.initials}
                  src={user.avatarUrl}
                  size="sm"
                />
                <span className="hidden xl:inline text-xs font-semibold text-ink max-w-[100px] truncate">
                  {user.name.split(' ')[0]}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2.5 w-[min(16rem,calc(100vw-1.5rem))] bg-card border border-line rounded-2xl shadow-2xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-divider">
                    <p className="text-sm font-display font-bold text-ink truncate">{user.name}</p>
                    <p className="text-xs text-muted truncate">
                      {user.email.endsWith('@accounts.meldkin.app') ? user.handle : user.email}
                    </p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => handleNav('profile')}
                      className="w-full px-4 py-2 text-sm text-body hover:text-ink hover:bg-surface-hover flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <User className="w-4 h-4 text-muted" />
                      <span>Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('settings')}
                      className="w-full px-4 py-2 text-sm text-body hover:text-ink hover:bg-surface-hover flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-muted" />
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('onboarding')}
                      className="w-full px-4 py-2 text-sm text-body hover:text-ink hover:bg-surface-hover flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-muted" />
                      <span>Setup guide</span>
                    </button>
                  </div>
                  <div className="border-t border-divider pt-1">
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full px-4 py-2 text-sm text-body hover:text-ink hover:bg-surface-hover flex items-center gap-2.5 text-left cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-muted" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Tablet (< lg) Clean Open World Strip */}
      <div className="hidden sm:flex lg:hidden bg-header/95 backdrop-blur-sm border-b border-line px-4 sm:px-6 items-center justify-center gap-2 overflow-x-auto thin-scroll">
        {NAV_TABS.map((tab) => {
          const Mark = tab.Mark;
          const isActive = currentRoute === tab.id;
          const stat = liveStats[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNav(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative inline-flex items-center gap-1.5 px-3 py-3 text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? `font-semibold ${tab.activeTextClass}`
                  : 'font-medium text-muted hover:text-ink'
              }`}
            >
              <Mark active={isActive} className="w-[15px] h-[15px] shrink-0" />
              <span>{tab.label}</span>
              {stat && (
                <span className="font-mono text-[10px] opacity-70 tabular-nums">
                  {stat.count}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-2 right-2 h-[2px] rounded-full ${tab.beamBgClass}`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Full-Width Content Canvas */}
      <main className="flex-1 w-full pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:pb-0">
        {children}
      </main>

      {/* Mobile (< sm): World Switcher Card Sheet */}
      {mobileWorldsOpen && (
        <div
          className="sm:hidden fixed inset-0 z-40 flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Choose a world"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setMobileWorldsOpen(false)}
          />
          <div className="relative z-10 w-full mx-3 mb-[calc(74px+env(safe-area-inset-bottom))] max-h-[calc(100dvh-110px)] overflow-y-auto thin-scroll bg-card border border-line rounded-3xl shadow-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                Jump to world
              </span>
              <button
                type="button"
                onClick={() => setMobileWorldsOpen(false)}
                className="p-1 text-muted hover:text-ink rounded-lg cursor-pointer"
                aria-label="Close worlds switcher"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_TABS.filter((t) => t.id !== 'dashboard').map((tab) => {
                const Mark = tab.Mark;
                const isActive = currentRoute === tab.id;
                const stat = liveStats[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleNav(tab.id)}
                    className={`flex flex-col items-start gap-2 p-3 rounded-2xl border text-left transition-all cursor-pointer overflow-hidden relative ${
                      isActive
                        ? `${tab.pillClass} ${tab.activeTextClass}`
                        : 'bg-subtle/60 border-line text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-0 right-0 h-1 ${tab.accentBarClass}`}
                    />
                    <div className="w-full flex items-center justify-between pt-0.5">
                      <Mark active={isActive} className="w-[18px] h-[18px] shrink-0" />
                      {stat && (
                        <span className="font-mono text-[10px] font-bold tabular-nums opacity-75">
                          {stat.count}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 w-full">
                      <p className="font-display text-sm font-bold leading-tight truncate">
                        {tab.label}
                      </p>
                      <p className={`text-[11px] truncate mt-0.5 ${isActive ? 'opacity-85' : 'text-muted'}`}>
                        {tab.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating Bottom Dock (< sm) */}
      <nav
        aria-label="Mobile quick navigation"
        className="sm:hidden fixed bottom-[max(0.625rem,env(safe-area-inset-bottom))] left-2.5 right-2.5 h-14 rounded-2xl bg-card/95 backdrop-blur-xl border border-line shadow-xl flex items-center justify-around gap-0.5 px-1 z-30"
      >
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 h-11 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            currentRoute === 'dashboard'
              ? 'bg-subtle text-ink font-semibold'
              : 'text-muted'
          }`}
        >
          <HomeWorldMark active={currentRoute === 'dashboard'} className="w-[17px] h-[17px]" />
          <span className="truncate max-w-full">Home</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileWorldsOpen((prev) => !prev)}
          aria-expanded={mobileWorldsOpen}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 h-11 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            mobileWorldsOpen || isWorldRoute
              ? 'bg-subtle text-ink font-semibold'
              : 'text-muted'
          }`}
        >
          <Grid2x2 className="w-4 h-4" strokeWidth={1.9} />
          <span className="truncate max-w-full">Worlds</span>
        </button>
        <button
          type="button"
          onClick={() => handleNav('messages')}
          className={`flex-1 min-w-0 relative flex flex-col items-center justify-center gap-0.5 h-11 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            currentRoute === 'messages'
              ? 'bg-subtle text-ink font-semibold'
              : 'text-muted'
          }`}
        >
          <span className="relative">
            <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
            {unreadMessages > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-1 inline-flex items-center justify-center text-[9px] leading-none font-mono font-semibold bg-brand text-brand-fg rounded-full tabular-nums">
                {unreadMessages}
              </span>
            )}
          </span>
          <span className="truncate max-w-full">Inbox</span>
        </button>
        <button
          type="button"
          onClick={() => handleNav('notifications')}
          className={`flex-1 min-w-0 relative flex flex-col items-center justify-center gap-0.5 h-11 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            currentRoute === 'notifications'
              ? 'bg-subtle text-ink font-semibold'
              : 'text-muted'
          }`}
        >
          <span className="relative">
            <Bell className="w-4 h-4" strokeWidth={1.9} />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-1 inline-flex items-center justify-center text-[9px] leading-none font-mono font-semibold bg-brand text-brand-fg rounded-full tabular-nums">
                {unreadNotifications}
              </span>
            )}
          </span>
          <span className="truncate max-w-full">Alerts</span>
        </button>
        <button
          type="button"
          onClick={() => handleNav('profile')}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 h-11 rounded-xl text-[10px] font-medium transition-colors cursor-pointer ${
            currentRoute === 'profile'
              ? 'bg-subtle text-ink font-semibold'
              : 'text-muted'
          }`}
        >
          <User className="w-4 h-4" strokeWidth={1.9} />
          <span className="truncate max-w-full">Profile</span>
        </button>
      </nav>

      {/* SIGNATURE ⌘K WORLD SPOTLIGHT COMMAND MODAL */}
      {spotlightOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[7vh] sm:pt-[12vh] px-3 sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label="World spotlight search"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setSpotlightOpen(false)}
          />
          <div className="relative z-10 w-full max-w-xl bg-card border border-line rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-divider">
              <Search className="w-4 h-4 text-muted shrink-0" />
              <input
                ref={inputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (searchResults.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex((i) => (i + 1) % searchResults.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex((i) => (i - 1 + searchResults.length) % searchResults.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const picked = searchResults[activeIndex] || searchResults[0];
                    if (picked) handleNav(picked.route);
                  }
                }}
                placeholder="Jump to a space, or search people, rooms, posts, roles..."
                className="flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSpotlightOpen(false)}
                className="p-1 text-muted hover:text-ink rounded-md cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[min(24rem,56dvh)] overflow-y-auto thin-scroll divide-y divide-divider">
              {searchResults.length === 0 ? (
                <p className="p-6 text-sm text-muted text-center">
                  No matches found for “{searchQuery}”.
                </p>
              ) : (
                searchResults.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleNav(item.route)}
                    className={`w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer group ${
                      idx === activeIndex ? 'bg-surface-hover' : 'hover:bg-surface-hover'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{item.title}</p>
                      <p className="text-xs text-muted truncate mt-0.5">{item.subtitle}</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted group-hover:text-ink shrink-0">
                      <span>{item.context}</span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 transition-opacity ${
                          idx === activeIndex ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      />
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="px-4 py-2 border-t border-divider bg-subtle/50 hidden sm:flex items-center justify-between text-[11px] text-muted">
              <span>Use ↑ ↓ to navigate · Enter to jump</span>
              <span>Esc to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
