export interface UserSettingsDTO {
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

export interface PublicUserDTO {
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
  settings?: UserSettingsDTO;
  createdAt: string;
}

export interface AttachmentDTO {
  url: string;
  publicId?: string;
  name: string;
  mimeType: string;
  size: number;
  duration?: number;
}

export interface ReactionDTO {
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

export interface MessageDTO {
  id: string;
  sender: PublicUserDTO | string;
  chat: string;
  content: string;
  messageType: MessageType;
  attachments: AttachmentDTO[];
  replyTo?: MessageDTO | string | null;
  forwardedFrom?: string | null;
  isForwarded: boolean;
  reactions: ReactionDTO[];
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

export interface ChatDTO {
  id: string;
  participants: PublicUserDTO[];
  isGroup: boolean;
  groupName?: string;
  groupDescription?: string;
  groupAvatar?: string;
  admins: string[];
  moderators: string[];
  createdBy?: string;
  latestMessage?: MessageDTO | null;
  unreadCount: number;
  isArchived: boolean;
  isMuted: boolean;
  mutedUntil?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CallDTO {
  id: string;
  caller: PublicUserDTO;
  chat?: string | null;
  participants: Array<{
    user: PublicUserDTO;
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

export interface NotificationDTO {
  id: string;
  recipient: string;
  sender?: PublicUserDTO | null;
  chat?: string | null;
  type: 'message' | 'mention' | 'reaction' | 'group_invite' | 'missed_call' | 'system';
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}
