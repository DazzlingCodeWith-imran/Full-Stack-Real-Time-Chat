import axios from 'axios';
import { create } from 'zustand';
import { api, registerAuthCallbacks, setAccessToken } from '../services/api';
import { connectSocket, disconnectSocket } from '../services/socket';
import type { User, UserSettings } from '../types/chat';

export function applyThemeToDom(theme: 'light' | 'dark' | 'system'): void {
  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  googleClientId: string | null;
  theme: 'light' | 'dark' | 'system';

  bootstrapSession: () => Promise<void>;
  setSession: (user: User, token: string) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<{ devVerificationUrl?: string }>;
  googleLogin: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (payload: Partial<Pick<User, 'name' | 'username' | 'bio' | 'statusText' | 'avatar'>>) => Promise<void>;
  updateSettings: (payload: {
    theme?: UserSettings['theme'];
    privacy?: Partial<UserSettings['privacy']>;
    notifications?: Partial<UserSettings['notifications']>;
  }) => Promise<void>;
  setThemeLocal: (theme: 'light' | 'dark' | 'system') => void;
  toggleBlockUser: (targetUserId: string) => Promise<boolean>;
  toggleContactUser: (targetUserId: string) => Promise<boolean>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  registerAuthCallbacks({
    onRefresh: (token) => {
      connectSocket(token);
    },
    onExpire: () => {
      disconnectSocket();
      set({ user: null, isAuthenticated: false });
    },
  });

  return {
    user: null,
    isAuthenticated: false,
    isBootstrapping: true,
    googleClientId: null,
    theme: 'light',

    setThemeLocal: (theme) => {
      applyThemeToDom(theme);
      set({ theme });
    },

    setSession: (user, token) => {
      setAccessToken(token);
      connectSocket(token);
      const userTheme = user.settings?.theme || 'light';
      applyThemeToDom(userTheme);
      set({
        user,
        isAuthenticated: true,
        isBootstrapping: false,
        theme: userTheme,
      });
    },

    bootstrapSession: async () => {
      set({ isBootstrapping: true });
      try {
        const configRes = await axios.get<{ googleClientId: string | null }>('/api/auth/config');
        set({ googleClientId: configRes.data.googleClientId });
      } catch {
        // Non-fatal
      }

      try {
        const res = await axios.post<{ user: User; accessToken: string }>(
          '/api/auth/refresh',
          {},
          {
            withCredentials: true,
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          }
        );
        get().setSession(res.data.user, res.data.accessToken);
      } catch {
        setAccessToken(null);
        applyThemeToDom(get().theme);
        set({ user: null, isAuthenticated: false, isBootstrapping: false });
      }
    },

    login: async (email, password) => {
      const res = await api.post<{ user: User; accessToken: string }>('/auth/login', {
        email,
        password,
      });
      get().setSession(res.data.user, res.data.accessToken);
    },

    register: async (payload) => {
      const res = await api.post<{
        user: User;
        accessToken: string;
        devVerificationUrl?: string;
      }>('/auth/register', payload);
      get().setSession(res.data.user, res.data.accessToken);
      return { devVerificationUrl: res.data.devVerificationUrl };
    },

    googleLogin: async (credential) => {
      const res = await api.post<{ user: User; accessToken: string }>('/auth/google', {
        credential,
      });
      get().setSession(res.data.user, res.data.accessToken);
    },

    logout: async () => {
      try {
        await api.post('/auth/logout', {});
      } catch {
        // Proceed with local cleanup
      }
      setAccessToken(null);
      disconnectSocket();
      set({ user: null, isAuthenticated: false });
    },

    refreshUser: async () => {
      const res = await api.get<{ user: User }>('/auth/me');
      const userTheme = res.data.user.settings?.theme || get().theme;
      applyThemeToDom(userTheme);
      set({ user: res.data.user, theme: userTheme });
    },

    updateProfile: async (payload) => {
      const res = await api.patch<{ user: User }>('/users/profile', payload);
      set({ user: res.data.user });
    },

    updateSettings: async (payload) => {
      const res = await api.patch<{ user: User }>('/users/settings', payload);
      const userTheme = res.data.user.settings?.theme || get().theme;
      applyThemeToDom(userTheme);
      set({ user: res.data.user, theme: userTheme });
    },

    toggleBlockUser: async (targetUserId) => {
      const res = await api.post<{ blockedUsers: string[]; isBlocked: boolean }>(
        `/users/block/${targetUserId}`
      );
      const current = get().user;
      if (current) {
        set({ user: { ...current, blockedUsers: res.data.blockedUsers } });
      }
      return res.data.isBlocked;
    },

    toggleContactUser: async (targetUserId) => {
      const res = await api.post<{ contacts: string[]; isContact: boolean }>(
        `/users/contacts/${targetUserId}`
      );
      const current = get().user;
      if (current) {
        set({ user: { ...current, contacts: res.data.contacts } });
      }
      return res.data.isContact;
    },
  };
});
