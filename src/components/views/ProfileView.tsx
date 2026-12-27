import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  Heart,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { DEPARTMENT_ORDER, DEPARTMENTS } from '../../data/seedData';
import type { FollowUserSummary } from '../../lib/meldkinDb';
import { isValidOptionalHttpUrl, sanitizeExternalUrl } from '../../lib/urlSafety';
import type {
  DepartmentId,
  PersonProfile,
  SocialPost,
  UserProfile,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';
import { DEPARTMENT_ICONS } from '../layout/AppShell';
import { FollowListModal, type FollowListKind } from '../profile/FollowListModal';

interface ProfileViewProps {
  user: UserProfile;
  firebaseUid: string | null;
  followersCount: number;
  followingCount: number;
  followingIds: Set<string>;
  followerIds: Set<string>;
  posts: SocialPost[];
  postMediaById?: Record<string, string[]>;
  blockedPeople?: PersonProfile[];
  onUpdateProfile: (updates: Partial<UserProfile>) => void;
  onToggleFollow: (target: FollowUserSummary, shouldFollow: boolean) => void;
  onToggleBlock?: (personId: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
  onOpenPost?: (postId: string) => void;
}

type ProfileSectionTab = 'posts' | 'worlds';

const parseList = (raw: string): string[] =>
  raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const WORLD_COVER_STYLES: Record<DepartmentId, string> = {
  chilling: 'from-emerald-500/20 via-teal-400/10 to-transparent',
  educational: 'from-amber-500/20 via-orange-400/10 to-transparent',
  social: 'from-sky-500/20 via-indigo-400/10 to-transparent',
  professional: 'from-slate-500/25 via-zinc-400/10 to-transparent',
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  firebaseUid,
  followersCount,
  followingCount,
  followingIds,
  followerIds,
  posts,
  postMediaById = {},
  blockedPeople = [],
  onUpdateProfile,
  onToggleFollow,
  onToggleBlock,
  onOpenMemberProfile,
  onOpenPost,
}) => {
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('posts');
  const [contextTab, setContextTab] = useState<DepartmentId>(
    user.activeDepartments[0] || 'social'
  );
  const [editing, setEditing] = useState(false);
  const [quickBioEditing, setQuickBioEditing] = useState(false);
  const [quickBioDraft, setQuickBioDraft] = useState(user.bio);
  const [followListState, setFollowListState] = useState<{
    open: boolean;
    tab: FollowListKind;
  }>({ open: false, tab: 'followers' });

  const [nameDraft, setNameDraft] = useState(user.name);
  const [handleDraft, setHandleDraft] = useState(user.handle);
  const [bioDraft, setBioDraft] = useState(user.bio);
  const [locationDraft, setLocationDraft] = useState(user.location);
  const [avatarUrlDraft, setAvatarUrlDraft] = useState(user.avatarUrl || '');
  const [interestsDraft, setInterestsDraft] = useState(user.interests.join(', '));
  const [skillsDraft, setSkillsDraft] = useState(user.skills.join(', '));

  const [chillGenres, setChillGenres] = useState(
    user.chillingProfile.favoriteGenres.join(', ')
  );
  const [chillAvail, setChillAvail] = useState(
    user.chillingProfile.eveningAvailability
  );
  const [chillRotation, setChillRotation] = useState(
    user.chillingProfile.currentRotation
  );

  const [eduLearning, setEduLearning] = useState(
    user.educationalProfile.currentlyLearning.join(', ')
  );
  const [eduMentor, setEduMentor] = useState(
    user.educationalProfile.mentorTopics.join(', ')
  );
  const [eduStyle, setEduStyle] = useState(user.educationalProfile.studyStyle);

  const [socialNote, setSocialNote] = useState(user.socialProfile.displayNote);
  const [socialTopics, setSocialTopics] = useState(
    user.socialProfile.favoriteTopics.join(', ')
  );

  const [proTitle, setProTitle] = useState(user.professionalProfile.title);
  const [proOrg, setProOrg] = useState(user.professionalProfile.organization);
  const [proAvail, setProAvail] = useState(user.professionalProfile.availability);
  const [proPortfolio, setProPortfolio] = useState(
    user.professionalProfile.portfolioUrl
  );

  const [savedNotice, setSavedNotice] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const myPosts = useMemo(
    () =>
      firebaseUid
        ? posts.filter((p) => p.authorId === firebaseUid)
        : [],
    [posts, firebaseUid]
  );

  const primaryDept: DepartmentId = user.activeDepartments[0] || 'social';
  const activeDept = DEPARTMENTS[contextTab];
  const safePortfolioUrl = sanitizeExternalUrl(
    user.professionalProfile.portfolioUrl || ''
  );

  const syncDraftsFromUser = () => {
    setNameDraft(user.name);
    setHandleDraft(user.handle);
    setBioDraft(user.bio);
    setQuickBioDraft(user.bio);
    setLocationDraft(user.location);
    setAvatarUrlDraft(user.avatarUrl || '');
    setInterestsDraft(user.interests.join(', '));
    setSkillsDraft(user.skills.join(', '));
    setChillGenres(user.chillingProfile.favoriteGenres.join(', '));
    setChillAvail(user.chillingProfile.eveningAvailability);
    setChillRotation(user.chillingProfile.currentRotation);
    setEduLearning(user.educationalProfile.currentlyLearning.join(', '));
    setEduMentor(user.educationalProfile.mentorTopics.join(', '));
    setEduStyle(user.educationalProfile.studyStyle);
    setSocialNote(user.socialProfile.displayNote);
    setSocialTopics(user.socialProfile.favoriteTopics.join(', '));
    setProTitle(user.professionalProfile.title);
    setProOrg(user.professionalProfile.organization);
    setProAvail(user.professionalProfile.availability);
    setProPortfolio(user.professionalProfile.portfolioUrl);
    setFormError(null);
  };

  useEffect(() => {
    if (!editing) {
      syncDraftsFromUser();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, editing]);

  const handleSaveQuickBio = () => {
    const trimmed = quickBioDraft.trim().slice(0, 500);
    onUpdateProfile({ bio: trimmed });
    setQuickBioEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!isValidOptionalHttpUrl(avatarUrlDraft)) {
      setFormError(
        'Avatar URL must start with https:// or http:// (or leave it empty).'
      );
      return;
    }
    if (!isValidOptionalHttpUrl(proPortfolio)) {
      setFormError(
        'Portfolio URL must start with https:// or http:// (or leave it empty).'
      );
      return;
    }

    const cleanedHandle = handleDraft.trim();
    const normalizedHandle = cleanedHandle
      ? cleanedHandle.startsWith('@')
        ? cleanedHandle
        : `@${cleanedHandle}`
      : user.handle;

    onUpdateProfile({
      name: nameDraft.trim() || user.name,
      handle: normalizedHandle,
      bio: bioDraft.trim(),
      location: locationDraft.trim() || user.location,
      avatarUrl: avatarUrlDraft.trim(),
      interests: parseList(interestsDraft),
      skills: parseList(skillsDraft),
      chillingProfile: {
        ...user.chillingProfile,
        favoriteGenres: parseList(chillGenres),
        eveningAvailability: chillAvail.trim(),
        currentRotation: chillRotation.trim(),
      },
      educationalProfile: {
        ...user.educationalProfile,
        currentlyLearning: parseList(eduLearning),
        mentorTopics: parseList(eduMentor),
        studyStyle: eduStyle.trim(),
      },
      socialProfile: {
        ...user.socialProfile,
        displayNote: socialNote.trim(),
        favoriteTopics: parseList(socialTopics),
      },
      professionalProfile: {
        ...user.professionalProfile,
        title: proTitle.trim(),
        organization: proOrg.trim(),
        availability: proAvail.trim(),
        portfolioUrl: proPortfolio.trim(),
      },
    });
    setEditing(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  const inputCls =
    'w-full h-10 px-3 text-sm bg-subtle border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none';

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
      {/* Editorial Identity Header Card */}
      <section className="bg-card border border-line rounded-2xl overflow-hidden">
        {/* Subtle World-Tinted Banner */}
        <div
          className={`relative h-24 sm:h-32 bg-gradient-to-br ${WORLD_COVER_STYLES[primaryDept]} border-b border-divider/60`}
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(255,255,255,0.18),transparent_55%)]" />
          <div className="absolute top-3.5 right-4 flex flex-wrap items-center gap-1.5">
            {user.activeDepartments.map((d) => {
              const Icon = DEPARTMENT_ICONS[d];
              return (
                <span
                  key={d}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-card/75 backdrop-blur-xs border border-line/70 font-mono text-[10px] uppercase tracking-[0.12em] text-ink"
                >
                  <Icon className="w-3 h-3 text-accent" strokeWidth={1.8} />
                  {DEPARTMENTS[d].shortLabel}
                </span>
              );
            })}
          </div>
        </div>

        <div className="px-5 sm:px-8 pb-6">
          {/* Avatar + Primary Action Row */}
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-10 sm:-mt-12 mb-5">
            <div className="ring-4 ring-card rounded-full shadow-lg bg-card">
              <Avatar
                name={user.name}
                initials={user.initials}
                src={user.avatarUrl}
                size="xl"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              {savedNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 mr-1">
                  <Check className="w-3.5 h-3.5" />
                  Saved
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  syncDraftsFromUser();
                  setQuickBioEditing(false);
                  setEditing((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-card border border-line-strong text-ink rounded-full hover:bg-subtle transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{editing ? 'Close editor' : 'Edit profile'}</span>
              </button>
            </div>
          </div>

          {/* Asymmetric Name + Live Stat Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-6 items-start">
            <div className="space-y-2.5 min-w-0">
              <div>
                <h1 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-ink leading-tight">
                  {user.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-muted">
                  <span className="font-mono text-body">{user.handle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {user.location}
                  </span>
                  {safePortfolioUrl && (
                    <>
                      <span aria-hidden="true">·</span>
                      <a
                        href={safePortfolioUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>
                          {safePortfolioUrl
                            .replace(/^https?:\/\//i, '')
                            .replace(/\/$/, '')}
                        </span>
                      </a>
                    </>
                  )}
                </div>
              </div>

              {/* Real-time Editable Bio */}
              {!editing &&
                (quickBioEditing ? (
                  <div className="max-w-xl space-y-2 pt-1">
                    <textarea
                      rows={2}
                      maxLength={500}
                      autoFocus
                      value={quickBioDraft}
                      onChange={(e) => setQuickBioDraft(e.target.value)}
                      placeholder="Write a short bio people see across every space..."
                      className="w-full p-2.5 text-sm bg-subtle border border-line-strong rounded-xl text-ink placeholder:text-muted focus:bg-card focus:outline-none resize-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveQuickBio}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Save bio
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickBioDraft(user.bio);
                          setQuickBioEditing(false);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-muted hover:text-ink cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="group flex items-start gap-2 max-w-2xl">
                    <p
                      className={`text-sm sm:text-[15px] leading-relaxed ${
                        user.bio ? 'text-body' : 'text-muted italic'
                      }`}
                    >
                      {user.bio || 'Add a short bio so people know what you are into.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickBioDraft(user.bio);
                        setQuickBioEditing(true);
                      }}
                      aria-label="Edit bio"
                      className="p-1 rounded-md text-muted opacity-70 hover:opacity-100 hover:text-ink hover:bg-subtle transition-all cursor-pointer shrink-0 mt-0.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

              {/* Role line if present */}
              {(user.professionalProfile.title ||
                user.professionalProfile.organization) &&
                !editing && (
                  <p className="text-xs font-medium text-ink/85">
                    {[
                      user.professionalProfile.title,
                      user.professionalProfile.organization,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
            </div>

            {/* Real-time Stat Strip (Posts · Followers · Following) */}
            <div className="grid grid-cols-3 lg:flex lg:items-center gap-3 sm:gap-6 border-t lg:border-t-0 lg:border-l border-divider pt-4 lg:pt-0 lg:pl-7 shrink-0">
              <button
                type="button"
                onClick={() => setSectionTab('posts')}
                className="group text-left lg:text-center cursor-pointer"
              >
                <p className="font-mono font-semibold text-lg sm:text-xl tabular-nums text-ink group-hover:text-accent transition-colors leading-none">
                  {myPosts.length}
                </p>
                <p className="text-[11px] text-muted mt-1.5 group-hover:text-ink transition-colors">
                  {myPosts.length === 1 ? 'Post' : 'Posts'}
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFollowListState({ open: true, tab: 'followers' })
                }
                disabled={!firebaseUid}
                className="group text-left lg:text-center cursor-pointer disabled:cursor-default"
              >
                <p className="font-mono font-semibold text-lg sm:text-xl tabular-nums text-ink group-hover:text-accent transition-colors leading-none">
                  {followersCount}
                </p>
                <p className="text-[11px] text-muted mt-1.5 group-hover:text-ink transition-colors">
                  {followersCount === 1 ? 'Follower' : 'Followers'}
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFollowListState({ open: true, tab: 'following' })
                }
                disabled={!firebaseUid}
                className="group text-left lg:text-center cursor-pointer disabled:cursor-default"
              >
                <p className="font-mono font-semibold text-lg sm:text-xl tabular-nums text-ink group-hover:text-accent transition-colors leading-none">
                  {followingCount}
                </p>
                <p className="text-[11px] text-muted mt-1.5 group-hover:text-ink transition-colors">
                  Following
                </p>
              </button>
            </div>
          </div>

          {/* Interests & Skills */}
          {!editing &&
            (user.interests.length > 0 || user.skills.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-5 mt-5 border-t border-divider/70">
                {user.interests.map((tag) => (
                  <span
                    key={`int-${tag}`}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-subtle text-body border border-line/70"
                  >
                    {tag}
                  </span>
                ))}
                {user.skills.map((skill) => (
                  <span
                    key={`sk-${skill}`}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-accent/10 text-accent"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            )}

          {/* Full Edit Profile Form */}
          {editing && (
            <form
              onSubmit={handleSaveProfile}
              className="space-y-5 pt-5 mt-5 border-t border-divider"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-name"
                    className="text-xs font-medium text-body"
                  >
                    Display name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-handle"
                    className="text-xs font-medium text-body"
                  >
                    Handle
                  </label>
                  <input
                    id="profile-handle"
                    type="text"
                    value={handleDraft}
                    onChange={(e) => setHandleDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-location"
                    className="text-xs font-medium text-body"
                  >
                    Location
                  </label>
                  <input
                    id="profile-location"
                    type="text"
                    value={locationDraft}
                    onChange={(e) => setLocationDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-avatar"
                  className="text-xs font-medium text-body"
                >
                  Avatar image URL (optional, https://...)
                </label>
                <input
                  id="profile-avatar"
                  type="url"
                  value={avatarUrlDraft}
                  onChange={(e) => setAvatarUrlDraft(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className={inputCls}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-bio"
                  className="text-xs font-medium text-body"
                >
                  Bio
                </label>
                <textarea
                  id="profile-bio"
                  rows={3}
                  maxLength={500}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full p-3 text-sm bg-subtle border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-interests"
                    className="text-xs font-medium text-body"
                  >
                    Interests (comma separated)
                  </label>
                  <input
                    id="profile-interests"
                    type="text"
                    value={interestsDraft}
                    onChange={(e) => setInterestsDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-skills"
                    className="text-xs font-medium text-body"
                  >
                    Skills (comma separated)
                  </label>
                  <input
                    id="profile-skills"
                    type="text"
                    value={skillsDraft}
                    onChange={(e) => setSkillsDraft(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-divider space-y-4">
                <p className="font-mono text-[10px] font-semibold text-muted uppercase tracking-[0.18em]">
                  Space-specific details
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-subtle/60 border border-divider space-y-3">
                    <p className="text-xs font-semibold text-ink">Lounge</p>
                    <input
                      type="text"
                      value={chillGenres}
                      onChange={(e) => setChillGenres(e.target.value)}
                      placeholder="Favorite genres (comma separated)"
                      aria-label="Favorite genres"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={chillAvail}
                      onChange={(e) => setChillAvail(e.target.value)}
                      placeholder="Evening availability"
                      aria-label="Evening availability"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={chillRotation}
                      onChange={(e) => setChillRotation(e.target.value)}
                      placeholder="Current rotation"
                      aria-label="Current rotation"
                      className={inputCls}
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-subtle/60 border border-divider space-y-3">
                    <p className="text-xs font-semibold text-ink">Study</p>
                    <input
                      type="text"
                      value={eduLearning}
                      onChange={(e) => setEduLearning(e.target.value)}
                      placeholder="Currently learning (comma separated)"
                      aria-label="Currently learning"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={eduMentor}
                      onChange={(e) => setEduMentor(e.target.value)}
                      placeholder="Mentor topics (comma separated)"
                      aria-label="Mentor topics"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={eduStyle}
                      onChange={(e) => setEduStyle(e.target.value)}
                      placeholder="Preferred study cadence"
                      aria-label="Preferred study cadence"
                      className={inputCls}
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-subtle/60 border border-divider space-y-3">
                    <p className="text-xs font-semibold text-ink">Social</p>
                    <input
                      type="text"
                      value={socialNote}
                      onChange={(e) => setSocialNote(e.target.value)}
                      placeholder="Circle intro note"
                      aria-label="Circle intro note"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={socialTopics}
                      onChange={(e) => setSocialTopics(e.target.value)}
                      placeholder="Topics (comma separated)"
                      aria-label="Social topics"
                      className={inputCls}
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-subtle/60 border border-divider space-y-3">
                    <p className="text-xs font-semibold text-ink">Work</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={proTitle}
                        onChange={(e) => setProTitle(e.target.value)}
                        placeholder="Role title"
                        aria-label="Role title"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={proOrg}
                        onChange={(e) => setProOrg(e.target.value)}
                        placeholder="Organization"
                        aria-label="Organization"
                        className={inputCls}
                      />
                    </div>
                    <input
                      type="text"
                      value={proAvail}
                      onChange={(e) => setProAvail(e.target.value)}
                      placeholder="Availability"
                      aria-label="Work availability"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={proPortfolio}
                      onChange={(e) => setProPortfolio(e.target.value)}
                      placeholder="Portfolio or website"
                      aria-label="Portfolio URL"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {formError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-full hover:bg-brand-hover cursor-pointer"
                >
                  Save changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 text-xs font-medium text-body hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Editorial Section Tabs */}
      <div className="border-b border-divider flex items-center gap-6 px-1">
        {(
          [
            { id: 'posts', label: 'Posts', count: myPosts.length },
            { id: 'worlds', label: 'Worlds', count: user.activeDepartments.length },
          ] as { id: ProfileSectionTab; label: string; count: number }[]
        ).map((item) => {
          const active = sectionTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSectionTab(item.id)}
              className={`relative pb-3 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active ? 'text-ink' : 'text-muted hover:text-body'
              }`}
            >
              <span>{item.label}</span>
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {item.count}
              </span>
              {active && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-accent" />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB: POSTS (Editorial gallery, not a rigid square clone) */}
      {sectionTab === 'posts' && (
        <section>
          {myPosts.length === 0 ? (
            <div className="bg-card border border-line rounded-2xl py-14 px-6 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-muted mx-auto" strokeWidth={1.6} />
              <p className="font-display font-medium text-base text-ink">
                No posts yet
              </p>
              <p className="text-xs text-muted max-w-sm mx-auto">
                Share photos, clips, or notes in Social and they will show up right here on your profile.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {myPosts.map((post) => {
                const mediaThumb =
                  post.image ||
                  (postMediaById[post.id] && postMediaById[post.id][0]) ||
                  '';
                const hasVideo = post.mediaType === 'video' && Boolean(post.videoUrl);
                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onOpenPost?.(post.id)}
                    className="group text-left bg-card border border-line rounded-2xl overflow-hidden flex flex-col hover:border-line-strong transition-all cursor-pointer"
                  >
                    {mediaThumb ? (
                      <div className="relative aspect-[4/3] w-full bg-subtle overflow-hidden">
                        <img
                          src={mediaThumb}
                          alt={post.imageCaption || post.topic}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        {(post.mediaCount ?? 0) > 1 && (
                          <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/65 text-white font-mono text-[10px]">
                            1/{post.mediaCount}
                          </span>
                        )}
                      </div>
                    ) : hasVideo ? (
                      <div className="relative aspect-[4/3] w-full bg-zinc-900 flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-xs border border-white/25 flex items-center justify-center text-white">
                          <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
                        </div>
                      </div>
                    ) : (
                      <div className="px-5 pt-5 pb-2 flex-1">
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent mb-2">
                          {post.topic}
                        </p>
                        <p className="text-sm text-ink leading-relaxed line-clamp-4">
                          {post.content}
                        </p>
                      </div>
                    )}

                    <div className="px-4 py-3 mt-auto flex items-center justify-between gap-2 border-t border-divider/60">
                      <div className="min-w-0">
                        {(mediaThumb || hasVideo) && (
                          <p className="text-xs text-ink truncate mb-0.5">
                            {post.content || post.topic}
                          </p>
                        )}
                        <p className="text-[11px] text-muted">{post.time}</p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-muted shrink-0">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3 h-3" />
                          {post.likes}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3 h-3" />
                          {post.commentCount ?? post.comments.length}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB: WORLDS (Contextual Identity Preview) */}
      {sectionTab === 'worlds' && (
        <section className="bg-card border border-line rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-divider flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-ink">
                How you show up in each world
              </h2>
              <p className="text-xs text-muted mt-0.5">
                One account, tailored identity across MELDKIN.
              </p>
            </div>

            <div className="inline-flex max-w-full overflow-x-auto thin-scroll items-center gap-1 p-1 bg-subtle rounded-lg">
              {DEPARTMENT_ORDER.map((id) => {
                const dept = DEPARTMENTS[id];
                const Icon = DEPARTMENT_ICONS[id];
                const active = contextTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setContextTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-card text-ink shadow-sm'
                        : 'text-body hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.8} />
                    <span>{dept.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-5 sm:p-7">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] mb-4 text-accent">
              {activeDept.name}
            </p>

            {contextTab === 'chilling' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                <div>
                  <p className="text-xs text-muted mb-1">Favorite genres</p>
                  <p
                    className={
                      user.chillingProfile.favoriteGenres.length > 0
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.chillingProfile.favoriteGenres.length > 0
                      ? user.chillingProfile.favoriteGenres.join(' · ')
                      : 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Availability</p>
                  <p
                    className={
                      user.chillingProfile.eveningAvailability
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.chillingProfile.eveningAvailability || 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Current rotation</p>
                  <p
                    className={
                      user.chillingProfile.currentRotation
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.chillingProfile.currentRotation || 'Not added yet'}
                  </p>
                </div>
              </div>
            )}

            {contextTab === 'educational' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                <div>
                  <p className="text-xs text-muted mb-1">Currently learning</p>
                  <p
                    className={
                      user.educationalProfile.currentlyLearning.length > 0
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.educationalProfile.currentlyLearning.length > 0
                      ? user.educationalProfile.currentlyLearning.join(' · ')
                      : 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Can mentor on</p>
                  <p
                    className={
                      user.educationalProfile.mentorTopics.length > 0
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.educationalProfile.mentorTopics.length > 0
                      ? user.educationalProfile.mentorTopics.join(' · ')
                      : 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Study cadence</p>
                  <p
                    className={
                      user.educationalProfile.studyStyle
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.educationalProfile.studyStyle || 'Not added yet'}
                  </p>
                </div>
              </div>
            )}

            {contextTab === 'social' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                <div className="md:col-span-2">
                  <p className="text-xs text-muted mb-1">Circle intro</p>
                  <p
                    className={
                      user.socialProfile.displayNote
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.socialProfile.displayNote || 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Topics</p>
                  <p className="font-medium text-ink">
                    {user.socialProfile.favoriteTopics.length > 0
                      ? user.socialProfile.favoriteTopics.join(' · ')
                      : 'Not added yet'}
                  </p>
                </div>
              </div>
            )}

            {contextTab === 'professional' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
                <div>
                  <p className="text-xs text-muted mb-1">Current role</p>
                  <p
                    className={
                      user.professionalProfile.title ||
                      user.professionalProfile.organization
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {[
                      user.professionalProfile.title,
                      user.professionalProfile.organization,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Availability</p>
                  <p
                    className={
                      user.professionalProfile.availability
                        ? 'font-medium text-ink'
                        : 'text-muted'
                    }
                  >
                    {user.professionalProfile.availability || 'Not added yet'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted mb-1">Experience</p>
                  <p className="font-medium text-ink tabular-nums">
                    {user.professionalProfile.experienceYears}{' '}
                    {user.professionalProfile.experienceYears === 1
                      ? 'year'
                      : 'years'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {blockedPeople.length > 0 && onToggleBlock && (
        <section className="bg-card border border-line rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-divider flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-base text-ink">
              Blocked ({blockedPeople.length})
            </h2>
            <span className="text-xs text-muted">
              Hidden from your feeds and messages
            </span>
          </div>
          <div className="divide-y divide-divider">
            {blockedPeople.map((person) => (
              <div
                key={person.id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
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
                    <p className="text-sm font-semibold text-ink truncate">
                      {person.name}
                    </p>
                    <p className="font-mono text-[11px] text-muted truncate">
                      {person.handle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleBlock(person.id)}
                  className="px-3 py-1.5 text-xs font-medium border border-line text-ink rounded-full hover:bg-subtle cursor-pointer shrink-0"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <FollowListModal
        open={followListState.open}
        targetUid={firebaseUid}
        targetName={user.name}
        initialTab={followListState.tab}
        selfUid={firebaseUid}
        followingIds={followingIds}
        followerIds={followerIds}
        onClose={() => setFollowListState((prev) => ({ ...prev, open: false }))}
        onToggleFollow={onToggleFollow}
        onSelectProfile={(targetId) => {
          onOpenMemberProfile?.(targetId);
        }}
      />
    </div>
  );
};
