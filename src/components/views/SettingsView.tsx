import React, { useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { AlertCircle, Bell, Check, Compass, Loader2, Lock, Shield, User } from 'lucide-react';
import { DEPARTMENT_ORDER, DEPARTMENTS } from '../../data/seedData';
import { auth } from '../../lib/firebase';
import type { DepartmentId, PersonProfile, UserProfile, UserSettings } from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';

interface SettingsViewProps {
  user: UserProfile;
  settings: UserSettings;
  blockedPeople?: PersonProfile[];
  onToggleBlock?: (personId: string) => void;
  onUpdateUser: (updates: Partial<UserProfile>) => void;
  onUpdateSettings: (updates: UserSettings) => void;
  onOpenTour?: () => void;
}

type SettingsTab = 'account' | 'privacy' | 'security' | 'notifications';

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="py-4 flex items-start justify-between gap-6">
    <div>
      <p className="text-sm font-medium text-ink">{label}</p>
      <p className="text-xs text-body mt-0.5 leading-relaxed">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer mt-0.5 ${
        checked ? 'bg-brand' : 'bg-line-strong'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full shadow-sm transition-transform duration-150 translate-y-0 ${
          checked ? 'translate-x-6 bg-brand-fg' : 'translate-x-1 bg-card'
        }`}
      />
    </button>
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  blockedPeople = [],
  onToggleBlock,
  onUpdateUser,
  onUpdateSettings,
  onOpenTour,
}) => {
  const [tab, setTab] = useState<SettingsTab>('account');
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [location, setLocation] = useState(user.location);
  const [emailPassword, setEmailPassword] = useState('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState({ current: '', next: '', confirm: '' });

  const currentAuthUser = auth.currentUser;
  const authEmail = currentAuthUser?.email || '';
  const hasPasswordProvider = Boolean(
    currentAuthUser?.providerData.some((p) => p.providerId === 'password')
  );
  const hasGoogleProvider = Boolean(
    currentAuthUser?.providerData.some((p) => p.providerId === 'google.com')
  );
  const isSyntheticIdentifier =
    authEmail.endsWith('@accounts.meldkin.app') &&
    (authEmail.startsWith('p.') || authEmail.startsWith('u.'));
  const canChangeEmail = Boolean(hasPasswordProvider && !isSyntheticIdentifier);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
    setLocation(user.location);
  }, [user.name, user.email, user.location]);

  const flashSaved = (message: string) => {
    setErrorBanner(null);
    setSavedBanner(message);
    setTimeout(() => setSavedBanner((cur) => (cur === message ? null : cur)), 3400);
  };

  const flashError = (message: string) => {
    setSavedBanner(null);
    setErrorBanner(message);
  };

  const handleAccountSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    const trimmedName = name.trim();
    const trimmedLocation = location.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      flashError('Full name cannot be empty.');
      return;
    }

    const emailChanged = canChangeEmail && trimmedEmail && trimmedEmail !== authEmail.toLowerCase();

    if (emailChanged) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        flashError('Enter a valid email address.');
        return;
      }
      if (!emailPassword) {
        flashError('Enter your current password to verify the email change.');
        return;
      }
      if (!currentAuthUser || !currentAuthUser.email) {
        flashError('Sign in again to update your email address.');
        return;
      }
      setAccountBusy(true);
      try {
        const cred = EmailAuthProvider.credential(currentAuthUser.email, emailPassword);
        await reauthenticateWithCredential(currentAuthUser, cred);
        await verifyBeforeUpdateEmail(currentAuthUser, trimmedEmail);
        setEmailPassword('');
        onUpdateUser({
          name: trimmedName,
          location: trimmedLocation || user.location,
        });
        flashSaved(`Verification link sent to ${trimmedEmail}. Your profile details are saved.`);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          flashError('Current password is incorrect.');
        } else if (code === 'auth/email-already-in-use') {
          flashError('That email address is already linked to another account.');
        } else if (code === 'auth/requires-recent-login') {
          flashError('Please sign out and sign back in before changing your email.');
        } else {
          flashError('Could not send the email verification link right now.');
        }
      } finally {
        setAccountBusy(false);
      }
      return;
    }

    onUpdateUser({
      name: trimmedName,
      location: trimmedLocation || user.location,
    });
    flashSaved('Account details saved live.');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    if (!currentAuthUser || !currentAuthUser.email || !hasPasswordProvider) {
      flashError('This account signs in with Google, so password management is handled in Google.');
      return;
    }
    if (!passwordDraft.current) {
      flashError('Enter your current password.');
      return;
    }
    if (passwordDraft.next.length < 8) {
      flashError('New password must be at least 8 characters long.');
      return;
    }
    if (passwordDraft.next !== passwordDraft.confirm) {
      flashError('New passwords do not match.');
      return;
    }

    setPasswordBusy(true);
    try {
      const cred = EmailAuthProvider.credential(currentAuthUser.email, passwordDraft.current);
      await reauthenticateWithCredential(currentAuthUser, cred);
      await updatePassword(currentAuthUser, passwordDraft.next);
      setPasswordDraft({ current: '', next: '', confirm: '' });
      flashSaved('Password updated successfully.');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        flashError('Current password is incorrect.');
      } else if (code === 'auth/weak-password') {
        flashError('Choose a stronger password with at least 8 characters.');
      } else if (code === 'auth/too-many-requests') {
        flashError('Too many attempts. Please wait a moment and try again.');
      } else if (code === 'auth/requires-recent-login') {
        flashError('Please sign out and sign back in before updating your password.');
      } else {
        flashError('Could not update your password right now.');
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const toggleDeptVisibility = (id: DepartmentId) => {
    onUpdateSettings({
      ...settings,
      departmentVisibility: {
        ...settings.departmentVisibility,
        [id]: !settings.departmentVisibility[id],
      },
    });
    flashSaved('Space visibility updated.');
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      <header className="border-b border-line pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <p className="type-kicker">Preferences</p>
          <h1 className="type-page text-ink">Settings</h1>
          <p className="type-body text-muted">
            Account details, privacy controls, security, and alert preferences.
          </p>
        </div>
        {errorBanner ? (
          <span role="alert" className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {errorBanner}
          </span>
        ) : savedBanner ? (
          <span role="status" className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
            <Check className="w-3.5 h-3.5 shrink-0" />
            {savedBanner}
          </span>
        ) : null}
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Tabs Column */}
        <nav className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto thin-scroll pb-1 md:pb-0" aria-label="Settings sections">
          {(
            [
              ['account', 'Account', User],
              ['privacy', 'Privacy', Lock],
              ['security', 'Security', Shield],
              ['notifications', 'Notifications', Bell],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'bg-card text-ink border border-line shadow-xs'
                  : 'text-body hover:bg-subtle hover:text-ink border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {/* Active Panel */}
        <div className="md:col-span-9 bg-card border border-line rounded-2xl p-5 sm:p-8">
          {tab === 'account' && (
            <form onSubmit={handleAccountSave} className="space-y-5">
              <div>
                <h2 className="font-display font-semibold text-lg text-ink">
                  Account details
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Shared across Lounge, Study, Social, and Work.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="set-name" className="text-sm font-medium text-body">
                    Full name
                  </label>
                  <input
                    id="set-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="set-location" className="text-sm font-medium text-body">
                    Primary location
                  </label>
                  <input
                    id="set-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="set-email" className="text-sm font-medium text-body">
                  Email address
                </label>
                <input
                  id="set-email"
                  type="email"
                  value={email}
                  disabled={!canChangeEmail}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink disabled:opacity-65 disabled:cursor-not-allowed focus:bg-card focus:border-line-strong focus:outline-none"
                />
                {!canChangeEmail ? (
                  <p className="text-xs text-muted">
                    {hasGoogleProvider
                      ? 'Managed by your Google sign-in account.'
                      : 'Phone and username sign-in accounts use an internal identifier instead of a changeable email.'}
                  </p>
                ) : (
                  email.trim().toLowerCase() !== authEmail.toLowerCase() && (
                    <div className="pt-2 space-y-1.5">
                      <label htmlFor="set-email-pw" className="text-xs font-medium text-body">
                        Current password (required to confirm email change)
                      </label>
                      <input
                        id="set-email-pw"
                        type="password"
                        value={emailPassword}
                        onChange={(e) => setEmailPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                      />
                    </div>
                  )
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                {onOpenTour ? (
                  <button
                    type="button"
                    onClick={onOpenTour}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-line text-body rounded-lg hover:bg-subtle hover:text-ink cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Replay welcome tour</span>
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={accountBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium bg-brand text-brand-fg rounded-lg hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
                >
                  {accountBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save account</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'privacy' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg text-ink">
                  Privacy & department boundaries
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Control how visible your identity is across each environment.
                </p>
              </div>

              <div className="divide-y divide-divider border-y border-divider">
                <ToggleRow
                  label="Cross-department suggestions"
                  description="Allow MELDKIN to suggest people you share interests with across multiple zones."
                  checked={settings.crossDeptSuggestions}
                  onChange={() => {
                    onUpdateSettings({
                      ...settings,
                      crossDeptSuggestions: !settings.crossDeptSuggestions,
                    });
                    flashSaved('Privacy preference saved.');
                  }}
                />
                <ToggleRow
                  label="Allow cross-department messages"
                  description="Let accepted connections start a shared chat thread from any department."
                  checked={settings.allowCrossDeptMessages}
                  onChange={() => {
                    onUpdateSettings({
                      ...settings,
                      allowCrossDeptMessages: !settings.allowCrossDeptMessages,
                    });
                    flashSaved('Privacy preference saved.');
                  }}
                />
                <ToggleRow
                  label="Keep study group history private"
                  description="Hide your Study cohort participation on Social and Lounge views."
                  checked={settings.privateStudyHistory}
                  onChange={() => {
                    onUpdateSettings({
                      ...settings,
                      privateStudyHistory: !settings.privateStudyHistory,
                    });
                    flashSaved('Privacy preference saved.');
                  }}
                />
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">Visible profile facets</p>
                <div className="divide-y divide-divider border border-line rounded-xl px-4">
                  {DEPARTMENT_ORDER.map((id) => (
                    <ToggleRow
                      key={id}
                      label={`${DEPARTMENTS[id].name} profile`}
                      description={DEPARTMENTS[id].tagline}
                      checked={settings.departmentVisibility[id]}
                      onChange={() => toggleDeptVisibility(id)}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-ink">
                  Blocked users ({blockedPeople.length})
                </p>
                {blockedPeople.length === 0 ? (
                  <p className="text-xs text-muted border border-line rounded-xl px-4 py-3.5">
                    You have not blocked anyone. You can block or report someone from their profile menu.
                  </p>
                ) : (
                  <div className="divide-y divide-divider border border-line rounded-xl px-4">
                    {blockedPeople.map((person) => (
                      <div
                        key={person.id}
                        className="py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={person.name}
                            initials={person.initials}
                            src={person.avatarUrl}
                            toneClass={person.avatarTone}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">{person.name}</p>
                            <p className="text-xs text-muted truncate">{person.handle}</p>
                          </div>
                        </div>
                        {onToggleBlock && (
                          <button
                            type="button"
                            onClick={() => onToggleBlock(person.id)}
                            className="px-3 py-1.5 text-xs font-medium border border-line text-ink rounded-lg hover:bg-subtle cursor-pointer shrink-0"
                          >
                            Unblock
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg text-ink">
                  Security
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Manage your account password and live session visibility.
                </p>
              </div>

              <div className="divide-y divide-divider border-y border-divider">
                <ToggleRow
                  label="Two-factor preference"
                  description="Record your preference for extra verification on new sign-ins."
                  checked={settings.twoFactorEnabled}
                  onChange={() => {
                    onUpdateSettings({
                      ...settings,
                      twoFactorEnabled: !settings.twoFactorEnabled,
                    });
                    flashSaved('Security setting updated.');
                  }}
                />
                <ToggleRow
                  label="Show active session indicator"
                  description="Let connections know when you are available inside open hangout rooms."
                  checked={settings.showActivityStatus}
                  onChange={() => {
                    onUpdateSettings({
                      ...settings,
                      showActivityStatus: !settings.showActivityStatus,
                    });
                    flashSaved('Security setting updated.');
                  }}
                />
              </div>

              {hasPasswordProvider ? (
                <form onSubmit={handlePasswordChange} className="space-y-4 pt-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Change password</h3>
                    <p className="text-xs text-muted mt-0.5">
                      Minimum 8 characters. We verify your current password before updating.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={passwordDraft.current}
                      onChange={(e) =>
                        setPasswordDraft((prev) => ({ ...prev, current: e.target.value }))
                      }
                      placeholder="Current password"
                      aria-label="Current password"
                      className="h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={passwordDraft.next}
                      onChange={(e) =>
                        setPasswordDraft((prev) => ({ ...prev, next: e.target.value }))
                      }
                      placeholder="New password (8+ chars)"
                      aria-label="New password"
                      className="h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={passwordDraft.confirm}
                      onChange={(e) =>
                        setPasswordDraft((prev) => ({ ...prev, confirm: e.target.value }))
                      }
                      placeholder="Confirm new password"
                      aria-label="Confirm new password"
                      className="h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={passwordBusy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-brand text-brand-fg rounded-lg hover:bg-brand-hover disabled:opacity-60 cursor-pointer"
                  >
                    {passwordBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update password</span>
                  </button>
                </form>
              ) : (
                <div className="p-4 rounded-xl bg-subtle/70 border border-line space-y-1">
                  <h3 className="text-sm font-semibold text-ink">Password managed by Google</h3>
                  <p className="text-xs text-body leading-relaxed">
                    You signed in with Google. To update your password or two-step verification, visit your Google Account security settings.
                  </p>
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display font-semibold text-lg text-ink">
                  Notification preferences
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Choose which departments can interrupt you.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-divider">
                <div>
                  <p className="text-sm font-medium text-ink">Summary digest email</p>
                  <p className="text-xs text-body">
                    Periodic recap of unread requests and cohort notes.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 p-1 bg-subtle rounded-lg">
                  {(['Daily', 'Weekly', 'Off'] as const).map((freq) => (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ ...settings, emailDigest: freq });
                        flashSaved(`Email digest set to ${freq}.`);
                      }}
                      className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                        settings.emailDigest === freq
                          ? 'bg-card text-ink shadow-sm'
                          : 'text-body hover:text-ink'
                      }`}
                    >
                      {freq}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-divider">
                {(
                  [
                    ['connectionRequests', 'Connection requests', 'Notify when someone wants to connect across departments.'],
                    ['directMessages', 'Direct messages', 'Show unread counts in the shared inbox.'],
                    ['hangoutInvites', 'Lounge invites', 'Alert when friends open a casual room or gaming squad.'],
                    ['studyReminders', 'Study reminders', 'Remind before scheduled reading group sessions.'],
                    ['socialMentions', 'Social circle mentions', 'Notify on comments and replies to your posts.'],
                    ['opportunityAlerts', 'Work opportunities', 'Surface new roles and open project collaborations.'],
                  ] as const
                ).map(([key, label, desc]) => (
                  <ToggleRow
                    key={key}
                    label={label}
                    description={desc}
                    checked={settings.notifications[key]}
                    onChange={() => {
                      onUpdateSettings({
                        ...settings,
                        notifications: {
                          ...settings.notifications,
                          [key]: !settings.notifications[key],
                        },
                      });
                      flashSaved('Notification preference updated.');
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
