import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Video, X } from 'lucide-react';
import { DEPARTMENTS, MEDIA_ASSETS } from '../../data/seedData';
import type { AppRoute, DepartmentId } from '../../types/ecosystem';
import { SafeImage } from '../common/SafeImage';

interface WelcomeTourModalProps {
  userName: string;
  onFinish: (targetRoute?: AppRoute) => void;
  onSkip: () => void;
}

interface TourSlide {
  index: string;
  kicker: string;
  title: string;
  description: string;
  highlights: string[];
  image: string;
  ctaLabel: string;
  targetRoute: AppRoute;
  accentBar: string;
}

const TOUR_SLIDES: TourSlide[] = [
  {
    index: '01',
    kicker: 'Overview',
    title: 'Four distinct worlds under one account.',
    description:
      'MELDKIN separates casual hangouts, deep study, personal moments, and career work so conversations never collide into one noisy feed.',
    highlights: ['Single sign-in', 'Context-aware profiles', 'Instant space switching'],
    image: MEDIA_ASSETS.heroFlagshipCover,
    ctaLabel: 'Explore Home',
    targetRoute: 'dashboard',
    accentBar: 'bg-white',
  },
  {
    index: '02',
    kicker: '01 · Lounge',
    title: 'Live audio, camera & screen-share rooms.',
    description:
      'Spin up your own room in seconds with real microphone, video call, and screen-sharing controls. Room hosts own moderation, access rules, and permissions.',
    highlights: ['Real WebRTC calls', 'Screen sharing', 'Host-only room controls'],
    image: MEDIA_ASSETS.studioRoomBackdrop,
    ctaLabel: 'Open Lounge',
    targetRoute: 'chilling',
    accentBar: 'bg-white/90',
  },
  {
    index: '03',
    kicker: '02 · Study',
    title: 'Focused cohorts, Q&A threads & study sprints.',
    description:
      'Join reading groups, upvote sharp answers, and work alongside a built-in focus timer in a distraction-free desk layout.',
    highlights: ['Study cohorts', 'Upvoted Q&A', '25 & 50-minute focus sprints'],
    image: DEPARTMENTS.educational.image,
    ctaLabel: 'Open Study',
    targetRoute: 'educational',
    accentBar: 'bg-white/90',
  },
  {
    index: '04',
    kicker: '03 · Social & 04 · Work',
    title: 'Keep life candid and work structured.',
    description:
      'Share snapshots in local circles without career clutter, then switch to Work to browse vetted roles, builds, and specialists by skill.',
    highlights: ['Neighborhood circles', 'Open roles & builds', 'Context-tagged DMs'],
    image: DEPARTMENTS.professional.image,
    ctaLabel: 'Open Work',
    targetRoute: 'professional',
    accentBar: 'bg-white/90',
  },
];

export const WelcomeTourModal: React.FC<WelcomeTourModalProps> = ({
  userName,
  onFinish,
  onSkip,
}) => {
  const [step, setStep] = useState(0);
  const firstName = userName.split(' ')[0] || 'there';
  const slide = TOUR_SLIDES[step];
  const isLast = step === TOUR_SLIDES.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
      if (e.key === 'ArrowRight' && step < TOUR_SLIDES.length - 1) setStep((s) => s + 1);
      if (e.key === 'ArrowLeft' && step > 0) setStep((s) => s - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onSkip]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome tour"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto md:overflow-hidden bg-card border border-line rounded-2xl grid grid-cols-1 md:grid-cols-12 shadow-2xl">
        {/* Editorial Visual Column */}
        <div className="relative md:col-span-6 h-48 sm:h-56 md:h-auto md:min-h-[460px] bg-black overflow-hidden">
          <SafeImage
            src={slide.image}
            alt={slide.title}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500"
            fallbackTitle={slide.kicker}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30" />
          <div className="relative z-10 h-full p-6 flex flex-col justify-between text-white">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="tabular-nums text-white/85">
                {slide.index} / 0{TOUR_SLIDES.length}
              </span>
              {step === 1 && (
                <span className="inline-flex items-center gap-1.5 text-white/90">
                  <Video className="w-3.5 h-3.5" />
                  Live media ready
                </span>
              )}
            </div>
            <div className="space-y-2.5">
              <div className={`w-10 h-0.5 ${slide.accentBar}`} />
              <p className="text-xs font-mono text-white/75">{slide.kicker}</p>
              <p className="text-xs text-white/80">
                {slide.highlights.join(' · ')}
              </p>
            </div>
          </div>
        </div>

        {/* Narrative & Controls Column */}
        <div className="md:col-span-6 p-5 sm:p-8 flex flex-col justify-between gap-6 sm:gap-8 bg-card">
          <div className="flex items-center justify-between">
            <span className="type-kicker">
              {step === 0 ? `Welcome, ${firstName}` : 'Quick tour'}
            </span>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Close tour"
              className="p-1.5 text-muted hover:text-ink transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            <h2 className="font-display font-semibold text-2xl sm:text-3xl tracking-[-0.02em] leading-[1.1] text-ink balance-text">
              {slide.title}
            </h2>
            <p className="type-body text-body">
              {slide.description}
            </p>
            <div className="pt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted border-t border-divider">
              {slide.highlights.map((h, i) => (
                <React.Fragment key={h}>
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{h}</span>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {/* Step Progress Hairline */}
            <div className="grid grid-cols-4 gap-1.5">
              {TOUR_SLIDES.map((s, i) => (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => setStep(i)}
                  aria-label={`Go to step ${i + 1}`}
                  className="h-1 cursor-pointer transition-colors"
                >
                  <span
                    className={`block h-full transition-colors ${
                      i <= step ? 'bg-brand' : 'bg-line'
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-body hover:text-ink transition-colors cursor-pointer py-2"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSkip}
                  className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer py-2"
                >
                  Skip tour
                </button>
              )}

              <div className="flex items-center gap-2">
                {!isLast ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s + 1)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onFinish('dashboard')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Start exploring</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {step > 0 && (
              <div className="pt-1 text-right">
                <button
                  type="button"
                  onClick={() => onFinish(slide.targetRoute as DepartmentId | AppRoute)}
                  className="text-xs font-medium text-muted hover:text-ink underline underline-offset-4 cursor-pointer"
                >
                  Jump straight to {slide.ctaLabel}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
