import { create } from 'zustand';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import type {
  Attachment,
  CallRecord,
  Chat,
  Message,
  MessageType,
  NotificationItem,
  User,
} from '../types/chat';

export type SidebarTab = 'chats' | 'contacts' | 'groups' | 'calls' | 'starred';

export interface ActiveCallSession {
  callId: string;
  chatId: string | null;
  callType: 'audio' | 'video';
  status: 'calling' | 'incoming' | 'connected';
  caller: User;
  peerUsers: User[];
  isCaller: boolean;
  startedAt: number | null;
}

interface ChatState {
  chats: Chat[];
  activeChatId: string | null;
  isLoadingChats: boolean;
  messagesByChat: Record<string, Message[]>;
  hasMoreByChat: Record<string, boolean>;
  isLoadingMessages: boolean;
  pinnedByChat: Record<string, Message[]>;
  mediaByChat: Record<string, Message[]>;
  starredMessages: Message[];
  typingByChat: Record<string, Array<{ userId: string; userName: string }>>;
  notifications: NotificationItem[];
  calls: CallRecord[];
  discoverUsers: User[];
  contacts: User[];

  activeSidebarTab: SidebarTab;
  showArchivedChats: boolean;
  showRightPanel: boolean;
  chatListSearch: string;
  replyingTo: Message | null;
  editingMessage: Message | null;
  forwardingMessage: Message | null;

  activeCall: ActiveCallSession | null;

  setActiveSidebarTab: (tab: SidebarTab) => void;
  setShowArchivedChats: (show: boolean) => void;
  setShowRightPanel: (show: boolean) => void;
  setChatListSearch: (q: string) => void;
  setReplyingTo: (msg: Message | null) => void;
  setEditingMessage: (msg: Message | null) => void;
  setForwardingMessage: (msg: Message | null) => void;

  fetchChats: () => Promise<void>;
  selectChat: (chatId: string | null) => Promise<void>;
  fetchMessages: (chatId: string, before?: string) => Promise<void>;
  fetchChatExtras: (chatId: string) => Promise<void>;
  fetchStarredMessages: () => Promise<void>;
  fetchNotifications: () => Promise<void>;
  fetchCalls: () => Promise<void>;
  fetchDiscoverUsers: (query?: string) => Promise<void>;
  fetchContacts: () => Promise<void>;

  openDirectChat: (userId: string) => Promise<Chat>;
  sendMessage: (payload: {
    chatId: string;
    content: string;
    messageType?: MessageType;
    attachments?: Attachment[];
    replyTo?: string | null;
  }) => Promise<Message>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string, chatId: string, scope: 'forMe' | 'forEveryone') => Promise<void>;
  toggleReaction: (messageId: string, emoji: string) => Promise<void>;
  togglePin: (messageId: string) => Promise<void>;
  toggleStar: (messageId: string) => Promise<void>;
  forwardMessage: (messageId: string, targetChatIds: string[]) => Promise<void>;
  markChatRead: (chatId: string) => Promise<void>;

  // Socket / real-time state updates
  upsertMessage: (msg: Message) => void;
  updateMessageInState: (msg: Message) => void;
  upsertChat: (chat: Chat) => void;
  removeChatFromState: (chatId: string) => void;
  updateUserPresence: (userId: string, isOnline: boolean, lastSeen: string) => void;
  updateUserProfileInChats: (patch: {
    userId: string;
    name: string;
    username: string;
    avatar: string;
    bio: string;
    statusText: string;
  }) => void;
  markDeliveredInState: (chatId: string, userId: string, messageIds: string[]) => void;
  markReadInState: (chatId: string, userId: string, messageIds: string[]) => void;
  addTypingUser: (chatId: string, userId: string, userName: string) => void;
  removeTypingUser: (chatId: string, userId: string) => void;
  addNotification: (notif: NotificationItem) => void;
  markAllNotificationsRead: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;

  setActiveCall: (call: ActiveCallSession | null) => void;
  updateActiveCall: (patch: Partial<ActiveCallSession>) => void;
  resetChatStore: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  chats: [],
  activeChatId: null,
  isLoadingChats: false,
  messagesByChat: {},
  hasMoreByChat: {},
  isLoadingMessages: false,
  pinnedByChat: {},
  mediaByChat: {},
  starredMessages: [],
  typingByChat: {},
  notifications: [],
  calls: [],
  discoverUsers: [],
  contacts: [],

  activeSidebarTab: 'chats',
  showArchivedChats: false,
  showRightPanel: false,
  chatListSearch: '',
  replyingTo: null,
  editingMessage: null,
  forwardingMessage: null,
  activeCall: null,

  setActiveSidebarTab: (tab) => set({ activeSidebarTab: tab }),
  setShowArchivedChats: (show) => set({ showArchivedChats: show }),
  setShowRightPanel: (show) => set({ showRightPanel: show }),
  setChatListSearch: (q) => set({ chatListSearch: q }),
  setReplyingTo: (msg) => set({ replyingTo: msg, editingMessage: null }),
  setEditingMessage: (msg) => set({ editingMessage: msg, replyingTo: null }),
  setForwardingMessage: (msg) => set({ forwardingMessage: msg }),

  fetchChats: async () => {
    set({ isLoadingChats: true });
    try {
      const res = await api.get<{ chats: Chat[] }>('/chats');
      set({ chats: res.data.chats, isLoadingChats: false });
    } catch {
      set({ isLoadingChats: false });
    }
  },

  selectChat: async (chatId) => {
    set({ activeChatId: chatId, replyingTo: null, editingMessage: null });
    if (!chatId) return;

    const socket = getSocket();
    socket?.emit('chat:join', { chatId });

    const existing = get().messagesByChat[chatId];
    if (!existing) {
      await get().fetchMessages(chatId);
    }
    await Promise.all([get().fetchChatExtras(chatId), get().markChatRead(chatId)]);
  },

  fetchMessages: async (chatId, before) => {
    set({ isLoadingMessages: true });
    try {
      const res = await api.get<{ messages: Message[]; hasMore: boolean }>(`/messages/chat/${chatId}`, {
        params: { before, limit: 40 },
      });
      set((state) => {
        const current = state.messagesByChat[chatId] || [];
        const incoming = res.data.messages;
        const merged = before
          ? [...incoming, ...current.filter((m) => !incoming.some((i) => i.id === m.id))]
          : incoming;
        return {
          messagesByChat: { ...state.messagesByChat, [chatId]: merged },
          hasMoreByChat: { ...state.hasMoreByChat, [chatId]: res.data.hasMore },
          isLoadingMessages: false,
        };
      });
    } catch {
      set({ isLoadingMessages: false });
    }
  },

  fetchChatExtras: async (chatId) => {
    try {
      const res = await api.get<{ pinned: Message[]; media: Message[] }>(
        `/messages/chat/${chatId}/extras`
      );
      set((state) => ({
        pinnedByChat: { ...state.pinnedByChat, [chatId]: res.data.pinned },
        mediaByChat: { ...state.mediaByChat, [chatId]: res.data.media },
      }));
    } catch {
      // Ignore
    }
  },

  fetchStarredMessages: async () => {
    const res = await api.get<{ messages: Message[] }>('/messages/starred');
    set({ starredMessages: res.data.messages });
  },

  fetchNotifications: async () => {
    try {
      const res = await api.get<{ notifications: NotificationItem[] }>('/notifications');
      set({ notifications: res.data.notifications });
    } catch {
      // Ignore
    }
  },

  fetchCalls: async () => {
    try {
      const res = await api.get<{ calls: CallRecord[] }>('/calls');
      set({ calls: res.data.calls });
    } catch {
      // Ignore
    }
  },

  fetchDiscoverUsers: async (query = '') => {
    const res = await api.get<{ users: User[] }>('/users/search', { params: { q: query } });
    set({ discoverUsers: res.data.users });
  },

  fetchContacts: async () => {
    try {
      const res = await api.get<{ contacts: User[] }>('/users/contacts');
      set({ contacts: res.data.contacts });
    } catch {
      // Ignore
    }
  },

  openDirectChat: async (userId) => {
    const res = await api.post<{ chat: Chat }>('/chats/direct', { userId });
    const chat = res.data.chat;
    get().upsertChat(chat);
    set({ activeSidebarTab: 'chats' });
    await get().selectChat(chat.id);
    return chat;
  },

  sendMessage: async (payload) => {
    const res = await api.post<{ message: Message }>('/messages', payload);
    get().upsertMessage(res.data.message);
    if (['image', 'video', 'audio', 'voice', 'pdf', 'document'].includes(res.data.message.messageType)) {
      get().fetchChatExtras(payload.chatId);
    }
    return res.data.message;
  },

  editMessage: async (messageId, content) => {
    const res = await api.patch<{ message: Message }>(`/messages/${messageId}`, { content });
    get().updateMessageInState(res.data.message);
    set({ editingMessage: null });
  },

  deleteMessage: async (messageId, chatId, scope) => {
    if (scope === 'forEveryone') {
      const res = await api.delete<{ message: Message }>(`/messages/${messageId}`, {
        data: { scope },
      });
      get().updateMessageInState(res.data.message);
    } else {
      await api.delete(`/messages/${messageId}`, { data: { scope } });
      set((state) => ({
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: (state.messagesByChat[chatId] || []).filter((m) => m.id !== messageId),
        },
      }));
    }
  },

  toggleReaction: async (messageId, emoji) => {
    const res = await api.post<{ message: Message }>(`/messages/${messageId}/react`, { emoji });
    get().updateMessageInState(res.data.message);
  },

  togglePin: async (messageId) => {
    const res = await api.post<{ message: Message }>(`/messages/${messageId}/pin`);
    get().updateMessageInState(res.data.message);
    get().fetchChatExtras(res.data.message.chat);
  },

  toggleStar: async (messageId) => {
    const res = await api.post<{ message: Message }>(`/messages/${messageId}/star`);
    get().updateMessageInState(res.data.message);
    get().fetchStarredMessages();
  },

  forwardMessage: async (messageId, targetChatIds) => {
    await api.post(`/messages/${messageId}/forward`, { targetChatIds });
    set({ forwardingMessage: null });
  },

  markChatRead: async (chatId) => {
    try {
      await api.post(`/messages/chat/${chatId}/read`);
      set((state) => ({
        chats: state.chats.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c)),
      }));
    } catch {
      // Ignore
    }
  },

  upsertMessage: (msg) => {
    set((state) => {
      const list = state.messagesByChat[msg.chat] || [];
      if (list.some((m) => m.id === msg.id)) {
        return {
          messagesByChat: {
            ...state.messagesByChat,
            [msg.chat]: list.map((m) => (m.id === msg.id ? msg : m)),
          },
        };
      }
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [msg.chat]: [...list, msg],
        },
      };
    });
  },

  updateMessageInState: (msg) => {
    set((state) => {
      const list = state.messagesByChat[msg.chat] || [];
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [msg.chat]: list.map((m) => (m.id === msg.id ? msg : m)),
        },
      };
    });
  },

  upsertChat: (chat) => {
    set((state) => {
      const exists = state.chats.some((c) => c.id === chat.id);
      const next = exists
        ? state.chats.map((c) => (c.id === chat.id ? chat : c))
        : [chat, ...state.chats];
      next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      return { chats: next };
    });
  },

  removeChatFromState: (chatId) => {
    set((state) => {
      const { [chatId]: _removed, ...restMsgs } = state.messagesByChat;
      return {
        chats: state.chats.filter((c) => c.id !== chatId),
        activeChatId: state.activeChatId === chatId ? null : state.activeChatId,
        messagesByChat: restMsgs,
      };
    });
  },

  updateUserPresence: (userId, isOnline, lastSeen) => {
    set((state) => ({
      chats: state.chats.map((chat) => ({
        ...chat,
        participants: chat.participants.map((p) =>
          p.id === userId ? { ...p, isOnline, lastSeen } : p
        ),
      })),
      discoverUsers: state.discoverUsers.map((u) =>
        u.id === userId ? { ...u, isOnline, lastSeen } : u
      ),
      contacts: state.contacts.map((u) =>
        u.id === userId ? { ...u, isOnline, lastSeen } : u
      ),
    }));
  },

  updateUserProfileInChats: (patch) => {
    set((state) => ({
      chats: state.chats.map((chat) => ({
        ...chat,
        participants: chat.participants.map((p) =>
          p.id === patch.userId ? { ...p, ...patch } : p
        ),
      })),
      discoverUsers: state.discoverUsers.map((u) =>
        u.id === patch.userId ? { ...u, ...patch } : u
      ),
    }));
  },

  markDeliveredInState: (chatId, userId, messageIds) => {
    set((state) => {
      const list = state.messagesByChat[chatId];
      if (!list) return state;
      const idSet = new Set(messageIds);
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: list.map((m) =>
            idSet.has(m.id) && !m.deliveredTo.includes(userId)
              ? { ...m, deliveredTo: [...m.deliveredTo, userId] }
              : m
          ),
        },
      };
    });
  },

  markReadInState: (chatId, userId, messageIds) => {
    set((state) => {
      const list = state.messagesByChat[chatId];
      if (!list) return state;
      const idSet = new Set(messageIds);
      return {
        messagesByChat: {
          ...state.messagesByChat,
          [chatId]: list.map((m) =>
            idSet.has(m.id)
              ? {
                  ...m,
                  readBy: m.readBy.includes(userId) ? m.readBy : [...m.readBy, userId],
                  deliveredTo: m.deliveredTo.includes(userId)
                    ? m.deliveredTo
                    : [...m.deliveredTo, userId],
                }
              : m
          ),
        },
      };
    });
  },

  addTypingUser: (chatId, userId, userName) => {
    set((state) => {
      const current = state.typingByChat[chatId] || [];
      if (current.some((u) => u.userId === userId)) return state;
      return {
        typingByChat: {
          ...state.typingByChat,
          [chatId]: [...current, { userId, userName }],
        },
      };
    });
  },

  removeTypingUser: (chatId, userId) => {
    set((state) => ({
      typingByChat: {
        ...state.typingByChat,
        [chatId]: (state.typingByChat[chatId] || []).filter((u) => u.userId !== userId),
      },
    }));
  },

  addNotification: (notif) => {
    set((state) => ({
      notifications: [notif, ...state.notifications.filter((n) => n.id !== notif.id)],
    }));
  },

  markAllNotificationsRead: async () => {
    await api.post('/notifications/read-all');
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, isRead: true })),
    }));
  },

  markNotificationRead: async (id) => {
    await api.post(`/notifications/${id}/read`);
    set((state) => ({
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    }));
  },

  setActiveCall: (call) => set({ activeCall: call }),
  updateActiveCall: (patch) =>
    set((state) => ({
      activeCall: state.activeCall ? { ...state.activeCall, ...patch } : null,
    })),

  resetChatStore: () =>
    set({
      chats: [],
      activeChatId: null,
      messagesByChat: {},
      hasMoreByChat: {},
      pinnedByChat: {},
      mediaByChat: {},
      starredMessages: [],
      typingByChat: {},
      notifications: [],
      calls: [],
      discoverUsers: [],
      contacts: [],
      activeCall: null,
      replyingTo: null,
      editingMessage: null,
      forwardingMessage: null,
    }),
}));
