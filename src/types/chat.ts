export interface UserSettings {
  theme: 'light' | 'dark' | 'system';
  privacy: {
    lastSeenVisibility: 'everyone' | 'contacts' | 'nobody';
    profilePhotoVisibility: 'everyone' | 'contacts' | 'nobody';
    readReceipts: boolean;
  };
  notifications: {
    soundEnabled: boolean;
    desktopEnabled: boolean;
    messagePreview: boolean;
  };
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  avatar: string;
  bio: string;
  statusText: string;
  isOnline: boolean;
  lastSeen: string;
  isEmailVerified: boolean;
  blockedUsers?: string[];
  contacts?: string[];
  settings?: UserSettings;
  createdAt: string;
}

export interface Attachment {
  url: string;
  publicId?: string;
  name: string;
  mimeType: string;
  size: number;
  duration?: number;
}

export interface Reaction {
  emoji: string;
  users: string[];
}

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'voice'
  | 'pdf'
  | 'document'
  | 'system'
  | 'call';

export interface Message {
  id: string;
  sender: User | string;
  chat: string;
  content: string;
  messageType: MessageType;
  attachments: Attachment[];
  replyTo?: Message | string | null;
  forwardedFrom?: string | null;
  isForwarded: boolean;
  reactions: Reaction[];
  pinnedBy?: string | null;
  pinnedAt?: string | null;
  starredBy: string[];
  deliveredTo: string[];
  readBy: string[];
  isEdited: boolean;
  editedAt?: string | null;
  deletedFor: string[];
  deletedForEveryone: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Chat {
  id: string;
  participants: User[];
  isGroup: boolean;
  groupName?: string;
  groupDescription?: string;
  groupAvatar?: string;
  admins: string[];
  moderators: string[];
  createdBy?: string;
  latestMessage?: Message | null;
  unreadCount: number;
  isArchived: boolean;
  isMuted: boolean;
  mutedUntil?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CallRecord {
  id: string;
  caller: User;
  chat?: string | null;
  participants: Array<{
    user: User;
    status: 'invited' | 'ringing' | 'accepted' | 'rejected' | 'missed' | 'ended';
    joinedAt?: string;
    leftAt?: string;
  }>;
  callType: 'audio' | 'video';
  status: 'ringing' | 'ongoing' | 'completed' | 'missed' | 'rejected' | 'cancelled';
  startedAt: string;
  endedAt?: string;
  duration: number;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  recipient: string;
  sender?: User | null;
  chat?: string | null;
  type: 'message' | 'mention' | 'reaction' | 'group_invite' | 'missed_call' | 'system';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
