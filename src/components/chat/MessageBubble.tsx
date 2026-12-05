import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  Check,
  CheckCheck,
  Copy,
  Download,
  Edit3,
  FileText,
  Forward,
  Mic,
  MoreHorizontal,
  Phone,
  Pin,
  Reply,
  Smile,
  Star,
  Trash2,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import type { Chat, Message } from '../../types/chat';
import {
  formatFileSize,
  formatMessageTime,
  getMessageSenderId,
  getMessageSenderName,
  isSafeMediaUrl,
} from '../../utils/formatters';
import { Avatar } from '../common/Avatar';
import { EmojiPicker } from '../common/EmojiPicker';

interface MessageBubbleProps {
  message: Message;
  chat: Chat;
  showSenderHeader: boolean;
  onOpenLightbox: (attachment: { url: string; name: string; mimeType: string }) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  chat,
  showSenderHeader,
  onOpenLightbox,
}) => {
  const currentUser = useAuthStore((s) => s.user);
  const toggleReaction = useChatStore((s) => s.toggleReaction);
  const togglePin = useChatStore((s) => s.togglePin);
  const toggleStar = useChatStore((s) => s.toggleStar);
  const deleteMessage = useChatStore((s) => s.deleteMessage);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);
  const setEditingMessage = useChatStore((s) => s.setEditingMessage);
  const setForwardingMessage = useChatStore((s) => s.setForwardingMessage);

  const [showReactBar, setShowReactBar] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const currentUserId = currentUser?.id || '';
  const senderId = getMessageSenderId(message);
  const isOwn = senderId === currentUserId;
  const senderObj = typeof message.sender === 'string' ? null : message.sender;
  const isStarred = message.starredBy.includes(currentUserId);
  const isPinned = Boolean(message.pinnedBy);

  if (message.messageType === 'system' || message.messageType === 'call') {
    return (
      <div className="flex justify-center my-2 px-4">
        <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-100/90 dark:bg-slate-800/70 px-3.5 py-1.5 rounded-lg">
          {message.messageType === 'call' && <Phone className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
          <span>{message.content}</span>
          <span aria-hidden="true">·</span>
          <time className="font-mono text-[11px]">{formatMessageTime(message.createdAt)}</time>
        </div>
      </div>
    );
  }

  const otherParticipants = chat.participants.filter((p) => p.id !== senderId);
  const isReadByOther = otherParticipants.some((p) => message.readBy.includes(p.id));
  const isDeliveredToOther = otherParticipants.some((p) => message.deliveredTo.includes(p.id));

  const canDeleteForEveryone =
    isOwn || chat.admins.includes(currentUserId) || chat.moderators.includes(currentUserId);
  const canPin =
    !chat.isGroup || chat.admins.includes(currentUserId) || chat.moderators.includes(currentUserId);

  const handleCopy = () => {
    if (!message.content) return;
    navigator.clipboard.writeText(message.content);
    toast.success('Copied to clipboard');
    setShowMenu(false);
  };

  const replyObj =
    message.replyTo && typeof message.replyTo === 'object' ? (message.replyTo as Message) : null;

  return (
    <div
      id={`msg-${message.id}`}
      className={`group flex items-end gap-2.5 px-4 sm:px-6 ${
        isOwn ? 'justify-end' : 'justify-start'
      } ${showSenderHeader ? 'mt-3.5' : 'mt-1'}`}
    >
      {!isOwn && (
        <div className="w-8 shrink-0">
          {showSenderHeader && (
            <Avatar src={senderObj?.avatar} name={getMessageSenderName(message)} size="xs" />
          )}
        </div>
      )}

      <div className={`relative max-w-[82%] sm:max-w-[68%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {/* Hover Action Toolbar */}
        {!message.deletedForEveryone && (
          <div
            className={`absolute -top-8 ${
              isOwn ? 'right-0' : 'left-0'
            } z-20 hidden group-hover:flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-md`}
          >
            <button
              type="button"
              onClick={() => {
                setShowReactBar((v) => !v);
                setShowMenu(false);
              }}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="React"
            >
              <Smile className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReplyingTo(message)}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Reply"
            >
              <Reply className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setForwardingMessage(message)}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Forward"
            >
              <Forward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMenu((v) => !v);
                setShowReactBar(false);
              }}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              title="More actions"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Quick Emoji Bar */}
        {showReactBar && (
          <div className={`absolute -top-16 ${isOwn ? 'right-0' : 'left-0'} z-30`}>
            <EmojiPicker
              compact
              onSelect={(emoji) => {
                toggleReaction(message.id, emoji);
                setShowReactBar(false);
              }}
            />
          </div>
        )}

        {/* Context Action Menu */}
        {showMenu && (
          <div
            className={`absolute top-2 ${
              isOwn ? 'right-0' : 'left-0'
            } z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 shadow-xl text-xs`}
          >
            {message.content && (
              <button
                type="button"
                onClick={handleCopy}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Copy className="w-3.5 h-3.5" /> Copy text
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                toggleStar(message.id);
                setShowMenu(false);
              }}
              className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
              {isStarred ? 'Unstar message' : 'Star message'}
            </button>
            {canPin && (
              <button
                type="button"
                onClick={() => {
                  togglePin(message.id);
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Pin className="w-3.5 h-3.5" />
                {isPinned ? 'Unpin message' : 'Pin message'}
              </button>
            )}
            {isOwn && message.messageType === 'text' && (
              <button
                type="button"
                onClick={() => {
                  setEditingMessage(message);
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit message
              </button>
            )}
            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            <button
              type="button"
              onClick={() => {
                deleteMessage(message.id, message.chat, 'forMe');
                setShowMenu(false);
              }}
              className="w-full px-3 py-2 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete for me
            </button>
            {canDeleteForEveryone && (
              <button
                type="button"
                onClick={() => {
                  deleteMessage(message.id, message.chat, 'forEveryone');
                  setShowMenu(false);
                }}
                className="w-full px-3 py-2 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete for everyone
              </button>
            )}
          </div>
        )}

        {/* Sender Name in Groups */}
        {!isOwn && chat.isGroup && showSenderHeader && (
          <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 mb-1 ml-1">
            {getMessageSenderName(message)}
          </span>
        )}

        {/* Bubble Surface */}
        <div
          onMouseLeave={() => {
            if (showMenu) setShowMenu(false);
          }}
          className={`rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed border ${
            message.deletedForEveryone
              ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 italic'
              : isOwn
                ? 'bg-teal-600 dark:bg-teal-700 border-teal-600 dark:border-teal-700 text-white rounded-br-sm'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
          }`}
        >
          {message.isForwarded && !message.deletedForEveryone && (
            <div
              className={`flex items-center gap-1 text-[11px] mb-1 ${
                isOwn ? 'text-teal-100' : 'text-slate-400'
              }`}
            >
              <Forward className="w-3 h-3" />
              <span>Forwarded</span>
            </div>
          )}

          {replyObj && !message.deletedForEveryone && (
            <div
              className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs border ${
                isOwn
                  ? 'bg-teal-700/70 border-teal-500/40 text-teal-50'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <div className="font-semibold truncate">{getMessageSenderName(replyObj)}</div>
              <div className="truncate opacity-85">
                {replyObj.content ||
                  (replyObj.attachments.length > 0 ? replyObj.attachments[0].name : 'Attachment')}
              </div>
            </div>
          )}

          {/* Attachments */}
          {!message.deletedForEveryone && message.attachments.length > 0 && (
            <div className="space-y-2 mb-1.5">
              {message.attachments.map((att, idx) => {
                if (!isSafeMediaUrl(att.url)) return null;

                if (att.mimeType.startsWith('image/')) {
                  return (
                    <button
                      key={`${att.url}-${idx}`}
                      type="button"
                      onClick={() => onOpenLightbox(att)}
                      className="block rounded-xl overflow-hidden max-w-xs border border-black/10 dark:border-white/10"
                    >
                      <img
                        src={att.url}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="max-h-64 w-auto object-cover"
                      />
                    </button>
                  );
                }

                if (att.mimeType.startsWith('video/')) {
                  return (
                    <div key={`${att.url}-${idx}`} className="max-w-xs rounded-xl overflow-hidden">
                      <video src={att.url} controls className="max-h-64 w-full rounded-xl" />
                    </div>
                  );
                }

                if (att.mimeType.startsWith('audio/') || message.messageType === 'voice') {
                  return (
                    <div
                      key={`${att.url}-${idx}`}
                      className={`flex items-center gap-2 rounded-xl p-2 ${
                        isOwn ? 'bg-teal-700/60' : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <audio src={att.url} controls className="h-8 max-w-[220px]" />
                    </div>
                  );
                }

                return (
                  <a
                    key={`${att.url}-${idx}`}
                    href={att.url}
                    download={att.name}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 border transition-colors ${
                      isOwn
                        ? 'bg-teal-700/70 border-teal-500/40 text-white hover:bg-teal-700'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <FileText className="w-5 h-5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate max-w-[180px]">{att.name}</div>
                      <div className="text-[11px] opacity-75 font-mono">
                        {formatFileSize(att.size)}
                      </div>
                    </div>
                    <Download className="w-4 h-4 shrink-0 opacity-80" />
                  </a>
                );
              })}
            </div>
          )}

          {/* Text Content */}
          {message.deletedForEveryone ? (
            <span>This message was deleted</span>
          ) : (
            message.content && (
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            )
          )}

          {/* Footer Timestamp + Receipts */}
          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] ${
              message.deletedForEveryone
                ? 'text-slate-400'
                : isOwn
                  ? 'text-teal-100/90'
                  : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {isPinned && <Pin className="w-3 h-3" />}
            {isStarred && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
            {message.isEdited && !message.deletedForEveryone && <span>Edited</span>}
            <time className="font-mono">{formatMessageTime(message.createdAt)}</time>
            {isOwn && !message.deletedForEveryone && (
              <span title={isReadByOther ? 'Seen' : isDeliveredToOther ? 'Delivered' : 'Sent'}>
                {isReadByOther ? (
                  <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                ) : isDeliveredToOther ? (
                  <CheckCheck className="w-3.5 h-3.5" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
              </span>
            )}
          </div>
        </div>

        {/* Reactions */}
        {!message.deletedForEveryone && message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {message.reactions.map((reaction) => {
              const reacted = reaction.users.includes(currentUserId);
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  onClick={() => toggleReaction(message.id, reaction.emoji)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs border transition-colors ${
                    reacted
                      ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{reaction.emoji}</span>
                  <span className="font-mono text-[11px]">{reaction.users.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
