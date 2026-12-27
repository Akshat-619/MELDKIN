import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  INITIAL_CASUAL_COMMUNITIES,
  INITIAL_DISCUSSIONS,
  INITIAL_ENTERTAINMENT,
  INITIAL_GAMING_SQUADS,
  INITIAL_HANGOUT_ROOMS,
  INITIAL_OPPORTUNITIES,
  INITIAL_PROJECTS,
  INITIAL_SETTINGS,
  INITIAL_SOCIAL_COMMUNITIES,
  INITIAL_SOCIAL_POSTS,
  INITIAL_STUDY_GROUPS,
} from '../data/seedData';
import type {
  AppRoute,
  CheckInCardTone,
  DepartmentId,
  HangoutRoom,
  NotificationCategory,
  ProfessionalOpportunity,
  ProfessionalProject,
  ReadingGoal,
  ReportReason,
  RoomSettings,
  UserProfile,
  UserSettings,
} from '../types/ecosystem';
import { db, handleFirestoreError, OperationType } from './firebase';
import { sanitizeExternalUrl } from './urlSafety';

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  access: 'open',
  allowVideo: true,
  allowScreenShare: true,
  muteOnJoin: false,
  slowChat: false,
};

const AVATAR_TONES = [
  'bg-slate-800 text-white',
  'bg-blue-800 text-white',
  'bg-teal-800 text-white',
  'bg-sky-800 text-white',
  'bg-neutral-800 text-white',
];

export function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MK';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 3);
}

export function deriveHandle(name: string, email?: string | null): string {
  const base = (name || email?.split('@')[0] || 'member')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
  return `@${base || 'member'}`;
}

export function pickAvatarTone(uid: string): string {
  let sum = 0;
  for (let i = 0; i < uid.length; i += 1) sum += uid.charCodeAt(i);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

export function formatRelativeTimeMs(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return 'Yesterday';
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toMillis !== 'function') return 'Just now';
  return formatRelativeTimeMs(ts.toMillis());
}

export function formatShortClock(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Now';
  return ts.toDate().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export interface PendingSignupMeta {
  displayName?: string;
  username?: string;
  phoneNumber?: string;
  authMethod: 'google' | 'email' | 'phone' | 'username';
}

let pendingSignupMeta: PendingSignupMeta | null = null;

export function setPendingSignupMeta(meta: PendingSignupMeta | null) {
  pendingSignupMeta = meta;
}

export interface EnsureUserResult {
  isNew: boolean;
  profile: UserProfile;
  settings: UserSettings;
  onboardingCompleted: boolean;
  tourCompleted: boolean;
  visitCount: number;
  connections: string[];
  blockedUserIds: string[];
  savedEntertainmentIds: string[];
  savedOpportunityIds: string[];
  appliedOpportunityIds: string[];
  requestedProjectIds: string[];
  savedPostIds: string[];
  readingGoals: ReadingGoal[];
  readConvTimestamps: Record<string, number>;
  opportunityNotes: Record<string, string>;
}

export async function ensureUserDocs(firebaseUser: User): Promise<EnsureUserResult> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const pubRef = doc(db, 'publicProfiles', uid);

  let userSnap;
  let pubSnap;
  try {
    [userSnap, pubSnap] = await Promise.all([getDoc(userRef), getDoc(pubRef)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  try {

    if (userSnap.exists() && pubSnap.exists()) {
      const priv = userSnap.data();
      const pub = pubSnap.data();
      const nextVisits = (typeof priv.visitCount === 'number' ? priv.visitCount : 1) + 1;
      updateDoc(userRef, {
        visitCount: nextVisits,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // non-blocking visit update
      });
      return {
        isNew: false,
        onboardingCompleted: Boolean(priv.onboardingCompleted),
        tourCompleted: Boolean(priv.tourCompleted),
        visitCount: nextVisits,
        connections: Array.isArray(priv.connections) ? priv.connections : [],
        blockedUserIds: Array.isArray(priv.blockedUserIds) ? priv.blockedUserIds : [],
        savedEntertainmentIds: Array.isArray(priv.savedEntertainmentIds) ? priv.savedEntertainmentIds : [],
        savedOpportunityIds: Array.isArray(priv.savedOpportunityIds) ? priv.savedOpportunityIds : [],
        appliedOpportunityIds: Array.isArray(priv.appliedOpportunityIds) ? priv.appliedOpportunityIds : [],
        requestedProjectIds: Array.isArray(priv.requestedProjectIds) ? priv.requestedProjectIds : [],
        savedPostIds: Array.isArray(priv.savedPostIds) ? priv.savedPostIds : [],
        readingGoals: Array.isArray(priv.readingGoals) ? (priv.readingGoals as ReadingGoal[]) : [],
        readConvTimestamps: (priv.readConvTimestamps && typeof priv.readConvTimestamps === 'object')
          ? (priv.readConvTimestamps as Record<string, number>)
          : {},
        opportunityNotes: (priv.opportunityNotes && typeof priv.opportunityNotes === 'object')
          ? (priv.opportunityNotes as Record<string, string>)
          : {},
        settings: (priv.settings as UserSettings) || INITIAL_SETTINGS,
        profile: {
          name: String(pub.name || firebaseUser.displayName || 'Member'),
          handle: String(pub.handle || deriveHandle(firebaseUser.displayName || '', firebaseUser.email)),
          email: String(priv.email || firebaseUser.email || ''),
          avatarUrl: String(pub.avatarUrl || firebaseUser.photoURL || ''),
          initials: String(pub.initials || deriveInitials(firebaseUser.displayName || 'Member')),
          bio: String(pub.bio || ''),
          location: String(pub.location || 'Remote'),
          regionScope: (priv.regionScope as UserProfile['regionScope']) || 'Local & Remote',
          activeDepartments: Array.isArray(pub.activeDepartments) && pub.activeDepartments.length > 0
            ? (pub.activeDepartments as DepartmentId[])
            : ['chilling', 'educational', 'social', 'professional'],
          interests: Array.isArray(pub.interests) ? pub.interests : [],
          skills: Array.isArray(pub.skills) ? pub.skills : [],
          chillingProfile: (priv.chillingProfile as UserProfile['chillingProfile']) || {
            favoriteGenres: [],
            eveningAvailability: 'Flexible',
            currentRotation: '',
          },
          educationalProfile: (priv.educationalProfile as UserProfile['educationalProfile']) || {
            currentlyLearning: [],
            mentorTopics: [],
            studyStyle: '25-minute sprints',
          },
          socialProfile: (priv.socialProfile as UserProfile['socialProfile']) || {
            displayNote: '',
            favoriteTopics: [],
            postsCount: 0,
          },
          professionalProfile: (priv.professionalProfile as UserProfile['professionalProfile']) || {
            title: 'Community Member',
            organization: '',
            availability: 'Open to connecting',
            experienceYears: 0,
            portfolioUrl: '',
          },
        },
      };
    }

    const meta = pendingSignupMeta;
    pendingSignupMeta = null;

    const rawEmail = (firebaseUser.email || '').slice(0, 160);
    const isSyntheticEmail = rawEmail.endsWith('@accounts.meldkin.app');
    const inferredUsername =
      meta?.username ||
      (isSyntheticEmail && rawEmail.startsWith('u.')
        ? rawEmail.slice(2).split('@')[0]
        : '');
    const displayName = (
      meta?.displayName ||
      firebaseUser.displayName ||
      inferredUsername ||
      (isSyntheticEmail ? 'Member' : rawEmail.split('@')[0]) ||
      'Member'
    ).slice(0, 80);
    const initials = deriveInitials(displayName);
    const handle = inferredUsername
      ? `@${inferredUsername.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)}`
      : deriveHandle(displayName, isSyntheticEmail ? '' : rawEmail);
    const avatarTone = pickAvatarTone(uid);
    const avatarUrl = (firebaseUser.photoURL || '').slice(0, 500);
    const email = rawEmail;
    const authMethod =
      meta?.authMethod ||
      (isSyntheticEmail
        ? rawEmail.startsWith('p.')
          ? 'phone'
          : 'username'
        : firebaseUser.providerData.some((p) => p.providerId === 'password')
          ? 'email'
          : 'google');

    const newProfile: UserProfile = {
      name: displayName,
      handle,
      email,
      avatarUrl,
      initials,
      bio: 'Exploring MELDKIN across Chilling, Educational, Social, and Professional spaces.',
      location: 'Remote',
      regionScope: 'Local & Remote',
      activeDepartments: ['chilling', 'educational', 'social', 'professional'],
      interests: ['Co-op Gaming', 'Distributed Systems', 'Urban Photography'],
      skills: ['Collaboration', 'Product Design'],
      chillingProfile: {
        favoriteGenres: ['Co-op', 'Ambient'],
        eveningAvailability: 'Evenings',
        currentRotation: 'Drop-in lounge rooms',
      },
      educationalProfile: {
        currentlyLearning: ['Systems Thinking'],
        mentorTopics: [],
        studyStyle: '25-minute sprints',
      },
      socialProfile: {
        displayNote: 'New to MELDKIN.',
        favoriteTopics: ['Everyday', 'Spaces'],
        postsCount: 0,
      },
      professionalProfile: {
        title: 'Community Member',
        organization: 'MELDKIN',
        availability: 'Open to connecting',
        experienceYears: 1,
        portfolioUrl: '',
      },
    };

    const batch = writeBatch(db);
    if (!pubSnap.exists()) {
      batch.set(pubRef, {
        uid,
        name: displayName,
        handle,
        initials,
        avatarTone,
        avatarUrl,
        location: newProfile.location,
        bio: newProfile.bio,
        headline: 'Member across all four MELDKIN spaces',
        professionalTitle: newProfile.professionalProfile.title,
        company: newProfile.professionalProfile.organization,
        activeDepartments: newProfile.activeDepartments,
        skills: newProfile.skills,
        interests: newProfile.interests,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (!userSnap.exists()) {
      const accountDoc: Record<string, unknown> = {
        uid,
        email,
        authMethod,
        regionScope: newProfile.regionScope,
        onboardingCompleted: false,
        tourCompleted: false,
        visitCount: 1,
        lastSeenAt: serverTimestamp(),
        connections: [],
        blockedUserIds: [],
        savedEntertainmentIds: [],
        savedOpportunityIds: [],
        appliedOpportunityIds: [],
        requestedProjectIds: [],
        savedPostIds: [],
        chillingProfile: newProfile.chillingProfile,
        educationalProfile: newProfile.educationalProfile,
        socialProfile: newProfile.socialProfile,
        professionalProfile: newProfile.professionalProfile,
        settings: INITIAL_SETTINGS,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (inferredUsername) accountDoc.username = inferredUsername.slice(0, 30);
      if (meta?.phoneNumber) accountDoc.phoneNumber = meta.phoneNumber.slice(0, 24);
      batch.set(userRef, accountDoc);
    }
    await batch.commit();

    return {
      isNew: true,
      onboardingCompleted: false,
      tourCompleted: false,
      visitCount: 1,
      profile: newProfile,
      settings: INITIAL_SETTINGS,
      connections: [],
      blockedUserIds: [],
      savedEntertainmentIds: [],
      savedOpportunityIds: [],
      appliedOpportunityIds: [],
      requestedProjectIds: [],
      savedPostIds: [],
      readingGoals: [],
      readConvTimestamps: {},
      opportunityNotes: {},
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveUserProfileDocs(
  uid: string,
  updates: Partial<UserProfile>,
  opts?: { onboardingCompleted?: boolean }
) {
  const pubUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const privUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.name !== undefined) {
    pubUpdates.name = updates.name.slice(0, 80);
    pubUpdates.initials = deriveInitials(updates.name);
  }
  if (updates.handle !== undefined) pubUpdates.handle = updates.handle.slice(0, 40);
  if (updates.avatarUrl !== undefined) {
    pubUpdates.avatarUrl = sanitizeExternalUrl(updates.avatarUrl).slice(0, 500);
  }
  if (updates.location !== undefined) pubUpdates.location = updates.location.slice(0, 80);
  if (updates.bio !== undefined) {
    pubUpdates.bio = updates.bio.slice(0, 500);
    pubUpdates.headline = updates.bio.slice(0, 160);
  }
  if (updates.activeDepartments !== undefined) pubUpdates.activeDepartments = updates.activeDepartments.slice(0, 4);
  if (updates.skills !== undefined) pubUpdates.skills = updates.skills.slice(0, 12);
  if (updates.interests !== undefined) pubUpdates.interests = updates.interests.slice(0, 16);
  if (updates.professionalProfile !== undefined) {
    privUpdates.professionalProfile = updates.professionalProfile;
    pubUpdates.professionalTitle = updates.professionalProfile.title.slice(0, 100);
    pubUpdates.company = updates.professionalProfile.organization.slice(0, 100);
  }
  if (updates.email !== undefined) privUpdates.email = updates.email.slice(0, 160);
  if (updates.regionScope !== undefined) privUpdates.regionScope = updates.regionScope;
  if (updates.chillingProfile !== undefined) privUpdates.chillingProfile = updates.chillingProfile;
  if (updates.educationalProfile !== undefined) privUpdates.educationalProfile = updates.educationalProfile;
  if (updates.socialProfile !== undefined) privUpdates.socialProfile = updates.socialProfile;
  if (opts?.onboardingCompleted !== undefined) privUpdates.onboardingCompleted = opts.onboardingCompleted;

  const batch = writeBatch(db);
  if (Object.keys(pubUpdates).length > 1) {
    batch.update(doc(db, 'publicProfiles', uid), pubUpdates);
  }
  if (Object.keys(privUpdates).length > 1) {
    batch.update(doc(db, 'users', uid), privUpdates);
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserSettingsDoc(uid: string, settings: UserSettings) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveTourCompletedDoc(uid: string, completed = true) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      tourCompleted: completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserListField(
  uid: string,
  field:
    | 'connections'
    | 'blockedUserIds'
    | 'savedEntertainmentIds'
    | 'savedOpportunityIds'
    | 'appliedOpportunityIds'
    | 'requestedProjectIds'
    | 'savedPostIds',
  values: string[]
) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      [field]: values.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveReadingGoalsDoc(uid: string, goals: ReadingGoal[]) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      readingGoals: goals.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveReadConvTimestampsDoc(uid: string, map: Record<string, number>) {
  try {
    const entries = Object.entries(map)
      .filter(([k, v]) => k && typeof v === 'number' && Number.isFinite(v) && v >= 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 100);
    const clean: Record<string, number> = {};
    entries.forEach(([k, v]) => {
      clean[k] = Math.floor(v);
    });
    await updateDoc(doc(db, 'users', uid), {
      readConvTimestamps: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveOpportunityNotesDoc(uid: string, notes: Record<string, string>) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      opportunityNotes: notes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createUserReportDoc(payload: {
  reporterId: string;
  reportedUid: string;
  reportedName: string;
  reason: ReportReason;
  details: string;
}) {
  try {
    await addDoc(collection(db, 'reports'), {
      reporterId: payload.reporterId,
      reportedUid: payload.reportedUid,
      reportedName: payload.reportedName.trim().slice(0, 80) || 'Member',
      reason: payload.reason,
      details: payload.details.trim().slice(0, 600),
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reports');
  }
}

// =========================================================================
// Chilling Rooms, Live Seats, Room Chat & Board Chat
// =========================================================================

export async function createRoomDoc(
  uid: string,
  user: UserProfile,
  payload: Pick<HangoutRoom, 'title' | 'category' | 'capacity' | 'description' | 'vibe' | 'settings'>,
  options?: { idPrefix?: string; mutedOnJoin?: boolean }
): Promise<string> {
  const autoId = doc(collection(db, 'rooms')).id;
  const roomId = options?.idPrefix ? `${options.idPrefix}${autoId}` : autoId;
  const roomRef = doc(db, 'rooms', roomId);
  const seatRef = doc(db, 'rooms', roomRef.id, 'members', uid);

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      title: payload.title.trim().slice(0, 80),
      hostId: uid,
      hostName: user.name.slice(0, 80),
      category: payload.category,
      capacity: Math.min(50, Math.max(2, payload.capacity)),
      description: payload.description.trim().slice(0, 300),
      vibe: (payload.vibe || '').trim().slice(0, 120),
      scheduledLabel: 'Live now',
      memberCount: 1,
      isPermanent: false,
      settings: payload.settings || DEFAULT_ROOM_SETTINGS,
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(seatRef, {
      uid,
      name: user.name.slice(0, 80),
      initials: user.initials.slice(0, 3),
      avatarTone: pickAvatarTone(uid),
      avatarUrl: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      muted: Boolean(options?.mutedOnJoin),
      deafened: false,
      videoOn: false,
      sharingScreen: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return roomRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomRef.id}`);
  }
}

export async function updateRoomDoc(roomId: string, updates: Partial<HangoutRoom>) {
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) clean.title = updates.title.trim().slice(0, 80);
  if (updates.category !== undefined) clean.category = updates.category;
  if (updates.capacity !== undefined) clean.capacity = Math.min(50, Math.max(2, updates.capacity));
  if (updates.description !== undefined) clean.description = updates.description.trim().slice(0, 300);
  if (updates.vibe !== undefined) clean.vibe = updates.vibe.trim().slice(0, 120);
  if (updates.settings !== undefined) clean.settings = updates.settings;

  try {
    await updateDoc(doc(db, 'rooms', roomId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

async function deleteSubcollectionDocs(subcollectionPath: string[], chunkSize = 400) {
  try {
    const snap = await getDocs(
      query(collection(db, ...(subcollectionPath as [string, ...string[]])), limit(200))
    );
    if (snap.empty) return;
    const docs = snap.docs;
    const step = Math.max(1, Math.min(400, chunkSize));
    for (let i = 0; i < docs.length; i += step) {
      const batch = writeBatch(db);
      docs.slice(i, i + step).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch {
    // best-effort cascade cleanup
  }
}

async function cleanupAndDeleteRoomIfEmpty(roomId: string) {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.isPermanent) return;
    if (Number(data.memberCount || 0) > 0) return;

    await Promise.all([
      deleteSubcollectionDocs(['rooms', roomId, 'messages']),
      deleteSubcollectionDocs(['rooms', roomId, 'signals']),
      deleteSubcollectionDocs(['rooms', roomId, 'soundEvents']),
    ]);

    await runTransaction(db, async (tx) => {
      const fresh = await tx.get(roomRef);
      if (!fresh.exists()) return;
      const freshData = fresh.data();
      if (freshData.isPermanent) return;
      if (Number(freshData.memberCount || 0) > 0) return;
      tx.delete(roomRef);
    });
  } catch {
    // ignore race if another user re-joined or room was already deleted
  }
}

export async function deleteRoomDoc(roomId: string) {
  try {
    await Promise.all([
      deleteSubcollectionDocs(['rooms', roomId, 'members']),
      deleteSubcollectionDocs(['rooms', roomId, 'messages']),
      deleteSubcollectionDocs(['rooms', roomId, 'signals']),
      deleteSubcollectionDocs(['rooms', roomId, 'soundEvents']),
    ]);
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}`);
  }
}

export async function joinRoomSeat(
  roomId: string,
  uid: string,
  user: UserProfile,
  muted = false,
  opts?: { permanentRoom?: HangoutRoom; isAdmin?: boolean }
) {
  const roomRef = doc(db, 'rooms', roomId);
  const seatRef = doc(db, 'rooms', roomId, 'members', uid);

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, seatSnap] = await Promise.all([tx.get(roomRef), tx.get(seatRef)]);
      if (seatSnap.exists()) {
        if (roomSnap.exists() && Number(roomSnap.data().memberCount || 0) <= 0) {
          tx.update(roomRef, {
            memberCount: 1,
            updatedAt: serverTimestamp(),
          });
        }
        return;
      }

      const safeName = (user.name || 'Member').trim().slice(0, 80) || 'Member';
      const safeInitials = (user.initials || deriveInitials(safeName) || 'MK').trim().slice(0, 3) || 'MK';
      const safeAvatar = sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500);
      const safeTone = pickAvatarTone(uid);

      if (!roomSnap.exists()) {
        if (opts?.permanentRoom) {
          const p = opts.permanentRoom;
          const cleanSettings = {
            access: p.settings?.access || DEFAULT_ROOM_SETTINGS.access,
            allowVideo: p.settings?.allowVideo ?? DEFAULT_ROOM_SETTINGS.allowVideo,
            allowScreenShare: p.settings?.allowScreenShare ?? DEFAULT_ROOM_SETTINGS.allowScreenShare,
            muteOnJoin: p.settings?.muteOnJoin ?? DEFAULT_ROOM_SETTINGS.muteOnJoin,
            slowChat: p.settings?.slowChat ?? DEFAULT_ROOM_SETTINGS.slowChat,
          };
          tx.set(roomRef, {
            title: (p.title || 'Lounge VC').trim().slice(0, 80) || 'Lounge VC',
            hostId: uid,
            hostName: (p.host || 'MELDKIN Lounge').trim().slice(0, 80) || 'MELDKIN Lounge',
            category: p.category,
            capacity: Math.min(50, Math.max(2, p.capacity)),
            description: (p.description || '').trim().slice(0, 300),
            vibe: (p.vibe || 'Always open').trim().slice(0, 120),
            scheduledLabel: 'Always open',
            memberCount: 1,
            isPermanent: true,
            settings: cleanSettings,
            visibility: 'community',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          tx.set(seatRef, {
            uid,
            name: safeName,
            initials: safeInitials,
            avatarTone: safeTone,
            avatarUrl: safeAvatar,
            muted,
            deafened: false,
            videoOn: false,
            sharingScreen: false,
            joinedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return;
        }
        throw new Error('This room has closed because everyone left.');
      }

      const data = roomSnap.data();
      const capacity = Number(data.capacity || 15);
      const count = Number(data.memberCount || 0);
      const access = data.settings?.access || 'open';
      const isHost = data.hostId === uid || Boolean(opts?.isAdmin);

      if (access === 'locked' && !isHost) {
        throw new Error('This room is currently locked by the host.');
      }
      if (count >= capacity && !isHost) {
        throw new Error('This room is full right now. Try another voice channel.');
      }

      tx.set(seatRef, {
        uid,
        name: safeName,
        initials: safeInitials,
        avatarTone: safeTone,
        avatarUrl: safeAvatar,
        muted,
        deafened: false,
        videoOn: false,
        sharingScreen: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(roomRef, {
        memberCount: Math.max(0, count) + 1,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('locked') ||
        error.message.includes('full') ||
        error.message.includes('closed'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}/members/${uid}`);
  }
}

export async function leaveRoomSeat(roomId: string, uid: string) {
  const roomRef = doc(db, 'rooms', roomId);
  const seatRef = doc(db, 'rooms', roomId, 'members', uid);
  let shouldCleanup = false;

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, seatSnap] = await Promise.all([tx.get(roomRef), tx.get(seatRef)]);
      if (!seatSnap.exists()) return;
      tx.delete(seatRef);
      if (!roomSnap.exists()) return;
      const data = roomSnap.data();
      const count = Number(data.memberCount || 0);
      if (count > 0) {
        const nextCount = count - 1;
        tx.update(roomRef, {
          memberCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        if (!data.isPermanent && nextCount <= 0) {
          shouldCleanup = true;
        }
      } else if (!data.isPermanent) {
        shouldCleanup = true;
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}/members/${uid}`);
  }

  if (shouldCleanup) {
    await cleanupAndDeleteRoomIfEmpty(roomId);
  }
}

export async function hostRemoveRoomMember(
  roomId: string,
  hostUid: string,
  hostUser: UserProfile,
  targetUid: string,
  roomTitle: string
) {
  const roomRef = doc(db, 'rooms', roomId);
  const seatRef = doc(db, 'rooms', roomId, 'members', targetUid);
  let shouldCleanup = false;

  try {
    await runTransaction(db, async (tx) => {
      const [roomSnap, seatSnap] = await Promise.all([tx.get(roomRef), tx.get(seatRef)]);
      if (!seatSnap.exists()) return;
      tx.delete(seatRef);
      if (!roomSnap.exists()) return;
      const data = roomSnap.data();
      const count = Number(data.memberCount || 0);
      if (count > 0) {
        const nextCount = count - 1;
        tx.update(roomRef, {
          memberCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        if (!data.isPermanent && nextCount <= 0) {
          shouldCleanup = true;
        }
      }
    });

    if (targetUid !== hostUid) {
      createNotificationDoc({
        recipientId: targetUid,
        actorId: hostUid,
        actorName: hostUser.name,
        actorInitials: hostUser.initials,
        actorTone: pickAvatarTone(hostUid),
        actorAvatar: sanitizeExternalUrl(hostUser.avatarUrl || ''),
        category: 'community',
        department: 'chilling',
        title: `Removed from ${roomTitle}`,
        body: 'The room host freed up your seat in this voice room.',
        actionStatus: 'none',
        targetRoute: 'chilling',
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}/members/${targetUid}`);
  }

  if (shouldCleanup) {
    await cleanupAndDeleteRoomIfEmpty(roomId);
  }
}

export async function updateRoomSeatState(
  roomId: string,
  memberUid: string,
  updates: Partial<{ muted: boolean; deafened: boolean; videoOn: boolean; sharingScreen: boolean }>,
  opts?: { silent?: boolean }
) {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', memberUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (opts?.silent) return;
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/members/${memberUid}`);
  }
}

export type ChatMediaType = 'image' | 'video' | 'gif' | 'sticker';

export interface ChatMediaAttachment {
  mediaType: ChatMediaType;
  mediaUrl: string;
  mediaCaption?: string;
  videoDuration?: number;
}

function buildChatMediaFields(attachment?: ChatMediaAttachment): Record<string, unknown> {
  if (!attachment || !attachment.mediaUrl) return {};
  const url = attachment.mediaUrl.trim();
  const isAllowed =
    url.startsWith('data:image/') ||
    url.startsWith('https://') ||
    /^sticker:[a-z0-9_-]+$/i.test(url);
  if (!isAllowed || url.length > 400000) return {};
  const fields: Record<string, unknown> = {
    mediaType: attachment.mediaType,
    mediaUrl: url,
  };
  if (attachment.mediaCaption?.trim()) {
    fields.mediaCaption = attachment.mediaCaption.trim().slice(0, 120);
  }
  if (
    attachment.mediaType === 'video' &&
    typeof attachment.videoDuration === 'number' &&
    Number.isFinite(attachment.videoDuration)
  ) {
    fields.videoDuration = Math.min(300, Math.max(0, Math.round(attachment.videoDuration)));
  }
  return fields;
}

export async function sendRoomMessageDoc(
  roomId: string,
  uid: string,
  user: UserProfile,
  text: string,
  attachment?: ChatMediaAttachment
) {
  const cleanText = text.trim().slice(0, 1000);
  const mediaFields = buildChatMediaFields(attachment);
  if (!cleanText && !mediaFields.mediaType) return;
  try {
    await addDoc(collection(db, 'rooms', roomId, 'messages'), {
      authorId: uid,
      authorName: user.name.slice(0, 80),
      authorInitials: user.initials.slice(0, 3),
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      text: cleanText,
      ...mediaFields,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/messages`);
  }
}

export async function updateRoomMessageDoc(roomId: string, messageId: string, text: string) {
  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) return;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      text: cleanText,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function deleteRoomMessageDoc(roomId: string, messageId: string) {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function sendRoomSoundEventDoc(
  roomId: string,
  uid: string,
  user: UserProfile,
  soundId: string
) {
  try {
    await addDoc(collection(db, 'rooms', roomId, 'soundEvents'), {
      senderId: uid,
      senderName: (user.name || 'Member').slice(0, 80),
      soundId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/soundEvents`);
  }
}

export async function sendRoomSignalDoc(
  roomId: string,
  fromUid: string,
  toUid: string,
  type: 'offer' | 'answer' | 'ice' | 'bye',
  extra?: { sdp?: string; candidate?: Record<string, unknown> }
) {
  try {
    const payload: Record<string, unknown> = {
      fromUid,
      toUid,
      type,
      createdAt: serverTimestamp(),
    };
    if (extra?.sdp !== undefined) payload.sdp = extra.sdp.slice(0, 24000);
    if (extra?.candidate !== undefined) payload.candidate = extra.candidate;
    await addDoc(collection(db, 'rooms', roomId, 'signals'), payload);
  } catch (error) {
    console.warn('Signal send skipped:', error);
  }
}

export async function deleteRoomSignalDoc(roomId: string, signalId: string) {
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'signals', signalId));
  } catch {
    // ignore cleanup failures
  }
}

export async function sendBoardMessageDoc(
  channelId: 'general' | 'gaming-lfg' | 'listening-notes' | 'watch-party',
  uid: string,
  user: UserProfile,
  text: string,
  attachment?: ChatMediaAttachment
) {
  const cleanText = text.trim().slice(0, 1200);
  const mediaFields = buildChatMediaFields(attachment);
  if (!cleanText && !mediaFields.mediaType) return;
  try {
    await addDoc(collection(db, 'boardMessages'), {
      channelId,
      authorId: uid,
      authorName: user.name.slice(0, 80),
      authorInitials: user.initials.slice(0, 3),
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      roleTag: 'Member',
      text: cleanText,
      ...mediaFields,
      visibility: 'community',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'boardMessages');
  }
}

export async function updateBoardMessageDoc(messageId: string, text: string) {
  const cleanText = text.trim().slice(0, 1200);
  if (!cleanText) return;
  try {
    await updateDoc(doc(db, 'boardMessages', messageId), {
      text: cleanText,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `boardMessages/${messageId}`);
  }
}

export async function deleteBoardMessageDoc(messageId: string) {
  try {
    await deleteDoc(doc(db, 'boardMessages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `boardMessages/${messageId}`);
  }
}

// =========================================================================
// Custom Lounge Chat Channels (owner-moderated)
// =========================================================================

export type CustomChatAccess = 'open' | 'locked';

export interface CustomChatChannel {
  id: string;
  name: string;
  topic: string;
  ownerId: string;
  ownerName: string;
  capacity: number;
  memberCount: number;
  access: CustomChatAccess;
  slowChat: boolean;
  readonly: boolean;
  bannedUids: string[];
  pinnedMessageId?: string;
  createdAtMs: number;
}

export interface CustomChatChannelMember {
  uid: string;
  name: string;
  initials: string;
  avatarTone: string;
  avatarUrl?: string;
  muted: boolean;
  joinedAtMs: number;
}

export interface CreateCustomChatChannelInput {
  name: string;
  topic: string;
  capacity: number;
  access: CustomChatAccess;
  slowChat: boolean;
  readonly: boolean;
}

export async function createCustomChatChannelDoc(
  uid: string,
  user: UserProfile,
  input: CreateCustomChatChannelInput
): Promise<string | null> {
  const cleanName = input.name.trim().slice(0, 40);
  if (cleanName.length < 2) {
    throw new Error('Channel name must be at least 2 characters.');
  }
  const cleanTopic = input.topic.trim().slice(0, 180);
  const safeCapacity = Math.min(200, Math.max(2, Math.round(Number(input.capacity) || 25)));
  const channelRef = doc(collection(db, 'chatChannels'));
  const memberRef = doc(db, 'chatChannels', channelRef.id, 'members', uid);

  try {
    const batch = writeBatch(db);
    batch.set(channelRef, {
      name: cleanName,
      topic: cleanTopic,
      ownerId: uid,
      ownerName: (user.name || 'Member').slice(0, 80),
      capacity: safeCapacity,
      memberCount: 1,
      access: input.access,
      slowChat: Boolean(input.slowChat),
      readonly: Boolean(input.readonly),
      bannedUids: [],
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid,
      name: (user.name || 'Member').slice(0, 80),
      initials: (user.initials || 'MK').slice(0, 3),
      avatarTone: pickAvatarTone(uid),
      avatarUrl: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      muted: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return channelRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'chatChannels');
    return null;
  }
}

export async function updateCustomChatChannelDoc(
  channelId: string,
  updates: Partial<{
    name: string;
    topic: string;
    capacity: number;
    access: CustomChatAccess;
    slowChat: boolean;
    readonly: boolean;
    pinnedMessageId: string;
  }>
) {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) {
    const clean = updates.name.trim().slice(0, 40);
    if (clean.length < 2) throw new Error('Channel name must be at least 2 characters.');
    payload.name = clean;
  }
  if (updates.topic !== undefined) {
    payload.topic = updates.topic.trim().slice(0, 180);
  }
  if (updates.capacity !== undefined) {
    payload.capacity = Math.min(200, Math.max(2, Math.round(Number(updates.capacity) || 25)));
  }
  if (updates.access !== undefined) payload.access = updates.access;
  if (updates.slowChat !== undefined) payload.slowChat = Boolean(updates.slowChat);
  if (updates.readonly !== undefined) payload.readonly = Boolean(updates.readonly);
  if (updates.pinnedMessageId !== undefined) {
    payload.pinnedMessageId = updates.pinnedMessageId.slice(0, 128);
  }

  try {
    await updateDoc(doc(db, 'chatChannels', channelId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatChannels/${channelId}`);
  }
}

export async function joinCustomChatChannel(channelId: string, uid: string, user: UserProfile) {
  const channelRef = doc(db, 'chatChannels', channelId);
  const memberRef = doc(db, 'chatChannels', channelId, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const [chanSnap, memSnap] = await Promise.all([tx.get(channelRef), tx.get(memberRef)]);
      if (!chanSnap.exists()) throw new Error('Channel no longer exists.');
      if (memSnap.exists()) return;
      const data = chanSnap.data();
      const banned: string[] = Array.isArray(data.bannedUids) ? data.bannedUids : [];
      if (data.ownerId !== uid) {
        if (banned.includes(uid)) {
          throw new Error('You have been banned from this channel by its owner.');
        }
        if (data.access === 'locked') {
          throw new Error('This channel is locked to new members.');
        }
        const count = Number(data.memberCount || 0);
        const cap = Number(data.capacity || 25);
        if (count >= cap) {
          throw new Error('This channel has reached its member capacity.');
        }
      }
      const nextCount = Math.max(0, Number(data.memberCount || 0)) + 1;
      tx.set(memberRef, {
        uid,
        name: (user.name || 'Member').slice(0, 80),
        initials: (user.initials || 'MK').slice(0, 3),
        avatarTone: pickAvatarTone(uid),
        avatarUrl: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
        muted: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(channelRef, {
        memberCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('banned') ||
        error.message.includes('locked') ||
        error.message.includes('capacity') ||
        error.message.includes('longer exists'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `chatChannels/${channelId}/members/${uid}`);
  }
}

export async function leaveCustomChatChannel(channelId: string, uid: string) {
  const channelRef = doc(db, 'chatChannels', channelId);
  const memberRef = doc(db, 'chatChannels', channelId, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const [chanSnap, memSnap] = await Promise.all([tx.get(channelRef), tx.get(memberRef)]);
      if (!memSnap.exists()) return;
      tx.delete(memberRef);
      if (!chanSnap.exists()) return;
      const count = Number(chanSnap.data().memberCount || 0);
      if (count > 0) {
        tx.update(channelRef, {
          memberCount: count - 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatChannels/${channelId}/members/${uid}`);
  }
}

export async function ownerKickOrBanChatMember(
  channelId: string,
  ownerUid: string,
  ownerUser: UserProfile,
  targetUid: string,
  channelName: string,
  alsoBan: boolean
) {
  if (targetUid === ownerUid) return;
  const channelRef = doc(db, 'chatChannels', channelId);
  const memberRef = doc(db, 'chatChannels', channelId, 'members', targetUid);

  try {
    await runTransaction(db, async (tx) => {
      const [chanSnap, memSnap] = await Promise.all([tx.get(channelRef), tx.get(memberRef)]);
      if (!chanSnap.exists()) return;
      const data = chanSnap.data();
      const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (memSnap.exists()) {
        tx.delete(memberRef);
        const count = Number(data.memberCount || 0);
        if (count > 0) {
          updates.memberCount = count - 1;
        }
      }
      if (alsoBan) {
        const currentBanned: string[] = Array.isArray(data.bannedUids) ? data.bannedUids : [];
        if (!currentBanned.includes(targetUid) && currentBanned.length < 100) {
          updates.bannedUids = [...currentBanned, targetUid];
        }
      }
      tx.update(channelRef, updates);
    });

    createNotificationDoc({
      recipientId: targetUid,
      actorId: ownerUid,
      actorName: ownerUser.name,
      actorInitials: ownerUser.initials,
      actorTone: pickAvatarTone(ownerUid),
      actorAvatar: sanitizeExternalUrl(ownerUser.avatarUrl || ''),
      category: 'community',
      department: 'chilling',
      title: alsoBan ? `Banned from #${channelName}` : `Removed from #${channelName}`,
      body: alsoBan
        ? 'The channel owner removed and banned you from rejoining this chat channel.'
        : 'The channel owner removed you from this chat channel.',
      actionStatus: 'none',
      targetRoute: 'chilling',
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatChannels/${channelId}/members/${targetUid}`);
  }
}

export async function ownerUnbanChatMember(channelId: string, targetUid: string) {
  const channelRef = doc(db, 'chatChannels', channelId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(channelRef);
      if (!snap.exists()) return;
      const currentBanned: string[] = Array.isArray(snap.data().bannedUids) ? snap.data().bannedUids : [];
      tx.update(channelRef, {
        bannedUids: currentBanned.filter((id) => id !== targetUid),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatChannels/${channelId}`);
  }
}

export async function ownerToggleChatMemberMute(
  channelId: string,
  targetUid: string,
  muted: boolean
) {
  try {
    await updateDoc(doc(db, 'chatChannels', channelId, 'members', targetUid), {
      muted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatChannels/${channelId}/members/${targetUid}`);
  }
}

export async function sendCustomChatMessageDoc(
  channelId: string,
  uid: string,
  user: UserProfile,
  text: string,
  attachment?: ChatMediaAttachment
) {
  const cleanText = text.trim().slice(0, 1200);
  const mediaFields = buildChatMediaFields(attachment);
  if (!cleanText && !mediaFields.mediaType) return;
  try {
    await addDoc(collection(db, 'chatChannels', channelId, 'messages'), {
      authorId: uid,
      authorName: (user.name || 'Member').slice(0, 80),
      authorInitials: (user.initials || 'MK').slice(0, 3),
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      text: cleanText,
      ...mediaFields,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chatChannels/${channelId}/messages`);
  }
}

export async function updateCustomChatMessageDoc(
  channelId: string,
  messageId: string,
  text: string
) {
  const cleanText = text.trim().slice(0, 1200);
  if (!cleanText) return;
  try {
    await updateDoc(doc(db, 'chatChannels', channelId, 'messages', messageId), {
      text: cleanText,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatChannels/${channelId}/messages/${messageId}`);
  }
}

export async function deleteCustomChatMessageDoc(channelId: string, messageId: string) {
  try {
    await deleteDoc(doc(db, 'chatChannels', channelId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatChannels/${channelId}/messages/${messageId}`);
  }
}

export async function deleteCustomChatChannelDoc(channelId: string) {
  try {
    await Promise.all([
      deleteSubcollectionDocs(['chatChannels', channelId, 'messages'], 10),
      deleteSubcollectionDocs(['chatChannels', channelId, 'members'], 10),
    ]);
    await deleteDoc(doc(db, 'chatChannels', channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chatChannels/${channelId}`);
  }
}


// =========================================================================
// Toggle Joins (Study Groups, Squads, Communities)
// =========================================================================

export async function toggleMembershipDoc(
  collectionName: 'studyGroups' | 'squads' | 'communities',
  itemId: string,
  uid: string,
  _currentlyJoined: boolean
): Promise<boolean> {
  const parentRef = doc(db, collectionName, itemId);
  const memberRef = doc(db, collectionName, itemId, 'members', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [parentSnap, existing] = await Promise.all([tx.get(parentRef), tx.get(memberRef)]);
      if (!parentSnap.exists()) throw new Error('This group is no longer available.');
      const count = Number(parentSnap.data().memberCount || 0);
      const shouldLeave = existing.exists();
      if (shouldLeave) {
        tx.delete(memberRef);
        tx.update(parentRef, { memberCount: Math.max(0, count - 1), updatedAt: serverTimestamp() });
      } else {
        tx.set(memberRef, { uid, joinedAt: serverTimestamp() });
        tx.update(parentRef, { memberCount: count + 1, updatedAt: serverTimestamp() });
      }
      return !shouldLeave;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${itemId}/members/${uid}`);
  }
}

// =========================================================================
// Educational Discussions
// =========================================================================

export async function createDiscussionDoc(
  uid: string,
  user: UserProfile,
  title: string,
  subject: string,
  excerpt: string
) {
  try {
    await addDoc(collection(db, 'discussions'), {
      title: title.trim().slice(0, 180),
      subject: subject.trim().slice(0, 60),
      authorId: uid,
      authorName: user.name.slice(0, 80),
      authorInitials: user.initials.slice(0, 3),
      authorTone: pickAvatarTone(uid),
      excerpt: excerpt.trim().slice(0, 1500),
      upvoteCount: 0,
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'discussions');
  }
}

export async function updateDiscussionDoc(
  discussionId: string,
  updates: { title: string; subject: string; excerpt: string }
) {
  try {
    await updateDoc(doc(db, 'discussions', discussionId), {
      title: updates.title.trim().slice(0, 180),
      subject: updates.subject.trim().slice(0, 60),
      excerpt: updates.excerpt.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `discussions/${discussionId}`);
  }
}

export async function deleteDiscussionDoc(discussionId: string) {
  try {
    await deleteDoc(doc(db, 'discussions', discussionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `discussions/${discussionId}`);
  }
}

export async function addDiscussionReplyDoc(
  discussionId: string,
  uid: string,
  user: UserProfile,
  content: string
) {
  const clean = content.trim().slice(0, 1500);
  if (!clean) return;
  try {
    await addDoc(collection(db, 'discussions', discussionId, 'replies'), {
      authorId: uid,
      authorName: user.name.slice(0, 80),
      authorInitials: user.initials.slice(0, 3),
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500),
      content: clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `discussions/${discussionId}/replies`);
  }
}

export async function updateReplyDoc(discussionId: string, replyId: string, content: string) {
  const clean = content.trim().slice(0, 1500);
  if (!clean) return;
  try {
    await updateDoc(doc(db, 'discussions', discussionId, 'replies', replyId), {
      content: clean,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `discussions/${discussionId}/replies/${replyId}`);
  }
}

export async function deleteReplyDoc(discussionId: string, replyId: string) {
  try {
    await deleteDoc(doc(db, 'discussions', discussionId, 'replies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `discussions/${discussionId}/replies/${replyId}`);
  }
}

export async function toggleDiscussionVoteDoc(
  discussionId: string,
  uid: string,
  _currentlyVoted: boolean
): Promise<boolean> {
  const parentRef = doc(db, 'discussions', discussionId);
  const voteRef = doc(db, 'discussions', discussionId, 'votes', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [parentSnap, existing] = await Promise.all([tx.get(parentRef), tx.get(voteRef)]);
      if (!parentSnap.exists()) throw new Error('This discussion was removed.');
      const count = Number(parentSnap.data().upvoteCount || 0);
      const shouldRemove = existing.exists();
      if (shouldRemove) {
        tx.delete(voteRef);
        tx.update(parentRef, { upvoteCount: Math.max(0, count - 1), updatedAt: serverTimestamp() });
      } else {
        tx.set(voteRef, { uid, createdAt: serverTimestamp() });
        tx.update(parentRef, { upvoteCount: count + 1, updatedAt: serverTimestamp() });
      }
      return !shouldRemove;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `discussions/${discussionId}/votes/${uid}`);
  }
}

// =========================================================================
// Social Posts
// =========================================================================

export type PostMediaInput =
  | { type: 'images'; dataUrls: string[]; onProgress?: (pct: number) => void }
  | { type: 'video'; url: string; duration: number };

export async function createPostDoc(
  uid: string,
  user: UserProfile,
  topic: string,
  content: string,
  image?: string,
  imageCaption?: string,
  media?: PostMediaInput
): Promise<string | undefined> {
  const clean = content.trim().slice(0, 1500);
  const hasMedia =
    (media?.type === 'images' && media.dataUrls.length > 0) ||
    (media?.type === 'video' && Boolean(media.url));
  if (!clean && !hasMedia) return undefined;
  const safeName = (user.name || 'Member').trim().slice(0, 80) || 'Member';
  const safeHandle = (user.handle || deriveHandle(safeName)).trim().slice(0, 40) || '@member';
  const safeInitials = (user.initials || deriveInitials(safeName) || 'MK').trim().slice(0, 3) || 'MK';
  const safeTopic = (topic || 'Everyday').trim().slice(0, 40) || 'Everyday';
  const safeImage = image ? sanitizeExternalUrl(image, 2000) : '';

  const docData: Record<string, unknown> = {
    authorId: uid,
    authorName: safeName,
    authorHandle: safeHandle,
    authorInitials: safeInitials,
    authorTone: pickAvatarTone(uid),
    authorAvatar: sanitizeExternalUrl(user.avatarUrl || '', 500),
    topic: safeTopic,
    content: clean,
    ...(safeImage ? { image: safeImage } : {}),
    ...(safeImage && imageCaption ? { imageCaption: imageCaption.trim().slice(0, 160) } : {}),
    likeCount: 0,
    visibility: 'community',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (media?.type === 'images' && media.dataUrls.length > 0) {
    const capped = media.dataUrls.slice(0, 20);
    docData.mediaType = 'images';
    docData.mediaCount = capped.length;
  } else if (media?.type === 'video' && media.url) {
    docData.mediaType = 'video';
    docData.videoUrl = sanitizeExternalUrl(media.url, 2000);
    docData.videoDuration = Math.min(300, Math.max(0, Math.round(media.duration)));
  }

  try {
    const postRef = await addDoc(collection(db, 'posts'), docData);

    if (media?.type === 'images' && media.dataUrls.length > 0) {
      const capped = media.dataUrls.slice(0, 20);
      const mediaCol = collection(db, 'posts', postRef.id, 'media');
      // Upload in small parallel chunks so up to 20 images persist reliably and quickly
      let completed = 0;
      const chunkSize = 4;
      for (let i = 0; i < capped.length; i += chunkSize) {
        const chunk = capped.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map((dataUrl, offset) =>
            addDoc(mediaCol, {
              authorId: uid,
              index: i + offset,
              dataUrl,
              createdAt: serverTimestamp(),
            }).then(() => {
              completed += 1;
              media.onProgress?.(Math.round((completed / capped.length) * 100));
            })
          )
        );
      }
    }

    return postRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'posts');
  }
}

export async function loadPostMediaDocs(postId: string): Promise<string[]> {
  try {
    const snap = await getDocs(collection(db, 'posts', postId, 'media'));
    const items: { index: number; dataUrl: string }[] = [];
    snap.forEach((d) => {
      const data = d.data();
      if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        items.push({
          index: typeof data.index === 'number' ? data.index : 0,
          dataUrl: data.dataUrl,
        });
      }
    });
    items.sort((a, b) => a.index - b.index);
    return items.map((item) => item.dataUrl);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'permission-denied') {
      return [];
    }
    throw error;
  }
}

export async function updatePostDoc(
  postId: string,
  updates: { topic: string; content: string; image?: string; imageCaption?: string }
) {
  const safeTopic = (updates.topic || 'Everyday').trim().slice(0, 40) || 'Everyday';
  const safeImage = updates.image !== undefined ? sanitizeExternalUrl(updates.image, 2000) : undefined;
  const clean: Record<string, unknown> = {
    topic: safeTopic,
    content: updates.content.trim().slice(0, 1500),
    updatedAt: serverTimestamp(),
  };
  if (safeImage !== undefined) clean.image = safeImage;
  if (updates.imageCaption !== undefined) clean.imageCaption = updates.imageCaption.trim().slice(0, 160);
  try {
    await updateDoc(doc(db, 'posts', postId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePostDoc(postId: string) {
  try {
    await deleteSubcollectionDocs(['posts', postId, 'media']);
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function addPostCommentDoc(postId: string, uid: string, user: UserProfile, text: string) {
  const clean = text.trim().slice(0, 1000);
  if (!clean) return;
  const safeName = (user.name || 'Member').trim().slice(0, 80) || 'Member';
  const safeInitials = (user.initials || deriveInitials(safeName) || 'MK').trim().slice(0, 3) || 'MK';
  try {
    await addDoc(collection(db, 'posts', postId, 'comments'), {
      authorId: uid,
      authorName: safeName,
      authorInitials: safeInitials,
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '', 500),
      text: clean,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postId}/comments`);
  }
}

export async function updateCommentDoc(postId: string, commentId: string, text: string) {
  const clean = text.trim().slice(0, 1000);
  if (!clean) return;
  try {
    await updateDoc(doc(db, 'posts', postId, 'comments', commentId), {
      text: clean,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}/comments/${commentId}`);
  }
}

export async function deleteCommentDoc(postId: string, commentId: string) {
  try {
    await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}/comments/${commentId}`);
  }
}

export async function togglePostLikeDoc(
  postId: string,
  uid: string,
  _currentlyLiked: boolean
): Promise<boolean> {
  const postRef = doc(db, 'posts', postId);
  const likeRef = doc(db, 'posts', postId, 'likes', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [postSnap, existing] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);
      if (!postSnap.exists()) throw new Error('This post was removed.');
      const count = Number(postSnap.data().likeCount || 0);
      const shouldUnlike = existing.exists();
      if (shouldUnlike) {
        tx.delete(likeRef);
        tx.update(postRef, { likeCount: Math.max(0, count - 1), updatedAt: serverTimestamp() });
      } else {
        tx.set(likeRef, { uid, createdAt: serverTimestamp() });
        tx.update(postRef, { likeCount: count + 1, updatedAt: serverTimestamp() });
      }
      return !shouldUnlike;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${postId}/likes/${uid}`);
  }
}

// =========================================================================
// 24-hour Space Check-ins
// =========================================================================

export function formatTimeLeft(expiresAtMs: number): string {
  const diffMs = Math.max(0, expiresAtMs - Date.now());
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '<1m';
  if (diffMin < 60) return `${diffMin}m`;
  const hrs = Math.ceil(diffMin / 60);
  return `${Math.min(24, hrs)}h`;
}

export async function createCheckInDoc(
  uid: string,
  user: UserProfile,
  payload: {
    department: DepartmentId;
    mood: string;
    note: string;
    image?: string;
    imageDataUrl?: string;
    cardTone: CheckInCardTone;
    actionLabel?: string;
    actionRoute?: 'chilling' | 'educational' | 'social' | 'professional' | 'messages';
    actionRoomId?: string;
  }
): Promise<string | undefined> {
  const cleanNote = payload.note.trim().slice(0, 280);
  const cleanMood = payload.mood.trim().slice(0, 36);
  if (!cleanNote || !cleanMood) return undefined;
  const safeName = (user.name || 'Member').trim().slice(0, 80) || 'Member';
  const safeHandle = (user.handle || deriveHandle(safeName)).trim().slice(0, 40) || '@member';
  const safeInitials = (user.initials || deriveInitials(safeName) || 'MK').trim().slice(0, 3) || 'MK';
  const safeImage = payload.image ? sanitizeExternalUrl(payload.image, 2000) : '';
  const safeDataUrl =
    payload.imageDataUrl &&
    payload.imageDataUrl.startsWith('data:image/') &&
    payload.imageDataUrl.length <= 260_000
      ? payload.imageDataUrl
      : '';
  const expiresAtMs = Date.now() + 24 * 60 * 60 * 1000;

  try {
    const docData: Record<string, unknown> = {
      authorId: uid,
      authorName: safeName,
      authorHandle: safeHandle,
      authorInitials: safeInitials,
      authorTone: pickAvatarTone(uid),
      authorAvatar: sanitizeExternalUrl(user.avatarUrl || '', 500),
      department: payload.department,
      mood: cleanMood,
      note: cleanNote,
      cardTone: payload.cardTone,
      expiresAtMs,
      reactionCount: 0,
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeImage) docData.image = safeImage;
    if (safeDataUrl) docData.imageDataUrl = safeDataUrl;
    if (payload.actionLabel) docData.actionLabel = payload.actionLabel.trim().slice(0, 48);
    if (payload.actionRoute) docData.actionRoute = payload.actionRoute;
    if (payload.actionRoomId) docData.actionRoomId = payload.actionRoomId.trim().slice(0, 128);

    const ref = await addDoc(collection(db, 'checkIns'), docData);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'checkIns');
  }
}

export async function deleteCheckInDoc(checkInId: string) {
  try {
    await deleteDoc(doc(db, 'checkIns', checkInId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `checkIns/${checkInId}`);
  }
}

export async function toggleCheckInReactionDoc(checkInId: string, uid: string): Promise<boolean> {
  const parentRef = doc(db, 'checkIns', checkInId);
  const reactRef = doc(db, 'checkIns', checkInId, 'reactions', uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [parentSnap, existing] = await Promise.all([tx.get(parentRef), tx.get(reactRef)]);
      if (!parentSnap.exists()) throw new Error('This check-in has expired.');
      const count = Number(parentSnap.data().reactionCount || 0);
      const shouldRemove = existing.exists();
      if (shouldRemove) {
        tx.delete(reactRef);
        tx.update(parentRef, { reactionCount: Math.max(0, count - 1), updatedAt: serverTimestamp() });
      } else {
        tx.set(reactRef, { uid, createdAt: serverTimestamp() });
        tx.update(parentRef, { reactionCount: count + 1, updatedAt: serverTimestamp() });
      }
      return !shouldRemove;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `checkIns/${checkInId}/reactions/${uid}`);
  }
}

// =========================================================================
// Professional Projects & Opportunities
// =========================================================================

export async function createProjectDoc(
  uid: string,
  user: UserProfile,
  payload: Pick<ProfessionalProject, 'title' | 'stage' | 'commitment' | 'skillsNeeded' | 'summary'>
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'projects'), {
      title: payload.title.trim().slice(0, 120),
      leadId: uid,
      leadName: user.name.slice(0, 80),
      stage: payload.stage,
      commitment: payload.commitment.trim().slice(0, 80),
      skillsNeeded: payload.skillsNeeded.slice(0, 8),
      summary: payload.summary.trim().slice(0, 600),
      teamCount: 1,
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'projects');
  }
}

export async function createOpportunityDoc(
  uid: string,
  payload: Pick<
    ProfessionalOpportunity,
    'title' | 'organization' | 'location' | 'type' | 'compensation' | 'skills' | 'description'
  >
): Promise<string> {
  try {
    const ref = await addDoc(collection(db, 'opportunities'), {
      title: payload.title.trim().slice(0, 120),
      organization: payload.organization.trim().slice(0, 100),
      location: payload.location.trim().slice(0, 100),
      type: payload.type,
      compensation: payload.compensation.trim().slice(0, 80),
      skills: payload.skills.slice(0, 8),
      description: payload.description.trim().slice(0, 1000),
      creatorId: uid,
      visibility: 'community',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'opportunities');
  }
}

// =========================================================================
// Direct Conversations & Notifications
// =========================================================================

export function buildConversationId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export async function getOrCreateConversationDoc(
  selfUid: string,
  selfUser: UserProfile,
  other: { uid: string; name: string; initials: string; tone: string; avatarUrl?: string; roleLabel: string },
  department: DepartmentId
): Promise<string> {
  const convId = buildConversationId(selfUid, other.uid);
  const convRef = doc(db, 'conversations', convId);
  try {
    const snap = await getDoc(convRef);
    if (!snap.exists()) {
      await setDoc(convRef, {
        participantIds: [selfUid, other.uid].sort(),
        participantProfiles: {
          [selfUid]: {
            name: selfUser.name.slice(0, 80),
            initials: selfUser.initials.slice(0, 3),
            tone: pickAvatarTone(selfUid),
            avatarUrl: (selfUser.avatarUrl || '').slice(0, 500),
          },
          [other.uid]: {
            name: other.name.slice(0, 80),
            initials: other.initials.slice(0, 3),
            tone: other.tone,
            avatarUrl: (other.avatarUrl || '').slice(0, 500),
          },
        },
        contextDepartment: department,
        roleLabel: other.roleLabel.slice(0, 80),
        lastMessage: '',
        lastSenderId: selfUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function sendDirectMessageDoc(
  convId: string,
  senderUid: string,
  senderUser: UserProfile,
  recipientUid: string | null,
  department: DepartmentId,
  text: string
) {
  const clean = text.trim().slice(0, 2000);
  if (!clean) return;
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));
  const convRef = doc(db, 'conversations', convId);
  const batch = writeBatch(db);
  batch.set(msgRef, {
    senderId: senderUid,
    text: clean,
    createdAt: serverTimestamp(),
  });
  batch.update(convRef, {
    lastMessage: clean.slice(0, 300),
    lastSenderId: senderUid,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    if (recipientUid && recipientUid !== senderUid) {
      await createNotificationDoc({
        recipientId: recipientUid,
        actorId: senderUid,
        actorName: senderUser.name,
        actorInitials: senderUser.initials,
        actorTone: pickAvatarTone(senderUid),
        actorAvatar: sanitizeExternalUrl(senderUser.avatarUrl || ''),
        category: 'message',
        department,
        title: `New message from ${senderUser.name}`,
        body: clean.slice(0, 180),
        actionStatus: 'none',
        targetRoute: 'messages',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}/messages`);
  }
}

export type DmCallMode = 'voice' | 'video';
export type DmCallStatus = 'ringing' | 'accepted' | 'declined' | 'ended' | 'missed';

export async function clearMyDmCallSignals(callId: string, selfUid: string) {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'dmCalls', callId, 'signals'),
        where('toUid', '==', selfUid),
        limit(40)
      )
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch {
    // best-effort cleanup
  }
}

export async function startDmCallDoc(
  convId: string,
  callerUid: string,
  callerUser: UserProfile,
  callee: { uid: string; name: string; initials: string; tone?: string; avatarUrl?: string },
  mode: DmCallMode,
  callerVideoOn: boolean,
  callerMuted: boolean
) {
  const callRef = doc(db, 'dmCalls', convId);
  const participants = [callerUid, callee.uid].sort();
  const payload = {
    convId,
    participantIds: participants,
    callerId: callerUid,
    callerName: (callerUser.name || 'Member').trim().slice(0, 80) || 'Member',
    callerInitials: (callerUser.initials || deriveInitials(callerUser.name) || 'MK').trim().slice(0, 3) || 'MK',
    callerTone: pickAvatarTone(callerUid).slice(0, 60),
    callerAvatar: sanitizeExternalUrl(callerUser.avatarUrl || '').slice(0, 500),
    calleeId: callee.uid,
    calleeName: (callee.name || 'Member').trim().slice(0, 80) || 'Member',
    calleeInitials: (callee.initials || deriveInitials(callee.name) || 'MK').trim().slice(0, 3) || 'MK',
    calleeTone: (callee.tone || pickAvatarTone(callee.uid)).slice(0, 60),
    calleeAvatar: sanitizeExternalUrl(callee.avatarUrl || '').slice(0, 500),
    mode,
    status: 'ringing' as DmCallStatus,
    callerVideoOn,
    callerMuted,
    callerScreenSharing: false,
    calleeVideoOn: false,
    calleeMuted: false,
    calleeScreenSharing: false,
    updatedAt: serverTimestamp(),
  };

  try {
    await clearMyDmCallSignals(convId, callerUid);
    const snap = await getDoc(callRef);
    if (!snap.exists()) {
      await setDoc(callRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(callRef, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `dmCalls/${convId}`);
  }
}

export async function updateDmCallDoc(
  callId: string,
  updates: Partial<{
    mode: DmCallMode;
    status: DmCallStatus;
    callerVideoOn: boolean;
    callerMuted: boolean;
    callerScreenSharing: boolean;
    calleeVideoOn: boolean;
    calleeMuted: boolean;
    calleeScreenSharing: boolean;
  }>,
  opts?: { silent?: boolean }
) {
  try {
    await updateDoc(doc(db, 'dmCalls', callId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (opts?.silent) return;
    handleFirestoreError(error, OperationType.UPDATE, `dmCalls/${callId}`);
  }
}

export async function sendDmCallSignalDoc(
  callId: string,
  fromUid: string,
  toUid: string,
  type: 'offer' | 'answer' | 'ice' | 'bye',
  extra?: { sdp?: string; candidate?: Record<string, unknown> }
) {
  try {
    const payload: Record<string, unknown> = {
      fromUid,
      toUid,
      type,
      createdAt: serverTimestamp(),
    };
    if (extra?.sdp !== undefined) payload.sdp = extra.sdp.slice(0, 24000);
    if (extra?.candidate !== undefined) payload.candidate = extra.candidate;
    await addDoc(collection(db, 'dmCalls', callId, 'signals'), payload);
  } catch (error) {
    console.warn('DM call signal send skipped:', error);
  }
}

export async function deleteDmCallSignalDoc(callId: string, signalId: string) {
  try {
    await deleteDoc(doc(db, 'dmCalls', callId, 'signals', signalId));
  } catch {
    // ignore cleanup failures
  }
}

export async function createNotificationDoc(payload: {
  recipientId: string;
  actorId: string;
  actorName: string;
  actorInitials: string;
  actorTone: string;
  actorAvatar?: string;
  category: NotificationCategory;
  department: DepartmentId;
  title: string;
  body: string;
  actionStatus: 'none' | 'pending' | 'accepted' | 'declined';
  targetRoute: AppRoute;
}) {
  try {
    await addDoc(collection(db, 'notifications'), {
      ...payload,
      actorName: payload.actorName.slice(0, 80),
      actorInitials: payload.actorInitials.slice(0, 3),
      actorAvatar: sanitizeExternalUrl(payload.actorAvatar || '').slice(0, 500),
      title: payload.title.slice(0, 160),
      body: payload.body.slice(0, 400),
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationReadDoc(notifId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markNotificationsReadBatch(notifIds: string[]) {
  const unique = Array.from(new Set(notifIds.filter(Boolean))).slice(0, 400);
  if (unique.length === 0) return;
  try {
    const batch = writeBatch(db);
    unique.forEach((id) => {
      batch.update(doc(db, 'notifications', id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotificationDoc(notifId: string) {
  try {
    await deleteDoc(doc(db, 'notifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notifId}`);
  }
}

export async function respondNotificationRequestDoc(
  notifId: string,
  decision: 'accepted' | 'declined'
) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
      actionStatus: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// =========================================================================
// Explicit One-Time Starter Workspace Seeder (called by user action only)
// =========================================================================

export async function seedStarterWorkspace(uid: string, user: UserProfile) {
  const tone = pickAvatarTone(uid);
  const avatar = sanitizeExternalUrl(user.avatarUrl || '').slice(0, 500);
  const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];

  INITIAL_HANGOUT_ROOMS.slice(0, 4).forEach((room) => {
    ops.push({
      col: 'rooms',
      id: room.id,
      data: {
        title: room.title,
        hostId: uid,
        hostName: user.name,
        category: room.category,
        capacity: room.capacity,
        description: room.description,
        vibe: room.scheduledLabel,
        scheduledLabel: room.scheduledLabel,
        memberCount: 0,
        isPermanent: false,
        settings: DEFAULT_ROOM_SETTINGS,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_STUDY_GROUPS.slice(0, 3).forEach((g) => {
    ops.push({
      col: 'studyGroups',
      id: g.id,
      data: {
        name: g.name,
        subject: g.subject,
        level: g.level,
        leadId: uid,
        leadName: user.name,
        cadence: g.cadence,
        nextTopic: g.nextTopic,
        memberCount: g.members,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_DISCUSSIONS.slice(0, 2).forEach((d) => {
    ops.push({
      col: 'discussions',
      id: d.id,
      data: {
        title: d.title,
        subject: d.subject,
        authorId: uid,
        authorName: user.name,
        authorInitials: user.initials,
        authorTone: tone,
        excerpt: d.excerpt,
        upvoteCount: 0,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_SOCIAL_POSTS.slice(0, 3).forEach((p) => {
    ops.push({
      col: 'posts',
      id: p.id,
      data: {
        authorId: uid,
        authorName: user.name,
        authorHandle: user.handle,
        authorInitials: user.initials,
        authorTone: tone,
        authorAvatar: avatar,
        topic: p.topic,
        content: p.content,
        image: p.image || '',
        imageCaption: p.imageCaption || '',
        likeCount: 0,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_GAMING_SQUADS.slice(0, 3).forEach((s) => {
    ops.push({
      col: 'squads',
      id: s.id,
      data: {
        title: s.title,
        game: s.game,
        platform: s.platform,
        ownerId: uid,
        memberCount: s.members,
        maxMembers: s.maxMembers,
        style: s.style,
        schedule: s.schedule,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_ENTERTAINMENT.slice(0, 3).forEach((e) => {
    ops.push({
      col: 'entertainmentPicks',
      id: e.id,
      data: {
        title: e.title,
        type: e.type,
        creator: e.creator,
        year: e.year,
        note: e.note,
        recommendedBy: user.name,
        ownerId: uid,
        visibility: 'community',
        createdAt: serverTimestamp(),
      },
    });
  });

  INITIAL_CASUAL_COMMUNITIES.slice(0, 2).forEach((c) => {
    ops.push({
      col: 'communities',
      id: c.id,
      data: {
        department: 'chilling',
        name: c.name,
        topic: c.topic,
        description: c.description,
        recentActivity: c.recentActivity,
        ownerId: uid,
        memberCount: c.members,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_SOCIAL_COMMUNITIES.slice(0, 2).forEach((c) => {
    ops.push({
      col: 'communities',
      id: c.id,
      data: {
        department: 'social',
        name: c.name,
        topic: c.category,
        description: c.description,
        recentActivity: 'Active circle',
        ownerId: uid,
        memberCount: c.members,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_PROJECTS.slice(0, 3).forEach((p) => {
    ops.push({
      col: 'projects',
      id: p.id,
      data: {
        title: p.title,
        leadId: uid,
        leadName: user.name,
        stage: p.stage,
        commitment: p.commitment,
        skillsNeeded: p.skillsNeeded.slice(0, 8),
        summary: p.summary,
        teamCount: p.teamCount,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  INITIAL_OPPORTUNITIES.slice(0, 3).forEach((o) => {
    ops.push({
      col: 'opportunities',
      id: o.id,
      data: {
        title: o.title,
        organization: o.organization,
        location: o.location,
        type: o.type,
        compensation: o.compensation,
        skills: o.skills.slice(0, 8),
        description: o.description,
        creatorId: uid,
        visibility: 'community',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  ops.push({
    col: 'boardMessages',
    id: 'welcome_general',
    data: {
      channelId: 'general',
      authorId: uid,
      authorName: user.name,
      authorInitials: user.initials,
      authorTone: tone,
      authorAvatar: avatar,
      roleTag: 'Host',
      text: 'Welcome to MELDKIN. Everything here syncs in real time—drop a note or start a new room up top.',
      visibility: 'community',
      createdAt: serverTimestamp(),
    },
  });

  try {
    const checks = await Promise.all(
      ops.map((item) => getDoc(doc(db, item.col, item.id)).catch(() => null))
    );
    const batch = writeBatch(db);
    let writeCount = 0;
    ops.forEach((item, idx) => {
      const snap = checks[idx];
      if (!snap || !snap.exists()) {
        batch.set(doc(db, item.col, item.id), item.data);
        writeCount += 1;
      }
    });
    if (writeCount > 0) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStarterWorkspace');
  }
}

export interface FollowUserSummary {
  uid: string;
  name: string;
  handle: string;
  initials: string;
  avatarTone: string;
  avatarUrl?: string;
}

export async function toggleFollowDoc(
  selfUid: string,
  selfUser: Pick<UserProfile, 'name' | 'handle' | 'initials' | 'avatarUrl'>,
  target: FollowUserSummary,
  shouldFollow: boolean
): Promise<'followed' | 'unfollowed' | 'noop'> {
  if (!selfUid || !target.uid || selfUid === target.uid) return 'noop';

  const followerEdgeRef = doc(db, 'publicProfiles', target.uid, 'followers', selfUid);
  const followingEdgeRef = doc(db, 'publicProfiles', selfUid, 'following', target.uid);
  const targetProfileRef = doc(db, 'publicProfiles', target.uid);
  const selfProfileRef = doc(db, 'publicProfiles', selfUid);

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const [followerSnap, followingSnap, targetSnap, selfSnap] = await Promise.all([
        tx.get(followerEdgeRef),
        tx.get(followingEdgeRef),
        tx.get(targetProfileRef),
        tx.get(selfProfileRef),
      ]);

      if (!targetSnap.exists()) return 'noop' as const;

      const targetData = targetSnap.data();
      const selfData = selfSnap.exists() ? selfSnap.data() : {};
      const currentFollowers =
        typeof targetData.followersCount === 'number' && Number.isFinite(targetData.followersCount)
          ? Math.max(0, targetData.followersCount)
          : 0;
      const currentFollowing =
        typeof selfData.followingCount === 'number' && Number.isFinite(selfData.followingCount)
          ? Math.max(0, selfData.followingCount)
          : 0;

      if (shouldFollow) {
        if (followerSnap.exists()) {
          if (!followingSnap.exists()) {
            tx.set(followingEdgeRef, {
              uid: target.uid,
              name: (target.name || String(targetData.name || 'Member')).slice(0, 80),
              handle: (target.handle || String(targetData.handle || '@member')).slice(0, 40),
              initials: (target.initials || String(targetData.initials || 'MK')).slice(0, 3),
              avatarTone: (target.avatarTone || String(targetData.avatarTone || 'bg-slate-800 text-white')).slice(0, 60),
              avatarUrl: sanitizeExternalUrl(target.avatarUrl || String(targetData.avatarUrl || '')).slice(0, 500),
              createdAt: serverTimestamp(),
            });
          }
          return 'noop' as const;
        }

        tx.set(followerEdgeRef, {
          uid: selfUid,
          name: (selfUser.name || 'Member').slice(0, 80),
          handle: (selfUser.handle || '@member').slice(0, 40),
          initials: (selfUser.initials || 'MK').slice(0, 3),
          avatarTone: pickAvatarTone(selfUid).slice(0, 60),
          avatarUrl: sanitizeExternalUrl(selfUser.avatarUrl || '').slice(0, 500),
          createdAt: serverTimestamp(),
        });

        tx.set(followingEdgeRef, {
          uid: target.uid,
          name: (target.name || String(targetData.name || 'Member')).slice(0, 80),
          handle: (target.handle || String(targetData.handle || '@member')).slice(0, 40),
          initials: (target.initials || String(targetData.initials || 'MK')).slice(0, 3),
          avatarTone: (target.avatarTone || String(targetData.avatarTone || 'bg-slate-800 text-white')).slice(0, 60),
          avatarUrl: sanitizeExternalUrl(target.avatarUrl || String(targetData.avatarUrl || '')).slice(0, 500),
          createdAt: serverTimestamp(),
        });

        tx.update(targetProfileRef, {
          followersCount: currentFollowers + 1,
          updatedAt: serverTimestamp(),
        });

        if (selfSnap.exists()) {
          tx.update(selfProfileRef, {
            followingCount: currentFollowing + 1,
            updatedAt: serverTimestamp(),
          });
        }
        return 'followed' as const;
      }

      if (!followerSnap.exists() && !followingSnap.exists()) {
        return 'noop' as const;
      }

      if (followerSnap.exists()) {
        tx.delete(followerEdgeRef);
        if (currentFollowers > 0) {
          tx.update(targetProfileRef, {
            followersCount: currentFollowers - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (followingSnap.exists()) {
        tx.delete(followingEdgeRef);
        if (selfSnap.exists() && currentFollowing > 0) {
          tx.update(selfProfileRef, {
            followingCount: currentFollowing - 1,
            updatedAt: serverTimestamp(),
          });
        }
      }
      return 'unfollowed' as const;
    });

    if (outcome === 'followed') {
      createNotificationDoc({
        recipientId: target.uid,
        actorId: selfUid,
        actorName: selfUser.name || 'Member',
        actorInitials: selfUser.initials || 'MK',
        actorTone: pickAvatarTone(selfUid),
        actorAvatar: selfUser.avatarUrl || '',
        category: 'community',
        department: 'social',
        title: `${selfUser.name || 'Someone'} started following you`,
        body: 'Check out their profile across MELDKIN.',
        actionStatus: 'none',
        targetRoute: 'profile',
      }).catch(() => {});
    }

    return outcome;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `publicProfiles/${target.uid}/followers/${selfUid}`
    );
  }
}

export async function syncSelfFollowingCountDoc(uid: string, count: number) {
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      followingCount: Math.max(0, Math.min(1000000, Math.floor(count))),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal sync
  }
}

