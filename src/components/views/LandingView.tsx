import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Disc3, MonitorUp, Moon, Tv, Video, Volume2, X } from 'lucide-react';
import { ALWAYS_ON_LOUNGE_VCS, DEPARTMENT_ORDER, DEPARTMENTS, MEDIA_ASSETS } from '../../data/seedData';
import type { AppRoute, AuthMode, DepartmentId } from '../../types/ecosystem';
import { BrandMark } from '../common/BrandMark';
import { SafeImage } from '../common/SafeImage';
import { ThemeSwitcher, type ThemeMode } from '../common/ThemeSwitcher';
import type { CustomThemePalette } from '../../lib/customTheme';

interface LandingViewProps {
  onOpenAuth: (mode: AuthMode) => void;
  onEnterDemo: (route: AppRoute) => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode, customPalette?: CustomThemePalette) => void;
}

const WORLD_COPY: Record<
  DepartmentId,
  {
    tab: string;
    headline: string;
    description: string;
    detail: string;
    image: string;
    cta: string;
  }
> = {
  chilling: {
    tab: 'Lounge',
    headline: 'Drop in for late-night rooms.',
    description:
      'Browser-native video, mic, and screen-share hangouts where you set the rules. Host movie nights, co-op lobbies, or quiet audio talks without sending people off-platform.',
    detail: 'Real WebRTC video & audio · Shareable invite links',
    image: MEDIA_ASSETS.genzRooftopHangout,
    cta: 'Explore Lounge',
  },
  educational: {
    tab: 'Study',
    headline: 'Focus without the group-chat noise.',
    description:
      'Silent-cam study server, clean Q&A threads, and small reading cohorts designed to help you finish what you started—far away from memes and notifications.',
    detail: '25 & 50-minute focus blocks · Structured notes',
    image: MEDIA_ASSETS.genzCreatorDesk,
    cta: 'Explore Study',
  },
  social: {
    tab: 'Social',
    headline: 'Share life with people who get it.',
    description:
      'Unfiltered photo dumps, neighborhood hangouts, and everyday updates kept completely separate from your resume, classes, and recruiters.',
    detail: 'Friends-only circles · Zero algorithmic clutter',
    image: DEPARTMENTS.social.image,
    cta: 'Explore Social',
  },
  professional: {
    tab: 'Work',
    headline: 'Ship projects and find your team.',
    description:
      'Discover side-projects, open roles, and collaborators sorted by craft. Let the work speak without performative corporate feeds.',
    detail: 'Project rooms · Direct intros with context',
    image: DEPARTMENTS.professional.image,
    cta: 'Explore Work',
  },
};

const PRINCIPLES = [
  {
    number: '01',
    title: 'One account, four clean lanes',
    body: 'Relax in Lounge, focus in Study, share in Social, and build in Work—each space keeps its own rhythm and audience.',
  },
  {
    number: '02',
    title: 'Real calls built right in',
    body: 'Turn on your camera, mic, or screen directly in the browser. Hosts control mutes, room locks, and who gets in.',
  },
  {
    number: '03',
    title: 'Sign in your way',
    body: 'Create an account with Email, Phone number, Username, or Google. Your spaces stay synced everywhere.',
  },
  {
    number: '04',
    title: 'Messages with context',
    body: 'Every DM keeps track of which space sparked the conversation, so you always know how you connected.',
  },
];

export const LandingView: React.FC<LandingViewProps> = ({
  onOpenAuth,
  onEnterDemo,
  theme,
  onChangeTheme,
}) => {
  const [selectedWorld, setSelectedWorld] = useState<DepartmentId>('chilling');
  const [showRoomsPreview, setShowRoomsPreview] = useState(false);
  const world = WORLD_COPY[selectedWorld];

  useEffect(() => {
    if (!showRoomsPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowRoomsPreview(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showRoomsPreview]);

  return (
    <div className="min-h-dvh canvas-texture text-ink transition-colors">
      {/* Refined Executive Top Bar */}
      <header className="sticky top-0 z-30 h-[68px] bg-header backdrop-blur-xl border-b border-line transition-colors">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4 sm:gap-8">
          <BrandMark
            size="sm"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          />

          <nav
            className="hidden md:flex items-center gap-8 text-[13.5px] font-medium text-muted"
            aria-label="Primary navigation"
          >
            <a
              href="#spaces"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Spaces
            </a>
            <a
              href="#rooms"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Live rooms
            </a>
            <a
              href="#why"
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeSwitcher theme={theme} onChange={onChangeTheme} compact />
            <span className="hidden sm:block w-px h-5 bg-line" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex px-3 py-2 text-[13px] font-medium text-body hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Log in
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="soft-lift px-3.5 sm:px-4 py-2 text-[13px] font-semibold bg-brand text-brand-fg rounded-xl cursor-pointer whitespace-nowrap shrink-0 hover:bg-brand-hover"
            >
              Get started
            </button>
          </div>
        </div>
      </header>

      {/* Spacious Editorial Hero */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 sm:pt-16 lg:pt-20 pb-14 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-7">
            <p className="text-sm font-medium text-muted">
              Four spaces · One login
            </p>

            <h1 className="font-display font-semibold text-[clamp(2.1rem,5.6vw,4.75rem)] leading-[1.03] tracking-[-0.026em] text-ink balance-text">
              Your whole life, without the noise.
            </h1>

            <p className="text-base sm:text-lg text-body leading-relaxed max-w-[40ch]">
              Live rooms for late nights. Quiet desks for focus. Unfiltered circles for friends. Real projects without corporate cringe.
            </p>

            <div className="flex flex-wrap items-center gap-4 sm:gap-5 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="soft-lift inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold bg-brand text-brand-fg rounded-full cursor-pointer whitespace-nowrap hover:bg-brand-hover"
              >
                <span>Create free account</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowRoomsPreview(true)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:opacity-70 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>Preview live rooms</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] sm:aspect-[5/4] rounded-[28px] overflow-hidden bg-subtle">
              <SafeImage
                src={MEDIA_ASSETS.genzRooftopHangout}
                alt="Friends hanging out on a warm rooftop at twilight"
                className="w-full h-full object-cover"
                fallbackTitle="MELDKIN"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Clean Single-Control Spaces Explorer */}
      <section id="spaces" className="border-t border-line">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-24 space-y-10 sm:space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2.5">
              <p className="text-sm font-medium text-muted">Explore the four spaces</p>
              <h2 className="font-display font-semibold text-3xl sm:text-4xl tracking-[-0.02em] leading-[1.08] text-ink balance-text">
                Pick the mood. Switch anytime.
              </h2>
            </div>

            {/* Single segmented switcher — no duplicate cards */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-full bg-subtle self-start md:self-auto max-w-full overflow-x-auto thin-scroll"
              role="tablist"
              aria-label="Spaces"
            >
              {DEPARTMENT_ORDER.map((id) => {
                const active = selectedWorld === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedWorld(id)}
                    className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-card text-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {WORLD_COPY[id].tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7">
              <div className="relative aspect-[16/10] rounded-[28px] overflow-hidden bg-subtle">
                <SafeImage
                  src={world.image}
                  alt={DEPARTMENTS[selectedWorld].name}
                  className="w-full h-full object-cover transition-opacity duration-300"
                  fallbackTitle={DEPARTMENTS[selectedWorld].name}
                />
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <p className="text-sm font-medium text-muted">
                {DEPARTMENTS[selectedWorld].name}
              </p>
              <h3 className="font-display font-semibold text-3xl sm:text-4xl tracking-[-0.02em] leading-[1.08] text-ink balance-text">
                {world.headline}
              </h3>
              <p className="text-base text-body leading-relaxed">
                {world.description}
              </p>
              <p className="text-sm text-muted pt-2 border-t border-divider">
                {world.detail}
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => onEnterDemo(selectedWorld)}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-ink underline underline-offset-4 hover:opacity-70 transition-opacity cursor-pointer"
                >
                  <span>{world.cta}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Airy Live Rooms Showcase */}
      <section id="rooms" className="bg-card border-y border-line">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5 space-y-7 order-2 lg:order-1">
            <p className="text-sm font-medium text-muted">Built-in live rooms</p>
            <h2 className="font-display font-semibold text-3xl sm:text-4xl tracking-[-0.02em] leading-[1.08] text-ink balance-text">
              Real cam, mic, and screen share right in your browser.
            </h2>
            <p className="text-base text-body leading-relaxed">
              Spin up a room, share the link, and talk face to face. No downloads, no meeting fatigue—and whoever hosts owns the mute button and door lock.
            </p>

            <div className="grid grid-cols-2 gap-6 pt-4 border-t border-divider">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <Video className="w-4 h-4 text-muted" />
                  <span>Video &amp; voice</span>
                </p>
                <p className="text-sm text-muted">Live speaking cues and instant mute.</p>
              </div>
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                  <MonitorUp className="w-4 h-4 text-muted" />
                  <span>Screen share</span>
                </p>
                <p className="text-sm text-muted">Watch parties, study reviews, or builds.</p>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="soft-lift inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-brand text-brand-fg rounded-full cursor-pointer hover:bg-brand-hover"
              >
                <span>Start a room</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="relative aspect-[16/10] rounded-[28px] overflow-hidden bg-subtle">
              <SafeImage
                src={MEDIA_ASSETS.studioRoomBackdrop}
                alt="Warm intimate hangout room"
                className="w-full h-full object-cover"
                fallbackTitle="Live rooms"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Open Principles Grid */}
      <section id="why" className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-24 space-y-10 sm:space-y-14">
        <div className="max-w-xl space-y-2.5">
          <p className="text-sm font-medium text-muted">Overview</p>
          <h2 className="font-display font-semibold text-3xl sm:text-4xl tracking-[-0.02em] leading-[1.08] text-ink balance-text">
            Everything stays in its own lane.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-14 gap-y-12">
          {PRINCIPLES.map((item) => (
            <div key={item.number} className="pt-6 border-t border-line space-y-2.5">
              <p className="font-mono text-xs text-muted tabular-nums">{item.number}</p>
              <h3 className="font-display font-bold text-xl tracking-[-0.02em] text-ink">
                {item.title}
              </h3>
              <p className="text-base text-body leading-relaxed max-w-[46ch]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Calm Closing CTA */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 pb-14 sm:pb-24">
        <div className="rounded-[28px] sm:rounded-[32px] bg-brand text-brand-fg px-6 sm:px-12 lg:px-14 py-10 sm:py-14 lg:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-xl">
            <h2 className="font-display font-semibold text-3xl sm:text-5xl tracking-[-0.024em] leading-[1.05] balance-text">
              Start in one space. Keep all four.
            </h2>
            <p className="text-base opacity-80">
              Free to join with email, phone number, username, or Google.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="soft-lift inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold bg-card text-ink rounded-full cursor-pointer"
            >
              <span>Join free</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-3.5 text-sm font-semibold opacity-90 hover:opacity-100 underline underline-offset-4 cursor-pointer"
            >
              Log in
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-line py-8">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandMark size="sm" />
            <span className="text-sm text-muted">Different worlds. One community.</span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-sm text-muted">
            {DEPARTMENT_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onEnterDemo(id)}
                className="hover:text-ink transition-colors cursor-pointer"
              >
                {DEPARTMENTS[id].name}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {showRoomsPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Live rooms preview"
          onClick={() => setShowRoomsPreview(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-card border border-line rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
          >
            <div className="px-5 sm:px-6 py-4 border-b border-divider flex items-center justify-between gap-3">
              <div>
                <p className="type-kicker text-accent">Read-only preview</p>
                <h2 className="font-display font-bold text-lg text-ink">
                  Always-on Lounge voice channels
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRoomsPreview(false)}
                aria-label="Close rooms preview"
                className="p-1.5 text-muted hover:text-ink hover:bg-subtle rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto thin-scroll grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ALWAYS_ON_LOUNGE_VCS.map((vc) => {
                const Icon =
                  vc.category === 'Late Night'
                    ? Moon
                    : vc.category === 'Music & Audio'
                      ? Disc3
                      : vc.category === 'Watch Party'
                        ? Tv
                        : Volume2;
                return (
                  <div
                    key={vc.id}
                    className="p-4 rounded-xl bg-subtle/60 border border-line space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono text-muted">
                      <span className="inline-flex items-center gap-1.5 text-accent">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{vc.category}</span>
                      </span>
                      <span className="tabular-nums">0/{vc.capacity}</span>
                    </div>
                    <h3 className="font-display font-semibold text-base text-ink">{vc.title}</h3>
                    <p className="text-xs text-body leading-relaxed">{vc.description}</p>
                  </div>
                );
              })}
            </div>

            <div className="px-5 sm:px-6 py-4 border-t border-divider bg-card flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted">
                These topic voice channels stay open 24/7. Custom rooms close automatically when empty.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowRoomsPreview(false);
                  onOpenAuth('login');
                }}
                className="soft-lift inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer whitespace-nowrap"
              >
                <span>Sign in to join live</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
