import type { Chat, Message, User } from '../types/chat';

export function formatMessageTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatChatListTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (diffDays <= 1 && now.getDate() - date.getDate() === 1) {
    return 'Yesterday';
  }
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatLastSeen(iso: string, isOnline: boolean): string {
  if (isOnline) return 'Online';
  if (!iso) return 'Last seen recently';
  const date = new Date(iso);
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Last seen ${diffHrs}h ago`;
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getInitials(name: string): string {
  const parts = (name || '?').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function getChatDisplayInfo(chat: Chat, currentUserId: string): {
  name: string;
  avatar: string;
  otherUser: User | null;
  isOnline: boolean;
  subtitle: string;
} {
  if (chat.isGroup) {
    return {
      name: chat.groupName || 'Unnamed Group',
      avatar: chat.groupAvatar || '/src/assets/images/group_default_emblem_1796366588787.jpg',
      otherUser: null,
      isOnline: chat.participants.some((p) => p.id !== currentUserId && p.isOnline),
      subtitle: `${chat.participants.length} members`,
    };
  }
  const other = chat.participants.find((p) => p.id !== currentUserId) || chat.participants[0] || null;
  return {
    name: other?.name || 'Direct Message',
    avatar: other?.avatar || '',
    otherUser: other,
    isOnline: Boolean(other?.isOnline),
    subtitle: other ? formatLastSeen(other.lastSeen, other.isOnline) : '',
  };
}

export function getMessageSenderId(msg: Message): string {
  return typeof msg.sender === 'string' ? msg.sender : msg.sender.id;
}

export function getMessageSenderName(msg: Message): string {
  return typeof msg.sender === 'string' ? 'Member' : msg.sender.name;
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/uploads/') || url.startsWith('/src/assets/') || url.startsWith('blob:')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function playNotificationChime(type: 'message' | 'ring' = 'message'): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'ring') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
      osc.start();
      osc.stop(ctx.currentTime + 0.42);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(987.77, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    }
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export function triggerDesktopNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (document.visibilityState === 'visible') return;
  if (Notification.permission === 'granted') {
    new Notification(title, {
      body,
      icon: '/src/assets/images/relay_brand_mark_1796366588596.jpg',
    });
  }
}
