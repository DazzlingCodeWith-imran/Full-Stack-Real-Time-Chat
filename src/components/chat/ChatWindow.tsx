import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Eraser,
  Info,
  MessageSquare,
  MoreVertical,
  Phone,
  Pin,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useRealtime } from '../../context/RealtimeContext';
import { api, extractApiError } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import type { Message } from '../../types/chat';
import { getChatDisplayInfo, getMessageSenderId } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';
import { MediaLightbox } from '../common/MediaLightbox';
import { MessageBubble } from './MessageBubble';
import { MessageComposer } from './MessageComposer';

interface ChatWindowProps {
  onMobileBack: () => void;
  onOpenDiscover: () => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ onMobileBack, onOpenDiscover }) => {
  const currentUser = useAuthStore((s) => s.user);
  const { startCall } = useRealtime();

  const chats = useChatStore((s) => s.chats);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const messagesByChat = useChatStore((s) => s.messagesByChat);
  const hasMoreByChat = useChatStore((s) => s.hasMoreByChat);
  const isLoadingMessages = useChatStore((s) => s.isLoadingMessages);
  const pinnedByChat = useChatStore((s) => s.pinnedByChat);
  const typingByChat = useChatStore((s) => s.typingByChat);
  const showRightPanel = useChatStore((s) => s.showRightPanel);
  const setShowRightPanel = useChatStore((s) => s.setShowRightPanel);
  const fetchMessages = useChatStore((s) => s.fetchMessages);
  const upsertChat = useChatStore((s) => s.upsertChat);
  const removeChatFromState = useChatStore((s) => s.removeChatFromState);

  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; name: string; mimeType: string } | null>(
    null
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const messages = activeChatId ? messagesByChat[activeChatId] || [] : [];
  const pinnedMessages = activeChatId ? pinnedByChat[activeChatId] || [] : [];
  const typingUsers = activeChatId ? typingByChat[activeChatId] || [] : [];
  const hasMore = activeChatId ? Boolean(hasMoreByChat[activeChatId]) : false;

  useEffect(() => {
    setShowSearchBar(false);
    setSearchQuery('');
    setSearchResults(null);
    setShowHeaderMenu(false);
  }, [activeChatId]);

  useEffect(() => {
    if (!searchResults) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeChatId, searchResults]);

  useEffect(() => {
    if (!activeChatId || !searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.get<{ messages: Message[] }>(`/messages/chat/${activeChatId}`, {
          params: { q: searchQuery.trim(), limit: 50 },
        });
        setSearchResults(res.data.messages);
      } catch {
        // Ignore
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery, activeChatId]);

  if (!activeChat || !currentUser) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/70 dark:bg-slate-950">
        <div className="h-16 w-16 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 flex items-center justify-center mb-4">
          <MessageSquare className="w-8 h-8 text-teal-600 dark:text-teal-400" />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Select a conversation
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1.5 mb-5">
          Choose an existing thread from the sidebar or discover registered teammates to start
          messaging and calling.
        </p>
        <button
          type="button"
          onClick={onOpenDiscover}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
        >
          <Users className="w-4 h-4" />
          Browse people
        </button>
      </div>
    );
  }

  const info = getChatDisplayInfo(activeChat, currentUser.id);
  const isBlocked =
    !activeChat.isGroup &&
    info.otherUser &&
    currentUser.blockedUsers?.includes(info.otherUser.id);

  const handleLoadOlder = async () => {
    if (!messages.length || !hasMore || isLoadingMessages) return;
    await fetchMessages(activeChat.id, messages[0].createdAt);
  };

  const handleToggleArchive = async () => {
    setShowHeaderMenu(false);
    try {
      const res = await api.post(`/chats/${activeChat.id}/archive`);
      upsertChat(res.data.chat);
      toast.success(res.data.chat.isArchived ? 'Chat archived' : 'Chat unarchived');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleToggleMute = async () => {
    setShowHeaderMenu(false);
    try {
      const res = await api.post(`/chats/${activeChat.id}/mute`, {
        muted: !activeChat.isMuted,
      });
      upsertChat(res.data.chat);
      toast.success(res.data.chat.isMuted ? 'Notifications muted' : 'Notifications unmuted');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleClearHistory = async () => {
    setShowHeaderMenu(false);
    try {
      const res = await api.post(`/chats/${activeChat.id}/clear`);
      upsertChat(res.data.chat);
      useChatStore.setState((s) => ({
        messagesByChat: { ...s.messagesByChat, [activeChat.id]: [] },
      }));
      toast.success('Chat history cleared');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDeleteChat = async () => {
    setShowHeaderMenu(false);
    try {
      await api.delete(`/chats/${activeChat.id}`);
      removeChatFromState(activeChat.id);
      toast.success('Conversation deleted');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const displayedMessages = searchResults ?? messages;

  const callTargets = activeChat.participants.filter((p) => p.id !== currentUser.id);

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-slate-50/60 dark:bg-slate-950">
      {/* Top Conversation Bar */}
      <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onMobileBack}
            className="md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowRightPanel(!showRightPanel)}
            className="flex items-center gap-3 min-w-0 text-left"
          >
            <Avatar
              src={info.avatar}
              name={info.name}
              size="sm"
              isOnline={info.isOnline}
              showPresence={!activeChat.isGroup}
            />
            <div className="min-w-0">
              <div className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
                {info.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {typingUsers.length > 0 ? (
                  <span className="text-teal-600 dark:text-teal-400 font-medium">
                    {typingUsers.map((t) => t.userName).join(', ')} typing...
                  </span>
                ) : (
                  info.subtitle
                )}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative">
          <button
            type="button"
            onClick={() =>
              startCall({
                targetUsers: callTargets,
                chatId: activeChat.id,
                callType: 'audio',
              })
            }
            disabled={callTargets.length === 0 || Boolean(isBlocked)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            title="Audio call"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              startCall({
                targetUsers: callTargets,
                chatId: activeChat.id,
                callType: 'video',
              })
            }
            disabled={callTargets.length === 0 || Boolean(isBlocked)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
            title="Video call"
          >
            <Video className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSearchBar((v) => !v)}
            className={`p-2 rounded-lg transition-colors ${
              showSearchBar
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Search in conversation"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowRightPanel(!showRightPanel)}
            className={`p-2 rounded-lg transition-colors ${
              showRightPanel
                ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Conversation info"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowHeaderMenu((v) => !v)}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Conversation menu"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {showHeaderMenu && (
            <div className="absolute right-0 top-11 z-30 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 shadow-xl text-xs">
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <BellOff className="w-3.5 h-3.5" />
                {activeChat.isMuted ? 'Unmute notifications' : 'Mute notifications'}
              </button>
              <button
                type="button"
                onClick={handleToggleArchive}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Archive className="w-3.5 h-3.5" />
                {activeChat.isArchived ? 'Unarchive chat' : 'Archive chat'}
              </button>
              <button
                type="button"
                onClick={handleClearHistory}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Eraser className="w-3.5 h-3.5" /> Clear chat history
              </button>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              <button
                type="button"
                onClick={handleDeleteChat}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete conversation
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Inline Message Search */}
      {showSearchBar && (
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages in this conversation..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          {searchResults && (
            <span className="text-xs text-slate-400 font-mono">
              {searchResults.length} match{searchResults.length === 1 ? '' : 'es'}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearchBar(false);
              setSearchQuery('');
              setSearchResults(null);
            }}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {pinnedMessages.length > 0 && !searchResults && (
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/20 flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={() => {
              const target = document.getElementById(`msg-${pinnedMessages[0].id}`);
              target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold text-amber-900 dark:text-amber-200 shrink-0">
              Pinned
            </span>
            <span className="truncate text-slate-700 dark:text-slate-300">
              {pinnedMessages[0].content || 'Attachment'}
            </span>
          </button>
          {pinnedMessages.length > 1 && (
            <button
              type="button"
              onClick={() => setShowRightPanel(true)}
              className="text-amber-700 dark:text-amber-300 font-medium shrink-0 hover:underline"
            >
              +{pinnedMessages.length - 1} more
            </button>
          )}
        </div>
      )}

      {/* Message Stream */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto py-4">
        {hasMore && !searchResults && (
          <div className="flex justify-center mb-4">
            <button
              type="button"
              onClick={handleLoadOlder}
              disabled={isLoadingMessages}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {isLoadingMessages ? 'Loading...' : 'Load older messages'}
            </button>
          </div>
        )}

        {isLoadingMessages && displayedMessages.length === 0 ? (
          <div className="space-y-4 px-6 py-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className={`flex ${n % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
                <div className="h-14 w-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
              </div>
            ))}
          </div>
        ) : displayedMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {searchResults ? 'No matching messages found' : `No messages with ${info.name} yet`}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {searchResults
                ? 'Try a different keyword.'
                : 'Send a message, attach media, or record a voice note below.'}
            </p>
          </div>
        ) : (
          displayedMessages.map((msg, idx) => {
            const prev = idx > 0 ? displayedMessages[idx - 1] : null;
            const prevDate = prev ? new Date(prev.createdAt).toDateString() : null;
            const currDate = new Date(msg.createdAt).toDateString();
            const showDateDivider = prevDate !== currDate;
            const showSenderHeader =
              !prev ||
              showDateDivider ||
              getMessageSenderId(prev) !== getMessageSenderId(msg) ||
              prev.messageType === 'system';

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex justify-center my-4">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800/80 px-3 py-1 rounded-lg">
                      {new Date(msg.createdAt).toLocaleDateString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                )}
                <MessageBubble
                  message={msg}
                  chat={activeChat}
                  showSenderHeader={showSenderHeader}
                  onOpenLightbox={(att) => setLightbox(att)}
                />
              </React.Fragment>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <MessageComposer
        chatId={activeChat.id}
        disabledReason={
          isBlocked
            ? 'You blocked this contact. Unblock them in the info panel to resume messaging.'
            : null
        }
      />

      {lightbox && (
        <MediaLightbox
          url={lightbox.url}
          name={lightbox.name}
          mimeType={lightbox.mimeType}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
};
