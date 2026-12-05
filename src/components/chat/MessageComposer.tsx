import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Mic,
  Music,
  Paperclip,
  Send,
  Smile,
  Square,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useChatStore } from '../../store/useChatStore';
import type { Attachment, MessageType } from '../../types/chat';
import { formatDuration, getMessageSenderName } from '../../utils/formatters';
import { EmojiPicker } from '../common/EmojiPicker';

interface MessageComposerProps {
  chatId: string;
  disabledReason?: string | null;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({ chatId, disabledReason }) => {
  const sendMessage = useChatStore((s) => s.sendMessage);
  const editMessage = useChatStore((s) => s.editMessage);
  const replyingTo = useChatStore((s) => s.replyingTo);
  const editingMessage = useChatStore((s) => s.editingMessage);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);
  const setEditingMessage = useChatStore((s) => s.setEditingMessage);

  const [text, setText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [sending, setSending] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.content);
    }
  }, [editingMessage]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, []);

  const emitTyping = (typing: boolean) => {
    const socket = getSocket();
    if (!socket) return;
    if (typing && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('typing:start', { chatId });
    } else if (!typing && isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit('typing:stop', { chatId });
    }
  };

  const handleTextChange = (val: string) => {
    setText(val);
    emitTyping(true);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => emitTyping(false), 1800);
  };

  const triggerFilePicker = (accept: string) => {
    if (!fileInputRef.current) return;
    fileInputRef.current.accept = accept;
    fileInputRef.current.click();
    setShowAttachMenu(false);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    for (const f of files) {
      if (f.size > 25 * 1024 * 1024) {
        toast.error(`${f.name} exceeds the 25 MB size limit`);
        return;
      }
    }

    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));

    setUploadProgress(5);
    try {
      const res = await api.post<{ files: Attachment[] }>('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      setPendingAttachments((prev) => [...prev, ...res.data.files]);
      toast.success(`Uploaded ${res.data.files.length} file${res.data.files.length > 1 ? 's' : ''}`);
    } catch (err) {
      toast.error(extractApiError(err, 'File upload failed'));
    } finally {
      setUploadProgress(null);
    }
  };

  const inferMessageType = (attachments: Attachment[]): MessageType => {
    if (attachments.length === 0) return 'text';
    const first = attachments[0].mimeType;
    if (first.startsWith('image/')) return 'image';
    if (first.startsWith('video/')) return 'video';
    if (first.startsWith('audio/')) return 'audio';
    if (first === 'application/pdf') return 'pdf';
    return 'document';
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (disabledReason || sending) return;

    const trimmed = text.trim();
    if (!trimmed && pendingAttachments.length === 0) return;

    emitTyping(false);
    setSending(true);
    try {
      if (editingMessage) {
        await editMessage(editingMessage.id, trimmed);
        setText('');
      } else {
        await sendMessage({
          chatId,
          content: trimmed,
          messageType: inferMessageType(pendingAttachments),
          attachments: pendingAttachments,
          replyTo: replyingTo?.id || null,
        });
        setText('');
        setPendingAttachments([]);
        setReplyingTo(null);
      }
      setShowEmoji(false);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      toast.error('Microphone access denied');
    }
  };

  const stopAndSendVoice = async (cancel = false) => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    const duration = recordSeconds;
    setIsRecording(false);
    setRecordSeconds(0);

    if (!recorder) return;

    await new Promise<void>((resolve) => {
      const prevOnStop = recorder.onstop;
      recorder.onstop = (ev) => {
        if (typeof prevOnStop === 'function') prevOnStop.call(recorder, ev);
        resolve();
      };
      recorder.stop();
    });

    if (cancel || recordChunksRef.current.length === 0) return;

    const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
    const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type });
    const formData = new FormData();
    formData.append('files', file);

    setUploadProgress(20);
    try {
      const res = await api.post<{ files: Attachment[] }>('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploaded = res.data.files.map((f) => ({ ...f, duration }));
      await sendMessage({
        chatId,
        content: '',
        messageType: 'voice',
        attachments: uploaded,
        replyTo: replyingTo?.id || null,
      });
      setReplyingTo(null);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to send voice message'));
    } finally {
      setUploadProgress(null);
    }
  };

  if (disabledReason) {
    return (
      <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-center text-xs text-slate-500">
        {disabledReason}
      </div>
    );
  }

  return (
    <div className="relative border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-3">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />

      {/* Reply or Edit Banner */}
      {(replyingTo || editingMessage) && (
        <div className="mb-2.5 flex items-center justify-between rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-semibold text-teal-600 dark:text-teal-400">
              {editingMessage
                ? 'Editing message'
                : `Replying to ${getMessageSenderName(replyingTo!)}`}
            </span>
            <p className="text-slate-600 dark:text-slate-300 truncate">
              {(editingMessage || replyingTo)?.content || 'Attachment'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setReplyingTo(null);
              if (editingMessage) {
                setEditingMessage(null);
                setText('');
              }
            }}
            className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upload Progress */}
      {uploadProgress !== null && (
        <div className="mb-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Uploading attachment...</span>
            <span className="font-mono">{uploadProgress}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Pending Attachments */}
      {pendingAttachments.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-2">
          {pendingAttachments.map((att, idx) => (
            <div
              key={`${att.url}-${idx}`}
              className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
            >
              <span className="truncate max-w-[160px] font-medium">{att.name}</span>
              <button
                type="button"
                onClick={() =>
                  setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                className="text-slate-400 hover:text-rose-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Emoji Popover */}
      {showEmoji && (
        <div className="absolute bottom-20 left-4 z-30">
          <EmojiPicker onSelect={(emoji) => setText((prev) => prev + emoji)} />
        </div>
      )}

      {/* Attachment Popover */}
      {showAttachMenu && (
        <div className="absolute bottom-20 left-14 z-30 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-xl text-xs">
          <button
            type="button"
            onClick={() => triggerFilePicker('image/*')}
            className="w-full px-3 py-2 rounded-lg flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ImageIcon className="w-4 h-4 text-teal-600" /> Images
          </button>
          <button
            type="button"
            onClick={() => triggerFilePicker('video/*')}
            className="w-full px-3 py-2 rounded-lg flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Film className="w-4 h-4 text-indigo-500" /> Videos
          </button>
          <button
            type="button"
            onClick={() => triggerFilePicker('audio/*')}
            className="w-full px-3 py-2 rounded-lg flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Music className="w-4 h-4 text-amber-500" /> Audio files
          </button>
          <button
            type="button"
            onClick={() => triggerFilePicker('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip')}
            className="w-full px-3 py-2 rounded-lg flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <FileText className="w-4 h-4 text-rose-500" /> PDF &amp; Documents
          </button>
        </div>
      )}

      {isRecording ? (
        <div className="flex items-center justify-between rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
            <span className="text-sm font-medium text-rose-700 dark:text-rose-300">
              Recording voice note
            </span>
            <span className="font-mono text-sm font-semibold text-rose-700 dark:text-rose-200">
              {formatDuration(recordSeconds)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stopAndSendVoice(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => stopAndSendVoice(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              <Square className="w-3.5 h-3.5 fill-current" /> Send voice
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSend} className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => {
              setShowEmoji((v) => !v);
              setShowAttachMenu(false);
            }}
            className="p-2.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Emoji"
          >
            <Smile className="w-5 h-5" />
          </button>

          {!editingMessage && (
            <button
              type="button"
              onClick={() => {
                setShowAttachMenu((v) => !v);
                setShowEmoji(false);
              }}
              className="p-2.5 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              title="Attach files"
            >
              <Paperclip className="w-5 h-5" />
            </button>
          )}

          <textarea
            rows={1}
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={editingMessage ? 'Edit your message...' : 'Write a message...'}
            className="flex-1 max-h-32 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          />

          {text.trim() || pendingAttachments.length > 0 ? (
            <button
              type="submit"
              disabled={sending}
              className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white transition-colors shrink-0"
              title="Send message"
            >
              <Send className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startVoiceRecording}
              className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              title="Record voice message"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
        </form>
      )}
    </div>
  );
};
