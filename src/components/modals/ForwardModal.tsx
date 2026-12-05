import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Forward, X } from 'lucide-react';
import { extractApiError } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import { getChatDisplayInfo } from '../../utils/formatters';
import { Avatar } from '../common/Avatar';

export const ForwardModal: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const chats = useChatStore((s) => s.chats);
  const forwardingMessage = useChatStore((s) => s.forwardingMessage);
  const setForwardingMessage = useChatStore((s) => s.setForwardingMessage);
  const forwardMessage = useChatStore((s) => s.forwardMessage);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  if (!forwardingMessage || !user) return null;

  const toggleChat = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleForward = async () => {
    if (selectedIds.length === 0) return;
    setSending(true);
    try {
      await forwardMessage(forwardingMessage.id, selectedIds);
      toast.success(`Forwarded to ${selectedIds.length} conversation${selectedIds.length > 1 ? 's' : ''}`);
      setSelectedIds([]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <Forward className="w-4 h-4 text-teal-600" /> Forward message
          </h3>
          <button
            type="button"
            onClick={() => setForwardingMessage(null)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {chats.map((chat) => {
            const info = getChatDisplayInfo(chat, user.id);
            const selected = selectedIds.includes(chat.id);
            return (
              <button
                key={chat.id}
                type="button"
                onClick={() => toggleChat(chat.id)}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={info.avatar} name={info.name} size="sm" />
                  <span className="text-xs font-semibold truncate">{info.name}</span>
                </div>
                <span
                  className={`h-5 w-5 rounded-md border flex items-center justify-center ${
                    selected
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {selected && <Check className="w-3 h-3" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setForwardingMessage(null)}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || sending}
            onClick={handleForward}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {sending ? 'Forwarding...' : `Send (${selectedIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
