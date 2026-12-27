export type DepartmentId = 'chilling' | 'educational' | 'social' | 'professional';

export type AppRoute =
  | 'landing'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'chilling'
  | 'educational'
  | 'social'
  | 'professional'
  | 'profile'
  | 'messages'
  | 'notifications'
  | 'settings';

export type AuthMode = 'login' | 'signup' | 'forgot';

export interface DepartmentMeta {
  id: DepartmentId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  image: string;
  accentHex: string;
  surfaceClass: string;
  borderClass: string;
  textClass: string;
  activeNavClass: string;
  buttonClass: string;
  ringClass: string;
  highlights: string[];
}

export interface PersonProfile {
  id: string;
  name: string;
  handle: string;
  initials: string;
  avatarTone: string;
  avatarUrl?: string;
  location: string;
  bio?: string;
  headline: string;
  departments: DepartmentId[];
  mutualConnections: number;
  chillingRole?: string;
  gamingFocus?: string;
  studyFocus?: string;
  learningGoal?: string;
  socialInterests?: string[];
  professionalTitle?: string;
  company?: string;
  skills?: string[];
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  isFollowing?: boolean;
  followsYou?: boolean;
  connected?: boolean;
  blocked?: boolean;
}

export type ReportReason =
  | 'Spam'
  | 'Harassment'
  | 'Impersonation'
  | 'Inappropriate content'
  | 'Scam or fraud'
  | 'Other';

export type RoomAccessMode = 'open' | 'knock' | 'locked';

export interface RoomSettings {
  access: RoomAccessMode;
  allowVideo: boolean;
  allowScreenShare: boolean;
  muteOnJoin: boolean;
  slowChat: boolean;
}

export interface HangoutRoom {
  id: string;
  title: string;
  host: string;
  category: 'Conversation' | 'Music & Audio' | 'Watch Party' | 'Late Night';
  participants: number;
  capacity: number;
  description: string;
  scheduledLabel: string;
  joined: boolean;
  isAdmin?: boolean;
  isPermanent?: boolean;
  vibe?: string;
  settings?: RoomSettings;
}

export interface GamingSquad {
  id: string;
  title: string;
  game: string;
  platform: 'PC' | 'Console' | 'Cross-play';
  members: number;
  maxMembers: number;
  style: string;
  schedule: string;
  joined: boolean;
}

export interface EntertainmentPick {
  id: string;
  title: string;
  type: 'Film' | 'Series' | 'Album' | 'Podcast' | 'Indie Game';
  creator: string;
  year: number;
  note: string;
  recommendedBy: string;
  saved: boolean;
}

export interface CasualCommunity {
  id: string;
  name: string;
  members: number;
  topic: string;
  description: string;
  recentActivity: string;
  joined: boolean;
}

export interface StudyGroup {
  id: string;
  name: string;
  subject: string;
  level: 'Foundations' | 'Intermediate' | 'Advanced';
  members: number;
  cadence: string;
  nextTopic: string;
  lead: string;
  joined: boolean;
}

export interface DiscussionReply {
  id: string;
  authorId?: string;
  author: string;
  authorInitials: string;
  authorTone: string;
  authorAvatar?: string;
  time: string;
  content: string;
  editedAt?: string;
}

export interface EducationalDiscussion {
  id: string;
  title: string;
  subject: string;
  authorId?: string;
  author: string;
  authorInitials: string;
  authorTone: string;
  time: string;
  excerpt: string;
  upvotes: number;
  upvoted: boolean;
  replies: DiscussionReply[];
  replyCount?: number;
}

export interface SocialComment {
  id: string;
  authorId?: string;
  author: string;
  authorInitials: string;
  authorTone: string;
  authorAvatar?: string;
  time: string;
  text: string;
  editedAt?: string;
}

export interface SocialPost {
  id: string;
  authorId?: string;
  author: string;
  handle: string;
  authorInitials: string;
  authorTone: string;
  authorAvatar?: string;
  time: string;
  topic: string;
  content: string;
  image?: string;
  imageCaption?: string;
  mediaType?: 'none' | 'images' | 'video';
  mediaCount?: number;
  videoUrl?: string;
  videoDuration?: number;
  likes: number;
  liked: boolean;
  comments: SocialComment[];
  commentCount?: number;
  saved: boolean;
}

export interface SocialCommunity {
  id: string;
  name: string;
  category: string;
  members: number;
  description: string;
  joined: boolean;
}

export type CheckInCardTone = 'obsidian' | 'cobalt' | 'sage' | 'amber' | 'slate';

export interface SpaceCheckIn {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorInitials: string;
  authorTone: string;
  authorAvatar?: string;
  department: DepartmentId;
  mood: string;
  note: string;
  image?: string;
  cardTone: CheckInCardTone;
  actionLabel?: string;
  actionRoute?: 'chilling' | 'educational' | 'social' | 'professional' | 'messages';
  actionRoomId?: string;
  expiresAtMs: number;
  createdAtMs: number;
  time: string;
  timeLeft: string;
  reactionCount: number;
  reacted: boolean;
}

export interface ProfessionalProject {
  id: string;
  title: string;
  lead: string;
  stage: 'Discovery' | 'Active Build' | 'Pilot';
  commitment: string;
  skillsNeeded: string[];
  summary: string;
  teamCount: number;
  requested: boolean;
}

export interface ProfessionalOpportunity {
  id: string;
  title: string;
  organization: string;
  location: string;
  type: 'Full-time' | 'Contract' | 'Advisory' | 'Fellowship';
  compensation: string;
  posted: string;
  skills: string[];
  description: string;
  saved: boolean;
  applied: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'them';
  text: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  personId: string;
  personName: string;
  personInitials: string;
  personTone: string;
  personAvatar?: string;
  contextDepartment: DepartmentId;
  roleLabel: string;
  unread: number;
  lastTimestamp: string;
  messages: ChatMessage[];
}

export type NotificationCategory = 'request' | 'message' | 'community' | 'activity';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  department?: DepartmentId;
  title: string;
  body: string;
  timestamp: string;
  createdAtMs?: number;
  read: boolean;
  actorId?: string;
  actorName: string;
  actorInitials: string;
  actorTone: string;
  actorAvatar?: string;
  actionStatus?: 'pending' | 'accepted' | 'declined';
  targetRoute: AppRoute;
}

export interface ReadingGoal {
  id: string;
  text: string;
  done: boolean;
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  avatarUrl: string;
  initials: string;
  bio: string;
  location: string;
  regionScope: 'Local & Remote' | 'City First' | 'Global Only';
  activeDepartments: DepartmentId[];
  interests: string[];
  skills: string[];
  chillingProfile: {
    favoriteGenres: string[];
    eveningAvailability: string;
    currentRotation: string;
  };
  educationalProfile: {
    currentlyLearning: string[];
    mentorTopics: string[];
    studyStyle: string;
  };
  socialProfile: {
    displayNote: string;
    favoriteTopics: string[];
    postsCount: number;
  };
  professionalProfile: {
    title: string;
    organization: string;
    availability: string;
    experienceYears: number;
    portfolioUrl: string;
  };
}

export interface UserSettings {
  emailDigest: 'Daily' | 'Weekly' | 'Off';
  crossDeptSuggestions: boolean;
  showActivityStatus: boolean;
  privateStudyHistory: boolean;
  professionalRecruiterVisibility: boolean;
  allowCrossDeptMessages: boolean;
  twoFactorEnabled: boolean;
  departmentVisibility: Record<DepartmentId, boolean>;
  notifications: {
    connectionRequests: boolean;
    directMessages: boolean;
    hangoutInvites: boolean;
    studyReminders: boolean;
    socialMentions: boolean;
    opportunityAlerts: boolean;
  };
}

export interface ActivitySummaryItem {
  id: string;
  department: DepartmentId;
  title: string;
  detail: string;
  timestamp: string;
  targetRoute: AppRoute;
}
