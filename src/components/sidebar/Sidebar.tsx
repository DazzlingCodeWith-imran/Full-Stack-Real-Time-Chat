import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Bell,
  BellOff,
  LogOut,
  MessageSquarePlus,
  Moon,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Users,
  Video,
} from 'lucide-react';
import { useRealtime } from '../../context/RealtimeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore, type SidebarTab } from '../../store/useChatStore';
import {
  formatChatListTime,
  formatDuration,
  formatLastSeen,
  getChatDisplayInfo,
} from '../../utils/formatters';
import { Avatar } from '../common/Avatar';

interface SidebarProps {
  onOpenCreateGroup: () => void;
  onOpenSettings: () => void;
  onMobileSelectChat: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  onOpenCreateGroup,
  onOpenSettings,
  onMobileSelectChat,
}) => {
  const user = useAuthStore((s) => s.user);
  const theme = useAuthStore((s) => s.theme);
  const updateSettings = useAuthStore((s) => s.updateSettings);
  const logout = useAuthStore((s) => s.logout);

  const { startCall } = useRealtime();

  const chats = useChatStore((s) => s.chats);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const isLoadingChats = useChatStore((s) => s.isLoadingChats);
  const activeSidebarTab = useChatStore((s) => s.activeSidebarTab);
  const showArchivedChats = useChatStore((s) => s.showArchivedChats);
  const chatListSearch = useChatStore((s) => s.chatListSearch);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const discoverUsers = useChatStore((s) => s.discoverUsers);
  const contacts = useChatStore((s) => s.contacts);
  const calls = useChatStore((s) => s.calls);
  const starredMessages = useChatStore((s) => s.starredMessages);
  const notifications = useChatStore((s) => s.notifications);

  const setActiveSidebarTab = useChatStore((s) => s.setActiveSidebarTab);
  const setShowArchivedChats = useChatStore((s) => s.setShowArchivedChats);
  const setChatListSearch = useChatStore((s) => s.setChatListSearch);
  const selectChat = useChatStore((s) => s.selectChat);
  const openDirectChat = useChatStore((s) => s.openDirectChat);
  const fetchDiscoverUsers = useChatStore((s) => s.fetchDiscoverUsers);
  const fetchStarredMessages = useChatStore((s) => s.fetchStarredMessages);
  const fetchCalls = useChatStore((s) => s.fetchCalls);
  const markAllNotificationsRead = useChatStore((s) => s.markAllNotificationsRead);
  const markNotificationRead = useChatStore((s) => s.markNotificationRead);
  const resetChatStore = useChatStore((s) => s.resetChatStore);

  const [showNotifMenu, setShowNotifMenu] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (activeSidebarTab === 'contacts') {
        fetchDiscoverUsers(chatListSearch);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [activeSidebarTab, chatListSearch, fetchDiscoverUsers]);

  useEffect(() => {
    if (activeSidebarTab === 'starred') fetchStarredMessages();
    if (activeSidebarTab === 'calls') fetchCalls();
  }, [activeSidebarTab, fetchStarredMessages, fetchCalls]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const filteredChats = useMemo(() => {
    if (!user) return [];
    const q = chatListSearch.trim().toLowerCase();
    return chats.filter((chat) => {
      if (activeSidebarTab === 'groups' && !chat.isGroup) return false;
      if (activeSidebarTab === 'chats' && chat.isArchived !== showArchivedChats) return false;
      if (!q) return true;
      const info = getChatDisplayInfo(chat, user.id);
      return (
        info.name.toLowerCase().includes(q) ||
        (chat.latestMessage?.content || '').toLowerCase().includes(q)
      );
    });
  }, [chats, activeSidebarTab, showArchivedChats, chatListSearch, user]);

  const archivedCount = useMemo(
    () => chats.filter((c) => c.isArchived).length,
    [chats]
  );

  if (!user) return null;

  const tabs: Array<{ id: SidebarTab; label: string }> = [
    { id: 'chats', label: 'Chats' },
    { id: 'contacts', label: 'People' },
    { id: 'groups', label: 'Groups' },
    { id: 'calls', label: 'Calls' },
    { id: 'starred', label: 'Starred' },
  ];

  const handleChatClick = async (chatId: string) => {
    await selectChat(chatId);
    onMobileSelectChat();
  };

  const handleOpenUserChat = async (userId: string) => {
    await openDirectChat(userId);
    onMobileSelectChat();
  };

  return (
    <aside className="w-full md:w-80 lg:w-[340px] border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full shrink-0">
      {/* Top User & Brand Bar */}
      <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 relative">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center gap-2.5 min-w-0 text-left group"
          title="Profile & settings"
        >
          <Avatar src={user.avatar} name={user.name} size="sm" isOnline showPresence />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
              {user.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.statusText || `@${user.username}`}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowNotifMenu((v) => !v)}
            className="relative p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-teal-600" />
            )}
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenCreateGroup}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="New group chat"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={async () => {
              await logout();
              resetChatStore();
            }}
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {/* Notifications Popover */}
        {showNotifMenu && (
          <div className="absolute right-3 top-14 z-40 w-80 max-h-96 flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold">Notifications</span>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  className="text-[11px] font-medium text-teal-600 dark:text-teal-400 hover:underline"
                >
                  Mark all read
                </button>
              )}
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No notifications yet</p>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={async () => {
                      await markNotificationRead(n.id);
                      if (n.chat) {
                        await handleChatClick(n.chat);
                      }
                      setShowNotifMenu(false);
                    }}
                    className={`w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
                      !n.isRead ? 'bg-teal-50/40 dark:bg-teal-950/20' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{n.title}</span>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {formatChatListTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {n.message}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800/80 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={chatListSearch}
            onChange={(e) => setChatListSearch(e.target.value)}
            placeholder={
              activeSidebarTab === 'contacts'
                ? 'Search people by name or email...'
                : 'Search conversations...'
            }
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          />
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSidebarTab(tab.id)}
              className={`flex-1 py-1.5 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeSidebarTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Directory Content */}
      <div className="flex-1 overflow-y-auto">
        {(activeSidebarTab === 'chats' || activeSidebarTab === 'groups') && (
          <>
            {activeSidebarTab === 'chats' && archivedCount > 0 && (
              <button
                type="button"
                onClick={() => setShowArchivedChats(!showArchivedChats)}
                className="w-full px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="flex items-center gap-2">
                  <Archive className="w-3.5 h-3.5 text-teal-600" />
                  {showArchivedChats ? 'Back to active chats' : 'Archived chats'}
                </span>
                <span className="font-mono text-[11px] text-slate-400">{archivedCount}</span>
              </button>
            )}

            {isLoadingChats && chats.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-full bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                      <div className="h-2.5 w-44 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {activeSidebarTab === 'groups'
                    ? 'No group chats yet'
                    : showArchivedChats
                      ? 'No archived conversations'
                      : 'No conversations yet'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    activeSidebarTab === 'groups'
                      ? onOpenCreateGroup()
                      : setActiveSidebarTab('contacts')
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  {activeSidebarTab === 'groups' ? (
                    <>
                      <Users className="w-3.5 h-3.5" /> Create group
                    </>
                  ) : (
                    <>
                      <MessageSquarePlus className="w-3.5 h-3.5" /> Find people
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredChats.map((chat) => {
                  const info = getChatDisplayInfo(chat, user.id);
                  const isActive = chat.id === activeChatId;
                  const typing = typingByChat[chat.id] || [];
                  const previewText =
                    typing.length > 0
                      ? `${typing[0].userName} is typing...`
                      : chat.latestMessage?.deletedForEveryone
                        ? 'Message deleted'
                        : chat.latestMessage?.content ||
                          (chat.latestMessage?.attachments?.length
                            ? `Attachment · ${chat.latestMessage.attachments[0].name}`
                            : 'No messages yet');

                  return (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => handleChatClick(chat.id)}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors ${
                        isActive
                          ? 'bg-teal-50/80 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <Avatar
                        src={info.avatar}
                        name={info.name}
                        size="md"
                        isOnline={info.isOnline}
                        showPresence={!chat.isGroup}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {info.name}
                          </span>
                          <time className="font-mono text-[11px] text-slate-400 shrink-0">
                            {formatChatListTime(chat.latestMessage?.createdAt || chat.updatedAt)}
                          </time>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p
                            className={`text-xs truncate ${
                              typing.length > 0
                                ? 'text-teal-600 dark:text-teal-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {previewText}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {chat.isMuted && <BellOff className="w-3 h-3 text-slate-400" />}
                            {chat.unreadCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-teal-600 text-white text-[11px] font-mono font-semibold flex items-center justify-center">
                                {chat.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeSidebarTab === 'contacts' && (
          <div className="p-3 space-y-4">
            {contacts.length > 0 && !chatListSearch.trim() && (
              <div>
                <div className="px-2 text-[11px] font-semibold text-slate-400 mb-1.5">
                  Saved contacts
                </div>
                <div className="space-y-1">
                  {contacts.map((person) => (
                    <button
                      key={`contact-${person.id}`}
                      type="button"
                      onClick={() => handleOpenUserChat(person.id)}
                      className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                    >
                      <Avatar
                        src={person.avatar}
                        name={person.name}
                        size="sm"
                        isOnline={person.isOnline}
                        showPresence
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{person.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          @{person.username} · {formatLastSeen(person.lastSeen, person.isOnline)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="px-2 text-[11px] font-semibold text-slate-400 mb-1.5">
                {chatListSearch.trim() ? 'Search results' : 'Recently active directory'}
              </div>
              {discoverUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 space-y-2">
                  <p>No other users registered yet.</p>
                  <p className="text-[11px]">
                    Open a second incognito/private window to register another account and chat in
                    real time.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {discoverUsers.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => handleOpenUserChat(person.id)}
                      className="w-full px-2.5 py-2 rounded-xl flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                    >
                      <Avatar
                        src={person.avatar}
                        name={person.name}
                        size="sm"
                        isOnline={person.isOnline}
                        showPresence
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{person.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {person.email} · {formatLastSeen(person.lastSeen, person.isOnline)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSidebarTab === 'calls' && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {calls.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-10">No call history yet</p>
            ) : (
              calls.map((call) => {
                const isOutgoing = call.caller.id === user.id;
                const peer = isOutgoing ? call.participants[0]?.user : call.caller;
                if (!peer) return null;
                return (
                  <div
                    key={call.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={peer.avatar} name={peer.name} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{peer.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          {call.status === 'missed' ? (
                            <PhoneMissed className="w-3 h-3 text-rose-500" />
                          ) : isOutgoing ? (
                            <PhoneOutgoing className="w-3 h-3 text-teal-600" />
                          ) : (
                            <PhoneIncoming className="w-3 h-3 text-emerald-500" />
                          )}
                          <span className="capitalize">{call.status}</span>
                          {call.duration > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{formatDuration(call.duration)}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{formatChatListTime(call.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        startCall({
                          targetUsers: [peer],
                          chatId: call.chat || null,
                          callType: call.callType,
                        })
                      }
                      className="p-2 rounded-lg text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                      title={`Call back (${call.callType})`}
                    >
                      {call.callType === 'video' ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <Phone className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeSidebarTab === 'starred' && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {starredMessages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-10">No starred messages yet</p>
            ) : (
              starredMessages.map((msg) => (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => handleChatClick(msg.chat)}
                  className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1 font-medium text-amber-600">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {typeof msg.sender === 'string' ? 'Message' : msg.sender.name}
                    </span>
                    <time className="font-mono">{formatChatListTime(msg.createdAt)}</time>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                    {msg.content || msg.attachments[0]?.name || 'Attachment'}
                  </p>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
