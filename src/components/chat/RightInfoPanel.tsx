import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Ban,
  Camera,
  Check,
  FileText,
  Flag,
  LogOut,
  Pin,
  Shield,
  ShieldAlert,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { api, extractApiError } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { useChatStore } from '../../store/useChatStore';
import type { Chat, User } from '../../types/chat';
import {
  formatFileSize,
  getChatDisplayInfo,
  isSafeMediaUrl,
} from '../../utils/formatters';
import { Avatar } from '../common/Avatar';
import { MediaLightbox } from '../common/MediaLightbox';

export const RightInfoPanel: React.FC = () => {
  const currentUser = useAuthStore((s) => s.user);
  const toggleBlockUser = useAuthStore((s) => s.toggleBlockUser);
  const toggleContactUser = useAuthStore((s) => s.toggleContactUser);

  const chats = useChatStore((s) => s.chats);
  const activeChatId = useChatStore((s) => s.activeChatId);
  const mediaByChat = useChatStore((s) => s.mediaByChat);
  const pinnedByChat = useChatStore((s) => s.pinnedByChat);
  const setShowRightPanel = useChatStore((s) => s.setShowRightPanel);
  const upsertChat = useChatStore((s) => s.upsertChat);
  const removeChatFromState = useChatStore((s) => s.removeChatFromState);
  const fetchContacts = useChatStore((s) => s.fetchContacts);

  const [tab, setTab] = useState<'overview' | 'media' | 'pinned'>('overview');
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [candidateUsers, setCandidateUsers] = useState<User[]>([]);
  const [reportModal, setReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Spam or unwanted contact');
  const [reportDetails, setReportDetails] = useState('');
  const [lightbox, setLightbox] = useState<{ url: string; name: string; mimeType: string } | null>(
    null
  );

  const chat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  if (!chat || !currentUser) return null;

  const info = getChatDisplayInfo(chat, currentUser.id);
  const mediaMessages = mediaByChat[chat.id] || [];
  const pinnedMessages = pinnedByChat[chat.id] || [];

  const isAdmin = chat.admins.includes(currentUser.id);
  const isMod = chat.moderators.includes(currentUser.id);
  const canManageGroup = isAdmin || isMod;

  const isBlocked = Boolean(
    info.otherUser && currentUser.blockedUsers?.includes(info.otherUser.id)
  );
  const isContact = Boolean(
    info.otherUser && currentUser.contacts?.includes(info.otherUser.id)
  );

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.patch<{ chat: Chat }>(`/chats/${chat.id}/group`, {
        groupName,
        groupDescription: groupDesc,
      });
      upsertChat(res.data.chat);
      setEditingGroup(false);
      toast.success('Group details updated');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleGroupAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('files', file);
    try {
      const uploadRes = await api.post('/media/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = uploadRes.data.files[0]?.url;
      if (url) {
        const res = await api.patch<{ chat: Chat }>(`/chats/${chat.id}/group`, {
          groupAvatar: url,
        });
        upsertChat(res.data.chat);
        toast.success('Group photo updated');
      }
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleSearchCandidates = async (q: string) => {
    setMemberSearch(q);
    try {
      const res = await api.get<{ users: User[] }>('/users/search', { params: { q } });
      const existingIds = new Set(chat.participants.map((p) => p.id));
      setCandidateUsers(res.data.users.filter((u) => !existingIds.has(u.id)));
    } catch {
      // Ignore
    }
  };

  const handleAddMember = async (userId: string) => {
    try {
      const res = await api.post<{ chat: Chat }>(`/chats/${chat.id}/members`, {
        userIds: [userId],
      });
      upsertChat(res.data.chat);
      setCandidateUsers((prev) => prev.filter((u) => u.id !== userId));
      toast.success('Member added');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      const res = await api.delete<{ chat: Chat | null }>(`/chats/${chat.id}/members/${userId}`);
      if (userId === currentUser.id) {
        removeChatFromState(chat.id);
        toast.success('You left the group');
      } else if (res.data.chat) {
        upsertChat(res.data.chat);
        toast.success('Member removed');
      }
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleRoleChange = async (userId: string, role: 'admin' | 'moderator' | 'member') => {
    try {
      const res = await api.patch<{ chat: Chat }>(`/chats/${chat.id}/role`, { userId, role });
      upsertChat(res.data.chat);
      toast.success('Role updated');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info.otherUser) return;
    try {
      await api.post('/users/report', {
        reportedUserId: info.otherUser.id,
        chatId: chat.id,
        reason: reportReason,
        details: reportDetails,
      });
      setReportModal(false);
      setReportDetails('');
      toast.success('Report submitted');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <aside className="w-full lg:w-80 xl:w-96 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full shrink-0">
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h3 className="font-display font-semibold text-sm">
          {chat.isGroup ? 'Group details' : 'Contact info'}
        </h3>
        <button
          type="button"
          onClick={() => setShowRightPanel(false)}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 px-3 pt-2 gap-1">
        {(['overview', 'media', 'pinned'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`pb-2.5 text-xs font-medium capitalize border-b-2 transition-colors ${
              tab === t
                ? 'border-teal-600 text-teal-600 dark:text-teal-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {tab === 'overview' && (
          <>
            {/* Identity Header */}
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <Avatar src={info.avatar} name={info.name} size="xl" isOnline={info.isOnline} showPresence={!chat.isGroup} />
                {chat.isGroup && canManageGroup && (
                  <label className="absolute bottom-0 right-0 p-1.5 rounded-full bg-teal-600 text-white cursor-pointer hover:bg-teal-700 shadow">
                    <Camera className="w-3.5 h-3.5" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleGroupAvatarUpload} />
                  </label>
                )}
              </div>
              <h4 className="mt-3 font-display text-lg font-bold">{info.name}</h4>
              {!chat.isGroup && info.otherUser && (
                <>
                  <p className="text-xs text-slate-500">@{info.otherUser.username}</p>
                  <p className="text-xs text-slate-500 mt-1">{info.subtitle}</p>
                </>
              )}
              {chat.isGroup && (
                <p className="text-xs text-slate-500 mt-1">
                  {chat.participants.length} members
                </p>
              )}
            </div>

            {/* Bio or Group Description */}
            {!chat.isGroup && info.otherUser && (
              <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div>
                  <div className="text-[11px] font-medium text-slate-400 mb-1">About</div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    {info.otherUser.bio || 'No bio set'}
                  </p>
                </div>
                {info.otherUser.statusText && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-400 mb-1">Status</div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      {info.otherUser.statusText}
                    </p>
                  </div>
                )}

                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const added = await toggleContactUser(info.otherUser!.id);
                      await fetchContacts();
                      toast.success(added ? 'Added to contacts' : 'Removed from contacts');
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {isContact ? <Check className="w-4 h-4 text-teal-600" /> : <UserPlus className="w-4 h-4" />}
                    {isContact ? 'Saved in contacts' : 'Save to contacts'}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const blocked = await toggleBlockUser(info.otherUser!.id);
                      toast.success(blocked ? 'User blocked' : 'User unblocked');
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <Ban className="w-4 h-4" />
                    {isBlocked ? 'Unblock user' : 'Block user'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportModal(true)}
                    className="w-full py-2 px-3 rounded-xl text-xs font-medium text-slate-500 hover:text-rose-600 flex items-center justify-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Flag className="w-3.5 h-3.5" /> Report user
                  </button>
                </div>
              </div>
            )}

            {/* Group Controls */}
            {chat.isGroup && (
              <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                {editingGroup ? (
                  <form onSubmit={handleSaveGroup} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      placeholder="Group name"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <textarea
                      rows={2}
                      value={groupDesc}
                      onChange={(e) => setGroupDesc(e.target.value)}
                      placeholder="Description"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingGroup(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-medium text-slate-400">Description</span>
                      {canManageGroup && (
                        <button
                          type="button"
                          onClick={() => {
                            setGroupName(chat.groupName || '');
                            setGroupDesc(chat.groupDescription || '');
                            setEditingGroup(true);
                          }}
                          className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {chat.groupDescription || 'No group description'}
                    </p>
                  </div>
                )}

                {/* Add Members */}
                {canManageGroup && (
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !addingMember;
                        setAddingMember(next);
                        if (next) handleSearchCandidates('');
                      }}
                      className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <UserPlus className="w-4 h-4 text-teal-600" /> Add members
                    </button>
                    {addingMember && (
                      <div className="mt-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2">
                        <input
                          type="text"
                          value={memberSearch}
                          onChange={(e) => handleSearchCandidates(e.target.value)}
                          placeholder="Search users to add..."
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {candidateUsers.map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between py-1 px-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar src={u.avatar} name={u.name} size="xs" />
                                <span className="text-xs truncate">{u.name}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddMember(u.id)}
                                className="text-xs font-semibold text-teal-600 hover:underline shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          ))}
                          {candidateUsers.length === 0 && (
                            <p className="text-[11px] text-slate-400 text-center py-2">
                              No available users found
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Member List */}
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-400">
                    Members ({chat.participants.length})
                  </div>
                  {chat.participants.map((member) => {
                    const memberIsAdmin = chat.admins.includes(member.id);
                    const memberIsMod = chat.moderators.includes(member.id);
                    const roleLabel = memberIsAdmin
                      ? 'Admin'
                      : memberIsMod
                        ? 'Moderator'
                        : 'Member';
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={member.avatar}
                            name={member.name}
                            size="sm"
                            isOnline={member.isOnline}
                            showPresence
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">
                              {member.name} {member.id === currentUser.id ? '(You)' : ''}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {roleLabel} · @{member.username}
                            </div>
                          </div>
                        </div>

                        {member.id !== currentUser.id && (isAdmin || (isMod && !memberIsAdmin)) && (
                          <div className="flex items-center gap-1 shrink-0">
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleRoleChange(
                                    member.id,
                                    memberIsAdmin
                                      ? 'member'
                                      : memberIsMod
                                        ? 'admin'
                                        : 'moderator'
                                  )
                                }
                                title={
                                  memberIsAdmin
                                    ? 'Demote to member'
                                    : memberIsMod
                                      ? 'Promote to admin'
                                      : 'Promote to moderator'
                                }
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                {memberIsAdmin ? (
                                  <ShieldAlert className="w-3.5 h-3.5 text-teal-600" />
                                ) : (
                                  <Shield className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(member.id)}
                              title="Remove from group"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleRemoveMember(currentUser.id)}
                  className="w-full py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <LogOut className="w-4 h-4" /> Leave group
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'media' && (
          <div className="space-y-3">
            {mediaMessages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No shared media yet</p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {mediaMessages
                    .flatMap((m) => m.attachments)
                    .filter((a) => a.mimeType.startsWith('image/') && isSafeMediaUrl(a.url))
                    .map((att, idx) => (
                      <button
                        key={`${att.url}-${idx}`}
                        type="button"
                        onClick={() => setLightbox(att)}
                        className="aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
                      >
                        <img
                          src={att.url}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                </div>

                <div className="space-y-2 pt-2">
                  {mediaMessages
                    .flatMap((m) => m.attachments)
                    .filter((a) => !a.mimeType.startsWith('image/') && isSafeMediaUrl(a.url))
                    .map((att, idx) => (
                      <a
                        key={`${att.url}-${idx}`}
                        href={att.url}
                        download={att.name}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs"
                      >
                        <FileText className="w-4 h-4 text-teal-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium truncate">{att.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {formatFileSize(att.size)}
                          </div>
                        </div>
                      </a>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'pinned' && (
          <div className="space-y-2.5">
            {pinnedMessages.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No pinned messages</p>
            ) : (
              pinnedMessages.map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    document
                      .getElementById(`msg-${pm.id}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 space-y-1"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-medium">
                    <Pin className="w-3 h-3" /> Pinned message
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-3">
                    {pm.content || pm.attachments[0]?.name || 'Attachment'}
                  </p>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Report Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h4 className="font-display font-bold text-base">Report {info.name}</h4>
            <div>
              <label className="block text-xs font-medium mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option>Spam or unwanted contact</option>
                <option>Harassment or abuse</option>
                <option>Impersonation</option>
                <option>Suspicious links or scam</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Additional details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                placeholder="Optional context..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModal(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700"
              >
                Submit report
              </button>
            </div>
          </form>
        </div>
      )}

      {lightbox && (
        <MediaLightbox
          url={lightbox.url}
          name={lightbox.name}
          mimeType={lightbox.mimeType}
          onClose={() => setLightbox(null)}
        />
      )}
    </aside>
  );
};
