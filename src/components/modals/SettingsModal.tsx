import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Bell, Camera, CheckCircle2, Lock, Palette, User as UserIcon, X } from 'lucide-react';
import { api, extractApiError } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Avatar } from '../common/Avatar';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const updateSettings = useAuthStore((s) => s.updateSettings);

  const [tab, setTab] = useState<'profile' | 'privacy' | 'notifications' | 'appearance'>('profile');
  const [name, setName] = useState(user?.name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [statusText, setStatusText] = useState(user?.statusText || '');
  const [saving, setSaving] = useState(false);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);

  if (!user) return null;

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
      const url = res.data.files[0]?.url;
      if (url) {
        await updateProfile({ avatar: url });
        toast.success('Profile photo updated');
      }
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ name, username, bio, statusText });
      toast.success('Profile updated');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      const res = await api.post<{ devVerificationUrl?: string }>('/auth/resend-verification');
      if (res.data.devVerificationUrl) {
        setDevVerifyUrl(res.data.devVerificationUrl);
      }
      toast.success('Verification email sent');
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleRequestPush = async () => {
    if (!('Notification' in window)) {
      toast.error('Browser notifications are not supported');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await updateSettings({ notifications: { desktopEnabled: true } });
      toast.success('Desktop notifications enabled');
    } else {
      toast.error('Notification permission denied');
    }
  };

  const privacy = user.settings?.privacy || {
    lastSeenVisibility: 'everyone',
    profilePhotoVisibility: 'everyone',
    readReceipts: true,
  };
  const notifications = user.settings?.notifications || {
    soundEnabled: true,
    desktopEnabled: true,
    messagePreview: true,
  };
  const currentTheme = user.settings?.theme || 'light';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Account &amp; settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
          {/* Nav */}
          <nav className="sm:w-48 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 p-3 flex sm:flex-col gap-1 overflow-x-auto">
            {(
              [
                { id: 'profile', label: 'Profile', icon: UserIcon },
                { id: 'privacy', label: 'Privacy', icon: Lock },
                { id: 'notifications', label: 'Notifications', icon: Bell },
                { id: 'appearance', label: 'Appearance', icon: Palette },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
                    tab === item.id
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="flex items-center gap-4">
                  <label className="relative cursor-pointer">
                    <Avatar src={user.avatar} name={user.name} size="xl" />
                    <span className="absolute bottom-0 right-0 p-1.5 rounded-full bg-teal-600 text-white shadow">
                      <Camera className="w-3.5 h-3.5" />
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  <div>
                    <div className="font-display font-semibold text-sm">{user.name}</div>
                    <div className="text-xs text-slate-500">{user.email}</div>
                    <div className="mt-1.5 flex items-center gap-2 text-xs">
                      {user.isEmailVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Email verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendVerification}
                          className="text-amber-600 dark:text-amber-400 font-medium hover:underline"
                        >
                          Verify email address
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {devVerifyUrl && (
                  <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs">
                    Preview verification link:{' '}
                    <Link to={devVerifyUrl} onClick={onClose} className="font-semibold underline">
                      Click here to verify
                    </Link>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Full name</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Username</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) =>
                        setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))
                      }
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Custom status</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={statusText}
                    onChange={(e) => setStatusText(e.target.value)}
                    placeholder="e.g., In deep work, Focusing..."
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">About / Bio</label>
                  <textarea
                    rows={3}
                    maxLength={220}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    {saving ? 'Saving...' : 'Save profile'}
                  </button>
                </div>
              </form>
            )}

            {tab === 'privacy' && (
              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Last seen &amp; online visibility
                  </label>
                  <select
                    value={privacy.lastSeenVisibility}
                    onChange={(e) =>
                      updateSettings({
                        privacy: {
                          lastSeenVisibility: e.target.value as 'everyone' | 'contacts' | 'nobody',
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Saved contacts only</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Profile photo visibility
                  </label>
                  <select
                    value={privacy.profilePhotoVisibility}
                    onChange={(e) =>
                      updateSettings({
                        privacy: {
                          profilePhotoVisibility: e.target.value as
                            | 'everyone'
                            | 'contacts'
                            | 'nobody',
                        },
                      })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Saved contacts only</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium">Read receipts</div>
                    <div className="text-xs text-slate-500">
                      Let recipients see when you have read their messages.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={privacy.readReceipts}
                    onChange={(e) =>
                      updateSettings({ privacy: { readReceipts: e.target.checked } })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>
              </div>
            )}

            {tab === 'notifications' && (
              <div className="space-y-5">
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium">Sound notifications</div>
                    <div className="text-xs text-slate-500">
                      Play a subtle chime when new messages arrive.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.soundEnabled}
                    onChange={(e) =>
                      updateSettings({ notifications: { soundEnabled: e.target.checked } })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium">Message previews</div>
                    <div className="text-xs text-slate-500">
                      Show message text in desktop push notifications.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications.messagePreview}
                    onChange={(e) =>
                      updateSettings({ notifications: { messagePreview: e.target.checked } })
                    }
                    className="h-4 w-4 accent-teal-600"
                  />
                </label>

                <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-sm font-medium">Desktop push notifications</div>
                    <div className="text-xs text-slate-500">
                      Receive browser alerts while Relay is in the background.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestPush}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
                  >
                    {notifications.desktopEnabled ? 'Enabled' : 'Enable'}
                  </button>
                </div>
              </div>
            )}

            {tab === 'appearance' && (
              <div className="space-y-4">
                <div className="text-xs font-semibold text-slate-500">Interface theme</div>
                <div className="grid grid-cols-3 gap-3">
                  {(['light', 'dark', 'system'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateSettings({ theme: mode })}
                      className={`p-4 rounded-xl border text-center capitalize text-xs font-semibold transition-colors ${
                        currentTheme === mode
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
