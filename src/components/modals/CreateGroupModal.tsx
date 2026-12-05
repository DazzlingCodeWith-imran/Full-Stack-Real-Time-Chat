import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Camera, Check, Search, X } from 'lucide-react';
import { api, extractApiError } from '../../services/api';
import { useChatStore } from '../../store/useChatStore';
import type { Chat, User } from '../../types/chat';
import { Avatar } from '../common/Avatar';

interface CreateGroupModalProps {
  onClose: () => void;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({ onClose }) => {
  const upsertChat = useChatStore((s) => s.upsertChat);
  const selectChat = useChatStore((s) => s.selectChat);

  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupAvatar, setGroupAvatar] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.get<{ users: User[] }>('/users/search', { params: { q: query } });
        setUsers(res.data.users);
      } catch {
        // Ignore
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('files', file);
    try {
      const res = await api.post('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.files[0]?.url) {
        setGroupAvatar(res.data.files[0].url);
      }
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast.error('Select at least one member');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ chat: Chat }>('/chats/group', {
        groupName,
        groupDescription,
        groupAvatar,
        participants: selectedIds,
      });
      upsertChat(res.data.chat);
      await selectChat(res.data.chat.id);
      toast.success('Group created');
      onClose();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to create group'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Create group chat</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-6 space-y-4">
          <div className="flex items-center gap-4">
            <label className="relative cursor-pointer shrink-0">
              <Avatar
                src={groupAvatar || '/src/assets/images/group_default_emblem_1796366588787.jpg'}
                name={groupName || 'Group'}
                size="lg"
              />
              <span className="absolute bottom-0 right-0 p-1 rounded-full bg-teal-600 text-white">
                <Camera className="w-3 h-3" />
              </span>
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            </label>
            <div className="flex-1 space-y-2">
              <input
                type="text"
                required
                minLength={2}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              <input
                type="text"
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                placeholder="Description (optional)"
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              <span>Add members</span>
              <span className="font-mono text-teal-600">{selectedIds.length} selected</span>
            </div>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search users..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {users.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">No users available</p>
              ) : (
                users.map((u) => {
                  const selected = selectedIds.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleMember(u.id)}
                      className="w-full px-3 py-2 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar src={u.avatar} name={u.name} size="xs" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{u.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">@{u.username}</div>
                        </div>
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
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold"
            >
              {submitting ? 'Creating...' : 'Create group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
