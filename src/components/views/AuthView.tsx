import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Video,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { MEDIA_ASSETS } from '../../data/seedData';
import type { AuthMode } from '../../types/ecosystem';
import { auth, googleProvider } from '../../lib/firebase';
import { setPendingSignupMeta } from '../../lib/meldkinDb';
import { BrandMark } from '../common/BrandMark';
import { SafeImage } from '../common/SafeImage';
import { ThemeSwitcher, type ThemeMode } from '../common/ThemeSwitcher';
import type { CustomThemePalette } from '../../lib/customTheme';

interface AuthViewProps {
  initialMode: AuthMode;
  onBack: () => void;
  onAuthComplete: () => void;
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode, customPalette?: CustomThemePalette) => void;
}

type IdentifierMethod = 'email' | 'phone' | 'username';

const COUNTRY_CODES = [
  { code: '+1', label: 'US / CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+91', label: 'IN (+91)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+49', label: 'DE (+49)' },
  { code: '+33', label: 'FR (+33)' },
  { code: '+81', label: 'JP (+81)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+971', label: 'AE (+971)' },
];

const VALUE_POINTS = [
  {
    index: '01',
    title: 'Four isolated spaces',
    detail: 'Hangouts, study, life, and work stay visually and functionally distinct.',
  },
  {
    index: '02',
    title: 'Live video, voice & screen',
    detail: 'Drop into real peer-to-peer rooms with host-only moderation controls.',
  },
  {
    index: '03',
    title: 'Real-time cloud sync',
    detail: 'Profiles, messages, rooms, cohorts, and posts sync live across devices.',
  },
];

function normalizePhoneDigits(countryCode: string, rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.startsWith('+')) {
    return trimmed.replace(/\D/g, '');
  }
  const codeDigits = countryCode.replace(/\D/g, '');
  const localDigits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  return `${codeDigits}${localDigits}`;
}

function normalizeUsername(rawInput: string): string {
  return rawInput.trim().toLowerCase().replace(/^@+/, '');
}

type AuthErrorResult = {
  message: string;
  suggestion?: 'switch-to-login' | 'switch-to-signup';
};

function mapAuthError(err: unknown, method: IdentifierMethod, isSignup: boolean): AuthErrorResult {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const message = err instanceof Error ? err.message : '';

  if (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation' ||
    message.includes('operation-not-allowed') ||
    message.includes('PASSWORD_LOGIN_DISABLED')
  ) {
    return {
      message:
        'Email/Password sign-in is currently turned off in your Firebase project (PASSWORD_LOGIN_DISABLED). Enable Email/Password in Firebase Console → Authentication → Sign-in method, or continue with Google below.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    if (method === 'username') {
      return {
        message: 'You already have an account with that username (or someone else registered it).',
        suggestion: 'switch-to-login',
      };
    }
    if (method === 'phone') {
      return {
        message: 'An account with this phone number already exists.',
        suggestion: 'switch-to-login',
      };
    }
    return {
      message:
        'An account with this email already exists. If you joined with Google, use Sign in with Google below.',
      suggestion: 'switch-to-login',
    };
  }
  if (code === 'auth/user-not-found') {
    const label =
      method === 'username' ? 'username' : method === 'phone' ? 'phone number' : 'email address';
    return {
      message: `No account found for that ${label}.`,
      suggestion: 'switch-to-signup',
    };
  }
  if (code === 'auth/wrong-password') {
    return {
      message: 'Incorrect password for this account. Please try again.',
    };
  }
  if (code === 'auth/invalid-credential') {
    return {
      message: 'No account matched those details, or the password is incorrect.',
      suggestion: 'switch-to-signup',
    };
  }
  if (code === 'auth/weak-password') {
    return { message: 'Choose a stronger password with at least 8 characters.' };
  }
  if (code === 'auth/invalid-email') {
    return { message: 'Enter a valid email address.' };
  }
  if (code === 'auth/too-many-requests') {
    return { message: 'Too many attempts right now. Please wait a moment and try again.' };
  }
  if (code === 'auth/popup-closed-by-user' || message.includes('popup-closed-by-user')) {
    return { message: 'Sign-in window closed before finishing.' };
  }
  if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
    return { message: 'Allow popups for this site and try signing in again.' };
  }
  if (code === 'auth/network-request-failed') {
    return { message: 'Network error. Check your connection and try again.' };
  }
  return {
    message: isSignup
      ? 'Could not create your account. Please try again.'
      : 'Could not sign you in. Please try again.',
  };
}

export const AuthView: React.FC<AuthViewProps> = ({
  initialMode,
  onBack,
  onAuthComplete,
  theme,
  onChangeTheme,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>(
    initialMode === 'signup' ? 'signup' : 'login'
  );
  const [method, setMethod] = useState<IdentifierMethod>('email');

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+1');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorSuggestion, setErrorSuggestion] = useState<'switch-to-login' | 'switch-to-signup' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isSignup = mode === 'signup';

  const clearFeedback = () => {
    setError(null);
    setErrorSuggestion(null);
    setNotice(null);
  };

  const applyError = (res: AuthErrorResult) => {
    setError(res.message);
    setErrorSuggestion(res.suggestion || null);
  };

  const switchAuthMode = (target: 'login' | 'signup') => {
    setMode(target);
    setPassword('');
    setConfirmPassword('');
    clearFeedback();
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setGoogleLoading(true);
    setPendingSignupMeta(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthComplete();
    } catch (err) {
      applyError(mapAuthError(err, 'email', false));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    clearFeedback();
    if (method === 'phone') {
      setNotice(
        'Phone-number accounts cannot receive reset emails directly. Sign in with your saved password or contact support if you are locked out.'
      );
      return;
    }
    if (method === 'username') {
      setNotice(
        'Username accounts do not have a recovery email attached. If you remember the password, sign in above or continue with Google.'
      );
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter your email address above first, then click Forgot password.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setNotice('If an account exists for that email, a password reset link has been sent.');
    } catch (err) {
      applyError(mapAuthError(err, 'email', false));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    let authEmail = '';
    let formattedPhone = '';
    let cleanUsername = '';

    if (method === 'email') {
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid email address.');
        return;
      }
      authEmail = cleanEmail;
    } else if (method === 'phone') {
      const digits = normalizePhoneDigits(countryCode, phone);
      if (digits.length < 7 || digits.length > 15) {
        setError('Enter a valid phone number (7 to 15 digits).');
        return;
      }
      formattedPhone = `+${digits}`;
      authEmail = `p.${digits}@accounts.meldkin.app`;
    } else {
      cleanUsername = normalizeUsername(username);
      if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
        setError('Username must be 3–24 characters using lowercase letters, numbers, or underscores.');
        return;
      }
      authEmail = `u.${cleanUsername}@accounts.meldkin.app`;
    }

    if (isSignup) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    const cleanName = displayName.trim().slice(0, 80);

    setLoading(true);
    try {
      if (isSignup) {
        setPendingSignupMeta({
          displayName: cleanName || (method === 'username' ? cleanUsername : undefined),
          username: method === 'username' ? cleanUsername : undefined,
          phoneNumber: method === 'phone' ? formattedPhone : undefined,
          authMethod: method,
        });

        const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
        const resolvedName = cleanName || (method === 'username' ? cleanUsername : 'Member');
        await updateProfile(cred.user, { displayName: resolvedName }).catch(() => {});

        if (method === 'email') {
          sendEmailVerification(cred.user).catch(() => {});
        }
        onAuthComplete();
      } else {
        setPendingSignupMeta(null);
        await signInWithEmailAndPassword(auth, authEmail, password);
        onAuthComplete();
      }
    } catch (err) {
      setPendingSignupMeta(null);
      applyError(mapAuthError(err, method, isSignup));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink grid grid-cols-1 lg:grid-cols-12 transition-colors">
      {/* Left Full-Bleed Architectural Editorial Canvas */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0b0b0c] text-white flex-col justify-between p-12 xl:p-14 overflow-hidden">
        <SafeImage
          src={MEDIA_ASSETS.authEditorialArch}
          alt="Sunlit architectural atrium"
          className="absolute inset-0 w-full h-full object-cover"
          fallbackClassName="hidden"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/42 to-black/38"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between">
          <BrandMark tone="light" variant="full" size="lg" onClick={onBack} />
          <span className="font-mono text-xs text-white/75">
            Four spaces · One account
          </span>
        </div>

        <div className="relative z-10 space-y-8 max-w-lg">
          <div className="space-y-4">
            <div className="w-10 h-px bg-white/75" />
            <h1 className="font-display font-semibold text-4xl xl:text-[46px] leading-[1.06] tracking-[-0.024em] text-white balance-text">
              Different worlds. One calm community.
            </h1>
            <p className="text-[15px] text-white/80 leading-relaxed max-w-[44ch]">
              Step into live rooms with real video, audio, and screen sharing—without merging casual evenings into your work inbox.
            </p>
          </div>

          <div className="divide-y divide-white/15 border-t border-white/15">
            {VALUE_POINTS.map((item) => (
              <div key={item.index} className="py-4 grid grid-cols-12 gap-4 items-baseline">
                <span className="col-span-2 font-mono text-xs text-white/60 tabular-nums">
                  {item.index}
                </span>
                <div className="col-span-10 space-y-0.5">
                  <p className="text-sm font-display font-semibold text-white">{item.title}</p>
                  <p className="text-xs text-white/70 leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Crisp Sign-In / Sign-Up Panel */}
      <div className="lg:col-span-6 flex flex-col justify-between px-5 py-6 sm:p-10 lg:p-12 xl:p-16 bg-card">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <div className="lg:hidden shrink-0">
              <BrandMark onClick={onBack} size="sm" />
            </div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to overview</span>
              <span className="sm:hidden">Back</span>
            </button>
          </div>
          <ThemeSwitcher theme={theme} onChange={onChangeTheme} compact />
        </div>

        <div className="flex-1 flex items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-[440px] space-y-6">
            {/* Editorial Mode Switcher */}
            <div className="flex items-center gap-6 border-b border-line">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  clearFeedback();
                }}
                className={`pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  !isSignup
                    ? 'border-ink text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  clearFeedback();
                }}
                className={`pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  isSignup
                    ? 'border-ink text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                Create account
              </button>
            </div>

            <div className="space-y-2">
              <h2 className="font-display font-semibold text-3xl sm:text-[34px] leading-[1.1] tracking-[-0.02em] text-ink balance-text">
                {isSignup ? 'Create your MELDKIN account.' : 'Welcome back.'}
              </h2>
              <p className="type-body text-muted">
                {isSignup
                  ? 'Sign up with email, phone number, username, or Google.'
                  : 'Sign in using your email, phone number, username, or Google.'}
              </p>
            </div>

            {/* Credential Method Selector */}
            <div
              className="grid grid-cols-3 gap-1 p-1 bg-subtle border border-line rounded-lg"
              role="tablist"
              aria-label="Sign-in method"
            >
              {(
                [
                  ['email', 'Email', Mail],
                  ['phone', 'Phone', Phone],
                  ['username', 'Username', AtSign],
                ] as const
              ).map(([id, label, Icon]) => {
                const active = method === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMethod(id);
                      clearFeedback();
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-card text-ink border border-line'
                        : 'text-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-ink text-xs leading-relaxed space-y-2.5"
              >
                <p>{error}</p>
                {errorSuggestion === 'switch-to-login' && (
                  <button
                    type="button"
                    onClick={() => switchAuthMode('login')}
                    className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 cursor-pointer"
                  >
                    <span>Sign in instead</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
                {errorSuggestion === 'switch-to-signup' && (
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signup')}
                    className="inline-flex items-center gap-1.5 font-semibold underline underline-offset-4 cursor-pointer"
                  >
                    <span>Create account with these details</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="p-3.5 rounded-lg border border-accent/40 bg-accent-soft text-ink text-xs leading-relaxed"
              >
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isSignup && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="text-xs font-semibold text-body">
                    Full name (optional)
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full h-11 px-3.5 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              )}

              {method === 'email' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="text-xs font-semibold text-body">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              )}

              {method === 'phone' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-phone" className="text-xs font-semibold text-body">
                    Phone number
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="h-11 px-2.5 text-xs font-mono bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none shrink-0"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      id="auth-phone"
                      type="tel"
                      required
                      autoComplete="tel-national"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="555 234 5678"
                      className="flex-1 min-w-0 h-11 px-3.5 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted tabular-nums focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {method === 'username' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-username" className="text-xs font-semibold text-body">
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted font-mono pointer-events-none">
                      @
                    </span>
                    <input
                      id="auth-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="alex_rivera"
                      className="w-full h-11 pl-8 pr-3.5 text-sm font-mono bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-muted">
                    3–24 characters: lowercase letters, numbers, or underscores.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="text-xs font-semibold text-body">
                    Password
                  </label>
                  {!isSignup && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] font-semibold text-muted hover:text-ink underline underline-offset-4 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isSignup ? 8 : undefined}
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSignup ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full h-11 pl-3.5 pr-10 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isSignup && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-confirm" className="text-xs font-semibold text-body">
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full h-11 px-3.5 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full h-11 px-5 rounded-lg bg-brand text-brand-fg hover:bg-brand-hover disabled:opacity-60 font-semibold text-sm flex items-center justify-between transition-colors cursor-pointer group"
              >
                <span className="inline-flex items-center gap-2.5">
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {loading
                      ? isSignup
                        ? 'Creating account...'
                        : 'Signing in...'
                      : isSignup
                        ? 'Create account'
                        : 'Sign in'}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 opacity-70 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <p className="text-center text-xs text-muted pt-1">
                {isSignup ? 'Already have an account?' : 'New to MELDKIN?'}{' '}
                <button
                  type="button"
                  onClick={() => switchAuthMode(isSignup ? 'login' : 'signup')}
                  className="font-semibold text-ink underline underline-offset-4 cursor-pointer"
                >
                  {isSignup ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </form>

            {/* Hairline Divider */}
            <div className="flex items-center gap-3 text-[11px] font-mono text-muted">
              <div className="flex-1 h-px bg-divider" />
              <span>or</span>
              <div className="flex-1 h-px bg-divider" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading || googleLoading}
              className="w-full h-11 px-5 rounded-lg border border-line-strong bg-card hover:bg-subtle disabled:opacity-60 font-semibold text-sm text-ink flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.8 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.5a4.7 4.7 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 22c2.76 0 5.07-.91 6.76-2.48l-3.3-2.56c-.91.62-2.08.98-3.46.98-2.66 0-4.91-1.8-5.71-4.21H2.88v2.64A10 10 0 0 0 12 22Z"
                  />
                  <path
                    fill="currentColor"
                    d="M6.29 13.73a6.03 6.03 0 0 1 0-3.82V7.27H2.88a10 10 0 0 0 0 9.1l3.41-2.64Z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2a10 10 0 0 0-9.12 5.27l3.41 2.64C7.09 7.86 9.34 6.06 12 6.06Z"
                  />
                </svg>
              )}
              <span>
                {googleLoading
                  ? 'Connecting Google...'
                  : isSignup
                    ? 'Continue with Google'
                    : 'Sign in with Google'}
              </span>
            </button>

            <div className="pt-5 border-t border-divider space-y-2.5 text-xs text-muted">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-ink" />
                <p className="leading-relaxed">
                  Passwords are managed securely by Firebase Authentication and never stored in the app database. Phone numbers and emails stay private to your account.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Video className="w-4 h-4 shrink-0 mt-0.5 text-ink" />
                <p className="leading-relaxed">
                  Camera, microphone, and screen sharing request browser permission only when you join a room and turn them on.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted pt-4 border-t border-divider">
          <span>MELDKIN</span>
          <span>01 Lounge · 02 Study · 03 Social · 04 Work</span>
        </div>
      </div>
    </div>
  );
};
