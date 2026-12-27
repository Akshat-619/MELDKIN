import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MapPin } from 'lucide-react';
import { DEPARTMENT_ORDER, DEPARTMENTS, INTEREST_OPTIONS, MEDIA_ASSETS } from '../../data/seedData';
import type { DepartmentId, UserProfile } from '../../types/ecosystem';
import { BrandMark } from '../common/BrandMark';
import { SafeImage } from '../common/SafeImage';
import { ThemeSwitcher, type ThemeMode } from '../common/ThemeSwitcher';
import type { CustomThemePalette } from '../../lib/customTheme';
import { DEPARTMENT_ICONS } from '../layout/AppShell';

interface OnboardingViewProps {
  initialProfile: UserProfile;
  onComplete: (updates: Partial<UserProfile>) => void;
  onCancel: () => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode, customPalette?: CustomThemePalette) => void;
}

const STEPS = [
  'Welcome',
  'Interests',
  'Spaces',
  'Identity',
  'Location',
  'Ready',
] as const;

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  initialProfile,
  onComplete,
  onCancel,
  theme,
  onChangeTheme,
}) => {
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<string[]>(initialProfile.interests);
  const [departments, setDepartments] = useState<DepartmentId[]>(initialProfile.activeDepartments);
  const [name, setName] = useState(initialProfile.name);
  const [handle, setHandle] = useState(initialProfile.handle);
  const [bio, setBio] = useState(initialProfile.bio);
  const [location, setLocation] = useState(initialProfile.location);
  const [regionScope, setRegionScope] = useState<UserProfile['regionScope']>(
    initialProfile.regionScope
  );
  const [stepError, setStepError] = useState<string | null>(null);

  const firstName = (name || initialProfile.name).split(' ')[0] || 'there';

  const toggleInterest = (item: string) => {
    setStepError(null);
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  };

  const toggleDepartment = (id: DepartmentId) => {
    setStepError(null);
    setDepartments((prev) => {
      if (prev.includes(id)) {
        return prev.length === 1 ? prev : prev.filter((d) => d !== id);
      }
      return [...prev, id];
    });
  };

  const handleNext = () => {
    setStepError(null);
    if (step === 1 && interests.length === 0) {
      setStepError('Pick at least one interest so we can tailor your spaces.');
      return;
    }
    if (step === 2 && departments.length === 0) {
      setStepError('Keep at least one active space enabled.');
      return;
    }
    if (step === 3) {
      if (!name.trim()) {
        setStepError('Please enter a display name.');
        return;
      }
      if (!handle.trim().replace(/^@+/, '')) {
        setStepError('Please enter a handle.');
        return;
      }
    }
    if (step === 4 && !location.trim()) {
      setStepError('Please enter your city or region.');
      return;
    }
    setStep((s) => s + 1);
  };

  const handleFinish = () => {
    onComplete({
      name: name.trim() || initialProfile.name,
      handle: handle.trim().startsWith('@')
        ? handle.trim()
        : `@${handle.trim() || 'member'}`,
      bio: bio.trim() || initialProfile.bio,
      location: location.trim() || initialProfile.location,
      regionScope,
      interests: interests.length > 0 ? interests : initialProfile.interests,
      activeDepartments: departments,
    });
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Persistent Editorial Column */}
      <aside className="hidden lg:flex lg:col-span-5 relative bg-black text-white flex-col justify-between p-12 overflow-hidden">
        <SafeImage
          src={step === 0 ? MEDIA_ASSETS.authEditorialArch : MEDIA_ASSETS.studioRoomBackdrop}
          alt="MELDKIN space architecture"
          className="absolute inset-0 w-full h-full object-cover transition-all duration-700"
          fallbackClassName="hidden"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/45 to-black/38" />

        <div className="relative z-10">
          <BrandMark tone="light" variant="full" size="md" onClick={onCancel} />
        </div>

        <div className="relative z-10 space-y-6">
          <p className="font-mono text-xs text-white/75 tabular-nums">
            0{step + 1} / 0{STEPS.length} · {STEPS[step]}
          </p>
          <div className="space-y-2 divide-y divide-white/15 border-t border-white/15">
            {STEPS.map((label, idx) => (
              <div
                key={label}
                className={`py-2.5 flex items-center justify-between text-xs transition-colors ${
                  idx === step
                    ? 'text-white font-semibold'
                    : idx < step
                      ? 'text-white/70'
                      : 'text-white/40'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <span className="font-mono tabular-nums">0{idx + 1}</span>
                  <span>{label}</span>
                </span>
                {idx < step && <Check className="w-3.5 h-3.5 text-white" />}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Interactive Setup Column */}
      <div className="lg:col-span-7 flex flex-col justify-between bg-card min-h-dvh">
        <header className="h-16 px-4 sm:px-10 border-b border-line flex items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="lg:hidden shrink-0">
              <BrandMark size="sm" onClick={onCancel} />
            </div>
            <span className="font-mono text-xs text-muted tabular-nums lg:hidden whitespace-nowrap">
              0{step + 1} / 0{STEPS.length}
            </span>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <ThemeSwitcher theme={theme} onChange={onChangeTheme} compact />
            <button
              type="button"
              onClick={handleFinish}
              className="text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer whitespace-nowrap"
            >
              Skip setup
            </button>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-5 sm:px-10 py-8 sm:py-10">
          <div className="w-full max-w-xl space-y-8">
            {step === 0 && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <p className="type-kicker">Welcome to MELDKIN</p>
                  <h1 className="font-display font-semibold text-3xl sm:text-4xl leading-[1.08] tracking-[-0.02em] text-ink balance-text">
                    Glad you are here, {firstName}.
                  </h1>
                  <p className="type-body text-body">
                    Let’s shape your profile across all four spaces. Right after this quick setup, we’ll walk you through a short tour of live video rooms and how each world connects.
                  </p>
                </div>

                <div className="divide-y divide-divider border-y border-divider">
                  {DEPARTMENT_ORDER.map((id, i) => {
                    const d = DEPARTMENTS[id];
                    const Icon = DEPARTMENT_ICONS[id];
                    return (
                      <div key={id} className="py-4 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <span className="font-mono text-xs text-muted tabular-nums mt-0.5">
                            0{i + 1}
                          </span>
                          <div>
                            <p className="text-sm font-display font-semibold text-ink">{d.name}</p>
                            <p className="text-xs text-muted mt-0.5">{d.tagline}</p>
                          </div>
                        </div>
                        <Icon className="w-4 h-4 shrink-0 mt-0.5 text-muted" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="type-kicker">02 · Interests</p>
                  <h1 className="type-page text-ink">Select what draws your curiosity.</h1>
                  <p className="type-body text-muted">
                    Choose topics you enjoy so MELDKIN highlights relevant rooms, study groups, and people.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand text-brand-fg border-brand'
                            : 'bg-canvas text-body border-line hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
                <p className="type-meta tabular-nums">{interests.length} selected</p>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="type-kicker">03 · Active spaces</p>
                  <h1 className="type-page text-ink">Choose your active spaces.</h1>
                  <p className="type-body text-muted">
                    Keep at least one space enabled. You can toggle any of them later in Settings.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DEPARTMENT_ORDER.map((id) => {
                    const dept = DEPARTMENTS[id];
                    const Icon = DEPARTMENT_ICONS[id];
                    const selected = departments.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleDepartment(id)}
                        className={`text-left p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                          selected
                            ? `${dept.surfaceClass} ${dept.borderClass}`
                            : 'bg-canvas border-line hover:border-line-strong'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <Icon className={`w-5 h-5 shrink-0 ${selected ? 'text-accent' : 'text-muted'}`} />
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-brand border-brand text-brand-fg'
                                : 'border-line-strong bg-card'
                            }`}
                          >
                            {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                          </span>
                        </div>
                        <div>
                          <h3 className="font-display font-semibold text-base text-ink">{dept.name}</h3>
                          <p className="text-xs text-body mt-1 leading-relaxed">{dept.tagline}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="type-kicker">04 · Identity</p>
                  <h1 className="type-page text-ink">Set your shared profile.</h1>
                  <p className="type-body text-muted">
                    This appears in the community directory. Your email stays private inside your account.
                  </p>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label htmlFor="ob-name" className="block text-xs font-semibold text-body">
                        Display name
                      </label>
                      <input
                        id="ob-name"
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full h-11 px-3.5 text-sm bg-input border border-line-strong rounded-lg text-ink focus:bg-card focus:border-ink focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="ob-handle" className="block text-xs font-semibold text-body">
                        Handle
                      </label>
                      <input
                        id="ob-handle"
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        className="w-full h-11 px-3.5 text-sm bg-input border border-line-strong rounded-lg text-ink focus:bg-card focus:border-ink focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="ob-bio" className="block text-xs font-semibold text-body">
                      Short bio
                    </label>
                    <textarea
                      id="ob-bio"
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="w-full p-3.5 text-sm bg-input border border-line-strong rounded-lg text-ink focus:bg-card focus:border-ink focus:outline-none resize-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="type-kicker">05 · Location</p>
                  <h1 className="type-page text-ink">How local should discovery be?</h1>
                  <p className="type-body text-muted">
                    Balance nearby circles with global rooms and cohorts.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ob-location" className="block text-xs font-semibold text-body">
                    City or region
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="ob-location"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Bengaluru, India"
                      className="w-full h-11 pl-10 pr-3.5 text-sm bg-input border border-line-strong rounded-lg text-ink focus:bg-card focus:border-ink focus:outline-none"
                    />
                  </div>
                </div>

                <div className="divide-y divide-divider border-y border-divider">
                  {(['Local & Remote', 'City First', 'Global Only'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setRegionScope(option)}
                      className="w-full text-left py-4 flex items-center justify-between gap-4 cursor-pointer group"
                    >
                      <div>
                        <p className="text-sm font-semibold text-ink">{option}</p>
                        <p className="text-xs text-muted mt-0.5">
                          {option === 'Local & Remote' &&
                            'Balance nearby circles and remote study or hangout rooms.'}
                          {option === 'City First' &&
                            'Prioritize people, hangouts, and roles in your city.'}
                          {option === 'Global Only' &&
                            'Focus on remote communities across time zones.'}
                        </p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                          regionScope === option
                            ? 'border-brand bg-brand'
                            : 'border-line-strong bg-card'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <p className="type-kicker">06 · Ready</p>
                  <h1 className="type-page text-ink">You are all set, {firstName}.</h1>
                  <p className="type-body text-muted">
                    Review your profile summary and enter MELDKIN to begin your guided tour.
                  </p>
                </div>

                <div className="divide-y divide-divider border-y border-divider text-sm">
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-muted">Identity</span>
                    <span className="font-semibold text-ink">
                      {name || initialProfile.name} · {handle || initialProfile.handle}
                    </span>
                  </div>
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-muted">Spaces</span>
                    <span className="font-semibold text-ink">
                      {departments.map((id) => DEPARTMENTS[id].name).join(' · ')}
                    </span>
                  </div>
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-muted">Scope</span>
                    <span className="font-semibold text-ink">
                      {location || initialProfile.location} · {regionScope}
                    </span>
                  </div>
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <span className="text-muted shrink-0">Interests</span>
                    <span className="font-semibold text-ink sm:text-right">
                      {interests.slice(0, 5).join(', ')}
                      {interests.length > 5 ? ` +${interests.length - 5}` : ''}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {stepError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {stepError}
              </p>
            )}
          </div>
        </div>

        <footer className="h-20 px-5 sm:px-10 border-t border-line flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setStepError(null);
              if (step === 0) onCancel();
              else setStep((s) => s - 1);
            }}
            className="inline-flex items-center gap-2 text-xs font-semibold text-body hover:text-ink transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{step === 0 ? 'Sign out' : 'Previous'}</span>
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer"
            >
              <span>Enter MELDKIN</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
